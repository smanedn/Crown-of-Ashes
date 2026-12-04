import {
  PROTOCOL_VERSION,
  MAX_SERVER_MSG_BYTES,
  MSG,
  ERR,
  encodeMsg,
  decodeMsg,
  sanitizeName,
  normalizeRoomCode,
} from '../shared/protocol.js';

const NAME_KEY = 'coa_player_name';
const IDENTITY_KEY = 'coa_identity_token';
const RESUME_KEY = 'coa_resume_token';
const CLOSED_RESUME_KEY = 'coa_closed_resume';
const CLOSED_RESUME_MAX_AGE_MS = 60_000;

function parseLagQueryParams() {
  const cfg = {
    enabled: false,
    delayMs: 120,
    jitterMs: 30,
    lossRate: 0.03,
    droppedInputs: 0,
    droppedSnaps: 0,
  };
  try {
    const params = new URLSearchParams(location.search);
    if (params.has('lag')) {
      const lag = Number(params.get('lag'));
      if (Number.isFinite(lag) && lag >= 0) {
        cfg.enabled = lag > 0;
        cfg.delayMs = lag;
      }
    }
    if (params.has('jitter')) {
      const jit = Number(params.get('jitter'));
      if (Number.isFinite(jit) && jit >= 0) cfg.jitterMs = jit;
    }
    if (params.has('loss')) {
      const loss = Number(params.get('loss'));
      if (Number.isFinite(loss) && loss >= 0 && loss <= 0.5) cfg.lossRate = loss;
    }
  } catch {}
  return cfg;
}

export const netSim = parseLagQueryParams();

export function setLagSim({ enabled, delayMs, jitterMs, lossRate } = {}) {
  if (typeof enabled === 'boolean') netSim.enabled = enabled;
  if (Number.isFinite(delayMs) && delayMs >= 0) netSim.delayMs = delayMs;
  if (Number.isFinite(jitterMs) && jitterMs >= 0) netSim.jitterMs = jitterMs;
  if (Number.isFinite(lossRate) && lossRate >= 0 && lossRate <= 0.5) netSim.lossRate = lossRate;
}

export function toggleLagSim() {
  netSim.enabled = !netSim.enabled;
  return netSim.enabled;
}

function sampleOneWayDelayMs() {
  const halfDelay = netSim.delayMs * 0.5;
  const halfJitter = netSim.jitterMs * 0.5;
  const jitter = (Math.random() * 2 - 1) * halfJitter;
  return Math.max(0, Math.round(halfDelay + jitter));
}

function loadInitialResumeToken() {
  try {
    const sess = sessionStorage.getItem(RESUME_KEY);
    if (sess) return sess;
    const rawClosed = localStorage.getItem(CLOSED_RESUME_KEY);
    if (rawClosed) {
      localStorage.removeItem(CLOSED_RESUME_KEY);
      const parsed = JSON.parse(rawClosed);
      if (parsed && typeof parsed.token === 'string' && Date.now() - (parsed.ts || 0) < CLOSED_RESUME_MAX_AGE_MS) {
        sessionStorage.setItem(RESUME_KEY, parsed.token);
        return parsed.token;
      }
    }
  } catch {}
  return null;
}

export function clearStoredResumeToken() {
  netState.resumeToken = null;
  try { sessionStorage.removeItem(RESUME_KEY); } catch {}
  try { localStorage.removeItem(CLOSED_RESUME_KEY); } catch {}
}

export const netState = {
  status: 'disconnected', // 'disconnected' | 'connecting' | 'connected'
  reconnecting: false,
  playerId: null,
  name: (() => {
    try { return sanitizeName(localStorage.getItem(NAME_KEY) || 'Player'); }
    catch { return 'Player'; }
  })(),
  resumeToken: loadInitialResumeToken(),
  identityToken: (() => {
    try { return localStorage.getItem(IDENTITY_KEY) || null; }
    catch { return null; }
  })(),
  profile: null,
  lobby: null,
  matchInfo: null,
  pingMs: null,
  lastSnapBytes: 0,
  error: null,
};

let ws = null;
let pingTimer = null;
let reconnectTimer = null;
let autoResumeProbe = false;
const changeListeners = new Set();
const startListeners = new Set();
const snapListeners = new Set();
const eventListeners = new Set();

function notifyChange() {
  for (const fn of changeListeners) fn(netState);
}

