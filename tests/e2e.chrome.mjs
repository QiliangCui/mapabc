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
    // Serve both /mapabc/* (GitHub Pages subpath) and /*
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

async function waitFor(fn, timeoutMs = 10000, stepMs = 150) {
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
    return {
      count: boxes.length,
      imgsReady: boxes.filter((b) => b.complete && b.naturalWidth > 0).length,
      overlaps,
      boxes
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
    // Avoid headless enterprise client-cert hang on Google Fonts while keeping all local & map/animal APIs live.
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

    // 1. Wait for initial 10 cards and images/fallbacks to settle (up to 12s).
    const initialSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.count === 10 && snap.imgsReady === 10) return snap;
      return null;
    }, 12000, 250);

    // Allow a brief beat for CartoDB watermark check / SVG fallback to activate if tiles are watermarked.
    await new Promise((r) => setTimeout(r, 600));

    assert.equal(initialSnap.count, 10, 'Expected 10 animal cards');
    assert.equal(initialSnap.imgsReady, 10, 'Expected all 10 images to load or fall back cleanly');
    const realPhotoCount = initialSnap.boxes.filter((b) => b.srcPrefix.startsWith('https://')).length;
    assert.ok(realPhotoCount >= 5, `Expected real https animal photos online, got ${realPhotoCount}/10`);
    assert.equal(initialSnap.overlaps.length, 0, `Desktop overlaps: ${JSON.stringify(initialSnap.overlaps)}`);
    for (const box of initialSnap.boxes) {
      assert.equal(box.referrerPolicy, 'no-referrer');
      assert.ok(box.labelText.trim().length > 0);
    }

    const activeId = await client.eval('document.activeElement?.id');
    assert.equal(activeId, 'animal-input', '#animal-input should be auto-focused on load');
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '0 / 10');

    await client.screenshot('01_initial_map.png');
    console.log(`[E2E] 01_initial_map verified: 10 cards, ${realPhotoCount}/10 real photos, 10 imgsReady, 0 overlaps`);

    // 2. Test ABC / abc toggle and Sound toggle
    await client.eval('document.getElementById("btn-case-toggle").click()');
    const lowerLabel = await client.eval('document.querySelector(".card-label").textContent');
    assert.equal(lowerLabel, lowerLabel.toLowerCase(), 'abc toggle should lowercase card labels');
    await client.eval('document.getElementById("btn-case-toggle").click()');
    const upperLabel = await client.eval('document.querySelector(".card-label").textContent');
    assert.equal(upperLabel, upperLabel.toUpperCase(), 'ABC toggle should uppercase card labels');

    await client.eval('document.getElementById("btn-sound-toggle").click()');
    assert.equal(await client.eval('document.getElementById("btn-sound-toggle").textContent.trim()'), 'Sound: OFF');
    await client.eval('document.getElementById("btn-sound-toggle").click()');
    assert.equal(await client.eval('document.getElementById("btn-sound-toggle").textContent.trim()'), 'Sound: ON');

    // 3. Test prefix highlight + space/hyphen/case-insensitive match + auto-clear & re-focus
    const names = initialSnap.boxes.map((b) => b.ariaLabel);
    const firstName = names[0];
    await typeIntoInput(client, firstName.slice(0, 2).toLowerCase());
    const prefixCheck = await inspectCards(client);
    assert.ok(prefixCheck.boxes.some((b) => b.prefixHint), 'Expected prefix highlight on partial match');

    const mangledFirst = `  ${firstName.toLowerCase().replace(/\s+/g, ' - ')}  `;
    await typeIntoInput(client, mangledFirst);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '1 / 10');
    assert.equal(await client.eval('document.getElementById("animal-input").value'), '');
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');

    // Duplicate guard check
    await client.eval(`(() => {
      const input = document.getElementById('animal-input');
      input.value = ${JSON.stringify(firstName)};
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    })()`);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '1 / 10');

    // Match 3 more for mid-game screenshot (4 / 10)
    for (let i = 1; i < 4; i += 1) {
      await typeIntoInput(client, names[i]);
    }
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '4 / 10');
    await client.screenshot('02_mid_game_matched.png');
    console.log('[E2E] 02_mid_game_matched verified: 4 / 10 matched, duplicate guard OK');

    // 4. Complete remaining 6 -> 10 / 10 completion modal
    for (let i = 4; i < names.length; i += 1) {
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
    assert.equal(modalState.hidden, false, 'Completion modal should be visible');
    assert.deepEqual(modalState.buttons, [
      'New Animals (Same Map)',
      'Play Again (Same Map)',
      'Change Map'
    ]);
    await client.screenshot('03_completion_modal.png');
    console.log('[E2E] 03_completion_modal verified with all 3 buttons');

    // 5. Test Play Again (Same Map)
    await client.eval('document.getElementById("btn-play-again").click()');
    assert.equal(await client.eval('document.getElementById("completion-modal").hidden'), true);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '0 / 10');
    const replayNames = (await inspectCards(client)).boxes.map((b) => b.ariaLabel);
    assert.deepEqual(replayNames, names, 'Play Again should keep the same 10 animals');

    // Complete again -> test New Animals (Same Map)
    for (const n of replayNames) {
      await typeIntoInput(client, n);
    }
    assert.equal(await client.eval('document.getElementById("completion-modal").hidden'), false);
    await client.eval('document.getElementById("btn-new-animals").click()');
    const freshRound = await waitFor(async () => {
      const hidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (hidden && snap.count === 10 && snap.imgsReady === 10) return snap;
      return null;
    }, 10000, 250);
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), '0 / 10');
    assert.equal(freshRound.overlaps.length, 0);
    const freshNames = freshRound.boxes.map((b) => b.ariaLabel);
    const sameCount = freshNames.filter((n) => names.includes(n)).length;
    assert.ok(sameCount < 10, 'New Animals should load fresh animals');

    // Complete again -> test Change Map button from modal
    for (const n of freshNames) {
      await typeIntoInput(client, n);
    }
    await client.eval('document.getElementById("btn-change-map-modal").click()');
    assert.equal(await client.eval('document.getElementById("map-picker-modal").hidden'), false);
    const presetCount = await client.eval('document.querySelectorAll(".region-option-btn").length');
    assert.equal(presetCount, 14, 'Map picker should display all 14 preset regions');
    await client.screenshot('04_map_picker.png');
    console.log('[E2E] 04_map_picker verified: 14 preset regions');

    // 6. Switch maps: China -> South America
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="china"]\').click()');
    const chinaSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'China' && loadingHidden && snap.count === 10 && snap.imgsReady === 10) return snap;
      return null;
    }, 10000, 250);
    assert.equal(chinaSnap.overlaps.length, 0, 'China cards should have 0 overlaps');

    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="south-america"]\').click()');
    const saSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'South America' && loadingHidden && snap.count === 10 && snap.imgsReady === 10) return snap;
      return null;
    }, 10000, 250);
    assert.equal(saSnap.overlaps.length, 0, 'South America cards should have 0 overlaps');
    console.log('[E2E] Map switching verified: United States -> China -> South America');

    // 7. Tablet viewport (1024x768) overlap check + screenshot
    await client.call('Emulation.setDeviceMetricsOverride', {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await client.eval('window.dispatchEvent(new Event("resize"))');
    await new Promise((r) => setTimeout(r, 450));
    const tabletSnap = await inspectCards(client);
    assert.equal(tabletSnap.count, 10);
    assert.equal(tabletSnap.overlaps.length, 0, `Tablet overlaps: ${JSON.stringify(tabletSnap.overlaps)}`);
    await client.screenshot('05_tablet_map.png');
    console.log('[E2E] 05_tablet_map verified at 1024x768: 0 overlaps');

    // 8. Offline SVG map + SVG sticker fallback check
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
    console.log('[E2E] Offline fallback verified: 10/10 SVG stickers ready, SVG polygons:', svgFallbackPolys);

    // 9. Assert 0 console errors & 0 page errors
    assert.deepEqual(client.consoleErrors, [], `Console errors: ${client.consoleErrors.join('; ')}`);
    assert.deepEqual(client.pageErrors, [], `Page errors: ${client.pageErrors.join('; ')}`);
    console.log('[E2E] ALL CHECKS PASSED: 0 console errors, 0 page errors');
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
