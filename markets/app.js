"use strict";

const groups = {
  featured: [
    ["NASDAQ:NVDA", "英伟达", "AI 加速器"],
    ["NASDAQ:MSFT", "微软", "云与企业 AI"],
    ["NASDAQ:AAPL", "苹果", "终端生态"],
    ["NASDAQ:AMZN", "亚马逊", "AWS 云服务"],
    ["NASDAQ:GOOGL", "Alphabet", "搜索与云"],
    ["NASDAQ:META", "Meta", "社交与广告"],
    ["NASDAQ:TSLA", "特斯拉", "自动驾驶"],
    ["NASDAQ:ANT", "Anthropic", "AI 大模型"],
    ["NASDAQ:PLTR", "Palantir", "企业数据与 AI"],
  ],
  infra: [
    ["NASDAQ:AVGO", "博通", "定制芯片与网络"],
    ["NASDAQ:AMD", "AMD", "AI 加速器"],
    ["NYSE:TSM", "台积电 ADR", "先进制程"],
    ["NASDAQ:ASML", "阿斯麦", "光刻设备"],
    ["NASDAQ:MU", "美光", "内存与 HBM"],
    ["NYSE:ANET", "Arista", "数据中心网络"],
    ["NYSE:VRT", "Vertiv", "供电与散热"],
  ],
  bench: [
    ["NASDAQ:QQQ", "纳斯达克 100 ETF", "科技股基准"],
    ["AMEX:SPY", "标普 500 ETF", "美股大盘"],
    ["NASDAQ:SMH", "半导体 ETF", "芯片板块"],
  ],
};

const symbols = new Map(Object.values(groups).flat().map(([symbol, name, role]) => [
  symbol, { symbol, ticker: symbol.split(":")[1], name, role },
]));
const bitcoinSymbol = "COINBASE:BTCUSD";
const chart = document.querySelector("#chart");
const stockQuote = document.querySelector("#stock-quote");
const focusName = document.querySelector("#focus-name");
const watch = document.querySelector("#watchlist");
const cards = document.querySelector("#cards");
const requestTime = document.querySelector("#request-time");
const groupButtons = document.querySelectorAll("[data-group]");
const newsList = document.querySelector("#news-list");
const newsGroupLabel = document.querySelector("#news-group-label");
const newsUpdated = document.querySelector("#news-updated");
const newsScopeButtons = document.querySelectorAll("[data-news-scope]");
const newsSymbolBtn = document.querySelector("#news-symbol-btn");
const marketTabs = [...document.querySelectorAll('[role="tab"]')];
const yieldButtons = document.querySelectorAll("[data-yield]");
const yieldChart = document.querySelector("#yield-chart");
const bitcoinChart = document.querySelector("#bitcoin-chart");
const cardWidgets = new Map();
const mountedCards = new Set();
const groupLabels = { featured: "重点关注", infra: "AI 基建", bench: "市场基准" };
const NEWS_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_SYMBOL_NEWS = 5;
const MAX_GROUP_NEWS = 6;
let activeGroup = "featured";
let activeSymbol = groups.featured[0][0];
let activeNewsScope = "symbol";
let newsData = null;
let newsRequest = null;
let activeYield = "10";
let activeTab = marketTabs[0];

const hourFormat = (timeZone, seconds = false) => new Intl.DateTimeFormat("en-GB", {
  timeZone, hourCycle: "h23", hour: "2-digit", minute: "2-digit",
  ...(seconds ? { second: "2-digit" } : {}),
});
const newYorkTime = hourFormat("America/New_York");
const newYorkParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const singaporeTime = hourFormat("Asia/Singapore");
const singaporeRequestTime = hourFormat("Asia/Singapore", true);

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  if (content) node.textContent = content;
  return node;
}

function sourceUrl(symbol) {
  return "https://www.tradingview.com/symbols/" + symbol.replace(":", "-") + "/";
}

function sourceLink(symbol, label) {
  const link = element("a", "", label);
  link.href = sourceUrl(symbol);
  link.target = "_blank";
  link.rel = "noopener nofollow";
  return link;
}

