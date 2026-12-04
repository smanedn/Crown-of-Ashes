import { W, H, WALL, WIN_FLOOR } from './constants.js';
import { dist2 } from './math.js';
import { CHARS, ITEMS, ET, BDEFS, getFloor, rollRarity, bSpawn } from './data.js';

// ══ EVENT HELPERS ══
export function emitMsg(world, text, color) {
  world.msg = { text, color, t: 2.8 };
  world.events.push({ type: 'msg', text, color });
}

export function emitParticle(world, x, y, color, count = 6, style = 'burst') {
  world.events.push({ type: 'particle', x, y, color, count, style });
}

export function emitFloatText(world, x, y, text, color) {
  world.events.push({ type: 'floatText', x, y, text, color });
}

// ══ MAKE PLAYER ══
export function mkPlayer(id, ci, ox = 0, oy = 0, rngLoot, autoPickup = true) {
  const ch = CHARS[ci];
  const p = {
    id,
    x: W / 2 + ox,
    y: H / 2 + oy,
    r: 12,
    aim: 0,
    spd: ch.stats.spd,
    hp: ch.stats.hp,
    maxHp: ch.stats.hp,
    dmg: ch.stats.dmg,
    kills: 0,
    lvl: 1,
    fr: ch.stats.fr,
    shootCd: 0,
    inv: [],
    coins: 0,
    fx: {},
    barrier: 0,
    dashCd: 0,
    dashMaxCd: 1.0,
    dashing: 0,
    dashVx: 0,
    dashVy: 0,
    invincible: 0,
    bspd: 1.0,
    bulletLife: 1.0,
    bounces: 0,
    charIdx: ci,
    lustKills: 0,
    graveExtra: 0,
    damageDealt: 0,
    tookDamageThisFloor: false,
    autoPickup: autoPickup !== false,
  };

  // Passives
  if (ch.id === 'zara') p.fx.poison = true;
  if (ch.id === 'rex') p.fx.explode = true;
  if (ch.id === 'echo') { p.fx.wallBounce = true; p.bounces = 1; }
  if (ch.id === 'finn') p.bounces = 2;
  if (ch.id === 'vael') p.fx.homing = true;
  if (ch.id === 'torr') p.fx.split = true;
  if (ch.id === 'omen') p.fx.aura = true;
  if (ch.id === 'dust') { p.fx.poison = true; p.fx.burn = true; }
  if (ch.id === 'grave') {
    p.hp = 1;
    const hi = ITEMS.find(i => i.id === 'heart');
    if (hi) hi.apply(p, rngLoot);
  }
  if (ch.id === 'pyro') p.fx.burn = true;
  if (ch.id === 'frost') p.fx.freeze = true;
  if (ch.id === 'luna') p.fx.vampire = true;
  if (ch.id === 'ninja') p.bulletLife = 0.44;
  if (ch.id === 'sniper') { p.bulletLife = 2.5; p.bspd = 2.0; }
  if (ch.id === 'mech') p.fx.explode = true;
  if (ch.id === 'sol') { p.fx.aura = true; p.barrier = 1; }
  if (ch.id === 'jester') {
    const pool = ITEMS.filter(it => it.rar === 'rare');
    if (pool.length && rngLoot) {
      const item = rngLoot.pick(pool);
      p.inv.push({ id: item.id, count: 1, def: item });
      item.apply(p, rngLoot);
    }
  }
  // ── NEW CHARACTER PASSIVES ──
  if (ch.id === 'wraith') { p.fx.wraith = true; p.fx.wraithTimer = 0; p.fx.wraithPhase = false; }
  if (ch.id === 'alch') p.fx.doubleHeal = true;
  if (ch.id === 'berserk') p.fx.berserk = true;
  if (ch.id === 'summoner') { p.fx.summoner = true; p.fx.summonKills = 0; }
  if (ch.id === 'chrono') p.fx.chronoDash = true;
  if (ch.id === 'plague') { p.fx.plagueDash = true; p.fx.poison = true; }
  if (ch.id === 'mimic') {
    const mimicPool = ['zara', 'rex', 'echo', 'finn', 'vael', 'torr', 'omen', 'dust', 'pyro', 'frost', 'luna', 'sol', 'wraith', 'alch', 'berserk', 'chrono', 'plague', 'voidc'];
    const others = CHARS.filter(c => mimicPool.includes(c.id));
    if (others.length && rngLoot) {
      const pick = rngLoot.pick(others);
      p.fx.mimicSrc = pick.id;
      if (pick.id === 'zara') p.fx.poison = true;
      if (pick.id === 'rex') p.fx.explode = true;
      if (pick.id === 'echo') { p.fx.wallBounce = true; p.bounces = 1; }
      if (pick.id === 'finn') p.bounces = 2;
      if (pick.id === 'vael') p.fx.homing = true;
      if (pick.id === 'torr') p.fx.split = true;
      if (pick.id === 'omen') p.fx.aura = true;
      if (pick.id === 'dust') { p.fx.poison = true; p.fx.burn = true; }
      if (pick.id === 'pyro') p.fx.burn = true;
      if (pick.id === 'frost') p.fx.freeze = true;
      if (pick.id === 'luna') p.fx.vampire = true;
      if (pick.id === 'sol') { p.fx.aura = true; p.barrier = 1; }
      if (pick.id === 'wraith') { p.fx.wraith = true; p.fx.wraithTimer = 0; p.fx.wraithPhase = false; }
      if (pick.id === 'alch') p.fx.doubleHeal = true;
      if (pick.id === 'berserk') p.fx.berserk = true;
      if (pick.id === 'chrono') p.fx.chronoDash = true;
      if (pick.id === 'plague') { p.fx.plagueDash = true; p.fx.poison = true; }
      if (pick.id === 'voidc') { p.fx.voidAbsorb = true; p.fx.voidTimer = 0; }
    }
  }
  if (ch.id === 'gambler') p.fx.gambler = true;
  if (ch.id === 'voidc') { p.fx.voidAbsorb = true; p.fx.voidTimer = 0; }
  return p;
}

