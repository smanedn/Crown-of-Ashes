import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROTOCOL_VERSION, MAX_SERVER_MSG_BYTES, MSG, encodeMsg, decodeMsg } from '../shared/protocol.js';
import { createDb, hashToken } from '../server/db.js';
import { createGameServer } from '../server/index.js';

async function connectWs(wsUrl, { name = 'Player', identityToken = undefined } = {}) {
  const ws = new WebSocket(wsUrl);
  const msgs = [];
  const waiters = [];
  ws.addEventListener('message', (ev) => {
    const { msg } = decodeMsg(ev.data, MAX_SERVER_MSG_BYTES);
    if (!msg) return;
    if (waiters.length) waiters.shift()(msg);
    else msgs.push(msg);
  });
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const next = (timeoutMs = 3000) =>
    msgs.length
      ? Promise.resolve(msgs.shift())
      : new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('WS timeout')), timeoutMs);
          waiters.push((m) => { clearTimeout(t); resolve(m); });
        });
  const nextOfType = async (type, maxReads = 40) => {
    for (let i = 0; i < maxReads; i++) {
      const m = await next();
      if (m.type === type) return m;
    }
    throw new Error(`Did not receive ${type}`);
  };
  ws.send(encodeMsg(MSG.HELLO, { v: PROTOCOL_VERSION, name, identityToken }));
  const welcome = await nextOfType(MSG.WELCOME);
  return {
    ws,
    welcome,
    next,
    nextOfType,
    send: (type, payload = {}) => ws.send(encodeMsg(type, payload)),
    close: () => ws.close(),
  };
}

test('db: token hashing never stores plain token, achievements unlock rewards idempotently, runs persist', () => {
  const db = createDb(':memory:');
  try {
    const first = db.identifyPlayer(null, 'Alice');
    assert.equal(first.isNew, true);
    assert.equal(first.identityToken.length, 64);

    // Ensure plain token is NEVER stored in players table
    const row = db.db.prepare('SELECT token_hash, name FROM players WHERE id = ?').get(first.dbPlayerId);
    assert.notEqual(row.token_hash, first.identityToken);
    assert.equal(row.token_hash, hashToken(first.identityToken));

    // Re-identifying with same token resolves same player & updates name
    const second = db.identifyPlayer(first.identityToken, 'AliceRenamed');
    assert.equal(second.isNew, false);
    assert.equal(second.dbPlayerId, first.dbPlayerId);

    // Evaluate boss_killed -> unlocks boss_slayer + berserk character reward
    const unlocked1 = db.recordAchievementEvent(first.dbPlayerId, 'boss_killed', 1);
    assert.equal(unlocked1.length, 1);
    assert.equal(unlocked1[0].code, 'boss_slayer');

    // Duplicate boss_killed increments boss_veteran (2/5), does NOT re-trigger boss_slayer
    const unlocked2 = db.recordAchievementEvent(first.dbPlayerId, 'boss_killed', 1);
    assert.equal(unlocked2.length, 0);

    // Record a run
    const runId = db.recordRun({
      seed: 0x123456,
      startedAt: Date.now() - 45000,
      durationS: 45,
      floorReached: 3,
      result: 'death',
      players: [{
        dbPlayerId: first.dbPlayerId,
        characterId: 'mira',
        kills: 18,
        damageDealt: 740,
        items: [{ id: 'sword', count: 2 }],
      }],
    });
    assert.ok(runId > 0);

    const profile = db.getProfile(first.dbPlayerId);
    assert.ok(profile.unlocks.some(u => u.kind === 'character' && u.ref === 'berserk'));
    assert.equal(profile.recentRuns.length, 1);
    assert.equal(profile.recentRuns[0].floorReached, 3);
    assert.equal(profile.recentRuns[0].kills, 18);
    assert.equal(profile.recentRuns[0].damageDealt, 740);
    assert.deepEqual(profile.recentRuns[0].items, [{ id: 'sword', count: 2 }]);
  } finally {
    db.close();
  }
});

