import { ITEMS } from './data.js';
import { mkPlayer } from './entities.js';
import { createWorld, getWorldRngState, setWorldRngState } from './sim.js';

export const SAVE_VERSION = 2;

function serializePlayer(p) {
  if (!p) return null;
  return {
    id: p.id,
    charIdx: p.charIdx,
    x: p.x,
    y: p.y,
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
    dashCd: p.dashCd || 0,
    dashMaxCd: p.dashMaxCd,
    dashing: p.dashing || 0,
    shootCd: p.shootCd || 0,
    autoPickup: p.autoPickup !== false,
    inv: p.inv.map(en => ({ id: en.id, count: en.count })),
    lustKills: p.lustKills || 0,
    graveExtra: p.graveExtra || 0,
  };
}

function deserializePlayer(data, fallbackId, ox = 0, oy = 0, rngLoot, nowMs = 0) {
  if (!data) return null;
  const p = mkPlayer(data.id || fallbackId, data.charIdx, ox, oy, rngLoot, data.autoPickup !== false);
  if (typeof data.x === 'number') p.x = data.x;
  if (typeof data.y === 'number') p.y = data.y;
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
  if (p.fx.doomed && p.fx.doomed > 10000 && nowMs > 0) {
    p.fx.doomed = Math.max(0, (p.fx.doomed - nowMs) / 1000);
  }
  p.dashCd = data.dashCd || 0;
  p.dashMaxCd = data.dashMaxCd;
  p.dashing = data.dashing || 0;
  p.shootCd = data.shootCd || 0;
  p.lustKills = data.lustKills || 0;
  p.graveExtra = data.graveExtra || 0;
  p.inv = [];
  (data.inv || []).forEach(sv => {
    const def = ITEMS.find(i => i.id === sv.id);
    if (def) p.inv.push({ id: sv.id, count: sv.count, def });
  });
  return p;
}

/**
 * Pure run serializer (v2): captures full world & map room state so reload
 * matches hashWorldState identically (pure deterministic helper).
 */
export function serializeRunState(world, savedAtMs = 0) {
  const rooms = {};
  for (const k of Object.keys(world.map || {})) {
    const r = world.map[k];
    rooms[k] = {
      cleared: Boolean(r.cleared),
      visited: Boolean(r.visited),
      trapdoor: Boolean(r.trapdoor),
      lootSpawned: Boolean(r.lootSpawned),
      treasureOpened: Boolean(r.treasureOpened),
      challengeCleared: Boolean(r.challengeCleared),
      doors: [...r.doors],
      items: (r.items || []).map(it => ({ x: it.x, y: it.y, r: it.r, id: it.def?.id })),
    };
  }
  return {
    v: SAVE_VERSION,
    tick: world.tick || 0,
    runSeed: world.runSeed,
    rngState: getWorldRngState(world),
    charIdx: world.charIdx,
    floorIdx: world.floorIdx,
    currentRoom: world.currentRoom || '0,0',
    isCoop: Boolean(world.isCoop),
    p1: serializePlayer(world.players[0]),
    p2: serializePlayer(world.players[1]),
    smallKeys: world.smallKeys || 0,
    hasBigKey: Boolean(world.hasBigKey),
    totalCoins: world.totalCoins || 0,
    roomsVisited: world.roomsVisited || 0,
    time: world.time || 0,
    rooms,
    savedAt: savedAtMs,
  };
}

/**
 * Pure run deserializer supporting v2 and migrating unversioned v1 saves.
 * Returns { ok, world, migrated, error }.
 */
export function deserializeRunState(rawData, fallbackSeed = 1, nowMs = 0) {
  if (!rawData || typeof rawData !== 'object' || !rawData.p1) {
    return { ok: false, error: 'Salvataggio corrotto o incompleto.' };
  }
  const version = typeof rawData.v === 'number' ? rawData.v : 1;
  if (version > SAVE_VERSION) {
    return { ok: false, error: `Versione salvataggio v${version} non supportata.` };
  }

  const runSeed = typeof rawData.runSeed === 'number' ? rawData.runSeed : fallbackSeed;
  const world = createWorld({
    charIdx: rawData.charIdx || 0,
    runSeed,
    floorIdx: rawData.floorIdx || 0,
    autoPickup: rawData.p1?.autoPickup !== false,
  });

  const p1 = deserializePlayer(rawData.p1, 'p1', rawData.isCoop ? -20 : 0, 0, world.rng.loot, nowMs);
  const p2 = rawData.isCoop ? deserializePlayer(rawData.p2, 'p2', 20, 0, world.rng.loot, nowMs) : null;
  world.players = p2 ? [p1, p2] : [p1];
  world.isCoop = Boolean(rawData.isCoop);
  world.tick = rawData.tick || 0;
  world.totalCoins = rawData.totalCoins || 0;
  world.roomsVisited = rawData.roomsVisited || 0;
  world.time = rawData.time || 0;
  world.smallKeys = rawData.smallKeys || 0;
  world.hasBigKey = Boolean(rawData.hasBigKey);

  if (rawData.currentRoom && world.map[rawData.currentRoom]) {
    world.currentRoom = rawData.currentRoom;
  }

  if (rawData.rooms && typeof rawData.rooms === 'object') {
    for (const [k, rs] of Object.entries(rawData.rooms)) {
      const rm = world.map[k];
      if (!rm || !rs) continue;
      rm.cleared = Boolean(rs.cleared);
      rm.visited = Boolean(rs.visited);
      rm.trapdoor = Boolean(rs.trapdoor);
      rm.lootSpawned = Boolean(rs.lootSpawned);
      rm.treasureOpened = Boolean(rs.treasureOpened);
      rm.challengeCleared = Boolean(rs.challengeCleared);
      if (Array.isArray(rs.doors) && rs.doors.length === 4) rm.doors = [...rs.doors];
      if (Array.isArray(rs.items)) {
        rm.items = rs.items
          .map(it => {
            const def = ITEMS.find(d => d.id === it.id);
            return def ? { x: it.x, y: it.y, r: it.r || 14, def } : null;
          })
          .filter(Boolean);
      }
    }
  }

  if (rawData.rngState) setWorldRngState(world, rawData.rngState);

  return { ok: true, world, migrated: version < SAVE_VERSION };
}
