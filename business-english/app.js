"use strict";

(() => {
  const MASTERY_STORAGE_KEY = "gary.business-english.mastery.v1";
  const CUSTOM_TERMS_KEY = "gary.business-english.custom-terms.v1";
  const THEME_KEY = "gary.business-english.theme";
  const MASTERY_CYCLE = ["待学", "复习中", "已掌握"];
  const COLLECTION_GROUPS = {
    "MD&A": ["分析句式", "收入与利润", "现金流与披露", "零售", "科技"],
    "继承之战": ["公司治理", "财务与经营", "并购与融资", "谈判与沟通", "法务与公关"],
  };

  const PLAYBOOK_SCENARIOS = [
    {
      id: "revenue",
      title: "营收增长与量价归因",
      subtitle: "MD&A · Revenue, Volume, Mix & Comps",
      templates: [
        {
          en: "Net sales increased by [X]% year-over-year, primarily driven by higher unit volumes and comparable store sales growth, partially offset by unfavorable foreign currency movements.",
          zh: "量价＋同店＋汇率三段式营收归因标准句（适用于零售/消费品 MD&A）",
        },
        {
          en: "Cloud and subscription revenue grew [X]% as higher customer consumption and paid seat expansion more than offset a mix shift toward lower-margin offerings.",
          zh: "科技/SaaS 业务用量驱动＋结构变化归因模板",
        },
        {
          en: "Online channels accounted for [X]% of total net sales in FY2026, up [Y] percentage points from the prior-year period.",
          zh: "渠道占比与同比变动百分点陈述",
        },
      ],
      match: (e) =>
        e.collection === "MD&A" &&
        (e.group === "分析句式" ||
          e.group === "收入与利润" ||
          /revenue|sales|clicks|impressions|monetiz|seats|consumption|comparable|volume|traffic|membership|53-week|e-commerce|omnichannel|mix shift|accounted for|prior-year|driven by/i.test(
            `${e.term} ${e.meaning}`
          )),
    },
    {
      id: "margin",
      title: "毛利、成本与费用解释",
      subtitle: "MD&A · Gross Margin, bps, OpEx & Cost Drivers",
      templates: [
        {
          en: "Gross margin expanded / contracted by [X] basis points to [Y]%, primarily reflecting improved merchandise margin and lower inventory shrink, partly offset by higher clearance markdowns and tariff-related costs.",
          zh: "毛利率基点（bps）变动拆解：正向因素 + 部分抵消项",
        },
        {
          en: "SG&A expenses increased in absolute dollars primarily due to higher personnel costs and stock-based compensation, but declined by [X] bps as a percentage of net sales due to operating leverage.",
          zh: "费用绝对额上升但费用率下降（经营杠杆）的经典表述",
        },
        {
          en: "Higher fulfillment and traffic acquisition costs weighed on operating margin during the period.",
          zh: "履约/获客成本拖累营业利润率的标准动词 weighed on",
        },
      ],
      match: (e) =>
        e.collection === "MD&A" &&
        /margin|basis points|sg&a|opex|cost of|r&d|research|stock-based|tariff|markdown|shrink|fulfillment|tac|traffic acquisition|provision|inventory turnover|inventory levels|depreciation|operating income|operating expenses/i.test(
          `${e.term} ${e.meaning} ${e.usage}`
        ),
    },
    {
      id: "cashflow",
      title: "现金流、营运资金与资本配置",
      subtitle: "MD&A · OCF, FCF, Working Capital & Capital Allocation",
      templates: [
        {
          en: "Net cash provided by operating activities increased to $[X] million, primarily reflecting higher net income and favorable changes in working capital, partially offset by higher cash tax payments.",
          zh: "经营活动现金净额同比变动拆解（港股可对应「经营活动所得现金净额」）",
        },
        {
          en: "Free cash flow decreased as elevated capital expenditures in technical infrastructure more than offset stronger operating cash flow.",
          zh: "资本开支增加压低自由现金流（FCF）的经典写法",
        },
        {
          en: "We expect existing cash, marketable securities, and available borrowing capacity under our revolving credit facility to fund our material cash requirements and upcoming debt maturities over the next 12 months.",
          zh: "流动性与未来 12 个月重大现金需求声明（Liquidity & Capital Resources）",
        },
      ],
      match: (e) =>
        e.collection === "MD&A" &&
        (e.group === "现金流与披露" || /cash|capital|capex|dividend|repurchase|debt|liquidity|credit facility|working capital|receivable|payable|commercial paper/i.test(`${e.term} ${e.meaning}`)),
    },
    {
      id: "disclosure",
      title: "非 GAAP、收入确认与会计估计",
      subtitle: "MD&A · Non-GAAP, RPO, Useful Lives & Estimates",
      templates: [
        {
          en: "The table below reconciles each non-GAAP financial measure to the most directly comparable GAAP measure. Management uses these measures internally to evaluate ongoing operating performance.",
          zh: "非 GAAP 指标调节表与管理层使用说明（港股转为非 IFRS 指标口径）",
        },
        {
          en: "Subscription revenue is generally recognized ratably over the contract term, with unbilled and unearned amounts captured in remaining performance obligations (RPO).",
          zh: "按期确认收入＋递延收入/剩余履约义务标准披露",
        },
        {
          en: "A change in the estimated useful lives of servers and network equipment reduced depreciation expense by $[X] million during fiscal 2026.",
          zh: "关键会计估计变更（折旧年限调整）的量化披露写法",
        },
      ],
      match: (e) =>
        e.collection === "MD&A" &&
        /non-gaap|reconciliation|critical accounting|useful lives|ratably|remaining performance|rpo|unearned|deferred|contractual obligations|purchase commitments|reasonably likely|attrition/i.test(
          `${e.term} ${e.meaning} ${e.usage}`
        ),
    },
    {
      id: "boardroom",
      title: "董事会博弈、汇报与谈判沟通",
      subtitle: "Succession · Executive Meetings, Alignment & Pushback",
      templates: [
        {
          en: "Before we take this to the board, let's make sure we have alignment on the key numbers and anticipate where stakeholders may push back.",
          zh: "把《继承之战》高频口语（have the numbers / push back）转化为稳健的正式会议开场",
        },
        {
          en: "There is meaningful upside in the updated forecast, though we should circle back after Finance finalizes the downside sensitivity.",
          zh: "汇报上行空间（upside）＋严谨收口（circle back）的标准表达",
        },
        {
          en: "We are reviewing their counterproposal carefully and will revert with a structured response ahead of Thursday's committee meeting.",
          zh: "回应对方还价（counter）的正式书面邮件句式",
        },
      ],
      match: (e) =>
        e.collection === "继承之战" &&
        (e.group === "谈判与沟通" || e.group === "公司治理" || e.group === "财务与经营"),
    },
    {
      id: "deal",
      title: "并购融资、估值与法务公关",
      subtitle: "Succession · M&A, Valuation, Legal & Crisis Optics",
      templates: [
        {
          en: "From a valuation and governance standpoint, the proposed transaction structure introduces execution risk that outweighs the near-term synergy upside.",
          zh: "评估并购交易结构、执行风险与协同上行空间的正式评审句式",
        },
        {
          en: "Legal and investor relations are aligned on the disclosure optics; we will issue a concise holding statement once the filing is cleared.",
          zh: "法务与 IR 对齐口径、发布暂定声明的危机沟通表达",
        },
      ],
      match: (e) =>
        e.collection === "继承之战" && (e.group === "并购与融资" || e.group === "法务与公关"),
    },
  ];

  const cleanDollar = (str) => String(str ?? "").replace(/\\\$/g, "$");

  const el = (id) => document.getElementById(id);
  const escapeHtml = (str) =>
    String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[c]);

  let entries = (window.BUSINESS_ENGLISH_SEED || []).map((item) => ({
    ...item,
    term: cleanDollar(item.term),
    meaning: cleanDollar(item.meaning),
    usage: cleanDollar(item.usage),
    example: cleanDollar(item.example),
  }));
  let customLocalEntries = readCustomTerms();
  let localMastery = readLocalMastery();
  let notionSyncedAt = "";
  let liveAuthenticated = false;
  let toastTimer = null;

  const state = {
    collection: "MD&A",
    mode: "browse", // browse | playbook | flashcard
    group: "",
    masteryFilter: "",
    mask: "none", // none | zh | en
    showUsage: true,
    scenario: "revenue",
    // Flashcard state
    flashScope: el("flashScope").value,
    flashGroup: "",
    flashDir: "en2zh",
    flashDeck: [],
    flashIndex: 0,
    flashRevealed: false,
    flashStats: { done: 0, review: 0, todo: 0 },
    grades: new Map(),
  };

  function entryKey(entry) {
    return `${entry.collection || ""}::${String(entry.term || "").trim().toLowerCase()}`;
  }

  function readLocalMastery() {
    try {
      const raw = JSON.parse(window.GaryNotionSync.readStored(MASTERY_STORAGE_KEY) || "{}");
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch {
      return {};
    }
  }

  function saveLocalMastery() {
    try {
      window.GaryNotionSync.saveStored(MASTERY_STORAGE_KEY, JSON.stringify(localMastery));
    } catch {
      // ignore
    }
  }

  function readCustomTerms() {
    try {
      const raw = JSON.parse(window.GaryNotionSync.readStored(CUSTOM_TERMS_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((x) => x && x.term && x.collection) : [];
    } catch {
      return [];
    }
  }

  function saveCustomTerms() {
    try {
      window.GaryNotionSync.saveStored(CUSTOM_TERMS_KEY, JSON.stringify(customLocalEntries));
    } catch {
      // ignore
    }
  }

  function allEntries() {
    const out = [];
    const seen = new Set();
    for (const item of [...entries, ...customLocalEntries]) {
      const k = entryKey(item);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(item);
    }
    return out;
  }

  function effectiveMastery(entry) {
    const remote = MASTERY_CYCLE.includes(entry.mastery) ? entry.mastery : "待学";
    const local = localMastery[entryKey(entry)];
    if (!local || !MASTERY_CYCLE.includes(local.mastery)) return remote;
    if (liveAuthenticated && entry.updated && local.updated && entry.updated > local.updated) return remote;
    return local.mastery;
  }

  function setMastery(entry, nextMastery, silentToast = false) {
    if (!MASTERY_CYCLE.includes(nextMastery)) return;
    const updated = new Date().toISOString();
    localMastery[entryKey(entry)] = { mastery: nextMastery, updated };
    entry.mastery = nextMastery;
    saveLocalMastery();
    window.GaryNotionSync?.push("business-english", {
      id: entry.pageId || `${entry.collection}:${entry.term}`,
      pageId: entry.pageId || "",
      term: entry.term,
      collection: entry.collection,
      patch: { mastery: nextMastery },
    });
    if (!silentToast) showToast(`「${entry.term}」→ ${nextMastery}`);
    renderCurrentView();
  }

  function cycleMastery(entry) {
    const cur = effectiveMastery(entry);
    const next = MASTERY_CYCLE[(MASTERY_CYCLE.indexOf(cur) + 1) % MASTERY_CYCLE.length];
    setMastery(entry, next, true);
  }

  function showToast(msg) {
    if (window.GaryNotionSync.hasStorageError()) msg = "本机存储失败，请在离开前导出记录";
    const node = el("toast");
    node.textContent = msg;
    node.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      node.hidden = true;
    }, 2400);
  }

  async function copyText(text, label = "已复制") {
    const clean = String(text || "").trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      showToast(`${label}：${clean.slice(0, 46)}${clean.length > 46 ? "…" : ""}`);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = clean;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast(label);
    }
  }

  function speakEnglish(text) {
    if (!("speechSynthesis" in window)) {
      showToast("当前浏览器不支持语音朗读");
      return;
    }
    const clean = String(text || "")
      .replace(/（[^）]*）/g, "")
      .replace(/\s*\/\s*/g, ", ")
      .trim();
    if (!clean) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "en-US";
    utter.rate = 0.94;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en-US/i.test(v.lang) && /Samantha|Alex|Google US English|Natural/i.test(v.name)) ||
      voices.find((v) => /^en(-US|-GB)?/i.test(v.lang));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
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

  // ---------- Theme ----------
  function applyTheme(theme, persist = true) {
    document.documentElement.dataset.theme = theme;
    const btn = el("btnThemeToggle");
    btn.textContent = theme === "dark" ? "☀" : "☾";
    btn.title = theme === "dark" ? "切换到期刊纸感浅色模式" : "切换到深夜书桌暗色模式";
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // ignore
      }
    }
  }

  function initTheme() {
    let theme = "light";
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "light") theme = saved;
    } catch {
      // ignore
    }
    applyTheme(theme, false);
  }

  // ---------- Masthead & Ledger ----------
  function updateCollectionChrome() {
    const all = allEntries();
    const mdaCount = all.filter((e) => e.collection === "MD&A").length;
    const succCount = all.filter((e) => e.collection === "继承之战").length;
    el("colCountMda").textContent = String(mdaCount);
    el("colCountSucc").textContent = String(succCount);

    const isSucc = state.collection === "继承之战";
    document.documentElement.dataset.collectionTheme = isSucc ? "succession" : "mda";
    el("mastheadKicker").textContent = isSucc
      ? "WAYSTAR ROYCO · BOARDROOM DIALOGUE"
      : "SEC 10-K · FINANCIAL REPORTING DESK";
    el("ledgerTitle").textContent = isSucc ? "《继承之战》掌握度" : "MD&A 财务披露掌握度";

    for (const btn of document.querySelectorAll("[data-collection]")) {
      btn.setAttribute("aria-pressed", String(btn.dataset.collection === state.collection));
    }

    const inCol = all.filter((e) => e.collection === state.collection);
    let todo = 0,
      review = 0,
      done = 0;
    for (const e of inCol) {
      const m = effectiveMastery(e);
      if (m === "已掌握") done++;
      else if (m === "复习中") review++;
      else todo++;
    }
    const total = inCol.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    el("masteredCount").textContent = `${done} / ${total}`;
    el("masteredPct").textContent = `${pct}%`;
    el("masteredFill").style.width = `${pct}%`;
    el("pillAll").textContent = String(total);
    el("pillTodo").textContent = String(todo);
    el("pillReview").textContent = String(review);
    el("pillDone").textContent = String(done);
    const flashMode = state.mode === "flashcard";
    const badge = el("flashDueBadge");
    badge.textContent = String(flashMode ? state.flashDeck.length : todo + review);
    badge.title = flashMode ? "本轮卡片数" : "待学和复习中的词数";

    for (const pill of document.querySelectorAll("[data-mastery-pill]")) {
      const value = pill.dataset.masteryPill;
      const selected = flashMode ? (value || "all") === state.flashScope : value === state.masteryFilter;
      pill.classList.toggle("is-active", selected);
      pill.setAttribute("aria-pressed", String(selected));
    }

    const stamp = formatSyncTime(notionSyncedAt);
    el("syncBannerText").textContent = liveAuthenticated && stamp
      ? `私人掌握度已同步 Notion（${stamp}）`
      : stamp
        ? `公开词库已更新（${stamp}）· 右下角登录后同步个人掌握进度`
        : "公开词库模式 · 右下角登录后同步个人掌握进度";
  }

  function formatUsageHtml(entry) {
    const raw = cleanDollar(entry.usage || "").trim();
    if (!raw) return "";
    if (entry.collection === "继承之战") {
      const lines = raw
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (lines.length >= 2) {
        return `<div class="usage-split">
          <div><span class="usage-tag">剧中语境</span>${escapeHtml(lines[0])}</div>
          <div><span class="usage-tag">正式表达 / 用法</span>${escapeHtml(lines.slice(1).join(" "))}</div>
        </div>`;
      }
    }
    return `<div><span class="usage-tag">${entry.collection === "MD&A" ? "披露口径" : "语境与替换"}</span>${escapeHtml(raw)}</div>`;
  }

  function renderTermCard(entry, { compact = false } = {}) {
    const m = effectiveMastery(entry);
    const mClass = m === "已掌握" ? "mastery-done" : m === "复习中" ? "mastery-review" : "mastery-todo";
    const cardStateCls = m === "已掌握" ? "is-done" : m === "复习中" ? "is-review" : "";
    const key = entryKey(entry);
    const maskEn = !compact && state.mask === "en" ? "is-masked" : "";
    const maskZh = !compact && state.mask === "zh" ? "is-masked" : "";
    const exampleText = cleanDollar(entry.example || "").trim();
    const copyPayload = exampleText || entry.term;
    const usageHtml = formatUsageHtml(entry);
    const showUsageCls = !compact && !state.showUsage ? "is-collapsed" : "";

    return `<article class="term-card ${cardStateCls}" data-ekey="${escapeHtml(key)}">
      <div class="card-head">
        <div class="term-title-wrap">
          <h3 lang="en" class="${maskEn}" data-reveal>${escapeHtml(cleanDollar(entry.term))}</h3>
        </div>
        <div class="card-head-actions">
          <button type="button" class="icon-mini" data-speak="${escapeHtml(cleanDollar(entry.term))}" title="朗读英文表达" aria-label="朗读 ${escapeHtml(entry.term)}">🔊</button>
          <button type="button" class="icon-mini" data-copy="${escapeHtml(cleanDollar(entry.term))}" title="复制英文表达" aria-label="复制 ${escapeHtml(entry.term)}">⎘</button>
          <button type="button" class="mastery ${mClass}" data-cycle-key="${escapeHtml(key)}" title="点击切换：待学 → 复习中 → 已掌握">${escapeHtml(m)}</button>
        </div>
      </div>

      <p class="meaning ${maskZh}" data-reveal>${escapeHtml(cleanDollar(entry.meaning))}</p>

      <div class="meta-row">
        ${entry.ref ? `<span class="ref-pill">${escapeHtml(entry.ref)}</span>` : ""}
        <span class="ref-pill" style="background:var(--paper-alt);color:var(--muted)">${escapeHtml(entry.group)}</span>
      </div>

      ${
        exampleText
          ? `<blockquote class="example-quote ${maskEn}" lang="en" data-reveal>${escapeHtml(exampleText)}</blockquote>`
          : ""
      }

      ${usageHtml ? `<div class="usage-box ${showUsageCls}">${usageHtml}</div>` : ""}

      <div class="card-foot">
        <button type="button" class="copy-link" data-copy="${escapeHtml(copyPayload)}">${exampleText ? "复制英文例句" : "复制英文表达"}</button>
        ${
          entry.source && /^https?:\/\//i.test(entry.source)
            ? `<a class="source-link" href="${escapeHtml(entry.source)}" target="_blank" rel="noopener noreferrer">${
                /sec\.gov/i.test(entry.source) ? "SEC 原始披露 ↗" : "原始来源 ↗"
              }</a>`
            : `<span style="color:var(--muted);font-size:.74rem">${entry.collection === "继承之战" ? "Boardroom Script" : "MD&A Desk"}</span>`
        }
      </div>
    </article>`;
  }

  // ---------- MODE 1: Browse ----------
  function populateGroupSelects() {
    const inCol = allEntries().filter((e) => e.collection === state.collection);
    const groups = [...new Set(inCol.map((e) => e.group))];
    const sel = el("group");
    const prev = state.group;
    sel.replaceChildren(new Option("全部主题", ""), ...groups.map((g) => new Option(g, g)));
    if (groups.includes(prev)) sel.value = prev;
    else state.group = "";

    const fSel = el("flashGroup");
    const fPrev = state.flashGroup;
    fSel.replaceChildren(new Option("全部主题", ""), ...groups.map((g) => new Option(g, g)));
    if (groups.includes(fPrev)) fSel.value = fPrev;
    else state.flashGroup = "";
  }

  function renderBrowse() {
    const inCol = allEntries().filter((e) => e.collection === state.collection);

    // Topic jump rail with per-topic mastery ratio
    const topicTotals = new Map();
    const topicDone = new Map();
    for (const e of inCol) {
      topicTotals.set(e.group, (topicTotals.get(e.group) || 0) + 1);
      if (effectiveMastery(e) === "已掌握") {
        topicDone.set(e.group, (topicDone.get(e.group) || 0) + 1);
      }
    }
    const railHtml = [
      `<button type="button" class="topic-chip ${state.group === "" ? "is-active" : ""}" data-rail-group="">全部主题 <small>${inCol.length}</small></button>`,
      ...[...topicTotals.entries()].map(
        ([g, total]) =>
          `<button type="button" class="topic-chip ${state.group === g ? "is-active" : ""}" data-rail-group="${escapeHtml(g)}">${escapeHtml(g)} <small>${topicDone.get(g) || 0}/${total}</small></button>`
      ),
    ].join("");
    el("topicRail").innerHTML = railHtml;

    const words = el("search").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const visible = inCol.filter((entry) => {
      if (state.group && entry.group !== state.group) return false;
      if (state.masteryFilter && effectiveMastery(entry) !== state.masteryFilter) return false;
      if (!words.length) return true;
      const hay = [entry.term, entry.meaning, entry.ref, entry.usage, entry.example, entry.group]
        .join(" ")
        .toLowerCase();
      return words.every((w) => hay.includes(w));
    });

    el("status").textContent = visible.length
      ? `显示 ${visible.length} / ${inCol.length} 条表达`
      : "当前筛选下没有匹配词条，试试清空搜索词或切换状态。";

    const byGroup = new Map();
    for (const e of visible) {
      if (!byGroup.has(e.group)) byGroup.set(e.group, []);
      byGroup.get(e.group).push(e);
    }

    if (!visible.length) {
      el("board").innerHTML = `<div class="empty-state">没有匹配的词条，换个关键词或点「全部」查看完整词集。</div>`;
      return;
    }

    el("board").innerHTML = [...byGroup.entries()]
      .map(([group, rows]) => {
        const gDone = rows.filter((r) => effectiveMastery(r) === "已掌握").length;
        return `<section class="topic-section">
          <div class="topic-head">
            <div class="topic-head-left">
              <h2>${escapeHtml(group)}</h2>
              <span class="topic-count">${rows.length}</span>
            </div>
            <span class="topic-progress">已掌握 ${gDone} / ${rows.length}</span>
          </div>
          <div class="card-grid">${rows.map((r) => renderTermCard(r)).join("")}</div>
        </section>`;
      })
      .join("");
  }

  // ---------- MODE 2: Playbook (抄作业) ----------
  function renderPlaybook() {
    const all = allEntries();
    el("scenarioTabs").innerHTML = PLAYBOOK_SCENARIOS.map((sc) => {
      const cnt = all.filter(sc.match).length;
      return `<button type="button" class="scenario-tab" role="tab" data-scenario="${sc.id}" aria-selected="${sc.id === state.scenario}">
        <strong>${escapeHtml(sc.title)}</strong>
        <small>${escapeHtml(sc.subtitle)} · ${cnt} 条</small>
      </button>`;
    }).join("");

    const activeSc = PLAYBOOK_SCENARIOS.find((s) => s.id === state.scenario) || PLAYBOOK_SCENARIOS[0];
    const queryWords = (el("playbookSearch").value || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
    const pool = queryWords.length
      ? all.filter((e) => {
          const hay = [e.term, e.meaning, e.ref, e.usage, e.example, e.group, e.collection].join(" ").toLowerCase();
          return queryWords.every((w) => hay.includes(w));
        })
      : all.filter(activeSc.match);

    const templatesHtml = !queryWords.length
      ? `<div class="templates-box">
          <h3><span>可直接套用的句式骨架 · ${escapeHtml(activeSc.title)}</span><small style="color:var(--muted);font-family:sans-serif;font-weight:500">填上方括号里的数字与驱动项即可</small></h3>
          <div class="template-list">
            ${activeSc.templates
              .map(
                (t) => `<div class="template-item">
                  <div>
                    <div class="template-en" lang="en">${escapeHtml(t.en)}</div>
                    <div class="template-zh">${escapeHtml(t.zh)}</div>
                  </div>
                  <button type="button" class="btn-copy-pill" data-copy="${escapeHtml(t.en)}">复制句式</button>
                </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

    el("playbookContent").innerHTML = `
      ${templatesHtml}
      <div class="topic-head" style="margin-top:0.5rem">
        <div class="topic-head-left">
          <h2>${queryWords.length ? "跨场景检索结果" : `${escapeHtml(activeSc.title)} · 配套表达与实战例句`}</h2>
          <span class="topic-count">${pool.length}</span>
        </div>
        <span class="topic-progress">点击每张卡片可直接复制例句或标掌握</span>
      </div>
      ${
        pool.length
          ? `<div class="card-grid">${pool.map((e) => renderTermCard(e, { compact: true })).join("")}</div>`
          : '<div class="empty-state">没有匹配的场景表达，换个关键词试试。</div>'
      }
    `;
  }

  // ---------- MODE 3: Flashcards ----------
  function rebuildFlashDeck(shuffle = false) {
    el("flashScope").value = state.flashScope;
    const inCol = allEntries().filter((e) => e.collection === state.collection);
    let deck = inCol.filter((e) => {
      if (state.flashGroup && e.group !== state.flashGroup) return false;
      const m = effectiveMastery(e);
      if (state.flashScope === "due" || state.flashScope === "quick") return m !== "已掌握";
      if (MASTERY_CYCLE.includes(state.flashScope)) return m === state.flashScope;
      return true;
    });
    if (shuffle) {
      deck = deck.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }
    if (state.flashScope === "quick") {
      const last = e => Date.parse(localMastery[entryKey(e)]?.updated || e.updated) || 0;
      deck = deck.sort((a,b) => Number(effectiveMastery(b) === "复习中") - Number(effectiveMastery(a) === "复习中") || last(a) - last(b)).slice(0,10);
    }
    state.grades.clear();
    state.flashDeck = deck;
    state.flashIndex = 0;
    state.flashRevealed = false;
    state.flashStats = { done: 0, review: 0, todo: 0 };
  }

  function renderFlashcard() {
    for (const b of document.querySelectorAll("[data-fdir]")) {
      b.setAttribute("aria-pressed", String(b.dataset.fdir === state.flashDir));
    }
    const deck = state.flashDeck;
    const stage = el("flashStage");

    if (!deck.length) {
      el("flashCounter").textContent = "0 / 0";
      stage.innerHTML = `<div class="empty-state">
        <h3 style="margin:0 0 8px;font-family:var(--serif)">这个范围内暂无词卡</h3>
        <p style="margin:0 0 16px">可以切到「当前词集全部」复习巩固，或换一个主题继续刷。</p>
        <button type="button" class="btn-solid" id="flashSwitchAll">刷当前词集全部</button>
      </div>`;
      el("flashSwitchAll")?.addEventListener("click", () => {
        state.flashScope = "all";
        rebuildFlashDeck(true);
        renderCurrentView();
      });
      return;
    }

    if (state.flashIndex >= deck.length) {
      el("flashCounter").textContent = `${deck.length} / ${deck.length}`;
      stage.innerHTML = `<div class="flashcard" style="text-align:center;justify-content:center">
        <div>
          <span class="editorial-tag">SESSION COMPLETE</span>
          <h3 style="font:700 1.65rem/1.3 var(--serif);margin:6px 0 10px">本轮闪卡自测完成</h3>
          <p style="color:var(--muted);margin:0 0 18px">本轮已评分 ${state.grades.size} 张 · 跳过 ${deck.length - state.grades.size} 张 · 标为已掌握 ${state.flashStats.done} · 放进复习中 ${state.flashStats.review} · 仍待学 ${state.flashStats.todo}</p>
          <button type="button" class="btn-solid" id="flashRestartBtn">↻ 再来一轮（随机重排）</button>
        </div>
      </div>`;
      el("flashRestartBtn")?.addEventListener("click", () => {
        rebuildFlashDeck(true);
        renderCurrentView();
      });
      return;
    }

    const card = deck[state.flashIndex];
    window.GaryNav?.remember({collection:state.collection, scope:state.flashScope, key:entryKey(card)});
    const m = effectiveMastery(card);
    const mClass = m === "已掌握" ? "mastery-done" : m === "复习中" ? "mastery-review" : "mastery-todo";
    el("flashCounter").textContent = `${state.flashIndex + 1} / ${deck.length}`;

    const isEnFront = state.flashDir === "en2zh";
    const frontText = isEnFront ? cleanDollar(card.term) : cleanDollar(card.meaning);
    const backMain = isEnFront ? cleanDollar(card.meaning) : cleanDollar(card.term);
    const exampleText = cleanDollar(card.example || "").trim();

    stage.innerHTML = `
      <article class="flashcard">
        <div class="flash-top">
          <div class="meta-row" style="margin:0">
            <span class="ref-pill">${escapeHtml(card.collection)} · ${escapeHtml(card.group)}</span>
            ${card.ref ? `<span class="ref-pill" style="background:var(--paper-alt);color:var(--muted)">${escapeHtml(card.ref)}</span>` : ""}
          </div>
          <div class="card-head-actions">
            <button type="button" class="icon-mini" data-speak="${escapeHtml(cleanDollar(card.term))}" title="朗读英文 (快捷键 S)">🔊</button>
            <span class="mastery ${mClass}" style="cursor:default">${escapeHtml(m)}</span>
          </div>
        </div>

        <div class="flash-front" id="flashFrontTap">
          <p class="flash-prompt" ${isEnFront ? 'lang="en"' : ""}>${escapeHtml(frontText)}</p>
          ${
            !state.flashRevealed
              ? `<p class="flash-sub-hint">${isEnFront ? "回想中文释义、披露口径与例句，点击或按 Space 翻面" : "回想地道英文表达，点击或按 Space 核对答案"}</p>`
              : ""
          }
        </div>

        ${
          state.flashRevealed
            ? `<div class="flash-answer">
                <p class="flash-answer-main" ${!isEnFront ? 'lang="en"' : ""}>${escapeHtml(backMain)}</p>
                ${exampleText ? `<blockquote class="example-quote" lang="en">${escapeHtml(exampleText)}</blockquote>` : ""}
                <div class="usage-box" style="margin-top:0;border-top:0;padding-top:0">${formatUsageHtml(card)}</div>
                <div style="display:flex;gap:12px;align-items:center;margin-top:4px">
                  <button type="button" class="copy-link" data-copy="${escapeHtml(exampleText || card.term)}">⎘ 复制例句/表达</button>
                  ${card.source ? `<a class="source-link" href="${escapeHtml(card.source)}" target="_blank" rel="noopener noreferrer">查阅原始出处 ↗</a>` : ""}
                </div>
              </div>
              <div class="flash-actions">
                <button type="button" class="flash-grade g-todo" data-fgrade="待学"><kbd>1</kbd> 仍待学</button>
                <button type="button" class="flash-grade g-review" data-fgrade="复习中"><kbd>2</kbd> 放进复习中</button>
                <button type="button" class="flash-grade g-done" data-fgrade="已掌握"><kbd>3</kbd> 已掌握 ✓</button>
              </div>`
            : `<button type="button" class="flash-reveal-btn" id="btnFlashReveal">显示答案与用法 (Space)</button>`
        }
      </article>
      <div class="flash-nav-row">
        <button type="button" class="tool-btn" id="btnFlashPrev" ${state.flashIndex === 0 ? "disabled" : ""}>← 上一张</button>
        <button type="button" class="tool-btn" id="btnFlashNext">跳过 / 下一张 →</button>
      </div>
    `;
  }

  function gradeFlashcard(nextMastery) {
    const card = state.flashDeck[state.flashIndex];
    if (!card) return;
    state.grades.set(entryKey(card), nextMastery);
    const values = [...state.grades.values()];
    const count = grade => values.filter(v => v === grade).length;
    state.flashStats = { done:count("已掌握"), review:count("复习中"), todo:count("待学") };

    setMastery(card, nextMastery, true);
    state.flashIndex++;
    state.flashRevealed = false;
    updateCollectionChrome();
    renderFlashcard();
  }

  // ---------- View Switcher ----------
  function renderCurrentView() {
    updateCollectionChrome();
    el("ledgerSection").hidden = state.mode === "playbook";
    el("view-browse").hidden = state.mode !== "browse";
    el("view-playbook").hidden = state.mode !== "playbook";
    el("view-flashcard").hidden = state.mode !== "flashcard";

    for (const tab of document.querySelectorAll("[data-mode]")) {
      if (tab.dataset.mode === state.mode) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }

    if (state.mode === "browse") renderBrowse();
    else if (state.mode === "playbook") renderPlaybook();
    else if (state.mode === "flashcard") renderFlashcard();
  }

  function setCollection(col) {
    state.collection = col;
    state.group = "";
    state.masteryFilter = "";
    populateGroupSelects();
    rebuildFlashDeck(false);
    renderCurrentView();
  }

  function populateAddGroupOptions(col) {
    const groups = COLLECTION_GROUPS[col] || COLLECTION_GROUPS["MD&A"];
    el("addGroupSelect").replaceChildren(...groups.map((g) => new Option(g, g)));
  }

  // ---------- Events ----------
  function bindEvents() {
    el("btnThemeToggle").addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme(next, true);
    });

    for (const btn of document.querySelectorAll("[data-collection]")) {
      btn.addEventListener("click", () => setCollection(btn.dataset.collection));
    }

    for (const tab of document.querySelectorAll("[data-mode]")) {
      tab.addEventListener("click", () => {
        state.mode = tab.dataset.mode;
        if (state.mode === "flashcard") rebuildFlashDeck(false);
        renderCurrentView();
      });
    }

    for (const pill of document.querySelectorAll("[data-mastery-pill]")) {
      pill.addEventListener("click", () => {
        if (state.mode === "flashcard") {
          state.flashScope = pill.dataset.masteryPill || "all";
          rebuildFlashDeck(false);
        } else state.masteryFilter = pill.dataset.masteryPill;
        renderCurrentView();
      });
    }

    for (const btn of document.querySelectorAll("[data-mask]")) {
      btn.addEventListener("click", () => {
        state.mask = btn.dataset.mask;
        for (const b of document.querySelectorAll("[data-mask]")) {
          b.setAttribute("aria-pressed", String(b.dataset.mask === state.mask));
        }
        renderBrowse();
      });
    }

    el("toggleAllUsage").addEventListener("click", () => {
      state.showUsage = !state.showUsage;
      el("toggleAllUsage").setAttribute("aria-pressed", String(state.showUsage));
      el("toggleAllUsage").textContent = state.showUsage ? "收起用法说明" : "展开用法说明";
      renderBrowse();
    });

    el("search").addEventListener("input", renderBrowse);
    el("group").addEventListener("change", () => {
      state.group = el("group").value;
      renderBrowse();
    });
    el("playbookSearch").addEventListener("input", renderPlaybook);

    el("flashScope").addEventListener("change", () => {
      state.flashScope = el("flashScope").value;
      rebuildFlashDeck(false);
      renderCurrentView();
    });
    el("flashGroup").addEventListener("change", () => {
      state.flashGroup = el("flashGroup").value;
      rebuildFlashDeck(false);
      renderCurrentView();
    });
    el("btnFlashShuffle").addEventListener("click", () => {
      rebuildFlashDeck(true);
      renderCurrentView();
      showToast("已随机打乱闪卡顺序");
    });

    // Add Term Modal
    el("btnAddTerm").addEventListener("click", () => {
      el("addTermForm").reset();
      el("addCollectionSelect").value = state.collection;
      populateAddGroupOptions(state.collection);
      el("addTermDialog").showModal();
    });
    el("addCollectionSelect").addEventListener("change", (e) => {
      populateAddGroupOptions(e.target.value);
    });
    el("addTermDialog").addEventListener("click", (e) => {
      if (e.target === el("addTermDialog") || e.target.closest("[data-close]")) {
        el("addTermDialog").close();
      }
    });
    el("addTermForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const term = String(fd.get("term") || "").trim();
      const meaning = String(fd.get("meaning") || "").trim();
      const collection = String(fd.get("collection") || "MD&A").trim();
      const group = String(fd.get("group") || "").trim() || "其他";
      const ref = String(fd.get("ref") || "").trim();
      const mastery = String(fd.get("mastery") || "待学").trim();
      const example = String(fd.get("example") || "").trim();
      const usage = String(fd.get("usage") || "").trim();
      const source = String(fd.get("source") || "").trim();
      if (!term || !meaning) return;

      const newItem = {
        term,
        meaning,
        collection,
        group,
        ref,
        usage,
        example,
        mastery,
        ...(source ? { source } : {}),
        updated: new Date().toISOString(),
      };
      customLocalEntries.unshift(newItem);
      saveCustomTerms();

      window.GaryNotionSync?.create("business-english", {
        id: `${collection}:${term}`,
        term,
        collection,
        item: newItem,
      });

      el("addTermDialog").close();
      setCollection(collection);
      showToast(`已录入「${term}」并排队写入 Notion`);
    });

    // Delegated clicks across modes
    document.addEventListener("click", (e) => {
      const masked = e.target.closest("[data-reveal].is-masked");
      if (masked) {
        masked.classList.toggle("is-revealed");
        return;
      }

      const btn = e.target.closest("button");
      if (!btn) {
        if (e.target.closest("#flashFrontTap") && state.mode === "flashcard") {
          state.flashRevealed = !state.flashRevealed;
          renderFlashcard();
        }
        return;
      }

      if (btn.dataset.speak) return speakEnglish(btn.dataset.speak);
      if (btn.dataset.copy) return copyText(btn.dataset.copy);
      if (btn.dataset.cycleKey) {
        const target = allEntries().find((x) => entryKey(x) === btn.dataset.cycleKey);
        if (target) cycleMastery(target);
        return;
      }
      if (btn.dataset.railGroup !== undefined) {
        state.group = btn.dataset.railGroup;
        el("group").value = state.group;
        renderBrowse();
        return;
      }
      if (btn.dataset.scenario) {
        state.scenario = btn.dataset.scenario;
        el("playbookSearch").value = "";
        renderPlaybook();
        return;
      }
      if (btn.dataset.fdir) {
        state.flashDir = btn.dataset.fdir;
        state.flashRevealed = false;
        renderFlashcard();
        return;
      }
      if (btn.id === "btnFlashReveal") {
        state.flashRevealed = true;
        renderFlashcard();
        return;
      }
      if (btn.dataset.fgrade) {
        gradeFlashcard(btn.dataset.fgrade);
        return;
      }
      if (btn.id === "btnFlashPrev" && state.flashIndex > 0) {
        state.flashIndex--;
        state.flashRevealed = false;
        renderFlashcard();
        return;
      }
      if (btn.id === "btnFlashNext" && state.flashIndex < state.flashDeck.length) {
        state.flashIndex++;
        state.flashRevealed = false;
        renderFlashcard();
      }
    });

    // Keyboard shortcuts in Flashcard Studio
    document.addEventListener("keydown", (e) => {
      if (state.mode !== "flashcard") return;
      if (el("addTermDialog").open) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      const card = state.flashDeck[state.flashIndex];
      if (!card) return;

      if (e.code === "Space") {
        e.preventDefault();
        state.flashRevealed = !state.flashRevealed;
        renderFlashcard();
      } else if (e.key.toLowerCase() === "s") {
        speakEnglish(card.term);
      } else if (e.key === "1" && state.flashRevealed) {
        gradeFlashcard("待学");
      } else if (e.key === "2" && state.flashRevealed) {
        gradeFlashcard("复习中");
      } else if (e.key === "3" && state.flashRevealed) {
        gradeFlashcard("已掌握");
      } else if (e.key === "ArrowLeft" && state.flashIndex > 0) {
        state.flashIndex--;
        state.flashRevealed = false;
        renderFlashcard();
      } else if (e.key === "ArrowRight" && state.flashIndex < state.flashDeck.length) {
        state.flashIndex++;
        state.flashRevealed = false;
        renderFlashcard();
      }
    });
  }

  function applyEntriesPayload(data, isLive = false) {
    if (!data || !Array.isArray(data.entries) || data.entries.length === 0) return;
    entries = data.entries.map((item) => ({
      ...item,
      term: cleanDollar(item.term),
      meaning: cleanDollar(item.meaning),
      usage: cleanDollar(item.usage),
      example: cleanDollar(item.example),
      mastery: isLive ? item.mastery : "待学",
    }));
    notionSyncedAt = typeof data.syncedAt === "string" ? data.syncedAt : "";
    if (isLive) {
      liveAuthenticated = true;
      // Drop locally created duplicates now present in Notion
      const remoteKeys = new Set(entries.map(entryKey));
      customLocalEntries = customLocalEntries.filter((x) => !remoteKeys.has(entryKey(x)));
      saveCustomTerms();
    }
    populateGroupSelects();
    if (state.mode === "flashcard") {
      if (state.flashDeck.length && (state.flashIndex || state.flashRevealed || state.grades.size)) {
        const byKey = new Map(allEntries().map(e => [entryKey(e), e]));
        state.flashDeck = state.flashDeck.map(old => byKey.get(entryKey(old)) || old);
      } else rebuildFlashDeck(false);
    }
    renderCurrentView();
  }

  async function loadPublicCatalog() {
    try {
      const res = await fetch("./notion-entries.json", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!liveAuthenticated) applyEntriesPayload(data, false);
    } catch {
      // Static seed fallback already loaded
    }
  }

  // ---------- Boot ----------
  initTheme();
  populateGroupSelects();
  populateAddGroupOptions(state.collection);
  bindEvents();
  renderCurrentView();
  loadPublicCatalog();

  window.GaryNav?.connect(task => {
    if (!task.key || !allEntries().some(item => entryKey(item) === task.key)) return;
    state.collection = task.collection;
    state.mode = "flashcard";
    if ([...el("flashScope").options].some(option => option.value === task.scope)) {
      state.flashScope = task.scope;
    }
    populateGroupSelects();
    rebuildFlashDeck();
    state.flashIndex = Math.max(0, state.flashDeck.findIndex(card => entryKey(card) === task.key));
    renderCurrentView();
  });
  window.GaryNotionSync?.register("business-english", {
    onScopeChange() { customLocalEntries=readCustomTerms(); localMastery=readLocalMastery(); renderCurrentView(); },
    onDiscard(op) { delete localMastery[entryKey(op)]; saveLocalMastery(); renderCurrentView(); },
    onLiveState: (payload) => applyEntriesPayload(payload, true),
    onAuthChange: () => updateCollectionChrome(),
  });
})();