// ══ SPAWN ══
export function spawnEnemies(world, isBoss) {
  const rng = world.rng.combat;
  if (isBoss) {
    const fl = getFloor(world.floorIdx);
    const bossId = BDEFS[fl.bossId] ? fl.bossId : 'slime';
    const def = BDEFS[bossId];
    const lvl = world.floorIdx + 1;
    const baseHp = def.hpB + lvl * 55;
    const coopScale = world.onlineMode && world.players.length > 1
      ? 1 + (world.players.length - 1) * 0.45
      : 1;
    const bossHp = Math.round(baseHp * coopScale);
    const e = {
      id: world.nextEntityId++,
      x: W / 2,
      y: 165,
      type: 'boss',
      bossId,
      elite: false,
      r: def.r,
      hp: bossHp,
      maxHp: bossHp,
      spd: def.spdB + lvl * 5,
      color: def.color,
      isBoss: true,
      dmgM: 2.2,
      coinM: 1,
      shoot: false,
      keep: false,
      sCd: 0,
      sI: 0,
      pDmg: 0,
      pCol: '#fff',
      frozen: 0,
      poisoned: 0,
      burning: 0,
      introGrace: 0.5,
      bossName: def.name,
    };
    def.init(e);
    return [e];
  }
  const fi = world.floorIdx;
  const n = 5 + Math.min(fi, 7) + Math.floor(rng.next() * 3);
  const list = [];
  const types = fi < 2
    ? ['normal', 'fast']
    : fi < 4
      ? ['normal', 'fast', 'tank', 'shooter']
      : fi < 6
        ? ['normal', 'fast', 'tank', 'shooter', 'bomber']
        : ['normal', 'fast', 'tank', 'shooter', 'bomber', 'healer', 'shield'];
  const Ws = types.map((t, i) => ({ t, w: Math.max(1, 5 - i + Math.floor(fi / 2)) }));
  const tot = Ws.reduce((s, e) => s + e.w, 0);
  for (let i = 0; i < n; i++) {
    let r = rng.next() * tot;
    let ch = 'normal';
    for (const w of Ws) {
      r -= w.w;
      if (r <= 0) { ch = w.t; break; }
    }
    list.push(mkEnemy(world, ch, rng.next() < 0.08 + fi * 0.025));
  }
  return list;
}

