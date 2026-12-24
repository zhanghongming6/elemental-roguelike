import { createFrame, clearFrame, createFx, composite, painterFor, hex } from "pixelfx";
import {
  initCritterBank,
  loadDcssAtlas,
  loadNbAtlas,
  hasNbSprite,
  drawNbHero,
  drawNbEnemy,
  loadHeroAnimSheets,
  hasHeroAnimSheet,
  drawAnimatedHero,
  drawWorldEvent,
  drawDeathGhost,
  renderFloor,
  initAnimationPack,
  hasAnimatedEnemy,
  drawBiomeProps,
  spawnSpriteFx,
  drawSpriteFx,
  drawHero,
  drawEnemy,
  drawEnemyBullet,
  drawTelegraph,
  drawPickup,
  drawCrosshair,
  drawVoidPortal,
  drawBreakableCrystal,
  renderHeroPortraitDataUrl,
} from "./sprites.js";
import { FX_MODS, SPELL_DEFS, EVOLUTION_DEFS, PASSIVE_UPGRADES } from "./spells.js";
import {
  HERO_CLASSES,
  TALENT_DEFS,
  getHeroClass,
  loadMeta,
  saveMeta,
  getTalentCost,
  buyTalent,
  resetAllTalents,
  computeTalentBonuses,
} from "./meta.js";
import {
  ALL_FX_LIST,
  CATEGORY_INFO,
  FX_BY_ID,
  WEATHER_FX_LIST,
  TRANSITION_FX_LIST,
  loadFxMod,
  getCachedFxMod,
  pickRandomCombatFx,
} from "./catalog.js";
import { sfx, bgm, setMuted, isMuted } from "./audio.js";
import {
  PERF_PRESETS,
  SHAKE_PRESETS,
  loadSettings,
  saveSettings,
  SpatialHash,
  GameFeelController,
  ModalFocusManager,
} from "./systems.js";
import {
  CHAPTER_DEFS,
  DIFFICULTY_DEFS,
  RELIC_DEFS,
  ULTIMATE_DEFS,
  getDailyChallengeConfig,
} from "./content.js";
import { cloud } from "./cloud.js";
import { createHubController, openMerchantShop, openShrineModal } from "./hub.js";

// ---- Dynamic Responsive Resolution & Configurable Thermal-Friendly Performance ----
const IS_MOBILE = "ontouchstart" in window || navigator.maxTouchPoints > 0 || (window.innerWidth || 960) <= 960;
const settings = loadSettings(IS_MOBILE);
let LOW_W = 384;
let LOW_H = 216;
const SCALE = 2;
let MAX_FX = PERF_PRESETS[settings.perfTier].maxFx;
let MAX_ENEMIES = PERF_PRESETS[settings.perfTier].maxEnemies;
let TARGET_FRAME_MS = 1000 / PERF_PRESETS[settings.perfTier].fps;
let WEATHER_SKIP_INTERVAL = PERF_PRESETS[settings.perfTier].weatherSkip;
let thermalThrottle = false;
let avgFrameMs = TARGET_FRAME_MS;
let killDepth = 0; // Guard against recursive chain-explosion freeze!

const enemyGrid = new SpatialHash(48);
const _gridBuf = [];
const feel = new GameFeelController();
const modalNav = new ModalFocusManager([
  "cloud-overlay",
  "shop-overlay",
  "shrine-overlay",
  "talent-overlay",
  "grimoire-overlay",
  "levelup-overlay",
  "victory-overlay",
  "pause-overlay",
  "gameover-overlay",
  "start-overlay",
]);
const _textPool = [];
let spellCdBars = [];
const hudCache = {};
let prevDashOnCd = false;
let prevWildOnCd = false;

// Only subtle, non-obscuring ambient weather effects auto-cycle (no opaque sky/aurora/fog!)
const SAFE_WEATHER_IDS = [
  "weather/fireflies",
  "weather/cherry-blossoms",
  "weather/snow",
  "weather/rain",
  "weather/falling-leaves",
  "weather/shooting-stars",
];
let weatherMode = 1; // 0: off, 1: soft (alpha 0.35), 2: full (alpha 0.65)
let weatherFrameSkip = 0;
let hudTimer = 0;
let lastSparkTime = 0;
let lastPoofTime = 0;
let lastCollectTime = 0;

initCritterBank();
loadDcssAtlas(import.meta.env.BASE_URL);
loadNbAtlas(import.meta.env.BASE_URL);
loadHeroAnimSheets(import.meta.env.BASE_URL);
initAnimationPack(import.meta.env.BASE_URL, IS_MOBILE);
bgm.probeExternal(import.meta.env.BASE_URL);

// ---- Canvas setup (dynamically fits full screen on both portrait mobile & widescreen PC!) ----
const displayCanvas = document.getElementById("game-canvas");
const dctx = displayCanvas.getContext("2d");
const lowCanvas = document.createElement("canvas");
const lctx = lowCanvas.getContext("2d");
let imgData;
let frame;
let bgBuf;

function resizeViewport() {
  const vw = Math.max(320, window.innerWidth || 960);
  const vh = Math.max(320, window.innerHeight || 540);
  const aspect = vw / vh;
  let newW, newH;
  if (aspect >= 1) {
    newW = 384;
    newH = Math.max(180, Math.min(300, Math.round(newW / aspect)));
  } else {
    newW = 224;
    newH = Math.max(300, Math.min(460, Math.round(newW / aspect)));
  }
  if (frame && newW === LOW_W && newH === LOW_H) return;
  LOW_W = newW;
  LOW_H = newH;
  displayCanvas.width = LOW_W * SCALE;
  displayCanvas.height = LOW_H * SCALE;
  dctx.imageSmoothingEnabled = false;
  lowCanvas.width = LOW_W;
  lowCanvas.height = LOW_H;
  imgData = lctx.createImageData(LOW_W, LOW_H);
  frame = createFrame(LOW_W, LOW_H, 0, 0);
  bgBuf = new Uint32Array(LOW_W * LOW_H);
}
resizeViewport();
window.addEventListener("resize", resizeViewport);
window.addEventListener("orientationchange", () => setTimeout(resizeViewport, 120));

// Dedicated 320x180 full-screen compositor for pixelfx weather & transitions
// (scales exact 3x -> 960x540 so weather covers 100% edge-to-edge of the screen!)
const SCREEN_W = 320;
const SCREEN_H = 180;
const screenCanvas = document.createElement("canvas");
screenCanvas.width = SCREEN_W;
screenCanvas.height = SCREEN_H;
const sctx = screenCanvas.getContext("2d");
const screenImgData = sctx.createImageData(SCREEN_W, SCREEN_H);
const screenFrame = createFrame(SCREEN_W, SCREEN_H, 0, 0);

// ---- DOM elements ----
const hudEl = document.getElementById("hud");
const lowHpVignette = document.getElementById("low-hp-vignette");
const hudPortrait = document.getElementById("hud-portrait");
const hpText = document.getElementById("hp-text");
const hpTrail = document.getElementById("hp-trail");
const hpFill = document.getElementById("hp-fill");
const shieldFill = document.getElementById("shield-fill");
const lvText = document.getElementById("lv-text");
const xpText = document.getElementById("xp-text");
const xpFill = document.getElementById("xp-fill");
const timerText = document.getElementById("timer-text");
const waveText = document.getElementById("wave-text");
const killText = document.getElementById("kill-text");
const reactText = document.getElementById("react-text");
const stardustRunText = document.getElementById("stardust-run-text");
const goldText = document.getElementById("gold-text");
const bossCountdown = document.getElementById("boss-countdown");
const spellBar = document.getElementById("spell-bar");
const dashStatus = document.getElementById("dash-status");
const wildStatus = document.getElementById("wild-status");
const ultStatus = document.getElementById("ult-status");
const btnAim = document.getElementById("btn-aim");
const btnWeather = document.getElementById("btn-weather");
const gamepadBadge = document.getElementById("gamepad-badge");

const bossBar = document.getElementById("boss-bar");
const bossNameEl = document.getElementById("boss-name");
const bossHpText = document.getElementById("boss-hp-text");
const bossFill = document.getElementById("boss-fill");

const portalBar = document.getElementById("portal-bar");
const portalTimerText = document.getElementById("portal-timer-text");
const portalFill = document.getElementById("portal-fill");
const comboPill = document.getElementById("combo-pill");
const comboCountEl = document.getElementById("combo-count");

const touchControls = document.getElementById("touch-controls");
const joyArea = document.getElementById("joy-area");
const joyZone = document.getElementById("joy-zone");
const joyKnob = document.getElementById("joy-knob");
const tbtnFire = document.getElementById("tbtn-fire");
const tbtnDash = document.getElementById("tbtn-dash");
const tbtnWild = document.getElementById("tbtn-wild");
const tbtnUlt = document.getElementById("tbtn-ult");
const tbtnDashCd = document.getElementById("tbtn-dash-cd");
const tbtnWildCd = document.getElementById("tbtn-wild-cd");
const tbtnUltCd = document.getElementById("tbtn-ult-cd");

const startOverlay = document.getElementById("start-overlay");
const starterGrid = document.getElementById("starter-grid");
const metaStardustVal = document.getElementById("meta-stardust-val");
const metaRecords = document.getElementById("meta-records");
const btnOpenTalents = document.getElementById("btn-open-talents");
const talentOverlay = document.getElementById("talent-overlay");
const talentStardustVal = document.getElementById("talent-stardust-val");
const talentGrid = document.getElementById("talent-grid");
const btnResetTalents = document.getElementById("btn-reset-talents");
const btnCloseTalents = document.getElementById("btn-close-talents");

const grimoireOverlay = document.getElementById("grimoire-overlay");
const grimoireTitle = document.getElementById("grimoire-title");
const grimoireSearch = document.getElementById("grimoire-search");
const grimoireCats = document.getElementById("grimoire-cats");
const grimoireList = document.getElementById("grimoire-list");
const levelupOverlay = document.getElementById("levelup-overlay");
const levelupBadge = document.getElementById("levelup-badge");
const levelupTitle = document.getElementById("levelup-title");
const upgradeGrid = document.getElementById("upgrade-grid");
const btnReroll = document.getElementById("btn-reroll");
const victoryOverlay = document.getElementById("victory-overlay");
const victoryStats = document.getElementById("victory-stats");
const btnVictoryExtract = document.getElementById("btn-victory-extract");
const btnVictoryEndless = document.getElementById("btn-victory-endless");
const pauseOverlay = document.getElementById("pause-overlay");
const gameoverOverlay = document.getElementById("gameover-overlay");
const gameoverStats = document.getElementById("gameover-stats");

let metaSave = loadMeta();
const HERO_PORTRAIT_FALLBACKS = new Map();
function getPortraitFallback(heroClass) {
  if (!HERO_PORTRAIT_FALLBACKS.has(heroClass.id)) {
    HERO_PORTRAIT_FALLBACKS.set(heroClass.id, renderHeroPortraitDataUrl(heroClass));
  }
  return HERO_PORTRAIT_FALLBACKS.get(heroClass.id);
}
function bindHeroPortraitImg(imgEl, heroClass) {
  const fallback = getPortraitFallback(heroClass);
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = fallback;
  };
  imgEl.src = `${import.meta.env.BASE_URL}${heroClass.portrait}`;
}

// ---- Input: Keyboard + Mouse + Gamepad + Touch ----
const keys = new Set();
const mouse = { screenX: LOW_W / 2, screenY: LOW_H / 2, down: false, active: false };
const touch = { active: false, joyId: null, dx: 0, dy: 0, fire: false };
const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
let manualAim = !isTouchDevice;
const prevPadBtns = {};

function syncAimBtn() {
  const txt = manualAim ? "🎯 手动瞄准" : "🤖 自动锁敌";
  btnAim.textContent = txt;
  const pAim = document.getElementById("btn-aim-pause");
  if (pAim) pAim.textContent = txt;
}
syncAimBtn();

window.addEventListener("keydown", (e) => {
  if (state.mode !== "playing") {
    const handled = modalNav.handleKeyDown(e, (topId) => {
      if (topId === "pause-overlay") togglePause();
      else if (topId === "grimoire-overlay") closeGrimoire();
      else if (topId === "talent-overlay") talentOverlay.classList.add("hidden");
      else if (topId === "cloud-overlay") document.getElementById("cloud-overlay")?.classList.add("hidden");
      else if (topId === "shop-overlay") document.getElementById("btn-close-shop")?.click();
      else if (topId === "shrine-overlay") document.getElementById("btn-close-shrine")?.click();
    });
    if (handled) return;
  }
  if (document.activeElement === grimoireSearch) return;
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(k)) {
    e.preventDefault();
  }
  keys.add(k);
  if ((k === "p" || k === "escape") && (state.mode === "playing" || state.mode === "paused")) {
    togglePause();
  }
  if ((k === " " || k === "shift") && state.mode === "playing") tryDash();
  if (k === "q" && state.mode === "playing") tryCastWildFx();
  if (k === "r" && state.mode === "playing") tryCastUltimate();
  if (k === "g" && (state.mode === "playing" || state.mode === "paused")) openGrimoire();
  if (k === "tab" && state.mode === "playing") toggleAimMode();
});
window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));

displayCanvas.addEventListener("mousemove", (e) => {
  const rect = displayCanvas.getBoundingClientRect();
  mouse.screenX = ((e.clientX - rect.left) / rect.width) * LOW_W;
  mouse.screenY = ((e.clientY - rect.top) / rect.height) * LOW_H;
  mouse.active = true;
});
displayCanvas.addEventListener("mousedown", (e) => {
  if (e.button === 0) mouse.down = true;
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) mouse.down = false;
});

// ---- Floating Left-Half Virtual Joystick & Touch Buttons (Mobile / Tablet) ----
function setupTouchControls() {
  let originX = 0;
  let originY = 0;

  const updateJoy = (clientX, clientY) => {
    const maxR = 40;
    let dx = clientX - originX;
    let dy = clientY - originY;
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    const norm = Math.min(1, d / maxR);
    // Small radial deadzone for crisp zeroing
    if (norm < 0.1) {
      touch.dx = 0;
      touch.dy = 0;
    } else {
      touch.dx = dx / maxR;
      touch.dy = dy / maxR;
    }
  };

  const targetEl = joyArea || joyZone;
  targetEl.addEventListener("touchstart", (e) => {
    if (touch.joyId !== null) return;
    e.preventDefault();
    const t = e.changedTouches[0];
    touch.joyId = t.identifier;
    touch.active = true;
    const areaRect = targetEl.getBoundingClientRect();
    const half = 56;
    const relX = Math.max(half, Math.min(areaRect.width - half, t.clientX - areaRect.left));
    const relY = Math.max(half, Math.min(areaRect.height - half, t.clientY - areaRect.top));
    joyZone.style.left = `${relX - half}px`;
    joyZone.style.top = `${relY - half}px`;
    joyZone.style.bottom = "auto";
    originX = areaRect.left + relX;
    originY = areaRect.top + relY;
    joyZone.classList.add("active");
    updateJoy(t.clientX, t.clientY);
  }, { passive: false });

  targetEl.addEventListener("touchmove", (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === touch.joyId) updateJoy(t.clientX, t.clientY);
    }
  }, { passive: false });

  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === touch.joyId) {
        touch.joyId = null;
        touch.dx = 0;
        touch.dy = 0;
        joyZone.classList.remove("active");
        joyZone.style.left = "";
        joyZone.style.top = "";
        joyZone.style.bottom = "";
        joyKnob.style.transform = "translate(0px, 0px)";
      }
    }
  };
  targetEl.addEventListener("touchend", endJoy);
  targetEl.addEventListener("touchcancel", endJoy);

  tbtnFire.addEventListener("touchstart", (e) => { e.preventDefault(); touch.fire = true; }, { passive: false });
  tbtnFire.addEventListener("touchend", (e) => { e.preventDefault(); touch.fire = false; }, { passive: false });
  tbtnFire.addEventListener("touchcancel", () => { touch.fire = false; });

  tbtnDash.addEventListener("touchstart", (e) => { e.preventDefault(); tryDash(); }, { passive: false });
  tbtnWild.addEventListener("touchstart", (e) => { e.preventDefault(); tryCastWildFx(); }, { passive: false });
  tbtnUlt?.addEventListener("touchstart", (e) => { e.preventDefault(); tryCastUltimate(); }, { passive: false });
}
setupTouchControls();

function toggleAimMode() {
  manualAim = !manualAim;
  syncAimBtn();
}

function pollGamepad(dt = 0.016) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let pad = null;
  for (const g of pads) {
    if (g && g.connected) {
      pad = g;
      break;
    }
  }
  gamepadBadge.classList.toggle("hidden", !pad);
  if (!pad) return null;

  const dead = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  const lx = dead(pad.axes[0] || 0) || (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
  const ly = dead(pad.axes[1] || 0) || (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);
  const rx = dead(pad.axes[2] || 0);
  const ry = dead(pad.axes[3] || 0);

  const justPressed = (idx) => {
    const now = !!pad.buttons[idx]?.pressed;
    const was = !!prevPadBtns[idx];
    prevPadBtns[idx] = now;
    return now && !was;
  };

  if (justPressed(9) && (state.mode === "playing" || state.mode === "paused")) togglePause();
  if (state.mode !== "playing") {
    modalNav.pollGamepadNav({ lx, ly }, dt, justPressed, (topId) => {
      if (topId === "pause-overlay") togglePause();
      else if (topId === "grimoire-overlay") closeGrimoire();
      else if (topId === "talent-overlay") talentOverlay.classList.add("hidden");
    });
    return null;
  }

  if (justPressed(3)) toggleAimMode();
  if (justPressed(0) || justPressed(5)) tryDash();
  if (justPressed(1)) tryCastWildFx();
  if (justPressed(4)) tryCastUltimate();

  const fire = !!pad.buttons[7]?.pressed || !!pad.buttons[2]?.pressed;
  return { lx, ly, rx, ry, fire };
}

// ---- Boss Roster (9 Full 40-Frame Animated Epic Bosses!) ----
const BOSS_ROSTER = [
  { id: "frostWraith", name: "💀 远古巫妖王 · 幽冥君主", spriteKey: "nb_lich_king", hpBase: 820, speed: 35, radius: 22, attackCd: 2.9 },
  { id: "infernoSkull", name: "🩸 血冠圣殿泰坦 · 远古守卫", spriteKey: "cathedral_titan", hpBase: 1050, speed: 34, radius: 25, attackCd: 2.7 },
  { id: "frostWraith", name: "❄️ 极寒冰脊龙皇 · 永冬霸主", spriteKey: "glacier_wyrm", hpBase: 1260, speed: 36, radius: 25, attackCd: 2.5 },
  { id: "infernoSkull", name: "🐉 黄金炎龙皇 · 炽焰古龙", spriteKey: "nb_gold_dragon", hpBase: 1480, speed: 35, radius: 25, attackCd: 2.5 },
  { id: "abyssEye", name: "🌌 深渊触手王 · 虚空古神", spriteKey: "nb_abyss_horror", hpBase: 1740, speed: 36, radius: 25, attackCd: 2.4 },
  { id: "infernoSkull", name: "⚡ 雷霆魔像巨兽 · 等离子泰坦", spriteKey: "nb_thunder_golem", hpBase: 2020, speed: 37, radius: 24, attackCd: 2.4 },
  { id: "infernoSkull", name: "🔥 烈焰颅王 · 炎狱领主", spriteKey: "bossSkull", hpBase: 2380, speed: 39, radius: 22, attackCd: 2.3 },
  { id: "abyssEye", name: "👁️ 深渊魔眼 · 虚空凝视者", spriteKey: "bossEye", hpBase: 2680, speed: 36, radius: 24, attackCd: 2.2 },
  { id: "abyssEye", name: "☀️ 蚀日六翼魔神 · 终焉圣裁", spriteKey: "eclipse_seraph", hpBase: 3050, speed: 38, radius: 26, attackCd: 2.1 },
];

// ---- Game State ----
let state = {
  mode: "start",
  time: 0,
  wave: 1,
  lastWeatherWave: 0,
  kills: 0,
  reactions: 0,
  bossesKilled: 0,
  spawnTimer: 0,
  nextBossTime: 45,
  bossIndex: 0,
  activeBoss: null,
  weatherFx: null,
  transitionFx: null,
  shake: 0,
  camX: -LOW_W / 2,
  camY: -LOW_H / 2,
  player: null,
  enemies: [],
  enemyBullets: [],
  telegraphs: [],
  hazards: [],
  projectiles: [],
  pickups: [],
  fxList: [],
  texts: [],
};

