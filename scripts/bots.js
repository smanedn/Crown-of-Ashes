import { PROTOCOL_VERSION, MAX_SERVER_MSG_BYTES, MSG, encodeMsg, decodeMsg } from '../shared/protocol.js';
import { createGameServer } from '../server/index.js';

function parseArgs(argv) {
  const opts = {
    url: process.env.WS_URL || null,
    rooms: 1,
    playersPerRoom: 4,
    seconds: 10,
    selfHosted: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--url=')) opts.url = arg.slice(6);
    else if (arg.startsWith('--rooms=')) opts.rooms = Math.max(1, Number(arg.slice(8)) || 1);
    else if (arg.startsWith('--players=')) opts.playersPerRoom = Math.max(1, Math.min(4, Number(arg.slice(10)) || 4));
    else if (arg.startsWith('--seconds=')) opts.seconds = Math.max(1, Number(arg.slice(10)) || 10);
    else if (arg === '--self-hosted') opts.selfHosted = true;
  }
  if (!opts.url) opts.selfHosted = true;
  return opts;
}

async function spawnBot(wsUrl, name, charId) {
  const ws = new WebSocket(wsUrl);
  const stats = {
    name,
    snaps: 0,
    events: 0,
    errors: 0,
    sentInputs: 0,
    lastTick: 0,
  };
  const waiters = [];
  const queue = [];

  ws.addEventListener('message', (ev) => {
    const { msg, error } = decodeMsg(ev.data, MAX_SERVER_MSG_BYTES);
    if (error || !msg) {
      stats.errors++;
      return;
    }
    if (msg.type === MSG.SNAP) {
      stats.snaps++;
      stats.lastTick = msg.t;
    } else if (msg.type === MSG.EVENT) {
      stats.events += Array.isArray(msg.events) ? msg.events.length : 1;
    } else if (msg.type === MSG.ERROR) {
      stats.errors++;
    }
    if (waiters.length) waiters.shift()(msg);
    else if (msg.type !== MSG.SNAP && msg.type !== MSG.EVENT) queue.push(msg);
  });

  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const nextOfType = async (type) => {
    while (true) {
      if (queue.length) {
        const m = queue.shift();
        if (m.type === type) return m;
      } else {
        const m = await new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error(`Bot ${name} timed out waiting for ${type}`)), 5000);
          waiters.push((msg) => { clearTimeout(t); resolve(msg); });
        });
        if (m.type === type) return m;
      }
    }
  };

  const send = (type, payload = {}) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encodeMsg(type, payload));
    }
  };

  send(MSG.HELLO, { v: PROTOCOL_VERSION, name });
  const welcome = await nextOfType(MSG.WELCOME);

  return {
    ws,
    welcome,
    charId,
    stats,
    send,
    nextOfType,
    close: () => ws.close(),
  };
}

async function runRoomBots(wsUrl, roomIndex, playersPerRoom, durationSec) {
  const chars = ['vex', 'kael', 'mira', 'zara'];
  const bots = [];
  for (let i = 0; i < playersPerRoom; i++) {
    bots.push(await spawnBot(wsUrl, `BotR${roomIndex}P${i + 1}`, chars[i % chars.length]));
  }

  // Host creates room, guests join
  bots[0].send(MSG.CREATE_ROOM);
  const lobby = await bots[0].nextOfType(MSG.LOBBY);
  for (let i = 1; i < bots.length; i++) {
    bots[i].send(MSG.JOIN_ROOM, { code: lobby.code });
    await bots[i].nextOfType(MSG.LOBBY);
  }

  // Everyone readies up
  for (const b of bots) {
    b.send(MSG.READY, { characterId: b.charId, ready: true });
  }
  await new Promise(r => setTimeout(r, 80));

  // Host starts
  bots[0].send(MSG.START_GAME);
  await Promise.all(bots.map(b => b.nextOfType(MSG.START)));

  // Send inputs at ~60 Hz for durationSec
  const seqs = bots.map(() => 0);
  const timer = setInterval(() => {
    for (let i = 0; i < bots.length; i++) {
      const seq = ++seqs[i];
      const phase = (seq + i * 17) % 120;
      bots[i].send(MSG.INPUT, {
        seq,
        mx: phase < 40 ? 1 : phase < 80 ? -1 : 0,
        my: (seq + i * 11) % 90 < 45 ? 1 : -1,
        aim: ((seq * 0.1 + i) % (Math.PI * 2)) - Math.PI,
        fire: seq % 4 !== 0,
        dash: seq % 90 === 10,
        interact: seq % 120 === 60,
      });
      bots[i].stats.sentInputs++;
    }
  }, 17);

  await new Promise(r => setTimeout(r, durationSec * 1000));
  clearInterval(timer);

  for (const b of bots) {
    b.send(MSG.LEAVE_ROOM);
    b.close();
  }

  return bots.map(b => b.stats);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let srv = null;
  let wsUrl = opts.url;

  if (opts.selfHosted) {
    process.env.LOG_SILENT = '1';
    srv = createGameServer({ port: 0, host: '127.0.0.1', dbPath: ':memory:', maxRooms: Math.max(50, opts.rooms + 5) });
    const { port } = await srv.listen();
    wsUrl = `ws://127.0.0.1:${port}`;
  }

  const startMem = process.memoryUsage().heapUsed;
  const startedAt = Date.now();

  try {
    const roomPromises = [];
    for (let r = 0; r < opts.rooms; r++) {
      roomPromises.push(runRoomBots(wsUrl, r + 1, opts.playersPerRoom, opts.seconds));
    }
    const allStats = (await Promise.all(roomPromises)).flat();
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
    const totalSnaps = allStats.reduce((s, b) => s + b.snaps, 0);
    const totalEvents = allStats.reduce((s, b) => s + b.events, 0);
    const totalInputs = allStats.reduce((s, b) => s + b.sentInputs, 0);
    const totalErrors = allStats.reduce((s, b) => s + b.errors, 0);
    const endMem = process.memoryUsage().heapUsed;

    console.log(JSON.stringify({
      ok: totalErrors === 0 && totalSnaps > 0,
      rooms: opts.rooms,
      totalBots: allStats.length,
      elapsedSec: Number(elapsedSec),
      totalInputs,
      totalSnaps,
      totalEvents,
      totalErrors,
      heapDeltaMB: Number(((endMem - startMem) / (1024 * 1024)).toFixed(2)),
    }, null, 2));

    if (totalErrors > 0 || totalSnaps === 0) {
      process.exitCode = 1;
    }
  } finally {
    if (srv) await srv.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
