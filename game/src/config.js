// Ember Isle — tuning, recipes, palette. One job: every number the game balances on.
export const CONFIG = {
  title: 'Ember Isle',
  playerName: 'Ash',
  wolfName: 'Shade Wolf',
  worldSize: 2400, // square island, px
  viewW: 1280,
  viewH: 800,
  tile: 48,

  // Day cycle (seconds). One full day ~140s; survive 3 days to win.
  dayLength: 75,
  duskLength: 10,
  nightLength: 45,
  dawnLength: 10,
  winDays: 3,

  // Player
  playerSpeed: 205,
  playerRadius: 16,
  playerHealth: 100,
  playerHunger: 100,
  hungerDrainDay: 0.9, // per second
  hungerDrainNight: 1.35,
  starveDamage: 2, // health per second at hunger 0
  fireHeal: 1.0, // health per second standing near a lit campfire
  axeRange: 52,
  axeCooldown: 0.35,
  axeDamage: 1,
  dodgeCooldown: 1.2,
  dodgeTime: 0.25,
  dodgeSpeed: 520,

  // Gathering (hits to break -> yield)
  treeHits: 3, treeYield: { wood: 3 },
  rockHits: 4, rockYield: { stone: 3 },
  bushHits: 2, bushYield: { berries: 3 },

  // Food
  berryHunger: 12,
  mealHunger: 45,
  mealHeal: 8,

  // Wolves
  wolfHealth: 3,
  wolfSpeed: 178,
  wolfDamage: 12,
  wolfBiteCooldown: 0.9,
  wolfSpawnPerNight: 3, // +1 per night survived
  wolfDrop: { meat: 1 },

  // Crafting. cost = items spent; needs = 'fire' means must stand near a lit campfire.
  recipes: [
    { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 }, needs: null,
      desc: 'Light that holds the wolves back' },
    { key: '2', id: 'torch', name: 'Torch', cost: { wood: 2 }, needs: null,
      desc: 'A small light that follows you' },
    { key: '3', id: 'spikes', name: 'Spike Wall', cost: { wood: 4 }, needs: null,
      desc: 'Wolves will not cross it' },
    { key: '4', id: 'meal', name: 'Cook Meal', cost: { berries: 3 }, needs: 'fire',
      desc: 'Roast berries at a campfire' },
    { key: '5', id: 'roast', name: 'Roast Meat', cost: { meat: 1 }, needs: 'fire',
      desc: 'Wolf meat, cooked safe' },
  ],
  campfireLight: 175, // px radius that repels wolves
  torchLight: 110,
  spikeDamage: 1, // damage to a wolf that touches spikes (per 0.8s)

  // World counts (seeded)
  trees: 46,
  rocks: 22,
  bushes: 26,
  flowers: 60,
  birds: 5,

  // Look
  palette: {
    grassA: '#6da34a', grassB: '#5d8f3e', sand: '#e0c98a', water: '#3f7fa8',
    deepWater: '#2c5f82', nightTint: 'rgba(8,16,48,0.55)', duskTint: 'rgba(214,110,44,0.20)',
    hudPanel: 'rgba(46,32,18,0.82)', hudEdge: '#c9a35c', hudText: '#f4e6c2',
    heart: '#e5484d', hunger: '#f5a524', fire: '#ff9a2e', fireCore: '#ffd23e',
  },
};

export const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', berries: 'Berries', meat: 'Raw Meat', meal: 'Cooked Meal',
};

export const ITEM_COLORS = {
  wood: '#b07a3f', stone: '#9aa0a6', berries: '#d6336c', meat: '#c96a5a', meal: '#f5a524',
};
