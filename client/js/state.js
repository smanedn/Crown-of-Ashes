import { BW, BH, W, H } from '../shared/constants.js';
import { getSetting } from './settings.js';

export const canvas = document.getElementById('c');
export const ctx = canvas.getContext('2d');

export const VIRTUAL_W = 360;
export const VIRTUAL_H = 280;

export const view = {
  scale: 1,
  pixelScale: 2,
};

export function resize() {
  const fitX = window.innerWidth / VIRTUAL_W;
  const fitY = window.innerHeight / VIRTUAL_H;
  const maxFit = Math.min(fitX, fitY);
  const pref = getSetting('pixelScale');
  const forced = pref === '2x' ? 2 : pref === '3x' ? 3 : pref === '4x' ? 4 : 0;
  if (forced > 0) {
    view.pixelScale = forced;
    canvas.width = VIRTUAL_W * forced;
    canvas.height = VIRTUAL_H * forced;
  } else if (maxFit >= 1) {
    // Pick largest integer scale of the 360x280 native pixel grid; letterbox the rest
    view.pixelScale = Math.max(1, Math.floor(maxFit));
    canvas.width = VIRTUAL_W * view.pixelScale;
    canvas.height = VIRTUAL_H * view.pixelScale;
  } else {
    // Tiny viewport fallback (<360px wide): keep full room visible
    view.pixelScale = maxFit;
    canvas.width = Math.max(1, Math.floor(VIRTUAL_W * maxFit));
    canvas.height = Math.max(1, Math.floor(VIRTUAL_H * maxFit));
  }
  view.scale = canvas.width / BW;
  ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
  ctx.imageSmoothingEnabled = false;
}

export const mouse = { x: W / 2, y: H / 2, down: false };
export const keys = {};

export const ui = {
  scene: 'menu',
  returnTo: 'menu',
  menuIdx: 0,
  pauseIdx: 0,
  charSel: 0,
  guideTab: 0, // 0=controls, 1=rooms, 2=chars
  guideCharPage: 0,
  invScroll: 0,
  dmgFlash: 0,
  showInv: false,
  showDebug: false,
  showAudioDebug: typeof location !== 'undefined' && /[?&]audio-debug\b/.test(location.search),
  useLegacyShapes: false,
  invHover: null,
  invSelIdx: 0,
  invTarget: 1,
  infoHoldActive: false,
};

export const client = {
  world: null,
  localPlayer: null, // predicted local player in online matches
  onlineMatch: null, // { code, runSeed, localPlayerId, serverMapHash, localMapHash }
  achToast: null,    // { label, desc, reward, t }
  bossIntro: null,   // { bossId, bossName, t, maxT }
  fx: {
    shakeMag: 0,
    shakeTime: 0,
    shakeMaxT: 0.15,
    hitStop: 0,
    fps: 60,
    frameMs: 16.6,
  },
  particles: [],
  animators: new Map(), // entity key -> Animator instance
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
