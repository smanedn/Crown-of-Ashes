/**
 * Crown of Ashes — Pixel-Art Settings Screen UI (`ui.scene = 'settings'`)
 *
 * - 5 Tabs: AUDIO, VIDEO, GIOCO, COMANDI, ACCESSO
 * - Full Keyboard, Mouse (hover/click/wheel), and Gamepad navigation
 * - Live preview on audio sliders, video toggles, and accessibility options
 * - Interactive key rebinding with duplicate rejection & Escape reservation
 */

import { W, H } from '../shared/constants.js';
import { ctx, mouse, ui } from './state.js';
import {
  SETTINGS_TABS,
  getSetting,
  setSetting,
  rebindSettingKey,
  resetSettings,
  formatKeyLabel,
} from './settings.js';
import { sfxMenuMove, sfxMenuConfirm, sfxMenuBack, sfxToggle } from './audio.js';
import { syncLobbyUi } from './lobbyUi.js';

const VISIBLE_ROWS = 9;
const ROW_H = 38;
const PANEL_X = 44;
const PANEL_Y = 78;
const PANEL_W = W - 88;
const PANEL_H = VISIBLE_ROWS * ROW_H + 16;

export const settingsUiState = {
  tabIdx: 0,
  rowIdx: 0,          // 0..items.length-1, items.length = Reset, items.length+1 = Back
  scrollOffset: 0,
  capturingKey: null, // actionKey string while waiting for keypress
  feedback: null,     // { text, color, until }
};

function setFeedback(text, color = '#9ef266', durationMs = 2200) {
  settingsUiState.feedback = { text, color, until: performance.now() + durationMs };
}

export function openSettings(returnTo = 'menu', initialTab = 0) {
  ui.returnTo = returnTo;
  ui.scene = 'settings';
  settingsUiState.tabIdx = Math.max(0, Math.min(SETTINGS_TABS.length - 1, initialTab));
  settingsUiState.rowIdx = 0;
  settingsUiState.scrollOffset = 0;
  settingsUiState.capturingKey = null;
  settingsUiState.feedback = null;
  syncLobbyUi();
  sfxMenuConfirm();
}

export function closeSettings() {
  settingsUiState.capturingKey = null;
  ui.scene = ui.returnTo || 'menu';
  syncLobbyUi();
  sfxMenuBack();
}

function getCurrentTab() {
  return SETTINGS_TABS[settingsUiState.tabIdx] || SETTINGS_TABS[0];
}

function ensureRowVisible() {
  const tab = getCurrentTab();
  if (settingsUiState.rowIdx >= tab.items.length) return;
  if (settingsUiState.rowIdx < settingsUiState.scrollOffset) {
    settingsUiState.scrollOffset = settingsUiState.rowIdx;
  } else if (settingsUiState.rowIdx >= settingsUiState.scrollOffset + VISIBLE_ROWS) {
    settingsUiState.scrollOffset = settingsUiState.rowIdx - VISIBLE_ROWS + 1;
  }
}

export function switchSettingsTab(deltaOrAbs, isAbsolute = false) {
  const n = SETTINGS_TABS.length;
  settingsUiState.tabIdx = isAbsolute
    ? ((deltaOrAbs % n) + n) % n
    : (settingsUiState.tabIdx + deltaOrAbs + n) % n;
  settingsUiState.rowIdx = 0;
  settingsUiState.scrollOffset = 0;
  settingsUiState.capturingKey = null;
  sfxMenuMove();
}

function adjustItem(item, dir) {
  if (!item) return;
  const cur = getSetting(item.key);
  if (item.type === 'toggle') {
    const next = !cur;
    setSetting(item.key, next);
    sfxToggle(next);
  } else if (item.type === 'slider') {
    const step = item.step || 5;
    const next = Math.max(item.min, Math.min(item.max, cur + dir * step));
    if (next !== cur) {
      setSetting(item.key, next);
      // Live audio preview when adjusting volume sliders
      sfxMenuMove();
    }
  } else if (item.type === 'select') {
    const idx = item.options.findIndex(([v]) => v === cur);
    const nextIdx = (idx + dir + item.options.length) % item.options.length;
    setSetting(item.key, item.options[nextIdx][0]);
    sfxMenuMove();
  } else if (item.type === 'key') {
    settingsUiState.capturingKey = item.key;
    setFeedback(`Premi un tasto per "${item.label}" (Esc annulla)`, '#f2c649', 6000);
    sfxMenuConfirm();
  }
}