function mountWidget(host, symbol, { mini = false, quote = "", interval = "1", timezone = "America/New_York" } = {}) {
  const ticker = symbol.split(":")[1];
  host.setAttribute("aria-label", ticker + (quote ? " 报价" : " 行情走势图"));
  const widget = element("div", "tradingview-widget-container");
  const surface = element("div", "tradingview-widget-container__widget");
  const credit = element("div", "tradingview-widget-copyright");
  credit.append(sourceLink(symbol, ticker + " · TradingView"));
  const pending = element("div", "widget-message", "正在载入行情…");
  const script = document.createElement("script");
  const type = quote || "advanced-chart";
  script.async = true;
  script.src = "https://s3.tradingview.com/external-embedding/embed-widget-" + type + ".js";
  const options = quote ? {
    symbol,
    width: "100%",
    locale: quote === "symbol-info" ? "en" : "zh_CN",
    colorTheme: "dark",
    isTransparent: false,
  } : {
    symbol,
    interval,
    range: "1D",
    timezone,
    theme: "dark",
    style: "3",
    locale: "zh_CN",
    backgroundColor: "#171822",
    gridColor: "rgba(164, 165, 185, 0.12)",
    autosize: true,
    allow_symbol_change: false,
    hide_side_toolbar: true,
    hide_top_toolbar: true,
    hide_legend: true,
    hide_volume: true,
    save_image: false,
    withdateranges: !mini,
    extended_hours: false,
    ...(mini ? { hide_bottom_toolbar: true } : {}),
  };
  script.textContent = JSON.stringify(options);

  function showFallback() {
    if (!host.contains(pending)) return;
    pending.replaceChildren(
      element("span", "", "暂时无法载入行情"),
      sourceLink(symbol, "查看 " + ticker + " 原始行情"),
    );
  }

  const timeout = window.setTimeout(showFallback, 12000);
  script.addEventListener("error", () => {
    window.clearTimeout(timeout);
    showFallback();
  }, { once: true });
  widget.addEventListener("load", (event) => {
    if (event.target instanceof HTMLIFrameElement) {
      window.clearTimeout(timeout);
      pending.remove();
    }
  }, true);

  widget.append(surface, credit);
  host.replaceChildren(widget, pending);
  if (quote || symbol === bitcoinSymbol) {
    widget.append(script);
    return;
  }

  surface.id = "stock-chart-" + (mini ? ticker.toLowerCase() : "focus");
  try {
    new window.TradingView.widget({
      ...options,
      container_id: surface.id,
      overrides: {
        "mainSeriesProperties.priceAxisProperties.percentage": mini,
        "mainSeriesProperties.prePostMarket.visible": false,
        "mainSeriesProperties.prePostMarket.preMarketColor": "rgba(0, 0, 0, 0)",
        "mainSeriesProperties.prePostMarket.postMarketColor": "rgba(0, 0, 0, 0)",
        "mainSeriesProperties.prePostMarket.overnightMarketColor": "rgba(0, 0, 0, 0)",
        "scalesProperties.showPrePostMarketPriceLabel": false,
      },
    });
  } catch {
    window.clearTimeout(timeout);
    showFallback();
  }
}

function renderChart() {
  const item = symbols.get(activeSymbol);
  document.querySelector("#focus-ticker").textContent = item.ticker;
  focusName.textContent = item.name;
  document.querySelector("#focus-role").textContent = item.role;
  document.querySelector("#quote-link").href = "https://finance.yahoo.com/quote/" + item.ticker + "/";
  if (newsSymbolBtn) newsSymbolBtn.textContent = "当前公司 · " + item.ticker;
  mountWidget(stockQuote, item.symbol, { quote: "symbol-info" });
  mountWidget(chart, item.symbol);
  renderNews();
}

function syncSelection() {
  document.querySelectorAll("[data-symbol]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.symbol === activeSymbol));
  });
}

function selectSymbol(symbol) {
  if (symbol === activeSymbol) return;
  activeSymbol = symbol;
  rememberMarket();
  syncSelection();
  renderChart();
}

function renderWatch() {
  for (const button of groupButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.group === activeGroup));
  }
  watch.replaceChildren(...groups[activeGroup].map(([symbol]) => {
    const { ticker, name, role } = symbols.get(symbol);
    const row = element("button", "watch-row");
    row.type = "button";
    row.dataset.symbol = symbol;
    row.setAttribute("aria-label", ticker + " " + name);
    row.append(element("span", "ticker", ticker), element("span", "watch-name", name), element("span", "watch-role", role));
    row.addEventListener("click", () => selectSymbol(symbol));
    return row;
  }));
  syncSelection();
}

function mountCard(symbol) {
  const { chart, quote } = cardWidgets.get(symbol);
  mountWidget(quote, symbol, { quote: "single-quote" });
  mountWidget(chart, symbol, { mini: true });
  mountedCards.add(symbol);
}

const cardObserver = "IntersectionObserver" in window
  ? new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      mountCard(entry.target.dataset.cardSymbol);
      observer.unobserve(entry.target);
    }
  }, { rootMargin: "220px" })
  : null;

function renderCards() {
  for (const [symbol, name] of groups.featured) {
    const card = element("article", "card");
    const button = element("button", "card-select");
    button.type = "button";
    button.dataset.symbol = symbol;
    button.append(element("span", "ticker", symbols.get(symbol).ticker), element("span", "", name));
    button.addEventListener("click", () => {
      if (activeGroup !== "featured") {
        activeGroup = "featured";
        renderWatch();
      }
      selectSymbol(symbol);
      focusName.scrollIntoView({ block: "start" });
    });
    const quote = element("div", "card-quote");
    const host = element("div", "card-chart");
    host.dataset.cardSymbol = symbol;
    card.append(button, quote, host);
    cards.append(card);
    cardWidgets.set(symbol, { chart: host, quote });
    if (cardObserver) cardObserver.observe(host);
    else mountCard(symbol);
  }
}

