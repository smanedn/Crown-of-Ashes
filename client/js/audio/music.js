/**
 * Crown of Ashes — Procedural Adaptive Music Scheduler & Synthesizer
 *
 * - Look-ahead scheduler tied strictly to ctx.currentTime (LOOKAHEAD = 0.12s, TICK_MS = 25ms)
 * - Own local seeded RNG (never touches shared/rng.js)
 * - 3 adaptive layers (Explore / Combat / Danger) with smooth 1.2s–1.5s crossfades
 * - All instruments synthesized (pulse lead w/ duty cycle + vibrato, triangle/saw bass,
 *   noise+sine drums, arp pluck, detuned-saw pad, biome ambience bursts)
 * - Automatic node cleanup via trackVoice() -> disconnect() on ended (zero leaks)
 */

import {
  getAudioContext,
  getMusicBus,
  getNoiseBuffer,
  getPulseWave,
  isMuted,
  trackVoice,
  setLowHpEffect,
} from './engine.js';
import {
  makeAudioRng,
  resolveTheme,
  degreeToMidi,
  midiToHz,
  getBiomeThemeForFloor,
  getBossThemeForId,
} from './themes.js';
import {
  sfxHeartbeat,
  sfxFloor,
  sfxRoomClear,
  sfxBossDefeat,
  sfxAchievement,
  sfxLevelUp,
  sfxHurt,
  sfxRevive,
  sfxVictory,
  sfxGameOver,
  sfxPickupRarity,
} from './sfx.js';

const LOOKAHEAD = 0.12; // seconds scheduled ahead
const TICK_MS = 25;     // scheduler wake-up interval

const musicRng = makeAudioRng(0x600dbeef);

let timerId = null;
let running = false;
let currentTheme = resolveTheme('title');
let pendingThemeId = null;
let stepIndex = 0;
let nextNoteTime = 0;
let musicIntensity = 0;       // 0..1 continuous target
let activeLayerName = 'Explore';
let endlessBpmBonus = 0;
let bossPhaseTwo = false;
let lowHpActive = false;
let heartbeatTimer = 0;

// Adaptive layer sub-buses (connected to musicBus once AudioContext exists)
let layerGraphCtx = null;
let exploreBus = null;
let combatBus = null;
let dangerBus = null;
let musicThemeGain = null;

function ensureLayerBuses(ctx) {
  if (!ctx) return false;
  const musicBus = getMusicBus();
  if (!musicBus) return false;
  if (layerGraphCtx === ctx && exploreBus && combatBus && dangerBus && musicThemeGain) {
    return true;
  }
  layerGraphCtx = ctx;
  musicThemeGain = ctx.createGain();
  exploreBus = ctx.createGain();
  combatBus = ctx.createGain();
  dangerBus = ctx.createGain();

  musicThemeGain.gain.value = 1;
  exploreBus.gain.value = 1;
  combatBus.gain.value = 0.0001;
  dangerBus.gain.value = 0.0001;

  exploreBus.connect(musicThemeGain);
  combatBus.connect(musicThemeGain);
  dangerBus.connect(musicThemeGain);
  musicThemeGain.connect(musicBus);
  return true;
}

function getEffectiveBpm() {
  let bpm = currentTheme.bpm + endlessBpmBonus;
  if (musicIntensity >= 0.72) bpm *= 1.04; // Danger layer: +4% tempo
  if (bossPhaseTwo) bpm *= 1.05;
  return Math.max(55, Math.min(195, bpm));
}

function updateLayerGains(ctx, fadeSec = 1.35) {
  if (!ctx || !exploreBus) return;
  const now = ctx.currentTime;

  const targetExplore = 1.0;
  const targetCombat = musicIntensity >= 0.35 ? 1.0 : 0.0001;
  const targetDanger = musicIntensity >= 0.72 ? 1.0 : 0.0001;

  activeLayerName =
    musicIntensity >= 0.72 ? 'Danger' :
    musicIntensity >= 0.35 ? 'Combat' : 'Explore';

  const ramp = (g, val) => {
    try {
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(val, now + fadeSec);
    } catch {
      g.value = val;
    }
  };
  ramp(exploreBus.gain, targetExplore);
  ramp(combatBus.gain, targetCombat);
  ramp(dangerBus.gain, targetDanger);
}

// ═══════════════════════════════════════════════════════════════════════
// SYNTHESIZED INSTRUMENTS (all connect to a layer bus & auto-disconnect)
// ═══════════════════════════════════════════════════════════════════════

