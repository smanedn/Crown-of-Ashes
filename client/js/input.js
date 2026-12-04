import { W, H } from '../shared/constants.js';
import { dist2 } from '../shared/math.js';
import { CHARS } from '../shared/data.js';
import { createWorld, nextFloor } from '../shared/sim.js';
import { canvas, view, mouse, keys, ui, client, showClientMsg, generateRunSeed } from './state.js';
import { hasSavedRun, loadSavedRun, saveCurrentRun, deleteSavedRun, recordRunAndClearSave } from './save.js';
import { openOnlineLobby, syncLobbyUi } from './lobbyUi.js';
import { leaveRoom, sendContinueEndless, toggleLagSim } from './net.js';
import { unlockAudio, toggleMute, sfxMenuMove, sfxMenuConfirm, sfxMenuBack, sfxToggle } from './audio.js';
import { getSetting, normalizeKeyValue, isActionKey } from './settings.js';
import { openSettings, handleSettingsKeydown, handleSettingsClick, handleSettingsWheel, handleSettingsAction } from './settingsUi.js';

const gpPrevButtons = { dash: false, interact: false, pause: false, inv: false, confirm: false, back: false, lb: false, rb: false };
let gpLastNavMs = 0;

function getConnectedGamepad() {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) return pads[i];
  }
  return null;
}

function readGamepadInput(fallbackAim, p1, world) {
  const pad = getConnectedGamepad();
  if (!pad) return null;

  const DEADZONE = Math.max(0.05, Math.min(0.5, (Number(getSetting('gamepadDeadzone')) || 25) / 100));
  const aimAssist = Math.max(0, Math.min(1, (Number(getSetting('gamepadAimAssist')) || 0) / 100));
  const swapFireDash = Boolean(getSetting('gamepadSwapFireDash'));

  const ax = pad.axes[0] || 0;
  const ay = pad.axes[1] || 0;
  const rx = pad.axes[2] || 0;
  const ry = pad.axes[3] || 0;

  let mx = Math.abs(ax) > DEADZONE ? (ax > 0 ? 1 : -1) : 0;
  let my = Math.abs(ay) > DEADZONE ? (ay > 0 ? 1 : -1) : 0;
  // D-pad support
  if (pad.buttons[14]?.pressed) mx = -1;
  if (pad.buttons[15]?.pressed) mx = 1;
  if (pad.buttons[12]?.pressed) my = -1;
  if (pad.buttons[13]?.pressed) my = 1;

  const rMag = Math.hypot(rx, ry);
  let aim = rMag > DEADZONE ? Math.atan2(ry, rx) : fallbackAim;

  // Optional gamepad aim assist toward nearest enemy inside cone
  if (aimAssist > 0 && p1 && world && rMag > DEADZONE) {
    const room = world.map[world.currentRoom];
    if (room && room.enemies && room.enemies.length) {
      let bestAngle = null;
      let bestDiff = 0.25 + aimAssist * 0.45;
      for (let i = 0; i < room.enemies.length; i++) {
        const e = room.enemies[i];
        const ea = Math.atan2(e.y - p1.y, e.x - p1.x);
        const diff = Math.abs(Math.atan2(Math.sin(ea - aim), Math.cos(ea - aim)));
        if (diff < bestDiff) {
          bestDiff = diff;
          bestAngle = ea;
        }
      }
      if (bestAngle !== null) {
        const delta = Math.atan2(Math.sin(bestAngle - aim), Math.cos(bestAngle - aim));
        aim += delta * aimAssist * 0.65;
      }
    }
  }

  const rawFireBtn = Boolean(pad.buttons[7]?.pressed || pad.buttons[0]?.pressed);
  const rawDashBtn = Boolean(pad.buttons[6]?.pressed || pad.buttons[4]?.pressed || pad.buttons[1]?.pressed);
  const fire = rMag > 0.35 || (swapFireDash ? rawDashBtn : rawFireBtn);
  const dashNow = swapFireDash ? rawFireBtn : rawDashBtn;

  const interactNow = Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
  const infoHoldNow = Boolean(pad.buttons[3]?.pressed); // Gamepad Y button holds item info
  const pauseNow = Boolean(pad.buttons[9]?.pressed);
  const invNow = Boolean(pad.buttons[8]?.pressed);
  ui.infoHoldActive = infoHoldNow;

  const dash = dashNow && !gpPrevButtons.dash;
  const interact = interactNow && !gpPrevButtons.interact;
  if (pauseNow && !gpPrevButtons.pause && (ui.scene === 'game' || ui.scene === 'pause')) {
    ui.scene = ui.scene === 'game' ? 'pause' : 'game';
  }
  if (invNow && !gpPrevButtons.inv && ui.scene === 'game') {
    ui.showInv = !ui.showInv;
  }

  gpPrevButtons.dash = dashNow;
  gpPrevButtons.interact = interactNow;
  gpPrevButtons.pause = pauseNow;
  gpPrevButtons.inv = invNow;

  return { mx, my, aim, fire, dash, interact, hasAim: rMag > DEADZONE, infoHold: infoHoldNow };
}

