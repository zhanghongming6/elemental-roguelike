// ============================================================================
// GameDev-Skills Core Systems:
//   1. SettingsManager (3-tier Perf/FPS + Shake + ReduceFlash, persisted)
//   2. SpatialHash (O(1) neighbor separation, projectile hit & AOE queries)
//   3. GameFeelController (Trauma^2 shake, overlapping hit-stop, 150ms input buffer)
//   4. ModalFocusManager (Gamepad + Keyboard focus stack for all overlays)
// ============================================================================

const SETTINGS_KEY = "elemental_roguelike_settings_v1";

export const PERF_PRESETS = {
  eco: { label: "🍃 省电 30帧", fps: 30, maxFx: 10, maxEnemies: 26, weatherSkip: 999, allowWeather: false },
  balanced: { label: "⚖️ 均衡 45帧", fps: 45, maxFx: 14, maxEnemies: 36, weatherSkip: 4, allowWeather: true },
  high: { label: "⚡ 高帧 60帧", fps: 60, maxFx: 22, maxEnemies: 56, weatherSkip: 3, allowWeather: true },
};

export const SHAKE_PRESETS = {
  high: { label: "📳 震屏:强", mult: 1.0 },
  med: { label: "📳 震屏:中", mult: 0.55 },
  off: { label: "📳 震屏:关", mult: 0.0 },
};

export function loadSettings(isMobile) {
  const fallback = {
    perfTier: isMobile ? "balanced" : "high",
    shakeLevel: "med",
    reduceFlash: false,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      perfTier: PERF_PRESETS[parsed.perfTier] ? parsed.perfTier : fallback.perfTier,
      shakeLevel: SHAKE_PRESETS[parsed.shakeLevel] ? parsed.shakeLevel : fallback.shakeLevel,
      reduceFlash: !!parsed.reduceFlash,
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

// ---- 2. Spatial Hash Grid (Zero-GC-churn pooled cells) ----
export class SpatialHash {
  constructor(cellSize = 48) {
    this.cellSize = cellSize;
    this.inv = 1 / cellSize;
    this.cells = new Map();
    this._usedKeys = [];
  }

  clear() {
    for (let i = 0; i < this._usedKeys.length; i++) {
      const bucket = this.cells.get(this._usedKeys[i]);
      if (bucket) bucket.length = 0;
    }
    this._usedKeys.length = 0;
  }

  _key(cx, cy) {
    return ((cx + 4096) << 14) | (cy + 4096);
  }

  insert(ent) {
    const cx = Math.floor(ent.x * this.inv);
    const cy = Math.floor(ent.y * this.inv);
    const k = this._key(cx, cy);
    let bucket = this.cells.get(k);
    if (!bucket) {
      bucket = [];
      this.cells.set(k, bucket);
    }
    if (bucket.length === 0) this._usedKeys.push(k);
    bucket.push(ent);
  }

  queryRadius(x, y, radius, out = []) {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.inv);
    const maxX = Math.floor((x + radius) * this.inv);
    const minY = Math.floor((y - radius) * this.inv);
    const maxY = Math.floor((y + radius) * this.inv);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this._key(cx, cy));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}

// ---- 3. Game Feel Controller (Trauma^2 Shake + Overlapping Hit-stop + 150ms Input Buffer) ----
export class GameFeelController {
  constructor() {
    this.trauma = 0;
    this.shakeTime = 0;
    this.hitstopRemaining = 0;
    this.maxOffsetX = 9;
    this.maxOffsetY = 7;
    this.decay = 1.85;
    this.buffers = new Map(); // actionName -> remaining seconds
  }

  reset() {
    this.trauma = 0;
    this.shakeTime = 0;
    this.hitstopRemaining = 0;
    this.buffers.clear();
  }

  addTrauma(amount) {
    if (amount <= 0) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  // Overlapping-safe hit-stop: preserves the longest deadline
  triggerHitstop(durationSec) {
    if (durationSec <= 0) return;
    this.hitstopRemaining = Math.max(this.hitstopRemaining, durationSec);
  }

  // Unified feedback tiers (game-feel skill)
  feedback(tier, settings) {
    const reduceFlash = !!settings?.reduceFlash;
    if (tier === "small") {
      this.addTrauma(0.14);
    } else if (tier === "medium") {
      this.addTrauma(0.36);
      if (!reduceFlash) this.triggerHitstop(0.032);
    } else if (tier === "large") {
      this.addTrauma(0.68);
      this.triggerHitstop(reduceFlash ? 0.035 : 0.062);
    }
  }

  bufferAction(name, windowSec = 0.15) {
    this.buffers.set(name, Math.max(this.buffers.get(name) || 0, windowSec));
  }

  hasBuffered(name) {
    return (this.buffers.get(name) || 0) > 0;
  }

  consumeBuffer(name) {
    if ((this.buffers.get(name) || 0) > 0) {
      this.buffers.delete(name);
      return true;
    }
    return false;
  }

  // Runs on REAL time (never frozen by hit-stop!)
  tickRealTime(dt) {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - this.decay * dt);
      this.shakeTime += dt * 34;
    }
    if (this.hitstopRemaining > 0) {
      this.hitstopRemaining = Math.max(0, this.hitstopRemaining - dt);
    }
    for (const [k, v] of this.buffers) {
      const nv = v - dt;
      if (nv <= 0) this.buffers.delete(k);
      else this.buffers.set(k, nv);
    }
  }

  getShakeOffset(shakeMult = 0.55) {
    if (this.trauma <= 0.001 || shakeMult <= 0) return { x: 0, y: 0 };
    const s = this.trauma * this.trauma * shakeMult;
    return {
      x: Math.sin(this.shakeTime * 1.73) * this.maxOffsetX * s,
      y: Math.sin(this.shakeTime * 2.31) * this.maxOffsetY * s,
    };
  }
}

