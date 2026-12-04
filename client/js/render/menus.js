import { W, H, WIN_FLOOR } from '../../shared/constants.js';
import { dist2 } from '../../shared/math.js';
import { CHARS, RARITY } from '../../shared/data.js';
import { ctx, mouse, ui, client } from '../state.js';
import { assetsState, isAssetsReady, hasAnim, hasSprite, drawSprite } from '../assets.js';
import { roundRect } from '../utils.js';
import { hasSavedRun, getSaveScores } from '../save.js';
import { getSetting, formatKeyLabel } from '../settings.js';
import { getMenuActions, getPauseActions } from '../input.js';
import {
  getEntityAnimator,
  getCharSpriteId,
  getItemSpriteKey,
  getRarityFrameKey,
  scanlines,
  stars,
  hex6,
  _ashParts,
  _updateAsh,
} from './effects.js';

export function drawAssetLoader() {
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


export function drawMenu() {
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
  const menuActs = getMenuActions();
  const menuLabels = {
    Continua: 'Continua',
    Gioca: '▶ Gioca',
    Online: 'Online',
    Impostazioni: 'Impostazioni',
    Guida: '? Guida',
  };

  menuActs.forEach((btn, idx) => {
    const by = btn.y;
    const bh = btn.h || 32;
    const lbl = menuLabels[btn.label] || btn.label;
    const hov = ui.scene === 'menu' && (
      (mouse.x >= W / 2 - 84 && mouse.x <= W / 2 + 84 && mouse.y >= by && mouse.y <= by + bh) ||
      (ui.menuIdx % menuActs.length) === idx
    );
    if (usePix) {
      ctx.fillStyle = hov ? '#272133' : '#181421';
      ctx.fillRect(W / 2 - 84, by, 168, bh);
      ctx.strokeStyle = hov ? '#f2c649' : '#7a5216';
      ctx.lineWidth = 2;
      ctx.strokeRect(W / 2 - 84, by, 168, bh);
    } else {
      ctx.fillStyle = hov ? 'rgba(232,192,96,0.13)' : 'rgba(0,0,0,0.5)';
      ctx.strokeStyle = hov ? '#e8c060' : '#4a3820';
      ctx.lineWidth = hov ? 1.5 : 1;
      roundRect(W / 2 - 80, by, 160, bh, 4); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = hov ? '#fff5cc' : '#f2c649';
    ctx.font = (hov ? 'bold ' : '') + '13px monospace';
    ctx.fillText(lbl, W / 2, by + Math.round(bh * 0.68));
  });

  ctx.fillStyle = '#627d9e'; ctx.font = '10px monospace';
  if (hasSave) {
    ctx.fillText('[C] Continua · [O] Online · [I] Impostazioni · [G] Guida', W / 2, H / 2 + 138);
  } else {
    ctx.fillText('[Invio] Gioca · [O] Online · [I] Impostazioni · [G] Guida', W / 2, H / 2 + 138);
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


export function drawCharSel() {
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

export function drawGuide() {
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


export function drawInventory() {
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
    const fxMeta = {
      poison: ['#6f4', 'Veleno'], freeze: ['#8ff', 'Gelo'], explode: ['#f90', 'Esplosivo'],
      burn: ['#f84', 'Fuoco'], vampire: ['#e44', 'Vampiro'], double: ['#ff8', 'Doppio colpo'],
      homing: ['#f8c', 'Cercante'], aura: ['#f0f', 'Aura'], cursed: ['#c0f', 'Maledetto'],
      wrath: ['#f44', 'Ira'], lust: ['#f8a', 'Lussuria'], inverted: ['#aaa', 'Invertito'],
      magnet: ['#48f', 'Magnete'], regen: ['#9ef266', 'Rigenerazione'], reflect: ['#aef', 'Riflesso'],
      bossDmg: ['#f48', 'Danno Boss'], crit: ['#f2c649', 'Critico'], chronoDash: ['#4df', 'Dash Crono'],
      plagueDash: ['#6a4', 'Dash Piaga'], voidAbsorb: ['#88f', 'Assorbi Vuoto'],
    };
    if (p.barrier) { ctx.fillStyle = '#88f'; ctx.font = '9px monospace'; ctx.fillText(`Barriera x${p.barrier}`, sx + 8, ey); ey += 13; }
    fxKeys.forEach(([k]) => {
      const m = fxMeta[k];
      if (!m || ey > H - 14) return;
      ctx.fillStyle = m[0]; ctx.font = '9px monospace'; ctx.fillText(`- ${m[1]}`, sx + 8, ey); ey += 13;
    });
  }

  const cols = 6, cs = 52, gx = 198, gy = 32;
  const gridH = H - gy - 118;
  ctx.fillStyle = 'rgba(255,255,255,0.015)'; roundRect(gx, gy, cols * cs + 14, gridH, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1; roundRect(gx, gy, cols * cs + 14, gridH, 5); ctx.stroke();
  ctx.fillStyle = '#444'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText(`OGGETTI — ${p.inv.length}`, gx + (cols * cs + 14) / 2, gy + 12); ctx.textAlign = 'left';
  if (!p.inv.length) { ctx.fillStyle = '#2a2a2a'; ctx.font = '11px monospace'; ctx.textAlign = 'center'; ctx.fillText('Nessun oggetto raccolto.', gx + (cols * cs + 14) / 2, gy + gridH / 2); ctx.textAlign = 'left'; }

  const usePixInv = !ui.useLegacyShapes && isAssetsReady();
  const selIdx = p.inv.length > 0 ? Math.max(0, Math.min(p.inv.length - 1, ui.invSelIdx || 0)) : -1;
  p.inv.forEach((entry, i) => {
    const co = i % cols, ro = Math.floor(i / cols);
    const ix = gx + 6 + co * cs, iy = gy + 20 + ro * cs - ui.invScroll;
    if (iy < gy + 14 || iy + cs - 4 > gy + gridH - 2) return;
    const def = entry.def, rar = RARITY[def.rar || 'common'];
    const hov = i === selIdx || (mouse.x >= ix && mouse.x <= ix + cs - 4 && mouse.y >= iy && mouse.y <= iy + cs - 4);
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

  // Persistent detail pane below inventory grid (usable by keyboard, gamepad, and mouse)
  const detailEn = ui.invHover || (selIdx >= 0 ? p.inv[selIdx] : null);
  const dpY = gy + gridH + 6;
  const dpW = cols * cs + 14;
  const dpH = 84;
  ctx.fillStyle = '#14101c';
  ctx.fillRect(gx, dpY, dpW, dpH);
  ctx.strokeStyle = detailEn ? RARITY[detailEn.def.rar || 'common'].color : '#2e273b';
  ctx.lineWidth = 2;
  ctx.strokeRect(gx, dpY, dpW, dpH);

  if (detailEn) {
    const def = detailEn.def, rar = RARITY[def.rar || 'common'];
    const fk = usePixInv ? getRarityFrameKey(def.rar) : null;
    const ik = usePixInv ? getItemSpriteKey(def) : null;
    if (fk) drawSprite(ctx, fk, gx + 28, dpY + 34, { scale: 2 });
    if (ik) drawSprite(ctx, ik, gx + 28, dpY + 34, { scale: 2 });
    const textX = ik ? gx + 54 : gx + 12;
    ctx.fillStyle = rar.color; ctx.font = 'bold 12px monospace';
    ctx.fillText(def.name, textX, dpY + 20);
    ctx.fillStyle = '#988fa3'; ctx.font = 'bold 9px monospace';
    const stackTag = def.stack === false ? 'UNICO' : `STACKABILE${detailEn.count > 1 ? ` (x${detailEn.count})` : ''}`;
    ctx.fillText(`${rar.label.toUpperCase()} · ${stackTag}`, textX, dpY + 34);
    ctx.fillStyle = '#d6ced9'; ctx.font = `${getSetting('largeText') ? 11 : 10}px monospace`;
    const words = def.desc.split(' '); let line = '', ly = dpY + 52;
    words.forEach(w => {
      const t = line + w + ' ';
      if (ctx.measureText(t).width > dpW - (textX - gx) - 12 && line) {
        ctx.fillText(line.trim(), textX, ly); line = w + ' '; ly += 13;
      } else line = t;
    });
    if (line) ctx.fillText(line.trim(), textX, ly);
  } else {
    ctx.fillStyle = '#6c627d'; ctx.font = '10px monospace'; ctx.textAlign = 'center';
    ctx.fillText('Seleziona un oggetto (Frecce/Mouse) per i dettagli.', gx + dpW / 2, dpY + 46);
    ctx.textAlign = 'left';
  }

  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(gx, H - 20, cols * cs + 14, 18);
  [['■ Comune', '#aaa'], ['■ Raro', '#4af'], ['■ Leggendario', '#fa0'], ['■ Maledetto', '#c0f']].forEach(([t, c], i) => {
    ctx.fillStyle = c; ctx.font = '8px monospace'; ctx.fillText(t, gx + 6 + i * 88, H - 8);
  });
}

export function drawEndlessChoice() {
  const world = client.world;
  ctx.fillStyle = '#060608'; ctx.fillRect(0, 0, W, H); stars(); scanlines();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff0'; ctx.font = 'bold 42px monospace'; ctx.shadowColor = '#ff0'; ctx.shadowBlur = 24;
  ctx.fillText('HAI VINTO!', W / 2, H / 2 - 96); ctx.shadowBlur = 0;
  ctx.fillStyle = '#fa0'; ctx.font = '14px monospace'; ctx.fillText(`Tutti i ${WIN_FLOOR + 1} piani sconfitti!`, W / 2, H / 2 - 62);
  const p = client.onlineMatch
    ? (world.players.find(pl => pl && pl.id === client.onlineMatch.localPlayerId) || world.players[0])
    : world.players[0];
  const ch = CHARS[p?.charIdx ?? world.charIdx] || CHARS[0];
  ctx.fillStyle = ch.color; ctx.font = 'bold 12px monospace';
  ctx.fillText(`${ch.name}  ·  Uccisi: ${p.kills}  ·  Lvl ${p.lvl}  ·  Oggetti: ${p.inv.length}`, W / 2, H / 2 - 34);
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

export function drawPause() {
  ctx.fillStyle = 'rgba(11, 9, 16, 0.86)'; ctx.fillRect(0, 0, W, H);
  const acts = getPauseActions();
  const boxW = 300;
  const boxH = acts.length * 32 + 96;
  const bx = Math.round(W / 2 - boxW / 2);
  const by = Math.round(H / 2 - 112);

  ctx.fillStyle = '#14101c';
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeStyle = '#c48a20';
  ctx.lineWidth = 2;
  ctx.strokeRect(bx, by, boxW, boxH);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c649';
  ctx.font = 'bold 24px monospace';
  ctx.fillText('PAUSA', W / 2, by + 34);
  if (client.onlineMatch) {
    ctx.fillStyle = '#9ef266';
    ctx.font = '9px monospace';
    ctx.fillText('PARTITA ONLINE ATTIVA IN BACKGROUND', W / 2, by + 50);
  }

  const startY = H / 2 - 58;
  acts.forEach((a, i) => {
    const ry = startY + i * 32;
    const hov = (mouse.x >= W / 2 - 120 && mouse.x <= W / 2 + 120 && mouse.y >= ry && mouse.y <= ry + 26) || (ui.pauseIdx % acts.length) === i;
    ctx.fillStyle = hov ? '#272133' : '#181421';
    ctx.fillRect(W / 2 - 120, ry, 240, 26);
    ctx.strokeStyle = hov ? '#f2c649' : '#433a54';
    ctx.lineWidth = hov ? 2 : 1;
    ctx.strokeRect(W / 2 - 120, ry, 240, 26);
    ctx.fillStyle = hov ? '#fff5cc' : '#d6ced9';
    ctx.font = (hov ? 'bold ' : '') + '11px monospace';
    ctx.fillText(`[${a.key}]  ${a.label}`, W / 2, ry + 17);
  });

  // Live current keybindings footer
  const kMove = `${formatKeyLabel(getSetting('keyMoveUp'))}/${formatKeyLabel(getSetting('keyMoveLeft'))}/${formatKeyLabel(getSetting('keyMoveDown'))}/${formatKeyLabel(getSetting('keyMoveRight'))}`;
  const kDash = formatKeyLabel(getSetting('keyDash'));
  const kInt = formatKeyLabel(getSetting('keyInteract'));
  const kInv = formatKeyLabel(getSetting('keyInventory'));
  const kMut = formatKeyLabel(getSetting('keyMute'));
  ctx.fillStyle = '#6c627d';
  ctx.font = '9px monospace';
  ctx.fillText(`COMANDI: ${kMove} · DASH ${kDash} · USA ${kInt} · INV ${kInv} · MUTE ${kMut}`, W / 2, H - 14);
  ctx.textAlign = 'left';
}

export function drawGameOver() {
  const world = client.world;
  ctx.fillStyle = '#050002'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 20; i++) {
    ctx.fillStyle = `rgba(140,0,0,${0.04 + Math.sin(Date.now() / 450 + i) * 0.025})`;
    ctx.fillRect(0, i * (H / 20), W, H / 20);
  }
  scanlines();
  ctx.textAlign = 'center'; ctx.fillStyle = '#e22'; ctx.font = 'bold 48px monospace'; ctx.shadowColor = '#e22'; ctx.shadowBlur = 22;
  ctx.fillText('SEI MORTO', W / 2, H / 2 - 62); ctx.shadowBlur = 0;
  const p = client.onlineMatch
    ? (world.players.find(pl => pl && pl.id === client.onlineMatch.localPlayerId) || world.players[0])
    : world.players[0];
  const ch = CHARS[p?.charIdx ?? world.charIdx] || CHARS[0];
  ctx.fillStyle = ch.color; ctx.font = 'bold 13px monospace'; ctx.fillText(ch.name, W / 2, H / 2 - 22);
  ctx.fillStyle = '#777'; ctx.font = '12px monospace';
  const fi = world.floorIdx + 1, isE = world.floorIdx > WIN_FLOOR;
  ctx.fillText(`Piani: ${fi}${isE ? ' (Endless)' : ` / ${WIN_FLOOR + 1}`}  ·  Uccisi: ${p.kills}  ·  Lvl ${p.lvl}`, W / 2, H / 2 + 6);
  ctx.fillText(`Oggetti: ${p.inv.length}  ·  Monete: ¢${world.totalCoins}  ·  ${Math.floor(world.time / 60)}:${String(Math.floor(world.time % 60)).padStart(2, '0')}`, W / 2, H / 2 + 26);
  const sc = getSaveScores(), bestTime = Math.max(0, Math.floor(sc.bestTime || 0));
  ctx.fillStyle = '#666'; ctx.font = '10px monospace';
  ctx.fillText(`Record — Piano: ${sc.bestFloor} · Uccisi: ${sc.bestKills} · Tempo: ${Math.floor(bestTime / 60)}:${String(bestTime % 60).padStart(2, '0')} · Run: ${sc.totalRuns}`, W / 2, H / 2 + 44);
  if (client.onlineMatch) {
    const mHov = mouse.x >= W / 2 - 90 && mouse.x <= W / 2 + 90 && mouse.y >= H / 2 + 56 && mouse.y <= H / 2 + 86;
    ctx.fillStyle = mHov ? '#272133' : '#181421'; ctx.fillRect(W / 2 - 90, H / 2 + 56, 180, 30);
    ctx.strokeStyle = mHov ? '#f2c649' : '#7a5216'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 90, H / 2 + 56, 180, 30);
    ctx.fillStyle = '#f2c649'; ctx.font = 'bold 12px monospace'; ctx.fillText('[Esc] Torna al Menu', W / 2, H / 2 + 75);
  } else {
    const rHov = mouse.x >= W / 2 - 170 && mouse.x <= W / 2 - 10 && mouse.y >= H / 2 + 56 && mouse.y <= H / 2 + 86;
    const mHov = mouse.x >= W / 2 + 10 && mouse.x <= W / 2 + 170 && mouse.y >= H / 2 + 56 && mouse.y <= H / 2 + 86;
    ctx.fillStyle = rHov ? '#272133' : '#181421'; ctx.fillRect(W / 2 - 170, H / 2 + 56, 160, 30);
    ctx.strokeStyle = rHov ? '#f2c649' : '#7a5216'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 170, H / 2 + 56, 160, 30);
    ctx.fillStyle = '#f2c649'; ctx.font = 'bold 12px monospace'; ctx.fillText('[Invio] Riprova', W / 2 - 90, H / 2 + 75);
    ctx.fillStyle = mHov ? '#272133' : '#181421'; ctx.fillRect(W / 2 + 10, H / 2 + 56, 160, 30);
    ctx.strokeStyle = mHov ? '#f2c649' : '#433a54'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 + 10, H / 2 + 56, 160, 30);
    ctx.fillStyle = '#d6ced9'; ctx.font = 'bold 12px monospace'; ctx.fillText('[Esc] Menu', W / 2 + 90, H / 2 + 75);
  }
  ctx.textAlign = 'left';
}

