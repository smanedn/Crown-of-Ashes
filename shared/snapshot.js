import { makeRng, floorSeed } from './rng.js';
import { getItemById } from './data.js';
import { genMap } from './map.js';

function hydrateItemDef(ref) {
  if (!ref) return null;
  const builtin = getItemById(ref.id);
  if (builtin) return builtin;
  return {
    id: ref.id,
    name: ref.name || ref.id,
    icon: ref.icon || '?',
    color: ref.color || '#fff',
    rar: ref.rar || 'common',
    desc: ref.desc || '',
    price: 0,
    stack: false,
  };
}

export function applySnapshotToWorld(world, snap, onlineMatch) {
  if (!world || !snap) return;

  // Regenerate floor map locally from shared seed whenever floor advances
  if (typeof snap.floor === 'number' && snap.floor !== world.floorIdx) {
    world.floorIdx = snap.floor;
    const seed = onlineMatch ? onlineMatch.runSeed : world.runSeed;
    world.map = genMap(snap.floor, makeRng(floorSeed(seed, snap.floor)));
  }

  world.tick = snap.t;
  world.time = snap.time;
  world.currentRoom = snap.room;
  world.status = snap.status;
  world.totalCoins = snap.totalCoins;
  world.roomsVisited = snap.roomsVisited;
  world.smallKeys = snap.smallKeys;
  world.hasBigKey = snap.hasBigKey;
  world.transition = snap.transition || null;
  world.msg = snap.msg || null;

  if (Array.isArray(snap.visited)) {
    for (let i = 0; i < snap.visited.length; i++) {
      const k = snap.visited[i];
      if (world.map[k]) world.map[k].visited = true;
    }
  }
  if (Array.isArray(snap.clearedRooms)) {
    for (let i = 0; i < snap.clearedRooms.length; i++) {
      const k = snap.clearedRooms[i];
      if (world.map[k]) world.map[k].cleared = true;
    }
  }

  const room = world.map[world.currentRoom];
  if (room) {
    room.visited = true;
    room.cleared = Boolean(snap.cleared);
    room.trapdoor = Boolean(snap.trapdoor);
    if (Array.isArray(snap.doors) && snap.doors.length === 4) {
      room.doors = [...snap.doors];
    }
    room.enemies = Array.isArray(snap.enemies) ? snap.enemies : [];
    room.items = Array.isArray(snap.items)
      ? snap.items.map(it => ({
          x: it.x,
          y: it.y,
          r: it.r,
          def: hydrateItemDef(it.def),
        }))
      : [];
    room.shopItems = Array.isArray(snap.shopItems)
      ? snap.shopItems.map(it => ({
          x: it.x,
          y: it.y,
          price: it.price,
          sold: Boolean(it.sold),
          _near: Boolean(it._near),
          def: hydrateItemDef(it.def),
        }))
      : null;
  }

  if (Array.isArray(snap.players)) {
    world.players = snap.players.map(sp => ({
      ...sp,
      fx: sp.fx ? { ...sp.fx } : {},
      inv: Array.isArray(sp.inv)
        ? sp.inv
            .map(en => {
              const def = hydrateItemDef({ id: en.id });
              return def ? { id: en.id, count: en.count, def } : null;
            })
            .filter(Boolean)
        : [],
    }));
  }

  world.bullets = Array.isArray(snap.bullets) ? snap.bullets : [];
  world.eBullets = Array.isArray(snap.eBullets) ? snap.eBullets : [];

  if (onlineMatch) {
    onlineMatch.lastServerTick = snap.t;
    onlineMatch.snapCount = (onlineMatch.snapCount || 0) + 1;
    if (snap.ack && onlineMatch.localPlayerId in snap.ack) {
      onlineMatch.lastAckSeq = snap.ack[onlineMatch.localPlayerId];
    }
  }
}