// NYSE cash equities. https://ir.theice.com/press/news-details/2025/NYSE-Group-Announces-2026-2027-and-2028-Holiday-and-Early-Closings-Calendar/
const nyseHolidays = {
  2026: "0101 0119 0216 0403 0525 0619 0703 0907 1126 1225",
  2027: "0101 0118 0215 0326 0531 0618 0705 0906 1125 1224",
  2028: "0117 0221 0414 0529 0619 0704 0904 1123 1225",
};
const earlyCloses = new Set(["20261127","20261224","20271126","20280703","20281124"]);

function updateMarketSession(now) {
  const dot = document.querySelector("#pulse-session-dot");
  const value = document.querySelector("#pulse-session-value");
  const sub = document.querySelector("#pulse-session-sub");
  if (!dot || !value || !sub) return;

  const parts = Object.fromEntries(newYorkParts.formatToParts(now).map((p) => [p.type, p.value]));
  const weekday = parts.weekday;
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const etClock = parts.hour + ":" + parts.minute + " ET";

  let label = "美股休市";
  let state = "closed";
  const day = parts.month + parts.day;
  const holiday = nyseHolidays[parts.year]?.split(" ").includes(day);
  const early = earlyCloses.has(parts.year + day);
  const close = early ? 780 : 960;
  if (holiday) label = "假日休市";
  else if (weekday !== "Sat" && weekday !== "Sun") {
    if (minutes >= 240 && minutes < 570) {
      label = "盘前时段";
      state = "pre";
    } else if (minutes >= 570 && minutes < close) {
      label = "正式交易";
      state = "regular";
    } else if (minutes >= close && minutes < (early ? 1020 : 1200)) {
      label = "盘后时段";
      state = "post";
    }
  }
  dot.dataset.state = state;
  value.textContent = label;
  sub.textContent = etClock + (early ? " · 13:00 提前收盘" : !nyseHolidays[parts.year] ? " · 按常规时段推算" : "");
}

function updateClocks() {
  const now = new Date();
  const clocks = [["#new-york", newYorkTime], ["#singapore", singaporeTime]];
  for (const [selector, format] of clocks) {
    const time = document.querySelector(selector);
    time.textContent = format.format(now);
    time.dateTime = now.toISOString();
  }
  updateMarketSession(now);
}

for (const button of groupButtons) {
  button.addEventListener("click", () => {
    const group = button.dataset.group;
    if (group === activeGroup) return;
    activeGroup = group;
    rememberMarket();
    renderWatch();
    selectSymbol(groups[group][0][0]);
  });
}

function refreshStocks(force = false) {
  renderChart();
  for (const symbol of mountedCards) mountCard(symbol);
  loadNews(force);
}

function formatRelativeTime(iso) {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 60) return (diffMin || 1) + " 分钟前";
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return diffHr + " 小时前";
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay <= 7) return diffDay + " 天前";
  return sgtDate.format(new Date(ts));
}

const CATALYST_FALLBACK = [
  ["财报/指引", "earnings", /\b(earnings|earn\b|10-q|10-k|q[1-4]\b|quarter(?:ly)?|revenue|eps\b|guidance|forecast|outlook|profits?|margins?|beat|miss|results)\b/i],
  ["监管/政策", "policy", /\b(china|tariff|probe|antitrust|congress|senate|export|ban\b|moratorium|sec\b|doj\b|lawsuit|regulation|safety concern|sanction|scandal)\b/i],
  ["资本开支", "capex", /\b(capex|capital expenditure|hyperscaler|spending|data center|billion|financing|funding|buildout|infrastructure)\b/i],
  ["芯片/交付", "product", /\b(blackwell|rubin|gpu\b|chip|hbm\b|foundry|fab\b|wafer|euv\b|supply chain|shipment|delivery|launch|claude|robotaxi|memory)\b/i],
  ["宏观/利率", "macro", /\b(fed\b|federal reserve|rate hike|rate cut|inflation|cpi\b|pce\b|treasury|yield|bond|recession|oil\b|nasdaq-?100|reshuffle)\b/i],
  ["评级/资金", "rating", /\b(upgrade|downgrade|price target|citi\b|morgan stanley|goldman|jpmorgan|berkshire|buffett|buyback|split\b|etf\b|analyst)\b/i],
];

function resolveCatalyst(entry) {
  if (entry.category && entry.categoryTone) {
    return { label: entry.category, tone: entry.categoryTone };
  }
  for (const [label, tone, pattern] of CATALYST_FALLBACK) {
    if (pattern.test(entry.title || "")) return { label, tone };
  }
  return { label: "市场动态", tone: "general" };
}