function resetState(runCfg) {
  const cfg = typeof runCfg === "string"
    ? { heroId: runCfg, mode: "chapter", chapterId: "ch1_shadow", difficulty: "normal" }
    : (runCfg || { heroId: "storm", mode: "chapter", chapterId: "ch1_shadow", difficulty: "normal" });
  feel.reset();
  for (const k in hudCache) delete hudCache[k];
  prevDashOnCd = false;
  prevWildOnCd = false;
  if (lowHpVignette) lowHpVignette.classList.add("hidden");
  const heroClass = getHeroClass(cfg.heroId);
  const daily = cfg.mode === "daily" ? getDailyChallengeConfig() : null;
  const chapter = daily ? daily.chapter : (CHAPTER_DEFS.find((c) => c.id === cfg.chapterId) || CHAPTER_DEFS[0]);
  const diff = DIFFICULTY_DEFS.find((d) => d.id === cfg.difficulty) || DIFFICULTY_DEFS[0];
  const tb = computeTalentBonuses(metaSave);
  const hb = heroClass.bonuses;
  const maxHp = Math.round((120 + tb.maxHp + hb.maxHp) * (daily?.rule?.hpScale || 1));

  state = {
    mode: "playing",
    runMode: cfg.mode || "chapter",
    chapter,
    difficulty: diff,
    daily,
    time: 0,
    wave: 1,
    lastWeatherWave: 0,
    kills: 0,
    reactions: 0,
    bossesKilled: 0,
    portalsCleared: 0,
    stardustRun: 0,
    gold: 0,
    goldEarned: 0,
    victoryOffered: false,
    endlessMode: cfg.mode === "endless",
    lastLevelupChest: false,
    spawnTimer: 0.4,
    nextBossTime: cfg.mode === "bossrush" ? 16 : 45,
    nextPortalTime: 34,
    nextCrystalTime: 16,
    nextEventTime: daily?.rule?.id === "gold" ? 18 : 26,
    nextBiomeEventTime: 12,
    nextCheckpointTime: 22,
    blizzardTimer: 0,
    combo: 0,
    comboTimer: 0,
    frenzyTimer: 0,
    hitstop: 0,
    bossIndex: 0,
    activeBoss: null,
    activePortal: null,
    worldEvents: [],
    deathGhosts: [],
    weatherFx: null,
    transitionFx: null,
    shake: 0,
    camX: -LOW_W / 2,
    camY: -LOW_H / 2,
    player: {
      classId: heroClass.id,
      heroClass,
      heroPalette: heroClass.palette,
      x: 0,
      y: 0,
      flip: false,
      moving: false,
      aimAngle: 0,
      aimWorldX: 60,
      aimWorldY: 0,
      castAnim: 0,
      hurtAnim: 0,
      dashAnim: 0,
      ultAnim: 0,
      ultCharge: 25,
      ultRate: 1,
      hp: maxHp,
      maxHp,
      shield: 0,
      maxShield: 80,
      xp: 0,
      xpNeed: 10,
      level: 1,
      speed: Math.round(84 * (1 + tb.speedMult + hb.speedMult)),
      pickupRadius: Math.round(44 * (1 + tb.pickupMult + hb.pickupMult)),
      dmgMult: 1 + tb.dmgMult + hb.dmgMult + (daily?.rule?.dmgBonus || 0),
      cdMult: tb.cdMult * (daily?.rule?.cdMult || 1),
      areaMult: 1 + hb.areaMult,
      critChance: 0.08 + tb.critChance + hb.critChance + (daily?.rule?.critBonus || 0),
      critBonus: 0,
      goldMult: daily?.rule?.goldMult || 1,
      stardustBonus: 0,
      waveShield: 0,
      vampKills: 0,
      vampCounter: 0,
      relics: [...(metaSave.equippedRelics || [])],
      rerollsLeft: tb.rerolls,
      revivesLeft: tb.revives,
      castCount: 0,
      invuln: 0,
      dashCd: 0,
      dashMaxCd: 2.2,
      wildCd: 0,
      wildMaxCd: 2.2,
      primaryCd: 0,
      spells: [{ id: heroClass.starterSpell, lv: 1, cd: 0.3 }],
      customSpells: [],
      evolutions: [],
    },
    enemies: [],
    enemyBullets: [],
    telegraphs: [],
    hazards: [],
    projectiles: [],
    pickups: [],
    fxList: [],
    texts: [],
  };

  bindHeroPortraitImg(hudPortrait, heroClass);
  for (const rId of state.player.relics) {
    const rDef = RELIC_DEFS.find((r) => r.id === rId);
    if (rDef) rDef.apply(state.player);
  }
  spawnFx(FX_MODS.blinkIn, { x: 0, y: 0 }, false);
  addFloatText(0, -36, `${chapter.icon} ${chapter.name}`, chapter.color, true);
  triggerRandomTransition();
  switchWaveWeather(1);
  bgm.start("normal");

  hudEl.classList.remove("hidden");
  if (isTouchDevice) touchControls.classList.remove("hidden");
  bossBar.classList.add("hidden");
  portalBar.classList.add("hidden");
  startOverlay.classList.add("hidden");
  talentOverlay.classList.add("hidden");
  grimoireOverlay.classList.add("hidden");
  levelupOverlay.classList.add("hidden");
  victoryOverlay.classList.add("hidden");
  pauseOverlay.classList.add("hidden");
  gameoverOverlay.classList.add("hidden");
  document.getElementById("cloud-overlay")?.classList.add("hidden");
  document.getElementById("shop-overlay")?.classList.add("hidden");
  document.getElementById("shrine-overlay")?.classList.add("hidden");
  rebuildSpellBar();
  updateHud();
  modalNav.sync(true);
}

function buildCheckpoint() {
  if (!state.player || state.mode === "start" || state.mode === "gameover") return null;
  const p = state.player;
  return {
    heroId: p.classId,
    runMode: state.runMode,
    chapterId: state.chapter?.id || "ch1_shadow",
    difficulty: state.difficulty?.id || "normal",
    time: Math.floor(state.time),
    wave: state.wave,
    kills: state.kills,
    reactions: state.reactions,
    bossesKilled: state.bossesKilled,
    portalsCleared: state.portalsCleared,
    stardustRun: state.stardustRun,
    gold: state.gold || 0,
    goldEarned: state.goldEarned || 0,
    hp: Math.ceil(p.hp),
    maxHp: p.maxHp,
    shield: Math.ceil(p.shield),
    level: p.level,
    xp: p.xp,
    xpNeed: p.xpNeed,
    ultCharge: Math.floor(p.ultCharge || 0),
    spells: p.spells.map((s) => ({ id: s.id, lv: s.lv })),
    relics: [...(p.relics || [])],
    savedAt: Date.now(),
  };
}

function saveRunCheckpoint() {
  const cp = buildCheckpoint();
  if (!cp) return;
  try {
    localStorage.setItem("elemental_roguelike_cp_v1", JSON.stringify(cp));
  } catch {}
  cloud.schedulePush(metaSave, cp);
}

function clearRunCheckpoint() {
  try {
    localStorage.removeItem("elemental_roguelike_cp_v1");
  } catch {}
  hub?.setCheckpoint(null);
}

function resumeFromCheckpoint(cp) {
  resetState({ heroId: cp.heroId, mode: cp.runMode || "chapter", chapterId: cp.chapterId, difficulty: cp.difficulty });
  state.time = cp.time || 0;
  state.wave = cp.wave || 1;
  state.kills = cp.kills || 0;
  state.reactions = cp.reactions || 0;
  state.bossesKilled = cp.bossesKilled || 0;
  state.portalsCleared = cp.portalsCleared || 0;
  state.stardustRun = cp.stardustRun || 0;
  state.gold = cp.gold || 0;
  state.goldEarned = cp.goldEarned || 0;
  state.nextBossTime = state.time + 32;
  const p = state.player;
  p.maxHp = Math.max(p.maxHp, cp.maxHp || p.maxHp);
  p.hp = Math.max(20, Math.min(p.maxHp, cp.hp || p.maxHp));
  p.shield = cp.shield || 0;
  p.level = cp.level || 1;
  p.xp = cp.xp || 0;
  p.xpNeed = cp.xpNeed || 10;
  p.ultCharge = cp.ultCharge || 0;
  if (Array.isArray(cp.spells) && cp.spells.length > 0) {
    p.spells = cp.spells.map((s) => ({ id: s.id, lv: s.lv || 1, cd: 0.3 }));
  }
  rebuildSpellBar();
  updateHud();
  addFloatText(0, -34, "☁️ 已恢复上次中断的战局！", "#7ce6ff", true);
}

// ---- 6 Class Charged Ultimates (Key R / Touch 🌟 / Gamepad LB) ----
function tryCastUltimate() {
  const p = state.player;
  if (!p || (p.ultCharge || 0) < 100 || state.mode !== "playing") return;
  p.ultCharge = 0;
  p.ultAnim = 0.85;
  p.invuln = Math.max(p.invuln, 1.1);
  const def = ULTIMATE_DEFS[p.classId] || ULTIMATE_DEFS.pyro;
  feel.feedback("large", settings);
  sfx.levelUp();
  addFloatText(p.x, p.y - 36, `${def.icon} 奥义·${def.name}！`, def.color, true);

  const targets = state.enemies.filter((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 260);
  if (p.classId === "pyro") {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 76;
      const ty = p.y + Math.sin(ang) * 76;
      spawnFx(FX_MODS.meteor, { x: tx, y: ty }, false);
      aoeSplash(tx, ty, 72 * p.areaMult, Math.round(92 * p.dmgMult), "#ff8a4c");
    }
    for (const e of targets) e.burn = Math.max(e.burn, 5.5);
  } else if (p.classId === "frost") {
    spawnFx(FX_MODS.frostNova, { x: p.x, y: p.y }, false);
    spawnFx(FX_MODS.blizzardVortex, { x: p.x, y: p.y }, false);
    for (const e of targets) {
      e.freeze = Math.max(e.freeze, 4.5);
      dealDamage(e, Math.round(78 * p.dmgMult), "ice");
    }
  } else if (p.classId === "storm") {
    state.frenzyTimer = Math.max(state.frenzyTimer, 5.5);
    spawnFx(FX_MODS.thunderclap, { x: p.x, y: p.y }, false);
    const strikes = targets.slice(0, 12);
    for (const e of strikes) {
      spawnFx(FX_MODS.lightningStrike, { x: e.x, y: e.y }, false);
      dealDamage(e, Math.round(105 * p.dmgMult), "lightning");
    }
  } else if (p.classId === "arcane") {
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const bx = p.x + Math.cos(ang) * 72;
      const by = p.y + Math.sin(ang) * 72;
      const fx = spawnFx(FX_MODS.blackHole, { x: bx, y: by }, false);
      state.hazards.push({ kind: "blackHole", x: bx, y: by, vx: 0, vy: 0, radius: 66 * p.areaMult, dmg: Math.round(52 * p.dmgMult), element: "shadow", lv: 4, life: 3.4, tick: 0.1, tickInterval: 0.28, fx });
    }
  } else if (p.classId === "holy") {
    healPlayer(p.maxHp);
    p.shield = Math.min(p.maxHp, p.shield + 80);
    spawnFx(FX_MODS.sunburst, { x: p.x, y: p.y }, false);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 74;
      const ty = p.y + Math.sin(ang) * 74;
      spawnFx(FX_MODS.holyPillar, { x: tx, y: ty }, false);
      aoeSplash(tx, ty, 64 * p.areaMult, Math.round(88 * p.dmgMult), "#ffe885");
    }
  } else if (p.classId === "lunar") {
    healPlayer(45);
    spawnFx(FX_MODS.eclipse, { x: p.x, y: p.y }, false);
    for (const e of targets) {
      e.freeze = Math.max(e.freeze, 3.8);
      dealDamage(e, Math.round(82 * p.dmgMult), "shadow");
    }
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 76;
      const ty = p.y + Math.sin(ang) * 76;
      spawnFx(FX_MODS.hexSigil, { x: tx, y: ty }, false);
      aoeSplash(tx, ty, 66 * p.areaMult, Math.round(92 * p.dmgMult), "#c4b5fd");
    }
  } else if (p.classId === "ironmonk") {
    p.shield = Math.min(p.maxHp, p.shield + 95);
    spawnFx(FX_MODS.groundPound, { x: p.x, y: p.y }, false);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 70;
      const ty = p.y + Math.sin(ang) * 70;
      spawnFx(FX_MODS.earthStomp, { x: tx, y: ty }, false);
      aoeSplash(tx, ty, 74 * p.areaMult, Math.round(108 * p.dmgMult), "#fbbf24");
    }
    for (const e of targets) {
      const ka = Math.atan2(e.y - p.y, e.x - p.x);
      e.x += Math.cos(ka) * 42;
      e.y += Math.sin(ka) * 42;
    }
  } else if (p.classId === "alchemist") {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 78;
      const ty = p.y + Math.sin(ang) * 78;
      spawnFx(FX_MODS.grenade, { x: tx, y: ty }, false);
      const pfx = spawnFx(FX_MODS.toxicPuddle, { x: tx, y: ty }, false);
      state.hazards.push({ kind: "tornado", x: tx, y: ty, vx: 0, vy: 0, radius: 52 * p.areaMult, dmg: Math.round(28 * p.dmgMult), element: "nature", life: 3.4, tick: 0.1, tickInterval: 0.38, fx: pfx });
      aoeSplash(tx, ty, 68 * p.areaMult, Math.round(94 * p.dmgMult), "#fb923c");
    }
    for (const e of targets) { e.burn = Math.max(e.burn, 5.0); e.poison = Math.max(e.poison, 5.0); }
  } else if (p.classId === "twinblade") {
    state.frenzyTimer = Math.max(state.frenzyTimer, 4.0);
    for (let i = 0; i < Math.min(14, targets.length); i++) {
      const e = targets[i];
      spawnFx(i % 2 === 0 ? FX_MODS.swordCombo : FX_MODS.dashStrike, { x: e.x, y: e.y, flip: e.x < p.x }, false);
      spawnFx(FX_MODS.critHit, { x: e.x, y: e.y }, true);
      dealDamage(e, Math.round(122 * p.dmgMult), "shadow");
    }
  } else if (p.classId === "ranger") {
    healPlayer(35);
    spawnFx(FX_MODS.leafStorm, { x: p.x, y: p.y }, false);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const fx = spawnFx(FX_MODS.arrow, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({ x: p.x, y: p.y - 8, vx: Math.cos(ang) * 235, vy: Math.sin(ang) * 235, radius: 8, aoe: 22, dmg: Math.round(78 * p.dmgMult), element: "nature", pierce: 5, life: 1.5, fx, hitSet: new Set() });
    }
    for (const e of targets) { e.poison = Math.max(e.poison, 5.0); e.freeze = Math.max(e.freeze, 2.2); }
  } else if (p.classId === "gunsmith") {
    spawnFx(FX_MODS.rocketLauncher, { x: p.x, y: p.y, angle: p.aimAngle }, false);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const tx = p.x + Math.cos(ang) * 84;
      const ty = p.y + Math.sin(ang) * 84;
      spawnFx(FX_MODS.barrelExplosion, { x: tx, y: ty }, false);
      aoeSplash(tx, ty, 68 * p.areaMult, Math.round(106 * p.dmgMult), "#38bdf8");
    }
  } else if (p.classId === "astral") {
    spawnFx(FX_MODS.runeCircle, { x: p.x, y: p.y }, false);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const bx = p.x + Math.cos(ang) * 82;
      const by = p.y + Math.sin(ang) * 82;
      spawnFx(FX_MODS.arcaneBeam, { x: bx, y: by, angle: ang }, false);
      spawnFx(FX_MODS.starFall, { x: bx, y: by }, false);
      aoeSplash(bx, by, 72 * p.areaMult, Math.round(102 * p.dmgMult), "#818cf8");
    }
  } else {
    spawnFx(FX_MODS.sporeBurst, { x: p.x, y: p.y }, false);
    for (const e of targets) {
      e.poison = Math.max(e.poison, 6.0);
      dealDamage(e, Math.round(76 * p.dmgMult), "nature");
    }
    healPlayer(35);
  }
}

// ---- World Events (Merchant / Shrine / Chest Zone) & Chapter Biome Mechanics ----
function spawnWorldEvent() {
  const p = state.player;
  if (!p || state.worldEvents.filter((e) => !e.isBiome).length >= 2) return;
  const ang = Math.random() * Math.PI * 2;
  const dist = 115 + Math.random() * 45;
  const roll = Math.random();
  const kind = roll < 0.36 ? "merchant" : roll < 0.7 ? "shrine" : "chestZone";
  state.worldEvents.push({
    kind,
    isBiome: false,
    x: p.x + Math.cos(ang) * dist,
    y: p.y + Math.sin(ang) * dist,
    radius: kind === "chestZone" ? 36 : 28,
    life: 40,
    progress: 0,
    need: 5,
  });
  const names = { merchant: "⛺ 流浪商人已现身附近！", shrine: "⛩️ 古老元素祭坛已降临！", chestZone: "🎁 封印宝箱出现，站圈解封！" };
  addFloatText(p.x, p.y - 32, names[kind], "#ffe082", true);
}

function spawnBiomeMechanic() {
  const p = state.player;
  if (!p) return;
  const biome = state.runMode === "endless" ? Math.min(7, Math.floor((state.wave - 1) / 2)) : (state.chapter?.biome ?? 0);
  const ang = Math.random() * Math.PI * 2;
  const dist = 70 + Math.random() * 70;
  if (biome === 0) {
    state.worldEvents.push({ kind: "runeCircle", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 42, life: 16 });
  } else if (biome === 1) {
    state.blizzardTimer = 11;
    state.worldEvents.push({ kind: "campfire", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 44, life: 15 });
  } else if (biome === 2) {
    state.worldEvents.push({ kind: "lavaFissure", isBiome: true, x: p.x + Math.cos(ang) * (dist * 0.75), y: p.y + Math.sin(ang) * (dist * 0.75), radius: 40, life: 4.2, phase: "warn", warnTimer: 1.6, tick: 0 });
  } else if (biome === 3) {
    state.worldEvents.push({ kind: "gravityWell", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 56, life: 12 });
  } else if (biome === 4) {
    state.worldEvents.push({ kind: "runeCircle", loopId: "venom_pool", label: "🌿 腐毒沼池 (冷却-35%)", tint: "#7eff78", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 46, life: 15 });
  } else if (biome === 5) {
    state.worldEvents.push({ kind: "runeCircle", loopId: "clockwork_orbit", label: "⚙️ 发条超频阵 (冷却-35%)", tint: "#fbbf24", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 46, life: 15 });
  } else if (biome === 6) {
    state.worldEvents.push({ kind: "lavaFissure", loopId: "storm_beacon", isBiome: true, x: p.x + Math.cos(ang) * (dist * 0.75), y: p.y + Math.sin(ang) * (dist * 0.75), radius: 44, life: 4.4, phase: "warn", warnTimer: 1.5, tick: 0 });
  } else {
    state.worldEvents.push({ kind: "gravityWell", loopId: "anemone_current", label: "🌊 深海漩流 (反应+45%)", tint: "#38d7bc", isBiome: true, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist, radius: 58, life: 13 });
  }
}

// ---- Dynamic 244-FX Weather, Transitions & Universal Spell Caster ----
async function switchWaveWeather(wave) {
  if (weatherMode === 0) {
    state.weatherFx = null;
    return;
  }
  const pickId = SAFE_WEATHER_IDS[(wave - 1) % SAFE_WEATHER_IDS.length];
  const mod = await loadFxMod(pickId);
  if (mod && state.mode !== "start") {
    const [ox, oy] = mod.meta?.origin ?? [SCREEN_W / 2, SCREEN_H - 10];
    state.weatherFx = createFx(mod, { x: ox, y: oy, light: 0.45 });
  }
}

function toggleWeatherMode() {
  weatherMode = (weatherMode + 1) % 3;
  const txt = weatherMode === 0 ? "🌦️ 天气:关" : weatherMode === 1 ? "🌦️ 天气:柔" : "🌦️ 天气:强";
  btnWeather.textContent = txt;
  const pW = document.getElementById("btn-weather-pause");
  if (pW) pW.textContent = txt;
  if (weatherMode === 0) state.weatherFx = null;
  else if (!state.weatherFx && state.mode !== "start") switchWaveWeather(state.wave);
}

async function triggerRandomTransition() {
  if (TRANSITION_FX_LIST.length === 0) return;
  const pick = TRANSITION_FX_LIST[Math.floor(Math.random() * TRANSITION_FX_LIST.length)];
  const mod = await loadFxMod(pick.id);
  if (mod) {
    const [ox, oy] = mod.meta?.origin ?? [SCREEN_W / 2, SCREEN_H / 2];
    state.transitionFx = createFx(mod, { x: ox, y: oy });
  }
}

/**
 * Cast ANY of the 244 pixelfx effects directly into the live game world!
 */
async function castCatalogFx(fxId, lv = 1, announce = false) {
  const entry = FX_BY_ID.get(fxId);
  if (!entry || !state.player) return false;
  const mod = getCachedFxMod(fxId) || (await loadFxMod(fxId));
  if (!mod) return false;

  const p = state.player;
  p.castAnim = 0.22;

  if (entry.mode === "weather") {
    const [ox, oy] = mod.meta?.origin ?? [SCREEN_W / 2, SCREEN_H - 10];
    state.weatherFx = createFx(mod, { x: ox, y: oy, light: 0.75 });
    addFloatText(p.x, p.y - 26, `🌦️ 全屏天气: ${entry.displayName}`, entry.color, true);
    return true;
  }
  if (entry.mode === "transition") {
    const [ox, oy] = mod.meta?.origin ?? [SCREEN_W / 2, SCREEN_H / 2];
    state.transitionFx = createFx(mod, { x: ox, y: oy });
    return true;
  }

  const near = findNearestEnemies(p.x, p.y, 1, 260)[0];
  const ang = manualAim ? p.aimAngle : near ? Math.atan2(near.y - p.y, near.x - p.x) : p.aimAngle;
  const dmg = 28 + lv * 10 + p.level * 2;
  const r = (56 + lv * 8) * p.areaMult;

  if (announce) {
    addFloatText(p.x, p.y - 24, `${entry.icon} ${entry.displayName}`, entry.color, true);
  }

  if (entry.mode === "projectile") {
    const fx = spawnFx(mod, { x: p.x, y: p.y - 8, angle: ang }, false);
    state.projectiles.push({
      x: p.x,
      y: p.y - 8,
      vx: Math.cos(ang) * 185,
      vy: Math.sin(ang) * 185,
      radius: 10,
      aoe: 34 * p.areaMult,
      dmg,
      element: entry.element,
      pierce: 2,
      life: 1.5,
      fx,
      hitSet: new Set(),
    });
    sfx.fireball();
    return true;
  }

  // Targeted AoE / Strike / Melee / Moves / Critter / Status
  const tx = entry.mode === "melee" ? p.x + Math.cos(ang) * 34 : near ? near.x : p.x + Math.cos(ang) * 70;
  const ty = entry.mode === "melee" ? p.y + Math.sin(ang) * 34 : near ? near.y : p.y + Math.sin(ang) * 70;

  spawnFx(mod, { x: tx, y: ty, flip: Math.cos(ang) < 0 }, false);
  state.shake = Math.max(state.shake, 3);
  sfx.arcane();

  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.x - tx, e.y - ty);
    if (d <= r) {
      dealDamage(e, dmg, entry.element, ((e.x - tx) / (d || 1)) * 75, ((e.y - ty) / (d || 1)) * 75);
    }
  }
  return true;
}

function tryCastWildFx(fromBuffer = false) {
  const p = state.player;
  if (!p) return;
  if (p.wildCd > 0 || feel.hitstopRemaining > 0) {
    if (!fromBuffer) feel.bufferAction("wild", 0.15);
    return;
  }
  p.wildCd = p.wildMaxCd * p.cdMult;
  const pick = pickRandomCombatFx();
  if (pick) castCatalogFx(pick.id, p.level, true);
}

// ---- FX Pool Helper ----
function spawnFx(mod, opts, lowPriority = false) {
  if (thermalThrottle && lowPriority && state.fxList.length >= Math.max(6, MAX_FX - 4)) return null;
  if (state.fxList.length >= MAX_FX) {
    const idx = state.fxList.findIndex((f) => f.lowPriority);
    if (idx !== -1) state.fxList.splice(idx, 1);
    else if (lowPriority) return null;
    else state.fxList.shift();
  }
  const inst = createFx(mod, { seed: (Math.random() * 99999) | 0, ...opts });
  const entry = { inst, lowPriority };
  state.fxList.push(entry);
  return entry;
}

