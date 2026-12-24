// 10 Elemental Spells, 6 Elemental Reactions, 3 Legendary Fusion Evolutions, and pixelfx catalog

import * as fxFireball from "pixelfx/fx/fire/fireball";
import * as fxFireRing from "pixelfx/fx/fire/fire-ring";
import * as fxFireTornado from "pixelfx/fx/fire/fire-tornado";
import * as fxFlamePillar from "pixelfx/fx/fire/flame-pillar";
import * as fxMeteor from "pixelfx/fx/fire/meteor";
import * as fxSmallExplosion from "pixelfx/fx/explosions/small-explosion";
import * as fxPlasmaExplosion from "pixelfx/fx/explosions/plasma-explosion";
import * as fxFrostNova from "pixelfx/fx/ice/frost-nova";
import * as fxIceLance from "pixelfx/fx/ice/ice-lance";
import * as fxIceSpikes from "pixelfx/fx/ice/ice-spikes";
import * as fxIceShatter from "pixelfx/fx/ice/ice-shatter";
import * as fxBlizzardVortex from "pixelfx/fx/ice/blizzard-vortex";
import * as fxLightningStrike from "pixelfx/fx/lightning/lightning-strike";
import * as fxBallLightning from "pixelfx/fx/lightning/ball-lightning";
import * as fxThunderclap from "pixelfx/fx/lightning/thunderclap";
import * as fxChargeUp from "pixelfx/fx/lightning/charge-up";
import * as fxZapHit from "pixelfx/fx/lightning/zap-hit";
import * as fxArcaneMissiles from "pixelfx/fx/arcane/arcane-missiles";
import * as fxArcaneOrb from "pixelfx/fx/arcane/arcane-orb";
import * as fxStarFall from "pixelfx/fx/arcane/star-fall";
import * as fxManaBurst from "pixelfx/fx/arcane/mana-burst";
import * as fxBlinkIn from "pixelfx/fx/arcane/blink-in";
import * as fxBlinkOut from "pixelfx/fx/arcane/blink-out";
import * as fxHolySmite from "pixelfx/fx/holy/smite";
import * as fxHolyPillar from "pixelfx/fx/holy/holy-pillar";
import * as fxHealAoe from "pixelfx/fx/holy/heal-aoe";
import * as fxDarkExplosion from "pixelfx/fx/shadow/dark-explosion";
import * as fxBlackHole from "pixelfx/fx/shadow/black-hole";
import * as fxShadowTendrils from "pixelfx/fx/shadow/shadow-tendrils";
import * as fxVoidOrb from "pixelfx/fx/shadow/void-orb";
import * as fxThorns from "pixelfx/fx/nature/thorns";
import * as fxAcidSplash from "pixelfx/fx/nature/acid-splash";
import * as fxSporeBurst from "pixelfx/fx/nature/spore-burst";
import * as fxPlasmaShot from "pixelfx/fx/projectiles/plasma-shot";
import * as fxHitSpark from "pixelfx/fx/impacts/hit-spark";
import * as fxCritHit from "pixelfx/fx/impacts/crit-hit";
import * as fxPoof from "pixelfx/fx/spawn/poof";
import * as fxShatterDeath from "pixelfx/fx/spawn/shatter-death";
import * as fxSpawnPortal from "pixelfx/fx/spawn/spawn-portal";
import * as fxRespawnBeam from "pixelfx/fx/spawn/respawn-beam";
import * as fxCollectBurst from "pixelfx/fx/pickups/collect-burst";
import * as fxChestOpen from "pixelfx/fx/pickups/chest-open";
import * as fxLevelUp from "pixelfx/fx/ui/level-up";
// ---- New Signature Hero & Boss Skill Effects (v7.1) ----
import * as fxEnergyDisc from "pixelfx/fx/projectiles/energy-disc";
import * as fxEclipse from "pixelfx/fx/shadow/eclipse";
import * as fxHexSigil from "pixelfx/fx/shadow/hex-sigil";
import * as fxNecroSkulls from "pixelfx/fx/shadow/necro-skulls";
import * as fxSoulDrain from "pixelfx/fx/shadow/soul-drain";
import * as fxGraspingHands from "pixelfx/fx/shadow/grasping-hands";
import * as fxEarthStomp from "pixelfx/fx/moves/earth-stomp";
import * as fxGroundPound from "pixelfx/fx/moves/ground-pound";
import * as fxGroundSlam from "pixelfx/fx/impacts/ground-slam";
import * as fxGrenade from "pixelfx/fx/explosions/grenade";
import * as fxBarrelExplosion from "pixelfx/fx/explosions/barrel-explosion";
import * as fxToxicPuddle from "pixelfx/fx/nature/toxic-puddle";
import * as fxLeafStorm from "pixelfx/fx/nature/leaf-storm";
import * as fxSwordCombo from "pixelfx/fx/moves/sword-combo";
import * as fxDashStrike from "pixelfx/fx/moves/dash-strike";
import * as fxArrowShot from "pixelfx/fx/moves/arrow-shot";
import * as fxArrow from "pixelfx/fx/projectiles/arrow";
import * as fxPistolShots from "pixelfx/fx/moves/pistol-shots";
import * as fxRocket from "pixelfx/fx/projectiles/rocket";
import * as fxRocketLauncher from "pixelfx/fx/moves/rocket-launcher";
import * as fxArcaneBeam from "pixelfx/fx/arcane/arcane-beam";
import * as fxRuneCircle from "pixelfx/fx/arcane/rune-circle";
import * as fxLaserBolt from "pixelfx/fx/projectiles/laser-bolt";
import * as fxFireBreath from "pixelfx/fx/fire/fire-breath";
import * as fxFrostBreath from "pixelfx/fx/ice/frost-breath";
import * as fxIcicleFall from "pixelfx/fx/ice/icicle-fall";
import * as fxTeslaCoil from "pixelfx/fx/lightning/tesla-coil";
import * as fxPlasmaBall from "pixelfx/fx/lightning/plasma-ball";
import * as fxSunburst from "pixelfx/fx/holy/sunburst";
import * as fxFeatherBurst from "pixelfx/fx/holy/feather-burst";

