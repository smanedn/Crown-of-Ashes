import test from 'node:test';
import assert from 'node:assert/strict';

import { FIXED_DT, W, H } from '../shared/constants.js';
import { getItemById } from '../shared/data.js';
import { createWorld, step, hashWorldState } from '../shared/sim.js';
import { Room } from '../server/room.js';
import { pickInfoTarget, layoutInfoCard, INFO_RADIUS } from '../client/js/itemInfo.js';

function makeMockWorldWithItems(items = [], shopItems = null) {
  const world = createWorld({ charIdx: 0, runSeed: 1234 });
  const room = world.map[world.currentRoom];
  room.items = items;
  if (shopItems) {
    room.type = 'shop';
    room.shopItems = shopItems;
  }
  return world;
}

test('itemInfo: pickInfoTarget respects Off / Nearby / Hold modes and pickup radius', () => {
  const sword = getItemById('sword');
  const heart = getItemById('heart');
  const world = makeMockWorldWithItems([
    { x: 420, y: 280, r: 14, def: sword }, // 60px from center (360, 280)
    { x: 455, y: 280, r: 14, def: heart }, // 95px from center
  ]);
  const p = world.players[0];
  p.x = 360;
  p.y = 280;

  // Off mode
  assert.equal(pickInfoTarget(world, p, { itemInfoMode: 'off', pickupMode: 'auto' }, true), null);

  // Hold mode without holding key
  assert.equal(pickInfoTarget(world, p, { itemInfoMode: 'hold', pickupMode: 'auto' }, false), null);
  const held = pickInfoTarget(world, p, { itemInfoMode: 'hold', pickupMode: 'auto' }, true);
  assert.equal(held?.def.id, 'sword');

  // Nearby mode picks closest item within INFO_RADIUS
  const near = pickInfoTarget(world, p, { itemInfoMode: 'nearby', pickupMode: 'auto' });
  assert.equal(near?.def.id, 'sword');
  assert.equal(near?.kind, 'floor');

  // Outside INFO_RADIUS returns null
  p.x = 100;
  assert.equal(pickInfoTarget(world, p, { itemInfoMode: 'nearby', pickupMode: 'auto' }), null);

  // Inside contact pickup radius: hidden in auto mode, shown in press_e mode
  p.x = 420;
  p.y = 280;
  const inAuto = pickInfoTarget(world, p, { itemInfoMode: 'nearby', pickupMode: 'auto' });
  assert.equal(inAuto?.def.id, 'heart'); // sword excluded since inside contact radius
  const inPressE = pickInfoTarget(world, p, { itemInfoMode: 'nearby', pickupMode: 'press_e' });
  assert.equal(inPressE?.def.id, 'sword'); // sword shown at 0px in Press E mode
});

test('itemInfo: pickInfoTarget handles shop items and ignores sold pedestals', () => {
  const crown = getItemById('crown');
  const boot = getItemById('boot');
  const world = makeMockWorldWithItems([], [
    { x: 380, y: 280, price: 70, sold: true, def: crown },
    { x: 420, y: 280, price: 14, sold: false, def: boot },
  ]);
  const p = world.players[0];
  p.x = 360;
  p.y = 280;

  const target = pickInfoTarget(world, p, { itemInfoMode: 'nearby', pickupMode: 'auto' });
  assert.equal(target?.kind, 'shop');
  assert.equal(target?.def.id, 'boot');
  assert.equal(target?.price, 14);
});

