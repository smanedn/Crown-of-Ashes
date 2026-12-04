/**
 * Crown of Ashes — Complete Original Procedural Soundtrack (14 Themes)
 *
 * 100% original compositions built from pure scale/pattern data.
 * Pure ES module with zero DOM/Web Audio dependencies so every theme can be
 * exhaustively validated in Node (`tests/audio-themes.test.js`).
 * Uses its own local deterministic PRNG (never touches shared/rng.js).
 */

// ── Local seeded RNG (Mulberry32) strictly for musical variation ──
export function makeAudioRng(seed = 0x1337beef) {
  let a = seed >>> 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
  };
}

// ── Musical Scales (semitone intervals from root) ──
export const SCALES = {
  dorian:           [0, 2, 3, 5, 7, 9, 10],
  phrygian:         [0, 1, 3, 5, 7, 8, 10],
  phrygianDominant: [0, 1, 4, 5, 7, 8, 10],
  aeolian:          [0, 2, 3, 5, 7, 8, 10],
  lydian:           [0, 2, 4, 6, 7, 9, 11],
  harmonicMinor:    [0, 2, 3, 5, 7, 8, 11],
  locrian:          [0, 1, 3, 5, 6, 8, 10],
  chromaticMinor:   [0, 1, 2, 3, 5, 6, 7, 8, 10, 11],
  majorPentatonic:  [0, 2, 4, 7, 9],
};

// ── Pitch helpers ──
export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function degreeToMidi(rootMidi, scaleName, degree) {
  if (degree === null || degree === undefined) return null;
  const scale = SCALES[scaleName];
  if (!scale) throw new Error(`Unknown scale: ${scaleName}`);
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return rootMidi + oct * 12 + scale[idx];
}

export function isMidiInScale(midi, rootMidi, scaleName) {
  if (midi === null || midi === undefined) return true;
  const scale = SCALES[scaleName];
  if (!scale) return false;
  const semi = (((midi - rootMidi) % 12) + 12) % 12;
  return scale.includes(semi);
}

/**
 * Expand a 4-bar phrase A (64 steps) and 4-bar phrase B (64 steps) into
 * a full 16-bar A-A-B-A loop (256 sixteenth-note steps).
 */
export function expandAABA(phraseA, phraseB) {
  return [...phraseA, ...phraseA, ...phraseB, ...phraseA];
}

/**
 * Repeat a 1-bar (16-step) rhythmic or melodic motif across 4 bars (64 steps),
 * optionally substituting the 4th bar with a fill/turnaround.
 */
function bars4(bar1, bar2 = bar1, bar3 = bar1, bar4 = bar2) {
  return [...bar1, ...bar2, ...bar3, ...bar4];
}

/**
 * Build a 4-bar (64-step) sustained pad track from 4 chord root degrees (1 per bar).
 */
function pad4(d0, d1, d2, d3) {
  const mk = (d) => [d, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null];
  return [...mk(d0), ...mk(d1), ...mk(d2), ...mk(d3)];
}

/**
 * Transpose every non-null degree in a phrase by `shift`.
 */
function shiftDeg(arr, shift) {
  return arr.map(v => (v === null || v === undefined ? null : v + shift));
}

// ═══════════════════════════════════════════════════════════════════════
// BIOME & BOSS MAPPINGS (grounded in real FLOORS & BDEFS from shared/data.js)
// ═══════════════════════════════════════════════════════════════════════

export const BIOME_GROUPS = {
  // Caverna, Cripta, Rovine, Cimitero, Prigione, Miniere, Tomba dei Re
  crypt:     [0, 1, 15, 19, 21, 23, 35],
  // Inferno, Sangue, Vulcano, Nucleo, Forgia, Arena
  inferno:   [2, 7, 14, 29, 31, 37],
  // Abisso, Caos, Oblio, Incubo, Limbo, Astrale, Nexus
  abyss:     [3, 5, 9, 26, 27, 28, 38],
  // Santuario, Eterno, Cielo, Torre, Sogno, Cattedrale, Specchio, Trono
  sanctuary: [4, 8, 16, 24, 25, 32, 34, 39],
  // Giungla, Palude, Deserto, Ghiacciaio, Nido, Oasi, Abisso Marino, Giardino
  wilds:     [10, 11, 12, 13, 20, 22, 30, 33],
  // Macchina, Città, Fabbrica, Laboratorio
  clockwork: [6, 17, 18, 36],
};

export const BOSS_THEME_GROUPS = {
  boss_apex:  ['chaos', 'eternal', 'oblivion', 'omega', 'reaper', 'necro'],
  boss_titan: ['dragon', 'titan', 'golem', 'mechboss', 'kraken', 'forge', 'hydra'],
};

export function getBiomeThemeForFloor(floorIdx) {
  const fi = Math.max(0, Math.min(39, Number(floorIdx) || 0));
  for (const [group, indices] of Object.entries(BIOME_GROUPS)) {
    if (indices.includes(fi)) return `biome_${group}`;
  }
  return 'biome_crypt';
}

export function getBossThemeForId(bossId) {
  if (!bossId) return 'boss_generic';
  for (const [themeId, ids] of Object.entries(BOSS_THEME_GROUPS)) {
    if (ids.includes(bossId)) return themeId;
  }
  return 'boss_generic';
}

const _ = null;

