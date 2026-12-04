/**
 * Crown of Ashes — Procedural Web Audio SFX Library
 *
 * Features:
 * - ±3% pitch variation on repeated sounds (local PRNG, never touches shared/rng.js)
 * - 50 ms per-sound rate limit to keep bullet storms clean
 * - Subtle stereo panning from world X coordinate ([-0.35, +0.35])
 * - 24-voice cap + automatic node disconnect() via trackVoice()
 */

import {
  ensureAudioContext,
  getSfxBus,
  getNoiseBuffer,
  isMuted,
  canSpawnSfxVoice,
  trackVoice,
  duckMusic,
} from './engine.js';
import { makeAudioRng } from './themes.js';

const WORLD_W = 720;
const RATE_LIMIT_MS = 50;
const sfxRng = makeAudioRng(0x5f7a1234);
const lastPlayedMs = new Map();

function nowMs() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function canPlay(id, minGapMs = RATE_LIMIT_MS) {
  if (isMuted()) return false;
  if (!canSpawnSfxVoice()) return false;
  const t = nowMs();
  const prev = lastPlayedMs.get(id) || 0;
  if (t - prev < minGapMs) return false;
  lastPlayedMs.set(id, t);
  return true;
}

function jitterPitch(freq, amount = 0.03) {
  const factor = 1 + (sfxRng.next() * 2 - 1) * amount;
  return Math.max(20, freq * factor);
}

function worldXToPan(worldX) {
  if (typeof worldX !== 'number' || !Number.isFinite(worldX)) return 0;
  const norm = (worldX / WORLD_W) * 2 - 1;
  return Math.max(-0.35, Math.min(0.35, norm * 0.35));
}

function connectWithOptionalPan(ctx, node, worldX) {
  const dest = getSfxBus();
  if (!dest) return [];
  const pan = worldXToPan(worldX);
  if (Math.abs(pan) > 0.02 && typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    node.connect(panner);
    panner.connect(dest);
    return [panner];
  }
  node.connect(dest);
  return [];
}

function tone(freq, dur, type = 'square', vol = 0.14, freqEnd = null, delay = 0, worldX = null, pitchVar = 0.03) {
  const ctx = ensureAudioContext();
  if (!ctx || isMuted() || !canSpawnSfxVoice()) return;
  try {
    const t0 = ctx.currentTime + delay;
    const f0 = pitchVar > 0 ? jitterPitch(freq, pitchVar) : freq;
    const f1 = freqEnd !== null ? (pitchVar > 0 ? jitterPitch(freqEnd, pitchVar) : freqEnd) : null;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t0 + dur);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.008, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    const extra = connectWithOptionalPan(ctx, gain, worldX);
    trackVoice(osc, [gain, ...extra], 'sfx');
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {}
}

function noiseBurst(dur, vol = 0.12, filterFreq = 1400, filterType = 'bandpass', delay = 0, worldX = null) {
  const ctx = ensureAudioContext();
  if (!ctx || isMuted() || !canSpawnSfxVoice()) return;
  const buf = getNoiseBuffer(ctx);
  if (!buf) return;
  try {
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(jitterPitch(filterFreq, 0.05), t0);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src.connect(filter);
    filter.connect(gain);
    const extra = connectWithOptionalPan(ctx, gain, worldX);
    trackVoice(src, [filter, gain, ...extra], 'sfx');
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  } catch {}
}

// ═══════════════════════════════════════════════════════════════════════
// EXISTING 9 SFX (backwards-compatible signatures, optional worldX pan)
// ═══════════════════════════════════════════════════════════════════════

export function sfxShoot(worldX = null) {
  if (!canPlay('shoot', 50)) return;
  tone(540, 0.055, 'square', 0.065, 220, 0, worldX, 0.03);
}

export function sfxDash(worldX = null) {
  if (!canPlay('dash', 60)) return;
  tone(220, 0.095, 'triangle', 0.12, 660, 0, worldX, 0.03);
  noiseBurst(0.07, 0.05, 2200, 'highpass', 0, worldX);
}

export function sfxHurt(worldX = null) {
  if (!canPlay('hurt', 70)) return;
  tone(175, 0.16, 'sawtooth', 0.16, 62, 0, worldX, 0.03);
  noiseBurst(0.1, 0.09, 650, 'lowpass', 0, worldX);
}

