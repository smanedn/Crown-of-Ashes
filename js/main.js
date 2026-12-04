import { FIXED_DT } from '../shared/constants.js';
import { step } from '../shared/sim.js';
import { resize, ui, client } from './state.js';
import { spawnParticles, spawnFloatText, updateParticles } from './utils.js';
import { bindInputListeners, collectInputs, updateInvHover } from './input.js';
import { renderFrame } from './render.js';
import { saveCurrentRun, recordRunAndClearSave } from './save.js';

function handleWorldEvents(events) {
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'particle') {
      spawnParticles(ev.x, ev.y, ev.color, ev.count, ev.style);
    } else if (ev.type === 'floatText') {
      spawnFloatText(ev.x, ev.y, ev.text, ev.color);
    } else if (ev.type === 'floorChanged') {
      client.particles = [];
      saveCurrentRun(true, true);
    } else if (ev.type === 'endlessChoice') {
      ui.scene = 'endlesschoice';
    } else if (ev.type === 'gameOver') {
      recordRunAndClearSave();
      ui.scene = 'gameover';
    }
  }
}

// ══ INIT ══
resize();
window.addEventListener('resize', resize);
bindInputListeners();

let last = performance.now();
let acc = 0;

function mainLoop(ts) {
  const frameDt = Math.min((ts - last) / 1000, 0.25);
  last = ts;

  if (ui.scene === 'game' && client.world) {
    if (ui.showInv) {
      updateInvHover();
      acc = 0;
    } else {
      acc += frameDt;
      while (acc >= FIXED_DT && ui.scene === 'game') {
        const inputs = collectInputs(client.world);
        const events = step(client.world, inputs, FIXED_DT);
        handleWorldEvents(events);
        updateParticles(FIXED_DT);
        acc -= FIXED_DT;
      }
    }
  } else {
    acc = 0;
  }

  renderFrame();
  requestAnimationFrame(mainLoop);
}

renderFrame();
requestAnimationFrame(mainLoop);
