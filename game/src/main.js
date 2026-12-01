// Ember Isle — game loop, state machine, day/night cycle, camera, effects.
// Wires input + entities + craft + audio + render together. No drawing here
// (render.js) and no file I/O.
import { CONFIG } from './config.js';
import { clamp } from './random.js';
import { createWorld, nearestNode, inFirelight } from './world.js';
import { createInput, consumePressed, moveVector } from './input.js';
import { createPlayer, createWolf, playerSwing, movePlayer, startDodge, updateWolf, damagePlayer, eatBerries, eatMeal } from './entities.js';
import { craft } from './craft.js';
import { ensureAudio, playSfx, setMuted, isMuted } from './audio.js';
import { drawWorld, drawPlayer, drawWolf, drawAtmosphere, drawEffects, drawHUD, drawTitle, drawEnd } from './render.js';
import { applyShot } from './shots.js';

const PARTS = [
  { name: 'day', len: CONFIG.dayLength },
  { name: 'dusk', len: CONFIG.duskLength },
  { name: 'night', len: CONFIG.nightLength },
  { name: 'dawn', len: CONFIG.dawnLength },
];
const CYCLE = PARTS.reduce((s, p) => s + p.len, 0);

export function createGame(canvas, seed) {
  const game = {
    canvas, ctx: canvas.getContext('2d'),
    world: createWorld(seed),
    player: null,
    wolves: [],
    phase: 'title', // title | play | win | lose
    paused: false,
    day: 1,
    dayTime: 0, // seconds into the current 3-day run
    phaseName: 'day',
    phaseInPart: 0,
    isNight: false,
    cam: { x: 0, y: 0, w: CONFIG.viewW, h: CONFIG.viewH },
    effects: [],
    toast: '', toastTimer: 0,
    objective: '',
    shakeMag: 0,
    wolvesSpawnedTonight: 0,
    nightCount: 0,
    muted: false,
    shotMode: null,
    sfx(name) { playSfx(name); },
    shake(m) { this.shakeMag = Math.max(this.shakeMag, m); },
  };
  game.player = createPlayer(game.world.spawn);
  return game;
}

function partAt(dayTime) {
  const t = dayTime % CYCLE;
  let acc = 0;
  for (const p of PARTS) {
    if (t < acc + p.len) return { name: p.name, inPart: (t - acc) / p.len, partStart: acc };
    acc += p.len;
  }
  return { name: 'day', inPart: 0, partStart: 0 };
}

function spawnNightWolves(game) {
  const p = game.player;
  const count = CONFIG.wolfSpawnPerNight + (game.day - 1);
  const size = CONFIG.worldSize;
  for (let i = 0; i < count; i++) {
    // Spawn at a random edge point, at least 480px from the player.
    let x = 0, y = 0, tries = 0;
    do {
      const edge = Math.floor(Math.random() * 4);
      if (edge === 0) { x = 60 + Math.random() * (size - 120); y = 60; }
      else if (edge === 1) { x = 60 + Math.random() * (size - 120); y = size - 60; }
      else if (edge === 2) { x = 60; y = 60 + Math.random() * (size - 120); }
      else { x = size - 60; y = 60 + Math.random() * (size - 120); }
      tries++;
    } while (Math.hypot(x - p.x, y - p.y) < 480 && tries < 20);
    game.wolves.push(createWolf(x, y));
  }
  game.wolvesSpawnedTonight = count;
  game.nightCount++;
  game.toast = 'Night falls — the Shade Wolves hunt!';
  game.toastTimer = 3;
  playSfx('growl');
}

function addText(game, text, x, y, color) {
  game.effects.push({ type: 'text', text, x, y, color: color || '#ffe9a8', life: 1.4 });
}

function addParticles(game, x, y, color, n) {
  const parts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + game.world.time;
    parts.push({ x, y, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 - 20, life: 0.7, color });
  }
  game.effects.push({ type: 'particles', parts });
}

function updateEffects(game, dt) {
  for (const e of game.effects) {
    if (e.type === 'text') { e.y -= 22 * dt; e.life -= dt; }
    else {
      for (const pt of e.parts) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 60 * dt; pt.life -= dt * 1.4; }
      e.parts = e.parts.filter((pt) => pt.life > 0);
      if (e.parts.length === 0) e.life = 0;
    }
  }
  game.effects = game.effects.filter((e) => (e.type === 'text' ? e.life > 0 : e.parts.length > 0));
}

function updateObjective(game) {
  const p = game.player;
  const hasFire = game.world.buildings.some((b) => b.kind === 'campfire');
  if (game.phase !== 'play') { game.objective = ''; return; }
  if (!hasFire && !game.isNight) game.objective = 'Gather wood + stone, then press 1 to build a campfire';
  else if (!hasFire && game.isNight) game.objective = 'Night! No fire — run, dodge, and survive till dawn';
  else if (game.isNight) game.objective = 'Hold the light — dawn is coming';
  else if (game.day >= CONFIG.winDays) game.objective = 'Last day — see the dawn and you are free';
  else game.objective = `Survive ${CONFIG.winDays} days — Day ${game.day} of ${CONFIG.winDays}`;
}

