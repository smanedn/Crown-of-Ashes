import { W, H, WALL, DP, DIR } from '../../shared/constants.js';
import { dist2 } from '../../shared/math.js';
import { CHARS, RARITY, getFloor } from '../../shared/data.js';
import { ctx, mouse, ui, client } from '../state.js';
import { isAssetsReady, hasAnim, hasSprite, getAnim, drawSprite } from '../assets.js';
import { roundRect } from '../utils.js';
import { getSetting, COLORBLIND_BULLETS } from '../settings.js';
import {
  BIOME_LIGHT,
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
} from './effects.js';
import { drawMinimap } from './hud.js';

export function drawGame() {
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
  const cbPal = COLORBLIND_BULLETS[getSetting('colorBlindPalette')];
  const hcBullets = Boolean(getSetting('highContrastBullets'));

  world.eBullets.forEach(b => {
    if (cbPal || hcBullets) {
      const col = cbPal ? cbPal.enemy : (b.color || '#ff3838');
      const r = b.r + (hcBullets ? 1.5 : 0);
      ctx.fillStyle = '#0b0910';
      ctx.beginPath(); ctx.arc(b.x, b.y, r + 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cbPal ? cbPal.enemyCore : '#ffffff';
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(2, r * 0.48), 0, Math.PI * 2); ctx.fill();
    } else if (usePix && (hasAnim('proj_boss') || hasAnim('proj_enemy'))) {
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
    if (cbPal) {
      ctx.fillStyle = '#0b0910';
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cbPal.player;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      return;
    }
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
      // Crisp hitbox indicator respecting showHitbox setting ('off' | 'slow' | 'always')
      const hbMode = getSetting('showHitbox');
      if (hbMode === 'always' || (hbMode === 'slow' && (p.dashing > 0 || p.invincible > 0))) {
        ctx.globalAlpha = al;
        ctx.strokeStyle = '#24f5ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#24f5ff';
        ctx.fillRect(Math.round(p.x - 2), Math.round(p.y - 2), 4, 4);
      } else if (hbMode === 'off') {
        // Subtle 2x2 center pixel kept minimal when off
        ctx.globalAlpha = 0.45 * al;
        ctx.fillStyle = '#24f5ff';
        ctx.fillRect(Math.round(p.x - 1), Math.round(p.y - 1), 2, 2);
      }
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
  // Crimson damage flash vignette on local player hurt (respects flashIntensity & reduceMotion)
  const flashMode = getSetting('reduceMotion') ? 'off' : getSetting('flashIntensity');
  if (ui.dmgFlash > 0 && flashMode !== 'off') {
    const fScale = flashMode === 'low' ? 0.45 : 1.0;
    const da = Math.min(0.42, ui.dmgFlash * 1.5) * fScale;
    const dv = ctx.createRadialGradient(W / 2, H / 2, H * 0.28, W / 2, H / 2, W * 0.65);
    dv.addColorStop(0, 'rgba(0,0,0,0)');
    dv.addColorStop(1, `rgba(255, 56, 56, ${da.toFixed(3)})`);
    ctx.fillStyle = dv;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.globalAlpha = 1;
  if (getSetting('showMinimap')) drawMinimap();
}

