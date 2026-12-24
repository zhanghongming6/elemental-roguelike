// ============================================================================
// 《元素秘境 5.0》 Sanctuary Hub, Cloud Save UI, Daily Leaderboard, Shop & Shrine
// ============================================================================
import { HERO_CLASSES, saveMeta, mergeCloudSave, isChapterUnlocked } from "./meta.js";
import { SPELL_DEFS } from "./spells.js";
import {
  CHAPTER_DEFS,
  DIFFICULTY_DEFS,
  MODE_DEFS,
  RELIC_DEFS,
  QUEST_DEFS,
  ULTIMATE_DEFS,
  SHRINE_OFFERS,
  getDailyChallengeConfig,
} from "./content.js";
import { cloud } from "./cloud.js";
import { sfx } from "./audio.js";

const MONSTER_LABELS = {
  nb_magma_slime: "🔥 熔岩史莱姆",
  slime: "💧 秘境史莱姆",
  nb_ice_bat: "❄️ 冰霜魔蝠",
  bat: "🦇 暗影蝙蝠",
  frog: "🐸 剧毒巨蛙",
  nb_cursed_skull: "💀 诅咒骸骨",
  snake: "🐍 幽冥毒蛇",
  nb_venom_spider: "🕷️ 幽毒魔蛛",
  lavaSlime: "🌋 烈焰泥怪",
  nb_frost_wraith: "👻 寒霜幽灵",
  ghost: "👻 虚空怨灵",
  jellyfish: "🪼 星界水母",
  wisp: "✨ 奥术鬼火",
  nb_void_eye: "👁️ 虚空魔眼",
  nb_gargoyle: "🗿 暗影石像鬼",
  eyeball: "👁️ 秘境邪眼",
  skull: "💀 烈焰骷髅",
  nb_vampire: "🧛 血族伯爵",
  nb_thunder_golem: "⚡ 雷霆魔像",
  nb_abyss_horror: "🌌 深渊触手魔",
  nb_lich_king: "👑 远古巫妖王 (Boss)",
  nb_gold_dragon: "🐉 黄金炎龙皇 (Boss)",
  bossSkull: "🔥 烈焰颅王 (Boss)",
  bossEye: "👁️ 深渊魔眼王 (Boss)",
  cathedral_titan: "🩸 血冠圣殿泰坦 (Boss)",
  glacier_wyrm: "❄️ 极寒冰脊龙皇 (Boss)",
  eclipse_seraph: "☀️ 蚀日六翼魔神 (Boss)",
  // 20 New Animated Chapter & Elite Monsters
  censor_scarab: "🪲 焚香圣甲虫",
  mosaic_cobra: "🐍 琉金花眼蛇",
  reliquary_hound: "🐺 遗匣猎犬",
  temple_sentinel: "🗿 砂岩守门人",
  cursed_knight: "⚔️ 诅咒圣殿骑士",
  frost_rammer: "🐏 寒角岩羊",
  glacier_jelly: "🪼 冰穹游灯",
  ice_wolf: "🐺 冰棘雪狼",
  winter_owl: "🦉 霜角夜枭",
  frost_wolf: "❄️ 霜刃狼 (精英)",
  basalt_bat: "🦇 玄武岩蝠",
  cinder_boar: "🐗 炭脊野猪",
  ember_salamander: "🦎 余烬火螈",
  magma_crab: "🦀 熔炉巨钳",
  lava_salamander: "🌋 熔岩螈龙",
  null_weaver: "🕷️ 虚空织时蛛",
  rift_stalker: "👤 暮光逐影",
  veil_wraith: "👻 帷幕怨灵",
  void_mantis: "🦗 裂隙镰螳",
  void_medusa: "🪼 虚空幽瞳水母",
  // Expansion-03A: 9 New Animated Biome Monsters
  marsh_mireling: "🐸 毒囊沼蟾",
  marsh_fungalmass: "🍄 疫孢菌兽",
  marsh_lanternleech: "🪱 毒灯环蛭",
  marsh_rotmoth: "🦋 腐翅夜蛾",
  machine_drillcrawler: "⚙️ 钻岩铁鼹",
  machine_sawautomaton: "🤖 轮锯机关人",
  storm_thunderstag: "🦌 霆冠巨鹿",
  deep_angler: "🐟 深渊灯笼鱼",
  deep_coralwalker: "🪸 珊瑚重锤",
};