function isFreshNews(entry, now) {
  const ts = Date.parse(entry?.publishedAt || "");
  return Number.isFinite(ts) && now - ts <= NEWS_TTL_MS && ts <= now + 10 * 60 * 1000;
}

function getFreshGroupNews(groupKey, now) {
  const tickers = (groups[groupKey] || []).map(([sym]) => sym.split(":")[1]);
  const pool = [];
  for (const ticker of tickers) {
    const list = newsData?.bySymbol?.[ticker] || [];
    for (const entry of list) {
      if (isFreshNews(entry, now)) pool.push(entry);
    }
  }
  pool.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  const seen = new Set();
  const tagCounts = new Map();
  const out = [];
  for (const entry of pool) {
    if (out.length >= MAX_GROUP_NEWS) break;
    const key = entry.url || entry.title;
    if (seen.has(key)) continue;
    const count = tagCounts.get(entry.tag) || 0;
    if (count >= 2 && pool.length > MAX_GROUP_NEWS) continue;
    seen.add(key);
    tagCounts.set(entry.tag, count + 1);
    out.push(entry);
  }
  return out;
}

function renderNews() {
  if (!newsList || !newsGroupLabel || !newsUpdated) return;
  const item = symbols.get(activeSymbol);
  const now = Date.now();
  newsGroupLabel.textContent = activeNewsScope === "symbol"
    ? item.ticker + " · 近 24 小时"
    : (groupLabels[activeGroup] || "关注板块") + " · 近 24 小时汇总";

  if (!newsData) {
    newsList.replaceChildren(element("div", "news-empty", "正在读取最新动态…"));
    return;
  }

  if (newsData.updatedAt) {
    const dt = new Date(newsData.updatedAt);
    newsUpdated.textContent = "更新于 " + sgtDate.format(dt) + " " + singaporeTime.format(dt) + " SGT · 定时更新，可能延迟 · 满 24h 清除";
  } else {
    newsUpdated.textContent = "定时更新，可能延迟 · 满 24h 清除";
  }

  const visible = activeNewsScope === "symbol"
    ? (newsData.bySymbol?.[item.ticker] || []).filter((entry) => isFreshNews(entry, now)).slice(0, MAX_SYMBOL_NEWS)
    : getFreshGroupNews(activeGroup, now);

  if (!visible.length) {
    const empty = element("div", "news-empty");
    const msg = activeNewsScope === "symbol"
      ? item.ticker + "（" + item.name + "）近 24 小时暂无新增动态，可切至「分组汇总」或直接查看外部资讯。"
      : "当前分组近 24 小时暂无新增动态（周末或休市期间较常见），工作流将在下个时段自动刷新。";
    const fallbackLink = element("a", "", "查看 " + item.ticker + " Yahoo 新闻");
    fallbackLink.href = "https://finance.yahoo.com/quote/" + item.ticker + "/news/";
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noopener";
    empty.append(element("span", "", msg), fallbackLink);
    newsList.replaceChildren(empty);
    return;
  }

  newsList.replaceChildren(...visible.map((entry) => {
    const link = element("a", "news-item");
    link.href = entry.url;
    link.target = "_blank";
    link.rel = "noopener nofollow";

    const top = element("div", "news-item-top");
    const badges = element("div", "news-badges");
    const tag = element("span", "ticker news-tag", entry.tag || item.ticker);
    const catalystInfo = resolveCatalyst(entry);
    const catalyst = element("span", "news-catalyst", catalystInfo.label);
    catalyst.dataset.tone = catalystInfo.tone;
    badges.append(tag, catalyst);
    const rel = formatRelativeTime(entry.publishedAt);
    const meta = element("span", "news-meta", [entry.source, rel].filter(Boolean).join(" · "));
    top.append(badges, meta);

    if (entry.titleZh && entry.titleZh !== entry.title) {
      link.append(
        top,
        element("span", "news-headline", entry.titleZh),
        element("span", "news-headline-en", entry.title),
      );
    } else {
      link.append(top, element("span", "news-headline", entry.title));
    }
    return link;
  }));
}

async function loadNews(force = false) {
  if (!newsList) return;
  if (!newsRequest || force) {
    const url = force ? "./market-news.json?t=" + Date.now() : "./market-news.json";
    const req = fetchJson(url, 8000);
    newsRequest = req;
    try {
      const data = await req;
      if (newsRequest === req) {
        newsData = data;
        renderNews();
      }
    } catch {
      if (newsRequest === req) {
        newsRequest = null;
        if (!newsData) {
          newsData = { updatedAt: "", bySymbol: {} };
          newsUpdated.textContent = "等待数据同步";
        }
        renderNews();
      }
    }
  } else {
    renderNews();
  }
}

