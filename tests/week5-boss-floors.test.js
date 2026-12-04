import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, DIR, DP } from '../shared/constants.js';
import { PROTOCOL_VERSION, MAX_SERVER_MSG_BYTES, MSG, encodeMsg, decodeMsg } from '../shared/protocol.js';
import { bfsPath, enterRoom } from '../shared/map.js';
import { createWorld, nextFloor } from '../shared/sim.js';
import { applySnapshotToWorld } from '../shared/snapshot.js';
import { LobbyManager } from '../server/lobby.js';
import { createGameServer } from '../server/index.js';

function fakeClient(id, name) {
  const frames = [];
  return {
    playerId: id,
    name,
    frames,
    ws: {
      readyState: 1,
      send(raw) {
        const decoded = decodeMsg(raw, MAX_SERVER_MSG_BYTES);
        assert.ok(!decoded.error, `Client ${id} failed to decode server frame (${raw.length}B): ${decoded.error}`);
        frames.push({ rawLen: raw.length, msg: decoded.msg });
      },
    },
  };
}

function stepToward(p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  return {
    mx: Math.abs(dx) > 6 ? (dx > 0 ? 1 : -1) : 0,
    my: Math.abs(dy) > 6 ? (dy > 0 ? 1 : -1) : 0,
  };
}

