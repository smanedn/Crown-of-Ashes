import crypto from 'node:crypto';
import {
  MSG,
  ERR,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LEN,
  RECONNECT_GRACE_MS,
  EMPTY_ROOM_TTL_MS,
  normalizeRoomCode,
  isValidRoomCode,
  encodeMsg,
} from '../shared/protocol.js';
import { Room } from './room.js';

export class LobbyManager {
  constructor({
    maxRooms = 50,
    reconnectGraceMs = RECONNECT_GRACE_MS,
    emptyRoomTtlMs = EMPTY_ROOM_TTL_MS,
    db = null,
  } = {}) {
    this.maxRooms = maxRooms;
    this.reconnectGraceMs = reconnectGraceMs;
    this.emptyRoomTtlMs = emptyRoomTtlMs;
    this.db = db;
    this.rooms = new Map();            // code -> Room
    this.playerToRoom = new Map();     // playerId -> Room
    this.sessionsByToken = new Map();  // resumeToken -> { playerId, name, roomCode, conn }
    this.tokenByPlayerId = new Map();  // playerId -> resumeToken
  }

  registerSession(conn) {
    if (!conn.resumeToken) return;
    this.sessionsByToken.set(conn.resumeToken, {
      playerId: conn.playerId,
      name: conn.name,
      roomCode: this.playerToRoom.get(conn.playerId)?.code || null,
      conn,
    });
    this.tokenByPlayerId.set(conn.playerId, conn.resumeToken);
  }

  clearSessionForPlayer(playerId) {
    const token = this.tokenByPlayerId.get(playerId);
    if (token) {
      this.sessionsByToken.delete(token);
      this.tokenByPlayerId.delete(playerId);
    }
  }

  resumeSession(resumeToken, newConn) {
    if (typeof resumeToken !== 'string' || !resumeToken) return null;
    const session = this.sessionsByToken.get(resumeToken);
    if (!session) return null;

    const room = session.roomCode ? this.rooms.get(session.roomCode) : null;
    if (!room || room.status === 'ended' || !room.players.has(session.playerId)) {
      this.clearSessionForPlayer(session.playerId);
      return null;
    }

    // Two-tab handling: replace previous open socket cleanly
    const oldConn = session.conn;
    if (oldConn && oldConn !== newConn) {
      oldConn.replaced = true;
      if (oldConn.ws && oldConn.ws.readyState === 1) {
        oldConn.ws.send(encodeMsg(MSG.ERROR, {
          code: ERR.SESSION_REPLACED,
          message: 'Session opened in another tab.',
        }));
        oldConn.ws.close(4001, 'Session replaced');
      }
    }

    newConn.playerId = session.playerId;
    newConn.resumeToken = resumeToken;
    newConn.identified = true;
    if (!newConn.name) newConn.name = session.name;

    session.conn = newConn;
    session.name = newConn.name;

    const rebound = room.rebindPlayer(session.playerId, newConn);
    if (rebound.error) {
      this.clearSessionForPlayer(session.playerId);
      return null;
    }

    return { ok: true, room, session };
  }

  generateCode() {
    for (let attempt = 0; attempt < 200; attempt++) {
      const bytes = crypto.randomBytes(ROOM_CODE_LEN);
      let code = '';
      for (let i = 0; i < ROOM_CODE_LEN; i++) {
        code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('Failed to generate unique room code');
  }

  getRoomByCode(rawCode) {
    const code = normalizeRoomCode(rawCode);
    return this.rooms.get(code) || null;
  }

  getRoomForPlayer(playerId) {
    return this.playerToRoom.get(playerId) || null;
  }

  createRoom(conn) {
    this.leaveRoom(conn.playerId);

    if (this.rooms.size >= this.maxRooms) {
      return { error: ERR.MAX_ROOMS_REACHED, message: 'Server room limit reached. Try again later.' };
    }

    const code = this.generateCode();
    const room = new Room(code, {
      reconnectGraceMs: this.reconnectGraceMs,
      emptyRoomTtlMs: this.emptyRoomTtlMs,
      db: this.db,
      onPlayerExpired: (expiredId) => {
        this.playerToRoom.delete(expiredId);
        this.clearSessionForPlayer(expiredId);
      },
      onRoomExpired: (expiredRoom) => {
        for (const pid of expiredRoom.players.keys()) {
          this.playerToRoom.delete(pid);
          this.clearSessionForPlayer(pid);
        }
        this.rooms.delete(expiredRoom.code);
      },
    });
    const res = room.addPlayer(conn);
    if (res.error) return res;

    this.rooms.set(code, room);
    this.playerToRoom.set(conn.playerId, room);
    const token = this.tokenByPlayerId.get(conn.playerId);
    if (token && this.sessionsByToken.has(token)) {
      this.sessionsByToken.get(token).roomCode = code;
    }
    return { ok: true, room };
  }

  joinRoom(rawCode, conn) {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      return { error: ERR.INVALID_CODE, message: 'Invalid room code format.' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { error: ERR.ROOM_NOT_FOUND, message: `Room "${code}" not found.` };
    }

    const existing = this.playerToRoom.get(conn.playerId);
    if (existing && existing.code === code) {
      return { ok: true, room };
    }
    if (existing) {
      this.leaveRoom(conn.playerId);
    }

    const res = room.addPlayer(conn);
    if (res.error) return res;

    this.playerToRoom.set(conn.playerId, room);
    const token = this.tokenByPlayerId.get(conn.playerId);
    if (token && this.sessionsByToken.has(token)) {
      this.sessionsByToken.get(token).roomCode = code;
    }
    return { ok: true, room };
  }

  leaveRoom(playerId) {
    const room = this.playerToRoom.get(playerId);
    if (!room) return { room: null, deleted: false };

    this.playerToRoom.delete(playerId);
    const token = this.tokenByPlayerId.get(playerId);
    if (token && this.sessionsByToken.has(token)) {
      this.sessionsByToken.get(token).roomCode = null;
    }

    const isEmpty = room.removePlayer(playerId);
    if (isEmpty) {
      room.destroy();
      this.rooms.delete(room.code);
      return { room, deleted: true };
    }
    return { room, deleted: false };
  }

  handleDisconnect(conn) {
    if (!conn.identified || conn.replaced) {
      return { room: null, disconnected: false, deleted: false };
    }
    const room = this.playerToRoom.get(conn.playerId);
    if (!room) {
      this.clearSessionForPlayer(conn.playerId);
      return { room: null, disconnected: false, deleted: false };
    }
    if (room.status === 'playing') {
      room.markDisconnected(conn.playerId);
      return { room, disconnected: true, deleted: false };
    }
    const res = this.leaveRoom(conn.playerId);
    this.clearSessionForPlayer(conn.playerId);
    return { room: res.room, disconnected: false, deleted: res.deleted };
  }

  destroyAll() {
    for (const room of this.rooms.values()) {
      room.destroy();
    }
    this.rooms.clear();
    this.playerToRoom.clear();
    this.sessionsByToken.clear();
    this.tokenByPlayerId.clear();
  }
}