for (const button of newsScopeButtons) {
  button.addEventListener("click", () => {
    const scope = button.dataset.newsScope;
    if (scope === activeNewsScope) return;
    activeNewsScope = scope;
    for (const choice of newsScopeButtons) {
      choice.setAttribute("aria-pressed", String(choice === button));
    }
    renderNews();
  });
}

const treasuryTerms = ["2", "5", "10", "30"];
const savedYields = {
  rows: JSON.parse(document.querySelector("#treasury-snapshot").textContent),
  source: "美国财政部",
};
let yieldData;
let yieldRequest;

async function fetchJson(url, timeout) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error("Market data unavailable");
    return await response.json();
  } finally {
    window.clearTimeout(timer);
  }
}

function loadYields(refresh) {
  if (!yieldRequest || refresh) {
    const request = fetchJson("./treasury-yields.json", 11000);
    yieldRequest = request;
    request.then((data) => {
      if (yieldRequest === request) yieldData = data;
    }, () => {
      if (yieldRequest === request) yieldRequest = undefined;
    });
  }
  return yieldRequest;
}

function formatBps(bps) {
  if (!Number.isFinite(bps)) return "—";
  if (bps === 0) return "0 bps";
  return (bps > 0 ? "+" : "") + bps + " bps";
}

function renderYieldKpis(data) {
  for (const [index, term] of treasuryTerms.entries()) {
    const col = index + 1;
    const valid = data.rows.filter((row) => Number.isFinite(row[col]));
    const valueNode = document.querySelector(`[data-kpi-value="${term}"]`);
    const deltaNode = document.querySelector(`[data-kpi-delta="${term}"]`);
    if (!valueNode || !deltaNode) continue;
    if (!valid.length) {
      valueNode.textContent = "—";
      deltaNode.textContent = "暂无数据";
      delete deltaNode.dataset.direction;
      continue;
    }

    const latest = valid.at(-1)[col];
    const previous = valid.length >= 2 ? valid.at(-2)[col] : undefined;
    valueNode.textContent = latest.toFixed(2) + "%";
    valueNode.title = "观测日 " + valid.at(-1)[0];
    if (Number.isFinite(previous)) {
      const diffBps = Math.round((latest - previous) * 100);
      deltaNode.textContent = valid.at(-1)[0].slice(5) + " · " + formatBps(diffBps);
      deltaNode.dataset.direction = diffBps > 0 ? "up" : diffBps < 0 ? "down" : "flat";
    } else {
      deltaNode.textContent = valid.at(-1)[0].slice(5) + " · —";
      delete deltaNode.dataset.direction;
    }
  }

  const spreadRows = data.rows.filter((row) => Number.isFinite(row[1]) && Number.isFinite(row[3]));
  const spreadValue = document.querySelector("#spread-value");
  const spreadDelta = document.querySelector("#spread-delta");
  const spreadRegime = document.querySelector("#spread-regime");
  if (!spreadValue || !spreadDelta || !spreadRegime) return;
  if (!spreadRows.length) {
    for (const node of [spreadValue, spreadDelta, spreadRegime]) {
      node.textContent = "—";
      delete node.dataset.direction;
      delete node.dataset.regime;
    }
    updateMacroPulseYields(data);
    return;
  }

  const latestRow = spreadRows.at(-1);
  const spreadBps = Math.round((latestRow[3] - latestRow[1]) * 100);
  spreadValue.textContent = formatBps(spreadBps);
  spreadValue.dataset.direction = spreadBps > 0 ? "up" : spreadBps < 0 ? "down" : "flat";
  spreadRegime.textContent = spreadBps < 0 ? "曲线倒挂" : "曲线正常";
  spreadRegime.dataset.regime = spreadBps < 0 ? "inverted" : "normal";

  if (spreadRows.length >= 2) {
    const prevRow = spreadRows.at(-2);
    const prevSpreadBps = Math.round((prevRow[3] - prevRow[1]) * 100);
    const changeBps = spreadBps - prevSpreadBps;
    spreadDelta.textContent = latestRow[0].slice(5) + " · " + formatBps(changeBps);
    spreadDelta.dataset.direction = changeBps > 0 ? "up" : changeBps < 0 ? "down" : "flat";
  } else {
    spreadDelta.textContent = "较前日 —";
    delete spreadDelta.dataset.direction;
  }

  updateMacroPulseYields(data);
}

