import test from 'node:test';
import assert from 'node:assert/strict';
import { PROTOCOL_VERSION, MAX_SERVER_MSG_BYTES, MSG, ERR, encodeMsg, decodeMsg } from '../shared/protocol.js';
import { nextFloor } from '../shared/sim.js';
import { createGameServer } from '../server/index.js';

async function connectClient(wsUrl, { name = 'Player', resumeToken = undefined } = {}) {
  const ws = new WebSocket(wsUrl);
  const msgs = [];
  const waiters = [];
  let closedInfo = null;
  let closeResolve;
  const closed = new Promise((r) => { closeResolve = r; });

  ws.addEventListener('message', (ev) => {
    const { msg } = decodeMsg(ev.data, MAX_SERVER_MSG_BYTES);
    if (!msg) return;
    if (waiters.length) waiters.shift()(msg);
    else msgs.push(msg);
  });
  ws.addEventListener('close', (ev) => {
    closedInfo = { code: ev.code, reason: ev.reason };
    closeResolve(closedInfo);
  });

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const next = (timeoutMs = 3000) =>
    msgs.length
      ? Promise.resolve(msgs.shift())
      : new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('WS message timeout')), timeoutMs);
          waiters.push((m) => { clearTimeout(t); resolve(m); });
        });

  const nextOfType = async (type, maxReads = 40) => {
    for (let i = 0; i < maxReads; i++) {
      const m = await next();
      if (m.type === type) return m;
    }
    throw new Error(`Did not receive message of type ${type}`);
  };

  ws.send(encodeMsg(MSG.HELLO, { v: PROTOCOL_VERSION, name, resumeToken }));
  const welcome = await nextOfType(MSG.WELCOME);

  return {
    ws,
    welcome,
    next,
    nextOfType,
    closed,
    getClosedInfo: () => closedInfo,
    send: (type, payload = {}) => ws.send(encodeMsg(type, payload)),
    async close() {
      if (ws.readyState !== WebSocket.CLOSED) {
        ws.close();
        await closed;
      }
    },
  };
}

test('week6: disconnect invulnerability + reconnect with resumeToken across floor change', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', reconnectGraceMs: 5000, emptyRoomTtlMs: 10000 });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const c1 = await connectClient(wsUrl, { name: 'Alice' });
  const c2 = await connectClient(wsUrl, { name: 'Bob' });
  let c2Reconnected = null;

  try {
    c1.send(MSG.CREATE_ROOM);
    const lobby = await c1.nextOfType(MSG.LOBBY);
    c2.send(MSG.JOIN_ROOM, { code: lobby.code });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);

    c1.send(MSG.READY, { characterId: 'vex', ready: true });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);
    c2.send(MSG.READY, { characterId: 'bryn', ready: true });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);

    c1.send(MSG.START_GAME);
    await Promise.all([c1.nextOfType(MSG.START), c2.nextOfType(MSG.START)]);

    const room = srv.lobby.getRoomByCode(lobby.code);
    const savedToken = c2.welcome.resumeToken;
    const savedPlayerId = c2.welcome.playerId;

    // Client 2 closes browser
    await c2.close();
    await new Promise(r => setTimeout(r, 40));

    const bobWorld = room.world.players.find(p => p.id === savedPlayerId);
    assert.ok(bobWorld, 'Disconnected player must remain in world during grace period');
    assert.equal(bobWorld.disconnected, true);

    // Place a deadly enemy directly on Bob: Bob must remain invulnerable while disconnected
    const hpBefore = bobWorld.hp;
    const curRoom = room.world.map[room.world.currentRoom];
    curRoom.enemies.push({
      id: 9999, x: bobWorld.x, y: bobWorld.y, type: 'normal', elite: false, r: 20,
      hp: 50, maxHp: 50, spd: 0, color: '#f00', dmgM: 5, coinM: 0, isBoss: false,
      shoot: false, keep: false, sCd: 0, sI: 0, pDmg: 0, pCol: '#fff', frozen: 0, poisoned: 0, burning: 0,
    });
    for (let i = 0; i < 10; i++) room.tick();
    assert.equal(bobWorld.hp, hpBefore, 'Disconnected player must be invulnerable');

    // Advance to Floor 2 while Bob is still disconnected
    nextFloor(room.world);
    assert.equal(room.world.floorIdx, 1);

    // Bob reopens browser and reconnects with saved resumeToken
    c2Reconnected = await connectClient(wsUrl, { name: 'Bob', resumeToken: savedToken });
    assert.equal(c2Reconnected.welcome.resumed, true);
    assert.equal(c2Reconnected.welcome.playerId, savedPlayerId);

    const resumedStart = await c2Reconnected.nextOfType(MSG.START);
    assert.equal(resumedStart.resumed, true);
    assert.equal(resumedStart.floor, 1, 'Reconnected client must receive current floor index (Floor 2)');

    const resumedSnap = await c2Reconnected.nextOfType(MSG.SNAP);
    assert.equal(resumedSnap.floor, 1);
    const bobSnap = resumedSnap.players.find(p => p.id === savedPlayerId);
    assert.equal(bobSnap.disconnected, false);

    // Bob sends fresh inputs starting at seq 1 after reopening tab -> accepted immediately
    const xBeforeMove = bobSnap.x;
    for (let s = 1; s <= 6; s++) {
      c2Reconnected.send(MSG.INPUT, { seq: s, mx: 1, my: 0, aim: 0, fire: false, dash: false, interact: false });
    }
    let moved = false;
    for (let i = 0; i < 30; i++) {
      const m = await c2Reconnected.nextOfType(MSG.SNAP);
      const me = m.players.find(p => p.id === savedPlayerId);
      if (me && me.x > xBeforeMove && (m.ack?.[savedPlayerId] || 0) >= 6) {
        moved = true;
        break;
      }
    }
    assert.ok(moved, 'Reconnected client must immediately regain movement control from seq 1');
  } finally {
    await c1.close();
    if (c2Reconnected) await c2Reconnected.close();
    await srv.close();
  }
});

