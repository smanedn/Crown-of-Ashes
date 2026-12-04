import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import {
  PROTOCOL_VERSION,
  MAX_MSG_BYTES,
  MAX_INPUTS_PER_SEC,
  RECONNECT_GRACE_MS,
  EMPTY_ROOM_TTL_MS,
  MSG,
  ERR,
  sanitizeName,
  encodeMsg,
  decodeMsg,
} from '../shared/protocol.js';
import { LobbyManager } from './lobby.js';
import { createDb } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function logJson(event, data = {}) {
  if (process.env.LOG_SILENT === '1') return;
  console.log(JSON.stringify({ ts: new Date().toISOString(), event, ...data }));
}

function sendMsg(ws, type, payload = {}) {
  if (ws && ws.readyState === 1) {
    ws.send(encodeMsg(type, payload));
  }
}

function resolveStaticFile(urlPath, repoRoot, allowTests) {
  let pathname;
  try {
    const rawPath = urlPath.split('?')[0].split('#')[0];
    const decodedRaw = decodeURIComponent(rawPath);
    if (decodedRaw.includes('\0') || decodedRaw.includes('\\') || /(^|\/)\.\.(\/|$)/.test(decodedRaw)) {
      return null;
    }
    pathname = decodeURIComponent(new URL(urlPath, 'http://localhost').pathname);
  } catch {
    return null;
  }

  let baseDir;
  let relPath;
  if (pathname.startsWith('/shared/')) {
    baseDir = path.join(repoRoot, 'shared');
    relPath = pathname.slice('/shared/'.length);
  } else if (allowTests && pathname.startsWith('/tests/')) {
    baseDir = path.join(repoRoot, 'tests');
    relPath = pathname.slice('/tests/'.length);
  } else {
    baseDir = path.join(repoRoot, 'client');
    relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  }

  const normalizedBase = path.resolve(baseDir);
  const fullPath = path.resolve(normalizedBase, relPath);
  if (fullPath !== normalizedBase && !fullPath.startsWith(normalizedBase + path.sep)) {
    return null;
  }
  return fullPath;
}

const STARTED_AT = Date.now();
const SERVER_VERSION = '2.1.0';