export function createHubController({
  getMeta,
  setMeta,
  bindHeroPortraitImg,
  formatTime,
  onStartRun,
  onResumeCheckpoint,
  onOpenGrimoire,
  onModalChanged,
}) {
  let activeTab = "play";
  let pendingCheckpoint = null;

  const cloudOverlay = document.getElementById("cloud-overlay");
  const btnOpenCloud = document.getElementById("btn-open-cloud");
  const cloudStatusBox = document.getElementById("cloud-status-box");
  const cloudMyCode = document.getElementById("cloud-my-code");
  const cloudMsg = document.getElementById("cloud-msg");
  const btnResumeCp = document.getElementById("btn-resume-checkpoint");

  const modeRow = document.getElementById("mode-row");
  const chapterSection = document.getElementById("chapter-section");
  const chapterGrid = document.getElementById("chapter-grid");
  const diffRow = document.getElementById("diff-row");
  const dailyBannerBox = document.getElementById("daily-banner-box");
  const starterGrid = document.getElementById("starter-grid");
  const hubLoadoutSummary = document.getElementById("hub-loadout-summary");
  const relicGrid = document.getElementById("relic-grid");
  const relicEquipCount = document.getElementById("relic-equip-count");
  const questList = document.getElementById("quest-list");
  const bestiaryGrid = document.getElementById("bestiary-grid");
  const dailyDetailCard = document.getElementById("daily-detail-card");
  const leaderboardList = document.getElementById("leaderboard-list");

  function persistAndPush() {
    const m = getMeta();
    saveMeta(m);
    cloud.schedulePush(m);
  }

  function updateCloudPill() {
    if (!btnOpenCloud) return;
    if (cloud.status === "synced" && cloud.auth) {
      btnOpenCloud.classList.add("synced");
      btnOpenCloud.textContent = cloud.auth.username
        ? `☁️ ${cloud.auth.username}`
        : `☁️ 同步码: ${cloud.auth.syncCode}`;
    } else if (cloud.status === "syncing") {
      btnOpenCloud.classList.remove("synced");
      btnOpenCloud.textContent = "☁️ 同步中...";
    } else {
      btnOpenCloud.classList.remove("synced");
      btnOpenCloud.textContent = "☁️ 离线 (点击同步)";
    }
    if (cloudMyCode) cloudMyCode.textContent = cloud.auth?.syncCode || "------";
    if (cloudStatusBox) {
      cloudStatusBox.textContent =
        cloud.status === "synced"
          ? `✅ 已连接云端 · ${cloud.auth?.username ? `账号：${cloud.auth.username}` : "游客云档案（可随时绑定账号）"}`
          : cloud.status === "offline"
          ? "⚠️ 当前为本地离线模式，联网后点击「立即上传」即可同步"
          : "🔄 正在连接云存档服务器...";
    }
  }

  function setCheckpoint(cp) {
    pendingCheckpoint = cp && cp.heroId ? cp : null;
    if (btnResumeCp) {
      btnResumeCp.classList.toggle("hidden", !pendingCheckpoint);
      if (pendingCheckpoint) {
        btnResumeCp.textContent = `▶️ 继续上次战局 (${formatTime(pendingCheckpoint.time || 0)})`;
      }
    }
  }

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll(".hub-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    for (const id of ["play", "relics", "quests", "bestiary", "daily"]) {
      const pane = document.getElementById(`hub-pane-${id}`);
      if (pane) pane.classList.toggle("hidden", id !== tab);
    }
    if (tab === "daily") loadLeaderboard();
    renderHub();
    onModalChanged?.();
  }

  function renderPlayTab() {
    const m = getMeta();
    const daily = getDailyChallengeConfig();

    // Modes
    modeRow.innerHTML = "";
    for (const md of MODE_DEFS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `mode-btn${m.selectedMode === md.id ? " active" : ""}`;
      b.title = md.desc;
      b.textContent = `${md.icon} ${md.name}`;
      b.addEventListener("click", () => {
        m.selectedMode = md.id;
        persistAndPush();
        renderPlayTab();
      });
      modeRow.appendChild(b);
    }

    const isDaily = m.selectedMode === "daily";
    chapterSection.classList.toggle("hidden", isDaily);
    dailyBannerBox.classList.toggle("hidden", !isDaily);
    if (isDaily) {
      dailyBannerBox.innerHTML = `
        <div><b>📅 今日每日挑战（${daily.date}）</b> · 地图：<b>${daily.chapter.icon} ${daily.chapter.name}</b></div>
        <div style="color:#ffe082;margin-top:3px">⚡ 今日法则【${daily.rule.name}】：${daily.rule.desc}</div>
      `;
    }

    // Difficulties
    diffRow.innerHTML = "";
    for (const df of DIFFICULTY_DEFS) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `diff-btn${m.selectedDifficulty === df.id ? " active" : ""}`;
      b.style.setProperty("--diff-col", df.color);
      b.textContent = `${df.label}${df.rewardMult > 1 ? ` ×${df.rewardMult}` : ""}`;
      b.addEventListener("click", () => {
        m.selectedDifficulty = df.id;
        persistAndPush();
        renderPlayTab();
      });
      diffRow.appendChild(b);
    }

    // Chapters
    chapterGrid.innerHTML = "";
    for (const ch of CHAPTER_DEFS) {
      const unlocked = isChapterUnlocked(m, ch.index);
      const cleared = (m.clearedChapters || []).includes(ch.id);
      const card = document.createElement("button");
      card.type = "button";
      card.className = `chapter-card${m.selectedChapter === ch.id ? " active" : ""}${unlocked ? "" : " locked"}`;
      card.innerHTML = `
        <div class="chapter-title">${ch.icon} ${ch.name.replace(/^第.+?·\s*/, "")}</div>
        <div class="chapter-sub">${unlocked ? `机关：${ch.mechanicName}` : ch.unlockHint}</div>
        <div class="chapter-badge">${cleared ? "🏆 已通关" : unlocked ? `星尘 ×${ch.stardustMult}` : "🔒 未解锁"}</div>
      `;
      if (unlocked) {
        card.addEventListener("click", () => {
          m.selectedChapter = ch.id;
          persistAndPush();
          renderPlayTab();
        });
      }
      chapterGrid.appendChild(card);
    }

    // Heroes
    starterGrid.innerHTML = "";
    for (const hc of HERO_CLASSES) {
      const spell = SPELL_DEFS[hc.starterSpell];
      const ult = ULTIMATE_DEFS[hc.id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `choice-card hero-card${m.selectedHero === hc.id ? " selected" : ""}`;
      btn.style.setProperty("--accent", hc.color);
      btn.innerHTML = `
        <div class="hero-card-top">
          <img class="hero-portrait" alt="${hc.name}" />
          <div class="hero-meta">
            <div class="card-title">${hc.icon} ${hc.name}</div>
            <span class="card-tag">${spell.name} · 奥义:${ult?.icon || "🌟"}</span>
          </div>
        </div>
        <div class="hero-passive"><b>被动【${hc.passiveName}】</b>${hc.passiveDesc}</div>
      `;
      bindHeroPortraitImg(btn.querySelector(".hero-portrait"), hc);
      btn.addEventListener("click", () => {
        m.selectedHero = hc.id;
        persistAndPush();
        renderPlayTab();
      });
      starterGrid.appendChild(btn);
    }

    // Loadout summary
    const eqNames = (m.equippedRelics || [])
      .map((id) => RELIC_DEFS.find((r) => r.id === id))
      .filter(Boolean)
      .map((r) => `${r.icon}${r.name}`);
    const chObj = isDaily ? daily.chapter : CHAPTER_DEFS.find((c) => c.id === m.selectedChapter) || CHAPTER_DEFS[0];
    hubLoadoutSummary.textContent = `出征：${chObj.icon}${chObj.name.replace(/^第.+?·\s*/, "")} · 法器：${eqNames.length ? eqNames.join(" + ") : "未装备"}`;
  }

  function renderRelicsTab() {
    const m = getMeta();
    const unlocked = new Set(m.unlockedRelics || []);
    const equipped = new Set(m.equippedRelics || []);
    relicEquipCount.textContent = `已装备 ${equipped.size} / 2`;
    relicGrid.innerHTML = "";

    for (const r of RELIC_DEFS) {
      const isUnl = unlocked.has(r.id);
      const isEq = equipped.has(r.id);
      const card = document.createElement("div");
      card.className = `relic-card${isEq ? " equipped" : ""}`;
      const iconHtml = r.iconImg
        ? `<img src="${import.meta.env.BASE_URL}${r.iconImg}" alt="${r.name}" style="width:24px;height:24px;image-rendering:pixelated;vertical-align:middle;margin-right:4px;" />`
        : `${r.icon} `;
      card.innerHTML = `
        <div class="talent-top">
          <div class="talent-name">${iconHtml}${r.name}</div>
          <div class="talent-lv">${isEq ? "已装备" : isUnl ? "已拥有" : `${r.unlockCost} ✨`}</div>
        </div>
        <div class="talent-desc">${r.desc}</div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = isEq ? "ghost-btn" : isUnl ? "primary-btn" : "talent-buy-btn";
      if (isUnl) {
        btn.textContent = isEq ? "卸下法器" : "装备出战";
        btn.addEventListener("click", () => {
          const list = Array.from(m.equippedRelics || []);
          if (isEq) {
            m.equippedRelics = list.filter((x) => x !== r.id);
          } else {
            if (list.length >= 2) list.shift();
            list.push(r.id);
            m.equippedRelics = list;
          }
          sfx.xp();
          persistAndPush();
          renderHub();
        });
      } else {
        btn.textContent = `解锁法器 (${r.unlockCost} ✨)`;
        btn.disabled = (m.stardust || 0) < r.unlockCost;
        btn.addEventListener("click", () => {
          if (m.stardust < r.unlockCost) return;
          m.stardust -= r.unlockCost;
          m.unlockedRelics = Array.from(new Set([...(m.unlockedRelics || []), r.id]));
          sfx.levelUp();
          persistAndPush();
          renderHub();
        });
      }
      card.appendChild(btn);
      relicGrid.appendChild(card);
    }
  }

  function renderQuestsTab() {
    const m = getMeta();
    const claimed = new Set(m.claimedQuests || []);
    questList.innerHTML = "";
    for (const q of QUEST_DEFS) {
      const isClaimed = claimed.has(q.id);
      const done = q.check(m);
      const [cur, max] = q.prog(m);
      const card = document.createElement("div");
      card.className = `quest-card${done && !isClaimed ? " ready" : ""}`;
      card.innerHTML = `
        <div class="talent-top">
          <div class="talent-name">${q.icon} ${q.title}</div>
          <div class="talent-lv">${cur} / ${max}</div>
        </div>
        <div class="talent-desc">${q.desc}</div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = done && !isClaimed ? "gold-btn" : "ghost-btn";
      btn.disabled = isClaimed || !done;
      btn.textContent = isClaimed ? "✅ 已领取" : done ? `领取 +${q.reward} ✨` : `奖励 +${q.reward} ✨`;
      btn.addEventListener("click", () => {
        if (isClaimed || !done) return;
        m.claimedQuests = [...(m.claimedQuests || []), q.id];
        m.stardust += q.reward;
        m.totalStardustEarned = (m.totalStardustEarned || 0) + q.reward;
        sfx.levelUp();
        persistAndPush();
        renderHub();
      });
      card.appendChild(btn);
      questList.appendChild(card);
    }
  }

  function renderBestiaryTab() {
    const m = getMeta();
    const b = m.bestiary || {};
    bestiaryGrid.innerHTML = "";
    for (const [key, label] of Object.entries(MONSTER_LABELS)) {
      const kills = b[key] || 0;
      const card = document.createElement("div");
      card.className = "bestiary-card";
      card.style.opacity = kills > 0 ? "1" : "0.52";
      card.innerHTML = `
        <div class="talent-top">
          <div class="talent-name">${label}</div>
          <div class="talent-lv">${kills > 0 ? `已击杀 ${kills}` : "未遭遇"}</div>
        </div>
      `;
      bestiaryGrid.appendChild(card);
    }
  }

  async function loadLeaderboard() {
    const daily = getDailyChallengeConfig();
    if (dailyDetailCard) {
      dailyDetailCard.innerHTML = `
        <div><b>📅 ${daily.date} 每日挑战</b> · 章节：${daily.chapter.icon} ${daily.chapter.name}</div>
        <div style="color:#ffe082;margin-top:3px">⚡ 法则【${daily.rule.name}】：${daily.rule.desc}</div>
      `;
    }
    if (!leaderboardList) return;
    leaderboardList.innerHTML = `<div class="lb-row">🔄 正在加载今日全服榜单...</div>`;
    try {
      const res = await cloud.getLeaderboard(daily.date);
      const rows = res.entries || [];
      if (rows.length === 0) {
        leaderboardList.innerHTML = `<div class="lb-row">暂无上榜记录，快去完成今日每日挑战拿下第一名！</div>`;
        return;
      }
      leaderboardList.innerHTML = rows
        .map(
          (r, i) => `
          <div class="lb-row">
            <span class="lb-rank">#${i + 1}</span>
            <span class="lb-name">${r.name}</span>
            <span>${formatTime(r.timeSec || 0)} · ${r.kills || 0}杀</span>
            <span class="lb-score">${r.score} 分</span>
          </div>`
        )
        .join("");
    } catch {
      leaderboardList.innerHTML = `<div class="lb-row">⚠️ 暂时无法连接排行榜服务器</div>`;
    }
  }

  function renderHub() {
    const m = getMeta();
    const metaVal = document.getElementById("meta-stardust-val");
    const talVal = document.getElementById("talent-stardust-val");
    const recEl = document.getElementById("meta-records");
    if (metaVal) metaVal.textContent = `${m.stardust}`;
    if (talVal) talVal.textContent = `${m.stardust}`;
    if (recEl) recEl.textContent = `通关 ${m.victories} 次 · 最佳 ${formatTime(m.bestTime)} · 最高 ${m.bestKills} 杀`;
    updateCloudPill();
    if (activeTab === "play") renderPlayTab();
    else if (activeTab === "relics") renderRelicsTab();
    else if (activeTab === "quests") renderQuestsTab();
    else if (activeTab === "bestiary") renderBestiaryTab();
  }

  // Wire Hub Tabs & Buttons
  document.querySelectorAll(".hub-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.getElementById("btn-start-run")?.addEventListener("click", () => {
    const m = getMeta();
    onStartRun({
      heroId: m.selectedHero || "storm",
      mode: m.selectedMode || "chapter",
      chapterId: m.selectedChapter || "ch1_shadow",
      difficulty: m.selectedDifficulty || "normal",
    });
  });
  btnResumeCp?.addEventListener("click", () => {
    if (pendingCheckpoint) onResumeCheckpoint(pendingCheckpoint);
  });
  document.getElementById("btn-hub-grimoire")?.addEventListener("click", () => onOpenGrimoire());
  document.getElementById("btn-refresh-lb")?.addEventListener("click", () => loadLeaderboard());

  // Wire Cloud Modal
  btnOpenCloud?.addEventListener("click", () => {
    cloudMsg.textContent = "";
    updateCloudPill();
    cloudOverlay.classList.remove("hidden");
    onModalChanged?.();
  });
  document.getElementById("btn-close-cloud")?.addEventListener("click", () => {
    cloudOverlay.classList.add("hidden");
    onModalChanged?.();
  });
  document.getElementById("btn-copy-code")?.addEventListener("click", async () => {
    const code = cloud.auth?.syncCode;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      cloudMsg.textContent = `✅ 已复制 6 位云同步码：${code}`;
    } catch {
      cloudMsg.textContent = `🔑 请手动记下同步码：${code}`;
    }
  });
  document.getElementById("btn-sync-now")?.addEventListener("click", async () => {
    cloudMsg.textContent = "🔄 正在上传最新存档...";
    const ok = await cloud.pushNow(getMeta());
    updateCloudPill();
    cloudMsg.textContent = ok ? "✅ 云端存档上传成功！" : "❌ 上传失败，请检查网络";
  });
  document.getElementById("btn-pull-code")?.addEventListener("click", async () => {
    const code = document.getElementById("input-sync-code")?.value?.trim().toUpperCase();
    if (!code || code.length < 4) {
      cloudMsg.textContent = "请输入有效的 6 位云同步码";
      return;
    }
    cloudMsg.textContent = "🔄 正在拉取云端档案...";
    try {
      const res = await cloud.pullBySyncCode(code);
      if (res.save) setMeta(mergeCloudSave(getMeta(), res.save));
      if (res.checkpoint) setCheckpoint(res.checkpoint);
      renderHub();
      cloudMsg.textContent = `✅ 成功切换至云档案 (${res.syncCode})！`;
    } catch (err) {
      cloudMsg.textContent = `❌ ${err.message}`;
    }
  });
  document.getElementById("btn-cloud-register")?.addEventListener("click", async () => {
    const u = document.getElementById("input-cloud-user")?.value?.trim();
    const p = document.getElementById("input-cloud-pass")?.value || "";
    cloudMsg.textContent = "🔄 正在绑定账号...";
    try {
      const res = await cloud.register(u, p, getMeta());
      updateCloudPill();
      cloudMsg.textContent = `✅ 账号 ${res.username} 绑定成功，同步码 ${res.syncCode}！`;
    } catch (err) {
      cloudMsg.textContent = `❌ ${err.message}`;
    }
  });
  document.getElementById("btn-cloud-login")?.addEventListener("click", async () => {
    const u = document.getElementById("input-cloud-user")?.value?.trim();
    const p = document.getElementById("input-cloud-pass")?.value || "";
    cloudMsg.textContent = "🔄 正在登录并同步...";
    try {
      const res = await cloud.login(u, p);
      if (res.save) setMeta(mergeCloudSave(getMeta(), res.save));
      if (res.checkpoint) setCheckpoint(res.checkpoint);
      renderHub();
      cloudMsg.textContent = `✅ 欢迎回来，${res.username}！云端存档已同步`;
    } catch (err) {
      cloudMsg.textContent = `❌ ${err.message}`;
    }
  });

  // Auto-init cloud guest / sync on load
  cloud.init(getMeta()).then(({ ok, profile }) => {
    if (ok && profile) {
      if (profile.save) setMeta(mergeCloudSave(getMeta(), profile.save));
      if (profile.checkpoint) setCheckpoint(profile.checkpoint);
    }
    renderHub();
  });

  return { renderHub, updateCloudPill, setCheckpoint };
}

