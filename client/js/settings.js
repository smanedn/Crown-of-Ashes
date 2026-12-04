/**
 * Crown of Ashes — Versioned Client Settings Store (`coa_settings`)
 *
 * - Single source of truth for all client preferences (audio, video, gameplay, controls, accessibility)
 * - Schema versioned (`{ v: 1, ... }`), validated and clamped on load and update
 * - Migrates legacy `coa_sfx_muted` key automatically
 * - Pure validation & key-rebinding helpers so everything can be unit-tested in Node
 * - Safe in-memory fallback when localStorage is unavailable
 */

export const SETTINGS_STORAGE_KEY = 'coa_settings';
export const LEGACY_MUTE_KEY = 'coa_sfx_muted';
export const SETTINGS_VERSION = 1;

export const REBINDABLE_KEY_ACTIONS = [
  'keyMoveUp',
  'keyMoveDown',
  'keyMoveLeft',
  'keyMoveRight',
  'keyDash',
  'keyInteract',
  'keyInventory',
  'keyPause',
  'keyMute',
  'keyItemInfo',
];

export const DEFAULT_SETTINGS = Object.freeze({
  v: SETTINGS_VERSION,
  // Audio
  masterVolume: 80,
  musicVolume: 60,
  sfxVolume: 80,
  muted: false,
  muteOnBlur: true,
  muffleOnPause: true,
  // Video
  screenShake: 'normal',        // 'off' | 'low' | 'normal' | 'high'
  flashIntensity: 'normal',     // 'off' | 'low' | 'normal'
  crtScanlines: true,
  particles: 'normal',          // 'low' | 'normal' | 'high'
  pixelScale: 'auto',           // 'auto' | '2x' | '3x' | '4x'
  fullscreen: false,
  showFpsPing: false,
  // Gameplay
  itemInfoMode: 'nearby',       // 'off' | 'nearby' | 'hold'
  pickupMode: 'auto',           // 'auto' | 'press_e'
  damageNumbers: 'normal',      // 'off' | 'normal'
  showHitbox: 'off',            // 'off' | 'slow' | 'always'
  autoPauseBlur: true,
  showMinimap: true,
  // Controls
  keyMoveUp: 'w',
  keyMoveDown: 's',
  keyMoveLeft: 'a',
  keyMoveRight: 'd',
  keyDash: 'Shift',
  keyInteract: 'e',
  keyInventory: 'Tab',
  keyPause: 'p',
  keyMute: 'v',
  keyItemInfo: 'Alt',
  gamepadDeadzone: 25,          // 5..50 (%) -> 0.05..0.50
  gamepadAimAssist: 0,          // 0..100 (%)
  gamepadSwapFireDash: false,
  // Accessibility
  reduceMotion: false,
  highContrastBullets: false,
  colorBlindPalette: 'off',     // 'off' | 'deuteranopia' | 'protanopia' | 'tritanopia'
  largeText: false,
});

const SCHEMA = {
  masterVolume:        { type: 'int', min: 0, max: 100 },
  musicVolume:         { type: 'int', min: 0, max: 100 },
  sfxVolume:           { type: 'int', min: 0, max: 100 },
  muted:               { type: 'bool' },
  muteOnBlur:          { type: 'bool' },
  muffleOnPause:       { type: 'bool' },
  screenShake:         { type: 'enum', values: ['off', 'low', 'normal', 'high'] },
  flashIntensity:      { type: 'enum', values: ['off', 'low', 'normal'] },
  crtScanlines:        { type: 'bool' },
  particles:           { type: 'enum', values: ['low', 'normal', 'high'] },
  pixelScale:          { type: 'enum', values: ['auto', '2x', '3x', '4x'] },
  fullscreen:          { type: 'bool' },
  showFpsPing:         { type: 'bool' },
  itemInfoMode:        { type: 'enum', values: ['off', 'nearby', 'hold'] },
  pickupMode:          { type: 'enum', values: ['auto', 'press_e'] },
  damageNumbers:       { type: 'enum', values: ['off', 'normal'] },
  showHitbox:          { type: 'enum', values: ['off', 'slow', 'always'] },
  autoPauseBlur:       { type: 'bool' },
  showMinimap:         { type: 'bool' },
  keyMoveUp:           { type: 'key' },
  keyMoveDown:         { type: 'key' },
  keyMoveLeft:         { type: 'key' },
  keyMoveRight:        { type: 'key' },
  keyDash:             { type: 'key' },
  keyInteract:         { type: 'key' },
  keyInventory:        { type: 'key' },
  keyPause:            { type: 'key' },
  keyMute:             { type: 'key' },
  keyItemInfo:         { type: 'key' },
  gamepadDeadzone:     { type: 'int', min: 5, max: 50 },
  gamepadAimAssist:    { type: 'int', min: 0, max: 100 },
  gamepadSwapFireDash: { type: 'bool' },
  reduceMotion:        { type: 'bool' },
  highContrastBullets: { type: 'bool' },
  colorBlindPalette:   { type: 'enum', values: ['off', 'deuteranopia', 'protanopia', 'tritanopia'] },
  largeText:           { type: 'bool' },
};

