import { W, H, WALL, DIR, OPP, ENTRY } from './constants.js';
import { clamp } from './math.js';
import { ITEMS } from './data.js';
import { spawnEnemies, emitMsg } from './entities.js';

// ══ MAP GEN — Zelda: A Link to the Past style ══

// BFS path between two room keys (traverses open/locked/biglock doors)
export function bfsPath(rooms, start, end) {
  const vis = { [start]: null };
  const queue = [start];
  while (queue.length) {
    const curr = queue.shift();
    if (curr === end) break;
    const [x, y] = curr.split(',').map(Number);
    for (let d = 0; d < 4; d++) {
      if (!rooms[curr].doors[d]) continue;
      const nk = `${x + DIR[d].dx},${y + DIR[d].dy}`;
      if (rooms[nk] && !(nk in vis)) {
        vis[nk] = curr;
        queue.push(nk);
      }
    }
  }
  if (!(end in vis)) return null;
  const path = [];
  let curr = end;
  while (curr !== null) {
    path.unshift(curr);
    curr = vis[curr];
  }
  return path;
}

export function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function mkRoom(gx, gy, type) {
  const autoClear = ['start', 'treasure', 'shop', 'curse', 'keyroom', 'bigkeyroom', 'secret'].includes(type);
  return {
    gx,
    gy,
    type,
    doors: [false, false, false, false], // false|'open'|'locked'|'biglock'
    cleared: autoClear,
    visited: false,
    enemies: [],
    items: [],
    trapdoor: false,
    shopItems: null,
    isSecret: false,
    challengeCleared: false,
    lootSpawned: false,
  };
}