export const FX_MODS = {
  fireball: fxFireball,
  fireRing: fxFireRing,
  fireTornado: fxFireTornado,
  flamePillar: fxFlamePillar,
  meteor: fxMeteor,
  smallExplosion: fxSmallExplosion,
  plasmaExplosion: fxPlasmaExplosion,
  frostNova: fxFrostNova,
  iceLance: fxIceLance,
  iceSpikes: fxIceSpikes,
  iceShatter: fxIceShatter,
  blizzardVortex: fxBlizzardVortex,
  lightningStrike: fxLightningStrike,
  ballLightning: fxBallLightning,
  thunderclap: fxThunderclap,
  chargeUp: fxChargeUp,
  zapHit: fxZapHit,
  arcaneMissiles: fxArcaneMissiles,
  arcaneOrb: fxArcaneOrb,
  starFall: fxStarFall,
  manaBurst: fxManaBurst,
  blinkIn: fxBlinkIn,
  blinkOut: fxBlinkOut,
  holySmite: fxHolySmite,
  holyPillar: fxHolyPillar,
  healAoe: fxHealAoe,
  darkExplosion: fxDarkExplosion,
  blackHole: fxBlackHole,
  shadowTendrils: fxShadowTendrils,
  voidOrb: fxVoidOrb,
  thorns: fxThorns,
  acidSplash: fxAcidSplash,
  sporeBurst: fxSporeBurst,
  plasmaShot: fxPlasmaShot,
  hitSpark: fxHitSpark,
  critHit: fxCritHit,
  poof: fxPoof,
  shatterDeath: fxShatterDeath,
  spawnPortal: fxSpawnPortal,
  respawnBeam: fxRespawnBeam,
  collectBurst: fxCollectBurst,
  chestOpen: fxChestOpen,
  levelUp: fxLevelUp,
  // v7.1 Signature Hero & Boss FX
  energyDisc: fxEnergyDisc,
  eclipse: fxEclipse,
  hexSigil: fxHexSigil,
  necroSkulls: fxNecroSkulls,
  soulDrain: fxSoulDrain,
  graspingHands: fxGraspingHands,
  earthStomp: fxEarthStomp,
  groundPound: fxGroundPound,
  groundSlam: fxGroundSlam,
  grenade: fxGrenade,
  barrelExplosion: fxBarrelExplosion,
  toxicPuddle: fxToxicPuddle,
  leafStorm: fxLeafStorm,
  swordCombo: fxSwordCombo,
  dashStrike: fxDashStrike,
  arrowShot: fxArrowShot,
  arrow: fxArrow,
  pistolShots: fxPistolShots,
  rocket: fxRocket,
  rocketLauncher: fxRocketLauncher,
  arcaneBeam: fxArcaneBeam,
  runeCircle: fxRuneCircle,
  laserBolt: fxLaserBolt,
  fireBreath: fxFireBreath,
  frostBreath: fxFrostBreath,
  icicleFall: fxIcicleFall,
  teslaCoil: fxTeslaCoil,
  plasmaBall: fxPlasmaBall,
  sunburst: fxSunburst,
  featherBurst: fxFeatherBurst,
};

