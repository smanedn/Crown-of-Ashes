import { ITEMS, getFloor } from '../shared/data.js';
import { mkPlayer } from '../shared/entities.js';
import { createWorld, getWorldRngState, setWorldRngState } from '../shared/sim.js';
import { client, ui, showClientMsg, generateRunSeed } from './state.js';

// ══ SAVE SYSTEM ══
const SAVE_KEY = 'coa_run';
const SCORE_KEY = 'coa_scores';
const DEFAULT_SCORES = { bestFloor: 0, bestKills: 0, bestTime: 0, totalRuns: 0 };

export function getSaveScores() {
  try {
    const d = localStorage.getItem(SCORE_KEY);
    return d ? { ...DEFAULT_SCORES, ...JSON.parse(d) } : { ...DEFAULT_SCORES };
  } catch {
    return { ...DEFAULT_SCORES };
  }
}

export function saveBestScore() {
  const world = client.world;
  if (!world || !world.players[0]) return;
  const p1 = world.players[0];
  const sc = getSaveScores();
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

function serializePlayer(p) {
  if (!p) return null;
  return {
    id: p.id,
    charIdx: p.charIdx,
    hp: p.hp,
    maxHp: p.maxHp,
    dmg: p.dmg,
    spd: p.spd,
    fr: p.fr,
    coins: p.coins,
    kills: p.kills,
    lvl: p.lvl,
    barrier: p.barrier,
    bspd: p.bspd,
    bulletLife: p.bulletLife,
    bounces: p.bounces,
    fx: { ...p.fx },
    dashMaxCd: p.dashMaxCd,
    inv: p.inv.map(en => ({ id: en.id, count: en.count })),
    lustKills: p.lustKills || 0,
    graveExtra: p.graveExtra || 0,
  };
}

function deserializePlayer(data, fallbackId, ox = 0, oy = 0, rngLoot) {
  if (!data) return null;
  const p = mkPlayer(data.id || fallbackId, data.charIdx, ox, oy, rngLoot);
  p.hp = data.hp;
  p.maxHp = data.maxHp;
  p.dmg = data.dmg;
  p.spd = data.spd;
  p.fr = data.fr;
  p.coins = data.coins;
  p.kills = data.kills;
  p.lvl = data.lvl;
  p.barrier = data.barrier;
  p.bspd = data.bspd;
  p.bulletLife = data.bulletLife;
  p.bounces = data.bounces;
  p.fx = { ...data.fx };
  // Migrate legacy v1.0 epoch-ms doomed timestamp to remaining seconds
  if (p.fx.doomed && p.fx.doomed > 10000) {
    p.fx.doomed = Math.max(0, (p.fx.doomed - Date.now()) / 1000);
  }
  p.dashMaxCd = data.dashMaxCd;
  p.lustKills = data.lustKills || 0;
  p.graveExtra = data.graveExtra || 0;
  p.inv = [];
  (data.inv || []).forEach(sv => {
    const def = ITEMS.find(i => i.id === sv.id);
    if (def) p.inv.push({ id: sv.id, count: sv.count, def });
  });
  return p;
}

export function saveCurrentRun(silent = false, force = false) {
  const world = client.world;
  if (!world || (!force && ui.scene !== 'game' && ui.scene !== 'pause')) return false;
  try {
    const data = {
      runSeed: world.runSeed,
      rngState: getWorldRngState(world),
      charIdx: world.charIdx,
      floorIdx: world.floorIdx,
      isCoop: world.isCoop,
      p1: serializePlayer(world.players[0]),
      p2: serializePlayer(world.players[1]),
      smallKeys: world.smallKeys || 0,
      hasBigKey: world.hasBigKey || false,
      totalCoins: world.totalCoins,
      roomsVisited: world.roomsVisited,
      time: world.time,
      savedAt: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    if (!silent) showClientMsg('Partita salvata! 💾', '#4af');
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
    ui.charSel = data.charIdx;

    const runSeed = typeof data.runSeed === 'number' ? data.runSeed : generateRunSeed();
    const world = createWorld({
      charIdx: data.charIdx,
      runSeed,
      floorIdx: data.floorIdx || 0,
    });

    const p1 = deserializePlayer(data.p1, 'p1', data.isCoop ? -20 : 0, 0, world.rng.loot);
    const p2 = data.isCoop ? deserializePlayer(data.p2, 'p2', 20, 0, world.rng.loot) : null;
    world.players = p2 ? [p1, p2] : [p1];
    world.isCoop = !!data.isCoop;
    world.totalCoins = data.totalCoins || 0;
    world.roomsVisited = data.roomsVisited || 0;
    world.time = data.time || 0;
    world.smallKeys = data.smallKeys || 0;
    world.hasBigKey = data.hasBigKey || false;
    if (data.rngState) setWorldRngState(world, data.rngState);

    client.world = world;
    client.particles = [];
    ui.showInv = false;
    ui.invHover = null;
    ui.invTarget = 1;
    ui.invScroll = 0;
    ui.scene = 'game';

    const fl = getFloor(data.floorIdx || 0);
    showClientMsg(`Partita caricata! ${fl.name} — Piano ${(data.floorIdx || 0) + 1}`, '#4af');
    return true;
  } catch (e) {
    console.error('Load error:', e);
    localStorage.removeItem(SAVE_KEY);
    return false;
  }
}

export function deleteSavedRun() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {}
}