export function genMap(fi, rng) {
  const rooms = {};
  const queue = [{ gx: 0, gy: 0 }];
  rooms['0,0'] = mkRoom(0, 0, 'start');
  const target = 14 + Math.min(fi, 8) + Math.floor(rng.next() * 4);
  let safe = 0;
  while (Object.keys(rooms).length < target && safe++ < 1200) {
    const src = queue[Math.floor(rng.next() * queue.length)];
    const d = Math.floor(rng.next() * 4);
    const nx = src.gx + DIR[d].dx;
    const ny = src.gy + DIR[d].dy;
    const k = `${nx},${ny}`;
    if (!rooms[k]) {
      rooms[k] = mkRoom(nx, ny, 'normal');
      rooms[`${src.gx},${src.gy}`].doors[d] = 'open';
      rooms[k].doors[OPP[d]] = 'open';
      queue.push({ gx: nx, gy: ny });
    }
  }

  // Find boss room: farthest manhattan distance from start
  let bk = '0,0';
  let md = 0;
  for (const k of Object.keys(rooms)) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.abs(x) + Math.abs(y);
    if (d > md) { md = d; bk = k; }
  }
  rooms[bk].type = 'boss';

  // BFS path start -> boss
  const bossPath = bfsPath(rooms, '0,0', bk);

  // ── Place locked doors FIRST so key rooms are guaranteed on the unlocked side ──
  let lockedDoorsPlaced = 0;
  if (bossPath && bossPath.length >= 2) {
    const preK = bossPath[bossPath.length - 2];
    const bossK = bossPath[bossPath.length - 1];
    const [px, py] = preK.split(',').map(Number);
    const [bx, by] = bossK.split(',').map(Number);
    for (let d = 0; d < 4; d++) {
      if (px + DIR[d].dx === bx && py + DIR[d].dy === by) {
        rooms[preK].doors[d] = 'biglock';
        rooms[bossK].doors[OPP[d]] = 'biglock';
        break;
      }
    }
  }

  if (bossPath && bossPath.length >= 5) {
    const lockIdx = Math.floor(bossPath.length * 0.45);
    const rA = bossPath[lockIdx];
    const rB = bossPath[lockIdx + 1];
    if (rA && rB) {
      const [ax, ay] = rA.split(',').map(Number);
      const [bx2, by2] = rB.split(',').map(Number);
      for (let d = 0; d < 4; d++) {
        if (ax + DIR[d].dx === bx2 && ay + DIR[d].dy === by2) {
          rooms[rA].doors[d] = 'locked';
          rooms[rB].doors[OPP[d]] = 'locked';
          lockedDoorsPlaced++;
          break;
        }
      }
      if (bossPath.length >= 8) {
        const lockIdx2 = Math.floor(bossPath.length * 0.7);
        const rC = bossPath[lockIdx2];
        const rD = bossPath[lockIdx2 + 1];
        if (rC && rD && rC !== rA) {
          const [cx, cy] = rC.split(',').map(Number);
          const [dx2, dy2] = rD.split(',').map(Number);
          for (let d = 0; d < 4; d++) {
            if (cx + DIR[d].dx === dx2 && cy + DIR[d].dy === dy2) {
              rooms[rC].doors[d] = 'locked';
              rooms[rD].doors[OPP[d]] = 'locked';
              lockedDoorsPlaced++;
              break;
            }
          }
        }
      }
    }
  }

  // BFS from start traversing ONLY 'open' doors -> guaranteed reachable without any key
  const unlockedSet = new Set(['0,0']);
  const uq = ['0,0'];
  while (uq.length) {
    const curr = uq.shift();
    const [ux, uy] = curr.split(',').map(Number);
    for (let d = 0; d < 4; d++) {
      if (rooms[curr].doors[d] !== 'open') continue;
      const nk = `${ux + DIR[d].dx},${uy + DIR[d].dy}`;
      if (rooms[nk] && !unlockedSet.has(nk)) {
        unlockedSet.add(nk);
        uq.push(nk);
      }
    }
  }

  const deadUnlocked = Object.keys(rooms).filter(
    k => k !== '0,0' && rooms[k].type !== 'boss' && unlockedSet.has(k) && rooms[k].doors.filter(Boolean).length === 1
  );
  const deadLocked = Object.keys(rooms).filter(
    k => k !== '0,0' && rooms[k].type !== 'boss' && !unlockedSet.has(k) && rooms[k].doors.filter(Boolean).length === 1
  );
  const fallbackUnlocked = Object.keys(rooms).filter(
    k => k !== '0,0' && rooms[k].type !== 'boss' && unlockedSet.has(k) && rooms[k].doors.filter(Boolean).length > 1
  );
  shuffle(deadUnlocked, rng);
  shuffle(deadLocked, rng);
  shuffle(fallbackUnlocked, rng);

  const setSpecial = (key, type) => {
    rooms[key].type = type;
    rooms[key].cleared = ['start', 'treasure', 'shop', 'curse', 'keyroom', 'bigkeyroom', 'secret'].includes(type);
    if (type === 'secret') rooms[key].isSecret = true;
  };

  const takeUnlocked = () => {
    if (deadUnlocked.length) return deadUnlocked.shift();
    if (fallbackUnlocked.length) return fallbackUnlocked.shift();
    return null;
  };

  // Guarantee bigkeyroom and enough keyrooms on the unlocked side of all locks
  const bkRoom = takeUnlocked();
  if (bkRoom) setSpecial(bkRoom, 'bigkeyroom');

  const requiredKeyRooms = Math.max(1, lockedDoorsPlaced);
  for (let ki = 0; ki < requiredKeyRooms; ki++) {
    const kr = takeUnlocked();
    if (kr) setSpecial(kr, 'keyroom');
  }

  // Assign remaining special rooms across remaining dead ends (with fallback for treasure & shop)
  const remainingDead = [...deadUnlocked, ...deadLocked];
  const fallbackNormal = Object.keys(rooms).filter(
    k => k !== '0,0' && rooms[k].type === 'normal' && !remainingDead.includes(k)
  );
  shuffle(fallbackNormal, rng);

  const assignDead = (type, allowFallback = false) => {
    if (remainingDead.length) {
      setSpecial(remainingDead.shift(), type);
      return true;
    }
    if (allowFallback && fallbackNormal.length) {
      setSpecial(fallbackNormal.shift(), type);
      return true;
    }
    return false;
  };
  assignDead('treasure', true);
  assignDead('shop', true);
  if (remainingDead.length > 3) assignDead('treasure');
  if (rng.next() < 0.6) assignDead('challenge');
  if (fi >= 5 && rng.next() < 0.5) assignDead('curse');
  assignDead('secret');

  rooms['0,0'].visited = true;
  rooms['0,0'].cleared = true;
  return rooms;
}

export function genShop(floorIdx, rngLoot) {
  const sc = (1 + floorIdx * 0.36) * 1.35;
  const byR = r => ITEMS.filter(i => i.rar === r && i.id !== '_smallkey' && i.id !== '_bigkey');
  const picks = [
    byR('common'),
    byR('rare'),
    rngLoot.next() < 0.38 ? byR('legendary') : byR('rare'),
  ].map(pool => rngLoot.pick(pool));
  return picks.map((def, i) => ({
    def,
    price: Math.round(def.price * sc),
    sold: false,
    x: W / 2 - 110 + i * 110,
    y: H / 2 + 10,
    _near: false,
  }));
}

