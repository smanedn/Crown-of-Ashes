import test from 'node:test';
import assert from 'node:assert/strict';
import { MSG, sanitizeInput } from '../shared/protocol.js';
import { createWorld, nextFloor } from '../shared/sim.js';
import { LobbyManager } from '../server/lobby.js';
import { SNAPSHOT_EVERY, MAX_STALE_TICKS } from '../server/room.js';
import { applySnapshotToWorld } from '../shared/snapshot.js';

function fakeConn(id, name = `User_${id}`) {
  const sent = [];
  return {
    playerId: id,
    name,
    ws: {
      readyState: 1,
      send(frame) { sent.push(JSON.parse(frame)); },
    },
    sent,
  };
}

test('protocol: sanitizeInput clamps movement and normalizes aim', () => {
  assert.equal(sanitizeInput(null), null);
  assert.equal(sanitizeInput({ seq: -1 }), null);
  const clean = sanitizeInput({
    seq: 12,
    mx: 999,
    my: -50,
    aim: NaN,
    fire: 1,
    dash: 0,
    interact: 'yes',
  });
  assert.deepEqual(clean, {
    seq: 12,
    mx: 1,
    my: -1,
    aim: 0,
    fire: true,
    dash: false,
    interact: true,
  });
});

test('room loop: input queue, ack progression, stale-input zeroing, and 20 Hz snapshot cadence', () => {
  const mgr = new LobbyManager();
  const c1 = fakeConn('p1', 'Alice');
  const { room } = mgr.createRoom(c1);
  room.setPlayerReady('p1', { characterId: 'vex', ready: true });
  room.startMatch('p1', 0xABCDEF01, { autoStartLoop: false });

  c1.sent.length = 0; // clear initial start + snap
  const startX = room.world.players[0].x;

  // Enqueue 3 inputs moving right: fire on seq 1, dash on seq 2
  room.enqueueInput('p1', { seq: 1, mx: 1, my: 0, aim: 0, fire: true, dash: false, interact: false });
  room.enqueueInput('p1', { seq: 2, mx: 1, my: 0, aim: 0, fire: false, dash: true, interact: false });
  room.enqueueInput('p1', { seq: 3, mx: 1, my: 0, aim: 0, fire: false, dash: false, interact: false });
  // Out-of-order seq should be ignored
  const dup = room.enqueueInput('p1', { seq: 2, mx: -1, my: 0, aim: 0, fire: false, dash: false, interact: false });
  assert.equal(dup.ignored, true);

  for (let i = 0; i < SNAPSHOT_EVERY; i++) room.tick();

  const snaps = c1.sent.filter(m => m.type === MSG.SNAP);
  const events = c1.sent.filter(m => m.type === MSG.EVENT);
  assert.equal(snaps.length, 1, 'exactly 1 snapshot should be broadcast per SNAPSHOT_EVERY ticks');
  assert.equal(snaps[0].t, SNAPSHOT_EVERY);
  assert.equal(snaps[0].ack.p1, 3);
  assert.ok(snaps[0].players[0].x > startX, 'player must move right authoritatively');
  assert.ok(snaps[0].bullets.length >= 1, 'firing on seq 2 must spawn a bullet');
  assert.ok(events.length >= 1, 'dash particle event should be broadcast');

  // Stop sending inputs: once dash completes & MAX_STALE_TICKS elapse, movement zeroes out
  for (let i = 0; i < 12 + MAX_STALE_TICKS; i++) room.tick();
  const xAfterStop = room.world.players[0].x;
  room.tick();
  room.tick();
  assert.equal(room.world.players[0].x, xAfterStop, 'player must stop sliding after MAX_STALE_TICKS without input');

  room.destroy();
});

test('snapshot hydration: client regenerates map from shared seed on floor change', () => {
  const mgr = new LobbyManager();
  const c1 = fakeConn('p1', 'Alice');
  const { room } = mgr.createRoom(c1);
  room.setPlayerReady('p1', { characterId: 'vex', ready: true });
  const { startPayload } = room.startMatch('p1', 0x42424242, { autoStartLoop: false });

  const clientWorld = createWorld({
    runSeed: startPayload.runSeed,
    floorIdx: 0,
    charIdx: 0,
    playerSpecs: startPayload.players,
    onlineMode: true,
  });
  const onlineMatch = {
    code: startPayload.code,
    runSeed: startPayload.runSeed,
    localPlayerId: 'p1',
    lastServerTick: 0,
    lastAckSeq: 0,
    snapCount: 0,
  };

  // Advance server to floor 1 and send snapshot
  nextFloor(room.world);
  const snap = room.buildSnapshot();
  applySnapshotToWorld(clientWorld, snap, onlineMatch);

  assert.equal(clientWorld.floorIdx, 1);
  assert.deepEqual(
    Object.keys(clientWorld.map).sort(),
    Object.keys(room.world.map).sort(),
    'client must regenerate identical room layout for floor 1 from shared seed'
  );
  assert.equal(onlineMatch.snapCount, 1);

  room.destroy();
});