function playPulseLead(ctx, dest, time, freq, dur, duty = 0.25, vol = 0.085, bright = false, detuneCents = 0) {
  const osc = ctx.createOscillator();
  const wave = getPulseWave(ctx, duty);
  if (wave) osc.setPeriodicWave(wave);
  else osc.type = 'square';
  osc.frequency.setValueAtTime(freq, time);
  if (detuneCents) osc.detune.setValueAtTime(detuneCents, time);

  // Subtle vibrato LFO
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(5.4, time);
  lfoGain.gain.setValueAtTime(freq * 0.006, time);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(bright ? 5400 : 2800, time);
  filter.Q.value = 1.1;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(vol, time + 0.014);
  env.gain.exponentialRampToValueAtTime(vol * 0.55, time + Math.min(0.09, dur * 0.5));
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);

  trackVoice(osc, [lfo, lfoGain, filter, env], 'music');
  lfo.start(time);
  osc.start(time);
  lfo.stop(time + dur + 0.03);
  osc.stop(time + dur + 0.03);
}

function playBass(ctx, dest, time, freq, dur, waveType = 'triangle', vol = 0.14, detuneCents = 0) {
  const osc = ctx.createOscillator();
  osc.type = waveType;
  osc.frequency.setValueAtTime(freq, time);
  if (detuneCents) osc.detune.setValueAtTime(detuneCents, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(waveType === 'sawtooth' ? 520 : 900, time);
  filter.Q.value = 1.8;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(vol, time + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(filter);
  filter.connect(env);
  env.connect(dest);

  trackVoice(osc, [filter, env], 'music');
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function playArpPluck(ctx, dest, time, freq, dur, vol = 0.06) {
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(vol, time + 0.006);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc.connect(env);
  env.connect(dest);

  trackVoice(osc, [env], 'music');
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function playDetunedPad(ctx, dest, time, freq, dur, vol = 0.055, detuneCents = 0) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'sawtooth';
  osc2.type = 'sawtooth';
  osc1.frequency.setValueAtTime(freq, time);
  osc2.frequency.setValueAtTime(freq * (detuneCents ? 1.016 : 1.006), time);
  if (detuneCents) {
    osc1.detune.setValueAtTime(detuneCents, time);
    osc2.detune.setValueAtTime(-detuneCents * 0.6, time);
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(780, time);
  filter.Q.value = 0.8;

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(vol, time + Math.min(0.25, dur * 0.25));
  env.gain.setValueAtTime(vol * 0.85, time + dur * 0.72);
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(env);
  env.connect(dest);

  trackVoice(osc1, [osc2, filter, env], 'music');
  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur + 0.04);
  osc2.stop(time + dur + 0.04);
}

function playDrum(ctx, dest, time, kind) {
  const buf = getNoiseBuffer(ctx);
  if (kind === 'K') {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    env.gain.setValueAtTime(0.18, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(env);
    env.connect(dest);
    trackVoice(osc, [env], 'music');
    osc.start(time);
    osc.stop(time + 0.16);
  } else if (kind === 'T') {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, time);
    osc.frequency.exponentialRampToValueAtTime(88, time + 0.12);
    env.gain.setValueAtTime(0.12, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    osc.connect(env);
    env.connect(dest);
    trackVoice(osc, [env], 'music');
    osc.start(time);
    osc.stop(time + 0.15);
  } else if (kind === 'S' && buf) {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1200, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.11, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);
    src.connect(hp);
    hp.connect(env);
    env.connect(dest);
    trackVoice(src, [hp, env], 'music');
    src.start(time);
    src.stop(time + 0.12);
  } else if ((kind === 'H' || kind === 'O') && buf) {
    const dur = kind === 'O' ? 0.11 : 0.035;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(6200, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(kind === 'O' ? 0.055 : 0.04, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(dest);
    trackVoice(src, [hp, env], 'music');
    src.start(time);
    src.stop(time + dur + 0.02);
  }
}

function playAmbience(ctx, dest, time, kind) {
  const buf = getNoiseBuffer(ctx);
  if (!buf) return;
  if (kind === 'ember') {
    // Crisp crackle pop
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 + musicRng.next() * 2400, time);
    bp.Q.value = 3.5;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.028, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
    src.connect(bp);
    bp.connect(env);
    env.connect(dest);
    trackVoice(src, [bp, env], 'music');
    src.start(time);
    src.stop(time + 0.035);
  } else if (kind === 'drips') {
    // Hollow water drip sine ping
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const f = 920 + musicRng.next() * 480;
    osc.frequency.setValueAtTime(f, time);
    osc.frequency.exponentialRampToValueAtTime(f * 1.45, time + 0.055);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.025, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(env);
    env.connect(dest);
    trackVoice(osc, [env], 'music');
    osc.start(time);
    osc.stop(time + 0.07);
  } else if (kind === 'chimes') {
    // Soft luminous harmonic bell shimmer (Sanctuary / Treasure / Shop)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    const notes = [1046.5, 1174.66, 1318.5, 1567.98, 1760];
    const f = musicRng.pick(notes);
    osc.frequency.setValueAtTime(f, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.022, time + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);
    osc.connect(env);
    env.connect(dest);
    trackVoice(osc, [env], 'music');
    osc.start(time);
    osc.stop(time + 0.45);
  } else if (kind === 'steam') {
    // Short mechanical hiss (Clockwork / Factory)
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3400 + musicRng.next() * 1400, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.026, time + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
    src.connect(hp);
    hp.connect(env);
    env.connect(dest);
    trackVoice(src, [hp, env], 'music');
    src.start(time);
    src.stop(time + 0.16);
  } else if (kind === 'wind') {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 + musicRng.next() * 260, time);
    bp.Q.value = 2.0;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.022, time + 0.25);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.65);
    src.connect(bp);
    bp.connect(env);
    env.connect(dest);
    trackVoice(src, [bp, env], 'music');
    src.start(time);
    src.stop(time + 0.68);
  }
}

// ═══════════════════════════════════════════════════════════════════════
// LOOK-AHEAD STEP SCHEDULER
// ═══════════════════════════════════════════════════════════════════════

function scheduleStep(ctx, step, time, stepDur) {
  const th = currentTheme;
  const pats = th.patterns;
  const idx = step % pats.bass.length;
  const isDanger = musicIntensity >= 0.72;
  const detune = th.detuneCents || 0;

  // ── EXPLORE LAYER: Pad + Bass + Sparse Arpeggio + Ambience ──
  const padDeg = pats.pad[idx];
  if (padDeg !== null && padDeg !== undefined) {
    const m = degreeToMidi(th.rootMidi, th.scale, padDeg);
    playDetunedPad(ctx, exploreBus, time, midiToHz(m), stepDur * 14, 0.048, detune);
  }

  const bassDeg = pats.bass[idx];
  if (bassDeg !== null && bassDeg !== undefined) {
    const m = degreeToMidi(th.rootMidi - 12, th.scale, bassDeg);
    playBass(ctx, exploreBus, time, midiToHz(m), stepDur * 2.2, th.bassWave || 'triangle', 0.135, detune);
  }

  const arpDeg = pats.arp[idx];
  if (arpDeg !== null && arpDeg !== undefined) {
    // Sparse variation in Explore (skip ~25% of off-beat plucks via local RNG)
    if (musicIntensity >= 0.35 || (idx % 2 === 0) || musicRng.next() > 0.25) {
      const m = degreeToMidi(th.rootMidi + 12, th.scale, arpDeg);
      playArpPluck(ctx, exploreBus, time, midiToHz(m), stepDur * 1.35, 0.052);
    }
  }

  // Biome ambience bursts occasionally on off-beats
  if (th.ambience && (idx % 4 === 2) && musicRng.next() < 0.16) {
    playAmbience(ctx, exploreBus, time, th.ambience);
  }

  // ── COMBAT LAYER: Drums + Pulse Lead ──
  const drum = pats.drums[idx];
  if (drum) {
    playDrum(ctx, combatBus, time, drum);
  }

  const leadDeg = pats.lead[idx];
  if (leadDeg !== null && leadDeg !== undefined) {
    const m = degreeToMidi(th.rootMidi + 12, th.scale, leadDeg);
    playPulseLead(ctx, combatBus, time, midiToHz(m), stepDur * 2.6, th.leadDuty, 0.075, isDanger || bossPhaseTwo, detune);
  }

  // ── DANGER LAYER & BOSS PHASE 2: Faster hats + Countermelody + Phase-2 octave drive ──
  if (isDanger) {
    if (idx % 2 === 1) {
      playDrum(ctx, dangerBus, time, bossPhaseTwo && idx % 8 === 7 ? 'O' : 'H');
    }
    if (bossPhaseTwo && (idx % 4 === 2) && !drum) {
      playDrum(ctx, dangerBus, time, 'K');
    }
    const counterDeg = pats.counter[idx];
    if (counterDeg !== null && counterDeg !== undefined) {
      const octShift = bossPhaseTwo && (idx % 8 === 0) ? 24 : 12;
      const m = degreeToMidi(th.rootMidi + octShift, th.scale, counterDeg);
      playPulseLead(ctx, dangerBus, time, midiToHz(m), stepDur * 1.4, 0.125, bossPhaseTwo ? 0.065 : 0.052, true, detune);
    }
  }
}

function schedulerTick() {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running' || isMuted()) return;
  if (!ensureLayerBuses(ctx)) return;

  // Catch up cleanly if tab was suspended/backgrounded
  if (nextNoteTime < ctx.currentTime - 0.25) {
    nextNoteTime = ctx.currentTime + 0.04;
  }

  while (nextNoteTime < ctx.currentTime + LOOKAHEAD) {
    const bpm = getEffectiveBpm();
    const stepDur = 60 / bpm / 4; // 16th note duration in seconds

    // Apply pending theme switch on bar boundary (every 16 steps) for musical continuity
    if (pendingThemeId && (stepIndex % 16 === 0)) {
      currentTheme = resolveTheme(pendingThemeId);
      pendingThemeId = null;
      stepIndex = 0;
    }

    scheduleStep(ctx, stepIndex, nextNoteTime, stepDur);
    nextNoteTime += stepDur;
    stepIndex = (stepIndex + 1) % currentTheme.patterns.bass.length;
  }

  // Soft low-HP heartbeat pulse (~1.1s interval)
  if (lowHpActive) {
    heartbeatTimer += TICK_MS / 1000;
    if (heartbeatTimer >= 1.15) {
      heartbeatTimer = 0;
      sfxHeartbeat();
    }
  } else {
    heartbeatTimer = 0;
  }
}

export function startMusic() {
  const ctx = getAudioContext();
  if (!ctx) return;
  ensureLayerBuses(ctx);
  if (running) return;
  running = true;
  nextNoteTime = ctx.currentTime + 0.06;
  updateLayerGains(ctx, 0.5);
  timerId = setInterval(schedulerTick, TICK_MS);
}

export function stopMusic() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
  running = false;
}

