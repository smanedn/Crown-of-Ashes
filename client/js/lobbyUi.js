import { CHARS } from '../shared/data.js';
import { ui } from './state.js';
import { getSetting } from './settings.js';
import { openSettings } from './settingsUi.js';
import {
  netState,
  connect,
  createRoom,
  joinRoom,
  leaveRoom,
  sendReady,
  sendStartGame,
  setPlayerName,
  requestProfile,
  onNetChange,
} from './net.js';

const ONLINE_CHARS = CHARS.map((ch, idx) => ({ ...ch, idx })).filter(ch => !ch.coop);
let selectedOnlinePos = 0;
let showProfilePanel = false;

function getEl(id) {
  return document.getElementById(id);
}

function getSelectedChar() {
  return ONLINE_CHARS[selectedOnlinePos] || ONLINE_CHARS[0];
}

function getLocalLobbyPlayer() {
  if (!netState.lobby || !netState.playerId) return null;
  return netState.lobby.players.find(p => p.id === netState.playerId) || null;
}

export function syncLobbyUi() {
  const overlay = getEl('online-overlay');
  if (!overlay) return;

  const visible = ui.scene === 'online';
  overlay.style.display = visible ? 'flex' : 'none';
  if (!visible) return;

  const statusBadge = getEl('net-status');
  const errBox = getEl('net-error');
  const joinPanel = getEl('online-join-panel');
  const roomPanel = getEl('online-room-panel');

  const statusText =
    netState.status === 'connected'
      ? `● Connesso${netState.pingMs !== null ? ` (${netState.pingMs} ms)` : ''}`
      : netState.status === 'connecting'
        ? '◌ Connessione...'
        : '○ Disconnesso';
  statusBadge.textContent = statusText;
  statusBadge.className = `status-pill ${netState.status}`;

  if (netState.error) {
    errBox.textContent = netState.error;
    errBox.style.display = 'block';
  } else {
    errBox.textContent = '';
    errBox.style.display = 'none';
  }

  const inRoom = !!netState.lobby;
  joinPanel.style.display = inRoom ? 'none' : 'flex';
  roomPanel.style.display = inRoom ? 'flex' : 'none';

  const canAct = netState.status === 'connected';
  getEl('btn-create-room').disabled = !canAct;
  getEl('btn-join-room').disabled = !canAct;

  if (!inRoom) {
    renderProfilePanel();
    return;
  }

  const lobby = netState.lobby;
  const me = getLocalLobbyPlayer();
  const isHost = lobby.hostId === netState.playerId;
  const allReady = lobby.players.length > 0 && lobby.players.every(p => p.ready);

  getEl('room-code-display').textContent = lobby.code;
  getEl('room-count-display').textContent = `${lobby.players.length} / ${lobby.maxPlayers} giocatori`;

  const listEl = getEl('room-player-list');
  listEl.innerHTML = '';
  for (const p of lobby.players) {
    const ch = CHARS[p.charIdx] || CHARS[0];
    const row = document.createElement('div');
    row.className = `player-row${p.id === netState.playerId ? ' is-me' : ''}`;
    const hostMark = p.id === lobby.hostId ? '<span class="host-tag">♛ HOST</span>' : '';
    const readyTag = p.ready
      ? '<span class="ready-tag ready">✓ PRONTO</span>'
      : '<span class="ready-tag wait">IN ATTESA</span>';
    row.innerHTML = `
      <span class="player-icon" style="color:${ch.color}">${ch.icon}</span>
      <span class="player-name">${escapeHtml(p.name)} ${hostMark}</span>
      <span class="player-char" style="color:${ch.color}">${escapeHtml(ch.name)}</span>
      ${readyTag}
    `;
    listEl.appendChild(row);
  }

  const ch = getSelectedChar();
  const charPreview = getEl('lobby-char-preview');
  charPreview.innerHTML = `<span style="color:${ch.color};font-size:20px">${ch.icon}</span> <strong style="color:${ch.color}">${escapeHtml(ch.name)}</strong> <span class="char-passive">— ${escapeHtml(ch.passive)}</span>`;

  const readyBtn = getEl('btn-toggle-ready');
  const isReady = !!me?.ready;
  readyBtn.textContent = isReady ? '✕ Annulla Pronto' : '✓ Pronto';
  readyBtn.className = isReady ? 'btn btn-warn' : 'btn btn-primary';

  const startBtn = getEl('btn-start-match');
  startBtn.style.display = isHost ? 'inline-block' : 'none';
  startBtn.disabled = !allReady;
  startBtn.textContent = allReady ? '▶ Avvia Partita' : 'In attesa di tutti i Pronto...';
}