// ---- In-Run Wandering Merchant Shop Modal ----
export function openMerchantShop(state, { onBuyDone, onClose }) {
  const overlay = document.getElementById("shop-overlay");
  const goldEl = document.getElementById("shop-gold-val");
  const grid = document.getElementById("shop-grid");
  const p = state.player;

  const unownedRelics = RELIC_DEFS.filter((r) => !(p.relics || []).includes(r.id));
  const pickedRelics = unownedRelics.sort(() => Math.random() - 0.5).slice(0, 2);
  const items = [
    ...pickedRelics.map((r) => ({
      icon: r.icon,
      title: r.name,
      desc: r.desc,
      cost: r.cost,
      bought: false,
      buy: () => {
        p.relics = [...(p.relics || []), r.id];
        r.apply(p);
      },
    })),
    {
      icon: "🧪",
      title: "圣泉生命药水",
      desc: "立即回复 60% 最大生命并获得 +25 护盾",
      cost: 30,
      bought: false,
      buy: () => {
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.6));
        p.shield = Math.min(p.maxHp, p.shield + 25);
      },
    },
    {
      icon: "📜",
      title: "奥术精研卷轴",
      desc: "随机将 1 个已学法术直接升 1 级，且奥义充能 +50%",
      cost: 42,
      bought: false,
      buy: () => {
        const up = p.spells.find((s) => s.lv < (SPELL_DEFS[s.id]?.maxLv || 5));
        if (up) up.lv++;
        p.ultCharge = Math.min(100, (p.ultCharge || 0) + 50);
      },
    },
  ];

  const renderShop = () => {
    goldEl.textContent = `${state.gold || 0}`;
    grid.innerHTML = "";
    for (const it of items) {
      const card = document.createElement("div");
      card.className = "shop-item";
      card.innerHTML = `
        <div class="talent-top">
          <div class="talent-name">${it.icon} ${it.title}</div>
          <div class="talent-lv">🪙 ${it.cost}</div>
        </div>
        <div class="talent-desc">${it.desc}</div>
      `;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = it.bought ? "ghost-btn" : "gold-btn";
      btn.disabled = it.bought || (state.gold || 0) < it.cost;
      btn.textContent = it.bought ? "✅ 已购买" : `购买 (🪙 ${it.cost})`;
      btn.addEventListener("click", () => {
        if (it.bought || (state.gold || 0) < it.cost) return;
        state.gold -= it.cost;
        it.bought = true;
        it.buy();
        sfx.levelUp();
        onBuyDone?.();
        renderShop();
      });
      card.appendChild(btn);
      grid.appendChild(card);
    }
  };

  const closeBtn = document.getElementById("btn-close-shop");
  closeBtn.onclick = () => {
    overlay.classList.add("hidden");
    onClose?.();
  };

  renderShop();
  overlay.classList.remove("hidden");
}

// ---- In-Run Elemental Shrine Modal ----
export function openShrineModal(state, { onPicked, onClose }) {
  const overlay = document.getElementById("shrine-overlay");
  const grid = document.getElementById("shrine-grid");
  const offers = [...SHRINE_OFFERS].sort(() => Math.random() - 0.5).slice(0, 2);

  grid.innerHTML = "";
  for (const off of offers) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "choice-card rare-card";
    btn.innerHTML = `
      <div class="card-head">
        <span class="card-icon">${off.icon}</span>
        <span class="card-tag">祭坛契约</span>
      </div>
      <div class="card-title">${off.title}</div>
      <div class="card-desc">${off.desc}</div>
    `;
    btn.addEventListener("click", () => {
      off.apply(state.player, state);
      sfx.levelUp();
      overlay.classList.add("hidden");
      onPicked?.(off);
    });
    grid.appendChild(btn);
  }

  const closeBtn = document.getElementById("btn-close-shrine");
  closeBtn.onclick = () => {
    overlay.classList.add("hidden");
    onClose?.();
  };

  overlay.classList.remove("hidden");
}