export function setMusicTheme(themeId, immediate = false) {
  const target = resolveTheme(themeId);
  if (target.id === currentTheme.id && !pendingThemeId) return;

  const ctx = getAudioContext();
  if (immediate || !ctx || ctx.state !== 'running') {
    currentTheme = target;
    pendingThemeId = null;
    stepIndex = 0;
    if (ctx) nextNoteTime = ctx.currentTime + 0.05;
    return;
  }

  // Smooth crossfade on next bar boundary
  pendingThemeId = target.id;
  if (musicThemeGain) {
    const now = ctx.currentTime;
    try {
      musicThemeGain.gain.cancelScheduledValues(now);
      musicThemeGain.gain.setValueAtTime(musicThemeGain.gain.value, now);
      musicThemeGain.gain.linearRampToValueAtTime(0.35, now + 0.25);
      musicThemeGain.gain.linearRampToValueAtTime(1.0, now + 0.85);
    } catch {}
  }
}

export function setMusicIntensity(val) {
  const next = Math.max(0, Math.min(1, Number(val) || 0));
  if (Math.abs(next - musicIntensity) < 0.02) return;
  musicIntensity = next;
  const ctx = getAudioContext();
  if (ctx) updateLayerGains(ctx, 1.35);
}

/**
 * High-level reactive hook called by mainLoop every frame (lightweight, change-detected).
 */
