import { W, H, WALL, DP } from '../../shared/constants.js';
import { ctx, ui, client } from '../state.js';
import { isAssetsReady, hasAnim, hasSprite, getAnim, drawSprite } from '../assets.js';
import { Animator } from '../animator.js';
import { spawnFxSprite } from '../utils.js';
import { getSetting } from '../settings.js';

const BIOME_BY_FLOOR = {
  'Caverna': 'caverna', 'Miniere': 'caverna', 'Rovine': 'caverna',
  'Cripta': 'cripta', 'Prigione': 'cripta', 'Cimitero': 'cripta', 'Tomba dei Re': 'cripta',
  'Inferno': 'inferno', 'Vulcano': 'inferno', 'Forgia': 'inferno', 'Nucleo': 'inferno',
  'Abisso': 'abisso', 'Astrale': 'abisso', 'Nexus': 'abisso', 'Eterno': 'abisso',
  'Santuario': 'santuario', 'Cattedrale': 'santuario', 'Trono': 'santuario', 'Cielo': 'santuario',
  'Caos': 'caos', 'Sogno': 'caos', 'Nido': 'caos',
  'Macchina': 'macchina', 'Fabbrica': 'macchina', 'Città': 'macchina', 'Laboratorio': 'macchina',
  'Sangue': 'sangue', 'Incubo': 'sangue', 'Arena': 'sangue',
  'Oblio': 'oblio', 'Limbo': 'oblio', 'Specchio': 'oblio', 'Torre': 'oblio',
  'Giungla': 'giungla', 'Palude': 'giungla', 'Giardino': 'giungla',
  'Deserto': 'deserto',
  'Ghiacciaio': 'ghiacciaio', 'Oasi': 'ghiacciaio', 'Abisso Marino': 'ghiacciaio',
};

const BIOME_LIGHT = {
  caverna:    { torch: 'ember', glow: 'rgba(245, 126, 39, 0.16)' },
  cripta:     { torch: 'frost', glow: 'rgba(69, 196, 224, 0.14)' },
  inferno:    { torch: 'ember', glow: 'rgba(217, 67, 38, 0.18)' },
  abisso:     { torch: 'void',  glow: 'rgba(173, 82, 217, 0.16)' },
  santuario:  { torch: 'ember', glow: 'rgba(242, 198, 73, 0.14)' },
  caos:       { torch: 'void',  glow: 'rgba(173, 82, 217, 0.16)' },
  macchina:   { torch: 'frost', glow: 'rgba(69, 196, 224, 0.15)' },
  sangue:     { torch: 'ember', glow: 'rgba(156, 34, 34, 0.16)' },
  oblio:      { torch: 'void',  glow: 'rgba(158, 184, 212, 0.12)' },
  giungla:    { torch: 'moss',  glow: 'rgba(82, 176, 67, 0.15)' },
  deserto:    { torch: 'ember', glow: 'rgba(242, 198, 73, 0.15)' },
  ghiacciaio: { torch: 'frost', glow: 'rgba(158, 245, 255, 0.15)' },
};

const BIOME_AMBIENT = {
  caverna:    { c1: '#988fa3', c2: '#b58355', vx: 6,  vy: -10, a: 0.26 },
  cripta:     { c1: '#627d9e', c2: '#9ef5ff', vx: 4,  vy: -8,  a: 0.24 },
  inferno:    { c1: '#f57e27', c2: '#d94326', vx: 8,  vy: -24, a: 0.36 },
  abisso:     { c1: '#ad52d9', c2: '#627d9e', vx: -5, vy: -9,  a: 0.28 },
  santuario:  { c1: '#f2c649', c2: '#fff5cc', vx: 3,  vy: 10,  a: 0.28 },
  caos:       { c1: '#ad52d9', c2: '#e694ff', vx: 10, vy: -12, a: 0.30 },
  macchina:   { c1: '#45c4e0', c2: '#9eb8d4', vx: 12, vy: -6,  a: 0.26 },
  sangue:     { c1: '#9c2222', c2: '#f57e27', vx: 6,  vy: -18, a: 0.32 },
  oblio:      { c1: '#988fa3', c2: '#d6ced9', vx: -4, vy: 8,   a: 0.24 },
  giungla:    { c1: '#9ef266', c2: '#52b043', vx: 5,  vy: -11, a: 0.30 },
  deserto:    { c1: '#b58355', c2: '#f2c649', vx: 18, vy: -4,  a: 0.26 },
  ghiacciaio: { c1: '#9ef5ff', c2: '#45c4e0', vx: -6, vy: 12,  a: 0.30 },
};