function addFloatText(x, y, text, color = "#ffffff", big = false) {
  if (state.texts.length >= 26) {
    if (!big) return;
    _textPool.push(state.texts.shift());
  }
  const obj = _textPool.length > 0 ? _textPool.pop() : {};
  obj.x = x;
  obj.y = y;
  obj.text = text;
  obj.color = color;
  obj.big = big;
  obj.life = big ? 1.1 : 0.6;
  obj.maxLife = obj.life;
  state.texts.push(obj);
}

// ---- Dash / Blink (with 150ms Input Buffering) ----
function tryDash(fromBuffer = false) {
  const p = state.player;
  if (!p) return;
  if (p.dashCd > 0 || feel.hitstopRemaining > 0) {
    if (!fromBuffer) feel.bufferAction("dash", 0.15);
    return;
  }
  let dx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
  let dy = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
  if (Math.hypot(touch.dx, touch.dy) > 0.1) {
    dx = touch.dx;
    dy = touch.dy;
  }
  const ang = dx !== 0 || dy !== 0 ? Math.atan2(dy, dx) : p.aimAngle;

  spawnFx(FX_MODS.blinkOut, { x: p.x, y: p.y }, false);
  p.x += Math.cos(ang) * 74;
  p.y += Math.sin(ang) * 74;
  p.invuln = Math.max(p.invuln, 0.5);
  p.dashAnim = 0.26;
  p.dashCd = p.dashMaxCd * p.cdMult;
  spawnFx(FX_MODS.blinkIn, { x: p.x, y: p.y }, false);
  feel.feedback("small", settings);
  sfx.dash();
}

// ---- Primary Manual Staff Bolt ----
function firePrimaryBolt() {
  const p = state.player;
  p.castAnim = Math.max(p.castAnim || 0, 0.26);
  const ang = p.aimAngle;
  const fx = spawnFx(FX_MODS.plasmaShot, { x: p.x, y: p.y - 8, angle: ang }, true);
  state.projectiles.push({
    x: p.x + Math.cos(ang) * 10,
    y: p.y - 8 + Math.sin(ang) * 10,
    vx: Math.cos(ang) * 220,
    vy: Math.sin(ang) * 220,
    radius: 8,
    aoe: 0,
    dmg: 16 + p.level * 2,
    element: SPELL_DEFS[p.spells[0]?.id]?.element || "arcane",
    pierce: 1,
    life: 1.0,
    fx,
    hitSet: new Set(),
  });
  sfx.arcane();
}

// ---- Enemy Spawning (20 New Multi-Frame Animated Chapter/Elite Monsters + Classic Roster!) ----
const MONSTER_POOL = [
  // Chapter 0: Dark Stone Temple (暗影石殿)
  { type: "reliquary_hound", biome: 0, role: "chaser", minWave: 1, hp: 34, speed: 38, dmg: 9, radius: 11, xp: 3 },
  { type: "censor_scarab", biome: 0, role: "flanker", minWave: 1, hp: 28, speed: 44, dmg: 8, radius: 10, xp: 3 },
  { type: "mosaic_cobra", biome: 0, role: "skirmisher", minWave: 2, hp: 44, speed: 35, dmg: 11, radius: 11, xp: 4, ranged: true },
  { type: "temple_sentinel", biome: 0, role: "charger", minWave: 2, hp: 66, speed: 34, dmg: 14, radius: 13, xp: 5 },
  { type: "cursed_knight", biome: 0, role: "charger", minWave: 3, hp: 88, speed: 38, dmg: 16, radius: 13, xp: 7 },
  // Chapter 1: Winter Tundra (永冬冰原)
  { type: "ice_wolf", biome: 1, role: "chaser", minWave: 1, hp: 36, speed: 42, dmg: 10, radius: 11, xp: 3 },
  { type: "glacier_jelly", biome: 1, role: "flanker", minWave: 1, hp: 32, speed: 36, dmg: 9, radius: 11, xp: 3 },
  { type: "winter_owl", biome: 1, role: "skirmisher", minWave: 2, hp: 48, speed: 38, dmg: 12, radius: 11, xp: 4, ranged: true },
  { type: "frost_rammer", biome: 1, role: "charger", minWave: 2, hp: 70, speed: 37, dmg: 15, radius: 13, xp: 6 },
  { type: "frost_wolf", biome: 1, role: "flanker", minWave: 3, hp: 86, speed: 46, dmg: 16, radius: 12, xp: 7 },
  // Chapter 2: Lava Wastes (熔岩焦土)
  { type: "cinder_boar", biome: 2, role: "chaser", minWave: 1, hp: 42, speed: 39, dmg: 11, radius: 12, xp: 3 },
  { type: "basalt_bat", biome: 2, role: "flanker", minWave: 1, hp: 30, speed: 47, dmg: 10, radius: 10, xp: 3 },
  { type: "ember_salamander", biome: 2, role: "skirmisher", minWave: 2, hp: 52, speed: 36, dmg: 13, radius: 12, xp: 5, ranged: true },
  { type: "magma_crab", biome: 2, role: "charger", minWave: 2, hp: 78, speed: 33, dmg: 16, radius: 13, xp: 6 },
  { type: "lava_salamander", biome: 2, role: "skirmisher", minWave: 3, hp: 92, speed: 37, dmg: 17, radius: 13, xp: 8, ranged: true },
  // Chapter 3: Void Rift (虚空星渊)
  { type: "rift_stalker", biome: 3, role: "chaser", minWave: 1, hp: 44, speed: 43, dmg: 12, radius: 11, xp: 4 },
  { type: "void_mantis", biome: 3, role: "flanker", minWave: 1, hp: 40, speed: 48, dmg: 12, radius: 11, xp: 4 },
  { type: "veil_wraith", biome: 3, role: "skirmisher", minWave: 2, hp: 56, speed: 38, dmg: 14, radius: 12, xp: 5, ranged: true },
  { type: "null_weaver", biome: 3, role: "charger", minWave: 2, hp: 76, speed: 40, dmg: 16, radius: 13, xp: 6 },
  { type: "void_medusa", biome: 3, role: "skirmisher", minWave: 3, hp: 96, speed: 35, dmg: 18, radius: 13, xp: 8, ranged: true },
  // Expansion-03A Chapter 4: Toxic Swamp (毒沼森林)
  { type: "marsh_mireling", biome: 4, role: "chaser", minWave: 1, hp: 40, speed: 38, dmg: 10, radius: 11, xp: 4 },
  { type: "marsh_lanternleech", biome: 4, role: "flanker", minWave: 1, hp: 36, speed: 45, dmg: 10, radius: 11, xp: 4 },
  { type: "marsh_rotmoth", biome: 4, role: "skirmisher", minWave: 2, hp: 50, speed: 39, dmg: 13, radius: 11, xp: 5, ranged: true },
  { type: "marsh_fungalmass", biome: 4, role: "charger", minWave: 2, hp: 78, speed: 34, dmg: 16, radius: 13, xp: 7 },
  // Expansion-03A Chapter 5: Clockwork Ruins (机械遗迹)
  { type: "machine_sawautomaton", biome: 5, role: "chaser", minWave: 1, hp: 52, speed: 40, dmg: 13, radius: 12, xp: 5 },
  { type: "machine_drillcrawler", biome: 5, role: "charger", minWave: 1, hp: 74, speed: 38, dmg: 16, radius: 13, xp: 6 },
  // Expansion-03A Chapter 6: Thunder Peak (雷霆山巅)
  { type: "storm_thunderstag", biome: 6, role: "charger", minWave: 1, hp: 76, speed: 44, dmg: 16, radius: 13, xp: 7 },
  // Expansion-03A Chapter 7: Sunken City (深海沉城)
  { type: "deep_angler", biome: 7, role: "chaser", minWave: 1, hp: 62, speed: 41, dmg: 15, radius: 12, xp: 6 },
  { type: "deep_coralwalker", biome: 7, role: "charger", minWave: 1, hp: 92, speed: 34, dmg: 19, radius: 14, xp: 8 },
  // Classic Mix Fallback
  { type: "nb_magma_slime", minWave: 1, hp: 34, speed: 31, dmg: 9, radius: 11, xp: 2 },
  { type: "nb_ice_bat", minWave: 1, hp: 24, speed: 46, dmg: 8, radius: 10, xp: 2 },
  { type: "nb_cursed_skull", minWave: 2, hp: 46, speed: 38, dmg: 12, radius: 11, xp: 4 },
  { type: "nb_venom_spider", minWave: 2, hp: 48, speed: 42, dmg: 12, radius: 11, xp: 4 },
  { type: "nb_frost_wraith", minWave: 3, hp: 52, speed: 38, dmg: 13, radius: 11, xp: 4 },
  { type: "nb_void_eye", minWave: 3, hp: 62, speed: 30, dmg: 14, radius: 12, xp: 5, ranged: true },
  { type: "nb_gargoyle", minWave: 4, hp: 74, speed: 37, dmg: 15, radius: 12, xp: 6 },
  { type: "nb_vampire", minWave: 5, hp: 80, speed: 43, dmg: 17, radius: 12, xp: 7, ranged: true },
];

function spawnEnemy(forcedType = null) {
  const p = state.player;
  const angle = Math.random() * Math.PI * 2;
  const dist = Math.hypot(LOW_W, LOW_H) * 0.52 + 22 + Math.random() * 28;
  const x = p.x + Math.cos(angle) * dist;
  const y = p.y + Math.sin(angle) * dist;

  const w = state.wave;
  const curBiome = state.runMode === "endless" ? Math.min(7, Math.floor((w - 1) / 2)) : (state.chapter?.biome ?? 0);
  const biomeAvail = MONSTER_POOL.filter((m) => m.biome === curBiome && m.minWave <= w);
  const anyAvail = MONSTER_POOL.filter((m) => m.minWave <= w);
  // 80% native animated chapter monsters, 20% cross-biome mix for high variety
  const pool = biomeAvail.length > 0 && Math.random() < 0.8 ? biomeAvail : anyAvail;
  const spec = forcedType
    ? MONSTER_POOL.find((m) => m.type === forcedType) || pool[0]
    : pool[Math.floor(Math.random() * pool.length)];

  const chMult = (state.chapter?.hpMult || 1) * (state.difficulty?.hpMult || 1);
  const dmgMult = (state.chapter?.dmgMult || 1) * (state.difficulty?.dmgMult || 1);
  const spdMult = state.daily?.rule?.enemySpdMult || 1;
  const hp = Math.round(spec.hp * (1 + (w - 1) * 0.28) * chMult);
  // Assign tactical AI archetype (game-ai)
  let aiRole = spec.role || "chaser";
  if (!spec.role) {
    if (spec.ranged) aiRole = "skirmisher";
    else if (w >= 2 && ["nb_gargoyle", "nb_cursed_skull", "nb_magma_slime"].includes(spec.type) && Math.random() < 0.48) aiRole = "charger";
    else if (["nb_ice_bat", "nb_venom_spider", "nb_frost_wraith"].includes(spec.type)) aiRole = "flanker";
  }

  state.enemies.push({
    x,
    y,
    vx: 0,
    vy: 0,
    type: spec.type,
    spriteKey: spec.type,
    boss: false,
    elite: false,
    ranged: !!spec.ranged,
    aiRole,
    flankSign: Math.random() < 0.5 ? 1 : -1,
    chargeState: "idle",
    chargeTimer: 0,
    chargeCd: 2.4 + Math.random() * 2.2,
    chargeDirX: 0,
    chargeDirY: 0,
    shootCd: 2.2 + Math.random() * 1.4,
    meleeCd: 0.4,
    attackAnim: 0,
    lungeAngle: 0,
    radius: spec.radius,
    hp,
    maxHp: hp,
    xpVal: spec.xp,
    speed: Math.min(82, (spec.speed + w * 1.4) * spdMult),
    dmg: Math.round((spec.dmg + Math.floor(w * 1.2)) * dmgMult),
    flip: false,
    phase: Math.random() * 6.28,
    flash: 0,
    lastHitElement: "arcane",
    burn: 0,
    burnTick: 0,
    freeze: 0,
    shock: 0,
    poison: 0,
    poisonTick: 0,
    holyMark: 0,
    shadowMark: 0,
    dead: false,
  });
}

function spawnBoss() {
  const p = state.player;
  const def = BOSS_ROSTER[state.bossIndex % BOSS_ROSTER.length];
  const cycle = Math.floor(state.bossIndex / BOSS_ROSTER.length);
  state.bossIndex++;

  const ang = Math.random() * Math.PI * 2;
  const x = p.x + Math.cos(ang) * 165;
  const y = p.y + Math.sin(ang) * 115;
  const maxHp = Math.round(def.hpBase * (1 + cycle * 0.85));

  const boss = {
    x,
    y,
    vx: 0,
    vy: 0,
    type: def.id,
    bossDef: def,
    spriteKey: def.spriteKey,
    boss: true,
    elite: true,
    radius: def.radius,
    hp: maxHp,
    maxHp,
    xpVal: 30,
    speed: def.speed,
    dmg: 22 + cycle * 8,
    flip: false,
    phase: 0,
    flash: 0,
    lastHitElement: "shadow",
    meleeCd: 0.5,
    attackAnim: 0,
    lungeAngle: 0,
    burn: 0,
    burnTick: 0,
    freeze: 0,
    shock: 0,
    poison: 0,
    poisonTick: 0,
    holyMark: 0,
    shadowMark: 0,
    attackTimer: 1.8,
    attackPattern: 0,
    dead: false,
  };

  state.enemies.push(boss);
  state.activeBoss = boss;
  bossNameEl.textContent = def.name;
  bossBar.classList.remove("hidden");
  state.shake = 7;
  bgm.setIntensity("boss");
  spawnFx(FX_MODS.darkExplosion, { x, y }, false);
  addFloatText(p.x, p.y - 34, `⚠️ BOSS 降临: ${def.name}`, "#ff6b81", true);
  sfx.shadow();
}

function spawnBreakableCrystal() {
  const p = state.player;
  const ang = Math.random() * Math.PI * 2;
  const dist = 115 + Math.random() * 65;
  state.enemies.push({
    type: "crystal",
    spriteKey: "crystal",
    isCrystal: true,
    boss: false,
    x: p.x + Math.cos(ang) * dist,
    y: p.y + Math.sin(ang) * dist,
    vx: 0,
    vy: 0,
    hp: 35 + state.wave * 10,
    maxHp: 35 + state.wave * 10,
    speed: 0,
    dmg: 0,
    radius: 11,
    xpVal: 0,
    ranged: false,
    flip: false,
    phase: Math.random() * 6.28,
    flash: 0,
    attackAnim: 0,
    lungeAngle: 0,
    meleeCd: 0,
    burn: 0,
    burnTick: 0,
    freeze: 0,
    shock: 0,
    poison: 0,
    poisonTick: 0,
    holyMark: 0,
    shadowMark: 0,
    lastHitElement: null,
    dead: false,
  });
}

// ---- 9 Distinct Epic Boss Movesets (Each Boss has 3 Signature Attacks + <40% HP Rage Phase!) ----
function fireBossRing(boss, n, speed, colorHex, dmg = 14, offset = 0, radius = 4) {
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n + offset;
    state.enemyBullets.push({ x: boss.x, y: boss.y - 12, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, radius, dmg, life: 3.3, color: hex(colorHex) });
  }
}

function fireBossFan(boss, baseAngle, halfCount, spread, speed, colorHex, dmg = 15, radius = 4) {
  for (let i = -halfCount; i <= halfCount; i++) {
    const a = baseAngle + i * spread;
    state.enemyBullets.push({ x: boss.x, y: boss.y - 12, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, radius, dmg, life: 3.1, color: hex(colorHex) });
  }
}

function addBossTelegraph(tx, ty, radius, timer, fxMod, sfxFn, dmg, shake = 4) {
  state.telegraphs.push({
    x: tx,
    y: ty,
    radius,
    timer,
    duration: timer,
    onTrigger: () => {
      if (fxMod) spawnFx(fxMod, { x: tx, y: ty }, false);
      if (sfxFn) sfxFn();
      if (shake > 0) state.shake = Math.max(state.shake, shake);
      damagePlayerIfNear(tx, ty, radius + 3, dmg);
    },
  });
}

function runBossAttack(boss) {
  const p = state.player;
  const key = boss.spriteKey || boss.type;
  const rage = boss.hp / boss.maxHp < 0.4;
  boss.attackPattern = (boss.attackPattern + 1) % 3;
  boss.attackAnim = 0.38;
  const toPlayer = Math.atan2(p.y - boss.y, p.x - boss.x);
  boss.lungeAngle = toPlayer;
  if (rage) boss.attackTimer = Math.max(1.1, boss.attackTimer * 0.8);

  if (key === "nb_lich_king") {
    // 💀 远古巫妖王: 亡灵颅骨 / 幽冥灵魂锁链 / 冰霜死灵新星
    if (boss.attackPattern === 0) {
      spawnFx(FX_MODS.necroSkulls, { x: boss.x, y: boss.y - 10 }, false);
      fireBossFan(boss, toPlayer, rage ? 3 : 2, 0.22, 108, "#b78cff", 15, 5);
      sfx.shadow();
    } else if (boss.attackPattern === 1) {
      const cnt = rage ? 4 : 3;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (i === 0 ? 0 : (Math.random() - 0.5) * 92);
        const ty = p.y + (i === 0 ? 0 : (Math.random() - 0.5) * 72);
        addBossTelegraph(tx, ty, 30, 0.9, i % 2 === 0 ? FX_MODS.graspingHands : FX_MODS.soulDrain, sfx.shadow, 23, 4);
      }
    } else {
      fireBossRing(boss, rage ? 14 : 10, 96, "#8ef4ff", 14, state.time);
      spawnEnemy("veil_wraith");
      if (rage) spawnEnemy("nb_cursed_skull");
      sfx.frost();
    }
  } else if (key === "cathedral_titan") {
    // 🩸 血冠圣殿泰坦: 裂地重踏 / 血冠冲锋 / 十字圣殿光柱
    if (boss.attackPattern === 0) {
      addBossTelegraph(boss.x, boss.y, rage ? 74 : 62, 0.85, FX_MODS.earthStomp, sfx.hit, 26, 7);
      fireBossRing(boss, rage ? 12 : 8, 88, "#ff6b81", 15, boss.attackPattern * 0.4, 5);
    } else if (boss.attackPattern === 1) {
      boss.x += Math.cos(toPlayer) * 46;
      boss.y += Math.sin(toPlayer) * 46;
      spawnFx(FX_MODS.groundSlam, { x: boss.x, y: boss.y }, false);
      fireBossFan(boss, toPlayer, 2, 0.28, 122, "#fbbf24", 16, 5);
      sfx.hit();
    } else {
      const dist = 56;
      for (let i = 0; i < 4; i++) {
        const a = (Math.PI / 2) * i + (rage ? Math.PI / 4 : 0);
        addBossTelegraph(p.x + Math.cos(a) * dist, p.y + Math.sin(a) * dist, 28, 0.95, FX_MODS.holyPillar, sfx.holy, 24, 5);
      }
      addBossTelegraph(p.x, p.y, 26, 1.05, FX_MODS.holyPillar, sfx.holy, 24, 5);
    }
  } else if (key === "glacier_wyrm") {
    // ❄️ 极寒冰脊龙皇: 极寒吐息 / 冰锥天降 / 永冬暴雪双环
    if (boss.attackPattern === 0) {
      spawnFx(FX_MODS.frostBreath, { x: boss.x, y: boss.y - 10, angle: toPlayer }, false);
      fireBossFan(boss, toPlayer, rage ? 4 : 3, 0.14, 118, "#7ce6ff", 15, 4);
      sfx.frost();
    } else if (boss.attackPattern === 1) {
      const cnt = rage ? 6 : 4;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (Math.random() - 0.5) * 118;
        const ty = p.y + (Math.random() - 0.5) * 86;
        addBossTelegraph(tx, ty, 28, 0.85, i % 2 === 0 ? FX_MODS.icicleFall : FX_MODS.iceSpikes, sfx.frost, 23, 4);
      }
    } else {
      spawnFx(FX_MODS.blizzardVortex, { x: boss.x, y: boss.y }, false);
      fireBossRing(boss, 10, 92, "#6ce5ff", 14, state.time);
      fireBossRing(boss, 10, 122, "#c8f6ff", 14, -state.time + 0.3);
      sfx.frost();
    }
  } else if (key === "nb_gold_dragon") {
    // 🐉 黄金炎龙皇: 真龙烈焰吐息 / 黄金流星雨 / 炽焰龙息火环
    if (boss.attackPattern === 0) {
      spawnFx(FX_MODS.fireBreath, { x: boss.x, y: boss.y - 12, angle: toPlayer }, false);
      fireBossFan(boss, toPlayer, rage ? 4 : 3, 0.16, 124, "#ffb347", 16, 5);
      sfx.fireball();
    } else if (boss.attackPattern === 1) {
      const cnt = rage ? 5 : 3;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (i === 0 ? 0 : (Math.random() - 0.5) * 105);
        const ty = p.y + (i === 0 ? 0 : (Math.random() - 0.5) * 80);
        addBossTelegraph(tx, ty, 32, 0.95, FX_MODS.meteor, sfx.fireball, 26, 6);
      }
    } else {
      spawnFx(FX_MODS.fireRing, { x: boss.x, y: boss.y }, false);
      fireBossRing(boss, rage ? 16 : 12, 102, "#ff7b3a", 15, boss.attackPattern * 0.25);
      sfx.fireball();
    }
  } else if (key === "nb_abyss_horror") {
    // 🌌 深渊触手王: 深渊触手绞杀 / 虚空坍缩 / 虚空双螺旋+召唤
    if (boss.attackPattern === 0) {
      const cnt = rage ? 5 : 3;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (i === 0 ? 0 : (Math.random() - 0.5) * 96);
        const ty = p.y + (i === 0 ? 0 : (Math.random() - 0.5) * 74);
        addBossTelegraph(tx, ty, 34, 0.9, FX_MODS.shadowTendrils, sfx.shadow, 25, 5);
      }
    } else if (boss.attackPattern === 1) {
      spawnFx(FX_MODS.blackHole, { x: p.x, y: p.y }, false);
      addBossTelegraph(p.x, p.y, 44, 1.05, FX_MODS.darkExplosion, sfx.shadow, 28, 6);
    } else {
      fireBossRing(boss, 8, 96, "#c084fc", 15, state.time * 1.4);
      fireBossRing(boss, 8, 124, "#a855f7", 15, state.time * 1.4 + 0.39);
      spawnEnemy("void_mantis");
      if (rage) spawnEnemy("void_medusa");
      sfx.shadow();
    }
  } else if (key === "nb_thunder_golem") {
    // ⚡ 雷霆魔像巨兽: 特斯拉电磁阵 / 等离子雷球 / 雷霆震地脉冲
    if (boss.attackPattern === 0) {
      spawnFx(FX_MODS.teslaCoil, { x: boss.x, y: boss.y - 10 }, false);
      const cnt = rage ? 6 : 4;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (Math.random() - 0.5) * 115;
        const ty = p.y + (Math.random() - 0.5) * 85;
        addBossTelegraph(tx, ty, 26, 0.8, FX_MODS.lightningStrike, sfx.lightning, 24, 5);
      }
    } else if (boss.attackPattern === 1) {
      spawnFx(FX_MODS.plasmaBall, { x: boss.x, y: boss.y - 10 }, false);
      fireBossRing(boss, rage ? 12 : 8, 126, "#ffe45e", 16, toPlayer, 5);
      sfx.lightning();
    } else {
      addBossTelegraph(boss.x, boss.y, 70, 0.85, FX_MODS.thunderclap, sfx.lightning, 27, 7);
      fireBossFan(boss, toPlayer, 2, 0.2, 134, "#fff07c", 15, 4);
    }
  } else if (key === "bossSkull") {
    // 🔥 烈焰颅王: 地狱火柱阵列 / 炎狱旋转双环 / 狂暴喷火俯冲
    if (boss.attackPattern === 0) {
      const cnt = rage ? 5 : 4;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + Math.cos(toPlayer) * (i * 22 - 22) + (Math.random() - 0.5) * 32;
        const ty = p.y + Math.sin(toPlayer) * (i * 22 - 22) + (Math.random() - 0.5) * 32;
        addBossTelegraph(tx, ty, 28, 0.85 + i * 0.08, FX_MODS.flamePillar, sfx.fireball, 25, 5);
      }
    } else if (boss.attackPattern === 1) {
      fireBossRing(boss, 10, 95, "#ff5a36", 15, state.time);
      fireBossRing(boss, 10, 128, "#ffaa44", 15, state.time + 0.31);
      sfx.fireball();
    } else {
      spawnFx(FX_MODS.fireBreath, { x: boss.x, y: boss.y - 10, angle: toPlayer }, false);
      fireBossFan(boss, toPlayer, 3, 0.13, 138, "#ff7b3a", 16, 4);
      sfx.fireball();
    }
  } else if (key === "bossEye") {
    // 👁️ 深渊魔眼: 虚空凝视激光 / 咒印领域 / 魔眼分裂齐射
    if (boss.attackPattern === 0) {
      spawnFx(FX_MODS.arcaneBeam, { x: boss.x, y: boss.y - 12, angle: toPlayer }, false);
      fireBossFan(boss, toPlayer, rage ? 2 : 1, 0.16, 152, "#e879f9", 17, 4);
      sfx.arcane();
    } else if (boss.attackPattern === 1) {
      const cnt = rage ? 4 : 3;
      for (let i = 0; i < cnt; i++) {
        const tx = p.x + (i === 0 ? 0 : (Math.random() - 0.5) * 86);
        const ty = p.y + (i === 0 ? 0 : (Math.random() - 0.5) * 68);
        addBossTelegraph(tx, ty, 32, 0.9, FX_MODS.hexSigil, sfx.shadow, 25, 4);
      }
    } else {
      fireBossFan(boss, toPlayer, 2, 0.24, 118, "#d16bff", 15, 4);
      spawnEnemy("basalt_bat");
      if (rage) spawnEnemy("void_medusa");
      sfx.arcane();
    }
  } else {
    // ☀️ 蚀日六翼魔神 (eclipse_seraph): 蚀日圣暗星阵 / 六翼圣羽螺旋 / 终焉圣裁天罚
    if (boss.attackPattern === 0) {
      const cnt = rage ? 6 : 4;
      for (let i = 0; i < cnt; i++) {
        const a = (Math.PI * 2 * i) / cnt + state.time * 0.4;
        const tx = p.x + Math.cos(a) * 58;
        const ty = p.y + Math.sin(a) * 58;
        addBossTelegraph(tx, ty, 30, 0.92, i % 2 === 0 ? FX_MODS.sunburst : FX_MODS.eclipse, sfx.holy, 26, 6);
      }
    } else if (boss.attackPattern === 1) {
      spawnFx(FX_MODS.featherBurst, { x: boss.x, y: boss.y - 14 }, false);
      fireBossRing(boss, rage ? 14 : 10, 108, "#ffe885", 16, state.time);
      fireBossRing(boss, rage ? 14 : 10, 134, "#c084fc", 16, -state.time + 0.25);
      sfx.holy();
    } else {
      addBossTelegraph(p.x, p.y, 46, 0.95, FX_MODS.holyPillar, sfx.holy, 28, 7);
      for (let i = 0; i < 3; i++) {
        const tx = p.x + (Math.random() - 0.5) * 110;
        const ty = p.y + (Math.random() - 0.5) * 84;
        addBossTelegraph(tx, ty, 28, 0.9, FX_MODS.starFall, sfx.arcane, 24, 5);
      }
    }
  }
}

