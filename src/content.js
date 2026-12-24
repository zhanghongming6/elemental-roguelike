// ============================================================================
// 《元素秘境 5.0》 Content Catalog:
//   - 4 Chapters & Biome Mechanics
//   - 3 Difficulties & 4 Game Modes (Chapter / Daily Seeded / Boss Rush / Endless)
//   - 10 Relics (Loadout + Merchant + Chest)
//   - 8 Quests / Achievements
//   - 6 Class Charged Ultimates
//   - Shrine Risk/Reward Offers & Daily Seed Generator
// ============================================================================

export const CHAPTER_DEFS = [
  {
    id: "ch1_shadow",
    index: 0,
    biome: 0,
    icon: "🏰",
    name: "第一章 · 暗影石殿",
    subtitle: "古老秘境入口 · 奥术符文阵",
    mechanicName: "奥术符文阵",
    mechanicDesc: "战场周期刷出发光符文阵，站入其中施法冷却 -35%！",
    hpMult: 1.0,
    dmgMult: 1.0,
    stardustMult: 1.0,
    bossGoal: 2,
    unlockHint: "默认开放",
    color: "#b794ff",
  },
  {
    id: "ch2_frost",
    index: 1,
    biome: 1,
    icon: "❄️",
    name: "第二章 · 永冬冰原",
    subtitle: "寒霜风暴 · 温暖篝火",
    mechanicName: "暴风雪与篝火",
    mechanicDesc: "周期性暴风雪会降低移速，靠近战场「温暖篝火」可驱寒回血并获得 +25% 伤害！",
    hpMult: 1.28,
    dmgMult: 1.18,
    stardustMult: 1.35,
    bossGoal: 3,
    unlockHint: "通关第一章或累计出征 2 局解锁",
    color: "#7ce6ff",
  },
  {
    id: "ch3_magma",
    index: 2,
    biome: 2,
    icon: "🌋",
    name: "第三章 · 熔岩焦土",
    subtitle: "地火喷涌 · 双向灼烧",
    mechanicName: "熔岩裂隙",
    mechanicDesc: "地面周期预警并喷发熔岩裂隙，对玩家和怪物双向造成高额灼烧——可引怪踩熔岩！",
    hpMult: 1.58,
    dmgMult: 1.35,
    stardustMult: 1.7,
    bossGoal: 3,
    unlockHint: "通关第二章或累计出征 4 局解锁",
    color: "#ff8c52",
  },
  {
    id: "ch4_void",
    index: 3,
    biome: 3,
    icon: "🌌",
    name: "第四章 · 虚空星渊",
    subtitle: "星渊崩塌 · 重力奇点",
    mechanicName: "重力奇点",
    mechanicDesc: "战场周期生成星渊奇点，强力吸附周围怪物并使范围内元素反应伤害 +45%！",
    hpMult: 1.95,
    dmgMult: 1.55,
    stardustMult: 2.2,
    bossGoal: 3,
    unlockHint: "通关第三章或累计出征 6 局解锁",
    color: "#e08aff",
  },
];

export const DIFFICULTY_DEFS = [
  { id: "normal", label: "普通", hpMult: 1.0, dmgMult: 1.0, rewardMult: 1.0, color: "#9effc2" },
  { id: "hard", label: "困难", hpMult: 1.45, dmgMult: 1.3, rewardMult: 1.5, color: "#ffd166" },
  { id: "nightmare", label: "噩梦", hpMult: 2.0, dmgMult: 1.65, rewardMult: 2.2, color: "#ff6b81" },
];

export const MODE_DEFS = [
  { id: "chapter", icon: "🗺️", name: "章节远征", desc: "攻略 4 大元素秘境章节，击败终极首领通关解锁新区域" },
  { id: "daily", icon: "📅", name: "每日挑战", desc: "全服统一每日种子与特殊法则，冲击云端每日排行榜！" },
  { id: "bossrush", icon: "💀", name: "首领连战", desc: "每 18 秒接连遭遇强力 Boss，高爆宝箱与高额星尘！" },
  { id: "endless", icon: "♾️", name: "无尽深渊", desc: "无限波次成长与地图轮换，挑战你的构筑与生存极限！" },
];