export const SPELL_DEFS = {
  fireball: {
    id: "fireball",
    name: "烈焰火球",
    icon: "🔥",
    element: "fire",
    color: "#ff7b47",
    tag: "火 · 瞄准爆破",
    desc: "朝瞄准方向发射爆裂火球并施加【灼烧】，命中后引发火焰爆炸。",
    baseCd: 1.25,
    baseDmg: 24,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "火球数量 +1，爆炸伤害提升" : lv === 3 ? "冷却缩短，灼烧伤害增强" : lv === 4 ? "3 发齐射，爆炸范围扩大" : "终极：4 发爆裂火球 + 烈焰余波",
  },
  fireTornado: {
    id: "fireTornado",
    name: "烈焰风暴",
    icon: "🌪️",
    element: "fire",
    color: "#ff5a36",
    tag: "火 · 游走龙卷",
    desc: "召唤持续旋转的火焰龙卷风在战场游走，高频灼烧路径上的所有敌人。",
    baseCd: 3.4,
    baseDmg: 15,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "龙卷持续时间延长，伤害提升" : lv === 3 ? "同时召唤 2 道火焰龙卷" : lv === 4 ? "吸附范围扩大，移动更迅捷" : "终极：3 道烈焰龙卷席卷全场",
  },
  frostNova: {
    id: "frostNova",
    name: "寒冰新星",
    icon: "❄️",
    element: "ice",
    color: "#6ce5ff",
    tag: "冰 · 范围控场",
    desc: "以自身为中心绽放冰霜新星，击退周围敌人并施加【冻结】减速。",
    baseCd: 2.35,
    baseDmg: 20,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "范围 +20%，并触发冰刺爆发" : lv === 3 ? "冷却缩短，冻结时间延长" : lv === 4 ? "双环冰霜冲击，伤害大幅提升" : "终极：绝对零度领域，超高击退与冰伤",
  },
  iceLance: {
    id: "iceLance",
    name: "极寒冰枪",
    icon: "🧊",
    element: "ice",
    color: "#8ef4ff",
    tag: "冰 · 瞄准穿透",
    desc: "沿瞄准方向发射高速穿透冰枪，刺穿整排敌人并施加【冻结】。",
    baseCd: 1.15,
    baseDmg: 22,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "冰枪数量 +1，穿透次数 +2" : lv === 3 ? "冷却缩短，碎冰溅射伤害" : lv === 4 ? "扇形 3 根冰枪齐射" : "终极：5 根极寒穿刺冰枪",
  },
  lightning: {
    id: "lightning",
    name: "天雷轰顶",
    icon: "⚡",
    element: "lightning",
    color: "#ffe45e",
    tag: "雷 · 精准天谴",
    desc: "召唤落雷劈向强敌并施加【感电】，极易与其他元素触发连锁反应。",
    baseCd: 1.65,
    baseDmg: 32,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "每次施法落雷次数 +1" : lv === 3 ? "冷却缩短，感电溅射范围扩大" : lv === 4 ? "3 道天雷连劈" : "终极：4 道天雷轰击并附带雷鸣",
  },
  chainLightning: {
    id: "chainLightning",
    name: "球状闪电",
    icon: "🌩️",
    element: "lightning",
    color: "#fff07c",
    tag: "雷 · 游走电球",
    desc: "释放缓慢漂浮的等离子雷球，不断电击周围敌人并施加【感电】。",
    baseCd: 3.1,
    baseDmg: 17,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "电击范围 +25%，伤害提升" : lv === 3 ? "同时发射 2 颗雷球" : lv === 4 ? "电击频率加快，持续更久" : "终极：3 颗高能雷球连锁电弧",
  },
  arcaneMissiles: {
    id: "arcaneMissiles",
    name: "奥术星陨",
    icon: "✨",
    element: "arcane",
    color: "#c78bff",
    tag: "奥术 · 轰炸追踪",
    desc: "向目标区域降下密集奥术星雨并释放奥术冲击，清怪效率极高。",
    baseCd: 2.3,
    baseDmg: 26,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "星陨范围扩大，伤害 +30%" : lv === 3 ? "附带魔力爆裂二次伤害" : lv === 4 ? "同时降下 2 片星陨" : "终极：3 片奥术流星雨毁灭轰炸",
  },
  holySmite: {
    id: "holySmite",
    name: "圣光惩戒",
    icon: "☀️",
    element: "holy",
    color: "#ffd97d",
    tag: "圣光 · 惩戒回复",
    desc: "降下圣光之柱惩戒敌人，施加【圣光】印记并周期性治愈自身。",
    baseCd: 2.6,
    baseDmg: 35,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "每次惩戒额外回复 8 点生命" : lv === 3 ? "惩戒目标 +1，伤害 +30%" : lv === 4 ? "冷却缩短，召唤大型圣光柱" : "终极：3 道圣光天柱 + 强力圣愈",
  },
  shadowVoid: {
    id: "shadowVoid",
    name: "暗影黑洞",
    icon: "🌑",
    element: "shadow",
    color: "#a86bff",
    tag: "暗影 · 聚怪斩杀",
    desc: "在目标点撕裂暗影奇点，持续拉扯聚集敌人并在结束时剧烈引爆。",
    baseCd: 3.0,
    baseDmg: 38,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "黑洞牵引半径 +25%" : lv === 3 ? "对低血量敌人触发斩杀增伤" : lv === 4 ? "黑洞持续时间与爆发伤害大增" : "终极：深渊奇点，超强聚怪核爆",
  },
  poisonThorns: {
    id: "poisonThorns",
    name: "剧毒荆棘",
    icon: "🌿",
    element: "nature",
    color: "#6eff7a",
    tag: "毒/自然 · 瞄准蔓延",
    desc: "沿瞄准方向穿刺出大片剧毒荆棘，施加【剧毒】持续扣血并触发自然反应。",
    baseCd: 1.85,
    baseDmg: 22,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "荆棘范围更长，附加酸液飞溅" : lv === 3 ? "剧毒持续伤害翻倍" : lv === 4 ? "双向扩散荆棘波" : "终极：剧毒丛林，全向荆棘与酸雨",
  },
  // ---- v7.1: 7 Brand-New Signature Hero Skills (Zero Repetition Across All 13 Classes!) ----
  lunarCrescent: {
    id: "lunarCrescent",
    name: "银月弧斩",
    icon: "🌙",
    iconImg: "art/loot/obsidian_scythe.png",
    element: "shadow",
    color: "#c4b5fd",
    tag: "月影 · 穿透月轮",
    desc: "挥出高速穿透的银月光轮，同时施加【暗影】与微弱寒意，命中爆发月蚀波纹。",
    baseCd: 1.35,
    baseDmg: 25,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "月轮数量 +1，穿透更远" : lv === 3 ? "命中引爆月蚀咒印额外范围伤" : lv === 4 ? "扇形 3 道银月弧斩齐发" : "终极：5 道满月光轮横扫全场",
  },
  chiShockwave: {
    id: "chiShockwave",
    name: "破魔震地拳",
    icon: "🥊",
    iconImg: "art/loot/bronze_gauntlet.png",
    element: "holy",
    color: "#f59e0b",
    tag: "体术 · 震荡护体",
    desc: "金刚重踏引发圣光震地波，强力击退周围敌群并沿前方轰出破魔冲击。",
    baseCd: 1.75,
    baseDmg: 30,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "震地半径 +22%，击退翻倍" : lv === 3 ? "每次震地自动凝聚 +5 金刚护盾" : lv === 4 ? "二段连环裂地重击" : "终极：金刚伏魔三连震荡波",
  },
  alchemyFlask: {
    id: "alchemyFlask",
    name: "炼金爆燃瓶",
    icon: "🧪",
    iconImg: "art/loot/curse_vial.png",
    element: "fire",
    color: "#fb923c",
    tag: "炼金 · 毒火双爆",
    desc: "向敌群抛投炼金爆燃瓶，炸裂后留下持续腐蚀并灼烧敌人的毒火酸池。",
    baseCd: 1.95,
    baseDmg: 26,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "同时投掷 2 枚爆燃瓶" : lv === 3 ? "酸池范围扩大且同时施加灼烧+剧毒" : lv === 4 ? "3 枚连投，爆炸伤害大增" : "终极：4 枚炼金核爆瓶覆盖全场",
  },
  shadowSlash: {
    id: "shadowSlash",
    name: "瞬影双刃斩",
    icon: "🗡️",
    iconImg: "art/loot/venom_dagger.png",
    element: "shadow",
    color: "#f43f5e",
    tag: "影刃 · 暴击连斩",
    desc: "瞬身切入最近目标发动极速双刀连斩，自带 +25% 暴击率并收割残血敌人。",
    baseCd: 1.1,
    baseDmg: 28,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "连斩目标 +1，攻速提升" : lv === 3 ? "附带影袭冲刺斩，暴击伤害提升" : lv === 4 ? "连续闪斩 3 名强敌" : "终极：4 连瞬影绝杀乱舞",
  },
  emeraldVolley: {
    id: "emeraldVolley",
    name: "翡翠连珠箭",
    icon: "🏹",
    iconImg: "art/loot/storm_bow.png",
    element: "nature",
    color: "#34d399",
    tag: "游侠 · 扇形穿箭",
    desc: "向瞄准方向射出高速穿透翡翠箭雨，施加【剧毒】并在命中时绽放翠叶风暴。",
    baseCd: 1.15,
    baseDmg: 21,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "扇形 3 箭齐射，穿透 +1" : lv === 3 ? "命中触发翡翠叶刃溅射" : lv === 4 ? "5 箭密集连珠齐发" : "终极：7 箭翡翠箭雨穿心风暴",
  },
  clockworkBarrage: {
    id: "clockworkBarrage",
    name: "发条重炮齐射",
    icon: "⚙️",
    iconImg: "art/loot/bomb.png",
    element: "fire",
    color: "#38bdf8",
    tag: "机械 · 火箭轰炸",
    desc: "发条火炮倾泻穿甲弹幕并加射高爆微型火箭，命中引发剧烈机械爆破。",
    baseCd: 1.5,
    baseDmg: 27,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "齐射火箭数 +1，爆破范围扩大" : lv === 3 ? "冷却缩短，附带感电火花溅射" : lv === 4 ? "3 发追踪重炮轰炸" : "终极：4 发重型发条火箭饱和打击",
  },
  astralBeam: {
    id: "astralBeam",
    name: "星契聚能射线",
    icon: "🔮",
    iconImg: "art/loot/arcane_staff.png",
    element: "arcane",
    color: "#818cf8",
    tag: "星契 · 激光贯通",
    desc: "展开星界符文阵并射出高能星光激光束，直线贯通整排敌人并引发奥术爆裂。",
    baseCd: 1.7,
    baseDmg: 31,
    maxLv: 5,
    upgradeDesc: (lv) =>
      lv === 2 ? "射线宽度与贯通伤害 +30%" : lv === 3 ? "双线交叉星契光束" : lv === 4 ? "末端引爆星界魔力冲击" : "终极：3 道星穹聚能射线毁灭扫射",
  },
};