export const SETTINGS_TABS = [
  {
    id: 'audio',
    label: 'AUDIO',
    items: [
      { key: 'masterVolume',  label: 'Volume principale',      type: 'slider', min: 0, max: 100, step: 5, suffix: '%' },
      { key: 'musicVolume',   label: 'Volume musica',          type: 'slider', min: 0, max: 100, step: 5, suffix: '%' },
      { key: 'sfxVolume',     label: 'Volume effetti',         type: 'slider', min: 0, max: 100, step: 5, suffix: '%' },
      { key: 'muted',         label: 'Disattiva audio',        type: 'toggle' },
      { key: 'muteOnBlur',    label: 'Silenzia fuori focus',   type: 'toggle' },
      { key: 'muffleOnPause', label: 'Musica soffusa in pausa',type: 'toggle' },
    ],
  },
  {
    id: 'video',
    label: 'VIDEO',
    items: [
      { key: 'screenShake',    label: 'Scossa schermo',     type: 'select', options: [['off','Off'], ['low','Bassa'], ['normal','Normale'], ['high','Alta']] },
      { key: 'flashIntensity', label: 'Intensità flash',    type: 'select', options: [['off','Off'], ['low','Bassa'], ['normal','Normale']] },
      { key: 'crtScanlines',   label: 'Scanline CRT',       type: 'toggle' },
      { key: 'particles',      label: 'Particelle',         type: 'select', options: [['low','Basse'], ['normal','Normali'], ['high','Alte']] },
      { key: 'pixelScale',     label: 'Scala pixel',        type: 'select', options: [['auto','Auto'], ['2x','2x'], ['3x','3x'], ['4x','4x']] },
      { key: 'fullscreen',     label: 'Schermo intero',     type: 'toggle' },
      { key: 'showFpsPing',    label: 'Mostra FPS e ping',  type: 'toggle' },
    ],
  },
  {
    id: 'gameplay',
    label: 'GIOCO',
    items: [
      { key: 'itemInfoMode',  label: 'Info oggetti',           type: 'select', options: [['off','Off'], ['nearby','Vicino'], ['hold','Tieni tasto']] },
      { key: 'pickupMode',    label: 'Raccolta oggetti',       type: 'select', options: [['auto','Automatica'], ['press_e','Premi Interagisci']] },
      { key: 'damageNumbers', label: 'Numeri danno',           type: 'select', options: [['off','Off'], ['normal','Normali']] },
      { key: 'showHitbox',    label: 'Hitbox giocatore',       type: 'select', options: [['off','Off'], ['slow','In dash/lento'], ['always','Sempre']] },
      { key: 'autoPauseBlur', label: 'Auto-pausa fuori focus', type: 'toggle' },
      { key: 'showMinimap',   label: 'Mostra minimappa',       type: 'toggle' },
    ],
  },
  {
    id: 'controls',
    label: 'COMANDI',
    items: [
      { key: 'keyMoveUp',           label: 'Muovi Su',              type: 'key' },
      { key: 'keyMoveDown',         label: 'Muovi Giù',             type: 'key' },
      { key: 'keyMoveLeft',         label: 'Muovi Sinistra',        type: 'key' },
      { key: 'keyMoveRight',        label: 'Muovi Destra',          type: 'key' },
      { key: 'keyDash',             label: 'Dash',                  type: 'key' },
      { key: 'keyInteract',         label: 'Interagisci / Compra',  type: 'key' },
      { key: 'keyInventory',        label: 'Inventario',            type: 'key' },
      { key: 'keyPause',            label: 'Pausa',                 type: 'key' },
      { key: 'keyMute',             label: 'Muta audio',            type: 'key' },
      { key: 'keyItemInfo',         label: 'Tasto Info Oggetti',    type: 'key' },
      { key: 'gamepadDeadzone',     label: 'Zona morta gamepad',    type: 'slider', min: 5, max: 50, step: 5, suffix: '%' },
      { key: 'gamepadAimAssist',    label: 'Mira assistita pad',    type: 'slider', min: 0, max: 100, step: 10, suffix: '%' },
      { key: 'gamepadSwapFireDash', label: 'Scambia fuoco/dash pad',type: 'toggle' },
    ],
  },
  {
    id: 'accessibility',
    label: 'ACCESSO',
    items: [
      { key: 'reduceMotion',        label: 'Riduci movimento',       type: 'toggle' },
      { key: 'highContrastBullets', label: 'Proiettili alto contr.', type: 'toggle' },
      { key: 'colorBlindPalette',   label: 'Palette daltonismo',     type: 'select', options: [['off','Off'], ['deuteranopia','Deuteranopia'], ['protanopia','Protanopia'], ['tritanopia','Tritanopia']] },
      { key: 'largeText',           label: 'Testo grande HUD',       type: 'toggle' },
    ],
  },
];

