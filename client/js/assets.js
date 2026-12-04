// ══ PIXEL-ART ASSET LOADER & SPRITE RENDERER ══
// Preloads packed sprite atlases, exposes getSprite/getAnim with loud missing-key errors,
// and draws crisp nearest-neighbor sprites with pivots, flipX, 90-degree rotations, and tinting.

export const PIXEL_RATIO = 2; // 1 art pixel = 2 logical game units (360x280 -> 720x560)

export const assetsState = {
  status: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
  progress: 0,
  loadedCount: 0,
  totalCount: 0,
  error: null,
  missingKeys: [],
  atlasCount: 0,
  frameCount: 0,
  animCount: 0,
};

const _sprites = new Map();
const _animations = new Map();
const _atlases = new Map();

// Reusable offscreen canvas for crisp sprite tinting (hit-flash / status overlays) without getImageData
let _tintCanvas = null;
let _tintCtx = null;

function ensureTintCanvas(w, h) {
  if (!_tintCanvas) {
    if (typeof document === 'undefined') return null;
    _tintCanvas = document.createElement('canvas');
    _tintCtx = _tintCanvas.getContext('2d');
  }
  if (_tintCanvas.width < w) _tintCanvas.width = w;
  if (_tintCanvas.height < h) _tintCanvas.height = h;
  return _tintCtx;
}

export function resetAssets() {
  _sprites.clear();
  _animations.clear();
  _atlases.clear();
  assetsState.status = 'idle';
  assetsState.progress = 0;
  assetsState.loadedCount = 0;
  assetsState.totalCount = 0;
  assetsState.error = null;
  assetsState.missingKeys = [];
  assetsState.atlasCount = 0;
  assetsState.frameCount = 0;
  assetsState.animCount = 0;
}