export function mkEnemy(world, type, elite = false) {
  const rng = world.rng.combat;
  const t = ET[type];
  const fi = world.floorIdx;
  const bHp = 38 + fi * 22;
  const bSpd = 78 + fi * 10;
  const ref = world.players[0];
  let x, y, tries = 0;
  do {
    x = WALL + 40 + rng.next() * (W - WALL * 2 - 80);
    y = WALL + 40 + rng.next() * (H - WALL * 2 - 80);
    tries++;
  } while (ref && dist2(x, y, ref.x, ref.y) < 155 * 155 && tries < 30);

  return {
    id: world.nextEntityId++,
    x,
    y,
    type,
    elite,
    r: elite ? t.r + 5 : t.r,
    hp: Math.round(bHp * t.hpM * (elite ? 2.6 : 1)),
    maxHp: Math.round(bHp * t.hpM * (elite ? 2.6 : 1)),
    spd: Math.round(bSpd * t.sM * (elite ? 1.3 : 1)),
    color: elite ? '#f0a000' : t.color,
    dmgM: t.dM * (elite ? 1.7 : 1),
    coinM: t.cM * (elite ? 3 : 1),
    isBoss: false,
    shoot: t.shoot,
    keep: t.keep,
    sCd: t.shoot ? Math.max(0.5, t.si * (0.35 + rng.next() * 0.65)) : 0,
    sI: t.si || 0,
    pDmg: t.pd || 0,
    pCol: t.pc || '#fff',
    frozen: 0,
    poisoned: 0,
    burning: 0,
  };
}

// ══ ADD ITEM ══
const INSTANT_HEAL_IDS = new Set(['pill', 'vial', 'holyampoule', 'potion']);

export function addItem(world, p, def) {
  const rngLoot = world.rng.loot;
  const isKey = def.id === '_smallkey' || def.id === '_bigkey';

  // Keys are never lost to Gambler and never clutter inventory
  if (isKey) {
    def.apply(p, rngLoot, world);
    return;
  }

  // Enforce stack: false (prevent duplicate passive entries/application)
  if (def.stack === false) {
    const alreadyOwned = p.inv.find(e => e.id === def.id);
    if (alreadyOwned) {
      if (INSTANT_HEAL_IDS.has(def.id)) {
        // Consumable heal can still heal without duplicating passive slot
        if (CHARS[p.charIdx]?.id === 'bryn' && (def.id === 'pill' || def.id === 'vial')) {
          p.hp = Math.min(p.hp + 15, p.maxHp);
        }
        if (p.fx.doubleHeal) def.apply(p, rngLoot, world);
        def.apply(p, rngLoot, world);
        return;
      }
      p.coins += 10;
      world.totalCoins += 10;
      emitMsg(world, `${def.name} già posseduto! +10 monete`, '#f2c649');
      return;
    }
  }

  if (CHARS[p.charIdx]?.id === 'bryn' && (def.id === 'heart' || def.id === 'pill' || def.id === 'heart2' || def.id === 'vial')) {
    p.hp = Math.min(p.hp + 15, p.maxHp);
  }
  // Alchemist: double healing items
  if (p.fx.doubleHeal && (def.id === 'heart' || def.id === 'pill' || def.id === 'heart2' || def.id === 'potion' || def.id === 'holyampoule' || def.id === 'vial')) {
    def.apply(p, rngLoot, world);
  }
  // Gambler: 50/50 double or nothing (exempt keys above)
  if (p.fx.gambler) {
    if (rngLoot.next() < 0.5) {
      def.apply(p, rngLoot, world);
      emitMsg(world, 'DOPPIO!', '#ff0');
    } else {
      emitMsg(world, 'NULLA!', '#c00');
      return;
    }
  }
  const ex = p.inv.find(e => e.id === def.id && def.stack);
  if (ex) {
    ex.count++;
    def.apply(p, rngLoot, world);
  } else {
    p.inv.push({ id: def.id, count: 1, def });
    def.apply(p, rngLoot, world);
  }
}

