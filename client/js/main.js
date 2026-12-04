import { FIXED_DT, W, H } from '../shared/constants.js';
import { getItemById, BDEFS } from '../shared/data.js';
import { createWorld, step, hashWorldState } from '../shared/sim.js';
import { applySnapshotToWorld } from '../shared/snapshot.js';
import { resize, ui, client, view, canvas } from './state.js';
import { loadAssets, assetsState } from './assets.js';
import { spawnParticles, spawnFloatText, spawnFxSprite, updateParticles, clearParticles, setFrameTimeMs } from './utils.js';
import { bindInputListeners, collectInputs, updateInvHover } from './input.js';
import { renderFrame } from './render.js';
import { saveCurrentRun, recordRunAndClearSave } from './save.js';
import { netState, onMatchStart, onSnapshot, onServerEvents, sendInput, tryAutoResume, clearStoredResumeToken } from './net.js';
import { bindLobbyUi, syncLobbyUi } from './lobbyUi.js';
import {
  resetPrediction,
  applyLocalInput,
  reconcileLocalPlayer,
  decayVisualOffset,
  getLocalRenderPosition,
} from './predict.js';
import { resetInterpolation, pushSnapshot, sampleInterpolated } from './interp.js';
import {
  sfxShoot,
  sfxDash,
  sfxHurt,
  sfxKill,
  sfxPickup,
  sfxRoomClear,
  sfxBossDefeat,
  sfxFloor,
  sfxAchievement,
} from './audio.js';

function hydrateServerPlayer(sp) {
  if (!sp) return null;
  return {
    ...sp,
    fx: sp.fx ? { ...sp.fx } : {},
    inv: Array.isArray(sp.inv)
      ? sp.inv
          .map(en => {
            const def = getItemById(en.id);
            return def ? { id: en.id, count: en.count, def } : null;
          })
          .filter(Boolean)
      : [],
  };
}

function addScreenShake(mag, dur) {
  if (mag >= client.fx.shakeMag || client.fx.shakeTime <= 0) {
    client.fx.shakeMag = mag;
    client.fx.shakeTime = dur;
    client.fx.shakeMaxT = Math.max(0.01, dur);
  }
}

function addHitStop(dur) {
  client.fx.hitStop = Math.max(client.fx.hitStop, dur);
}

function handleWorldEvents(events) {
  if (client.onlineMatch) {
    client.onlineMatch.eventCount = (client.onlineMatch.eventCount || 0) + events.length;
  }
  for (let i = 0; i < events.length; i++) {
    const ev = events[i];
    if (ev.type === 'particle') {
      spawnParticles(ev.x, ev.y, ev.color, ev.count, ev.style);
      if (ev.style === 'dash') sfxDash();
      else if (ev.style === 'burst' && ev.count >= 10) addScreenShake(4.5, 0.14);
    } else if (ev.type === 'floatText') {
      spawnFloatText(ev.x, ev.y, ev.text, ev.color);
    } else if (ev.type === 'playerHurt') {
      sfxHurt();
      const localId = client.onlineMatch?.localPlayerId ?? client.world?.players?.[0]?.id;
      if (ev.playerId === undefined || ev.playerId === localId) {
        ui.dmgFlash = 0.28;
        addScreenShake(6, 0.18);
        addHitStop(0.035);
      }
      if (ev.playerId !== undefined) {
        const anim = client.animators.get(`player_${ev.playerId}`);
        if (anim && anim.state) {
          const basePrefix = anim.state.replace(/_(idle|walk|dash|hurt)$/, '');
          anim.playOnce(`${basePrefix}_hurt`, `${basePrefix}_idle`);
        }
      }
    } else if (ev.type === 'enemyKilled') {
      sfxKill();
      addScreenShake(2.5, 0.08);
    } else if (ev.type === 'itemPickedUp') {
      sfxPickup();
    } else if (ev.type === 'roomCleared') {
      sfxRoomClear();
    } else if (ev.type === 'bossDefeated') {
      sfxBossDefeat();
      addScreenShake(12, 0.45);
      addHitStop(0.09);
    } else if (ev.type === 'trapdoorOpened') {
      spawnParticles(W / 2, H / 2, '#fa0', 14, 'ring');
    } else if (ev.type === 'playerDied') {
      const deadP = client.world?.players?.find(p => p.id === ev.playerId);
      if (deadP) spawnParticles(deadP.x, deadP.y, '#e22', 16, 'burst');
    } else if (ev.type === 'playerRevived') {
      const revP = client.world?.players?.find(p => p.id === ev.playerId);
      if (revP) {
        spawnParticles(revP.x, revP.y, '#4f4', 12, 'ring');
        spawnFloatText(revP.x, revP.y - 14, 'REVIVED!', '#4f4');
      }
    } else if (ev.type === 'roomEntered' && ev.roomType === 'boss' && ev.bossName && client.world) {
      client.world.msg = { text: `⚠ BOSS: ${ev.bossName}`, color: '#f80', t: 2.4 };
      const room = client.world.map[client.world.currentRoom];
      const bossEnt = room?.enemies?.find(e => e.isBoss);
      let bossId = bossEnt?.bossId || null;
      if (!bossId) {
        bossId = Object.keys(BDEFS).find(k => BDEFS[k].name === ev.bossName) || 'slime';
      }
      client.bossIntro = { bossId, bossName: ev.bossName, t: 2.3, maxT: 2.3 };
    } else if (ev.type === 'floorChanged') {
      sfxFloor();
      clearParticles();
      client.animators.clear();
      client.bossIntro = null;
      if (!client.onlineMatch) saveCurrentRun(true, true);
      if (client.onlineMatch && ui.scene === 'endlesschoice') {
        ui.scene = 'game';
      }
    } else if (ev.type === 'achievementUnlocked') {
      sfxAchievement();
      client.achToast = {
        label: ev.label || ev.code,
        desc: ev.desc || '',
        reward: ev.reward || null,
        t: 4.2,
      };
      spawnParticles(W / 2, 54, '#ffd700', 14, 'ring');
    } else if (ev.type === 'playerDisconnected' && client.world) {
      client.world.msg = { text: `⚡ ${ev.name || ev.playerId} disconnesso (30s per rientrare)`, color: '#fa0', t: 2.8 };
    } else if (ev.type === 'playerReconnected' && client.world) {
      client.world.msg = { text: `● ${ev.name || ev.playerId} riconnesso!`, color: '#4f4', t: 2.4 };
    } else if (ev.type === 'playerRemoved' && client.world) {
      client.world.msg = { text: `${ev.name || ev.playerId} ha lasciato la partita`, color: '#aaa', t: 2.4 };
    } else if (ev.type === 'endlessChoice') {
      ui.scene = 'endlesschoice';
    } else if (ev.type === 'gameOver') {
      if (!client.onlineMatch) recordRunAndClearSave();
      else clearStoredResumeToken();
      ui.scene = 'gameover';
    }
  }
}