/**
 * Full gamepad navigation for all non-gameplay scenes (menu, charsel, guide, pause, gameover, endlesschoice, settings).
 */
export function pollGamepadMenu() {
  const pad = getConnectedGamepad();
  if (!pad) return;

  const now = performance.now();
  const dz = Math.max(0.25, (Number(getSetting('gamepadDeadzone')) || 25) / 100);
  const ax = pad.axes[0] || 0;
  const ay = pad.axes[1] || 0;
  const up = Boolean(pad.buttons[12]?.pressed || ay < -dz);
  const down = Boolean(pad.buttons[13]?.pressed || ay > dz);
  const left = Boolean(pad.buttons[14]?.pressed || ax < -dz);
  const right = Boolean(pad.buttons[15]?.pressed || ax > dz);

  const confirmNow = Boolean(pad.buttons[0]?.pressed); // A
  const backNow = Boolean(pad.buttons[1]?.pressed);    // B
  const lbNow = Boolean(pad.buttons[4]?.pressed);
  const rbNow = Boolean(pad.buttons[5]?.pressed);
  const pauseNow = Boolean(pad.buttons[9]?.pressed);

  const confirm = confirmNow && !gpPrevButtons.confirm;
  const back = backNow && !gpPrevButtons.back;
  const lb = lbNow && !gpPrevButtons.lb;
  const rb = rbNow && !gpPrevButtons.rb;
  const startPress = pauseNow && !gpPrevButtons.pause;

  gpPrevButtons.confirm = confirmNow;
  gpPrevButtons.back = backNow;
  gpPrevButtons.lb = lbNow;
  gpPrevButtons.rb = rbNow;
  gpPrevButtons.pause = pauseNow;

  let dir = null;
  if (now - gpLastNavMs > 175) {
    if (up) dir = 'up';
    else if (down) dir = 'down';
    else if (left) dir = 'left';
    else if (right) dir = 'right';
    if (dir) gpLastNavMs = now;
  }

  if (ui.scene === 'settings') {
    if (dir) handleSettingsAction(dir);
    if (lb) handleSettingsAction('tabPrev');
    if (rb) handleSettingsAction('tabNext');
    if (confirm) handleSettingsAction('confirm');
    if (back || startPress) handleSettingsAction('back');
    return;
  }

  if (ui.scene === 'menu') {
    const acts = getMenuActions();
    if (dir === 'up') { ui.menuIdx = (ui.menuIdx - 1 + acts.length) % acts.length; sfxMenuMove(); }
    if (dir === 'down') { ui.menuIdx = (ui.menuIdx + 1) % acts.length; sfxMenuMove(); }
    if (confirm || startPress) {
      const target = acts[ui.menuIdx % acts.length];
      if (target) { sfxMenuConfirm(); target.act(); }
    }
  } else if (ui.scene === 'charsel') {
    if (dir === 'left') { ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length; sfxMenuMove(); }
    if (dir === 'right') { ui.charSel = (ui.charSel + 1) % CHARS.length; sfxMenuMove(); }
    if (confirm || startPress) { sfxMenuConfirm(); startNewGame(); }
    if (back) { sfxMenuBack(); ui.scene = 'menu'; }
  } else if (ui.scene === 'guide') {
    if (lb) { ui.guideTab = (ui.guideTab + 2) % 3; sfxMenuMove(); }
    if (rb) { ui.guideTab = (ui.guideTab + 1) % 3; sfxMenuMove(); }
    if (ui.guideTab === 2 && dir === 'left') { ui.guideCharPage = Math.max(0, ui.guideCharPage - 1); sfxMenuMove(); }
    if (ui.guideTab === 2 && dir === 'right') { ui.guideCharPage = Math.min(Math.ceil(CHARS.length / 2) - 1, ui.guideCharPage + 1); sfxMenuMove(); }
    if (back || confirm) { sfxMenuBack(); ui.scene = 'menu'; }
  } else if (ui.scene === 'pause' && client.world) {
    const acts = getPauseActions();
    if (dir === 'up') { ui.pauseIdx = (ui.pauseIdx - 1 + acts.length) % acts.length; sfxMenuMove(); }
    if (dir === 'down') { ui.pauseIdx = (ui.pauseIdx + 1) % acts.length; sfxMenuMove(); }
    if (confirm) { const a = acts[ui.pauseIdx % acts.length]; if (a) a.act(); }
    if (back || startPress) { sfxMenuBack(); ui.scene = 'game'; }
  } else if (ui.scene === 'gameover' && client.world) {
    if (confirm && !client.onlineMatch) { sfxMenuConfirm(); startNewGame(client.world.charIdx); }
    if (back) {
      sfxMenuBack();
      if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
      ui.scene = 'menu';
    }
  } else if (ui.scene === 'endlesschoice' && client.world) {
    if (confirm) {
      sfxMenuConfirm();
      if (client.onlineMatch) sendContinueEndless();
      else { nextFloor(client.world); saveCurrentRun(true, true); client.particles = []; ui.scene = 'game'; }
    }
    if (back) {
      sfxMenuBack();
      if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
      else recordRunAndClearSave();
      ui.scene = 'menu';
    }
  }
}

