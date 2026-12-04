import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SETTINGS_STORAGE_KEY,
  LEGACY_MUTE_KEY,
  SETTINGS_VERSION,
  DEFAULT_SETTINGS,
  SETTINGS_TABS,
  validateSettings,
  validateKeyRebind,
  createSettingsStore,
  formatKeyLabel,
} from '../client/js/settings.js';

function makeMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    dump() { return Object.fromEntries(map.entries()); },
  };
}

test('settings: defaults, validation and clamping handle invalid/out-of-range inputs', () => {
  const clean = validateSettings({
    masterVolume: 999,
    musicVolume: -40,
    sfxVolume: 'not-a-number',
    muted: '1',
    screenShake: 'mega',
    pixelScale: '99x',
    gamepadDeadzone: 2,
    gamepadAimAssist: 150,
    colorBlindPalette: 'deuteranopia',
    keyMoveUp: 'Escape', // reserved!
  });

  assert.equal(clean.v, SETTINGS_VERSION);
  assert.equal(clean.masterVolume, 100);
  assert.equal(clean.musicVolume, 0);
  assert.equal(clean.sfxVolume, DEFAULT_SETTINGS.sfxVolume);
  assert.equal(clean.muted, true);
  assert.equal(clean.screenShake, 'normal');
  assert.equal(clean.pixelScale, 'auto');
  assert.equal(clean.gamepadDeadzone, 5);
  assert.equal(clean.gamepadAimAssist, 100);
  assert.equal(clean.colorBlindPalette, 'deuteranopia');
  assert.equal(clean.keyMoveUp, 'w');
});

test('settings: migrates legacy coa_sfx_muted=1 on first load', () => {
  const storage = makeMockStorage({ [LEGACY_MUTE_KEY]: '1' });
  const store = createSettingsStore(storage);
  assert.equal(store.get('muted'), true);
  assert.equal(store.get('masterVolume'), 80);

  const saved = JSON.parse(storage.getItem(SETTINGS_STORAGE_KEY));
  assert.equal(saved.v, SETTINGS_VERSION);
  assert.equal(saved.muted, true);
});

test('settings: persists across reloads, notifies onChange listeners, and resets cleanly', () => {
  const storage = makeMockStorage();
  const store1 = createSettingsStore(storage);
  const events = [];
  const off = store1.onChange('musicVolume', (next, prev) => events.push({ next, prev }));

  store1.set('musicVolume', 35);
  store1.set('crtScanlines', false);
  store1.set('pickupMode', 'press_e');
  off();
  store1.set('musicVolume', 45);

  assert.deepEqual(events, [{ next: 35, prev: 60 }]);

  // Reload from same storage
  const store2 = createSettingsStore(storage);
  assert.equal(store2.get('musicVolume'), 45);
  assert.equal(store2.get('crtScanlines'), false);
  assert.equal(store2.get('pickupMode'), 'press_e');

  // Reset restores defaults
  store2.reset();
  assert.equal(store2.get('musicVolume'), DEFAULT_SETTINGS.musicVolume);
  assert.equal(store2.get('crtScanlines'), DEFAULT_SETTINGS.crtScanlines);
  assert.equal(store2.get('pickupMode'), DEFAULT_SETTINGS.pickupMode);
});

test('settings: safe in-memory fallback when localStorage throws or is unavailable', () => {
  const brokenStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  const store = createSettingsStore(brokenStorage);
  assert.equal(store.get('masterVolume'), 80);
  store.set('masterVolume', 55);
  assert.equal(store.get('masterVolume'), 55);
});

test('settings: key rebinding rejects Escape, system keys, and duplicates', () => {
  const store = createSettingsStore(makeMockStorage());

  const escRes = store.rebind('keyDash', 'Escape');
  assert.equal(escRes.ok, false);

  const f2Res = store.rebind('keyDash', 'F2');
  assert.equal(f2Res.ok, false);

  const dupRes = store.rebind('keyDash', 'w'); // 'w' is keyMoveUp
  assert.equal(dupRes.ok, false);

  const okRes = store.rebind('keyDash', ' ');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.value, 'Space');
  assert.equal(store.get('keyDash'), 'Space');
  assert.equal(formatKeyLabel('Space'), 'SPAZIO');

  // Direct pure validator check
  const direct = validateKeyRebind(DEFAULT_SETTINGS, 'keyInteract', 'f');
  assert.equal(direct.ok, true);
  assert.equal(direct.value, 'f');
});

test('settings: all 5 UI tabs reference valid schema keys', () => {
  assert.equal(SETTINGS_TABS.length, 5);
  for (const tab of SETTINGS_TABS) {
    assert.ok(tab.items.length > 0);
    for (const item of tab.items) {
      assert.ok(item.key in DEFAULT_SETTINGS, `Tab ${tab.id} references unknown setting "${item.key}"`);
    }
  }
});