function renderProfilePanel() {
  const panel = getEl('online-profile-panel');
  if (!panel) return;
  panel.style.display = showProfilePanel ? 'flex' : 'none';
  if (!showProfilePanel) return;

  const prof = netState.profile;
  const summary = getEl('profile-summary');
  const achList = getEl('profile-ach-list');
  const runsList = getEl('profile-runs-list');
  if (!prof) {
    summary.textContent = 'Connessione al profilo in corso...';
    achList.innerHTML = '';
    runsList.innerHTML = '';
    return;
  }

  const doneCount = prof.achievements.filter(a => a.doneAt).length;
  summary.textContent = `Sbloccati: ${prof.unlocks.length} · Obiettivi: ${doneCount}/${prof.achievements.length} · Partite: ${prof.recentRuns.length}`;

  achList.innerHTML = '';
  for (const a of prof.achievements) {
    const row = document.createElement('div');
    row.className = `profile-row${a.doneAt ? ' done' : ''}`;
    row.innerHTML = `<span>${a.doneAt ? '✓' : '○'} ${escapeHtml(a.label)}</span><span class="profile-meta">${a.progress}/${a.target}</span>`;
    achList.appendChild(row);
  }

  runsList.innerHTML = '';
  if (!prof.recentRuns.length) {
    runsList.innerHTML = '<div class="profile-meta">Nessuna partita online registrata.</div>';
  } else {
    for (const r of prof.recentRuns.slice(0, 6)) {
      const row = document.createElement('div');
      row.className = 'profile-row';
      row.innerHTML = `<span>Piano ${r.floorReached} · ${escapeHtml(r.characterId)} (${escapeHtml(r.result)})</span><span class="profile-meta">K:${r.kills} · ${r.durationS}s</span>`;
      runsList.appendChild(row);
    }
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function openOnlineLobby() {
  ui.scene = 'online';
  const nameInput = getEl('input-player-name');
  if (nameInput && !nameInput.value) {
    nameInput.value = netState.name;
  }
  connect(nameInput ? nameInput.value : netState.name);
  syncLobbyUi();
}

export function bindLobbyUi() {
  const nameInput = getEl('input-player-name');
  const codeInput = getEl('input-room-code');
  if (!nameInput) return;

  nameInput.value = netState.name;

  nameInput.addEventListener('change', () => {
    setPlayerName(nameInput.value);
    if (netState.status === 'connected') connect(nameInput.value);
  });

  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  });

  getEl('btn-create-room').addEventListener('click', () => {
    setPlayerName(nameInput.value);
    createRoom();
  });

  getEl('btn-join-room').addEventListener('click', () => {
    setPlayerName(nameInput.value);
    joinRoom(codeInput.value);
  });

  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      setPlayerName(nameInput.value);
      joinRoom(codeInput.value);
    }
  });

  getEl('btn-copy-code').addEventListener('click', async () => {
    if (!netState.lobby?.code) return;
    try {
      await navigator.clipboard.writeText(netState.lobby.code);
      const btn = getEl('btn-copy-code');
      btn.textContent = 'Copiato!';
      setTimeout(() => { btn.textContent = 'Copia'; }, 1200);
    } catch {}
  });

  getEl('btn-char-prev').addEventListener('click', () => {
    selectedOnlinePos = (selectedOnlinePos - 1 + ONLINE_CHARS.length) % ONLINE_CHARS.length;
    const ch = getSelectedChar();
    const me = getLocalLobbyPlayer();
    sendReady({ charIdx: ch.idx, characterId: ch.id, ready: !!me?.ready, autoPickup: getSetting('pickupMode') !== 'press_e' });
    syncLobbyUi();
  });

  getEl('btn-char-next').addEventListener('click', () => {
    selectedOnlinePos = (selectedOnlinePos + 1) % ONLINE_CHARS.length;
    const ch = getSelectedChar();
    const me = getLocalLobbyPlayer();
    sendReady({ charIdx: ch.idx, characterId: ch.id, ready: !!me?.ready, autoPickup: getSetting('pickupMode') !== 'press_e' });
    syncLobbyUi();
  });

  getEl('btn-toggle-ready').addEventListener('click', () => {
    const ch = getSelectedChar();
    const me = getLocalLobbyPlayer();
    sendReady({ charIdx: ch.idx, characterId: ch.id, ready: !me?.ready, autoPickup: getSetting('pickupMode') !== 'press_e' });
  });

  getEl('btn-start-match').addEventListener('click', () => {
    sendStartGame();
  });

  getEl('btn-leave-room').addEventListener('click', () => {
    leaveRoom();
  });

  getEl('btn-online-back').addEventListener('click', () => {
    leaveRoom();
    ui.scene = 'menu';
    syncLobbyUi();
  });

  const profBtn = getEl('btn-toggle-profile');
  if (profBtn) {
    profBtn.addEventListener('click', () => {
      showProfilePanel = !showProfilePanel;
      if (showProfilePanel && netState.status === 'connected') {
        requestProfile();
      }
      syncLobbyUi();
    });
  }

  const settingsBtn = getEl('btn-online-settings');
  if (settingsBtn) {
    settingsBtn.addEventListener('click', () => {
      openSettings('online', 0);
    });
  }

  onNetChange(() => {
    syncLobbyUi();
  });
}
