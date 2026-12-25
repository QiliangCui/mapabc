import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'mapabc-screenshots');
const SAVE_SCREENSHOTS = process.env.MAPABC_SAVE_SCREENSHOTS === '1' || Boolean(process.env.SCREENSHOT_DIR);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

function startStaticServer() {
  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Private-Network': 'true',
        'Access-Control-Allow-Methods': 'GET, OPTIONS'
      });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0];
    const stripped = urlPath.startsWith('/mapabc/')
      ? urlPath.slice('/mapabc/'.length)
      : urlPath === '/mapabc'
        ? 'index.html'
        : urlPath.replace(/^\/+/, '');
    const rel = stripped === '' ? 'index.html' : stripped;
    const full = path.resolve(REPO_ROOT, rel);

    if (!full.startsWith(REPO_ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const ext = path.extname(full);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Private-Network': 'true'
    });
    fs.createReadStream(full).pipe(res);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapabc-e2e-'));
  const chrome = spawn(
    '/usr/bin/google-chrome',
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      '--disable-extensions',
      '--no-first-run',
      '--window-size=1280,800',
      '--remote-debugging-port=0',
      '--remote-allow-origins=*',
      `--user-data-dir=${userDataDir}`,
      'about:blank'
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let wsUrl = null;
  const stderrLog = [];
  chrome.stderr.on('data', (chunk) => {
    const text = chunk.toString();
    stderrLog.push(text);
    const match = text.match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (match && !wsUrl) {
      wsUrl = match[1];
    }
  });

  const deadline = Date.now() + 10000;
  while (!wsUrl && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!wsUrl) {
    chrome.kill('SIGKILL');
    throw new Error(`Chrome DevTools did not start: ${stderrLog.join('')}`);
  }

  return { chrome, wsUrl, userDataDir };
}

class CDPClient {
  constructor(ws) {
    this.ws = ws;
    this.seq = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`CDP ${msg.error.message || JSON.stringify(msg.error)}`));
        } else {
          resolve(msg.result);
        }
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        if (msg.params?.type === 'error') {
          this.consoleErrors.push(JSON.stringify(msg.params.args));
        }
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.pageErrors.push(JSON.stringify(msg.params.exceptionDetails));
      }
    });
  }

  call(method, params = {}, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const id = this.seq++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        }
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.call('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async screenshot(filename) {
    if (!SAVE_SCREENSHOTS) return;
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    const { data } = await this.call('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, filename), Buffer.from(data, 'base64'));
  }
}

async function connectPage(wsUrl) {
  const baseHttp = wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');
  const targets = await fetch(`${baseHttp}/json/list`).then((r) => r.json());
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('WebSocket error')), { once: true });
    ws.addEventListener('close', () => reject(new Error('WebSocket closed')), { once: true });
  });
  return new CDPClient(ws);
}

async function waitFor(fn, timeoutMs = 12000, stepMs = 150) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  throw new Error('waitFor timed out');
}

async function inspectCards(client) {
  return client.eval(`(() => {
    const cards = Array.from(document.querySelectorAll('.animal-card'));
    const stageRect = document.getElementById('map-stage')?.getBoundingClientRect();
    const readingRect = document.getElementById('reading-bar')?.getBoundingClientRect();
    const boxes = cards.map((el) => {
      const r = el.getBoundingClientRect();
      const img = el.querySelector('img.card-photo');
      const label = el.querySelector('.card-label');
      return {
        id: el.dataset.animalId,
        matched: el.classList.contains('is-matched'),
        prefixHint: el.classList.contains('is-prefix-hint'),
        labelText: label ? label.textContent : '',
        ariaLabel: el.getAttribute('aria-label') || '',
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
        referrerPolicy: img ? img.getAttribute('referrerpolicy') : null,
        complete: img ? img.complete : false,
        naturalWidth: img ? img.naturalWidth : 0,
        naturalHeight: img ? img.naturalHeight : 0,
        srcPrefix: img ? String(img.src).slice(0, 48) : '',
        fallbackApplied: img ? img.dataset.fallbackApplied === '1' : false
      };
    });
    const overlaps = [];
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 0.5 && oy > 0.5) {
          overlaps.push([a.ariaLabel, b.ariaLabel, ox, oy]);
        }
      }
    }
    const tileImgs = Array.from(document.querySelectorAll('#leaflet-map .leaflet-tile-loaded'));
    const esriTiles = tileImgs.filter((t) => String(t.src).includes('arcgisonline.com'));
    const atlasTiles = tileImgs.filter((t) => String(t.src).includes('NatGeo_World_Map'));
    const streetTiles = tileImgs.filter((t) => String(t.src).includes('World_Street_Map'));
    const boundaryPaths = document.querySelectorAll('#leaflet-map .leaflet-overlay-pane svg path').length;
    const fallbackVisible = document.getElementById('fallback-svg-map')?.classList.contains('is-visible');
    return {
      count: boxes.length,
      imgsReady: boxes.filter((b) => b.complete && b.naturalWidth > 0).length,
      overlaps,
      boxes,
      loadedTiles: tileImgs.length,
      esriTiles: esriTiles.length,
      streetTiles: streetTiles.length,
      atlasTiles: atlasTiles.length,
      boundaryPaths,
      fallbackVisible,
      readingBelowStage: Boolean(stageRect && readingRect && readingRect.top >= stageRect.bottom - 1),
      readingOverlapsCards: Boolean(
        readingRect &&
          boxes.some((b) => b.bottom > readingRect.top + 0.5 && b.top < readingRect.bottom - 0.5)
      )
    };
  })()`);
}