function damagePlayerIfNear(x, y, radius, dmg) {
  const p = state.player;
  if (p.invuln <= 0 && Math.hypot(p.x - x, p.y - y) <= radius) hurtPlayer(dmg);
}

function healPlayer(amount) {
  const p = state.player;
  if (!p || amount <= 0) return;
  const missing = Math.max(0, p.maxHp - p.hp);
  const realHeal = Math.min(missing, amount);
  p.hp += realHeal;
  const overflow = amount - realHeal;
  if (overflow > 0 && p.classId === "holy") {
    p.shield = Math.min(p.maxShield, p.shield + overflow);
  }
}

function awardStardust(amount, x, y, label = "") {
  if (amount <= 0) return;
  state.stardustRun += amount;
  if (label) addFloatText(x, y, `${label} +${amount}✨`, "#ffe066", true);
}

function spawnVoidPortal() {
  const p = state.player;
  const ang = Math.random() * Math.PI * 2;
  const dist = 195 + Math.random() * 55;
  const px = p.x + Math.cos(ang) * dist;
  const py = p.y + Math.sin(ang) * dist;
  const maxHp = Math.round(280 + state.wave * 95);
  const portal = {
    type: "portal",
    spriteKey: "portal",
    isPortal: true,
    boss: false,
    x: px,
    y: py,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    speed: 0,
    dmg: 0,
    radius: 18,
    xpVal: 20,
    ranged: false,
    flip: false,
    phase: 0,
    flash: 0,
    attackAnim: 0,
    lungeAngle: 0,
    meleeCd: 0,
    burn: 0,
    burnTick: 0,
    freeze: 0,
    shock: 0,
    poison: 0,
    poisonTick: 0,
    holyMark: 0,
    shadowMark: 0,
    lastHitElement: null,
    dead: false,
    portalTimer: 30,
    portalMaxTimer: 30,
    summonCd: 2.0,
  };
  state.enemies.push(portal);
  state.activePortal = portal;
  portalBar.classList.remove("hidden");
  spawnFx(FX_MODS.spawnPortal, { x: px, y: py }, false);
  addFloatText(p.x, p.y - 32, "🌀 虚空传送门开启！沿箭头前往击破!", "#e0aaff", true);
  sfx.shadow();
}

function hurtPlayer(dmg) {
  const p = state.player;
  if (p.invuln > 0) return;
  let remain = dmg;
  if (p.shield > 0) {
    const absorbed = Math.min(p.shield, remain);
    p.shield -= absorbed;
    remain -= absorbed;
    if (absorbed > 0) addFloatText(p.x, p.y - 28, `护盾 -${Math.ceil(absorbed)}`, "#ffe885", false);
  }
  if (remain > 0) {
    p.hp = Math.max(0, p.hp - remain);
    addFloatText(p.x, p.y - 22, `-${remain}`, "#ff5c70", true);
  }
  p.invuln = 0.6;
  p.hurtAnim = 0.28;
  feel.feedback("medium", settings);
  sfx.hurt();
  if (p.hp <= 0) {
    if (p.revivesLeft > 0) {
      p.revivesLeft--;
      p.hp = Math.round(p.maxHp * 0.65);
      p.invuln = 2.2;
      feel.feedback("large", settings);
      spawnFx(FX_MODS.respawnBeam, { x: p.x, y: p.y }, false);
      spawnFx(FX_MODS.holyPillar, { x: p.x, y: p.y }, false);
      sfx.levelUp();
      addFloatText(p.x, p.y - 30, `🪽 不朽星魂复活！(剩余 ${p.revivesLeft})`, "#ffe885", true);
      for (const e of state.enemies) {
        if (e.dead || e.isPortal) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
        if (d < 130) {
          e.vx += ((e.x - p.x) / d) * 240;
          e.vy += ((e.y - p.y) / d) * 240;
        }
      }
      return;
    }
    loadFxMod("spawn/soul-rise").then((m) => m && spawnFx(m, { x: p.x, y: p.y }, false));
    triggerGameOver(false);
  }
}

// ---- Damage & 6 Elemental Reactions ----
function dealDamage(enemy, rawDmg, element, knockX = 0, knockY = 0) {
  if (!enemy || enemy.dead) return;
  const p = state.player;
  enemy.lastHitElement = element;
  let dmg = Math.round(rawDmg * p.dmgMult);
  // Frost Sage passive: +25% bonus vulnerability on frozen/chilled enemies
  if (p.classId === "frost" && enemy.freeze > 0) {
    dmg = Math.round(dmg * 1.25);
  }
  // Critical hit roll + Storm Archmage passive (cooldown reduction on crit)
  let isCrit = false;
  if (Math.random() < (p.critChance || 0.08)) {
    isCrit = true;
    dmg = Math.round(dmg * 1.6);
    if (p.classId === "storm") {
      for (const s of p.spells) s.cd = Math.max(0, s.cd - 0.25);
      for (const cs of p.customSpells) cs.cd = Math.max(0, cs.cd - 0.25);
      for (const ev of p.evolutions) ev.cd = Math.max(0, ev.cd - 0.25);
    }
  }
  let reacted = false;

  if ((element === "fire" && enemy.freeze > 0) || (element === "ice" && enemy.burn > 0)) {
    enemy.freeze = 0;
    enemy.burn = 0;
    dmg = Math.round(dmg * 2.2);
    reacted = true;
    state.reactions++;
    state.shake = Math.max(state.shake, 4);
    spawnFx(FX_MODS.critHit, { x: enemy.x, y: enemy.y - 8 }, false);
    addFloatText(enemy.x, enemy.y - 22, `融化 ${dmg}!`, "#ff9966", true);
    sfx.reaction();
  } else if ((element === "lightning" && enemy.freeze > 0) || (element === "ice" && enemy.shock > 0)) {
    enemy.freeze = 0;
    enemy.shock = 0;
    reacted = true;
    state.reactions++;
    state.shake = Math.max(state.shake, 4.5);
    spawnFx(FX_MODS.thunderclap, { x: enemy.x, y: enemy.y }, false);
    addFloatText(enemy.x, enemy.y - 22, "超导雷爆!", "#7ce6ff", true);
    sfx.reaction();
    aoeSplash(enemy.x, enemy.y, 64 * p.areaMult, Math.round(32 * p.dmgMult), "#8ceeff", enemy);
  } else if ((element === "lightning" && enemy.burn > 0) || (element === "fire" && enemy.shock > 0)) {
    enemy.burn = 0;
    enemy.shock = 0;
    reacted = true;
    state.reactions++;
    state.shake = Math.max(state.shake, 5.5);
    spawnFx(FX_MODS.plasmaExplosion, { x: enemy.x, y: enemy.y }, false);
    addFloatText(enemy.x, enemy.y - 22, "超载聚爆!", "#e699ff", true);
    sfx.reaction();
    aoeSplash(enemy.x, enemy.y, 68 * p.areaMult, Math.round(38 * p.dmgMult), "#f0a6ff", enemy, 140);
  } else if ((element === "fire" && enemy.poison > 0) || (element === "nature" && enemy.burn > 0)) {
    enemy.poison = 0;
    enemy.burn = 0;
    reacted = true;
    state.reactions++;
    state.shake = Math.max(state.shake, 4.5);
    spawnFx(FX_MODS.fireRing, { x: enemy.x, y: enemy.y }, false);
    addFloatText(enemy.x, enemy.y - 22, "燃烧绽放!", "#ffb84d", true);
    sfx.reaction();
    aoeSplash(enemy.x, enemy.y, 72 * p.areaMult, Math.round(34 * p.dmgMult), "#ffaa55", enemy);
  } else if ((element === "lightning" && enemy.poison > 0) || (element === "nature" && enemy.shock > 0)) {
    enemy.poison = 0;
    enemy.shock = 0;
    reacted = true;
    state.reactions++;
    spawnFx(FX_MODS.sporeBurst, { x: enemy.x, y: enemy.y }, false);
    addFloatText(enemy.x, enemy.y - 22, "激化剧毒!", "#9eff6e", true);
    sfx.reaction();
    aoeSplash(enemy.x, enemy.y, 66 * p.areaMult, Math.round(35 * p.dmgMult), "#a8ff78", enemy);
  } else if ((element === "shadow" && enemy.holyMark > 0) || (element === "holy" && enemy.shadowMark > 0)) {
    enemy.holyMark = 0;
    enemy.shadowMark = 0;
    dmg = Math.round(dmg * 2.4);
    reacted = true;
    state.reactions++;
    state.shake = Math.max(state.shake, 6);
    spawnFx(FX_MODS.darkExplosion, { x: enemy.x, y: enemy.y }, false);
    spawnFx(FX_MODS.healAoe, { x: p.x, y: p.y }, true);
    healPlayer(8);
    addFloatText(enemy.x, enemy.y - 22, `日月蚀爆 ${dmg}!`, "#ffe48f", true);
    sfx.reaction();
  }

  if (!reacted) {
    if (element === "fire") enemy.burn = Math.max(enemy.burn, 3.4);
    if (element === "ice") enemy.freeze = Math.max(enemy.freeze, 3.0);
    if (element === "lightning") enemy.shock = Math.max(enemy.shock, 3.5);
    if (element === "nature") enemy.poison = Math.max(enemy.poison, 4.0);
    if (element === "holy") enemy.holyMark = Math.max(enemy.holyMark, 4.0);
    if (element === "shadow") enemy.shadowMark = Math.max(enemy.shadowMark, 4.0);
  }

  const kbScale = enemy.boss || enemy.isPortal ? 0.08 : 1;
  enemy.vx += knockX * kbScale;
  enemy.vy += knockY * kbScale;
  if (isCrit && !reacted) {
    if (enemy.boss || dmg >= 55) feel.feedback("medium", settings);
    addFloatText(enemy.x + (Math.random() - 0.5) * 10, enemy.y - 20, `暴击 ${dmg}!`, "#ffe45e", false);
    applyDirectDamage(enemy, dmg, "#ffe45e", true);
  } else {
    if (reacted) feel.feedback("medium", settings);
    applyDirectDamage(enemy, dmg, reacted ? "#ffe066" : "#ffffff", reacted);
  }
}

function aoeSplash(cx, cy, radius, dmg, color, exclude = null, knock = 0) {
  const candidates = enemyGrid.queryRadius(cx, cy, radius + 24, []);
  const list = candidates.length > 0 ? candidates : state.enemies;
  for (const other of list) {
    if (other === exclude || other.dead) continue;
    const d = Math.hypot(other.x - cx, other.y - cy);
    if (d <= radius) {
      if (knock && !other.boss) {
        other.vx += ((other.x - cx) / (d || 1)) * knock;
        other.vy += ((other.y - cy) / (d || 1)) * knock;
      }
      applyDirectDamage(other, dmg, color);
    }
  }
}

function applyDirectDamage(enemy, dmg, color = "#ffffff", suppressText = false) {
  if (enemy.dead) return;
  enemy.hp -= dmg;
  enemy.flash = 0.15;
  if (!suppressText) {
    addFloatText(enemy.x + (Math.random() - 0.5) * 10, enemy.y - 16, `-${dmg}`, color, false);
  }
  if (enemy.hp <= 0) {
    killEnemy(enemy);
  } else if (state.time - lastSparkTime > 0.065) {
    lastSparkTime = state.time;
    spawnFx(FX_MODS.hitSpark, { x: enemy.x, y: enemy.y - 6 }, true);
  }
}

function killEnemy(enemy) {
  if (enemy.dead) return;
  enemy.dead = true;
  killDepth++;
  try {
  const p = state.player;

  if (enemy.isPortal) {
    state.portalsCleared++;
    state.activePortal = null;
    portalBar.classList.add("hidden");
    state.nextPortalTime = state.time + 55;
    state.shake = 7;
    spawnFx(FX_MODS.darkExplosion, { x: enemy.x, y: enemy.y }, false);
    spawnFx(FX_MODS.chestOpen, { x: enemy.x, y: enemy.y }, false);
    sfx.levelUp();
    awardStardust(35, enemy.x, enemy.y - 26, "🌀 传送门击破!");
    state.pickups.push({ x: enemy.x, y: enemy.y, kind: "chest", value: 1, phase: 0 });
    return;
  }

  if (enemy.isCrystal) {
    spawnFx(FX_MODS.shatterDeath, { x: enemy.x, y: enemy.y }, false);
    sfx.xp();
    const r = Math.random();
    if (r < 0.34) {
      state.pickups.push({ x: enemy.x, y: enemy.y, kind: "magnet", value: 1, phase: 0 });
      addFloatText(enemy.x, enemy.y - 18, "🧲 经验磁铁!", "#7ce6ff", false);
    } else if (r < 0.64) {
      state.pickups.push({ x: enemy.x, y: enemy.y, kind: "bomb", value: 1, phase: 0 });
      addFloatText(enemy.x, enemy.y - 18, "💣 清屏星爆!", "#ffaa55", false);
    } else if (r < 0.85) {
      state.pickups.push({ x: enemy.x, y: enemy.y, kind: "heart", value: 35, phase: 0 });
      addFloatText(enemy.x, enemy.y - 18, "❤️ 生命结晶!", "#ff6b8b", false);
    } else {
      awardStardust(12, enemy.x, enemy.y - 18, "✨ 秘境星尘");
    }
    return;
  }

  state.kills++;
  if (state.kills % 6 === 0) state.stardustRun += 1;

  state.combo++;
  state.comboTimer = 3.5;
  if (state.combo === 20 || state.combo === 50 || (state.combo >= 100 && state.combo % 50 === 0)) {
    state.frenzyTimer = 6.0;
    state.shake = Math.max(state.shake, 4);
    sfx.frenzy();
    addFloatText(p.x, p.y - 32, `⚡ ${state.combo} 连杀狂热！移速/冷却大增!`, "#ffe066", true);
  }

  // Pyro Mage passive: burning enemies explode on death and spread burn (depth-guarded to prevent infinite recursion!)
  if (p.classId === "pyro" && enemy.burn > 0 && killDepth <= 2) {
    spawnFx(FX_MODS.smallExplosion, { x: enemy.x, y: enemy.y }, true);
    for (const o of state.enemies) {
      if (!o.dead && o !== enemy && Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 46 * p.areaMult) {
        o.burn = Math.max(o.burn, 3.0);
        applyDirectDamage(o, Math.round(14 * p.dmgMult), "#ff9457");
      }
    }
  }
  // Venom Druid passive: poisoned enemies 35% chance to burst toxic spores & heal +3 HP
  if (p.classId === "venom" && enemy.poison > 0 && Math.random() < 0.35) {
    spawnFx(FX_MODS.sporeBurst, { x: enemy.x, y: enemy.y }, true);
    healPlayer(3);
    for (const o of state.enemies) {
      if (!o.dead && o !== enemy && Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 44 * p.areaMult) {
        o.poison = Math.max(o.poison, 3.5);
      }
    }
  }
  // Lunar Priestess passive: 30% chance on kill to heal +3 HP and gain +4% ult charge
  if (p.classId === "lunar" && Math.random() < 0.3) {
    healPlayer(3);
    p.ultCharge = Math.min(100, (p.ultCharge || 0) + 4 * (p.ultRate || 1));
  }

  // Distinct elemental death animations (throttled during mass kills for locked 60fps!)
  const el = enemy.lastHitElement;
  if (enemy.boss || state.time - lastPoofTime > 0.075) {
    lastPoofTime = state.time;
    if (enemy.freeze > 0 || el === "ice") {
      spawnFx(FX_MODS.shatterDeath, { x: enemy.x, y: enemy.y }, true);
    } else if (el === "fire") {
      const m = getCachedFxMod("spawn/dissolve-burn");
      if (m) spawnFx(m, { x: enemy.x, y: enemy.y }, true);
      else {
        spawnFx(FX_MODS.poof, { x: enemy.x, y: enemy.y }, true);
        loadFxMod("spawn/dissolve-burn");
      }
    } else if (el === "lightning" || el === "arcane") {
      const m = getCachedFxMod("spawn/disintegrate");
      if (m) spawnFx(m, { x: enemy.x, y: enemy.y }, true);
      else {
        spawnFx(FX_MODS.poof, { x: enemy.x, y: enemy.y }, true);
        loadFxMod("spawn/disintegrate");
      }
    } else if (el === "shadow" || el === "holy") {
      const m = getCachedFxMod("spawn/soul-rise");
      if (m) spawnFx(m, { x: enemy.x, y: enemy.y }, true);
      else {
        spawnFx(FX_MODS.poof, { x: enemy.x, y: enemy.y }, true);
        loadFxMod("spawn/soul-rise");
      }
    } else {
      spawnFx(FX_MODS.poof, { x: enemy.x, y: enemy.y }, true);
    }
  }
  // Record Bestiary + Gold + Ultimate Charge + Vamp Relic + Death Ghost!
  const bKey = enemy.spriteKey || enemy.type;
  if (bKey) metaSave.bestiary[bKey] = (metaSave.bestiary[bKey] || 0) + 1;
  const goldGain = Math.round((enemy.boss ? 36 : 3) * (p.goldMult || 1));
  state.gold = (state.gold || 0) + goldGain;
  state.goldEarned = (state.goldEarned || 0) + goldGain;
  p.ultCharge = Math.min(100, (p.ultCharge || 0) + (enemy.boss ? 28 : 4.5) * (p.ultRate || 1));
  if (p.vampKills > 0) {
    p.vampCounter = (p.vampCounter || 0) + 1;
    if (p.vampCounter >= 6) {
      p.vampCounter = 0;
      healPlayer(5 * p.vampKills);
    }
  }
  if (state.deathGhosts.length < 18) {
    state.deathGhosts.push({
      x: enemy.x,
      y: enemy.y,
      boss: !!enemy.boss,
      spriteKey: enemy.spriteKey || enemy.type,
      flip: !!enemy.flip,
      color: enemy.boss ? "#ffe066" : "#d8a8ff",
      life: enemy.boss ? 0.65 : 0.42,
      maxLife: enemy.boss ? 0.65 : 0.42,
    });
  }

  sfx.hit();

  if (enemy.boss) {
    state.bossesKilled++;
    state.activeBoss = null;
    bossBar.classList.add("hidden");
    bgm.setIntensity("normal");
    state.nextBossTime = state.time + (state.runMode === "bossrush" ? 18 : 55);
    state.hitstop = 0.045;
    state.shake = 8;
    spawnFx(FX_MODS.chestOpen, { x: enemy.x, y: enemy.y }, false);
    awardStardust(45, enemy.x, enemy.y - 26, "🏆 BOSS 击破!");
    sfx.levelUp();
    state.pickups.push({ x: enemy.x, y: enemy.y, kind: "chest", value: 1, phase: 0 });
    const goal = state.runMode === "bossrush" ? 4 : (state.chapter?.bossGoal || 3);
    if (!state.endlessMode && state.bossesKilled >= goal && !state.victoryOffered) {
      state.victoryOffered = true;
      setTimeout(() => {
        if (state.mode === "playing" || state.mode === "levelup") openVictoryModal();
      }, 650);
    }
    return;
  }

  // Merge XP gems when > 75 pickups exist on ground so mobile stays cool & fast (zero XP lost!)
  if (state.pickups.length > 75) {
    const firstXp = state.pickups.find((pk) => pk.kind === "xp");
    if (firstXp) firstXp.value += enemy.xpVal || 2;
  } else {
    state.pickups.push({ x: enemy.x, y: enemy.y, kind: "xp", value: enemy.xpVal || 2, phase: Math.random() * 6.28 });
  }
  if (Math.random() < 0.055) {
    state.pickups.push({ x: enemy.x + 8, y: enemy.y, kind: "heart", value: 22, phase: Math.random() * 6.28 });
  }
  } finally {
    killDepth = Math.max(0, killDepth - 1);
  }
}