export function onNetChange(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function onMatchStart(fn) {
  startListeners.add(fn);
  return () => startListeners.delete(fn);
}

export function onSnapshot(fn) {
  snapListeners.add(fn);
  return () => snapListeners.delete(fn);
}

export function onServerEvents(fn) {
  eventListeners.add(fn);
  return () => eventListeners.delete(fn);
}

function getWsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}`;
}

function send(type, payload = {}) {
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    netState.error = 'Not connected to server.';
    notifyChange();
    return false;
  }
  ws.send(encodeMsg(type, payload));
  return true;
}

function stopPing() {
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

function stopReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

// Save resumeToken for a reopened tab ONLY when an active match tab closes
try {
  window.addEventListener('pagehide', () => {
    if (netState.matchInfo && netState.resumeToken) {
      try {
        localStorage.setItem(
          CLOSED_RESUME_KEY,
          JSON.stringify({ token: netState.resumeToken, ts: Date.now() })
        );
      } catch {}
    }
  });
} catch {}

export function tryAutoResume() {
  try {
    const params = new URLSearchParams(location.search);
    if (params.get('noresume') === '1') return false;
  } catch {}
  if (!netState.resumeToken) return false;
  autoResumeProbe = true;
  connect(netState.name);
  return true;
}

export function setPlayerName(rawName) {
  netState.name = sanitizeName(rawName);
  try { localStorage.setItem(NAME_KEY, netState.name); } catch {}
}

export function connect(rawName) {
  if (rawName !== undefined) setPlayerName(rawName);
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    if (ws.readyState === WebSocket.OPEN) {
      send(MSG.HELLO, {
        v: PROTOCOL_VERSION,
        name: netState.name,
        resumeToken: netState.resumeToken,
        identityToken: netState.identityToken,
      });
    }
    return;
  }

  netState.status = 'connecting';
  netState.error = null;
  notifyChange();

  const socket = new WebSocket(getWsUrl());
  ws = socket;

  socket.addEventListener('open', () => {
    if (ws !== socket) return;
    send(MSG.HELLO, {
      v: PROTOCOL_VERSION,
      name: netState.name,
      resumeToken: netState.resumeToken,
      identityToken: netState.identityToken,
    });
    stopPing();
    pingTimer = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        const sendPing = () => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(encodeMsg(MSG.PING, { t: Date.now() }));
          }
        };
        if (netSim.enabled) {
          const ts = Date.now();
          setTimeout(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(encodeMsg(MSG.PING, { t: ts }));
            }
          }, sampleOneWayDelayMs());
        } else {
          sendPing();
        }
      }
    }, 3000);
  });

  socket.addEventListener('message', (ev) => {
    if (ws !== socket) return;
    const decoded = decodeMsg(ev.data, MAX_SERVER_MSG_BYTES);
    if (decoded.error) return;
    const { msg } = decoded;

    if (msg.type === MSG.PONG) {
      if (typeof msg.t === 'number') {
        const applyPong = () => {
          netState.pingMs = Math.max(0, Date.now() - msg.t);
          notifyChange();
        };
        if (netSim.enabled) {
          setTimeout(applyPong, sampleOneWayDelayMs());
        } else {
          applyPong();
        }
      }
      return;
    }

    if (msg.type === MSG.WELCOME) {
      stopReconnectTimer();
      netState.status = 'connected';
      netState.reconnecting = false;
      netState.playerId = msg.playerId;
      netState.name = msg.name || netState.name;
      netState.resumeToken = msg.resumeToken || null;
      if (typeof msg.identityToken === 'string' && msg.identityToken.length > 0) {
        netState.identityToken = msg.identityToken;
        try { localStorage.setItem(IDENTITY_KEY, msg.identityToken); } catch {}
      }
      if (msg.profile) {
        netState.profile = msg.profile;
      }
      netState.error = null;
      if (netState.resumeToken) {
        try { sessionStorage.setItem(RESUME_KEY, netState.resumeToken); } catch {}
      }
      if (autoResumeProbe) {
        autoResumeProbe = false;
        if (!msg.resumed) {
          // Stale token (room expired or server restarted): disconnect quietly and stay on menu
          clearStoredResumeToken();
          disconnect();
          return;
        }
      }
      socket.send(encodeMsg(MSG.PING, { t: Date.now() }));
      notifyChange();
      return;
    }

    if (msg.type === MSG.LOBBY) {
      netState.lobby = {
        code: msg.code,
        hostId: msg.hostId,
        status: msg.status,
        maxPlayers: msg.maxPlayers,
        players: msg.players || [],
      };
      netState.error = null;
      notifyChange();
      return;
    }

    if (msg.type === MSG.START) {
      netState.matchInfo = {
        code: msg.code,
        runSeed: msg.runSeed,
        floor: msg.floor ?? 0,
        players: msg.players || [],
        mapHash: msg.mapHash || null,
      };
      netState.error = null;
      notifyChange();
      for (const fn of startListeners) fn(netState.matchInfo);
      return;
    }

    if (msg.type === MSG.SNAP) {
      const byteLen = typeof ev.data === 'string' ? ev.data.length : 0;
      const deliverSnap = () => {
        if (ws !== socket) return;
        netState.lastSnapBytes = byteLen;
        for (const fn of snapListeners) fn(msg);
      };
      if (netSim.enabled) {
        if (Math.random() < netSim.lossRate) {
          netSim.droppedSnaps++;
          return;
        }
        setTimeout(deliverSnap, sampleOneWayDelayMs());
      } else {
        deliverSnap();
      }
      return;
    }

    if (msg.type === MSG.EVENT) {
      if (Array.isArray(msg.events)) {
        for (const fn of eventListeners) fn(msg.events, msg.t);
      }
      return;
    }

    if (msg.type === MSG.PROFILE) {
      if (msg.profile) {
        netState.profile = msg.profile;
        notifyChange();
      }
      return;
    }

    if (msg.type === MSG.ERROR) {
      if (msg.code === ERR.SESSION_REPLACED) {
        stopReconnectTimer();
        netState.reconnecting = false;
        netState.matchInfo = null;
        clearStoredResumeToken();
      }
      netState.error = msg.message || msg.code || 'Server error';
      notifyChange();
    }
  });

  socket.addEventListener('close', (ev) => {
    if (ws !== socket) return;
    stopPing();
    ws = null;
    netState.status = 'disconnected';
    netState.lobby = null;
    netState.pingMs = null;

    const shouldAutoReconnect =
      Boolean(netState.matchInfo && netState.resumeToken) &&
      ev.code !== 4001 && // session replaced
      ev.code !== 4008;   // rate limited

    if (shouldAutoReconnect) {
      netState.reconnecting = true;
      stopReconnectTimer();
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (netState.matchInfo && netState.resumeToken && !ws) {
          connect(netState.name);
        }
      }, 1500);
    } else {
      netState.reconnecting = false;
    }
    notifyChange();
  });

  socket.addEventListener('error', () => {
    if (ws !== socket) return;
    netState.error = 'Impossibile connettersi al server WebSocket.';
    notifyChange();
  });
}

export function disconnect() {
  stopPing();
  stopReconnectTimer();
  autoResumeProbe = false;
  if (ws) {
    const old = ws;
    ws = null;
    old.close();
  }
  netState.status = 'disconnected';
  netState.reconnecting = false;
  netState.lobby = null;
  netState.matchInfo = null;
  netState.pingMs = null;
  notifyChange();
}

export function createRoom() {
  netState.error = null;
  return send(MSG.CREATE_ROOM);
}

export function joinRoom(rawCode) {
  netState.error = null;
  const code = normalizeRoomCode(rawCode);
  return send(MSG.JOIN_ROOM, { code });
}

export function leaveRoom() {
  stopReconnectTimer();
  netState.reconnecting = false;
  netState.lobby = null;
  netState.matchInfo = null;
  netState.error = null;
  clearStoredResumeToken();
  if (ws && ws.readyState === WebSocket.OPEN) {
    send(MSG.LEAVE_ROOM);
  }
  notifyChange();
}

export function sendReady({ charIdx, characterId, ready, autoPickup }) {
  const payload = { charIdx, characterId, ready };
  if (typeof autoPickup === 'boolean') payload.autoPickup = autoPickup;
  return send(MSG.READY, payload);
}

export function sendStartGame() {
  return send(MSG.START_GAME);
}

export function sendInput(input) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  const frame = encodeMsg(MSG.INPUT, input);
  if (netSim.enabled) {
    if (Math.random() < netSim.lossRate) {
      netSim.droppedInputs++;
      return false;
    }
    const targetWs = ws;
    setTimeout(() => {
      if (ws === targetWs && targetWs.readyState === WebSocket.OPEN) {
        targetWs.send(frame);
      }
    }, sampleOneWayDelayMs());
    return true;
  }
  ws.send(frame);
  return true;
}

export function sendContinueEndless() {
  return send(MSG.CONTINUE_ENDLESS);
}

export function requestProfile() {
  return send(MSG.GET_PROFILE);
}
