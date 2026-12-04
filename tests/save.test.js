import test from 'node:test';
import assert from 'node:assert/strict';

import { FIXED_DT } from '../shared/constants.js';
import { createWorld, step, hashWorldState } from '../shared/sim.js';
import { getItemById } from '../shared/data.js';
import { addItem } from '../shared/entities.js';
import { SAVE_VERSION, serializeRunState, deserializeRunState } from '../shared/saveFormat.js';

test('save v2: serialize + deserialize roundtrip preserves exact hashWorldState including trapdoor & doors', () => {
  const world = createWorld({ charIdx: 0, runSeed: 202606, floorIdx: 2, autoPickup: false });
  const p = world.players[0];
  p.x += 90; // stay away from center trapdoor while stepping
  addItem(world, p, getItemById('sword'));
  world.smallKeys = 2;
  world.hasBigKey = true;
  const room = world.map[world.currentRoom];
  room.trapdoor = true;
  room.lootSpawned = true;

  for (let t = 1; t <= 20; t++) {
    step(world, { p1: { seq: t, mx: 1, my: 0, aim: 0, fire: false, dash: false, interact: false } }, FIXED_DT);
  }

  const hashBefore = hashWorldState(world);
  const saved = serializeRunState(world, 1700000000000);
  assert.equal(saved.v, SAVE_VERSION);
  assert.equal(saved.rooms[world.currentRoom].trapdoor, true);

  const restored = deserializeRunState(JSON.parse(JSON.stringify(saved)), world.runSeed, 1700000000000);
  assert.equal(restored.ok, true);
  assert.equal(restored.migrated, false);
  assert.equal(restored.world.map[world.currentRoom].trapdoor, true);
  assert.equal(restored.world.players[0].autoPickup, false);
  assert.equal(hashWorldState(restored.world), hashBefore);
});

test('save v2: migrates unversioned legacy v1 save and rejects future/corrupt saves cleanly', () => {
  const world = createWorld({ charIdx: 1, runSeed: 5555, floorIdx: 1 });
  const legacyV1 = serializeRunState(world, 1700000000000);
  delete legacyV1.v;
  delete legacyV1.rooms;

  const mig = deserializeRunState(legacyV1, 5555, 1700000000000);
  assert.equal(mig.ok, true);
  assert.equal(mig.migrated, true);
  assert.equal(mig.world.floorIdx, 1);

  const future = deserializeRunState({ ...legacyV1, v: SAVE_VERSION + 10 }, 5555);
  assert.equal(future.ok, false);

  const corrupt = deserializeRunState({ foo: 'bar' }, 5555);
  assert.equal(corrupt.ok, false);
});