export function setMusicContext({
  scene = 'menu',
  floorIdx = 0,
  roomType = 'start',
  enemiesAlive = 0,
  hasBoss = false,
  bossId = null,
  bossPhase = 0,
  hpRatio = 1,
  isEndless = false,
} = {}) {
  bossPhaseTwo = Boolean(hasBoss && bossPhase > 0);
  const endlessDepth = isEndless ? Math.max(1, floorIdx - 39) : 0;
  endlessBpmBonus = isEndless ? Math.min(20, endlessDepth * 1.5) : 0;

  // Low HP (< 25%) heartbeat & gentle low-pass only during active gameplay
  const isPlaying = scene === 'game';
  lowHpActive = isPlaying && hpRatio > 0 && hpRatio < 0.25;
  setLowHpEffect(lowHpActive ? Math.min(1, (0.25 - hpRatio) / 0.25 * 0.7 + 0.3) : 0);

  if (scene === 'menu' || scene === 'guide' || scene === 'online' || scene === 'settings') {
    setMusicTheme('title');
    setMusicIntensity(0.1);
    return;
  }
  if (scene === 'charsel') {
    setMusicTheme('charsel');
    setMusicIntensity(0.42);
    return;
  }
  if (scene === 'gameover' || scene === 'endlesschoice') {
    setMusicTheme('title');
    setMusicIntensity(0.05);
    return;
  }

  // Gameplay routing: boss -> dedicated boss theme; special rooms -> shop/treasure/curse; else biome group
  const targetTheme = hasBoss
    ? getBossThemeForId(bossId)
    : roomType === 'shop'
      ? 'shop'
      : (roomType === 'treasure' || roomType === 'secret')
        ? 'treasure'
        : roomType === 'curse'
          ? 'curse'
          : isEndless && floorIdx >= 40
            ? 'biome_sanctuary'
            : getBiomeThemeForFloor(floorIdx);

  setMusicTheme(targetTheme);

  const endlessBoost = isEndless ? Math.min(0.2, endlessDepth * 0.02) : 0;
  let targetIntensity = Math.min(0.32, 0.15 + endlessBoost); // Explore
  if (roomType === 'shop' || roomType === 'treasure' || roomType === 'secret') {
    targetIntensity = 0.22; // Keep calm/playful in peaceful rooms
  } else if (hasBoss || (hpRatio > 0 && hpRatio < 0.25)) {
    targetIntensity = 0.92; // Danger
  } else if (enemiesAlive > 0) {
    targetIntensity = Math.min(0.7, 0.55 + endlessBoost); // Combat
  }
  setMusicIntensity(targetIntensity);
}

