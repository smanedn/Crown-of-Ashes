/**
 * Crown of Ashes — Web Audio Engine Core
 *
 * Bus graph:
 *   sfxBus ───────────────────────────────────┐
 *   musicBus -> musicFilter -> musicDuckGain ─┼─> masterBus -> compressor -> destination
 *            └─> reverbSend -> convolver ─────┘
 *
 * Perceptual volume curve: gain = v * v (v in [0, 1]).
 * Purely client-side; never touches shared/ or simulation RNGs.
 */

import { getSetting, setSetting, onSettingChange } from '../settings.js';

export const MAX_SFX_VOICES = 24;

let ctx = null;
let masterBus = null;
let sfxBus = null;
let musicBus = null;
let musicFilter = null;
let musicDuckGain = null;
let musicPauseGain = null;
let reverbNode = null;
let reverbSend = null;
let compressor = null;
let cachedNoiseBuffer = null;

// PeriodicWave cache for pulse duty cycles (12.5%, 25%, 50%)
const pulseWaveCache = new Map();

// State (sourced cleanly from settings.js)
let muted = Boolean(getSetting('muted'));
let masterVol = (Number(getSetting('masterVolume')) || 80) / 100;
let musicVol = (Number(getSetting('musicVolume')) || 60) / 100;
let sfxVol = (Number(getSetting('sfxVolume')) || 80) / 100;
let paused = false;
let muffleOnPause = Boolean(getSetting('muffleOnPause'));
let muteOnBlur = Boolean(getSetting('muteOnBlur'));
let lowHpRatio = 0; // 0 = healthy, 1 = critical low HP
let blurred = false;
let duckUntil = 0;

let activeSfxVoices = 0;
let activeMusicVoices = 0;
let totalNodesCreated = 0;
let totalNodesDisconnected = 0;
let lifecycleBound = false;

onSettingChange('masterVolume', (v) => { masterVol = v / 100; applyBusGains(0.03); });
onSettingChange('musicVolume',  (v) => { musicVol = v / 100; applyBusGains(0.03); });
onSettingChange('sfxVolume',    (v) => { sfxVol = v / 100; applyBusGains(0.03); });
onSettingChange('muted',        (v) => { muted = Boolean(v); applyBusGains(0.03); });
onSettingChange('muteOnBlur',   (v) => { muteOnBlur = Boolean(v); });
onSettingChange('muffleOnPause',(v) => { muffleOnPause = Boolean(v); applyBusGains(0.1); });

export function volumeToGain(v) {
  const c = Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  return c * c;
}

function getAudioContextCtor() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

function buildImpulseResponse(audioCtx, durationSec = 1.1, decay = 2.6) {
  const rate = audioCtx.sampleRate;
  const len = Math.max(1, Math.floor(rate * durationSec));
  const buf = audioCtx.createBuffer(2, len, rate);
  // Deterministic local LCG so IR generation never touches Math.random or shared/rng
  let seed = 0x51a7c3d1;
  const nextRand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, decay);
      data[i] = nextRand() * env * 0.45;
    }
  }
  return buf;
}

export function getNoiseBuffer(audioCtx = ctx) {
  if (!audioCtx) return null;
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === audioCtx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const len = Math.floor(audioCtx.sampleRate * 1.0);
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 0x9e3779b9;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = (seed / 0xffffffff) * 2 - 1;
  }
  if (audioCtx === ctx) cachedNoiseBuffer = buf;
  return buf;
}

/**
 * Generate a band-limited PeriodicWave for a pulse wave with duty cycle d in (0, 1).
 * Supports 0.125 (12.5%), 0.25 (25%), 0.5 (50%) cleanly with Fourier coefficients.
 */
export function getPulseWave(audioCtx = ctx, duty = 0.25) {
  if (!audioCtx || typeof audioCtx.createPeriodicWave !== 'function') return null;
  const key = `${audioCtx === ctx ? 'live' : 'off'}_${duty}`;
  if (audioCtx === ctx && pulseWaveCache.has(key)) return pulseWaveCache.get(key);
  const harmonics = 32;
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    // Fourier series for rectangular pulse of duty cycle d
    const coeff = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    // Gentle Gibbs roll-off for warmer chiptune sound
    const sigma = Math.sin((n * Math.PI) / harmonics) / ((n * Math.PI) / harmonics);
    imag[n] = coeff * sigma;
  }
  const wave = audioCtx.createPeriodicWave(real, imag, { disableNormalization: false });
  if (audioCtx === ctx) pulseWaveCache.set(key, wave);
  return wave;
}

