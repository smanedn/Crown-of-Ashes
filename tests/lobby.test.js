import test from 'node:test';
import assert from 'node:assert/strict';
import { ERR, ROOM_CODE_ALPHABET, ROOM_CODE_LEN, MAX_PLAYERS_PER_ROOM } from '../shared/protocol.js';
import { CHARS } from '../shared/data.js';
import { LobbyManager } from '../server/lobby.js';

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

test('lobby: room codes are 4 chars and exclude ambiguous 0/O/1/I', () => {
  const mgr = new LobbyManager({ maxRooms: 20 });
  for (let i = 0; i < 15; i++) {
    const res = mgr.createRoom(fakeConn(`p${i}`));
    assert.ok(res.ok);
    const code = res.room.code;
    assert.equal(code.length, ROOM_CODE_LEN);
    for (const ch of code) {
      assert.ok(ROOM_CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
      assert.ok(!'0O1I'.includes(ch), `Ambiguous char ${ch} must not appear`);
    }
  }
});

test('lobby: join, max 4 players, host transfer on leave, cleanup when empty', () => {
  const mgr = new LobbyManager();
  const c1 = fakeConn('p1', 'Alice');
  const c2 = fakeConn('p2', 'Bob');
  const c3 = fakeConn('p3', 'Cara');
  const c4 = fakeConn('p4', 'Dan');
  const c5 = fakeConn('p5', 'Eve');

  const { room } = mgr.createRoom(c1);
  assert.equal(room.hostId, 'p1');

  assert.ok(mgr.joinRoom(room.code.toLowerCase(), c2).ok);
  assert.ok(mgr.joinRoom(room.code, c3).ok);
  assert.ok(mgr.joinRoom(room.code, c4).ok);
  assert.equal(room.players.size, MAX_PLAYERS_PER_ROOM);

  const fifth = mgr.joinRoom(room.code, c5);
  assert.equal(fifth.error, ERR.ROOM_FULL);

  // Host leaves -> earliest joiner (p2) becomes host
  const leave1 = mgr.leaveRoom('p1');
  assert.equal(leave1.deleted, false);
  assert.equal(room.hostId, 'p2');

  // Remaining players leave -> room is deleted
  mgr.leaveRoom('p2');
  mgr.leaveRoom('p3');
  const lastLeave = mgr.leaveRoom('p4');
  assert.equal(lastLeave.deleted, true);
  assert.equal(mgr.rooms.size, 0);
});

test('room: ready checks, only host starts, duo character disallowed online, shared runSeed', () => {
  const mgr = new LobbyManager();
  const c1 = fakeConn('p1', 'Host');
  const c2 = fakeConn('p2', 'Guest');
  const { room } = mgr.createRoom(c1);
  mgr.joinRoom(room.code, c2);

  // Cannot start before everyone is ready
  assert.equal(room.startMatch('p1').error, ERR.NOT_ALL_READY);

  // Local-only coop character 'duo' falls back to index 0
  const duoIdx = CHARS.findIndex(c => c.id === 'duo');
  room.setPlayerReady('p1', { charIdx: duoIdx, ready: true });
  assert.equal(room.players.get('p1').charIdx, 0);

  room.setPlayerReady('p2', { characterId: 'kael', ready: true });
  assert.equal(room.players.get('p2').characterId, 'kael');

  // Non-host cannot start
  assert.equal(room.startMatch('p2').error, ERR.NOT_HOST);

  // Host starts with deterministic seed (manual loop for unit test)
  const started = room.startMatch('p1', 0x12345678, { autoStartLoop: false });
  assert.ok(started.ok);
  assert.equal(started.startPayload.runSeed, 0x12345678);
  assert.equal(started.startPayload.players.length, 2);
  const s1 = c1.sent.find(m => m.type === 'start');
  const s2 = c2.sent.find(m => m.type === 'start');
  assert.ok(s1 && s2);
  assert.equal(s1.mapHash, s2.mapHash);
  assert.equal(c1.sent.at(-1).type, 'snap');
  assert.equal(c2.sent.at(-1).type, 'snap');

  // Late joiner rejected once match started
  assert.equal(mgr.joinRoom(room.code, fakeConn('p3')).error, ERR.ROOM_IN_PROGRESS);
  room.destroy();
});