export function startNewGame(ci) {
  deleteSavedRun();
  client.onlineMatch = null;
  client.localPlayer = null;
  ui.charSel = ci ?? ui.charSel;
  client.world = createWorld({
    charIdx: ui.charSel,
    runSeed: generateRunSeed(),
    autoPickup: getSetting('pickupMode') !== 'press_e',
  });
  client.particles = [];
  client.inputSeq = 0;
  client.pendingActions.p1.dash = false;
  client.pendingActions.p1.interact = false;
  client.pendingActions.p2.dash = false;
  client.pendingActions.p2.interact = false;
  ui.showInv = false;
  ui.invHover = null;
  ui.invSelIdx = 0;
  ui.invTarget = 1;
  ui.invScroll = 0;
  ui.scene = 'game';
}

// Build per-tick standardized input structs (same shape as network protocol)
export function collectInputs(world) {
  const inputs = {};
  const seq = ++client.inputSeq;
  const localId = client.onlineMatch?.localPlayerId || world.players[0]?.id;
  const p1 = (client.onlineMatch && client.localPlayer)
    ? client.localPlayer
    : (world.players.find(p => p.id === localId) || world.players[0]);
  if (p1) {
    let mx = 0;
    let my = 0;
    const kL = normalizeKeyValue(getSetting('keyMoveLeft'));
    const kR = normalizeKeyValue(getSetting('keyMoveRight'));
    const kU = normalizeKeyValue(getSetting('keyMoveUp'));
    const kD = normalizeKeyValue(getSetting('keyMoveDown'));
    if (keys[kL]) mx -= 1;
    if (keys[kR]) mx += 1;
    if (keys[kU]) my -= 1;
    if (keys[kD]) my += 1;
    let aim = Math.atan2(mouse.y - p1.y, mouse.x - p1.x);
    let fire = mouse.down;
    let dash = client.pendingActions.p1.dash;
    let interact = client.pendingActions.p1.interact;

    const gp = readGamepadInput(aim, p1, world);
    const infoKey = normalizeKeyValue(getSetting('keyItemInfo'));
    ui.infoHoldActive = Boolean(keys[infoKey] || gp?.infoHold);
    if (gp) {
      if (!mx && gp.mx) mx = gp.mx;
      if (!my && gp.my) my = gp.my;
      if (gp.hasAim) aim = gp.aim;
      if (gp.fire) fire = true;
      if (gp.dash) dash = true;
      if (gp.interact) interact = true;
    }

    inputs[p1.id] = {
      seq,
      mx,
      my,
      aim,
      fire,
      dash,
      interact,
    };
    client.pendingActions.p1.dash = false;
    client.pendingActions.p1.interact = false;
  }

  const p2 = !client.onlineMatch && world.isCoop ? world.players[1] : null;
  if (p2 && p2.hp > 0) {
    let mx = 0;
    let my = 0;
    if (keys['ArrowLeft']) mx -= 1;
    if (keys['ArrowRight']) mx += 1;
    if (keys['ArrowUp']) my -= 1;
    if (keys['ArrowDown']) my += 1;

    const room = world.map[world.currentRoom];
    let aim = 0;
    let fire = false;
    if (room && room.enemies.length) {
      let cl = room.enemies[0];
      for (let i = 1; i < room.enemies.length; i++) {
        const e = room.enemies[i];
        if (dist2(p2.x, p2.y, e.x, e.y) < dist2(p2.x, p2.y, cl.x, cl.y)) cl = e;
      }
      aim = Math.atan2(cl.y - p2.y, cl.x - p2.x);
      fire = true;
    }

    inputs[p2.id] = {
      seq,
      mx,
      my,
      aim,
      fire,
      dash: client.pendingActions.p2.dash,
      interact: client.pendingActions.p2.interact,
    };
    client.pendingActions.p2.dash = false;
    client.pendingActions.p2.interact = false;
  }

  return inputs;
}

