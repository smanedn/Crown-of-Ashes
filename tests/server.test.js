import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PROTOCOL_VERSION, MSG, ERR, encodeMsg } from '../shared/protocol.js';
import { createWorld, hashWorldState } from '../shared/sim.js';
import { createGameServer } from '../server/index.js';

function createWsClient(url) {
  const queue = [];
  const waiters = [];
  const ws = new WebSocket(url);

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
    if (waiters.length > 0) {
      waiters.shift()(msg);
    } else {
      queue.push(msg);
    }
  });

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  return {
    ws,
    ready,
    send(type, payload = {}) {
      ws.send(encodeMsg(type, payload));
    },
    nextMessage(timeoutMs = 3000) {
      if (queue.length > 0) return Promise.resolve(queue.shift());
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), timeoutMs);
        waiters.push((msg) => {
          clearTimeout(timer);
          resolve(msg);
        });
      });
    },
    async close() {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise((resolve) => {
        ws.addEventListener('close', resolve, { once: true });
        ws.close();
      });
    },
  };
}

test('server: static HTTP + health + directory traversal guard', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:' });
  const { port } = await srv.listen();
  const base = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.protocolVersion, PROTOCOL_VERSION);
    assert.equal(health.dbSchemaVersion, 1);

    const healthzRes = await fetch(`${base}/healthz`);
    assert.equal(healthzRes.status, 200);
    const healthz = await healthzRes.json();
    assert.equal(healthz.ok, true);
    assert.equal(healthz.status, 'ok');
    assert.equal(healthz.dbSchemaVersion, 1);

    const htmlRes = await fetch(`${base}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('js/main.js'));

    const sharedRes = await fetch(`${base}/shared/rng.js`);
    assert.equal(sharedRes.status, 200);
    assert.ok((await sharedRes.text()).includes('makeRng'));

    const traversalStatus = await new Promise((resolve, reject) => {
      http.get({ hostname: '127.0.0.1', port, path: '/shared/%2e%2e/package.json' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).on('error', reject);
    });
    assert.equal(traversalStatus, 400);
  } finally {
    await srv.close();
  }
});

test('server: two WebSocket clients join same room, ready up, start, and regenerate identical map', async () => {
  process.env.LOG_SILENT = '1';
  const srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:' });
  const { port } = await srv.listen();
  const wsUrl = `ws://127.0.0.1:${port}`;

  const c1 = createWsClient(wsUrl);
  const c2 = createWsClient(wsUrl);

  try {
    await Promise.all([c1.ready, c2.ready]);

    // Version mismatch check
    c1.send(MSG.HELLO, { v: 999, name: 'OldClient' });
    const verErr = await c1.nextMessage();
    assert.equal(verErr.type, MSG.ERROR);
    assert.equal(verErr.code, ERR.VERSION_MISMATCH);

    // Valid handshake
    c1.send(MSG.HELLO, { v: PROTOCOL_VERSION, name: 'Alice' });
    const w1 = await c1.nextMessage();
    assert.equal(w1.type, MSG.WELCOME);
    assert.ok(w1.playerId && w1.resumeToken);

    c2.send(MSG.HELLO, { v: PROTOCOL_VERSION, name: 'Bob' });
    const w2 = await c2.nextMessage();
    assert.equal(w2.type, MSG.WELCOME);
    assert.notEqual(w1.playerId, w2.playerId);

    // Ping/pong
    c1.send(MSG.PING, { t: 12345 });
    const pong = await c1.nextMessage();
    assert.equal(pong.type, MSG.PONG);
    assert.equal(pong.t, 12345);

    // Create room
    c1.send(MSG.CREATE_ROOM);
    const l1 = await c1.nextMessage();
    assert.equal(l1.type, MSG.LOBBY);
    assert.equal(l1.hostId, w1.playerId);
    assert.equal(l1.players.length, 1);

    // Client 2 joins by invite code
    c2.send(MSG.JOIN_ROOM, { code: l1.code });
    const [l1AfterJoin, l2AfterJoin] = await Promise.all([c1.nextMessage(), c2.nextMessage()]);
    assert.equal(l1AfterJoin.type, MSG.LOBBY);
    assert.equal(l2AfterJoin.type, MSG.LOBBY);
    assert.equal(l2AfterJoin.players.length, 2);

    // Both pick characters and ready up
    c1.send(MSG.READY, { characterId: 'mira', ready: true });
    await Promise.all([c1.nextMessage(), c2.nextMessage()]);

    c2.send(MSG.READY, { characterId: 'zara', ready: true });
    const [l1Ready, l2Ready] = await Promise.all([c1.nextMessage(), c2.nextMessage()]);
    assert.ok(l1Ready.players.every(p => p.ready));
    assert.ok(l2Ready.players.every(p => p.ready));

    // Host starts the match
    c1.send(MSG.START_GAME);
    const [s1, s2] = await Promise.all([c1.nextMessage(), c2.nextMessage()]);
    assert.equal(s1.type, MSG.START);
    assert.equal(s2.type, MSG.START);
    assert.equal(s1.runSeed, s2.runSeed);
    assert.equal(s1.floor, 0);
    assert.equal(s1.players.length, 2);
    assert.equal(s1.mapHash, s2.mapHash);

    // Both clients independently regenerate the world from the shared seed
    const worldA = createWorld({
      runSeed: s1.runSeed,
      floorIdx: s1.floor,
      charIdx: s1.players[0].charIdx,
      playerSpecs: s1.players,
      onlineMode: true,
    });
    const worldB = createWorld({
      runSeed: s2.runSeed,
      floorIdx: s2.floor,
      charIdx: s2.players[0].charIdx,
      playerSpecs: s2.players,
      onlineMode: true,
    });

    assert.equal(JSON.stringify(worldA.map), JSON.stringify(worldB.map), 'Both clients must regenerate identical floor maps');
    assert.equal(hashWorldState(worldA), s1.mapHash, 'Client A world hash must match server hash');
    assert.equal(hashWorldState(worldB), s2.mapHash, 'Client B world hash must match server hash');

    // Stream live inputs from client 1 (move right + shoot) and verify both clients receive authoritative snapshots
    const initX = worldA.players[0].x;
    for (let seq = 1; seq <= 8; seq++) {
      c1.send(MSG.INPUT, { seq, mx: 1, my: 0, aim: 0, fire: seq === 1, dash: false, interact: false });
    }

    const waitForSnap = async (client, predicate) => {
      for (let i = 0; i < 40; i++) {
        const m = await client.nextMessage(2000);
        if (m.type === MSG.SNAP && predicate(m)) return m;
      }
      throw new Error('Did not receive matching snapshot');
    };

    const [snap1, snap2] = await Promise.all([
      waitForSnap(c1, m => (m.ack?.[w1.playerId] || 0) >= 8),
      waitForSnap(c2, m => (m.ack?.[w1.playerId] || 0) >= 8),
    ]);

    assert.ok(snap1.t >= 8, `expected server tick >= 8, got ${snap1.t}`);
    const p1InSnap1 = snap1.players.find(p => p.id === w1.playerId);
    const p1InSnap2 = snap2.players.find(p => p.id === w1.playerId);
    assert.ok(p1InSnap1.x > initX, 'Client 1 should see authoritative movement');
    assert.ok(p1InSnap2.x > initX, 'Client 2 should see Client 1 authoritative movement');
    assert.ok(snap1.bullets.length >= 1 || snap2.bullets.length >= 1, 'Shot bullet should appear in snapshots');
  } finally {
    await Promise.all([c1.close(), c2.close()]);
    await srv.close();
  }
});