async function typeIntoInput(client, text) {
  await client.eval(`(() => {
    const input = document.getElementById('animal-input');
    input.focus();
    input.value = ${JSON.stringify(text)};
    input.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
}

async function main() {
  const { server, port } = await startStaticServer();
  const { chrome, wsUrl, userDataDir } = await launchChrome();
  let client = null;

  try {
    client = await connectPage(wsUrl);
    await client.call('Page.enable');
    await client.call('Runtime.enable');
    await client.call('Network.enable');
    await client.call('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false
    });
    // Block Google Fonts only so headless Chrome does not wait on corp client-cert prompt; Esri & animal APIs stay live.
    await client.call('Network.setBlockedURLs', {
      urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*']
    });

    const rawHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    const injectedHtml = rawHtml
      .replace('<head>', `<head>\n<base href="http://127.0.0.1:${port}/mapabc/" />`)
      .replace('href="./styles.css"', 'href="./styles.css" crossorigin=""');

    await client.eval(`(() => {
      document.open();
      document.write(${JSON.stringify(injectedHtml)});
      document.close();
    })()`);

    // 1. Wait for initial 10 cards, Esri Street tiles, and images/fallbacks to settle
    const initialSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.count === 10 && snap.imgsReady === 10 && snap.streetTiles >= 4) return snap;
      return null;
    }, 15000, 250);

    assert.equal(await client.eval('document.querySelector("h1")?.textContent.trim()'), "Alan's Map ABC");
    assert.equal(await client.eval('document.title'), "Alan's Map ABC — Animal Map Typing Game");
    assert.equal(initialSnap.count, 10);
    assert.equal(initialSnap.imgsReady, 10);
    assert.ok(initialSnap.streetTiles >= 4, `Expected Esri Street tiles, got ${initialSnap.streetTiles}`);
    assert.equal(initialSnap.fallbackVisible, false, 'Offline SVG fallback should stay hidden when Esri tiles load');
    assert.equal(initialSnap.readingBelowStage, true, '#reading-bar must sit below #map-stage');
    assert.equal(initialSnap.readingOverlapsCards, false, '#reading-bar must not overlap animal cards');
    assert.equal(initialSnap.overlaps.length, 0, `Desktop overlaps: ${JSON.stringify(initialSnap.overlaps)}`);

    const realPhotoCount = initialSnap.boxes.filter((b) => b.srcPrefix.startsWith('https://')).length;
    assert.ok(realPhotoCount >= 5, `Expected real https photos online, got ${realPhotoCount}/10`);
    for (const box of initialSnap.boxes) {
      assert.equal(box.referrerPolicy, 'no-referrer');
      assert.ok(box.labelText.trim().length > 0);
    }

    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '0 / 10');

    await client.screenshot('01_initial_map.png');
    console.log(`[E2E] 01_initial_map verified: Alan's Map ABC, ${initialSnap.streetTiles} Esri Street tiles, ${realPhotoCount}/10 real photos, 0 overlaps`);

    // 2. Test ABC / abc toggle and Sound toggle
    await client.eval('document.getElementById("btn-case-toggle").click()');
    const lowerLabel = await client.eval('document.querySelector(".card-label").textContent');
    assert.equal(lowerLabel, lowerLabel.toLowerCase());
    await client.eval('document.getElementById("btn-case-toggle").click()');
    const upperLabel = await client.eval('document.querySelector(".card-label").textContent');
    assert.equal(upperLabel, upperLabel.toUpperCase());

    await client.eval('document.getElementById("btn-sound-toggle").click()');
    assert.equal(await client.eval('document.getElementById("btn-sound-toggle").textContent.trim()'), 'Sound: OFF');
    await client.eval('document.getElementById("btn-sound-toggle").click()');
    assert.equal(await client.eval('document.getElementById("btn-sound-toggle").textContent.trim()'), 'Sound: ON');

    // 3. Test Zoom +, -, Reset and verify 0 overlaps
    await client.eval('document.getElementById("btn-zoom-in").click()');
    await new Promise((r) => setTimeout(r, 250));
    assert.equal((await inspectCards(client)).overlaps.length, 0, 'Zoom in caused overlap');
    await client.eval('document.getElementById("btn-zoom-out").click()');
    await new Promise((r) => setTimeout(r, 250));
    assert.equal((await inspectCards(client)).overlaps.length, 0, 'Zoom out caused overlap');
    await client.eval('document.getElementById("btn-zoom-reset").click()');
    await new Promise((r) => setTimeout(r, 250));
    assert.equal((await inspectCards(client)).overlaps.length, 0, 'Zoom reset caused overlap');

    // 4. Test prefix highlight, typing match, Reading Practice Bar, and word-by-word read-aloud
    const names = initialSnap.boxes.map((b) => b.ariaLabel);
    await typeIntoInput(client, names[0].slice(0, 2).toLowerCase());
    assert.ok((await inspectCards(client)).boxes.some((b) => b.prefixHint));

    const mangledFirst = `  ${names[0].toLowerCase().replace(/\s+/g, ' - ')}  `;
    await typeIntoInput(client, mangledFirst);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '1 / 10');
    assert.equal(await client.eval('document.getElementById("animal-input").value'), '');
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');

    // Verify reading bar populated with word spans and Read to Me works sequentially
    const wordCount = await client.eval('document.querySelectorAll("#reading-sentence .reading-word").length');
    assert.ok(wordCount >= 4 && wordCount <= 8, `Expected 4-8 reading words, got ${wordCount}`);
    assert.equal(await client.eval('document.getElementById("btn-read-sentence").disabled'), false);

    // Match 2 more animals, then trigger Read to Me and capture mid-game screenshot while a word is highlighted
    await typeIntoInput(client, names[1]);
    await typeIntoInput(client, names[2]);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '3 / 10');

    // Clicking first matched card should switch reading bar back to names[0] and read word-by-word
    await client.eval('document.querySelector(".animal-card.is-matched").click()');
    const seenIndices = new Set();
    const readWaitStart = Date.now();
    let capturedMid = false;
    while (Date.now() - readWaitStart < 4500) {
      const activeWordIdx = await client.eval(
        'document.querySelector("#reading-sentence .reading-word.is-speaking")?.dataset.wordIndex ?? null'
      );
      if (activeWordIdx !== null) {
        seenIndices.add(Number(activeWordIdx));
        if (!capturedMid && seenIndices.size >= 2) {
          await client.screenshot('02_mid_game_reading_highlight.png');
          capturedMid = true;
        }
      } else if (seenIndices.size > 0) {
        break;
      }
      await new Promise((r) => setTimeout(r, 90));
    }
    assert.ok(seenIndices.size >= 3, `Expected sequential word highlights, saw: ${[...seenIndices]}`);
    if (!capturedMid) {
      await client.screenshot('02_mid_game_reading_highlight.png');
    }

    // Verify cancellation: click #btn-read-sentence to start, then click again to stop cleanly
    await client.eval('document.getElementById("btn-read-sentence").click()');
    await new Promise((r) => setTimeout(r, 100));
    assert.ok(
      (await client.eval('document.querySelector("#reading-sentence .reading-word.is-speaking")?.dataset.wordIndex ?? null')) !== null
    );
    await client.eval('document.getElementById("btn-read-sentence").click()');
    assert.equal(
      await client.eval('document.querySelector("#reading-sentence .reading-word.is-speaking")?.dataset.wordIndex ?? null'),
      null
    );
    console.log(`[E2E] 02_mid_game_reading_highlight verified: sequential highlights ${[...seenIndices].join(',')}, cancel OK`);

    // 5. Complete remaining 7 -> 10/10 completion modal
    for (let i = 3; i < names.length; i += 1) {
      await typeIntoInput(client, names[i]);
    }
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '10 / 10');
    const modalState = await client.eval(`(() => ({
      hidden: document.getElementById('completion-modal').hidden,
      buttons: [
        document.getElementById('btn-new-animals')?.textContent.trim(),
        document.getElementById('btn-play-again')?.textContent.trim(),
        document.getElementById('btn-change-map-modal')?.textContent.trim()
      ]
    }))()`);
    assert.equal(modalState.hidden, false);
    assert.deepEqual(modalState.buttons, [
      'New Animals (Same Map)',
      'Play Again (Same Map)',
      'Change Map'
    ]);
    await client.screenshot('05_completion_modal.png');
    console.log('[E2E] 05_completion_modal verified');

    // Test Play Again + New Animals + Change Map from modal
    await client.eval('document.getElementById("btn-play-again").click()');
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '0 / 10');
    await client.eval('document.getElementById("btn-new-round").click()');
    await waitFor(async () => (await inspectCards(client)).count === 10 && await client.eval('document.getElementById("loading-banner").hidden'), 10000, 200);

    // 6. Open Map Picker -> verify 16 preset regions (United States, Florida, Washington, ...)
    await client.eval('document.getElementById("btn-change-map").click()');
    assert.equal(await client.eval('document.getElementById("map-picker-modal").hidden'), false);
    const regionOrder = await client.eval(
      'Array.from(document.querySelectorAll(".region-option-btn")).map(b => b.dataset.regionId)'
    );
    assert.equal(regionOrder.length, 16, `Expected 16 preset regions, got ${regionOrder.length}`);
    assert.deepEqual(regionOrder.slice(0, 3), ['united-states', 'florida', 'washington']);
    await client.screenshot('06_map_picker_16.png');
    console.log('[E2E] 06_map_picker_16 verified: 16 presets with Florida & Washington');

    // 7. Select Florida -> toggle Map: Street / Atlas -> verify NatGeo Atlas tiles + boundary overlay + 0 overlaps
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="florida"]\').click()');
    const flSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Florida' && loadingHidden && snap.count === 10 && snap.imgsReady === 10 && snap.boundaryPaths >= 1) {
        return snap;
      }
      return null;
    }, 15000, 250);
    assert.equal(flSnap.overlaps.length, 0);

    await client.eval('document.getElementById("btn-map-style").click()');
    const flAtlasSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.atlasTiles >= 12) return snap;
      return null;
    }, 12000, 250);
    assert.equal(flAtlasSnap.overlaps.length, 0);
    await client.screenshot('03_florida_atlas_view.png');
    console.log(`[E2E] 03_florida_atlas_view verified: ${flAtlasSnap.atlasTiles} Atlas tiles, ${flAtlasSnap.boundaryPaths} boundary path(s), 0 overlaps`);

    // Toggle back to Street, switch to Washington -> verify boundary overlay + 0 overlaps
    await client.eval('document.getElementById("btn-map-style").click()');
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="washington"]\').click()');
    const waSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Washington' && loadingHidden && snap.count === 10 && snap.imgsReady === 10 && snap.streetTiles >= 3 && snap.boundaryPaths >= 1) {
        return snap;
      }
      return null;
    }, 15000, 250);
    assert.equal(waSnap.overlaps.length, 0);
    await client.screenshot('04_washington_state_view.png');
    console.log(`[E2E] 04_washington_state_view verified: ${waSnap.streetTiles} Street tiles, ${waSnap.boundaryPaths} boundary path(s), 0 overlaps`);

    // 8. Tablet viewport (1024x768) overlap + reading bar layout check
    await client.call('Emulation.setDeviceMetricsOverride', {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await client.eval('window.dispatchEvent(new Event("resize"))');
    await new Promise((r) => setTimeout(r, 450));
    const waNames = waSnap.boxes.map((b) => b.ariaLabel);
    await typeIntoInput(client, waNames[0]);
    const tabletSnap = await inspectCards(client);
    assert.equal(tabletSnap.count, 10);
    assert.equal(tabletSnap.overlaps.length, 0, `Tablet overlaps: ${JSON.stringify(tabletSnap.overlaps)}`);
    assert.equal(tabletSnap.readingBelowStage, true);
    assert.equal(tabletSnap.readingOverlapsCards, false);
    await client.screenshot('07_tablet_map.png');
    console.log('[E2E] 07_tablet_map verified at 1024x768: 0 overlaps, reading bar clean');

    // 9. Offline fallback check
    await client.call('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0
    });
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="kenya"]\').click()');
    const offlineSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Kenya' && loadingHidden && snap.count === 10 && snap.imgsReady === 10) return snap;
      return null;
    }, 10000, 250);
    assert.equal(offlineSnap.overlaps.length, 0);
    assert.ok(offlineSnap.boxes.every((b) => b.srcPrefix.startsWith('data:image/svg+xml')));
    const svgFallbackPolys = await client.eval('document.querySelectorAll("#fallback-svg-map polygon").length');
    assert.ok(svgFallbackPolys >= 10);
    console.log('[E2E] Offline fallback verified: 10/10 SVG stickers, SVG polygons:', svgFallbackPolys);

    // 10. Assert 0 console errors & 0 page errors
    assert.deepEqual(client.consoleErrors, [], `Console errors: ${client.consoleErrors.join('; ')}`);
    assert.deepEqual(client.pageErrors, [], `Page errors: ${client.pageErrors.join('; ')}`);
    console.log('[E2E] ALL v1.1 CHECKS PASSED: 0 console errors, 0 page errors');
  } finally {
    try {
      client?.ws?.close();
    } catch {}
    server.closeAllConnections();
    server.close();
    chrome.kill('SIGKILL');
    await new Promise((r) => chrome.once('exit', r));
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E FAILED:', err);
  process.exitCode = 1;
});
