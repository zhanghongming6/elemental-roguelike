// Meta-progression (Stardust Talent Tree + localStorage) & 6 Distinct Elemental Mage Classes

const STORAGE_KEY = "elemental_roguelike_meta_v2";

export const TALENT_DEFS = [
  {
    id: "vitality",
    name: "星辰体魄",
    icon: "❤️",
    color: "#ff6b8b",
    maxLv: 5,
    baseCost: 25,
    costStep: 20,
    desc: (lv) => `初始最大生命 +${lv * 18}（每级 +18）`,
  },
  {
    id: "might",
    name: "奥术增幅",
    icon: "💥",
    color: "#ff8c5a",
    maxLv: 5,
    baseCost: 30,
    costStep: 25,
    desc: (lv) => `所有法术伤害 +${lv * 8}%（每级 +8%）`,
  },
  {
    id: "haste",
    name: "时流共鸣",
    icon: "⏱️",
    color: "#7ce6ff",
    maxLv: 5,
    baseCost: 35,
    costStep: 25,
    desc: (lv) => `法术冷却缩减 +${lv * 5}%（每级 +5%）`,
  },
  {
    id: "crit",
    name: "元素会心",
    icon: "🎯",
    color: "#ffe45e",
    maxLv: 5,
    baseCost: 30,
    costStep: 25,
    desc: (lv) => `暴击率 +${lv * 5}%，暴击伤害 1.6×（每级 +5%）`,
  },
  {
    id: "swift",
    name: "星轨漫步",
    icon: "💨",
    color: "#7effa8",
    maxLv: 4,
    baseCost: 25,
    costStep: 20,
    desc: (lv) => `移速 +${lv * 5}%，拾取范围 +${lv * 12}%`,
  },
  {
    id: "reroll",
    name: "命运重塑",
    icon: "🎲",
    color: "#c78bff",
    maxLv: 3,
    baseCost: 40,
    costStep: 35,
    desc: (lv) => `每局升级额外刷新次数 +${lv}（基础 1 次）`,
  },
  {
    id: "revive",
    name: "不朽星魂",
    icon: "🪽",
    color: "#ffd97d",
    maxLv: 2,
    baseCost: 85,
    costStep: 95,
    desc: (lv) => `每局致命伤原地复活次数 +${lv}（回满 65% 血量并震飞敌人）`,
  },
];

