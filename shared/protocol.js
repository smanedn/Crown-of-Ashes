// ══ NETWORK PROTOCOL CONSTANTS & HELPERS (v2.0) ══
export const PROTOCOL_VERSION = 1;
export const MAX_PLAYERS_PER_ROOM = 4;
export const MAX_MSG_BYTES = 1024;           // Client -> Server max message size
export const MAX_SERVER_MSG_BYTES = 65536;   // Server -> Client max snapshot/event size
export const MAX_INPUTS_PER_SEC = 90;        // Anti-cheat input rate limit
export const RECONNECT_GRACE_MS = 30_000;    // 30s grace period for disconnected players
export const EMPTY_ROOM_TTL_MS = 60_000;     // 60s before destroying an empty active room
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LEN = 4;

export const MSG = {
  // Client -> Server
  HELLO: 'hello',
  CREATE_ROOM: 'createRoom',
  JOIN_ROOM: 'joinRoom',
  LEAVE_ROOM: 'leaveRoom',
  READY: 'ready',
  START_GAME: 'startGame',
  CONTINUE_ENDLESS: 'continueEndless',
  GET_PROFILE: 'getProfile',
  INPUT: 'input',

  // Server -> Client
  WELCOME: 'welcome',
  LOBBY: 'lobby',
  START: 'start',
  SNAP: 'snap',
  EVENT: 'event',
  PROFILE: 'profile',
  ERROR: 'error',

  // Bidirectional
  PING: 'ping',
  PONG: 'pong',
};

export const ERR = {
  VERSION_MISMATCH: 'VERSION_MISMATCH',
  BAD_MESSAGE: 'BAD_MESSAGE',
  MSG_TOO_LARGE: 'MSG_TOO_LARGE',
  NOT_IDENTIFIED: 'NOT_IDENTIFIED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  ROOM_FULL: 'ROOM_FULL',
  ROOM_IN_PROGRESS: 'ROOM_IN_PROGRESS',
  MAX_ROOMS_REACHED: 'MAX_ROOMS_REACHED',
  NOT_HOST: 'NOT_HOST',
  NOT_ALL_READY: 'NOT_ALL_READY',
  INVALID_CODE: 'INVALID_CODE',
  RATE_LIMITED: 'RATE_LIMITED',
  SESSION_REPLACED: 'SESSION_REPLACED',
};

export function createEmptyInput(seq = 0) {
  return {
    seq,
    mx: 0,
    my: 0,
    aim: 0,
    fire: false,
    dash: false,
    interact: false,
  };
}

export function sanitizeInput(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const seq = Number.isInteger(raw.seq) && raw.seq >= 0 ? raw.seq : null;
  if (seq === null) return null;

  const mx = raw.mx > 0 ? 1 : raw.mx < 0 ? -1 : 0;
  const my = raw.my > 0 ? 1 : raw.my < 0 ? -1 : 0;

  let aim = Number(raw.aim);
  if (!Number.isFinite(aim)) {
    aim = 0;
  } else {
    // Normalize into [-PI, PI]
    aim = Math.atan2(Math.sin(aim), Math.cos(aim));
  }

  return {
    seq,
    mx,
    my,
    aim,
    fire: Boolean(raw.fire),
    dash: Boolean(raw.dash),
    interact: Boolean(raw.interact),
  };
}

export function sanitizeName(raw) {
  if (typeof raw !== 'string') return 'Player';
  const cleaned = raw.replace(/[\r\n\t]/g, ' ').trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : 'Player';
}

export function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase();
}

export function isValidRoomCode(code) {
  if (typeof code !== 'string' || code.length !== ROOM_CODE_LEN) return false;
  for (let i = 0; i < code.length; i++) {
    if (!ROOM_CODE_ALPHABET.includes(code[i])) return false;
  }
  return true;
}

export function encodeMsg(type, payload = {}) {
  return JSON.stringify({ type, ...payload });
}

export function decodeMsg(raw, maxBytes = MAX_MSG_BYTES) {
  const str = typeof raw === 'string' ? raw : raw.toString('utf8');
  if (str.length > maxBytes) {
    return { error: ERR.MSG_TOO_LARGE, message: 'Message exceeds maximum size.' };
  }
  let obj;
  try {
    obj = JSON.parse(str);
  } catch {
    return { error: ERR.BAD_MESSAGE, message: 'Malformed JSON message.' };
  }
  if (!obj || typeof obj !== 'object' || typeof obj.type !== 'string') {
    return { error: ERR.BAD_MESSAGE, message: 'Missing message type.' };
  }
  return { msg: obj };
}
