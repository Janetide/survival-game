// Crafting and inventory: recipes, costs, placement. One job: turn resources
// into things in the world. No drawing, no input.
import { CONFIG, ITEM_NAMES } from './config.js';
import { clamp } from './random.js';
import { nearestBuilding } from './world.js';

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

export function missingFor(inv, cost) {
  return Object.entries(cost).filter(([k, v]) => (inv[k] || 0) < v)
    .map(([k, v]) => `${ITEM_NAMES[k]} ${inv[k] || 0}/${v}`);
}

// Try to craft recipe id at the player's position. Returns {ok, msg, event?}.
export function craft(game, recipeId) {
  const p = game.player;
  const recipe = CONFIG.recipes.find((r) => r.id === recipeId);
  if (!recipe || p.dead) return { ok: false, msg: '' };
  if (!canAfford(p.inv, recipe.cost)) {
    return { ok: false, msg: `Need ${missingFor(p.inv, recipe.cost).join(', ')}` };
  }
  if (recipe.needs === 'fire' && !nearestBuilding(game.world, 'campfire', p.x, p.y, 150)) {
    return { ok: false, msg: 'Stand by a campfire' };
  }
  for (const [k, v] of Object.entries(recipe.cost)) p.inv[k] -= v;
  if (recipe.id === 'meal' || recipe.id === 'roast') {
    p.inv.meal += 1;
    game.sfx('cook');
    return { ok: true, msg: 'Cooked Meal +1',
      event: { type: 'text', x: p.x, y: p.y - 26, text: '+1 Cooked Meal', color: '#ffd23e' } };
  }
  // Place the building just in front of the player.
  const a = p.facing === 1 ? 0 : Math.PI;
  const bx = clamp(p.x + Math.cos(a) * 56, 80, CONFIG.worldSize - 80);
  const by = clamp(p.y + Math.sin(a) * 56, 80, CONFIG.worldSize - 80);
  // Do not stack two buildings on the same spot.
  if (nearestBuilding(game.world, null, bx, by, 44)) {
    for (const [k, v] of Object.entries(recipe.cost)) p.inv[k] += v; // refund
    return { ok: false, msg: 'Too close to another build' };
  }
  game.world.buildings.push({ kind: recipe.id, x: bx, y: by, lit: true, angle: a,
    flicker: Math.random() * 6 });
  p.built++;
  game.sfx('build');
  return { ok: true, msg: `${recipe.name} built!`,
    event: { type: 'text', x: bx, y: by - 30, text: `${recipe.name}!`, color: '#ffe9a8' } };
}

// Feed the campfire to keep it lit (not required: fires here never go out).
// Kept as a named helper so the rule "fire needs wood" stays visible in code.
export function feedFire(game) {
  const p = game.player;
  const fire = nearestBuilding(game.world, 'campfire', p.x, p.y, 150);
  if (!fire || p.inv.wood < 2) return { ok: false, msg: fire ? 'Need 2 Wood' : 'No campfire near' };
  p.inv.wood -= 2;
  fire.lit = true;
  return { ok: true, msg: 'Fire stoked' };
}