export function handleSettingsAction(action) {
  const tab = getCurrentTab();
  const totalRows = tab.items.length + 2; // items + Reset + Back

  if (settingsUiState.capturingKey) {
    if (action === 'back') {
      settingsUiState.capturingKey = null;
      setFeedback('Assegnazione annullata.', '#988fa3', 1400);
      sfxMenuBack();
    }
    return;
  }

  if (action === 'up') {
    settingsUiState.rowIdx = (settingsUiState.rowIdx - 1 + totalRows) % totalRows;
    ensureRowVisible();
    sfxMenuMove();
  } else if (action === 'down') {
    settingsUiState.rowIdx = (settingsUiState.rowIdx + 1) % totalRows;
    ensureRowVisible();
    sfxMenuMove();
  } else if (action === 'left') {
    if (settingsUiState.rowIdx < tab.items.length) {
      adjustItem(tab.items[settingsUiState.rowIdx], -1);
    } else if (settingsUiState.rowIdx === tab.items.length + 1) {
      settingsUiState.rowIdx = tab.items.length;
      sfxMenuMove();
    }
  } else if (action === 'right') {
    if (settingsUiState.rowIdx < tab.items.length) {
      adjustItem(tab.items[settingsUiState.rowIdx], 1);
    } else if (settingsUiState.rowIdx === tab.items.length) {
      settingsUiState.rowIdx = tab.items.length + 1;
      sfxMenuMove();
    }
  } else if (action === 'tabPrev') {
    switchSettingsTab(-1);
  } else if (action === 'tabNext') {
    switchSettingsTab(1);
  } else if (action === 'confirm') {
    if (settingsUiState.rowIdx < tab.items.length) {
      adjustItem(tab.items[settingsUiState.rowIdx], 1);
    } else if (settingsUiState.rowIdx === tab.items.length) {
      resetSettings();
      setFeedback('Impostazioni ripristinate ai valori predefiniti.', '#9ef266');
      sfxMenuBack();
    } else {
      closeSettings();
    }
  } else if (action === 'back') {
    closeSettings();
  }
}

export function handleSettingsKeydown(e) {
  const k = e.key;
  if (settingsUiState.capturingKey) {
    e.preventDefault();
    if (k === 'Escape') {
      settingsUiState.capturingKey = null;
      setFeedback('Assegnazione annullata.', '#988fa3', 1400);
      sfxMenuBack();
      return true;
    }
    const res = rebindSettingKey(settingsUiState.capturingKey, k);
    if (res.ok) {
      settingsUiState.capturingKey = null;
      setFeedback(`Tasto assegnato: [${formatKeyLabel(res.value)}]`, '#9ef266');
      sfxMenuConfirm();
    } else {
      setFeedback(res.error || 'Tasto non valido.', '#ff3838');
      sfxMenuBack();
    }
    return true;
  }

  if (k === 'Escape') { closeSettings(); return true; }
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { handleSettingsAction('up'); return true; }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { handleSettingsAction('down'); return true; }
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { handleSettingsAction('left'); return true; }
  if (k === 'ArrowRight' || k === 'd' || k === 'D') { handleSettingsAction('right'); return true; }
  if (k === 'Enter' || k === ' ') { e.preventDefault(); handleSettingsAction('confirm'); return true; }
  if (k === 'q' || k === 'Q' || k === 'PageUp') { handleSettingsAction('tabPrev'); return true; }
  if (k === 'e' || k === 'E' || k === 'PageDown') { handleSettingsAction('tabNext'); return true; }
  if (k >= '1' && k <= '5') { switchSettingsTab(Number(k) - 1, true); return true; }
  return false;
}

export function handleSettingsWheel(deltaY) {
  const tab = getCurrentTab();
  const maxScroll = Math.max(0, tab.items.length - VISIBLE_ROWS);
  if (maxScroll <= 0) return;
  settingsUiState.scrollOffset = Math.max(0, Math.min(maxScroll, settingsUiState.scrollOffset + Math.sign(deltaY)));
}