export function hurtPlayer(world, p, dmg) {
  if (p.barrier > 0) {
    p.barrier--;
    emitMsg(world, 'Barriera spezzata!', '#88f');
    p.invincible = 0.6;
    return;
  }
  // Grave passive: gain dmg from damage received
  if (CHARS[p.charIdx].id === 'grave') {
    p.graveExtra = (p.graveExtra || 0) + dmg * 0.3;
    if (p.graveExtra > 1) {
      p.dmg += Math.floor(p.graveExtra);
      p.graveExtra -= Math.floor(p.graveExtra);
    }
  }
  p.hp -= dmg;
  p.tookDamageThisFloor = true;
  p.invincible = Math.max(p.invincible, 0.1);
  world.events.push({ type: 'playerHurt', playerId: p.id, dmg });
  if (p.hp <= 0) {
    if (p.fx.ankh && p.fx.ankh > 0) {
      p.hp = Math.floor(p.maxHp * 0.5);
      p.fx.ankh--;
      emitMsg(world, 'Respawn!', '#ff0');
      p.invincible = 2;
      return;
    }
    p.hp = 0;
    world.events.push({ type: 'playerDied', playerId: p.id });
  }
}

export function doShoot(world, p, a) {
  const bspd = 445 * (p.bspd || 1);
  const blife = 1.1 * (p.bulletLife || 1);
  const ch = CHARS[p.charIdx];
  const col = p.fx.explode ? '#f90' : p.fx.freeze ? '#8ff' : p.fx.poison ? '#6f4' : p.fx.burn ? '#f84' : '#ffe066';
  const bfx = {
    ownerId: p.id,
    freeze: p.fx.freeze,
    poison: p.fx.poison,
    explode: p.fx.explode,
    burn: p.fx.burn,
    pierce: ch.shoot === 'pierce',
    homing: p.fx.homing || ch.shoot === 'homing',
    aura: p.fx.aura,
    bounceLeft: p.bounces || 0,
    splitOnHit: ch.id === 'torr',
  };
  const mk = (an, dmg = p.dmg) => ({
    id: world.nextEntityId++,
    x: p.x,
    y: p.y,
    vx: Math.cos(an) * bspd,
    vy: Math.sin(an) * bspd,
    r: 5,
    dmg,
    life: blife,
    color: col,
    ...bfx,
  });

  if (ch.shoot === 'fan') {
    [a - 0.3, a, a + 0.3].forEach(an => world.bullets.push(mk(an, p.dmg * 0.8)));
  } else if (ch.shoot === 'bounce') {
    const b = mk(a);
    b.bounceLeft = (p.bounces || 0) + 2;
    world.bullets.push(b);
  } else if (ch.shoot === 'triple') {
    [-0.2, 0, 0.2].forEach(off => world.bullets.push(mk(a + off, p.dmg * 0.9)));
  } else if (ch.shoot === 'twin') {
    world.bullets.push(mk(a, p.dmg * 0.55));
    world.bullets.push(mk(a + Math.PI, p.dmg * 0.55));
  } else if (ch.shoot === 'orbit') {
    world.bullets.push(mk(a));
    world.scheduledBullets.push({ delay: 0.12, bullet: mk(a + 0.3) });
  } else {
    world.bullets.push(mk(a));
  }

  if (p.fx.double) world.bullets.push(mk(a + 0.18));
  if (p.fx.fanShot && ch.shoot !== 'fan') {
    [a - 0.3, a + 0.3].forEach(an => world.bullets.push(mk(an)));
  }
  if (p.fx.split) {
    world.scheduledBullets.push({ delay: 0.16, bullet: mk(a - 0.45) });
    world.scheduledBullets.push({ delay: 0.16, bullet: mk(a + 0.45) });
  }
}

