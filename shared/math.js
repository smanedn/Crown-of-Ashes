// ══ SHARED PURE MATH HELPERS ══
export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function dist2(ax, ay, bx, by) {
  return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

export function angTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function rectCircle(rx, ry, rw, rh, cx, cy, cr) {
  const nx = clamp(cx, rx, rx + rw);
  const ny = clamp(cy, ry, ry + rh);
  return (cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < cr * cr;
}
