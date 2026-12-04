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
import { drawPixText, measurePixText, setCanvasPixelFont } from '../client/js/pixfont.js';
import { CHARS, ET, BDEFS, ITEMS } from '../shared/data.js';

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

  assert.ok(assetsState.frameCount >= 880);
  assert.ok(assetsState.animCount >= 410);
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

  // Verify every single boss in shared/data.js (26 BDEFS) has idle, telegraph, HUD icon + boss_death
  for (const bid of Object.keys(BDEFS)) {
    assert.equal(hasAnim(`boss_${bid}_idle`), true, `Missing boss anim boss_${bid}_idle`);
    assert.equal(hasAnim(`boss_${bid}_telegraph`), true, `Missing boss anim boss_${bid}_telegraph`);
    assert.equal(hasSprite(`boss_${bid}_icon_00`), true, `Missing boss icon boss_${bid}_icon_00`);
  }
  assert.equal(hasAnim('boss_death'), true, 'Missing boss_death anim');

  // Verify all 12 biome tilesets + shared doors, trapdoor & torches exist
  for (const b of [
    'caverna', 'cripta', 'inferno', 'abisso', 'santuario', 'caos',
    'macchina', 'sangue', 'oblio', 'giungla', 'deserto', 'ghiacciaio',
  ]) {
    for (const part of ['floor_0', 'floor_1', 'floor_2', 'floor_3', 'wall_top', 'wall_side', 'wall_corner', 'prop_a', 'prop_b']) {
      assert.equal(hasSprite(`tile_${b}_${part}`), true, `Missing tile tile_${b}_${part}`);
    }
  }
  for (const d of ['open', 'sealed', 'boss', 'treasure', 'shop', 'curse']) {
    assert.equal(hasSprite(`tile_common_door_${d}`), true, `Missing door tile_common_door_${d}`);
  }
  assert.equal(hasAnim('tile_common_trapdoor'), true, 'Missing trapdoor anim');
  for (const tk of ['ember', 'frost', 'void', 'moss']) {
    assert.equal(hasAnim(`tile_common_torch_${tk}`), true, `Missing torch anim tile_common_torch_${tk}`);
  }

  // Verify every single item in shared/data.js (67 ITEMS) + keys + pedestal + UI frames/icons/logo
  for (const it of ITEMS) {
    assert.equal(hasSprite(`item_${it.id}_00`), true, `Missing item icon item_${it.id}_00`);
  }
  for (const extra of [
    'item_smallkey_00', 'item_bigkey_00', 'item_pedestal_00',
    'ui_frame_common_00', 'ui_frame_rare_00', 'ui_frame_legendary_00', 'ui_frame_cursed_00',
    'heart_full_00', 'heart_half_00', 'heart_empty_00', 'coin_00',
    'ui_dash_ready_00', 'ui_dash_cd_00', 'ui_sound_on_00', 'ui_sound_off_00',
    'ui_skull_00', 'ui_trophy_00', 'logo_00',
  ]) {
    assert.equal(hasSprite(extra), true, `Missing item/UI sprite ${extra}`);
  }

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

test('pixfont renders integer pixel rectangles and intercepts canvas fillText cleanly', () => {
  const rects = [];
  const nativeCalls = [];
  const mockCtx = {
    font: 'bold 14px monospace',
    fillStyle: '#f2c649',
    textAlign: 'center',
    shadowBlur: 0,
    fillRect(x, y, w, h) { rects.push([x, y, w, h]); },
    fillText(t, x, y) { nativeCalls.push([t, x, y]); },
    measureText(t) { return { width: t.length * 8 }; },
  };

  assert.equal(measurePixText('AB', 2), 22);
  drawPixText(mockCtx, 'HP 100', 10, 10, { scale: 2, color: '#fff' });
  assert.ok(rects.length > 20);
  assert.ok(rects.every(([x, y, w, h]) => Number.isInteger(x) && Number.isInteger(y) && w === 2 && h === 2));

  // Interceptor enabled -> fillText renders bitmap rects, zero native calls!
  rects.length = 0;
  setCanvasPixelFont(mockCtx, true);
  mockCtx.fillText('CROWN', 100, 50);
  assert.equal(nativeCalls.length, 0);
  assert.ok(rects.length > 30);
  assert.equal(mockCtx.measureText('AB').width, 22);

  // Interceptor disabled (F2 legacy toggle) -> restores native fillText
  setCanvasPixelFont(mockCtx, false);
  mockCtx.fillText('LEGACY', 10, 20);
  assert.equal(nativeCalls.length, 1);
});