export const RELIC_DEFS = [
  {
    id: "ember_core",
    icon: "🔥",
    name: "余烬核心",
    rarity: "common",
    cost: 45,
    unlockCost: 0,
    desc: "所有法术伤害 +20%",
    apply: (p) => { p.dmgMult += 0.2; },
  },
  {
    id: "chrono_sand",
    icon: "⏳",
    name: "时之沙漏",
    rarity: "rare",
    cost: 55,
    unlockCost: 0,
    desc: "所有法术与闪现冷却 -14%",
    apply: (p) => { p.cdMult = Math.max(0.35, p.cdMult * 0.86); },
  },
  {
    id: "aegis_charm",
    icon: "🛡️",
    name: "圣盾护符",
    rarity: "common",
    cost: 45,
    unlockCost: 0,
    desc: "立即获得 +40 护盾，且每进入新波次自动补 18 护盾",
    apply: (p) => { p.shield = Math.min(p.maxHp, p.shield + 40); p.waveShield = (p.waveShield || 0) + 18; },
  },
  {
    id: "vamp_fang",
    icon: "🩸",
    name: "汲魂魔牙",
    rarity: "rare",
    cost: 60,
    unlockCost: 60,
    desc: "每击杀 6 名敌人自动回复 5 点生命",
    apply: (p) => { p.vampKills = (p.vampKills || 0) + 1; },
  },
  {
    id: "crit_lens",
    icon: "🎯",
    name: "星界棱镜",
    rarity: "rare",
    cost: 55,
    unlockCost: 70,
    desc: "暴击率 +14%，暴击伤害额外 +20%",
    apply: (p) => { p.critChance = Math.min(0.85, (p.critChance || 0.08) + 0.14); p.critBonus = (p.critBonus || 0) + 0.2; },
  },
  {
    id: "ult_battery",
    icon: "🌟",
    name: "奥义星核",
    rarity: "epic",
    cost: 65,
    unlockCost: 90,
    desc: "职业奥义充能速度 +45%，开局自带 50% 能量",
    apply: (p) => { p.ultRate = (p.ultRate || 1) + 0.45; p.ultCharge = Math.min(100, (p.ultCharge || 0) + 50); },
  },
  {
    id: "gold_magnet",
    icon: "🧲",
    name: "秘银聚宝戒",
    rarity: "common",
    cost: 50,
    unlockCost: 50,
    desc: "拾取范围 +45%，局内金币获取 +50%",
    apply: (p) => { p.pickupRadius += 30; p.goldMult = (p.goldMult || 1) + 0.5; },
  },
  {
    id: "titan_belt",
    icon: "❤️",
    name: "泰坦腰带",
    rarity: "common",
    cost: 50,
    unlockCost: 55,
    desc: "最大生命 +45 并立即回复 45 HP",
    apply: (p) => { p.maxHp += 45; p.hp = Math.min(p.maxHp, p.hp + 45); },
  },
  {
    id: "phoenix_feather",
    icon: "🪽",
    name: "不死鸟之羽",
    rarity: "epic",
    cost: 90,
    unlockCost: 130,
    desc: "本局额外获得 +1 次满血星魂复活",
    apply: (p) => { p.revivesLeft = (p.revivesLeft || 0) + 1; },
  },
  {
    id: "greed_crown",
    icon: "👑",
    name: "贪婪王冠",
    rarity: "epic",
    cost: 75,
    unlockCost: 110,
    desc: "法术范围 +20%、星尘与金币 +40%",
    apply: (p) => { p.areaMult += 0.2; p.goldMult = (p.goldMult || 1) + 0.4; p.stardustBonus = (p.stardustBonus || 0) + 0.4; },
  },
];

export const QUEST_DEFS = [
  { id: "q_kills_50", icon: "⚔️", title: "初露锋芒", desc: "累计击败 50 名秘境怪物", reward: 40, check: (m) => (m.totalKills || 0) >= 50, prog: (m) => [Math.min(50, m.totalKills || 0), 50] },
  { id: "q_react_30", icon: "⚡", title: "元素炼金师", desc: "累计触发 30 次元素反应", reward: 60, check: (m) => (m.totalReactions || 0) >= 30, prog: (m) => [Math.min(30, m.totalReactions || 0), 30] },
  { id: "q_boss_3", icon: "💀", title: "首领猎手", desc: "累计击败 3 名秘境 Boss", reward: 85, check: (m) => (m.totalBosses || 0) >= 3, prog: (m) => [Math.min(3, m.totalBosses || 0), 3] },
  { id: "q_portal_2", icon: "🌀", title: "裂隙封印者", desc: "累计击破 2 座虚空传送门", reward: 70, check: (m) => (m.totalPortals || 0) >= 2, prog: (m) => [Math.min(2, m.totalPortals || 0), 2] },
  { id: "q_gold_200", icon: "🪙", title: "秘境富商", desc: "累计收集 200 枚秘境金币", reward: 65, check: (m) => (m.totalGold || 0) >= 200, prog: (m) => [Math.min(200, m.totalGold || 0), 200] },
  { id: "q_survive_180", icon: "⏳", title: "秘境幸存者", desc: "单局存活达到 3 分钟", reward: 75, check: (m) => (m.bestTime || 0) >= 180, prog: (m) => [Math.min(180, m.bestTime || 0), 180] },
  { id: "q_clear_1", icon: "🏆", title: "征服者", desc: "成功通关任意章节 1 次", reward: 120, check: (m) => (m.victories || 0) >= 1, prog: (m) => [Math.min(1, m.victories || 0), 1] },
  { id: "q_kills_500", icon: "🔥", title: "元素大魔导", desc: "累计击败 500 名秘境怪物", reward: 160, check: (m) => (m.totalKills || 0) >= 500, prog: (m) => [Math.min(500, m.totalKills || 0), 500] },
];

