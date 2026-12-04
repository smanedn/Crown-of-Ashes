import crypto from 'node:crypto';
import { FIXED_DT } from '../shared/constants.js';
import { CHARS } from '../shared/data.js';
import { createWorld, step, nextFloor, hashWorldState } from '../shared/sim.js';
import {
  MSG,
  ERR,
  MAX_PLAYERS_PER_ROOM,
  RECONNECT_GRACE_MS,
  EMPTY_ROOM_TTL_MS,
  createEmptyInput,
  sanitizeInput,
  encodeMsg,
} from '../shared/protocol.js';

export const SNAPSHOT_EVERY = 3; // 60 / 3 = 20 snapshots/s
export const MAX_STALE_TICKS = 5;
export const MAX_INPUT_QUEUE = 32;

function r1(v) {
  return Math.round(v * 10) / 10;
}

function r3(v) {
  return Math.round(v * 1000) / 1000;
}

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

function serializeItemRef(def) {
  if (!def) return null;
  if (def.id === '_smallkey' || def.id === '_bigkey') {
    return {
      id: def.id,
      name: def.name,
      icon: def.icon,
      color: def.color,
      rar: def.rar,
      desc: def.desc,
    };
  }
  return { id: def.id };
}

function sendFrame(ws, type, payload) {
  if (ws && ws.readyState === 1) {
    ws.send(encodeMsg(type, payload));
  }
}

export class Room {
  constructor(code, {
    reconnectGraceMs = RECONNECT_GRACE_MS,
    emptyRoomTtlMs = EMPTY_ROOM_TTL_MS,
    onPlayerExpired = null,
    onRoomExpired = null,
    db = null,
  } = {}) {
    this.code = code;
    this.hostId = null;
    this.status = 'lobby'; // 'lobby' | 'playing' | 'ended'
    this.players = new Map();
    this.world = null;
    this.runSeed = null;
    this.timer = null;
    this.emptyTimer = null;
    this.reconnectGraceMs = reconnectGraceMs;
    this.emptyRoomTtlMs = emptyRoomTtlMs;
    this.onPlayerExpired = onPlayerExpired;
    this.onRoomExpired = onRoomExpired;
    this.db = db;
    this.matchStartedAt = null;
    this.runRecorded = false;
    this.runParticipants = new Map();
    this.createdAt = Date.now();
  }

  getConnectedCount() {
    let n = 0;
    for (const p of this.players.values()) {
      if (!p.disconnected) n++;
    }
    return n;
  }