/**
 * Unified stinger dispatcher (Section 2.5).
 */
export function playStinger(kind, opts = {}) {
  switch (kind) {
    case 'floorChange': sfxFloor(); break;
    case 'roomClear': sfxRoomClear(); break;
    case 'bossDefeat': sfxBossDefeat(); break;
    case 'achievement': sfxAchievement(); break;
    case 'levelUp': sfxLevelUp(); break;
    case 'death': sfxHurt(opts.x); break;
    case 'revive': sfxRevive(); break;
    case 'victory': sfxVictory(); break;
    case 'gameOver': sfxGameOver(); break;
    case 'pickup': sfxPickupRarity(opts.rarity || 'common', opts.x); break;
    default: break;
  }
}

/**
 * Offline rendering helper for tests/browser-test.html (verifies scheduler + layer crossfade in OfflineAudioContext).
 */
export function renderThemePreviewOffline(offlineCtx, destBus, themeId = 'biome_crypt', steps = 16) {
  const th = resolveTheme(themeId);
  const stepDur = 60 / th.bpm / 4;
  const gExplore = offlineCtx.createGain();
  const gCombat = offlineCtx.createGain();
  gExplore.gain.setValueAtTime(1, 0);
  gCombat.gain.setValueAtTime(0.0001, 0);
  gCombat.gain.linearRampToValueAtTime(1.0, stepDur * steps * 0.6);
  gExplore.connect(destBus);
  gCombat.connect(destBus);

  for (let i = 0; i < steps; i++) {
    const t = i * stepDur;
    const b = th.patterns.bass[i % th.patterns.bass.length];
    if (b !== null && b !== undefined) {
      playBass(offlineCtx, gExplore, t, midiToHz(degreeToMidi(th.rootMidi - 12, th.scale, b)), stepDur * 2, th.bassWave, 0.15);
    }
    const l = th.patterns.lead[i % th.patterns.lead.length];
    if (l !== null && l !== undefined) {
      playPulseLead(offlineCtx, gCombat, t, midiToHz(degreeToMidi(th.rootMidi + 12, th.scale, l)), stepDur * 2, th.leadDuty, 0.1, false);
    }
  }
}

export function getMusicDebugStats() {
  return {
    running,
    themeId: currentTheme.id,
    themeName: currentTheme.name,
    pendingThemeId,
    layer: activeLayerName,
    bpm: Math.round(getEffectiveBpm()),
    intensity: +musicIntensity.toFixed(2),
    step: stepIndex,
    bar: Math.floor(stepIndex / 16) + 1,
    bossPhaseTwo,
    lowHpActive,
  };
}
