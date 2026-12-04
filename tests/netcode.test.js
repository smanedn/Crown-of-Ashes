import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT } from '../shared/constants.js';
import { createPredictor, createInterpolator, lerpAngle } from '../shared/netcode.js';
import { LobbyManager } from '../server/lobby.js';
import { SNAPSHOT_EVERY } from '../server/room.js';

function fakeConn(id, name = `User_${id}`) {
  return {
    playerId: id,
    name,
    ws: { readyState: 1, send() {} },
  };
}

test('netcode: prediction + reconciliation stays sub-pixel accurate with 120ms+ RTT and dashing', () => {
  const mgr = new LobbyManager();
  const c1 = fakeConn('p1', 'Alice');
  const { room } = mgr.createRoom(c1);
  room.setPlayerReady('p1', { characterId: 'vex', ready: true });
  room.startMatch('p1', 0x55AA55AA, { autoStartLoop: false });

  const predictor = createPredictor({ snapThreshold: 40, smoothFactor: 0.2 });
  const localMe = structuredClone(room.world.players[0]);
  const startX = localMe.x;

  // Simulate 4 ticks uplink + 4 ticks downlink (~133 ms RTT)
  const UPLINK_TICKS = 4;
  const DOWNLINK_TICKS = 4;
  const inFlightInputs = [];
  const inFlightSnaps = [];

  for (let tick = 1; tick <= 60; tick++) {
    const input = {
      seq: tick,
      mx: tick <= 30 ? 1 : -1,
      my: tick % 20 < 10 ? 1 : 0,
      aim: 0.4,
      fire: false,
      dash: tick === 15,
      interact: false,
    };

    // Client predicts immediately on tick 1
    predictor.applyLocalInput(localMe, input, FIXED_DT);
    if (tick === 1) {
      assert.ok(localMe.x > startX, 'local player must respond immediately before server snapshot');
    }
    inFlightInputs.push({ deliverAt: tick + UPLINK_TICKS, input });

    // Deliver inputs that arrived at server
    while (inFlightInputs.length && inFlightInputs[0].deliverAt <= tick) {
      room.enqueueInput('p1', inFlightInputs.shift().input);
    }

    // Advance authoritative server 1 tick
    room.tick();
    if (room.world.tick % SNAPSHOT_EVERY === 0) {
      inFlightSnaps.push({ deliverAt: tick + DOWNLINK_TICKS, snap: room.buildSnapshot() });
    }

    // Deliver snapshots that arrived at client and reconcile
    while (inFlightSnaps.length && inFlightSnaps[0].deliverAt <= tick) {
      const { snap } = inFlightSnaps.shift();
      const serverMe = snap.players.find(p => p.id === 'p1');
      const err = predictor.reconcile(localMe, serverMe, snap.ack.p1, FIXED_DT);
      assert.ok(err < 0.5, `prediction error under 133ms RTT should stay < 0.5px, got ${err.toFixed(3)}px at tick ${tick}`);
    }

    predictor.decayVisualOffset();
  }

  const stats = predictor.getStats();
  assert.ok(stats.pendingCount > 0 && stats.pendingCount <= UPLINK_TICKS + DOWNLINK_TICKS + SNAPSHOT_EVERY);
  assert.ok(stats.avgErrorPx < 0.5, `average prediction error should be < 0.5px, got ${stats.avgErrorPx}`);
  room.destroy();
});