function step(game, dt, input) {
  const p = game.player;
  game.world.time += dt;
  // Weather: rain comes and goes on a slow timer.
  if (!game.shotMode) {
    game.world.rainTimer -= dt;
    if (game.world.rainTimer <= 0) {
      game.world.rain = game.world.rain > 0.5 ? 0 : 1;
      game.world.rainTimer = 25 + Math.random() * 50;
    }
  }
  // Day cycle.
  const prevPhase = game.phaseName;
  game.dayTime += dt;
  const part = partAt(game.dayTime);
  game.phaseName = part.name;
  game.phaseInPart = part.inPart;
  game.isNight = part.name === 'night';
  game.day = Math.min(CONFIG.winDays, Math.floor(game.dayTime / CYCLE) + 1);
  if (prevPhase !== 'night' && part.name === 'night') spawnNightWolves(game);
  if (prevPhase === 'night' && part.name === 'dawn') playSfx('dawn');
  // Win: three full days survived.
  if (game.dayTime >= CONFIG.winDays * CYCLE) {
    game.phase = 'win';
    playSfx('win');
    return;
  }
  // Hunger + starvation + fire healing.
  const drain = (game.isNight ? CONFIG.hungerDrainNight : CONFIG.hungerDrainDay) * (game.world.rain > 0.5 ? 1.15 : 1);
  p.hunger = clamp(p.hunger - drain * dt, 0, 100);
  if (p.hunger <= 0) {
    if (damagePlayer(game, CONFIG.starveDamage * dt)) { game.phase = 'lose'; playSfx('lose'); return; }
  }
  const fire = inFirelight(game.world, p.x, p.y);
  if (fire && p.health < 100) p.health = clamp(p.health + CONFIG.fireHeal * dt, 0, 100);
  // Input -> intent.
  const pressed = consumePressed(input);
  const mv = moveVector(input);
  // Mouse world position (camera-relative).
  input.mouse.worldX = input.mouse.x + game.cam.x;
  input.mouse.worldY = input.mouse.y + game.cam.y;
  if (input.mouse.clicked) {
    input.mouse.clicked = false;
    if (game.phase === 'play') {
      const a = Math.atan2(input.mouse.worldY - p.y, input.mouse.worldX - p.x);
      const evs = playerSwing(game, a);
      for (const e of evs) {
        if (e.type === 'text') addText(game, e.text, e.x, e.y, e.color);
        else if (e.type === 'particles') addParticles(game, e.x, e.y, e.color, e.n);
        else if (e.type === 'hit') { addText(game, e.text, e.x, e.y, e.color); }
      }
    }
  }
  if (pressed.has(' ')) startDodge(game, mv);
  if (pressed.has('q')) { const e = eatBerries(game); if (e) addText(game, e.text, e.x, e.y, e.color); }
  if (pressed.has('e')) {
    const node = nearestNode(game.world, p.x, p.y, CONFIG.axeRange + 26);
    if (node) {
      const a = Math.atan2(node.y - p.y, node.x - p.x);
      const evs = playerSwing(game, a);
      for (const e of evs) {
        if (e.type === 'text') addText(game, e.text, e.x, e.y, e.color);
        else if (e.type === 'particles') addParticles(game, e.x, e.y, e.color, e.n);
      }
    }
  }
  if (pressed.has('m')) { game.muted = !game.muted; setMuted(game.muted); }
  if (pressed.has('p')) game.paused = !game.paused;
  for (const r of CONFIG.recipes) {
    if (pressed.has(r.key)) {
      const res = craft(game, r.id);
      if (res.msg) { game.toast = res.msg; game.toastTimer = 2.2; }
      if (res.event) addText(game, res.event.text, res.event.x, res.event.y, res.event.color);
    }
  }
  // Eat a cooked meal with C.
  if (pressed.has('c')) { const e = eatMeal(game); if (e) addText(game, e.text, e.x, e.y, e.color); }
  movePlayer(game, dt, mv);
  // Wolves.
  for (const w of game.wolves) updateWolf(game, w, dt);
  game.wolves = game.wolves.filter((w) => !w.dead);
  // Trickle spawn during long nights.
  if (game.isNight && game.wolves.length < 2 && game.phaseInPart > 0.3 && game.phaseInPart < 0.85 && !game.shotMode) {
    const a = Math.random() * Math.PI * 2;
    const x = clamp(p.x + Math.cos(a) * 620, 60, CONFIG.worldSize - 60);
    const y = clamp(p.y + Math.sin(a) * 620, 60, CONFIG.worldSize - 60);
    game.wolves.push(createWolf(x, y));
  }
  // Birds drift.
  for (const b of game.world.birds) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < 60 || b.x > CONFIG.worldSize - 60) b.vx *= -1;
    if (b.y < 60 || b.y > CONFIG.worldSize - 60) b.vy *= -1;
  }
  // Camera: follow the player, lead slightly toward the mouse.
  const leadX = clamp((input.mouse.x - CONFIG.viewW / 2) * 0.08, -40, 40);
  const leadY = clamp((input.mouse.y - CONFIG.viewH / 2) * 0.08, -30, 30);
  const tx = clamp(p.x - CONFIG.viewW / 2 + leadX, 0, CONFIG.worldSize - CONFIG.viewW);
  const ty = clamp(p.y - CONFIG.viewH / 2 + leadY, 0, CONFIG.worldSize - CONFIG.viewH);
  game.cam.x += (tx - game.cam.x) * Math.min(1, dt * 6);
  game.cam.y += (ty - game.cam.y) * Math.min(1, dt * 6);
  game.shakeMag = Math.max(0, game.shakeMag - dt * 26);
  game.toastTimer = Math.max(0, game.toastTimer - dt);
  updateEffects(game, dt);
  updateObjective(game);
}