// Legendary Fusion Evolutions (unlocked when owning both required spells at Lv.2+)
export const EVOLUTION_DEFS = [
  {
    id: "evoMeteor",
    name: "☄️ 末日陨石",
    icon: "☄️",
    element: "fire",
    color: "#ff5c33",
    requires: ["fireball", "arcaneMissiles"],
    tag: "终极融合技 · 火+奥术",
    desc: "融合【烈焰火球】与【奥术星陨】，周期性从天召唤巨型燃烧陨石砸毁全场！",
    baseCd: 3.2,
    baseDmg: 95,
  },
  {
    id: "evoStorm",
    name: "⛈️ 雷霆万钧",
    icon: "⛈️",
    element: "lightning",
    color: "#ffe966",
    requires: ["lightning", "chainLightning"],
    tag: "终极融合技 · 双雷共鸣",
    desc: "融合【天雷轰顶】与【球状闪电】，引爆雷霆充能并连劈 6 道灭世闪电！",
    baseCd: 2.9,
    baseDmg: 75,
  },
  {
    id: "evoAbyss",
    name: "🌌 深渊冰狱",
    icon: "🌌",
    element: "shadow",
    color: "#9a7cff",
    requires: ["shadowVoid", "frostNova"],
    tag: "终极融合技 · 暗影+寒冰",
    desc: "融合【暗影黑洞】与【寒冰新星】，召唤深渊触手冻结并撕碎范围内所有敌人！",
    baseCd: 3.3,
    baseDmg: 88,
  },
  {
    id: "evoFrostfire",
    name: "🔥❄️ 冰火交响",
    icon: "💠",
    element: "fire",
    color: "#ff9b70",
    requires: ["fireball", "frostNova"],
    tag: "终极融合技 · 烈焰+寒冰",
    desc: "融合【烈焰火球】与【寒冰新星】，同时引爆极寒与烈焰双环，强制触发全场【融化】核爆！",
    baseCd: 3.0,
    baseDmg: 82,
  },
  {
    id: "evoEclipse",
    name: "☀️🌑 圣暗裁决",
    icon: "🌘",
    element: "holy",
    color: "#ffe48f",
    requires: ["holySmite", "shadowVoid"],
    tag: "终极融合技 · 圣光+暗影",
    desc: "融合【圣光惩戒】与【暗影黑洞】，降下日月蚀光柱横扫强敌并为你回复 16 点生命！",
    baseCd: 3.4,
    baseDmg: 96,
  },
  {
    id: "evoPlague",
    name: "🌿🔥 瘟疫烈焰",
    icon: "☣️",
    element: "nature",
    color: "#a8ff6e",
    requires: ["poisonThorns", "fireTornado"],
    tag: "终极融合技 · 剧毒+烈焰",
    desc: "融合【剧毒荆棘】与【烈焰风暴】，释放剧毒火海引爆全场【燃烧绽放】并持续腐蚀敌人！",
    baseCd: 3.1,
    baseDmg: 84,
  },
  {
    id: "evoMoonblade",
    name: "🌙🗡️ 蚀月影舞",
    icon: "🌙",
    element: "shadow",
    color: "#e879f9",
    requires: ["lunarCrescent", "shadowSlash"],
    tag: "终极融合技 · 月影+影刃",
    desc: "融合【银月弧斩】与【瞬影双刃斩】，在月蚀结界内对 6 名强敌发动必爆斩杀！",
    baseCd: 2.8,
    baseDmg: 96,
  },
  {
    id: "evoArtillery",
    name: "🧪⚙️ 炼金重炮阵",
    icon: "💣",
    element: "fire",
    color: "#fb923c",
    requires: ["alchemyFlask", "clockworkBarrage"],
    tag: "终极融合技 · 炼金+机械",
    desc: "融合【炼金爆燃瓶】与【发条重炮齐射】，召唤 5 发毒火重炮轰炸并留下大片炼金酸海！",
    baseCd: 3.0,
    baseDmg: 92,
  },
  {
    id: "evoStarFist",
    name: "🥊🔮 星穹金刚印",
    icon: "🌟",
    element: "holy",
    color: "#fbbf24",
    requires: ["chiShockwave", "astralBeam"],
    tag: "终极融合技 · 体术+星契",
    desc: "融合【破魔震地拳】与【星契聚能射线】，轰出星穹金刚印横扫全屏并回复 25 点护盾！",
    baseCd: 3.1,
    baseDmg: 98,
  },
];

