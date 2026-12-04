import crypto from 'node:crypto';
import {
  ERR,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LEN,
  normalizeRoomCode,
  isValidRoomCode,
} from '../shared/protocol.js';
import { Room } from './room.js';

export class LobbyManager {
  constructor({ maxRooms = 50 } = {}) {
    this.maxRooms = maxRooms;
    this.rooms = new Map();        // code -> Room
    this.playerToRoom = new Map(); // playerId -> Room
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
    const room = new Room(code);
    const res = room.addPlayer(conn);
    if (res.error) return res;

    this.rooms.set(code, room);
    this.playerToRoom.set(conn.playerId, room);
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
    return { ok: true, room };
  }

  leaveRoom(playerId) {
    const room = this.playerToRoom.get(playerId);
    if (!room) return { room: null, deleted: false };

    this.playerToRoom.delete(playerId);
    const isEmpty = room.removePlayer(playerId);
    if (isEmpty) {
      room.destroy();
      this.rooms.delete(room.code);
      return { room, deleted: true };
    }
    return { room, deleted: false };
  }

  destroyAll() {
    for (const room of this.rooms.values()) {
      room.destroy();
    }
    this.rooms.clear();
    this.playerToRoom.clear();
  }
}