function updateMacroPulseYields(data) {
  for (const id of ["pulse-10y-value","pulse-10y-date","pulse-10y-delta","pulse-spread-value","pulse-spread-delta","pulse-spread-regime"]) {
    const target = document.getElementById(id);
    if (target) {
      target.textContent = "—";
      delete target.dataset.direction;
      delete target.dataset.regime;
    }
  }
  const valid10 = (data?.rows || []).filter((row) => Number.isFinite(row[3]));
  const p10Val = document.querySelector("#pulse-10y-value");
  const p10Delta = document.querySelector("#pulse-10y-delta");
  const p10Date = document.querySelector("#pulse-10y-date");
  if (valid10.length && p10Val && p10Delta && p10Date) {
    const latest10 = valid10.at(-1);
    p10Val.textContent = latest10[3].toFixed(2) + "%";
    p10Date.textContent = latest10[0].slice(5) + (Date.now() - Date.parse(latest10[0]) > 7*86400000 ? " · 历史" : "");
    if (valid10.length >= 2) {
      const diff = Math.round((latest10[3] - valid10.at(-2)[3]) * 100);
      p10Delta.textContent = formatBps(diff);
      p10Delta.dataset.direction = diff > 0 ? "up" : diff < 0 ? "down" : "flat";
    }
  }

  const spreadRows = (data?.rows || []).filter((row) => Number.isFinite(row[1]) && Number.isFinite(row[3]));
  const pSpVal = document.querySelector("#pulse-spread-value");
  const pSpDelta = document.querySelector("#pulse-spread-delta");
  const pSpRegime = document.querySelector("#pulse-spread-regime");
  if (spreadRows.length && pSpVal && pSpDelta && pSpRegime) {
    const cur = Math.round((spreadRows.at(-1)[3] - spreadRows.at(-1)[1]) * 100);
    pSpVal.textContent = formatBps(cur);
    pSpVal.dataset.direction = cur > 0 ? "up" : cur < 0 ? "down" : "flat";
    pSpRegime.textContent = cur < 0 ? "曲线倒挂" : "曲线正常";
    pSpRegime.dataset.regime = cur < 0 ? "inverted" : "normal";
    if (spreadRows.length >= 2) {
      const prv = Math.round((spreadRows.at(-2)[3] - spreadRows.at(-2)[1]) * 100);
      const chg = cur - prv;
      pSpDelta.textContent = spreadRows.at(-1)[0].slice(5) + " · " + formatBps(chg);
      pSpDelta.dataset.direction = chg > 0 ? "up" : chg < 0 ? "down" : "flat";
    }
  }
}

function drawYieldChart(points) {
  const chartLabel = activeYield + " 年期美债收益率，单位为百分比";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 600 265");
  svg.setAttribute("class", "yield-plot");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", chartLabel);

  function draw(tag, attributes, text, parent = svg) {
    const node = document.createElementNS(svg.namespaceURI, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  const defs = draw("defs", {});
  const gradient = draw("linearGradient", { id: "yield-gradient", x1: "0", y1: "0", x2: "0", y2: "1" }, undefined, defs);
  draw("stop", { offset: "0%", "stop-color": "#c3b2fd", "stop-opacity": "0.18" }, undefined, gradient);
  draw("stop", { offset: "100%", "stop-color": "#c3b2fd", "stop-opacity": "0" }, undefined, gradient);

  const rates = points.map(([, rate]) => rate);
  const low = Math.min(...rates);
  const high = Math.max(...rates);
  const step = Math.max(0.1, Math.ceil((high - low) / 0.4) / 10);
  const minimum = Math.floor(low / step) * step;
  const maximum = Math.max(minimum + step, Math.ceil(high / step) * step);
  const start = Date.parse(points[0][0]);
  const end = Date.parse(points.at(-1)[0]);
  const x = (timestamp) => 52 + 526 * (timestamp - start) / Math.max(1, end - start);
  const y = (rate) => 226 - 204 * (rate - minimum) / (maximum - minimum);

  for (let value = minimum; value <= maximum + step / 2; value += step) {
    const position = y(value);
    draw("line", { x1: 52, x2: 578, y1: position, y2: position, class: "yield-grid" });
    draw("text", { x: 45, y: position + 4, "text-anchor": "end" }, value.toFixed(1) + "%");
  }

  const dates = [points[0][0], points[Math.floor(points.length / 2)][0], points.at(-1)[0]];
  for (const [index, date] of [...new Set(dates)].entries()) {
    draw("text", { x: x(Date.parse(date)), y: 251, "text-anchor": ["start", "middle", "end"][index] }, date);
  }

  const coords = points.map(([date, rate]) => [x(Date.parse(date)), y(rate)]);
  const linePoints = coords.map(([px, py]) => px + "," + py).join(" ");
  const areaPath = "M" + coords[0][0] + ",226 L" + coords.map(([px, py]) => px + "," + py).join(" L") +
    " L" + coords.at(-1)[0] + ",226 Z";
  draw("path", { d: areaPath, class: "yield-area" });
  draw("polyline", { points: linePoints, class: "yield-line" });

  const [lastX, lastY] = coords.at(-1);
  draw("circle", { cx: lastX, cy: lastY, r: 7, class: "yield-end-halo" });
  draw("circle", { cx: lastX, cy: lastY, r: 3.2, class: "yield-end" });
  return svg;
}

function showYields(term, data, status) {
  renderYieldKpis(data);
  const column = treasuryTerms.indexOf(term) + 1;
  const points = data.rows.filter((row) => Number.isFinite(row[column]))
    .map((row) => [row[0], row[column]]);
  if (points.length < 2) { yieldChart.textContent = "该期限暂无足够数据"; return; }

  const [date, rate] = points.at(-1);
  const summary = element("div", "yield-summary");
  summary.append(element("strong", "", rate.toFixed(2) + "%"),
    element("span", "", "观测日 " + date + " · " + data.source + status));
  yieldChart.replaceChildren(summary, drawYieldChart(points));
}

let yieldView = 0;

async function renderYield(refresh = false) {
  const view = ++yieldView;
  const term = activeYield;
  const series = "DGS" + term;
  document.querySelector("#yield-ticker").textContent = series;
  document.querySelector("#yield-name").textContent = term + " 年期美债收益率";
  document.querySelector("#yield-source").href = "https://fred.stlouisfed.org/series/" + series;
  showYields(term, yieldData || savedYields, " · 正在检查更新");

  try {
    const data = await loadYields(refresh);
    if (view !== yieldView) return;
    if (data.rows.at(-1)?.[0] >= savedYields.rows.at(-1)[0]) {
      showYields(term, data, data.partial ? " · 部分历史数据暂不可用" : "");
      return;
    }
    yieldData = undefined;
  } catch {
    if (view !== yieldView) return;
  }
  const backup = yieldData || savedYields;
  showYields(term, backup, " · 数据源暂不可用，显示备份");
}

const btcUsd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const btcUsdCompact = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const sgtDate = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Singapore", month: "numeric", day: "numeric",
});
let bitcoinView = 0;