// ═══════════════════════════════════════════════════════════════════════
// 1. TITLE & MENU — Corona di Cenere (D Dorian, 84 BPM, solemn & warm)
// ═══════════════════════════════════════════════════════════════════════
const TITLE_BASS_A = [
  0,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
  -1,_,_,_, _,_,_,_, -1,_,_,_, _,_,_,_,
  -2,_,_,_, _,_,_,_, -2,_,_,_, _,_,_,_,
  -1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const TITLE_BASS_B = [
  2,_,_,_, _,_,_,_, 2,_,_,_, _,_,_,_,
  3,_,_,_, _,_,_,_, 3,_,_,_, _,_,_,_,
  4,_,_,_, _,_,_,_, 2,_,_,_, _,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const TITLE_ARP_A = [
  0,_,_,2, _,_,4,_, 7,_,_,4, _,_,2,_,
  -1,_,_,2, _,_,4,_, 6,_,_,4, _,_,2,_,
  -2,_,_,0, _,_,3,_, 5,_,_,3, _,_,0,_,
  -1,_,_,1, _,_,4,_, 6,_,_,4, _,_,2,_,
];
const TITLE_ARP_B = [
  2,_,_,4, _,_,6,_, 9,_,_,6, _,_,4,_,
  3,_,_,5, _,_,7,_, 10,_,_,7, _,_,5,_,
  4,_,_,6, _,_,8,_, 7,_,_,5, _,_,4,_,
  1,_,_,4, _,_,6,_, 4,_,_,2, _,_,0,_,
];
const TITLE_LEAD_A = [
  7,_,_,_, _,_,9,_, 10,_,_,_, 9,_,_,7,
  6,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  5,_,_,_, _,_,7,_, 9,_,_,_, 7,_,_,5,
  4,_,_,_, _,_,_,_, _,_,_,_, _,_,_,_,
];
const TITLE_LEAD_B = [
  9,_,_,_, _,_,11,_, 12,_,_,_, 11,_,_,9,
  10,_,_,_, _,_,9,_, 7,_,_,_, _,_,_,_,
  11,_,_,_, 9,_,_,7, 6,_,_,_, 7,_,_,_,
  4,_,_,_, _,_,_,_, 2,_,_,_, _,_,_,_,
];
const TITLE_DRUMS_A = [
  'K',_,_,_, _,_,_,_, _,_,_,_, _,_,_,_,
  _,_,_,_, _,_,_,_, 'T',_,_,_, _,_,_,_,
  'K',_,_,_, _,_,_,_, _,_,_,_, _,_,_,_,
  _,_,_,_, _,_,_,_, _,_,_,_, 'H',_,_,_,
];
const TITLE_DRUMS_B = [
  'K',_,_,_, _,_,_,_, _,_,_,_, 'H',_,_,_,
  _,_,_,_, 'T',_,_,_, _,_,_,_, _,_,_,_,
  'K',_,_,_, _,_,_,_, 'T',_,_,_, _,_,_,_,
  _,_,_,_, _,_,_,_, 'H',_,_,_, _,_,_,_,
];

// ═══════════════════════════════════════════════════════════════════════
// 2. CHARACTER SELECT — Scelta dell'Anima (D Dorian, 94 BPM, title variation)
// ═══════════════════════════════════════════════════════════════════════
const CHARSEL_BASS_A = [
  0,_,_,0, _,_,2,_, 0,_,_,_, 4,_,_,_,
  -1,_,_,-1, _,_,1,_, -1,_,_,_, 3,_,_,_,
  -2,_,_,-2, _,_,0,_, -2,_,_,_, 2,_,_,_,
  -1,_,_,_, 0,_,_,_, 2,_,_,_, 4,_,_,_,
];
const CHARSEL_BASS_B = [
  2,_,_,2, _,_,4,_, 2,_,_,_, 6,_,_,_,
  3,_,_,3, _,_,5,_, 3,_,_,_, 7,_,_,_,
  4,_,_,_, 2,_,_,_, 1,_,_,_, -1,_,_,_,
  0,_,_,_, _,_,2,_, 4,_,_,_, 2,_,_,_,
];
const CHARSEL_DRUMS_A = bars4(
  ['K',_,_,'H', 'T',_,_,'H', 'K',_,_,'H', 'S',_,_,'H'],
  ['K',_,_,'H', 'T',_,_,'H', 'K','K',_,'H', 'S',_,'O',_]
);
const CHARSEL_DRUMS_B = bars4(
  ['K',_,'H','H', 'S',_,'H',_, 'K',_,'H','K', 'S',_,'O',_],
  ['K',_,'H','H', 'S',_,'T',_, 'K','T','S',_, 'T','S','O',_]
);

// ═══════════════════════════════════════════════════════════════════════
// 3. BIOME: CRYPT — Cripta di Cenere (A Aeolian, 98 BPM, hollow & echoing)
// ═══════════════════════════════════════════════════════════════════════
const CRYPT_BASS_A = [
  0,_,0,_, _,_,0,_, 0,_,_,0, _,_,2,_,
  0,_,0,_, _,_,0,_, 3,_,_,_, 2,_,_,_,
  5,_,5,_, _,_,5,_, 4,_,_,_, 2,_,_,_,
  0,_,_,_, -1,_,_,_, -2,_,_,_, -1,_,_,_,
];
const CRYPT_BASS_B = [
  3,_,3,_, _,_,3,_, 3,_,_,3, _,_,5,_,
  2,_,2,_, _,_,2,_, 2,_,_,2, _,_,4,_,
  5,_,5,_, _,_,4,_, 3,_,_,_, 2,_,_,_,
  0,_,0,_, -1,_,_,_, -2,_,_,_, 0,_,_,_,
];
const CRYPT_ARP_A = [
  0,_,4,_, 7,_,4,_, 0,_,4,_, 9,_,4,_,
  0,_,3,_, 7,_,3,_, 2,_,5,_, 9,_,5,_,
  5,_,7,_, 9,_,7,_, 4,_,7,_, 9,_,7,_,
  0,_,4,_, 7,_,4,_, -1,_,2,_, 6,_,2,_,
];
const CRYPT_ARP_B = [
  3,_,7,_, 10,_,7,_, 3,_,7,_, 11,_,7,_,
  2,_,6,_, 9,_,6,_, 2,_,6,_, 10,_,6,_,
  5,_,9,_, 12,_,9,_, 4,_,7,_, 11,_,7,_,
  0,_,4,_, 7,_,9,_, 7,_,4,_, 2,_,0,_,
];
const CRYPT_LEAD_A = [
  7,_,_,_, 9,_,_,7, 4,_,_,_, _,_,3,_,
  4,_,_,_, _,_,2,_, 0,_,_,_, _,_,_,_,
  9,_,_,_, 10,_,_,9, 7,_,_,_, 5,_,_,4,
  7,_,_,_, 4,_,_,_, _,_,_,_, _,_,_,_,
];
const CRYPT_LEAD_B = [
  10,_,_,_, 11,_,_,10, 9,_,_,_, 7,_,_,_,
  9,_,_,_, 10,_,_,9, 6,_,_,_, _,_,_,_,
  12,_,_,10, 9,_,_,7, 9,_,_,7, 4,_,_,_,
  3,_,_,4, 2,_,_,_, 0,_,_,_, _,_,_,_,
];
const CRYPT_COUNTER_A = [
  _,_,11,_, _,_,9,_, _,_,7,_, _,_,6,_,
  _,_,7,_, _,_,5,_, _,_,4,_, _,_,2,_,
  _,_,12,_, _,_,11,_, _,_,9,_, _,_,7,_,
  _,_,9,_, _,_,7,_, _,_,6,_, _,_,4,_,
];
const CRYPT_COUNTER_B = [
  _,_,14,_, _,_,12,_, _,_,11,_, _,_,9,_,
  _,_,12,_, _,_,11,_, _,_,9,_, _,_,6,_,
  _,_,14,_, _,_,12,_, _,_,11,_, _,_,7,_,
  _,_,7,_, _,_,6,_, _,_,4,_, _,_,2,_,
];
const CRYPT_DRUMS_A = [
  'K',_,'H',_, 'S',_,'H',_, 'K',_,'H','K', 'S',_,'O',_,
  'K',_,'H',_, 'S',_,'H',_, 'K','K','H',_, 'S',_,'T',_,
  'K',_,'H',_, 'S',_,'H',_, 'K',_,'H','K', 'S',_,'O',_,
  'K',_,'H',_, 'S',_,'H','K', 'T',_,'H',_, 'S','T','O',_,
];
const CRYPT_DRUMS_B = [
  'K',_,'H','H', 'S',_,'H',_, 'K',_,'H','K', 'S',_,'O',_,
  'K',_,'H','H', 'S',_,'H',_, 'K','K','H',_, 'S','T','H',_,
  'K',_,'H','H', 'S',_,'O',_, 'K',_,'H','K', 'S',_,'H',_,
  'K','K','T',_, 'S',_,'T','T', 'K',_,'S',_, 'S','T','O',_,
];

// ═══════════════════════════════════════════════════════════════════════
// 4. BIOME: INFERNO — Forgia d'Inferno (E Phrygian Dominant, 120 BPM, driving)
// ═══════════════════════════════════════════════════════════════════════
const INFERNO_BASS_A = [
  0,0,_,0, 1,_,0,_, 0,0,_,0, 3,_,1,_,
  0,0,_,0, 1,_,0,_, 4,_,3,_, 1,_,0,_,
  0,0,_,0, 1,_,0,_, 0,0,_,0, 5,_,4,_,
  3,_,1,_, 0,_,-1,_, 0,0,1,_, 3,_,1,_,
];
const INFERNO_BASS_B = [
  3,3,_,3, 4,_,3,_, 3,3,_,3, 5,_,4,_,
  1,1,_,1, 2,_,1,_, 1,1,_,1, 3,_,1,_,
  4,4,_,4, 5,_,4,_, 3,_,2,_, 1,_,0,_,
  0,0,1,_, 2,_,1,_, 0,_,1,_, 4,_,3,_,
];
const INFERNO_ARP_A = bars4(
  [0,2,4,7, 8,7,4,2, 0,1,4,7, 8,7,4,1],
  [0,2,4,7, 10,8,7,4, 1,3,5,8, 7,5,3,1]
);
const INFERNO_ARP_B = bars4(
  [3,5,7,10, 11,10,7,5, 3,5,8,10, 11,8,7,5],
  [1,4,5,8, 10,8,5,4, 0,2,4,7, 8,7,4,2]
);
const INFERNO_LEAD_A = [
  7,_,8,_, 10,_,_,8, 7,_,_,_, 4,_,5,_,
  7,_,_,_, 4,_,2,_, 1,_,_,_, 0,_,_,_,
  7,_,8,_, 11,_,_,10, 8,_,_,_, 7,_,8,_,
  10,_,8,_, 7,_,5,_, 4,_,_,_, _,_,_,_,
];
const INFERNO_LEAD_B = [
  10,_,11,_, 12,_,_,11, 10,_,_,_, 8,_,7,_,
  8,_,10,_, 8,_,_,7, 5,_,_,_, 4,_,_,_,
  11,_,10,_, 8,_,7,_, 8,_,7,_, 5,_,4,_,
  2,_,4,_, 1,_,_,_, 0,_,_,_, _,_,_,_,
];
const INFERNO_COUNTER_A = shiftDeg(INFERNO_LEAD_A, 2);
const INFERNO_COUNTER_B = shiftDeg(INFERNO_LEAD_B, 2);
const INFERNO_DRUMS_A = bars4(
  ['K','H','K','H', 'S','H','K','H', 'K','H','K','H', 'S','H','O','H'],
  ['K','H','K','H', 'S','H','K','K', 'K','H','T','H', 'S','T','O','H']
);
const INFERNO_DRUMS_B = bars4(
  ['K','K','H','K', 'S','H','K','H', 'K','K','H','K', 'S','H','O','H'],
  ['K','H','T','K', 'S','T','K','T', 'K','T','S','T', 'S','S','O','K']
);

// ═══════════════════════════════════════════════════════════════════════
// 5. BIOME: ABYSS — Soglia dell'Abisso (F Lydian, 88 BPM, cold & spacious)
// ═══════════════════════════════════════════════════════════════════════
const ABYSS_BASS_A = [
  0,_,_,_, _,_,_,_, _,_,_,_, 4,_,_,_,
  3,_,_,_, _,_,_,_, _,_,_,_, 2,_,_,_,
  0,_,_,_, _,_,_,_, -1,_,_,_, _,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const ABYSS_BASS_B = [
  4,_,_,_, _,_,_,_, 3,_,_,_, _,_,_,_,
  2,_,_,_, _,_,_,_, 1,_,_,_, _,_,_,_,
  3,_,_,_, _,_,_,_, 4,_,_,_, 6,_,_,_,
  4,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const ABYSS_ARP_A = [
  0,_,_,3, _,_,4,_, 7,_,_,4, _,_,3,_,
  3,_,_,6, _,_,7,_, 10,_,_,7, _,_,6,_,
  0,_,_,2, _,_,4,_, 6,_,_,4, _,_,2,_,
  1,_,_,4, _,_,6,_, 8,_,_,6, _,_,4,_,
];
const ABYSS_ARP_B = [
  4,_,_,7, _,_,9,_, 11,_,_,9, _,_,7,_,
  2,_,_,4, _,_,6,_, 9,_,_,6, _,_,4,_,
  3,_,_,6, _,_,7,_, 10,_,_,7, _,_,6,_,
  4,_,_,6, _,_,7,_, 4,_,_,3, _,_,0,_,
];
const ABYSS_LEAD_A = [
  11,_,_,_, _,_,_,_, 10,_,_,_, 7,_,_,_,
  6,_,_,_, _,_,_,_, 7,_,_,_, _,_,_,_,
  9,_,_,_, _,_,_,_, 7,_,_,_, 4,_,_,_,
  3,_,_,_, _,_,_,_, _,_,_,_, _,_,_,_,
];
const ABYSS_LEAD_B = [
  13,_,_,_, _,_,_,11, 10,_,_,_, 9,_,_,_,
  11,_,_,_, _,_,_,9, 7,_,_,_, _,_,_,_,
  10,_,_,_, 9,_,_,7, 6,_,_,_, 7,_,_,_,
  4,_,_,_, _,_,_,_, 3,_,_,_, _,_,_,_,
];
const ABYSS_COUNTER_A = [
  _,_,_,14, _,_,_,_, _,_,_,11, _,_,_,_,
  _,_,_,10, _,_,_,_, _,_,_,9, _,_,_,_,
  _,_,_,11, _,_,_,_, _,_,_,10, _,_,_,_,
  _,_,_,7, _,_,_,_, _,_,_,6, _,_,_,_,
];
const ABYSS_COUNTER_B = shiftDeg(ABYSS_COUNTER_A, 2);
const ABYSS_DRUMS_A = bars4(
  ['K',_,_,_, _,_,'H',_, 'T',_,_,_, _,_,'O',_],
  ['K',_,_,_, _,_,'H',_, 'S',_,_,'K', _,_,'H',_]
);
const ABYSS_DRUMS_B = bars4(
  ['K',_,_,'H', 'S',_,_,'H', 'K',_,'T',_, 'S',_,'O',_],
  ['K',_,_,'H', 'S',_,_,'T', 'K',_,'H','K', 'T','S','O',_]
);

// ═══════════════════════════════════════════════════════════════════════
// 6. BIOME: SANCTUARY — Santuario Dorato (C Dorian, 96 BPM, sacred & solemn)
// ═══════════════════════════════════════════════════════════════════════
const SANC_BASS_A = [
  0,_,_,_, 0,_,_,_, 4,_,_,_, 2,_,_,_,
  3,_,_,_, 3,_,_,_, 2,_,_,_, 0,_,_,_,
  5,_,_,_, 4,_,_,_, 3,_,_,_, 2,_,_,_,
  1,_,_,_, 2,_,_,_, 0,_,_,_, _,_,_,_,
];
const SANC_BASS_B = [
  3,_,_,_, 5,_,_,_, 6,_,_,_, 5,_,_,_,
  4,_,_,_, 2,_,_,_, 3,_,_,_, 1,_,_,_,
  5,_,_,_, 6,_,_,_, 7,_,_,_, 4,_,_,_,
  2,_,_,_, 1,_,_,_, 0,_,_,_, _,_,_,_,
];
const SANC_ARP_A = [
  0,_,2,_, 4,_,7,_, 4,_,2,_, 7,_,4,_,
  3,_,5,_, 7,_,10,_, 7,_,5,_, 10,_,7,_,
  5,_,7,_, 9,_,12,_, 9,_,7,_, 11,_,9,_,
  1,_,4,_, 6,_,9,_, 7,_,4,_, 2,_,0,_,
];
const SANC_ARP_B = [
  3,_,5,_, 7,_,10,_, 6,_,8,_, 10,_,13,_,
  4,_,6,_, 9,_,11,_, 2,_,4,_, 7,_,9,_,
  5,_,7,_, 10,_,12,_, 7,_,9,_, 11,_,14,_,
  2,_,5,_, 7,_,9,_, 4,_,2,_, 0,_,_,_,
];
const SANC_LEAD_A = [
  7,_,_,_, 9,_,_,_, 11,_,_,9, 7,_,_,_,
  10,_,_,_, 9,_,_,_, 7,_,_,_, _,_,_,_,
  12,_,_,_, 11,_,_,9, 10,_,_,_, 9,_,_,7,
  6,_,_,_, 7,_,_,_, 4,_,_,_, _,_,_,_,
];
const SANC_LEAD_B = [
  10,_,_,_, 12,_,_,_, 13,_,_,12, 10,_,_,_,
  11,_,_,_, 9,_,_,_, 10,_,_,_, 8,_,_,_,
  12,_,_,_, 13,_,_,14, 12,_,_,_, 11,_,_,9,
  7,_,_,_, 6,_,_,_, 7,_,_,_, _,_,_,_,
];
const SANC_COUNTER_A = [
  _,_,4,_, _,_,7,_, _,_,9,_, _,_,7,_,
  _,_,7,_, _,_,6,_, _,_,4,_, _,_,2,_,
  _,_,9,_, _,_,7,_, _,_,7,_, _,_,5,_,
  _,_,4,_, _,_,5,_, _,_,2,_, _,_,0,_,
];
const SANC_COUNTER_B = shiftDeg(SANC_COUNTER_A, 3);
const SANC_DRUMS_A = bars4(
  ['K',_,_,'H', _,_,'T',_, 'K',_,_,'H', 'S',_,_,'H'],
  ['K',_,_,'H', 'T',_,'H',_, 'K',_,'K',_, 'S',_,'O',_]
);
const SANC_DRUMS_B = bars4(
  ['K',_,'H',_, 'S',_,'H',_, 'K',_,'T','H', 'S',_,'O',_],
  ['K',_,'H','K', 'S',_,'T',_, 'K','T','H',_, 'S','T','O',_]
);

// ═══════════════════════════════════════════════════════════════════════
// 7. BIOME: WILDS — Terre Selvagge (G Phrygian, 106 BPM, rhythmic & primal)
// ═══════════════════════════════════════════════════════════════════════
const WILDS_BASS_A = [
  0,_,0,_, _,0,_,1, 0,_,_,0, _,1,_,3,
  0,_,0,_, _,0,_,1, 4,_,_,3, _,1,_,0,
  0,_,0,_, _,0,_,3, 5,_,_,4, _,3,_,1,
  3,_,_,1, _,0,_,-1, 0,_,1,_, 3,_,_,_,
];
const WILDS_BASS_B = [
  3,_,3,_, _,3,_,4, 3,_,_,3, _,4,_,5,
  1,_,1,_, _,1,_,3, 1,_,_,0, _,-1,_,0,
  4,_,4,_, _,4,_,5, 3,_,_,1, _,0,_,1,
  0,_,1,_, 3,_,4,_, 3,_,1,_, 0,_,_,_,
];
const WILDS_ARP_A = [
  0,_,3,_, 4,_,7,_, 8,_,7,_, 4,_,3,_,
  1,_,4,_, 5,_,8,_, 7,_,5,_, 4,_,1,_,
  0,_,3,_, 5,_,7,_, 10,_,7,_, 5,_,3,_,
  3,_,5,_, 8,_,7,_, 4,_,3,_, 1,_,0,_,
];
const WILDS_ARP_B = shiftDeg(WILDS_ARP_A, 2);
const WILDS_LEAD_A = [
  7,_,_,8, 7,_,4,_, 3,_,_,_, 1,_,3,_,
  4,_,_,_, 3,_,1,_, 0,_,_,_, _,_,_,_,
  7,_,_,10, 8,_,7,_, 5,_,_,_, 4,_,5,_,
  8,_,_,7, 4,_,3,_, 1,_,_,_, _,_,_,_,
];
const WILDS_LEAD_B = [
  10,_,_,11, 10,_,8,_, 7,_,_,_, 5,_,7,_,
  8,_,_,_, 7,_,5,_, 4,_,_,_, _,_,_,_,
  11,_,_,10, 8,_,7,_, 8,_,_,7, 5,_,4,_,
  3,_,_,4, 1,_,0,_, 0,_,_,_, _,_,_,_,
];
const WILDS_COUNTER_A = [
  _,10,_,_, _,8,_,_, _,7,_,_, _,4,_,_,
  _,8,_,_, _,7,_,_, _,5,_,_, _,3,_,_,
  _,11,_,_, _,10,_,_, _,8,_,_, _,7,_,_,
  _,10,_,_, _,8,_,_, _,7,_,_, _,4,_,_,
];
const WILDS_COUNTER_B = shiftDeg(WILDS_COUNTER_A, 1);
const WILDS_DRUMS_A = bars4(
  ['K',_,'T','H', 'S',_,'T',_, 'K','T',_,'H', 'S',_,'O',_],
  ['K',_,'T','H', 'S','T',_,'H', 'K',_,'T','T', 'S',_,'T','O']
);
const WILDS_DRUMS_B = bars4(
  ['K','T','H','T', 'S',_,'T','H', 'K','T','H','K', 'S','T','O',_],
  ['K','T','T','H', 'S','T','T','H', 'K','K','T','T', 'S','S','O',_]
);

// ═══════════════════════════════════════════════════════════════════════
// 8. BIOME: CLOCKWORK — Macchina Eterna (B Harmonic Minor, 116 BPM, ticking)
// ═══════════════════════════════════════════════════════════════════════
const CLOCK_BASS_A = [
  0,_,7,_, 0,_,7,_, 0,_,6,_, 0,_,7,_,
  3,_,10,_, 3,_,10,_, 2,_,9,_, 2,_,9,_,
  4,_,11,_, 4,_,11,_, 3,_,10,_, 2,_,9,_,
  1,_,8,_, 6,_,13,_, 0,_,7,_, 6,_,4,_,
];
const CLOCK_BASS_B = [
  5,_,12,_, 5,_,12,_, 4,_,11,_, 4,_,11,_,
  3,_,10,_, 3,_,10,_, 2,_,9,_, 6,_,13,_,
  0,_,7,_, 2,_,9,_, 3,_,10,_, 4,_,11,_,
  6,_,13,_, 4,_,11,_, 0,_,7,_, 0,_,_,_,
];
const CLOCK_ARP_A = bars4(
  [0,2,4,6, 7,6,4,2, 0,2,4,7, 6,4,2,0],
  [3,5,7,9, 10,9,7,5, 2,4,6,9, 7,6,4,2]
);
const CLOCK_ARP_B = bars4(
  [5,7,9,11, 12,11,9,7, 4,6,7,11, 9,7,6,4],
  [6,7,9,11, 13,11,9,7, 0,2,4,6, 7,4,2,0]
);
const CLOCK_LEAD_A = [
  7,_,6,_, 7,_,9,_, 10,_,9,_, 7,_,6,_,
  7,_,_,_, 4,_,6,_, 7,_,_,_, _,_,_,_,
  11,_,10,_, 11,_,13,_, 14,_,13,_, 11,_,10,_,
  9,_,7,_, 6,_,_,_, 7,_,_,_, _,_,_,_,
];
const CLOCK_LEAD_B = [
  12,_,11,_, 12,_,14,_, 13,_,11,_, 10,_,9,_,
  10,_,9,_, 7,_,6,_, 7,_,_,_, 4,_,_,_,
  13,_,11,_, 10,_,9,_, 7,_,6,_, 4,_,6,_,
  7,_,6,_, 4,_,2,_, 0,_,_,_, _,_,_,_,
];
const CLOCK_COUNTER_A = [
  _,4,_,2, _,4,_,6, _,7,_,6, _,4,_,2,
  _,7,_,5, _,7,_,9, _,6,_,4, _,2,_,0,
  _,9,_,7, _,9,_,11, _,10,_,9, _,7,_,6,
  _,6,_,4, _,6,_,7, _,4,_,2, _,0,_,6,
];
const CLOCK_COUNTER_B = shiftDeg(CLOCK_COUNTER_A, 2);
const CLOCK_DRUMS_A = bars4(
  ['K','H','H','H', 'S','H','H','H', 'K','H','K','H', 'S','H','O','H'],
  ['K','H','H','H', 'S','H','H','K', 'K','H','H','H', 'S','T','H','O']
);
const CLOCK_DRUMS_B = bars4(
  ['K','H','K','H', 'S','H','H','H', 'K','H','K','H', 'S','H','O','H'],
  ['K','H','T','H', 'S','H','T','H', 'K','T','S','T', 'S','H','O','K']
);

// ═══════════════════════════════════════════════════════════════════════
// 9. SHOP — Bottega del Viandante (G Major Pentatonic, 108 BPM, playful)
// ═══════════════════════════════════════════════════════════════════════
const SHOP_BASS_A = [
  0,_,_,_, 2,_,_,_, 3,_,_,_, 2,_,_,_,
  1,_,_,_, 3,_,_,_, 2,_,_,_, 0,_,_,_,
  0,_,_,_, 3,_,_,_, 4,_,_,_, 3,_,_,_,
  2,_,_,_, 1,_,_,_, 0,_,_,_, _,_,_,_,
];
const SHOP_BASS_B = [
  3,_,_,_, 4,_,_,_, 5,_,_,_, 3,_,_,_,
  2,_,_,_, 3,_,_,_, 4,_,_,_, 2,_,_,_,
  1,_,_,_, 2,_,_,_, 3,_,_,_, 4,_,_,_,
  2,_,_,_, 1,_,_,_, 0,_,_,_, _,_,_,_,
];
const SHOP_ARP_A = [
  0,_,2,_, 3,_,5,_, 3,_,2,_, 5,_,3,_,
  1,_,3,_, 4,_,6,_, 4,_,3,_, 6,_,4,_,
  0,_,2,_, 4,_,5,_, 7,_,5,_, 4,_,2,_,
  2,_,4,_, 5,_,7,_, 5,_,3,_, 2,_,0,_,
];
const SHOP_ARP_B = shiftDeg(SHOP_ARP_A, 1);
const SHOP_LEAD_A = [
  5,_,6,_, 7,_,_,5, 6,_,5,_, 3,_,_,_,
  4,_,5,_, 6,_,_,4, 5,_,_,_, _,_,_,_,
  7,_,8,_, 10,_,_,8, 7,_,6,_, 5,_,_,_,
  6,_,5,_, 4,_,3,_, 5,_,_,_, _,_,_,_,
];
const SHOP_LEAD_B = [
  8,_,10,_, 11,_,_,10, 8,_,7,_, 6,_,_,_,
  7,_,8,_, 10,_,_,8, 7,_,_,_, _,_,_,_,
  10,_,8,_, 7,_,6,_, 5,_,6,_, 7,_,_,_,
  6,_,5,_, 3,_,2,_, 0,_,_,_, _,_,_,_,
];
const SHOP_DRUMS_A = bars4(
  ['K',_,_,'H', _,_,'H',_, 'T',_,_,'H', _,_,'O',_],
  ['K',_,_,'H', 'T',_,'H',_, 'K',_,_,'H', 'S',_,'H',_]
);

// ═══════════════════════════════════════════════════════════════════════
// 10. TREASURE & SECRET — Camera del Tesoro (F Lydian, 92 BPM, sparkling)
// ═══════════════════════════════════════════════════════════════════════
const TREAS_BASS_A = [
  0,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  2,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  3,_,_,_, _,_,_,_, 2,_,_,_, _,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const TREAS_BASS_B = [
  4,_,_,_, _,_,_,_, 6,_,_,_, _,_,_,_,
  3,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  2,_,_,_, _,_,_,_, 3,_,_,_, _,_,_,_,
  4,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const TREAS_ARP_A = [
  0,_,2,4, 7,_,9,11, 7,_,4,2, 7,_,9,_,
  2,_,4,6, 9,_,11,13, 9,_,6,4, 9,_,7,_,
  3,_,6,7, 10,_,13,14, 10,_,7,6, 10,_,9,_,
  1,_,4,6, 8,_,11,13, 8,_,6,4, 7,_,4,_,
];
const TREAS_ARP_B = [
  4,_,6,7, 11,_,13,14, 11,_,7,6, 11,_,9,_,
  3,_,6,7, 10,_,11,13, 10,_,7,6, 9,_,7,_,
  2,_,4,6, 9,_,11,13, 9,_,6,4, 7,_,6,_,
  4,_,7,9, 11,_,9,7, 4,_,2,0, _,_,_,_,
];
const TREAS_LEAD_A = [
  11,_,_,_, _,_,13,_, 14,_,_,_, 11,_,_,_,
  9,_,_,_, _,_,11,_, 13,_,_,_, _,_,_,_,
  10,_,_,_, _,_,13,_, 14,_,_,_, 13,_,_,11,
  9,_,_,_, _,_,_,_, 7,_,_,_, _,_,_,_,
];
const TREAS_LEAD_B = [
  14,_,_,_, _,_,13,_, 11,_,_,_, 9,_,_,_,
  10,_,_,_, _,_,11,_, 13,_,_,_, _,_,_,_,
  11,_,_,_, 13,_,_,14, 13,_,_,_, 11,_,_,9,
  7,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
];
const TREAS_DRUMS_A = bars4(
  ['K',_,_,_, _,_,_,_, 'H',_,_,_, _,_,_,_],
  ['K',_,_,_, _,_,_,'H', _,_,_,_, 'T',_,_,_]
);

// ═══════════════════════════════════════════════════════════════════════
// 11. CURSE ROOM — Altare Maledetto (C Locrian, 74 BPM, dissonant & detuned)
// ═══════════════════════════════════════════════════════════════════════
const CURSE_BASS_A = [
  0,_,_,_, _,_,_,_, 1,_,_,_, _,_,_,_,
  0,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, -1,_,_,_,
  0,_,_,_, _,_,_,_, 4,_,_,_, 1,_,_,_,
];
const CURSE_BASS_B = [
  4,_,_,_, _,_,_,_, 3,_,_,_, _,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
  4,_,_,_, 5,_,_,_, 4,_,_,_, 1,_,_,_,
  0,_,_,_, _,_,_,_, -1,_,_,_, 0,_,_,_,
];
const CURSE_ARP_A = [
  0,_,_,1, _,_,4,_, _,_,6,_, 4,_,_,1,
  0,_,_,4, _,_,5,_, _,_,4,_, 1,_,_,0,
  1,_,_,4, _,_,6,_, _,_,7,_, 4,_,_,1,
  0,_,_,1, _,_,4,_, _,_,1,_, 0,_,_,_,
];
const CURSE_ARP_B = shiftDeg(CURSE_ARP_A, 1);
const CURSE_LEAD_A = [
  7,_,_,_, _,_,_,_, 8,_,_,_, 7,_,_,_,
  4,_,_,_, _,_,_,_, _,_,_,_, 1,_,_,_,
  6,_,_,_, _,_,_,_, 7,_,_,_, 4,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const CURSE_LEAD_B = [
  11,_,_,_, _,_,_,_, 10,_,_,_, 8,_,_,_,
  7,_,_,_, _,_,_,_, 4,_,_,_, _,_,_,_,
  8,_,_,_, 7,_,_,_, 6,_,_,_, 4,_,_,_,
  1,_,_,_, _,_,_,_, 0,_,_,_, _,_,_,_,
];
const CURSE_DRUMS_A = bars4(
  ['K',_,_,_, _,_,_,_, 'T',_,_,_, _,_,_,_],
  ['K',_,_,_, _,_,_,_, _,_,_,_, 'T',_,_,'H']
);

// ═══════════════════════════════════════════════════════════════════════
// 12. BOSS GENERIC — Guardiano del Piano (D Chromatic Minor, 134 BPM)
// ═══════════════════════════════════════════════════════════════════════
const BOSS1_BASS_A = [
  0,0,_,0, 0,_,1,_, 0,0,_,0, 3,_,2,_,
  0,0,_,0, 0,_,1,_, 5,_,4,_, 3,_,1,_,
  0,0,_,0, 0,_,2,_, 3,3,_,3, 5,_,4,_,
  6,_,5,_, 4,_,3,_, 2,_,1,_, 0,_,1,_,
];
const BOSS1_BASS_B = [
  4,4,_,4, 4,_,5,_, 4,4,_,4, 6,_,5,_,
  3,3,_,3, 3,_,4,_, 3,3,_,3, 5,_,4,_,
  6,6,_,6, 5,_,4,_, 3,_,2,_, 1,_,0,_,
  0,0,1,_, 2,_,3,_, 4,_,5,_, 6,_,5,_,
];
const BOSS1_ARP_A = bars4(
  [0,3,6,10, 11,10,6,3, 0,1,6,10, 11,10,6,1],
  [0,3,6,10, 13,11,10,6, 4,6,8,11, 10,8,6,4]
);
const BOSS1_ARP_B = bars4(
  [4,6,10,13, 14,13,10,6, 3,6,9,13, 12,9,6,3],
  [6,8,10,13, 16,13,10,8, 0,3,6,10, 11,10,6,3]
);
const BOSS1_LEAD_A = [
  10,_,_,11, 10,_,6,_, 5,_,6,_, 10,_,_,_,
  11,_,_,13, 11,_,10,_, 6,_,_,_, _,_,_,_,
  10,_,_,11, 13,_,11,_, 10,_,8,_, 6,_,5,_,
  6,_,5,_, 3,_,1,_, 0,_,_,_, _,_,_,_,
];
const BOSS1_LEAD_B = [
  14,_,_,13, 11,_,10,_, 11,_,13,_, 14,_,_,_,
  16,_,_,14, 13,_,11,_, 10,_,_,_, _,_,_,_,
  13,_,11,_, 10,_,8,_, 6,_,8,_, 10,_,11,_,
  10,_,6,_, 5,_,3,_, 1,_,_,_, 0,_,_,_,
];
const BOSS1_COUNTER_A = [
  _,16,_,15, _,14,_,13, _,11,_,10, _,11,_,13,
  _,16,_,15, _,14,_,11, _,10,_,8, _,6,_,5,
  _,16,_,17, _,16,_,14, _,13,_,11, _,10,_,8,
  _,11,_,10, _,8,_,6, _,5,_,3, _,1,_,0,
];
const BOSS1_COUNTER_B = shiftDeg(BOSS1_COUNTER_A, 2);
const BOSS1_DRUMS_A = bars4(
  ['K','H','K','H', 'S','H','K','H', 'K','K','H','K', 'S','H','O','H'],
  ['K','H','K','K', 'S','H','K','H', 'K','K','T','K', 'S','T','O','H']
);
const BOSS1_DRUMS_B = bars4(
  ['K','K','H','K', 'S','H','K','K', 'K','K','H','K', 'S','H','O','K'],
  ['K','T','K','T', 'S','T','K','T', 'K','K','S','T', 'S','S','O','K']
);

// ═══════════════════════════════════════════════════════════════════════
// 13. BOSS TITAN — Colosso di Cenere (E Phrygian Dominant, 132 BPM, heavy)
// ═══════════════════════════════════════════════════════════════════════
const TITAN_BASS_A = [
  0,_,_,0, _,_,0,_, 1,_,_,_, 0,_,_,_,
  0,_,_,0, _,_,0,_, 3,_,_,_, 1,_,_,_,
  0,_,_,0, 1,_,0,_, 4,_,_,_, 3,_,_,_,
  1,_,_,_, 0,_,_,_, -1,_,_,_, 0,_,1,_,
];
const TITAN_BASS_B = [
  4,_,_,4, _,_,4,_, 5,_,_,_, 4,_,_,_,
  3,_,_,3, _,_,3,_, 1,_,_,_, 0,_,_,_,
  4,_,_,4, 5,_,4,_, 3,_,_,_, 1,_,_,_,
  0,_,1,_, 3,_,4,_, 5,_,4,_, 1,_,_,_,
];
const TITAN_ARP_A = bars4(
  [0,_,4,_, 7,_,8,_, 7,_,4,_, 1,_,0,_],
  [0,_,4,_, 7,_,10,_, 8,_,7,_, 4,_,1,_]
);
const TITAN_ARP_B = shiftDeg(TITAN_ARP_A, 3);
const TITAN_LEAD_A = [
  7,_,_,_, 8,_,_,_, 7,_,_,4, 2,_,_,_,
  4,_,_,_, 1,_,_,_, 0,_,_,_, _,_,_,_,
  7,_,_,_, 10,_,_,_, 8,_,_,7, 4,_,_,_,
  5,_,_,4, 2,_,_,1, 0,_,_,_, _,_,_,_,
];
const TITAN_LEAD_B = [
  11,_,_,_, 10,_,_,_, 8,_,_,7, 8,_,_,_,
  10,_,_,_, 8,_,_,_, 7,_,_,_, 4,_,_,_,
  11,_,_,10, 8,_,_,7, 5,_,_,4, 2,_,_,_,
  4,_,_,2, 1,_,_,_, 0,_,_,_, _,_,_,_,
];
const TITAN_COUNTER_A = [
  0,_,7,_, 8,_,7,_, 4,_,7,_, 8,_,10,_,
  7,_,8,_, 10,_,8,_, 7,_,4,_, 2,_,1,_,
  0,_,7,_, 10,_,11,_, 10,_,8,_, 7,_,4,_,
  5,_,7,_, 8,_,7,_, 4,_,2,_, 1,_,0,_,
];
const TITAN_COUNTER_B = shiftDeg(TITAN_COUNTER_A, 2);
const TITAN_DRUMS_A = bars4(
  ['K',_,'K','H', 'S',_,'K',_, 'K','K','H',_, 'S',_,'T','O'],
  ['K',_,'K','H', 'S',_,'T',_, 'K','T','K','T', 'S','T','O','K']
);
const TITAN_DRUMS_B = bars4(
  ['K','K','H','K', 'S','H','K','K', 'K','K','T','K', 'S','H','O','K'],
  ['K','T','K','T', 'S','T','T','K', 'K','K','S','K', 'S','S','O','K']
);

// ═══════════════════════════════════════════════════════════════════════
// 14. BOSS APEX — Sovrano dell'Oblio (A Chromatic Minor, 144 BPM, finale)
// ═══════════════════════════════════════════════════════════════════════
const APEX_BASS_A = [
  0,0,1,0, 0,0,3,0, 0,0,4,0, 5,_,4,_,
  0,0,1,0, 0,0,6,0, 5,_,4,_, 3,_,1,_,
  4,4,5,4, 4,4,6,4, 3,3,4,3, 3,_,2,_,
  1,1,2,1, 0,0,1,0, 6,_,5,_, 4,_,3,_,
];
const APEX_BASS_B = [
  6,6,7,6, 6,6,8,6, 5,5,6,5, 4,_,3,_,
  3,3,4,3, 3,3,5,3, 2,2,3,2, 1,_,0,_,
  4,4,6,4, 5,5,7,5, 6,6,8,6, 8,_,6,_,
  5,_,4,_, 3,_,2,_, 1,_,0,_, 6,_,5,_,
];
const APEX_ARP_A = bars4(
  [0,3,6,10, 13,10,6,3, 0,4,6,10, 14,10,6,4],
  [4,6,10,13, 16,13,10,6, 3,6,9,12, 15,12,9,6]
);
const APEX_ARP_B = bars4(
  [6,10,13,16, 18,16,13,10, 5,8,11,14, 16,14,11,8],
  [4,6,10,14, 16,14,10,6, 0,3,6,10, 13,10,6,3]
);
const APEX_LEAD_A = [
  10,_,13,_, 14,_,13,_, 11,_,10,_, 6,_,_,_,
  10,_,11,_, 13,_,14,_, 16,_,_,_, 14,_,13,_,
  14,_,16,_, 18,_,16,_, 14,_,13,_, 11,_,10,_,
  13,_,11,_, 10,_,8,_, 6,_,_,_, _,_,_,_,
];
const APEX_LEAD_B = [
  16,_,18,_, 20,_,18,_, 16,_,14,_, 13,_,_,_,
  14,_,16,_, 14,_,13,_, 11,_,_,_, 10,_,_,_,
  18,_,16,_, 14,_,13,_, 14,_,13,_, 11,_,10,_,
  11,_,10,_, 8,_,6,_, 10,_,_,_, _,_,_,_,
];
const APEX_COUNTER_A = [
  16,14,13,11, 10,11,13,14, 16,14,13,10, 11,10,8,6,
  13,11,10,8, 6,8,10,11, 13,14,16,14, 13,11,10,6,
  18,16,14,13, 11,13,14,16, 18,16,14,11, 13,11,10,8,
  14,13,11,10, 8,6,5,3, 6,8,10,11, 13,11,10,6,
];
const APEX_COUNTER_B = shiftDeg(APEX_COUNTER_A, 2);
const APEX_DRUMS_A = bars4(
  ['K','K','H','K', 'S','H','K','K', 'K','K','H','K', 'S','H','O','K'],
  ['K','K','H','K', 'S','K','T','K', 'K','K','T','K', 'S','S','O','K']
);
const APEX_DRUMS_B = bars4(
  ['K','K','T','K', 'S','H','K','K', 'K','K','T','K', 'S','T','O','K'],
  ['K','K','S','K', 'S','T','K','T', 'K','K','S','S', 'T','S','O','K']
);

// ═══════════════════════════════════════════════════════════════════════
// EXPORTED THEME REGISTRY (14 complete 16-bar original tracks)
// ═══════════════════════════════════════════════════════════════════════
export const THEMES = {
  title: {
    id: 'title',
    name: 'Corona di Cenere',
    bpm: 84,
    rootMidi: 50, // D3
    scale: 'dorian',
    leadDuty: 0.5,
    bassWave: 'triangle',
    ambience: 'ember',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(TITLE_BASS_A, TITLE_BASS_B),
      arp:     expandAABA(TITLE_ARP_A, TITLE_ARP_B),
      lead:    expandAABA(TITLE_LEAD_A, TITLE_LEAD_B),
      counter: expandAABA(TITLE_ARP_A, TITLE_ARP_B),
      pad:     expandAABA(pad4(0, -1, -2, -1), pad4(2, 3, 4, 1)),
      drums:   expandAABA(TITLE_DRUMS_A, TITLE_DRUMS_B),
    },
  },
  charsel: {
    id: 'charsel',
    name: 'Scelta dell Anima',
    bpm: 94,
    rootMidi: 50, // D3
    scale: 'dorian',
    leadDuty: 0.25,
    bassWave: 'triangle',
    ambience: 'ember',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(CHARSEL_BASS_A, CHARSEL_BASS_B),
      arp:     expandAABA(TITLE_ARP_A, TITLE_ARP_B),
      lead:    expandAABA(TITLE_LEAD_A, TITLE_LEAD_B),
      counter: expandAABA(shiftDeg(TITLE_ARP_A, 2), shiftDeg(TITLE_ARP_B, 2)),
      pad:     expandAABA(pad4(0, -1, -2, -1), pad4(2, 3, 4, 1)),
      drums:   expandAABA(CHARSEL_DRUMS_A, CHARSEL_DRUMS_B),
    },
  },
  biome_crypt: {
    id: 'biome_crypt',
    name: 'Cripta di Cenere',
    bpm: 98,
    rootMidi: 45, // A2
    scale: 'aeolian',
    leadDuty: 0.25,
    bassWave: 'sawtooth',
    ambience: 'drips',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(CRYPT_BASS_A, CRYPT_BASS_B),
      arp:     expandAABA(CRYPT_ARP_A, CRYPT_ARP_B),
      lead:    expandAABA(CRYPT_LEAD_A, CRYPT_LEAD_B),
      counter: expandAABA(CRYPT_COUNTER_A, CRYPT_COUNTER_B),
      pad:     expandAABA(pad4(0, 0, 5, 0), pad4(3, 2, 5, 0)),
      drums:   expandAABA(CRYPT_DRUMS_A, CRYPT_DRUMS_B),
    },
  },
  biome_inferno: {
    id: 'biome_inferno',
    name: 'Forgia d Inferno',
    bpm: 120,
    rootMidi: 52, // E3
    scale: 'phrygianDominant',
    leadDuty: 0.125,
    bassWave: 'sawtooth',
    ambience: 'ember',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(INFERNO_BASS_A, INFERNO_BASS_B),
      arp:     expandAABA(INFERNO_ARP_A, INFERNO_ARP_B),
      lead:    expandAABA(INFERNO_LEAD_A, INFERNO_LEAD_B),
      counter: expandAABA(INFERNO_COUNTER_A, INFERNO_COUNTER_B),
      pad:     expandAABA(pad4(0, 1, 0, 3), pad4(3, 1, 4, 0)),
      drums:   expandAABA(INFERNO_DRUMS_A, INFERNO_DRUMS_B),
    },
  },
  biome_abyss: {
    id: 'biome_abyss',
    name: 'Soglia dell Abisso',
    bpm: 88,
    rootMidi: 53, // F3
    scale: 'lydian',
    leadDuty: 0.5,
    bassWave: 'triangle',
    ambience: 'wind',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(ABYSS_BASS_A, ABYSS_BASS_B),
      arp:     expandAABA(ABYSS_ARP_A, ABYSS_ARP_B),
      lead:    expandAABA(ABYSS_LEAD_A, ABYSS_LEAD_B),
      counter: expandAABA(ABYSS_COUNTER_A, ABYSS_COUNTER_B),
      pad:     expandAABA(pad4(0, 3, 0, 1), pad4(4, 2, 3, 4)),
      drums:   expandAABA(ABYSS_DRUMS_A, ABYSS_DRUMS_B),
    },
  },
  biome_sanctuary: {
    id: 'biome_sanctuary',
    name: 'Santuario Dorato',
    bpm: 96,
    rootMidi: 48, // C3
    scale: 'dorian',
    leadDuty: 0.5,
    bassWave: 'triangle',
    ambience: 'chimes',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(SANC_BASS_A, SANC_BASS_B),
      arp:     expandAABA(SANC_ARP_A, SANC_ARP_B),
      lead:    expandAABA(SANC_LEAD_A, SANC_LEAD_B),
      counter: expandAABA(SANC_COUNTER_A, SANC_COUNTER_B),
      pad:     expandAABA(pad4(0, 3, 5, 1), pad4(3, 4, 5, 2)),
      drums:   expandAABA(SANC_DRUMS_A, SANC_DRUMS_B),
    },
  },
  biome_wilds: {
    id: 'biome_wilds',
    name: 'Terre Selvagge',
    bpm: 106,
    rootMidi: 55, // G3
    scale: 'phrygian',
    leadDuty: 0.25,
    bassWave: 'triangle',
    ambience: 'wind',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(WILDS_BASS_A, WILDS_BASS_B),
      arp:     expandAABA(WILDS_ARP_A, WILDS_ARP_B),
      lead:    expandAABA(WILDS_LEAD_A, WILDS_LEAD_B),
      counter: expandAABA(WILDS_COUNTER_A, WILDS_COUNTER_B),
      pad:     expandAABA(pad4(0, 1, 0, 3), pad4(3, 1, 4, 0)),
      drums:   expandAABA(WILDS_DRUMS_A, WILDS_DRUMS_B),
    },
  },
  biome_clockwork: {
    id: 'biome_clockwork',
    name: 'Macchina Eterna',
    bpm: 116,
    rootMidi: 47, // B2
    scale: 'harmonicMinor',
    leadDuty: 0.125,
    bassWave: 'sawtooth',
    ambience: 'steam',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(CLOCK_BASS_A, CLOCK_BASS_B),
      arp:     expandAABA(CLOCK_ARP_A, CLOCK_ARP_B),
      lead:    expandAABA(CLOCK_LEAD_A, CLOCK_LEAD_B),
      counter: expandAABA(CLOCK_COUNTER_A, CLOCK_COUNTER_B),
      pad:     expandAABA(pad4(0, 3, 4, 1), pad4(5, 3, 0, 6)),
      drums:   expandAABA(CLOCK_DRUMS_A, CLOCK_DRUMS_B),
    },
  },
  shop: {
    id: 'shop',
    name: 'Bottega del Viandante',
    bpm: 108,
    rootMidi: 55, // G3
    scale: 'majorPentatonic',
    leadDuty: 0.25,
    bassWave: 'triangle',
    ambience: 'chimes',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(SHOP_BASS_A, SHOP_BASS_B),
      arp:     expandAABA(SHOP_ARP_A, SHOP_ARP_B),
      lead:    expandAABA(SHOP_LEAD_A, SHOP_LEAD_B),
      counter: expandAABA(SHOP_ARP_A, SHOP_ARP_B),
      pad:     expandAABA(pad4(0, 1, 0, 2), pad4(3, 2, 1, 0)),
      drums:   expandAABA(SHOP_DRUMS_A, SHOP_DRUMS_A),
    },
  },
  treasure: {
    id: 'treasure',
    name: 'Camera del Tesoro',
    bpm: 92,
    rootMidi: 53, // F3
    scale: 'lydian',
    leadDuty: 0.5,
    bassWave: 'triangle',
    ambience: 'chimes',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(TREAS_BASS_A, TREAS_BASS_B),
      arp:     expandAABA(TREAS_ARP_A, TREAS_ARP_B),
      lead:    expandAABA(TREAS_LEAD_A, TREAS_LEAD_B),
      counter: expandAABA(TREAS_ARP_A, TREAS_ARP_B),
      pad:     expandAABA(pad4(0, 2, 3, 1), pad4(4, 3, 2, 4)),
      drums:   expandAABA(TREAS_DRUMS_A, TREAS_DRUMS_A),
    },
  },
  curse: {
    id: 'curse',
    name: 'Altare Maledetto',
    bpm: 74,
    rootMidi: 48, // C3
    scale: 'locrian',
    leadDuty: 0.125,
    bassWave: 'sawtooth',
    ambience: 'wind',
    detuneCents: -18,
    patterns: {
      bass:    expandAABA(CURSE_BASS_A, CURSE_BASS_B),
      arp:     expandAABA(CURSE_ARP_A, CURSE_ARP_B),
      lead:    expandAABA(CURSE_LEAD_A, CURSE_LEAD_B),
      counter: expandAABA(CURSE_ARP_A, CURSE_ARP_B),
      pad:     expandAABA(pad4(0, 1, 4, 0), pad4(4, 1, 4, 0)),
      drums:   expandAABA(CURSE_DRUMS_A, CURSE_DRUMS_A),
    },
  },
  boss_generic: {
    id: 'boss_generic',
    name: 'Guardiano del Piano',
    bpm: 134,
    rootMidi: 50, // D3
    scale: 'chromaticMinor',
    leadDuty: 0.125,
    bassWave: 'sawtooth',
    ambience: 'ember',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(BOSS1_BASS_A, BOSS1_BASS_B),
      arp:     expandAABA(BOSS1_ARP_A, BOSS1_ARP_B),
      lead:    expandAABA(BOSS1_LEAD_A, BOSS1_LEAD_B),
      counter: expandAABA(BOSS1_COUNTER_A, BOSS1_COUNTER_B),
      pad:     expandAABA(pad4(0, 0, 3, 6), pad4(4, 3, 6, 0)),
      drums:   expandAABA(BOSS1_DRUMS_A, BOSS1_DRUMS_B),
    },
  },
  boss_titan: {
    id: 'boss_titan',
    name: 'Colosso di Cenere',
    bpm: 132,
    rootMidi: 52, // E3
    scale: 'phrygianDominant',
    leadDuty: 0.25,
    bassWave: 'sawtooth',
    ambience: 'ember',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(TITAN_BASS_A, TITAN_BASS_B),
      arp:     expandAABA(TITAN_ARP_A, TITAN_ARP_B),
      lead:    expandAABA(TITAN_LEAD_A, TITAN_LEAD_B),
      counter: expandAABA(TITAN_COUNTER_A, TITAN_COUNTER_B),
      pad:     expandAABA(pad4(0, 1, 4, 1), pad4(4, 3, 4, 0)),
      drums:   expandAABA(TITAN_DRUMS_A, TITAN_DRUMS_B),
    },
  },
  boss_apex: {
    id: 'boss_apex',
    name: 'Sovrano dell Oblio',
    bpm: 144,
    rootMidi: 45, // A2
    scale: 'chromaticMinor',
    leadDuty: 0.125,
    bassWave: 'sawtooth',
    ambience: 'wind',
    detuneCents: 0,
    patterns: {
      bass:    expandAABA(APEX_BASS_A, APEX_BASS_B),
      arp:     expandAABA(APEX_ARP_A, APEX_ARP_B),
      lead:    expandAABA(APEX_LEAD_A, APEX_LEAD_B),
      counter: expandAABA(APEX_COUNTER_A, APEX_COUNTER_B),
      pad:     expandAABA(pad4(0, 0, 4, 1), pad4(6, 3, 4, 0)),
      drums:   expandAABA(APEX_DRUMS_A, APEX_DRUMS_B),
    },
  },
};

