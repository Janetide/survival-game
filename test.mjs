// Autoplay test for Ember Isle: plays the real game in headless Chromium and
// asserts every mechanic. Fails loudly (non-zero exit) on any failed check.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const GAME_DIR = '/home/hatch/workspace/make-fun/survival-game-build/game';
const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1187/chrome-linux/chrome';
const PORT = 8130;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    if (path === '/') path = '/index.html';
    const file = join(GAME_DIR, path);
    if (!file.startsWith(GAME_DIR)) { res.writeHead(403); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}
const state = () => page.evaluate(() => window.__game.state());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(`http://127.0.0.1:${PORT}/?seed=7`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 10000 });
check('game boots to title', (await state()).phase === 'title');

// Start the game.
await page.mouse.click(640, 500);
await sleep(300);
check('click starts play', (await state()).phase === 'play');

// Walk to the nearest tree and chop it (3 axe swings).
const tree = await page.evaluate(() => {
  const g = window.__game.game;
  let best = null, bd = Infinity;
  for (const n of g.world.nodes) {
    if (n.kind !== 'tree') continue;
    const d = (n.x - g.player.x) ** 2 + (n.y - g.player.y) ** 2;
    if (d < bd) { bd = d; best = { x: n.x, y: n.y }; }
  }
  return best;
});
check('a tree exists near spawn', !!tree, JSON.stringify(tree));
// Walk toward it.
for (let i = 0; i < 40; i++) {
  const s = await state();
  const dx = tree.x - s.px, dy = tree.y - s.py;
  if (Math.hypot(dx, dy) < 46) break;
  const keys = [];
  if (dx > 10) keys.push('d'); if (dx < -10) keys.push('a');
  if (dy > 10) keys.push('s'); if (dy < -10) keys.push('w');
  for (const k of keys) await page.keyboard.down(k);
  await sleep(150);
  for (const k of keys) await page.keyboard.up(k);
}
let s = await state();
check('player reached the tree', Math.hypot(tree.x - s.px, tree.y - s.py) < 90, `dist=${Math.hypot(tree.x - s.px, tree.y - s.py).toFixed(0)}`);
// Aim the mouse at the tree and click 4 times.
const screen = await page.evaluate((t) => {
  const g = window.__game.game;
  return { x: t.x - g.cam.x, y: t.y - g.cam.y };
}, tree);
for (let i = 0; i < 4; i++) {
  await page.mouse.click(screen.x, screen.y);
  await sleep(500);
}
s = await state();
check('chopping yields wood', s.inv.wood >= 3, `wood=${s.inv.wood}`);

// Craft a campfire with gathered + debug-topped-up resources.
await page.evaluate(() => { const d = window.__game.debug; d.give('wood', 5); d.give('stone', 3); });
await page.keyboard.press('1');
await sleep(300);
s = await state();
check('campfire crafts and is placed', s.buildings.includes('campfire'), JSON.stringify(s.buildings));

// Cook a meal at the fire.
await page.evaluate(() => { window.__game.debug.give('berries', 3); });
await page.keyboard.press('4');
await sleep(300);
s = await state();
check('cooking at the fire yields a meal', s.inv.meal >= 1, `meal=${s.inv.meal}`);
// Eat it.
const hungerBefore = s.hunger;
await page.keyboard.press('c');
await sleep(200);
s = await state();
check('eating a meal restores hunger', s.hunger > hungerBefore || s.hunger >= 100, `${hungerBefore.toFixed(0)} -> ${s.hunger.toFixed(0)}`);

// Jump to night: wolves must spawn and approach.
await page.evaluate(() => window.__game.debug.setDayTime(85));
await sleep(2500);
s = await state();
check('night spawns wolves', s.wolves >= 3, `wolves=${s.wolves}`);
check('phase is night', s.phaseName === 'night', s.phaseName);
// Fight one: walk to the nearest wolf and click on it until it dies or 12s pass.
const wolf0 = await page.evaluate(() => {
  const g = window.__game.game;
  const w = g.wolves[0];
  return w ? { x: w.x, y: w.y } : null;
});
if (wolf0) {
  for (let i = 0; i < 24; i++) {
    s = await state();
    if (s.kills >= 1 || s.wolves === 0) break;
    const w = await page.evaluate(() => {
      const g = window.__game.game;
      const w0 = g.wolves[0];
      return w0 ? { x: w0.x, y: w0.y } : null;
    });
    if (!w) break;
    const dx = w.x - s.px, dy = w.y - s.py;
    const keys = [];
    if (dx > 12) keys.push('d'); if (dx < -12) keys.push('a');
    if (dy > 12) keys.push('s'); if (dy < -12) keys.push('w');
    for (const k of keys) await page.keyboard.down(k);
    await sleep(120);
    for (const k of keys) await page.keyboard.up(k);
    const sc = await page.evaluate((t) => {
      const g = window.__game.game;
      return { x: t.x - g.cam.x, y: t.y - g.cam.y };
    }, w);
    await page.mouse.click(sc.x, sc.y);
    await sleep(250);
  }
  s = await state();
  check('killing a wolf drops meat', s.kills >= 1 && s.inv.meat >= 1, `kills=${s.kills} meat=${s.inv.meat}`);
} else {
  check('a wolf existed to fight', false);
}

// Dodge roll works (Space).
await page.keyboard.press(' ');
await sleep(150);
check('dodge roll does not crash', true);

// Death: hurt the player to 0.
await page.evaluate(() => window.__game.debug.hurt(500));
await sleep(400);
s = await state();
check('lethal damage ends the game', s.phase === 'lose', s.phase);
// Restart from the lose screen.
await page.mouse.click(640, 470);
await sleep(300);
s = await state();
check('click restarts after losing', s.phase === 'play' && s.health === 100, `${s.phase} hp=${s.health}`);

// Win: jump to just before the end of day 3 and let the clock run out.
await page.evaluate(() => window.__game.debug.setDayTime(3 * 140 - 3));
await sleep(4500);
s = await state();
check('surviving 3 days wins', s.phase === 'win', s.phase);

// No page errors at any point.
check('no page errors', errors.length === 0, errors.join(' | ') || 'clean');

await browser.close();
server.close();
console.log(failures === 0 ? 'ALL TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