export function updateInvHover() {
  ui.invHover = null;
  const world = client.world;
  if (!world) return;
  const p = ui.invTarget === 2 && world.players[1] ? world.players[1] : world.players[0];
  const cols = 6;
  const cs = 52;
  const gx = 198;
  const gy = 32;
  p.inv.forEach((en, i) => {
    const co = i % cols;
    const ro = Math.floor(i / cols);
    const ix = gx + 6 + co * cs;
    const iy = gy + 20 + ro * cs - ui.invScroll;
    if (mouse.x >= ix && mouse.x <= ix + cs - 4 && mouse.y >= iy && mouse.y <= iy + cs - 4) {
      ui.invHover = en;
      ui.invSelIdx = i;
    }
  });
}

export function getMenuActions() {
  const hasSave = hasSavedRun();
  if (hasSave) {
    return [
      { label: 'Continua',     y: H / 2 - 58, h: 30, act: () => loadSavedRun() },
      { label: 'Gioca',        y: H / 2 - 22, h: 30, act: () => { ui.scene = 'charsel'; } },
      { label: 'Online',       y: H / 2 + 14, h: 30, act: () => openOnlineLobby() },
      { label: 'Impostazioni', y: H / 2 + 50, h: 30, act: () => openSettings('menu', 0) },
      { label: 'Guida',        y: H / 2 + 86, h: 30, act: () => { ui.scene = 'guide'; } },
    ];
  }
  return [
    { label: 'Gioca',        y: H / 2 - 44, h: 32, act: () => { ui.scene = 'charsel'; } },
    { label: 'Online',       y: H / 2 - 6,  h: 32, act: () => openOnlineLobby() },
    { label: 'Impostazioni', y: H / 2 + 32, h: 32, act: () => openSettings('menu', 0) },
    { label: 'Guida',        y: H / 2 + 70, h: 32, act: () => { ui.scene = 'guide'; } },
  ];
}

