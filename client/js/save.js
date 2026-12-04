import { getFloor } from '../shared/data.js';
import { SAVE_VERSION, serializeRunState, deserializeRunState } from '../shared/saveFormat.js';
import { client, ui, showClientMsg, generateRunSeed } from './state.js';

export { SAVE_VERSION, serializeRunState, deserializeRunState };

// ══ VERSIONED SAVE SYSTEM (v2) ══
const SAVE_KEY = 'coa_run';
const SCORE_KEY = 'coa_scores';
const DEFAULT_SCORES = { v: SAVE_VERSION, bestFloor: 0, bestKills: 0, bestTime: 0, totalRuns: 0 };

export function getSaveScores() {
  try {
    const d = localStorage.getItem(SCORE_KEY);
    return d ? { ...DEFAULT_SCORES, ...JSON.parse(d), v: SAVE_VERSION } : { ...DEFAULT_SCORES };
  } catch {
    return { ...DEFAULT_SCORES };
  }
}

export function saveBestScore() {
  const world = client.world;
  if (!world || !world.players[0]) return;
  const p1 = world.players[0];
  const sc = getSaveScores();
  sc.v = SAVE_VERSION;
  sc.totalRuns = (sc.totalRuns || 0) + 1;
  const floorReached = (world.floorIdx || 0) + 1;
  if (floorReached > sc.bestFloor) sc.bestFloor = floorReached;
  if (p1.kills > sc.bestKills) sc.bestKills = p1.kills;
  if (world.time > sc.bestTime) sc.bestTime = world.time;
  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(sc));
  } catch {}
}

export function recordRunAndClearSave() {
  saveBestScore();
  deleteSavedRun();
}

export function saveCurrentRun(silent = false, force = false) {
  const world = client.world;
  if (!world || (!force && ui.scene !== 'game' && ui.scene !== 'pause')) return false;
  try {
    const data = serializeRunState(world, Date.now());
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    if (!silent) showClientMsg('Partita salvata!', '#4af');
    return true;
  } catch {
    showClientMsg('Errore salvataggio!', '#f44');
    return false;
  }
}

export function hasSavedRun() {
  try {
    return !!localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}

export function getSavedInfo() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function loadSavedRun() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    const res = deserializeRunState(data, generateRunSeed(), Date.now());
    if (!res.ok) {
      localStorage.removeItem(SAVE_KEY);
      showClientMsg(res.error || 'Salvataggio incompatibile rimosso.', '#f44');
      return false;
    }

    ui.charSel = data.charIdx || 0;
    client.world = res.world;
    client.particles = [];
    ui.showInv = false;
    ui.invHover = null;
    ui.invSelIdx = 0;
    ui.invTarget = 1;
    ui.invScroll = 0;
    ui.scene = 'game';

    const fl = getFloor(res.world.floorIdx || 0);
    const migNote = res.migrated ? ' (migrato v2)' : '';
    showClientMsg(`Partita caricata! ${fl.name} — Piano ${(res.world.floorIdx || 0) + 1}${migNote}`, '#4af');
    return true;
  } catch (e) {
    console.error('Load error:', e);
    try { localStorage.removeItem(SAVE_KEY); } catch {}
    showClientMsg('Salvataggio corrotto rimosso.', '#f44');
    return false;
  }
}

export function deleteSavedRun() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}