// ---- Aiming Helper ----
function findNearestEnemies(x, y, count = 1, maxDist = 300) {
  return state.enemies
    .filter((e) => !e.dead && Math.hypot(e.x - x, e.y - y) <= maxDist)
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, count);
}

function getDirectionalAngle(fallbackEnemy = null) {
  const p = state.player;
  if (manualAim) return p.aimAngle;
  if (fallbackEnemy) return Math.atan2(fallbackEnemy.y - p.y, fallbackEnemy.x - p.x);
  return p.aimAngle;
}

// ---- Casting 10 Core Spells + 3 Evolutions ----
function castSpell(slot) {
  const p = state.player;
  const def = SPELL_DEFS[slot.id];
  const lv = slot.lv;

  if (slot.id === "fireball") {
    const count = lv >= 5 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 300);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.2;
    sfx.fireball();
    for (let i = 0; i < count; i++) {
      const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[i % targets.length]);
      const ang = baseAng + (i - (count - 1) / 2) * 0.16;
      const fx = spawnFx(FX_MODS.fireball, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 165,
        vy: Math.sin(ang) * 165,
        radius: 9,
        aoe: (32 + lv * 5) * p.areaMult,
        dmg: def.baseDmg + lv * 8,
        element: "fire",
        pierce: 0,
        life: 1.7,
        fx,
        hitSet: new Set(),
      });
    }
    return true;
  }

  if (slot.id === "fireTornado") {
    const count = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    p.castAnim = 0.2;
    sfx.fireball();
    for (let i = 0; i < count; i++) {
      const ang = p.aimAngle + (Math.PI * 2 * i) / count;
      const hx = p.x + Math.cos(ang) * 38;
      const hy = p.y + Math.sin(ang) * 38;
      const fx = spawnFx(FX_MODS.fireTornado, { x: hx, y: hy }, false);
      state.hazards.push({
        kind: "tornado",
        x: hx,
        y: hy,
        vx: Math.cos(ang) * 48,
        vy: Math.sin(ang) * 48,
        radius: (34 + lv * 5) * p.areaMult,
        dmg: def.baseDmg + lv * 5,
        element: "fire",
        life: 2.6 + lv * 0.35,
        tick: 0.1,
        tickInterval: 0.35,
        fx,
      });
    }
    return true;
  }

  if (slot.id === "frostNova") {
    const r = (64 + lv * 10) * p.areaMult;
    p.castAnim = 0.22;
    spawnFx(FX_MODS.frostNova, { x: p.x, y: p.y }, false);
    if (lv >= 2) spawnFx(FX_MODS.iceSpikes, { x: p.x, y: p.y }, true);
    sfx.frost();
    const dmg = def.baseDmg + lv * 7;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= r) dealDamage(e, dmg, "ice", ((e.x - p.x) / (d || 1)) * 105, ((e.y - p.y) / (d || 1)) * 105);
    }
    return true;
  }

  if (slot.id === "iceLance") {
    const count = lv >= 5 ? 5 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 300);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.18;
    sfx.frost();
    for (let i = 0; i < count; i++) {
      const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[i % targets.length]);
      const ang = baseAng + (i - (count - 1) / 2) * 0.14;
      const fx = spawnFx(FX_MODS.iceLance, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 210,
        vy: Math.sin(ang) * 210,
        radius: 8,
        aoe: 0,
        dmg: def.baseDmg + lv * 7,
        element: "ice",
        pierce: 2 + lv,
        life: 1.4,
        fx,
        hitSet: new Set(),
      });
    }
    return true;
  }

  if (slot.id === "lightning") {
    const strikes = lv >= 5 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, strikes, 260);
    if (targets.length === 0) return false;
    p.castAnim = 0.2;
    sfx.lightning();
    state.shake = Math.max(state.shake, 3);
    const dmg = def.baseDmg + lv * 10;
    const splashR = (28 + lv * 4) * p.areaMult;
    for (const t of targets) {
      spawnFx(FX_MODS.lightningStrike, { x: t.x, y: t.y }, false);
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= splashR) {
          dealDamage(e, e === t ? dmg : Math.round(dmg * 0.6), "lightning");
        }
      }
    }
    return true;
  }

  if (slot.id === "chainLightning") {
    const count = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    p.castAnim = 0.2;
    sfx.lightning();
    for (let i = 0; i < count; i++) {
      const ang = p.aimAngle + (i - (count - 1) / 2) * 0.45;
      const fx = spawnFx(FX_MODS.ballLightning, { x: p.x, y: p.y - 8 }, false);
      state.hazards.push({
        kind: "orb",
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 65,
        vy: Math.sin(ang) * 65,
        radius: (46 + lv * 8) * p.areaMult,
        dmg: def.baseDmg + lv * 6,
        element: "lightning",
        life: 2.8 + lv * 0.3,
        tick: 0.1,
        tickInterval: 0.36,
        fx,
      });
    }
    return true;
  }

  if (slot.id === "arcaneMissiles") {
    const clusters = lv >= 5 ? 3 : lv >= 4 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, clusters, 260);
    if (targets.length === 0) return false;
    p.castAnim = 0.22;
    sfx.arcane();
    const r = (52 + lv * 8) * p.areaMult;
    const dmg = def.baseDmg + lv * 9;
    for (const t of targets) {
      spawnFx(FX_MODS.starFall, { x: t.x, y: t.y }, false);
      if (lv >= 3) spawnFx(FX_MODS.manaBurst, { x: t.x, y: t.y }, true);
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) dealDamage(e, dmg, "arcane");
      }
    }
    return true;
  }

  if (slot.id === "holySmite") {
    const count = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 260);
    if (targets.length === 0) return false;
    p.castAnim = 0.22;
    sfx.holy();
    const r = (38 + lv * 6) * p.areaMult;
    const dmg = def.baseDmg + lv * 10;
    for (const t of targets) {
      spawnFx(lv >= 4 ? FX_MODS.holyPillar : FX_MODS.holySmite, { x: t.x, y: t.y }, false);
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) dealDamage(e, dmg, "holy");
      }
    }
    if (lv >= 2 && p.hp < p.maxHp) {
      const heal = 6 + lv * 2;
      p.hp = Math.min(p.maxHp, p.hp + heal);
      spawnFx(FX_MODS.healAoe, { x: p.x, y: p.y }, true);
      addFloatText(p.x, p.y - 20, `+${heal}`, "#7effa8", false);
    }
    return true;
  }

  if (slot.id === "shadowVoid") {
    const targets = findNearestEnemies(p.x, p.y, 1, 250);
    const tx = manualAim ? p.aimWorldX : targets[0]?.x;
    const ty = manualAim ? p.aimWorldY : targets[0]?.y;
    if (tx === undefined) return false;
    p.castAnim = 0.22;
    sfx.shadow();
    const fx = spawnFx(FX_MODS.blackHole, { x: tx, y: ty }, false);
    state.hazards.push({
      kind: "blackHole",
      x: tx,
      y: ty,
      vx: 0,
      vy: 0,
      radius: (62 + lv * 10) * p.areaMult,
      dmg: def.baseDmg + lv * 12,
      element: "shadow",
      life: 1.6 + lv * 0.2,
      tick: 0.1,
      tickInterval: 0.35,
      lv,
      fx,
    });
    return true;
  }

  if (slot.id === "poisonThorns") {
    const targets = findNearestEnemies(p.x, p.y, 1, 240);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.2;
    const ang = manualAim ? p.aimAngle : getDirectionalAngle(targets[0]);
    const dirs = lv >= 5 ? [ang, ang + Math.PI / 2, ang + Math.PI, ang - Math.PI / 2] : lv >= 4 ? [ang, ang + Math.PI] : [ang];
    sfx.hit();
    for (const a of dirs) {
      const tx = p.x + Math.cos(a) * 56;
      const ty = p.y + Math.sin(a) * 56;
      spawnFx(FX_MODS.thorns, { x: tx, y: ty, flip: Math.cos(a) < 0 }, false);
      if (lv >= 2) spawnFx(FX_MODS.acidSplash, { x: tx, y: ty }, true);
      const r = (42 + lv * 6) * p.areaMult;
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - tx, e.y - ty) <= r) dealDamage(e, def.baseDmg + lv * 7, "nature");
      }
    }
    return true;
  }

  // ---- v7.1: 7 Brand-New Signature Hero Skill Implementations ----
  if (slot.id === "lunarCrescent") {
    const count = lv >= 5 ? 5 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 280);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.2;
    sfx.shadow();
    const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[0]);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.2;
      const fx = spawnFx(FX_MODS.energyDisc, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 205,
        vy: Math.sin(ang) * 205,
        radius: 10,
        aoe: lv >= 3 ? 28 * p.areaMult : 0,
        dmg: def.baseDmg + lv * 8,
        element: "shadow",
        pierce: 3 + lv,
        life: 1.5,
        fx,
        hitSet: new Set(),
      });
    }
    if (lv >= 3 && targets[0]) spawnFx(FX_MODS.eclipse, { x: targets[0].x, y: targets[0].y }, true);
    return true;
  }

  if (slot.id === "chiShockwave") {
    const r = (62 + lv * 10) * p.areaMult;
    p.castAnim = 0.24;
    sfx.hit();
    spawnFx(lv >= 4 ? FX_MODS.groundPound : FX_MODS.earthStomp, { x: p.x, y: p.y }, false);
    const dmg = def.baseDmg + lv * 9;
    for (const e of state.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d <= r) {
        dealDamage(e, dmg, "holy");
        const ka = Math.atan2(e.y - p.y, e.x - p.x);
        const push = (16 + lv * 4) * (e.boss ? 0.25 : 1);
        e.x += Math.cos(ka) * push;
        e.y += Math.sin(ka) * push;
      }
    }
    // Forward seismic punch wave
    const ang = manualAim ? p.aimAngle : getDirectionalAngle(findNearestEnemies(p.x, p.y, 1, 220)[0]);
    const fxX = p.x + Math.cos(ang) * 52;
    const fxY = p.y + Math.sin(ang) * 52;
    spawnFx(FX_MODS.groundSlam, { x: fxX, y: fxY }, true);
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - fxX, e.y - fxY) <= 40 * p.areaMult) dealDamage(e, Math.round(dmg * 0.85), "holy");
    }
    if (lv >= 3) p.shield = Math.min(p.maxHp, p.shield + 4 + lv);
    return true;
  }

  if (slot.id === "alchemyFlask") {
    const count = lv >= 5 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 260);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.22;
    sfx.fireball();
    const r = (44 + lv * 7) * p.areaMult;
    const dmg = def.baseDmg + lv * 8;
    for (let i = 0; i < count; i++) {
      const t = targets[i % Math.max(1, targets.length)];
      const tx = t ? t.x + (i > 0 ? (Math.random() - 0.5) * 34 : 0) : p.aimWorldX + (i - (count - 1) / 2) * 30;
      const ty = t ? t.y + (i > 0 ? (Math.random() - 0.5) * 28 : 0) : p.aimWorldY;
      spawnFx(FX_MODS.grenade, { x: tx, y: ty }, false);
      const pfx = spawnFx(FX_MODS.toxicPuddle, { x: tx, y: ty }, false);
      state.hazards.push({
        kind: "tornado",
        x: tx,
        y: ty,
        vx: 0,
        vy: 0,
        radius: r * 0.85,
        dmg: Math.round(dmg * 0.45),
        element: "nature",
        life: 2.2 + lv * 0.25,
        tick: 0.1,
        tickInterval: 0.4,
        fx: pfx,
      });
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - tx, e.y - ty) <= r) {
          dealDamage(e, dmg, "fire");
          if (lv >= 3) e.poison = Math.max(e.poison, 3.5);
        }
      }
    }
    return true;
  }

  if (slot.id === "shadowSlash") {
    const count = lv >= 5 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 210);
    if (targets.length === 0) return false;
    p.castAnim = 0.18;
    sfx.hit();
    const dmg = def.baseDmg + lv * 9;
    const r = (36 + lv * 4) * p.areaMult;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      spawnFx(lv >= 3 && i % 2 === 1 ? FX_MODS.dashStrike : FX_MODS.swordCombo, { x: t.x, y: t.y, flip: t.x < p.x }, false);
      const isCrit = Math.random() < (p.critChance || 0.08) + 0.25;
      const finalDmg = isCrit ? Math.round(dmg * (1.65 + (p.critBonus || 0))) : dmg;
      if (isCrit) spawnFx(FX_MODS.critHit, { x: t.x, y: t.y }, true);
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) {
          const execBonus = e.hp / e.maxHp < 0.35 ? 1.35 : 1;
          dealDamage(e, Math.round(finalDmg * execBonus), "shadow");
        }
      }
    }
    return true;
  }

  if (slot.id === "emeraldVolley") {
    const count = lv >= 5 ? 7 : lv >= 4 ? 5 : lv >= 2 ? 3 : 2;
    const targets = findNearestEnemies(p.x, p.y, 1, 300);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.18;
    sfx.hit();
    const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[0]);
    spawnFx(FX_MODS.arrowShot, { x: p.x, y: p.y - 8, angle: baseAng }, true);
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.13;
      const fx = spawnFx(FX_MODS.arrow, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 245,
        vy: Math.sin(ang) * 245,
        radius: 7,
        aoe: lv >= 3 ? 22 * p.areaMult : 0,
        dmg: def.baseDmg + lv * 6,
        element: "nature",
        pierce: 1 + lv,
        life: 1.35,
        fx,
        hitSet: new Set(),
      });
    }
    if (lv >= 3 && targets[0]) spawnFx(FX_MODS.leafStorm, { x: targets[0].x, y: targets[0].y }, true);
    return true;
  }

  if (slot.id === "clockworkBarrage") {
    const count = lv >= 5 ? 4 : lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, count, 300);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.2;
    sfx.fireball();
    const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[0]);
    spawnFx(FX_MODS.pistolShots, { x: p.x, y: p.y - 8, angle: baseAng }, true);
    for (let i = 0; i < count; i++) {
      const t = targets[i % Math.max(1, targets.length)];
      const ang = manualAim ? baseAng + (i - (count - 1) / 2) * 0.14 : getDirectionalAngle(t);
      const fx = spawnFx(FX_MODS.rocket, { x: p.x, y: p.y - 8, angle: ang }, false);
      state.projectiles.push({
        x: p.x,
        y: p.y - 8,
        vx: Math.cos(ang) * 195,
        vy: Math.sin(ang) * 195,
        radius: 9,
        aoe: (36 + lv * 6) * p.areaMult,
        dmg: def.baseDmg + lv * 9,
        element: lv >= 3 && i % 2 === 1 ? "lightning" : "fire",
        pierce: 0,
        life: 1.65,
        fx,
        hitSet: new Set(),
      });
    }
    return true;
  }

  if (slot.id === "astralBeam") {
    const beams = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    const targets = findNearestEnemies(p.x, p.y, beams, 290);
    if (!manualAim && targets.length === 0) return false;
    p.castAnim = 0.22;
    sfx.arcane();
    spawnFx(FX_MODS.runeCircle, { x: p.x, y: p.y }, true);
    const dmg = def.baseDmg + lv * 10;
    const halfW = (18 + lv * 3) * p.areaMult;
    const beamLen = 220;
    for (let i = 0; i < beams; i++) {
      const baseAng = manualAim ? p.aimAngle : getDirectionalAngle(targets[i % Math.max(1, targets.length)]);
      const ang = manualAim ? baseAng + (i - (beams - 1) / 2) * 0.26 : baseAng;
      const dx = Math.cos(ang), dy = Math.sin(ang);
      spawnFx(FX_MODS.arcaneBeam, { x: p.x + dx * 24, y: p.y - 6 + dy * 24, angle: ang }, false);
      spawnFx(FX_MODS.laserBolt, { x: p.x + dx * 90, y: p.y - 6 + dy * 90, angle: ang }, true);
      if (lv >= 4) spawnFx(FX_MODS.manaBurst, { x: p.x + dx * 135, y: p.y + dy * 135 }, true);
      for (const e of state.enemies) {
        if (e.dead) continue;
        const rx = e.x - p.x, ry = e.y - p.y;
        const proj = rx * dx + ry * dy;
        if (proj >= -10 && proj <= beamLen) {
          const perp = Math.abs(rx * -dy + ry * dx);
          if (perp <= halfW + (e.radius || 10)) dealDamage(e, dmg, "arcane");
        }
      }
    }
    return true;
  }

  return false;
}

function castEvolution(evo) {
  const p = state.player;
  const targets = findNearestEnemies(p.x, p.y, 6, 320);
  if (targets.length === 0) return false;
  p.castAnim = 0.28;

  if (evo.id === "evoMeteor") {
    const t = targets[0];
    spawnFx(FX_MODS.meteor, { x: t.x, y: t.y }, false);
    state.shake = Math.max(state.shake, 7);
    sfx.reaction();
    const r = 84 * p.areaMult;
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) dealDamage(e, evo.baseDmg, "fire");
    }
    return true;
  }
  if (evo.id === "evoStorm") {
    spawnFx(FX_MODS.chargeUp, { x: p.x, y: p.y }, false);
    sfx.lightning();
    state.shake = Math.max(state.shake, 6);
    for (const t of targets.slice(0, 6)) {
      spawnFx(FX_MODS.lightningStrike, { x: t.x, y: t.y }, false);
      dealDamage(t, evo.baseDmg, "lightning");
    }
    return true;
  }
  if (evo.id === "evoAbyss") {
    const t = targets[0];
    spawnFx(FX_MODS.shadowTendrils, { x: t.x, y: t.y }, false);
    spawnFx(FX_MODS.frostNova, { x: t.x, y: t.y }, false);
    sfx.shadow();
    state.shake = Math.max(state.shake, 6);
    const r = 88 * p.areaMult;
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) {
        dealDamage(e, evo.baseDmg, "ice");
        dealDamage(e, Math.round(evo.baseDmg * 0.5), "shadow");
      }
    }
    return true;
  }
  if (evo.id === "evoFrostfire") {
    spawnFx(FX_MODS.frostNova, { x: p.x, y: p.y }, false);
    spawnFx(FX_MODS.fireRing, { x: p.x, y: p.y }, false);
    sfx.reaction();
    state.shake = Math.max(state.shake, 6.5);
    const r = 98 * p.areaMult;
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= r) {
        e.freeze = Math.max(e.freeze, 2.5);
        dealDamage(e, evo.baseDmg, "fire");
      }
    }
    return true;
  }
  if (evo.id === "evoEclipse") {
    const hits = targets.slice(0, 3);
    spawnFx(FX_MODS.healAoe, { x: p.x, y: p.y }, false);
    healPlayer(16);
    sfx.holy();
    state.shake = Math.max(state.shake, 6.5);
    for (const t of hits) {
      spawnFx(FX_MODS.holyPillar, { x: t.x, y: t.y }, false);
      spawnFx(FX_MODS.darkExplosion, { x: t.x, y: t.y }, false);
      const r = 64 * p.areaMult;
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) {
          e.holyMark = 4;
          dealDamage(e, evo.baseDmg, "shadow");
        }
      }
    }
    return true;
  }
  if (evo.id === "evoPlague") {
    const t = targets[0];
    spawnFx(FX_MODS.sporeBurst, { x: t.x, y: t.y }, false);
    spawnFx(FX_MODS.flamePillar, { x: t.x, y: t.y }, false);
    sfx.fireball();
    state.shake = Math.max(state.shake, 5.5);
    const r = 92 * p.areaMult;
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) {
        e.poison = Math.max(e.poison, 4.5);
        dealDamage(e, evo.baseDmg, "fire");
      }
    }
    return true;
  }
  if (evo.id === "evoMoonblade") {
    spawnFx(FX_MODS.eclipse, { x: p.x, y: p.y }, false);
    sfx.shadow();
    state.shake = Math.max(state.shake, 6);
    for (const t of targets.slice(0, 6)) {
      spawnFx(FX_MODS.swordCombo, { x: t.x, y: t.y }, false);
      spawnFx(FX_MODS.critHit, { x: t.x, y: t.y }, true);
      t.freeze = Math.max(t.freeze, 2.0);
      dealDamage(t, Math.round(evo.baseDmg * 1.35), "shadow");
    }
    return true;
  }
  if (evo.id === "evoArtillery") {
    sfx.fireball();
    state.shake = Math.max(state.shake, 6.5);
    for (const t of targets.slice(0, 5)) {
      spawnFx(FX_MODS.barrelExplosion, { x: t.x, y: t.y }, false);
      spawnFx(FX_MODS.toxicPuddle, { x: t.x, y: t.y }, true);
      const r = 64 * p.areaMult;
      for (const e of state.enemies) {
        if (!e.dead && Math.hypot(e.x - t.x, e.y - t.y) <= r) {
          e.poison = Math.max(e.poison, 4.0);
          dealDamage(e, evo.baseDmg, "fire");
        }
      }
    }
    return true;
  }
  if (evo.id === "evoStarFist") {
    p.shield = Math.min(p.maxHp, p.shield + 25);
    spawnFx(FX_MODS.groundPound, { x: p.x, y: p.y }, false);
    spawnFx(FX_MODS.runeCircle, { x: p.x, y: p.y }, false);
    sfx.holy();
    state.shake = Math.max(state.shake, 6.5);
    const r = 104 * p.areaMult;
    for (const e of state.enemies) {
      if (!e.dead && Math.hypot(e.x - p.x, e.y - p.y) <= r) {
        dealDamage(e, evo.baseDmg, "holy");
        dealDamage(e, Math.round(evo.baseDmg * 0.45), "arcane");
      }
    }
    return true;
  }
  return false;
}