export function enterRoom(world, key, fromDir) {
  const room = world.map[key];
  if (!room) return;
  const rngLoot = world.rng.loot;
  room.visited = true;
  world.currentRoom = key;
  world.roomsVisited++;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    if (fromDir >= 0) {
      if (world.onlineMode) {
        const spread = (i - (world.players.length - 1) / 2) * 24;
        const horizontal = fromDir === 0 || fromDir === 2;
        const bx = ENTRY[fromDir].x + (horizontal ? spread : 0);
        const by = ENTRY[fromDir].y + (horizontal ? 0 : spread);
        p.x = clamp(bx, WALL + p.r + 4, W - WALL - p.r - 4);
        p.y = clamp(by, WALL + p.r + 4, H - WALL - p.r - 4);
      } else {
        p.x = ENTRY[fromDir].x + i * 22;
        p.y = ENTRY[fromDir].y + i * 22;
      }
    } else {
      const spread = world.onlineMode ? (i - (world.players.length - 1) / 2) * 24 : i * 22;
      p.x = clamp(W / 2 + spread, WALL + p.r + 4, W - WALL - p.r - 4);
      p.y = clamp(H / 2 + (world.onlineMode ? 0 : i * 22), WALL + p.r + 4, H - WALL - p.r - 4);
    }
  }

  // ── Spawn enemies ──
  const noEnemyTypes = ['treasure', 'shop', 'curse', 'keyroom', 'bigkeyroom', 'secret', 'start'];
  if (!room.cleared && !noEnemyTypes.includes(room.type)) {
    if (room.type === 'challenge') {
      room.enemies = spawnEnemies(world, false);
      const extra = spawnEnemies(world, false);
      extra.forEach(e => { room.enemies.push(e); });
    } else {
      room.enemies = spawnEnemies(world, room.type === 'boss');
    }
  }

  // ── Treasure room ──
  if (room.type === 'treasure' && !room.items.length && !room.treasureOpened) {
    room.treasureOpened = true;
    const pool = ITEMS.filter(i => i.rar === 'legendary' || i.rar === 'rare');
    const picks = [];
    while (picks.length < 2) {
      const def = rngLoot.pick(pool);
      if (!picks.find(p => p.id === def.id)) picks.push(def);
    }
    room.items = picks.map((def, i) => ({ x: W / 2 - 80 + i * 160, y: H / 2, r: 18, def }));
  }

  // ── Shop ──
  if (room.type === 'shop' && !room.shopItems) {
    room.shopItems = genShop(world.floorIdx, rngLoot);
  }

  // ── Curse room ──
  if (room.type === 'curse' && !room.lootSpawned && !room.items.length) {
    room.lootSpawned = true;
    const pool = ITEMS.filter(i => i.rar === 'cursed');
    for (let i = 0; i < 3; i++) {
      const def = rngLoot.pick(pool);
      room.items.push({ x: W / 2 - 80 + i * 80, y: H / 2, r: 15, def });
    }
  }

  // ── Key room ──
  if (room.type === 'keyroom' && !room.lootSpawned && !room.items.length) {
    room.lootSpawned = true;
    room.items.push({
      x: W / 2,
      y: H / 2,
      r: 16,
      def: {
        id: '_smallkey',
        name: 'Chiave',
        icon: '🗝',
        color: '#fa0',
        rar: 'rare',
        desc: 'Apre una porta chiusa a chiave.',
        price: 0,
        stack: false,
        apply: (_p, _rng, st) => {
          st.smallKeys = (st.smallKeys || 0) + 1;
          emitMsg(st, 'Chiave raccolta!', '#fa0');
        },
      },
    });
  }

  // ── Big Key room ──
  if (room.type === 'bigkeyroom' && !room.lootSpawned && !room.items.length && !world.hasBigKey) {
    room.lootSpawned = true;
    room.items.push({
      x: W / 2,
      y: H / 2,
      r: 20,
      def: {
        id: '_bigkey',
        name: 'Grande Chiave',
        icon: '🔑',
        color: '#ff0',
        rar: 'legendary',
        desc: 'Apre la porta del Boss.',
        price: 0,
        stack: false,
        apply: (_p, _rng, st) => {
          st.hasBigKey = true;
          emitMsg(st, 'Grande Chiave ottenuta!', '#ff0');
        },
      },
    });
  }

  // ── Secret room ──
  if (room.type === 'secret' && !room.lootSpawned && !room.items.length) {
    room.lootSpawned = true;
    const pool = ITEMS.filter(i => i.rar === 'rare' || i.rar === 'legendary');
    const def = rngLoot.pick(pool);
    room.items.push({ x: W / 2 - 48, y: H / 2, r: 16, def });
    room.items.push({
      x: W / 2 + 48,
      y: H / 2,
      r: 16,
      def: {
        id: 'bag',
        name: 'Borsa monete',
        icon: '◉',
        color: '#fd0',
        rar: 'common',
        desc: '+30 monete.',
        price: 8,
        stack: true,
        apply: p => { p.coins += 30; },
      },
    });
  }

  // Entry passives & brief spawn protection when entering uncleared combat/boss rooms
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    if (!room.cleared) {
      p.invincible = Math.max(p.invincible || 0, 0.45);
    }
    if (p.fx.stunEntry || p.fx.freezeEntry) {
      room.enemies.forEach(e => {
        e.frozen = Math.max(e.frozen || 0, p.fx.freezeEntry ? 2 : 1);
      });
    }
    if (p.fx.barrierEntry && !room.cleared) {
      p.barrier = Math.max(p.barrier || 0, 1);
    }
  }

  world.bullets = [];
  world.eBullets = [];
  world.scheduledBullets = [];

  if (world.events) {
    world.events.push({
      type: 'roomEntered',
      roomKey: key,
      roomType: room.type,
      bossName: room.enemies[0]?.bossName || null,
    });
  }
}
