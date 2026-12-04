import { FIXED_DT, DIR } from '../shared/constants.js';
import { makeRng, floorSeed, makeSubsystemRngs } from '../shared/rng.js';
import { CHARS, getItemById } from '../shared/data.js';
import { genMap, bfsPath, enterRoom } from '../shared/map.js';
import { addItem } from '../shared/entities.js';
import { createWorld, step, movePlayer, hashWorldState, getWorldRngState } from '../shared/sim.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg || 'assertEqual failed'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// Updated in Phase 6 (v2.1.0) after deliberate simulation bug fixes:
// - genMap() guarantees unlocked-side keyroom/bigkeyroom placement (0/8000 unsolvable)
// - sim.js enforces locked & biglock doors; stack:false deduplicated; challenge rooms spawn enemies
export const GOLDEN_1000_TICK_HASH = '5be20428d7ce4758';

function runScriptedSimulation(seed, charIdx, ticks = 1000) {
  const world = createWorld({ charIdx, runSeed: seed });

  // Move into a neighbor room on tick 10 so enemies spawn and combat runs
  const startDoors = world.map['0,0'].doors;
  let firstDir = startDoors.findIndex(Boolean);
  if (firstDir < 0) firstDir = 0;

  for (let t = 0; t < ticks; t++) {
    const mx = t < 60
      ? DIR[firstDir].dx
      : (t % 120 < 40 ? 1 : t % 120 < 80 ? -1 : 0);
    const my = t < 60
      ? DIR[firstDir].dy
      : (t % 90 < 45 ? 1 : -1);
    const input = {
      seq: t + 1,
      mx,
      my,
      aim: ((t * 0.13) % (Math.PI * 2)) - Math.PI,
      fire: t % 3 !== 0,
      dash: t % 95 === 15,
      interact: t % 100 === 50,
    };
    step(world, { p1: input }, FIXED_DT);
  }

  return { world, hash: hashWorldState(world) };
}