// ---- Main Update Loop ----
function update(dt) {
  // Real-time game feel: Trauma^2 shake decay & 150ms input buffers NEVER freeze during hit-stop!
  feel.tickRealTime(dt);
  if (state.shake > 0) {
    // Bridge any legacy shake assignments cleanly into trauma
    feel.addTrauma(Math.min(0.65, state.shake * 0.08));
    state.shake = 0;
  }
  if (state.hitstop > 0) {
    feel.triggerHitstop(state.hitstop);
    state.hitstop = 0;
  }
  if (feel.hitstopRemaining > 0) {
    return;
  }

  const p = state.player;
  const pad = pollGamepad(dt);
  state.time += dt;
  const newWave = 1 + Math.floor(state.time / 22);
  if (newWave !== state.wave) {
    state.wave = newWave;
    if (p.waveShield > 0) p.shield = Math.min(p.maxHp, p.shield + p.waveShield);
    switchWaveWeather(newWave);
  }
  if (state.blizzardTimer > 0) state.blizzardTimer = Math.max(0, state.blizzardTimer - dt);
  if (state.time >= state.nextEventTime) {
    state.nextEventTime = state.time + (state.daily?.rule?.id === "gold" ? 22 : 30);
    spawnWorldEvent();
  }
  if (state.time >= state.nextBiomeEventTime) {
    state.nextBiomeEventTime = state.time + 16;
    spawnBiomeMechanic();
  }
  if (state.time >= state.nextCheckpointTime) {
    state.nextCheckpointTime = state.time + 22;
    saveRunCheckpoint();
  }
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }
  if (state.frenzyTimer > 0) state.frenzyTimer = Math.max(0, state.frenzyTimer - dt);

  if (p.invuln > 0) p.invuln -= dt;
  if (p.castAnim > 0) p.castAnim -= dt;
  if (p.hurtAnim > 0) p.hurtAnim -= dt;
  if (p.dashAnim > 0) p.dashAnim -= dt;
  if (p.ultAnim > 0) p.ultAnim -= dt;
  if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
  if (p.wildCd > 0) p.wildCd = Math.max(0, p.wildCd - dt);
  if (p.primaryCd > 0) p.primaryCd -= dt;

  // Consume buffered Dash / Wild FX inputs as soon as cooldown or hitstop clears!
  if (p.dashCd <= 0 && feel.consumeBuffer("dash")) tryDash(true);
  if (p.wildCd <= 0 && feel.consumeBuffer("wild")) tryCastWildFx(true);

  // Movement (Keyboard + Touch Joystick + Gamepad)
  let mx = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
  let my = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
  if (Math.hypot(touch.dx, touch.dy) > 0.08) {
    mx = touch.dx;
    my = touch.dy;
  } else if (pad && (pad.lx !== 0 || pad.ly !== 0)) {
    mx = pad.lx;
    my = pad.ly;
  }

  // Evaluate World Events (Merchant / Shrine / ChestZone) & Biome Mechanics
  let inRuneCircle = false;
  let inCampfire = false;
  for (let i = state.worldEvents.length - 1; i >= 0; i--) {
    const ev = state.worldEvents[i];
    ev.life -= dt;
    const dPlayer = Math.hypot(p.x - ev.x, p.y - ev.y);
    if (ev.kind === "merchant" && dPlayer < ev.radius + 10) {
      state.worldEvents.splice(i, 1);
      state.mode = "paused";
      openMerchantShop(state, {
        onBuyDone: () => { rebuildSpellBar(); updateHud(); },
        onClose: () => { state.mode = "playing"; modalNav.sync(true); },
      });
      modalNav.sync(true);
      return;
    } else if (ev.kind === "shrine" && dPlayer < ev.radius + 8) {
      state.worldEvents.splice(i, 1);
      state.mode = "paused";
      openShrineModal(state, {
        onPicked: (off) => {
          addFloatText(p.x, p.y - 30, `⛩️ 签订【${off.title}】!`, "#e0b8ff", true);
          state.mode = "playing";
          updateHud();
          modalNav.sync(true);
        },
        onClose: () => { state.mode = "playing"; modalNav.sync(true); },
      });
      modalNav.sync(true);
      return;
    } else if (ev.kind === "chestZone") {
      if (dPlayer <= ev.radius) {
        ev.progress += dt;
        if (ev.progress >= ev.need) {
          state.worldEvents.splice(i, 1);
          state.gold += 40;
          state.goldEarned += 40;
          awardStardust(25, ev.x, ev.y - 24, "🎁 秘境宝箱解封!");
          state.pickups.push({ x: ev.x, y: ev.y, kind: "chest", value: 1, phase: 0 });
          sfx.levelUp();
          continue;
        }
      }
    } else if (ev.kind === "runeCircle" && dPlayer <= ev.radius) {
      inRuneCircle = true;
    } else if (ev.kind === "campfire" && dPlayer <= ev.radius) {
      inCampfire = true;
      p.hp = Math.min(p.maxHp, p.hp + 4 * dt);
    } else if (ev.kind === "lavaFissure") {
      if (ev.phase === "warn") {
        ev.warnTimer -= dt;
        if (ev.warnTimer <= 0) {
          ev.phase = "erupt";
          spawnFx(FX_MODS.fireExplosion, { x: ev.x, y: ev.y }, false);
        }
      } else {
        ev.tick -= dt;
        if (ev.tick <= 0) {
          ev.tick = 0.45;
          if (dPlayer <= ev.radius) hurtPlayer(10);
          aoeSplash(ev.x, ev.y, ev.radius, Math.round(28 * p.dmgMult), "#ff8a4c");
        }
      }
    } else if (ev.kind === "gravityWell") {
      const pulled = enemyGrid.queryRadius(ev.x, ev.y, ev.radius + 16, _gridBuf);
      for (let k = 0; k < pulled.length; k++) {
        const en = pulled[k];
        if (en.dead || en.boss || en.isPortal || en.isCrystal) continue;
        const gx = ev.x - en.x;
        const gy = ev.y - en.y;
        const gd = Math.hypot(gx, gy) || 1;
        if (gd <= ev.radius) {
          en.x += (gx / gd) * 42 * dt;
          en.y += (gy / gd) * 42 * dt;
        }
      }
    }
    if (ev.life <= 0) state.worldEvents.splice(i, 1);
  }

  for (let i = state.deathGhosts.length - 1; i >= 0; i--) {
    state.deathGhosts[i].life -= dt;
    if (state.deathGhosts[i].life <= 0) state.deathGhosts.splice(i, 1);
  }

  p.moving = Math.hypot(mx, my) > 0.05;
  if (p.moving) {
    const len = Math.max(1, Math.hypot(mx, my));
    const coldMult = state.blizzardTimer > 0 && !inCampfire ? 0.78 : 1;
    const spd = p.speed * (state.frenzyTimer > 0 ? 1.18 : 1) * coldMult;
    p.x += (mx / len) * spd * dt;
    p.y += (my / len) * spd * dt;
  }

  const effCdMult = p.cdMult * (state.frenzyTimer > 0 ? 0.78 : 1) * (inRuneCircle ? 0.65 : 1);

  // Aiming (Gamepad Right Stick > Mouse > Auto-nearest)
  if (pad && (pad.rx !== 0 || pad.ry !== 0)) {
    p.aimAngle = Math.atan2(pad.ry, pad.rx);
    p.aimWorldX = p.x + Math.cos(p.aimAngle) * 75;
    p.aimWorldY = p.y - 6 + Math.sin(p.aimAngle) * 75;
  } else if (manualAim && mouse.active) {
    p.aimWorldX = state.camX + mouse.screenX;
    p.aimWorldY = state.camY + mouse.screenY;
    p.aimAngle = Math.atan2(p.aimWorldY - (p.y - 8), p.aimWorldX - p.x);
  } else {
    const near = findNearestEnemies(p.x, p.y, 1, 300)[0];
    if (near) {
      p.aimAngle = Math.atan2(near.y - p.y, near.x - p.x);
      p.aimWorldX = near.x;
      p.aimWorldY = near.y;
    } else if (p.moving) {
      p.aimAngle = Math.atan2(my, mx);
    }
  }
  p.flip = Math.cos(p.aimAngle) < 0;

  if ((mouse.down || touch.fire || pad?.fire) && p.primaryCd <= 0) {
    firePrimaryBolt();
    p.primaryCd = Math.max(0.16, 0.34 * p.cdMult);
  }

  // Camera with subtle Look-ahead & damped follow (camera-systems)
  const lookDist = p.moving ? 14 : 6;
  const targetCamX = p.x - LOW_W / 2 + Math.cos(p.aimAngle) * lookDist;
  const targetCamY = p.y - LOW_H / 2 + Math.sin(p.aimAngle) * (lookDist * 0.75);
  const camLerp = 1 - Math.exp(-8.5 * dt);
  state.camX += (targetCamX - state.camX) * camLerp;
  state.camY += (targetCamY - state.camY) * camLerp;

  // Rebuild O(1) Spatial Hash Grid for living enemies
  enemyGrid.clear();
  for (let i = 0; i < state.enemies.length; i++) {
    const en = state.enemies[i];
    if (!en.dead) enemyGrid.insert(en);
  }

  // Regular Enemy Spawner (capped for thermal-friendly mobile FPS)
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0 && state.enemies.length < MAX_ENEMIES) {
    const batch = 1 + Math.floor(state.wave / 2);
    for (let i = 0; i < batch && state.enemies.length < MAX_ENEMIES; i++) spawnEnemy();
    state.spawnTimer = Math.max(0.42, 1.2 - state.wave * 0.07);
  }

  // Boss Spawner
  if (!state.activeBoss && state.time >= state.nextBossTime) spawnBoss();

  // Timed Void Portal Event Spawner
  if (!state.activePortal && state.time >= state.nextPortalTime) spawnVoidPortal();

  // Breakable Mana Crystal Spawner (every 18s)
  if (state.time >= state.nextCrystalTime) {
    state.nextCrystalTime = state.time + 18;
    const cryCnt = state.enemies.filter((e) => e.isCrystal && !e.dead).length;
    if (cryCnt < 2) spawnBreakableCrystal();
  }

  // Auto-cast Core Spells
  for (const slot of p.spells) {
    const def = SPELL_DEFS[slot.id];
    const maxCd = Math.max(0.28, def.baseCd * Math.pow(0.91, slot.lv - 1) * effCdMult);
    slot.maxCd = maxCd;
    slot.cd -= dt;
    if (slot.cd <= 0) {
      const fired = castSpell(slot);
      slot.cd = fired ? maxCd : 0.15;
      if (fired && p.classId === "arcane") {
        p.castCount++;
        if (p.castCount >= 4) {
          p.castCount = 0;
          const echoes = findNearestEnemies(p.x, p.y, 2, 240);
          for (const t of echoes) {
            spawnFx(FX_MODS.arcaneMissiles, { x: t.x, y: t.y }, true);
            dealDamage(t, 24, "arcane");
          }
        }
      }
    }
  }

  // Auto-cast Equipped 244-FX Grimoire Spells!
  for (const cs of p.customSpells) {
    const maxCd = Math.max(0.6, cs.baseCd * p.cdMult);
    cs.maxCd = maxCd;
    cs.cd -= dt;
    if (cs.cd <= 0) {
      cs.cd = maxCd;
      castCatalogFx(cs.id, cs.lv, false);
    }
  }

  // Auto-cast Evolutions
  for (const evo of p.evolutions) {
    const maxCd = Math.max(1.2, evo.baseCd * p.cdMult);
    evo.maxCd = maxCd;
    evo.cd -= dt;
    if (evo.cd <= 0) evo.cd = castEvolution(evo) ? maxCd : 0.25;
  }

  // Telegraphs
  for (let i = state.telegraphs.length - 1; i >= 0; i--) {
    const z = state.telegraphs[i];
    z.timer -= dt;
    if (z.timer <= 0) {
      z.onTrigger();
      state.telegraphs.splice(i, 1);
    }
  }

  // Roving Hazards
  for (let i = state.hazards.length - 1; i >= 0; i--) {
    const h = state.hazards[i];
    h.life -= dt;
    h.x += h.vx * dt;
    h.y += h.vy * dt;
    if (h.fx) {
      h.fx.inst.options.x = h.x;
      h.fx.inst.options.y = h.y;
    }
    h.tick -= dt;
    if (h.tick <= 0) {
      h.tick = h.tickInterval;
      for (const e of state.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - h.x, e.y - h.y);
        if (d <= h.radius) {
          if (h.kind === "blackHole") {
            dealDamage(e, Math.round(h.dmg * 0.32), "shadow", ((h.x - e.x) / (d || 1)) * 95, ((h.y - e.y) / (d || 1)) * 95);
          } else {
            if (h.kind === "orb") spawnFx(FX_MODS.zapHit, { x: e.x, y: e.y - 6 }, true);
            dealDamage(e, h.dmg, h.element);
          }
        }
      }
    }
    if (h.life <= 0) {
      if (h.fx) h.fx.inst.stop();
      if (h.kind === "blackHole") {
        spawnFx(FX_MODS.darkExplosion, { x: h.x, y: h.y }, false);
        state.shake = Math.max(state.shake, 4.5);
        for (const e of state.enemies) {
          if (!e.dead && Math.hypot(e.x - h.x, e.y - h.y) <= h.radius * 1.1) {
            const bonus = h.lv >= 3 && e.hp / e.maxHp < 0.35 ? 1.5 : 1;
            dealDamage(e, Math.round(h.dmg * bonus), "shadow");
          }
        }
      }
      state.hazards.splice(i, 1);
    }
  }

  // Player Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    if (pr.fx) {
      pr.fx.inst.options.x = pr.x;
      pr.fx.inst.options.y = pr.y;
    }
    let expired = pr.life <= 0;
    const nearby = enemyGrid.queryRadius(pr.x, pr.y, pr.radius + 26, _gridBuf);
    for (let k = 0; k < nearby.length; k++) {
      const e = nearby[k];
      if (e.dead || pr.hitSet.has(e)) continue;
      if (Math.hypot(e.x - pr.x, e.y - pr.y) <= pr.radius + e.radius) {
        pr.hitSet.add(e);
        if (pr.aoe > 0) {
          spawnFx(FX_MODS.smallExplosion, { x: pr.x, y: pr.y }, false);
          feel.feedback("small", settings);
          aoeSplash(pr.x, pr.y, pr.aoe, pr.dmg, "#ffaa66");
          expired = true;
          break;
        } else {
          dealDamage(e, pr.dmg, pr.element, pr.vx * 0.18, pr.vy * 0.18);
          if (pr.pierce > 0) pr.pierce--;
          else {
            expired = true;
            break;
          }
        }
      }
    }
    if (expired) {
      if (pr.fx) pr.fx.inst.stop();
      state.projectiles.splice(i, 1);
    }
  }

  // Enemy Bullets
  for (let i = state.enemyBullets.length - 1; i >= 0; i--) {
    const b = state.enemyBullets[i];
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (Math.hypot(b.x - p.x, b.y - (p.y - 8)) <= b.radius + 7) {
      hurtPlayer(b.dmg);
      state.enemyBullets.splice(i, 1);
      continue;
    }
    if (b.life <= 0) state.enemyBullets.splice(i, 1);
  }

  // Enemies: Active Pursuit + Attack Lunge + Hurt + Status DoT
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.dead) {
      state.enemies.splice(i, 1);
      continue;
    }
    if (e.flash > 0) e.flash -= dt;
    if (e.isCrystal) continue;
    if (e.isPortal) {
      e.portalTimer -= dt;
      e.summonCd -= dt;
      if (e.summonCd <= 0 && state.enemies.length < 66) {
        e.summonCd = 4.6;
        spawnFx(FX_MODS.spawnPortal, { x: e.x, y: e.y }, true);
        for (let k = 0; k < 2; k++) {
          const ang = Math.random() * Math.PI * 2;
          spawnEnemy();
          const last = state.enemies[state.enemies.length - 1];
          if (last && !last.isPortal) {
            last.x = e.x + Math.cos(ang) * 26;
            last.y = e.y + Math.sin(ang) * 26;
            last.hp = Math.round(last.hp * 1.35);
            last.maxHp = last.hp;
            last.xpVal = (last.xpVal || 2) + 3;
          }
        }
      }
      if (e.portalTimer <= 0) {
        e.dead = true;
        state.activePortal = null;
        state.nextPortalTime = state.time + 50;
        portalBar.classList.add("hidden");
        addFloatText(p.x, p.y - 28, "虚空传送门已关闭...", "#b794ff", false);
        state.enemies.splice(i, 1);
      }
      continue;
    }
    if (e.attackAnim > 0) e.attackAnim -= dt;
    if (e.meleeCd > 0) e.meleeCd -= dt;
    if (e.freeze > 0) e.freeze -= dt;
    if (e.shock > 0) e.shock -= dt;
    if (e.holyMark > 0) e.holyMark -= dt;
    if (e.shadowMark > 0) e.shadowMark -= dt;

    if (e.burn > 0) {
      e.burn -= dt;
      e.burnTick -= dt;
      if (e.burnTick <= 0) {
        e.burnTick = 0.55;
        applyDirectDamage(e, Math.round(6 * p.dmgMult), "#ff9457");
        if (e.dead) { state.enemies.splice(i, 1); continue; }
      }
    }
    if (e.poison > 0) {
      e.poison -= dt;
      e.poisonTick -= dt;
      if (e.poisonTick <= 0) {
        e.poisonTick = 0.5;
        applyDirectDamage(e, Math.round(7 * p.dmgMult), "#7eff78");
        if (e.dead) { state.enemies.splice(i, 1); continue; }
      }
    }

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const slowMult = e.freeze > 0 ? (e.boss ? 0.65 : 0.35) : 1;

    // 4 Tactical AI Archetypes: chaser / flanker / charger / skirmisher
    let moveX = nx * e.speed * slowMult;
    let moveY = ny * e.speed * slowMult;
    e.windupGlow = false;

    if (e.boss) {
      // Bosses keep steady relentless advance
    } else if (e.aiRole === "charger") {
      if (e.chargeCd > 0) e.chargeCd -= dt;
      if (e.chargeState === "windup") {
        moveX = 0;
        moveY = 0;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          e.chargeState = "dash";
          e.chargeTimer = 0.34;
          e.attackAnim = 0.34;
        }
      } else if (e.chargeState === "dash") {
        moveX = e.chargeDirX * e.speed * 3.05 * slowMult;
        moveY = e.chargeDirY * e.speed * 3.05 * slowMult;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          e.chargeState = "recover";
          e.chargeTimer = 0.5;
          e.chargeCd = 4.2;
        }
      } else if (e.chargeState === "recover") {
        moveX *= 0.25;
        moveY *= 0.25;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) e.chargeState = "idle";
      } else if (e.chargeCd <= 0 && dist > 52 && dist < 150 && e.freeze <= 0) {
        e.chargeState = "windup";
        e.chargeTimer = 0.6;
        e.chargeDirX = nx;
        e.chargeDirY = ny;
        moveX = 0;
        moveY = 0;
      }
    } else if (e.aiRole === "flanker" && dist > 44 && dist < 175) {
      const tx = -ny * e.flankSign;
      const ty = nx * e.flankSign;
      moveX = (nx * 0.72 + tx * 0.42) * e.speed * slowMult;
      moveY = (ny * 0.72 + ty * 0.42) * e.speed * slowMult;
    } else if (e.ranged) {
      if (dist < 76) {
        // Skirmisher kites away if player gets too close
        moveX = -nx * e.speed * 0.78 * slowMult;
        moveY = -ny * e.speed * 0.78 * slowMult;
      } else if (dist < 145) {
        // Mid-range tangential strafe
        const sgn = e.flankSign || 1;
        moveX = -ny * sgn * e.speed * 0.48 * slowMult;
        moveY = nx * sgn * e.speed * 0.48 * slowMult;
      }
      if (e.shootCd < 0.38 && dist < 210) e.windupGlow = true;
    }

    e.x += (moveX + e.vx) * dt;
    e.y += (moveY + e.vy) * dt;
    e.vx *= Math.pow(0.06, dt);
    e.vy *= Math.pow(0.06, dt);
    e.flip = dx < 0;

    if (e.ranged && dist < 210) {
      e.shootCd -= dt;
      if (e.shootCd <= 0) {
        e.shootCd = 2.6;
        e.attackAnim = 0.3;
        e.lungeAngle = Math.atan2(dy, dx);
        state.enemyBullets.push({
          x: e.x,
          y: e.y - 10,
          vx: Math.cos(e.lungeAngle) * 90,
          vy: Math.sin(e.lungeAngle) * 90,
          radius: 4,
          dmg: 11,
          life: 2.8,
          color: hex("#7aff6b"),
        });
      }
    }

    if (e.boss) {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0) {
        runBossAttack(e);
        e.attackTimer = e.bossDef.attackCd;
      }
    }

    // O(1) Spatial-Hash Neighbor Separation (eliminates enemy clumping!)
    const sepList = enemyGrid.queryRadius(e.x, e.y, e.radius * 2.2, _gridBuf);
    for (let j = 0; j < sepList.length; j++) {
      const o = sepList[j];
      if (o === e || o.dead || o.isCrystal || o.isPortal) continue;
      const sx = e.x - o.x;
      const sy = e.y - o.y;
      const sd = Math.hypot(sx, sy);
      const minD = (e.radius + o.radius) * 0.96;
      if (sd > 0.01 && sd < minD) {
        const push = (minD - sd) * 0.24;
        e.x += (sx / sd) * push;
        e.y += (sy / sd) * push;
      }
    }

    // Melee lunge attack animation + contact damage
    if (dist < e.radius + 14 && e.meleeCd <= 0) {
      e.attackAnim = 0.32;
      e.lungeAngle = Math.atan2(dy, dx);
      e.meleeCd = 0.85;
    }
    if (dist < e.radius + 8 && p.invuln <= 0) {
      hurtPlayer(e.dmg);
    }
  }

  // Pickups
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const it = state.pickups[i];
    const dx = p.x - it.x;
    const dy = p.y - it.y;
    const dist = Math.hypot(dx, dy);
    if (it.magnetized || dist < (it.kind === "chest" ? 30 : p.pickupRadius)) {
      const pullSpd = it.magnetized ? 340 : 215;
      it.x += (dx / (dist || 1)) * pullSpd * dt;
      it.y += (dy / (dist || 1)) * pullSpd * dt;
    }
    if (dist < 13) {
      if (it.kind === "chest") {
        healPlayer(45);
        spawnFx(FX_MODS.healAoe, { x: p.x, y: p.y }, false);
        sfx.levelUp();
        openLevelUp(true);
      } else if (it.kind === "magnet") {
        sfx.magnet();
        addFloatText(p.x, p.y - 26, "🧲 全屏经验吸附!", "#7ce6ff", true);
        for (const pk of state.pickups) {
          if (pk.kind === "xp") pk.magnetized = true;
        }
      } else if (it.kind === "bomb") {
        sfx.bomb();
        feel.feedback("large", settings);
        spawnFx(FX_MODS.plasmaExplosion, { x: p.x, y: p.y }, false);
        addFloatText(p.x, p.y - 28, "💣 秘境星爆清屏!", "#ffaa55", true);
        for (const en of state.enemies) {
          if (en.dead || en.isCrystal || en.isPortal) continue;
          if (Math.hypot(en.x - p.x, en.y - p.y) < 260) {
            applyDirectDamage(en, en.boss ? Math.round(en.maxHp * 0.14) : 9999, "#ffd966", true);
          }
        }
      } else if (it.kind === "heart") {
        healPlayer(it.value);
        addFloatText(p.x, p.y - 20, `+${it.value} HP`, "#7effa8", false);
        sfx.holy();
      } else {
        p.xp += it.value;
        sfx.xp();
        if (state.time - lastCollectTime > 0.16) {
          lastCollectTime = state.time;
          spawnFx(FX_MODS.collectBurst, { x: p.x, y: p.y - 6 }, true);
        }
        if (p.xp >= p.xpNeed && state.mode === "playing") {
          p.xp -= p.xpNeed;
          p.level++;
          p.xpNeed = Math.round(p.xpNeed * 1.36 + 6);
          spawnFx(FX_MODS.levelUp, { x: p.x, y: p.y }, false);
          sfx.levelUp();
          openLevelUp(false);
        }
      }
      state.pickups.splice(i, 1);
    }
  }

  // Update pixelfx instances, weather (throttled), transitions
  for (let i = state.fxList.length - 1; i >= 0; i--) {
    const f = state.fxList[i];
    f.inst.update(dt);
    if (f.inst.done()) state.fxList.splice(i, 1);
  }
  if (state.weatherFx && weatherMode > 0) state.weatherFx.update(dt);
  if (state.transitionFx) {
    state.transitionFx.update(dt);
    if (state.transitionFx.done()) state.transitionFx = null;
  }

  // Floating Text (pooled)
  for (let i = state.texts.length - 1; i >= 0; i--) {
    const t = state.texts[i];
    t.life -= dt;
    t.y -= (t.big ? 24 : 18) * dt;
    if (t.life <= 0) {
      _textPool.push(state.texts[i]);
      state.texts.splice(i, 1);
    }
  }

  // Throttle DOM HUD updates to 10Hz to eliminate layout thrashing
  hudTimer -= dt;
  if (hudTimer <= 0) {
    hudTimer = 0.1;
    updateHud();
  }
}