export const ULTIMATE_DEFS = {
  pyro: { name: "灭世炎陨风暴", icon: "☄️", color: "#ff7a45", desc: "召唤 6 颗炽焰陨石轰炸全屏并灼烧所有敌人" },
  frost: { name: "绝对零度领域", icon: "❄️", color: "#7ce6ff", desc: "冻结全屏敌人 4.5 秒并引爆极寒冰裂冲击" },
  storm: { name: "九霄神雷裁决", icon: "⚡", color: "#ffe066", desc: "连续降下 12 道神雷轰击敌人并进入 5 秒超频狂暴" },
  arcane: { name: "星穹黑洞坍缩", icon: "🌌", color: "#d896ff", desc: "在周围展开 3 座星界黑洞强力聚怪并爆发坍缩" },
  holy: { name: "炽天使圣光降临", icon: "☀️", color: "#ffe885", desc: "回满生命、获得 80 护盾并降下 6 道净化圣柱" },
  venom: { name: "万毒噬魂沼泽", icon: "🌿", color: "#7eff78", desc: "全屏爆发剧毒孢子与缠绕，大幅削血并吸取生命" },
  lunar: { name: "月蚀星陨领域", icon: "🌙", color: "#c4b5fd", desc: "展开银月领域冻结全屏、降下 6 道月影陨星并回复 45 点生命" },
};

export const SHRINE_OFFERS = [
  {
    id: "blood_power",
    icon: "🩸",
    title: "鲜血契约",
    desc: "扣除 25% 当前生命，永久获得 +35% 法术伤害 & +12% 暴击率",
    apply: (p) => {
      p.hp = Math.max(1, Math.round(p.hp * 0.75));
      p.dmgMult += 0.35;
      p.critChance = Math.min(0.85, (p.critChance || 0.08) + 0.12);
    },
  },
  {
    id: "overclock_pact",
    icon: "⚡",
    title: "超频秘约",
    desc: "最大生命上限 -15%，所有法术与闪现冷却 -22%",
    apply: (p) => {
      p.maxHp = Math.max(60, Math.round(p.maxHp * 0.85));
      p.hp = Math.min(p.hp, p.maxHp);
      p.cdMult = Math.max(0.32, p.cdMult * 0.78);
    },
  },
  {
    id: "golden_blessing",
    icon: "🪙",
    title: "黄金赐福",
    desc: "立即获得 90 金币 + 30 护盾，奥义瞬间充满 100%",
    apply: (p, state) => {
      state.gold = (state.gold || 0) + 90;
      p.shield = Math.min(p.maxHp, p.shield + 30);
      p.ultCharge = 100;
    },
  },
  {
    id: "sanctuary_heal",
    icon: "💚",
    title: "圣泉庇护",
    desc: "回复 65% 生命并获得 +25 最大生命上限（无代价）",
    apply: (p) => {
      p.maxHp += 25;
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.65));
    },
  },
];

// Deterministic Daily Seed PRNG (Mulberry32)
export function todayBeijingStr() {
  const d = new Date(Date.now() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function hashStrToSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyChallengeConfig(dateStr = todayBeijingStr()) {
  const seed = hashStrToSeed(`elemental_daily_${dateStr}`);
  const chapter = CHAPTER_DEFS[seed % CHAPTER_DEFS.length];
  const rules = [
    { id: "haste", name: "极速施法日", desc: "全法术冷却 -30%，但怪物移速 +15%", cdMult: 0.7, enemySpdMult: 1.15, critBonus: 0, goldMult: 1.2 },
    { id: "crit", name: "暴击盛宴日", desc: "基础暴击率 +28%，Boss 血量 +25%", cdMult: 1.0, enemySpdMult: 1.0, critBonus: 0.28, goldMult: 1.2 },
    { id: "gold", name: "黄金狂潮日", desc: "金币与星尘掉落 ×2，流浪商人频繁现身", cdMult: 0.92, enemySpdMult: 1.08, critBonus: 0.08, goldMult: 2.0 },
    { id: "glass", name: "玻璃大炮日", desc: "全伤害 +50%，但最大生命 -20%", cdMult: 0.9, enemySpdMult: 1.1, critBonus: 0.12, goldMult: 1.5, dmgBonus: 0.5, hpScale: 0.8 },
  ];
  const rule = rules[(seed >>> 3) % rules.length];
  return { date: dateStr, seed, chapter, rule };
}