export function getPauseActions() {
  const acts = [
    { key: 'Esc', label: 'Riprendi', act: () => { sfxMenuConfirm(); ui.scene = 'game'; } },
    { key: 'I',   label: 'Impostazioni', act: () => openSettings('pause', 0) },
  ];
  if (!client.onlineMatch) {
    acts.push({ key: 'F5', label: 'Salva run', act: () => { sfxMenuConfirm(); saveCurrentRun(); } });
    acts.push({ key: 'F9', label: 'Carica run', act: () => { if (!loadSavedRun()) showClientMsg('Nessun salvataggio trovato.', '#f44'); } });
    acts.push({ key: 'R',  label: 'Ricomincia', act: () => { sfxMenuConfirm(); recordRunAndClearSave(); startNewGame(client.world.charIdx); } });
  }
  acts.push({
    key: 'M',
    label: client.onlineMatch ? 'Esci dalla stanza' : 'Menu principale',
    act: () => {
      sfxMenuBack();
      if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
      else recordRunAndClearSave();
      ui.scene = 'menu';
    },
  });
  return acts;
}

function handleClick(mx, my) {
  if (ui.scene === 'settings') {
    handleSettingsClick(mx, my);
    return;
  }
  if (ui.scene === 'menu') {
    getMenuActions().forEach(({ y, h, act }) => {
      if (mx >= W / 2 - 84 && mx <= W / 2 + 84 && my >= y && my <= y + h) {
        sfxMenuConfirm();
        act();
      }
    });
  }
  if (ui.scene === 'pause' && client.world) {
    const acts = getPauseActions();
    const startY = H / 2 - 58;
    acts.forEach((a, i) => {
      const by = startY + i * 32;
      if (mx >= W / 2 - 120 && mx <= W / 2 + 120 && my >= by && my <= by + 26) {
        ui.pauseIdx = i;
        a.act();
      }
    });
    return;
  }
  if (ui.scene === 'gameover' && client.world) {
    if (client.onlineMatch) {
      if (mx >= W / 2 - 90 && mx <= W / 2 + 90 && my >= H / 2 + 56 && my <= H / 2 + 86) {
        sfxMenuBack();
        leaveRoom();
        client.onlineMatch = null;
        ui.scene = 'menu';
      }
    } else {
      if (mx >= W / 2 - 170 && mx <= W / 2 - 10 && my >= H / 2 + 56 && my <= H / 2 + 86) {
        sfxMenuConfirm();
        startNewGame(client.world.charIdx);
      } else if (mx >= W / 2 + 10 && mx <= W / 2 + 170 && my >= H / 2 + 56 && my <= H / 2 + 86) {
        sfxMenuBack();
        ui.scene = 'menu';
      }
    }
    return;
  }
  if (ui.scene === 'charsel') {
    const arrowLx = W / 2 - 180;
    const arrowRx = W / 2 + 180;
    const arrowY = H / 2 - 10;
    if (dist2(mx, my, arrowLx, arrowY) < 30 * 30) { ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length; sfxMenuMove(); }
    if (dist2(mx, my, arrowRx, arrowY) < 30 * 30) { ui.charSel = (ui.charSel + 1) % CHARS.length; sfxMenuMove(); }

    const btnW = 130, btnH = 28, btnX = W / 2 - btnW / 2, btnY = H - 38;
    if (mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH) { sfxMenuConfirm(); startNewGame(); }

    const iconX = W / 2, iconY = H / 2 - 10;
    if (dist2(mx, my, iconX, iconY) < 38 * 38) { sfxMenuConfirm(); startNewGame(); }
  }
  if (ui.scene === 'guide') {
    const tabs = [0, 1, 2];
    tabs.forEach(i => {
      const tx = W / 2 - ((3 - 1) * 100) / 2 + i * 100;
      if (mx >= tx - 46 && mx <= tx + 46 && my >= 32 && my <= 54) ui.guideTab = i;
    });
    if (ui.guideTab === 2) {
      const tc = Math.ceil(CHARS.length / 2);
      if (mx >= 30 && mx <= 66 && my >= H / 2 - 16 && my <= H / 2 + 16) ui.guideCharPage = Math.max(0, ui.guideCharPage - 1);
      if (mx >= W - 66 && mx <= W - 30 && my >= H / 2 - 16 && my <= H / 2 + 16) ui.guideCharPage = Math.min(tc - 1, ui.guideCharPage + 1);
    }
  }
  if (ui.scene === 'endlesschoice' && client.world) {
    if (mx >= W / 2 - 150 && mx <= W / 2 + 150) {
      if (my >= H / 2 + 10 && my <= H / 2 + 66) {
        if (client.onlineMatch) {
          sendContinueEndless();
        } else {
          nextFloor(client.world);
          saveCurrentRun(true, true);
          client.particles = [];
          ui.scene = 'game';
        }
      } else if (my >= H / 2 + 80 && my <= H / 2 + 136) {
        if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
        else recordRunAndClearSave();
        ui.scene = 'menu';
      }
    }
  }
  if (ui.scene === 'game' && client.world && !ui.showInv) {
    const room = client.world.map[client.world.currentRoom];
    if (room && room.type === 'shop' && room.shopItems && room.shopItems.some(it => !it.sold && it._near)) {
      client.pendingActions.p1.interact = true;
    }
  }
}

