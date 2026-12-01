// CINDERDEEP — random.js
// One job: the seeded random number generator. Every roll in the game comes
// from here, so the same seed always builds the same tunnel: the screenshots
// are reproducible and main.ts's two runs write identical bytes.

/** Mulberry32: a small, fast, seedable PRNG with a clean 32-bit state. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Roll an integer in [min, max] from the seeded stream. */
export function rollInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Roll a float in [min, max) from the seeded stream. */
export function rollFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick one element of an array from the seeded stream. */
export function rollPick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