export function handleSettingsClick(mx, my) {
  if (settingsUiState.capturingKey) {
    settingsUiState.capturingKey = null;
    setFeedback('Assegnazione annullata.', '#988fa3', 1400);
    sfxMenuBack();
    return;
  }

  // 1) Tabs bar
  const tabW = 118;
  const tabGap = 8;
  const tabsTotalW = SETTINGS_TABS.length * tabW + (SETTINGS_TABS.length - 1) * tabGap;
  const tabsX0 = Math.round(W / 2 - tabsTotalW / 2);
  const tabY = 44;
  for (let i = 0; i < SETTINGS_TABS.length; i++) {
    const tx = tabsX0 + i * (tabW + tabGap);
    if (mx >= tx && mx <= tx + tabW && my >= tabY && my <= tabY + 24) {
      switchSettingsTab(i, true);
      return;
    }
  }

  // 2) Visible option rows
  const tab = getCurrentTab();
  const visibleCount = Math.min(VISIBLE_ROWS, tab.items.length - settingsUiState.scrollOffset);
  for (let vi = 0; vi < visibleCount; vi++) {
    const idx = settingsUiState.scrollOffset + vi;
    const item = tab.items[idx];
    const ry = PANEL_Y + 8 + vi * ROW_H;
    if (mx >= PANEL_X + 10 && mx <= PANEL_X + PANEL_W - 18 && my >= ry && my <= ry + ROW_H - 4) {
      settingsUiState.rowIdx = idx;
      const ctrlX = PANEL_X + PANEL_W - 236;
      const ctrlW = 200;
      if (item.type === 'slider' && mx >= ctrlX && mx <= ctrlX + ctrlW) {
        const ratio = Math.max(0, Math.min(1, (mx - ctrlX) / ctrlW));
        const rawVal = item.min + ratio * (item.max - item.min);
        const step = item.step || 5;
        const snapped = Math.round(rawVal / step) * step;
        setSetting(item.key, snapped);
        sfxMenuMove();
      } else if (item.type === 'select' && mx >= ctrlX && mx < ctrlX + ctrlW / 2) {
        adjustItem(item, -1);
      } else {
        adjustItem(item, 1);
      }
      return;
    }
  }

  // 3) Bottom buttons: Reset & Back
  const btnY = PANEL_Y + PANEL_H + 16;
  const resetX = W / 2 - 224;
  const backX = W / 2 + 24;
  if (mx >= resetX && mx <= resetX + 200 && my >= btnY && my <= btnY + 30) {
    resetSettings();
    setFeedback('Impostazioni ripristinate ai valori predefiniti.', '#9ef266');
    sfxMenuBack();
    return;
  }
  if (mx >= backX && mx <= backX + 200 && my >= btnY && my <= btnY + 30) {
    closeSettings();
  }
}

