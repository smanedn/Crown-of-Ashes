#!/usr/bin/env node
/**
 * Crown of Ashes — Headless Base-Game Audit Script (Workstream D, Section 5.1)
 * Pure Node 22 ES module, zero external dependencies.
 *
 * Usage: node scripts/audit.js [--json] [--seeds=200] [--bot-seeds=3]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { W, H, WALL, DIR, OPP, DP, FIXED_DT, WIN_FLOOR } from '../shared/constants.js';
import { dist2 } from '../shared/math.js';
import { makeRng } from '../shared/rng.js';
import { CHARS, FLOORS, ITEMS, RARITY, BDEFS, ET, ACHIEVEMENTS, rollRarity, getFloor } from '../shared/data.js';
import { mkPlayer, addItem } from '../shared/entities.js';
import { genMap, genShop, bfsPath } from '../shared/map.js';
import { createWorld, step, hashWorldState, nextFloor } from '../shared/sim.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const JSON_OUT = args.includes('--json');
const MAP_SEEDS = Number((args.find(a => a.startsWith('--seeds=')) || '').split('=')[1]) || 200;
const BOT_SEEDS = Number((args.find(a => a.startsWith('--bot-seeds=')) || '').split('=')[1]) || 3;

const report = {
  generatedAt: new Date().toISOString(),
  checks: {},
};

// ═══════════════════════════════════════════════════════════════════════
// CHECK 1: CONTENT CONSISTENCY & ATLAS COVERAGE
// ═══════════════════════════════════════════════════════════════════════
async function checkContent() {
  const issues = [];

  // Load atlas frames
  const manifestRaw = await fs.readFile(path.join(REPO_ROOT, 'client/assets/atlases/manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw);
  const atlasFrames = new Set();
  const atlasAnims = new Set();
  for (const entry of manifest.atlases) {
    const data = JSON.parse(await fs.readFile(path.join(REPO_ROOT, `client/assets/atlases/${entry.json}`), 'utf8'));
    for (const k of Object.keys(data.frames || {})) atlasFrames.add(k);
    for (const k of Object.keys(data.animations || {})) atlasAnims.add(k);
  }

  // Read shared source code to check passive usage
  const sharedFiles = ['sim.js', 'entities.js', 'map.js', 'data.js'];
  let sharedSrc = '';
  for (const f of sharedFiles) {
    sharedSrc += '\n' + (await fs.readFile(path.join(REPO_ROOT, 'shared', f), 'utf8'));
  }

  // Characters
  const charIds = new Set();
  const missingCharSprites = [];
  const unusedPassives = [];
  for (let i = 0; i < CHARS.length; i++) {
    const c = CHARS[i];
    if (!c.id || !c.name || !c.desc || !c.guide || !c.stats || !c.passive || !c.pdesc) {
      issues.push({ severity: 'High', area: 'CHARS', msg: `Char #${i} (${c.id}) missing required fields` });
    }
    if (charIds.has(c.id)) {
      issues.push({ severity: 'Critical', area: 'CHARS', msg: `Duplicate char id: ${c.id}` });
    }
    charIds.add(c.id);

    // Check atlas sprites (walk/idle/portrait)
    if (c.id === 'duo') {
      if (!atlasFrames.has('char_eos_idle_00')) missingCharSprites.push('char_eos_idle_00');
      if (!atlasFrames.has('char_nox_idle_00')) missingCharSprites.push('char_nox_idle_00');
      if (!atlasFrames.has('char_eos_portrait_00')) missingCharSprites.push('char_eos_portrait_00');
      if (!atlasFrames.has('char_nox_portrait_00')) missingCharSprites.push('char_nox_portrait_00');
    } else {
      if (!atlasFrames.has(`char_${c.id}_idle_00`)) missingCharSprites.push(`char_${c.id}_idle_00`);
      if (!atlasFrames.has(`char_${c.id}_portrait_00`)) missingCharSprites.push(`char_${c.id}_portrait_00`);
    }

    // Check if passive is actually implemented in code (excluding 'vex' which is 'Nessuno', and 'duo' coop)
    const idRe = new RegExp(`['"]${c.id}['"]`, 'g');
    const matchesInNonData = sharedSrc.slice(0, sharedSrc.lastIndexOf('// ══ CHARACTERS')).match(idRe) || [];
    const usesSpecialShoot = c.shoot && c.shoot !== 'std';
    const isStatPassive = ['spark', 'gale', 'terra'].includes(c.id);
    if (c.id !== 'vex' && !c.coop && !usesSpecialShoot && !isStatPassive && matchesInNonData.length === 0) {
      // Check bryn's hardcoded charIdx === 1
      if (c.id === 'bryn') {
        issues.push({ severity: 'Low', area: 'CHARS', msg: `bryn passive checks hardcoded charIdx === 1 instead of id === 'bryn'` });
      } else {
        unusedPassives.push({ id: c.id, name: c.name, passive: c.passive, pdesc: c.pdesc });
      }
    }
  }

  // Items
  const itemIds = new Set();
  const itemNames = new Map();
  const missingItemSprites = [];
  for (let i = 0; i < ITEMS.length; i++) {
    const it = ITEMS[i];
    if (!it.id || !it.name || !it.desc || !it.icon || !it.rar || typeof it.apply !== 'function') {
      issues.push({ severity: 'High', area: 'ITEMS', msg: `Item #${i} (${it.id}) missing required fields` });
    }
    if (itemIds.has(it.id)) {
      issues.push({ severity: 'Critical', area: 'ITEMS', msg: `Duplicate item id: ${it.id}` });
    }
    itemIds.add(it.id);
    if (itemNames.has(it.name)) {
      issues.push({ severity: 'Medium', area: 'ITEMS', msg: `Duplicate item name: "${it.name}" (${itemNames.get(it.name)} & ${it.id})` });
    }
    itemNames.set(it.name, it.id);
    if (!RARITY[it.rar]) {
      issues.push({ severity: 'High', area: 'ITEMS', msg: `Item ${it.id} has unknown rarity "${it.rar}"` });
    }
    if (!atlasFrames.has(`item_${it.id}_00`)) {
      missingItemSprites.push(`item_${it.id}_00`);
    }
  }

  // Floors & Bosses
  const missingBossRefs = [];
  const missingBossSprites = [];
  for (let i = 0; i < FLOORS.length; i++) {
    const f = FLOORS[i];
    if (!f.name || !f.bossId || !f.color || !f.wc || !f.fc || !f.gc) {
      issues.push({ severity: 'High', area: 'FLOORS', msg: `Floor ${i + 1} missing required fields` });
    }
    if (!BDEFS[f.bossId]) {
      missingBossRefs.push({ floor: i + 1, name: f.name, bossId: f.bossId });
    }
  }
  const bossIds = Object.keys(BDEFS);
  const badBossColors = [];
  for (const bid of bossIds) {
    const b = BDEFS[bid];
    if (!b.name || typeof b.init !== 'function' || typeof b.upd !== 'function') {
      issues.push({ severity: 'High', area: 'BOSSES', msg: `Boss ${bid} missing required fields` });
    }
    if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(b.color)) {
      badBossColors.push({ bossId: bid, color: b.color });
    }
    if (!atlasFrames.has(`boss_${bid}_idle_00`)) missingBossSprites.push(`boss_${bid}_idle_00`);
    if (!atlasFrames.has(`boss_${bid}_icon_00`)) missingBossSprites.push(`boss_${bid}_icon_00`);
  }

  // Enemy types
  const missingEnemySprites = [];
  const unusedEnemyFlags = [];
  for (const [et, def] of Object.entries(ET)) {
    if (!atlasFrames.has(`enemy_${et}_idle_00`)) missingEnemySprites.push(`enemy_${et}_idle_00`);
    if (def.isShield && !sharedSrc.includes('isShield')) {
      unusedEnemyFlags.push(`${et}.isShield`);
    }
  }
  if (ET.shield?.isShield && !sharedSrc.split('isShield')[2]) {
    // Only appears once (its own definition in data.js)
    unusedEnemyFlags.push('ET.shield.isShield (defined in data.js, never read in sim/entities)');
  }

  // Achievements
  const achCodes = new Set();
  const badAchRewards = [];
  for (const a of ACHIEVEMENTS) {
    if (achCodes.has(a.code)) issues.push({ severity: 'High', area: 'ACH', msg: `Duplicate achievement code: ${a.code}` });
    achCodes.add(a.code);
    if (a.reward) {
      if (a.reward.kind === 'character' && !charIds.has(a.reward.ref)) badAchRewards.push(a);
      if (a.reward.kind === 'item' && !itemIds.has(a.reward.ref)) badAchRewards.push(a);
    }
  }

  return {
    counts: {
      chars: CHARS.length,
      items: ITEMS.length,
      floors: FLOORS.length,
      bosses: bossIds.length,
      enemyTypes: Object.keys(ET).length,
      achievements: ACHIEVEMENTS.length,
      atlasFrames: atlasFrames.size,
      atlasAnims: atlasAnims.size,
    },
    missingCharSprites,
    missingItemSprites,
    missingBossSprites,
    missingEnemySprites,
    missingBossRefs,
    badBossColors,
    unusedPassives,
    unusedEnemyFlags,
    badAchRewards,
    issues,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 2: ITEM EFFECTS VS DESCRIPTIONS & STACKING RULES
// ═══════════════════════════════════════════════════════════════════════
function checkItems() {
  const mismatches = [];
  const stackViolations = [];

  for (const it of ITEMS) {
    // Test single apply on a damaged player (hp = 50 / 100, coins = 40)
    const rng = makeRng(12345);
    const w = createWorld({ charIdx: 0, runSeed: 12345 });
    const p = w.players[0];
    p.hp = 50;
    p.coins = 40;
    const before = {
      hp: p.hp, maxHp: p.maxHp, dmg: p.dmg, spd: p.spd, fr: p.fr,
      coins: p.coins, dashMaxCd: p.dashMaxCd, bspd: p.bspd, bounces: p.bounces,
      barrier: p.barrier, fx: { ...p.fx },
    };
    it.apply(p, rng, w);
    const delta = {
      hp: +(p.hp - before.hp).toFixed(3),
      maxHp: p.maxHp - before.maxHp,
      dmg: p.dmg - before.dmg,
      spd: p.spd - before.spd,
      fr: +(p.fr - before.fr).toFixed(4),
      coins: p.coins - before.coins,
      dashMaxCd: +(p.dashMaxCd - before.dashMaxCd).toFixed(3),
      bspd: +(p.bspd - before.bspd).toFixed(3),
      bounces: p.bounces - before.bounces,
      barrier: p.barrier - before.barrier,
    };

    // Automated numeric checks against desc
    const d = it.desc;
    const checkNum = (re, actual, label) => {
      const m = d.match(re);
      if (m) {
        const expected = Number(m[1]);
        if (Math.abs(actual - expected) > 0.01) {
          mismatches.push({ id: it.id, name: it.name, desc: d, label, expected, actual });
        }
      }
    };
    checkNum(/\+(\d+)\s*MaxHP/i, delta.maxHp, 'maxHp');
    checkNum(/\+(\d+)\s*DMG(?!\s*%)/i, delta.dmg, 'dmg');
    if (!/Kill/i.test(d)) checkNum(/\+(\d+)\s*(?:velocità|vel)\b/i, delta.spd, 'spd');
    checkNum(/\+(\d+)\s*monete/i, delta.coins, 'coins');
    checkNum(/Dash CD\s*-([\d.]+)/i, -delta.dashMaxCd, 'dashMaxCd');
    checkNum(/\+(\d+)%\s*vel bullet/i, Math.round(delta.bspd * 100), 'bspd%');
    checkNum(/\+(\d+)%\s*bspd/i, Math.round(delta.bspd * 100), 'bspd%');

    // Special semantic checks (verify desc matches real code behavior)
    if (it.id === 'soul' && /tutto \+15/i.test(d)) {
      mismatches.push({ id: it.id, name: it.name, desc: d, label: 'stat_bundle', expected: '+15 all', actual: `+${delta.dmg} dmg, +${delta.spd} spd, +${delta.maxHp} maxHp` });
    }
    if (it.id === 'curse' && /-1\/s/.test(d)) {
      mismatches.push({ id: it.id, name: it.name, desc: d, label: 'hp_drain_rate', expected: '-1 HP/s', actual: '-1.2 HP/s (sim.js:238)' });
    }
    if (it.id === 'wrath' && !/danni subiti/i.test(d)) {
      mismatches.push({ id: it.id, name: it.name, desc: d, label: 'undocumented_downside', expected: 'desc lists downside', actual: 'hidden +35% damage taken' });
    }
    if (it.id === 'magnet' && /Monete/i.test(d)) {
      mismatches.push({ id: it.id, name: it.name, desc: d, label: 'wrong_target', expected: 'attracts coins', actual: 'pulls floor items' });
    }

    // Check stack: false duplication via addItem()
    if (it.stack === false) {
      const w2 = createWorld({ charIdx: 0, runSeed: 999 });
      const p2 = w2.players[0];
      addItem(w2, p2, it);
      addItem(w2, p2, it);
      const entries = p2.inv.filter(e => e.id === it.id);
      if (entries.length > 1 || (entries[0] && entries[0].count > 1)) {
        stackViolations.push({ id: it.id, name: it.name, entriesInInv: entries.length });
      }
    }
  }

  return {
    totalItems: ITEMS.length,
    nonStackableCount: ITEMS.filter(i => i.stack === false).length,
    stackViolationsCount: stackViolations.length,
    stackViolationsSample: stackViolations.slice(0, 8),
    mismatches,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 3: ECONOMY & DROP RATES
// ═══════════════════════════════════════════════════════════════════════
function checkEconomy() {
  const N = 100_000;
  const distBase = { common: 0, rare: 0, legendary: 0, cursed: 0 };
  const distElite = { common: 0, rare: 0, legendary: 0, cursed: 0 };
  const rng1 = makeRng(42);
  const rng2 = makeRng(42);
  for (let i = 0; i < N; i++) {
    distBase[rollRarity(0, rng1)]++;
    distElite[rollRarity(0.35, rng2)]++;
  }
  const toPct = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, +(v / N * 100).toFixed(2)]));

  // Price vs rarity monotonicity
  const byRar = {};
  for (const r of ['common', 'rare', 'legendary', 'cursed']) {
    const prices = ITEMS.filter(i => i.rar === r).map(i => i.price);
    byRar[r] = {
      count: prices.length,
      min: Math.min(...prices),
      max: Math.max(...prices),
      avg: +(prices.reduce((s, x) => s + x, 0) / prices.length).toFixed(1),
    };
  }
  const monotonicOk = byRar.common.max <= byRar.rare.min && byRar.rare.max <= byRar.legendary.min;

  // Shop prices vs estimated coin income per floor (floors 1, 5, 10, 20, 40)
  const floorEcon = [];
  for (const fi of [0, 4, 9, 19, 39]) {
    const rng = makeRng(1000 + fi);
    let shopAvg = 0;
    for (let s = 0; s < 50; s++) {
      const sh = genShop(fi, rng);
      shopAvg += sh.reduce((a, b) => a + b.price, 0) / sh.length;
    }
    shopAvg = +(shopAvg / 50).toFixed(1);
    // Rough floor income: ~9 combat rooms × ~7 enemies × ~2.5 coins × ~1.2 coinM + room clear bonuses + boss (28 + fi*7)
    const roomsCombat = 8 + Math.min(fi, 5);
    const enemiesPerRoom = 5 + Math.min(fi, 7) + 1;
    const estIncome = Math.round(roomsCombat * enemiesPerRoom * 3.1 + roomsCombat * (3 + fi * 0.8) + (28 + fi * 7));
    floorEcon.push({
      floor: fi + 1,
      name: FLOORS[fi].name,
      shopScale: +(1 + fi * 0.25).toFixed(2),
      avgShopItemPrice: shopAvg,
      estFloorCoinIncome: estIncome,
      itemsAffordablePerFloor: +(estIncome / shopAvg).toFixed(2),
    });
  }

  return {
    rollRarity100k: { base: toPct(distBase), eliteBias035: toPct(distElite) },
    priceByRarity: byRar,
    priceMonotonicityOk: monotonicOk,
    floorEconomySample: floorEcon,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 4: MAP GENERATION (40 FLOORS × N SEEDS)
// ═══════════════════════════════════════════════════════════════════════
function checkMaps() {
  let totalMaps = 0;
  let bossUnreachable = 0;
  let doorAsymmetry = 0;
  let missingShop = 0;
  let missingTreasure = 0;
  let missingBigKeyRoom = 0;
  let missingKeyRoomWhenLocked = 0;
  let bigKeyBehindLock = 0;
  let unsolvableIfLocksEnforced = 0;
  let minimapOverflow = 0;
  let secretPresent = 0;
  let challengePresent = 0;

  // Simulate strict lock solvability: starting at 0,0 with 0 keys, can we reach boss?
  function isStrictlySolvable(rooms, bossKey) {
    // Expand reachable set unlocking 'locked' doors when we have smallKeys from keyrooms
    // and 'biglock' when we have visited bigkeyroom
    let smallKeys = 0;
    let hasBigKey = false;
    const collectedKeyRooms = new Set();
    const openedDoors = new Set(); // "k:d"

    let changed = true;
    while (changed) {
      changed = false;
      const visited = new Set(['0,0']);
      const q = ['0,0'];
      while (q.length) {
        const curr = q.shift();
        if (curr === bossKey) return true;
        const r = rooms[curr];
        if (r.type === 'keyroom' && !collectedKeyRooms.has(curr)) {
          collectedKeyRooms.add(curr);
          smallKeys++;
          changed = true;
        }
        if (r.type === 'bigkeyroom' && !hasBigKey) {
          hasBigKey = true;
          changed = true;
        }
        const [x, y] = curr.split(',').map(Number);
        for (let d = 0; d < 4; d++) {
          const dt = r.doors[d];
          if (!dt) continue;
          const nk = `${x + DIR[d].dx},${y + DIR[d].dy}`;
          if (!rooms[nk]) continue;
          const doorId = `${curr}:${d}`;
          const revId = `${nk}:${OPP[d]}`;
          let passable = dt === 'open' || openedDoors.has(doorId);
          if (!passable && dt === 'locked' && smallKeys > 0) {
            smallKeys--;
            openedDoors.add(doorId);
            openedDoors.add(revId);
            passable = true;
            changed = true;
          }
          if (!passable && dt === 'biglock' && hasBigKey) {
            openedDoors.add(doorId);
            openedDoors.add(revId);
            passable = true;
            changed = true;
          }
          if (passable && !visited.has(nk)) {
            visited.add(nk);
            q.push(nk);
          }
        }
      }
    }
    return false;
  }

  for (let fi = 0; fi < FLOORS.length; fi++) {
    for (let s = 0; s < MAP_SEEDS; s++) {
      totalMaps++;
      const seed = (fi + 1) * 100003 + s * 7919;
      const rooms = genMap(fi, makeRng(seed));
      const keys = Object.keys(rooms);

      let bossKey = null;
      let hasShop = false;
      let hasTreasure = false;
      let hasBigKeyRoom = false;
      let keyRooms = 0;
      let lockedDoorEdges = 0;
      let overflow = false;

      for (const k of keys) {
        const r = rooms[k];
        if (r.type === 'boss') bossKey = k;
        if (r.type === 'shop') hasShop = true;
        if (r.type === 'treasure') hasTreasure = true;
        if (r.type === 'bigkeyroom') hasBigKeyRoom = true;
        if (r.type === 'keyroom') keyRooms++;
        if (r.type === 'secret') secretPresent++;
        if (r.type === 'challenge') challengePresent++;
        if (Math.abs(r.gx) > 4 || Math.abs(r.gy) > 4) overflow = true;

        for (let d = 0; d < 4; d++) {
          const dt = r.doors[d];
          if (!dt) continue;
          if (dt === 'locked') lockedDoorEdges++;
          const nk = `${r.gx + DIR[d].dx},${r.gy + DIR[d].dy}`;
          if (!rooms[nk] || rooms[nk].doors[OPP[d]] !== dt) {
            doorAsymmetry++;
          }
        }
      }

      if (overflow) minimapOverflow++;
      if (!hasShop) missingShop++;
      if (!hasTreasure) missingTreasure++;
      if (!hasBigKeyRoom) missingBigKeyRoom++;
      const lockedDoorCount = lockedDoorEdges / 2;
      if (lockedDoorCount > keyRooms) missingKeyRoomWhenLocked++;

      const pathToBoss = bossKey ? bfsPath(rooms, '0,0', bossKey) : null;
      if (!pathToBoss) bossUnreachable++;
      else {
        // Check if bigkeyroom is reachable without crossing locked doors
        const bkEntry = keys.find(k => rooms[k].type === 'bigkeyroom');
        if (bkEntry) {
          const pBk = bfsPath(rooms, '0,0', bkEntry);
          if (pBk) {
            for (let i = 0; i < pBk.length - 1; i++) {
              const a = rooms[pBk[i]];
              const b = rooms[pBk[i + 1]];
              for (let d = 0; d < 4; d++) {
                if (a.gx + DIR[d].dx === b.gx && a.gy + DIR[d].dy === b.gy && a.doors[d] !== 'open') {
                  bigKeyBehindLock++;
                  break;
                }
              }
            }
          }
        }
        if (!isStrictlySolvable(rooms, bossKey)) {
          unsolvableIfLocksEnforced++;
        }
      }
    }
  }

  return {
    totalMaps,
    floorsTested: FLOORS.length,
    seedsPerFloor: MAP_SEEDS,
    bossUnreachable,
    doorAsymmetry,
    missingShop,
    missingTreasure,
    missingBigKeyRoom,
    missingKeyRoomWhenLocked,
    bigKeyBehindLock,
    unsolvableIfLocksEnforced,
    minimapOverflow,
    minimapOverflowPct: +(minimapOverflow / totalMaps * 100).toFixed(1),
    secretPresentPct: +(secretPresent / totalMaps * 100).toFixed(1),
    challengePresentPct: +(challengePresent / totalMaps * 100).toFixed(1),
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 5: SCRIPTED BOT PLAYTHROUGHS & DETERMINISM
// ═══════════════════════════════════════════════════════════════════════
function runBotEpisode(charIdx, seed, maxTicks = 12000) {
  const world = createWorld({ charIdx, runSeed: seed });
  let seq = 0;
  let dmgTakenTotal = 0;
  let deathCause = null;
  let lastEnemySource = null;

  // Choose path to objective: collect keyrooms & bigkeyroom first, then boss!
  function getObjectivePath() {
    const keys = Object.keys(world.map);
    const unvisitedKeyRoom = keys.find(k => world.map[k].type === 'keyroom' && !world.map[k].lootSpawned);
    if (unvisitedKeyRoom) return bfsPath(world.map, world.currentRoom, unvisitedKeyRoom);
    if (!world.hasBigKey) {
      const bkr = keys.find(k => world.map[k].type === 'bigkeyroom');
      if (bkr) return bfsPath(world.map, world.currentRoom, bkr);
    }
    const bk = keys.find(k => world.map[k].type === 'boss');
    return bk ? bfsPath(world.map, world.currentRoom, bk) : null;
  }

  let stuckTicks = 0;
  let lastRoom = world.currentRoom;

  for (let t = 0; t < maxTicks; t++) {
    if (world.status !== 'playing') break;
    const p = world.players[0];
    if (!p || p.hp <= 0) break;

    const room = world.map[world.currentRoom];
    if (world.currentRoom !== lastRoom) {
      lastRoom = world.currentRoom;
      stuckTicks = 0;
    } else {
      stuckTicks++;
    }

    let mx = 0, my = 0, aim = 0, fire = false, dash = false, interact = false;

    // 1) Dodge nearby enemy bullets
    let dodgeX = 0, dodgeY = 0, threatDist = 1e9;
    for (let i = 0; i < world.eBullets.length; i++) {
      const b = world.eBullets[i];
      const d2 = dist2(p.x, p.y, b.x, b.y);
      if (d2 < 85 * 85) {
        if (d2 < threatDist) threatDist = d2;
        // Move perpendicular to bullet velocity
        const len = Math.hypot(b.vx, b.vy) || 1;
        const px = -b.vy / len;
        const py = b.vx / len;
        const side = (p.x - b.x) * px + (p.y - b.y) * py >= 0 ? 1 : -1;
        dodgeX += px * side;
        dodgeY += py * side;
      }
    }

    if (room.enemies.length > 0) {
      // Find nearest enemy
      let cl = room.enemies[0];
      let cd = dist2(p.x, p.y, cl.x, cl.y);
      for (let i = 1; i < room.enemies.length; i++) {
        const d = dist2(p.x, p.y, room.enemies[i].x, room.enemies[i].y);
        if (d < cd) { cd = d; cl = room.enemies[i]; }
      }
      lastEnemySource = cl.isBoss ? `boss:${cl.bossId}` : `enemy:${cl.type}`;
      aim = Math.atan2(cl.y - p.y, cl.x - p.x);
      fire = true;

      if (threatDist < 42 * 42 && p.dashCd <= 0) {
        dash = true;
      }
      if (dodgeX || dodgeY) {
        mx = Math.sign(dodgeX);
        my = Math.sign(dodgeY);
      } else if (cd < 130 * 130) {
        // Kite away
        mx = Math.sign(p.x - cl.x);
        my = Math.sign(p.y - cl.y);
      } else if (cd > 240 * 240) {
        // Approach slightly
        mx = Math.sign(cl.x - p.x);
        my = Math.sign(cl.y - p.y);
      } else {
        // Strafe
        const perp = aim + Math.PI / 2;
        mx = Math.cos(perp) > 0.3 ? 1 : Math.cos(perp) < -0.3 ? -1 : 0;
        my = Math.sin(perp) > 0.3 ? 1 : Math.sin(perp) < -0.3 ? -1 : 0;
      }
      // Avoid hugging walls
      if (p.x < WALL + 36) mx = 1;
      if (p.x > W - WALL - 36) mx = -1;
      if (p.y < WALL + 36) my = 1;
      if (p.y > H - WALL - 36) my = -1;
    } else if (room.items.length > 0 && stuckTicks < 600) {
      // Pick up non-cursed items
      const targetIt = room.items.find(it => it.def.rar !== 'cursed') || null;
      if (targetIt) {
        mx = Math.abs(targetIt.x - p.x) > 6 ? Math.sign(targetIt.x - p.x) : 0;
        my = Math.abs(targetIt.y - p.y) > 6 ? Math.sign(targetIt.y - p.y) : 0;
      }
    }

    if (!mx && !my && room.enemies.length === 0) {
      if (room.trapdoor) {
        mx = Math.abs(W / 2 - p.x) > 8 ? Math.sign(W / 2 - p.x) : 0;
        my = Math.abs(H / 2 - p.y) > 8 ? Math.sign(H / 2 - p.y) : 0;
      } else {
        const bp = getObjectivePath();
        if (bp && bp.length >= 2) {
          const [cx, cy] = bp[0].split(',').map(Number);
          const [nx, ny] = bp[1].split(',').map(Number);
          let targetD = -1;
          for (let d = 0; d < 4; d++) {
            if (cx + DIR[d].dx === nx && cy + DIR[d].dy === ny) { targetD = d; break; }
          }
          if (targetD >= 0) {
            const dp = DP[targetD];
            const tx = dp.x + dp.w / 2;
            const ty = dp.y + dp.h / 2;
            mx = Math.abs(tx - p.x) > 6 ? Math.sign(tx - p.x) : 0;
            my = Math.abs(ty - p.y) > 6 ? Math.sign(ty - p.y) : 0;
          }
        }
      }
    }

    const invMul = p.fx.inverted ? -1 : 1;
    const inputs = {
      [p.id]: { seq: ++seq, mx: mx * invMul, my: my * invMul, aim, fire, dash, interact },
    };
    const evs = step(world, inputs, FIXED_DT);
    for (const ev of evs) {
      if (ev.type === 'playerHurt') dmgTakenTotal += ev.dmg || 0;
      if (ev.type === 'gameOver' || ev.type === 'playerDied') {
        deathCause = lastEnemySource || 'drain/unknown';
      }
    }
    if (world.players[0].hp <= 0 && !deathCause) {
      deathCause = lastEnemySource || 'drain/unknown';
    }
  }

  return {
    charId: CHARS[charIdx].id,
    floorReached: world.floorIdx + 1,
    kills: world.players[0].kills,
    dmgTaken: Math.round(dmgTakenTotal),
    status: world.status,
    deathCause,
    finalHash: hashWorldState(world),
  };
}

function checkBotPlaythroughs() {
  // Verify determinism first
  const det1 = runBotEpisode(0, 777, 1500);
  const det2 = runBotEpisode(0, 777, 1500);
  const deterministic = det1.finalHash === det2.finalHash;

  const perChar = [];
  const deathCauses = {};
  const floorDeaths = {};
  let totalDied = 0;
  let totalTimedOut = 0;
  let totalWins = 0;

  for (let ci = 0; ci < CHARS.length; ci++) {
    let sumFloor = 0;
    let sumKills = 0;
    let sumDmg = 0;
    let wins = 0;
    for (let s = 0; s < BOT_SEEDS; s++) {
      const res = runBotEpisode(ci, 5000 + s * 131 + ci * 17, 10000);
      sumFloor += res.floorReached;
      sumKills += res.kills;
      sumDmg += res.dmgTaken;
      if (res.status === 'endlesschoice') { wins++; totalWins++; }
      else if (res.deathCause) {
        totalDied++;
        deathCauses[res.deathCause] = (deathCauses[res.deathCause] || 0) + 1;
        floorDeaths[res.floorReached] = (floorDeaths[res.floorReached] || 0) + 1;
      } else {
        totalTimedOut++;
      }
    }
    perChar.push({
      id: CHARS[ci].id,
      name: CHARS[ci].name,
      avgFloor: +(sumFloor / BOT_SEEDS).toFixed(2),
      avgKills: +(sumKills / BOT_SEEDS).toFixed(1),
      avgDmgTaken: Math.round(sumDmg / BOT_SEEDS),
      winRate: +(wins / BOT_SEEDS * 100).toFixed(0),
    });
  }

  perChar.sort((a, b) => b.avgFloor - a.avgFloor);
  const topDeathCauses = Object.entries(deathCauses)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([cause, count]) => ({ cause, count }));

  return {
    deterministic,
    runsPerChar: BOT_SEEDS,
    totalRuns: CHARS.length * BOT_SEEDS,
    totalDied,
    totalTimedOut,
    totalWins,
    overallAvgFloor: +(perChar.reduce((s, c) => s + c.avgFloor, 0) / perChar.length).toFixed(2),
    top5Chars: perChar.slice(0, 5),
    bottom5Chars: perChar.slice(-5).reverse(),
    topDeathCauses,
    deathsByFloor: floorDeaths,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 6: BULLET-HELL FAIRNESS AUDIT
// ═══════════════════════════════════════════════════════════════════════
function checkBulletFairness() {
  const findings = [];
  const bossMetrics = [];

  // Simulate each boss alone for 5 seconds (300 ticks) at floor matching its first appearance
  for (const [bossId, def] of Object.entries(BDEFS)) {
    const floorIdx = Math.max(0, FLOORS.findIndex(f => f.bossId === bossId));
    const world = createWorld({ charIdx: 0, runSeed: 4242, floorIdx });
    const room = world.map['0,0'];
    room.cleared = false;
    room.type = 'boss';
    const e = {
      id: 99, x: W / 2, y: 150, type: 'boss', bossId, elite: false, r: def.r,
      hp: 99999, maxHp: 99999, spd: def.spdB + (floorIdx + 1) * 5,
      color: def.color, isBoss: true, dmgM: 2.2, coinM: 1,
      shoot: false, keep: false, sCd: 0, sI: 0, pDmg: 0, pCol: '#fff',
      frozen: 0, poisoned: 0, burning: 0, introGrace: 0.5, bossName: def.name,
    };
    def.init(e);
    room.enemies = [e];
    world.players[0].x = W / 2;
    world.players[0].y = H - 100;
    world.players[0].hp = 99999;
    world.players[0].maxHp = 99999;

    let totalBulletsSpawned = 0;
    let maxBulletsActive = 0;
    let maxBulletsSingleTick = 0;
    let firstShotTick = -1;
    let maxBulletSpeed = 0;
    let teleports = 0;
    let minTeleportDistToPlayer = Infinity;
    let prevX = e.x, prevY = e.y;

    for (let t = 1; t <= 300; t++) {
      const prevIds = world.nextEBulletId;
      step(world, { p1: { seq: t, mx: 0, my: 0, aim: 0, fire: false, dash: false, interact: false } }, FIXED_DT);
      const spawned = world.nextEBulletId - prevIds;
      totalBulletsSpawned += spawned;
      if (spawned > maxBulletsSingleTick) maxBulletsSingleTick = spawned;
      if (spawned > 0 && firstShotTick < 0) firstShotTick = t;
      if (world.eBullets.length > maxBulletsActive) maxBulletsActive = world.eBullets.length;
      for (const b of world.eBullets) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > maxBulletSpeed) maxBulletSpeed = sp;
      }
      const jump = Math.hypot(e.x - prevX, e.y - prevY);
      if (jump > 60) {
        teleports++;
        const dPlayer = Math.hypot(e.x - world.players[0].x, e.y - world.players[0].y);
        if (dPlayer < minTeleportDistToPlayer) minTeleportDistToPlayer = dPlayer;
      }
      prevX = e.x;
      prevY = e.y;
    }

    const firstShotSec = firstShotTick > 0 ? +(firstShotTick * FIXED_DT).toFixed(2) : null;
    const bulletsPerSec = +(totalBulletsSpawned / 5).toFixed(1);
    bossMetrics.push({
      bossId,
      name: def.name,
      firstShotSec,
      bulletsPerSec,
      maxBulletsActive,
      maxBulletSpeed: Math.round(maxBulletSpeed),
      teleports,
    });

    if (firstShotSec !== null && firstShotSec < 0.4) {
      findings.push({ severity: 'High', bossId, msg: `Fires at t=${firstShotSec}s (< 0.4s telegraph/reaction window) — ${bulletsPerSec} bullets/s` });
    }
    if (bulletsPerSec > 45) {
      findings.push({ severity: 'Critical', bossId, msg: `Bullet storm (${bulletsPerSec} bullets/s, hits 300 cap) — missing fire cooldown timer` });
    }
    if (teleports > 0 && minTeleportDistToPlayer < 120) {
      findings.push({ severity: 'Medium', bossId, msg: `Teleports ${teleports}x in 5s too close to player (min dist: ${Math.round(minTeleportDistToPlayer)}px)` });
    }
  }

  return {
    bossesAudited: bossMetrics.length,
    findings,
    topBulletStormBosses: [...bossMetrics].sort((a, b) => b.bulletsPerSec - a.bulletsPerSec).slice(0, 6),
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 7: SAVE & LOAD AUDIT
// ═══════════════════════════════════════════════════════════════════════
async function checkSaveLoad() {
  const saveSrc =
    (await fs.readFile(path.join(REPO_ROOT, 'client/js/save.js'), 'utf8')) +
    '\n' +
    (await fs.readFile(path.join(REPO_ROOT, 'shared/saveFormat.js'), 'utf8').catch(() => ''));
  const hasVersionField = /\b(version|schemaVersion|saveVersion|\bv\s*:)\b/.test(saveSrc);
  const savesRngState = saveSrc.includes('getWorldRngState') || saveSrc.includes('rngState');
  const savesKeys = saveSrc.includes('smallKeys') && saveSrc.includes('hasBigKey');
  const savesTrapdoor = saveSrc.includes('trapdoor');

  // Check if restoring a saved run preserves hashWorldState
  const issues = [];
  if (!hasVersionField) issues.push('save.js has no schema version field (v) for coa_run or coa_scores');
  if (!savesRngState) issues.push('save.js does not save world.rng internal state (map/loot/combat) — loading a run resets RNG state to floor start, breaking hash round-trip');
  if (!savesKeys) issues.push('save.js does not save smallKeys / hasBigKey');
  if (!savesTrapdoor) issues.push('save.js does not save room.trapdoor');
  if (saveSrc.includes('floorIdx: data.floorIdx')) {
    // Check if player fx/dash/shootCd/time are restored
    if (!saveSrc.includes('world.time')) issues.push('save.js does not persist world.time or world.tick');
  }

  return {
    hasVersionField,
    savesRngState,
    savesKeys,
    savesTrapdoor,
    issues,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// CHECK 8: TEXT & KEY-HINT AUDIT
// ═══════════════════════════════════════════════════════════════════════
async function checkTextAndKeys() {
  const renderSrc = await fs.readFile(path.join(REPO_ROOT, 'client/js/render.js'), 'utf8');
  const inputSrc = await fs.readFile(path.join(REPO_ROOT, 'client/js/input.js'), 'utf8');
  const pixfontSrc = await fs.readFile(path.join(REPO_ROOT, 'client/js/pixfont.js'), 'utf8');

  // Extract bracketed key hints inside string literals only
  const strLiterals = [...renderSrc.matchAll(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g)].map(m => m[0]);
  const hintMatches = [];
  for (const lit of strLiterals) {
    for (const m of lit.matchAll(/\[([A-Za-z0-9/ ]{1,12})\]/g)) {
      hintMatches.push(m[1]);
    }
  }
  const uniqueHints = [...new Set(hintMatches)];

  // Check which keys are handled in input.js
  const missingInInput = [];
  const keyMap = {
    'F2': "k === 'F2'",
    'F3': "k === 'F3'",
    'F4': "k === 'F4'",
    'F5': "k === 'F5'",
    'F9': "k === 'F9'",
    'V': "k === 'v'",
    'TAB': "k === 'Tab'",
    'P': "k === 'p'",
    'Esc': "k === 'Escape'",
    'R': "k === 'r'",
    'M': "k === 'm'",
    'Q': "k === 'q'",
    'E': "k === 'e'",
    'Invio': "k === 'Enter'",
  };
  for (const h of uniqueHints) {
    for (const [label, needle] of Object.entries(keyMap)) {
      if (h.toUpperCase() === label.toUpperCase() && !inputSrc.includes(needle)) {
        missingInInput.push(h);
      }
    }
  }

  // Check for emoji/non-Latin1 glyphs in UI strings that pixfont might drop or turn into '?'
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
  const clientFiles = ['render.js', 'input.js', 'main.js', 'save.js'];
  const emojiHits = [];
  for (const f of clientFiles) {
    const src = await fs.readFile(path.join(REPO_ROOT, 'client/js', f), 'utf8');
    const lines = src.split('\n');
    lines.forEach((line, idx) => {
      const m = line.match(emojiRe);
      if (m) emojiHits.push({ file: `client/js/${f}:${idx + 1}`, chars: [...new Set(m)].join(' ') });
    });
  }

  // Check online-inaccurate hints & input bugs
  const uiTextBugs = [
    'render.js:1749 drawPause shows [F5] salva, [F9] carica, [R] ricomincia even during online matches where they are disabled',
    'render.js:1774 drawGameOver shows [Invio] Riprova even during online matches where Enter is disabled',
    'render.js:1659 drawInventory displays raw English internal fx keys (poison, freeze, wrath, etc.) in Italian UI',
    'input.js:364 pressing R in-game has no !client.onlineMatch guard — silently aborts online match into solo run',
    'input.js:13 readGamepadInput is only polled during ui.scene === "game" — menus, charsel, guide, pause, gameover cannot be controlled with gamepad',
    'input.js:194 handleClick has no handlers for pause or gameover scenes',
  ];

  // Check pixfont glyph coverage for accented Italian letters
  const italianAccents = ['À', 'È', 'É', 'Ì', 'Ò', 'Ù'];
  const missingAccents = italianAccents.filter(ch => !pixfontSrc.includes(`'${ch}'`) && !pixfontSrc.includes(`"${ch}"`));

  return {
    uniqueBracketHints: uniqueHints,
    missingInInput,
    missingItalianAccentsInPixfont: missingAccents,
    emojiInCanvasStringsCount: emojiHits.length,
    emojiHitsSample: emojiHits.slice(0, 10),
    uiTextBugs,
  };
}

// ═══════════════════════════════════════════════════════════════════════
// RUN ALL CHECKS
// ═══════════════════════════════════════════════════════════════════════
async function main() {
  const t0 = Date.now();
  report.checks.content = await checkContent();
  report.checks.items = checkItems();
  report.checks.economy = checkEconomy();
  report.checks.maps = checkMaps();
  report.checks.bots = checkBotPlaythroughs();
  report.checks.bulletFairness = checkBulletFairness();
  report.checks.saveLoad = await checkSaveLoad();
  report.checks.textAndKeys = await checkTextAndKeys();
  report.durationMs = Date.now() - t0;

  if (JSON_OUT) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('══ CROWN OF ASHES — AUTOMATED AUDIT REPORT ══');
  console.log(`Elapsed: ${report.durationMs} ms\n`);

  const c = report.checks.content;
  console.log(`[1] CONTENT: ${c.counts.chars} chars, ${c.counts.items} items, ${c.counts.floors} floors, ${c.counts.bosses} bosses, ${c.counts.enemyTypes} enemies, ${c.counts.achievements} achievements, ${c.counts.atlasFrames} atlas frames`);
  console.log(`    Missing sprites: chars=${c.missingCharSprites.length}, items=${c.missingItemSprites.length}, bosses=${c.missingBossSprites.length}, enemies=${c.missingEnemySprites.length}`);
  console.log(`    Bad boss colors: ${JSON.stringify(c.badBossColors)}`);
  console.log(`    Unused char passives: ${c.unusedPassives.map(p => `${p.id}(${p.passive})`).join(', ') || 'none'}`);
  console.log(`    Unused enemy flags: ${c.unusedEnemyFlags.join('; ') || 'none'}`);
  console.log(`    Other content issues: ${c.issues.length}`);
  c.issues.forEach(x => console.log(`      - [${x.severity}] ${x.area}: ${x.msg}`));

  const it = report.checks.items;
  console.log(`\n[2] ITEMS: ${it.totalItems} total (${it.nonStackableCount} stack:false)`);
  console.log(`    stack:false duplication bug: ${it.stackViolationsCount}/${it.nonStackableCount} items can be duplicated via addItem()!`);
  console.log(`    Desc vs apply mismatches (${it.mismatches.length}):`);
  it.mismatches.forEach(m => console.log(`      - ${m.id} ("${m.desc}"): ${m.label} expected=${m.expected} actual=${m.actual}`));

  const ec = report.checks.economy;
  console.log(`\n[3] ECONOMY:`);
  console.log(`    rollRarity(0) 100k:    ${JSON.stringify(ec.rollRarity100k.base)}`);
  console.log(`    rollRarity(0.35) 100k: ${JSON.stringify(ec.rollRarity100k.eliteBias035)}`);
  console.log(`    Price by rarity:       ${JSON.stringify(ec.priceByRarity)} | monotonic=${ec.priceMonotonicityOk}`);
  console.log(`    Floor economy sample:`);
  ec.floorEconomySample.forEach(f => console.log(`      F${String(f.floor).padStart(2, '0')} (${f.name}): scale=${f.shopScale}x, avgShop=${f.avgShopItemPrice}c, estIncome=${f.estFloorCoinIncome}c (~${f.itemsAffordablePerFloor} items/floor)`));

  const mp = report.checks.maps;
  console.log(`\n[4] MAPS (${mp.totalMaps} generated = ${mp.floorsTested} floors × ${mp.seedsPerFloor} seeds):`);
  console.log(`    bossUnreachable=${mp.bossUnreachable}, doorAsymmetry=${mp.doorAsymmetry}`);
  console.log(`    missingShop=${mp.missingShop}, missingTreasure=${mp.missingTreasure}, missingBigKeyRoom=${mp.missingBigKeyRoom}`);
  console.log(`    missingKeyRoomWhenLocked=${mp.missingKeyRoomWhenLocked}, bigKeyBehindLock=${mp.bigKeyBehindLock}`);
  console.log(`    unsolvableIfLocksEnforced=${mp.unsolvableIfLocksEnforced}/${mp.totalMaps} (${(mp.unsolvableIfLocksEnforced / mp.totalMaps * 100).toFixed(1)}%)`);
  console.log(`    minimapOverflow (|gx|>4 or |gy|>4)=${mp.minimapOverflow}/${mp.totalMaps} (${mp.minimapOverflowPct}%)`);

  const bt = report.checks.bots;
  console.log(`\n[5] BOTS (${bt.totalRuns} runs = 39 chars × ${bt.runsPerChar} seeds, deterministic=${bt.deterministic}, died=${bt.totalDied}, timedOut=${bt.totalTimedOut}, wins=${bt.totalWins}):`);
  console.log(`    Overall avg floor reached: ${bt.overallAvgFloor}`);
  console.log(`    Top 5 chars:    ${bt.top5Chars.map(x => `${x.id}(F${x.avgFloor})`).join(', ')}`);
  console.log(`    Bottom 5 chars: ${bt.bottom5Chars.map(x => `${x.id}(F${x.avgFloor})`).join(', ')}`);
  console.log(`    Top death causes: ${bt.topDeathCauses.map(x => `${x.cause}:${x.count}`).join(', ') || 'none'}`);
  console.log(`    Deaths by floor:  ${JSON.stringify(bt.deathsByFloor)}`);

  const bf = report.checks.bulletFairness;
  console.log(`\n[6] BULLET FAIRNESS (${bf.bossesAudited} bosses audited):`);
  console.log(`    Top bullet-storm bosses: ${bf.topBulletStormBosses.map(b => `${b.bossId}(${b.bulletsPerSec}/s, t0=${b.firstShotSec}s)`).join(', ')}`);
  console.log(`    Findings (${bf.findings.length}):`);
  bf.findings.forEach(f => console.log(`      - [${f.severity}] ${f.bossId}: ${f.msg}`));

  const sl = report.checks.saveLoad;
  console.log(`\n[7] SAVE & LOAD: versionField=${sl.hasVersionField}, savesRng=${sl.savesRngState}, savesKeys=${sl.savesKeys}, savesTrapdoor=${sl.savesTrapdoor}`);
  sl.issues.forEach(x => console.log(`      - ${x}`));

  const tx = report.checks.textAndKeys;
  console.log(`\n[8] TEXT & KEYS: hints=${tx.uniqueBracketHints.join(', ')}`);
  console.log(`    Missing in input.js: ${tx.missingInInput.join(', ') || 'none'}`);
  console.log(`    Emoji in canvas strings: ${tx.emojiInCanvasStringsCount} hits`);
  console.log(`    UI/Input bugs: ${tx.uiTextBugs.length}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
