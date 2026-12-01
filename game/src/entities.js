// Entities: the player and the Shade Wolves. Movement, combat, wolf AI, dodge roll.
// No drawing here (render.js) and no input reading (main.js passes intent in).
import { CONFIG } from './config.js';
import { clamp, angleTo, dist2 } from './random.js';
import { nearestNode, inFirelight, onSpikes } from './world.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x, y: spawn.y, vx: 0, vy: 0, facing: 1, // 1 right, -1 left
    health: CONFIG.playerHealth, hunger: CONFIG.playerHunger,
    inv: { wood: 0, stone: 0, berries: 2, meat: 0, meal: 0 },
    axeTimer: 0, dodgeTimer: 0, dodgeCd: 0, dodgeX: 0, dodgeY: 0,
    hurtTimer: 0, swingTimer: 0, swingAngle: 0, walkPhase: 0, moving: false,
    torch: false, // carrying a lit torch
    dead: false, kills: 0, gathered: 0, built: 0,
  };
}

export function createWolf(x, y) {
  return { x, y, hp: CONFIG.wolfHealth, maxHp: CONFIG.wolfHealth,
    biteTimer: 0, spikeTimer: 0, hurtTimer: 0, walkPhase: Math.random() * 6,
    state: 'hunt', growled: false, dead: false, angle: 0 };
}

// One axe swing: gather from a node, or hit wolves in range toward the aim angle.
// Returns a list of floating-text / particle events for the loop to show.
export function playerSwing(game, aimAngle) {
  const p = game.player;
  if (p.axeTimer > 0 || p.dead) return [];
  p.axeTimer = CONFIG.axeCooldown;
  p.swingTimer = 0.22;
  p.swingAngle = aimAngle;
  const events = [];
  // Wolves first (they are the danger).
  let hitWolf = false;
  for (const w of game.wolves) {
    if (w.dead) continue;
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d > CONFIG.axeRange + 14) continue;
    const a = angleTo(p.x, p.y, w.x, w.y);
    let diff = Math.abs(a - aimAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.1) continue;
    w.hp -= CONFIG.axeDamage;
    w.hurtTimer = 0.25;
    hitWolf = true;
    events.push({ type: 'hit', x: w.x, y: w.y, text: 'THWACK', color: '#ffd23e' });
    events.push({ type: 'particles', x: w.x, y: w.y, color: '#8a93b8', n: 8 });
    if (w.hp <= 0) {
      w.dead = true;
      p.kills++;
      p.inv.meat += CONFIG.wolfDrop.meat;
      events.push({ type: 'text', x: w.x, y: w.y - 20, text: '+1 Raw Meat', color: '#f4e6c2' });
      events.push({ type: 'particles', x: w.x, y: w.y, color: '#5a6a94', n: 16 });
    }
  }
  if (hitWolf) { game.sfx('hit'); return events; }
  // Otherwise gather from the nearest node in range.
  const node = nearestNode(game.world, p.x, p.y, CONFIG.axeRange + 26);
  if (node) {
    node.hp -= 1;
    events.push({ type: 'particles', x: node.x, y: node.y - 10, color: node.kind === 'tree' ? '#7fae56' : node.kind === 'rock' ? '#b9bec4' : '#d6336c', n: 7 });
    if (node.hp <= 0) {
      const yields = node.kind === 'tree' ? CONFIG.treeYield : node.kind === 'rock' ? CONFIG.rockYield : CONFIG.bushYield;
      for (const [k, v] of Object.entries(yields)) {
        p.inv[k] = (p.inv[k] || 0) + v;
        events.push({ type: 'text', x: node.x, y: node.y - 24, text: `+${v} ${k === 'wood' ? 'Wood' : k === 'stone' ? 'Stone' : 'Berries'}`, color: '#ffe9a8' });
      }
      p.gathered++;
      game.world.nodes.splice(game.world.nodes.indexOf(node), 1);
      game.sfx('pickup');
    } else {
      game.sfx('chop');
    }
    return events;
  }
  game.sfx('swing');
  return events;
}

// Eat berries (key Q) — the cheap food, for when there is no fire.
export function eatBerries(game) {
  const p = game.player;
  if (p.inv.berries <= 0 || p.hunger >= 100 || p.dead) return null;
  p.inv.berries--;
  p.hunger = clamp(p.hunger + CONFIG.berryHunger, 0, 100);
  return { type: 'text', x: p.x, y: p.y - 26, text: `+${CONFIG.berryHunger} hunger`, color: '#9be15d' };
}

export function eatMeal(game) {
  const p = game.player;
  if (p.inv.meal <= 0 || (p.hunger >= 100 && p.health >= 100) || p.dead) return null;
  p.inv.meal--;
  p.hunger = clamp(p.hunger + CONFIG.mealHunger, 0, 100);
  p.health = clamp(p.health + CONFIG.mealHeal, 0, 100);
  return { type: 'text', x: p.x, y: p.y - 26, text: `+${CONFIG.mealHunger} hunger  +${CONFIG.mealHeal} health`, color: '#ffd23e' };
}

