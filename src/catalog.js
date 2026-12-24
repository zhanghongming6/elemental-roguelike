// Dynamic registry of ALL 244 pixelfx effects across 21 categories!
// Uses Vite's lazy import.meta.glob so initial load stays tiny while every single
// one of the 244 effects is real, bundled, and castable/usable in gameplay.

const RAW_GLOB = import.meta.glob("../node_modules/pixelfx/src/fx/*/*.js");

export const CATEGORY_INFO = {
  fire: { label: "火焰", icon: "🔥", element: "fire", color: "#ff7b47", combat: true, mode: "aoe" },
  ice: { label: "寒冰", icon: "❄️", element: "ice", color: "#6ce5ff", combat: true, mode: "aoe" },
  lightning: { label: "雷电", icon: "⚡", element: "lightning", color: "#ffe45e", combat: true, mode: "strike" },
  arcane: { label: "奥术", icon: "✨", element: "arcane", color: "#c78bff", combat: true, mode: "aoe" },
  holy: { label: "圣光", icon: "☀️", element: "holy", color: "#ffd97d", combat: true, mode: "strike" },
  shadow: { label: "暗影", icon: "🌑", element: "shadow", color: "#a86bff", combat: true, mode: "aoe" },
  nature: { label: "自然", icon: "🌿", element: "nature", color: "#6eff7a", combat: true, mode: "aoe" },
  explosions: { label: "爆破", icon: "💥", element: "fire", color: "#ff5c33", combat: true, mode: "aoe" },
  water: { label: "水元素", icon: "💧", element: "ice", color: "#4db8ff", combat: true, mode: "aoe" },
  scifi: { label: "科幻", icon: "🛸", element: "lightning", color: "#47f0ff", combat: true, mode: "strike" },
  melee: { label: "近战斩击", icon: "⚔️", element: "arcane", color: "#ff99c8", combat: true, mode: "melee" },
  projectiles: { label: "弹道射击", icon: "🏹", element: "fire", color: "#ffaa55", combat: true, mode: "projectile" },
  moves: { label: "连招大招", icon: "🥋", element: "holy", color: "#ffcf56", combat: true, mode: "aoe" },
  impacts: { label: "受击打击", icon: "💢", element: "arcane", color: "#ff85a1", combat: false, mode: "fx" },
  spawn: { label: "召唤死亡", icon: "💀", element: "shadow", color: "#b39ddb", combat: false, mode: "fx" },
  status: { label: "异常状态", icon: "🧪", element: "nature", color: "#9eff6e", combat: false, mode: "fx" },
  weather: { label: "战场天气", icon: "🌦️", element: "ice", color: "#80d8ff", combat: false, mode: "weather" },
  pickups: { label: "掉落拾取", icon: "💎", element: "holy", color: "#ffd54f", combat: false, mode: "fx" },
  ui: { label: "战斗演出", icon: "🏆", element: "holy", color: "#ffe082", combat: false, mode: "fx" },
  transitions: { label: "场景转场", icon: "🎬", element: "shadow", color: "#ce93d8", combat: false, mode: "transition" },
  critters: { label: "像素生灵", icon: "👾", element: "nature", color: "#80cbc4", combat: false, mode: "critter" },
};