test('itemInfo: layoutInfoCard stays on screen and avoids player and enemy bullets', () => {
  const cursed = getItemById('curse');
  const vp = { w: W, h: H, topMargin: 28, bottomMargin: 26 };

  // Test all 4 extreme screen corners
  const corners = [
    { x: 20, y: 40 },
    { x: W - 20, y: 40 },
    { x: 20, y: H - 40 },
    { x: W - 20, y: H - 40 },
  ];
  for (const pos of corners) {
    const box = layoutInfoCard({ kind: 'floor', def: cursed, x: pos.x, y: pos.y, r: 14 }, vp);
    assert.ok(box.x >= 8, `x=${box.x} clipped left`);
    assert.ok(box.y >= vp.topMargin, `y=${box.y} clipped top`);
    assert.ok(box.x + box.w <= W - 8, `right edge clipped`);
    assert.ok(box.y + box.h <= H - vp.bottomMargin, `bottom edge clipped`);
  }

  // Player sitting directly above item should force card away from 'above'
  const target = { kind: 'floor', def: cursed, x: 360, y: 300, r: 14 };
  const boxAvoidPlayer = layoutInfoCard(target, vp, {
    player: { x: 360, y: 210, r: 12 },
  });
  assert.notEqual(boxAvoidPlayer.anchor, 'above');

  // Bullets directly above and below item should steer card to left/right
  const boxAvoidBullets = layoutInfoCard(target, vp, {
    eBullets: [
      { x: 360, y: 220, vx: 0, vy: 40, r: 6 },
      { x: 360, y: 370, vx: 0, vy: -40, r: 6 },
    ],
  });
  assert.ok(boxAvoidBullets.anchor === 'left' || boxAvoidBullets.anchor === 'right', `Expected side anchor, got ${boxAvoidBullets.anchor}`);
});

test('sim: autoPickup=false requires input.interact, magnet pulls without picking up, deterministic hash', () => {
  function runScenario() {
    const world = createWorld({ charIdx: 0, runSeed: 424242, autoPickup: false });
    const room = world.map[world.currentRoom];
    const p = world.players[0];
    p.fx.magnet = true;
    const sword = getItemById('sword');
    const heart = getItemById('heart');
    room.items.push({ x: p.x + 60, y: p.y, r: 14, def: sword });
    room.items.push({ x: p.x + 85, y: p.y, r: 14, def: heart });

    // Step 45 ticks without pressing interact: magnet pulls items right up to player, but NO pickup!
    for (let t = 1; t <= 45; t++) {
      step(world, { p1: { seq: t, mx: 0, my: 0, aim: 0, fire: false, dash: false, interact: false } }, FIXED_DT);
    }
    assert.equal(p.inv.length, 0, 'Items must not auto-pickup in Press E mode even with magnet');
    assert.equal(room.items.length, 2);
    assert.ok(Math.abs(room.items[0].x - p.x) < 20, 'Magnet should still pull items toward player');

    // Press interact once -> picks up ONLY the single nearest item (sword)
    const evs = step(world, { p1: { seq: 46, mx: 0, my: 0, aim: 0, fire: false, dash: false, interact: true } }, FIXED_DT);
    assert.equal(p.inv.length, 1);
    assert.equal(p.inv[0].id, 'sword');
    assert.equal(room.items.length, 1);
    assert.ok(evs.some(e => e.type === 'itemPickedUp' && e.itemId === 'sword'));

    return hashWorldState(world);
  }

  const h1 = runScenario();
  const h2 = runScenario();
  assert.equal(h1, h2, 'Press E pickup sequence must be 100% deterministic');
});

test('server room: validates optional autoPickup boolean and preserves legacy client default=true', () => {
  const room = new Room('ABCD');
  const mkConn = (id, name) => ({ playerId: id, name, ws: { readyState: 1, send() {} } });

  room.addPlayer(mkConn('p1', 'Alice'));
  room.addPlayer(mkConn('p2', 'Bob'));
  room.addPlayer(mkConn('p3', 'Legacy'));

  // p1 sends valid false
  room.setPlayerReady('p1', { charIdx: 0, ready: true, autoPickup: false });
  // p2 sends bogus non-boolean -> ignored, stays true
  room.setPlayerReady('p2', { charIdx: 1, ready: true, autoPickup: 'no' });
  // p3 omits field (legacy client) -> stays true
  room.setPlayerReady('p3', { charIdx: 2, ready: true });

  const started = room.startMatch('p1', 9999, { autoStartLoop: false });
  assert.equal(started.ok, true);

  const wp1 = room.world.players.find(p => p.id === 'p1');
  const wp2 = room.world.players.find(p => p.id === 'p2');
  const wp3 = room.world.players.find(p => p.id === 'p3');
  assert.equal(wp1.autoPickup, false);
  assert.equal(wp2.autoPickup, true);
  assert.equal(wp3.autoPickup, true);

  const snap = room.buildSnapshot();
  assert.equal(snap.players.find(p => p.id === 'p1').autoPickup, false);
  assert.equal(snap.players.find(p => p.id === 'p2').autoPickup, true);
  room.destroy();
});
