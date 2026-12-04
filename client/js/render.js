import { W, H, WALL, DP, DIR, WIN_FLOOR } from '../shared/constants.js';
import { dist2 } from '../shared/math.js';
import { CHARS, RARITY, getFloor } from '../shared/data.js';
import { canvas, ctx, view, mouse, ui, client } from './state.js';
import { assetsState, isAssetsReady, hasAnim, hasSprite, getAnim, drawSprite } from './assets.js';
import { Animator } from './animator.js';
import { setCanvasPixelFont } from './pixfont.js';
import { roundRect, spawnFxSprite } from './utils.js';
import { hasSavedRun, getSaveScores } from './save.js';
import { netState, netSim } from './net.js';
import { getPredictionStats } from './predict.js';
import { getInterpBufferLength } from './interp.js';
import { isMuted } from './audio.js';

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
  const cfg = BIOME_AMBIENT[biomeId] || BIOME_AMBIENT.caverna;
  const count = client.fx.frameMs > 18 ? 12 : _ambientMotes.length;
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

function drawAssetLoader() {
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f0bf42';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('CROWN OF ASHES', W / 2, H / 2 - 44);

  if (assetsState.status === 'error') {
    ctx.fillStyle = '#ff3838';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('ERRORE CARICAMENTO ATLAS SPRITE', W / 2, H / 2 - 12);
    ctx.fillStyle = '#d6ced9';
    ctx.font = '10px monospace';
    ctx.fillText((assetsState.error || 'Unknown asset error').slice(0, 88), W / 2, H / 2 + 12);
    if (assetsState.missingKeys.length) {
      ctx.fillStyle = '#ff2478';
      ctx.fillText(`Missing: ${assetsState.missingKeys.slice(0, 6).join(', ')}`, W / 2, H / 2 + 30);
    }
    ctx.textAlign = 'left';
    return;
  }

  const bw = 260, bh = 14, bx = W / 2 - bw / 2, by = H / 2 - 8;
  ctx.fillStyle = '#181421';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#bf8324';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  ctx.fillStyle = '#f0bf42';
  ctx.fillRect(bx + 2, by + 2, Math.floor((bw - 4) * assetsState.progress), bh - 4);
  ctx.fillStyle = '#988fa3';
  ctx.font = '10px monospace';
  ctx.fillText(`Caricamento sprite... ${Math.round(assetsState.progress * 100)}%`, W / 2, by + 32);
  ctx.textAlign = 'left';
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
export function renderFrame() {
  ctx.imageSmoothingEnabled = false;
  setCanvasPixelFont(ctx, !ui.useLegacyShapes);
  ctx.clearRect(0, 0, W, H);
  if (assetsState.status === 'loading' || assetsState.status === 'error') {
    drawAssetLoader();
    return;
  }
  if (ui.scene === 'menu' || ui.scene === 'online') drawMenu();
  else if (ui.scene === 'charsel') drawCharSel();
  else if (ui.scene === 'guide') drawGuide();
  else if (ui.scene === 'game' && client.world) {
    if (ui.showInv) {
      drawInventory();
    } else {
      drawGame();
      drawHUD();
      if (client.bossIntro && client.bossIntro.t > 0) drawBossIntro();
      if (client.world.msg && client.world.msg.t > 0 && !(client.bossIntro && client.bossIntro.t > 0 && !ui.useLegacyShapes)) drawMsg();
      if (client.achToast && client.achToast.t > 0) drawAchievementToast();
      if (ui.showDebug) drawDebugOverlay();
    }
  } else if (ui.scene === 'pause' && client.world) {
    drawGame();
    drawHUD();
    drawPause();
    if (ui.showDebug) drawDebugOverlay();
  } else if (ui.scene === 'endlesschoice' && client.world) {
    drawEndlessChoice();
  } else if (ui.scene === 'gameover' && client.world) {
    drawGameOver();
  }
}

// ── SCANLINES + VIGNETTE ──
function scanlines() {
  for (let y = 0; y < H; y += 4) {
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(0, y, W, 2);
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

function drawMenu() {
  const usePix = !ui.useLegacyShapes && isAssetsReady();
  ctx.fillStyle = usePix ? '#0b0910' : '#040408'; ctx.fillRect(0, 0, W, H); stars(); scanlines();
  ctx.textAlign = 'center';
  if (usePix && hasSprite('logo_00')) {
    drawSprite(ctx, 'logo_00', W / 2, H / 2 - 134, { scale: 2 });
    ctx.fillStyle = '#c48a20'; ctx.font = 'bold 12px monospace';
    ctx.fillText('— UN DUNGEON SENZA FINE —', W / 2, H / 2 - 74);
  } else {
    for (let s = 5; s >= 0; s--) {
      ctx.fillStyle = `rgba(180,80,0,${0.05 + s * 0.03})`;
      ctx.font = 'bold 54px monospace';
      ctx.fillText('CROWN OF ASHES', W / 2 + s, H / 2 - 116 + s);
    }
    ctx.fillStyle = '#e8c060'; ctx.font = 'bold 54px monospace'; ctx.shadowColor = '#c84'; ctx.shadowBlur = 26;
    ctx.fillText('CROWN OF ASHES', W / 2, H / 2 - 116); ctx.shadowBlur = 0;
    ctx.fillStyle = '#7a5030'; ctx.font = 'bold 16px monospace';
    ctx.fillText('— un dungeon senza fine —', W / 2, H / 2 - 72);
  }

  const hasSave = hasSavedRun();
  const buttons = hasSave
    ? [['↺  Continua', H / 2 - 44], ['▶  Gioca', H / 2], ['🌐 Online', H / 2 + 44], ['?  Guida', H / 2 + 88]]
    : [['▶  Gioca', H / 2], ['🌐 Online', H / 2 + 44], ['?  Guida', H / 2 + 88]];

  buttons.forEach(([lbl, by]) => {
    const hov = ui.scene === 'menu' && mouse.x >= W / 2 - 80 && mouse.x <= W / 2 + 80 && mouse.y >= by && mouse.y <= by + 34;
    if (usePix) {
      ctx.fillStyle = hov ? '#272133' : '#181421';
      ctx.fillRect(W / 2 - 84, by, 168, 34);
      ctx.strokeStyle = hov ? '#f2c649' : '#7a5216';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 84, by, 168, 34);
    } else {
      ctx.fillStyle = hov ? 'rgba(232,192,96,0.13)' : 'rgba(0,0,0,0.5)';
      ctx.strokeStyle = hov ? '#e8c060' : '#4a3820';
      ctx.lineWidth = hov ? 1.5 : 1;
      roundRect(W / 2 - 80, by, 160, 34, 4); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = hov ? '#fff5cc' : '#f2c649';
    ctx.font = (hov ? 'bold ' : '') + '14px monospace';
    ctx.fillText(lbl, W / 2, by + 23);
  });

  if (hasSave) {
    ctx.fillStyle = '#627d9e'; ctx.font = '10px monospace';
    ctx.fillText('Premi [C] per caricare l’ultima run salvata · [O] Online', W / 2, H / 2 + 138);
  } else {
    ctx.fillStyle = '#627d9e'; ctx.font = '10px monospace';
    ctx.fillText('Premi [Invio] Gioca · [O] Online · [G] Guida', W / 2, H / 2 + 138);
  }
  const ic = CHARS.slice(0, 10);
  const menuTick = Math.floor((Date.now() / 320)) % 2;
  ic.forEach((ch, i) => {
    const cx = W / 2 - ((ic.length - 1) * 44) / 2 + i * 44;
    const fk = `char_${ch.id}_idle_0${(menuTick + i) % 2}`;
    if (usePix && hasSprite(fk)) {
      drawSprite(ctx, fk, cx, H - 24, { scale: 2 });
    } else {
      ctx.fillStyle = ch.color + 'cc'; ctx.font = '14px monospace';
      ctx.fillText(ch.icon, W / 2 - ((ic.length - 1) * 30) / 2 + i * 30, H - 22);
    }
  });
  ctx.fillStyle = '#7a5216'; ctx.font = '10px monospace';
  ctx.fillText(`${CHARS.length} personaggi · ${WIN_FLOOR + 1} piani standard · ∞ endless`, W / 2, H - 6);
  ctx.textAlign = 'left';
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

function drawCharSel() {
  ctx.fillStyle = '#06060a'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < H; i += 4) {
    ctx.fillStyle = `rgba(${8 + Math.sin(i * 0.02) * 3},${4 + Math.sin(i * 0.03) * 2},${2},${0.3 + Math.sin(i * 0.05 + Date.now() / 3000) * 0.08})`;
    ctx.fillRect(0, i, W, 3);
  }
  scanlines();

  _updateAsh();
  _ashParts.forEach(p => {
    ctx.fillStyle = `rgba(180,140,90,${p.a})`;
    ctx.fillRect(p.x | 0, p.y | 0, p.s, p.s);
  });

  const spotG = ctx.createRadialGradient(W / 2, 60, 10, W / 2, H / 2 + 30, 260);
  spotG.addColorStop(0, 'rgba(255,220,140,0.10)');
  spotG.addColorStop(0.4, 'rgba(200,160,80,0.04)');
  spotG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = spotG; ctx.fillRect(0, 0, W, H);

  const vig = ctx.createRadialGradient(W / 2, H / 2 - 20, 100, W / 2, H / 2, H * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.8)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);

  const ch = CHARS[ui.charSel];
  const t = Date.now() / 1000;
  ctx.textAlign = 'center';

  ctx.fillStyle = '#e8c060'; ctx.font = 'bold 16px monospace'; ctx.shadowColor = '#c84'; ctx.shadowBlur = 12;
  ctx.fillText('SCEGLI IL DISCENDENTE', W / 2, 28); ctx.shadowBlur = 0;

  const pedY = H / 2 + 50, pedW = 140, pedH = 28;
  ctx.beginPath();
  ctx.moveTo(W / 2 - pedW / 2 - 12, pedY + pedH); ctx.lineTo(W / 2 - pedW / 2 + 8, pedY);
  ctx.lineTo(W / 2 + pedW / 2 - 8, pedY); ctx.lineTo(W / 2 + pedW / 2 + 12, pedY + pedH); ctx.closePath();
  const pedGrad = ctx.createLinearGradient(0, pedY, 0, pedY + pedH);
  pedGrad.addColorStop(0, '#3a3028'); pedGrad.addColorStop(0.5, '#2a2018'); pedGrad.addColorStop(1, '#1a1410');
  ctx.fillStyle = pedGrad; ctx.fill();
  ctx.strokeStyle = '#4a3820'; ctx.lineWidth = 1.5; ctx.stroke();

  ctx.beginPath(); ctx.moveTo(W / 2 - pedW / 2 + 8, pedY); ctx.lineTo(W / 2 + pedW / 2 - 8, pedY);
  ctx.strokeStyle = 'rgba(232,192,96,0.25)'; ctx.lineWidth = 1; ctx.stroke();

  const refG = ctx.createRadialGradient(W / 2, pedY, 5, W / 2, pedY, 80);
  refG.addColorStop(0, hex6(ch.color) + '18'); refG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = refG; ctx.fillRect(W / 2 - 90, pedY - 10, 180, 30);

  const bobY = Math.sin(t * 1.8) * 5;
  const iconX = W / 2, iconY = H / 2 - 10 + bobY;

  const glowR = 48 + Math.sin(t * 2.5) * 6;
  const glowG = ctx.createRadialGradient(iconX, iconY, 8, iconX, iconY, glowR);
  glowG.addColorStop(0, hex6(ch.color) + '30');
  glowG.addColorStop(0.6, hex6(ch.color) + '10');
  glowG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glowG; ctx.beginPath(); ctx.arc(iconX, iconY, glowR, 0, Math.PI * 2); ctx.fill();

  if (!ui.useLegacyShapes && isAssetsReady()) {
    const cid = getCharSpriteId(ch, 0);
    const portraitKey = `char_${cid}_portrait_00`;
    const spriteAnim = hasAnim(`char_${cid}_idle`) ? `char_${cid}_idle` : 'char_vex_idle';
    const previewAnim = getEntityAnimator(`charsel_${cid}`, spriteAnim);
    const frameKey = previewAnim.getFrameKey();

    if (ch.id === 'duo') {
      // Show both Eos & Nox sprites + portraits on the pedestal!
      const noxAnim = getEntityAnimator('charsel_nox', 'char_nox_idle');
      if (hasSprite('shadow_00')) {
        drawSprite(ctx, 'shadow_00', iconX - 28, pedY + 4, { scale: 2, alpha: 0.7 });
        drawSprite(ctx, 'shadow_00', iconX + 28, pedY + 4, { scale: 2, alpha: 0.7 });
      }
      if (frameKey) drawSprite(ctx, frameKey, iconX - 28, iconY + 34, { scale: 3 });
      if (noxAnim.getFrameKey()) drawSprite(ctx, noxAnim.getFrameKey(), iconX + 28, iconY + 34, { scale: 3, flipX: true });
      if (hasSprite('char_eos_portrait_00')) drawSprite(ctx, 'char_eos_portrait_00', iconX - 166, iconY - 48, { scale: 2, pivot: [0, 0] });
      if (hasSprite('char_nox_portrait_00')) drawSprite(ctx, 'char_nox_portrait_00', iconX + 70, iconY - 48, { scale: 2, pivot: [0, 0] });
    } else {
      if (hasSprite('shadow_00')) {
        drawSprite(ctx, 'shadow_00', iconX, pedY + 4, { scale: 2, alpha: 0.75 });
      }
      if (frameKey && hasSprite(frameKey)) {
        drawSprite(ctx, frameKey, iconX, iconY + 36, { scale: 3 });
      }
      if (hasSprite(portraitKey)) {
        drawSprite(ctx, portraitKey, iconX - 154, iconY - 48, { scale: 2, pivot: [0, 0] });
      }
    }
  } else {
    ctx.fillStyle = hex6(ch.color) + '18'; ctx.beginPath(); ctx.arc(iconX, iconY, 38, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hex6(ch.color) + '66'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(iconX, iconY, 38, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = ch.color; ctx.font = 'bold 52px monospace';
    ctx.shadowColor = ch.color; ctx.shadowBlur = 22;
    ctx.fillText(ch.icon, iconX, iconY + 18); ctx.shadowBlur = 0;
  }

  if (ch.coop) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(iconX - 24, iconY - 52, 48, 16, 3); ctx.fill();
    ctx.fillStyle = '#ff8'; ctx.font = 'bold 9px monospace'; ctx.fillText('CO-OP', iconX, iconY - 40);
  }

  ctx.fillStyle = ch.color; ctx.font = 'bold 22px monospace';
  ctx.shadowColor = ch.color; ctx.shadowBlur = 14;
  ctx.fillText(ch.name, W / 2, 62); ctx.shadowBlur = 0;

  const arrowLx = W / 2 - 180, arrowRx = W / 2 + 180, arrowY = H / 2 - 10;
  const lHov = dist2(mouse.x, mouse.y, arrowLx, arrowY) < 30 * 30;
  const rHov = dist2(mouse.x, mouse.y, arrowRx, arrowY) < 30 * 30;
  const arrowPulse = Math.sin(t * 3) * 0.15 + 0.85;

  ctx.fillStyle = lHov ? '#e8c060' : `rgba(180,140,80,${0.35 * arrowPulse})`;
  ctx.font = `bold ${lHov ? 36 : 30}px monospace`;
  ctx.shadowColor = lHov ? '#e8c060' : 'transparent'; ctx.shadowBlur = lHov ? 12 : 0;
  ctx.fillText('◀', arrowLx, arrowY + 10); ctx.shadowBlur = 0;

  ctx.fillStyle = rHov ? '#e8c060' : `rgba(180,140,80,${0.35 * arrowPulse})`;
  ctx.font = `bold ${rHov ? 36 : 30}px monospace`;
  ctx.shadowColor = rHov ? '#e8c060' : 'transparent'; ctx.shadowBlur = rHov ? 12 : 0;
  ctx.fillText('▶', arrowRx, arrowY + 10); ctx.shadowBlur = 0;

  ctx.fillStyle = '#5a4a30'; ctx.font = 'bold 11px monospace';
  ctx.fillText(`${ui.charSel + 1} / ${CHARS.length}`, W / 2, pedY + pedH + 16);

  const panelY = pedY + pedH + 28, panelW = 340, panelX = W / 2 - panelW / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; roundRect(panelX, panelY, panelW, 82, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(232,192,96,0.12)'; ctx.lineWidth = 1; roundRect(panelX, panelY, panelW, 82, 5); ctx.stroke();

  const sv = [ch.stats.hp / 300, ch.stats.spd / 240, ch.stats.dmg / 50, Math.min(1, (1 / ch.stats.fr) / 14)];
  const sLabels = ['♥ HP', '⚡ VEL', '⚔ DMG', '🔥 FR'];
  const sColors = ['#ee4444', '#88ff88', '#ff8844', '#cc88ff'];
  const barW = 130, barH = 8, barX = panelX + 120, barGap = 17;

  sv.forEach((v, si) => {
    const by = panelY + 12 + si * barGap;
    ctx.fillStyle = '#888'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'right';
    ctx.fillText(sLabels[si], barX - 8, by + 7); ctx.textAlign = 'center';
    ctx.fillStyle = '#1a1a1a'; roundRect(barX, by, barW, barH, 3); ctx.fill();
    const bfG = ctx.createLinearGradient(barX, 0, barX + barW * Math.min(1, v), 0);
    bfG.addColorStop(0, sColors[si]); bfG.addColorStop(1, hex6(sColors[si]) + 'aa');
    ctx.fillStyle = bfG; roundRect(barX, by, barW * Math.min(1, v), barH, 3); ctx.fill();
    const vals = [ch.stats.hp, ch.stats.spd, ch.stats.dmg, (1 / ch.stats.fr).toFixed(1) + '/s'];
    ctx.fillStyle = '#999'; ctx.font = '8px monospace'; ctx.textAlign = 'left';
    ctx.fillText(vals[si], barX + barW + 6, by + 7);
  });
  ctx.textAlign = 'center';

  const descY = panelY + 88;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(panelX, descY, panelW, 68, 5); ctx.fill();
  ctx.strokeStyle = hex6(ch.color) + '22'; ctx.lineWidth = 1; roundRect(panelX, descY, panelW, 68, 5); ctx.stroke();

  ctx.fillStyle = ch.color; ctx.font = 'bold 10px monospace';
  ctx.fillText(`◆ ${ch.passive}`, W / 2, descY + 14);
  ctx.fillStyle = '#999'; ctx.font = '9px monospace';
  ctx.fillText(ch.pdesc, W / 2, descY + 28);

  ctx.fillStyle = '#777'; ctx.font = '9px monospace';
  const dw = panelW - 24, words = ch.desc.split(' '); let line = '', ly = descY + 44;
  words.forEach(w => {
    const tt = line + w + ' ';
    if (ctx.measureText(tt).width > dw && line) { ctx.fillText(line.trim(), W / 2, ly); line = w + ' '; ly += 12; }
    else line = tt;
  });
  if (line) ctx.fillText(line.trim(), W / 2, ly);

  const btnW = 130, btnH = 28, btnX = W / 2 - btnW / 2, btnY = H - 38;
  const bHov = mouse.x >= btnX && mouse.x <= btnX + btnW && mouse.y >= btnY && mouse.y <= btnY + btnH;
  ctx.fillStyle = bHov ? 'rgba(80,180,80,0.2)' : 'rgba(0,0,0,0.5)';
  ctx.strokeStyle = bHov ? '#4c4' : '#2a4a2a'; ctx.lineWidth = bHov ? 2 : 1;
  roundRect(btnX, btnY, btnW, btnH, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = bHov ? '#8f8' : '#4c4'; ctx.font = 'bold 14px monospace';
  ctx.fillText('▶  GIOCA', W / 2, btnY + 19);

  ctx.fillStyle = '#2a2218'; ctx.font = '8px monospace';
  ctx.fillText('← → naviga  ·  Invio conferma  ·  Esc torna', W / 2, H - 4);
  ctx.textAlign = 'left';
}

function drawGuide() {
  ctx.fillStyle = '#040408'; ctx.fillRect(0, 0, W, H); scanlines();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8c060'; ctx.font = 'bold 17px monospace'; ctx.shadowColor = '#c84'; ctx.shadowBlur = 8;
  ctx.fillText('— GUIDA —', W / 2, 26); ctx.shadowBlur = 0;

  const tabs = ['Controlli', 'Stanze', 'Personaggi'];
  tabs.forEach((t, i) => {
    const tx = W / 2 - ((tabs.length - 1) * 100) / 2 + i * 100, ty = 44;
    const sel = ui.guideTab === i;
    const hov = mouse.x >= tx - 46 && mouse.x <= tx + 46 && mouse.y >= ty - 12 && mouse.y <= ty + 8;
    ctx.fillStyle = sel ? 'rgba(232,192,96,0.15)' : 'rgba(0,0,0,0.3)';
    ctx.strokeStyle = sel ? '#e8c060' : '#333'; ctx.lineWidth = sel ? 1.5 : 1;
    roundRect(tx - 46, ty - 12, 92, 22, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sel ? '#e8c060' : hov ? '#aaa' : '#555';
    ctx.font = (sel ? 'bold ' : '') + '11px monospace'; ctx.fillText(t, tx, ty + 4);
  });

  ctx.textAlign = 'left';
  if (ui.guideTab === 0) drawGuideControls();
  else if (ui.guideTab === 1) drawGuideRooms();
  else drawGuideChars();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#333'; ctx.font = '10px monospace';
  ctx.fillText('[Esc] / [Invio] torna al menu', W / 2, H - 6);
  ctx.textAlign = 'left';
}

function gLabel(text, x, y, color = '#e8c060') { ctx.fillStyle = color; ctx.font = 'bold 11px monospace'; ctx.fillText(text, x, y); }
function gText(text, x, y, color = '#888') { ctx.fillStyle = color; ctx.font = '10px monospace'; ctx.fillText(text, x, y); }

function drawGuideControls() {
  const sections = [
    ['MOVIMENTO & AZIONE', 60, [
      ['WASD', 'Muovi il personaggio'], ['Click / Tieni', 'Spara verso il cursore'], ['Shift', 'Dash (breve invincibilità)'],
      ['TAB', 'Apri / chiudi inventario'], ['E', 'Compra nel negozio (quando vicino)'], ['P / Esc', 'Pausa'], ['R', 'Ricomincia la partita'],
    ]],
    ['CO-OP (Eos & Nox)', W / 2 + 20, [
      ['WASD + Shift', 'Controlla Eos'], ['Frecce + Enter', 'Controlla Nox'], ['', 'Nox mira automaticamente'],
    ]],
  ];
  sections.forEach(([title, x, rows]) => {
    gLabel(title, x, 76); let y = 92;
    rows.forEach(([k, v]) => {
      if (k) { ctx.fillStyle = '#e8c060'; ctx.font = 'bold 10px monospace'; ctx.fillText(`[${k}]`, x, y); }
      ctx.fillStyle = '#888'; ctx.font = '10px monospace'; ctx.fillText(v, k ? x + 80 : x + 8, y); y += 16;
    });
  });
  const tips = [
    'Il dash ricarica in 1 secondo. Usalo per evitare bullet.',
    'Le monete cadono dai nemici e servono nel negozio.',
    'I livelli si guadagnano con le uccisioni: +DMG, +MaxHP.',
    'Le stanze si aprono solo quando tutti i nemici sono morti.',
  ];
  gLabel('CONSIGLI', 60, H - 108);
  tips.forEach((t, i) => { gText('• ' + t, 60, H - 92 + i * 16, '#666'); });
}

function drawGuideRooms() {
  const rooms = [
    ['Normale', '#aaa', 'Uccidi tutti i nemici per aprire le porte.'],
    ['★ Tesoro', '#4f4', 'Item raro o leggendario garantito, gratis.'],
    ['$ Negozio', '#fa0', 'Avvicinati agli item e premi E per comprare.'],
    ['✖ Maledetta', '#c0f', 'Item potenti ma con effetti collaterali (Endless).'],
    ['BOSS', '#f80', 'Bullet hell con pattern unico. Poi botola per avanzare.'],
  ];
  gLabel('TIPI DI STANZA', 60, 68);
  rooms.forEach(([name, col, desc], i) => {
    const y = 90 + i * 38;
    ctx.fillStyle = 'rgba(255,255,255,0.04)'; roundRect(52, y - 14, W - 104, 30, 4); ctx.fill();
    ctx.fillStyle = col; ctx.font = 'bold 12px monospace'; ctx.fillText(name, 68, y + 4);
    ctx.fillStyle = '#888'; ctx.font = '10px monospace'; ctx.fillText(desc, 68 + 120, y + 4);
  });
  gLabel('RARITÀ ITEM', 60, H - 160);
  [
    [RARITY.common, 'Comune — item base, frequenti.'],
    [RARITY.rare, 'Raro — effetti speciali, più forti.'],
    [RARITY.legendary, 'Leggendario — molto potenti, rari.'],
    [RARITY.cursed, 'Maledetto — bonus enormi, effetti negativi.'],
  ].forEach(([r, d], i) => {
    const y = H - 144 + i * 28;
    ctx.fillStyle = r.color; ctx.font = 'bold 11px monospace'; ctx.fillText('■ ' + r.label, 68, y);
    ctx.fillStyle = '#666'; ctx.font = '10px monospace'; ctx.fillText(d, 68 + 120, y);
  });
}

function drawGuideChars() {
  const perPage = 2;
  const totalPages = Math.ceil(CHARS.length / perPage);
  const lhov = mouse.x >= 30 && mouse.x <= 66 && mouse.y >= H / 2 - 16 && mouse.y <= H / 2 + 16;
  const rhov = mouse.x >= W - 66 && mouse.x <= W - 30 && mouse.y >= H / 2 - 16 && mouse.y <= H / 2 + 16;
  ctx.fillStyle = lhov ? '#e8c060' : '#444'; ctx.font = 'bold 22px monospace'; ctx.textAlign = 'center'; ctx.fillText('◀', 48, H / 2 + 8);
  ctx.fillStyle = rhov ? '#e8c060' : '#444'; ctx.fillText('▶', W - 48, H / 2 + 8);
  ctx.fillStyle = '#333'; ctx.font = '10px monospace'; ctx.fillText(`${ui.guideCharPage + 1} / ${totalPages}`, W / 2, H - 24);
  ctx.textAlign = 'left';

  const startIdx = ui.guideCharPage * perPage;
  const pageChars = CHARS.slice(startIdx, startIdx + perPage);
  pageChars.forEach((ch, pi) => {
    const panelW = (W - 120) / perPage, px = 72 + pi * (panelW + 16), py = 62;
    ctx.fillStyle = 'rgba(255,255,255,0.03)'; roundRect(px, py, panelW, H - py - 38, 6); ctx.fill();
    ctx.strokeStyle = ch.color + '44'; ctx.lineWidth = 1.5; roundRect(px, py, panelW, H - py - 38, 6); ctx.stroke();

    ctx.fillStyle = ch.color + '22'; ctx.fillRect(px, py, panelW, 44);
    const gCid = getCharSpriteId(ch, 0);
    const gPort = `char_${gCid}_portrait_00`;
    if (!ui.useLegacyShapes && isAssetsReady() && hasSprite(gPort)) {
      drawSprite(ctx, gPort, px + 6, py - 2, { scale: 1, pivot: [0, 0] });
    } else {
      ctx.fillStyle = ch.color; ctx.font = 'bold 22px monospace'; ctx.textAlign = 'center'; ctx.fillText(ch.icon, px + 30, py + 26);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = ch.color; ctx.font = 'bold 13px monospace'; ctx.fillText(ch.name, px + panelW / 2 + 16, py + 20);
    if (ch.coop) { ctx.fillStyle = '#ff8'; ctx.font = 'bold 9px monospace'; ctx.fillText('CO-OP', px + panelW / 2 + 16, py + 34); }

    const sb = [['HP', ch.stats.hp / 260, '#e44'], ['VEL', ch.stats.spd / 240, '#8f8'], ['DMG', ch.stats.dmg / 45, '#f84'], ['FR', 1 / ch.stats.fr / 10, '#c8f']];
    sb.forEach(([lbl, v, c], si) => {
      const bx = px + 10, by = py + 50 + si * 18;
      ctx.fillStyle = '#888'; ctx.font = '9px monospace'; ctx.textAlign = 'left'; ctx.fillText(lbl, bx, by + 7);
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(bx + 28, by, panelW - 46, 8);
      ctx.fillStyle = c; ctx.fillRect(bx + 28, by, Math.min(1, v) * (panelW - 46), 8);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.06)'; roundRect(px + 8, py + 126, panelW - 16, 30, 3); ctx.fill();
    ctx.fillStyle = ch.color; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText(`◆ ${ch.passive}`, px + panelW / 2, py + 140);
    ctx.fillStyle = '#777'; ctx.font = '9px monospace'; ctx.fillText(ch.pdesc, px + panelW / 2, py + 152);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#aaa'; ctx.font = '10px monospace';
    const dw = panelW - 24, words = ch.desc.split(' '); let line = '', ly = py + 176;
    words.forEach(w => { const t = line + w + ' '; if (ctx.measureText(t).width > dw && line) { ctx.fillText(line.trim(), px + 12, ly); line = w + ' '; ly += 14; } else line = t; });
    if (line) ctx.fillText(line.trim(), px + 12, ly); ly += 20;

    ctx.fillStyle = '#555'; ctx.font = 'bold 9px monospace'; ctx.fillText('COME GIOCARCI', px + 12, ly); ly += 14;
    ctx.fillStyle = '#777'; ctx.font = '9px monospace';
    const gwords = ch.guide.split(' '); let gline = '';
    gwords.forEach(w => { const t = gline + w + ' '; if (ctx.measureText(t).width > dw && gline) { ctx.fillText(gline.trim(), px + 12, ly); gline = w + ' '; ly += 13; } else gline = t; });
    if (gline) ctx.fillText(gline.trim(), px + 12, ly);
    ctx.textAlign = 'left';
  });
}

function drawGame() {
  const world = client.world;
  const room = world.map[world.currentRoom];
  const fl = getFloor(world.floorIdx);
  const p1 = world.players[0];
  const al = world.transition ? (world.transition.phase === 'out' ? 1 - world.transition.t : world.transition.t) : 1;

  const usePix = !ui.useLegacyShapes && isAssetsReady();
  const nowSec = world.time || (Date.now() / 1000);
  const bulletTickFrame = Math.floor(nowSec * 8);
  const biomeId = usePix ? getBiomeId(fl) : 'caverna';
  const biomeLight = BIOME_LIGHT[biomeId] || BIOME_LIGHT.caverna;

  // Pixel-snapped camera screen shake (world only; HUD & minimap stay crisp and steady!)
  let shook = false;
  if (usePix && client.fx.shakeTime > 0 && client.fx.shakeMag > 0) {
    const amp = client.fx.shakeMag * (client.fx.shakeTime / (client.fx.shakeMaxT || 0.15));
    const sx = Math.round((Math.sin(nowSec * 97.3) * amp) / 2) * 2;
    const sy = Math.round((Math.cos(nowSec * 113.7) * amp) / 2) * 2;
    ctx.save();
    ctx.translate(sx, sy);
    shook = true;
  }

  ctx.globalAlpha = al;
  if (usePix && hasSprite(`tile_${biomeId}_floor_0`)) {
    const cachedRoom = getPreRenderedRoom(world, room, biomeId);
    if (cachedRoom) {
      ctx.drawImage(cachedRoom, 0, 0);
    }
    // 4 flickering biome corner torches + subtle radial glow
    const torchAnimKey = `tile_common_torch_${biomeLight.torch}`;
    const torchFrame = hasAnim(torchAnimKey)
      ? getAnim(torchAnimKey).frames[Math.floor(nowSec * 5) % getAnim(torchAnimKey).frames.length]
      : null;
    const corners = [[64, 72], [W - 64, 72], [64, H - 52], [W - 64, H - 52]];
    const flickerR = 54 + Math.sin(nowSec * 7.5) * 4;
    for (let ci = 0; ci < corners.length; ci++) {
      const [tx, ty] = corners[ci];
      const g = ctx.createRadialGradient(tx, ty - 12, 4, tx, ty - 12, flickerR);
      g.addColorStop(0, biomeLight.glow);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx - flickerR, ty - 12 - flickerR, flickerR * 2, flickerR * 2);
      if (torchFrame) {
        drawSprite(ctx, torchFrame, tx, ty, { scale: 2, alpha: al });
      }
    }
  } else {
    ctx.fillStyle = fl.fc; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = fl.gc; ctx.lineWidth = 1;
    for (let x = WALL; x <= W - WALL; x += 32) { ctx.beginPath(); ctx.moveTo(x, WALL); ctx.lineTo(x, H - WALL); ctx.stroke(); }
    for (let y = WALL; y <= H - WALL; y += 32) { ctx.beginPath(); ctx.moveTo(WALL, y); ctx.lineTo(W - WALL, y); ctx.stroke(); }
    [[0, 0, W, WALL], [0, H - WALL, W, WALL], [0, 0, WALL, H], [W - WALL, 0, WALL, H]].forEach(([x, y, w, h]) => {
      ctx.fillStyle = fl.wc; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = fl.color + '55'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    });
  }

  for (let d = 0; d < 4; d++) {
    if (!room.doors[d]) continue;
    const dp = DP[d];
    const nb = world.map[`${room.gx + DIR[d].dx},${room.gy + DIR[d].dy}`];
    const t = nb?.type;

    if (usePix && hasSprite('tile_common_door_open')) {
      const doorKind = !room.cleared
        ? 'sealed'
        : (t === 'boss' || t === 'treasure' || t === 'shop' || t === 'curse') ? t : 'open';
      const doorKey = `tile_common_door_${doorKind}`;
      const cx = dp.x + dp.w / 2;
      const cy = dp.y + dp.h / 2;
      drawSprite(ctx, doorKey, cx, cy, { scale: 2, rotation90: d, alpha: al });
      continue;
    }

    const C = {
      boss: { bg: '#200', b: '#c00', l: 'BOSS', lc: '#c00' },
      treasure: { bg: '#020', b: '#4a4', l: '★', lc: '#4f4' },
      shop: { bg: '#221000', b: '#fa0', l: '$', lc: '#fa0' },
      curse: { bg: '#100020', b: '#c0f', l: '✖', lc: '#c0f' },
      locked: { bg: '#500', b: '#c00', l: '', lc: '' },
      open: { bg: '#1a1810', b: fl.color + '33', l: '', lc: '' },
    };
    const cfg = !room.cleared ? C.locked : (C[t] || C.open);
    ctx.fillStyle = cfg.bg; ctx.fillRect(dp.x, dp.y, dp.w, dp.h);
    ctx.strokeStyle = cfg.b; ctx.lineWidth = 2; ctx.strokeRect(dp.x, dp.y, dp.w, dp.h);
    if (cfg.l) {
      ctx.fillStyle = cfg.lc; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText(cfg.l, dp.x + dp.w / 2, dp.y + dp.h / 2 + 3); ctx.textAlign = 'left';
    }
  }

  const rlbls = { boss: `⚠ ${room.enemies[0]?.bossName || 'BOSS'}`, treasure: '★ TESORO', shop: '$ NEGOZIO', curse: '✖ MALEDETTA' };
  const rlcols = { boss: '#f80', treasure: '#4f4', shop: '#fa0', curse: '#c0f' };
  if (rlbls[room.type] && (room.type !== 'boss' || room.enemies.length > 0)) {
    ctx.fillStyle = rlcols[room.type]; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText(rlbls[room.type], W / 2, WALL - 6); ctx.textAlign = 'left';
  }

  if (room.type === 'shop' && room.shopItems) {
    room.shopItems.forEach(it => {
      if (it.sold) {
        if (usePix && hasSprite('item_pedestal_00')) {
          drawSprite(ctx, 'item_pedestal_00', it.x, it.y + 12, { scale: 2, alpha: 0.55 * al });
        }
        ctx.fillStyle = '#6c627d'; ctx.font = '10px monospace'; ctx.textAlign = 'center';
        ctx.fillText('VENDUTO', it.x, it.y + 4); ctx.textAlign = 'left'; return;
      }
      const rar = RARITY[it.def.rar || 'common'];
      ctx.save();
      if (usePix) {
        const bob = Math.round(Math.sin(nowSec * 3.2 + it.x) * 3);
        if (hasSprite('shadow_00')) drawSprite(ctx, 'shadow_00', it.x, it.y + 20, { scale: 2, alpha: 0.7 * al });
        if (hasSprite('item_pedestal_00')) drawSprite(ctx, 'item_pedestal_00', it.x, it.y + 12, { scale: 2, alpha: al });
        const ik = getItemSpriteKey(it.def);
        if (ik) drawSprite(ctx, ik, it.x, it.y - 6 + bob, { scale: 2, alpha: al });
        if (hasSprite('coin_00')) drawSprite(ctx, 'coin_00', it.x - 18, it.y + 21, { scale: 2, alpha: al });
        ctx.fillStyle = '#f2c649'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'left';
        ctx.fillText(`${it.price}`, it.x, it.y + 33);
        ctx.textAlign = 'center';
        if (it._near) {
          ctx.fillStyle = '#0b0910'; ctx.fillRect(it.x - 76, it.y - 82, 152, 54);
          ctx.strokeStyle = rar.color; ctx.lineWidth = 2; ctx.strokeRect(it.x - 76, it.y - 82, 152, 54);
          ctx.fillStyle = rar.color; ctx.font = 'bold 10px monospace'; ctx.fillText(it.def.name, it.x, it.y - 64);
          ctx.fillStyle = '#d6ced9'; ctx.font = '9px monospace'; ctx.fillText(it.def.desc, it.x, it.y - 49);
          ctx.fillStyle = '#f2c649'; ctx.fillText(`${it.price}  [E] COMPRA`, it.x, it.y - 34);
        }
      } else {
        ctx.shadowColor = rar.glow; ctx.shadowBlur = it._near ? 18 : 8;
        ctx.fillStyle = it.def.color; ctx.beginPath(); ctx.arc(it.x, it.y, 17, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        if (it._near) { ctx.strokeStyle = rar.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(it.x, it.y, 17, 0, Math.PI * 2); ctx.stroke(); }
        ctx.fillStyle = '#fff'; ctx.font = '13px monospace'; ctx.textAlign = 'center'; ctx.fillText(it.def.icon || '?', it.x, it.y + 5);
        ctx.fillStyle = '#ffd700'; ctx.font = '10px monospace'; ctx.fillText(`¢${it.price}`, it.x, it.y + 30);
        if (it._near) {
          ctx.fillStyle = 'rgba(0,0,0,0.9)'; roundRect(it.x - 64, it.y - 74, 128, 50, 4); ctx.fill();
          ctx.fillStyle = rar.color; ctx.font = 'bold 10px monospace'; ctx.fillText(it.def.name, it.x, it.y - 58);
          ctx.fillStyle = '#ccc'; ctx.font = '9px monospace'; ctx.fillText(it.def.desc, it.x, it.y - 44);
          ctx.fillStyle = '#ffd700'; ctx.fillText(`¢${it.price}  [E] compra`, it.x, it.y - 30);
        }
      }
      ctx.restore(); ctx.textAlign = 'left';
    });
  }

  room.items.forEach(it => {
    const t = Date.now() / 600, rar = RARITY[it.def.rar || 'common'];
    ctx.save();
    if (usePix) {
      const bob = Math.round(Math.sin(t + it.x * 0.1) * 3);
      if (hasSprite('shadow_00')) drawSprite(ctx, 'shadow_00', it.x, it.y + 16, { scale: 2, alpha: 0.65 * al });
      if (hasSprite('item_pedestal_00')) drawSprite(ctx, 'item_pedestal_00', it.x, it.y + 10, { scale: 2, alpha: al });
      const glow = ctx.createRadialGradient(it.x, it.y - 6, 4, it.x, it.y - 6, 26);
      glow.addColorStop(0, hex6(rar.color) + '44');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(it.x - 26, it.y - 32, 52, 52);
      const ik = getItemSpriteKey(it.def);
      if (ik) drawSprite(ctx, ik, it.x, it.y - 8 + bob, { scale: 2, alpha: al });
      ctx.fillStyle = rar.color; ctx.font = '9px monospace'; ctx.textAlign = 'center';
      ctx.fillText(it.def.name, it.x, it.y + 28);
    } else {
      ctx.shadowColor = rar.glow; ctx.shadowBlur = it.def.rar === 'legendary' ? 18 : it.def.rar === 'cursed' ? 14 : 8;
      ctx.fillStyle = it.def.color; ctx.beginPath(); ctx.arc(it.x, it.y + Math.sin(t) * 3, it.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff'; ctx.font = '12px monospace'; ctx.textAlign = 'center'; ctx.fillText(it.def.icon || '?', it.x, it.y + Math.sin(t) * 3 + 4);
      ctx.fillStyle = rar.color; ctx.font = '8px monospace'; ctx.fillText(it.def.name, it.x, it.y + it.r + 11);
    }
    ctx.restore(); ctx.textAlign = 'left';
  });

  if (usePix) {
    syncEnemyVisuals(world, room, nowSec);
  }

  // Y-sorted enemies & bosses (all 26 bosses + 8 enemy families)
  const sortedEnemies = room.enemies.slice().sort((a, b) => a.y - b.y);
  sortedEnemies.forEach(e => {
    const eyeTarget = world.players.find(pl => pl && pl.hp > 0) || p1;
    const ea = eyeTarget ? Math.atan2(eyeTarget.y - e.y, eyeTarget.x - e.x) : 0;

    if (usePix && e.isBoss) {
      const bid = getBossSpriteId(e);
      if (bid) {
        const id = e.id ?? 0;
        const vis = _enemyVisuals.get(id);
        const isFlashing = Boolean(vis && nowSec < vis.flashUntil);
        const enraged = e.hp < e.maxHp * 0.5;

        // Detect boss attack windup / telegraph cleanly from existing boss properties
        const bossTele = Boolean(
          (e.charging && e.charging > 0) ||
          (typeof e.chCd === 'number' && e.chCd > 0 && e.chCd < 0.45) ||
          (e.breath && e.breath > 0) ||
          (Math.sin(nowSec * (enraged ? 5.2 : 3.2)) > 0.72)
        );

        // Ground shadow (strict integer scale)
        if (hasSprite('shadow_00')) {
          drawSprite(ctx, 'shadow_00', e.x, e.y + e.r - 4, { scale: 4, alpha: 0.75 * al });
        }

        // Phase-2 enraged floor ring when boss < 50% HP
        if (enraged) {
          ctx.strokeStyle = (bulletTickFrame % 2 === 0) ? 'rgba(255, 36, 120, 0.7)' : 'rgba(242, 198, 73, 0.65)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(Math.round(e.x), Math.round(e.y + e.r - 4), e.r + 6, Math.max(10, Math.round(e.r * 0.4)), 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        const animName = (bossTele && hasAnim(`boss_${bid}_telegraph`)) ? `boss_${bid}_telegraph` : `boss_${bid}_idle`;
        const anim = getEntityAnimator(`boss_${id}`, animName);
        anim.speed = e.frozen > 0 ? 0 : (enraged ? 1.4 : 1.0);
        const fk = anim.getFrameKey();

        let tint = null;
        if (isFlashing) tint = '#ffffff';
        else if (e.frozen > 0) tint = 'rgba(69, 196, 224, 0.52)';
        else if (e.poisoned > 0 && (bulletTickFrame % 2 === 0)) tint = 'rgba(158, 242, 102, 0.35)';
        else if (e.burning > 0 && (bulletTickFrame % 2 === 0)) tint = 'rgba(245, 126, 39, 0.40)';

        const flipBoss = (bid === 'knight' || bid === 'reaper') && Math.cos(ea) < 0;
        if (fk && hasSprite(fk)) {
          drawSprite(ctx, fk, e.x, e.y + e.r + 2, {
            flipX: flipBoss,
            scale: 2,
            alpha: al,
            tint,
          });
        }
        return;
      }
    }

    if (usePix && !e.isBoss) {
      const fam = getEnemyFamily(e);
      const id = e.id ?? 0;
      const vis = _enemyVisuals.get(id);
      const isFlashing = Boolean(vis && nowSec < vis.flashUntil);

      // Determine pre-attack telegraph state (every attack readable before it hits!)
      let isTelegraph = false;
      let healTarget = null;
      if (e.shoot && e.sCd > 0 && e.sCd <= 0.48) {
        isTelegraph = true;
      } else if (fam === 'healer') {
        for (let ai = 0; ai < room.enemies.length; ai++) {
          const ally = room.enemies[ai];
          if (ally !== e && ally.hp < ally.maxHp && dist2(e.x, e.y, ally.x, ally.y) < 120 * 120) {
            isTelegraph = true;
            healTarget = ally;
            break;
          }
        }
      } else if (eyeTarget && !e.shoot) {
        const meleeWarn = e.r + (eyeTarget.r || 12) + 42;
        if (dist2(e.x, e.y, eyeTarget.x, eyeTarget.y) < meleeWarn * meleeWarn) {
          isTelegraph = true;
        }
      }

      // Healer dotted emerald tether beam when healing an injured ally
      if (healTarget) {
        const steps = 6;
        for (let si = 1; si < steps; si++) {
          const t = si / steps;
          const bx = Math.round(e.x + (healTarget.x - e.x) * t);
          const by = Math.round(e.y + (healTarget.y - e.y) * t);
          ctx.fillStyle = (si + bulletTickFrame) % 2 === 0 ? '#9ef266' : '#52b043';
          ctx.fillRect(bx - 2, by - 2, 4, 4);
        }
      }

      // Soft ground shadow (strict integer scale)
      if (hasSprite('shadow_00')) {
        const shScale = e.r <= 10 ? 1 : 2;
        drawSprite(ctx, 'shadow_00', e.x, e.y + e.r - 1, { scale: shScale, alpha: 0.72 * al });
      }

      // Subtle elite golden aura ring on floor
      if (e.elite) {
        ctx.strokeStyle = 'rgba(242, 198, 73, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(Math.round(e.x), Math.round(e.y + e.r - 2), e.r + 4, Math.max(6, e.r * 0.4), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Select animation state
      const desiredAnim = isFlashing && hasAnim(`enemy_${fam}_hurt`)
        ? `enemy_${fam}_hurt`
        : (isTelegraph && hasAnim(`enemy_${fam}_telegraph`) ? `enemy_${fam}_telegraph` : `enemy_${fam}_idle`);

      const anim = getEntityAnimator(`enemy_${id}`, desiredAnim);
      anim.speed = e.frozen > 0 ? 0 : (isTelegraph ? 1.2 : 1.0);
      const fk = anim.getFrameKey();

      // Status / hurt tint (crisp palette colors)
      let tint = null;
      if (isFlashing) tint = '#ffffff';
      else if (e.frozen > 0) tint = 'rgba(69, 196, 224, 0.55)';
      else if (e.poisoned > 0 && (bulletTickFrame % 2 === 0)) tint = 'rgba(158, 242, 102, 0.35)';
      else if (e.burning > 0 && (bulletTickFrame % 2 === 0)) tint = 'rgba(245, 126, 39, 0.42)';

      if (fk && hasSprite(fk)) {
        drawSprite(ctx, fk, e.x, e.y + e.r, {
          flipX: Math.cos(ea) < 0,
          scale: 2,
          alpha: al,
          tint,
        });
      }

      // Ranged pre-shot aim glint so player reads every projectile before it spawns
      if (e.shoot && isTelegraph) {
        const gx = Math.round(e.x + Math.cos(ea) * (e.r + 4));
        const gy = Math.round(e.y + Math.sin(ea) * (e.r + 4));
        ctx.fillStyle = '#ff2478';
        ctx.fillRect(gx - 3, gy - 3, 6, 6);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(gx - 1, gy - 1, 2, 2);
      }

      // Floating animated Elite Crown
      if (e.elite && hasAnim('enemy_elite_crown')) {
        const crAnim = getAnim('enemy_elite_crown');
        const crKey = crAnim.frames[Math.floor(nowSec * 4) % crAnim.frames.length];
        drawSprite(ctx, crKey, e.x, e.y - e.r - 12, { scale: 2, alpha: al });
      }

      // Crisp pixel HP bar
      const bw = Math.max(24, Math.round(e.r * 2.2));
      const bx = Math.round(e.x - bw / 2);
      const by = Math.round(e.y - e.r - (e.elite ? 24 : 13));
      ctx.fillStyle = '#0b0910';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = '#2b0d14';
      ctx.fillRect(bx, by, bw, 4);
      ctx.fillStyle = e.frozen > 0 ? '#45c4e0' : e.poisoned > 0 ? '#9ef266' : e.elite ? '#f2c649' : '#ff3838';
      ctx.fillRect(bx, by, Math.round(bw * Math.max(0, e.hp / e.maxHp)), 4);
      return;
    }

    if (e.elite) { ctx.fillStyle = 'rgba(240,160,0,0.14)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 10, 0, Math.PI * 2); ctx.fill(); }
    ['frozen', 'poisoned', 'burning'].forEach((s, si) => {
      if (e[s] > 0) {
        const c = ['rgba(100,220,255,0.22)', 'rgba(80,200,80,0.22)', 'rgba(255,100,0,0.22)'][si];
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 7, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(e.x, e.y + e.r, e.r * 0.8, e.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = e.frozen > 0 ? '#8ff' : e.poisoned > 0 ? '#8d8' : e.burning > 0 ? '#f84' : e.color;
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    if (e.isBoss) { ctx.strokeStyle = '#f80'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke(); }
    else if (e.elite) { ctx.strokeStyle = '#fa0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(e.x + Math.cos(ea) * e.r * 0.44, e.y + Math.sin(ea) * e.r * 0.44, Math.max(2, e.r * 0.22), 0, Math.PI * 2); ctx.fill();
    const bw = e.r * 2.5;
    ctx.fillStyle = '#111'; ctx.fillRect(e.x - bw / 2, e.y - e.r - 11, bw, 5);
    ctx.fillStyle = e.frozen > 0 ? '#8ff' : e.poisoned > 0 ? '#4f4' : e.isBoss ? '#f60' : e.elite ? '#fa0' : '#e44';
    ctx.fillRect(e.x - bw / 2, e.y - e.r - 11, bw * Math.max(0, e.hp / e.maxHp), 5);
  });

  // Projectiles drawn ABOVE enemies so bullets are never obscured!
  world.eBullets.forEach(b => {
    if (usePix && (hasAnim('proj_boss') || hasAnim('proj_enemy'))) {
      const animName = (b.r >= 7 && hasAnim('proj_boss')) ? 'proj_boss' : 'proj_enemy';
      const anim = getAnim(animName);
      const fk = anim.frames[bulletTickFrame % anim.frames.length];
      drawSprite(ctx, fk, b.x, b.y, { scale: 2, alpha: al });
    } else {
      ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }
  });

  world.bullets.forEach(b => {
    if (usePix) {
      const animName = getPlayerBulletAnim(b);
      if (animName) {
        const anim = getAnim(animName);
        const fk = anim.frames[bulletTickFrame % anim.frames.length];
        const directional = animName === 'proj_pierce' || animName === 'proj_burn';
        const orient = directional ? bulletOrientation(b.vx || 1, b.vy || 0) : { flipX: false, rotation90: 0 };
        drawSprite(ctx, fk, b.x, b.y, { scale: 2, alpha: al, flipX: orient.flipX, rotation90: orient.rotation90 });
        return;
      }
    }
    ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  });

  client.particles.forEach(pt => {
    if (pt.isText) {
      ctx.globalAlpha = Math.min(1, pt.life) * al; ctx.fillStyle = pt.color;
      ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center'; ctx.fillText(pt.text, pt.x, pt.y); ctx.textAlign = 'left';
    } else if (usePix && pt.fxAnim && hasAnim(pt.fxAnim)) {
      const anim = getAnim(pt.fxAnim);
      const frac = 1 - Math.max(0, Math.min(1, pt.life / (pt.maxLife || 0.25)));
      const fi = Math.min(anim.frames.length - 1, Math.floor(frac * anim.frames.length));
      drawSprite(ctx, anim.frames[fi], pt.x, pt.y, { scale: pt.scale || 2, alpha: al });
    } else if (usePix) {
      ctx.globalAlpha = Math.min(1, pt.life * 2) * al;
      ctx.fillStyle = pt.color;
      const sz = pt.size || 4;
      ctx.fillRect(Math.round(pt.x - sz / 2), Math.round(pt.y - sz / 2), sz, sz);
    } else {
      ctx.globalAlpha = pt.life * al; ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.globalAlpha = al;

  world.players.forEach((p, pi) => {
    if (!p) return;
    const ch = CHARS[p.charIdx];
    const pcol = (!client.onlineMatch && pi === 1) ? '#f80' : ch.color;
    if (p.hp <= 0) {
      if (client.onlineMatch) {
        const spec = client.onlineMatch.players?.find(s => s.id === p.id);
        ctx.globalAlpha = 0.35 * al;
        ctx.fillStyle = '#555';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e44'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
        ctx.fillText('☠', p.x, p.y + 4);
        ctx.fillStyle = '#999'; ctx.font = '8px monospace';
        ctx.fillText(spec?.name || p.id, p.x, p.y - p.r - 4);
        ctx.textAlign = 'left';
        ctx.globalAlpha = al;
      }
      return;
    }
    const isNyx = ch.id === 'nyx';
    const flicker = p.invincible > 0 && Math.floor(p.invincible / 0.06) % 2 === 0;
    const nAlpha = (isNyx && p.invincible > 0) ? 0.2 : flicker ? 0.35 : 1;
    ctx.globalAlpha = nAlpha * al;
    if (p.barrier > 0) {
      if (usePix && hasAnim('fx_barrier')) {
        const bAnim = getAnim('fx_barrier');
        drawSprite(ctx, bAnim.frames[bulletTickFrame % bAnim.frames.length], p.x, p.y, { scale: 2, alpha: 0.9 * al });
      } else {
        ctx.strokeStyle = '#88f'; ctx.lineWidth = 2.5; ctx.shadowColor = '#88f'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, 0, Math.PI * 2); ctx.stroke(); ctx.shadowBlur = 0;
      }
    }
    const isLocalAim = client.onlineMatch ? p.id === client.onlineMatch.localPlayerId : pi === 0;
    const aimAngle = isLocalAim
      ? Math.atan2(mouse.y - p.y, mouse.x - p.x)
      : (client.onlineMatch && Number.isFinite(p.aim) ? p.aim : 0);

    const playerAnimName = usePix ? getPlayerAnimName(ch, pi, p) : null;
    if (playerAnimName) {
      const anim = getEntityAnimator(`player_${p.id ?? pi}`, playerAnimName);
      const frameKey = anim.getFrameKey();
      if (hasSprite('shadow_00')) {
        drawSprite(ctx, 'shadow_00', p.x, p.y + p.r - 1, { scale: 2, alpha: 0.72 * al });
      }
      if (frameKey && hasSprite(frameKey)) {
        drawSprite(ctx, frameKey, p.x, p.y + p.r - 1, {
          flipX: Math.cos(aimAngle) < 0,
          scale: 2,
          alpha: nAlpha * al,
          tint: flicker ? '#ffffff' : null,
        });
      }
      // Crisp 2x2 art-pixel electric cyan hitbox core indicator
      ctx.globalAlpha = al;
      ctx.fillStyle = '#24f5ff';
      ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
    } else {
      ctx.fillStyle = pcol; ctx.shadowColor = pcol; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }

    if (client.onlineMatch) {
      const spec = client.onlineMatch.players?.find(s => s.id === p.id);
      const label = p.disconnected ? `⚡ ${spec?.name || p.id}` : (spec?.name || p.id);
      ctx.fillStyle = p.disconnected ? '#fa0' : (p.id === client.onlineMatch.localPlayerId ? '#ff8' : pcol);
      ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
      ctx.fillText(label, p.x, p.y - p.r - 10); ctx.textAlign = 'left';
    } else if (world.isCoop) {
      ctx.fillStyle = pcol; ctx.font = 'bold 8px monospace'; ctx.textAlign = 'center';
      ctx.fillText(pi === 0 ? 'Eos' : 'Nox', p.x, p.y - p.r - 10); ctx.textAlign = 'left';
    }
    ctx.globalAlpha = al;
    if (!playerAnimName) {
      if (isLocalAim) {
        ctx.fillStyle = '#ffffff88'; ctx.beginPath(); ctx.arc(p.x + Math.cos(aimAngle) * 7, p.y + Math.sin(aimAngle) * 7, 3, 0, Math.PI * 2); ctx.fill();
      } else if (client.onlineMatch && Number.isFinite(p.aim)) {
        ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(p.x + Math.cos(p.aim) * 7, p.y + Math.sin(p.aim) * 7, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#111'; ctx.fillRect(p.x - 26, p.y + 14, 52, 5);
    ctx.fillStyle = p.hp / p.maxHp > 0.5 ? '#4c4' : p.hp / p.maxHp > 0.25 ? '#fa0' : '#e44';
    ctx.fillRect(p.x - 26, p.y + 14, 52 * (Math.max(0, p.hp) / p.maxHp), 5);
    if (p.dashCd > 0) {
      ctx.fillStyle = '#0a0a0a'; ctx.fillRect(p.x - 26, p.y + 21, 52, 3);
      ctx.fillStyle = pcol; ctx.fillRect(p.x - 26, p.y + 21, 52 * (1 - p.dashCd / p.dashMaxCd), 3);
    }
  });

  if (room.trapdoor) {
    if (usePix && hasAnim('tile_common_trapdoor')) {
      const tdAnim = getAnim('tile_common_trapdoor');
      const tdKey = tdAnim.frames[Math.floor(nowSec * 4) % tdAnim.frames.length];
      const glow = ctx.createRadialGradient(W / 2, H / 2, 8, W / 2, H / 2, 46);
      glow.addColorStop(0, 'rgba(242, 198, 73, 0.28)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(W / 2 - 46, H / 2 - 46, 92, 92);
      drawSprite(ctx, tdKey, W / 2, H / 2, { scale: 2, alpha: al });
      ctx.fillStyle = '#0b0910'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText('AVANTI', W / 2 + 1, H / 2 + 31);
      ctx.fillStyle = '#f2c649';
      ctx.fillText('AVANTI', W / 2, H / 2 + 30);
      ctx.textAlign = 'left';
    } else {
      const t = Date.now() / 400;
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 28, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = `hsl(${40 + Math.sin(t) * 20},90%,55%)`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 28, 18, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fa0'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.fillText('AVANTI', W / 2, H / 2 + 4); ctx.textAlign = 'left';
    }
  }
  if (usePix) {
    // Ambient biome motes (ash, embers, frost, spores, void wisps) drifting quietly
    drawAmbientBiomeMotes(biomeId, nowSec, al);
    // Subtle dark atmospheric room vignette (keeps center arena bright & crisp)
    const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, W * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(11, 9, 16, 0.36)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }
  if (shook) {
    ctx.restore();
  }
  // Crimson damage flash vignette on local player hurt
  if (ui.dmgFlash > 0) {
    const da = Math.min(0.42, ui.dmgFlash * 1.5);
    const dv = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.65);
    dv.addColorStop(0, 'rgba(0,0,0,0)');
    dv.addColorStop(1, `rgba(255, 56, 56, ${da.toFixed(3)})`);
    ctx.fillStyle = dv;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;
  drawMinimap();
}

function drawHUD() {
  const world = client.world;
  const p = client.onlineMatch
    ? (world.players.find(pl => pl.id === client.onlineMatch.localPlayerId) || world.players[0])
    : world.players[0];
  const p2 = world.players[1];
  const fl = getFloor(world.floorIdx);
  const ch = CHARS[p.charIdx];

  const usePixHud = !ui.useLegacyShapes && isAssetsReady();

  ctx.fillStyle = usePixHud ? '#0b0910' : 'rgba(0,0,0,0.8)'; ctx.fillRect(0, 0, W, 24);
  ctx.fillStyle = usePixHud ? '#7a5216' : 'rgba(255,255,255,0.06)'; ctx.fillRect(0, 23, W, 1);

  const hearts = Math.min(Math.ceil(p.maxHp / 20), 14);
  if (usePixHud && hasSprite('heart_full_00')) {
    for (let i = 0; i < hearts; i++) {
      const f = p.hp >= (i + 1) * 20, hf = !f && p.hp > i * 20;
      const hk = f ? 'heart_full_00' : hf ? 'heart_half_00' : 'heart_empty_00';
      drawSprite(ctx, hk, 6 + i * 18, 4, { scale: 2, pivot: [0, 0] });
    }
    if (hasSprite('coin_00')) drawSprite(ctx, 'coin_00', W / 2 - 134, 4, { scale: 2, pivot: [0, 0] });
    ctx.fillStyle = '#f2c649'; ctx.font = 'bold 12px monospace'; ctx.fillText(`${p.coins}`, W / 2 - 114, 18);
  } else {
    for (let i = 0; i < Math.min(Math.ceil(p.maxHp / 20), 22); i++) {
      const f = p.hp >= (i + 1) * 20, hf = !f && p.hp > i * 20;
      ctx.fillStyle = f ? '#e44' : hf ? '#844' : '#1a1a1a'; ctx.font = '13px monospace';
      ctx.fillText('♥', 4 + i * 14, 17);
    }
    ctx.fillStyle = '#ffd700'; ctx.font = 'bold 11px monospace'; ctx.fillText(`¢${p.coins}`, W / 2 - 120, 16);
  }

  const fi = world.floorIdx, isE = fi > WIN_FLOOR;
  ctx.fillStyle = fl.color; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
  ctx.fillText(isE ? `∞ ${fl.name} ${fi + 1}` : `${fl.name}  ${fi + 1}/${WIN_FLOOR + 1}`, W / 2, 16); ctx.textAlign = 'left';

  ctx.fillStyle = '#988fa3'; ctx.font = '10px monospace'; ctx.fillText(`${ch.name} LV${p.lvl} K:${p.kills}`, W - 166, 16);
  if (usePixHud && hasSprite('ui_dash_ready_00')) {
    drawSprite(ctx, p.dashCd > 0 ? 'ui_dash_cd_00' : 'ui_dash_ready_00', W - 16, 12, { scale: 2 });
  } else {
    ctx.fillStyle = p.dashCd > 0 ? '#444' : '#4af'; ctx.fillText(p.dashCd > 0 ? `↯${p.dashCd.toFixed(1)}` : '↯ ', W - 20, 16);
  }

  if (p.fx.doomed && p.fx.doomed > 0) {
    const rem = Math.max(0, p.fx.doomed);
    ctx.fillStyle = rem < 30 ? '#f44' : '#c0f'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText(`☠${rem.toFixed(0)}s`, W / 2, 16); ctx.textAlign = 'left';
  }

  if (!client.onlineMatch && world.isCoop && p2) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 24, W, 14);
    const h2 = Math.min(Math.ceil(p2.maxHp / 20), 14);
    for (let i = 0; i < h2; i++) {
      ctx.fillStyle = p2.hp >= (i + 1) * 20 ? '#f80' : '#301'; ctx.font = '11px monospace';
      ctx.fillText('♥', 4 + i * 13, 35);
    }
    ctx.fillStyle = '#f80'; ctx.font = '9px monospace'; ctx.fillText('Nox', h2 * 13 + 6, 35);
  } else if (client.onlineMatch && world.players.length > 1) {
    const teammates = world.players.filter(pl => pl && pl.id !== client.onlineMatch.localPlayerId);
    if (teammates.length) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 24, W, 14);
      let tx = 6;
      teammates.forEach(tp => {
        const spec = client.onlineMatch.players?.find(s => s.id === tp.id);
        const name = (spec?.name || tp.id).slice(0, 10);
        const alive = tp.hp > 0;
        const dc = Boolean(tp.disconnected);
        ctx.fillStyle = dc ? '#fa0' : alive ? (CHARS[tp.charIdx]?.color || '#ccc') : '#777';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(`${dc ? '⚡' : alive ? '●' : '☠'} ${name}`, tx, 34);
        tx += 76;
        ctx.fillStyle = '#1a1a1a'; ctx.fillRect(tx, 27, 46, 7);
        ctx.fillStyle = !alive ? '#555' : tp.hp / tp.maxHp > 0.5 ? '#4c4' : tp.hp / tp.maxHp > 0.25 ? '#fa0' : '#e44';
        ctx.fillRect(tx, 27, 46 * Math.max(0, tp.hp / tp.maxHp), 7);
        tx += 58;
      });
    }
  }

  if (client.onlineMatch && netState.reconnecting) {
    ctx.fillStyle = 'rgba(40, 24, 0, 0.85)';
    ctx.fillRect(W / 2 - 200, H / 2 - 14, 400, 28);
    ctx.strokeStyle = '#fa0'; ctx.lineWidth = 1;
    ctx.strokeRect(W / 2 - 200, H / 2 - 14, 400, 28);
    ctx.fillStyle = '#fa0'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText('◌ Connessione persa — riconnessione in corso...', W / 2, H / 2 + 4);
    ctx.textAlign = 'left';
  }

  if (client.onlineMatch && p && p.hp <= 0 && world.status === 'playing') {
    ctx.fillStyle = 'rgba(20, 0, 0, 0.78)';
    ctx.fillRect(W / 2 - 210, H - 46, 420, 20);
    ctx.fillStyle = '#f88';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('☠ SEI CADUTO — Spettatore (rinasci al prossimo piano)', W / 2, H - 33);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = usePixHud ? '#0b0910' : 'rgba(0,0,0,0.72)'; ctx.fillRect(0, H - 22, W, 22);
  ctx.fillStyle = usePixHud ? '#433a54' : 'rgba(255,255,255,0.04)'; ctx.fillRect(0, H - 22, W, 1);
  if (usePixHud && hasSprite('ui_sound_on_00')) {
    drawSprite(ctx, isMuted() ? 'ui_sound_off_00' : 'ui_sound_on_00', 14, H - 11, { scale: 2 });
  }
  ctx.fillStyle = client.onlineMatch ? '#9ef266' : '#6c627d'; ctx.font = '9px monospace';
  const muteIcon = isMuted() ? 'MUTE' : 'SFX';
  const hint = client.onlineMatch
    ? `${client.onlineMatch.code} · T:${client.onlineMatch.lastServerTick || 0}${netState.pingMs !== null ? ` · ${netState.pingMs}MS` : ''} · ${world.players.length}P · [F2] ART · [F3] DBG${netSim.enabled ? ' · LAG' : ''}`
    : world.isCoop
      ? `WASD+SHIFT=EOS · FRECCE+ENTER=NOX · TAB=INV · [F2] ART`
      : `WASD:MUOVI · SHIFT:DASH · TAB:INV · E:COMPRA · [F2] ART · [V] ${muteIcon}`;
  ctx.fillText(hint, usePixHud ? 28 : 6, H - 7);

  if (p.inv.length) {
    const mx = Math.min(p.inv.length, 14), sx = W - mx * 21 - 4;
    p.inv.slice(-mx).forEach((en, i) => {
      const def = en.def, rar = RARITY[def.rar || 'common'];
      if (usePixHud) {
        const fk = getRarityFrameKey(def.rar);
        const ik = getItemSpriteKey(def);
        if (fk) drawSprite(ctx, fk, sx + i * 21 + 10, H - 11, { scale: 1 });
        if (ik) drawSprite(ctx, ik, sx + i * 21 + 10, H - 11, { scale: 1 });
        if (en.count > 1) { ctx.fillStyle = '#ffffff'; ctx.font = '8px monospace'; ctx.textAlign = 'right'; ctx.fillText(String(en.count), sx + i * 21 + 19, H - 2); }
      } else {
        ctx.fillStyle = rar.glow + '55'; ctx.fillRect(sx + i * 17, H - 19, 15, 15);
        ctx.fillStyle = def.color; ctx.font = '10px monospace'; ctx.textAlign = 'center'; ctx.fillText(def.icon || '?', sx + i * 17 + 7, H - 8);
        if (en.count > 1) { ctx.fillStyle = '#fff'; ctx.font = '6px monospace'; ctx.textAlign = 'right'; ctx.fillText(en.count, sx + i * 17 + 15, H - 4); }
      }
    });
    ctx.textAlign = 'left';
  }

  const room = world.map[world.currentRoom];
  if (room && room.type === 'boss') {
    const boss = room.enemies.find(e => e.isBoss);
    if (boss && boss.hp > 0) {
      const bw = W * 0.56;
      const bx = Math.round(W / 2 - bw / 2);
      const by = world.isCoop ? 50 : 40;
      const usePixBar = !ui.useLegacyShapes && isAssetsReady();

      if (usePixBar) {
        const bid = getBossSpriteId(boss) || 'slime';
        const iconKey = `boss_${bid}_icon_00`;
        // Ceremonial dark-ink & gold-framed pixel boss bar
        ctx.fillStyle = '#0b0910';
        ctx.fillRect(bx - 4, by - 4, bw + 8, 20);
        ctx.strokeStyle = '#c48a20';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx - 2, by - 2, bw + 4, 16);
        ctx.fillStyle = '#2b0d14';
        ctx.fillRect(bx, by, bw, 12);
        const fillW = Math.round(bw * Math.max(0, boss.hp / boss.maxHp));
        const enraged = boss.hp < boss.maxHp * 0.5;
        ctx.fillStyle = boss.frozen > 0 ? '#45c4e0' : boss.poisoned > 0 ? '#52b043' : (enraged ? '#ff2478' : '#ff3838');
        ctx.fillRect(bx, by, fillW, 12);
        ctx.fillStyle = boss.frozen > 0 ? '#9ef5ff' : boss.poisoned > 0 ? '#9ef266' : '#f57e27';
        ctx.fillRect(bx, by, fillW, 3);
        if (hasSprite(iconKey)) {
          drawSprite(ctx, iconKey, bx - 22, by + 6, { scale: 2 });
        }
        ctx.fillStyle = '#0b0910'; ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${boss.bossName || 'BOSS'}  ${Math.ceil(boss.hp)}/${boss.maxHp}`, W / 2 + 1, by + 11);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`${boss.bossName || 'BOSS'}  ${Math.ceil(boss.hp)}/${boss.maxHp}`, W / 2, by + 10);
        ctx.textAlign = 'left';
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 14);
        ctx.strokeStyle = '#f80'; ctx.lineWidth = 1; ctx.strokeRect(bx - 2, by - 2, bw + 4, 14);
        ctx.fillStyle = boss.frozen > 0 ? '#8ff' : boss.poisoned > 0 ? '#4f4' : '#c00';
        ctx.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 10);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
        ctx.fillText(`${boss.bossName || 'BOSS'} - ${Math.ceil(boss.hp)}/${boss.maxHp}`, W / 2, by + 9);
        ctx.textAlign = 'left';
      }
    }
  }
}

function drawBossIntro() {
  const bi = client.bossIntro;
  if (!bi || ui.useLegacyShapes || !isAssetsReady()) return;
  const elapsed = bi.maxT - bi.t;
  const fadeIn = Math.min(1, elapsed / 0.25);
  const fadeOut = Math.min(1, bi.t / 0.4);
  const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
  const slide = Math.round((1 - fadeIn) * 60);

  ctx.save();
  ctx.globalAlpha = alpha;
  const ry = Math.round(H / 2 - 58);
  const rh = 112;
  // Dramatic dark ink cinema ribbon
  ctx.fillStyle = 'rgba(11, 9, 16, 0.88)';
  ctx.fillRect(0, ry, W, rh);
  ctx.fillStyle = '#c48a20';
  ctx.fillRect(0, ry, W, 3);
  ctx.fillRect(0, ry + rh - 3, W, 3);
  ctx.fillStyle = '#ff2478';
  ctx.fillRect(0, ry + 5, W, 2);
  ctx.fillRect(0, ry + rh - 7, W, 2);

  // Boss 64x64 pixel portrait framed on left of banner
  const sprKey = hasSprite(`boss_${bi.bossId}_idle_00`) ? `boss_${bi.bossId}_idle_00` : 'boss_slime_idle_00';
  if (hasSprite(sprKey)) {
    drawSprite(ctx, sprKey, Math.round(W / 2 - 135 - slide), ry + 98, { scale: 2 });
  }

  ctx.textAlign = 'left';
  const tx = Math.round(W / 2 - 52 + slide);
  ctx.fillStyle = '#ff2478';
  ctx.font = 'bold 12px monospace';
  ctx.fillText('⚠ GUARDIANO DEL PIANO', tx, ry + 42);
  ctx.fillStyle = '#0b0910';
  ctx.font = 'bold 26px monospace';
  ctx.fillText((bi.bossName || 'BOSS').toUpperCase(), tx + 2, ry + 76);
  ctx.fillStyle = '#f2c649';
  ctx.fillText((bi.bossName || 'BOSS').toUpperCase(), tx, ry + 74);
  ctx.restore();
}

function drawMsg() {
  const m = client.world.msg;
  ctx.globalAlpha = Math.min(1, m.t);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - 200, H / 2 - 26, 400, 24);
  ctx.fillStyle = m.color; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
  ctx.fillText(m.text, W / 2, H / 2 - 8);
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function drawMinimap() {
  const world = client.world;
  const S = 12, pad = 5, hw = 9, ox = W - pad - hw * S, oy = 24 + pad + (world.isCoop ? 14 : 0);
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(ox - 3, oy - 3, hw * S + 6, hw * S + 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1; ctx.strokeRect(ox - 3, oy - 3, hw * S + 6, hw * S + 6);
  const revealAll = world.players.some(p => p && p.fx.mapReveal);
  for (const k of Object.keys(world.map)) {
    const r = world.map[k];
    if (!r.visited && !revealAll) continue;
    const [gx, gy] = k.split(',').map(Number);
    const rx = ox + (gx + 4) * S, ry = oy + (gy + 4) * S;
    let col = r.cleared ? '#1f4a1f' : '#2a2a2a';
    if (k === world.currentRoom) col = '#ffffff';
    else if (r.type === 'boss') col = r.cleared ? '#5a1a1a' : '#c03';
    else if (r.type === 'treasure') col = r.cleared ? '#1a3a1a' : '#3a8a3a';
    else if (r.type === 'shop') col = r.cleared ? '#3a2a00' : '#c87000';
    else if (r.type === 'curse') col = '#5a1a8a';
    ctx.fillStyle = col; ctx.fillRect(rx + 1, ry + 1, S - 2, S - 2);
    ctx.fillStyle = '#3a3a3a';
    if (r.doors[0]) ctx.fillRect(rx + S / 2 - 2, ry - 1, 4, 3);
    if (r.doors[2]) ctx.fillRect(rx + S / 2 - 2, ry + S - 2, 4, 3);
    if (r.doors[1]) ctx.fillRect(rx + S - 2, ry + S / 2 - 2, 3, 4);
    if (r.doors[3]) ctx.fillRect(rx - 1, ry + S / 2 - 2, 3, 4);
  }
}

function drawInventory() {
  const world = client.world;
  const p = ui.invTarget === 2 && world.players[1] ? world.players[1] : world.players[0];
  const ch = CHARS[p.charIdx];
  ctx.fillStyle = '#04040a'; ctx.fillRect(0, 0, W, H); scanlines();
  ctx.fillStyle = 'rgba(255,255,255,0.025)'; ctx.fillRect(0, 0, W, 26);
  ctx.textAlign = 'center';
  ctx.fillStyle = ch.color; ctx.font = 'bold 13px monospace'; ctx.fillText(`INVENTARIO — ${ch.name}`, W / 2, 17);
  if (world.isCoop) { ctx.fillStyle = '#555'; ctx.font = '9px monospace'; ctx.fillText('[Q] cambia', W / 2 - 160, 17); }
  ctx.fillStyle = '#444'; ctx.font = '9px monospace'; ctx.textAlign = 'right'; ctx.fillText('[TAB] chiudi', W - 6, 17); ctx.textAlign = 'left';

  const sx = 8, sy = 32;
  ctx.fillStyle = 'rgba(255,255,255,0.025)'; roundRect(sx, sy, 182, H - sy - 8, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1; roundRect(sx, sy, 182, H - sy - 8, 5); ctx.stroke();
  ctx.fillStyle = '#555'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText('STATISTICHE', sx + 91, sy + 14); ctx.textAlign = 'left';

  [
    ['HP', `${Math.ceil(p.hp)}/${p.maxHp}`, '#4c4'], ['Danno', p.dmg, '#f84'], ['Velocità', p.spd, '#8cf'],
    ['Fuoco', `${(1 / p.fr).toFixed(1)}/s`, '#fc4'], ['Livello', p.lvl, '#ff0'], ['Uccisi', p.kills, '#aaa'],
    ['Monete', `¢${p.coins}`, '#ffd700'], ['Stanze', world.roomsVisited, '#aaa'],
    ['Tempo', `${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`, '#aaa'],
  ].forEach(([k, v, c], i) => {
    ctx.fillStyle = '#444'; ctx.font = '9px monospace'; ctx.fillText(k, sx + 8, sy + 28 + i * 21);
    ctx.fillStyle = c; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'right'; ctx.fillText(v, sx + 174, sy + 28 + i * 21); ctx.textAlign = 'left';
  });

  ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(sx, sy + 220, 182, 44, 4); ctx.fill();
  ctx.fillStyle = ch.color; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText(`◆ ${ch.passive}`, sx + 91, sy + 234);
  ctx.fillStyle = '#666'; ctx.font = '9px monospace'; ctx.fillText(ch.pdesc, sx + 91, sy + 248); ctx.textAlign = 'left';

  const fxKeys = Object.entries(p.fx).filter(([, v]) => v && v !== false);
  if (fxKeys.length || p.barrier) {
    let ey = sy + 275; ctx.fillStyle = '#555'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText('EFFETTI', sx + 91, ey); ctx.textAlign = 'left'; ey += 12;
    const ec = { poison: '#6f4', freeze: '#8ff', explode: '#f90', burn: '#f84', vampire: '#a00', double: '#ff8', homing: '#f8c', aura: '#f0f', cursed: '#c0f', wrath: '#f44', lust: '#f8a', inverted: '#aaa', magnet: '#48f' };
    if (p.barrier) { ctx.fillStyle = '#88f'; ctx.font = '9px monospace'; ctx.fillText(`◈ Barriera x${p.barrier}`, sx + 8, ey); ey += 13; }
    fxKeys.forEach(([k]) => { if (!ec[k]) return; ctx.fillStyle = ec[k]; ctx.font = '9px monospace'; ctx.fillText(`• ${k}`, sx + 8, ey); ey += 13; });
  }

  const cols = 6, cs = 52, gx = 198, gy = 32;
  ctx.fillStyle = 'rgba(255,255,255,0.015)'; roundRect(gx, gy, cols * cs + 14, H - gy - 8, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1; roundRect(gx, gy, cols * cs + 14, H - gy - 8, 5); ctx.stroke();
  ctx.fillStyle = '#444'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText(`OGGETTI — ${p.inv.length}`, gx + (cols * cs + 14) / 2, gy + 12); ctx.textAlign = 'left';
  if (!p.inv.length) { ctx.fillStyle = '#2a2a2a'; ctx.font = '11px monospace'; ctx.textAlign = 'center'; ctx.fillText('Nessun oggetto raccolto.', gx + (cols * cs + 14) / 2, H / 2); ctx.textAlign = 'left'; }

  const usePixInv = !ui.useLegacyShapes && isAssetsReady();
  p.inv.forEach((entry, i) => {
    const co = i % cols, ro = Math.floor(i / cols);
    const ix = gx + 6 + co * cs, iy = gy + 20 + ro * cs - ui.invScroll;
    if (iy < gy || iy > H - 20) return;
    const def = entry.def, rar = RARITY[def.rar || 'common'];
    const hov = mouse.x >= ix && mouse.x <= ix + cs - 4 && mouse.y >= iy && mouse.y <= iy + cs - 4;
    if (usePixInv) {
      ctx.fillStyle = hov ? '#272133' : '#181421';
      ctx.fillRect(ix, iy, cs - 4, cs - 4);
      const fk = getRarityFrameKey(def.rar);
      const ik = getItemSpriteKey(def);
      if (fk) drawSprite(ctx, fk, ix + (cs - 4) / 2, iy + (cs - 4) / 2, { scale: 2 });
      if (ik) drawSprite(ctx, ik, ix + (cs - 4) / 2, iy + (cs - 4) / 2, { scale: 2 });
      if (hov) { ctx.strokeStyle = '#fff5cc'; ctx.lineWidth = 2; ctx.strokeRect(ix + 1, iy + 1, cs - 6, cs - 6); }
      if (entry.count > 1) { ctx.fillStyle = '#ffffff'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'right'; ctx.fillText(`x${entry.count}`, ix + cs - 7, iy + cs - 7); }
    } else {
      ctx.fillStyle = hov ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.02)';
      const rg = hex6(rar.glow);
      ctx.strokeStyle = hov ? rar.color : rg + '44'; ctx.lineWidth = hov ? 1.5 : 1;
      ctx.beginPath(); roundRect(ix, iy, cs - 4, cs - 4, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = def.color; ctx.shadowColor = rar.glow; ctx.shadowBlur = hov ? 12 : 4; ctx.font = '18px monospace'; ctx.textAlign = 'center'; ctx.fillText(def.icon || '?', ix + (cs - 4) / 2, iy + 24); ctx.shadowBlur = 0;
      ctx.fillStyle = rar.color; ctx.beginPath(); ctx.arc(ix + 5, iy + 5, 3, 0, Math.PI * 2); ctx.fill();
      if (entry.count > 1) { ctx.fillStyle = '#fff'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'right'; ctx.fillText(`x${entry.count}`, ix + cs - 6, iy + cs - 6); }
    }
    ctx.textAlign = 'left';
  });

  if (ui.invHover) {
    const en = ui.invHover, def = en.def, rar = RARITY[def.rar || 'common'];
    const tx = Math.min(mouse.x + 14, W - 210), ty = Math.max(6, Math.min(mouse.y - 92, H - 100));
    ctx.fillStyle = '#0b0910'; ctx.fillRect(tx, ty, 206, 92);
    ctx.strokeStyle = rar.color; ctx.lineWidth = 2; ctx.strokeRect(tx, ty, 206, 92);
    const ik = usePixInv ? getItemSpriteKey(def) : null;
    if (ik) drawSprite(ctx, ik, tx + 22, ty + 24, { scale: 2 });
    const textX = ik ? tx + 42 : tx + 10;
    ctx.fillStyle = def.color; ctx.font = 'bold 12px monospace'; ctx.fillText(def.name, textX, ty + 20);
    ctx.fillStyle = rar.color; ctx.font = 'bold 9px monospace'; ctx.fillText(rar.label.toUpperCase(), textX, ty + 33);
    ctx.fillStyle = '#d6ced9'; ctx.font = '10px monospace';
    const words = def.desc.split(' '); let line = '', ly = ty + 52;
    words.forEach(w => { const t = line + w + ' '; if (ctx.measureText(t).width > 186 && line) { ctx.fillText(line.trim(), tx + 10, ly); line = w + ' '; ly += 13; } else line = t; });
    if (line) ctx.fillText(line.trim(), tx + 10, ly);
    if (en.count > 1) { ctx.fillStyle = '#988fa3'; ctx.font = '8px monospace'; ctx.fillText(`x${en.count} — stackabile`, tx + 10, ty + 84); }
  }

  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(gx, H - 20, cols * cs + 14, 18);
  [['■ Comune', '#aaa'], ['■ Raro', '#4af'], ['■ Leggendario', '#fa0'], ['■ Maledetto', '#c0f']].forEach(([t, c], i) => {
    ctx.fillStyle = c; ctx.font = '8px monospace'; ctx.fillText(t, gx + 6 + i * 88, H - 8);
  });
}

function drawEndlessChoice() {
  const world = client.world;
  ctx.fillStyle = '#060608'; ctx.fillRect(0, 0, W, H); stars(); scanlines();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff0'; ctx.font = 'bold 42px monospace'; ctx.shadowColor = '#ff0'; ctx.shadowBlur = 24;
  ctx.fillText('HAI VINTO!', W / 2, H / 2 - 96); ctx.shadowBlur = 0;
  ctx.fillStyle = '#fa0'; ctx.font = '14px monospace'; ctx.fillText(`Tutti i ${WIN_FLOOR + 1} piani sconfitti!`, W / 2, H / 2 - 62);
  const p = world.players[0], ch = CHARS[world.charIdx];
  ctx.fillStyle = ch.color; ctx.font = 'bold 12px monospace';
  ctx.fillText(`${ch.icon} ${ch.name}  ·  Uccisi: ${p.kills}  ·  Lvl ${p.lvl}  ·  Oggetti: ${p.inv.length}`, W / 2, H / 2 - 34);
  const opts = [
    ['∞ Continua in Endless', 'I piani continuano a scalare, senza fine.', H / 2 + 10, '#c0f'],
    ['■ Torna al menu', 'Celebra la vittoria e ricomincia.', H / 2 + 80, '#666'],
  ];
  opts.forEach(([lbl, sub, by, col]) => {
    const hov = mouse.x >= W / 2 - 150 && mouse.x <= W / 2 + 150 && mouse.y >= by && mouse.y <= by + 56;
    ctx.fillStyle = hov ? col + '22' : 'rgba(0,0,0,0.45)'; ctx.strokeStyle = hov ? col : col + '44'; ctx.lineWidth = hov ? 2 : 1;
    roundRect(W / 2 - 150, by, 300, 56, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = hov ? '#fff' : col; ctx.font = 'bold 15px monospace'; ctx.fillText(lbl, W / 2, by + 22);
    ctx.fillStyle = '#555'; ctx.font = '10px monospace'; ctx.fillText(sub, W / 2, by + 40);
  });
  ctx.textAlign = 'left';
}

function drawPause() {
  ctx.fillStyle = 'rgba(0,0,0,0.82)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.fillStyle = '#e8c060'; ctx.font = 'bold 30px monospace'; ctx.shadowColor = '#c84'; ctx.shadowBlur = 14;
  ctx.fillText('PAUSA', W / 2, H / 2 - 16); ctx.shadowBlur = 0;
  [['[P] / [Esc]', 'riprendi'], ['[F5]', 'salva run'], ['[F9]', 'carica run'], ['[R]', 'ricomincia'], ['[M]', 'menu']].forEach(([k, v], i) => {
    ctx.fillStyle = '#666'; ctx.font = '12px monospace'; ctx.fillText(`${k}  ${v}`, W / 2, H / 2 + 6 + i * 18);
  });
  ctx.textAlign = 'left';
}

function drawGameOver() {
  const world = client.world;
  ctx.fillStyle = '#050002'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = `rgba(140,0,0,${0.04 + Math.sin(Date.now() / 450 + i) * 0.025})`;
    ctx.fillRect(0, i * (H / 20), W, H / 20);
  }
  scanlines();
  ctx.textAlign = 'center'; ctx.fillStyle = '#e22'; ctx.font = 'bold 48px monospace'; ctx.shadowColor = '#e22'; ctx.shadowBlur = 22;
  ctx.fillText('SEI MORTO', W / 2, H / 2 - 62); ctx.shadowBlur = 0;
  const p = world.players[0], ch = CHARS[world.charIdx];
  ctx.fillStyle = ch.color; ctx.font = 'bold 13px monospace'; ctx.fillText(`${ch.icon} ${ch.name}`, W / 2, H / 2 - 22);
  ctx.fillStyle = '#777'; ctx.font = '12px monospace';
  const fi = world.floorIdx + 1, isE = world.floorIdx > WIN_FLOOR;
  ctx.fillText(`Piani: ${fi}${isE ? ' (Endless)' : ` / ${WIN_FLOOR + 1}`}  ·  Uccisi: ${p.kills}  ·  Lvl ${p.lvl}`, W / 2, H / 2 + 6);
  ctx.fillText(`Oggetti: ${p.inv.length}  ·  Monete: ¢${world.totalCoins}  ·  ${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`, W / 2, H / 2 + 26);
  const sc = getSaveScores(), bestTime = Math.max(0, Math.floor(sc.bestTime || 0));
  ctx.fillStyle = '#666'; ctx.font = '10px monospace';
  ctx.fillText(`Record — Piano: ${sc.bestFloor} · Uccisi: ${sc.bestKills} · Tempo: ${Math.floor(bestTime / 60)}:${String(bestTime % 60).padStart(2, '0')} · Run: ${sc.totalRuns}`, W / 2, H / 2 + 44);
  ctx.fillStyle = '#c84'; ctx.font = 'bold 14px monospace'; ctx.fillText('[Invio] Riprova  ·  [Esc] Menu', W / 2, H / 2 + 66);
  ctx.textAlign = 'left';
}

function drawHitboxOverlay() {
  const world = client.world;
  if (!world) return;
  const room = world.map[world.currentRoom];
  if (!room) return;

  ctx.save();
  ctx.lineWidth = 1;
  // Room walkable wall bounds
  ctx.strokeStyle = 'rgba(152, 143, 163, 0.45)';
  ctx.strokeRect(WALL, WALL, W - WALL * 2, H - WALL * 2);

  // Players (cyan)
  for (const p of world.players) {
    if (!p || p.hp <= 0) continue;
    ctx.strokeStyle = '#24f5ff';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#24f5ff';
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
  }
  // Enemies (magenta)
  for (const e of room.enemies) {
    ctx.strokeStyle = '#ff2478';
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.stroke();
  }
  // Player bullets (gold)
  ctx.strokeStyle = '#ffb82e';
  for (const b of world.bullets) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
  // Enemy bullets (signal red)
  ctx.strokeStyle = '#ff3838';
  for (const b of world.eBullets) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
  // Items & trapdoor (gold)
  ctx.strokeStyle = '#f0bf42';
  for (const it of room.items) {
    ctx.beginPath(); ctx.arc(it.x, it.y, it.r, 0, Math.PI * 2); ctx.stroke();
  }
  if (room.trapdoor) {
    ctx.beginPath(); ctx.ellipse(W / 2, H / 2, 28, 18, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function drawDebugOverlay() {
  drawHitboxOverlay();
  const match = client.onlineMatch;
  const pred = getPredictionStats();
  const bufLen = getInterpBufferLength();
  const scaleLabel = Number.isInteger(view.pixelScale) ? `${view.pixelScale}x` : `${view.pixelScale.toFixed(2)}x`;
  const lines = [
    `DEBUG [F3] · MODE: ${match ? `ONLINE (${match.code})` : 'LOCAL'} · HITBOXES ON`,
    `RENDER [F2]: ${ui.useLegacyShapes ? 'LEGACY SHAPES' : 'PIXEL ART'} | SCALE: ${scaleLabel} (${canvas.width}x${canvas.height})`,
    `FPS: ${client.fx.fps} (${client.fx.frameMs.toFixed(1)}ms) | FX POOL: ${client.particles.length}/180`,
    `ATLAS: ${assetsState.status.toUpperCase()} (${assetsState.frameCount}f / ${assetsState.animCount}a)`,
    `PING: ${netState.pingMs !== null ? `${netState.pingMs} ms` : '—'}  |  TICK: ${match ? match.lastServerTick : (client.world?.tick ?? 0)}`,
    `SNAP: ${netState.lastSnapBytes} B  |  INTERP BUF: ${bufLen}  |  EV: ${match ? match.eventCount || 0 : 0}`,
    `UNCONFIRMED INPUTS: ${pred.pendingCount} | PRED ERR: avg ${pred.avgErrorPx.toFixed(1)}px`,
    `LAG SIM [F4]: ${netSim.enabled ? `ON (${netSim.delayMs}ms ±${netSim.jitterMs}, ${(netSim.lossRate * 100).toFixed(0)}% loss)` : 'OFF'}`,
  ];
  const x = 8, y = 30, w = 380, h = lines.length * 14 + 12;
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
  roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 192, 96, 0.45)';
  ctx.lineWidth = 1;
  roundRect(x, y, w, h, 4);
  ctx.stroke();
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#e8c060' : (i === 1 ? (ui.useLegacyShapes ? '#fa0' : '#24f5ff') : (i === 6 && netSim.enabled ? '#fa0' : '#cfd8dc'));
    ctx.fillText(line, x + 8, y + 15 + i * 14);
  });
  ctx.restore();
}

function drawAchievementToast() {
  const toast = client.achToast;
  if (!toast) return;
  const alpha = Math.min(1, toast.t, (4.2 - toast.t) * 3 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  const bw = 340, bh = 44, bx = W / 2 - bw / 2, by = 32;
  const usePix = !ui.useLegacyShapes && isAssetsReady();
  ctx.fillStyle = usePix ? '#181421' : 'rgba(16, 12, 4, 0.92)';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = '#f2c649';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, bw, bh);
  if (usePix && hasSprite('ui_trophy_00')) {
    drawSprite(ctx, 'ui_trophy_00', bx + 22, by + 22, { scale: 2 });
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c649';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(`OBIETTIVO: ${toast.label}`, W / 2 + (usePix ? 10 : 0), by + 18);
  ctx.fillStyle = '#d6ced9';
  ctx.font = '9px monospace';
  const sub = toast.reward ? `${toast.desc} (+${toast.reward.ref})` : toast.desc;
  ctx.fillText(sub, W / 2 + (usePix ? 10 : 0), by + 34);
  ctx.restore();
  ctx.textAlign = 'left';
}