// ---- Render Loop ----
function render() {
  const shakeMult = SHAKE_PRESETS[settings.shakeLevel]?.mult ?? 0.55;
  const sh = feel.getShakeOffset(shakeMult);
  frame.ox = Math.floor(state.camX + sh.x);
  frame.oy = Math.floor(state.camY + sh.y);

  const biomeIdx = state.runMode === "endless"
    ? Math.min(7, Math.floor((state.wave - 1) / 2))
    : (state.chapter?.biome ?? 0);
  renderFloor(bgBuf, LOW_W, LOW_H, frame.ox, frame.oy, biomeIdx);
  clearFrame(frame);

  const painter = painterFor(frame);
  for (const z of state.telegraphs) drawTelegraph(painter, z, state.time);
  for (const f of state.fxList) f.inst.draw(frame, "back");
  for (const it of state.pickups) drawPickup(painter, it, state.time);

  const actors = [...state.enemies];
  if (state.player) actors.push({ isHero: true, y: state.player.y });
  actors.sort((a, b) => a.y - b.y);
  const nbActors = [];
  for (const a of actors) {
    if (a.isHero) {
      if (state.player.hp > 0 && (hasHeroAnimSheet(state.player.classId) || hasNbSprite(`hero_${state.player.classId}`))) nbActors.push(a);
      else drawHero(frame, painter, state.player, state.time);
    } else if (a.isPortal) {
      drawVoidPortal(frame, painter, a, state.time);
    } else if (a.isCrystal) {
      drawBreakableCrystal(painter, a, state.time);
    } else if (hasAnimatedEnemy(a.spriteKey || a.type) || hasNbSprite(a.spriteKey || a.type)) {
      nbActors.push(a);
    } else {
      drawEnemy(frame, painter, a, state.time);
    }
  }

  for (const b of state.enemyBullets) drawEnemyBullet(painter, b);
  for (const f of state.fxList) f.inst.draw(frame, "front");

  if (state.player && state.mode === "playing") {
    drawCrosshair(painter, state.player.aimWorldX, state.player.aimWorldY, manualAim);
  }

  composite(frame, imgData.data, bgBuf, 1.15);
  lctx.putImageData(imgData, 0, 0);

  dctx.imageSmoothingEnabled = false;
  dctx.drawImage(lowCanvas, 0, 0, displayCanvas.width, displayCanvas.height);

  // Draw sparse chapter landmark props from prop-atlas.png (purely visual)
  drawBiomeProps(dctx, frame.ox, frame.oy, SCALE, biomeIdx);

  // Draw 5.0 World Events (Merchant / Shrine / ChestZone / Biome Mechanics) & Death Ghosts
  for (let i = 0; i < (state.worldEvents || []).length; i++) {
    drawWorldEvent(dctx, state.worldEvents[i], frame.ox, frame.oy, SCALE, state.time);
  }
  for (let i = 0; i < (state.deathGhosts || []).length; i++) {
    drawDeathGhost(dctx, state.deathGhosts[i], frame.ox, frame.oy, SCALE, state.time);
  }

  // Draw crisp HD Nano Banana 3 heroes (48-frame sheets + 12-frame sprint) & animated monsters/bosses on displayCanvas!
  for (const a of nbActors) {
    if (a.isHero) {
      if (!drawAnimatedHero(dctx, state.player, frame.ox, frame.oy, SCALE, state.time)) {
        drawNbHero(dctx, state.player, frame.ox, frame.oy, SCALE, state.time);
      }
    } else drawNbEnemy(dctx, a, frame.ox, frame.oy, SCALE, state.time);
  }
  drawSpriteFx(dctx, frame.ox, frame.oy, SCALE, 0.016);

  // Crisp AI Telegraph overlays (Charger rush line + Skirmisher cast ring; readable even with reduceFlash)
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.dead) continue;
    if (e.chargeState === "windup") {
      const sx = (e.x - frame.ox) * SCALE;
      const sy = (e.y - 6 - frame.oy) * SCALE;
      const ex = sx + e.chargeDirX * 110 * SCALE;
      const ey = sy + e.chargeDirY * 110 * SCALE;
      dctx.save();
      dctx.strokeStyle = settings.reduceFlash ? "rgba(255, 110, 120, 0.72)" : "rgba(255, 68, 92, 0.92)";
      dctx.lineWidth = 3;
      dctx.setLineDash([8, 6]);
      dctx.beginPath();
      dctx.moveTo(sx, sy);
      dctx.lineTo(ex, ey);
      dctx.stroke();
      dctx.restore();
    } else if (e.windupGlow) {
      const sx = (e.x - frame.ox) * SCALE;
      const sy = (e.y - 8 - frame.oy) * SCALE;
      dctx.save();
      dctx.strokeStyle = "rgba(130, 255, 120, 0.75)";
      dctx.lineWidth = 2;
      dctx.beginPath();
      dctx.arc(sx, sy, (e.radius + 4) * SCALE, 0, Math.PI * 2);
      dctx.stroke();
      dctx.restore();
    }
  }

  // Full-screen 320x180 -> display weather (respects perf preset + thermal auto-throttle!)
  const allowWeather = PERF_PRESETS[settings.perfTier]?.allowWeather && !thermalThrottle;
  if ((state.weatherFx && weatherMode > 0 && allowWeather) || state.transitionFx) {
    weatherFrameSkip = (weatherFrameSkip + 1) % Math.max(1, WEATHER_SKIP_INTERVAL);
    if (state.transitionFx || weatherFrameSkip === 0) {
      clearFrame(screenFrame);
      if (state.weatherFx && weatherMode > 0 && allowWeather) state.weatherFx.draw(screenFrame, "front");
      if (state.transitionFx) state.transitionFx.draw(screenFrame, "front");
      composite(screenFrame, screenImgData.data, null, 0.7);
      sctx.putImageData(screenImgData, 0, 0);
    }
    dctx.save();
    dctx.globalAlpha = state.transitionFx ? 1 : weatherMode === 1 ? 0.32 : 0.62;
    dctx.drawImage(screenCanvas, 0, 0, displayCanvas.width, displayCanvas.height);
    dctx.restore();
  }

  dctx.textAlign = "center";
  for (const t of state.texts) {
    const sx = (t.x - frame.ox) * SCALE;
    const sy = (t.y - frame.oy) * SCALE;
    const alpha = Math.min(1, t.life / (t.maxLife * 0.45));
    dctx.globalAlpha = alpha;
    dctx.font = t.big ? '900 20px "Segoe UI", "Microsoft YaHei", sans-serif' : '800 13px "Segoe UI", sans-serif';
    dctx.lineWidth = t.big ? 4 : 3;
    dctx.strokeStyle = "#100a1a";
    dctx.strokeText(t.text, sx, sy);
    dctx.fillStyle = t.color;
    dctx.fillText(t.text, sx, sy);
  }
  dctx.globalAlpha = 1;

  // Off-screen Void Portal directional indicator arrow
  if (state.activePortal && !state.activePortal.dead && state.player) {
    const pt = state.activePortal;
    const sx = (pt.x - frame.ox) * SCALE;
    const sy = (pt.y - frame.oy) * SCALE;
    const W = displayCanvas.width;
    const H = displayCanvas.height;
    if (sx < 16 || sx > W - 16 || sy < 16 || sy > H - 16) {
      const ang = Math.atan2(sy - H / 2, sx - W / 2);
      const pad = 34;
      const ax = Math.max(pad, Math.min(W - pad, W / 2 + Math.cos(ang) * (W / 2 - pad)));
      const ay = Math.max(pad + 34, Math.min(H - pad - 24, H / 2 + Math.sin(ang) * (H / 2 - pad)));
      dctx.save();
      dctx.translate(ax, ay);
      dctx.rotate(ang);
      dctx.fillStyle = "#e08aff";
      dctx.strokeStyle = "#160824";
      dctx.lineWidth = 3;
      dctx.beginPath();
      dctx.moveTo(12, 0);
      dctx.lineTo(-8, -8);
      dctx.lineTo(-4, 0);
      dctx.lineTo(-8, 8);
      dctx.closePath();
      dctx.fill();
      dctx.stroke();
      dctx.restore();
      const distM = Math.round(Math.hypot(pt.x - state.player.x, pt.y - state.player.y) / 10);
      dctx.font = '800 11px "Segoe UI", sans-serif';
      dctx.textAlign = "center";
      dctx.strokeStyle = "#120720";
      dctx.lineWidth = 3;
      const lbl = `🌀 ${distM}m · ${Math.ceil(pt.portalTimer)}s`;
      dctx.strokeText(lbl, ax, ay + 20);
      dctx.fillStyle = "#f2c6ff";
      dctx.fillText(lbl, ax, ay + 20);
    }
  }
}

// ---- HUD & Modals ----
function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return `${m}:${s}`;
}

function setTextDirty(key, el, val) {
  if (hudCache[key] !== val) {
    hudCache[key] = val;
    el.textContent = val;
  }
}

function setWidthDirty(key, el, pctStr) {
  if (hudCache[key] !== pctStr) {
    hudCache[key] = pctStr;
    el.style.width = pctStr;
  }
}

function updateHud() {
  const p = state.player;
  if (!p) return;
  const shieldStr = p.shield > 0 ? ` (+${Math.ceil(p.shield)}🛡️)` : "";
  const hpPct = `${Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)).toFixed(1)}%`;
  setTextDirty("hpText", hpText, `${Math.ceil(p.hp)} / ${p.maxHp}${shieldStr}`);
  setWidthDirty("hpFill", hpFill, hpPct);
  if (hpTrail) setWidthDirty("hpTrail", hpTrail, hpPct);
  setWidthDirty("shieldFill", shieldFill, `${Math.min(100, (p.shield / p.maxHp) * 100).toFixed(1)}%`);

  // Low-HP pulsing edge vignette (<30% HP)
  if (lowHpVignette) {
    const isLow = p.hp > 0 && p.hp / p.maxHp < 0.3 && state.mode === "playing";
    if (hudCache.lowHp !== isLow) {
      hudCache.lowHp = isLow;
      lowHpVignette.classList.toggle("hidden", !isLow);
    }
  }

  setTextDirty("lvText", lvText, `LV. ${p.level}`);
  setTextDirty("xpText", xpText, `${p.xp} / ${p.xpNeed}`);
  setWidthDirty("xpFill", xpFill, `${Math.min(100, (p.xp / p.xpNeed) * 100).toFixed(1)}%`);
  setTextDirty("timerText", timerText, formatTime(state.time));
  setTextDirty("waveText", waveText, `${state.wave}`);
  setTextDirty("killText", killText, `${state.kills}`);
  setTextDirty("reactText", reactText, `${state.reactions}`);
  setTextDirty("stardustRunText", stardustRunText, `${state.stardustRun}`);
  if (goldText) setTextDirty("goldText", goldText, `${state.gold || 0}`);
  setTextDirty("dashStatus", dashStatus, p.dashCd <= 0 ? "闪现就绪" : `冷却 ${p.dashCd.toFixed(1)}s`);
  setTextDirty("wildStatus", wildStatus, p.wildCd <= 0 ? "244随机秘术" : `冷却 ${p.wildCd.toFixed(1)}s`);
  const ultPct = Math.floor(p.ultCharge || 0);
  if (ultStatus) setTextDirty("ultStatus", ultStatus, ultPct >= 100 ? "🌟 奥义就绪!" : `奥义 ${ultPct}%`);
  if (tbtnUlt && tbtnUltCd) {
    const ready = ultPct >= 100;
    tbtnUlt.classList.toggle("ult-ready", ready);
    tbtnUltCd.classList.toggle("hidden", ready);
    if (!ready) setTextDirty("tUltCd", tbtnUltCd, `${ultPct}%`);
  }

  // Mobile Touch Cooldown Overlays + Ready Pulse
  const dashOnCd = p.dashCd > 0.05;
  if (tbtnDashCd) {
    tbtnDashCd.classList.toggle("hidden", !dashOnCd);
    tbtnDash.classList.toggle("on-cd", dashOnCd);
    if (dashOnCd) setTextDirty("tDashCd", tbtnDashCd, `${p.dashCd.toFixed(1)}s`);
    else if (prevDashOnCd) {
      tbtnDash.classList.add("ready-flash");
      setTimeout(() => tbtnDash.classList.remove("ready-flash"), 360);
    }
    prevDashOnCd = dashOnCd;
  }
  const wildOnCd = p.wildCd > 0.05;
  if (tbtnWildCd) {
    tbtnWildCd.classList.toggle("hidden", !wildOnCd);
    tbtnWild.classList.toggle("on-cd", wildOnCd);
    if (wildOnCd) setTextDirty("tWildCd", tbtnWildCd, `${p.wildCd.toFixed(1)}s`);
    else if (prevWildOnCd) {
      tbtnWild.classList.add("ready-flash");
      setTimeout(() => tbtnWild.classList.remove("ready-flash"), 360);
    }
    prevWildOnCd = wildOnCd;
  }

  const showCombo = state.combo >= 5;
  if (hudCache.showCombo !== showCombo) {
    hudCache.showCombo = showCombo;
    comboPill.classList.toggle("hidden", !showCombo);
  }
  if (showCombo) {
    const isFrenzy = state.frenzyTimer > 0;
    if (hudCache.isFrenzy !== isFrenzy) {
      hudCache.isFrenzy = isFrenzy;
      comboPill.classList.toggle("frenzy", isFrenzy);
    }
    setTextDirty("comboCount", comboCountEl, `${state.combo}`);
  }

  const showPortal = !!(state.activePortal && !state.activePortal.dead);
  if (hudCache.showPortal !== showPortal) {
    hudCache.showPortal = showPortal;
    portalBar.classList.toggle("hidden", !showPortal);
  }
  if (showPortal) {
    setTextDirty(
      "portalTimer",
      portalTimerText,
      `${Math.max(0, Math.ceil(state.activePortal.portalTimer))}s · HP ${Math.max(0, Math.ceil(state.activePortal.hp))}`
    );
    setWidthDirty("portalFill", portalFill, `${Math.max(0, (state.activePortal.hp / state.activePortal.maxHp) * 100).toFixed(1)}%`);
  }

  if (state.activeBoss) {
    const b = state.activeBoss;
    if (hudCache.bossCdState !== "BOSS") {
      hudCache.bossCdState = "BOSS";
      bossCountdown.innerHTML = `<b style="color:#ff6b81">BOSS</b>`;
    }
    setTextDirty("bossHpText", bossHpText, `${Math.max(0, Math.ceil(b.hp))} / ${b.maxHp}`);
    setWidthDirty("bossFill", bossFill, `${Math.max(0, (b.hp / b.maxHp) * 100).toFixed(1)}%`);
  } else {
    const rem = Math.max(0, Math.ceil(state.nextBossTime - state.time));
    const cdKey = `cd_${rem}`;
    if (hudCache.bossCdState !== cdKey) {
      hudCache.bossCdState = cdKey;
      bossCountdown.innerHTML = `👑<b>${rem}s</b>`;
    }
  }

  const allSlots = [...p.spells, ...p.customSpells, ...p.evolutions];
  for (let i = 0; i < allSlots.length; i++) {
    const s = allSlots[i];
    const bar = spellCdBars[i];
    if (bar && s.maxCd) {
      const pct = `${Math.max(0, Math.min(100, (1 - s.cd / s.maxCd) * 100)).toFixed(0)}%`;
      if (bar._lastW !== pct) {
        bar._lastW = pct;
        bar.style.width = pct;
      }
    }
  }
}

function spellIconHtml(id, fallbackEmoji) {
  const def = SPELL_DEFS[id] || EVOLUTION_DEFS.find((e) => e.id === id);
  const src = def?.iconImg ? `${import.meta.env.BASE_URL}${def.iconImg}` : `${import.meta.env.BASE_URL}art/icons/${id}.png`;
  return `<img class="spell-icon-img" src="${src}" alt="" onerror="this.outerHTML='<span class=\\'spell-icon\\'>${fallbackEmoji}</span>'" />`;
}

function rebuildSpellBar() {
  spellBar.innerHTML = "";
  for (const s of state.player.spells) {
    const def = SPELL_DEFS[s.id];
    const el = document.createElement("div");
    el.className = "spell-slot";
    el.style.color = def.color;
    el.style.borderColor = `${def.color}55`;
    el.innerHTML = `
      ${spellIconHtml(s.id, def.icon)}
      <div class="spell-meta">
        <span class="spell-name">${def.name}</span>
        <span class="spell-lv">Lv.${s.lv}${s.lv >= def.maxLv ? " MAX" : ""}</span>
      </div>
      <div class="cd-bar" style="width:100%"></div>
    `;
    spellBar.appendChild(el);
  }
  for (const cs of state.player.customSpells) {
    const entry = FX_BY_ID.get(cs.id);
    if (!entry) continue;
    const el = document.createElement("div");
    el.className = "spell-slot";
    el.style.color = entry.color;
    el.style.borderColor = `${entry.color}66`;
    el.innerHTML = `
      <span class="spell-icon">${entry.icon}</span>
      <div class="spell-meta">
        <span class="spell-name">${entry.displayName}</span>
        <span class="spell-lv">魔典 Lv.${cs.lv}</span>
      </div>
      <div class="cd-bar" style="width:100%"></div>
    `;
    spellBar.appendChild(el);
  }
  for (const evo of state.player.evolutions) {
    const el = document.createElement("div");
    el.className = "spell-slot evo";
    el.style.color = evo.color;
    el.style.borderColor = `${evo.color}99`;
    el.innerHTML = `
      ${spellIconHtml(evo.id, evo.icon)}
      <div class="spell-meta">
        <span class="spell-name">${evo.name.replace(/^.+?\s/, "")}</span>
        <span class="spell-lv">融合终极技</span>
      </div>
      <div class="cd-bar" style="width:100%"></div>
    `;
    spellBar.appendChild(el);
  }
  spellCdBars = Array.from(spellBar.querySelectorAll(".cd-bar"));
}

// ---- 244-FX Grimoire Modal ----
let activeCat = "all";

