import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { ACHIEVEMENTS } from '../shared/data.js';
import { sanitizeName } from '../shared/protocol.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'ashes.db');
export const DB_SCHEMA_VERSION = 1;

export function hashToken(plainToken) {
  return crypto.createHash('sha256').update(String(plainToken)).digest('hex');
}

export function generateIdentityToken() {
  return crypto.randomBytes(32).toString('hex');
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS players (
  id INTEGER PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS unlocks (
  player_id INTEGER NOT NULL REFERENCES players(id),
  kind TEXT NOT NULL,
  ref TEXT NOT NULL,
  unlocked_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, kind, ref)
);

CREATE TABLE IF NOT EXISTS achievements (
  player_id INTEGER NOT NULL REFERENCES players(id),
  code TEXT NOT NULL,
  progress INTEGER NOT NULL DEFAULT 0,
  done_at INTEGER,
  PRIMARY KEY (player_id, code)
);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY,
  seed INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  duration_s INTEGER,
  floor_reached INTEGER,
  result TEXT
);

CREATE TABLE IF NOT EXISTS run_players (
  run_id INTEGER NOT NULL REFERENCES runs(id),
  player_id INTEGER NOT NULL REFERENCES players(id),
  character_id TEXT NOT NULL,
  kills INTEGER,
  damage_dealt INTEGER,
  items TEXT
);
`;

export function createDb(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA_SQL);
  const uvRow = db.prepare('PRAGMA user_version;').get();
  const currentVersion = Number(uvRow?.user_version || 0);
  if (currentVersion < DB_SCHEMA_VERSION) {
    db.exec(`PRAGMA user_version = ${DB_SCHEMA_VERSION};`);
  }

  const stmtFindPlayerByHash = db.prepare('SELECT id, name, created_at FROM players WHERE token_hash = ?');
  const stmtInsertPlayer = db.prepare('INSERT INTO players (token_hash, name, created_at) VALUES (?, ?, ?)');
  const stmtUpdatePlayerName = db.prepare('UPDATE players SET name = ? WHERE id = ?');

  const stmtInsertUnlock = db.prepare(
    'INSERT OR IGNORE INTO unlocks (player_id, kind, ref, unlocked_at) VALUES (?, ?, ?, ?)'
  );
  const stmtListUnlocks = db.prepare(
    'SELECT kind, ref, unlocked_at FROM unlocks WHERE player_id = ? ORDER BY unlocked_at ASC'
  );

  const stmtGetAch = db.prepare(
    'SELECT code, progress, done_at FROM achievements WHERE player_id = ? AND code = ?'
  );
  const stmtUpsertAch = db.prepare(`
    INSERT INTO achievements (player_id, code, progress, done_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(player_id, code) DO UPDATE SET
      progress = excluded.progress,
      done_at = COALESCE(achievements.done_at, excluded.done_at)
  `);
  const stmtListAch = db.prepare(
    'SELECT code, progress, done_at FROM achievements WHERE player_id = ?'
  );

  const stmtInsertRun = db.prepare(
    'INSERT INTO runs (seed, started_at, duration_s, floor_reached, result) VALUES (?, ?, ?, ?, ?)'
  );
  const stmtInsertRunPlayer = db.prepare(
    'INSERT INTO run_players (run_id, player_id, character_id, kills, damage_dealt, items) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const stmtRecentRuns = db.prepare(`
    SELECT r.id, r.seed, r.started_at, r.duration_s, r.floor_reached, r.result,
           rp.character_id, rp.kills, rp.damage_dealt, rp.items
    FROM run_players rp
    JOIN runs r ON r.id = rp.run_id
    WHERE rp.player_id = ?
    ORDER BY r.started_at DESC, r.id DESC
    LIMIT 10
  `);

  function identifyPlayer(plainToken, rawName) {
    const name = sanitizeName(rawName);
    if (typeof plainToken === 'string' && plainToken.length >= 16) {
      const hash = hashToken(plainToken);
      const existing = stmtFindPlayerByHash.get(hash);
      if (existing) {
        if (existing.name !== name) {
          stmtUpdatePlayerName.run(name, existing.id);
        }
        return {
          dbPlayerId: Number(existing.id),
          name,
          identityToken: plainToken,
          isNew: false,
        };
      }
    }

    const identityToken = generateIdentityToken();
    const tokenHash = hashToken(identityToken);
    const info = stmtInsertPlayer.run(tokenHash, name, Date.now());
    return {
      dbPlayerId: Number(info.lastInsertRowid),
      name,
      identityToken,
      isNew: true,
    };
  }

  function grantUnlock(dbPlayerId, kind, ref) {
    if (!dbPlayerId || !kind || !ref) return false;
    const info = stmtInsertUnlock.run(dbPlayerId, kind, ref, Date.now());
    return info.changes > 0;
  }

  function recordAchievementEvent(dbPlayerId, eventName, amount = 1) {
    if (!dbPlayerId || !eventName || amount <= 0) return [];
    const matching = ACHIEVEMENTS.filter(a => a.event === eventName);
    if (matching.length === 0) return [];

    const newlyCompleted = [];
    const now = Date.now();

    for (const def of matching) {
      const row = stmtGetAch.get(dbPlayerId, def.code);
      if (row && row.done_at !== null && row.done_at !== undefined) {
        continue; // already unlocked
      }
      const prevProgress = row ? Number(row.progress) : 0;
      const nextProgress = Math.min(def.target, prevProgress + amount);
      const completed = nextProgress >= def.target;
      stmtUpsertAch.run(dbPlayerId, def.code, nextProgress, completed ? now : null);

      if (completed) {
        if (def.reward) {
          grantUnlock(dbPlayerId, def.reward.kind, def.reward.ref);
        }
        newlyCompleted.push({
          code: def.code,
          label: def.label,
          desc: def.desc,
          reward: def.reward || null,
          doneAt: now,
        });
      }
    }

    return newlyCompleted;
  }

  function recordRun({ seed, startedAt, durationS, floorReached, result, players = [] }) {
    const runInfo = stmtInsertRun.run(
      seed >>> 0,
      Math.floor(startedAt || Date.now()),
      Math.max(0, Math.round(durationS || 0)),
      Math.max(1, Math.round(floorReached || 1)),
      result || 'abandoned'
    );
    const runId = Number(runInfo.lastInsertRowid);

    for (const p of players) {
      if (!p || !p.dbPlayerId) continue;
      stmtInsertRunPlayer.run(
        runId,
        p.dbPlayerId,
        p.characterId || 'vex',
        Math.max(0, Math.round(p.kills || 0)),
        Math.max(0, Math.round(p.damageDealt || 0)),
        JSON.stringify(p.items || [])
      );
    }

    return runId;
  }

  function getProfile(dbPlayerId) {
    if (!dbPlayerId) {
      return { unlocks: [], achievements: [], recentRuns: [] };
    }
    const unlockRows = stmtListUnlocks.all(dbPlayerId);
    const achRows = stmtListAch.all(dbPlayerId);
    const achMap = new Map(achRows.map(r => [r.code, r]));

    const achievements = ACHIEVEMENTS.map(def => {
      const r = achMap.get(def.code);
      return {
        code: def.code,
        label: def.label,
        desc: def.desc,
        target: def.target,
        progress: r ? Number(r.progress) : 0,
        doneAt: r && r.done_at != null ? Number(r.done_at) : null,
        reward: def.reward || null,
      };
    });

    const recentRuns = stmtRecentRuns.all(dbPlayerId).map(r => ({
      id: Number(r.id),
      seed: Number(r.seed),
      startedAt: Number(r.started_at),
      durationS: Number(r.duration_s || 0),
      floorReached: Number(r.floor_reached || 1),
      result: r.result,
      characterId: r.character_id,
      kills: Number(r.kills || 0),
      damageDealt: Number(r.damage_dealt || 0),
      items: (() => {
        try { return JSON.parse(r.items || '[]'); }
        catch { return []; }
      })(),
    }));

    return {
      unlocks: unlockRows.map(u => ({
        kind: u.kind,
        ref: u.ref,
        unlockedAt: Number(u.unlocked_at),
      })),
      achievements,
      recentRuns,
    };
  }

  return {
    db,
    dbPath,
    schemaVersion: DB_SCHEMA_VERSION,
    identifyPlayer,
    grantUnlock,
    recordAchievementEvent,
    recordRun,
    getProfile,
    close() {
      db.close();
    },
  };
}
