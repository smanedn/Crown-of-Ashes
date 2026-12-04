import { W, H, WALL, DP, OPP, DIR, WIN_FLOOR } from './constants.js';
import { clamp, dist2, rectCircle } from './math.js';
import { makeRng, floorSeed, makeSubsystemRngs } from './rng.js';
import { CHARS, RARITY, ET, BDEFS, getFloor, pushEBullet } from './data.js';
import {
  mkPlayer,
  addItem,
  hurtPlayer,
  doShoot,
  tryDash,
  doExplode,
  killEnemy,
  getBerserkDmg,
  rollCrit,
  emitMsg,
  emitParticle,
  emitFloatText,
} from './entities.js';
import { genMap, enterRoom } from './map.js';

// ══ WORLD FACTORY ══
export function createWorld({ charIdx = 0, runSeed = 1, floorIdx = 0, playerSpecs = null, onlineMode = false, autoPickup = true } = {}) {
  const seed = runSeed >>> 0;
  const rng = makeSubsystemRngs(seed, floorIdx);

  let players;
  let isCoop;
  if (Array.isArray(playerSpecs) && playerSpecs.length > 0) {
    isCoop = playerSpecs.length > 1;
    players = playerSpecs.map((spec, idx) => {
      const ox = isCoop ? (idx % 2 === 0 ? -20 : 20) : 0;
      const oy = idx >= 2 ? 20 : 0;
      const ap = typeof spec.autoPickup === 'boolean' ? spec.autoPickup : autoPickup !== false;
      return mkPlayer(spec.id || `p${idx + 1}`, spec.charIdx ?? charIdx, ox, oy, rng.loot, ap);
    });
  } else {
    const ch = CHARS[charIdx] || CHARS[0];
    isCoop = !!ch.coop;
    const ap = autoPickup !== false;
    const p1 = mkPlayer('p1', charIdx, isCoop ? -20 : 0, 0, rng.loot, ap);
    players = isCoop ? [p1, mkPlayer('p2', charIdx, 20, 0, rng.loot, ap)] : [p1];
  }

  const map = genMap(floorIdx, rng.map);
  const world = {
    tick: 0,
    time: 0,
    runSeed: seed,
    floorIdx,
    currentRoom: '0,0',
    charIdx,
    isCoop,
    map,
    players,
    bullets: [],
    eBullets: [],
    scheduledBullets: [],
    transition: null,
    msg: null,
    events: [],
    smallKeys: 0,
    hasBigKey: false,
    totalCoins: 0,
    roomsVisited: 0,
    status: 'playing', // 'playing' | 'gameover' | 'endlesschoice'
    onlineMode: Boolean(onlineMode),
    nextEntityId: 1,
    nextEBulletId: 1,
    rng,
  };

  applyMapRevealIfNeeded(world);
  return world;
}

export function getPlayerById(world, id) {
  for (let i = 0; i < world.players.length; i++) {
    if (world.players[i].id === id) return world.players[i];
  }
  return null;
}

export function getWorldRngState(world) {
  return {
    map: world.rng.map.getState(),
    loot: world.rng.loot.getState(),
    combat: world.rng.combat.getState(),
  };
}

export function setWorldRngState(world, rngState) {
  if (!rngState) return;
  if (typeof rngState.map === 'number') world.rng.map.setState(rngState.map);
  if (typeof rngState.loot === 'number') world.rng.loot.setState(rngState.loot);
  if (typeof rngState.combat === 'number') world.rng.combat.setState(rngState.combat);
}

function applyMapRevealIfNeeded(world) {
  if (world.players.some(p => p && p.fx.mapReveal)) {
    for (const k of Object.keys(world.map)) {
      world.map[k].visited = true;
    }
  }
}