test('week6: two tabs with same resumeToken replaces the old tab cleanly', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:' });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const tab1 = await connectClient(wsUrl, { name: 'Alice' });
  let tab2 = null;

  try {
    tab1.send(MSG.CREATE_ROOM);
    const lobby = await tab1.nextOfType(MSG.LOBBY);
    tab1.send(MSG.READY, { characterId: 'vex', ready: true });
    await tab1.nextOfType(MSG.LOBBY);
    tab1.send(MSG.START_GAME);
    await tab1.nextOfType(MSG.START);

    // Tab 2 opens with Tab 1's exact resumeToken while Tab 1 is still connected
    tab2 = await connectClient(wsUrl, { name: 'Alice', resumeToken: tab1.welcome.resumeToken });
    assert.equal(tab2.welcome.resumed, true);
    assert.equal(tab2.welcome.playerId, tab1.welcome.playerId);

    const errOnTab1 = await tab1.nextOfType(MSG.ERROR);
    assert.equal(errOnTab1.code, ERR.SESSION_REPLACED);
    const closedInfo = await tab1.closed;
    assert.equal(closedInfo.code, 4001);

    const startOnTab2 = await tab2.nextOfType(MSG.START);
    assert.equal(startOnTab2.code, lobby.code);
    const room = srv.lobby.getRoomByCode(lobby.code);
    assert.equal(room.players.get(tab1.welcome.playerId).disconnected, false);
  } finally {
    await tab1.close();
    if (tab2) await tab2.close();
    await srv.close();
  }
});

test('week6: expired disconnected player is removed, solo continues, empty room destroyed after TTL', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    reconnectGraceMs: 120,
    emptyRoomTtlMs: 180,
  });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const c1 = await connectClient(wsUrl, { name: 'Alice' });
  const c2 = await connectClient(wsUrl, { name: 'Bob' });

  try {
    c1.send(MSG.CREATE_ROOM);
    const lobby = await c1.nextOfType(MSG.LOBBY);
    c2.send(MSG.JOIN_ROOM, { code: lobby.code });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);
    c1.send(MSG.READY, { characterId: 'vex', ready: true });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);
    c2.send(MSG.READY, { characterId: 'vex', ready: true });
    await Promise.all([c1.nextOfType(MSG.LOBBY), c2.nextOfType(MSG.LOBBY)]);
    c1.send(MSG.START_GAME);
    await Promise.all([c1.nextOfType(MSG.START), c2.nextOfType(MSG.START)]);

    const room = srv.lobby.getRoomByCode(lobby.code);
    await c2.close();
    await new Promise(r => setTimeout(r, 200)); // > 120ms grace period

    assert.equal(room.players.size, 1, 'Expired player must be removed after grace period');
    assert.equal(room.world.players.length, 1, 'Expired player character must be removed from world');
    assert.equal(room.status, 'playing', 'Remaining player continues solo');

    // Now last player disconnects -> after emptyRoomTtlMs, room is destroyed
    await c1.close();
    await new Promise(r => setTimeout(r, 320));
    assert.equal(srv.lobby.rooms.size, 0, 'Empty room must be destroyed after TTL');
  } finally {
    await c1.close();
    await c2.close();
    await srv.close();
  }
});

test('week6: input burst rate limiter drops excess inputs and disconnects abuser', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', maxInputsPerSec: 15 });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const abuser = await connectClient(wsUrl, { name: 'FloodBot' });
  try {
    abuser.send(MSG.CREATE_ROOM);
    await abuser.nextOfType(MSG.LOBBY);
    abuser.send(MSG.READY, { characterId: 'vex', ready: true });
    await abuser.nextOfType(MSG.LOBBY);
    abuser.send(MSG.START_GAME);
    await abuser.nextOfType(MSG.START);

    // Flood 40 inputs in a single burst (> 2x limit of 15/s)
    for (let seq = 1; seq <= 40; seq++) {
      if (abuser.ws.readyState === WebSocket.OPEN) {
        abuser.send(MSG.INPUT, { seq, mx: 1, my: 0, aim: 0, fire: false, dash: false, interact: false });
      }
    }

    const err = await abuser.nextOfType(MSG.ERROR);
    assert.equal(err.code, ERR.RATE_LIMITED);
    const closedInfo = await abuser.closed;
    assert.equal(closedInfo.code, 4008);
  } finally {
    await abuser.close();
    await srv.close();
  }
});