export function normalizeKeyValue(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw === ' ' ? 'Space' : raw.trim();
  if (!trimmed) return '';
  if (trimmed.length === 1) return trimmed.toLowerCase();
  return trimmed;
}

export function formatKeyLabel(key) {
  const k = normalizeKeyValue(key);
  if (!k) return '?';
  if (k === 'Space') return 'SPAZIO';
  if (k === 'Shift') return 'SHIFT';
  if (k === 'Tab') return 'TAB';
  if (k === 'Alt') return 'ALT';
  if (k === 'Control') return 'CTRL';
  if (k === 'ArrowUp') return 'SU';
  if (k === 'ArrowDown') return 'GIU';
  if (k === 'ArrowLeft') return 'SX';
  if (k === 'ArrowRight') return 'DX';
  return k.length === 1 ? k.toUpperCase() : k.toUpperCase();
}

export function validateSettingValue(key, rawValue) {
  const rule = SCHEMA[key];
  if (!rule) return undefined;
  const fallback = DEFAULT_SETTINGS[key];

  if (rule.type === 'int') {
    const num = Number(rawValue);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(rule.min, Math.min(rule.max, Math.round(num)));
  }
  if (rule.type === 'bool') {
    if (typeof rawValue === 'boolean') return rawValue;
    if (rawValue === '1' || rawValue === 1 || rawValue === 'true') return true;
    if (rawValue === '0' || rawValue === 0 || rawValue === 'false') return false;
    return fallback;
  }
  if (rule.type === 'enum') {
    return rule.values.includes(rawValue) ? rawValue : fallback;
  }
  if (rule.type === 'key') {
    const norm = normalizeKeyValue(rawValue);
    if (!norm || norm === 'Escape' || norm === 'F2' || norm === 'F3' || norm === 'F4') return fallback;
    return norm;
  }
  return fallback;
}

export function validateSettings(raw) {
  const out = { ...DEFAULT_SETTINGS, v: SETTINGS_VERSION };
  if (!raw || typeof raw !== 'object') return out;

  for (const key of Object.keys(SCHEMA)) {
    if (key in raw) {
      out[key] = validateSettingValue(key, raw[key]);
    }
  }

  // Deduplicate rebound keys if corrupted storage contained collisions
  const usedKeys = new Set();
  for (const act of REBINDABLE_KEY_ACTIONS) {
    const k = out[act];
    if (usedKeys.has(k)) {
      out[act] = DEFAULT_SETTINGS[act];
    }
    usedKeys.add(out[act]);
  }
  return out;
}

/**
 * Pure key-rebinding validator:
 * - Rejects Escape (reserved for pause) and debug function keys F2/F3/F4
 * - Rejects duplicate bindings across all rebindable actions
 */
export function validateKeyRebind(currentSettings, actionKey, rawKey) {
  if (!REBINDABLE_KEY_ACTIONS.includes(actionKey)) {
    return { ok: false, error: 'Azione non valida.' };
  }
  const norm = normalizeKeyValue(rawKey);
  if (!norm) {
    return { ok: false, error: 'Tasto non valido.' };
  }
  if (norm === 'Escape') {
    return { ok: false, error: 'Esc è riservato alla pausa.' };
  }
  if (norm === 'F2' || norm === 'F3' || norm === 'F4' || norm === 'F5' || norm === 'F9') {
    return { ok: false, error: `${norm} è riservato al sistema.` };
  }
  for (const other of REBINDABLE_KEY_ACTIONS) {
    if (other !== actionKey && normalizeKeyValue(currentSettings[other]) === norm) {
      return { ok: false, error: `Tasto [${formatKeyLabel(norm)}] già assegnato!` };
    }
  }
  return { ok: true, value: norm };
}