const ZH_DICT = {
  fire: "烈焰", flame: "火焰", ember: "余烬", inferno: "炼狱", lava: "熔岩", magma: "岩浆", burn: "灼烧", meteor: "陨石", torch: "火把",
  ice: "寒冰", frost: "冰霜", snow: "飞雪", blizzard: "暴风雪", icicle: "冰锥", freeze: "冻结", glacier: "冰川", shard: "碎片", shatter: "碎裂",
  lightning: "闪电", thunder: "雷霆", thunderclap: "雷鸣", bolt: "箭矢", spark: "火花", zap: "电击", arc: "电弧", shock: "感电", plasma: "等离子", charge: "蓄力",
  arcane: "奥术", mana: "魔力", rune: "符文", star: "星辰", astral: "星界", blink: "闪现", teleport: "传送", portal: "传送门", rift: "裂隙", vortex: "漩涡",
  holy: "圣光", divine: "神圣", smite: "惩戒", heal: "治愈", blessing: "祝福", halo: "光环", sunburst: "日爆", rays: "光束", angel: "天使", shield: "护盾",
  shadow: "暗影", dark: "黑暗", void: "虚空", black: "黑", hole: "洞", eclipse: "日月蚀", soul: "灵魂", necro: "死灵", skull: "颅骨", skulls: "颅骨", tendrils: "触手", curse: "诅咒",
  nature: "自然", poison: "剧毒", acid: "酸液", spore: "孢子", thorns: "荆棘", vine: "藤蔓", leaf: "落叶", leaves: "落叶", blossom: "樱花", blossoms: "樱花", root: "根须",
  water: "水流", splash: "飞溅", wave: "波涛", whirlpool: "漩涡", rain: "细雨", bubble: "气泡", ripples: "涟漪", jet: "喷射",
  explosion: "爆炸", burst: "爆发", blast: "轰击", nova: "新星", ring: "光环", pillar: "光柱", tornado: "龙卷", storm: "风暴", strike: "打击",
  ball: "球", orb: "宝珠", missile: "飞弹", missiles: "飞弹", shot: "射击", shots: "连射", laser: "激光", beam: "射线", arrow: "羽箭", cannonball: "炮弹", rocket: "火箭",
  sword: "剑", slash: "斩击", sweep: "横扫", spear: "长枪", lance: "长枪", punch: "重拳", kick: "飞踢", combo: "连招", parry: "格挡", dash: "冲刺", slam: "重击", stomp: "践踏",
  hit: "命中", crit: "暴击", impact: "冲击", flash: "闪光", poof: "烟散", death: "死亡", spawn: "召唤", respawn: "复活", summon: "召唤", dissolve: "消融", disintegrate: "崩解",
  coin: "金币", gem: "宝石", heart: "生命", chest: "宝箱", key: "钥匙", xp: "经验", pickup: "拾取", collect: "收集", drop: "掉落", spin: "旋转",
  level: "升级", up: "提升", achievement: "成就", counter: "计数", damage: "伤害", number: "数字", health: "血量", bar: "条", countdown: "倒计时",
  fog: "迷雾", clouds: "云海", aurora: "极光", fireflies: "萤火", falling: "飘落", shooting: "流星", stars: "星雨",
  slime: "史莱姆", bat: "蝙蝠", spider: "毒蛛", ghost: "幽灵", snake: "毒蛇", frog: "青蛙", eyeball: "眼魔", wisp: "鬼火", jellyfish: "水母", bird: "飞鸟", butterfly: "灵蝶",
  small: "小型", big: "巨型", heavy: "重型", ground: "大地", earth: "大地", energy: "能量", magic: "魔法", spirit: "灵", blood: "鲜血",
  in: "入", out: "出", aoe: "群体", wipe: "切换", fade: "淡出", blinds: "百叶", iris: "光圈", diamond: "菱形",
  haste: "疾速", sleep: "沉睡", confused: "混乱", charmed: "魅惑", bleed: "流血", stun: "眩晕",
};

function translateFxName(rawName) {
  const parts = rawName.toLowerCase().split("-");
  const zh = parts.map((w) => ZH_DICT[w] || "").filter(Boolean);
  if (zh.length > 0) return zh.join("");
  return rawName.replace(/-/g, " ");
}

const MOD_CACHE = new Map();
export const ALL_FX_LIST = [];
export const FX_BY_ID = new Map();
export const FX_BY_CAT = {};

for (const [path, loader] of Object.entries(RAW_GLOB)) {
  const m = path.match(/\/fx\/([^/]+)\/([^/]+)\.js$/);
  if (!m) continue;
  const [, cat, name] = m;
  if (name.startsWith("_")) continue;
  const id = `${cat}/${name}`;
  const info = CATEGORY_INFO[cat] || { label: cat, icon: "✦", element: "arcane", color: "#c78bff", combat: true, mode: "aoe" };
  const zhName = translateFxName(name);
  const entry = {
    id,
    cat,
    name,
    zhName,
    displayName: zhName,
    searchText: `${id} ${name.replace(/-/g, " ")} ${zhName} ${info.label}`.toLowerCase(),
    icon: info.icon,
    element: info.element,
    color: info.color,
    combat: info.combat,
    mode: info.mode,
    loader,
  };
  ALL_FX_LIST.push(entry);
  FX_BY_ID.set(id, entry);
  if (!FX_BY_CAT[cat]) FX_BY_CAT[cat] = [];
  FX_BY_CAT[cat].push(entry);
}

ALL_FX_LIST.sort((a, b) => a.id.localeCompare(b.id));
export const COMBAT_FX_LIST = ALL_FX_LIST.filter((e) => e.combat);
export const WEATHER_FX_LIST = FX_BY_CAT.weather || [];
export const TRANSITION_FX_LIST = FX_BY_CAT.transitions || [];

export async function loadFxMod(id) {
  if (MOD_CACHE.has(id)) return MOD_CACHE.get(id);
  const entry = FX_BY_ID.get(id);
  if (!entry) return null;
  const mod = await entry.loader();
  MOD_CACHE.set(id, mod);
  return mod;
}

export function getCachedFxMod(id) {
  return MOD_CACHE.get(id) || null;
}

export function pickRandomCombatFx() {
  return COMBAT_FX_LIST[Math.floor(Math.random() * COMBAT_FX_LIST.length)];
}
