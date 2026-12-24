// Tiny procedural Web Audio synthesizer inspired by ZzFX (MIT)
// Zero external audio files — every sound is generated mathematically on the fly.

let ctx = null;
let muted = false;
let xpCombo = 0;
let lastXpTime = 0;
const sfxLastAt = new Map();

function throttleSfx(key, minMs) {
  const now = performance.now();
  const prev = sfxLastAt.get(key) || 0;
  if (now - prev < minMs) return false;
  sfxLastAt.set(key, now);
  return true;
}

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(v) {
  muted = v;
  bgm.syncMute();
}

export function isMuted() {
  return muted;
}

/**
 * ZzFX-style procedural sound emitter
 */
function zzfx(
  volume = 0.25,
  randomness = 0.05,
  frequency = 220,
  attack = 0.01,
  sustain = 0.05,
  release = 0.1,
  shape = 0, // 0:sin 1:tri 2:saw 3:tan 4:noise
  slide = 0,
  pitchJump = 0,
  pitchJumpTime = 0
) {
  const c = ensureCtx();
  if (!c) return;
  const sampleRate = c.sampleRate;
  const total = Math.max(0.02, attack + sustain + release);
  const length = Math.floor(total * sampleRate);
  const buffer = c.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let freq = frequency * (1 + (Math.random() * 2 - 1) * randomness);
  let phase = 0;
  let jumped = false;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    if (!jumped && pitchJump && t >= pitchJumpTime) {
      freq += pitchJump;
      jumped = true;
    }
    freq = Math.max(30, freq + (slide * 1000) / sampleRate);
    phase += (freq * Math.PI * 2) / sampleRate;

    let sample = 0;
    if (shape === 0) sample = Math.sin(phase);
    else if (shape === 1) sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
    else if (shape === 2) sample = ((phase / Math.PI) % 2) - 1;
    else if (shape === 3) sample = Math.max(-1, Math.min(1, Math.tan(Math.sin(phase))));
    else sample = Math.random() * 2 - 1;

    // Envelope
    let env = 1;
    if (t < attack) env = t / Math.max(0.001, attack);
    else if (t > attack + sustain) {
      env = Math.max(0, 1 - (t - attack - sustain) / Math.max(0.001, release));
    }
    data[i] = sample * env * volume;
  }

  const src = c.createBufferSource();
  src.buffer = buffer;
  src.connect(c.destination);
  src.start();
}