// Fixed pre-allocated ambient biome mote pool (zero per-frame allocations)
const _ambientMotes = [];
for (let i = 0; i < 28; i++) {
  _ambientMotes.push({
    x: WALL + 16 + ((i * 97) % (W - WALL * 2 - 32)),
    y: WALL + 16 + ((i * 131) % (H - WALL * 2 - 32)),
    phase: i * 1.7,
    alt: i % 2 === 0,
  });
}

function drawAmbientBiomeMotes(biomeId, nowSec, al) {
  if (getSetting('reduceMotion')) return;
  const cfg = BIOME_AMBIENT[biomeId] || BIOME_AMBIENT.caverna;
  const pMode = getSetting('particles');
  const maxMotes = pMode === 'low' ? 10 : _ambientMotes.length;
  const count = client.fx.frameMs > 18 ? Math.min(12, maxMotes) : maxMotes;
  const innerW = W - WALL * 2 - 16;
  const innerH = H - WALL * 2 - 16;
  ctx.save();
  ctx.globalAlpha = cfg.a * al;
  for (let i = 0; i < count; i++) {
    const m = _ambientMotes[i];
    const px = WALL + 8 + ((((m.x - WALL - 8) + nowSec * cfg.vx + Math.sin(nowSec * 1.3 + m.phase) * 10) % innerW) + innerW) % innerW;
    const py = WALL + 8 + ((((m.y - WALL - 8) + nowSec * cfg.vy) % innerH) + innerH) % innerH;
    // Snap cleanly to 2px art-pixel grid
    const sx = Math.round(px / 2) * 2;
    const sy = Math.round(py / 2) * 2;
    ctx.fillStyle = m.alt ? cfg.c1 : cfg.c2;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();
}

let _roomCacheCanvas = null;
let _roomCacheCtx = null;
let _roomCacheKey = null;

function getBiomeId(floorDef) {
  const b = BIOME_BY_FLOOR[floorDef?.name] || 'caverna';
  return hasSprite(`tile_${b}_floor_0`) ? b : 'caverna';
}

function getPreRenderedRoom(world, room, biomeId) {
  const key = `${world.floorIdx}:${world.currentRoom}:${biomeId}`;
  if (_roomCacheCanvas && _roomCacheKey === key) return _roomCacheCanvas;
  if (typeof document === 'undefined') return null;

  if (!_roomCacheCanvas) {
    _roomCacheCanvas = document.createElement('canvas');
    _roomCacheCanvas.width = W;
    _roomCacheCanvas.height = H;
    _roomCacheCtx = _roomCacheCanvas.getContext('2d');
  }
  const rctx = _roomCacheCtx;
  rctx.imageSmoothingEnabled = false;
  rctx.fillStyle = '#0b0910';
  rctx.fillRect(0, 0, W, H);

  const gx = room.gx || 0;
  const gy = room.gy || 0;

  // 1. Tiled 32x32 floor grid covering interior playable floor
  for (let y = WALL - 12; y < H - WALL + 12; y += 32) {
    for (let x = WALL - 12; x < W - WALL + 12; x += 32) {
      const tx = Math.floor(x / 32);
      const ty = Math.floor(y / 32);
      const h = Math.abs((tx * 73856093) ^ (ty * 19349663) ^ ((gx + 17) * 83492791) ^ ((gy + 31) * 2654435761)) % 4;
      const fKey = `tile_${biomeId}_floor_${h}`;
      if (hasSprite(fKey)) drawSprite(rctx, fKey, x, y, { scale: 2, pivot: [0, 0] });
    }
  }

  // 2. Crisp perimeter masonry walls aligned to WALL=44
  const wtKey = `tile_${biomeId}_wall_top`;
  const wsKey = `tile_${biomeId}_wall_side`;
  const wcKey = `tile_${biomeId}_wall_corner`;
  if (hasSprite(wtKey)) {
    for (let x = 12; x < W - 12; x += 32) {
      drawSprite(rctx, wtKey, x, 12, { scale: 2, pivot: [0, 0] });
      drawSprite(rctx, wtKey, x, H - WALL, { scale: 2, pivot: [0, 0] });
    }
  }
  if (hasSprite(wsKey)) {
    for (let y = 12; y < H - 12; y += 32) {
      drawSprite(rctx, wsKey, 12, y, { scale: 2, pivot: [0, 0] });
      drawSprite(rctx, wsKey, W - WALL, y, { scale: 2, pivot: [0, 0] });
    }
  }
  if (hasSprite(wcKey)) {
    drawSprite(rctx, wcKey, 12, 12, { scale: 2, pivot: [0, 0] });
    drawSprite(rctx, wcKey, W - WALL, 12, { scale: 2, pivot: [0, 0] });
    drawSprite(rctx, wcKey, 12, H - WALL, { scale: 2, pivot: [0, 0] });
    drawSprite(rctx, wcKey, W - WALL, H - WALL, { scale: 2, pivot: [0, 0] });
  }

  // Subtle inner wall drop-shadow along floor border for 2.5D depth
  rctx.fillStyle = 'rgba(11, 9, 16, 0.42)';
  rctx.fillRect(WALL, WALL, W - WALL * 2, 8);
  rctx.fillRect(WALL, WALL, 6, H - WALL * 2);

  // 3. Non-blocking decorative biome props tucked safely in outer room corners
  const paKey = `tile_${biomeId}_prop_a`;
  const pbKey = `tile_${biomeId}_prop_b`;
  const propSeed = Math.abs((gx * 31 + gy * 17 + world.floorIdx * 13) % 4);
  if (hasSprite(paKey) && propSeed !== 0) {
    drawSprite(rctx, paKey, 108, H - WALL - 4, { scale: 2 });
  }
  if (hasSprite(pbKey) && propSeed !== 1) {
    drawSprite(rctx, pbKey, W - 108, H - WALL - 4, { scale: 2 });
  }
  if (hasSprite(paKey) && propSeed === 2) {
    drawSprite(rctx, paKey, W - 108, WALL + 30, { scale: 2 });
  }

  _roomCacheKey = key;
  return _roomCacheCanvas;
}

const _lastPlayerPos = new Map();
const _enemyVisuals = new Map(); // id -> { x, y, hp, fam, flashUntil }
let _enemyTrackRoom = null;

function getEnemyFamily(e) {
  if (e?.mini && hasAnim('enemy_mini_idle')) return 'mini';
  const t = e?.type;
  if (t && hasAnim(`enemy_${t}_idle`)) return t;
  return hasAnim('enemy_mini_idle') ? 'mini' : 'normal';
}

function getBossSpriteId(e) {
  const bid = e?.bossId;
  if (bid && hasAnim(`boss_${bid}_idle`)) return bid;
  return hasAnim('boss_slime_idle') ? 'slime' : null;
}

function syncEnemyVisuals(world, room, nowSec) {
  const rk = `${world.floorIdx}:${world.currentRoom}`;
  if (_enemyTrackRoom !== rk) {
    _enemyTrackRoom = rk;
    _enemyVisuals.clear();
  }
  const seen = new Set();
  for (let i = 0; i < room.enemies.length; i++) {
    const e = room.enemies[i];
    const id = e.id ?? i;
    seen.add(id);
    const fam = e.isBoss ? (e.bossId || 'slime') : getEnemyFamily(e);
    const prev = _enemyVisuals.get(id);
    if (!prev) {
      _enemyVisuals.set(id, { x: e.x, y: e.y, hp: e.hp, fam, isBoss: Boolean(e.isBoss), flashUntil: 0 });
    } else {
      if (e.hp < prev.hp) {
        prev.flashUntil = nowSec + 0.11;
      }
      prev.x = e.x;
      prev.y = e.y;
      prev.hp = e.hp;
      prev.fam = fam;
      prev.isBoss = Boolean(e.isBoss);
    }
  }
  for (const [id, prev] of _enemyVisuals.entries()) {
    if (!seen.has(id)) {
      if (prev.isBoss) {
        if (hasAnim('boss_death')) {
          spawnFxSprite(prev.x, prev.y, 'boss_death', 0.85, 2);
        }
      } else {
        const deathAnim = `enemy_${prev.fam}_death`;
        if (hasAnim(deathAnim)) {
          spawnFxSprite(prev.x, prev.y, deathAnim, 0.42, 2);
        }
      }
      _enemyVisuals.delete(id);
      client.animators.delete(`enemy_${id}`);
      client.animators.delete(`boss_${id}`);
    }
  }
}

function getEntityAnimator(entityKey, animName) {
  let anim = client.animators.get(entityKey);
  if (!anim) {
    anim = new Animator(animName);
    client.animators.set(entityKey, anim);
  } else if (anim.state !== animName) {
    // Allow one-shot hurt animation to play to completion before switching back
    if (anim.state && anim.state.endsWith('_hurt') && !anim.finished) {
      return anim;
    }
    anim.setState(animName);
  }
  return anim;
}

function getCharSpriteId(charDef, playerIndex = 0) {
  const id = charDef?.id || 'vex';
  if (id === 'duo') return playerIndex === 1 ? 'nox' : 'eos';
  return id;
}

function getPlayerAnimName(charDef, playerIndex, p) {
  const cid = getCharSpriteId(charDef, playerIndex);
  const posKey = p.id ?? playerIndex;
  const prev = _lastPlayerPos.get(posKey);
  const moved = prev ? (Math.hypot(p.x - prev.x, p.y - prev.y) > 0.35) : false;
  _lastPlayerPos.set(posKey, { x: p.x, y: p.y });

  let desired = `char_${cid}_idle`;
  if (p.dashing > 0 && hasAnim(`char_${cid}_dash`)) {
    desired = `char_${cid}_dash`;
  } else if (moved && hasAnim(`char_${cid}_walk`)) {
    desired = `char_${cid}_walk`;
  }
  if (hasAnim(desired)) return desired;
  if (hasAnim(`char_${cid}_idle`)) return `char_${cid}_idle`;
  return hasAnim('char_vex_idle') ? 'char_vex_idle' : null;
}

function getPlayerBulletAnim(b) {
  if (b.explode && hasAnim('proj_explode')) return 'proj_explode';
  if (b.freeze && hasAnim('proj_freeze')) return 'proj_freeze';
  if (b.poison && hasAnim('proj_poison')) return 'proj_poison';
  if (b.burn && hasAnim('proj_burn')) return 'proj_burn';
  if (b.pierce && hasAnim('proj_pierce')) return 'proj_pierce';
  if (b.homing && hasAnim('proj_homing')) return 'proj_homing';
  if (b.splitOnHit && hasAnim('proj_split')) return 'proj_split';
  if (b.bounceLeft > 0 && hasAnim('proj_bounce')) return 'proj_bounce';
  return hasAnim('proj_player') ? 'proj_player' : null;
}

function bulletOrientation(vx, vy) {
  // Crisp 90-degree / flipX orientation (never sub-pixel rotation!)
  if (Math.abs(vx) >= Math.abs(vy)) {
    return { flipX: vx < 0, rotation90: 0 };
  }
  return { flipX: false, rotation90: vy > 0 ? 1 : 3 };
}


function getItemSpriteKey(def) {
  const id = def?.id || '';
  if (id === '_smallkey' && hasSprite('item_smallkey_00')) return 'item_smallkey_00';
  if (id === '_bigkey' && hasSprite('item_bigkey_00')) return 'item_bigkey_00';
  const k = `item_${id}_00`;
  if (hasSprite(k)) return k;
  return hasSprite('item_crown_00') ? 'item_crown_00' : null;
}

function getRarityFrameKey(rar) {
  const k = `ui_frame_${rar || 'common'}_00`;
  return hasSprite(k) ? k : (hasSprite('ui_frame_common_00') ? 'ui_frame_common_00' : null);
}

// ══ PURE RENDERING ══

function scanlines() {
  if (getSetting('crtScanlines')) {
    for (let y = 0; y < H; y += 4) {
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(0, y, W, 2);
    }
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.1, W / 2, H / 2, H * 0.9);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.7)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);
}