export function applyDashStart(p, input) {
  if (!p || p.dashCd > 0 || p.dashing > 0) return false;
  const inv = p.fx.inverted ? -1 : 1;
  let dx = (input?.mx || 0) * inv;
  let dy = (input?.my || 0) * inv;
  if (!dx && !dy) {
    const a = Number.isFinite(input?.aim) ? input.aim : (p.aim || 0);
    dx = Math.cos(a);
    dy = Math.sin(a);
  } else if (dx && dy) {
    dx *= 0.707;
    dy *= 0.707;
  }
  p.dashVx = dx * 505;
  p.dashVy = dy * 505;
  p.dashing = 0.16;
  p.invincible = 0.2;
  if (CHARS[p.charIdx].id === 'nyx') p.invincible = 0.5;
  return true;
}

export function tryDash(world, p, input) {
  if (!applyDashStart(p, input)) return false;
  emitParticle(world, p.x, p.y, CHARS[p.charIdx].color, 5, 'dash');
  return true;
}

export function doExplode(world, x, y, room, owner) {
  const src = owner || world.players[0];
  for (let i = room.enemies.length - 1; i >= 0; i--) {
    const e = room.enemies[i];
    if (dist2(x, y, e.x, e.y) < 75 * 75) {
      const dmg = src.dmg * 0.72;
      e.hp -= dmg;
      e.lastAttackerId = src.id;
      src.damageDealt = (src.damageDealt || 0) + Math.round(dmg);
      emitParticle(world, e.x, e.y, '#f80', 4);
    }
  }
  emitParticle(world, x, y, '#f80', 10, 'ring');
}

export function checkLvl(world, p) {
  if (!p) return;
  const thresh = [0, 8, 20, 36, 56, 80, 108, 142, 182, 230];
  const lvl = thresh.filter(t => p.kills >= t).length;
  if (lvl > p.lvl) {
    p.lvl = lvl;
    p.dmg += 4;
    p.maxHp += 12;
    p.hp = Math.min(p.hp + 20, p.maxHp);
    emitMsg(world, `LEVEL UP ${p.lvl}!`, '#ff0');
  }
}