export const PASSIVE_UPGRADES = [
  {
    id: "haste",
    name: "魔力涌动",
    icon: "⏱️",
    color: "#7ce6ff",
    tag: "被动强化",
    desc: "所有法术冷却速度 +15%",
    apply(p) {
      p.cdMult *= 0.85;
    },
  },
  {
    id: "power",
    name: "元素增幅",
    icon: "💥",
    color: "#ff8c5a",
    tag: "被动强化",
    desc: "所有法术与元素反应伤害 +22%",
    apply(p) {
      p.dmgMult += 0.22;
    },
  },
  {
    id: "swift",
    name: "疾风步",
    icon: "💨",
    color: "#7effa8",
    tag: "被动强化",
    desc: "移动速度 +14%，经验拾取范围 +35%",
    apply(p) {
      p.speed *= 1.14;
      p.pickupRadius += 20;
    },
  },
  {
    id: "vitality",
    name: "生命契约",
    icon: "❤️",
    color: "#ff6b8b",
    tag: "被动强化",
    desc: "最大生命 +30，并立即回复 45 点生命",
    apply(p) {
      p.maxHp += 30;
      p.hp = Math.min(p.maxHp, p.hp + 45);
    },
  },
  {
    id: "area",
    name: "广域施法",
    icon: "🌀",
    color: "#c792ff",
    tag: "被动强化",
    desc: "所有范围法术与元素反应半径 +20%",
    apply(p) {
      p.areaMult += 0.2;
    },
  },
];

// 6 diverse elemental starters on the start screen
export const STARTER_IDS = ["fireball", "iceLance", "lightning", "arcaneMissiles", "holySmite", "poisonThorns"];
