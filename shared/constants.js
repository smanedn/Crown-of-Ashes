// ══ SHARED CONSTANTS ══
export const BW = 720;
export const BH = 560;
export const W = BW;
export const H = BH;
export const WALL = 44;
export const DOOR = 58;

export const DP = [
  { x: W / 2 - DOOR / 2, y: 0, w: DOOR, h: WALL + 8 },
  { x: W - WALL - 8, y: H / 2 - DOOR / 2, w: WALL + 8, h: DOOR },
  { x: W / 2 - DOOR / 2, y: H - WALL - 8, w: DOOR, h: WALL + 8 },
  { x: 0, y: H / 2 - DOOR / 2, w: WALL + 8, h: DOOR },
];

export const OPP = [2, 3, 0, 1];
export const DIR = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];
export const ENTRY = [
  { x: W / 2, y: WALL + 34 },
  { x: W - WALL - 34, y: H / 2 },
  { x: W / 2, y: H - WALL - 34 },
  { x: WALL + 34, y: H / 2 },
];

export const WIN_FLOOR = 39;
export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