export function killEnemy(world, room, i, e, killer) {
  if (!room.enemies[i] || room.enemies[i] !== e) return;
  const rngLoot = world.rng.loot;
  const rngCombat = world.rng.combat;
  const primary = killer || world.players[0];

  emitParticle(world, e.x, e.y, e.color, e.isBoss ? 22 : e.elite ? 14 : 8);
  const coins = Math.round((e.isBoss ? 28 + world.floorIdx * 7 : Math.floor(rngLoot.next() * 4) + 1) * e.coinM);
  primary.coins += coins;
  world.totalCoins += coins;
  emitFloatText(world, e.x, e.y, `+${coins}`, '#ffd700');

  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (!p || p.hp <= 0) continue;
    if (p.fx.vampire) {
      p.hp = Math.min(p.hp + 3, p.maxHp);
      emitFloatText(world, e.x, e.y - 14, '+3hp', '#e44');
    }
    if (p.fx.lust && p.lustKills < 20) {
      p.spd += 5;
      p.lustKills++;
      emitFloatText(world, e.x, e.y - 22, '+vel', '#f8a');
    }
  }

  // Summoner: every 10 kills unleash allied homing spirit bolts (friendly, never hostile!)
  if (primary.fx.summoner) {
    primary.fx.summonKills = (primary.fx.summonKills || 0) + 1;
    if (primary.fx.summonKills >= 10) {
      primary.fx.summonKills = 0;
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2;
        world.bullets.push({
          id: world.nextEntityId++,
          ownerId: primary.id,
          x: primary.x + Math.cos(ang) * 18,
          y: primary.y + Math.sin(ang) * 18,
          vx: Math.cos(ang) * 280,
          vy: Math.sin(ang) * 280,
          r: 6,
          dmg: Math.round(primary.dmg * 1.6),
          life: 2.4,
          color: '#8f8',
          homing: true,
          pierce: false,
        });
      }
      emitParticle(world, primary.x, primary.y, '#8f8', 10, 'ring');
      emitMsg(world, 'Spiriti alleati evocati!', '#8f8');
    }
  }

  const kaelBias = CHARS[primary.charIdx]?.id === 'kael' ? 0.35 : 0;
  const dr = e.isBoss ? 1 : e.elite ? 0.68 : 0.24;
  if (rngLoot.next() < dr) {
    const rar = e.isBoss ? 'legendary' : rollRarity((e.elite ? 0.35 : 0) + kaelBias, rngLoot);
    const pool = ITEMS.filter(it => it.rar === rar);
    if (pool.length) {
      room.items.push({ x: e.x, y: e.y, r: 13, def: rngLoot.pick(pool) });
    }
  }

  room.enemies.splice(i, 1);
  primary.kills++;
  world.events.push({ type: 'enemyKilled', killerId: primary.id, isBoss: Boolean(e.isBoss) });

  if (room.enemies.length === 0) {
    room.cleared = true;
    if (room.type === 'challenge' && !room.challengeCleared) {
      room.challengeCleared = true;
      const rewardPool = ITEMS.filter(it => it.rar === 'rare' || it.rar === 'legendary');
      if (rewardPool.length) {
        room.items.push({ x: W / 2, y: H / 2, r: 16, def: rngLoot.pick(rewardPool) });
      }
    }
    const bonus = 2 + Math.floor(world.floorIdx * 0.8) + Math.floor(rngLoot.next() * 3);
    if (world.onlineMode) {
      for (let pi = 0; pi < world.players.length; pi++) {
        const pl = world.players[pi];
        if (pl && pl.hp > 0) pl.coins += bonus;
      }
      world.totalCoins += bonus;
    } else {
      primary.coins += bonus;
      world.totalCoins += bonus;
    }
    world.events.push({ type: 'roomCleared', roomKey: world.currentRoom, roomType: room.type, bonus });
    if (room.type === 'boss') {
      room.trapdoor = true;
      world.events.push({ type: 'bossDefeated', bossName: e.bossName || 'Boss', floorIdx: world.floorIdx });
      world.events.push({ type: 'trapdoorOpened', roomKey: world.currentRoom });
      if (world.floorIdx === WIN_FLOOR) {
        world.status = 'endlesschoice';
        world.events.push({ type: 'endlessChoice' });
        return;
      }
      emitMsg(world, `${e.bossName || 'Boss'} sconfitto! +${bonus} monete`, '#ff0');
    } else {
      emitMsg(world, `Stanza liberata! +${bonus} monete`, '#4f4');
    }
  }
  checkLvl(world, primary);
}

// ── BERSERK RAGE: computes bonus dmg based on missing HP ──
export function getBerserkDmg(p) {
  if (!p.fx.berserk) return 0;
  const missingRatio = 1 - p.hp / p.maxHp;
  return Math.round(p.dmg * missingRatio * 0.5);
}

// ── CRITICAL HIT CHECK ──
export function rollCrit(p, rngCombat) {
  const chance = p.fx.crit || 0.05;
  return rngCombat.next() < chance;
}
