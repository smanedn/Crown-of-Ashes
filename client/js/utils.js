import { canvas, ctx, view, client } from './state.js';

export function toG(ex, ey) {
  const r = canvas.getBoundingClientRect();
  return { x: (ex - r.left) / view.scale, y: (ey - r.top) / view.scale };
}

export function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

export function spawnParticles(x, y, color, n = 6, style = 'burst') {
  if (style === 'ring') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      client.particles.push({ x, y, vx: Math.cos(a) * 115, vy: Math.sin(a) * 115, life: 0.5, color });
    }
    return;
  }
  if (style === 'plague') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      client.particles.push({ x, y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.6, color });
    }
    return;
  }
  if (style === 'dash') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      client.particles.push({ x, y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, life: 0.3, color });
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 55 + Math.random() * 85;
    client.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.45 + Math.random() * 0.3,
      color,
    });
  }
}

export function spawnFloatText(x, y, text, color) {
  client.particles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * 25,
    vy: -52,
    life: 1.1,
    color,
    isText: true,
    text,
  });
}

export function updateParticles(dt) {
  client.particles = client.particles.filter(pt => {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.88;
    pt.vy *= 0.88;
    pt.life -= dt;
    return pt.life > 0;
  });
}