test('week7: unlocks, achievements, and run history survive a full server restart', async () => {
  process.env.LOG_SILENT = '1';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coa-week7-'));
  const dbPath = path.join(tmpDir, 'ashes.db');

  let savedToken = null;

  // ── Server lifecycle #1 ──
  const srv1 = createGameServer({ port: 0, host: '127.0.0.1', dbPath });
  const { port: port1 } = await srv1.listen();
  const c1 = await connectWs(`ws://127.0.0.1:${port1}`, { name: 'Survivor' });
  try {
    savedToken = c1.welcome.identityToken;
    assert.ok(savedToken && savedToken.length === 64);
    assert.equal(c1.welcome.profile.unlocks.length, 0);

    c1.send(MSG.CREATE_ROOM);
    const lobby = await c1.nextOfType(MSG.LOBBY);
    c1.send(MSG.READY, { characterId: 'kael', ready: true });
    await c1.nextOfType(MSG.LOBBY);
    c1.send(MSG.START_GAME);
    await c1.nextOfType(MSG.START);

    const room = srv1.lobby.getRoomByCode(lobby.code);
    room.world.players[0].kills = 7;
    room.world.players[0].damageDealt = 420;
    room.world.floorIdx = 1;

    // Trigger server-authoritative achievement + run recording events
    room.processPersistenceEvents([
      { type: 'enemyKilled', killerId: c1.welcome.playerId, isBoss: true },
      { type: 'bossDefeated', bossName: 'Re Melma', floorIdx: 0 },
      { type: 'floorChanged', floorIdx: 1, floorName: 'Cripta', noDamagePlayerIds: [c1.welcome.playerId] },
      { type: 'gameOver' },
    ]);

    // Confirm client received achievementUnlocked event
    let sawAchEvent = false;
    for (let i = 0; i < 20; i++) {
      const m = await c1.next();
      if (m.type === MSG.EVENT && m.events.some(e => e.type === 'achievementUnlocked')) {
        sawAchEvent = true;
        break;
      }
    }
    assert.ok(sawAchEvent, 'Client should receive achievementUnlocked notification');
  } finally {
    c1.close();
    await srv1.close();
  }

  // ── Server lifecycle #2 (complete restart using same SQLite file) ──
  const srv2 = createGameServer({ port: 0, host: '127.0.0.1', dbPath });
  const { port: port2 } = await srv2.listen();
  const c2 = await connectWs(`ws://127.0.0.1:${port2}`, { name: 'Survivor', identityToken: savedToken });
  try {
    const profile = c2.welcome.profile;
    assert.ok(profile, 'Profile must be returned on reconnect after server restart');

    const unlockRefs = profile.unlocks.map(u => `${u.kind}:${u.ref}`);
    assert.ok(unlockRefs.includes('item:crown'), 'first_blood reward must survive restart');
    assert.ok(unlockRefs.includes('character:berserk'), 'boss_slayer reward must survive restart');
    assert.ok(unlockRefs.includes('character:alch'), 'floor_explorer reward must survive restart');
    assert.ok(unlockRefs.includes('character:plague'), 'untouchable reward must survive restart');

    const doneCodes = profile.achievements.filter(a => a.doneAt).map(a => a.code);
    assert.ok(doneCodes.includes('first_blood'));
    assert.ok(doneCodes.includes('boss_slayer'));
    assert.ok(doneCodes.includes('floor_explorer'));
    assert.ok(doneCodes.includes('untouchable'));

    assert.equal(profile.recentRuns.length, 1, 'Recorded run must survive server restart');
    assert.equal(profile.recentRuns[0].characterId, 'kael');
    assert.equal(profile.recentRuns[0].floorReached, 2);
    assert.equal(profile.recentRuns[0].kills, 7);
    assert.equal(profile.recentRuns[0].damageDealt, 420);
    assert.equal(profile.recentRuns[0].result, 'death');
  } finally {
    c2.close();
    await srv2.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