// ══ SHARED MOVEMENT (also used for client-side prediction) ══
export function movePlayer(p, input, dt) {
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.invincible > 0) p.invincible = Math.max(0, p.invincible - dt);

  if (Number.isFinite(input?.aim)) {
    p.aim = input.aim;
  }

  const inv = p.fx.inverted ? -1 : 1;
  let dx = clamp(input?.mx || 0, -1, 1) * inv;
  let dy = clamp(input?.my || 0, -1, 1) * inv;
  if (dx && dy) {
    dx *= 0.707;
    dy *= 0.707;
  }

  let dashEnded = false;
  if (p.dashing > 0) {
    p.dashing -= dt;
    const isGhost = CHARS[p.charIdx]?.id === 'shade';
    if (isGhost) {
      p.x += p.dashVx * dt;
      p.y += p.dashVy * dt;
    } else {
      p.x = clamp(p.x + p.dashVx * dt, WALL + p.r, W - WALL - p.r);
      p.y = clamp(p.y + p.dashVy * dt, WALL + p.r, H - WALL - p.r);
    }
    if (p.dashing <= 0) {
      p.dashing = 0;
      p.dashVx = 0;
      p.dashVy = 0;
      p.dashCd = p.dashMaxCd;
      p.x = clamp(p.x, WALL + p.r, W - WALL - p.r);
      p.y = clamp(p.y, WALL + p.r, H - WALL - p.r);
      dashEnded = true;
    }
  } else {
    p.x = clamp(p.x + dx * p.spd * dt, WALL + p.r, W - WALL - p.r);
    p.y = clamp(p.y + dy * p.spd * dt, WALL + p.r, H - WALL - p.r);
  }

  return { dashEnded };
}

export function buyShopItem(world, p, it) {
  if (!p || !it || it.sold) return false;
  if (p.coins >= it.price) {
    p.coins -= it.price;
    addItem(world, p, it.def);
    it.sold = true;
    emitMsg(world, `Comprato: ${it.def.name}!`, RARITY[it.def.rar || 'common'].color);
    return true;
  }
  emitMsg(world, 'Monete insufficienti!', '#f44');
  return false;
}

export function startTransition(world, toKey, fromDir) {
  world.transition = { toKey, fromDir, t: 0, phase: 'out' };
}

function updateTransition(world, dt) {
  const tr = world.transition;
  tr.t += dt * 5;
  if (tr.phase === 'out' && tr.t >= 1) {
    enterRoom(world, tr.toKey, tr.fromDir);
    tr.t = 0;
    tr.phase = 'in';
  }
  if (tr.phase === 'in' && tr.t >= 1) {
    world.transition = null;
  }
}

export function nextFloor(world) {
  const noDamagePlayerIds = world.players
    .filter(p => p && p.hp > 0 && !p.tookDamageThisFloor)
    .map(p => p.id);

  world.floorIdx++;
  world.hasBigKey = false;
  world.rng.map = makeRng(floorSeed(world.runSeed, world.floorIdx));
  world.map = genMap(world.floorIdx, world.rng.map);
  world.currentRoom = '0,0';
  world.status = 'playing';

  const fl = getFloor(world.floorIdx);
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    const spread = world.onlineMode
      ? (i - (world.players.length - 1) / 2) * 24
      : (world.isCoop ? (i === 0 ? -20 : 20) : 0);
    p.x = W / 2 + spread;
    p.y = H / 2;
    p.tookDamageThisFloor = false;
    if (world.onlineMode && p.hp <= 0) {
      p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
      world.events.push({ type: 'playerRevived', playerId: p.id, hp: p.hp });
    } else {
      p.hp = Math.min(p.hp + 22, p.maxHp);
    }
  }
  world.bullets = [];
  world.eBullets = [];
  world.scheduledBullets = [];
  applyMapRevealIfNeeded(world);

  const isE = world.floorIdx > WIN_FLOOR;
  emitMsg(
    world,
    isE ? `∞ ${fl.name} — Piano ${world.floorIdx + 1}` : `${fl.name} — Piano ${world.floorIdx + 1}/${WIN_FLOOR + 1}`,
    isE ? '#c0f' : '#4af'
  );
  world.events.push({
    type: 'floorChanged',
    floorIdx: world.floorIdx,
    floorName: fl.name,
    noDamagePlayerIds,
  });
}

