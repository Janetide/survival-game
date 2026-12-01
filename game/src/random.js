// Seeded RNG (mulberry32) so the world and the screenshots are reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }

export function range(rng, min, max) { return min + rng() * (max - min); }

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function dist2(ax, ay, bx, by) {
  const dx = ax - bx, dy = ay - by;
  return dx * dx + dy * dy;
}

export function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