export function registerAtlasData(atlasName, doc, image) {
  const missing = [];
  _atlases.set(atlasName, { doc, image });

  const frames = doc.frames || {};
  for (const [key, f] of Object.entries(frames)) {
    _sprites.set(key, {
      key,
      atlas: atlasName,
      image,
      x: f.x,
      y: f.y,
      w: f.w,
      h: f.h,
      pivot: Array.isArray(f.pivot) ? f.pivot : [Math.floor(f.w / 2), Math.floor(f.h / 2)],
      hitbox: f.hitbox || null,
      folder: f.folder || '',
    });
  }

  const animations = doc.animations || {};
  for (const [animKey, a] of Object.entries(animations)) {
    const frameList = Array.isArray(a.frames) ? a.frames : [];
    for (const fk of frameList) {
      if (!_sprites.has(fk)) {
        missing.push(`${animKey}->${fk}`);
      }
    }
    _animations.set(animKey, {
      key: animKey,
      frames: frameList,
      fps: a.fps || 6,
      loop: a.loop !== false,
      pivot: Array.isArray(a.pivot) ? a.pivot : null,
      events: Array.isArray(a.events) ? a.events : [],
    });
  }

  assetsState.atlasCount = _atlases.size;
  assetsState.frameCount = _sprites.size;
  assetsState.animCount = _animations.size;
  if (missing.length) {
    assetsState.missingKeys.push(...missing);
  }
  return missing;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load atlas image: ${url}`));
    img.src = url;
  });
}

export async function loadAssets({ baseUrl = 'assets/atlases', onProgress = null } = {}) {
  resetAssets();
  assetsState.status = 'loading';

  try {
    const manifestUrl = `${baseUrl}/manifest.json`;
    const mRes = await fetch(manifestUrl);
    if (!mRes.ok) {
      throw new Error(`Failed to fetch ${manifestUrl} (HTTP ${mRes.status})`);
    }
    const manifest = await mRes.json();
    const list = Array.isArray(manifest.atlases) ? manifest.atlases : [];
    if (!list.length) {
      throw new Error(`Atlas manifest ${manifestUrl} contains no atlases`);
    }

    // 2 resources per atlas (JSON + PNG)
    assetsState.totalCount = list.length * 2;
    const stepProgress = () => {
      assetsState.loadedCount++;
      assetsState.progress = Math.min(1, assetsState.loadedCount / assetsState.totalCount);
      if (onProgress) onProgress(assetsState.progress);
    };

    const loaded = await Promise.all(
      list.map(async (entry) => {
        const jsonUrl = `${baseUrl}/${entry.json}`;
        const imgUrl = `${baseUrl}/${entry.image}`;

        const [doc, image] = await Promise.all([
          fetch(jsonUrl).then((r) => {
            if (!r.ok) throw new Error(`Failed to fetch atlas JSON: ${jsonUrl} (HTTP ${r.status})`);
            return r.json();
          }).then((d) => {
            stepProgress();
            return d;
          }),
          loadImage(imgUrl).then((im) => {
            stepProgress();
            return im;
          }),
        ]);

        return { name: entry.name, doc, image };
      })
    );

    const allMissing = [];
    for (const item of loaded) {
      allMissing.push(...registerAtlasData(item.name, item.doc, item.image));
    }

    if (allMissing.length) {
      const msg = `Atlas integrity error — missing frame key(s): ${allMissing.join(', ')}`;
      assetsState.status = 'error';
      assetsState.error = msg;
      throw new Error(msg);
    }

    assetsState.progress = 1;
    assetsState.status = 'ready';
    return assetsState;
  } catch (err) {
    assetsState.status = 'error';
    assetsState.error = err?.message || String(err);
    console.error('[Crown of Ashes Assets]', assetsState.error);
    throw err;
  }
}

export function isAssetsReady() {
  return assetsState.status === 'ready';
}

export function hasSprite(name) {
  return _sprites.has(name);
}

export function hasAnim(name) {
  return _animations.has(name);
}

export function getSprite(name) {
  const spr = _sprites.get(name);
  if (!spr) {
    const err = new Error(`[assets] Missing sprite key: "${name}" (loaded ${_sprites.size} sprites)`);
    if (!assetsState.missingKeys.includes(name)) assetsState.missingKeys.push(name);
    throw err;
  }
  return spr;
}

export function getAnim(name) {
  const anim = _animations.get(name);
  if (!anim) {
    const err = new Error(`[assets] Missing animation key: "${name}" (loaded ${_animations.size} animations)`);
    if (!assetsState.missingKeys.includes(name)) assetsState.missingKeys.push(name);
    throw err;
  }
  return anim;
}

export function listSpriteKeys() {
  return Array.from(_sprites.keys());
}

export function listAnimKeys() {
  return Array.from(_animations.keys());
}

/**
 * Draw a crisp pixel-art sprite at logical coordinates (x, y).
 * Rounds coordinates to integer art-pixel grid to prevent shimmer and respects pivots.
 */
export function drawSprite(ctx, key, x, y, opts = {}) {
  const spr = getSprite(key);
  const scale = opts.scale ?? PIXEL_RATIO;
  const flipX = Boolean(opts.flipX);
  const alpha = opts.alpha ?? 1;
  const rotation90 = ((opts.rotation90 || 0) % 4 + 4) % 4;
  const tint = opts.tint || null;
  const pivot = opts.pivot || spr.pivot;

  // Snap to integer art-pixel grid (multiples of scale when integer, else Math.round)
  const snap = scale >= 1 ? Math.round(x / scale) * scale : Math.round(x);
  const snapY = scale >= 1 ? Math.round(y / scale) * scale : Math.round(y);

  const dw = spr.w * scale;
  const dh = spr.h * scale;
  const px = pivot[0] * scale;
  const py = pivot[1] * scale;

  let srcImg = spr.image;
  let sx = spr.x;
  let sy = spr.y;

  if (tint) {
    const tctx = ensureTintCanvas(spr.w, spr.h);
    if (tctx) {
      tctx.imageSmoothingEnabled = false;
      tctx.clearRect(0, 0, spr.w, spr.h);
      tctx.globalCompositeOperation = 'source-over';
      tctx.drawImage(spr.image, spr.x, spr.y, spr.w, spr.h, 0, 0, spr.w, spr.h);
      tctx.globalCompositeOperation = 'source-atop';
      tctx.fillStyle = tint;
      tctx.fillRect(0, 0, spr.w, spr.h);
      tctx.globalCompositeOperation = 'source-over';
      srcImg = _tintCanvas;
      sx = 0;
      sy = 0;
    }
  }

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha !== 1) ctx.globalAlpha *= alpha;

  if (!flipX && rotation90 === 0) {
    ctx.drawImage(srcImg, sx, sy, spr.w, spr.h, Math.round(snap - px), Math.round(snapY - py), dw, dh);
  } else {
    ctx.translate(snap, snapY);
    if (rotation90 !== 0) ctx.rotate((rotation90 * Math.PI) / 2);
    if (flipX) ctx.scale(-1, 1);
    ctx.drawImage(srcImg, sx, sy, spr.w, spr.h, Math.round(-px), Math.round(-py), dw, dh);
  }
  ctx.restore();
}