// ══ PURE FIXED-STEP SIMULATION ══
export function step(world, inputsByPlayerId = {}, dt) {
  world.events = [];
  if (world.status !== 'playing') return world.events;

  world.tick++;
  world.time += dt;

  // Player passive drains, regen, timers (skip disconnected/invulnerable players)
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.disconnected) continue;
    if (p.fx.cursed) p.hp -= 1.2 * dt;
    if (p.fx.doomed && p.fx.doomed > 0) {
      p.fx.doomed -= dt;
      if (p.fx.doomed <= 0) {
        p.fx.doomed = 0;
        p.hp = 0;
      }
    }
    if (p.fx.bloodring) p.hp -= 2 * dt;
    if (p.fx.regen) p.hp = Math.min(p.hp + 1 * dt, p.maxHp);
    if (p.fx.wraith) {
      p.fx.wraithTimer = (p.fx.wraithTimer || 0) + dt;
      if (!p.fx.wraithPhase && p.fx.wraithTimer >= 5) {
        p.fx.wraithPhase = true;
        p.fx.wraithTimer = 0;
        p.invincible = 1;
        emitMsg(world, 'Incorporeo!', '#b8e');
      }
      if (p.fx.wraithPhase && p.fx.wraithTimer >= 1) {
        p.fx.wraithPhase = false;
        p.fx.wraithTimer = 0;
      }
    }
    if (p.fx.voidAbsorb) {
      p.fx.voidTimer = (p.fx.voidTimer || 0) + dt;
    }
    if (p.hp < 0) p.hp = 0;
  }

  const livingPlayers = world.players.filter(p => p && p.hp > 0);
  if (livingPlayers.length === 0) {
    world.status = 'gameover';
    world.events.push({ type: 'gameOver' });
    return world.events;
  }

  // Only connected living players can be targeted or take damage
  const activePlayers = livingPlayers.filter(p => !p.disconnected);
  if (activePlayers.length === 0) {
    if (world.msg) world.msg.t -= dt;
    return world.events;
  }

  if (world.transition) {
    updateTransition(world, dt);
    if (world.msg) world.msg.t -= dt;
    return world.events;
  }

  const room = world.map[world.currentRoom];
  if (!room) return world.events;

  // Scheduled delayed bullets (tick-driven, deterministic)
  if (world.scheduledBullets.length > 0) {
    const remaining = [];
    for (let i = 0; i < world.scheduledBullets.length; i++) {
      const sb = world.scheduledBullets[i];
      sb.delay -= dt;
      if (sb.delay <= 0) {
        if (world.bullets.length < 300) world.bullets.push(sb.bullet);
      } else {
        remaining.push(sb);
      }
    }
    world.scheduledBullets = remaining;
  }

  // Update players (disconnected players stand still and are invulnerable)
  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (!p || p.hp <= 0 || p.disconnected) continue;
    const input = inputsByPlayerId[p.id] || {};
    const isPrimary = pi === 0;

    if (input.dash) {
      tryDash(world, p, input);
    }

    const { dashEnded } = movePlayer(p, input, dt);
    if (dashEnded) {
      if (p.fx.chronoDash) {
        room.enemies.forEach(e => {
          if (dist2(p.x, p.y, e.x, e.y) < 140 * 140) {
            e.frozen = Math.max(e.frozen || 0, 1.5);
          }
        });
        emitMsg(world, 'Tempo rallentato!', '#4df');
      }
      if (p.fx.plagueDash) {
        room.enemies.forEach(e => {
          if (dist2(p.x, p.y, e.x, e.y) < 100 * 100) {
            e.poisoned = Math.max(e.poisoned || 0, 4);
            e.burning = Math.max(e.burning || 0, 3);
          }
        });
        emitParticle(world, p.x, p.y, '#6a4', 8, 'plague');
        emitMsg(world, 'Nube tossica!', '#6a4');
      }
    }

    // Doors (enforce 'locked' & 'biglock' keys; any alive player can advance when room is cleared)
    if (room.cleared && p.dashing <= 0 && (isPrimary || world.onlineMode)) {
      let triggeredDoor = false;
      for (let d = 0; d < 4; d++) {
        const doorState = room.doors[d];
        if (!doorState) continue;
        const dp = DP[d];
        if (rectCircle(dp.x, dp.y, dp.w, dp.h, p.x, p.y, p.r)) {
          const [gx, gy] = world.currentRoom.split(',').map(Number);
          const nextKey = `${gx + DIR[d].dx},${gy + DIR[d].dy}`;
          if (doorState === 'locked') {
            if ((world.smallKeys || 0) > 0) {
              world.smallKeys--;
              room.doors[d] = 'open';
              if (world.map[nextKey]) world.map[nextKey].doors[OPP[d]] = 'open';
              emitMsg(world, 'Porta sbloccata!', '#fa0');
              world.events.push({ type: 'doorUnlocked', roomKey: world.currentRoom, dir: d, kind: 'locked' });
            } else {
              // Nudge player slightly back from locked door
              p.x -= DIR[d].dx * 8;
              p.y -= DIR[d].dy * 8;
              if (!world.msg || world.msg.t <= 0) {
                emitMsg(world, 'Porta chiusa! Serve una Chiave.', '#fa0');
                world.events.push({ type: 'doorLocked', roomKey: world.currentRoom, dir: d, kind: 'locked' });
              }
              break;
            }
          } else if (doorState === 'biglock') {
            if (world.hasBigKey) {
              room.doors[d] = 'open';
              if (world.map[nextKey]) world.map[nextKey].doors[OPP[d]] = 'open';
              emitMsg(world, 'Porta del Boss aperta!', '#ff0');
              world.events.push({ type: 'doorUnlocked', roomKey: world.currentRoom, dir: d, kind: 'biglock' });
            } else {
              p.x -= DIR[d].dx * 8;
              p.y -= DIR[d].dy * 8;
              if (!world.msg || world.msg.t <= 0) {
                emitMsg(world, 'Porta del Boss chiusa! Serve la Grande Chiave.', '#ff0');
                world.events.push({ type: 'doorLocked', roomKey: world.currentRoom, dir: d, kind: 'biglock' });
              }
              break;
            }
          }
          startTransition(world, nextKey, OPP[d]);
          triggeredDoor = true;
          break;
        }
      }
      if (triggeredDoor) {
        if (world.msg) world.msg.t -= dt;
        return world.events;
      }
    }

    // Trapdoor
    if ((isPrimary || world.onlineMode) && room.trapdoor && dist2(p.x, p.y, W / 2, H / 2) < (p.r + 24) * (p.r + 24)) {
      nextFloor(world);
      if (world.msg) world.msg.t -= dt;
      return world.events;
    }

    // Shop proximity & purchase
    if (room.type === 'shop' && room.shopItems && (isPrimary || world.onlineMode)) {
      for (let si = 0; si < room.shopItems.length; si++) {
        const it = room.shopItems[si];
        const nearThis = !it.sold && dist2(p.x, p.y, it.x, it.y) < (p.r + 30) * (p.r + 30);
        if (isPrimary) it._near = nearThis;
        else if (nearThis) it._near = true;
        if (input.interact && nearThis) {
          buyShopItem(world, p, it);
        }
      }
    }

    // Item pickup (respects per-player validated autoPickup flag; default true)
    if (p.autoPickup !== false) {
      for (let i = room.items.length - 1; i >= 0; i--) {
        const it = room.items[i];
        if (dist2(p.x, p.y, it.x, it.y) < (p.r + it.r) * (p.r + it.r)) {
          addItem(world, p, it.def);
          world.events.push({
            type: 'itemPickedUp',
            playerId: p.id,
            itemId: it.def.id,
            itemName: it.def.name,
            rarity: it.def.rar || 'common',
          });
          emitMsg(
            world,
            `${RARITY[it.def.rar || 'common'].label}: ${it.def.name} — ${it.def.desc}`,
            RARITY[it.def.rar || 'common'].color
          );
          room.items.splice(i, 1);
        }
      }
    } else if (input.interact && room.items.length > 0) {
      // Press E mode: pick up the single nearest item within interact range
      let bestIdx = -1;
      let bestD2 = Infinity;
      for (let i = 0; i < room.items.length; i++) {
        const it = room.items[i];
        const reach = p.r + it.r + 14;
        const d2 = dist2(p.x, p.y, it.x, it.y);
        if (d2 < reach * reach && d2 < bestD2) {
          bestD2 = d2;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const it = room.items[bestIdx];
        addItem(world, p, it.def);
        world.events.push({
          type: 'itemPickedUp',
          playerId: p.id,
          itemId: it.def.id,
          itemName: it.def.name,
          rarity: it.def.rar || 'common',
        });
        emitMsg(
          world,
          `${RARITY[it.def.rar || 'common'].label}: ${it.def.name} — ${it.def.desc}`,
          RARITY[it.def.rar || 'common'].color
        );
        room.items.splice(bestIdx, 1);
      }
    }

    // Shoot
    p.shootCd -= dt;
    if (input.fire && p.shootCd <= 0 && p.dashing <= 0) {
      doShoot(world, p, Number.isFinite(input.aim) ? input.aim : p.aim);
      p.shootCd = p.fr;
    }
  }

  // Magnet (pulls items toward player; in Press E mode pulls to feet without auto-pickup)
  for (let pi = 0; pi < world.players.length; pi++) {
    const p = world.players[pi];
    if (!p || p.hp <= 0 || !p.fx.magnet) continue;
    for (let ii = 0; ii < room.items.length; ii++) {
      const it = room.items[ii];
      if (p.autoPickup === false && dist2(p.x, p.y, it.x, it.y) <= 14 * 14) continue;
      const a = Math.atan2(p.y - it.y, p.x - it.x);
      it.x += Math.cos(a) * 130 * dt;
      it.y += Math.sin(a) * 130 * dt;
    }
  }

  // Player Bullets
  const nextBullets = [];
  const spawnedSplitBullets = [];
  for (let bi = 0; bi < world.bullets.length; bi++) {
    const b = world.bullets[bi];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;

    const bl = b.bounceLeft || 0;
    if (bl > 0) {
      if (b.x < WALL + b.r) { b.vx = Math.abs(b.vx); b.bounceLeft--; b.x = WALL + b.r + 1; }
      else if (b.x > W - WALL - b.r) { b.vx = -Math.abs(b.vx); b.bounceLeft--; b.x = W - WALL - b.r - 1; }
      if (b.y < WALL + b.r) { b.vy = Math.abs(b.vy); b.bounceLeft--; b.y = WALL + b.r + 1; }
      else if (b.y > H - WALL - b.r) { b.vy = -Math.abs(b.vy); b.bounceLeft--; b.y = H - WALL - b.r - 1; }
    }

    if (b.life <= 0) continue;
    if (!(b.bounceLeft > 0) && (b.x < WALL || b.x > W - WALL || b.y < WALL || b.y > H - WALL)) continue;

    // Homing
    if (b.homing && room.enemies.length) {
      let cl = null;
      let cd = 9e9;
      for (let ei = 0; ei < room.enemies.length; ei++) {
        const e = room.enemies[ei];
        const d = dist2(b.x, b.y, e.x, e.y);
        if (d < cd) { cd = d; cl = e; }
      }
      if (cl) {
        const a = Math.atan2(cl.y - b.y, cl.x - b.x);
        const sp = Math.hypot(b.vx, b.vy);
        b.vx = b.vx * 0.88 + Math.cos(a) * sp * 0.12;
        b.vy = b.vy * 0.88 + Math.sin(a) * sp * 0.12;
      }
    }

    const owner = getPlayerById(world, b.ownerId) || world.players[0];

    // Aura
    if (b.aura) {
      for (let ei = 0; ei < room.enemies.length; ei++) {
        const e = room.enemies[ei];
        if (dist2(b.x, b.y, e.x, e.y) < 30 * 30) {
          e.hp -= owner.dmg * 0.18 * dt;
        }
      }
    }

    let consumed = false;
    for (let i = room.enemies.length - 1; i >= 0; i--) {
      const e = room.enemies[i];
      if (dist2(b.x, b.y, e.x, e.y) < (e.r + b.r) * (e.r + b.r)) {
        let dmg = b.dmg + getBerserkDmg(owner);
        if (rollCrit(owner, world.rng.combat)) {
          dmg = Math.round(dmg * 2);
          emitFloatText(world, b.x, b.y - 10, 'CRIT!', '#ff0');
        }
        if (e.isBoss && owner.fx.bossDmg) dmg = Math.round(dmg * 1.25);
        // Shielded enemy: 25% damage reduction vs non-piercing bullets
        if (!e.isBoss && ET[e.type]?.isShield && !b.pierce) {
          dmg = Math.max(1, Math.round(dmg * 0.75));
        }
        // Living Forge initial 3-hit armor shield
        if (e.shieldHp && e.shieldHp > 0) {
          e.shieldHp--;
          emitFloatText(world, e.x, e.y - e.r - 8, 'SCUDO!', '#f80');
          emitParticle(world, b.x, b.y, '#f80', 6);
          if (!b.pierce) { consumed = true; break; }
          continue;
        }
        e.hp -= dmg;
        e.lastAttackerId = owner.id;
        owner.damageDealt = (owner.damageDealt || 0) + Math.round(dmg);
        emitParticle(world, b.x, b.y, b.color, 4);
        // Nyx passive: 22% chance to disorient/blink non-boss hit enemy safely away from player
        if (!e.isBoss && e.hp > 0 && CHARS[owner.charIdx]?.id === 'nyx' && world.rng.combat.next() < 0.22) {
          const rx = WALL + 50 + world.rng.combat.next() * (W - WALL * 2 - 100);
          const ry = WALL + 50 + world.rng.combat.next() * (H - WALL * 2 - 100);
          if (dist2(rx, ry, owner.x, owner.y) >= 120 * 120) {
            e.x = rx;
            e.y = ry;
            emitParticle(world, rx, ry, '#80f', 6);
          }
        }
        if (b.freeze) e.frozen = Math.max(e.frozen || 0, 2.2);
        if (b.poison) e.poisoned = Math.max(e.poisoned || 0, 4);
        if (b.burn) e.burning = Math.max(e.burning || 0, 3);
        if (b.explode) doExplode(world, b.x, b.y, room, owner);
        if (b.splitOnHit && !b._split) {
          b._split = true;
          const a2 = Math.atan2(b.vy, b.vx);
          const sp = Math.hypot(b.vx, b.vy) * 0.7;
          [-0.5, 0.5].forEach(off => {
            spawnedSplitBullets.push({
              ...b,
              id: world.nextEntityId++,
              vx: Math.cos(a2 + off) * sp,
              vy: Math.sin(a2 + off) * sp,
              life: 0.5,
              _split: true,
            });
          });
        }
        if (e.hp <= 0) killEnemy(world, room, i, e, owner);
        if (!b.pierce) {
          consumed = true;
          break;
        }
      }
    }

    if (!consumed) nextBullets.push(b);
  }
  world.bullets = spawnedSplitBullets.length ? nextBullets.concat(spawnedSplitBullets) : nextBullets;

  // Enemies
  for (let i = room.enemies.length - 1; i >= 0; i--) {
    const e = room.enemies[i];
    if (e.poisoned > 0) { e.poisoned -= dt; e.hp -= 7 * dt; }
    if (e.burning > 0) { e.burning -= dt; e.hp -= 9 * dt; }
    if (e.hp <= 0) {
      const killer = (e.lastAttackerId && getPlayerById(world, e.lastAttackerId)) || world.players[0];
      killEnemy(world, room, i, e, killer);
      continue;
    }
    if (e.frozen > 0) { e.frozen -= dt; continue; }

    // Find nearest living player
    let target = activePlayers[0];
    let bestD = dist2(e.x, e.y, target.x, target.y);
    for (let pi = 1; pi < activePlayers.length; pi++) {
      const d = dist2(e.x, e.y, activePlayers[pi].x, activePlayers[pi].y);
      if (d < bestD) { bestD = d; target = activePlayers[pi]; }
    }

    if (e.isBoss && e.bossId && BDEFS[e.bossId]) {
      if (e.introGrace > 0) {
        e.introGrace = Math.max(0, e.introGrace - dt);
      } else {
        BDEFS[e.bossId].upd(e, dt, world);
      }
      e.x = clamp(e.x, WALL + e.r, W - WALL - e.r);
      e.y = clamp(e.y, WALL + e.r, H - WALL - e.r);
    } else {
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      const sp = e.spd * (e.poisoned > 0 ? 0.5 : 1);
      if (e.keep) {
        const diff = Math.sqrt(dist2(e.x, e.y, target.x, target.y)) - 185;
        const s = diff > 0 ? sp : -sp * 0.6;
        e.x += Math.cos(a) * s * dt;
        e.y += Math.sin(a) * s * dt;
      } else {
        e.x += Math.cos(a) * sp * dt;
        e.y += Math.sin(a) * sp * dt;
      }
      e.x = clamp(e.x, WALL + e.r, W - WALL - e.r);
      e.y = clamp(e.y, WALL + e.r, H - WALL - e.r);

      if (e.shoot) {
        e.sCd -= dt;
        if (e.sCd <= 0) {
          e.sCd = e.sI * (0.75 + world.rng.combat.next() * 0.5);
          const a2 = Math.atan2(target.y - e.y, target.x - e.x);
          pushEBullet(world, {
            x: e.x,
            y: e.y,
            vx: Math.cos(a2) * 270,
            vy: Math.sin(a2) * 270,
            r: 5,
            dmg: e.pDmg,
            life: 1.5,
            color: e.pCol,
          });
        }
      }

      if (ET[e.type] && ET[e.type].isHealer) {
        for (let ai = 0; ai < room.enemies.length; ai++) {
          const ally = room.enemies[ai];
          if (ally !== e && dist2(e.x, e.y, ally.x, ally.y) < 120 * 120 && ally.hp < ally.maxHp) {
            ally.hp = Math.min(ally.hp + 15 * dt, ally.maxHp);
          }
        }
      }
    }

    for (let pi = 0; pi < activePlayers.length; pi++) {
      const p = activePlayers[pi];
      if (p.fx.fly || p.invincible > 0 || p.dashing > 0) continue;
      if (dist2(e.x, e.y, p.x, p.y) < (e.r + p.r - 2) * (e.r + p.r - 2)) {
        if (!e.shoot || e.isBoss) {
          const extra = (p.fx.wrath ? 1.35 : 1) * (CHARS[p.charIdx].id === 'bulk' ? 0.8 : 1);
          hurtPlayer(world, p, (e.isBoss ? 15 : 8) * e.dmgM * extra);
          p.invincible = 0.5;
        }
      }
    }
  }

  // Enemy Bullets
  const nextEBullets = [];
  for (let bi = 0; bi < world.eBullets.length; bi++) {
    const b = world.eBullets[bi];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.life <= 0 || b.x < WALL || b.x > W - WALL || b.y < WALL || b.y > H - WALL) continue;

    // Void absorb: any active player with voidAbsorb
    let absorbed = false;
    for (let pi = 0; pi < activePlayers.length; pi++) {
      const p = activePlayers[pi];
      if (p.fx.voidAbsorb && p.fx.voidTimer >= 3 && dist2(b.x, b.y, p.x, p.y) < 60 * 60) {
        p.fx.voidTimer = 0;
        const a = Math.atan2(b.vy, b.vx);
        world.bullets.push({
          id: world.nextEntityId++,
          ownerId: p.id,
          x: p.x,
          y: p.y,
          vx: Math.cos(a + Math.PI) * 350,
          vy: Math.sin(a + Math.PI) * 350,
          r: 6,
          dmg: p.dmg * 1.5,
          life: 1.5,
          color: '#88f',
        });
        emitFloatText(world, p.x, p.y - 15, 'ASSORBI!', '#448');
        absorbed = true;
        break;
      }
    }
    if (absorbed) continue;

    let hit = false;
    for (let pi = 0; pi < activePlayers.length; pi++) {
      const p = activePlayers[pi];
      if (hit || p.fx.fly || p.invincible > 0 || p.dashing > 0) continue;
      if (p.fx.wraithPhase) continue;
      if (p.fx.reflect && world.rng.combat.next() < 0.2 && dist2(b.x, b.y, p.x, p.y) < (p.r + b.r + 8) * (p.r + b.r + 8)) {
        b.vx *= -1;
        b.vy *= -1;
        b.life = 1.5;
        b.dmg = p.dmg;
        world.bullets.push({ ...b, id: world.nextEntityId++, ownerId: p.id, color: '#aef' });
        hit = true;
        break;
      }
      if (dist2(b.x, b.y, p.x, p.y) < (p.r + b.r) * (p.r + b.r)) {
        const extra = (p.fx.wrath ? 1.35 : 1) * (CHARS[p.charIdx].id === 'bulk' ? 0.8 : 1);
        hurtPlayer(world, p, b.dmg * extra);
        hit = true;
        break;
      }
    }

    if (!hit) nextEBullets.push(b);
  }
  world.eBullets = nextEBullets;

  if (world.msg) world.msg.t -= dt;
  return world.events;
}

