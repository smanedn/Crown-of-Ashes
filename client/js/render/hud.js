import { W, H, WIN_FLOOR } from '../../shared/constants.js';
import { CHARS, RARITY, getFloor } from '../../shared/data.js';
import { ctx, ui, client } from '../state.js';
import { isAssetsReady, hasSprite, drawSprite } from '../assets.js';
import { netState, netSim } from '../net.js';
import { isMuted } from '../audio.js';
import { getSetting, getSettings, formatKeyLabel } from '../settings.js';
import { pickInfoTarget, layoutInfoCard } from '../itemInfo.js';
import { getBossSpriteId, getItemSpriteKey, getRarityFrameKey } from './effects.js';

export function drawHUD() {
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
  const largeText = Boolean(getSetting('largeText'));
  const hudFootSize = largeText ? 11 : 9;
  ctx.fillStyle = client.onlineMatch ? '#9ef266' : '#6c627d'; ctx.font = `${hudFootSize}px monospace`;
  const muteIcon = isMuted() ? 'MUTE' : 'SFX';
  const kMove = `${formatKeyLabel(getSetting('keyMoveUp'))}${formatKeyLabel(getSetting('keyMoveLeft'))}${formatKeyLabel(getSetting('keyMoveDown'))}${formatKeyLabel(getSetting('keyMoveRight'))}`;
  const kDash = formatKeyLabel(getSetting('keyDash'));
  const kInv = formatKeyLabel(getSetting('keyInventory'));
  const kInt = formatKeyLabel(getSetting('keyInteract'));
  const kMut = formatKeyLabel(getSetting('keyMute'));
  const hint = client.onlineMatch
    ? `${client.onlineMatch.code} · T:${client.onlineMatch.lastServerTick || 0}${netState.pingMs !== null ? ` · ${netState.pingMs}MS` : ''} · ${world.players.length}P · [F2] ART · [F3] DBG${netSim.enabled ? ' · LAG' : ''}`
    : world.isCoop
      ? `${kMove}+${kDash}=EOS · FRECCE+ENTER=NOX · ${kInv}=INV · [F2] ART`
      : `${kMove}:MUOVI · ${kDash}:DASH · ${kInv}:INV · ${kInt}:USA · [${kMut}] ${muteIcon}`;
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


export function drawBossIntro() {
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


export function drawMsg() {
  const m = client.world.msg;
  ctx.globalAlpha = Math.min(1, m.t);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(W / 2 - 200, H / 2 - 26, 400, 24);
  ctx.fillStyle = m.color; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
  ctx.fillText(m.text, W / 2, H / 2 - 8);
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}


export function drawMinimap() {
  const world = client.world;
  const S = 12, pad = 5, hw = 9, ox = W - pad - hw * S, oy = 24 + pad + (world.isCoop ? 14 : 0);
  const boxSize = hw * S;
  const half = Math.floor(hw / 2);
  const [cx, cy] = (world.currentRoom || '0,0').split(',').map(Number);

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(ox - 3, oy - 3, boxSize + 6, boxSize + 6);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 1; ctx.strokeRect(ox - 3, oy - 3, boxSize + 6, boxSize + 6);

  // Strictly clip minimap rooms inside the frame (fixes 23.3% overflow on wide floors)
  ctx.beginPath();
  ctx.rect(ox, oy, boxSize, boxSize);
  ctx.clip();

  const revealAll = world.players.some(p => p && p.fx.mapReveal);
  for (const k of Object.keys(world.map)) {
    const r = world.map[k];
    if (!r.visited && !revealAll) continue;
    const [gx, gy] = k.split(',').map(Number);
    const rx = ox + (gx - cx + half) * S;
    const ry = oy + (gy - cy + half) * S;
    if (rx + S < ox || rx > ox + boxSize || ry + S < oy || ry > oy + boxSize) continue;
    let col = r.cleared ? '#1f4a1f' : '#2a2a2a';
    if (k === world.currentRoom) col = '#ffffff';
    else if (r.type === 'boss') col = r.cleared ? '#5a1a1a' : '#c03';
    else if (r.type === 'treasure') col = r.cleared ? '#1a3a1a' : '#3a8a3a';
    else if (r.type === 'shop') col = r.cleared ? '#3a2a00' : '#c87000';
    else if (r.type === 'curse') col = '#5a1a8a';
    else if (r.type === 'keyroom' || r.type === 'bigkeyroom') col = '#c48a20';
    else if (r.type === 'challenge') col = r.cleared ? '#4a3020' : '#b84020';
    ctx.fillStyle = col; ctx.fillRect(rx + 1, ry + 1, S - 2, S - 2);
    ctx.fillStyle = '#3a3a3a';
    if (r.doors[0]) ctx.fillRect(rx + S / 2 - 2, ry - 1, 4, 3);
    if (r.doors[2]) ctx.fillRect(rx + S / 2 - 2, ry + S - 2, 4, 3);
    if (r.doors[1]) ctx.fillRect(rx + S - 2, ry + S / 2 - 2, 3, 4);
    if (r.doors[3]) ctx.fillRect(rx - 1, ry + S / 2 - 2, 3, 4);
  }
  ctx.restore();
}


export function drawAchievementToast() {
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

export function drawFpsPingBadge() {
  const ping = netState.pingMs !== null ? ` · ${netState.pingMs}MS` : '';
  const txt = `${client.fx.fps} FPS (${client.fx.frameMs.toFixed(1)}MS)${ping}`;
  const w = Math.max(128, txt.length * 7 + 14);
  const x = W - w - 6;
  const y = 28;
  ctx.save();
  ctx.fillStyle = 'rgba(11, 9, 16, 0.8)';
  ctx.fillRect(x, y, w, 16);
  ctx.strokeStyle = '#433a54';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, 16);
  ctx.fillStyle = client.fx.fps >= 55 ? '#9ef266' : client.fx.fps >= 35 ? '#f2c649' : '#ff3838';
  ctx.font = 'bold 9px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(txt, x + w / 2, y + 11);
  ctx.restore();
}


export function drawItemInfoCard() {
  const world = client.world;
  if (!world) return;
  const p = client.onlineMatch
    ? (world.players.find(pl => pl && pl.id === client.onlineMatch.localPlayerId) || world.players[0])
    : world.players[0];
  if (!p || p.hp <= 0) return;

  const settings = getSettings();
  const target = pickInfoTarget(world, p, settings, ui.infoHoldActive);
  if (!target || !target.def) return;

  const def = target.def;
  const rar = RARITY[def.rar || 'common'] || RARITY.common;
  const isCursed = def.rar === 'cursed';
  const isPressE = settings.pickupMode === 'press_e' || p.autoPickup === false;
  const large = Boolean(settings.largeText);
  const box = layoutInfoCard(
    target,
    { w: W, h: H, topMargin: 28, bottomMargin: 26, cardW: large ? 244 : 216 },
    { player: p, eBullets: world.eBullets, pressE: isPressE }
  );

  const usePixCard = !ui.useLegacyShapes && isAssetsReady();
  ctx.save();
  // Dark ink card frame with rarity accent border
  ctx.fillStyle = 'rgba(11, 9, 16, 0.93)';
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = rar.color;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = '#272133';
  ctx.lineWidth = 1;
  ctx.strokeRect(box.x + 2, box.y + 2, box.w - 4, box.h - 4);

  // Item sprite framed in ui_frame_<rar>_00
  const fk = usePixCard ? getRarityFrameKey(def.rar) : null;
  const ik = usePixCard ? getItemSpriteKey(def) : null;
  if (fk) drawSprite(ctx, fk, box.x + 24, box.y + 26, { scale: 2 });
  if (ik) drawSprite(ctx, ik, box.x + 24, box.y + 26, { scale: 2 });

  const textX = ik ? box.x + 48 : box.x + 10;
  ctx.textAlign = 'left';
  ctx.fillStyle = rar.color;
  ctx.font = `bold ${large ? 12 : 11}px monospace`;
  ctx.fillText(def.name, textX, box.y + 18);

  const stackLabel = def.stack === false ? 'UNICO' : 'STACK';
  ctx.fillStyle = '#988fa3';
  ctx.font = `bold ${large ? 9 : 8}px monospace`;
  ctx.fillText(`${rar.label.toUpperCase()} · ${stackLabel}`, textX, box.y + 31);

  // Wrapped description
  ctx.fillStyle = '#e8e2ec';
  ctx.font = `${large ? 11 : 10}px monospace`;
  const maxTextW = box.w - 20;
  const words = (def.desc || '').split(' ');
  let line = '';
  let ly = box.y + 52;
  for (let i = 0; i < words.length; i++) {
    const testLine = line + words[i] + ' ';
    if (ctx.measureText(testLine).width > maxTextW && line) {
      ctx.fillText(line.trim(), box.x + 10, ly);
      line = words[i] + ' ';
      ly += large ? 14 : 12;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line.trim(), box.x + 10, ly);
    ly += large ? 15 : 13;
  }

  // Cursed warning line
  if (isCursed) {
    ctx.fillStyle = '#ff2478';
    ctx.font = `bold ${large ? 9 : 8}px monospace`;
    ctx.fillText('! ATTENZIONE: OGGETTO MALEDETTO !', box.x + 10, Math.min(box.y + box.h - (target.kind === 'shop' || isPressE ? 20 : 8), ly + 2));
  }

  // Action prompt (shop price/buy or floor Press-E pickup)
  const kInt = formatKeyLabel(settings.keyInteract);
  if (target.kind === 'shop') {
    const canBuy = p.coins >= target.price;
    ctx.fillStyle = canBuy ? '#f2c649' : '#ff3838';
    ctx.font = `bold ${large ? 10 : 9}px monospace`;
    ctx.fillText(`[${kInt}] COMPRA — ${target.price} MONETE`, box.x + 10, box.y + box.h - 8);
  } else if (isPressE) {
    ctx.fillStyle = '#9ef266';
    ctx.font = `bold ${large ? 10 : 9}px monospace`;
    ctx.fillText(`[${kInt}] RACCOGLI`, box.x + 10, box.y + box.h - 8);
  }

  ctx.restore();
}