onMatchStart((matchInfo) => {
  const meSpec = matchInfo.players.find(p => p.id === netState.playerId) || matchInfo.players[0];
  const world = createWorld({
    runSeed: matchInfo.runSeed,
    floorIdx: matchInfo.floor ?? 0,
    charIdx: meSpec ? meSpec.charIdx : 0,
    playerSpecs: matchInfo.players,
    onlineMode: true,
  });
  const localMapHash = hashWorldState(world);

  resetPrediction();
  resetInterpolation();

  const initialLocal = world.players.find(p => p.id === netState.playerId) || world.players[0];
  client.world = world;
  client.localPlayer = initialLocal ? { ...initialLocal, fx: { ...initialLocal.fx }, inv: [...initialLocal.inv] } : null;
  client.onlineMatch = {
    code: matchInfo.code,
    runSeed: matchInfo.runSeed,
    localPlayerId: netState.playerId,
    players: matchInfo.players,
    serverMapHash: matchInfo.mapHash,
    localMapHash,
    lastServerTick: 0,
    lastAckSeq: 0,
    lastAuthRoom: world.currentRoom,
    lastAuthFloor: world.floorIdx,
    snapCount: 0,
    eventCount: 0,
  };
  clearParticles();
  client.animators.clear();
  client.inputSeq = 0;
  ui.showInv = false;
  ui.invHover = null;
  ui.invTarget = 1;
  ui.invScroll = 0;
  ui.scene = 'game';
  syncLobbyUi();
});

onSnapshot((snap) => {
  if (!client.onlineMatch || !client.world) return;
  const match = client.onlineMatch;
  const roomChanged =
    snap.room !== match.lastAuthRoom || snap.floor !== match.lastAuthFloor;

  match.lastAuthRoom = snap.room;
  match.lastAuthFloor = snap.floor;
  match.lastServerTick = snap.t;
  match.snapCount = (match.snapCount || 0) + 1;
  if (snap.ack && match.localPlayerId in snap.ack) {
    match.lastAckSeq = snap.ack[match.localPlayerId];
  }

  // Reconcile predicted local player immediately against latest authoritative snapshot
  const serverMeRaw = Array.isArray(snap.players)
    ? snap.players.find(p => p.id === match.localPlayerId)
    : null;
  if (client.localPlayer && serverMeRaw) {
    reconcileLocalPlayer(
      client.localPlayer,
      hydrateServerPlayer(serverMeRaw),
      match.lastAckSeq || 0,
      FIXED_DT,
      { roomChanged }
    );
  }

  // Push snapshot into interpolation buffer for smooth remote entities
  pushSnapshot(snap, performance.now());

  if (snap.status === 'gameover' && ui.scene === 'game') {
    ui.scene = 'gameover';
  } else if (snap.status === 'endlesschoice' && ui.scene === 'game') {
    ui.scene = 'endlesschoice';
  } else if (snap.status === 'playing' && ui.scene === 'endlesschoice') {
    ui.scene = 'game';
  }
});

onServerEvents((events) => {
  if (!client.onlineMatch) return;
  handleWorldEvents(events);
});