export function bindInputListeners() {
  window.addEventListener('keydown', e => {
    unlockAudio();
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      if (e.key === 'Escape' && ui.scene === 'online') {
        document.activeElement.blur();
      }
      return;
    }

    let mk = e.key === ' ' ? 'Space' : e.key;
    if (mk.length === 1) mk = mk.toLowerCase();
    keys[mk] = true;
    const k = e.key;

    if (ui.scene === 'settings') {
      handleSettingsKeydown(e);
      return;
    }

    if (isActionKey(k, 'keyMute')) {
      const m = toggleMute();
      if (!m) sfxToggle(true);
      showClientMsg(m ? 'Audio disattivato' : 'Audio attivo', m ? '#888' : '#4f4');
      return;
    }

    if (k === 'F2') {
      e.preventDefault();
      ui.useLegacyShapes = !ui.useLegacyShapes;
      showClientMsg(ui.useLegacyShapes ? 'Legacy Shapes ON [F2]' : 'Pixel Art ON [F2]', ui.useLegacyShapes ? '#fa0' : '#24f5ff');
      return;
    }
    if (k === 'F3') {
      e.preventDefault();
      ui.showDebug = !ui.showDebug;
      return;
    }
    if (k === 'F4') {
      e.preventDefault();
      const on = toggleLagSim();
      showClientMsg(on ? 'Lag simulator ON (120ms ±30, 3% loss)' : 'Lag simulator OFF', on ? '#fa0' : '#4f4');
      return;
    }

    if (ui.scene === 'online') {
      if (k === 'Escape') {
        leaveRoom();
        ui.scene = 'menu';
        syncLobbyUi();
      }
      return;
    }

    if ((k === 'F5' || k === 'F9') && !client.onlineMatch && (ui.scene === 'game' || ui.scene === 'pause')) {
      e.preventDefault();
      if (k === 'F5') saveCurrentRun();
      else if (!loadSavedRun()) showClientMsg('Nessun salvataggio trovato.', '#f44');
      return;
    }

    if (ui.scene === 'menu') {
      const acts = getMenuActions();
      if (k === 'ArrowUp') { ui.menuIdx = (ui.menuIdx - 1 + acts.length) % acts.length; sfxMenuMove(); }
      else if (k === 'ArrowDown') { ui.menuIdx = (ui.menuIdx + 1) % acts.length; sfxMenuMove(); }
      else if (k === 'Enter') {
        const target = acts[ui.menuIdx % acts.length];
        if (target) { sfxMenuConfirm(); target.act(); }
        else { sfxMenuConfirm(); ui.scene = 'charsel'; }
      }
      if ((k === 'c' || k === 'C') && hasSavedRun()) { sfxMenuConfirm(); loadSavedRun(); }
      if (k === 'o' || k === 'O') { sfxMenuConfirm(); openOnlineLobby(); }
      if (k === 'i' || k === 'I') { openSettings('menu', 0); }
      if (k === 'g' || k === 'G') { sfxMenuConfirm(); ui.scene = 'guide'; }
    } else if (ui.scene === 'charsel') {
      if (k === 'ArrowLeft') { ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length; sfxMenuMove(); }
      if (k === 'ArrowRight') { ui.charSel = (ui.charSel + 1) % CHARS.length; sfxMenuMove(); }
      if (k === 'Enter') { sfxMenuConfirm(); startNewGame(); }
      if (k === 'Escape') { sfxMenuBack(); ui.scene = 'menu'; }
    } else if (ui.scene === 'guide') {
      if (k === 'ArrowLeft' && ui.guideTab === 2) { ui.guideCharPage = Math.max(0, ui.guideCharPage - 1); sfxMenuMove(); }
      if (k === 'ArrowRight' && ui.guideTab === 2) { ui.guideCharPage = Math.min(Math.ceil(CHARS.length / 2) - 1, ui.guideCharPage + 1); sfxMenuMove(); }
      if (k === '1') { ui.guideTab = 0; sfxMenuMove(); }
      if (k === '2') { ui.guideTab = 1; sfxMenuMove(); }
      if (k === '3') { ui.guideTab = 2; sfxMenuMove(); }
      if (k === 'Enter' || k === 'Escape') { sfxMenuBack(); ui.scene = 'menu'; }
    } else if (ui.scene === 'endlesschoice' && client.world) {
      if (k === 'Enter') {
        if (client.onlineMatch) {
          sendContinueEndless();
        } else {
          nextFloor(client.world);
          saveCurrentRun(true, true);
          client.particles = [];
          ui.scene = 'game';
        }
      }
      if (k === 'Escape') {
        if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
        else recordRunAndClearSave();
        ui.scene = 'menu';
      }
    } else if (ui.scene === 'gameover' && client.world) {
      if (k === 'Enter' && !client.onlineMatch) startNewGame(client.world.charIdx);
      if (k === 'Escape') {
        if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
        ui.scene = 'menu';
      }
    } else if (ui.scene === 'pause' && client.world) {
      const acts = getPauseActions();
      if (k === 'ArrowUp') { ui.pauseIdx = (ui.pauseIdx - 1 + acts.length) % acts.length; sfxMenuMove(); }
      else if (k === 'ArrowDown') { ui.pauseIdx = (ui.pauseIdx + 1) % acts.length; sfxMenuMove(); }
      else if (k === 'Enter') { const a = acts[ui.pauseIdx % acts.length]; if (a) a.act(); }
      else if (k === 'Escape' || isActionKey(k, 'keyPause')) { sfxMenuBack(); ui.scene = 'game'; }
      else if (k === 'i' || k === 'I') { openSettings('pause', 0); }
      else if ((k === 'r' || k === 'R') && !client.onlineMatch) { recordRunAndClearSave(); startNewGame(client.world.charIdx); }
      else if (k === 'm' || k === 'M') {
        if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
        else recordRunAndClearSave();
        ui.scene = 'menu';
      }
    } else if (ui.scene === 'game' && client.world) {
      if (isActionKey(k, 'keyInventory')) { e.preventDefault(); ui.showInv = !ui.showInv; }
      if (ui.showInv) {
        const p = ui.invTarget === 2 && client.world.players[1] ? client.world.players[1] : client.world.players[0];
        const count = p?.inv?.length || 0;
        if (count > 0) {
          if (k === 'ArrowRight' || k === 'd' || k === 'D') { ui.invSelIdx = (ui.invSelIdx + 1) % count; sfxMenuMove(); }
          if (k === 'ArrowLeft' || k === 'a' || k === 'A') { ui.invSelIdx = (ui.invSelIdx - 1 + count) % count; sfxMenuMove(); }
          if (k === 'ArrowDown' || k === 's' || k === 'S') { ui.invSelIdx = Math.min(count - 1, ui.invSelIdx + 6); sfxMenuMove(); }
          if (k === 'ArrowUp' || k === 'w' || k === 'W') { ui.invSelIdx = Math.max(0, ui.invSelIdx - 6); sfxMenuMove(); }
        }
        if (k === 'Escape') { ui.showInv = false; sfxMenuBack(); }
        if ((k === 'q' || k === 'Q') && client.world.isCoop) {
          ui.invTarget = ui.invTarget === 1 ? 2 : 1;
          ui.invSelIdx = 0;
        }
        return;
      }
      if (k === 'Escape' || isActionKey(k, 'keyPause')) { ui.pauseIdx = 0; ui.scene = 'pause'; }
      if (isActionKey(k, 'keyDash')) {
        e.preventDefault();
        if (!ui.showInv) client.pendingActions.p1.dash = true;
      }
      if (k === 'Enter' && client.world.isCoop) {
        client.pendingActions.p2.dash = true;
      }
      if ((k === 'r' || k === 'R') && !client.onlineMatch) { recordRunAndClearSave(); startNewGame(client.world.charIdx); }
      if ((k === 'q' || k === 'Q') && ui.showInv && client.world.isCoop) {
        ui.invTarget = ui.invTarget === 1 ? 2 : 1;
      }
      if (isActionKey(k, 'keyInteract') && !ui.showInv) {
        client.pendingActions.p1.interact = true;
      }
    }

    if (k === 'Shift' || k === 'Tab') e.preventDefault();
  });

  window.addEventListener('keyup', e => {
    let mk = e.key === ' ' ? 'Space' : e.key;
    if (mk.length === 1) mk = mk.toLowerCase();
    keys[mk] = false;
  });

  window.addEventListener('wheel', e => {
    if (ui.scene === 'settings') {
      handleSettingsWheel(e.deltaY);
      return;
    }
    if (ui.scene === 'charsel') {
      if (e.deltaY > 0) ui.charSel = (ui.charSel + 1) % CHARS.length;
      else ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length;
    }
    if (ui.scene === 'game' && client.world && ui.showInv) {
      const p = ui.invTarget === 2 && client.world.players[1] ? client.world.players[1] : client.world.players[0];
      ui.invScroll = Math.max(0, ui.invScroll + Math.sign(e.deltaY) * 52);
      const maxScroll = Math.max(0, Math.ceil(p.inv.length / 6) * 52 - 400);
      ui.invScroll = Math.min(ui.invScroll, maxScroll);
    }
  });

  window.addEventListener('mousemove', e => {
    const r = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - r.left) / view.scale;
    mouse.y = (e.clientY - r.top) / view.scale;
  });

  window.addEventListener('mousedown', () => {
    unlockAudio();
    mouse.down = true;
    handleClick(mouse.x, mouse.y);
  });

  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
}