export function drawSettings() {
  // Dark ink backdrop
  ctx.fillStyle = '#0b0910';
  ctx.fillRect(0, 0, W, H);

  // Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c649';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('— IMPOSTAZIONI —', W / 2, 28);

  // Tabs bar
  const tabW = 118;
  const tabGap = 8;
  const tabsTotalW = SETTINGS_TABS.length * tabW + (SETTINGS_TABS.length - 1) * tabGap;
  const tabsX0 = Math.round(W / 2 - tabsTotalW / 2);
  const tabY = 44;

  for (let i = 0; i < SETTINGS_TABS.length; i++) {
    const t = SETTINGS_TABS[i];
    const tx = tabsX0 + i * (tabW + tabGap);
    const active = i === settingsUiState.tabIdx;
    const hov = mouse.x >= tx && mouse.x <= tx + tabW && mouse.y >= tabY && mouse.y <= tabY + 24;
    ctx.fillStyle = active ? '#272133' : hov ? '#1f1a29' : '#14101c';
    ctx.fillRect(tx, tabY, tabW, 24);
    ctx.strokeStyle = active ? '#f2c649' : hov ? '#c48a20' : '#433a54';
    ctx.lineWidth = active ? 2 : 1;
    ctx.strokeRect(tx, tabY, tabW, 24);
    ctx.fillStyle = active ? '#fff5cc' : hov ? '#f2c649' : '#988fa3';
    ctx.font = (active ? 'bold ' : '') + '10px monospace';
    ctx.fillText(`${i + 1} ${t.label}`, tx + tabW / 2, tabY + 16);
  }

  // Main pixel-framed panel
  ctx.fillStyle = '#14101c';
  ctx.fillRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
  ctx.strokeStyle = '#7a5216';
  ctx.lineWidth = 2;
  ctx.strokeRect(PANEL_X, PANEL_Y, PANEL_W, PANEL_H);
  ctx.strokeStyle = '#c48a20';
  ctx.lineWidth = 1;
  ctx.strokeRect(PANEL_X + 3, PANEL_Y + 3, PANEL_W - 6, PANEL_H - 6);

  const tab = getCurrentTab();
  const visibleCount = Math.min(VISIBLE_ROWS, tab.items.length - settingsUiState.scrollOffset);
  const ctrlX = PANEL_X + PANEL_W - 236;
  const ctrlW = 200;

  for (let vi = 0; vi < visibleCount; vi++) {
    const idx = settingsUiState.scrollOffset + vi;
    const item = tab.items[idx];
    const ry = PANEL_Y + 8 + vi * ROW_H;
    const selected = idx === settingsUiState.rowIdx;
    const hov = mouse.x >= PANEL_X + 10 && mouse.x <= PANEL_X + PANEL_W - 18 && myIn(mouse.y, ry, ry + ROW_H - 4);
    const val = getSetting(item.key);

    ctx.fillStyle = selected ? '#272133' : hov ? '#1c1726' : '#181421';
    ctx.fillRect(PANEL_X + 10, ry, PANEL_W - 28, ROW_H - 4);
    ctx.strokeStyle = selected ? '#f2c649' : '#2e273b';
    ctx.lineWidth = selected ? 2 : 1;
    ctx.strokeRect(PANEL_X + 10, ry, PANEL_W - 28, ROW_H - 4);

    // Label
    ctx.textAlign = 'left';
    ctx.fillStyle = selected ? '#fff5cc' : '#d6ced9';
    ctx.font = (selected ? 'bold ' : '') + '11px monospace';
    ctx.fillText(item.label, PANEL_X + 22, ry + 21);

    // Control widget
    if (item.type === 'toggle') {
      const boxW = 84;
      const boxX = ctrlX + ctrlW - boxW;
      ctx.fillStyle = val ? '#234a26' : '#2b1822';
      ctx.fillRect(boxX, ry + 6, boxW, 22);
      ctx.strokeStyle = val ? '#9ef266' : '#ff3838';
      ctx.lineWidth = 1;
      ctx.strokeRect(boxX, ry + 6, boxW, 22);
      ctx.textAlign = 'center';
      ctx.fillStyle = val ? '#9ef266' : '#ff8a8a';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(val ? 'ATTIVO' : 'OFF', boxX + boxW / 2, ry + 20);
    } else if (item.type === 'slider') {
      const ratio = (val - item.min) / Math.max(1, item.max - item.min);
      const barW = ctrlW - 52;
      const barY = ry + 13;
      ctx.fillStyle = '#0b0910';
      ctx.fillRect(ctrlX, barY, barW, 8);
      ctx.fillStyle = selected ? '#f2c649' : '#45c4e0';
      ctx.fillRect(ctrlX, barY, Math.round(barW * ratio), 8);
      ctx.strokeStyle = '#6c627d';
      ctx.lineWidth = 1;
      ctx.strokeRect(ctrlX, barY, barW, 8);
      // Knob
      const kx = ctrlX + Math.round(barW * ratio) - 3;
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(kx, barY - 3, 6, 14);
      // Value text
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f2c649';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`${val}${item.suffix || ''}`, ctrlX + ctrlW, ry + 21);
    } else if (item.type === 'select') {
      const opt = item.options.find(([v]) => v === val) || item.options[0];
      ctx.fillStyle = '#0b0910';
      ctx.fillRect(ctrlX, ry + 6, ctrlW, 22);
      ctx.strokeStyle = selected ? '#45c4e0' : '#433a54';
      ctx.lineWidth = 1;
      ctx.strokeRect(ctrlX, ry + 6, ctrlW, 22);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#45c4e0';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(`< ${opt[1].toUpperCase()} >`, ctrlX + ctrlW / 2, ry + 20);
    } else if (item.type === 'key') {
      const capturing = settingsUiState.capturingKey === item.key;
      const boxW = 140;
      const boxX = ctrlX + ctrlW - boxW;
      ctx.fillStyle = capturing ? '#3b2c0a' : '#0b0910';
      ctx.fillRect(boxX, ry + 6, boxW, 22);
      ctx.strokeStyle = capturing ? '#f2c649' : '#627d9e';
      ctx.lineWidth = capturing ? 2 : 1;
      ctx.strokeRect(boxX, ry + 6, boxW, 22);
      ctx.textAlign = 'center';
      ctx.fillStyle = capturing ? '#f2c649' : '#fff5cc';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(capturing ? 'PREMI TASTO...' : `[${formatKeyLabel(val)}]`, boxX + boxW / 2, ry + 20);
    }
  }

  // Scrollbar for long tabs (e.g. Controls)
  if (tab.items.length > VISIBLE_ROWS) {
    const sbX = PANEL_X + PANEL_W - 12;
    const sbY = PANEL_Y + 8;
    const sbH = PANEL_H - 16;
    ctx.fillStyle = '#0b0910';
    ctx.fillRect(sbX, sbY, 6, sbH);
    const thumbH = Math.max(24, Math.round(sbH * (VISIBLE_ROWS / tab.items.length)));
    const maxScroll = tab.items.length - VISIBLE_ROWS;
    const thumbY = sbY + Math.round((sbH - thumbH) * (settingsUiState.scrollOffset / maxScroll));
    ctx.fillStyle = '#c48a20';
    ctx.fillRect(sbX, thumbY, 6, thumbH);
  }

  // Bottom buttons: Reset & Back
  const btnY = PANEL_Y + PANEL_H + 16;
  const resetX = W / 2 - 224;
  const backX = W / 2 + 24;
  const resetSel = settingsUiState.rowIdx === tab.items.length;
  const backSel = settingsUiState.rowIdx === tab.items.length + 1;
  const resetHov = mouse.x >= resetX && mouse.x <= resetX + 200 && myIn(mouse.y, btnY, btnY + 30);
  const backHov = mouse.x >= backX && mouse.x <= backX + 200 && myIn(mouse.y, btnY, btnY + 30);

  drawActionButton(resetX, btnY, 200, 30, 'RIPRISTINA PREDEFINITI', resetSel || resetHov, '#ff8a8a', '#7a2626');
  drawActionButton(backX, btnY, 200, 30, 'INDIETRO [ESC]', backSel || backHov, '#f2c649', '#7a5216');

  // Inline feedback banner
  if (settingsUiState.feedback && performance.now() < settingsUiState.feedback.until) {
    ctx.fillStyle = '#181421';
    ctx.fillRect(W / 2 - 240, H - 56, 480, 22);
    ctx.strokeStyle = settingsUiState.feedback.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(W / 2 - 240, H - 56, 480, 22);
    ctx.textAlign = 'center';
    ctx.fillStyle = settingsUiState.feedback.color;
    ctx.font = 'bold 10px monospace';
    ctx.fillText(settingsUiState.feedback.text, W / 2, H - 41);
  }

  // Footer controls hint
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6c627d';
  ctx.font = '9px monospace';
  ctx.fillText('SU/GIU NAVIGA · SX/DX REGOLA · [1-5]/[Q][E] SCHEDE · [INVIO] MODIFICA · [ESC] TORNA', W / 2, H - 10);
  ctx.textAlign = 'left';
}

function myIn(y, min, max) {
  return y >= min && y <= max;
}

function drawActionButton(x, y, w, h, label, active, hiCol, loCol) {
  ctx.fillStyle = active ? '#272133' : '#181421';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = active ? hiCol : loCol;
  ctx.lineWidth = active ? 2 : 1;
  ctx.strokeRect(x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = active ? '#fff5cc' : hiCol;
  ctx.font = (active ? 'bold ' : '') + '11px monospace';
  ctx.fillText(label, x + w / 2, y + 19);
}
