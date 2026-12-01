// Deterministic screenshot setups. One job: put the game into a fixed, readable
// state for each named shot (?shot=cover|night|build|victory&seed=1) so the
// screenshots are reproducible and each shows a different face of the game.
// No randomness here: every position is derived from the seeded world.
import { CONFIG } from './config.js';
import { createWolf } from './entities.js';

const PARTS = [
  { name: 'day', len: CONFIG.dayLength },
  { name: 'dusk', len: CONFIG.duskLength },
  { name: 'night', len: CONFIG.nightLength },
  { name: 'dawn', len: CONFIG.dawnLength },
];
const CYCLE = PARTS.reduce((s, p) => s + p.len, 0);

// Which part of the day is this dayTime in? The loop derives phaseName from
// dayTime on every step, so a shot must start with phaseName already matching
// its dayTime — otherwise the first step sees a fake day->night transition
// and spawns random wolves, which breaks screenshot determinism.
function syncPhase(game) {
  const t = game.dayTime % CYCLE;
  let acc = 0;
  for (const p of PARTS) {
    if (t < acc + p.len) {
      game.phaseName = p.name;
      game.phaseInPart = (t - acc) / p.len;
      game.isNight = p.name === 'night';
      return;
    }
    acc += p.len;
  }
}

function dayTimeFor(part, frac) {
  const starts = { day: 0, dusk: CONFIG.dayLength, night: CONFIG.dayLength + CONFIG.duskLength,
    dawn: CONFIG.dayLength + CONFIG.duskLength + CONFIG.nightLength };
  const lens = { day: CONFIG.dayLength, dusk: CONFIG.duskLength, night: CONFIG.nightLength, dawn: CONFIG.dawnLength };
  return starts[part] + lens[part] * frac;
}

function placePlayerNear(game, x, y) {
  game.player.x = x;
  game.player.y = y;
  game.cam.x = Math.max(0, Math.min(CONFIG.worldSize - CONFIG.viewW, x - CONFIG.viewW / 2));
  game.cam.y = Math.max(0, Math.min(CONFIG.worldSize - CONFIG.viewH, y - CONFIG.viewH / 2));
}

function addBuilding(game, kind, x, y) {
  game.world.buildings.push({ kind, x, y, lit: true, angle: 0, flicker: 1.3 });
}

// A fixed wolf placed at a deterministic offset from the player.
function addWolfAt(game, dx, dy, hp) {
  const w = createWolf(game.player.x + dx, game.player.y + dy);
  w.walkPhase = 1.0;
  if (hp) w.hp = hp;
  game.wolves.push(w);
  return w;
}

export function applyShot(game, name) {
  const p = game.player;
  const W = game.world;
  W.time = 42; // fixed clock so fire flicker / sway is identical every run
  W.rain = 0;
  game.toast = '';
  game.toastTimer = 0;
  // Every branch below sets dayTime; syncPhase runs at the end so the first
  // stepped frame sees no phase transition (see syncPhase).
  if (name === 'cover') {
    // Mid-day: Ash chopping a tree beside a new campfire, wolf prowling at the
    // tree line, HUD full, inventory stocked. The whole game in one frame.
    game.dayTime = dayTimeFor('day', 0.45);
    game.day = 1;
    p.inv = { wood: 8, stone: 5, berries: 4, meat: 0, meal: 1 };
    p.health = 100; p.hunger = 82;
    const trees = W.nodes.filter((n) => n.kind === 'tree');
    let node = trees[0];
    let bestD = Infinity;
    for (const t of trees) {
      const d = Math.hypot(t.x - W.spawn.x, t.y - W.spawn.y);
      if (d < bestD) { bestD = d; node = t; }
    }
    placePlayerNear(game, node.x - 44, node.y + 10);
    p.facing = 1;
    p.swingTimer = 0.12;
    p.swingAngle = 0;
    node.hp = 1; // one hit from falling: the pips show, the yield is near
    addBuilding(game, 'campfire', p.x + 150, p.y + 90);
    addBuilding(game, 'torch', p.x + 210, p.y - 40);
    addBuilding(game, 'spikes', p.x - 170, p.y - 120);
    addWolfAt(game, 430, -160, 3);
    game.effects.push({ type: 'text', text: '+3 Wood', x: node.x, y: node.y - 24, color: '#ffe9a8', life: 1.4 });
    game.toast = 'Gather wood + stone, then press 1 to build a campfire';
    game.toastTimer = 5;
  } else if (name === 'night') {
    // Deep night: Ash by the campfire, wolves circling outside the light.
    game.dayTime = dayTimeFor('night', 0.5);
    game.day = 1;
    p.inv = { wood: 3, stone: 2, berries: 2, meat: 2, meal: 1 };
    p.health = 74; p.hunger = 58;
    placePlayerNear(game, W.spawn.x, W.spawn.y);
    addBuilding(game, 'campfire', p.x + 40, p.y + 60);
    addBuilding(game, 'torch', p.x - 120, p.y + 40);
    addBuilding(game, 'torch', p.x + 160, p.y - 90);
    addBuilding(game, 'spikes', p.x - 190, p.y - 60);
    addBuilding(game, 'spikes', p.x - 190, p.y + 10);
    addWolfAt(game, 240, -140, 3);
    addWolfAt(game, -260, 60, 2);
    addWolfAt(game, 120, 260, 3);
    addWolfAt(game, -300, -180, 3);
    game.toast = 'Night falls — the Shade Wolves hunt!';
    game.toastTimer = 5;
  } else if (name === 'build') {
    // Morning of day 2: a little homestead — campfire, spike wall, torches — and a
    // stocked inventory with the crafting bar in focus.
    game.dayTime = CYCLE + dayTimeFor('day', 0.2);
    game.day = 2;
    p.inv = { wood: 12, stone: 6, berries: 5, meat: 1, meal: 2 };
    p.health = 92; p.hunger = 76;
    placePlayerNear(game, W.spawn.x, W.spawn.y);
    addBuilding(game, 'campfire', p.x + 30, p.y + 70);
    addBuilding(game, 'spikes', p.x - 120, p.y - 40);
    addBuilding(game, 'spikes', p.x - 120, p.y + 30);
    addBuilding(game, 'spikes', p.x - 120, p.y + 100);
    addBuilding(game, 'torch', p.x + 130, p.y - 60);
    addBuilding(game, 'torch', p.x + 130, p.y + 120);
    game.effects.push({ type: 'text', text: 'Spike Wall!', x: p.x - 120, y: p.y - 70, color: '#ffe9a8', life: 1.4 });
    game.toast = 'Campfire built! The light holds the wolves back';
    game.toastTimer = 5;
  } else if (name === 'victory') {
    // The win screen over a dawn world: proof the game can be completed.
    game.dayTime = 2 * CYCLE + dayTimeFor('dawn', 0.9);
    game.day = 3;
    p.inv = { wood: 4, stone: 3, berries: 6, meat: 0, meal: 3 };
    p.health = 88; p.hunger = 70;
    p.kills = 7; p.gathered = 24; p.built = 6;
    placePlayerNear(game, W.spawn.x, W.spawn.y);
    addBuilding(game, 'campfire', p.x + 40, p.y + 60);
    addBuilding(game, 'torch', p.x - 110, p.y + 30);
    game.phase = 'win';
  }
  syncPhase(game);
}
