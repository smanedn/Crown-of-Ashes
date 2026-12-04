import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { FLOORS, BDEFS } from '../shared/data.js';
import {
  THEMES,
  SCALES,
  BIOME_GROUPS,
  BOSS_THEME_GROUPS,
  makeAudioRng,
  midiToHz,
  degreeToMidi,
  isMidiInScale,
  getBiomeThemeForFloor,
  getBossThemeForId,
  resolveTheme,
  validateTheme,
} from '../client/js/audio/themes.js';
import { volumeToGain } from '../client/js/audio/engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

test('audio themes: full soundtrack roster (14 themes) is well-formed (16-bar loop, scale-pure notes, valid BPM)', () => {
  const required = [
    'title', 'charsel',
    'biome_crypt', 'biome_inferno', 'biome_abyss', 'biome_sanctuary', 'biome_wilds', 'biome_clockwork',
    'shop', 'treasure', 'curse',
    'boss_generic', 'boss_titan', 'boss_apex',
  ];
  for (const id of required) {
    assert.ok(THEMES[id], `Missing required soundtrack theme: ${id}`);
  }
  const ids = Object.keys(THEMES);
  assert.equal(ids.length, 14, `Expected 14 themes, got ${ids.length}`);
  const scalesUsed = new Set();
  const bpmsUsed = new Set();
  for (const id of ids) {
    const errors = validateTheme(THEMES[id]);
    assert.deepEqual(errors, [], `Theme ${id} failed validation: ${errors.join('; ')}`);
    scalesUsed.add(THEMES[id].scale);
    bpmsUsed.add(THEMES[id].bpm);
  }
  assert.ok(scalesUsed.size >= 6, `Expected rich scale variety (>=6), got ${scalesUsed.size}`);
  assert.ok(bpmsUsed.size >= 10, `Expected distinct tempos across tracks, got ${bpmsUsed.size}`);
});

test('audio themes: every one of the 26 BDEFS bosses resolves to a valid boss theme', () => {
  const bossIds = Object.keys(BDEFS);
  assert.equal(bossIds.length, 26);
  for (const bid of bossIds) {
    const tid = getBossThemeForId(bid);
    assert.ok(tid.startsWith('boss_'), `Boss ${bid} resolved to non-boss theme ${tid}`);
    assert.ok(THEMES[tid], `Boss ${bid} resolved to missing theme ${tid}`);
  }
  for (const [tid, list] of Object.entries(BOSS_THEME_GROUPS)) {
    assert.ok(THEMES[tid], `BOSS_THEME_GROUPS references missing theme ${tid}`);
    for (const bid of list) {
      assert.ok(BDEFS[bid], `BOSS_THEME_GROUPS.${tid} references unknown boss ${bid}`);
    }
  }
  assert.equal(resolveTheme('nonexistent').id, 'biome_crypt');
});

test('audio themes: BIOME_GROUPS partitions all 40 FLOORS cleanly without gaps or duplicates', () => {
  const seen = new Set();
  for (const [group, indices] of Object.entries(BIOME_GROUPS)) {
    for (const fi of indices) {
      assert.ok(fi >= 0 && fi < FLOORS.length, `Floor index ${fi} in ${group} out of range`);
      assert.ok(!seen.has(fi), `Duplicate floor index ${fi} across BIOME_GROUPS`);
      seen.add(fi);
    }
  }
  assert.equal(seen.size, FLOORS.length, `Expected all ${FLOORS.length} floors mapped to biome groups`);
  for (let fi = 0; fi < FLOORS.length; fi++) {
    const themeKey = getBiomeThemeForFloor(fi);
    assert.ok(themeKey.startsWith('biome_'), `Floor ${fi} mapped to invalid theme key ${themeKey}`);
  }
});

test('audio themes: pitch, scale degree conversion, and local RNG determinism', () => {
  assert.ok(Math.abs(midiToHz(69) - 440) < 1e-6, 'A4 (MIDI 69) must be 440 Hz');
  assert.ok(Math.abs(midiToHz(57) - 220) < 1e-6, 'A3 (MIDI 57) must be 220 Hz');

  for (const scaleName of Object.keys(SCALES)) {
    for (let deg = -7; deg <= 14; deg++) {
      const midi = degreeToMidi(50, scaleName, deg);
      assert.ok(isMidiInScale(midi, 50, scaleName), `Degree ${deg} in ${scaleName} produced out-of-scale MIDI ${midi}`);
    }
  }
  assert.equal(degreeToMidi(50, 'dorian', null), null);

  const r1 = makeAudioRng(987654);
  const r2 = makeAudioRng(987654);
  for (let i = 0; i < 50; i++) {
    assert.equal(r1.next(), r2.next());
  }
});

test('audio engine: perceptual volume curve v*v clamps cleanly', () => {
  assert.equal(volumeToGain(0), 0);
  assert.equal(volumeToGain(-0.5), 0);
  assert.equal(volumeToGain(0.5), 0.25);
  assert.equal(volumeToGain(1), 1);
  assert.equal(volumeToGain(2.5), 1);
  assert.equal(volumeToGain(NaN), 0);
});

test('audio purity guard: client/js/audio/ never imports shared/rng.js or uses Math.random', async () => {
  const dir = path.join(REPO_ROOT, 'client/js/audio');
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.js'));
  assert.ok(files.length >= 5, 'Expected modular audio folder with 5 files');
  for (const f of files) {
    const raw = await fs.readFile(path.join(dir, f), 'utf8');
    const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.ok(!code.includes('shared/rng'), `${f} must never import shared/rng.js`);
    assert.ok(!code.includes('Math.random'), `${f} should use its own local seeded RNG, not Math.random`);
  }
});