function buildGraph(audioCtx) {
  const cMaster = audioCtx.createGain();
  const cSfx = audioCtx.createGain();
  const cMusic = audioCtx.createGain();
  const cMusicFilter = audioCtx.createBiquadFilter();
  const cMusicPause = audioCtx.createGain();
  const cMusicDuck = audioCtx.createGain();
  const cReverbSend = audioCtx.createGain();
  const cComp = audioCtx.createDynamicsCompressor();

  cMusicFilter.type = 'lowpass';
  cMusicFilter.frequency.value = 18000;
  cMusicFilter.Q.value = 0.7;

  cMusicPause.gain.value = 1;
  cMusicDuck.gain.value = 1;
  cReverbSend.gain.value = 0.16;

  cComp.threshold.value = -14;
  cComp.knee.value = 18;
  cComp.ratio.value = 4;
  cComp.attack.value = 0.004;
  cComp.release.value = 0.15;

  // Wire graph
  cSfx.connect(cMaster);
  cMusic.connect(cMusicFilter);
  cMusicFilter.connect(cMusicPause);
  cMusicPause.connect(cMusicDuck);
  cMusicDuck.connect(cMaster);

  let cReverb = null;
  if (typeof audioCtx.createConvolver === 'function') {
    cReverb = audioCtx.createConvolver();
    cReverb.buffer = buildImpulseResponse(audioCtx, 1.0, 2.8);
    cMusicPause.connect(cReverbSend);
    cReverbSend.connect(cReverb);
    cReverb.connect(cMusicDuck);
  }

  cMaster.connect(cComp);
  cComp.connect(audioCtx.destination);

  return {
    masterBus: cMaster,
    sfxBus: cSfx,
    musicBus: cMusic,
    musicFilter: cMusicFilter,
    musicPauseGain: cMusicPause,
    musicDuckGain: cMusicDuck,
    reverbNode: cReverb,
    reverbSend: cReverbSend,
    compressor: cComp,
  };
}

/**
 * Create an isolated engine bus graph on an arbitrary AudioContext / OfflineAudioContext
 * (used by browser-test.html OfflineAudioContext verification).
 */
export function createOfflineAudioGraph(offlineCtx) {
  const g = buildGraph(offlineCtx);
  g.masterBus.gain.value = volumeToGain(0.8);
  g.sfxBus.gain.value = volumeToGain(0.8);
  g.musicBus.gain.value = volumeToGain(0.6);
  return g;
}

function applyBusGains(smoothSec = 0.04) {
  if (!ctx || !masterBus) return;
  const now = ctx.currentTime;
  const targetMaster = muted ? 0 : volumeToGain(masterVol);
  const targetSfx = volumeToGain(sfxVol);
  const targetMusic = volumeToGain(musicVol);

  const ramp = (param, val) => {
    try {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(val, now + smoothSec);
    } catch {
      param.value = val;
    }
  };

  ramp(masterBus.gain, targetMaster);
  ramp(sfxBus.gain, targetSfx);
  ramp(musicBus.gain, targetMusic);

  // Pause & low-HP filter/gain modulation
  if (musicPauseGain && musicFilter) {
    let pauseGain = 1;
    let cutoff = 18000;
    if (paused) {
      if (muffleOnPause) {
        pauseGain = 0.6; // 40% quieter
        cutoff = 720;
      } else {
        pauseGain = 0.0001; // fully muted while paused if muffle disabled? Wait: spec says "keeps playing, low-passed and 40% quieter (a setting can mute it fully)"
        cutoff = 720;
      }
    } else if (lowHpRatio > 0) {
      cutoff = Math.round(18000 - lowHpRatio * 15600); // drops gently toward ~2400 Hz at low HP
    }
    ramp(musicPauseGain.gain, pauseGain);
    try {
      musicFilter.frequency.cancelScheduledValues(now);
      musicFilter.frequency.setValueAtTime(musicFilter.frequency.value, now);
      musicFilter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff), now + 0.18);
    } catch {
      musicFilter.frequency.value = cutoff;
    }
  }
}

function bindWindowLifecycle() {
  if (lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
  lifecycleBound = true;

  const syncBlur = () => {
    const isHidden = document.hidden || blurred;
    if (!ctx) return;
    if (muteOnBlur && isHidden) {
      if (ctx.state === 'running') ctx.suspend().catch(() => {});
    } else if (!isHidden && !muted) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    }
  };

  document.addEventListener('visibilitychange', syncBlur);
  window.addEventListener('blur', () => { blurred = true; syncBlur(); });
  window.addEventListener('focus', () => { blurred = false; syncBlur(); });
}