function render(game) {
  const { ctx } = game;
  const W = CONFIG.viewW, H = CONFIG.viewH;
  // Page background = deep water (the island floats in it).
  ctx.fillStyle = CONFIG.palette.deepWater;
  ctx.fillRect(0, 0, W, H);
  const shx = game.shakeMag > 0 ? (Math.random() - 0.5) * game.shakeMag : 0;
  const shy = game.shakeMag > 0 ? (Math.random() - 0.5) * game.shakeMag : 0;
  ctx.save();
  ctx.translate(-Math.round(game.cam.x + shx), -Math.round(game.cam.y + shy));
  drawWorld(ctx, game, game.cam);
  // Entities sorted by y so nearer things overlap right.
  const drawables = [];
  for (const w of game.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, game.world.time) });
  drawables.push({ y: game.player.y, fn: () => drawPlayer(ctx, game.player, game.world.time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();
  drawEffects(ctx, game);
  ctx.restore();
  drawAtmosphere(ctx, game);
  if (game.phase === 'play') drawHUD(ctx, game);
  else if (game.phase === 'title') drawTitle(ctx, game);
  else if (game.phase === 'win') drawEnd(ctx, game, true);
  else if (game.phase === 'lose') drawEnd(ctx, game, false);
}

function restart(game) {
  const seed = game.world.seed;
  const fresh = createGame(game.canvas, seed);
  Object.assign(game, fresh);
  game.phase = 'play';
}

export function boot() {
  const params = new URLSearchParams(window.location.search);
  const seed = parseInt(params.get('seed') || '1', 10) || 1;
  const canvas = document.getElementById('game');
  canvas.width = CONFIG.viewW;
  canvas.height = CONFIG.viewH;
  const game = createGame(canvas, seed);
  const input = createInput(canvas);
  // Debug/test handle (used by the autoplay test and the screenshot driver).
  window.__game = {
    game,
    state: () => ({
      phase: game.phase, day: game.day, phaseName: game.phaseName,
      health: game.player.health, hunger: game.player.hunger,
      inv: { ...game.player.inv }, wolves: game.wolves.length,
      kills: game.player.kills, gathered: game.player.gathered, built: game.player.built,
      buildings: game.world.buildings.map((b) => b.kind),
      px: game.player.x, py: game.player.y,
    }),
    debug: {
      setDayTime: (t) => { game.dayTime = t; },
      spawnWolf: (x, y) => { game.wolves.push(createWolf(x, y)); },
      give: (k, v) => { game.player.inv[k] = (game.player.inv[k] || 0) + v; },
      hurt: (v) => {
        if (damagePlayer(game, v)) { game.phase = 'lose'; playSfx('lose'); }
      },
    },
  };
  const shotName = params.get('shot');
  if (shotName) {
    game.shotMode = shotName;
    game.phase = 'play';
    applyShot(game, shotName);
    // Fixed-step the simulation so the frame is deterministic, then render once.
    for (let i = 0; i < 30; i++) step(game, 1 / 60, input);
    render(game);
    document.title = 'shot-ready';
    return;
  }
  // Click handling for title / end screens.
  canvas.addEventListener('mousedown', () => {
    ensureAudio();
    if (game.phase === 'title') { game.phase = 'play'; playSfx('click'); }
    else if (game.phase === 'win' || game.phase === 'lose') { restart(game); playSfx('click'); }
  });
  window.addEventListener('keydown', (e) => {
    if ((game.phase === 'win' || game.phase === 'lose') && e.key.toLowerCase() === 'r') restart(game);
    if (game.phase === 'title' && (e.key === 'Enter' || e.key === ' ')) { ensureAudio(); game.phase = 'play'; }
  });
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!game.paused && game.phase === 'play') step(game, dt, input);
    else if (game.phase === 'title') { game.world.time += dt; }
    render(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
