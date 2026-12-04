/**
 * Crown of Ashes — Item Info Before Pickup (Pure Target Selection & Layout)
 *
 * Pure ES module (zero DOM/canvas dependencies) so both `pickInfoTarget`
 * and `layoutInfoCard` can be exhaustively unit-tested in Node.
 */

export const INFO_RADIUS = 110;

/**
 * Choose the single nearest floor or shop item eligible for an info card
 * for the given local player.
 *
 * @param {object} world - simulation world
 * @param {object} player - local player entity
 * @param {object} settings - client settings ({ itemInfoMode, pickupMode })
 * @param {boolean} [holdKeyActive=false] - true while info key (Alt / Gamepad Y) is held
 * @returns {object|null}
 */
export function pickInfoTarget(world, player, settings = {}, holdKeyActive = false) {
  if (!world || !player || player.hp <= 0) return null;
  const mode = settings.itemInfoMode || 'nearby';
  if (mode === 'off') return null;
  if (mode === 'hold' && !holdKeyActive) return null;

  const room = world.map?.[world.currentRoom];
  if (!room) return null;

  const isPressE = settings.pickupMode === 'press_e' || player.autoPickup === false;
  const maxR2 = INFO_RADIUS * INFO_RADIUS;
  let best = null;
  let bestD2 = maxR2 + 1;

  // 1) Floor items
  if (Array.isArray(room.items)) {
    for (let i = 0; i < room.items.length; i++) {
      const it = room.items[i];
      if (!it || !it.def) continue;
      const dx = it.x - player.x;
      const dy = it.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR2) continue;

      const pickupR = (player.r || 12) + (it.r || 14);
      // In automatic pickup mode, only show while outside contact pickup radius
      if (!isPressE && d2 <= pickupR * pickupR) continue;

      if (d2 < bestD2) {
        bestD2 = d2;
        best = {
          kind: 'floor',
          item: it,
          def: it.def,
          x: it.x,
          y: it.y,
          r: it.r || 14,
          dist: Math.sqrt(d2),
          price: 0,
        };
      }
    }
  }

  // 2) Shop items (unsold)
  if (room.type === 'shop' && Array.isArray(room.shopItems)) {
    for (let i = 0; i < room.shopItems.length; i++) {
      const it = room.shopItems[i];
      if (!it || it.sold || !it.def) continue;
      const dx = it.x - player.x;
      const dy = it.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR2) continue;

      if (d2 < bestD2) {
        bestD2 = d2;
        best = {
          kind: 'shop',
          item: it,
          def: it.def,
          x: it.x,
          y: it.y,
          r: 18,
          dist: Math.sqrt(d2),
          price: it.price || 0,
        };
      }
    }
  }

  return best;
}

function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function circleIntersectsRect(cx, cy, r, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}

/**
 * Compute an on-screen, non-occluding card rectangle for a target item.
 * Keeps the card inside the viewport while avoiding the player and active
 * enemy projectile lanes whenever possible.
 *
 * @param {object} target - output of pickInfoTarget()
 * @param {object} viewport - { w, h, topMargin?, bottomMargin?, cardW?, cardH? }
 * @param {object} [context] - { player?, eBullets? }
 * @returns {{ x: number, y: number, w: number, h: number, anchor: string }}
 */
export function layoutInfoCard(target, viewport = {}, context = {}) {
  const vw = viewport.w || 720;
  const vh = viewport.h || 560;
  const topMargin = viewport.topMargin ?? 30;
  const bottomMargin = viewport.bottomMargin ?? 28;
  const pad = 8;

  const isCursed = target?.def?.rar === 'cursed';
  const hasPrompt = target?.kind === 'shop' || context.pressE;
  const cardW = viewport.cardW || 214;
  const cardH = viewport.cardH || (86 + (isCursed ? 16 : 0) + (hasPrompt ? 16 : 0));

  const tx = target?.x ?? vw / 2;
  const ty = target?.y ?? vh / 2;
  const gap = (target?.r || 16) + 14;

  const clampX = (x) => Math.max(pad, Math.min(vw - cardW - pad, Math.round(x)));
  const clampY = (y) => Math.max(topMargin, Math.min(vh - bottomMargin - cardH, Math.round(y)));

  const candidates = [
    { anchor: 'above', x: clampX(tx - cardW / 2), y: clampY(ty - gap - cardH) },
    { anchor: 'below', x: clampX(tx - cardW / 2), y: clampY(ty + gap) },
    { anchor: 'right', x: clampX(tx + gap),       y: clampY(ty - cardH / 2) },
    { anchor: 'left',  x: clampX(tx - gap - cardW), y: clampY(ty - cardH / 2) },
  ];

  const player = context.player || null;
  const eBullets = Array.isArray(context.eBullets) ? context.eBullets : [];

  let best = candidates[0];
  let bestPenalty = Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    let penalty = i * 0.5; // slight natural preference: above > below > right > left

    // Avoid covering the item itself (can happen after clamping near screen edge)
    if (circleIntersectsRect(tx, ty, (target?.r || 14) + 4, c.x, c.y, cardW, cardH)) {
      penalty += 40;
    }

    // Strongly avoid covering the player
    if (player && circleIntersectsRect(player.x, player.y, (player.r || 12) + 10, c.x, c.y, cardW, cardH)) {
      penalty += 120;
    }

    // Avoid covering enemy projectiles or their immediate 0.35s trajectory lane
    for (let bi = 0; bi < eBullets.length; bi++) {
      const b = eBullets[bi];
      const br = (b.r || 5) + 4;
      if (circleIntersectsRect(b.x, b.y, br, c.x, c.y, cardW, cardH)) {
        penalty += 35;
      } else {
        const lx = b.x + (b.vx || 0) * 0.25;
        const ly = b.y + (b.vy || 0) * 0.25;
        if (circleIntersectsRect(lx, ly, br + 4, c.x, c.y, cardW, cardH)) {
          penalty += 25;
        }
      }
    }

    // Also penalize covering minimap corner (top-right)
    if (rectsOverlap(c.x, c.y, cardW, cardH, vw - 120, topMargin, 118, 118)) {
      penalty += 12;
    }

    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      best = c;
    }
  }

  return { x: best.x, y: best.y, w: cardW, h: cardH, anchor: best.anchor };
}