let lastQuoteRequest = 0;
async function updateBitcoinChange() {
  lastQuoteRequest = Date.now();
  const view = ++bitcoinView;
  const value = document.querySelector("#bitcoin-change");
  const detail = document.querySelector("#bitcoin-comparison");
  const pulseVal = document.querySelector("#pulse-btc-value");
  const pulsePrice = document.querySelector("#pulse-btc-price");
  const pulseSub = document.querySelector("#pulse-btc-sub");
  value.textContent = "—";
  value.removeAttribute("data-direction");
  detail.textContent = "正在读取 Coinbase 报价…";
  if (pulseVal && pulseSub && pulsePrice) {
    pulseVal.textContent = pulsePrice.textContent = "—";
    delete pulseVal.dataset.direction;
    pulseSub.textContent = "读取中…";
  }

  const dayLength = 24 * 60 * 60 * 1000;
  const sgtOffset = 8 * 60 * 60 * 1000;
  const midnight = Math.floor((Date.now() + sgtOffset) / dayLength) * dayLength - sgtOffset;
  const start = midnight - 10 * 60 * 1000;
  const baseUrl = "https://api.exchange.coinbase.com/products/BTC-USD/";
  const query = new URLSearchParams({
    start: new Date(start).toISOString(),
    end: new Date(midnight).toISOString(),
    granularity: "60",
  });

  try {
    const [quote, candles] = await Promise.all([
      fetchJson(baseUrl + "ticker", 8000),
      fetchJson(baseUrl + "candles?" + query, 8000),
    ]);
    if (view !== bitcoinView) return;

    const current = Number(quote.price);
    const tradeTime = new Date(quote.time);
    // A candle stamped at midnight belongs to today, even when the API includes the end boundary.
    const lastBeforeMidnight = candles.filter(([timestamp, , , , close]) =>
      timestamp * 1000 >= start && timestamp * 1000 < midnight && close > 0)
      .sort(([first], [second]) => second - first)[0];
    const yesterday = lastBeforeMidnight?.[4];
    if (!(current > 0 && yesterday > 0 && tradeTime.getTime() >= midnight &&
      tradeTime.getTime() < midnight + dayLength && Date.now() - tradeTime.getTime() < 10 * 60 * 1000 &&
      Date.now() < midnight + dayLength)) throw new Error("Quote or comparison unavailable");

    const change = (current - yesterday) / yesterday * 100;
    const changeText = (change > 0 ? "+" : "") + change.toFixed(2) + "%";
    const direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
    value.textContent = changeText;
    value.dataset.direction = direction;
    detail.textContent = "最新 " + btcUsd.format(current) + " · " + sgtDate.format(tradeTime) + " " +
      singaporeRequestTime.format(tradeTime) + " · 昨收 " + btcUsd.format(yesterday);
    if (pulseVal && pulsePrice && pulseSub) {
      pulseVal.textContent = changeText;
      pulseVal.dataset.direction = direction;
      pulsePrice.textContent = btcUsdCompact.format(current);
      pulseSub.textContent = singaporeTime.format(tradeTime) + " SGT";
    }
  } catch {
    if (view === bitcoinView) {
      detail.textContent = "暂时无法核算，请点击右上角刷新行情。";
      if (pulseSub && pulseVal) {
        pulseSub.textContent = "暂不可用";
      }
    }
  }
}

