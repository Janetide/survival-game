// Rendering: everything the eye sees. One job: draw the world, the creatures,
// the light and the HUD on the canvas. No game logic here; it only reads state.
import { CONFIG, ITEM_NAMES, ITEM_COLORS } from './config.js';
import { clamp } from './random.js';
import { inFirelight } from './world.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = CONFIG.palette.hudPanel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = CONFIG.palette.hudEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

// --- world ---

export function drawWorld(ctx, game, cam) {
  const { world } = game;
  const size = CONFIG.worldSize;
  const t = world.time;
  // Grass base: two close greens so the checker reads as texture, not tiles,
  // plus a deterministic speckle of darker blades per tile.
  const tile = CONFIG.tile;
  const x0 = Math.max(0, Math.floor(cam.x / tile) * tile);
  const y0 = Math.max(0, Math.floor(cam.y / tile) * tile);
  const x1 = Math.min(size, cam.x + cam.w + tile);
  const y1 = Math.min(size, cam.y + cam.h + tile);
  for (let y = y0; y < y1; y += tile) {
    for (let x = x0; x < x1; x += tile) {
      const shade = ((x / tile + y / tile) % 2 === 0) ? CONFIG.palette.grassA : '#67a047';
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, tile, tile);
      // Speckles: hash the tile so they never move.
      const h = (x * 7 + y * 13) % 5;
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(x + 8 + h * 6, y + 12 + h * 4, 2, 5);
      ctx.fillRect(x + 30 - h * 3, y + 26 + h * 2, 2, 5);
    }
  }
  // Sandy rim (beach) around the island edge.
  ctx.strokeStyle = CONFIG.palette.sand;
  ctx.lineWidth = 90;
  ctx.strokeRect(45, 45, size - 90, size - 90);
  // Water outside the island.
  ctx.fillStyle = CONFIG.palette.deepWater;
  ctx.fillRect(cam.x - 4, cam.y - 4, 0, 0); // no-op, water is the page background
  // Pond.
  ctx.fillStyle = CONFIG.palette.water;
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.r, world.pond.r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(world.pond.x - 24, world.pond.y - 18, 52, 16, -0.3, 0, Math.PI * 2);
  ctx.fill();
  // Flowers.
  for (const f of world.flowers) {
    if (f.x < cam.x - 20 || f.x > cam.x + cam.w + 20 || f.y < cam.y - 20 || f.y > cam.y + cam.h + 20) continue;
    const bob = Math.sin(t * 1.4 + f.ph) * 1.5;
    ctx.fillStyle = f.hue;
    ctx.beginPath();
    ctx.arc(f.x, f.y + bob, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f6b2f';
    ctx.fillRect(f.x - 0.8, f.y + bob, 1.6, 6);
  }
  // Resource nodes (sorted with entities by y in the entity pass; draw trunks here).
  for (const n of world.nodes) {
    if (n.x < cam.x - 80 || n.x > cam.x + cam.w + 80 || n.y < cam.y - 80 || n.y > cam.y + cam.h + 80) continue;
    if (n.kind === 'tree') drawTree(ctx, n, t);
    else if (n.kind === 'rock') drawRock(ctx, n);
    else drawBush(ctx, n, t);
  }
  // Buildings.
  for (const b of world.buildings) {
    if (b.kind === 'campfire') drawCampfire(ctx, b, t);
    else if (b.kind === 'torch') drawTorch(ctx, b, t);
    else drawSpikes(ctx, b);
  }
  // Birds (day only).
  if (game.phase < 0.75) {
    ctx.strokeStyle = '#3a3a3a';
    ctx.lineWidth = 2;
    for (const b of world.birds) {
      if (b.x < cam.x - 20 || b.x > cam.x + cam.w + 20 || b.y < cam.y - 20 || b.y > cam.y + cam.h + 20) continue;
      const flap = Math.sin(t * 6 + b.ph) * 4;
      ctx.beginPath();
      ctx.moveTo(b.x - 8, b.y + flap);
      ctx.quadraticCurveTo(b.x, b.y - 3, b.x + 8, b.y + flap);
      ctx.stroke();
    }
  }
}

