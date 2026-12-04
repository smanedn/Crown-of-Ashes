import { W, H } from '../shared/constants.js';
import { dist2 } from '../shared/math.js';
import { CHARS } from '../shared/data.js';
import { createWorld, nextFloor } from '../shared/sim.js';
import { canvas, view, mouse, keys, ui, client, showClientMsg, generateRunSeed } from './state.js';
import { hasSavedRun, loadSavedRun, saveCurrentRun, deleteSavedRun, recordRunAndClearSave } from './save.js';
import { openOnlineLobby, syncLobbyUi } from './lobbyUi.js';
import { leaveRoom, sendContinueEndless, toggleLagSim } from './net.js';
import { unlockAudio, toggleMute } from './audio.js';

const gpPrevButtons = { dash: false, interact: false, pause: false, inv: false };

function readGamepadInput(fallbackAim) {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const pads = navigator.getGamepads();
  let pad = null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
  }
  if (!pad) return null;

  const DEADZONE = 0.25;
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
  const aim = rMag > DEADZONE ? Math.atan2(ry, rx) : fallbackAim;
  const fire = rMag > 0.35 || Boolean(pad.buttons[7]?.pressed || pad.buttons[0]?.pressed);

  const dashNow = Boolean(pad.buttons[6]?.pressed || pad.buttons[4]?.pressed || pad.buttons[1]?.pressed);
  const interactNow = Boolean(pad.buttons[2]?.pressed || pad.buttons[5]?.pressed);
  const pauseNow = Boolean(pad.buttons[9]?.pressed);
  const invNow = Boolean(pad.buttons[8]?.pressed);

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

  return { mx, my, aim, fire, dash, interact, hasAim: rMag > DEADZONE };
}

export function startNewGame(ci) {
  deleteSavedRun();
  client.onlineMatch = null;
  client.localPlayer = null;
  ui.charSel = ci ?? ui.charSel;
  client.world = createWorld({
    charIdx: ui.charSel,
    runSeed: generateRunSeed(),
  });
  client.particles = [];
  client.inputSeq = 0;
  client.pendingActions.p1.dash = false;
  client.pendingActions.p1.interact = false;
  client.pendingActions.p2.dash = false;
  client.pendingActions.p2.interact = false;
  ui.showInv = false;
  ui.invHover = null;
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
    if (keys['a']) mx -= 1;
    if (keys['d']) mx += 1;
    if (keys['w']) my -= 1;
    if (keys['s']) my += 1;
    let aim = Math.atan2(mouse.y - p1.y, mouse.x - p1.x);
    let fire = mouse.down;
    let dash = client.pendingActions.p1.dash;
    let interact = client.pendingActions.p1.interact;

    const gp = readGamepadInput(aim);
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
    }
  });
}

function getMenuActions() {
  const acts = [];
  if (hasSavedRun()) acts.push({ y: H / 2 - 44, act: () => loadSavedRun() });
  acts.push({ y: H / 2, act: () => { ui.scene = 'charsel'; } });
  acts.push({ y: H / 2 + 44, act: () => openOnlineLobby() });
  acts.push({ y: H / 2 + 88, act: () => { ui.scene = 'guide'; } });
  return acts;
}

function handleClick(mx, my) {
  if (ui.scene === 'menu') {
    getMenuActions().forEach(({ y, act }) => {
      if (mx >= W / 2 - 80 && mx <= W / 2 + 80 && my >= y && my <= y + 34) act();
    });
  }
  if (ui.scene === 'charsel') {
    const arrowLx = W / 2 - 180;
    const arrowRx = W / 2 + 180;
    const arrowY = H / 2 - 10;
    if (dist2(mx, my, arrowLx, arrowY) < 30 * 30) ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length;
    if (dist2(mx, my, arrowRx, arrowY) < 30 * 30) ui.charSel = (ui.charSel + 1) % CHARS.length;

    const btnW = 130, btnH = 28, btnX = W / 2 - btnW / 2, btnY = H - 38;
    if (mx >= btnX && mx <= btnX + btnW && my >= btnY && my <= btnY + btnH) startNewGame();

    const iconX = W / 2, iconY = H / 2 - 10;
    if (dist2(mx, my, iconX, iconY) < 38 * 38) startNewGame();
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

    let mk = e.key;
    if (mk.length === 1) mk = mk.toLowerCase();
    keys[mk] = true;
    const k = e.key;

    if (k === 'v' || k === 'V') {
      const m = toggleMute();
      showClientMsg(m ? '🔇 Audio disattivato' : '🔊 Audio attivo', m ? '#888' : '#4f4');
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
      if (k === 'Enter') ui.scene = 'charsel';
      if ((k === 'c' || k === 'C') && hasSavedRun()) loadSavedRun();
      if (k === 'o' || k === 'O') openOnlineLobby();
      if (k === 'g' || k === 'G') ui.scene = 'guide';
    } else if (ui.scene === 'charsel') {
      if (k === 'ArrowLeft') ui.charSel = (ui.charSel - 1 + CHARS.length) % CHARS.length;
      if (k === 'ArrowRight') ui.charSel = (ui.charSel + 1) % CHARS.length;
      if (k === 'Enter') startNewGame();
      if (k === 'Escape') ui.scene = 'menu';
    } else if (ui.scene === 'guide') {
      if (k === 'ArrowLeft' && ui.guideTab === 2) ui.guideCharPage = Math.max(0, ui.guideCharPage - 1);
      if (k === 'ArrowRight' && ui.guideTab === 2) ui.guideCharPage = Math.min(Math.ceil(CHARS.length / 2) - 1, ui.guideCharPage + 1);
      if (k === '1') ui.guideTab = 0;
      if (k === '2') ui.guideTab = 1;
      if (k === '3') ui.guideTab = 2;
      if (k === 'Enter' || k === 'Escape') ui.scene = 'menu';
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
      if (k === 'p' || k === 'P' || k === 'Escape') ui.scene = 'game';
      if ((k === 'r' || k === 'R') && !client.onlineMatch) { recordRunAndClearSave(); startNewGame(client.world.charIdx); }
      if (k === 'm' || k === 'M') {
        if (client.onlineMatch) { leaveRoom(); client.onlineMatch = null; }
        else recordRunAndClearSave();
        ui.scene = 'menu';
      }
    } else if (ui.scene === 'game' && client.world) {
      if (k === 'Tab') { e.preventDefault(); ui.showInv = !ui.showInv; }
      if (k === 'p' || k === 'P' || k === 'Escape') ui.scene = 'pause';
      if (k === 'Shift') {
        e.preventDefault();
        if (!ui.showInv) client.pendingActions.p1.dash = true;
      }
      if (k === 'Enter' && client.world.isCoop) {
        client.pendingActions.p2.dash = true;
      }
      if (k === 'r' || k === 'R') { recordRunAndClearSave(); startNewGame(client.world.charIdx); }
      if ((k === 'q' || k === 'Q') && ui.showInv && client.world.isCoop) {
        ui.invTarget = ui.invTarget === 1 ? 2 : 1;
      }
      if ((k === 'e' || k === 'E') && !ui.showInv) {
        client.pendingActions.p1.interact = true;
      }
    }

    if (k === 'Shift' || k === 'Tab') e.preventDefault();
  });

  window.addEventListener('keyup', e => {
    let mk = e.key;
    if (mk.length === 1) mk = mk.toLowerCase();
    keys[mk] = false;
  });

  window.addEventListener('wheel', e => {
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
