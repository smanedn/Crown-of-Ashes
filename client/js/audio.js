// ══ PROCEDURAL RETRO WEB AUDIO SFX ══
const MUTE_KEY = 'coa_sfx_muted';

let ctx = null;
let muted = (() => {
  try { return localStorage.getItem(MUTE_KEY) === '1'; }
  catch { return false; }
})();
let lastShootMs = 0;

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try { ctx = new AudioCtx(); }
    catch { return null; }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch {}
  return muted;
}

export function unlockAudio() {
  ensureCtx();
}

function tone(freqStart, freqEnd, duration, type = 'square', gainPeak = 0.08, delay = 0) {
  const c = ensureCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function sfxShoot() {
  const now = performance.now();
  if (now - lastShootMs < 75) return;
  lastShootMs = now;
  tone(640, 260, 0.065, 'square', 0.045);
}

export function sfxDash() {
  tone(220, 520, 0.11, 'triangle', 0.075);
}

export function sfxHurt() {
  tone(170, 65, 0.16, 'sawtooth', 0.09);
}

export function sfxKill() {
  tone(320, 140, 0.08, 'square', 0.05);
}

export function sfxPickup() {
  tone(523.25, 523.25, 0.08, 'triangle', 0.07, 0);
  tone(783.99, 783.99, 0.12, 'triangle', 0.07, 0.07);
}

export function sfxRoomClear() {
  const notes = [440, 554.37, 659.25];
  notes.forEach((n, i) => tone(n, n, 0.11, 'triangle', 0.065, i * 0.07));
}

export function sfxBossDefeat() {
  const notes = [392, 493.88, 587.33, 783.99, 987.77];
  notes.forEach((n, i) => tone(n, n, 0.15, 'square', 0.06, i * 0.08));
}

export function sfxFloor() {
  tone(261.63, 196, 0.18, 'triangle', 0.07, 0);
  tone(392, 523.25, 0.22, 'triangle', 0.07, 0.14);
}

export function sfxAchievement() {
  const notes = [587.33, 739.99, 880, 1174.66];
  notes.forEach((n, i) => tone(n, n, 0.14, 'triangle', 0.075, i * 0.075));
}
