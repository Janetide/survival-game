// Screenshot driver for Ember Isle. Serves game/ on localhost and takes the
// four real renders with headless Chromium. Paths are plain string literals.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const GAME_DIR = '/home/hatch/workspace/make-fun/survival-game-build/game';
const SHOT_DIR = '/home/hatch/workspace/make-fun/survival-game-build/screenshots';
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
const PORT = 8129;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };

const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (path === '/') path = '/index.html';
    const file = join(GAME_DIR, path);
    if (!file.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    res.writeHead(404);
    res.end('not found');
  }
});

await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const shots = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=1' },
  { name: '2-night.jpg', query: '?shot=night&seed=1' },
  { name: '3-build.jpg', query: '?shot=build&seed=1' },
  { name: '4-victory.jpg', query: '?shot=victory&seed=1' },
];
for (const s of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/${s.query}`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.title === 'shot-ready', null, { timeout: 15000 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOT_DIR}/${s.name}`, type: 'jpeg', quality: 82 });
  console.log(s.name, 'errors:', errors.length ? errors.join(' | ') : 'none');
  await page.close();
}
await browser.close();
server.close();
console.log('shots done');
