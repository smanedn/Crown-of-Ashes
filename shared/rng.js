// ══ SEEDED PRNG (mulberry32) ══
export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    getState: () => a,
    setState: (s) => { a = s >>> 0; },
  };
}

// Seed per floor: same run seed + floor number
export const floorSeed = (runSeed, floor) =>
  ((runSeed >>> 0) ^ Math.imul((floor + 1) | 0, 0x9E3779B1)) >>> 0;

// Independent subsystem RNGs so a change in one does not shift the others
export function makeSubsystemRngs(runSeed, floorIdx = 0) {
  const base = runSeed >>> 0;
  return {
    map: makeRng(floorSeed(base, floorIdx)),
    loot: makeRng((base ^ 0xA5A5A5A5) >>> 0),
    combat: makeRng((base ^ 0x5A5A5A5A) >>> 0),
  };
}