export function sfxKill(worldX = null) {
  if (!canPlay('kill', 50)) return;
  tone(330, 0.07, 'square', 0.09, 540, 0, worldX, 0.03);
  noiseBurst(0.05, 0.05, 1800, 'bandpass', 0.01, worldX);
}

export function sfxPickup(worldX = null) {
  if (!canPlay('pickup', 55)) return;
  tone(523, 0.075, 'triangle', 0.12, null, 0, worldX, 0.02);
  tone(659, 0.095, 'triangle', 0.12, null, 0.055, worldX, 0.02);
}

export function sfxRoomClear() {
  if (!canPlay('roomClear', 150)) return;
  tone(440, 0.09, 'triangle', 0.12, null, 0, null, 0);
  tone(554, 0.09, 'triangle', 0.12, null, 0.075, null, 0);
  tone(659, 0.16, 'triangle', 0.14, null, 0.15, null, 0);
}

export function sfxBossDefeat() {
  if (!canPlay('bossDefeat', 300)) return;
  duckMusic(1.4, 0.45);
  tone(220, 0.12, 'sawtooth', 0.15, 110, 0, null, 0);
  tone(330, 0.12, 'triangle', 0.15, null, 0.11, null, 0);
  tone(440, 0.14, 'triangle', 0.16, null, 0.22, null, 0);
  tone(659, 0.34, 'triangle', 0.17, null, 0.34, null, 0);
}

export function sfxFloor() {
  if (!canPlay('floor', 200)) return;
  tone(310, 0.11, 'sine', 0.12, 460, 0, null, 0);
  tone(460, 0.15, 'sine', 0.13, 620, 0.09, null, 0);
}

export function sfxAchievement() {
  if (!canPlay('achievement', 250)) return;
  duckMusic(1.2, 0.48);
  tone(587, 0.09, 'triangle', 0.14, null, 0, null, 0);
  tone(740, 0.09, 'triangle', 0.14, null, 0.08, null, 0);
  tone(880, 0.11, 'triangle', 0.15, null, 0.16, null, 0);
  tone(1175, 0.26, 'triangle', 0.16, null, 0.25, null, 0);
}

// ═══════════════════════════════════════════════════════════════════════
// NEW 15+ SFX (Section 2.6)
// ═══════════════════════════════════════════════════════════════════════

export function sfxMenuMove() {
  if (!canPlay('menuMove', 45)) return;
  tone(440, 0.04, 'triangle', 0.075, 520, 0, null, 0.02);
}

export function sfxMenuConfirm() {
  if (!canPlay('menuConfirm', 60)) return;
  tone(523, 0.06, 'triangle', 0.11, null, 0, null, 0);
  tone(784, 0.11, 'triangle', 0.12, null, 0.05, null, 0);
}

export function sfxMenuBack() {
  if (!canPlay('menuBack', 60)) return;
  tone(440, 0.06, 'triangle', 0.1, 294, 0, null, 0);
}

export function sfxToggle(on = true) {
  if (!canPlay('toggle', 50)) return;
  tone(on ? 420 : 520, 0.05, 'square', 0.07, on ? 640 : 320, 0, null, 0.01);
}

export function sfxShopBuy(worldX = null) {
  if (!canPlay('shopBuy', 80)) return;
  tone(659, 0.065, 'triangle', 0.12, null, 0, worldX, 0.01);
  tone(880, 0.075, 'triangle', 0.13, null, 0.055, worldX, 0.01);
  tone(1318, 0.13, 'sine', 0.12, null, 0.11, worldX, 0);
}

export function sfxShopDeny(worldX = null) {
  if (!canPlay('shopDeny', 90)) return;
  tone(190, 0.09, 'sawtooth', 0.11, 145, 0, worldX, 0.02);
  tone(145, 0.12, 'sawtooth', 0.11, 110, 0.08, worldX, 0.02);
}

export function sfxDoorOpen(worldX = null) {
  if (!canPlay('doorOpen', 120)) return;
  noiseBurst(0.14, 0.08, 420, 'lowpass', 0, worldX);
  tone(130, 0.15, 'triangle', 0.11, 210, 0.02, worldX, 0.02);
}

export function sfxDoorLocked(worldX = null) {
  if (!canPlay('doorLocked', 140)) return;
  tone(160, 0.06, 'square', 0.1, 120, 0, worldX, 0.02);
  tone(130, 0.09, 'square', 0.1, 95, 0.07, worldX, 0.02);
}