// ══ INIT ══
resize();
window.addEventListener('resize', resize);
bindInputListeners();
bindLobbyUi();
tryAutoResume();
loadAssets().catch(() => {
  // Error is stored in assetsState.error and rendered loudly on canvas
});

if (typeof window !== 'undefined') {
  window.__COA_ART = {
    get state() { return assetsState; },
    get pixelScale() { return view.pixelScale; },
    get canvasSize() { return { w: canvas.width, h: canvas.height }; },
    get useLegacyShapes() { return ui.useLegacyShapes; },
    get showDebug() { return ui.showDebug; },
    get animators() {
      const out = {};
      for (const [k, a] of client.animators.entries()) out[k] = a.getState();
      return out;
    },
  };
}

let last = performance.now();
let acc = 0;

function mainLoop(ts) {
  const rawMs = Math.max(0.1, ts - last);
  const frameDt = Math.min(rawMs / 1000, 0.25);
  last = ts;
  setFrameTimeMs(rawMs);
  client.fx.frameMs = client.fx.frameMs * 0.9 + Math.min(rawMs, 100) * 0.1;
  client.fx.fps = Math.round(1000 / Math.max(1, client.fx.frameMs));

  if (client.fx.shakeTime > 0) {
    client.fx.shakeTime = Math.max(0, client.fx.shakeTime - frameDt);
    if (client.fx.shakeTime === 0) client.fx.shakeMag = 0;
  }
  if (ui.dmgFlash > 0) {
    ui.dmgFlash = Math.max(0, ui.dmgFlash - frameDt);
  }
  const inHitStop = client.fx.hitStop > 0;
  if (inHitStop) {
    client.fx.hitStop = Math.max(0, client.fx.hitStop - frameDt);
  }

  if (!inHitStop) {
    for (const anim of client.animators.values()) {
      anim.update(frameDt);
    }
  }
  if (client.bossIntro) {
    client.bossIntro.t -= frameDt;
    if (client.bossIntro.t <= 0) client.bossIntro = null;
  }

  if (ui.scene === 'game' && client.world) {
    if (client.onlineMatch) {
      if (ui.showInv) updateInvHover();
      acc += frameDt;
      while (acc >= FIXED_DT && ui.scene === 'game' && client.onlineMatch) {
        if (!ui.showInv) {
          const inputs = collectInputs(client.world);
          const localInput = inputs[client.onlineMatch.localPlayerId];
          if (localInput) {
            // Instant client-side prediction for local player only
            if (client.localPlayer && !client.world.transition) {
              applyLocalInput(client.localPlayer, localInput, FIXED_DT);
              if (localInput.fire && client.localPlayer.dashing <= 0) {
                sfxShoot();
                if ((client.inputSeq % 6) === 0) {
                  const a = Number.isFinite(localInput.aim) ? localInput.aim : 0;
                  spawnFxSprite(client.localPlayer.x + Math.cos(a) * 18, client.localPlayer.y + Math.sin(a) * 18, 'fx_muzzle', 0.09, 2);
                }
              }
            }
            sendInput(localInput);
          }
        }
        updateParticles(FIXED_DT);
        if (client.achToast) {
          client.achToast.t -= FIXED_DT;
          if (client.achToast.t <= 0) client.achToast = null;
        }
        acc -= FIXED_DT;
      }

      // Smoothly decay small reconciliation offsets & apply interpolated remote entities
      decayVisualOffset();
      const sampled = sampleInterpolated(performance.now());
      if (sampled) {
        applySnapshotToWorld(client.world, sampled, null);
      }

      // Overlay predicted local player position on top of interpolated world
      if (client.localPlayer) {
        const renderPos = getLocalRenderPosition(client.localPlayer);
        const idx = client.world.players.findIndex(p => p.id === client.onlineMatch.localPlayerId);
        const predictedView = {
          ...client.localPlayer,
          x: renderPos.x,
          y: renderPos.y,
        };
        if (idx >= 0) {
          client.world.players[idx] = predictedView;
        }
      }
    } else if (ui.showInv) {
      updateInvHover();
      acc = 0;
    } else {
      if (!inHitStop) {
        acc += frameDt;
        while (acc >= FIXED_DT && ui.scene === 'game') {
          const prevBullets = client.world.bullets.length;
          const inputs = collectInputs(client.world);
          const events = step(client.world, inputs, FIXED_DT);
          if (client.world.bullets.length > prevBullets) {
            const p0 = client.world.players[0];
            if (p0 && p0.hp > 0) {
              const a = Number.isFinite(p0.aim) ? p0.aim : 0;
              spawnFxSprite(p0.x + Math.cos(a) * 18, p0.y + Math.sin(a) * 18, 'fx_muzzle', 0.09, 2);
            }
          }
          handleWorldEvents(events);
          updateParticles(FIXED_DT);
          if (client.achToast) {
            client.achToast.t -= FIXED_DT;
            if (client.achToast.t <= 0) client.achToast = null;
          }
          acc -= FIXED_DT;
        }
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