  getPlayerSpecs() {
    return [...this.players.values()].map(p => ({
      id: p.id,
      name: p.name,
      charIdx: p.charIdx,
      characterId: p.characterId,
      autoPickup: p.autoPickup !== false,
    }));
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
        dbPlayerId: conn.dbPlayerId || null,
        name: conn.name,
        charIdx: 0,
        characterId: CHARS[0].id,
        ready: false,
        autoPickup: true,
        disconnected: false,
        disconnectTimer: null,
        conn,
        inputQueue: [],
        lastInput: createEmptyInput(0),
        lastReceivedSeq: 0,
        lastAckSeq: 0,
        staleTicks: 0,
      });
      if (!this.hostId) {
        this.hostId = conn.playerId;
      }
    }
    return { ok: true };
  }

  removePlayer(playerId) {
    const p = this.players.get(playerId);
    if (!p) return this.players.size === 0;
    if (p.disconnectTimer) {
      clearTimeout(p.disconnectTimer);
      p.disconnectTimer = null;
    }
    this.players.delete(playerId);
    if (this.world) {
      this.world.players = this.world.players.filter(wp => wp.id !== playerId);
    }
    if (this.hostId === playerId) {
      const next = this.players.keys().next();
      this.hostId = next.done ? null : next.value;
    }
    if (this.players.size === 0) {
      this.stopLoop();
      return true;
    }
    return false;
  }

  markDisconnected(playerId) {
    const p = this.players.get(playerId);
    if (!p || this.status !== 'playing') return false;
    p.disconnected = true;
    p.inputQueue = [];
    p.lastInput = createEmptyInput(p.lastAckSeq);

    if (this.world) {
      const wp = this.world.players.find(w => w.id === playerId);
      if (wp) wp.disconnected = true;
    }

    if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
    p.disconnectTimer = setTimeout(() => {
      this.expirePlayer(playerId);
    }, this.reconnectGraceMs);

    this.broadcast(MSG.EVENT, {
      t: this.world?.tick || 0,
      events: [{ type: 'playerDisconnected', playerId, name: p.name, graceMs: this.reconnectGraceMs }],
    });
    this.broadcastSnapshot();

    if (this.getConnectedCount() === 0) {
      this.scheduleEmptyCleanup();
    }
    return true;
  }

  expirePlayer(playerId) {
    const p = this.players.get(playerId);
    if (!p || !p.disconnected) return;
    p.disconnectTimer = null;
    const name = p.name;
    const isEmpty = this.removePlayer(playerId);

    if (this.onPlayerExpired) {
      this.onPlayerExpired(playerId, this);
    }

    if (!isEmpty) {
      this.broadcast(MSG.EVENT, {
        t: this.world?.tick || 0,
        events: [{ type: 'playerRemoved', playerId, name }],
      });
      this.broadcastSnapshot();
    } else if (!this.emptyTimer) {
      this.scheduleEmptyCleanup();
    }
  }

  scheduleEmptyCleanup() {
    if (this.emptyTimer) return;
    this.emptyTimer = setTimeout(() => {
      this.emptyTimer = null;
      if (this.getConnectedCount() === 0) {
        this.destroy();
        if (this.onRoomExpired) this.onRoomExpired(this);
      }
    }, this.emptyRoomTtlMs);
  }

  cancelEmptyCleanup() {
    if (this.emptyTimer) {
      clearTimeout(this.emptyTimer);
      this.emptyTimer = null;
    }
  }

  rebindPlayer(playerId, newConn) {
    const p = this.players.get(playerId);
    if (!p) return { error: ERR.ROOM_NOT_FOUND, message: 'Player no longer in room.' };

    if (p.disconnectTimer) {
      clearTimeout(p.disconnectTimer);
      p.disconnectTimer = null;
    }
    this.cancelEmptyCleanup();

    p.conn = newConn;
    p.name = newConn.name || p.name;
    p.disconnected = false;
    // Reset input sequence baseline so the reopened client starting at seq 1 is accepted immediately
    p.inputQueue = [];
    p.lastReceivedSeq = 0;
    p.lastAckSeq = 0;
    p.staleTicks = 0;
    p.lastInput = createEmptyInput(0);

    if (this.world) {
      const wp = this.world.players.find(w => w.id === playerId);
      if (wp) wp.disconnected = false;
    }

    return { ok: true, player: p };
  }

  sendResumeState(conn) {
    if (!this.world || this.status !== 'playing') return;
    const startPayload = {
      code: this.code,
      runSeed: this.runSeed,
      floor: this.world.floorIdx,
      players: this.getPlayerSpecs(),
      mapHash: hashWorldState(this.world),
      resumed: true,
    };
    sendFrame(conn.ws, MSG.START, startPayload);
    sendFrame(conn.ws, MSG.SNAP, this.buildSnapshot());

    this.broadcast(MSG.EVENT, {
      t: this.world.tick,
      events: [{ type: 'playerReconnected', playerId: conn.playerId, name: conn.name }],
    });
    this.broadcastSnapshot();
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
    if (typeof payload.autoPickup === 'boolean') {
      p.autoPickup = payload.autoPickup;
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

  startMatch(requesterId, forcedSeed = null, { autoStartLoop = true } = {}) {
    const check = this.canStart(requesterId);
    if (check.error) return check;

    const runSeed =
      forcedSeed !== null && forcedSeed !== undefined
        ? (forcedSeed >>> 0)
        : crypto.randomBytes(4).readUInt32BE(0);

    const playerSpecs = this.getPlayerSpecs();

    for (const p of this.players.values()) {
      p.inputQueue = [];
      p.lastInput = createEmptyInput(0);
      p.lastReceivedSeq = 0;
      p.lastAckSeq = 0;
      p.staleTicks = 0;
    }

    this.runSeed = runSeed;
    this.matchStartedAt = Date.now();
    this.runRecorded = false;
    this.runParticipants.clear();
    for (const p of this.players.values()) {
      this.runParticipants.set(p.id, {
        dbPlayerId: p.dbPlayerId || null,
        characterId: p.characterId,
        kills: 0,
        damageDealt: 0,
        items: [],
      });
    }
    this.world = createWorld({
      runSeed,
      floorIdx: 0,
      charIdx: playerSpecs[0].charIdx,
      playerSpecs,
      onlineMode: true,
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
    this.broadcastSnapshot();
    if (autoStartLoop) {
      this.startLoop();
    }
    return { ok: true, startPayload };
  }

  enqueueInput(playerId, rawInput) {
    if (this.status !== 'playing' || !this.world) return { ok: false, ignored: true };
    const p = this.players.get(playerId);
    if (!p) return { error: ERR.ROOM_NOT_FOUND, message: 'Player not in room.' };
    if (p.disconnected) return { ok: false, ignored: true };

    const input = sanitizeInput(rawInput);
    if (!input) {
      return { error: ERR.BAD_MESSAGE, message: 'Invalid input payload.' };
    }
    if (input.seq <= p.lastReceivedSeq) {
      return { ok: true, ignored: true };
    }
    p.lastReceivedSeq = input.seq;
    if (p.inputQueue.length >= MAX_INPUT_QUEUE) {
      p.inputQueue.shift();
    }
    p.inputQueue.push(input);
    return { ok: true };
  }

  collectInputs() {
    const inputsByPlayerId = {};
    for (const p of this.players.values()) {
      if (p.disconnected) {
        inputsByPlayerId[p.id] = createEmptyInput(p.lastAckSeq);
        continue;
      }
      if (p.inputQueue.length > 0) {
        const inp = p.inputQueue.shift();
        p.lastInput = inp;
        p.lastAckSeq = inp.seq;
        p.staleTicks = 0;
        inputsByPlayerId[p.id] = inp;
      } else {
        p.staleTicks++;
        if (p.staleTicks <= MAX_STALE_TICKS) {
          inputsByPlayerId[p.id] = {
            seq: p.lastAckSeq,
            mx: p.lastInput.mx,
            my: p.lastInput.my,
            aim: p.lastInput.aim,
            fire: p.lastInput.fire,
            dash: false,
            interact: false,
          };
        } else {
          inputsByPlayerId[p.id] = {
            seq: p.lastAckSeq,
            mx: 0,
            my: 0,
            aim: p.lastInput.aim,
            fire: false,
            dash: false,
            interact: false,
          };
        }
      }
    }
    return inputsByPlayerId;
  }

  startLoop() {
    if (this.timer) return;
    let last = process.hrtime.bigint();
    let acc = 0;
    this.timer = setInterval(() => {
      if (this.status !== 'playing' || !this.world) {
        this.stopLoop();
        return;
      }
      const now = process.hrtime.bigint();
      acc += Number(now - last) / 1e9;
      last = now;
      acc = Math.min(acc, 0.25);
      while (acc >= FIXED_DT) {
        this.tick();
        acc -= FIXED_DT;
      }
    }, 4);
  }

  stopLoop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  snapshotParticipantStats() {
    if (!this.world) return;
    for (const wp of this.world.players) {
      const entry = this.runParticipants.get(wp.id);
      if (!entry) continue;
      entry.kills = wp.kills || 0;
      entry.damageDealt = wp.damageDealt || 0;
      entry.items = (wp.inv || []).map(en => ({ id: en.id, count: en.count }));
    }
  }

  awardAchievement(playerId, eventName, amount = 1) {
    if (!this.db) return;
    const rp = this.players.get(playerId);
    if (!rp || !rp.dbPlayerId) return;
    const newlyDone = this.db.recordAchievementEvent(rp.dbPlayerId, eventName, amount);
    if (newlyDone.length > 0 && !rp.disconnected && rp.conn?.ws) {
      sendFrame(rp.conn.ws, MSG.EVENT, {
        t: this.world?.tick || 0,
        events: newlyDone.map(a => ({
          type: 'achievementUnlocked',
          code: a.code,
          label: a.label,
          desc: a.desc,
          reward: a.reward,
        })),
      });
      sendFrame(rp.conn.ws, MSG.PROFILE, { profile: this.db.getProfile(rp.dbPlayerId) });
    }
  }

  processPersistenceEvents(events) {
    if (!this.db || !this.world || !Array.isArray(events) || events.length === 0) return;
    this.snapshotParticipantStats();
    for (const ev of events) {
      if (ev.type === 'enemyKilled' && ev.killerId) {
        this.awardAchievement(ev.killerId, 'enemy_killed', 1);
      } else if (ev.type === 'roomCleared') {
        for (const wp of this.world.players) {
          if (wp && wp.hp > 0 && !wp.disconnected) {
            this.awardAchievement(wp.id, 'room_cleared', 1);
          }
        }
      } else if (ev.type === 'bossDefeated') {
        for (const pid of this.players.keys()) {
          this.awardAchievement(pid, 'boss_killed', 1);
        }
      } else if (ev.type === 'floorChanged') {
        for (const pid of this.players.keys()) {
          this.awardAchievement(pid, 'floor_cleared', 1);
        }
        if (Array.isArray(ev.noDamagePlayerIds)) {
          for (const pid of ev.noDamagePlayerIds) {
            this.awardAchievement(pid, 'no_damage_floor', 1);
          }
        }
      } else if (ev.type === 'endlessChoice') {
        this.finalizeRun('victory');
      } else if (ev.type === 'gameOver') {
        this.finalizeRun('death');
      }
    }
  }

  finalizeRun(result = 'abandoned') {
    if (!this.db || !this.world || this.runRecorded) return null;
    this.runRecorded = true;
    this.snapshotParticipantStats();
    const runId = this.db.recordRun({
      seed: this.runSeed,
      startedAt: this.matchStartedAt,
      durationS: Math.round(this.world.time || 0),
      floorReached: (this.world.floorIdx || 0) + 1,
      result,
      players: [...this.runParticipants.values()],
    });
    for (const rp of this.players.values()) {
      if (rp.dbPlayerId && !rp.disconnected && rp.conn?.ws) {
        sendFrame(rp.conn.ws, MSG.PROFILE, { profile: this.db.getProfile(rp.dbPlayerId) });
      }
    }
    return runId;
  }

  destroy() {
    if (this.status === 'playing' && this.world && !this.runRecorded) {
      this.finalizeRun('abandoned');
    }
    this.stopLoop();
    this.cancelEmptyCleanup();
    for (const p of this.players.values()) {
      if (p.disconnectTimer) {
        clearTimeout(p.disconnectTimer);
        p.disconnectTimer = null;
      }
    }
    this.status = 'ended';
  }

  tick() {
    if (!this.world || this.status !== 'playing') return;
    if (this.world.status !== 'playing') return;
    if (this.getConnectedCount() === 0) return;

    const inputs = this.collectInputs();
    const events = step(this.world, inputs, FIXED_DT);

    if (events.length > 0) {
      this.broadcast(MSG.EVENT, { t: this.world.tick, events });
      this.processPersistenceEvents(events);
    }

    const forceSnap = events.some(
      e =>
        e.type === 'roomEntered' ||
        e.type === 'roomCleared' ||
        e.type === 'bossDefeated' ||
        e.type === 'trapdoorOpened' ||
        e.type === 'playerDied' ||
        e.type === 'floorChanged' ||
        e.type === 'gameOver' ||
        e.type === 'endlessChoice'
    );
    if (forceSnap || this.world.tick % SNAPSHOT_EVERY === 0) {
      this.broadcastSnapshot();
    }
  }

  continueEndless(requesterId) {
    if (!this.world || this.status !== 'playing') {
      return { error: ERR.ROOM_NOT_FOUND, message: 'No active match.' };
    }
    if (requesterId !== this.hostId) {
      return { error: ERR.NOT_HOST, message: 'Only the host can continue to Endless.' };
    }
    if (this.world.status !== 'endlesschoice') {
      return { error: ERR.BAD_MESSAGE, message: 'Match is not waiting for endless choice.' };
    }
    this.world.events = [];
    nextFloor(this.world);
    if (this.world.events.length > 0) {
      this.broadcast(MSG.EVENT, { t: this.world.tick, events: this.world.events });
    }
    this.broadcastSnapshot();
    return { ok: true };
  }

  buildSnapshot() {
    const world = this.world;
    const room = world.map[world.currentRoom];
    const ack = {};
    for (const p of this.players.values()) {
      ack[p.id] = p.lastAckSeq;
    }

    return {
      t: world.tick,
      time: r1(world.time),
      ack,
      floor: world.floorIdx,
      room: world.currentRoom,
      status: world.status,
      totalCoins: world.totalCoins,
      roomsVisited: world.roomsVisited,
      smallKeys: world.smallKeys,
      hasBigKey: world.hasBigKey,
      cleared: room ? room.cleared : false,
      trapdoor: room ? room.trapdoor : false,
      doors: room ? [...room.doors] : null,
      visited: Object.keys(world.map).filter(k => world.map[k].visited),
      clearedRooms: Object.keys(world.map).filter(k => world.map[k].cleared),
      transition: world.transition ? { phase: world.transition.phase, t: r3(world.transition.t) } : null,
      msg: world.msg && world.msg.t > 0
        ? { text: world.msg.text, color: world.msg.color, t: r1(world.msg.t) }
        : null,
      players: world.players.map(p => ({
        id: p.id,
        charIdx: p.charIdx,
        x: r3(p.x),
        y: r3(p.y),
        r: p.r,
        aim: r3(p.aim || 0),
        hp: r1(p.hp),
        maxHp: p.maxHp,
        dmg: p.dmg,
        spd: p.spd,
        fr: r3(p.fr),
        kills: p.kills,
        lvl: p.lvl,
        coins: p.coins,
        barrier: p.barrier,
        dashCd: r3(p.dashCd),
        dashMaxCd: r3(p.dashMaxCd),
        dashing: r3(p.dashing),
        dashVx: r1(p.dashVx || 0),
        dashVy: r1(p.dashVy || 0),
        invincible: r3(p.invincible),
        disconnected: Boolean(p.disconnected),
        autoPickup: p.autoPickup !== false,
        fx: { ...p.fx },
        inv: p.inv.map(en => ({ id: en.id, count: en.count })),
      })),
      enemies: room
        ? room.enemies.map(e => ({
            id: e.id,
            type: e.type,
            bossId: e.bossId || null,
            bossName: e.bossName || null,
            isBoss: Boolean(e.isBoss),
            elite: Boolean(e.elite),
            x: r1(e.x),
            y: r1(e.y),
            r: e.r,
            hp: r1(e.hp),
            maxHp: e.maxHp,
            color: e.color,
            frozen: r1(e.frozen || 0),
            poisoned: r1(e.poisoned || 0),
            burning: r1(e.burning || 0),
          }))
        : [],
      bullets: world.bullets.map(b => ({
        id: b.id,
        x: r1(b.x),
        y: r1(b.y),
        vx: r1(b.vx),
        vy: r1(b.vy),
        r: b.r,
        color: b.color,
      })),
      eBullets: world.eBullets.map(b => ({
        id: b.id || 0,
        x: r1(b.x),
        y: r1(b.y),
        vx: r1(b.vx),
        vy: r1(b.vy),
        r: b.r,
        color: b.color,
      })),
      items: room
        ? room.items.map(it => ({
            x: r1(it.x),
            y: r1(it.y),
            r: it.r,
            def: serializeItemRef(it.def),
          }))
        : [],
      shopItems: room && room.shopItems
        ? room.shopItems.map(it => ({
            x: r1(it.x),
            y: r1(it.y),
            price: it.price,
            sold: Boolean(it.sold),
            _near: Boolean(it._near),
            def: serializeItemRef(it.def),
          }))
        : null,
    };
  }

  broadcastSnapshot() {
    if (!this.world) return;
    this.broadcast(MSG.SNAP, this.buildSnapshot());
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
        disconnected: Boolean(p.disconnected),
      })),
    };
  }

  broadcast(type, payload) {
    const frame = encodeMsg(type, payload);
    for (const p of this.players.values()) {
      if (p.disconnected) continue;
      const ws = p.conn?.ws;
      if (ws && ws.readyState === 1) {
        ws.send(frame);
      }
    }
  }
}
