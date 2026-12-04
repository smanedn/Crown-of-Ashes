import { W, H, WALL } from '../../shared/constants.js';
import { canvas, ctx, view, ui, client } from '../state.js';
import { assetsState } from '../assets.js';
import { roundRect } from '../utils.js';
import { netState, netSim } from '../net.js';
import { getPredictionStats } from '../predict.js';
import { getInterpBufferLength } from '../interp.js';
import { getAudioDebugState } from '../audio.js';

export function drawHitboxOverlay() {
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

export function drawDebugOverlay() {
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


export function drawAudioDebugOverlay() {
  const st = getAudioDebugState();
  const m = st.music;
  const lines = [
    `AUDIO DEBUG (?audio-debug) · CTX: ${String(st.state).toUpperCase()}${st.muted ? ' [MUTED]' : ''}`,
    `THEME: ${m.themeId} (${m.themeName})${m.pendingThemeId ? ` -> ${m.pendingThemeId}` : ''}`,
    `LAYER: ${m.layer.toUpperCase()} | INTENSITY: ${m.intensity.toFixed(2)} | BPM: ${m.bpm}`,
    `POS: BAR ${m.bar}/16 STEP ${m.step % 16 + 1}/16 | LOW-HP: ${m.lowHpActive ? 'ON' : 'OFF'}`,
    `VOICES: SFX ${st.activeSfxVoices}/${st.maxSfxVoices} | MUS ${st.activeMusicVoices} | NODES LIVE: ${st.liveNodes}`,
    `VOL: M ${(st.masterVol * 100) | 0}% · MUS ${(st.musicVol * 100) | 0}% · SFX ${(st.sfxVol * 100) | 0}%${st.paused ? ' [PAUSED]' : ''}`,
  ];
  const w = 340;
  const h = lines.length * 13 + 10;
  const x = W - w - 8;
  const y = H - h - 26;
  ctx.save();
  ctx.fillStyle = 'rgba(11, 9, 16, 0.86)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#45c4e0';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.font = '9px monospace';
  ctx.textAlign = 'left';
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#45c4e0' : i === 2 ? '#f2c649' : '#d6ced9';
    ctx.fillText(line, x + 8, y + 13 + i * 13);
  });
  ctx.restore();
}