function openGrimoire() {
  if (state.mode === "playing") state.mode = "paused";
  pauseOverlay.classList.add("hidden");
  grimoireOverlay.classList.remove("hidden");
  grimoireTitle.textContent = `244 全特效魔典 (已收录 ${ALL_FX_LIST.length} 个 pixelfx)`;
  renderGrimoireCats();
  renderGrimoireList();
}

function closeGrimoire() {
  grimoireOverlay.classList.add("hidden");
  if (state.player && state.player.hp > 0) state.mode = "playing";
}

function renderGrimoireCats() {
  grimoireCats.innerHTML = "";
  const makePill = (id, label) => {
    const b = document.createElement("button");
    b.className = `cat-pill${activeCat === id ? " active" : ""}`;
    b.textContent = label;
    b.addEventListener("click", () => {
      activeCat = id;
      renderGrimoireCats();
      renderGrimoireList();
    });
    grimoireCats.appendChild(b);
  };
  makePill("all", `全部 (${ALL_FX_LIST.length})`);
  for (const [cat, info] of Object.entries(CATEGORY_INFO)) {
    const count = ALL_FX_LIST.filter((e) => e.cat === cat).length;
    if (count > 0) makePill(cat, `${info.icon}${info.label}(${count})`);
  }
}

function renderGrimoireList() {
  const q = grimoireSearch.value.trim().toLowerCase();
  const filtered = ALL_FX_LIST.filter((e) => {
    if (activeCat !== "all" && e.cat !== activeCat) return false;
    if (q && !(e.searchText || e.id.toLowerCase()).includes(q)) return false;
    return true;
  });

  grimoireList.innerHTML = "";
  for (const e of filtered) {
    const card = document.createElement("div");
    card.className = "fx-item";
    const equipped = state.player?.customSpells.some((cs) => cs.id === e.id);
    card.innerHTML = `
      <div class="fx-item-head">
        <span class="fx-item-name" title="${e.id}">${e.icon} ${e.displayName}</span>
      </div>
      <div class="fx-item-cat">${CATEGORY_INFO[e.cat]?.label || e.cat} · ${e.id}</div>
      <div class="fx-item-btns">
        <button class="mini-btn cast">立即释放</button>
        ${e.combat ? `<button class="mini-btn equip">${equipped ? "已装备" : "装备自动放"}</button>` : ""}
      </div>
    `;
    card.querySelector(".cast").addEventListener("click", () => {
      closeGrimoire();
      castCatalogFx(e.id, state.player?.level || 1, true);
    });
    const eqBtn = card.querySelector(".equip");
    if (eqBtn) {
      eqBtn.addEventListener("click", () => {
        if (!state.player) return;
        const idx = state.player.customSpells.findIndex((cs) => cs.id === e.id);
        if (idx !== -1) {
          state.player.customSpells.splice(idx, 1);
        } else {
          if (state.player.customSpells.length >= 6) state.player.customSpells.shift();
          state.player.customSpells.push({ id: e.id, lv: 1, baseCd: 2.1, cd: 0.3 });
          loadFxMod(e.id);
        }
        rebuildSpellBar();
        renderGrimoireList();
      });
    }
    grimoireList.appendChild(card);
  }
}

grimoireSearch.addEventListener("input", renderGrimoireList);

// ---- Level Up Modal ----
function openLevelUp(fromBossChest = false) {
  state.mode = "levelup";
  state.lastLevelupChest = fromBossChest;
  levelupOverlay.classList.remove("hidden");
  levelupBadge.textContent = fromBossChest ? "🏆 稀有宝箱奖励" : "LEVEL UP!";
  levelupTitle.textContent = fromBossChest ? "选择一项史诗强化" : "选择一项强化";
  upgradeGrid.innerHTML = "";
  const p = state.player;
  btnReroll.textContent = `🎲 刷新选项 (剩余 ${p.rerollsLeft})`;
  btnReroll.disabled = p.rerollsLeft <= 0;
  const evoPool = [];
  const pool = [];

  for (const evo of EVOLUTION_DEFS) {
    if (p.evolutions.some((e) => e.id === evo.id)) continue;
    if (evo.requires.every((reqId) => p.spells.some((sp) => sp.id === reqId && sp.lv >= 2))) {
      evoPool.push({
        isEvo: true,
        icon: evo.icon,
        title: evo.name,
        tag: evo.tag,
        color: evo.color,
        desc: evo.desc,
        pick: () => {
          p.evolutions.push({ ...evo, cd: 0.4 });
          rebuildSpellBar();
        },
      });
    }
  }

  const getSynergyHint = (spellId) => {
    for (const evo of EVOLUTION_DEFS) {
      if (p.evolutions.some((e) => e.id === evo.id)) continue;
      if (!evo.requires.includes(spellId)) continue;
      const partnerId = evo.requires.find((r) => r !== spellId);
      if (p.spells.some((sp) => sp.id === partnerId)) {
        const partnerName = SPELL_DEFS[partnerId]?.name || partnerId;
        return `✨ 可与【${partnerName}】融合为 ${evo.name}`;
      }
    }
    return "";
  };

  for (const s of p.spells) {
    const def = SPELL_DEFS[s.id];
    if (s.lv < def.maxLv) {
      pool.push({
        icon: def.icon,
        title: `${def.name} Lv.${s.lv + 1}`,
        tag: "法术升级",
        color: def.color,
        desc: def.upgradeDesc(s.lv + 1),
        synergy: getSynergyHint(s.id),
        pick: () => {
          s.lv++;
          rebuildSpellBar();
        },
      });
    }
  }

  for (const def of Object.values(SPELL_DEFS)) {
    if (!p.spells.some((s) => s.id === def.id)) {
      pool.push({
        icon: def.icon,
        title: def.name,
        tag: `新法术 · ${def.tag.split(" · ")[0]}`,
        color: def.color,
        desc: def.desc,
        synergy: getSynergyHint(def.id),
        pick: () => {
          p.spells.push({ id: def.id, lv: 1, cd: 0.25 });
          rebuildSpellBar();
        },
      });
    }
  }

  // Also inject 2 random combat spells from the 244-FX Grimoire!
  for (let i = 0; i < 2; i++) {
    const wild = pickRandomCombatFx();
    if (wild && !p.customSpells.some((cs) => cs.id === wild.id)) {
      pool.push({
        icon: wild.icon,
        title: `魔典·${wild.displayName}`,
        tag: `244特效库 · ${CATEGORY_INFO[wild.cat]?.label || wild.cat}`,
        color: wild.color,
        desc: `将 pixelfx 秘术【${wild.id}】加入自动施法栏，周期性释放并造成元素伤害！`,
        pick: () => {
          p.customSpells.push({ id: wild.id, lv: 1, baseCd: 2.0, cd: 0.25 });
          loadFxMod(wild.id);
          rebuildSpellBar();
        },
      });
    }
  }

  for (const pas of PASSIVE_UPGRADES) {
    pool.push({
      icon: pas.icon,
      title: pas.name,
      tag: pas.tag,
      color: pas.color,
      desc: pas.desc,
      pick: () => pas.apply(p),
    });
  }

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const choices = [...evoPool.slice(0, 1), ...pool].slice(0, 3);
  for (const c of choices) {
    const btn = document.createElement("button");
    const isRare = !c.isEvo && (c.tag.includes("被动") || c.tag.includes("244"));
    btn.className = `choice-card${c.isEvo ? " evo-card" : isRare ? " rare-card" : ""}`;
    btn.style.setProperty("--accent", c.color);
    btn.innerHTML = `
      <div class="card-head">
        <span class="card-icon">${c.icon}</span>
        <span class="card-tag">${c.tag}</span>
      </div>
      <div class="card-title">${c.title}</div>
      <div class="card-desc">${c.desc}</div>
      ${c.synergy ? `<div class="synergy-hint">${c.synergy}</div>` : ""}
    `;
    btn.addEventListener("click", () => {
      c.pick();
      levelupOverlay.classList.add("hidden");
      state.mode = "playing";
      modalNav.sync(true);
      updateHud();
    });
    upgradeGrid.appendChild(btn);
  }
  modalNav.sync(true);
}

function togglePause() {
  if (state.mode === "playing") {
    state.mode = "paused";
    pauseOverlay.classList.remove("hidden");
    if (lowHpVignette) lowHpVignette.classList.add("hidden");
    modalNav.sync(true);
  } else if (state.mode === "paused") {
    state.mode = "playing";
    pauseOverlay.classList.add("hidden");
    modalNav.sync(true);
    bgm.start(state.activeBoss ? "boss" : "normal");
  }
}

function finalizeRun(isVictory = false) {
  const mult = (isVictory ? 1.5 : 1) * (state.chapter?.stardustMult || 1) * (state.difficulty?.rewardMult || 1) * (1 + (state.player?.stardustBonus || 0));
  const bonus = Math.round(state.time / 15) + state.bossesKilled * 20;
  const earned = Math.max(5, Math.round((state.stardustRun + bonus) * mult));
  metaSave.stardust += earned;
  metaSave.totalStardustEarned += earned;
  metaSave.runs++;
  metaSave.totalKills = (metaSave.totalKills || 0) + state.kills;
  metaSave.totalReactions = (metaSave.totalReactions || 0) + state.reactions;
  metaSave.totalBosses = (metaSave.totalBosses || 0) + state.bossesKilled;
  metaSave.totalPortals = (metaSave.totalPortals || 0) + (state.portalsCleared || 0);
  metaSave.totalGold = (metaSave.totalGold || 0) + (state.goldEarned || 0);
  if (isVictory) {
    metaSave.victories++;
    if (state.chapter?.id && !(metaSave.clearedChapters || []).includes(state.chapter.id)) {
      metaSave.clearedChapters = [...(metaSave.clearedChapters || []), state.chapter.id];
    }
  }
  if (state.time > metaSave.bestTime) metaSave.bestTime = Math.floor(state.time);
  if (state.kills > metaSave.bestKills) metaSave.bestKills = state.kills;
  saveMeta(metaSave);
  clearRunCheckpoint();
  cloud.pushNow(metaSave, null);
  if (state.runMode === "daily") {
    const score = Math.round(state.kills * 10 + state.bossesKilled * 350 + state.time * 4 + (isVictory ? 1000 : 0));
    cloud.submitLeaderboard({
      date: state.daily?.date,
      heroId: state.player?.classId || "storm",
      score,
      timeSec: Math.floor(state.time),
      kills: state.kills,
      bosses: state.bossesKilled,
    }).catch(() => {});
  }
  updateMetaSummary();
  hub?.renderHub();
  return earned;
}

function openVictoryModal() {
  state.mode = "victory";
  levelupOverlay.classList.add("hidden");
  victoryOverlay.classList.remove("hidden");
  if (lowHpVignette) lowHpVignette.classList.add("hidden");
  modalNav.sync(true);
  sfx.levelUp();
  const estEarn = Math.round((state.stardustRun + Math.round(state.time / 15) + state.bossesKilled * 20) * 1.5);
  victoryStats.innerHTML = `
    <div class="stat-box"><div class="k">通关用时</div><div class="v">${formatTime(state.time)}</div></div>
    <div class="stat-box"><div class="k">击杀 Boss</div><div class="v">${state.bossesKilled}</div></div>
    <div class="stat-box"><div class="k">击败敌人</div><div class="v">${state.kills}</div></div>
    <div class="stat-box"><div class="k">凯旋星尘</div><div class="v" style="color:#ffe066">+${estEarn} ✨</div></div>
  `;
}

function triggerGameOver(isVictory = false) {
  state.mode = "gameover";
  bgm.stop();
  const earned = finalizeRun(isVictory);
  if (!isVictory) sfx.gameOver();
  victoryOverlay.classList.add("hidden");
  gameoverOverlay.classList.remove("hidden");
  if (lowHpVignette) lowHpVignette.classList.add("hidden");
  modalNav.sync(true);
  const banner = document.getElementById("gameover-banner");
  if (banner) banner.className = `ribbon-banner ${isVictory ? "crown-banner" : "skull-banner"}`;
  document.getElementById("gameover-badge").textContent = isVictory ? "秘境征服" : "魔力耗尽";
  document.getElementById("gameover-title").textContent = isVictory ? "凯旋归来 · 星尘 ×1.5 加成！" : "本局战绩结算";
  gameoverStats.innerHTML = `
    <div class="stat-box"><div class="k">⏳ 存活时间</div><div class="v">${formatTime(state.time)}</div></div>
    <div class="stat-box"><div class="k">💀 击杀 Boss</div><div class="v">${state.bossesKilled}</div></div>
    <div class="stat-box"><div class="k">🌀 击破传送门</div><div class="v">${state.portalsCleared}</div></div>
    <div class="stat-box"><div class="k">✨ 获得星尘</div><div class="v" style="color:#ffe066">+${earned} ✨</div></div>
  `;
}

function updateMetaSummary() {
  if (metaStardustVal) metaStardustVal.textContent = `${metaSave.stardust}`;
  if (talentStardustVal) talentStardustVal.textContent = `${metaSave.stardust}`;
  if (metaRecords) metaRecords.textContent = `通关 ${metaSave.victories} 次 · 最佳 ${formatTime(metaSave.bestTime)} · 最高 ${metaSave.bestKills} 杀`;
}

function renderTalentTree() {
  updateMetaSummary();
  talentGrid.innerHTML = "";
  for (const def of TALENT_DEFS) {
    const lv = metaSave.talents[def.id] || 0;
    const maxed = lv >= def.maxLv;
    const cost = getTalentCost(def, lv);
    const card = document.createElement("div");
    card.className = `talent-card${maxed ? " maxed" : ""}`;
    card.innerHTML = `
      <div class="talent-top">
        <div class="talent-name">${def.icon} ${def.name}</div>
        <div class="talent-lv">Lv.${lv} / ${def.maxLv}</div>
      </div>
      <div class="talent-desc">${def.desc(maxed ? lv : lv + 1)}</div>
    `;
    const btn = document.createElement("button");
    btn.className = "talent-buy-btn";
    btn.disabled = maxed || metaSave.stardust < cost;
    btn.textContent = maxed ? "✨ 已满级" : `升级 · 消耗 ${cost} ✨`;
    btn.addEventListener("click", () => {
      if (buyTalent(metaSave, def.id)) {
        sfx.levelUp();
        renderTalentTree();
      }
    });
    card.appendChild(btn);
    talentGrid.appendChild(card);
  }
}

// ---- 5.0 Sanctuary Hub Setup (replaces simple Start Screen) ----
let hub = null;
function initStartScreen() {
  hub = createHubController({
    getMeta: () => metaSave,
    setMeta: (m) => { metaSave = m; updateMetaSummary(); },
    bindHeroPortraitImg,
    formatTime,
    onStartRun: (cfg) => resetState(cfg),
    onResumeCheckpoint: (cp) => resumeFromCheckpoint(cp),
    onOpenGrimoire: () => openGrimoire(),
    onModalChanged: () => modalNav.sync(true),
  });
  try {
    const rawCp = localStorage.getItem("elemental_roguelike_cp_v1");
    if (rawCp) hub.setCheckpoint(JSON.parse(rawCp));
  } catch {}
  hub.renderHub();
}

btnReroll.addEventListener("click", () => {
  if (state.mode !== "levelup" || !state.player || state.player.rerollsLeft <= 0) return;
  state.player.rerollsLeft--;
  sfx.xp();
  openLevelUp(state.lastLevelupChest);
});

btnOpenTalents.addEventListener("click", () => {
  renderTalentTree();
  talentOverlay.classList.remove("hidden");
});
document.getElementById("btn-gameover-talents")?.addEventListener("click", () => {
  renderTalentTree();
  talentOverlay.classList.remove("hidden");
});
btnCloseTalents.addEventListener("click", () => talentOverlay.classList.add("hidden"));
btnResetTalents.addEventListener("click", () => {
  const refunded = resetAllTalents(metaSave);
  if (refunded > 0) {
    sfx.xp();
    renderTalentTree();
  }
});

btnVictoryExtract.addEventListener("click", () => triggerGameOver(true));
btnVictoryEndless.addEventListener("click", () => {
  state.endlessMode = true;
  victoryOverlay.classList.add("hidden");
  state.mode = "playing";
  addFloatText(state.player.x, state.player.y - 30, "♾️ 进入无尽狂暴模式！", "#ffd966", true);
});

// ---- Wire Buttons ----
btnAim.addEventListener("click", toggleAimMode);
btnWeather.addEventListener("click", toggleWeatherMode);
const btnFullscreen = document.getElementById("btn-fullscreen");
const toggleFullscreenAction = async () => {
  try {
    const doc = document;
    const root = document.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (root.requestFullscreen) await root.requestFullscreen();
      else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
      btnFullscreen.textContent = "🗗";
    } else {
      if (doc.exitFullscreen) await doc.exitFullscreen();
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
      btnFullscreen.textContent = "⛶";
    }
  } catch {
    // Ignore on browsers that disallow fullscreen (e.g. iOS Safari)
  }
};
btnFullscreen.addEventListener("click", toggleFullscreenAction);
document.getElementById("btn-weather-pause")?.addEventListener("click", toggleWeatherMode);
document.getElementById("btn-aim-pause")?.addEventListener("click", toggleAimMode);
document.getElementById("btn-fullscreen-pause")?.addEventListener("click", toggleFullscreenAction);
document.getElementById("btn-mute-pause")?.addEventListener("click", (e) => {
  setMuted(!isMuted());
  const muted = isMuted();
  e.currentTarget.textContent = muted ? "🔇 静音" : "🔊 音效";
  document.getElementById("btn-mute").textContent = muted ? "🔇" : "🔊";
});
document.addEventListener("fullscreenchange", () => {
  btnFullscreen.textContent = document.fullscreenElement ? "🗗" : "⛶";
});
document.getElementById("btn-grimoire").addEventListener("click", openGrimoire);
document.getElementById("btn-close-grimoire").addEventListener("click", closeGrimoire);
document.getElementById("btn-open-grimoire-pause").addEventListener("click", openGrimoire);
document.getElementById("btn-mute").addEventListener("click", (e) => {
  setMuted(!isMuted());
  e.currentTarget.textContent = isMuted() ? "🔇" : "🔊";
});
document.getElementById("btn-pause").addEventListener("click", togglePause);
document.getElementById("btn-resume").addEventListener("click", togglePause);
document.getElementById("btn-restart-pause").addEventListener("click", () => {
  pauseOverlay.classList.add("hidden");
  hudEl.classList.add("hidden");
  touchControls.classList.add("hidden");
  startOverlay.classList.remove("hidden");
  state.mode = "start";
  hub?.renderHub();
});
document.getElementById("btn-restart").addEventListener("click", () => {
  gameoverOverlay.classList.add("hidden");
  hudEl.classList.add("hidden");
  touchControls.classList.add("hidden");
  startOverlay.classList.remove("hidden");
  state.mode = "start";
  hub?.renderHub();
});

// ---- Grouped Pause Settings & Mobile Start-Screen Legend Toggle ----
function applySettings() {
  const preset = PERF_PRESETS[settings.perfTier] || PERF_PRESETS.balanced;
  MAX_FX = preset.maxFx;
  MAX_ENEMIES = preset.maxEnemies;
  TARGET_FRAME_MS = 1000 / preset.fps;
  WEATHER_SKIP_INTERVAL = preset.weatherSkip;

  for (const tier of ["eco", "balanced", "high"]) {
    const b = document.getElementById(`btn-perf-${tier}`);
    if (b) b.classList.toggle("active", settings.perfTier === tier);
  }
  const bShake = document.getElementById("btn-shake-pause");
  if (bShake) bShake.textContent = SHAKE_PRESETS[settings.shakeLevel]?.label || "📳 震屏:中";
  const bFlash = document.getElementById("btn-flash-pause");
  if (bFlash) bFlash.textContent = settings.reduceFlash ? "✨ 闪光:减弱" : "✨ 闪光:正常";
  if (lowHpVignette) lowHpVignette.classList.toggle("reduced", settings.reduceFlash);
  saveSettings(settings);
}
applySettings();

for (const tier of ["eco", "balanced", "high"]) {
  document.getElementById(`btn-perf-${tier}`)?.addEventListener("click", () => {
    settings.perfTier = tier;
    thermalThrottle = false;
    applySettings();
  });
}

document.getElementById("btn-shake-pause")?.addEventListener("click", () => {
  const order = ["high", "med", "off"];
  settings.shakeLevel = order[(order.indexOf(settings.shakeLevel) + 1) % order.length];
  applySettings();
});

document.getElementById("btn-flash-pause")?.addEventListener("click", () => {
  settings.reduceFlash = !settings.reduceFlash;
  applySettings();
});

const reactionLegendEl = document.getElementById("reaction-legend");
const btnToggleLegend = document.getElementById("btn-toggle-legend");
if (reactionLegendEl && IS_MOBILE) {
  reactionLegendEl.classList.add("mobile-collapsed");
}
btnToggleLegend?.addEventListener("click", () => {
  if (!reactionLegendEl) return;
  const collapsed = reactionLegendEl.classList.toggle("mobile-collapsed");
  btnToggleLegend.textContent = collapsed ? "⚗️ 元素反应 ▾" : "⚗️ 元素反应 ▴";
});

// ---- Main RAF Loop (Thermal-optimized: pauses rendering when idle/hidden + dynamic throttle!) ----
initStartScreen();
let lastTs = performance.now();
let lastDrawTs = 0;
let pageHidden = false;

document.addEventListener("visibilitychange", () => {
  pageHidden = document.hidden;
  if (pageHidden) {
    if (state.mode === "playing") {
      saveRunCheckpoint();
      togglePause();
    }
    bgm.stop();
  } else {
    lastTs = performance.now();
  }
});

// Render one crisp initial frame for background
render();

function loop(ts) {
  requestAnimationFrame(loop);
  if (pageHidden) return;

  // Throttle FPS according to active performance preset (30 / 45 / 60)
  const elapsedDraw = ts - lastDrawTs;
  if (elapsedDraw < TARGET_FRAME_MS - 1.5) return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;
  lastDrawTs = ts;

  if (state.mode === "playing") {
    const t0 = performance.now();
    update(dt);
    render();
    const workMs = performance.now() - t0;
    avgFrameMs = avgFrameMs * 0.92 + workMs * 0.08;
    if (!thermalThrottle && avgFrameMs > TARGET_FRAME_MS * 0.82) thermalThrottle = true;
    else if (thermalThrottle && avgFrameMs < TARGET_FRAME_MS * 0.45) thermalThrottle = false;
  } else {
    pollGamepad(dt);
  }
}
requestAnimationFrame(loop);