// ---- 4. Modal Focus Stack (Gamepad + Keyboard UI Navigation) ----
export class ModalFocusManager {
  constructor(overlayIds) {
    this.overlayIds = overlayIds; // Ordered top-to-bottom priority
    this.activeOverlay = null;
    this.focusIndex = 0;
    this.items = [];
    this.navCooldown = 0;
  }

  getTopOverlay() {
    for (let i = 0; i < this.overlayIds.length; i++) {
      const el = document.getElementById(this.overlayIds[i]);
      if (el && !el.classList.contains("hidden")) return el;
    }
    return null;
  }

  _collectItems(overlay) {
    if (!overlay) return [];
    const nodes = overlay.querySelectorAll("button:not(:disabled):not(.hidden)");
    const visible = [];
    for (const n of nodes) {
      if (n.offsetParent !== null) visible.push(n);
    }
    return visible;
  }

  sync(forceReset = false) {
    const top = this.getTopOverlay();
    if (top !== this.activeOverlay || forceReset) {
      this._clearHighlight();
      this.activeOverlay = top;
      this.items = this._collectItems(top);
      this.focusIndex = 0;
      if (this.items.length > 0 && top && top.id !== "start-overlay") {
        // Don't steal focus on start screen until user presses key/gamepad
        this._applyHighlight(false);
      }
    } else if (top) {
      this.items = this._collectItems(top);
      if (this.focusIndex >= this.items.length) this.focusIndex = Math.max(0, this.items.length - 1);
    }
  }

  _clearHighlight() {
    document.querySelectorAll(".ui-focused").forEach((el) => el.classList.remove("ui-focused"));
  }

  _applyHighlight(scrollIntoView = true) {
    this._clearHighlight();
    const cur = this.items[this.focusIndex];
    if (!cur) return;
    cur.classList.add("ui-focused");
    if (scrollIntoView) {
      cur.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
  }

  move(delta) {
    this.sync();
    if (this.items.length === 0) return;
    this.focusIndex = (this.focusIndex + delta + this.items.length) % this.items.length;
    this._applyHighlight(true);
  }

  activate() {
    this.sync();
    const cur = this.items[this.focusIndex];
    if (cur && !cur.disabled) {
      cur.click();
      return true;
    }
    return false;
  }

  handleKeyDown(e, onBack) {
    const top = this.getTopOverlay();
    if (!top) return false;
    if (document.activeElement && document.activeElement.tagName === "INPUT") {
      if (e.key === "Escape") {
        document.activeElement.blur();
        return true;
      }
      return false;
    }
    const k = e.key.toLowerCase();
    if (k === "arrowright" || k === "d" || k === "arrowdown" || k === "s") {
      e.preventDefault();
      this.move(1);
      return true;
    }
    if (k === "arrowleft" || k === "a" || k === "arrowup" || k === "w") {
      e.preventDefault();
      this.move(-1);
      return true;
    }
    if (k === "enter" || k === " ") {
      e.preventDefault();
      return this.activate();
    }
    if (k === "escape" && onBack) {
      e.preventDefault();
      onBack(top.id);
      return true;
    }
    return false;
  }

  pollGamepadNav(pad, dt, justPressed, onBack) {
    const top = this.getTopOverlay();
    if (!top || !pad) return;
    this.sync();
    if (this.navCooldown > 0) this.navCooldown -= dt;

    if (this.navCooldown <= 0) {
      if (pad.lx > 0.45 || pad.ly > 0.45) {
        this.move(1);
        this.navCooldown = 0.2;
      } else if (pad.lx < -0.45 || pad.ly < -0.45) {
        this.move(-1);
        this.navCooldown = 0.2;
      }
    }
    if (justPressed(0)) this.activate();
    if (justPressed(1) && onBack) onBack(top.id);
  }
}
