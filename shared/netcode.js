import { applyDashStart } from './entities.js';
import { movePlayer } from './sim.js';

export function lerp(a, b, k) {
  return a + (b - a) * k;
}

export function lerpAngle(a, b, k) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * k;
}

// Identical movement + dash step used by both client prediction and reconciliation
export function predictPlayerStep(p, input, dt) {
  if (!p || p.hp <= 0) return;
  if (input?.dash) {
    applyDashStart(p, input);
  }
  movePlayer(p, input, dt);
}

// ══ CLIENT-SIDE PREDICTION & RECONCILIATION ══
export function createPredictor({
  snapThreshold = 40,
  smoothFactor = 0.2,
  maxPending = 120,
} = {}) {
  let pending = [];
  let visualOffsetX = 0;
  let visualOffsetY = 0;
  let lastErrorPx = 0;
  let avgErrorPx = 0;
  let reconcileCount = 0;

  return {
    reset() {
      pending = [];
      visualOffsetX = 0;
      visualOffsetY = 0;
      lastErrorPx = 0;
      avgErrorPx = 0;
      reconcileCount = 0;
    },

    applyLocalInput(me, input, dt) {
      if (!me || !input) return;
      pending.push({
        seq: input.seq,
        mx: input.mx,
        my: input.my,
        aim: input.aim,
        fire: Boolean(input.fire),
        dash: Boolean(input.dash),
        interact: Boolean(input.interact),
      });
      if (pending.length > maxPending) {
        pending.splice(0, pending.length - maxPending);
      }
      predictPlayerStep(me, input, dt);
    },

    reconcile(me, serverPlayer, ackSeq, dt, { roomChanged = false } = {}) {
      if (!me || !serverPlayer) return 0;

      const prevVisX = me.x + visualOffsetX;
      const prevVisY = me.y + visualOffsetY;

      // Sync authoritative non-predicted + physics base fields from server
      me.x = serverPlayer.x;
      me.y = serverPlayer.y;
      me.r = serverPlayer.r;
      me.hp = serverPlayer.hp;
      me.maxHp = serverPlayer.maxHp;
      me.dmg = serverPlayer.dmg;
      me.spd = serverPlayer.spd;
      me.fr = serverPlayer.fr;
      me.kills = serverPlayer.kills;
      me.lvl = serverPlayer.lvl;
      me.coins = serverPlayer.coins;
      me.barrier = serverPlayer.barrier;
      me.dashCd = serverPlayer.dashCd;
      me.dashMaxCd = serverPlayer.dashMaxCd;
      me.dashing = serverPlayer.dashing;
      me.dashVx = serverPlayer.dashVx || 0;
      me.dashVy = serverPlayer.dashVy || 0;
      me.invincible = serverPlayer.invincible;
      me.fx = serverPlayer.fx ? { ...serverPlayer.fx } : {};
      me.inv = serverPlayer.inv;

      if (roomChanged || me.hp <= 0) {
        pending = [];
        visualOffsetX = 0;
        visualOffsetY = 0;
        lastErrorPx = 0;
        return 0;
      }

      // Discard inputs already processed by server and replay the rest
      pending = pending.filter(i => i.seq > ackSeq);
      for (let idx = 0; idx < pending.length; idx++) {
        predictPlayerStep(me, pending[idx], dt);
      }

      // Measure prediction error against previous visual position
      const errX = prevVisX - me.x;
      const errY = prevVisY - me.y;
      const errDist = Math.hypot(errX, errY);

      lastErrorPx = errDist;
      reconcileCount++;
      avgErrorPx = reconcileCount === 1
        ? errDist
        : avgErrorPx * 0.85 + errDist * 0.15;

      if (errDist > snapThreshold) {
        // Large desync (e.g. knockback / pull / teleport): snap immediately
        visualOffsetX = 0;
        visualOffsetY = 0;
      } else {
        // Small discrepancy: keep visual continuity and decay smoothly each frame
        visualOffsetX = errX;
        visualOffsetY = errY;
      }

      return errDist;
    },

    decayVisualOffset() {
      const keep = 1 - smoothFactor;
      visualOffsetX *= keep;
      visualOffsetY *= keep;
      if (Math.abs(visualOffsetX) < 0.05) visualOffsetX = 0;
      if (Math.abs(visualOffsetY) < 0.05) visualOffsetY = 0;
    },

    getRenderPosition(me) {
      return {
        x: me.x + visualOffsetX,
        y: me.y + visualOffsetY,
      };
    },

    getStats() {
      return {
        pendingCount: pending.length,
        lastErrorPx,
        avgErrorPx,
        offsetX: visualOffsetX,
        offsetY: visualOffsetY,
      };
    },
  };
}

// ══ REMOTE ENTITY INTERPOLATION & BULLET EXTRAPOLATION ══
const TELEPORT_SNAP_DIST2 = 120 * 120;

