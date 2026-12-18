// Capture the four entry screenshots with headless Chrome over CDP.
// Usage: node tools/capture.mjs   (serves game/ itself on a scratch port)
// Each shot loads game/index.html?shot=<scene>&seed=7&still=1 at 1280x720 and
// saves a JPEG (quality 82) into screenshots/. still=1 freezes CSS animation at
// its readable end state; the staged states come from real engine play (shots.js).

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../game/', import.meta.url));
const outDir = fileURLToPath(new URL('../screenshots/', import.meta.url));
const CHROME = '/home/hatch/workspace/makefun/chrome/chrome-linux64/chrome';
const PORT = 8791;
const CDP_PORT = 9333;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path.endsWith('/')) path += 'index.html';
    const file = join(root, normalize(path));
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,720', 'about:blank',
], { stdio: 'ignore' });

async function waitForCdp() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Chrome CDP did not come up');
}

const wsUrl = await waitForCdp();
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let msgId = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
});
function send(method, params = {}) {
  const id = ++msgId;
  return new Promise((resolve) => { pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
}

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

const SHOTS = [
  { name: '01-table.jpg', query: '?shot=table&seed=7&still=1' },
  { name: '02-title.jpg', query: '?shot=title&seed=7&still=1' },
  { name: '03-win.jpg', query: '?shot=win&seed=7&still=1' },
  { name: '04-loss.jpg', query: '?shot=loss&seed=7&still=1' },
];

await mkdir(outDir, { recursive: true });
for (const shot of SHOTS) {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/index.html${shot.query}` });
  await new Promise((r) => setTimeout(r, 900)); // module load + first render settle
  const { result } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82, captureBeyondViewport: false });
  const bytes = Buffer.from(result.data, 'base64');
  await writeFile(join(outDir, shot.name), bytes);
  console.log(`${shot.name}: ${bytes.length} bytes`);
}

ws.close();
chrome.kill();
server.close();
