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


  const { reports, counts } = window.ENGLISH_FILINGS;
  const finance = "MD&A", talk = "商务谈判", show = "继承之战";
  const labels = {
    [finance]: ["FINANCIAL REPORTING", "美股财报精读", "mda"],
    [talk]: ["BUSINESS NEGOTIATION", "商务谈判实战", "deal"],
    [show]: ["SUCCESSION", "继承之战", "succession"],
  };
  const icons = {
    cloud:"M7 18H6a4 4 0 0 1-.3-8 6.5 6.5 0 0 1 12.6-1 4.5 4.5 0 0 1-.3 9h-1M9 15l3-3 3 3m-3-3v9",
    chart: "M3 20h18M5 16v-4m6 4V8m6 8V4",
    chat: "M4 4h16v12H9l-5 4zM8 9h8m-8 3h4",
    crown: "M4 16 2 6l6 4 4-7 4 7 6-4-2 10zM5 20h14",
    home: "M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10",
    plus: "M5 12h14M12 5v14",
    moon: "M20 14a8.5 8.5 0 1 1-10-10 8 8 0 0 0 10 10z",
    sun: "M17 12a5 5 0 1 0-10 0 5 5 0 0 0 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
    cards: "M7 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7zM3 6v12m8-10h6m-6 4h4",
    right: "m9 5 7 7-7 7", left: "m15 5-7 7 7 7", back:"M20 12H4m7-7-7 7 7 7",
    book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
    info:"M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5m0-9v.15",
    search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0m-2 5 6 6",
    filter:"M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z",
    close:"M6 6l12 12M18 6 6 18", list:"M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5",
    shuffle:"M3 6h2c6 0 7 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4m4-5q2-3 4-3h3m-3-3 3 3-3 3",
    sound:"M11 4 5 9H2v6h3l6 5zM15 9q3 3 0 6m3-9q6 6 0 12",
    copy:"M9 8h11v13H9zM15 5V3H4v13h2",
    out:"M14 4h6v6m0-6-9 9m-1-8H4v15h15v-6",
    tip:"M9 17c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8zm1 4h4",
    check:"m5 12 5 5L20 7", down:"m5 9 7 7 7-7", arrow:"M4 12h16m-6-6 6 6-6 6"
  };
  function icon(name) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  }
  document.querySelectorAll("[data-icon]").forEach(node => node.outerHTML = icon(node.dataset.icon));
  const esc = escapeHtml;
  const safeSource = url => /^https?:\/\//i.test(url || "") ? esc(url) : "";
  const zone = e => Object.keys(e.hits || {}).length;
  const frequency = e => !zone(e) ? "" : zone(e) >= 9 ? "高频" : zone(e) >= 4 ? "中频" : "低频";
  const matchesRank = (e, rank) => !rank || (rank === "common" ? zone(e) >= 4 : frequency(e) === rank);
  const editorial = ["driven by","partially offset by","primarily due to","compared with","capital expenditures","gross margin","as a result of","working capital","operating income","revenue recognition","comparable sales","basis points"];
  const priority = e => {
    const i = editorial.indexOf(e.forms?.[0]);
    return i < 0 ? editorial.length : i;
  };
  const plain = s => String(s ?? "").replace(/[–‑−‐—]/g, "-").replace(/’/g,"'");
  const isTerm = e => e && e.collection && typeof e.term === "string" && e.term.trim();
  const seed = window.BUSINESS_ENGLISH_SEED;
  const talks = window.ENGLISH_NEGOTIATION.map(item => ({...item, collection:talk}));
  const stock = new Map(seed.map(item => [entryKey(item),item]));
  const lessons = window.ENGLISH_FINANCIAL.map(item => {
    const key = entryKey({...item,collection:finance});
    const base = stock.get(key);
    const hits = counts[item.term];
    const tickers = [item.ticker, ...Object.keys(hits).filter(t => t !== item.ticker)];
    // Show a different issuer before repeating one. A filing with a table-only
    // match counts for coverage even when it has no usable sentence.
    const examples = [2,3].flatMap(n => tickers.filter(t => hits[t]?.[n] != null).map(t => {
      const en = reports[t].quotes[hits[t][n]];
      return { ticker:t, en, zh:window.ENGLISH_GLOSSES[en] || "" };
    }));
    const forms = item.forms.slice().sort((a,b) => b.length-a.length);
    const pattern = new RegExp("\\b(?:" + forms.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\b", "gi");
    const count = Object.values(hits).reduce((sum, hit) => sum+hit[0],0);
    return {...base,...item,collection:finance, hits, count, examples, pattern};
  }).sort((a,b)=>priority(a)-priority(b) || zone(b)-zone(a) || b.count-a.count);
  const library = [...lessons,...talks,...seed.filter(e=>e.collection===show)];
  const extensions = library.filter(e=>!stock.has(entryKey(e)));
  const corpusSize = new Set(lessons.flatMap(e=>e.examples.map(q=>q.en))).size;
  COLLECTION_GROUPS[finance] = [...new Set(lessons.map(e=>e.group))];
  COLLECTION_GROUPS[talk] = [...new Set(talks.map(e=>e.group))];
  let publicCatalog = seed;
  let entries = [];
  let customLocalEntries = readCustomTerms();
  let localMastery = readLocalMastery();
  let liveAuthenticated = false;
  let lastSnapshot = "";
  const sync = window.GaryNotionSync;
  const dashboard = "business-english";
  let pendingGrades = gradeQueue();
  let toastTimer = null;
  let visible = [];

  const state = {
    collection:"MD&A", mode:"browse", group:"", company:"", frequency:"", masteryFilter:"",
    sort:"study", mask:"none", selected:"", example:0, sample:false, answer:false, scenario:"",
    flashScope:el("flashScope").value, flashGroup:"", flashCompany:"", flashFrequency:"",
    flashDir:"en2zh", flashDeck:[], flashIndex:0, flashRevealed:false, grades:new Map(), drillQuote:null,
  };

  function entryKey(entry) {
    return `${entry.collection || ""}::${String(entry.term || "").trim().toLowerCase()}`;
  }

  function combine(catalog, confirmed=true) {
    const byKey = new Map(catalog.filter(isTerm).map(e=>[entryKey(e),e]));
    const result = library.map(lesson=>{
      const id = entryKey(lesson), remote = byKey.get(id);
      byKey.delete(id);
      // All built-in cards have Notion rows. An old public snapshot may still
      // have only 186 cards. Only an authenticated read can confirm a removal.
      if (!remote) return {...lesson, localOnly:confirmed};
      // Keep the real Notion key, status and page ID even for an enriched card.
      const row = {...lesson, ...remote};
      if (lesson.examples || lesson.cue) {
        if (remote.example && remote.example !== stock.get(id)?.example && remote.example !== lesson.example &&
            !lesson.examples?.some(q=>q.en===remote.example)) row.userExample=remote.example;
        row.example = lesson.example;
        row.forms = lesson.forms;
        row.usage = remote.usage || lesson.usage;
      }
      return row;
    });
    return [...result,...byKey.values()];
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

  function gradeQueue(queue=sync?.getQueue?.(dashboard) || []) {
    return new Map(queue.filter(op=>op.term && MASTERY_CYCLE.includes(op.patch?.mastery))
      .map(op=>[entryKey(op),op]));
  }

  function effectiveMastery(entry) {
    const key=entryKey(entry);
    const pending=pendingGrades.get(key);
    if (pending) return pending.patch.mastery;
    const local=localMastery[key];
    if (MASTERY_CYCLE.includes(local?.mastery)) return local.mastery;
    return MASTERY_CYCLE.includes(entry.mastery) ? entry.mastery : "待学";
  }

  function pushGrade(entry,mastery,initial=false) {
    // Keep the same key when an offline edit is followed by a live edit.
    const previous=pendingGrades.get(entryKey(entry));
    return sync?.push(dashboard,{
      id:previous?.id || `${entry.collection}:${entry.term}`,
      pageId:entry.pageId || previous?.pageId || "",
      term:entry.term,collection:entry.collection,patch:{mastery},
      // The original local-only cards started at 待学. A different live
      // grade must trigger normal conflict handling, never a forced write.
      ...(initial ? {before:{mastery:"待学"}} : !liveAuthenticated ? {
        before:{mastery:sync?.isSignedIn?.() && localMastery[entryKey(entry)]?.mastery || "待学"}
      } : {})
    });
  }

  function reconcileMastery(rows,guest=false) {
    // Before sign-in this stages only legacy guest grades for review in the
    // existing guest queue. Never submit them under a newly verified owner.
    const remote=new Map(rows.map(e=>[entryKey(e),e]));
    let changed=false;
    for(const lesson of extensions) {
      const key=entryKey(lesson), local=localMastery[key], row=remote.get(key);
      if (!row || local?.linked || !MASTERY_CYCLE.includes(local?.mastery) || local.mastery==="待学") continue;
      if (!pendingGrades.has(key) && local.mastery!==row.mastery && row.mastery!=="已掌握") {
        if(!pushGrade(row,local.mastery,true)) continue;
      }
      local.linked=true;
      changed=true;
    }
    if(!guest) {
      // Notion timestamps include page creation and edits to unrelated fields.
      // Once linked, the live grade wins unless this device still has a write.
      for(const [key,row] of remote) {
        const local=localMastery[key];
        if(pendingGrades.has(key) || !MASTERY_CYCLE.includes(row.mastery))continue;
        if(!local && row.mastery==="待学")continue;
        if(local?.linked && local.mastery===row.mastery && local.updated===row.updated)continue;
        localMastery[key]={mastery:row.mastery,updated:row.updated,linked:true};
        changed=true;
      }
    }
    if(changed)saveLocalMastery();
  }

  function acknowledgeGrade({op,result}) {
    if(!MASTERY_CYCLE.includes(op?.patch?.mastery))return;
    const key=entryKey(op);
    const grade={mastery:op.patch.mastery,updated:result.updated || new Date().toISOString()};
    const row=entries.find(e=>entryKey(e)===key);
    if(row)Object.assign(row,grade);
    const latest=pendingGrades.get(key);
    if(latest && latest.revision!==op.revision)return;
    localMastery[key]={...grade,linked:true};
    saveLocalMastery();
  }

  function setMastery(entry, nextMastery, silentToast = false) {
    if (!MASTERY_CYCLE.includes(nextMastery)) return;
    const updated = new Date().toISOString();
    if(!entry.localOnly)pushGrade(entry,nextMastery);
    localMastery[entryKey(entry)] = { mastery: nextMastery, updated, linked:!entry.localOnly };
    saveLocalMastery();
    if (!silentToast) showToast(`「${entry.term}」→ ${nextMastery}`);
    if(!silentToast) renderCurrentView();
  }


  function showToast(msg) {
    if (window.GaryNotionSync?.hasStorageError?.()) msg = "本机存储失败，请在离开前导出记录";
    const node = el("toast");
    (document.querySelector("dialog[open]") || document.body).append(node);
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
      let ok=false;
      try { ok=document.execCommand("copy"); } finally { ta.remove(); }
      showToast(ok?label:"未能自动复制，请长按文本选取");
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


  function applyTheme(theme, persist = true) {
    document.documentElement.dataset.theme = theme;
    const btn = el("btnThemeToggle");
    btn.innerHTML = icon(theme === "dark" ? "sun" : "moon");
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


  function issuerMatches(ticker, filter) {
    if (filter==="retail") return reports[ticker].sector==="零售";
    if (filter==="watch") return reports[ticker].sector==="美股看板";
    return ticker===filter;
  }
  function content(e, company, query="") {
    if (!e.examples) return [];
    if (!company && !query) return e.examples;
    const score=q=>(issuerMatches(q.ticker,company)?2:0)+Number(
      !!query && [q.ticker,reports[q.ticker].name,q.en,q.zh].some(s=>s.toLowerCase().includes(query)));
    return [...e.examples].sort((a,b)=>score(b)-score(a));
  }
  function language(s, lang, className="") {
    return `<span lang="${lang}" class="${className} ${state.mode==="browse"&&state.mask===lang ? "masked" : ""}" data-reveal>${s}</span>`;
  }
  function action(name,text,title) {
    const attr = name==="sound" ? "speak" : "copy";
    return `<button type="button" class="circle" data-${attr}="${esc(text)}" title="${title}" aria-label="${title}">${icon(name)}</button>`;
  }
  function actions(text,what="例句") {
    return action("sound",text,"朗读"+what) + action("copy",text,"复制"+what);
  }
  function highlight(text,item,blank=false) {
    if (!text) return "";
    const re=item.pattern || new RegExp(item.term.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"ig");
    let cursor=0,html="";
    for (const m of plain(text).matchAll(re)) {
      html+=esc(text.slice(cursor,m.index))+(blank?'<span class="blank">_____</span>':`<mark>${esc(text.slice(m.index,m.index+m[0].length))}</mark>`);
      cursor=m.index+m[0].length;
    }
    return html+esc(text.slice(cursor));
  }
  const companyName = t => t==="ANET" ? "Arista" : reports[t].name.split(" ").at(-1);
  function filingLink(t,excerpt) {
    const r=reports[t];
    const phrase=excerpt?.replace(/^…|…$/g,"").trim();
    return esc(r.url+r.anchor+(phrase?":~:text="+encodeURIComponent(phrase).replace(/-/g,"%2D"):""));
  }
  function statusTag(e) {
    const f=frequency(e);
    if(!f) return esc(e.ref || e.group);
    return `<button class="frequency band${zone(e)>=9?3:zone(e)>=4?2:1}" data-method>${icon("chart")}${f}</button>
      <span>${zone(e)} / ${Object.keys(reports).length} 家 · ${e.count} 次</span>`;
  }
  function sourceTag(t,s) {
    return `<a href="${filingLink(t,s)}" class="source" target="_blank" rel="noopener noreferrer" title="${esc(reports[t].name)} · 年报 Item 7"><b>${t}</b> ${esc(companyName(t))} · FY${reports[t].year} 10-K ${icon("out")}</a>`;
  }
  function pair(e,en,zh) {
    return `<div class="english">${language(highlight(en,e),"en")}</div>
      ${zh?`<div class="translation">${language(esc(zh),"zh")}</div>`:""}`;
  }
  const readingQuotes=e=>content(e,state.company,el("search").value.trim().toLowerCase());
  function compareQuotes() {
    const e=current(), list=el("otherQuotes");
    const more=readingQuotes(e).filter((q,i)=>i!==state.example);
    const start=list.childElementCount;
    list.insertAdjacentHTML("beforeend",more.slice(start,start+4).map(q=>`
      <section class="quote">
        <div class="quote-head">${sourceTag(q.ticker,q.en)}<div class="tools">${actions(q.en)}</div></div>
        ${pair(e,q.en,q.zh)}
        ${q.en.includes("…")?'<span class="sub">原文节选</span>':""}
      </section>`).join(""));
    el("moreQuotes").hidden=list.childElementCount>=more.length;
  }
  function quoteView(e) {
    const quotes=readingQuotes(e);
    state.example=Math.min(state.example,quotes.length-1);
    const quote=quotes[state.example];
    if (!quote) return "";
    const missing=state.company && !quotes.some(q=>issuerMatches(q.ticker,state.company));
    const s=state.sample?e.example:quote.en;
    const t=state.sample?e.translation:quote.zh;
    const tag=quote.en.includes("…")?"原文节选":"原文例句";
    const label = state.sample?"双语仿写 · 教学示例":sourceTag(quote.ticker,s);
    return `<div class="example-tabs" role="group" aria-label="选择例句类型">
        <button data-sample="0" aria-pressed="${!state.sample}">财报原文 <small>${quotes.length}</small></button>
        <button data-sample="1" aria-pressed="${state.sample}">双语仿写</button>
      </div>
      ${missing&&!state.sample?`<p class="sub">所选公司有词频记录，暂无可用例句。以下为其他公司原文。</p>`:""}
      <section class="quote">
        <div class="quote-head">${label}<div class="tools">${actions(s)}</div></div>
        ${pair(e,s,t)}
        ${!state.sample?`<div class="quote-bottom">
          ${quotes.length>1?`<button id="compare" class="link" aria-expanded="false" aria-controls="comparison">多句对照 ${icon("down")}</button>`:`<span class="sub">${tag} · MD&amp;A</span>`}
          ${quotes.length>1?`<div class="pager">
            <button class="circle" data-quote="-1" aria-label="上一条例句">${icon("left")}</button>
            <label class="quote-index">${state.example+1} / ${quotes.length} ${icon("down")}<select aria-label="按公司切换原文例句" id="pickQuote">
             ${quotes.map((q,i)=>`<option value="${i}" ${i===state.example?"selected":""}>${i+1} · ${q.ticker} ${esc(companyName(q.ticker))} — ${esc(q.en.slice(0,42))}…</option>`).join("")}
            </select></label>
            <button class="circle" data-quote="1" aria-label="下一条例句">${icon("right")}</button>
          </div>`:""}
        </div>`:""}
      </section>
      <div id="comparison" hidden>
        <div id="otherQuotes"></div>
        <button id="moreQuotes" class="try">继续读原文 ${icon("down")}</button>
      </div>`;
  }
  function coverage(e) {
    if(!e.hits)return "";
    const chips=Object.entries(e.hits).sort((a,b)=>b[1][0]-a[1][0]).map(([ticker,[n,hit]])=>
      `<a href="${filingLink(ticker,hit)}" target="_blank" rel="noopener noreferrer" title="${esc(reports[ticker].name)} · 查看原文">${ticker} <strong>${n}</strong> ${icon("out")}</a>`);
    return `<details class="distribution"><summary>按公司查看词频与出处 <span>${zone(e)} 家${icon("down")}</span></summary>
      <p class="sub">合计统计以下写法，每个数字为该公司 Item 7 中的匹配次数。</p>
      <p lang="en">${esc(e.forms.join("  ·  "))}</p><div class="sources">${chips.join("")}</div></details>`;
  }
  function prompt(e) {
    return `<div class="cue"><div class="quote-head">对方说<div class="tools">${actions(e.cue,"对话")}</div></div>${pair(e,e.cue,e.cueZh)}</div>`;
  }
  function response(e) {
    return `<div class="quote reply"><div class="quote-head">你可以这样回<div class="tools">${actions(e.example,"回应")}</div></div>${pair(e,e.example,e.translation)}</div>`;
  }
  function note(e) {
    if (!e.usage) return "";
    const parts=e.usage.trim().split(/\n+/);
    return `<div class="note">${icon("tip")}<div>
       ${parts.map((s,i)=>`<p><b>${e.collection===show?(i?"正式场合":"剧中语境"):e.collection===talk?"谈判提示":"读法提示"}</b>${language(esc(s),"zh")}</p>`).join("")}
    </div></div>`;
  }
  function exampleArea(e) {
    if (e.examples) return quoteView(e);
    if (e.cue) return prompt(e)+(state.answer?response(e):`<button class="try" data-answer>先说一句，再看参考回应 ${icon("arrow")}</button>`);
    const url=safeSource(e.source);
    return (e.example?response(e).replace("你可以这样回","例句"):"")+
      (url?`<a class="source" href="${url}" target="_blank" rel="noopener noreferrer">查看出处 ${icon("out")}</a>`:"");
  }
  function current() { return visible.find(e=>entryKey(e)===state.selected); }
  function resetExample() {
    state.example=0;state.sample=false;state.answer=false;
  }
  function renderReader(e) {
    const i=visible.indexOf(e);
    el("position").textContent=`${i+1} / ${visible.length}`;
    document.querySelector('[data-step="-1"]').disabled=i<=0;
    document.querySelector('[data-step="1"]').disabled=!e||i>=visible.length-1;
    if (!e) {
      el("reader").innerHTML=`<div class="empty"><h2>没有匹配的词条</h2><button class="solid" data-reset>清空筛选</button></div>`;
      return;
    }
    const m=effectiveMastery(e);
    const word=e.term;
    const meta=e.ref || e.hits?"<span>"+esc(e.group)+"</span>":"";
    el("reader").innerHTML=`<div class="reader-head">
        <div class="metadata">${statusTag(e)}${meta}</div>
        <label class="mastery grade${MASTERY_CYCLE.indexOf(m)}"><span></span>${m}${icon("down")}
          <select id="changeMastery" aria-label="修改掌握状态">${MASTERY_CYCLE.map(x=>`<option ${x===m?"selected":""}>${x}</option>`).join("")}</select>
        </label>
      </div>
      <div class="headline"><h2 class="${word.length>35?"long":""}">${language(esc(word),"en")}</h2><div class="tools">${actions(word,"词条")}</div></div>
      <div class="meaning">${language(esc(e.meaning),"zh")}</div>
      <div id="examples">${exampleArea(e)}</div>
      ${e.cue&&!state.answer?"":note(e)}
      ${e.userExample?`<details><summary>我的词库例句</summary><p>${esc(e.userExample)}</p></details>`:""}
      ${coverage(e)}
      <div class="reader-bottom">
        <span id="gradeStatus">${gradeStatus(e)}</span>
        <button class="link" data-train>${e.cue?"练习回应":e.examples?"原文填空":"练习这条"} ${icon("arrow")}</button>
      </div>`;
  }

  function companyMatches(e,t) {
    if (!t) return true;
    return Object.keys(e.hits || {}).some(ticker => issuerMatches(ticker,t));
  }
  const onlyTicker = t => Object.hasOwn(reports,t) ? t : "";
  function matches(e,words) {
    if(!words.length)return true;
    const names=Object.keys(e.hits || {}).map(t=>t+" "+reports[t].name);
    const hay=[e.term,e.meaning,e.usage,e.example,e.ref,e.translation,e.group,e.cue,e.cueZh,...(e.forms||[]),...names,...(e.examples||[]).flatMap(q=>[q.en,q.zh])].join(" ").toLowerCase();
    return words.every(w=>hay.includes(w));
  }
  function listText(e) {
    const f=frequency(e);
    const marker=effectiveMastery(e);
    const detail=onlyTicker(state.company)?e.hits?.[state.company]?.[0]+" 次":state.sort==="frequency"?e.count+" 次":zone(e)+"/"+Object.keys(reports).length;
    return `<button class="entry" data-select="${esc(entryKey(e))}" aria-current="${entryKey(e)===state.selected}">
       <span class="entry-text"><strong lang="en">${esc(e.term)}</strong><span>${esc(e.meaning)}</span></span>
       ${marker==="已掌握"?icon("check"):marker==="复习中"?'<span class="review-dot" title="复习中"></span>':""}
       <span class="entry-meta">${f?detail:e.collection===show?esc(e.ref?.split(" ")[0]||""):esc(e.group)}</span></button>`;
  }
  function directoryPosition() {
    const active=el("board").querySelector('[aria-current="true"]');
    if(!active) return;
    const board=el("board"),y=active.offsetTop;
    if(y<board.scrollTop || y+active.offsetHeight>board.scrollTop+board.clientHeight)
      board.scrollTop=y-Math.max(0,(board.clientHeight-active.offsetHeight)/2);
  }
  function renderBrowse() {
    const query=el("search").value.trim().toLowerCase();
    const words=query.split(/\s+/).filter(Boolean);
    visible=allEntries().filter(e=>e.collection===state.collection&&
      (!state.group || e.group===state.group)&&companyMatches(e,state.company)&&
      matchesRank(e,state.frequency)&&(!state.masteryFilter || effectiveMastery(e)===state.masteryFilter)&&matches(e,words));
    if(query && state.sort==="study") {
      // Prefer the expression itself to incidental hits in other companies' examples.
      const rank=e=>{
        const term=e.term.toLowerCase();
        if(term===query)return 0;
        if(term.startsWith(query))return 1;
        if(term.includes(query) || e.meaning?.includes(query))return 2;
        return 3;
      };
      visible.sort((a,b)=>rank(a)-rank(b));
    }
    if(state.sort==="alpha")visible.sort((a,b)=>a.term.localeCompare(b.term,"en"));
    if(state.sort==="coverage")visible.sort((a,b)=>zone(b)-zone(a) || (b.count||0)-(a.count||0));
    if(state.sort==="frequency"){
      const total=e=>onlyTicker(state.company)?e.hits[state.company][0]:e.count||0;
      visible.sort((a,b)=>total(b)-total(a));
    }
    if(!current()){
      state.selected=visible.length?entryKey(visible[0]):"";
      resetExample();
    }
    const filters=[state.company,state.frequency,state.masteryFilter,state.group].filter(Boolean).length;
    el("clearFilters").hidden=!(filters||query);
    el("filterCount").textContent=filters||"";
    el("status").textContent=visible.length;
    el("board").innerHTML=visible.map(listText).join("")||'<div class="empty"><button class="link" data-reset>清空筛选</button></div>';
    directoryPosition();
    renderReader(current());
  }
  function choose(id) {
    state.selected=id;
    resetExample();
    const items=el("board").querySelectorAll("[data-select]");
    for(const row of items) row.setAttribute("aria-current",String(row.dataset.select===id));
    renderReader(current());
    if(el("indexDialog").open)el("indexDialog").close();
    directoryPosition();
    const pos=el("reading").getBoundingClientRect();
    if(pos.top < -16)el("reading").scrollIntoView({block:"start"});
  }
  function options(id, opts, value) {
    const select=el(id);
    select.replaceChildren(...opts.map(([name,key])=>new Option(name,key)));
    select.value=opts.some(o=>o[1]===value)?value:"";
    return select.value;
  }
  function populateGroupSelects(){
    const col=state.collection;
    const list=allEntries().filter(e=>e.collection===col);
    const groups=[...new Set(list.map(e=>e.group).filter(Boolean))];
    const groupOptions=[[col===talk?"全部场景":"全部主题",""],...groups.map(g=>[g,g])];
    state.group=options("group",groupOptions,state.group);
    state.flashGroup=options("flashGroup",groupOptions,state.flashGroup);
    for(const id of ["company","flashCompany","frequency","flashFrequency"]) el(id).hidden=col!==finance;
    const issuers=[["全部公司",""],["美股看板 · 13 家","watch"],["零售专题 · 4 家","retail"],
      ...Object.keys(reports).map(t=>[t+" · "+companyName(t),t])];
    state.company=options("company",issuers,state.company);
    state.flashCompany=options("flashCompany",issuers,state.flashCompany);
    el("flashFrequency").innerHTML=el("frequency").innerHTML;
    el("flashFrequency").value=state.flashFrequency;
    el("frequency").value=state.frequency;
    el("masteryFilter").value=state.masteryFilter;
    el("search").placeholder=col===finance?"搜索词条、公司、例句…":col===talk?"搜索谈判场景、对话…":"搜索表达、译文或集数…";
    for (const item of el("sort").options) item.hidden=col!==finance&&["coverage","frequency"].includes(item.value);
    el("sort").value=state.sort;
    el("flashDir").lastElementChild.textContent=col===talk?"情景应答":col===finance?"原文填空":"看中想英";
    el("flashDir").lastElementChild.hidden=col===show;
    el("flashDir").value=state.flashDir;
  }
  function resetFilters() {
    Object.assign(state,{company:"",group:"",frequency:"",sort:"study",masteryFilter:"",selected:""});
    el("search").value="";
    populateGroupSelects();
    resetExample();
  }
  function methods() {
    el("methodContent").innerHTML=`<p>统计以下 ${Object.keys(reports).length} 家公司各一份 10-K 的 Item 7（管理层讨论与分析），含表格和小标题。样本按财年截止日列示，不代表全美股。</p>
      <p>按公司覆盖数分档，9–18 家为高频，4–8 家为中频，1–3 家为低频。次数是同一词条列出的写法在各报告中的非重叠匹配总数，不区分大小写。词条之间可能重叠。</p>
      <p>共选取 ${corpusSize.toLocaleString()} 条去重原文及节选，统一了空白格式，省略号表示节选。部分表格有词频记录但没有完整例句。</p>
      <p>其中 ${Object.keys(window.ENGLISH_GLOSSES).length} 条附有学习译文，覆盖每组默认首例及全部沃尔玛例句。「双语仿写」是教学示例，可能使用假设数字。</p>
      <p>点击公司可阅读 SEC 原件。浏览器若无法定位到具体句子，可在 Item 7 内搜索高亮表达。</p>
      <div class="report-grid">${Object.entries(reports).map(([t,r])=>`<a href="${filingLink(t)}" target="_blank" rel="noopener noreferrer"><b>${t} · ${esc(r.name)} ${icon("out")}</b><small>${esc(r.sector)} · FY${r.year} · 截至 ${r.end}</small></a>`).join("")}</div>`;
    el("method").showModal();
  }
  function gradeStatus(e){
    if(e.localOnly)return "学习进度保存在本机";
    if(!sync?.isSignedIn?.())return "本机进度 · 可登录同步";
    const op=pendingGrades.get(entryKey(e));
    if(op?.status==="conflict")return "进度冲突 · 请在页底确认";
    if(op?.status==="failed")return "尚未同步 · 页底可重试";
    if(op)return "已保存在本机 · 待同步";
    if(sync.lastError?.())return "刷新失败 · 已保留本机进度";
    return liveAuthenticated?"已连接 Notion":"正在连接 Notion";
  }
  function updateSyncStatus(){
    const signedIn=sync?.isSignedIn?.(), imports=sync?.pendingImports?.() || 0;
    const pending=pendingGrades.size, button=el("progressSync");
    button.querySelector("span").textContent=!signedIn?"登录同步":imports?"合入本机":pending?"查看队列":"刷新进度";
    button.classList.toggle("attention",!!imports);
    el("syncBannerText").textContent=imports?`登录前有 ${imports} 项修改待确认，点「合入本机」核对`:
      !signedIn?"用同一个 Google 账号登录手机和电脑，即可同步学习进度":
      pending?`${pending} 条进度待同步`:sync.lastError?.()?"刷新失败 · 请重试":
      liveAuthenticated?"Notion 已连接 · 返回看板自动刷新进度":"正在连接 Notion";
    if(el("gradeStatus") && current())el("gradeStatus").textContent=gradeStatus(current());
  }
  async function syncProgress(){
    const widget=()=>el("gary-notion-sync-root")?.scrollIntoView({block:"center"});
    if(!sync)return showToast("登录组件未加载，请联网刷新");
    if(sync.isSyncing())return showToast("正在同步，请稍候");
    if(!sync.isSignedIn()){
      if(sync.isEmbedded())return widget();
      await sync.signIn();
      if(sync.lastError())showToast(sync.lastError());
    }else if(sync.pendingImports()){
      sync.importPending();
    }else if(pendingGrades.size){
      widget();
    }else{
      const data=await sync.pullLive({fresh:true});
      showToast(data?"已从 Notion 刷新学习进度":"未能刷新，已保留本机记录");
    }
  }
  function updateCollectionChrome(){
    const col=state.collection;
    const list=allEntries().filter(e=>e.collection===col);
    const [kicker,title,theme]=labels[col];
    document.documentElement.dataset.collectionTheme=theme;
    document.documentElement.dataset.view=state.mode;
    el("kicker").textContent=kicker;
    el("heading").textContent=title;
    el("about").hidden=col!==finance;
    const summary=col===finance?`${Object.keys(reports).length} 家公司 · ${lessons.length} 组表达 · ${corpusSize.toLocaleString()} 条原文`:
      col===talk?`${COLLECTION_GROUPS[talk].length} 大场景 · ${talks.length} 组双语对话`:`${list.length} 组表达 · 剧中语境与正式说法`;
    el("summary").textContent=summary;
    const done=list.filter(e=>effectiveMastery(e)==="已掌握").length;
    el("progress").innerHTML=`已掌握 <b>${done} / ${list.length}</b><progress value="${done}" max="${list.length||1}" aria-label="词集掌握度"></progress>`;
    updateSyncStatus();
    for (const btn of document.querySelectorAll("[data-collection]"))btn.setAttribute("aria-pressed",String(btn.dataset.collection===col));
    for (const btn of document.querySelectorAll("button[data-mode]"))btn.hidden=btn.dataset.mode===state.mode;
  }
  function renderCurrentView() {
    updateCollectionChrome();
    for(const mode of ["browse","playbook","flashcard"]) el("view-"+mode).hidden=state.mode!==mode;
    if(state.mode==="browse")renderBrowse();
    else if(state.mode==="playbook")renderPlaybook();
    else renderFlashcard();
  }

  function rebuildFlashDeck(shuffle = false) {
    el("flashScope").value = state.flashScope;
    const inCol = allEntries().filter((e) => e.collection === state.collection);
    let deck = inCol.filter((e) => {
      if (state.flashGroup && e.group !== state.flashGroup) return false;
      if (state.flashCompany && !companyMatches(e,state.flashCompany)) return false;
      if (state.flashFrequency && !matchesRank(e,state.flashFrequency)) return false;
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
    state.drillQuote = null;
  }


  function renderPlaybook(){
    const scenarios=state.collection===talk?COLLECTION_GROUPS[talk].map(group=>({
      id:group,title:group,match:e=>e.collection===talk&&e.group===group,templates:[]
    })):PLAYBOOK_SCENARIOS.filter(s=>["deal","boardroom"].includes(s.id)===(state.collection===show));
    const active=scenarios.find(s=>s.id===state.scenario)||scenarios[0];
    el("scenarioTabs").innerHTML=scenarios.map(s=>`<button data-scenario="${esc(s.id)}" aria-pressed="${active===s}">${esc(s.title)}</button>`).join("");
    const words=el("playbookSearch").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const items=allEntries().filter(e=>active.match(e)&&matches(e,words));
    const templates=active.templates.filter(t=>words.every(w=>(t.en+" "+t.zh).toLowerCase().includes(w)));
    const text=templates.map(t=>`<section class="template"><div class="quote-head">可替换句型 <div class="tools">${actions(t.en,"句型")}</div></div><div class="english" lang="en">${esc(t.en)}</div><p>${esc(t.zh)}</p></section>`).join("");
    const links=items.map(e=>`<button class="jump" data-link="${esc(entryKey(e))}">
        <span><strong lang="en">${esc(e.cue||e.term)}</strong>${esc(e.cueZh||e.meaning)}</span>${icon("arrow")}</button>`).join("");
    el("playbookContent").innerHTML=text+(items.length?`<h3>${state.collection===talk?"选择对方的提问，练习回应":"配套表达"} · ${items.length}</h3><div class="jump-grid">${links}</div>`:"")||'<div class="empty">本场景中没有匹配内容</div>';
  }

  function renderFlashcard() {
    const stage=el("flashStage"), deck=state.flashDeck;
    const i=state.flashIndex,e=deck[i];
    el("flashScope").value=state.flashScope;
    el("flashCounter").textContent=`${Math.min(i+1,deck.length)} / ${deck.length}`;
    if (!e) {
      const done=[...state.grades.values()].filter(x=>x==="已掌握").length;
      stage.innerHTML=deck.length?
        `<div class="empty"><h2>本轮复习完成</h2><p>已评分 ${state.grades.size} 张 · 跳过 ${deck.length-state.grades.size} 张 · 标为已掌握 ${done} 张</p><button class="solid" id="flashRestartBtn">再来一轮</button></div>`:
        '<div class="empty"><h2>这个范围暂无词卡</h2><button class="solid" id="flashSwitchAll">复习当前词集全部</button></div>';
      return;
    }
    window.GaryNav?.remember({collection:state.collection,scope:state.flashScope,key:entryKey(e),
      group:state.flashGroup,company:state.flashCompany,frequency:state.flashFrequency,dir:state.flashDir});
    const quote=e.examples?.includes(state.drillQuote)?state.drillQuote:content(e,state.flashCompany)[0];
    const line=quote?.en || e.example;
    const context=state.flashDir==="context" && (e.cue || (line && e.pattern));
    const reverse=state.flashDir==="zh2en" || (state.flashDir==="context"&&!context);
    const front=context ? (e.cue?esc(e.cue):highlight(line,e,true)) : esc(reverse?e.meaning:e.term);
    const instruction=context?(e.cue?"听对方说，试着用英文回应":"补出空缺的财报表达"):reverse?"回想英文表达":"回想中文释义";
    const answer=context?esc(e.term)+" · "+esc(e.meaning):esc(reverse?e.term:e.meaning);
    const read=state.flashRevealed?e.term:e.cue&&context?e.cue:reverse||context?"":e.term;
    stage.innerHTML=`<div class="drill-card">
        <div class="quote-head"><span>${esc(e.group)} · ${esc(effectiveMastery(e))}</span>
          ${read?action("sound",read,"题目"):""}</div>
        <div id="flashFrontTap">
          <div class="drill-text ${context?"sentence":""}" lang="${reverse?"zh":"en"}">${front}</div>
          <p class="sub">${e.cue&&context?esc(e.cueZh):instruction}</p>
        </div>
        ${state.flashRevealed?`<div class="answer"><h3>${answer}</h3>
           ${line?`<div class="quote"><div class="quote-head">${quote?sourceTag(quote.ticker,line):e.cue?"参考回应":"词库例句"}<div class="tools">${actions(line)}</div></div>${pair(e,line,quote?quote.zh:e.translation)}</div>`:""}
           ${note(e)}</div>
           <div class="grade-actions">${MASTERY_CYCLE.map((m,n)=>`<button class="grade${n}" data-fgrade="${m}">${m}</button>`).join("")}</div>`:
           `<button id="btnFlashReveal" class="solid">显示答案 ${icon("down")}</button>`}
      </div>
      <div class="flash-nav-row"><button class="plain" id="btnFlashPrev" ${i===0?"disabled":""}>${icon("left")} 上一张</button>
      <button class="link" id="btnFlashNext">跳过 ${icon("right")}</button></div>`;
  }
  function moveCard(n){
    state.flashIndex=Math.max(0,Math.min(state.flashDeck.length,state.flashIndex+n));
    state.flashRevealed=false;
    renderFlashcard();
    if(el("flashStage").getBoundingClientRect().y < 0) el("flashStage").scrollIntoView();
  }
  function gradeFlashcard(m){
    const e=state.flashDeck[state.flashIndex];
    if(!e||!state.flashRevealed)return;
    state.grades.set(entryKey(e),m);
    setMastery(e,m,true);
    updateCollectionChrome();
    moveCard(1);
  }
  function openMode(mode, start) {
    state.mode=mode;
    if (mode==="flashcard") {
      state.flashScope=start?"all":"quick";
      state.flashGroup=state.group;
      state.flashCompany=state.company;
      state.flashFrequency=state.frequency;
      state.flashDir=start?(state.collection===show?"zh2en":"context"):(state.collection===talk?"context":"en2zh");
      populateGroupSelects();
      rebuildFlashDeck();
      if (start) {
        state.flashIndex=Math.max(0,state.flashDeck.indexOf(start));
        state.drillQuote=readingQuotes(start)[state.example];
      }
    }
    renderCurrentView();
    window.scrollTo(0,0);
  }
  function setCollection(col) {
    Object.assign(state,{collection:col,scenario:"",flashCompany:"",flashGroup:"",flashFrequency:"",flashDir:"en2zh"});
    el("playbookSearch").value="";
    resetFilters();
    openMode("browse");
  }
  function populateAddGroupOptions(col) {
    const groups = COLLECTION_GROUPS[col];
    el("addGroupSelect").replaceChildren(...groups.map(g=>new Option(g,g)));
    el("addHint").textContent=col===talk?"自建谈判词条及其进度保存在此设备。":"保存后加入同步队列，登录后写入 Notion 词库。";
    el("saveTerm").textContent=col===talk?"保存到本机":"保存并同步";
  }
  function showTerm(e) {
    if(!e)return;
    state.collection=e.collection;
    resetFilters();
    state.selected=entryKey(e);
    openMode("browse");
  }
  function addTerm(event) {
    event.preventDefault();
    const item=Object.fromEntries([...new FormData(event.target)].map(([k,v])=>[k,String(v).trim()]));
    if(!item.term||!item.meaning) return showToast("请填写英文和中文释义");
    if(allEntries().some(e=>entryKey(e)===entryKey(item)))return showToast("这个词集已有相同表达");
    if(item.source&&!safeSource(item.source))return showToast("请使用 http 或 https 来源链接");
    const localOnly=item.collection===talk;
    const added={...item,updated:new Date().toISOString(),localOnly};
    customLocalEntries.unshift(added);
    saveCustomTerms();
    if(!localOnly) window.GaryNotionSync?.create("business-english", {
      id:`${item.collection}:${item.term}`,term:item.term,collection:item.collection,item
    });
    el("addTermDialog").close();
    showTerm(added);
    showToast(localOnly?"已保存到本机":"词条已保存并加入同步队列");
  }

  function bindEvents(){
    el("progressSync").onclick=syncProgress;
    el("btnThemeToggle").onclick=()=>applyTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
    el("about").onclick=methods;
    el("btnAddTerm").onclick=()=>{
      el("addTermForm").reset();
      el("addCollectionSelect").value=state.collection;
      populateAddGroupOptions(state.collection);
      el("addTermDialog").showModal();
    };
    el("addCollectionSelect").onchange=e=>populateAddGroupOptions(e.target.value);
    el("addTermForm").onsubmit=addTerm;
    const panel=el("indexDialog");
    el("openDirectory").onclick=()=>{
      panel.append(el("directory"));panel.showModal();directoryPosition();
    };
    panel.onclose=()=>{el("directorySlot").append(el("directory"));directoryPosition();};
    matchMedia("(min-width: 821px)").addEventListener("change",e=>{if(e.matches)panel.close();});
    function filters(open) {
      document.querySelector(".browse-bar").classList.toggle("expanded",open);
      el("filterToggle").setAttribute("aria-expanded",String(open));
    }
    el("filterToggle").onclick=()=>filters(el("filterToggle").getAttribute("aria-expanded")!=="true");
    el("playbookSearch").oninput=renderPlaybook;
    el("search").oninput=()=>{state.selected="";resetExample();renderBrowse();};
    for(const id of ["company","frequency","masteryFilter","group","sort"]){
      el(id).onchange=e=>{
        state[id]=e.target.value;state.selected="";resetExample();renderBrowse();
      };
    }
    for(const id of ["flashScope","flashGroup","flashCompany","flashFrequency","flashDir"]){
      el(id).onchange=e=>{
        state[id]=e.target.value;
        if(id!=="flashDir")rebuildFlashDeck();
        state.flashRevealed=false;
        renderFlashcard();
      };
    }
    el("reader").onchange=e=>{
      if(e.target.id==="changeMastery")setMastery(current(),e.target.value);
      if(e.target.id==="pickQuote"){
        state.example=Number(e.target.value);
        el("examples").innerHTML=quoteView(current());
      }
    };
    document.addEventListener("click", event=>{
      const target=event.target;
      const veil=target.closest(".masked");
      if(veil) {veil.classList.toggle("revealed");return;}
      if(target.matches("dialog") && (event.clientX<target.getBoundingClientRect().left || event.clientX>target.getBoundingClientRect().right ||
        event.clientY<target.getBoundingClientRect().top || event.clientY>target.getBoundingClientRect().bottom))return target.close();
      const btn=target.closest("button");
      if(!btn) {
        if(target.closest("#flashFrontTap")&&!window.getSelection()?.toString()) {state.flashRevealed=!state.flashRevealed;renderFlashcard();}
        return;
      }
      const d=btn.dataset;
      if("close" in d)return btn.closest("dialog")?.close();
      if(d.speak)return speakEnglish(d.speak);
      if(d.copy)return copyText(d.copy);
      if(d.collection)return setCollection(d.collection);
      if(d.mode)return openMode(d.mode);
      if(d.select)return choose(d.select);
      if(d.link)return showTerm(allEntries().find(x=>entryKey(x)===d.link));
      if(d.step) {
        const next=visible[visible.indexOf(current())+Number(d.step)];
        if(next)choose(entryKey(next));
        return;
      }
      if(d.mask){
        state.mask=d.mask;
        el("directory").dataset.masked=d.mask;
        for(const b of document.querySelectorAll("[data-mask]"))b.setAttribute("aria-pressed",String(b.dataset.mask===d.mask));
        return renderReader(current());
      }
      if(btn.id==="compare"){
        const open=el("comparison").hidden;
        btn.setAttribute("aria-expanded",String(open));
        el("comparison").hidden=!open;
        if(open&&!el("otherQuotes").childElementCount)compareQuotes();
        return;
      }
      if(btn.id==="moreQuotes")return compareQuotes();
      if(d.quote||d.sample){
        const e=current();
        if (d.quote)state.example=(state.example+Number(d.quote)+e.examples.length)%e.examples.length;
        else state.sample=d.sample==="1";
        el("examples").innerHTML=quoteView(e);
        return;
      }
      if("answer" in d){state.answer=true;return renderReader(current());}
      if("method" in d)return methods();
      if("train" in d)return openMode("flashcard",current());
      if("reset" in d||btn.id==="clearFilters"){
        resetFilters();renderBrowse();panel.close();return;
      }
      if(d.scenario){
        state.scenario=d.scenario;el("playbookSearch").value="";return renderPlaybook();
      }
      if(d.fgrade)return gradeFlashcard(d.fgrade);
      if(btn.id==="btnFlashReveal"){state.flashRevealed=true;return renderFlashcard();}
      if(btn.id==="btnFlashPrev")return moveCard(-1);
      if(btn.id==="btnFlashNext")return moveCard(1);
      if(btn.id==="flashSwitchAll"){
        Object.assign(state,{flashScope:"all",flashGroup:"",flashCompany:"",flashFrequency:""});
        populateGroupSelects();rebuildFlashDeck();renderFlashcard();
      }
      if(btn.id==="btnFlashShuffle"||btn.id==="flashRestartBtn"){rebuildFlashDeck(true);renderFlashcard();}
    });
    document.addEventListener("keydown",e=>{
      if(document.querySelector("dialog[open]")||e.altKey||e.metaKey||e.ctrlKey||e.target.closest("input,select,textarea,[contenteditable]"))return;
      const step=e.key==="ArrowLeft"?-1:e.key==="ArrowRight"?1:0;
      if(state.mode==="browse"&&step) {
        const next=visible[visible.indexOf(current())+step];
        if(next)choose(entryKey(next));
        return;
      }
      if(state.mode!=="flashcard")return;
      const card=state.flashDeck[state.flashIndex];
      if(!card)return;
      if(step)moveCard(step);
      if(e.code==="Space"&&e.target.tagName!=="BUTTON") {e.preventDefault();state.flashRevealed=!state.flashRevealed;renderFlashcard();}
      if(e.key.toLowerCase()==="s")speakEnglish(!state.flashRevealed&&state.flashDir==="context"&&card.cue?card.cue:card.term);
      if(["1","2","3"].includes(e.key)&&!e.repeat)gradeFlashcard(MASTERY_CYCLE[+e.key-1]);
    });
  }
  function applyEntriesPayload(data,live=false){
    if(!Array.isArray(data?.entries)||!data.entries.length)return;
    if(!live && liveAuthenticated)return;
    const rows=data.entries.filter(isTerm).map(item=>({
      ...item,term:cleanDollar(item.term),meaning:cleanDollar(item.meaning),usage:cleanDollar(item.usage),
      example:cleanDollar(item.example),mastery:live?item.mastery:"待学"
    }));
    const refreshing=live && liveAuthenticated;
    if(live){
      // Returning from a 10-K must not collapse an open comparison when the
      // catalog and grades are unchanged.
      const snapshot=JSON.stringify(rows);
      if(refreshing && lastSnapshot===snapshot)return;
      lastSnapshot=snapshot;
      liveAuthenticated=true;
      reconcileMastery(rows);
      const keys=new Set(rows.map(entryKey));
      customLocalEntries=customLocalEntries.filter(e=>!keys.has(entryKey(e)));saveCustomTerms();
    }else publicCatalog=rows;
    entries=combine(rows,live);
    populateGroupSelects();
    if(state.mode==="flashcard"){
      if(state.flashDeck.length&&(refreshing||state.flashIndex||state.flashRevealed||state.grades.size||state.drillQuote)){
        const updated=new Map(allEntries().map(e=>[entryKey(e),e]));
        state.flashDeck=state.flashDeck.map(e=>updated.get(entryKey(e))||e);
      }else rebuildFlashDeck();
    }
    renderCurrentView();
  }
  // Deep links select a published lesson, leaving the rest of the list available.
  function selectLinkedLesson() {
    const params=new URLSearchParams(location.search);
    const term=params.get("term")?.trim().toLowerCase();
    const company=onlyTicker(params.get("company")?.toUpperCase());
    const lesson=term && library.find(e=>e.term.toLowerCase()===term ||
      e.forms?.some(form=>form.toLowerCase()===term));
    if(lesson){
      state.collection=lesson.collection;
      state.selected=entryKey(lesson);
    }
    if(company && (!lesson || companyMatches(lesson,company)))state.company=company;
  }
  entries=combine(seed,false);
  if(sync && !sync.isSignedIn()) {
    reconcileMastery(extensions,true);
    pendingGrades=gradeQueue();
  }
  selectLinkedLesson();
  initTheme();
  populateGroupSelects();
  bindEvents();
  renderCurrentView();
  fetch("./notion-entries.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>applyEntriesPayload(data)).catch(()=>{ /* local catalog remains available */ });
  window.GaryNav?.connect(task=>{
    if(!task.key||!allEntries().some(e=>entryKey(e)===task.key))return;
    Object.assign(state,{collection:task.collection,mode:"flashcard",flashGroup:task.group||"",flashCompany:task.company||"",
      flashFrequency:task.frequency||"",flashDir:task.dir||"en2zh"});
    if([...el("flashScope").options].some(o=>o.value===task.scope))state.flashScope=task.scope;
    populateGroupSelects();rebuildFlashDeck();
    state.flashIndex=Math.max(0,state.flashDeck.findIndex(e=>entryKey(e)===task.key));
    renderCurrentView();
  });
  window.GaryNotionSync?.register("business-english",{
    refreshOnResume:true,
    onScopeChange(){
      customLocalEntries=readCustomTerms();localMastery=readLocalMastery();
      lastSnapshot="";
      pendingGrades=gradeQueue();
      liveAuthenticated=false;entries=combine(publicCatalog,false);
      populateGroupSelects();
      if(state.mode==="flashcard")rebuildFlashDeck();
      renderCurrentView();
    },
    onSynced:acknowledgeGrade,
    onQueueChange(queue){
      lastSnapshot="";
      const previous=pendingGrades;
      pendingGrades=gradeQueue(queue);
      if([...previous.keys()].some(key=>!pendingGrades.has(key)))renderCurrentView();
      else updateSyncStatus();
    },
    onDiscard(op){
      delete localMastery[entryKey(op)];
      saveLocalMastery();
    },
    onLiveState:payload=>applyEntriesPayload(payload,true),
    onAuthChange:updateCollectionChrome
  });
})();