// Move the player one step. Returns nothing; mutates player.
export function movePlayer(game, dt, mv) {
  const p = game.player;
  if (p.dead) return;
  p.hurtTimer = Math.max(0, p.hurtTimer - dt);
  p.axeTimer = Math.max(0, p.axeTimer - dt);
  p.swingTimer = Math.max(0, p.swingTimer - dt);
  p.dodgeCd = Math.max(0, p.dodgeCd - dt);
  if (p.dodgeTimer > 0) {
    p.dodgeTimer -= dt;
    p.x += p.dodgeX * CONFIG.dodgeSpeed * dt;
    p.y += p.dodgeY * CONFIG.dodgeSpeed * dt;
  } else if (mv.x !== 0 || mv.y !== 0) {
    p.x += mv.x * CONFIG.playerSpeed * dt;
    p.y += mv.y * CONFIG.playerSpeed * dt;
    p.facing = mv.x < 0 ? -1 : mv.x > 0 ? 1 : p.facing;
    p.walkPhase += dt * 11;
    p.moving = true;
  } else {
    p.moving = false;
  }
  const half = CONFIG.worldSize;
  p.x = clamp(p.x, 60, half - 60);
  p.y = clamp(p.y, 60, half - 60);
}

export function startDodge(game, mv) {
  const p = game.player;
  if (p.dodgeCd > 0 || p.dodgeTimer > 0 || p.dead) return false;
  const dx = mv.x !== 0 || mv.y !== 0 ? mv.x : p.facing;
  const dy = mv.x !== 0 || mv.y !== 0 ? mv.y : 0;
  p.dodgeX = dx; p.dodgeY = dy;
  p.dodgeTimer = CONFIG.dodgeTime;
  p.dodgeCd = CONFIG.dodgeCooldown;
  return true;
}

// Wolf update: chase the player, avoid firelight and spikes, bite on contact.
export function updateWolf(game, w, dt) {
  const p = game.player;
  if (w.dead) return;
  w.hurtTimer = Math.max(0, w.hurtTimer - dt);
  w.biteTimer = Math.max(0, w.biteTimer - dt);
  w.spikeTimer = Math.max(0, w.spikeTimer - dt);
  w.walkPhase += dt * 9;
  const d = Math.hypot(p.x - w.x, p.y - w.y);
  const fire = inFirelight(game.world, w.x, w.y);
  const spikes = onSpikes(game.world, w.x, w.y);
  if (spikes && w.spikeTimer <= 0) {
    w.hp -= CONFIG.spikeDamage;
    w.spikeTimer = 0.8;
    w.hurtTimer = 0.3;
    if (w.hp <= 0) { w.dead = true; p.kills++; p.inv.meat += CONFIG.wolfDrop.meat; return; }
  }
  // Wolves will not step into firelight: circle at its edge instead.
  let tx = p.x, ty = p.y;
  if (fire) {
    const a = Math.atan2(w.y - fire.y, w.x - fire.x);
    tx = fire.x + Math.cos(a) * (CONFIG.campfireLight + 26);
    ty = fire.y + Math.sin(a) * (CONFIG.campfireLight + 26);
  }
  const a = angleTo(w.x, w.y, tx, ty);
  w.angle = a;
  const step = CONFIG.wolfSpeed * dt;
  const nx = w.x + Math.cos(a) * step;
  const ny = w.y + Math.sin(a) * step;
  // Do not cross spikes.
  if (!onSpikes(game.world, nx, ny)) { w.x = nx; w.y = ny; }
  w.x = clamp(w.x, 40, CONFIG.worldSize - 40);
  w.y = clamp(w.y, 40, CONFIG.worldSize - 40);
  if (!w.growled && d < 420) { w.growled = true; game.sfx('growl'); }
  // Bite when close to the player (and not dodging through).
  if (d < 34 && w.biteTimer <= 0 && p.dodgeTimer <= 0 && !p.dead) {
    w.biteTimer = CONFIG.wolfBiteCooldown;
    if (damagePlayer(game, CONFIG.wolfDamage)) {
      game.phase = 'lose';
      game.sfx('lose');
    }
    p.hurtTimer = 0.5;
    game.shake(7);
    game.sfx('hurt');
  }
}

// Hurt the player from the world (starvation). Returns true if it killed them.
export function damagePlayer(game, amount) {
  const p = game.player;
  if (p.dead) return false;
  p.health -= amount;
  if (p.health <= 0) { p.health = 0; p.dead = true; return true; }
  return false;
}

// Nearest interactable: a node in reach (for the E key / hint text).
export function nearestInteractable(game) {
  const p = game.player;
  return nearestNode(game.world, p.x, p.y, CONFIG.axeRange + 26);
}