export function sfxTelegraph(worldX = null) {
  if (!canPlay('telegraph', 100)) return;
  tone(660, 0.09, 'sine', 0.075, 990, 0, worldX, 0.03);
}

export function sfxBossIntro() {
  if (!canPlay('bossIntro', 400)) return;
  duckMusic(1.3, 0.45);
  tone(110, 0.42, 'sawtooth', 0.18, 52, 0, null, 0);
  tone(165, 0.36, 'sawtooth', 0.13, 73, 0.06, null, 0);
  noiseBurst(0.38, 0.12, 340, 'lowpass', 0.04, null);
}

export function sfxHeartbeat() {
  if (!canPlay('heartbeat', 420)) return;
  tone(78, 0.09, 'sine', 0.14, 48, 0, null, 0);
  tone(68, 0.11, 'sine', 0.11, 44, 0.14, null, 0);
}

export function sfxDashReady() {
  if (!canPlay('dashReady', 200)) return;
  tone(740, 0.045, 'sine', 0.065, 988, 0, null, 0.01);
}

export function sfxLevelUp() {
  if (!canPlay('levelUp', 200)) return;
  tone(440, 0.08, 'triangle', 0.13, null, 0, null, 0);
  tone(554, 0.08, 'triangle', 0.13, null, 0.065, null, 0);
  tone(659, 0.08, 'triangle', 0.14, null, 0.13, null, 0);
  tone(880, 0.22, 'triangle', 0.15, null, 0.195, null, 0);
}

export function sfxPickupRarity(rar = 'common', worldX = null) {
  if (!canPlay(`pickup_${rar}`, 55)) return;
  if (rar === 'legendary') {
    tone(587, 0.08, 'triangle', 0.13, null, 0, worldX, 0);
    tone(740, 0.08, 'triangle', 0.13, null, 0.06, worldX, 0);
    tone(880, 0.1, 'triangle', 0.14, null, 0.12, worldX, 0);
    tone(1175, 0.22, 'sine', 0.14, null, 0.19, worldX, 0);
  } else if (rar === 'cursed') {
    tone(311, 0.1, 'sawtooth', 0.11, 277, 0, worldX, 0.02);
    tone(233, 0.18, 'sawtooth', 0.12, 185, 0.09, worldX, 0.02);
  } else if (rar === 'rare') {
    tone(523, 0.075, 'triangle', 0.12, null, 0, worldX, 0.01);
    tone(659, 0.08, 'triangle', 0.12, null, 0.055, worldX, 0.01);
    tone(784, 0.14, 'triangle', 0.13, null, 0.11, worldX, 0.01);
  } else {
    sfxPickup(worldX);
  }
}

export function sfxChestOpen(worldX = null) {
  if (!canPlay('chestOpen', 140)) return;
  noiseBurst(0.09, 0.07, 900, 'bandpass', 0, worldX);
  tone(392, 0.08, 'triangle', 0.12, null, 0.04, worldX, 0);
  tone(523, 0.09, 'triangle', 0.13, null, 0.11, worldX, 0);
  tone(659, 0.18, 'triangle', 0.13, null, 0.18, worldX, 0);
}

export function sfxGameOver() {
  if (!canPlay('gameOver', 400)) return;
  duckMusic(1.5, 0.35);
  tone(294, 0.18, 'sawtooth', 0.13, 277, 0, null, 0);
  tone(261, 0.18, 'sawtooth', 0.13, 246, 0.18, null, 0);
  tone(220, 0.22, 'sawtooth', 0.14, 196, 0.36, null, 0);
  tone(147, 0.45, 'triangle', 0.15, 110, 0.56, null, 0);
}

export function sfxRevive() {
  if (!canPlay('revive', 200)) return;
  tone(330, 0.09, 'sine', 0.12, null, 0, null, 0);
  tone(440, 0.09, 'sine', 0.13, null, 0.07, null, 0);
  tone(659, 0.2, 'triangle', 0.14, null, 0.14, null, 0);
}

export function sfxVictory() {
  if (!canPlay('victory', 400)) return;
  duckMusic(1.5, 0.4);
  tone(523, 0.1, 'triangle', 0.14, null, 0, null, 0);
  tone(659, 0.1, 'triangle', 0.14, null, 0.1, null, 0);
  tone(784, 0.12, 'triangle', 0.15, null, 0.2, null, 0);
  tone(1046, 0.38, 'triangle', 0.16, null, 0.32, null, 0);
}