test('week5: 2-player match traverses Floor 1, defeats Boss (Re Melma), and descends to Floor 2 (Cripta)', () => {
  const mgr = new LobbyManager();
  const c1 = fakeClient('p1', 'Alice');
  const c2 = fakeClient('p2', 'Bob');
  const { room } = mgr.createRoom(c1);
  mgr.joinRoom(room.code, c2);

  // Pick strong characters so boss fight finishes fast in test
  room.setPlayerReady('p1', { characterId: 'mira', ready: true });
  room.setPlayerReady('p2', { characterId: 'kael', ready: true });

  const { startPayload } = room.startMatch('p1', 0xB055F100, { autoStartLoop: false });

  // Both clients hydrate independent local worlds from startPayload
  const matchA = { code: startPayload.code, runSeed: startPayload.runSeed, localPlayerId: 'p1' };
  const matchB = { code: startPayload.code, runSeed: startPayload.runSeed, localPlayerId: 'p2' };
  const worldA = createWorld({ runSeed: startPayload.runSeed, floorIdx: 0, charIdx: startPayload.players[0].charIdx, playerSpecs: startPayload.players, onlineMode: true });
  const worldB = createWorld({ runSeed: startPayload.runSeed, floorIdx: 0, charIdx: startPayload.players[1].charIdx, playerSpecs: startPayload.players, onlineMode: true });

  const bossKey = Object.keys(room.world.map).find(k => room.world.map[k].type === 'boss');
  assert.ok(bossKey, 'Floor 1 must have a boss room');
  const pathToBoss = bfsPath(room.world.map, '0,0', bossKey);
  assert.ok(pathToBoss && pathToBoss.length >= 2, 'Path from 0,0 to boss room must exist');

  // Keep players healthy during automated combat script so bot navigation always completes
  const allEventsC1 = [];
  const allEventsC2 = [];
  let maxSnapBytes = 0;
  let sawEnemyBulletIds = false;
  let sawBossScaledHp = false;

  const drainClients = () => {
    for (const f of c1.frames) {
      if (f.msg.type === MSG.SNAP) {
        maxSnapBytes = Math.max(maxSnapBytes, f.rawLen);
        if (f.msg.eBullets.some(b => b.id > 0)) sawEnemyBulletIds = true;
        applySnapshotToWorld(worldA, f.msg, matchA);
      } else if (f.msg.type === MSG.EVENT) {
        allEventsC1.push(...f.msg.events);
      }
    }
    for (const f of c2.frames) {
      if (f.msg.type === MSG.SNAP) {
        applySnapshotToWorld(worldB, f.msg, matchB);
      } else if (f.msg.type === MSG.EVENT) {
        allEventsC2.push(...f.msg.events);
      }
    }
    c1.frames.length = 0;
    c2.frames.length = 0;
  };

  let seq = 0;
  let bossRoomTicks = 0;
  const MAX_TICKS = 4500;
  for (let t = 0; t < MAX_TICKS && room.world.floorIdx === 0; t++) {
    const w = room.world;
    const curRoom = w.map[w.currentRoom];
    const p1 = w.players[0];
    const p2 = w.players[1];

    // Prevent test bots from dying to bullet hell while testing full dungeon/boss/floor flow
    if (p1.hp < p1.maxHp * 0.5) p1.hp = p1.maxHp;
    if (p2.hp < p2.maxHp * 0.5) p2.hp = p2.maxHp;

    const boss = curRoom.enemies.find(e => e.isBoss);
    if (boss) {
      bossRoomTicks++;
      if (boss.maxHp > 275) {
        // Base Slime HP on floor 0 is 220 + 55 = 275; 2-player online scale (1.45x) = 399
        sawBossScaledHp = true;
      }
    }

    let inp1 = { seq: ++seq, mx: 0, my: 0, aim: 0, fire: false, dash: false, interact: false };
    let inp2 = { seq, mx: 0, my: 0, aim: 0, fire: false, dash: false, interact: false };

    if (!w.transition) {
      if (curRoom.enemies.length > 0) {
        // Let Re Melma fire its first 2.5s bullet ring + mini-slimes before melting it
        const holdForBossPattern = Boolean(boss) && bossRoomTicks < 165;
        const target = curRoom.enemies[0];
        inp1.aim = Math.atan2(target.y - p1.y, target.x - p1.x);
        inp1.fire = !holdForBossPattern;
        inp2.aim = Math.atan2(target.y - p2.y, target.x - p2.x);
        inp2.fire = !holdForBossPattern;
      } else if (curRoom.trapdoor) {
        // Walk onto trapdoor at center
        Object.assign(inp1, stepToward(p1, W / 2, H / 2));
      } else {
        // Navigate to next room along BFS path to boss
        const idx = pathToBoss.indexOf(w.currentRoom);
        assert.ok(idx >= 0 && idx < pathToBoss.length - 1, `Unexpected room ${w.currentRoom}`);
        const [cx, cy] = w.currentRoom.split(',').map(Number);
        const [nx, ny] = pathToBoss[idx + 1].split(',').map(Number);
        const dir = DIR.findIndex(d => cx + d.dx === nx && cy + d.dy === ny);
        const dp = DP[dir];
        const doorCenterX = dp.x + dp.w / 2;
        const doorCenterY = dp.y + dp.h / 2;
        Object.assign(inp1, stepToward(p1, doorCenterX, doorCenterY));
      }
    }

    room.enqueueInput('p1', inp1);
    room.enqueueInput('p2', inp2);
    room.tick();
    drainClients();
  }

  // Verify Boss encounter, scaling, defeat, trapdoor, and Floor 2 transition!
  assert.equal(room.world.floorIdx, 1, 'Players should have defeated Boss and descended to Floor 2');
  assert.ok(sawBossScaledHp, 'Boss HP should scale for 2 online players');
  assert.ok(sawEnemyBulletIds, 'Enemy/boss bullets should carry numeric IDs for smooth interpolation');
  assert.ok(maxSnapBytes > 500, `Expected substantial boss/combat snapshot bytes, saw ${maxSnapBytes}B`);

  for (const evList of [allEventsC1, allEventsC2]) {
    assert.ok(evList.some(e => e.type === 'roomEntered' && e.roomType === 'boss' && e.bossName === 'Re Melma'), 'Both clients must receive boss roomEntered event');
    assert.ok(evList.some(e => e.type === 'bossDefeated' && e.bossName === 'Re Melma'), 'Both clients must receive bossDefeated event');
    assert.ok(evList.some(e => e.type === 'trapdoorOpened'), 'Both clients must receive trapdoorOpened event');
    assert.ok(evList.some(e => e.type === 'floorChanged' && e.floorIdx === 1 && e.floorName === 'Cripta'), 'Both clients must receive Floor 2 floorChanged event');
  }

  // Both clients must now be on Floor 2 with identical regenerated maps!
  assert.equal(worldA.floorIdx, 1);
  assert.equal(worldB.floorIdx, 1);
  assert.deepEqual(Object.keys(worldA.map).sort(), Object.keys(room.world.map).sort());
  assert.deepEqual(Object.keys(worldB.map).sort(), Object.keys(room.world.map).sort());

  room.destroy();
});