/**
 * Color-blind-safe bullet palette helper (pure, used by render.js).
 */
export const COLORBLIND_BULLETS = {
  off: null,
  // Okabe-Ito inspired high-separation palettes
  deuteranopia: { player: '#56b4e9', enemy: '#e69f00', enemyCore: '#ffffff' },
  protanopia:   { player: '#009e73', enemy: '#f0e442', enemyCore: '#ffffff' },
  tritanopia:   { player: '#0072b2', enemy: '#d55e00', enemyCore: '#ffffff' },
};

export function createSettingsStore(storage = null) {
  let memFallback = null;
  const listeners = new Map(); // key -> Set<cb> (key === '*' listens to all)

  function readStorage(k) {
    try {
      if (storage && typeof storage.getItem === 'function') return storage.getItem(k);
    } catch {}
    return memFallback && k in memFallback ? memFallback[k] : null;
  }

  function writeStorage(k, val) {
    try {
      if (storage && typeof storage.setItem === 'function') {
        storage.setItem(k, val);
        return true;
      }
    } catch {}
    if (!memFallback) memFallback = {};
    memFallback[k] = val;
    return false;
  }

  function loadInitial() {
    const rawJson = readStorage(SETTINGS_STORAGE_KEY);
    if (rawJson) {
      try {
        const parsed = JSON.parse(rawJson);
        return validateSettings(parsed);
      } catch {
        // Fall through to defaults/migration on corrupt JSON
      }
    }
    // Migrate legacy `coa_sfx_muted` if present
    const legacyMute = readStorage(LEGACY_MUTE_KEY);
    const migrated = { ...DEFAULT_SETTINGS, v: SETTINGS_VERSION };
    if (legacyMute === '1') {
      migrated.muted = true;
    }
    return migrated;
  }

  let state = loadInitial();

  function persist() {
    writeStorage(SETTINGS_STORAGE_KEY, JSON.stringify(state));
    // Keep legacy key in sync so older helpers stay consistent
    writeStorage(LEGACY_MUTE_KEY, state.muted ? '1' : '0');
  }

  function emit(key, val, prev) {
    const set = listeners.get(key);
    if (set) {
      for (const cb of set) {
        try { cb(val, prev, key); } catch {}
      }
    }
    const all = listeners.get('*');
    if (all) {
      for (const cb of all) {
        try { cb(val, prev, key); } catch {}
      }
    }
  }

  // Persist initial migrated state cleanly
  persist();

  return {
    getAll() {
      return { ...state };
    },
    get(key) {
      return key in state ? state[key] : DEFAULT_SETTINGS[key];
    },
    set(key, rawValue) {
      if (!(key in SCHEMA)) return false;
      const next = validateSettingValue(key, rawValue);
      const prev = state[key];
      if (next === prev) return false;
      state[key] = next;
      persist();
      emit(key, next, prev);
      return true;
    },
    rebind(actionKey, rawKey) {
      const res = validateKeyRebind(state, actionKey, rawKey);
      if (!res.ok) return res;
      const prev = state[actionKey];
      state[actionKey] = res.value;
      persist();
      emit(actionKey, res.value, prev);
      return { ok: true, value: res.value };
    },
    onChange(key, cb) {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key).add(cb);
      return () => {
        const set = listeners.get(key);
        if (set) set.delete(cb);
      };
    },
    reset() {
      const prevAll = { ...state };
      state = { ...DEFAULT_SETTINGS, v: SETTINGS_VERSION };
      persist();
      for (const key of Object.keys(SCHEMA)) {
        if (state[key] !== prevAll[key]) {
          emit(key, state[key], prevAll[key]);
        }
      }
      return { ...state };
    },
  };
}

// ── Default singleton instance for the browser client ──
const browserStorage = typeof localStorage !== 'undefined' ? localStorage : null;
export const settingsStore = createSettingsStore(browserStorage);

export function getSettings() { return settingsStore.getAll(); }
export function getSetting(key) { return settingsStore.get(key); }
export function setSetting(key, val) { return settingsStore.set(key, val); }
export function rebindSettingKey(actionKey, rawKey) { return settingsStore.rebind(actionKey, rawKey); }
export function onSettingChange(key, cb) { return settingsStore.onChange(key, cb); }
export function resetSettings() { return settingsStore.reset(); }

/**
 * Helper matching a keyboard event key against a configured action key.
 */
export function isActionKey(eventKey, actionKey) {
  const bound = getSetting(actionKey);
  const normEv = normalizeKeyValue(eventKey);
  return normEv !== '' && normEv === normalizeKeyValue(bound);
}