export function resolveTheme(themeId) {
  if (THEMES[themeId]) return THEMES[themeId];
  return THEMES.biome_crypt;
}

/**
 * Pure validation helper used by unit tests to ensure every theme is well-formed.
 */
export function validateTheme(theme) {
  const errors = [];
  if (!theme || typeof theme !== 'object') return ['Theme is not an object'];
  if (!theme.id) errors.push('Missing theme.id');
  if (typeof theme.bpm !== 'number' || theme.bpm < 50 || theme.bpm > 200) {
    errors.push(`Theme ${theme.id}: BPM ${theme.bpm} out of [50, 200]`);
  }
  if (!SCALES[theme.scale]) {
    errors.push(`Theme ${theme.id}: Unknown scale "${theme.scale}"`);
  }
  if (![0.125, 0.25, 0.5].includes(theme.leadDuty)) {
    errors.push(`Theme ${theme.id}: Invalid leadDuty ${theme.leadDuty}`);
  }
  const pats = theme.patterns || {};
  const requiredTracks = ['bass', 'arp', 'lead', 'counter', 'pad', 'drums'];
  const lengths = new Set();
  for (const track of requiredTracks) {
    const arr = pats[track];
    if (!Array.isArray(arr) || arr.length === 0) {
      errors.push(`Theme ${theme.id}: Missing or empty track "${track}"`);
      continue;
    }
    lengths.add(arr.length);
    if (track !== 'drums' && SCALES[theme.scale]) {
      for (let i = 0; i < arr.length; i++) {
        const deg = arr[i];
        if (deg === null || deg === undefined) continue;
        if (typeof deg !== 'number' || !Number.isInteger(deg)) {
          errors.push(`Theme ${theme.id}.${track}[${i}]: non-integer degree ${deg}`);
          break;
        }
        const midi = degreeToMidi(theme.rootMidi, theme.scale, deg);
        if (!isMidiInScale(midi, theme.rootMidi, theme.scale)) {
          errors.push(`Theme ${theme.id}.${track}[${i}]: midi ${midi} outside scale ${theme.scale}`);
          break;
        }
      }
    }
  }
  if (lengths.size !== 1) {
    errors.push(`Theme ${theme.id}: Inconsistent track lengths ${[...lengths].join(',')}`);
  }
  const len = [...lengths][0];
  if (len !== 256) {
    errors.push(`Theme ${theme.id}: Expected 16-bar loop (256 16th steps), got ${len}`);
  }
  return errors;
}