function drawTree(ctx, n, t) {
  const sway = Math.sin(t * 0.9 + n.sway) * 2;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(n.x + 6, n.y + 4, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
  // Trunk.
  ctx.fillStyle = '#7a4a26';
  ctx.fillRect(n.x - 5, n.y - 16, 10, 20);
  // Canopy: three circles, hurt state thins it.
  const thin = n.hp / n.maxHp;
  ctx.fillStyle = '#3f7a2e';
  ctx.beginPath(); ctx.arc(n.x + sway, n.y - 34, 22 * thin + 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4c8f36';
  ctx.beginPath(); ctx.arc(n.x - 12 + sway, n.y - 22, 14 * thin + 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(n.x + 12 + sway, n.y - 22, 14 * thin + 4, 0, Math.PI * 2); ctx.fill();
  // Hit pips.
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < n.hp; i++) ctx.fillRect(n.x - 12 + i * 10, n.y + 10, 7, 7);
  }
}

function drawRock(ctx, n) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(n.x + 5, n.y + 6, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8d9299';
  ctx.beginPath();
  ctx.moveTo(n.x - 20, n.y + 8); ctx.lineTo(n.x - 12, n.y - 16);
  ctx.lineTo(n.x + 8, n.y - 20); ctx.lineTo(n.x + 20, n.y + 2); ctx.lineTo(n.x + 10, n.y + 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aab0b8';
  ctx.beginPath();
  ctx.moveTo(n.x - 12, n.y - 16); ctx.lineTo(n.x + 8, n.y - 20); ctx.lineTo(n.x + 2, n.y - 4); ctx.lineTo(n.x - 8, n.y - 2);
  ctx.closePath(); ctx.fill();
  if (n.hp < n.maxHp) {
    ctx.fillStyle = '#ffd23e';
    for (let i = 0; i < n.hp; i++) ctx.fillRect(n.x - 14 + i * 9, n.y + 14, 6, 6);
  }
}

function drawBush(ctx, n, t) {
  const sway = Math.sin(t * 1.3 + n.sway) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath(); ctx.ellipse(n.x + 4, n.y + 5, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e6b2f';
  ctx.beginPath(); ctx.arc(n.x - 8 + sway, n.y - 6, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(n.x + 8 + sway, n.y - 6, 11, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(n.x + sway, n.y - 14, 12, 0, Math.PI * 2); ctx.fill();
  // Berries.
  ctx.fillStyle = '#d6336c';
  const berries = Math.ceil((n.hp / n.maxHp) * 5);
  for (let i = 0; i < berries; i++) {
    const bx = n.x - 10 + (i % 3) * 9 + sway;
    const by = n.y - 16 + Math.floor(i / 3) * 9;
    ctx.beginPath(); ctx.arc(bx, by, 2.6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCampfire(ctx, b, t) {
  const fl = 1 + Math.sin(t * 9 + b.flicker) * 0.12 + Math.sin(t * 23 + b.flicker) * 0.06;
  // Stone ring.
  ctx.fillStyle = '#8d9299';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 16, b.y + Math.sin(a) * 10, 5, 0, Math.PI * 2); ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(b.x - 10, b.y + 6); ctx.lineTo(b.x + 10, b.y - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x + 10, b.y + 6); ctx.lineTo(b.x - 10, b.y - 4); ctx.stroke();
  if (!b.lit) return;
  // Flame.
  ctx.fillStyle = CONFIG.palette.fire;
  ctx.beginPath();
  ctx.moveTo(b.x - 9, b.y - 2);
  ctx.quadraticCurveTo(b.x - 12, b.y - 22 * fl, b.x, b.y - 30 * fl);
  ctx.quadraticCurveTo(b.x + 12, b.y - 22 * fl, b.x + 9, b.y - 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CONFIG.palette.fireCore;
  ctx.beginPath();
  ctx.moveTo(b.x - 5, b.y - 2);
  ctx.quadraticCurveTo(b.x - 6, b.y - 14 * fl, b.x, b.y - 19 * fl);
  ctx.quadraticCurveTo(b.x + 6, b.y - 14 * fl, b.x + 5, b.y - 2);
  ctx.closePath(); ctx.fill();
  // Glow.
  const g = ctx.createRadialGradient(b.x, b.y - 8, 8, b.x, b.y - 8, 70 * fl);
  g.addColorStop(0, 'rgba(255,170,60,0.30)');
  g.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y - 8, 70 * fl, 0, Math.PI * 2); ctx.fill();
}

function drawTorch(ctx, b, t) {
  const fl = 1 + Math.sin(t * 11 + b.flicker) * 0.15;
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(b.x - 2, b.y - 14, 4, 16);
  ctx.fillStyle = CONFIG.palette.fire;
  ctx.beginPath(); ctx.arc(b.x, b.y - 18, 6 * fl, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = CONFIG.palette.fireCore;
  ctx.beginPath(); ctx.arc(b.x, b.y - 18, 3 * fl, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(b.x, b.y - 18, 4, b.x, b.y - 18, 40);
  g.addColorStop(0, 'rgba(255,170,60,0.25)');
  g.addColorStop(1, 'rgba(255,170,60,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y - 18, 40, 0, Math.PI * 2); ctx.fill();
}

function drawSpikes(ctx, b) {
  ctx.fillStyle = '#7a4a26';
  ctx.fillRect(b.x - 24, b.y - 6, 48, 10);
  ctx.fillStyle = '#d8c9a3';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(b.x + i * 10 - 4, b.y - 4);
    ctx.lineTo(b.x + i * 10, b.y - 22);
    ctx.lineTo(b.x + i * 10 + 4, b.y - 4);
    ctx.closePath(); ctx.fill();
  }
}

// --- creatures ---

export function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 1;
  const blink = p.hurtTimer > 0 && Math.floor(t * 20) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak (orange, the player reads at a glance).
  ctx.fillStyle = '#e8710a';
  ctx.beginPath();
  ctx.moveTo(-11, 12); ctx.lineTo(-9, -8); ctx.quadraticCurveTo(0, -14, 9, -8); ctx.lineTo(11, 12);
  ctx.quadraticCurveTo(0, 16, -11, 12);
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#c85a06';
  ctx.beginPath(); ctx.arc(0, -12, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4c99a';
  ctx.beginPath(); ctx.arc(p.facing * 2, -11, 5.5, 0, Math.PI * 2); ctx.fill();
  // Axe in hand (swings when attacking).
  const swing = p.swingTimer > 0 ? Math.sin((0.22 - p.swingTimer) / 0.22 * Math.PI) * -1.4 : 0;
  const ax = p.facing * 14, ay = 2;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(p.facing * 0.7 + swing * p.facing);
  ctx.strokeStyle = '#6b4423';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -16); ctx.stroke();
  ctx.fillStyle = '#c7ccd4';
  ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(10, -12); ctx.lineTo(0, -8); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Torch glow in hand.
  if (p.torch) {
    ctx.fillStyle = CONFIG.palette.fireCore;
    ctx.beginPath(); ctx.arc(-p.facing * 14, -4, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawWolf(ctx, w, t) {
  const bob = Math.sin(w.walkPhase) * 2;
  ctx.save();
  ctx.translate(w.x, w.y + bob * 0.3);
  if (w.hurtTimer > 0 && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.5;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  const dir = Math.cos(w.angle) >= 0 ? 1 : -1;
  // Body (dark slate, low to the ground).
  ctx.fillStyle = '#2e3448';
  ctx.beginPath(); ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
  // Head.
  ctx.beginPath(); ctx.arc(dir * 16, -6, 9, 0, Math.PI * 2); ctx.fill();
  // Ears.
  ctx.beginPath(); ctx.moveTo(dir * 12, -13); ctx.lineTo(dir * 16, -21); ctx.lineTo(dir * 20, -13); ctx.closePath(); ctx.fill();
  // Snout.
  ctx.fillStyle = '#232839';
  ctx.beginPath(); ctx.arc(dir * 23, -4, 5, 0, Math.PI * 2); ctx.fill();
  // Glowing eyes — the thing you see first at night.
  ctx.fillStyle = '#ff5a3c';
  ctx.beginPath(); ctx.arc(dir * 18, -8, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(dir * 14, -8, 2.2, 0, Math.PI * 2); ctx.fill();
  // Tail.
  ctx.strokeStyle = '#2e3448';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-26, -8 - bob, -24, 2); ctx.stroke();
  // Legs.
  ctx.strokeStyle = '#232839';
  ctx.lineWidth = 3.5;
  const lp = Math.sin(w.walkPhase) * 4;
  ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-8 + lp, 13); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(8 - lp, 13); ctx.stroke();
  // HP pips when hurt.
  if (w.hp < w.maxHp) {
    ctx.fillStyle = '#ff5a3c';
    for (let i = 0; i < w.hp; i++) ctx.fillRect(-10 + i * 8, -26, 6, 4);
  }
  ctx.restore();
}

// --- atmosphere: dusk/night tint, rain, fireflies ---
// NOTE: the transform is reset when this runs, so everything here is drawn
// in SCREEN space (0..viewW, 0..viewH), not world space.

export function drawAtmosphere(ctx, game) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  // Dusk warmth just before night, night dark after.
  if (game.phaseName === 'dusk') {
    ctx.fillStyle = CONFIG.palette.duskTint;
    ctx.fillRect(0, 0, W, H);
  }
  if (game.isNight) {
    ctx.fillStyle = CONFIG.palette.nightTint;
    ctx.fillRect(0, 0, W, H);
    // Fireflies.
    ctx.fillStyle = '#d8f26a';
    for (let i = 0; i < 14; i++) {
      const fx = ((i * 173 + game.world.time * 12) % W + W) % W;
      const fy = ((i * 97 + Math.sin(game.world.time + i) * 30 + 400) % H + H) % H;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(game.world.time * 2 + i * 2);
      ctx.beginPath(); ctx.arc(fx, fy, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Rain.
  if (game.world.rain > 0.05) {
    ctx.strokeStyle = `rgba(174,194,224,${0.35 * game.world.rain})`;
    ctx.lineWidth = 1.5;
    const n = Math.floor(40 * game.world.rain);
    for (let i = 0; i < n; i++) {
      const rx = ((i * 211 + game.world.time * 300) % W + W) % W;
      const ry = ((i * 131 + game.world.time * 520) % H + H) % H;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 12); ctx.stroke();
    }
    ctx.fillStyle = `rgba(40,60,90,${0.08 * game.world.rain})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// --- floating texts & particles ---

export function drawEffects(ctx, game) {
  for (const e of game.effects) {
    if (e.type === 'text') {
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(e.text, e.x, e.y);
      ctx.fillStyle = e.color;
      ctx.fillText(e.text, e.x, e.y);
    } else if (e.type === 'particles') {
      for (const pt of e.parts) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y, 3, 3);
      }
      ctx.globalAlpha = 1;
    }
  }
}

// --- HUD ---

export function drawHUD(ctx, game) {
  const p = game.player;
  const W = CONFIG.viewW, H = CONFIG.viewH;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Top-left: health hearts + hunger bar.
  panel(ctx, 14, 12, 238, 66);
  ctx.fillStyle = CONFIG.palette.hudText;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('ASH', 26, 32);
  for (let i = 0; i < 5; i++) {
    const full = p.health > i * 20;
    const half = !full && p.health > (i * 20 - 20) + 10;
    drawHeart(ctx, 70 + i * 24, 28, full ? CONFIG.palette.heart : half ? '#e58a8d' : '#4a4038');
  }
  ctx.fillStyle = '#c9a35c';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('HUNGER', 26, 58);
  ctx.fillStyle = '#3a2c1c';
  roundRect(ctx, 84, 46, 150, 14, 7); ctx.fill();
  const hw = 150 * clamp(p.hunger / 100, 0, 1);
  ctx.fillStyle = p.hunger < 25 ? '#e5484d' : CONFIG.palette.hunger;
  if (hw > 4) { roundRect(ctx, 84, 46, hw, 14, 7); ctx.fill(); }
  // Top-center: day + clock.
  panel(ctx, W / 2 - 130, 12, 260, 86);
  ctx.fillStyle = CONFIG.palette.hudText;
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${game.day} — ${game.phaseName.toUpperCase()}`, W / 2, 36);
  // Sun/moon dial.
  const cx = W / 2, cy = 62;
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 10, Math.PI, 0); ctx.stroke();
  const a = Math.PI * (1 - game.phaseInPart);
  const sx = cx + Math.cos(a) * 10, sy = cy - Math.sin(a) * 10;
  ctx.fillStyle = game.isNight ? '#dfe6f2' : '#ffd23e';
  ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9a35c';
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(game.isNight ? 'Wolves hunt at night — stay by the fire' : 'Gather by day. Night is coming.', W / 2, 90);
  // Top-right: inventory (2 columns x 3 rows).
  const items = ['wood', 'stone', 'berries', 'meat', 'meal'];
  panel(ctx, W - 250, 12, 236, 86);
  ctx.textAlign = 'left';
  ctx.font = '12px system-ui, sans-serif';
  items.forEach((k, i) => {
    const x = W - 238 + (i % 2) * 118;
    const y = 32 + Math.floor(i / 2) * 24;
    ctx.fillStyle = ITEM_COLORS[k];
    ctx.beginPath(); ctx.arc(x + 5, y - 4, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = CONFIG.palette.hudText;
    ctx.fillText(`${ITEM_NAMES[k]} ${p.inv[k] || 0}`, x + 14, y);
  });
  // Bottom: crafting bar.
  const bw = 118, bh = 54, gap = 8;
  const total = CONFIG.recipes.length * (bw + gap) - gap;
  let bx = (W - total) / 2;
  const by = H - bh - 12;
  CONFIG.recipes.forEach((r) => {
    const afford = Object.entries(r.cost).every(([k, v]) => (p.inv[k] || 0) >= v);
    const nearFire = r.needs !== 'fire' || inFirelight(game.world, p.x, p.y);
    const ok = afford && nearFire;
    ctx.fillStyle = ok ? 'rgba(46,32,18,0.85)' : 'rgba(46,32,18,0.55)';
    roundRect(ctx, bx, by, bw, bh, 10); ctx.fill();
    ctx.strokeStyle = ok ? CONFIG.palette.hudEdge : '#6b5a44';
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = ok ? CONFIG.palette.hudText : '#9a8a70';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`[${r.key}] ${r.name}`, bx + 10, by + 20);
    ctx.font = '11px system-ui, sans-serif';
    const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(' + ');
    ctx.fillText(cost + (r.needs === 'fire' ? ' · at fire' : ''), bx + 10, by + 38);
    bx += bw + gap;
  });
  // Objective line.
  ctx.textAlign = 'center';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  const obj = game.objective;
  ctx.strokeText(obj, W / 2, H - 78);
  ctx.fillText(obj, W / 2, H - 78);
  // Message toast.
  if (game.toast && game.toastTimer > 0) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.strokeText(game.toast, W / 2, 122);
    ctx.fillStyle = '#fff';
    ctx.fillText(game.toast, W / 2, 122);
  }
  // Off-screen wolf warnings: red arrows at the screen edge.
  if (game.isNight) {
    for (const w of game.wolves) {
      if (w.dead) continue;
      const sx2 = w.x - game.cam.x, sy2 = w.y - game.cam.y;
      if (sx2 > -20 && sx2 < W + 20 && sy2 > -20 && sy2 < H + 20) continue;
      // Keep arrows clear of the HUD panels (top) and the crafting bar (bottom).
      const ax = clamp(sx2, 30, W - 30), ay = clamp(sy2, 110, H - 100);
      ctx.fillStyle = '#ff5a3c';
      ctx.beginPath();
      ctx.moveTo(ax, ay - 10); ctx.lineTo(ax + 8, ay + 6); ctx.lineTo(ax - 8, ay + 6);
      ctx.closePath(); ctx.fill();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText('!', ax, ay + 22);
    }
  }
  ctx.textAlign = 'left';
}

function drawHeart(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + 5);
  ctx.bezierCurveTo(x - 8, y - 3, x - 4, y - 9, x, y - 4);
  ctx.bezierCurveTo(x + 4, y - 9, x + 8, y - 3, x, y + 5);
  ctx.fill();
}

// --- screens ---

export function drawTitle(ctx, game) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  // Dusk sky gradient over a dimmed world.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(30,20,60,0.82)');
  g.addColorStop(1, 'rgba(10,14,34,0.92)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER ISLE', W / 2, 210);
  ctx.fillStyle = '#f4e6c2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText('A castaway. Three days. One fire between you and the dark.', W / 2, 252);
  ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'WASD / arrows — move      Mouse click — chop, mine, fight      E — gather',
    '1–5 — craft: campfire, torch, spike wall, cook a meal, roast meat      Q — eat berries      C — eat a meal',
    'Space — dodge roll      M — mute      Gather by day. At night the Shade Wolves hunt.',
    'Build a campfire: its light holds them back. Survive 3 days to win.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 310 + i * 30));
  // Start button.
  panel(ctx, W / 2 - 130, 470, 260, 60);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('CLICK TO BEGIN', W / 2, 508);
  ctx.fillStyle = '#c9a35c';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Best with sound on · runs entirely offline', W / 2, 570);
}

export function drawEnd(ctx, game, won) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  ctx.fillStyle = won ? 'rgba(20,40,16,0.78)' : 'rgba(30,8,10,0.8)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd23e' : '#ff6a5a';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(won ? 'YOU SURVIVED!' : 'THE ISLE CLAIMS YOU', W / 2, 300);
  ctx.fillStyle = '#f4e6c2';
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(won
    ? `Three dawns on Ember Isle. Ash walks home with ${game.player.kills} wolves bested.`
    : `Ash lasted ${game.day - 1} day${game.day - 1 === 1 ? '' : 's'} — the wolves feast tonight.`,
  W / 2, 350);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText(`Gathered ${game.player.gathered} times · Built ${game.player.built} things · ${game.player.kills} wolves slain`, W / 2, 392);
  panel(ctx, W / 2 - 130, 440, 260, 56);
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('CLICK TO PLAY AGAIN', W / 2, 476);
}
