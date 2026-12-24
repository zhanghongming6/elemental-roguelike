// Optional visual asset adapter; no changes to combat, save data or audio.
// All positions use the game's existing foot anchor.
// ES module; can be copied to src/elemental-animation-adapter.js.
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback;

export function actionFrame(clip, now, remaining = null, duration = null, phase = 0) {
  const frames = Math.max(1, Math.floor(clip.frames));
  const p = clip.loop !== false
    ? Math.floor((now + phase) * positive(clip.fps, 12))
    : Math.floor(clamp(1 - (remaining ?? duration ?? 1) / positive(duration, 1), 0, 1) * frames);
  return clip.loop === false ? clamp(p, 0, frames - 1) : ((p % frames) + frames) % frames;
}

// A pure selector; uses only visual timers that already exist in src/game.js.
export function chooseEnemyAction(e, clips) {
  const pick = (name, remaining = null, duration = null) => own(clips, name)
    ? { name, remaining, duration } : null;
  if (e.dead || e.hp <= 0) return pick("death", e.life ?? 0.34, e.maxLife ?? 0.34) || pick("idle");
  if (e.flash > 0.04) {
    const v = pick("hit", e.flash, 0.16);
    if (v) return v;
  }
  if (e.chargeState === "windup" || e.windupGlow) {
    const v = pick("windup", e.chargeState === "windup" ? e.chargeTimer ?? 0.6 : e.shootCd ?? 0.38,
      e.chargeState === "windup" ? 0.6 : 0.38);
    if (v) return v;
  }
  if (e.chargeState === "dash") {
    const v = pick("dash", e.chargeTimer ?? e.attackAnim ?? 0.34, 0.34);
    if (v) return v;
  }
  if (e.attackAnim > 0) {
    const v = pick("attack", e.attackAnim, e.boss ? 0.35 : 0.34);
    if (v) return v;
  }
  if (e.boss && e.hp / e.maxHp < 0.4) {
    const v = pick("rage");
    if (v) return v;
  }
  if (e.freeze > 0) return pick("idle") || pick("move");
  return pick("move") || pick("run") || pick("idle") || { name: Object.keys(clips)[0] };
}

function src(base, path) {
  return new URL(path, new URL(base, document.baseURI)).href;
}

async function image(url) {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  if (img.decode) await img.decode();
  else if (!img.complete) await new Promise((ok, fail) => {
    img.onload = ok; img.onerror = fail;
  });
  if (!img.naturalWidth) throw new Error("Image failed to load: " + url);
  return img;
}

function checkAtlas(sheet, spec) {
  const { cellWidth, cellHeight, clips } = spec;
  if (!(cellWidth > 0 && cellHeight > 0)) throw new Error("Missing cell size");
  if (sheet.width % cellWidth || sheet.height % cellHeight) throw new Error("Atlas must fit full cells");
  for (const [name, c] of Object.entries(clips)) {
    const first = c.start || 0;
    if (![c.row, c.frames, first].every(Number.isInteger) || c.row < 0 ||
        c.frames < 1 || first < 0 ||
        (first + c.frames) * cellWidth > sheet.width || (c.row + 1) * cellHeight > sheet.height) {
      throw new Error("Invalid clip bounds: " + name);
    }
  }
}

export function normalizeAsset(asset) {
  const clips = asset.animations || asset.clips || {};
  return {
    ...asset, file: asset.image || asset.file,
    cellWidth: asset.frameWidth ?? asset.cellWidth,
    cellHeight: asset.frameHeight ?? asset.cellHeight,
    anchorX: asset.pivot?.[0] ?? asset.anchorX,
    anchorY: asset.pivot?.[1] ?? asset.anchorY,
    clips,
  };
}

