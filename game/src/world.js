// World generation and world state: terrain, resource nodes, buildings, weather.
// The island is a seeded scatter of trees, rocks, bushes and a pond; nothing here
// draws anything (render.js owns drawing) and nothing here reads input.
import { CONFIG } from './config.js';
import { mulberry32, range } from './random.js';

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const size = CONFIG.worldSize;
  const margin = 120;
  const nodes = [];
  const scatter = (kind, count, minR) => {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = range(rng, margin, size - margin);
      const y = range(rng, margin, size - margin);
      // keep the spawn clearing and the pond clear
      if (Math.hypot(x - size / 2, y - size / 2) < 190) continue;
      if (Math.hypot(x - size * 0.72, y - size * 0.30) < 150) continue;
      if (nodes.some((n) => Math.hypot(n.x - x, n.y - y) < minR)) continue;
      nodes.push({ kind, x, y, hp: kind === 'tree' ? CONFIG.treeHits : kind === 'rock' ? CONFIG.rockHits : CONFIG.bushHits,
        maxHp: kind === 'tree' ? CONFIG.treeHits : kind === 'rock' ? CONFIG.rockHits : CONFIG.bushHits,
        sway: rng() * Math.PI * 2, id: nodes.length });
      placed++;
    }
  };
  scatter('tree', CONFIG.trees, 70);
  scatter('rock', CONFIG.rocks, 80);
  scatter('bush', CONFIG.bushes, 60);

  const flowers = [];
  for (let i = 0; i < CONFIG.flowers; i++) {
    flowers.push({ x: range(rng, margin, size - margin), y: range(rng, margin, size - margin),
      hue: ['#e86a92', '#f2d06b', '#ffffff'][Math.floor(rng() * 3)], ph: rng() * Math.PI * 2 });
  }
  const birds = [];
  for (let i = 0; i < CONFIG.birds; i++) {
    birds.push({ x: range(rng, margin, size - margin), y: range(rng, margin, size - margin),
      vx: range(rng, 12, 30) * (rng() < 0.5 ? -1 : 1), vy: range(rng, -8, 8), ph: rng() * Math.PI * 2 });
  }
  return {
    seed, size, nodes, flowers, birds,
    pond: { x: size * 0.72, y: size * 0.30, r: 120 },
    spawn: { x: size / 2, y: size / 2 },
    buildings: [], // {kind:'campfire'|'torch'|'spikes', x, y, lit, angle}
    rain: 0, // 0..1 rain strength, set by the loop
    rainTimer: range(rng, 25, 60), // seconds until weather changes
    time: 0, // seconds since run start (drives clouds/birds)
  };
}

// Nearest node of any gatherable kind within reach of (x, y).
export function nearestNode(world, x, y, reach) {
  let best = null, bestD = reach * reach;
  for (const n of world.nodes) {
    const dx = n.x - x, dy = n.y - y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

// A building of the given kind within radius r of (x, y), or null.
export function nearestBuilding(world, kind, x, y, r) {
  let best = null, bestD = r * r;
  for (const b of world.buildings) {
    if (kind && b.kind !== kind) continue;
    const dx = b.x - x, dy = b.y - y, d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

// Is (x, y) inside any campfire's light?
export function inFirelight(world, x, y) {
  for (const b of world.buildings) {
    if (b.kind === 'campfire' && b.lit) {
      const dx = b.x - x, dy = b.y - y;
      if (dx * dx + dy * dy < CONFIG.campfireLight * CONFIG.campfireLight) return b;
    }
    if (b.kind === 'torch') {
      const dx = b.x - x, dy = b.y - y;
      if (dx * dx + dy * dy < CONFIG.torchLight * CONFIG.torchLight) return b;
    }
  }
  return null;
}

// Is (x, y) blocked by spikes (wolves may not cross)?
export function onSpikes(world, x, y) {
  for (const b of world.buildings) {
    if (b.kind !== 'spikes') continue;
    if (Math.abs(b.x - x) < 34 && Math.abs(b.y - y) < 34) return b;
  }
  return null;
}
