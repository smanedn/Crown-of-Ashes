import { canvas, ctx, view, client } from './state.js';
import { getSetting } from './settings.js';

export const MAX_PARTICLES = 180;

// Pre-allocated particle object pool (zero per-frame allocations during combat)
const _pool = [];
for (let i = 0; i < MAX_PARTICLES; i++) {
  _pool.push({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    color: '#fff',
    isText: false,
    text: '',
    fxAnim: null,
    scale: 2,
    size: 4,
  });
}

let _lastFrameMs = 16;

export function setFrameTimeMs(ms) {
  _lastFrameMs = ms;
}

export function clearParticles() {
  while (client.particles.length > 0) {
    _pool.push(client.particles.pop());
  }
}

function allocParticle() {
  if (_pool.length > 0) return _pool.pop();
  // Pool full: recycle oldest non-text particle cleanly
  for (let i = 0; i < client.particles.length; i++) {
    if (!client.particles[i].isText) {
      const reused = client.particles[i];
      client.particles.splice(i, 1);
      return reused;
    }
  }
  return client.particles.shift() || null;
}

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

export function spawnFxSprite(x, y, fxAnim, life = 0.28, scale = 2) {
  const pt = allocParticle();
  if (!pt) return;
  pt.x = x;
  pt.y = y;
  pt.vx = 0;
  pt.vy = 0;
  pt.life = life;
  pt.maxLife = life;
  pt.color = '#fff';
  pt.isText = false;
  pt.text = '';
  pt.fxAnim = fxAnim;
  pt.scale = scale;
  pt.size = 4;
  client.particles.push(pt);
}

export function spawnParticles(x, y, color, n = 6, style = 'burst') {
  const pMode = getSetting('particles');
  const reduce = getSetting('reduceMotion');
  let mult = pMode === 'low' ? 0.45 : pMode === 'high' ? 1.35 : 1.0;
  if (reduce) mult *= 0.35;
  if (_lastFrameMs > 18) mult *= 0.5;
  const count = Math.max(1, Math.round(n * mult));

  if (!reduce) {
    if (style === 'dash') {
      spawnFxSprite(x, y, 'fx_dash', 0.24, 2);
    } else if (style === 'burst' && n >= 10) {
      spawnFxSprite(x, y, 'fx_explode', 0.34, 2);
    } else if (style === 'burst' && n >= 4) {
      spawnFxSprite(x, y, 'fx_hit', 0.20, 2);
    }
  }

  for (let i = 0; i < count; i++) {
    const pt = allocParticle();
    if (!pt) break;
    let a;
    let s;
    let life;
    if (style === 'ring') {
      a = (i / count) * Math.PI * 2;
      s = 115;
      life = 0.5;
    } else if (style === 'plague') {
      a = (i / count) * Math.PI * 2;
      s = 80;
      life = 0.6;
    } else if (style === 'dash') {
      a = Math.random() * Math.PI * 2;
      s = 50;
      life = 0.3;
    } else {
      a = Math.random() * Math.PI * 2;
      s = 55 + Math.random() * 85;
      life = 0.45 + Math.random() * 0.3;
    }
    pt.x = x;
    pt.y = y;
    pt.vx = Math.cos(a) * s;
    pt.vy = Math.sin(a) * s;
    pt.life = life;
    pt.maxLife = life;
    pt.color = color;
    pt.isText = false;
    pt.text = '';
    pt.fxAnim = null;
    pt.scale = 2;
    pt.size = style === 'dash' ? 4 : 4;
    client.particles.push(pt);
  }
}

export function spawnFloatText(x, y, text, color) {
  if (getSetting('damageNumbers') === 'off') return;
  const pt = allocParticle();
  if (!pt) return;
  pt.x = x;
  pt.y = y;
  pt.vx = (Math.random() - 0.5) * 25;
  pt.vy = -52;
  pt.life = 1.1;
  pt.maxLife = 1.1;
  pt.color = color;
  pt.isText = true;
  pt.text = text;
  pt.fxAnim = null;
  pt.scale = 1;
  pt.size = 4;
  client.particles.push(pt);
}

export function updateParticles(dt) {
  const list = client.particles;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const pt = list[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.88;
    pt.vy *= 0.88;
    pt.life -= dt;
    if (pt.life > 0) {
      list[write++] = pt;
    } else {
      _pool.push(pt);
    }
  }
  list.length = write;
}