export function createGameServer({
  port = Number(process.env.PORT) || 8080,
  host = process.env.HOST || '0.0.0.0',
  maxRooms = Number(process.env.MAX_ROOMS) || 50,
  maxInputsPerSec = MAX_INPUTS_PER_SEC,
  reconnectGraceMs = RECONNECT_GRACE_MS,
  emptyRoomTtlMs = EMPTY_ROOM_TTL_MS,
  dbPath = process.env.DB_PATH || undefined,
  repoRoot = REPO_ROOT,
  allowTests = process.env.NODE_ENV !== 'production',
} = {}) {
  const db = createDb(dbPath);
  const lobby = new LobbyManager({ maxRooms, reconnectGraceMs, emptyRoomTtlMs, db });
  let nextPlayerNum = 1;

  const httpServer = http.createServer(async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method Not Allowed');
      return;
    }

    if (req.url === '/health' || req.url === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        ok: true,
        status: 'ok',
        version: SERVER_VERSION,
        rooms: lobby.rooms.size,
        maxRooms,
        protocolVersion: PROTOCOL_VERSION,
        dbSchemaVersion: db.schemaVersion,
        uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
      }));
      return;
    }

    const filePath = resolveStaticFile(req.url || '/', repoRoot, allowTests);
    if (!filePath) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad Request');
      return;
    }

    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const body = await fs.readFile(filePath);
      res.end(body);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  });

  const wss = new WebSocketServer({
    server: httpServer,
    maxPayload: MAX_MSG_BYTES,
  });

  wss.on('connection', (ws) => {
    const conn = {
      ws,
      identified: false,
      replaced: false,
      playerId: null,
      dbPlayerId: null,
      identityToken: null,
      name: 'Player',
      resumeToken: null,
      // Sliding 1-second input rate limiter
      inputWindowStart: Date.now(),
      inputCountInWindow: 0,
      rateViolationStrikes: 0,
      droppedInputs: 0,
    };

    function checkInputRateLimit() {
      const now = Date.now();
      if (now - conn.inputWindowStart >= 1000) {
        if (conn.inputCountInWindow > maxInputsPerSec) {
          conn.rateViolationStrikes++;
        } else {
          conn.rateViolationStrikes = 0;
        }
        conn.inputWindowStart = now;
        conn.inputCountInWindow = 0;
      }

      conn.inputCountInWindow++;
      if (conn.inputCountInWindow > maxInputsPerSec) {
        conn.droppedInputs++;
        logJson('dropped_input_rate_limit', {
          playerId: conn.playerId,
          rate: conn.inputCountInWindow,
          strikes: conn.rateViolationStrikes,
        });
        // Severe burst (>2x limit) or repeated violation windows -> disconnect client
        if (conn.inputCountInWindow > maxInputsPerSec * 2 || conn.rateViolationStrikes >= 3) {
          sendMsg(ws, MSG.ERROR, {
            code: ERR.RATE_LIMITED,
            message: 'Input rate limit exceeded. Connection closed.',
          });
          ws.close(4008, 'Rate limited');
        }
        return false;
      }
      return true;
    }

    ws.on('message', (raw) => {
      const decoded = decodeMsg(raw, MAX_MSG_BYTES);
      if (decoded.error) {
        sendMsg(ws, MSG.ERROR, { code: decoded.error, message: decoded.message });
        return;
      }
      const { msg } = decoded;

      if (msg.type === MSG.PING) {
        sendMsg(ws, MSG.PONG, { t: msg.t ?? 0, serverTime: Date.now() });
        return;
      }

      if (msg.type === MSG.HELLO) {
        if (msg.v !== PROTOCOL_VERSION) {
          sendMsg(ws, MSG.ERROR, {
            code: ERR.VERSION_MISMATCH,
            message: `Protocol version mismatch (server v${PROTOCOL_VERSION}). Please reload the page.`,
          });
          return;
        }

        const requestedName = sanitizeName(msg.name);
        const ident = db.identifyPlayer(msg.identityToken, requestedName);
        conn.dbPlayerId = ident.dbPlayerId;
        conn.identityToken = ident.identityToken;

        if (!conn.identified && typeof msg.resumeToken === 'string' && msg.resumeToken.length > 0) {
          conn.name = requestedName;
          const resumed = lobby.resumeSession(msg.resumeToken, conn);
          if (resumed) {
            const room = resumed.room;
            sendMsg(ws, MSG.WELCOME, {
              playerId: conn.playerId,
              name: conn.name,
              resumeToken: conn.resumeToken,
              identityToken: conn.identityToken,
              profile: db.getProfile(conn.dbPlayerId),
              serverTick: room.world?.tick || 0,
              resumed: true,
            });
            logJson('player_resumed', {
              playerId: conn.playerId,
              code: room.code,
              status: room.status,
              floor: room.world?.floorIdx ?? 0,
            });
            if (room.status === 'lobby') {
              room.broadcast(MSG.LOBBY, room.getLobbyPayload());
            } else if (room.status === 'playing') {
              room.sendResumeState(conn);
            }
            return;
          }
        }

        if (!conn.identified) {
          conn.playerId = `p${nextPlayerNum++}`;
          conn.resumeToken = crypto.randomBytes(16).toString('hex');
          conn.identified = true;
        }
        conn.name = requestedName;
        lobby.registerSession(conn);

        sendMsg(ws, MSG.WELCOME, {
          playerId: conn.playerId,
          name: conn.name,
          resumeToken: conn.resumeToken,
          identityToken: conn.identityToken,
          profile: db.getProfile(conn.dbPlayerId),
          serverTick: 0,
          resumed: false,
        });
        logJson('player_hello', { playerId: conn.playerId, dbPlayerId: conn.dbPlayerId, name: conn.name });
        return;
      }

      if (!conn.identified) {
        sendMsg(ws, MSG.ERROR, { code: ERR.NOT_IDENTIFIED, message: 'Send hello before other commands.' });
        return;
      }

      if (msg.type === MSG.INPUT) {
        if (!checkInputRateLimit()) return;
        const room = lobby.getRoomForPlayer(conn.playerId);
        if (!room) return;
        const res = room.enqueueInput(conn.playerId, msg);
        if (res.error) {
          logJson('dropped_input', { playerId: conn.playerId, code: res.error });
        }
        return;
      }

      if (msg.type === MSG.GET_PROFILE) {
        sendMsg(ws, MSG.PROFILE, { profile: db.getProfile(conn.dbPlayerId) });
        return;
      }

      if (msg.type === MSG.CREATE_ROOM) {
        const res = lobby.createRoom(conn);
        if (res.error) {
          sendMsg(ws, MSG.ERROR, { code: res.error, message: res.message });
          return;
        }
        logJson('room_created', { code: res.room.code, hostId: conn.playerId });
        res.room.broadcast(MSG.LOBBY, res.room.getLobbyPayload());
        return;
      }

      if (msg.type === MSG.JOIN_ROOM) {
        const res = lobby.joinRoom(msg.code, conn);
        if (res.error) {
          sendMsg(ws, MSG.ERROR, { code: res.error, message: res.message });
          return;
        }
        logJson('room_joined', { code: res.room.code, playerId: conn.playerId });
        res.room.broadcast(MSG.LOBBY, res.room.getLobbyPayload());
        return;
      }

      if (msg.type === MSG.LEAVE_ROOM) {
        const { room, deleted } = lobby.leaveRoom(conn.playerId);
        if (room) {
          logJson('room_left', { code: room.code, playerId: conn.playerId, deleted });
          if (!deleted) {
            if (room.status === 'lobby') room.broadcast(MSG.LOBBY, room.getLobbyPayload());
            else room.broadcastSnapshot();
          }
        }
        return;
      }

      if (msg.type === MSG.READY) {
        const room = lobby.getRoomForPlayer(conn.playerId);
        if (!room) {
          sendMsg(ws, MSG.ERROR, { code: ERR.ROOM_NOT_FOUND, message: 'You are not in a room.' });
          return;
        }
        const res = room.setPlayerReady(conn.playerId, {
          characterId: msg.characterId,
          charIdx: msg.charIdx,
          ready: msg.ready,
          autoPickup: msg.autoPickup,
        });
        if (res.error) {
          sendMsg(ws, MSG.ERROR, { code: res.error, message: res.message });
          return;
        }
        room.broadcast(MSG.LOBBY, room.getLobbyPayload());
        return;
      }

      if (msg.type === MSG.CONTINUE_ENDLESS) {
        const room = lobby.getRoomForPlayer(conn.playerId);
        if (!room) {
          sendMsg(ws, MSG.ERROR, { code: ERR.ROOM_NOT_FOUND, message: 'You are not in a room.' });
          return;
        }
        const res = room.continueEndless(conn.playerId);
        if (res.error) {
          sendMsg(ws, MSG.ERROR, { code: res.error, message: res.message });
        }
        return;
      }

      if (msg.type === MSG.START_GAME) {
        const room = lobby.getRoomForPlayer(conn.playerId);
        if (!room) {
          sendMsg(ws, MSG.ERROR, { code: ERR.ROOM_NOT_FOUND, message: 'You are not in a room.' });
          return;
        }
        const res = room.startMatch(conn.playerId);
        if (res.error) {
          sendMsg(ws, MSG.ERROR, { code: res.error, message: res.message });
          return;
        }
        logJson('match_started', {
          code: room.code,
          runSeed: res.startPayload.runSeed,
          players: res.startPayload.players.length,
        });
        return;
      }

      sendMsg(ws, MSG.ERROR, { code: ERR.BAD_MESSAGE, message: `Unknown message type "${msg.type}".` });
    });

    ws.on('close', () => {
      if (!conn.identified) return;
      const { room, disconnected, deleted } = lobby.handleDisconnect(conn);
      logJson('player_disconnected', {
        playerId: conn.playerId,
        code: room?.code || null,
        replaced: conn.replaced,
        gracePeriod: disconnected,
        roomDeleted: deleted,
      });
      if (room && !disconnected && !deleted && room.status === 'lobby') {
        room.broadcast(MSG.LOBBY, room.getLobbyPayload());
      }
    });
  });

  return {
    httpServer,
    wss,
    lobby,
    db,
    async listen() {
      await new Promise((resolve) => httpServer.listen(port, host, resolve));
      const addr = httpServer.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      logJson('server_started', { host, port: actualPort, maxRooms });
      return { host, port: actualPort };
    },
    async close() {
      lobby.destroyAll();
      for (const client of wss.clients) {
        client.terminate();
      }
      await new Promise((resolve) => wss.close(resolve));
      await new Promise((resolve) => httpServer.close(resolve));
      db.close();
    },
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const srv = createGameServer();
  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logJson('server_shutdown_start', { signal });
    const forceTimer = setTimeout(() => {
      logJson('server_shutdown_forced', { signal });
      process.exit(1);
    }, 5000);
    forceTimer.unref?.();
    srv.close()
      .then(() => {
        clearTimeout(forceTimer);
        logJson('server_shutdown_complete', { signal });
        process.exit(0);
      })
      .catch((err) => {
        clearTimeout(forceTimer);
        logJson('server_shutdown_error', { signal, error: err?.message || String(err) });
        process.exit(1);
      });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  srv.listen().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