export class AnimationBank {
  constructor(base, manifest, options = {}) {
    this.base = base;
    const collection = manifest.enemies || manifest.assets || [];
    this.specs = Object.fromEntries((Array.isArray(collection)
      ? collection.map(asset => [asset.id, asset])
      : Object.entries(collection)).map(([key, asset]) => [key, normalizeAsset(asset)]));
    this.floors = manifest.floors || [];
    this.maxBytes = (options.maxDecodedMB ?? 48) * 1024 * 1024;
    this.enabled = options.enabled !== false;
    this.entries = new Map();
    this.pending = new Map();
    this.failed = new Set();
    this.decodedBytes = 0;
    this.floorEntries = new Map();
  }
  has(key) { return this.enabled && this.entries.has(key); }
  known(key) { return this.enabled && own(this.specs, key); }
  // Call before starting a stage with its likely enemy keys, never per-frame.
  async preload(keys = Object.keys(this.specs)) {
    if (!this.enabled) return [];
    return Promise.allSettled(Array.from(new Set(keys), key => this.load(key)));
  }
  async load(key) {
    if (!this.known(key) || this.failed.has(key) || this.entries.has(key)) return;
    if (this.pending.has(key)) return this.pending.get(key);
    const p = (async () => {
      try {
        const spec = this.specs[key], img = await image(src(this.base, spec.file));
        checkAtlas(img, spec);
        const bytes = img.width * img.height * 4;
        if (this.decodedBytes + bytes > this.maxBytes) return false; // fall back to original render
        this.entries.set(key, { spec, img, bytes });
        this.decodedBytes += bytes;
        return true;
      } catch (err) {
        this.failed.add(key);
        console.warn("Elemental sprite fallback:", key, err.message);
        return false;
      }
    })();
    this.pending.set(key, p);
    try { return await p; } finally { this.pending.delete(key); }
  }
  // Release unused sheets between chapters, not during combat.
  retain(keys) {
    const keep = new Set(keys);
    for (const [key, entry] of this.entries) {
      if (!keep.has(key)) {
        this.decodedBytes -= entry.bytes;
        this.entries.delete(key);
      }
    }
  }
  frame(e, time) {
    const entry = this.enabled && this.entries.get(e.spriteKey || e.type);
    if (!entry) return null;
    const { spec, img } = entry;
    const {name, remaining, duration} = chooseEnemyAction(e, spec.clips);
    const clip = spec.clips[name];
    if (!clip) return null;
    const idx = actionFrame(clip, time, remaining, duration, (e.phase || 0) / 10);
    return { img, sx: ((clip.start || 0) + idx) * spec.cellWidth,
      sy: clip.row * spec.cellHeight, sw: spec.cellWidth, sh: spec.cellHeight,
      anchorX: spec.anchorX ?? spec.cellWidth / 2,
      anchorY: spec.anchorY ?? spec.cellHeight - 4 };
  }
  // Call inside existing drawNbEnemy after its destination transforms are applied.
  // Same nominal drawing size as the original renderer by default. No per-frame image allocations.
  blit(ctx, frame, size) {
    if (!frame) return false;
    const factor = size / Math.max(frame.sw, frame.sh);
    ctx.drawImage(frame.img, frame.sx, frame.sy, frame.sw, frame.sh,
      -frame.anchorX * factor, -frame.anchorY * factor, frame.sw * factor, frame.sh * factor);
    return true;
  }
  // Seamless floor tile, loaded and converted once into the engine's native Uint32 format.
  async loadFloor(biome) {
    if (!this.enabled || !this.floors[biome] || this.floorEntries.has(biome)) return false;
    try {
      const spec = this.floors[biome], img = await image(src(this.base, spec.image || spec.file));
      const size = spec.size ?? 320;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size);
      for (let i = 3; i < data.data.length; i += 4) {
        if (data.data[i] !== 255) throw new Error("Floor texture requires opaque RGBA pixels");
      }
      this.floorEntries.set(biome, { size, pixels: new Uint32Array(data.data.buffer) });
      return true;
    } catch (err) {
      console.warn("Elemental floor fallback:", biome, err.message);
      return false;
    }
  }
  fillFloor(bg, w, h, ox, oy, biome) {
    const entry = this.enabled && this.floorEntries.get(biome);
    if (!entry || bg.length < w * h) return false;
    repeatFloor(bg, w, h, ox, oy, entry.size, entry.pixels);
    return true;
  }
}

export function repeatFloor(dst, w, h, ox, oy, n, pixels) {
  const mod = v => ((v % n) + n) % n;
  const x0 = mod(Math.floor(ox)), y0 = Math.floor(oy);
  for (let y = 0; y < h; y++) {
    const py = mod(y0 + y) * n;
    let x = 0, srcX = x0;
    while (x < w) {
      const len = Math.min(n - srcX, w - x);
      dst.set(pixels.subarray(py + srcX, py + srcX + len), y * w + x);
      x += len;
      srcX = 0;
    }
  }
}