test('netcode: smooth correction under 40px vs immediate snap over 40px and room change', () => {
  const predictor = createPredictor({ snapThreshold: 40, smoothFactor: 0.2 });
  const me = {
    id: 'p1', charIdx: 0, x: 200, y: 200, r: 12, spd: 185, hp: 100, maxHp: 100,
    dmg: 12, fr: 0.18, kills: 0, lvl: 1, coins: 0, barrier: 0,
    dashCd: 0, dashMaxCd: 1, dashing: 0, dashVx: 0, dashVy: 0, invincible: 0, fx: {}, inv: [],
  };

  // Small 15px error -> absorbed into visualOffset and smoothed 20% per frame
  const errSmall = predictor.reconcile(me, { ...me, x: 185 }, 10, FIXED_DT);
  assert.equal(errSmall, 15);
  assert.equal(predictor.getRenderPosition(me).x, 200);
  predictor.decayVisualOffset();
  assert.equal(predictor.getRenderPosition(me).x, 197); // 185 + 15 * 0.8

  // Large 80px pull/knockback -> snaps immediately (threshold = 40px)
  const errBig = predictor.reconcile(me, { ...me, x: 117 }, 11, FIXED_DT);
  assert.equal(errBig, 80);
  assert.equal(predictor.getRenderPosition(me).x, 117);

  // Room change clears pending queue and snaps cleanly
  predictor.applyLocalInput(me, { seq: 12, mx: 1, my: 0, aim: 0, fire: false, dash: false, interact: false }, FIXED_DT);
  assert.equal(predictor.getStats().pendingCount, 1);
  predictor.reconcile(me, { ...me, x: 360, y: 80 }, 11, FIXED_DT, { roomChanged: true });
  assert.equal(predictor.getStats().pendingCount, 0);
  assert.equal(predictor.getRenderPosition(me).x, 360);
});

test('netcode: remote entity interpolation, shortest-angle aim lerp, teleport snap & bullet extrapolation', () => {
  const interp = createInterpolator({ delayMs: 100, maxBuffer: 30 });

  const snapA = {
    t: 60, floor: 0, room: '0,0',
    players: [{ id: 'p2', x: 100, y: 100, aim: Math.PI - 0.1 }],
    enemies: [
      { id: 10, x: 200, y: 200, hp: 100 },
      { id: 11, x: 100, y: 100, hp: 500 }, // will teleport > 120px
    ],
    bullets: [{ id: 50, x: 300, y: 300, vx: 400, vy: 0 }],
    eBullets: [{ x: 400, y: 200, vx: 200, vy: 0 }],
  };
  const snapB = {
    t: 63, floor: 0, room: '0,0',
    players: [{ id: 'p2', x: 200, y: 150, aim: -Math.PI + 0.1 }],
    enemies: [
      { id: 10, x: 240, y: 220, hp: 80 },
      { id: 11, x: 450, y: 350, hp: 500 }, // teleported
    ],
    bullets: [{ id: 50, x: 320, y: 300, vx: 400, vy: 0 }],
    eBullets: [{ x: 410, y: 200, vx: 200, vy: 0 }],
  };

  interp.pushSnapshot(snapA, 1000);
  interp.pushSnapshot(snapB, 1050);

  // Sample at now = 1125 -> target = 1025 (k = 0.5 between 1000 and 1050)
  const mid = interp.sample(1125);
  assert.equal(mid.players[0].x, 150);
  assert.equal(mid.players[0].y, 125);
  // Shortest angle between (PI - 0.1) and (-PI + 0.1) passes through PI
  assert.ok(Math.abs(Math.abs(mid.players[0].aim) - Math.PI) < 1e-6);

  // Regular enemy interpolated smoothly
  assert.equal(mid.enemies[0].x, 220);
  assert.equal(mid.enemies[0].hp, 90);
  // Teleported boss snapped cleanly
  assert.equal(mid.enemies[1].x, 450);
  assert.equal(mid.enemies[1].y, 350);

  // Player bullet interpolated, enemy bullet extrapolated by 0.025s * 200 px/s = +5 px
  assert.equal(mid.bullets[0].x, 310);
  assert.equal(mid.eBullets[0].x, 405);

  // Room change resets buffer so old room positions are never lerped
  interp.pushSnapshot({ ...snapB, t: 66, room: '0,1' }, 1100);
  assert.equal(interp.getBufferLength(), 1);
  assert.ok(Math.abs(lerpAngle(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-6);
});