export const TESTS = [
  {
    name: 'rng: mulberry32 determinism & state roundtrip',
    fn() {
      const a = makeRng(123456789);
      const b = makeRng(123456789);
      for (let i = 0; i < 100; i++) {
        assertEqual(a.next(), b.next(), `mismatch at step ${i}`);
      }
      const saved = a.getState();
      const seq1 = [a.next(), a.int(1, 100), a.pick(['x', 'y', 'z']), a.chance(0.5)];
      a.setState(saved);
      const seq2 = [a.next(), a.int(1, 100), a.pick(['x', 'y', 'z']), a.chance(0.5)];
      assertEqual(JSON.stringify(seq1), JSON.stringify(seq2), 'getState/setState must reproduce exact sequence');

      assertEqual(floorSeed(42, 0), floorSeed(42, 0), 'floorSeed must be deterministic');
      assert(floorSeed(42, 0) !== floorSeed(42, 1), 'floorSeed must differ across floors');
      assert(floorSeed(42, 0) !== floorSeed(43, 0), 'floorSeed must differ across runSeeds');
    },
  },
  {
    name: 'rng: subsystem RNG isolation',
    fn() {
      const r1 = makeSubsystemRngs(999, 0);
      const r2 = makeSubsystemRngs(999, 0);
      // Consume 50 rolls from combat in r1; loot & map must remain unaffected
      for (let i = 0; i < 50; i++) r1.combat.next();
      assertEqual(r1.loot.next(), r2.loot.next(), 'loot RNG must be isolated from combat RNG');
      assertEqual(r1.map.next(), r2.map.next(), 'map RNG must be isolated from combat RNG');
    },
  },
  {
    name: 'map: identical seed produces identical connected dungeon',
    fn() {
      for (const fi of [0, 5, 15]) {
        const s = floorSeed(0xC0A5EED, fi);
        const m1 = genMap(fi, makeRng(s));
        const m2 = genMap(fi, makeRng(s));
        assertEqual(JSON.stringify(m1), JSON.stringify(m2), `floor ${fi} maps must match`);

        const bossKey = Object.keys(m1).find(k => m1[k].type === 'boss');
        assert(bossKey, `floor ${fi} must have a boss room`);
        const path = bfsPath(m1, '0,0', bossKey);
        assert(path && path.length >= 2, `floor ${fi} boss room must be reachable from 0,0`);
      }

      const d1 = genMap(0, makeRng(floorSeed(111, 0)));
      const d2 = genMap(0, makeRng(floorSeed(222, 0)));
      assert(JSON.stringify(d1) !== JSON.stringify(d2), 'different seeds should produce different maps');
    },
  },
  {
    name: 'sim: 1000-tick determinism regression (solo + combat)',
    fn() {
      const r1 = runScriptedSimulation(0xC0A5EED, 0, 1000);
      const r2 = runScriptedSimulation(0xC0A5EED, 0, 1000);
      assertEqual(r1.hash, r2.hash, '1000-tick simulation hash must be identical across runs');
      assertEqual(r1.hash, GOLDEN_1000_TICK_HASH, '1000-tick simulation hash must match saved golden baseline');
      assertEqual(
        JSON.stringify(getWorldRngState(r1.world)),
        JSON.stringify(getWorldRngState(r2.world)),
        'RNG states must match after 1000 ticks'
      );
      return { hash: r1.hash, tick: r1.world.tick, room: r1.world.currentRoom, status: r1.world.status };
    },
  },
  {
    name: 'sim: scheduled bullets (Lyra orbit & Prism split) work deterministically without setTimeout',
    fn() {
      const lyraIdx = CHARS.findIndex(c => c.id === 'lyra');
      const w1 = createWorld({ charIdx: lyraIdx, runSeed: 777 });
      const w2 = createWorld({ charIdx: lyraIdx, runSeed: 777 });
      const prism = getItemById('prism');
      addItem(w1, w1.players[0], prism);
      addItem(w2, w2.players[0], prism);

      for (let t = 0; t < 30; t++) {
        const inp = { p1: { seq: t + 1, mx: 0, my: 0, aim: 0, fire: t === 0, dash: false, interact: false } };
        step(w1, inp, FIXED_DT);
        step(w2, inp, FIXED_DT);
      }
      assertEqual(hashWorldState(w1), hashWorldState(w2), 'delayed bullets must be deterministic');
      assert(w1.bullets.length >= 3, `expected >= 3 bullets after delayed spawns, got ${w1.bullets.length}`);
      assertEqual(w1.scheduledBullets.length, 0, 'all scheduled bullets should have flushed by tick 30');
    },
  },
  {
    name: 'sim: doom item counts down via dt instead of Date.now()',
    fn() {
      const world = createWorld({ charIdx: 0, runSeed: 55 });
      const doom = getItemById('doom');
      addItem(world, world.players[0], doom);
      assertEqual(world.players[0].fx.doomed, 180, 'doom should initialize to 180 simulated seconds');

      // Advance 179 seconds: player should still be alive
      for (let t = 0; t < 179 * 60; t++) {
        step(world, {}, FIXED_DT);
      }
      assert(world.players[0].hp > 0, 'player should still be alive before 180s');
      assert(world.players[0].fx.doomed > 0 && world.players[0].fx.doomed < 2, 'doom timer should be near 1s remaining');

      // Advance 2 more seconds: player should die deterministically
      for (let t = 0; t < 120; t++) {
        step(world, {}, FIXED_DT);
      }
      assertEqual(world.players[0].hp, 0, 'player should die once doom timer expires');
      assertEqual(world.status, 'gameover', 'world should transition to gameover');
    },
  },
  {
    name: 'sim: bosses (machine & mechboss) run deterministically via world.time',
    fn() {
      // Floor 6 = machine, Floor 17 = mechboss
      for (const fi of [6, 17]) {
        const w1 = createWorld({ charIdx: 0, runSeed: 31415, floorIdx: fi });
        const w2 = createWorld({ charIdx: 0, runSeed: 31415, floorIdx: fi });
        const bossKey = Object.keys(w1.map).find(k => w1.map[k].type === 'boss');
        enterRoom(w1, bossKey, -1);
        enterRoom(w2, bossKey, -1);

        for (let t = 0; t < 240; t++) {
          const inp = { p1: { seq: t + 1, mx: 0, my: 0, aim: -Math.PI / 2, fire: true, dash: false, interact: false } };
          step(w1, inp, FIXED_DT);
          step(w2, inp, FIXED_DT);
        }
        assertEqual(hashWorldState(w1), hashWorldState(w2), `boss on floor ${fi} must be deterministic`);
      }
    },
  },
  {
    name: 'sim: movePlayer matches step() movement for prediction',
    fn() {
      const world = createWorld({ charIdx: 0, runSeed: 42 });
      const predicted = structuredClone(world.players[0]);
      const input = { seq: 1, mx: 1, my: -1, aim: 0.5, fire: false, dash: false, interact: false };
      for (let t = 0; t < 20; t++) {
        movePlayer(predicted, input, FIXED_DT);
        step(world, { p1: input }, FIXED_DT);
      }
      assertEqual(predicted.x, world.players[0].x, 'predicted X must match authoritative X');
      assertEqual(predicted.y, world.players[0].y, 'predicted Y must match authoritative Y');
    },
  },
];

export function runAllSuiteTests() {
  const results = [];
  for (const t of TESTS) {
    try {
      const meta = t.fn();
      results.push({ name: t.name, ok: true, meta });
    } catch (err) {
      results.push({ name: t.name, ok: false, error: err.message });
    }
  }
  return results;
}