function stars() {
  for (let i = 0; i < 80; i++) {
    const sx = (Math.sin(i * 137.5 + Date.now() / 5000) * 0.5 + 0.5) * W;
    const sy = (Math.cos(i * 97.3 + Date.now() / 6000) * 0.5 + 0.5) * H;
    ctx.fillStyle = `rgba(200,200,170,${0.08 + Math.abs(Math.sin(Date.now() / 800 + i)) * 0.18})`;
    ctx.fillRect(sx | 0, sy | 0, 1, 1);
  }
}


function hex6(c) {
  if (c.length === 4) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
  return c;
}

const _ashParts = [];
for (let i = 0; i < 40; i++) {
  _ashParts.push({
    x: Math.random() * 720,
    y: Math.random() * 560,
    vx: (Math.random() - 0.5) * 12,
    vy: -Math.random() * 18 - 6,
    s: Math.random() * 2.5 + 0.8,
    a: Math.random() * 0.35 + 0.05,
  });
}

function _updateAsh() {
  _ashParts.forEach(p => {
    p.x += p.vx * 0.016;
    p.y += p.vy * 0.016;
    p.x += Math.sin(Date.now() / 2000 + p.s * 10) * 0.3;
    if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
    if (p.x < -10) p.x = W + 10;
    if (p.x > W + 10) p.x = -10;
  });
}


export {
  BIOME_BY_FLOOR,
  BIOME_LIGHT,
  BIOME_AMBIENT,
  drawAmbientBiomeMotes,
  getBiomeId,
  getPreRenderedRoom,
  getEnemyFamily,
  getBossSpriteId,
  syncEnemyVisuals,
  getEntityAnimator,
  getCharSpriteId,
  getPlayerAnimName,
  getPlayerBulletAnim,
  bulletOrientation,
  getItemSpriteKey,
  getRarityFrameKey,
  scanlines,
  stars,
  hex6,
  _updateAsh,
};
