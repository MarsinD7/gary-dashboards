import { readFile, writeFile } from "node:fs/promises";

const OUTPUT_FILE = new URL(
  process.argv[2] || process.env.NEWS_OUTPUT_PATH || "../site/markets/market-news.json",
  import.meta.url,
);

const MAX_ITEMS_PER_SYMBOL = 5;
const TTL_HOURS = 24;
const TTL_MS = TTL_HOURS * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 10000;
const TRANSLATE_TIMEOUT_MS = 7000;

const SYMBOL_CONFIGS = [
  // 重点关注 (featured)
  { ticker: "NVDA", yahoo: "NVDA", query: "(NVDA OR Nvidia) stock", relevance: /\b(nvda|nvidia|jensen huang)\b/i },
  { ticker: "MSFT", yahoo: "MSFT", query: "(MSFT OR Microsoft) stock", relevance: /\b(msft|microsoft|azure)\b/i },
  { ticker: "AAPL", yahoo: "AAPL", query: "(AAPL OR Apple) stock", relevance: /\b(aapl|apple|iphone|tim cook)\b/i },
  { ticker: "AMZN", yahoo: "AMZN", query: "(AMZN OR Amazon OR AWS) stock", relevance: /\b(amzn|amazon|aws)\b/i },
  { ticker: "GOOGL", yahoo: "GOOGL", query: "(GOOGL OR Alphabet OR Google) stock", relevance: /\b(googl|goog|alphabet|google|waymo|deepmind)\b/i },
  { ticker: "META", yahoo: "META", query: '(\"Meta Platforms\" OR \"Meta stock\" OR META)', relevance: /\b(meta|facebook|instagram|whatsapp|zuckerberg)\b/i },
  { ticker: "TSLA", yahoo: "TSLA", query: "(TSLA OR Tesla) stock", relevance: /\b(tsla|tesla|cybertruck|robotaxi|elon musk)\b/i },
  { ticker: "ANT", yahoo: "ANT", query: '(Anthropic OR \"Claude AI\")', relevance: /\b(anthropic|claude|dario amodei)\b/i },
  { ticker: "PLTR", yahoo: "PLTR", query: "(PLTR OR Palantir) stock", relevance: /\b(pltr|palantir|alex karp)\b/i },
  // AI 基建 (infra)
  { ticker: "AVGO", yahoo: "AVGO", query: "(AVGO OR Broadcom) stock", relevance: /\b(avgo|broadcom|hock tan)\b/i },
  { ticker: "AMD", yahoo: "AMD", query: '(AMD OR \"Advanced Micro Devices\") stock', relevance: /\b(amd|advanced micro devices|lisa su)\b/i },
  { ticker: "TSM", yahoo: "TSM", query: '(TSMC OR \"Taiwan Semiconductor\" OR TSM) stock', relevance: /\b(tsm|tsmc|taiwan semiconductor)\b/i },
  { ticker: "ASML", yahoo: "ASML", query: "ASML stock", relevance: /\b(asml|euv|lithography)\b/i },
  { ticker: "MU", yahoo: "MU", query: "(Micron OR \"MU stock\" OR HBM)", relevance: /\b(micron|\bmu\b|hbm)\b/i },
  { ticker: "ANET", yahoo: "ANET", query: '(\"Arista Networks\" OR ANET) stock', relevance: /\b(anet|arista)\b/i },
  { ticker: "VRT", yahoo: "VRT", query: "(Vertiv OR VRT) stock", relevance: /\b(vrt|vertiv)\b/i },
  // 市场基准 (bench)
  { ticker: "QQQ", yahoo: "QQQ", query: '(QQQ OR \"Nasdaq 100\" OR Nasdaq) stock', relevance: /\b(qqq|nasdaq|tech stocks)\b/i },
  { ticker: "SPY", yahoo: "SPY", query: '(SPY OR \"S&P 500\" OR \"Wall Street\")', relevance: /\b(spy|s&p\s*500|wall street|dow jones|u\.s\. stocks|us stocks|fed)\b/i },
  { ticker: "SMH", yahoo: "SMH", query: '(SMH OR \"semiconductor ETF\" OR \"chip stocks\")', relevance: /\b(smh|semiconductor|chip stock|chipmaker|phlx|sox)\b/i },
];

const LOW_SIGNAL_PATTERN =
  /\b(motley fool|fool\.com|zacks|investorplace|benzinga|insider monkey|insidermonkey|simply wall st|simplywall|tipranks|24\/7 wall st|247wallst|marketbeat|stocknews|guru ?focus)\b|^(prediction:|should you buy|here are \d+ |why .+ could be a top|\d+ stocks to buy)/i;

const JUNK_PAGE_PATTERN = /stock price, news, quote & history/i;

