"use strict";

(() => {
  const STORAGE_KEY = "series-100-watchlist-v2";
  const LEGACY_KEY = "series-100-watchlist-v1";
  const EXTRA_LOCAL_KEY = "series-extra-shows-local-v1";

  const STATUS_LABELS = {
    none: "未标记",
    queue: "待看",
    watching: "在看",
    watched: "已看完",
    dropped: "弃剧",
  };
  const PREF_CYCLE = ["", "喜欢", "一般", "不喜欢"];
  const RATING_PRESETS = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6];

  const topShows = (window.CATALOG || (typeof CATALOG !== "undefined" ? CATALOG : [])).map((show, index) => ({
    ...show,
    rank: index + 1,
    isExtra: false,
  }));
  const topById = new Map(topShows.map((s) => [s.imdbId, s]));

  const QUICK_PICKS = {
    moral: [
      { id: "tt0141842", blurb: "黑帮生意与中产家庭交织，现代反英雄剧的真正起点。" },
      { id: "tt5071412", blurb: "替毒枭洗钱的中产家庭越陷越深，步步滑向失控。" },
      { id: "tt2149175", blurb: "冷战潜伏夫妻在任务与家庭之间反复权衡，收尾封神。" },
    ],
    limited: [
      { id: "tt0185906", blurb: "1 季 10 集完结，真实战友情与顶格战争群像制作。" },
      { id: "tt9174558", blurb: "1 季讲透医药巨头如何推高成瘾危机，冷静克制的制度解剖。" },
      { id: "tt2401256", blurb: "1 季 8 集，一桩命案牵出整套司法机器的运转逻辑。" },
    ],
    power: [
      { id: "tt0804503", blurb: "60 年代广告业里的身份伪装、野心与权力流动。" },
      { id: "tt0384766", blurb: "2 季完结的 HBO 罗马元老院权谋，推进凌厉无废话。" },
      { id: "tt2442560", blurb: "谢尔比家族的帮派扩张与权力棋局，强风格家族史诗。" },
    ],
  };

  const TASTE_PICKS = [
    {
      id: "tt0141842",
      theme: "moral",
      fit: "最贴《绝命毒师》《继承之战》脉络",
      why: "现代美剧「道德灰色主角 + 复杂家族关系」的开山之作。东尼在黑帮老大、丈夫、父亲和心理咨询患者之间切换，越了解他越难替他辩护。",
      pace: "6 季 86 集 · 慢热但后劲极强，每季都能看到人物心理层次叠加。",
    },
    {
      id: "tt0804503",
      theme: "power",
      fit: "职场权力与人性暗流 · 对标《继承之战》",
      why: "表面写 60 年代麦迪逊大道广告公司，骨子里写身份伪装、地位焦虑和代际权争。台词极其克制，潜台词密度不输《继承之战》。",
      pace: "7 季 92 集 · 节奏偏优雅舒缓，适合晚上慢慢品人物和台词。",
    },
    {
      id: "tt5071412",
      theme: "moral",
      fit: "失控滑坡张力 · 对标《绝命毒师》",
      why: "一名财务顾问为保命替贩毒集团洗钱，全家搬到湖区后发现越想脱身越得把局做大。财务算计、夫妻博弈和道德退让环环相扣。",
      pace: "4 季 44 集 · 首集即入主线，单集钩子强，追剧阻力低。",
    },
    {
      id: "tt2149175",
      theme: "moral",
      fit: "人物转变与克制收尾 · 对标《风骚律师》",
      why: "一对在华盛顿郊区伪装成普通美国夫妻的苏联特工，在国家任务、真实感情与子女成长间被一步步逼到墙角，全剧收官水准顶尖。",
      pace: "6 季 75 集 · 谍战外壳下的婚姻与信仰剖析，越到后半程越稳。",
    },
    {
      id: "tt0286486",
      theme: "moral",
      fit: "高压道德深渊 · 对标《绝命毒师》",
      why: "突击队警探为了摆平眼前的麻烦，不断用更危险的手段去填窟窿。手持镜头带来极强临场感，第 1 集结尾就能定下全剧基调。",
      pace: "7 季 88 集 · 推进速度极快，被广泛公认为美剧史上最好的大结局之一。",
    },
    {
      id: "tt0384766",
      theme: "power",
      fit: "短篇高密权谋 · 对标《权力的游戏》早期",
      why: "从凯撒越过卢比孔河到屋大维崛起，通过两位普通士兵与元老院贵族双线交叉，把政治联盟、背叛与家族利益拍得干脆利落。",
      pace: "仅 2 季 22 集 · 体量轻、预算高、完全不注水。",
    },
    {
      id: "tt2442560",
      theme: "power",
      fit: "家族掌控权与反英雄成长",
      why: "一战后伯明翰谢尔比家族的帮派扩张史。汤米·谢尔比的野心、冷静算计与家族内部摩擦，加上强风格化视听，爽感与厚度兼具。",
      pace: "6 季 36 集 · 每季仅 6 集，节奏紧实，一口气就能刷完一季。",
    },
    {
      id: "tt0979432",
      theme: "power",
      fit: "政商黑帮同盟 · HBO 黄金时代质感",
      why: "禁酒令时期大西洋城财政官周旋于政客、私酒商与黑帮之间。群像铺排极扎实，既有权谋谈判也有大时代变迁。",
      pace: "5 季 56 集 · 慢工出细活，马丁·斯科塞斯执导首集。",
    },
    {
      id: "tt4158110",
      theme: "mind",
      fit: "高密结构与反转 · 对标《暗黑》",
      why: "白天是网络安全工程师、夜晚化身黑客的主角卷入扳倒跨国巨头的计划。不可靠叙事、资本批判与精巧伏笔层层套娃。",
      pace: "4 季 45 集 · 第 4 季封神，喜欢《暗黑》解谜感的话极易上头。",
    },
    {
      id: "tt0185906",
      theme: "limited",
      fit: "10 集神作 · 一周可完整看完",
      why: "从新兵训练到欧洲战场终结，每一集换一位连队成员视角。几乎没有煽情废话，克制而震撼，IMDb 9.4 分常年霸榜。",
      pace: "1 季 10 集（限定剧）· 随时开局，零拖沓。",
    },
    {
      id: "tt9174558",
      theme: "limited",
      fit: "制度解剖与资本责任 · 对标《切尔诺贝利》",
      why: "多时间线拆解普渡制药如何通过营销话术引爆美国阿片类药物危机。从药企董事会、一线医生到监管检察官，视角极其冷静锋利。",
      pace: "1 季 8 集（限定剧）· 商业与公共治理视角很贴财务/企业分析口味。",
    },
    {
      id: "tt2401256",
      theme: "limited",
      fit: "司法齿轮与压迫感 · 对标《切尔诺贝利》",
      why: "一次意外夜游把普通大学生拖进谋杀案指控，随后整套警检法与监狱系统如何一步步改造一个人。细节极真，气质冷峻。",
      pace: "1 季 8 集（限定剧）· 首集 78 分钟张力拉满。",
    },
    {
      id: "tt10048342",
      theme: "limited",
      fit: "爽利成长线 · 极易一口气刷完",
      why: "冷战背景下孤儿院天才女棋手一路登顶的成长史。把国际象棋博弈拍出动作片般的节奏感，成瘾与孤独自毁线也很立体。",
      pace: "1 季 7 集（限定剧）· 电影级服化道，周末两天就能收官。",
    },
    {
      id: "tt5348176",
      theme: "moral",
      fit: "荒诞黑色幽默 + 道德困境",
      why: "职业杀手意外爱上表演课，试图金盆洗手过正常生活，却被旧日选择不断拽回深渊。30 分钟一集，笑点和冷血反转并存。",
      pace: "4 季 32 集 · 单集仅半小时，轻松开局但越往后越锋利。",
    },
    {
      id: "tt1870479",
      theme: "power",
      fit: "高密度台词交锋 · 传媒与资本视角",
      why: "艾伦·索金标志性的高速对白，把新闻编辑部、母公司资本压力、政治攻防和职业理想碰撞拍得极具爽感。",
      pace: "3 季 25 集 · 台词控必看，篇幅适中。",
    },
  ];

  const EDITORIAL_SIMILAR = {
    tt0903747: {
      tt3032476: "同一叙事宇宙，专注角色如何一步步越过自己的道德底线。",
      tt5071412: "一个家庭被犯罪生意拖进泥潭，越想脱身，越得把局做大。",
      tt0141842: "家庭生活和犯罪事业纠缠在一起，越了解主角，越难替他辩护。",
      tt0286486: "核心人物越擅长解决眼前问题，自己制造的长期麻烦便越难收拾。",
      tt5348176: "擅长犯罪的人渴望换一种人生，旧日选择却一直塑造他的关系。",
    },
    tt7660850: {
      tt0804503: "把职场里的地位、欲望与身份伪装都写进复杂的人物关系。",
      tt1870479: "同样通过新闻公司观察传媒、资本和政治如何互相牵动。",
      tt1856010: "适合想继续看权力交易、私人关系和机构运作交缠的人。",
      tt0248654: "一家人的共同生意逼他们面对各自的家庭角色和长期积累的矛盾。",
      tt2575988: "把投资、创始团队和控制权争夺拍成冷幽默喜剧。",
    },
    tt5687612: {
      tt4374208: "亲密关系的狼狈和可爱并存，用尖刻幽默写成年人相处。",
      tt4370596: "从女性日常和家庭关系里捕捉温柔与尴尬，人物说话留有余地。",
      tt5024912: "女性友情与亲密关系并行，角色在尴尬与误会中逐渐看清自己。",
      tt3228420: "让不擅长亲密的人谈恋爱，用黑色幽默写自我破坏和脆弱。",
      tt4094300: "同样把叙事形式变成主角的心理语言，观众能听见她如何理解自己。",
    },
  };

  const el = (id) => document.getElementById(id);
  const escapeHtml = (text) =>
    String(text ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);

  const emptyRecord = {
    status: "none",
    preference: "",
    favorite: false,
    rating: null,
    progress: "",
    reason: "",
    lastExperienceDate: "",
    updated: "",
  };

  const state = {
    view: "catalog", // catalog | records | picks
    recordGroup: "watched", // watched | active | unwatched | dropped
    statusFilter: "all",
    quickPick: "moral",
    picksTheme: "all",
    selectedId: null,
    detailTab: "info",
    includeWatchedSimilar: false,
    backfillMode: false,
  };

  let notionSync = { syncedAt: "", records: {}, extraShows: [] };
  let localRecords = readLocalRecords();
  let localExtraShows = readLocalExtraShows();
  let toastTimer = null;

  function normalizeRecord(value) {
    if (!value || typeof value !== "object") return null;
    const status = Object.hasOwn(STATUS_LABELS, value.status) ? value.status : "none";
    const prefRaw = typeof value.preference === "string" ? value.preference.trim() : "";
    const preference = ["喜欢", "一般", "不喜欢"].includes(prefRaw)
      ? prefRaw
      : value.favorite === true
        ? "喜欢"
        : "";
    const rating =
      typeof value.rating === "number" && Number.isFinite(value.rating) && value.rating >= 0 && value.rating <= 10
        ? Math.round(value.rating * 100) / 100
        : null;
    const progress = typeof value.progress === "string" ? value.progress.slice(0, 2000) : "";
    const reason =
      typeof value.reason === "string"
        ? value.reason.slice(0, 4000)
        : typeof value.note === "string"
          ? value.note.slice(0, 4000)
          : "";
    const lastExperienceDate =
      typeof value.lastExperienceDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(value.lastExperienceDate.trim())
        ? value.lastExperienceDate.trim().slice(0, 10)
        : "";
    return {
      pageId: typeof value.pageId === "string" ? value.pageId : "",
      status,
      preference,
      favorite: preference === "喜欢",
      rating,
      progress,
      reason,
      lastExperienceDate,
      updated: typeof value.updated === "string" ? value.updated : "",
    };
  }

  function readLocalRecords() {
    const merged = {};
    for (const key of window.GaryNotionSync.readStored(STORAGE_KEY) ? [STORAGE_KEY] : [LEGACY_KEY]) {
      try {
        const raw = JSON.parse(window.GaryNotionSync.readStored(key) || "null");
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
        for (const [id, val] of Object.entries(raw)) {
          const norm = normalizeRecord(val);
          if (norm) merged[id] = norm;
        }
      } catch {
        // ignore
      }
    }
    return merged;
  }

  function readLocalExtraShows() {
    try {
      const raw = JSON.parse(window.GaryNotionSync.readStored(EXTRA_LOCAL_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((s) => s && s.imdbId && s.zh) : [];
    } catch {
      return [];
    }
  }

  function saveLocalRecords() {
    try {
      window.GaryNotionSync.saveStored(STORAGE_KEY, JSON.stringify(localRecords));
    } catch {
      toast("浏览器无法保存记录，建议先导出备份。");
    }
  }

  function saveLocalExtraShows() {
    try {
      window.GaryNotionSync.saveStored(EXTRA_LOCAL_KEY, JSON.stringify(localExtraShows));
    } catch {
      // ignore
    }
  }

  function allExtraShows() {
    const out = [];
    const seenIds = new Set();
    const seenNames = new Set();
    for (const s of [...(notionSync.extraShows || []), ...localExtraShows]) {
      if (!s || !s.imdbId) continue;
      const nameKey = searchKey(s.zh || s.en || "");
      if (seenIds.has(s.imdbId) || (nameKey && seenNames.has(nameKey))) continue;
      seenIds.add(s.imdbId);
      if (nameKey) seenNames.add(nameKey);
      out.push({ ...s, isExtra: true });
    }
    return out;
  }

  function allShows() {
    return [...topShows, ...allExtraShows()];
  }

  function showById(id) {
    return topById.get(id) || allExtraShows().find((s) => s.imdbId === id) || null;
  }

  function hasExplicitData(rec) {
    return Boolean(
      rec &&
        (rec.status !== "none" ||
          rec.preference ||
          rec.favorite ||
          rec.rating !== null ||
          rec.progress ||
          rec.reason)
    );
  }

  function recordFor(id) {
    const local = localRecords[id];
    const remote = notionSync.records[id];
    let rec;
    if (!local && !remote) rec = { ...emptyRecord };
    else if (!local) rec = { ...remote };
    else if (!remote) rec = { ...local };
    else if (!local.updated) rec = hasExplicitData(remote) ? { ...remote } : { ...local };
    else if (remote.updated && remote.updated > local.updated) rec = { ...remote };
    else rec = { ...local, pageId: local.pageId || remote.pageId || "" };

    if (!window.GaryNotionSync?.journalReady?.()) {
      rec.reason = "";
    }
    return rec;
  }

  function formatSyncTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .format(d)
      .replace("T", " ");
  }

  function toast(text) {
    if (window.GaryNotionSync.hasStorageError()) text = "本机存储失败，请在离开前导出记录";
    const node = el("toast");
    node.textContent = text;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.hidden = true;
    }, 3000);
  }

  function searchKey(text) {
    return String(text || "")
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\p{Mark}|\p{Punctuation}/gu, "");
  }

  function formatSeasons(show) {
    if (show.limited) return "限定剧";
    const n = show.seasons || 1;
    return show.isExtra && show.finished === false ? `${n} 季 · 连载中` : `${n} 季`;
  }

  function dateLabel(date) {
    return date ? String(date).replaceAll("-", ".") : "—";
  }

  function bumpProgress(progress) {
    const text = String(progress || "").trim();
    if (!text) return "S1E1";
    const ratio = text.match(/^(\d+)(\s*\/\s*)(\d+)$/);
    if (ratio) return +ratio[1] >= +ratio[3] ? "" : (+ratio[1] + 1) + ratio[2] + ratio[3];
    const match = text.match(/^(S\s*\d+\s*E|(?:第\s*\d+\s*季\s*)?第\s*|E|\s*)(\d+)(\s*集)?$/i);
    if (!match || (match[1].includes("第") && !match[3])) return "";
    return match[1] + String(Number(match[2]) + 1).padStart(match[2].length, "0") + (match[3] || "");
  }

  const drafts = new Map();
  const detailFields = {
    progress: "detail-progress-input", rating: "detail-rating-input",
    reason: "detail-reason-input", lastExperienceDate: "detail-last-date-input",
  };
  document.addEventListener("input", event => {
    const field = Object.keys(detailFields).find(k => detailFields[k] === event.target.id);
    if (!state.selectedId || !field) return;
    const draft = drafts.get(state.selectedId) || {};
    draft[field] = event.target.value;
    drafts.set(state.selectedId, draft);
  });

  function todayLocalIso() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  }

  function updateRecord(id, rawPatch, successMsg) {
    const show = showById(id);
    if (!show) return;
    const prev = recordFor(id);
    const patch = { ...rawPatch };
    // P1-7: auto-record 上次体验 = today when updating progress or entering watching/watched unless backfillMode
    const progressAdvanced =
      Object.hasOwn(patch, "progress") &&
      String(patch.progress || "").trim() !== "" &&
      String(patch.progress || "").trim() !== String(prev.progress || "").trim();
    const statusActivated =
      Object.hasOwn(patch, "status") &&
      (patch.status === "watching" || patch.status === "watched") &&
      patch.status !== prev.status;
    if (!state.backfillMode && !Object.hasOwn(patch, "lastExperienceDate") && (progressAdvanced || statusActivated)) {
      patch.lastExperienceDate = todayLocalIso();
    }

    const nextPref = Object.hasOwn(patch, "preference")
      ? patch.preference
      : Object.hasOwn(patch, "favorite")
        ? patch.favorite
          ? "喜欢"
          : prev.preference === "喜欢"
            ? ""
            : prev.preference
        : prev.preference;
    const next = {
      ...prev,
      ...patch,
      preference: nextPref,
      favorite: nextPref === "喜欢",
      updated: new Date().toISOString(),
    };
    localRecords[id] = next;
    saveLocalRecords();
    if (successMsg) toast(successMsg);
    if (!window.GaryNotionSync.hasStorageError() && drafts.has(id)) {
      for (const field of Object.keys(patch)) delete drafts.get(id)[field];
    }

    const syncPatch = { ...patch };
    if (Object.hasOwn(patch, "preference")) {
      syncPatch.preference = nextPref;
      syncPatch.favorite = nextPref === "喜欢";
    }
    const before = {};
    for (const k of Object.keys(syncPatch)) {
      if (Object.hasOwn(prev, k)) before[k] = prev[k];
    }
    window.GaryNotionSync?.push("series", {
      id,
      pageId: notionSync.records[id]?.pageId || next.pageId || "",
      zh: show.zh || "",
      en: show.en || "",
      createIfMissing: true,
      item: {
        imdbId: show.realImdbId || (show.isExtra ? "" : show.imdbId),
        zh: show.zh,
        en: show.en,
        seasons: show.seasons,
        limited: show.limited,
        finished: show.finished ?? !show.isExtra,
        genres: show.genres,
      },
      patch: syncPatch,
      before,
    });

    renderAll();
    if (el("detail").open && state.selectedId === id) {
      renderDetail();
    }
  }

  function updateSyncUI() {
    const stamp = formatSyncTime(notionSync.syncedAt);
    const footer = el("sync-status");
    if (footer) {
      footer.textContent = stamp
        ? `观剧档案 · 已同步 Notion（${stamp}）`
        : "观剧档案 · 公开目录模式（右下角登录后同步私人记录）";
    }
    const clearBtn = el("clear-local");
    if (clearBtn) {
      const count = Object.keys(localRecords).length;
      clearBtn.hidden = !(stamp && count > 0);
      if (count > 0) clearBtn.textContent = `以 Notion 为准清除本机覆盖（${count}）`;
    }
    const loginBanner = el("records-login-banner");
    if (loginBanner) {
      const signedIn = Boolean(window.GaryNotionSync?.isSignedIn?.());
      loginBanner.hidden = signedIn || Boolean(stamp);
    }
  }

  function computeStats() {
    const topRecs = topShows.map((s) => ({ show: s, rec: recordFor(s.imdbId) }));
    const extras = allExtraShows().map((s) => ({ show: s, rec: recordFor(s.imdbId) }));
    const all = [...topRecs, ...extras];

    const watchedTop = topRecs.filter((x) => x.rec.status === "watched").length;
    const watchedExtra = extras.filter((x) => x.rec.status === "watched").length;
    const watchingList = all.filter(x => x.rec.status === "watching").sort((a,b) =>
      (b.rec.lastExperienceDate || b.rec.updated || "").localeCompare(a.rec.lastExperienceDate || a.rec.updated || "") ||
      (b.rec.updated || "").localeCompare(a.rec.updated || ""));
    const queueCount = all.filter((x) => x.rec.status === "queue").length;
    const droppedCount = all.filter((x) => x.rec.status === "dropped").length;
    const unwatchedTop = topRecs.filter((x) => x.rec.status !== "watched" && x.rec.status !== "dropped").length;
    const favCount = all.filter((x) => x.rec.favorite).length;

    return {
      topTotal: topShows.length,
      extraTotal: extras.length,
      watchedTop,
      watchedExtra,
      watchedAll: watchedTop + watchedExtra,
      watchingList,
      activeCount: watchingList.length + queueCount,
      queueCount,
      unwatchedTop,
      droppedCount,
      favCount,
    };
  }

  function renderHeroAndStats(stats) {
    el("stat-total").textContent = String(stats.topTotal);
    el("stat-watched").textContent = String(stats.watchedAll);
    el("stat-watched-label").textContent =
      stats.watchedExtra > 0 ? `已看过（含榜单外 ${stats.watchedExtra}）` : "已看过";
    el("stat-watching").textContent = String(stats.activeCount);
    el("stat-favorite").textContent = String(stats.favCount);

    el("rg-count-watched").textContent = String(stats.watchedAll);
    el("rg-sub-watched").textContent = `百大 ${stats.watchedTop}/${stats.topTotal} · 榜单外 ${stats.watchedExtra}`;
    el("rg-count-active").textContent = String(stats.activeCount);
    el("rg-sub-active").textContent = `在看 ${stats.watchingList.length} · 待看 ${stats.queueCount}`;
    el("rg-count-unwatched").textContent = String(stats.unwatchedTop);
    el("rg-count-dropped").textContent = String(stats.droppedCount);

    // Dynamic spotlight card on Hero
    const spot = el("hero-spotlight");
    if (stats.watchingList.length > 0) {
      const first = stats.watchingList[0];
      spot.dataset.openDetail = first.show.imdbId;
      el("spotlight-kicker").textContent = "正在追 · 点击继续记录";
      el("spotlight-title").textContent = first.show.zh;
      el("spotlight-meta").textContent = [
        first.rec.progress ? `当前进度 ${first.rec.progress}` : "正在观看",
        first.show.imdb ? `IMDb ${first.show.imdb.toFixed(1)}` : "",
        formatSeasons(first.show),
      ]
        .filter(Boolean)
        .join(" · ");
    } else {
      const nextPick =
        TASTE_PICKS.map((p) => ({ p, show: topById.get(p.id) })).find(
          ({ show }) => show && recordFor(show.imdbId).status !== "watched"
        ) || { p: TASTE_PICKS[0], show: topById.get("tt0141842") };
      if (nextPick.show) {
        spot.dataset.openDetail = nextPick.show.imdbId;
        el("spotlight-kicker").textContent = nextPick.p.fit;
        el("spotlight-title").textContent = nextPick.show.zh;
        el("spotlight-meta").textContent = `IMDb ${nextPick.show.imdb.toFixed(1)} · ${formatSeasons(nextPick.show)}`;
      }
    }

    // Continue watching strip (shown in catalog & records views if watching shows exist)
    const strip = el("continue-strip");
    const showContinue = stats.watchingList.length > 0 && state.view !== "picks";
    strip.hidden = !showContinue;
    if (showContinue) {
      el("continue-grid").innerHTML = stats.watchingList
        .map(({ show, rec }) => {
          const prog = rec.progress || "未填进度";
          const nextProg = bumpProgress(rec.progress);
          return `<article class="continue-card">
            <div class="continue-top">
              <div>
                <button type="button" class="continue-title" data-open-detail="${escapeHtml(show.imdbId)}">${escapeHtml(show.zh)}</button>
                <div class="card-meta">${show.isExtra ? '<span class="extra-badge">榜单外</span>' : `<span class="rank">#${String(show.rank).padStart(2, "0")}</span>`}<span>${escapeHtml(formatSeasons(show))}</span>${show.imdb ? `<span>IMDb ${show.imdb.toFixed(1)}</span>` : ""}</div>
              </div>
              <span class="progress-pill">${escapeHtml(prog)}</span>
            </div>
            <div class="continue-actions">
              <button type="button" class="action" data-bump-progress="${escapeHtml(show.imdbId)}" >${nextProg ? "+1 集 · 已看至 " + escapeHtml(nextProg) : "手动更新进度"}</button>
              <button type="button" class="action" data-mark-watched="${escapeHtml(show.imdbId)}">✓ 标为已看完</button>
              <button type="button" class="action quiet" data-note="${escapeHtml(show.imdbId)}">✎ 随手记</button>
            </div>
          </article>`;
        })
        .join("");
    }
  }

  function renderQuickPicks() {
    for (const btn of el("quick-pick-tabs").querySelectorAll("[data-qpick]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.qpick === state.quickPick));
    }
    const items = QUICK_PICKS[state.quickPick] || [];
    el("quick-pick-grid").innerHTML = items
      .map(({ id, blurb }) => {
        const show = topById.get(id);
        if (!show) return "";
        const rec = recordFor(id);
        const tagText = rec.status === "watched" ? "已看过" : formatSeasons(show);
        return `<button type="button" class="qpick-card" data-open-detail="${escapeHtml(id)}">
          <div class="qpick-top">
            <span>#${String(show.rank).padStart(2, "0")} · ${escapeHtml(tagText)}</span>
            <span class="qpick-score">IMDb ${show.imdb.toFixed(1)}</span>
          </div>
          <strong>${escapeHtml(show.zh)}</strong>
          <p>${escapeHtml(blurb)}</p>
        </button>`;
      })
      .join("");
  }

  function renderPreferenceBadge(pref) {
    if (pref === "喜欢") return '<span class="pref-badge pref-like">♥ 喜欢</span>';
    if (pref === "一般") return '<span class="pref-badge pref-mid">一般</span>';
    if (pref === "不喜欢") return '<span class="pref-badge pref-dislike">不喜欢</span>';
    return "";
  }

  function renderShowCard(show) {
    const id = show.imdbId;
    const rec = recordFor(id);
    const watched = rec.status === "watched";
    const watching = rec.status === "watching";
    const hasJournal = Boolean(window.GaryNotionSync?.journalReady?.() && notionSync.records[id]?.reason);
    const prefBtnClass =
      rec.preference === "喜欢"
        ? "action pref-active-like"
        : rec.preference === "一般"
          ? "action pref-active-mid"
          : "action";
    const prefBtnText =
      rec.preference === "喜欢"
        ? "♥ 喜欢"
        : rec.preference === "一般"
          ? "• 一般"
          : rec.preference === "不喜欢"
            ? "× 不喜欢"
            : "♡ 喜好";

    const rankHtml = show.isExtra
      ? '<span class="extra-badge">榜单外</span>'
      : `<span class="rank">#${String(show.rank).padStart(2, "0")}</span>`;

    const datesHtml =
      show.first || show.finalEnd
        ? `<dl class="dates">
            <div><dt>首播</dt><dd>${escapeHtml(dateLabel(show.first))}</dd></div>
            <div><dt>最终季</dt><dd>${escapeHtml(
              show.finalStart && show.finalEnd && show.finalStart !== show.finalEnd
                ? `${dateLabel(show.finalStart)} 至 ${dateLabel(show.finalEnd)}`
                : dateLabel(show.finalEnd || show.finalStart)
            )}</dd></div>
          </dl>`
        : "";

    return `<article class="card ${watched ? "is-watched" : ""} ${watching ? "is-watching" : ""}">
      <div class="card-top">
        <div class="card-meta">
          ${rankHtml}
          <span>${escapeHtml(formatSeasons(show))}</span>
          ${rec.status === "watching" ? `<span class="progress-pill">${escapeHtml(rec.progress || "在看")}</span>` : ""}
          ${rec.status === "queue" ? '<span class="pref-badge pref-mid">待看</span>' : ""}
          ${rec.status === "dropped" ? '<span class="pref-badge pref-dislike">弃剧</span>' : ""}
          ${rec.rating !== null ? `<span class="my-score-badge">我的 ${rec.rating}</span>` : ""}
          ${renderPreferenceBadge(rec.preference)}
        </div>
        ${
          typeof show.imdb === "number"
            ? `<div class="score-box"><strong>${show.imdb.toFixed(1)}</strong><small>IMDb</small></div>`
            : ""
        }
      </div>
      <h3><button type="button" class="card-title" data-open-detail="${escapeHtml(id)}">${escapeHtml(show.zh)}</button></h3>
      ${show.en ? `<p class="english" lang="en">${escapeHtml(show.en)}</p>` : ""}
      ${show.genres?.length ? `<div class="tags">${show.genres.map((g) => `<span class="tag">${escapeHtml(g)}</span>`).join("")}</div>` : ""}
      ${show.summary ? `<p class="summary">${escapeHtml(show.summary)}</p>` : '<p class="summary">点击进入剧集档案，可记录进度、评分与随手记。</p>'}
      ${datesHtml}
      <div class="card-bottom">
        <div class="actions-start">
          <button type="button" class="action" data-toggle-watched="${escapeHtml(id)}" aria-pressed="${watched}">${watched ? "✓ 已看过" : "标已看"}</button>
          <button type="button" class="${prefBtnClass}" data-cycle-pref="${escapeHtml(id)}" title="点击切换：喜欢 → 一般 → 不喜欢 → 清除">${prefBtnText}</button>
          <button type="button" class="gj-write action quiet" data-note="${escapeHtml(id)}">✎ 随手记${hasJournal ? " · 已记" : ""}</button>
        </div>
        ${!show.isExtra ? `<button type="button" class="action quiet" data-open-similar="${escapeHtml(id)}">相似</button>` : ""}
      </div>
    </article>`;
  }

  function matchesFilter(show) {
    const rec = recordFor(show.imdbId);
    if (state.view === "records") {
      if (state.recordGroup === "watched") return rec.status === "watched";
      if (state.recordGroup === "active") return rec.status === "watching" || rec.status === "queue";
      if (state.recordGroup === "dropped") return rec.status === "dropped";
      return !show.isExtra && rec.status !== "watched" && rec.status !== "dropped";
    }
    switch (state.statusFilter) {
      case "unwatched":
        return rec.status !== "watched" && rec.status !== "dropped";
      case "watching":
        return rec.status === "watching";
      case "queue":
        return rec.status === "queue";
      case "watched":
        return rec.status === "watched";
      case "favorite":
        return rec.preference === "喜欢";
      case "neutral":
        return rec.preference === "一般";
      case "dropped":
        return rec.status === "dropped";
      default:
        return true;
    }
  }

  function sortShows(list) {
    const mode = el("sort").value;
    return list.sort((a, b) => {
      const ra = recordFor(a.imdbId);
      const rb = recordFor(b.imdbId);
      if (state.view === "records" && state.recordGroup === "active") {
        const aw = ra.status === "watching" ? 0 : 1;
        const bw = rb.status === "watching" ? 0 : 1;
        if (aw !== bw) return aw - bw;
      }
      if (mode === "my-rating") {
        const sa = ra.rating ?? -1;
        const sb = rb.rating ?? -1;
        if (sb !== sa) return sb - sa;
      } else if (mode === "end") {
        const cmp = (b.finalEnd || "").localeCompare(a.finalEnd || "");
        if (cmp) return cmp;
      } else if (mode === "first") {
        const cmp = (a.first || "9999").localeCompare(b.first || "9999");
        if (cmp) return cmp;
      } else if (mode === "short") {
        const cmp = (a.seasons || 99) - (b.seasons || 99);
        if (cmp) return cmp;
      }
      return (a.rank || 999) - (b.rank || 999) || (b.imdb || 0) - (a.imdb || 0);
    });
  }

  function renderLibrary() {
    const queryWords = searchKey(el("search").value).trim().split(/\s+/).filter(Boolean);
    const activeGenre = el("genre").value;
    const activeFormat = el("format").value;
    const extraOnly = state.view === "records" && el("extra-only").checked;
    const extras = allExtraShows();

    el("extra-only-wrap").hidden = !(state.view === "records" && extras.length > 0 && state.recordGroup !== "unwatched");

    const sourceList = state.view === "catalog" ? topShows : allShows();
    const filtered = sortShows(
      sourceList.filter((show) => {
        if (!matchesFilter(show)) return false;
        if (extraOnly && !show.isExtra) return false;
        if (activeGenre && !(show.genres || []).includes(activeGenre)) return false;
        if (activeFormat === "limited" && !show.limited) return false;
        if (activeFormat === "regular" && show.limited) return false;
        if (!queryWords.length) return true;
        const hay = searchKey([show.zh, show.en, ...(show.genres || []), ...(show.themes || []), show.summary].join(" "));
        return queryWords.every((w) => hay.includes(w));
      })
    );

    el("result-count").textContent = `${filtered.length} 部剧集`;
    el("grid").innerHTML = filtered.map(renderShowCard).join("");
    el("empty").hidden = filtered.length > 0;
    if (!filtered.length) {
      el("empty-desc").textContent =
        state.view === "records" && state.recordGroup === "watched" && !window.GaryNotionSync?.isSignedIn?.()
          ? "请先点击右下角「Google 登录」同步你的个人已看过档案，或直接去百大完结榜单标记。"
          : queryWords.length || activeGenre || activeFormat || extraOnly
            ? "试试放宽搜索关键词或重置筛选条件。"
            : "当前分组还没有剧集，可以去「百大完结榜单」勾选，或点右上角记录榜单外剧集。";
    }

    for (const btn of el("status-tabs").querySelectorAll("[data-status]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.status === state.statusFilter));
    }
  }

  function renderPicksView() {
    const unwatchedOnly = el("picks-unwatched").checked;
    for (const btn of el("picks-themes").querySelectorAll("[data-ptheme]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.ptheme === state.picksTheme));
    }
    const items = TASTE_PICKS.filter((item) => {
      if (state.picksTheme !== "all" && item.theme !== state.picksTheme) return false;
      const show = topById.get(item.id);
      if (!show) return false;
      if (unwatchedOnly && recordFor(item.id).status === "watched") return false;
      return true;
    });
    el("picks-count").textContent = `${items.length} 部精选`;
    el("picks-empty").hidden = items.length > 0;
    el("picks-cards").innerHTML = items
      .map((item) => {
        const show = topById.get(item.id);
        const rec = recordFor(item.id);
        const watched = rec.status === "watched";
        const inQueue = rec.status === "queue";
        const watching = rec.status === "watching";
        return `<article class="pick-card">
          <div class="card-top">
            <div>
              <span class="pick-fit">${escapeHtml(item.fit)}</span>
              <div class="card-meta" style="margin-top:8px">
                <span class="rank">#${String(show.rank).padStart(2, "0")}</span>
                <span>${escapeHtml(formatSeasons(show))}</span>
                <span>${escapeHtml(show.genres.join(" / "))}</span>
              </div>
              <h3 style="margin-top:6px"><button type="button" class="card-title" data-open-detail="${escapeHtml(show.imdbId)}">${escapeHtml(show.zh)}</button></h3>
              <p class="english" lang="en">${escapeHtml(show.en)}</p>
            </div>
            <div class="score-box"><strong>${show.imdb.toFixed(1)}</strong><small>IMDb</small></div>
          </div>
          <p class="pick-why">${escapeHtml(item.why)}</p>
          <p class="pick-pace">${escapeHtml(item.pace)}</p>
          <div class="card-bottom">
            <div class="actions-start">
              <button type="button" class="action" data-set-status="${escapeHtml(show.imdbId)}" data-status-val="${inQueue ? "none" : "queue"}" aria-pressed="${inQueue}">${inQueue ? "✓ 已在待看" : "+ 加入待看"}</button>
              <button type="button" class="action" data-set-status="${escapeHtml(show.imdbId)}" data-status-val="${watching ? "none" : "watching"}" aria-pressed="${watching}">${watching ? "正在追" : "开始看"}</button>
              <button type="button" class="action" data-toggle-watched="${escapeHtml(show.imdbId)}" aria-pressed="${watched}">${watched ? "✓ 已看过" : "标已看"}</button>
            </div>
            <button type="button" class="action quiet" data-open-detail="${escapeHtml(show.imdbId)}">查看详情 →</button>
          </div>
        </article>`;
      })
      .join("");
  }

  function renderAll() {
    updateSyncUI();
    const stats = computeStats();
    renderHeroAndStats(stats);
    if (state.view === "catalog") renderQuickPicks();
    if (state.view !== "picks") renderLibrary();
    if (state.view === "picks") renderPicksView();
  }

  function applyRoute({ scroll = true } = {}) {
    const hash = window.location.hash || "#catalog";
    let nextView = "catalog";
    let nextGroup = state.recordGroup;

    if (hash === "#picks") {
      nextView = "picks";
    } else if (["#watched", "#watching", "#unwatched", "#dropped", "#records"].includes(hash)) {
      nextView = "records";
      nextGroup =
        hash === "#watching"
          ? "active"
          : hash === "#unwatched"
            ? "unwatched"
            : hash === "#dropped"
              ? "dropped"
              : "watched";
    }

    const changed = state.view !== nextView || (nextView === "records" && state.recordGroup !== nextGroup);
    state.view = nextView;
    state.recordGroup = nextGroup;
    if (changed) {
      el("search").value = "";
      el("genre").value = "";
      el("format").value = "";
      el("extra-only").checked = false;
      state.statusFilter = "all";
    }

    el("catalog-hero").hidden = nextView !== "catalog";
    el("catalog-stats").hidden = nextView !== "catalog";
    el("quick-picks").hidden = nextView !== "catalog";
    el("records-panel").hidden = nextView !== "records";
    el("library").hidden = nextView === "picks";
    el("picks").hidden = nextView !== "picks";
    el("status-tabs").hidden = nextView === "records";

    const titles = {
      catalog: ["百大完结榜单", "精选 100 部已完结英美剧、国际佳作与限定剧，IMDb 评分与个人记录一目了然。"],
      watched: ["已看过的剧集", "涵盖百大完结榜单与你记录的榜单外剧集，可按我的评分排序回顾。"],
      active: ["在看与待看片单", "正在追的剧集置顶显示，可直接推进集数进度。"],
      unwatched: ["百大榜单 · 未看过", "从尚未看过的百部经典里筛选下一部。"],
      dropped: ["已弃剧", "曾经试看但决定暂停或放弃的剧集。"],
    };
    const [t, desc] = nextView === "catalog" ? titles.catalog : titles[nextGroup];
    el("library-title").textContent = t;
    el("library-desc").textContent = desc;

    for (const nav of document.querySelectorAll("header nav [data-view]")) {
      if (nav.dataset.view === nextView) nav.setAttribute("aria-current", "page");
      else nav.removeAttribute("aria-current");
    }
    for (const a of document.querySelectorAll(".record-groups a")) {
      if (a.dataset.rgroup === nextGroup) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }

    renderAll();
    if (scroll) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  // ---------- Detail Modal ----------
  function similarMatches(show) {
    if (show.isExtra) return [];
    const curated = EDITORIAL_SIMILAR[show.imdbId] || {};
    const curatedIds = Object.keys(curated);
    return topShows
      .filter((c) => c.imdbId !== show.imdbId && (state.includeWatchedSimilar || recordFor(c.imdbId).status !== "watched"))
      .map((candidate) => {
        const sharedGenres = (show.genres || []).filter((g) => (candidate.genres || []).includes(g));
        const sharedThemes = (show.themes || []).filter((t) => (candidate.themes || []).includes(t));
        const reason = curated[candidate.imdbId];
        const weight = reason
          ? 40 - 3 * curatedIds.indexOf(candidate.imdbId)
          : 5 * sharedThemes.length + sharedGenres.filter((g) => g !== "剧情").length * 2.5;
        return { candidate, sharedGenres, sharedThemes, reason, weight };
      })
      .filter((m) => m.weight > 0)
      .sort((a, b) => b.weight + b.candidate.imdb - (a.weight + a.candidate.imdb) || a.candidate.rank - b.candidate.rank)
      .slice(0, 8);
  }

  function renderDetail() {
    const show = showById(state.selectedId);
    if (!show) return;
    const id = show.imdbId;
    const rec = recordFor(id);
    const canJournal = Boolean(window.GaryNotionSync?.journalReady?.());

    el("detail-kicker").textContent = `${show.isExtra ? "榜单外剧集" : `百大完结 #${String(show.rank).padStart(2, "0")}`} · ${formatSeasons(show)}`;

    const tabsHtml = show.isExtra
      ? ""
      : `<div class="detail-tabs">
          <button type="button" data-dtab="info" aria-pressed="${state.detailTab === "info"}">档案与个人记录</button>
          <button type="button" data-dtab="similar" aria-pressed="${state.detailTab === "similar"}">相似推荐</button>
        </div>`;

    let bodyHtml = "";
    if (state.detailTab === "similar" && !show.isExtra) {
      const matches = similarMatches(show);
      bodyHtml = `
        <p class="detail-note">从百大完结榜单中匹配相近的主题和类型，并综合 IMDb 评分排序。</p>
        <label class="check"><input id="include-watched-sim" type="checkbox" ${state.includeWatchedSimilar ? "checked" : ""}> 显示已看过的剧集</label>
        <div class="recommendations">
          ${
            matches.length
              ? matches
                  .map(({ candidate, sharedGenres, sharedThemes, reason }) => {
                    const common = [...sharedThemes, ...sharedGenres.filter((g) => g !== "剧情")];
                    return `<article class="match">
                      <h3>
                        <button type="button" class="card-title" data-open-detail="${escapeHtml(candidate.imdbId)}">${escapeHtml(candidate.zh)}</button>
                        <span class="tag">IMDb ${candidate.imdb.toFixed(1)}</span>
                        <span class="tag">${escapeHtml(formatSeasons(candidate))}</span>
                      </h3>
                      ${common.length ? `<p>相似点 · ${escapeHtml(common.join(" · "))}</p>` : ""}
                      ${reason ? `<p style="color:var(--text)">${escapeHtml(reason)}</p>` : ""}
                    </article>`;
                  })
                  .join("")
              : '<p class="detail-note">暂无更多未看过的相似剧集。</p>'
          }
        </div>`;
    } else {
      const imdbLink = show.realImdbId || (!show.isExtra ? show.imdbId : "");
      const linksHtml = [
        imdbLink ? `<a href="https://www.imdb.com/title/${escapeHtml(imdbLink)}/" target="_blank" rel="noopener noreferrer">IMDb 页面 ↗</a>` : "",
        show.source ? `<a href="${escapeHtml(show.source)}" target="_blank" rel="noopener noreferrer">资料来源 ↗</a>` : "",
      ]
        .filter(Boolean)
        .join("");

      bodyHtml = `
        <div class="tags">
          ${(show.genres || []).map((g) => `<span class="tag">${escapeHtml(g)}</span>`).join("")}
          ${(show.themes || []).map((t) => `<span class="tag theme">${escapeHtml(t)}</span>`).join("")}
        </div>
        ${show.summary ? `<p class="summary" style="margin-top:0">${escapeHtml(show.summary)}</p>` : ""}
        ${show.note ? `<p class="detail-note">${escapeHtml(show.note)}</p>` : ""}
        ${linksHtml ? `<div class="links">${linksHtml}</div>` : ""}

        <form id="detail-record-form" class="record-editor">
          <h3>我的观剧记录</h3>

          <div class="field-block">
            <span class="field-label">观看状态</span>
            <div class="choice-row">
              ${Object.entries(STATUS_LABELS)
                .map(
                  ([val, label]) =>
                    `<button type="button" class="choice-pill ${rec.status === val ? "is-active" : ""}" data-edit-status="${val}">${label}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="field-block">
            <span class="field-label">快捷喜好（再次点击可取消）</span>
            <div class="choice-row">
              ${["喜欢", "一般", "不喜欢"]
                .map(
                  (pref) =>
                    `<button type="button" class="choice-pill ${
                      rec.preference === pref ? (pref === "喜欢" ? "is-active-like" : "is-active") : ""
                    }" data-edit-pref="${pref}">${pref === "喜欢" ? "♥ 喜欢" : pref}</button>`
                )
                .join("")}
            </div>
          </div>

          <div class="field-block">
            <span class="field-label">个人评分（10 分制 · 支持 0.5 分快捷点选或自定义）</span>
            <div class="rating-row">
              ${RATING_PRESETS.map(
                (v) =>
                  `<button type="button" class="rating-chip ${rec.rating === v ? "is-active" : ""}" data-edit-rating="${v}">${v}</button>`
              ).join("")}
              <input id="detail-rating-input" class="rating-input" type="number" min="0" max="10" step="any" placeholder="自定义" value="${rec.rating ?? ""}">
              <button type="button" class="action quiet" data-edit-rating="clear">清除</button>
            </div>
          </div>

          <div class="field-block">
            <label class="field-label" for="detail-progress-input">已看至（可用 S1E5 或 5/10）</label>
            <div class="progress-input-row">
              <input id="detail-progress-input" class="text-input" type="text" maxlength="200" placeholder="如 S1E5、第 2 季第 3 集" value="${escapeHtml(rec.progress)}">
              <button type="button" class="action" id="detail-bump-btn">+1 集</button>
            </div>
          </div>

          <div class="field-block">
            <label class="field-label" for="detail-last-date-input">上次体验日期（更新进度自动记录今日，补录模式或手动可清空）</label>
            <div class="progress-input-row">
              <input id="detail-last-date-input" class="text-input" type="date" value="${escapeHtml(rec.lastExperienceDate || "")}">
              <span class="detail-note" style="margin:0">${rec.lastExperienceDate ? "" : "日期不详"}</span>
              ${rec.lastExperienceDate ? `<button type="button" class="action quiet" id="detail-clear-date-btn">清空</button>` : ""}
            </div>
          </div>

          <div class="field-block">
            <label class="field-label" for="detail-reason-input">一句话短评 / 观剧记录（仅登录后可见与保存）</label>
            ${
              canJournal
                ? `<textarea id="detail-reason-input" rows="3" maxlength="4000" placeholder="记下你为什么喜欢或一般，也可用右侧「随手记」按日期追加长感受">${escapeHtml(rec.reason)}</textarea>`
                : `<p class="detail-note">私人短评与历史感受受隐私保护，点击右下角「Google 登录」后自动解锁。</p>`
            }
          </div>

          <div class="editor-footer">
            <button type="button" class="action" data-note="${escapeHtml(id)}">✎ 打开随手记（按日期追加）</button>
            <button type="submit" class="cta">保存进度与评分</button>
          </div>
        </form>`;
    }

    el("detail-body").innerHTML = `
      <div class="detail-header">
        <div>
          <h2 id="detail-title">${escapeHtml(show.zh)}</h2>
          ${show.en ? `<p class="english" lang="en">${escapeHtml(show.en)}</p>` : ""}
        </div>
        ${typeof show.imdb === "number" ? `<div class="score-box"><strong>${show.imdb.toFixed(1)}</strong><small>IMDb</small></div>` : ""}
      </div>
      ${tabsHtml}
      ${bodyHtml}
    `;
    for (const [field, value] of Object.entries(drafts.get(id) || {})) {
      const input = el(detailFields[field]);
      if (input) input.value = value;
    }
  }

  function openDetail(id, tab = "info") {
    const show = showById(id);
    if (!show) return;
    state.selectedId = id;
    window.GaryNav?.remember(id);
    state.detailTab = show.isExtra ? "info" : tab;
    state.includeWatchedSimilar = false;
    renderDetail();
    const dlg = el("detail");
    if (!dlg.open) dlg.showModal();
  }

  function populateGenres() {
    const select = el("genre");
    const prev = select.value;
    const genres = [...new Set(allShows().flatMap((s) => s.genres || []))].sort((a, b) =>
      a.localeCompare(b, "zh-Hans")
    );
    select.replaceChildren(new Option("全部类型", ""), ...genres.map((g) => new Option(g, g)));
    if (genres.includes(prev)) select.value = prev;
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    el("search").addEventListener("input", renderLibrary);
    for (const id of ["genre", "format", "sort", "extra-only"]) {
      el(id).addEventListener("change", renderLibrary);
    }
    el("picks-unwatched").addEventListener("change", renderPicksView);

    el("hero-limited").addEventListener("click", () => {
      el("format").value = "limited";
      state.statusFilter = "unwatched";
      renderLibrary();
      el("library").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    el("hero-taste").addEventListener("click", () => {
      window.location.hash = "#picks";
    });
    el("records-login-btn").addEventListener("click", () => {
      window.GaryNotionSync?.signIn();
    });

    const resetAction = () => {
      el("search").value = "";
      el("genre").value = "";
      el("format").value = "";
      el("extra-only").checked = false;
      el("sort").value = "rank";
      state.statusFilter = "all";
      renderLibrary();
    };
    el("reset-filters").addEventListener("click", resetAction);
    el("empty-reset").addEventListener("click", resetAction);

    // Open Add Extra Show dialog
    const openAdd = () => {
      el("add-show-form").reset();
      el("add-dialog").showModal();
    };
    el("open-add-show").addEventListener("click", openAdd);
    el("records-add-btn").addEventListener("click", openAdd);
    el("footer-add").addEventListener("click", openAdd);

    el("add-show-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const zh = String(fd.get("zh") || "").trim();
      if (!zh) return;
      const en = String(fd.get("en") || "").trim();
      const status = String(fd.get("status") || "watched");
      const seasons = Math.max(1, Number(fd.get("seasons") || 1));
      const limited = fd.get("limited") === "1";
      const finished = fd.get("finished") === "on";
      const preference = String(fd.get("preference") || "").trim();
      const rawRating = String(fd.get("rating") || "").trim();
      const rating = rawRating === "" ? null : Number(rawRating);
      const progress = String(fd.get("progress") || "").trim();
      const genres = String(fd.get("genres") || "")
        .split(/[,，、/\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const rawImdb = String(fd.get("imdbId") || "").trim().toLowerCase();
      const realImdbId = /^tt\d{5,}$/.test(rawImdb) ? rawImdb : "";
      const reason = String(fd.get("reason") || "").trim();
      const lastExperienceDate = String(fd.get("lastExperienceDate") || "").trim();

      const extraId = realImdbId || `custom-${Date.now().toString(36)}`;
      const newShow = {
        imdbId: extraId,
        realImdbId,
        isExtra: true,
        zh,
        en,
        imdb: null,
        seasons,
        limited,
        finished,
        genres: genres.length ? genres : ["剧情"],
        themes: [],
        summary: reason.slice(0, 140),
      };
      localExtraShows.push(newShow);
      saveLocalExtraShows();
      localRecords[extraId] = {
        pageId: "",
        status,
        preference,
        favorite: preference === "喜欢",
        rating: Number.isFinite(rating) ? rating : null,
        progress,
        reason,
        lastExperienceDate,
        updated: new Date().toISOString(),
      };
      saveLocalRecords();

      const createItem = {
        imdbId: realImdbId,
        zh,
        en,
        seasons,
        limited,
        finished,
        genres: newShow.genres,
        summary: newShow.summary,
        status,
        preference,
        rating: Number.isFinite(rating) ? rating : null,
        progress,
        reason,
      };
      if (lastExperienceDate) createItem.lastExperienceDate = lastExperienceDate;

      window.GaryNotionSync?.create("series", {
        id: extraId,
        zh,
        en,
        item: createItem,
      });

      populateGenres();
      el("add-dialog").close();
      toast(`已添加榜单外剧集《${zh}》并排队写入 Notion`);
      window.location.hash = status === "watched" ? "#watched" : status === "dropped" ? "#dropped" : "#watching";
      renderAll();
    });

    // Settings dialog & backup
    for (const id of ["open-settings", "footer-settings"]) {
      el(id).addEventListener("click", () => el("settings").showModal());
    }
    el("export").addEventListener("click", () => {
      const merged = {};
      for (const show of allShows()) {
        const r = recordFor(show.imdbId);
        if (hasExplicitData(r) || localRecords[show.imdbId]) merged[show.imdbId] = r;
      }
      const backup = JSON.stringify(
        { schema: 2, exportedAt: new Date().toISOString(), records: merged, extraShows: allExtraShows() },
        null,
        2
      );
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "series-watchlist-backup.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    });
    el("import").addEventListener("click", () => el("backup-file").click());
    el("backup-file").addEventListener("change", async (e) => {
      const [file] = e.target.files || [];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (![1,2].includes(parsed?.schema) || !parsed.records || Array.isArray(parsed.records) ||
            typeof parsed.records !== "object") throw new Error("invalid");
        const extras = new Map();
        for (const show of parsed.extraShows || []) {
          if (!/^[\w-]+$/.test(show?.imdbId) || typeof show.zh !== "string" || !Array.isArray(show.genres)) throw new Error();
          if (!showById(show.imdbId)) extras.set(show.imdbId, show);
        }
        const incoming = [];
        for (const [id, value] of Object.entries(parsed.records)) {
          if (!showById(id) && !extras.has(id)) continue;
          if (!value || !Object.hasOwn(STATUS_LABELS, value.status)) throw new Error();
          const current = recordFor(id);
          const newer = (Date.parse(value.updated) || 0) > (Date.parse(current.updated) || 0);
          if (!newer && (current.updated || hasExplicitData(current))) continue;
          const record = normalizeRecord({...current, ...value, pageId:current.pageId});
          if (record.reason && !window.GaryNotionSync.journalReady()) return toast("含私人短评，请登录后恢复");
          incoming.push([id, record]);
        }
        const count = incoming.length;
        if (!confirm(`合并 ${count} 条记录，新增 ${extras.size} 部剧集。跳过 ${Object.keys(parsed.records).length-count} 条重复、较旧或不匹配的记录。仅恢复到本机。`)) return;
        if (!window.GaryNotionSync.saveStored("series.beforeImport", JSON.stringify({schema:2, records:localRecords, extraShows:localExtraShows}))) return;
        for (const [id, record] of incoming) localRecords[id] = record;
        localExtraShows.push(...extras.values());
        saveLocalExtraShows();
        populateGenres();
        saveLocalRecords();
        renderAll();
        window.GaryNotionSync.offerUndo("series.beforeImport", el("undo-import"),
          () => [localRecords, localExtraShows], snapshot => {
            localRecords = snapshot.records;
            localExtraShows = snapshot.extraShows;
            saveLocalRecords();
            saveLocalExtraShows();
            populateGenres();
            renderAll();
            toast("已撤销本次导入");
          });
        toast(`已导入 ${count} 部剧集的本地记录`);
        el("settings").close();
      } catch {
        toast("无法导入，请选择本看板导出的 JSON 备份。");
      } finally {
        e.target.value = "";
      }
    });
    el("clear-local").addEventListener("click", () => {
      if(!window.GaryNotionSync.clearLocalQueue("series")) return;
      drafts.clear();
      window.GaryNotionSync.saveStored(LEGACY_KEY, null);
      localRecords = {};
      localExtraShows = [];
      saveLocalRecords();
      saveLocalExtraShows();
      populateGenres();
      renderAll();
      toast("已清除本机覆盖，按 Notion 记录显示");
      el("settings").close();
    });

    // Dialog backdrop & close buttons
    for (const dlg of document.querySelectorAll("dialog")) {
      dlg.addEventListener("click", (e) => {
        if (e.target === dlg || e.target.closest("[data-close]")) dlg.close();
      });
    }

    // Delegated clicks
    document.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;

      if (btn.dataset.openDetail) return openDetail(btn.dataset.openDetail, "info");
      if (btn.dataset.openSimilar) return openDetail(btn.dataset.openSimilar, "similar");
      if (btn.dataset.qpick) {
        state.quickPick = btn.dataset.qpick;
        renderQuickPicks();
        return;
      }
      if (btn.dataset.ptheme) {
        state.picksTheme = btn.dataset.ptheme;
        renderPicksView();
        return;
      }
      if (btn.dataset.status) {
        state.statusFilter = btn.dataset.status;
        renderLibrary();
        return;
      }
      if (btn.dataset.stat) {
        if (btn.dataset.stat === "watched") {
          window.location.hash = "#watched";
        } else if (btn.dataset.stat === "watching") {
          window.location.hash = "#watching";
        } else {
          state.statusFilter = btn.dataset.stat;
          renderLibrary();
          el("library").scrollIntoView({ behavior: "smooth", block: "start" });
        }
        return;
      }
      if (btn.dataset.toggleWatched) {
        const id = btn.dataset.toggleWatched;
        const nextStatus = recordFor(id).status === "watched" ? "none" : "watched";
        updateRecord(id, { status: nextStatus }, nextStatus === "watched" ? "已标记为已看过" : "已撤销已看过");
        return;
      }
      if (btn.dataset.markWatched) {
        updateRecord(btn.dataset.markWatched, { status: "watched" }, "恭喜看完！已移入「已看过」");
        return;
      }
      if (btn.dataset.setStatus) {
        const id = btn.dataset.setStatus;
        const val = btn.dataset.statusVal;
        updateRecord(id, { status: val }, `状态已更新为「${STATUS_LABELS[val] || val}」`);
        return;
      }
      if (btn.dataset.cyclePref) {
        const id = btn.dataset.cyclePref;
        const cur = recordFor(id).preference || "";
        const next = PREF_CYCLE[(PREF_CYCLE.indexOf(cur) + 1) % PREF_CYCLE.length];
        updateRecord(id, { preference: next }, next ? `已标为「${next}」` : "已清除喜好标记");
        return;
      }
      if (btn.dataset.bumpProgress) {
        const id = btn.dataset.bumpProgress;
        const nextProg = bumpProgress(drafts.get(id)?.progress ?? recordFor(id).progress);
        if (!nextProg) return openDetail(id);
        updateRecord(id, { progress: nextProg, status: "watching" }, `进度已推进到 ${nextProg}`);
        return;
      }
      if (btn.dataset.dtab) {
        state.detailTab = btn.dataset.dtab;
        renderDetail();
        return;
      }
      if (btn.dataset.editStatus && state.selectedId) {
        updateRecord(state.selectedId, { status: btn.dataset.editStatus }, `状态已设为「${STATUS_LABELS[btn.dataset.editStatus]}」`);
        return;
      }
      if (btn.dataset.editPref && state.selectedId) {
        const cur = recordFor(state.selectedId).preference;
        const next = cur === btn.dataset.editPref ? "" : btn.dataset.editPref;
        updateRecord(state.selectedId, { preference: next }, next ? `喜好已设为「${next}」` : "已取消喜好");
        return;
      }
      if (btn.dataset.editRating && state.selectedId) {
        const val = btn.dataset.editRating === "clear" ? null : Number(btn.dataset.editRating);
        updateRecord(state.selectedId, { rating: val }, val === null ? "已清除评分" : `已打分 ${val}`);
        return;
      }
      if (btn.id === "detail-bump-btn" && state.selectedId) {
        const input = el("detail-progress-input");
        if (input) {
          const next = bumpProgress(input.value);
          if (!next) { input.focus(); return toast("已到末集或格式不明确，请手动填写"); }
          input.value = next;
          updateRecord(state.selectedId, { progress: input.value, status: "watching" }, `进度已推进到 ${input.value}`);
        }
        return;
      }
      if (btn.id === "detail-clear-date-btn" && state.selectedId) {
        updateRecord(state.selectedId, { lastExperienceDate: "" }, "已清空上次体验日期");
      }
    });

    el("backfill-mode")?.addEventListener("change", (e) => {
      state.backfillMode = Boolean(e.target.checked);
      toast(state.backfillMode ? "已开启补录模式：更新状态或进度不自动填今天" : "已关闭补录模式");
    });

    el("detail-body").addEventListener("change", (e) => {
      if (e.target.id === "include-watched-sim") {
        state.includeWatchedSimilar = e.target.checked;
        renderDetail();
        return;
      }
      if (e.target.id === "detail-last-date-input" && state.selectedId) {
        updateRecord(state.selectedId, { lastExperienceDate: e.target.value || "" }, e.target.value ? `上次体验已设为 ${e.target.value}` : "已清空上次体验日期");
      }
    });

    el("detail-body").addEventListener("submit", (e) => {
      if (e.target.id !== "detail-record-form" || !state.selectedId) return;
      e.preventDefault();
      const ratingRaw = el("detail-rating-input")?.value ?? "";
      const rating = ratingRaw === "" ? null : Number(ratingRaw);
      const progress = (el("detail-progress-input")?.value || "").trim();
      const lastDateInput = el("detail-last-date-input");
      const patch = {
        rating: rating !== null && Number.isFinite(rating) ? rating : null,
        progress,
      };
      if (lastDateInput && lastDateInput.value !== (recordFor(state.selectedId).lastExperienceDate || "")) {
        patch.lastExperienceDate = lastDateInput.value || "";
      }
      const reasonEl = el("detail-reason-input");
      if (reasonEl && window.GaryNotionSync?.journalReady?.()) {
        patch.reason = reasonEl.value.trim();
      }
      updateRecord(state.selectedId, patch, "观剧记录已保存到本机，同步状态见右下角");
    });

    window.addEventListener("hashchange", () => applyRoute());
  }

  function applyNotionPayload(data) {
    if (!data || typeof data.records !== "object") return;
    const parsed = {};
    for (const [id, rec] of Object.entries(data.records)) {
      const norm = normalizeRecord(rec);
      if (norm) parsed[id] = norm;
    }
    const extraShows = Array.isArray(data.extraShows) ? data.extraShows : [];
    notionSync = {
      syncedAt: typeof data.syncedAt === "string" ? data.syncedAt : "",
      records: parsed,
      extraShows,
    };
    // Prune local extra shows that have now synced back from Notion
    if (extraShows.length && localExtraShows.length) {
      const remoteTitles = new Set(extraShows.map((s) => searchKey(s.zh)));
      localExtraShows = localExtraShows.filter((s) => !remoteTitles.has(searchKey(s.zh)));
      saveLocalExtraShows();
    }
    populateGenres();
    renderAll();
    if (el("detail").open && state.selectedId) renderDetail();
  }

  // ---------- Boot ----------
  populateGenres();
  bindEvents();
  applyRoute({ scroll: false });

  window.GaryJournal?.mount("series", () =>
    allShows().map((s) => ({
      id: s.imdbId,
      title: s.zh,
      pageId: notionSync.records[s.imdbId]?.pageId || s.notionId || "",
      done: recordFor(s.imdbId).status === "watched",
      rec: notionSync.records[s.imdbId] || recordFor(s.imdbId),
    }))
  );

  window.GaryNav?.connect(openDetail);
  window.GaryNotionSync?.register("series", {
    onScopeChange() { drafts.clear(); localRecords=readLocalRecords(); localExtraShows=readLocalExtraShows(); populateGenres(); renderAll(); },
    onDiscard({id}) { drafts.delete(id); delete localRecords[id]; saveLocalRecords(); renderAll(); if(el("detail").open) renderDetail(); },
    onLiveState: applyNotionPayload,
    onAuthChange: () => updateSyncUI(),
  });
})();