export function lerpSnapshot(aSnap, bSnap, k, dtFromASec = 0) {
  const clampedK = Math.max(0, Math.min(1, k));

  const aPlayers = new Map((aSnap.players || []).map(p => [p.id, p]));
  const players = (bSnap.players || []).map(bp => {
    const ap = aPlayers.get(bp.id);
    if (!ap) return bp;
    const dx = bp.x - ap.x;
    const dy = bp.y - ap.y;
    if (dx * dx + dy * dy > TELEPORT_SNAP_DIST2) return bp;
    return {
      ...bp,
      x: lerp(ap.x, bp.x, clampedK),
      y: lerp(ap.y, bp.y, clampedK),
      aim: lerpAngle(ap.aim || 0, bp.aim || 0, clampedK),
    };
  });

  const aEnemies = new Map((aSnap.enemies || []).map(e => [e.id, e]));
  const enemies = (bSnap.enemies || []).map(be => {
    const ae = aEnemies.get(be.id);
    if (!ae) return be;
    const dx = be.x - ae.x;
    const dy = be.y - ae.y;
    // Boss teleports (Phantom/Chaos/Necro/Reaper) snap cleanly instead of streaking
    if (dx * dx + dy * dy > TELEPORT_SNAP_DIST2) return be;
    return {
      ...be,
      x: lerp(ae.x, be.x, clampedK),
      y: lerp(ae.y, be.y, clampedK),
      hp: lerp(ae.hp, be.hp, clampedK),
    };
  });

  const aBullets = new Map((aSnap.bullets || []).map(b => [b.id, b]));
  const bullets = (bSnap.bullets || []).map(bb => {
    const ab = aBullets.get(bb.id);
    if (ab) {
      return {
        ...bb,
        x: lerp(ab.x, bb.x, clampedK),
        y: lerp(ab.y, bb.y, clampedK),
      };
    }
    return bb;
  });

  // Enemy bullets: interpolate by id when available, else extrapolate linearly from A
  const hasEBulletIds = (bSnap.eBullets || []).some(b => b.id);
  let eBullets;
  if (hasEBulletIds) {
    const aEBullets = new Map((aSnap.eBullets || []).filter(b => b.id).map(b => [b.id, b]));
    eBullets = (bSnap.eBullets || []).map(eb => {
      const aeb = eb.id ? aEBullets.get(eb.id) : null;
      if (aeb) {
        return {
          ...eb,
          x: lerp(aeb.x, eb.x, clampedK),
          y: lerp(aeb.y, eb.y, clampedK),
        };
      }
      return eb;
    });
  } else {
    const useA = aSnap.eBullets && dtFromASec > 0 && clampedK < 0.99;
    eBullets = (useA ? aSnap.eBullets : (bSnap.eBullets || [])).map(eb =>
      useA
        ? { ...eb, x: eb.x + (eb.vx || 0) * dtFromASec, y: eb.y + (eb.vy || 0) * dtFromASec }
        : eb
    );
  }

  return {
    ...bSnap,
    players,
    enemies,
    bullets,
    eBullets,
  };
}

export function extrapolateBullets(snap, dtSec) {
  const dt = Math.max(0, Math.min(dtSec, 0.1));
  if (dt <= 0) return snap;
  return {
    ...snap,
    bullets: (snap.bullets || []).map(b => ({
      ...b,
      x: b.x + (b.vx || 0) * dt,
      y: b.y + (b.vy || 0) * dt,
    })),
    eBullets: (snap.eBullets || []).map(b => ({
      ...b,
      x: b.x + (b.vx || 0) * dt,
      y: b.y + (b.vy || 0) * dt,
    })),
  };
}

export function createInterpolator({ delayMs = 100, maxBuffer = 30 } = {}) {
  let buffer = [];

  return {
    delayMs,

    reset() {
      buffer = [];
    },

    pushSnapshot(snap, atMs) {
      if (!snap) return;
      const prev = buffer.length > 0 ? buffer[buffer.length - 1].snap : null;
      // Clear stale room snapshots on room/floor transitions to avoid cross-room lerp
      if (prev && (prev.room !== snap.room || prev.floor !== snap.floor)) {
        buffer = [];
      }
      buffer.push({ snap, at: atMs });
      if (buffer.length > maxBuffer) {
        buffer.shift();
      }
    },

    sample(nowMs) {
      if (buffer.length === 0) return null;
      if (buffer.length === 1) {
        const only = buffer[0];
        return extrapolateBullets(only.snap, (nowMs - only.at) / 1000);
      }

      const target = nowMs - delayMs;
      let a = null;
      let b = null;
      for (let i = buffer.length - 1; i > 0; i--) {
        if (buffer[i - 1].at <= target && buffer[i].at >= target) {
          a = buffer[i - 1];
          b = buffer[i];
          break;
        }
      }

      if (a && b) {
        const span = Math.max(1, b.at - a.at);
        const k = (target - a.at) / span;
        const dtFromASec = (target - a.at) / 1000;
        return lerpSnapshot(a.snap, b.snap, k, dtFromASec);
      }

      // Target is older than oldest buffered snapshot -> use oldest
      if (target < buffer[0].at) {
        return buffer[0].snap;
      }

      // Target is newer than newest buffered snapshot -> use newest + bullet extrapolation
      const latest = buffer[buffer.length - 1];
      return extrapolateBullets(latest.snap, (target - latest.at) / 1000);
    },

    getBufferLength() {
      return buffer.length;
    },
  };
}