export const HERO_CLASSES = [
  {
    id: "pyro",
    starterSpell: "fireball",
    name: "烈焰术士",
    title: "余烬掌控者",
    icon: "🔥",
    portrait: "art/hero-pyro.jpg",
    color: "#ff7b47",
    tag: "火系 · 伤害 +10%",
    passiveName: "余烬蔓延",
    passiveDesc: "燃烧中的敌人死亡时引爆火焰波，对周围造成伤害并扩散灼烧。",
    bonuses: { maxHp: 0, dmgMult: 0.1, speedMult: 0, areaMult: 0, pickupMult: 0, critChance: 0.04 },
    palette: {
      p: "#a82424",
      P: "#ff5c33",
      d: "#591111",
      r: "#d93b1c",
      R: "#ff9040",
      b: "#3b1721",
      B: "#6e2631",
      w: "#ffbe42",
      W: "#fff4b8",
      orb: "#ff6e30",
      orbMid: "#ff2e00",
    },
  },
  {
    id: "frost",
    starterSpell: "iceLance",
    name: "冰霜贤者",
    title: "永冬观测者",
    icon: "❄️",
    portrait: "art/hero-frost.jpg",
    color: "#6ce5ff",
    tag: "冰系 · 生命 +15",
    passiveName: "极寒脆化",
    passiveDesc: "处于冻结/减速状态的敌人承受额外 +25% 全来源易伤。",
    bonuses: { maxHp: 15, dmgMult: 0, speedMult: 0, areaMult: 0.05, pickupMult: 0, critChance: 0.03 },
    palette: {
      p: "#205d9c",
      P: "#6ed8ff",
      d: "#13325c",
      r: "#2c82c9",
      R: "#9bf2ff",
      b: "#172b4d",
      B: "#2d5285",
      w: "#8ef4ff",
      W: "#ffffff",
      orb: "#6ce5ff",
      orbMid: "#2998ff",
    },
  },
  {
    id: "storm",
    starterSpell: "lightning",
    name: "雷霆导师",
    title: "风暴唤雷者",
    icon: "⚡",
    portrait: "art/hero-storm.jpg",
    color: "#ffe45e",
    tag: "雷系 · 移速 +8%",
    passiveName: "超频迅雷",
    passiveDesc: "暴击率额外 +8%；每次触发暴击缩短所有法术当前冷却 0.25 秒。",
    bonuses: { maxHp: 0, dmgMult: 0, speedMult: 0.08, areaMult: 0, pickupMult: 0, critChance: 0.08 },
    palette: {
      p: "#4c2ca8",
      P: "#ffd84d",
      d: "#271461",
      r: "#5e3bd1",
      R: "#ffe97a",
      b: "#21194a",
      B: "#3e2f7d",
      w: "#ffe45e",
      W: "#fffbe0",
      orb: "#ffe45e",
      orbMid: "#b56cff",
    },
  },
  {
    id: "arcane",
    starterSpell: "arcaneMissiles",
    name: "奥术星使",
    title: "星界织法者",
    icon: "✨",
    portrait: "art/hero-arcane.jpg",
    color: "#c78bff",
    tag: "奥术 · 范围 +15%",
    passiveName: "星界回响",
    passiveDesc: "每累计施放 4 次自动法术，额外发射 2 枚追踪奥术星弹轰击最近敌人。",
    bonuses: { maxHp: 0, dmgMult: 0.04, speedMult: 0, areaMult: 0.15, pickupMult: 0, critChance: 0.04 },
    palette: {
      p: "#4d32b8",
      P: "#b380ff",
      d: "#2c1d6b",
      r: "#9636c9",
      R: "#f08cff",
      b: "#26204d",
      B: "#4b3c96",
      w: "#e29cff",
      W: "#ffffff",
      orb: "#d38aff",
      orbMid: "#7d4dff",
    },
  },
  {
    id: "holy",
    starterSpell: "holySmite",
    name: "圣光牧师",
    title: "晨曦代行者",
    icon: "☀️",
    portrait: "art/hero-holy.jpg",
    color: "#ffd97d",
    tag: "圣光 · 生命 +25",
    passiveName: "圣光壁垒",
    passiveDesc: "溢出最大生命的治疗量自动转化为圣光护盾（上限 40 点），吸收伤害。",
    bonuses: { maxHp: 25, dmgMult: 0, speedMult: 0, areaMult: 0.05, pickupMult: 0, critChance: 0.02 },
    palette: {
      p: "#d4c8b4",
      P: "#fff8e8",
      d: "#827462",
      r: "#e8b43c",
      R: "#fff099",
      b: "#4a4354",
      B: "#7d728a",
      w: "#ffe875",
      W: "#ffffff",
      orb: "#ffe270",
      orbMid: "#ffaa33",
    },
  },
  {
    id: "venom",
    starterSpell: "poisonThorns",
    name: "剧毒德鲁伊",
    title: "荆棘共生者",
    icon: "🌿",
    portrait: "art/hero-venom.jpg",
    color: "#6eff7a",
    tag: "自然 · 拾取 +25%",
    passiveName: "汲毒共生",
    passiveDesc: "中毒敌人死亡时 35% 概率绽放毒雾传染周围，并为你回复 3 点生命。",
    bonuses: { maxHp: 10, dmgMult: 0, speedMult: 0.04, areaMult: 0, pickupMult: 0.25, critChance: 0.03 },
    palette: {
      p: "#1c6b3d",
      P: "#5be37d",
      d: "#0f3d23",
      r: "#2e8f44",
      R: "#94ff7a",
      b: "#173326",
      B: "#29593e",
      w: "#8cff66",
      W: "#ecffd9",
      orb: "#6eff7a",
      orbMid: "#1fc456",
    },
  },
  {
    id: "lunar",
    starterSpell: "shadowVoid",
    name: "月影祭司",
    title: "银月织梦者",
    icon: "🌙",
    portrait: "art/hero-lunar.png",
    color: "#c4b5fd",
    tag: "月影 · 暴击 +10%",
    passiveName: "月蚀汲魂",
    passiveDesc: "暴击率 +10%、范围 +10%；击杀敌人时 30% 概率回复 3 点生命并额外充能 4% 奥义。",
    bonuses: { maxHp: 5, dmgMult: 0.06, speedMult: 0.05, areaMult: 0.1, pickupMult: 0.1, critChance: 0.1 },
    palette: {
      p: "#3b2e73",
      P: "#a78bfa",
      d: "#1e1642",
      r: "#6d52c7",
      R: "#ddd6fe",
      b: "#1d1838",
      B: "#433878",
      w: "#e0e7ff",
      W: "#ffffff",
      orb: "#c4b5fd",
      orbMid: "#818cf8",
    },
  },
];

export function getHeroClass(id) {
  return HERO_CLASSES.find((h) => h.id === id) || HERO_CLASSES[0];
}