export const sfx = {
  fireball() {
    if (!throttleSfx("fire", 75)) return;
    zzfx(0.18, 0.08, 320, 0.01, 0.04, 0.14, 4, -1.8);
    zzfx(0.14, 0.05, 190, 0.01, 0.03, 0.11, 2, -0.9);
  },
  frost() {
    if (!throttleSfx("frost", 75)) return;
    zzfx(0.18, 0.05, 920, 0.005, 0.05, 0.18, 1, -2.5);
    zzfx(0.12, 0.1, 1400, 0.01, 0.03, 0.12, 4, -1.0);
  },
  lightning() {
    if (!throttleSfx("bolt", 75)) return;
    zzfx(0.22, 0.12, 680, 0.003, 0.03, 0.16, 4, -3.2);
    zzfx(0.16, 0.06, 420, 0.005, 0.04, 0.12, 2, -2.4);
  },
  arcane() {
    if (!throttleSfx("arc", 65)) return;
    zzfx(0.16, 0.04, 520, 0.01, 0.06, 0.16, 0, 1.4, 240, 0.05);
  },
  holy() {
    if (!throttleSfx("holy", 85)) return;
    zzfx(0.18, 0.03, 440, 0.02, 0.08, 0.22, 1, 0.5, 220, 0.08);
  },
  shadow() {
    if (!throttleSfx("shad", 85)) return;
    zzfx(0.2, 0.06, 150, 0.02, 0.09, 0.24, 2, -0.6);
  },
  hit() {
    if (!throttleSfx("hit", 60)) return;
    zzfx(0.14, 0.15, 180, 0.002, 0.015, 0.05, 4, -1.2);
  },
  reaction() {
    if (!throttleSfx("react", 90)) return;
    zzfx(0.24, 0.05, 360, 0.005, 0.06, 0.22, 2, 1.6, 320, 0.05);
    zzfx(0.2, 0.08, 160, 0.01, 0.05, 0.2, 4, -1.5);
  },
  xp() {
    if (!throttleSfx("xp", 55)) return;
    const now = performance.now();
    if (now - lastXpTime < 450) xpCombo = Math.min(12, xpCombo + 1);
    else xpCombo = 0;
    lastXpTime = now;
    const base = 520 + xpCombo * 55;
    zzfx(0.13, 0.02, base, 0.004, 0.02, 0.07, 1, 0.6);
  },
  levelUp() {
    zzfx(0.22, 0.02, 440, 0.01, 0.06, 0.12, 1, 0, 110, 0.07);
    setTimeout(() => zzfx(0.22, 0.02, 660, 0.01, 0.08, 0.22, 1, 0, 220, 0.08), 110);
  },
  dash() {
    zzfx(0.16, 0.06, 620, 0.004, 0.02, 0.09, 0, -2.8);
  },
  hurt() {
    zzfx(0.26, 0.08, 140, 0.005, 0.05, 0.16, 2, -1.2);
  },
  gameOver() {
    zzfx(0.22, 0.02, 300, 0.01, 0.1, 0.25, 2, -1.1);
    setTimeout(() => zzfx(0.22, 0.02, 190, 0.01, 0.15, 0.35, 2, -0.8), 160);
  },
  magnet() {
    zzfx(0.18, 0.02, 320, 0.01, 0.06, 0.22, 0, 3.2, 420, 0.06);
  },
  bomb() {
    zzfx(0.3, 0.06, 110, 0.005, 0.12, 0.35, 4, -1.4);
    zzfx(0.24, 0.04, 220, 0.01, 0.08, 0.26, 2, -2.0);
  },
  frenzy() {
    zzfx(0.2, 0.02, 523, 0.01, 0.05, 0.14, 1, 1.2, 260, 0.05);
    setTimeout(() => zzfx(0.22, 0.02, 784, 0.01, 0.08, 0.22, 1, 0.8, 260, 0.06), 90);
  },
};

// ---- Dual-Track Dark-Fantasy 8-bit Procedural BGM + External MP3 Hot-Swap Slot ----
// Drop Google Flow / Lyria MP3s into public/audio/bgm-normal.mp3 & bgm-boss.mp3 to auto-override!
const NOTE_FREQ = {
  D2: 73.42, F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81,
  D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63,
  D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, D5: 587.33,
};

const NORMAL_LEAD = [
  "D4", null, "F4", "A4", "G4", null, "F4", "E4",
  "D4", null, "C4", "D4", "F4", null, "E4", null,
  "Bb3", null, "D4", "F4", "A4", null, "G4", "F4",
  "E4", null, "G4", "F4", "E4", "D4", "C4", null,
];
const NORMAL_BASS = [
  "D2", "D3", "D2", "D3", "F2", "F3", "F2", "F3",
  "G2", "G3", "G2", "G3", "A2", "A3", "A2", "A3",
  "Bb2", "Bb3", "Bb2", "Bb3", "G2", "G3", "G2", "G3",
  "A2", "A3", "A2", "A3", "A2", "G2", "F2", "E3",
];
const BOSS_LEAD = [
  "D5", "C5", "Bb4", "A4", "D5", null, "A4", "Bb4",
  "C5", "Bb4", "A4", "G4", "A4", null, "F4", "G4",
  "A4", "A4", "D5", "C5", "Bb4", "A4", "G4", "F4",
  "E4", "G4", "Bb4", "A4", "G4", "F4", "E4", null,
];
const BOSS_BASS = [
  "D2", "D2", "D3", "D2", "Bb2", "Bb2", "Bb3", "Bb2",
  "C3", "C3", "C4", "C3", "A2", "A2", "A3", "A2",
  "D2", "D2", "D3", "D2", "G2", "G2", "G3", "G2",
  "A2", "A2", "A3", "A2", "A2", "A2", "G2", "F2",
];