test('week5: live WebSocket >1KB boss snapshots and downed teammate revival on floor descent', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:' });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const connectWs = async (name) => {
    const ws = new WebSocket(wsUrl);
    const msgs = [];
    const waiters = [];
    ws.addEventListener('message', (ev) => {
      const decoded = decodeMsg(ev.data, MAX_SERVER_MSG_BYTES);
      assert.ok(!decoded.error, `WS client decode failed: ${decoded.error}`);
      const entry = { rawLen: ev.data.length, msg: decoded.msg };
      if (waiters.length) waiters.shift()(entry);
      else msgs.push(entry);
    });
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    const next = () =>
      msgs.length
        ? Promise.resolve(msgs.shift())
        : new Promise((resolve, reject) => {
            const t = setTimeout(() => reject(new Error('WS timeout')), 3000);
            waiters.push((e) => { clearTimeout(t); resolve(e); });
          });
    ws.send(encodeMsg(MSG.HELLO, { v: PROTOCOL_VERSION, name }));
    const welcome = (await next()).msg;
    return { ws, welcome, next, send: (type, payload) => ws.send(encodeMsg(type, payload)) };
  };

  const c1 = await connectWs('HostA');
  const c2 = await connectWs('GuestB');

  try {
    c1.send(MSG.CREATE_ROOM);
    const lobby = (await c1.next()).msg;
    c2.send(MSG.JOIN_ROOM, { code: lobby.code });
    await Promise.all([c1.next(), c2.next()]);

    c1.send(MSG.READY, { characterId: 'vex', ready: true });
    await Promise.all([c1.next(), c2.next()]);
    c2.send(MSG.READY, { characterId: 'bryn', ready: true });
    await Promise.all([c1.next(), c2.next()]);

    c1.send(MSG.START_GAME);
    await Promise.all([c1.next(), c2.next()]); // start

    // Enter boss room directly on the server room and let boss spawn bullet rings (>1KB snapshot!)
    const room = srv.lobby.getRoomByCode(lobby.code);
    const bossKey = Object.keys(room.world.map).find(k => room.world.map[k].type === 'boss');
    enterRoom(room.world, bossKey, -1);

    // Down Player 2 so we can test revival on floor descent
    room.world.players[1].hp = 0;

    // Wait for a snapshot larger than 1024 bytes (proving >1KB boss snapshots transmit & decode cleanly)
    let bigSnapBytes = 0;
    const waitBigSnap = async (client) => {
      for (let i = 0; i < 80; i++) {
        const entry = await client.next();
        if (entry.msg.type === MSG.SNAP && entry.rawLen > 1024 && entry.msg.eBullets.length > 0) {
          bigSnapBytes = Math.max(bigSnapBytes, entry.rawLen);
          return entry.msg;
        }
      }
      throw new Error('Never received >1KB boss snapshot with bullets');
    };

    const [sA, sB] = await Promise.all([waitBigSnap(c1), waitBigSnap(c2)]);
    assert.ok(bigSnapBytes > 1024, `Expected >1KB boss snapshot, got ${bigSnapBytes}B`);
    assert.equal(sA.room, bossKey);
    assert.equal(sB.room, bossKey);
    assert.ok(sA.eBullets.some(b => b.id > 0), 'Boss bullets over live WS must carry IDs');

    // Descend to Floor 2 and verify Player 2 revives at 50% maxHp
    room.world.events = [];
    nextFloor(room.world);
    assert.ok(room.world.players[1].hp > 0, 'Downed teammate must revive when descending to next floor');
    assert.ok(room.world.events.some(e => e.type === 'playerRevived' && e.playerId === c2.welcome.playerId));
    assert.ok(room.world.events.some(e => e.type === 'floorChanged' && e.floorIdx === 1));
  } finally {
    c1.ws.close();
    c2.ws.close();
    await srv.close();
  }
});
