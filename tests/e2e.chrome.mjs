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

  async dispatchKey(key, code, vk, text = '') {
    await this.call('Input.dispatchKeyEvent', {
      type: 'rawKeyDown',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
    if (text) {
      await this.call('Input.dispatchKeyEvent', {
        type: 'char',
        text,
        key,
        code,
        windowsVirtualKeyCode: vk,
        nativeVirtualKeyCode: vk
      });
    }
    await this.call('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key,
      code,
      windowsVirtualKeyCode: vk,
      nativeVirtualKeyCode: vk
    });
  }

  async pressEnter() {
    await this.dispatchKey('Enter', 'Enter', 13, '\r');
  }

  async wheelZoom(x, y, deltaY) {
    await this.call('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x,
      y,
      deltaX: 0,
      deltaY
    });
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

async function waitFor(fn, timeoutMs = 15000, stepMs = 150) {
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
    const stageEl = document.getElementById('map-stage');
    const cards = Array.from(document.querySelectorAll('.animal-card'));
    const stageRect = stageEl?.getBoundingClientRect();
    const readingBar = document.getElementById('reading-bar');
    const readingRect = readingBar?.getBoundingClientRect();
    const lightsContainer = document.querySelector('.reading-lights');
    const bulbs = Array.from(document.querySelectorAll('.reading-lights .reading-bulb'));
    const badgeRect = document.getElementById('reading-animal-badge')?.getBoundingClientRect();
    const sentenceRect = document.getElementById('reading-sentence')?.getBoundingClientRect();
    const readBtnRect = document.getElementById('btn-read-sentence')?.getBoundingClientRect();

    const intersects = (a, b) => {
      if (!a || !b) return false;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      return ox > 0.5 && oy > 0.5;
    };

    const boxes = cards.map((el) => {
      const r = el.getBoundingClientRect();
      const img = el.querySelector('img.card-photo');
      const label = el.querySelector('.card-label');
      const clipped = label
        ? label.scrollHeight > label.clientHeight + 2 || label.scrollWidth > label.clientWidth + 2
        : false;
      return {
        id: el.dataset.animalId,
        matched: el.classList.contains('is-matched'),
        prefixHint: el.classList.contains('is-prefix-hint'),
        isSticker: el.classList.contains('is-sticker-photo'),
        labelText: label ? label.textContent : '',
        ariaLabel: el.getAttribute('aria-label') || '',
        clipped,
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
        srcPrefix: img ? String(img.src).slice(0, 48) : ''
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

    const bulbOverlaps = [];
    for (let i = 0; i < bulbs.length; i++) {
      const br = bulbs[i].getBoundingClientRect();
      if (intersects(br, badgeRect) || intersects(br, sentenceRect) || intersects(br, readBtnRect)) {
        bulbOverlaps.push({ index: i, type: 'reading-ui' });
      }
      for (const card of boxes) {
        if (intersects(br, card)) {
          bulbOverlaps.push({ index: i, type: 'animal-card', animal: card.ariaLabel });
        }
      }
    }

    const tileImgs = Array.from(document.querySelectorAll('#leaflet-map .leaflet-tile-loaded'));
    const streetTiles = tileImgs.filter((t) => String(t.src).includes('World_Street_Map'));
    const boundaryPaths = document.querySelectorAll('#leaflet-map .leaflet-overlay-pane svg path').length;

    return {
      count: boxes.length,
      matchedCount: boxes.filter((b) => b.matched).length,
      imgsReady: boxes.filter((b) => b.complete && b.naturalWidth > 0).length,
      realPhotos: boxes.filter((b) => !b.srcPrefix.startsWith('data:image/svg+xml') && b.naturalWidth > 0).length,
      clippedLabels: boxes.filter((b) => b.clipped).map((b) => b.ariaLabel),
      overlaps,
      boxes,
      labelsUpper: boxes.map((b) => b.ariaLabel.toUpperCase()),
      isDense: stageEl?.classList.contains('is-dense') || false,
      starTotal: document.querySelectorAll('#star-bar .star-pip').length,
      litStars: document.querySelectorAll('#star-bar .star-pip.is-lit').length,
      progressText: document.getElementById('progress-count')?.textContent || '',
      hintText: document.getElementById('typing-hint')?.textContent || '',
      bulbCount: bulbs.length,
      lightsPointerEvents: lightsContainer ? getComputedStyle(lightsContainer).pointerEvents : null,
      bulbOverlaps,
      readingClasses: readingBar ? {
        hasSentence: readingBar.classList.contains('has-sentence'),
        isSpotlight: readingBar.classList.contains('is-spotlight'),
        isReading: readingBar.classList.contains('is-reading')
      } : null,
      streetTiles: streetTiles.length,
      boundaryPaths,
      stageCenter: stageRect ? { x: Math.round(stageRect.left + stageRect.width / 2), y: Math.round(stageRect.top + stageRect.height / 2) } : { x: 750, y: 400 },
      readingBelowStage: Boolean(stageRect && readingRect && readingRect.top >= stageRect.bottom - 1),
      readingOverlapsCards: Boolean(
        readingRect && boxes.some((b) => intersects(b, readingRect))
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

    // 1. US initial load: BOTTLENOSE DOLPHIN, BALD EAGLE, AMERICAN BISON, GRIZZLY BEAR, 0 overlaps, 0 clipped labels
    const usSnap = await waitFor(async () => {
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (loadingHidden && snap.count > 10 && snap.imgsReady === snap.count && snap.streetTiles >= 4) {
        return snap;
      }
      return null;
    }, 15000, 250);

    assert.equal(await client.eval('document.querySelector("h1")?.textContent.trim()'), "Alan's Map ABC");
    assert.deepEqual(usSnap.labelsUpper.slice(0, 4), ['BOTTLENOSE DOLPHIN', 'BALD EAGLE', 'AMERICAN BISON', 'GRIZZLY BEAR']);
    assert.equal(usSnap.overlaps.length, 0);
    assert.deepEqual(usSnap.clippedLabels, [], `Clipped US labels: ${usSnap.clippedLabels}`);
    assert.deepEqual(usSnap.bulbOverlaps, []);
    console.log(`[E2E] US initial verified (${usSnap.count} cards, ${usSnap.realPhotos} real photos): ${usSnap.labelsUpper.slice(0, 4).join(', ')}`);

    // 2. v1.3.1 card-click spelling with lowercase TTS check
    await client.eval(`(() => {
      window.__spokenUtterances = [];
      if (window.speechSynthesis && !window.__speechSpyInstalled) {
        window.__speechSpyInstalled = true;
        const origSpeak = window.speechSynthesis.speak.bind(window.speechSynthesis);
        window.speechSynthesis.speak = (utter) => {
          window.__spokenUtterances.push(String(utter?.text || ''));
          return origSpeak(utter);
        };
      }
    })()`);
    await client.eval('document.querySelectorAll(".animal-card")[1].click()'); // BALD EAGLE
    await waitFor(
      async () => (await client.eval('document.querySelectorAll("#typing-hint .spell-letter").length >= 6')),
      4000,
      80
    );
    await waitFor(
      async () => (await client.eval('document.querySelector("#typing-hint .spell-letter.is-speaking") === null')),
      7000,
      100
    );
    const spokenUtterances = await client.eval('window.__spokenUtterances || []');
    if (spokenUtterances.length > 0) {
      assert.equal(spokenUtterances[0], 'Bald Eagle');
      for (const u of spokenUtterances.slice(1)) {
        assert.match(u, /^[a-z]$/);
      }
    }

    // 3. Florida: verify BOTTLENOSE DOLPHIN #0 and AMERICAN ALLIGATOR loads a REAL photo (not SVG sticker)
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="florida"]\').click()');
    const flSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Florida' && loadingHidden && snap.count === 10 && snap.imgsReady === 10 && snap.boundaryPaths >= 1) {
        return snap;
      }
      return null;
    }, 18000, 250);
    // Allow 2s for 2-step no-cors -> CORS retry to settle any real photos
    await new Promise((r) => setTimeout(r, 2600));
    const flSettled = await inspectCards(client);
    assert.equal(flSettled.labelsUpper[0], 'BOTTLENOSE DOLPHIN');
    const gator = flSettled.boxes.find((b) => b.ariaLabel === 'American Alligator');
    assert.ok(gator, 'American Alligator should be in Florida');
    assert.ok(!gator.srcPrefix.startsWith('data:image/svg+xml') && gator.naturalWidth > 0, `American Alligator should load real photo, got ${gator.srcPrefix}`);
    assert.equal(flSettled.overlaps.length, 0);
    assert.deepEqual(flSettled.clippedLabels, []);
    await client.screenshot('01_florida_real_photos.png');
    console.log(`[E2E] 01_florida_real_photos verified: American Alligator real photo (${gator.naturalWidth}px), ${flSettled.realPhotos}/10 real photos`);

    // 4. Australia: verify BOTTLENOSE DOLPHIN, RED KANGAROO, KOALA, PLATYPUS, TASMANIAN DEVIL + KOALA real Wikimedia photo
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="australia"]\').click()');
    const ausSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Australia' && loadingHidden && snap.count > 10 && snap.imgsReady === snap.count && snap.streetTiles >= 4) {
        return snap;
      }
      return null;
    }, 18000, 250);
    await new Promise((r) => setTimeout(r, 2600));
    const ausSettled = await inspectCards(client);
    assert.deepEqual(ausSettled.labelsUpper.slice(0, 5), ['BOTTLENOSE DOLPHIN', 'RED KANGAROO', 'KOALA', 'PLATYPUS', 'TASMANIAN DEVIL']);
    const koala = ausSettled.boxes.find((b) => b.ariaLabel === 'Koala');
    assert.ok(koala && !koala.srcPrefix.startsWith('data:image/svg+xml') && koala.naturalWidth > 0, `Koala should load real photo, got ${koala?.srcPrefix}`);
    assert.equal(ausSettled.overlaps.length, 0);
    assert.deepEqual(ausSettled.clippedLabels, []);
    await client.screenshot('02_australia_montessori_koala.png');
    console.log(`[E2E] 02_australia_montessori_koala verified: Koala real photo (${koala.naturalWidth}px), ${ausSettled.realPhotos}/${ausSettled.count} real photos`);

    // 5. AC-40 & AC-41: Match KOALA, then Mouse Wheel Zoom In & Zoom Out updates animals while preserving KOALA star!
    await typeIntoInput(client, 'KOALA');
    assert.equal(await client.eval('document.getElementById("progress-count").textContent'), `1 / ${ausSettled.count}`);
    await waitFor(async () => !(await client.eval('document.getElementById("reading-bar").classList.contains("is-reading")')), 3500, 100);

    await client.wheelZoom(ausSettled.stageCenter.x, ausSettled.stageCenter.y, -120);
    await new Promise((r) => setTimeout(r, 220));
    await client.wheelZoom(ausSettled.stageCenter.x, ausSettled.stageCenter.y, -120);

    const wheelInSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.hintText.includes('Zoomed in!') && snap.imgsReady === snap.count) return snap;
      return null;
    }, 12000, 200);
    assert.equal(wheelInSnap.matchedCount, 1, 'KOALA star should stay preserved after wheel zoom in');
    assert.equal(wheelInSnap.overlaps.length, 0);
    await client.screenshot('03_wheel_zoom_in_updated.png');
    console.log(`[E2E] 03_wheel_zoom_in_updated verified: ${wheelInSnap.count} cards, hint "${wheelInSnap.hintText}"`);

    await client.wheelZoom(ausSettled.stageCenter.x, ausSettled.stageCenter.y, 120);
    const wheelOutSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.hintText.includes('Zoomed out!') && snap.imgsReady === snap.count) return snap;
      return null;
    }, 12000, 200);
    assert.equal(wheelOutSnap.overlaps.length, 0);

    // 6. AC-42: Arrow keys (ArrowUp, ArrowLeft, ArrowRight, ArrowDown) control map & keep #animal-input focused!
    await client.dispatchKey('ArrowLeft', 'ArrowLeft', 37);
    const arrowLeftSnap = await waitFor(async () => {
      const snap = await inspectCards(client);
      if (snap.hintText.includes('Moved map!') && snap.imgsReady === snap.count) return snap;
      return null;
    }, 12000, 200);
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input', '#animal-input must stay focused on ArrowLeft');
    assert.equal(arrowLeftSnap.overlaps.length, 0);
    await client.screenshot('04_arrow_key_pan_zoom.png');

    await client.dispatchKey('ArrowUp', 'ArrowUp', 38);
    await waitFor(async () => (await inspectCards(client)).hintText.includes('Zoomed in!'), 12000, 200);
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');

    await client.dispatchKey('ArrowRight', 'ArrowRight', 39);
    await waitFor(async () => (await inspectCards(client)).hintText.includes('Moved map!'), 12000, 200);
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');

    await client.dispatchKey('ArrowDown', 'ArrowDown', 40);
    await waitFor(async () => (await inspectCards(client)).hintText.includes('Zoomed out!'), 12000, 200);
    assert.equal(await client.eval('document.activeElement?.id'), 'animal-input');
    console.log('[E2E] Arrow keys Up/Down/Left/Right verified while #animal-input remained focused');

    // 7. Search "amazon forest" -> full species names + Jaguar sentence + Enter read-aloud
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval(`(() => {
      const inp = document.getElementById('place-search-input');
      inp.value = 'amazon forest';
      document.getElementById('place-search-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    })()`);
    const amzSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Amazon Forest' && loadingHidden && snap.count >= 12 && snap.imgsReady === snap.count && snap.streetTiles >= 4 && snap.boundaryPaths >= 1) {
        return snap;
      }
      return null;
    }, 15000, 250);
    assert.deepEqual(amzSnap.labelsUpper.slice(0, 5), ['AMAZON RIVER DOLPHIN', 'JAGUAR', 'THREE-TOED SLOTH', 'TOCO TOUCAN', 'SCARLET MACAW']);
    assert.equal(amzSnap.overlaps.length, 0);
    assert.deepEqual(amzSnap.clippedLabels, []);

    await typeIntoInput(client, 'JAGUAR');
    await client.pressEnter();
    await new Promise((r) => setTimeout(r, 350));
    await client.screenshot('05_amazon_forest_full_names.png');
    await waitFor(async () => !(await client.eval('document.getElementById("reading-bar").classList.contains("is-reading")')), 4000, 100);

    // 8. Tablet 1024x768 on Australia -> verify 0 clipped labels & 0 overlaps
    await client.call('Emulation.setDeviceMetricsOverride', {
      width: 1024,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await client.eval('document.getElementById("btn-change-map").click()');
    await client.eval('document.querySelector(\'.region-option-btn[data-region-id="australia"]\').click()');
    const tabletAusSnap = await waitFor(async () => {
      const regionName = await client.eval('document.getElementById("current-region-name").textContent');
      const loadingHidden = await client.eval('document.getElementById("loading-banner").hidden');
      const snap = await inspectCards(client);
      if (regionName === 'Australia' && loadingHidden && snap.count > 10 && snap.imgsReady === snap.count) {
        return snap;
      }
      return null;
    }, 15000, 250);
    assert.equal(tabletAusSnap.overlaps.length, 0);
    assert.deepEqual(tabletAusSnap.clippedLabels, []);
    assert.deepEqual(tabletAusSnap.bulbOverlaps, []);
    await client.screenshot('06_tablet_montessori_full_names.png');
    console.log(`[E2E] 06_tablet_montessori_full_names verified at 1024x768: ${tabletAusSnap.count} cards, 0 overlaps, 0 clipped labels`);

    // 9. Offline fallback check on Kenya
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
      if (regionName === 'Kenya' && loadingHidden && snap.count >= 10 && snap.imgsReady === snap.count) return snap;
      return null;
    }, 10000, 250);
    assert.equal(offlineSnap.overlaps.length, 0);
    assert.ok(offlineSnap.boxes.every((b) => b.srcPrefix.startsWith('data:image/svg+xml')));
    const svgFallbackPolys = await client.eval('document.querySelectorAll("#fallback-svg-map polygon").length');
    assert.ok(svgFallbackPolys >= 10);

    // 10. Assert 0 console errors & 0 page errors
    assert.deepEqual(client.consoleErrors, [], `Console errors: ${client.consoleErrors.join('; ')}`);
    assert.deepEqual(client.pageErrors, [], `Page errors: ${client.pageErrors.join('; ')}`);
    console.log('[E2E] ALL v1.6 CHECKS PASSED: 0 console errors, 0 page errors');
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