function renderBitcoin() {
  mountWidget(bitcoinChart, bitcoinSymbol, { interval: "5", timezone: "Asia/Singapore" });
  updateBitcoinChange();
}

for (const button of yieldButtons) {
  button.addEventListener("click", () => {
    if (button.dataset.yield === activeYield) return;
    activeYield = button.dataset.yield;
    rememberMarket();
    for (const choice of yieldButtons) {
      choice.setAttribute("aria-pressed", String(choice === button));
    }
    renderYield();
  });
}

const markets = {
  "stocks-tab": { panel: document.querySelector("#stocks-panel"), chart, refresh: refreshStocks, status: requestTime },
  "treasuries-tab": { panel: document.querySelector("#treasuries-panel"), chart: yieldChart, refresh: renderYield, status: document.querySelector("#yield-request-time") },
  "bitcoin-tab": { panel: document.querySelector("#bitcoin-panel"), chart: bitcoinChart, refresh: renderBitcoin, status: document.querySelector("#bitcoin-request-time") },
};

function selectMarket(tab) {
  if (tab === activeTab) return;
  activeTab.setAttribute("aria-selected", "false");
  activeTab.tabIndex = -1;
  markets[activeTab.id].panel.hidden = true;
  activeTab = tab;
  rememberMarket();
  tab.setAttribute("aria-selected", "true");
  tab.tabIndex = 0;
  const market = markets[tab.id];
  market.panel.hidden = false;
  if (!market.chart.hasChildNodes()) market.refresh();
  else if (tab.id === "bitcoin-tab") updateBitcoinChange();
}

for (const [index, tab] of marketTabs.entries()) {
  tab.addEventListener("click", () => selectMarket(tab));
  tab.addEventListener("keydown", (event) => {
    const destinations = {
      ArrowLeft: (index + marketTabs.length - 1) % marketTabs.length,
      ArrowRight: (index + 1) % marketTabs.length,
      Home: 0,
      End: marketTabs.length - 1,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = marketTabs[destinations[event.key]];
    selectMarket(next);
    next.focus();
  });
}

for (const jumpBtn of document.querySelectorAll("[data-jump-tab]")) {
  jumpBtn.addEventListener("click", () => {
    const targetTab = document.getElementById(jumpBtn.dataset.jumpTab);
    if (targetTab) selectMarket(targetTab);
  });
}

function hydrateMacroPulse() {
  updateMacroPulseYields(savedYields);
  loadYields(false).then((data) => {
    if (data?.rows?.length && data.rows.at(-1)?.[0] >= savedYields.rows.at(-1)[0]) {
      updateMacroPulseYields(data);
    }
  }).catch(() => {});
  updateBitcoinChange();
}

document.querySelector("#refresh").addEventListener("click", () => {
  const market = markets[activeTab.id];
  market.refresh(true);
  if (activeTab.id === "stocks-tab") {
    loadYields(true).then((data) => {
      if (data?.rows?.length) updateMacroPulseYields(data);
    }).catch(() => {});
    updateBitcoinChange();
  }
  market.status.textContent = "请求刷新 " + singaporeRequestTime.format(new Date()) + " SGT";
});

function rememberMarket() {
  try {
    localStorage.setItem("gary.market.last", JSON.stringify({tab:activeTab.id, group:activeGroup, symbol:activeSymbol, term:activeYield}));
  } catch {}
}
function refreshVisibleQuote() {
  if (document.hidden) return;
  if (Date.now() - lastQuoteRequest >= 300000 ||
      sgtDate.format(new Date(lastQuoteRequest)) !== sgtDate.format(new Date())) updateBitcoinChange();
}
document.addEventListener("visibilitychange", refreshVisibleQuote);
window.setInterval(refreshVisibleQuote, 30000);

let lastMarket;
try { lastMarket = JSON.parse(localStorage.getItem("gary.market.last")); } catch {}
if (lastMarket && Object.hasOwn(groups, lastMarket.group)) {
  activeGroup = lastMarket.group;
  activeSymbol = groups[activeGroup].find(([s]) => s === lastMarket.symbol)?.[0] || groups[activeGroup][0][0];
  if (treasuryTerms.includes(lastMarket.term)) activeYield = lastMarket.term;
  for (const b of yieldButtons) b.setAttribute("aria-pressed", String(b.dataset.yield === activeYield));
}
updateClocks();
window.setInterval(updateClocks, 1000);
window.setInterval(() => { if (newsData) renderNews(); }, 5 * 60 * 1000);
renderCards();
renderWatch();
renderChart();
loadNews();
hydrateMacroPulse();
const lastTab = marketTabs.find(tab => tab.id === lastMarket?.tab);
if (lastTab) selectMarket(lastTab);
