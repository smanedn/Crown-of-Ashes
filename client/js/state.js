import { BW, BH, W, H } from '../shared/constants.js';

export const canvas = document.getElementById('c');
export const ctx = canvas.getContext('2d');

export const view = {
  scale: 1,
};

export function resize() {
  view.scale = Math.min(window.innerWidth / BW, window.innerHeight / BH);
  canvas.width = Math.floor(BW * view.scale);
  canvas.height = Math.floor(BH * view.scale);
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
}

export const mouse = { x: W / 2, y: H / 2, down: false };
export const keys = {};

export const ui = {
  scene: 'menu',
  charSel: 0,
  guideTab: 0, // 0=controls, 1=rooms, 2=chars
  guideCharPage: 0,
  invScroll: 0,
  dmgFlash: 0,
  showInv: false,
  showDebug: false,
  invHover: null,
  invTarget: 1,
};

export const client = {
  world: null,
  localPlayer: null, // predicted local player in online matches
  onlineMatch: null, // { code, runSeed, localPlayerId, serverMapHash, localMapHash }
  achToast: null,    // { label, desc, reward, t }
  particles: [],
  inputSeq: 0,
  pendingActions: {
    p1: { dash: false, interact: false },
    p2: { dash: false, interact: false },
  },
};

export function showClientMsg(text, color) {
  if (client.world) {
    client.world.msg = { text, color, t: 2.8 };
  }
}

export function generateRunSeed() {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0);
}
