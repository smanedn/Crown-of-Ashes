import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  resetAssets,
  registerAtlasData,
  getSprite,
  getAnim,
  hasSprite,
  hasAnim,
  drawSprite,
  assetsState,
} from '../client/js/assets.js';
import { Animator } from '../client/js/animator.js';
import { CHARS, ET } from '../shared/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ATLAS_DIR = path.resolve(__dirname, '..', 'client', 'assets', 'atlases');

test('packed atlas manifest and core.json load cleanly and satisfy integrity rules', async () => {
  const manifest = JSON.parse(await fs.readFile(path.join(ATLAS_DIR, 'manifest.json'), 'utf8'));
  assert.equal(manifest.pixelRatio, 2);
  assert.deepEqual(manifest.virtualSize, { w: 360, h: 280 });
  assert.ok(manifest.atlases.length >= 1);

  resetAssets();
  for (const entry of manifest.atlases) {
    const doc = JSON.parse(await fs.readFile(path.join(ATLAS_DIR, entry.json), 'utf8'));
    const missing = registerAtlasData(entry.name, doc, { mockImage: entry.image });
    assert.deepEqual(missing, []);
  }

  assert.ok(assetsState.frameCount >= 460);
  assert.ok(assetsState.animCount >= 220);
  assert.equal(hasSprite('char_vex_idle_00'), true);
  assert.equal(hasAnim('char_vex_idle'), true);

  // Verify every single playable character in shared/data.js (39 entries / 40 sprites) has full animations + portrait
  for (const ch of CHARS) {
    const ids = ch.id === 'duo' ? ['eos', 'nox'] : [ch.id];
    for (const cid of ids) {
      for (const st of ['idle', 'walk', 'dash', 'hurt']) {
        assert.equal(hasAnim(`char_${cid}_${st}`), true, `Missing anim char_${cid}_${st}`);
      }
      assert.equal(hasSprite(`char_${cid}_portrait_00`), true, `Missing portrait char_${cid}_portrait_00`);
    }
  }

  // Verify every single enemy family in shared/data.js (ET) + mini + elite crown
  for (const fam of [...Object.keys(ET), 'mini']) {
    for (const st of ['idle', 'telegraph', 'hurt', 'death']) {
      assert.equal(hasAnim(`enemy_${fam}_${st}`), true, `Missing enemy anim enemy_${fam}_${st}`);
    }
  }
  assert.equal(hasAnim('enemy_elite_crown'), true, 'Missing enemy_elite_crown anim');

  // Verify all projectile & combat FX animations exist
  for (const fx of [
    'proj_player', 'proj_pierce', 'proj_explode', 'proj_freeze', 'proj_poison',
    'proj_burn', 'proj_homing', 'proj_bounce', 'proj_split', 'proj_enemy', 'proj_boss',
    'fx_muzzle', 'fx_hit', 'fx_explode', 'fx_dash', 'fx_barrier',
  ]) {
    assert.equal(hasAnim(fx), true, `Missing FX anim ${fx}`);
  }

  const vex = getSprite('char_vex_idle_00');
  assert.equal(vex.w, 24);
  assert.equal(vex.h, 24);
  assert.deepEqual(vex.pivot, [12, 20]);

  // Loud error on missing key
  assert.throws(() => getSprite('does_not_exist_99'), /Missing sprite key/);
  assert.throws(() => getAnim('missing_anim'), /Missing animation key/);
});

test('drawSprite snaps coordinates to pixel grid, respects pivots, flipX and 90-deg rotation', async () => {
  resetAssets();
  // Load characters atlas for char_vex_idle_00 draw test
  const doc = JSON.parse(await fs.readFile(path.join(ATLAS_DIR, 'characters.json'), 'utf8'));
  registerAtlasData('characters', doc, { mockImage: 'characters.png' });

  const calls = [];
  const mockCtx = {
    imageSmoothingEnabled: true,
    globalAlpha: 1,
    save() { calls.push(['save']); },
    restore() { calls.push(['restore']); },
    translate(x, y) { calls.push(['translate', x, y]); },
    rotate(rad) { calls.push(['rotate', rad]); },
    scale(x, y) { calls.push(['scale', x, y]); },
    drawImage(...args) { calls.push(['drawImage', ...args]); },
  };

  // Non-integer position should snap cleanly to integer art-pixel grid (multiples of scale=2)
  drawSprite(mockCtx, 'char_vex_idle_00', 100.7, 200.3, { scale: 2 });
  assert.equal(mockCtx.imageSmoothingEnabled, false);
  const drawCall = calls.find(c => c[0] === 'drawImage');
  assert.ok(drawCall);
  // x=100.7 snaps to 100; pivot.x=12*2=24 -> dx=76; y=200.3 snaps to 200; pivot.y=20*2=40 -> dy=160
  assert.equal(drawCall[6], 76);
  assert.equal(drawCall[7], 160);
  assert.equal(drawCall[8], 48);
  assert.equal(drawCall[9], 48);

  // Flipped + 90-degree rotation
  calls.length = 0;
  drawSprite(mockCtx, 'char_vex_idle_00', 100, 200, { scale: 3, flipX: true, rotation90: 1 });
  assert.ok(calls.some(c => c[0] === 'scale' && c[1] === -1 && c[2] === 1));
  assert.ok(calls.some(c => c[0] === 'rotate' && Math.abs(c[1] - Math.PI / 2) < 1e-6));
});

test('Animator supports looping, one-shot transitions, frame events, and globalSlowMo', () => {
  const anims = {
    idle: { frames: ['f0', 'f1'], fps: 4, loop: true, pivot: [12, 20], events: [] },
    attack: {
      frames: ['a0', 'a1', 'a2'],
      fps: 10,
      loop: false,
      pivot: [12, 20],
      events: [{ frame: 2, name: 'fire' }],
    },
  };
  const fired = [];
  const anim = new Animator('idle', {
    animLookup: (n) => anims[n],
    onEvent: (ev, state, frame) => fired.push({ ev, state, frame }),
  });

  assert.equal(anim.getFrameKey(), 'f0');
  anim.update(0.25); // 1 frame at 4fps
  assert.equal(anim.getFrameKey(), 'f1');
  anim.update(0.25); // wraps back to f0
  assert.equal(anim.getFrameKey(), 'f0');

  // One-shot animation with frame event + nextState fallback
  let completed = null;
  anim.playOnce('attack', 'idle', (s) => { completed = s; });
  assert.equal(anim.getFrameKey(), 'a0');
  anim.update(0.1);
  assert.equal(anim.getFrameKey(), 'a1');
  assert.equal(fired.length, 0);
  anim.update(0.1);
  assert.equal(anim.getFrameKey(), 'a2');
  assert.deepEqual(fired, [{ ev: 'fire', state: 'attack', frame: 2 }]);

  // Finish one-shot -> triggers onComplete and transitions back to idle
  anim.update(0.1);
  assert.equal(completed, 'attack');
  assert.equal(anim.state, 'idle');
  assert.equal(anim.getFrameKey(), 'f0');

  // Global slow-motion multiplier
  Animator.globalSlowMo = 0.5;
  anim.update(0.25); // effective 0.125s < 0.25s frame duration
  assert.equal(anim.getFrameKey(), 'f0');
  anim.update(0.25); // now 0.25s total -> advances to f1
  assert.equal(anim.getFrameKey(), 'f1');
  Animator.globalSlowMo = 1.0;
});