// ══ DETERMINISTIC STATE HASHING (for regression tests) ══
function roundNum(v) {
  return typeof v === 'number' ? Math.round(v * 1000) : v;
}

export function serializeWorldForHash(world) {
  const room = world.map[world.currentRoom];
  const mapSummary = Object.keys(world.map).sort().map(k => {
    const r = world.map[k];
    return [k, r.type, r.cleared, r.visited, r.trapdoor, r.doors, r.items.map(it => it.def.id)];
  });

  const payload = {
    tick: world.tick,
    floorIdx: world.floorIdx,
    currentRoom: world.currentRoom,
    status: world.status,
    smallKeys: world.smallKeys,
    hasBigKey: world.hasBigKey,
    totalCoins: world.totalCoins,
    roomsVisited: world.roomsVisited,
    rngState: getWorldRngState(world),
    players: world.players.map(p => ({
      id: p.id,
      x: roundNum(p.x),
      y: roundNum(p.y),
      hp: roundNum(p.hp),
      maxHp: p.maxHp,
      dmg: p.dmg,
      spd: p.spd,
      kills: p.kills,
      lvl: p.lvl,
      coins: p.coins,
      dashCd: roundNum(p.dashCd),
      dashing: roundNum(p.dashing),
      shootCd: roundNum(p.shootCd),
      inv: p.inv.map(en => [en.id, en.count]),
    })),
    enemies: room ? room.enemies.map(e => ({
      id: e.id,
      type: e.type,
      bossId: e.bossId || null,
      x: roundNum(e.x),
      y: roundNum(e.y),
      hp: roundNum(e.hp),
      frozen: roundNum(e.frozen),
      poisoned: roundNum(e.poisoned),
      burning: roundNum(e.burning),
    })) : [],
    bullets: world.bullets.map(b => [
      b.id, roundNum(b.x), roundNum(b.y), roundNum(b.vx), roundNum(b.vy), roundNum(b.life), b.bounceLeft || 0,
    ]),
    eBullets: world.eBullets.map(b => [
      roundNum(b.x), roundNum(b.y), roundNum(b.vx), roundNum(b.vy), roundNum(b.life),
    ]),
    scheduledBullets: world.scheduledBullets.map(sb => [roundNum(sb.delay), sb.bullet.id]),
    mapSummary,
  };
  return JSON.stringify(payload);
}

// Pure JS 64-bit FNV-1a hash (runs identically in Node and every browser)
export function hashWorldState(world) {
  const str = serializeWorldForHash(world);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