let bgmTimer = null;
let bgmStep = 0;
let bgmPlaying = false;
let bgmMode = "normal"; // "normal" | "boss"
let extAudioNormal = null;
let extAudioBoss = null;
let extModeActive = false;

function playTone(freq, dur, vol, type, c) {
  if (!freq || !c || muted) return;
  const now = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(vol, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function playDrum(isKick, c) {
  if (!c || muted) return;
  const now = c.currentTime;
  if (isKick) {
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.11);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } else {
    const len = Math.floor(c.sampleRate * 0.04);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.028, now);
    src.buffer = buf;
    src.connect(gain);
    gain.connect(c.destination);
    src.start(now);
  }
}

function tickBgm() {
  if (!bgmPlaying || muted || extModeActive) return;
  const c = ensureCtx();
  if (!c) return;
  const isBoss = bgmMode === "boss";
  const leadArr = isBoss ? BOSS_LEAD : NORMAL_LEAD;
  const bassArr = isBoss ? BOSS_BASS : NORMAL_BASS;
  const idx = bgmStep % leadArr.length;
  const stepMs = isBoss ? 145 : 195;

  const leadNote = leadArr[idx];
  const bassNote = bassArr[idx];
  if (leadNote) playTone(NOTE_FREQ[leadNote], (stepMs / 1000) * 0.9, isBoss ? 0.048 : 0.036, isBoss ? "sawtooth" : "triangle", c);
  if (bassNote) playTone(NOTE_FREQ[bassNote], (stepMs / 1000) * 0.78, isBoss ? 0.055 : 0.042, "square", c);
  if (idx % 4 === 0) playDrum(true, c);
  else if (isBoss ? idx % 2 === 1 : idx % 4 === 2) playDrum(false, c);

  bgmStep++;
  bgmTimer = setTimeout(tickBgm, stepMs);
}

export const bgm = {
  probeExternal(baseUrl = "./") {
    extAudioNormal = new Audio(`${baseUrl}audio/bgm-normal.mp3`);
    extAudioNormal.loop = true;
    extAudioNormal.volume = 0.42;
    extAudioNormal.preload = "auto";
    extAudioNormal.onerror = () => {
      extModeActive = false;
      if (bgmPlaying && !muted) tickBgm();
    };
    extAudioBoss = new Audio(`${baseUrl}audio/bgm-boss.mp3`);
    extAudioBoss.loop = true;
    extAudioBoss.volume = 0.48;
    extAudioBoss.preload = "auto";
    extModeActive = true;
  },
  start(mode = "normal") {
    bgmMode = mode;
    if (bgmPlaying) {
      this.setIntensity(mode);
      return;
    }
    bgmPlaying = true;
    if (extModeActive && extAudioNormal && !muted) {
      extAudioNormal.play().catch(() => {});
      return;
    }
    if (bgmTimer) clearTimeout(bgmTimer);
    tickBgm();
  },
  setIntensity(mode) {
    if (bgmMode === mode) return;
    bgmMode = mode;
    if (extModeActive && !muted) {
      if (mode === "boss" && extAudioBoss) {
        extAudioNormal?.pause();
        extAudioBoss.currentTime = 0;
        extAudioBoss.play().catch(() => {});
      } else if (extAudioNormal) {
        extAudioBoss?.pause();
        extAudioNormal.play().catch(() => {});
      }
    }
  },
  stop() {
    bgmPlaying = false;
    if (bgmTimer) {
      clearTimeout(bgmTimer);
      bgmTimer = null;
    }
    extAudioNormal?.pause();
    extAudioBoss?.pause();
  },
  syncMute() {
    if (muted) {
      if (bgmTimer) {
        clearTimeout(bgmTimer);
        bgmTimer = null;
      }
      extAudioNormal?.pause();
      extAudioBoss?.pause();
    } else if (bgmPlaying) {
      if (extModeActive) {
        const cur = bgmMode === "boss" && extAudioBoss ? extAudioBoss : extAudioNormal;
        cur?.play().catch(() => {});
      } else {
        tickBgm();
      }
    }
  },
};