export function ensureAudioContext() {
  if (ctx) {
    if (ctx.state === 'suspended' && !blurred && !(typeof document !== 'undefined' && document.hidden)) {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }
  const Ctor = getAudioContextCtor();
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    const g = buildGraph(ctx);
    masterBus = g.masterBus;
    sfxBus = g.sfxBus;
    musicBus = g.musicBus;
    musicFilter = g.musicFilter;
    musicPauseGain = g.musicPauseGain;
    musicDuckGain = g.musicDuckGain;
    reverbNode = g.reverbNode;
    reverbSend = g.reverbSend;
    compressor = g.compressor;
    applyBusGains(0.01);
    bindWindowLifecycle();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const c = ensureAudioContext();
  if (c && c.state === 'suspended') {
    c.resume().catch(() => {});
  }
  return c;
}

export function getAudioContext() { return ctx; }
export function getSfxBus() { return sfxBus; }
export function getMusicBus() { return musicBus; }

export function isMuted() { return muted; }

export function setMuted(v) {
  muted = Boolean(v);
  setSetting('muted', muted);
  applyBusGains(0.03);
}

export function toggleMute() {
  setMuted(!muted);
  return muted;
}

export function setMasterVolume(v) {
  masterVol = Math.max(0, Math.min(1, Number(v) || 0));
  applyBusGains(0.03);
}

export function setMusicVolume(v) {
  musicVol = Math.max(0, Math.min(1, Number(v) || 0));
  applyBusGains(0.03);
}

export function setSfxVolume(v) {
  sfxVol = Math.max(0, Math.min(1, Number(v) || 0));
  applyBusGains(0.03);
}

export function setAudioVolumes({ master, music, sfx } = {}) {
  if (master !== undefined) masterVol = Math.max(0, Math.min(1, Number(master) || 0));
  if (music !== undefined) musicVol = Math.max(0, Math.min(1, Number(music) || 0));
  if (sfx !== undefined) sfxVol = Math.max(0, Math.min(1, Number(sfx) || 0));
  applyBusGains(0.03);
}

export function setPausedAudio(isPaused) {
  const next = Boolean(isPaused);
  if (paused === next) return;
  paused = next;
  applyBusGains(0.15);
}

export function setMuffleOnPause(enabled) {
  muffleOnPause = Boolean(enabled);
  applyBusGains(0.1);
}

export function setMuteOnBlur(enabled) {
  muteOnBlur = Boolean(enabled);
}

export function setLowHpEffect(ratio) {
  const r = Math.max(0, Math.min(1, Number(ratio) || 0));
  if (Math.abs(r - lowHpRatio) < 0.03) return;
  lowHpRatio = r;
  applyBusGains(0.25);
}

/**
 * Duck music by ~-6 dB (0.5 linear gain) for durationSec (default 1.2s)
 * during boss intros, achievement stingers, and game over.
 */
export function duckMusic(durationSec = 1.2, duckGain = 0.48) {
  if (!ctx || !musicDuckGain) return;
  const now = ctx.currentTime;
  const end = now + Math.max(0.2, durationSec);
  if (end < duckUntil) return;
  duckUntil = end;
  try {
    musicDuckGain.gain.cancelScheduledValues(now);
    musicDuckGain.gain.setValueAtTime(musicDuckGain.gain.value, now);
    musicDuckGain.gain.linearRampToValueAtTime(duckGain, now + 0.05);
    musicDuckGain.gain.setValueAtTime(duckGain, Math.max(now + 0.06, end - 0.35));
    musicDuckGain.gain.linearRampToValueAtTime(1.0, end);
  } catch {
    musicDuckGain.gain.value = 1.0;
  }
}

/**
 * Voice cap & cleanup registry so zero nodes ever leak.
 */
export function canSpawnSfxVoice() {
  return activeSfxVoices < MAX_SFX_VOICES;
}

export function trackVoice(sourceNode, nodesToDisconnect = [], kind = 'sfx') {
  totalNodesCreated += nodesToDisconnect.length + 1;
  if (kind === 'sfx') activeSfxVoices++;
  else activeMusicVoices++;

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (kind === 'sfx') activeSfxVoices = Math.max(0, activeSfxVoices - 1);
    else activeMusicVoices = Math.max(0, activeMusicVoices - 1);
    try { sourceNode.disconnect(); } catch {}
    for (let i = 0; i < nodesToDisconnect.length; i++) {
      try { nodesToDisconnect[i].disconnect(); } catch {}
    }
    totalNodesDisconnected += nodesToDisconnect.length + 1;
  };
  sourceNode.onended = cleanup;
  return cleanup;
}

export function getEngineDebugStats() {
  return {
    state: ctx ? ctx.state : 'uninitialized',
    muted,
    paused,
    masterVol,
    musicVol,
    sfxVol,
    activeSfxVoices,
    activeMusicVoices,
    maxSfxVoices: MAX_SFX_VOICES,
    totalNodesCreated,
    totalNodesDisconnected,
    liveNodes: Math.max(0, totalNodesCreated - totalNodesDisconnected),
    lowHpRatio: +lowHpRatio.toFixed(2),
    reverbActive: Boolean(reverbNode),
    compressorActive: Boolean(compressor),
  };
}