const CATALYST_RULES = [
  { label: "财报/指引", tone: "earnings", pattern: /\b(earnings|earn\b|10-q|10-k|q[1-4]\b|quarter(?:ly)?|revenue|eps\b|guidance|forecast|outlook|profits?|margins?|beat|miss|results|fiscal)\b/i },
  { label: "监管/政策", tone: "policy", pattern: /\b(china|tariff|probe|antitrust|congress|senate|export|ban\b|moratorium|sec\b|doj\b|ftc\b|lawsuit|regulation|safety concern|sanction|scandal|reputation)\b/i },
  { label: "资本开支", tone: "capex", pattern: /\b(capex|capital expenditure|hyperscaler|spending|data center|billion|financing|funding|buildout|infrastructure|acqui(?:re|sition)|paid \$)\b/i },
  { label: "芯片/交付", tone: "product", pattern: /\b(blackwell|rubin|gpu\b|chip|hbm\b|foundry|fab\b|wafer|euv\b|lithography|supply chain|shipment|delivery|launch|next .+ model|claude|robotaxi|autonomous|memory|cluster)\b/i },
  { label: "宏观/利率", tone: "macro", pattern: /\b(fed\b|federal reserve|rate hike|rate cut|inflation|cpi\b|pce\b|treasury|yield|bond|recession|payroll|oil\b|nasdaq-?100|index reshuffle|rebalance)\b/i },
  { label: "评级/资金", tone: "rating", pattern: /\b(upgrade|downgrade|price target|citi\b|morgan stanley|goldman|jpmorgan|berkshire|buffett|buyback|split\b|etf\b|analyst|investor)\b/i },
];

function detectCatalyst(title) {
  for (const rule of CATALYST_RULES) {
    if (rule.pattern.test(title)) {
      return { category: rule.label, categoryTone: rule.tone };
    }
  }
  return { category: "市场动态", categoryTone: "general" };
}