function defaultSave() {
  const talents = {};
  for (const t of TALENT_DEFS) talents[t.id] = 0;
  return {
    stardust: 0,
    totalStardustEarned: 0,
    runs: 0,
    victories: 0,
    bestTime: 0,
    bestKills: 0,
    totalKills: 0,
    totalReactions: 0,
    totalBosses: 0,
    totalPortals: 0,
    totalGold: 0,
    clearedChapters: [],
    unlockedRelics: ["ember_core", "chrono_sand", "aegis_charm"],
    equippedRelics: ["ember_core"],
    claimedQuests: [],
    bestiary: {},
    selectedHero: "storm",
    selectedChapter: "ch1_shadow",
    selectedDifficulty: "normal",
    selectedMode: "chapter",
    talents,
    updatedAt: 0,
  };
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const base = defaultSave();
    return {
      ...base,
      ...parsed,
      talents: { ...base.talents, ...(parsed.talents || {}) },
      clearedChapters: Array.isArray(parsed.clearedChapters) ? parsed.clearedChapters : [],
      unlockedRelics: Array.isArray(parsed.unlockedRelics)
        ? Array.from(new Set([...base.unlockedRelics, ...parsed.unlockedRelics]))
        : base.unlockedRelics,
      equippedRelics: Array.isArray(parsed.equippedRelics) ? parsed.equippedRelics.slice(0, 2) : base.equippedRelics,
      claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : [],
      bestiary: parsed.bestiary && typeof parsed.bestiary === "object" ? parsed.bestiary : {},
    };
  } catch {
    return defaultSave();
  }
}

export function saveMeta(meta) {
  meta.updatedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage quota errors
  }
}

export function mergeCloudSave(localMeta, remoteSave) {
  if (!remoteSave || typeof remoteSave !== "object") return localMeta;
  const base = defaultSave();
  const r = { ...base, ...remoteSave };
  // If remote is newer or has strictly more progress, prefer remote's currency/talents while taking union of unlocks
  const preferRemote = (r.updatedAt || 0) >= (localMeta.updatedAt || 0) || (r.totalStardustEarned || 0) > (localMeta.totalStardustEarned || 0);
  const primary = preferRemote ? r : localMeta;
  const mergedBestiary = { ...(localMeta.bestiary || {}) };
  for (const [k, v] of Object.entries(r.bestiary || {})) {
    mergedBestiary[k] = Math.max(mergedBestiary[k] || 0, Number(v) || 0);
  }
  const merged = {
    ...base,
    ...primary,
    runs: Math.max(localMeta.runs || 0, r.runs || 0),
    victories: Math.max(localMeta.victories || 0, r.victories || 0),
    bestTime: Math.max(localMeta.bestTime || 0, r.bestTime || 0),
    bestKills: Math.max(localMeta.bestKills || 0, r.bestKills || 0),
    totalKills: Math.max(localMeta.totalKills || 0, r.totalKills || 0),
    totalReactions: Math.max(localMeta.totalReactions || 0, r.totalReactions || 0),
    totalBosses: Math.max(localMeta.totalBosses || 0, r.totalBosses || 0),
    totalPortals: Math.max(localMeta.totalPortals || 0, r.totalPortals || 0),
    totalGold: Math.max(localMeta.totalGold || 0, r.totalGold || 0),
    clearedChapters: Array.from(new Set([...(localMeta.clearedChapters || []), ...(r.clearedChapters || [])])),
    unlockedRelics: Array.from(new Set([...base.unlockedRelics, ...(localMeta.unlockedRelics || []), ...(r.unlockedRelics || [])])),
    claimedQuests: Array.from(new Set([...(localMeta.claimedQuests || []), ...(r.claimedQuests || [])])),
    bestiary: mergedBestiary,
    talents: { ...base.talents, ...(primary.talents || {}) },
  };
  saveMeta(merged);
  return merged;
}

export function isChapterUnlocked(meta, chapterIndex) {
  if (chapterIndex <= 0) return true;
  const prevIds = ["ch1_shadow", "ch2_frost", "ch3_magma"];
  const cleared = meta.clearedChapters || [];
  if (cleared.includes(prevIds[chapterIndex - 1])) return true;
  return (meta.runs || 0) >= chapterIndex * 2;
}

export function getTalentCost(def, currentLv) {
  return def.baseCost + currentLv * def.costStep;
}

export function buyTalent(meta, talentId) {
  const def = TALENT_DEFS.find((t) => t.id === talentId);
  if (!def) return false;
  const lv = meta.talents[talentId] || 0;
  if (lv >= def.maxLv) return false;
  const cost = getTalentCost(def, lv);
  if (meta.stardust < cost) return false;
  meta.stardust -= cost;
  meta.talents[talentId] = lv + 1;
  saveMeta(meta);
  return true;
}

export function resetAllTalents(meta) {
  let refunded = 0;
  for (const def of TALENT_DEFS) {
    const lv = meta.talents[def.id] || 0;
    for (let i = 0; i < lv; i++) {
      refunded += getTalentCost(def, i);
    }
    meta.talents[def.id] = 0;
  }
  if (refunded > 0) {
    meta.stardust += refunded;
    saveMeta(meta);
  }
  return refunded;
}

export function computeTalentBonuses(meta) {
  const t = meta.talents || {};
  return {
    maxHp: (t.vitality || 0) * 18,
    dmgMult: (t.might || 0) * 0.08,
    cdMult: Math.pow(0.95, t.haste || 0),
    critChance: (t.crit || 0) * 0.05,
    speedMult: (t.swift || 0) * 0.05,
    pickupMult: (t.swift || 0) * 0.12,
    rerolls: 1 + (t.reroll || 0),
    revives: t.revive || 0,
  };
}
