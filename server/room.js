import crypto from 'node:crypto';
import { CHARS } from '../shared/data.js';
import { createWorld, hashWorldState } from '../shared/sim.js';
import { MSG, ERR, MAX_PLAYERS_PER_ROOM, encodeMsg } from '../shared/protocol.js';

function resolveOnlineCharIdx({ characterId, charIdx } = {}) {
  let idx = 0;
  if (typeof characterId === 'string') {
    const found = CHARS.findIndex(c => c.id === characterId);
    if (found >= 0) idx = found;
  } else if (Number.isInteger(charIdx) && charIdx >= 0 && charIdx < CHARS.length) {
    idx = charIdx;
  }
  if (CHARS[idx]?.coop) idx = 0;
  return idx;
}

export class Room {
  constructor(code) {
    this.code = code;
    this.hostId = null;
    this.status = 'lobby'; // 'lobby' | 'playing' | 'ended'
    this.players = new Map(); // playerId -> { id, name, charIdx, characterId, ready, conn }
    this.world = null;
    this.runSeed = null;
    this.createdAt = Date.now();
  }

  addPlayer(conn) {
    if (this.status !== 'lobby') {
      return { error: ERR.ROOM_IN_PROGRESS, message: 'Match has already started.' };
    }
    if (this.players.size >= MAX_PLAYERS_PER_ROOM) {
      return { error: ERR.ROOM_FULL, message: `Room is full (max ${MAX_PLAYERS_PER_ROOM} players).` };
    }
    if (!this.players.has(conn.playerId)) {
      this.players.set(conn.playerId, {
        id: conn.playerId,
        name: conn.name,
        charIdx: 0,
        characterId: CHARS[0].id,
        ready: false,
        conn,
      });
      if (!this.hostId) {
        this.hostId = conn.playerId;
      }
    }
    return { ok: true };
  }

  removePlayer(playerId) {
    if (!this.players.has(playerId)) return this.players.size === 0;
    this.players.delete(playerId);
    if (this.hostId === playerId) {
      const next = this.players.keys().next();
      this.hostId = next.done ? null : next.value;
    }
    return this.players.size === 0;
  }

  setPlayerReady(playerId, payload = {}) {
    const p = this.players.get(playerId);
    if (!p) return { error: ERR.ROOM_NOT_FOUND, message: 'Player not in room.' };
    if (this.status !== 'lobby') {
      return { error: ERR.ROOM_IN_PROGRESS, message: 'Cannot change ready state after start.' };
    }
    if (payload.characterId !== undefined || payload.charIdx !== undefined) {
      const idx = resolveOnlineCharIdx(payload);
      p.charIdx = idx;
      p.characterId = CHARS[idx].id;
    }
    if (typeof payload.ready === 'boolean') {
      p.ready = payload.ready;
    } else {
      p.ready = true;
    }
    return { ok: true, player: p };
  }

  canStart(requesterId) {
    if (this.status !== 'lobby') {
      return { error: ERR.ROOM_IN_PROGRESS, message: 'Match already in progress.' };
    }
    if (requesterId !== this.hostId) {
      return { error: ERR.NOT_HOST, message: 'Only the host can start the match.' };
    }
    if (this.players.size === 0) {
      return { error: ERR.NOT_ALL_READY, message: 'No players in room.' };
    }
    for (const p of this.players.values()) {
      if (!p.ready) {
        return { error: ERR.NOT_ALL_READY, message: 'All players must be ready before starting.' };
      }
    }
    return { ok: true };
  }

  startMatch(requesterId, forcedSeed = null) {
    const check = this.canStart(requesterId);
    if (check.error) return check;

    const runSeed =
      forcedSeed !== null && forcedSeed !== undefined
        ? (forcedSeed >>> 0)
        : crypto.randomBytes(4).readUInt32BE(0);

    const playerSpecs = [...this.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      charIdx: p.charIdx,
      characterId: p.characterId,
    }));

    this.runSeed = runSeed;
    this.world = createWorld({
      runSeed,
      floorIdx: 0,
      charIdx: playerSpecs[0].charIdx,
      playerSpecs,
    });
    this.status = 'playing';

    const startPayload = {
      code: this.code,
      runSeed,
      floor: 0,
      players: playerSpecs,
      mapHash: hashWorldState(this.world),
    };

    this.broadcast(MSG.START, startPayload);
    return { ok: true, startPayload };
  }

  getLobbyPayload() {
    return {
      code: this.code,
      hostId: this.hostId,
      status: this.status,
      maxPlayers: MAX_PLAYERS_PER_ROOM,
      players: [...this.players.values()].map(p => ({
        id: p.id,
        name: p.name,
        charIdx: p.charIdx,
        characterId: p.characterId,
        ready: p.ready,
      })),
    };
  }

  broadcast(type, payload) {
    const frame = encodeMsg(type, payload);
    for (const p of this.players.values()) {
      const ws = p.conn?.ws;
      if (ws && ws.readyState === 1) {
        ws.send(frame);
      }
    }
  }
}