function decodeEntities(text) {
  return String(text || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(xml, tagName) {
  const match = xml.match(new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i"));
  return match ? decodeEntities(match[1]) : "";
}

function parseRss(xml, defaultSource) {
  const items = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  for (const raw of itemMatches) {
    let title = extractTag(raw, "title");
    const link = extractTag(raw, "link");
    const pubDateRaw = extractTag(raw, "pubDate");
    let source = extractTag(raw, "source") || defaultSource;

    if (!title || !link || !/^https?:\/\//i.test(link)) continue;

    const dashIndex = title.lastIndexOf(" - ");
    if (dashIndex > 18 && title.length - dashIndex < 45) {
      const trailing = title.slice(dashIndex + 3).trim();
      if (!source || source === defaultSource || trailing.toLowerCase() === source.toLowerCase()) {
        source = trailing;
        title = title.slice(0, dashIndex).trim();
      }
    }

    const timestamp = Date.parse(pubDateRaw);
    if (!Number.isFinite(timestamp)) continue;

    items.push({
      title,
      url: link,
      source: source || defaultSource,
      publishedAt: new Date(timestamp).toISOString(),
      timestamp,
    });
  }
  return items;
}

async function fetchText(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; GaryDashboardsNewsBot/1.0)",
        accept: "application/rss+xml, application/xml, text/xml, application/json, */*",
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeTitleKey(title) {
  return title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "").slice(0, 64);
}

function polishFinancialZh(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .replace(/帕兰提尔|帕兰蒂尔/g, "Palantir")
    .replace(/安思罗皮克|人类学公司/g, "Anthropic")
    .replace(/克劳德/g, "Claude")
    .replace(/阿里斯塔网络|阿里斯塔/g, "Arista")
    .replace(/维谛技术|维蒂夫|维谛/g, "Vertiv")
    .replace(/超大规模企业|超大规模数据中心运营商/g, "云厂商")
    .replace(/资本支出/g, "资本开支")
    .replace(/英伟达的/g, "英伟达")
    .replace(/标准普尔\s*500/g, "标普 500")
    .replace(/纳斯达克\s*100/g, "纳斯达克 100")
    .replace(/\s+([，。！？；：、》」】）])/g, "$1")
    .replace(/([《「【（])\s+/g, "$1")
    .trim();
}

async function translateToZh(title) {
  // Already predominantly Chinese
  if (/[\u4e00-\u9fff]{4,}/.test(title)) return title;
  const url =
    "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=" +
    encodeURIComponent(title);
  try {
    const raw = await fetchText(url, TRANSLATE_TIMEOUT_MS);
    const parsed = JSON.parse(raw);
    const translated = Array.isArray(parsed?.[0])
      ? parsed[0].map((part) => part?.[0] || "").join("")
      : "";
    return translated ? polishFinancialZh(translated) : "";
  } catch {
    return "";
  }
}

async function mapWithConcurrency(list, limit, worker) {
  const results = new Array(list.length);
  let cursor = 0;
  async function runner() {
    while (cursor < list.length) {
      const idx = cursor++;
      results[idx] = await worker(list[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, runner));
  return results;
}

async function fetchSymbolNews(cfg, now) {
  const sources = [
    {
      url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(cfg.yahoo)}&region=US&lang=en-US`,
      source: "Yahoo Finance",
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(cfg.query + " when:1d")}&hl=en-US&gl=US&ceid=US:en`,
      source: "Google News",
    },
  ];

  const settled = await Promise.allSettled(
    sources.map(async ({ url, source }) => parseRss(await fetchText(url), source)),
  );

  const rawItems = [];
  for (const res of settled) {
    if (res.status === "fulfilled") rawItems.push(...res.value);
  }

  rawItems.sort((a, b) => b.timestamp - a.timestamp);

  const seenUrls = new Set();
  const seenTitles = new Set();
  const primary = [];
  const secondary = [];

  for (const item of rawItems) {
    const ageMs = now - item.timestamp;
    if (ageMs > TTL_MS || ageMs < -10 * 60 * 1000) continue;
    if (JUNK_PAGE_PATTERN.test(item.title)) continue;
    if (!cfg.relevance.test(item.title)) continue;

    const titleKey = normalizeTitleKey(item.title);
    if (!titleKey || seenUrls.has(item.url) || seenTitles.has(titleKey)) continue;
    seenUrls.add(item.url);
    seenTitles.add(titleKey);

    const { category, categoryTone } = detectCatalyst(item.title);
    const entry = {
      tag: cfg.ticker,
      category,
      categoryTone,
      title: item.title,
      titleZh: "",
      source: item.source,
      url: item.url,
      publishedAt: item.publishedAt,
    };

    if (
      LOW_SIGNAL_PATTERN.test(item.source) ||
      LOW_SIGNAL_PATTERN.test(item.title) ||
      LOW_SIGNAL_PATTERN.test(item.url)
    ) {
      secondary.push(entry);
    } else {
      primary.push(entry);
    }
  }

  return [...primary, ...secondary].slice(0, MAX_ITEMS_PER_SYMBOL);
}

async function main() {
  const now = Date.now();
  let existing = null;
  try {
    existing = JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch {
    existing = null;
  }

  // Reuse existing translations so repeated runs don't re-translate identical headlines.
  const zhCache = new Map();
  for (const list of Object.values(existing?.bySymbol || {})) {
    for (const item of list || []) {
      if (item?.title && item?.titleZh) {
        zhCache.set(normalizeTitleKey(item.title), item.titleZh);
      }
    }
  }

  const fetched = await mapWithConcurrency(SYMBOL_CONFIGS, 5, async (cfg) => {
    const items = await fetchSymbolNews(cfg, now);
    return [cfg.ticker, items];
  });

  const bySymbol = {};
  const uniqueTitlesToTranslate = new Map();
  let freshCount = 0;

  for (const [ticker, items] of fetched) {
    if (items.length > 0) {
      bySymbol[ticker] = items;
      freshCount += items.length;
    } else {
      // Keep only non-expired items from previous snapshot if live fetch returned nothing.
      const fallback = (existing?.bySymbol?.[ticker] || []).filter((item) => {
        const ts = Date.parse(item?.publishedAt || "");
        return Number.isFinite(ts) && now - ts <= TTL_MS;
      });
      bySymbol[ticker] = fallback.slice(0, MAX_ITEMS_PER_SYMBOL);
    }

    for (const item of bySymbol[ticker]) {
      if (!item.category || !item.categoryTone) {
        const detected = detectCatalyst(item.title);
        item.category = detected.category;
        item.categoryTone = detected.categoryTone;
      }
      const key = normalizeTitleKey(item.title);
      if (zhCache.has(key)) {
        item.titleZh = zhCache.get(key);
      } else if (!uniqueTitlesToTranslate.has(key)) {
        uniqueTitlesToTranslate.set(key, item.title);
      }
    }
  }

  const toTranslateEntries = [...uniqueTitlesToTranslate.entries()];
  let translatedOk = 0;
  await mapWithConcurrency(toTranslateEntries, 5, async ([key, title]) => {
    const zh = await translateToZh(title);
    if (zh) {
      zhCache.set(key, zh);
      translatedOk++;
    }
  });

  for (const items of Object.values(bySymbol)) {
    for (const item of items) {
      if (!item.titleZh) {
        item.titleZh = zhCache.get(normalizeTitleKey(item.title)) || "";
      }
    }
  }

  const totalCount = Object.values(bySymbol).reduce((sum, list) => sum + list.length, 0);
  const payload = {
    updatedAt: new Date(now).toISOString(),
    ttlHours: TTL_HOURS,
    bySymbol,
  };

  await writeFile(OUTPUT_FILE, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `[news] Saved ${totalCount} items across ${SYMBOL_CONFIGS.length} symbols (fresh=${freshCount}, translated=${translatedOk}/${toTranslateEntries.length}, ttl=${TTL_HOURS}h)`,
  );
}

main().catch((error) => {
  console.warn("[news] Refresh failed, keeping last snapshot:", error.message);
});
