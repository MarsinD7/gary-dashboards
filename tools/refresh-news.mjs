import { readFile, writeFile } from "node:fs/promises";

const OUTPUT_FILE = new URL(
  process.argv[2] || process.env.NEWS_OUTPUT_PATH || "../site/markets/market-news.json",
  import.meta.url,
);

const MAX_ITEMS_PER_GROUP = 8;
const FETCH_TIMEOUT_MS = 12000;

const GROUP_CONFIG = {
  featured: {
    yahooTickers: ["NVDA", "MSFT", "AAPL", "AMZN", "GOOGL", "META", "TSLA", "ANT", "PLTR"],
    googleQueries: [
      "(NVDA OR Nvidia OR Microsoft OR Apple OR Amazon OR Alphabet OR Meta OR Tesla OR Palantir) stock when:3d",
      "(Anthropic OR Claude AI) when:5d",
    ],
    relevancePattern: /\b(nvda|nvidia|msft|microsoft|aapl|apple|amzn|amazon|aws|googl|alphabet|google|meta|tsla|tesla|anthropic|claude|pltr|palantir|hyperscaler|capex|ai chip|data center)\b/i,
    tagRules: [
      ["NVDA", /\b(nvda|nvidia)\b/i],
      ["MSFT", /\b(msft|microsoft)\b/i],
      ["AAPL", /\b(aapl|apple)\b/i],
      ["AMZN", /\b(amzn|amazon|aws)\b/i],
      ["GOOGL", /\b(googl|goog|alphabet|google)\b/i],
      ["META", /\b(meta|facebook|instagram|whatsapp)\b/i],
      ["TSLA", /\b(tsla|tesla)\b/i],
      ["ANT", /\b(anthropic|claude)\b/i],
      ["PLTR", /\b(pltr|palantir)\b/i],
    ],
    fallbackTag: "AI",
  },
  infra: {
    yahooTickers: ["AVGO", "AMD", "TSM", "ASML", "MU", "ANET", "VRT"],
    googleQueries: [
      "(Broadcom OR AVGO OR AMD OR TSMC OR ASML OR Micron OR Arista OR Vertiv) (AI OR chip OR semiconductor OR data center) when:5d",
    ],
    relevancePattern: /\b(avgo|broadcom|amd|tsm|tsmc|asml|micron|\bmu\b|hbm|anet|arista|vrt|vertiv|semiconductor|foundry|data center|gpu|chip)\b/i,
    tagRules: [
      ["AVGO", /\b(avgo|broadcom)\b/i],
      ["AMD", /\b(amd|advanced micro devices)\b/i],
      ["TSM", /\b(tsm|tsmc|taiwan semiconductor)\b/i],
      ["ASML", /\b(asml)\b/i],
      ["MU", /\b(micron|\bmu\b|hbm)\b/i],
      ["ANET", /\b(anet|arista)\b/i],
      ["VRT", /\b(vrt|vertiv)\b/i],
    ],
    fallbackTag: "INFRA",
  },
  bench: {
    yahooTickers: ["QQQ", "SPY", "SMH"],
    googleQueries: [
      "(Nasdaq OR S&P 500 OR QQQ OR SPY OR semiconductor stocks OR Fed OR Treasury yield) when:3d",
    ],
    relevancePattern: /\b(qqq|nasdaq|spy|s&p\s*500|wall street|dow jones|smh|semiconductor|treasury|yield|fed|federal reserve|bond|cpi|pce|inflation|stocks|market|bitcoin|btc)\b/i,
    tagRules: [
      ["QQQ", /\b(qqq|nasdaq)\b/i],
      ["SPY", /\b(spy|s&p\s*500|wall street|dow jones)\b/i],
      ["SMH", /\b(smh|semiconductor|chipmaker|chip stock)\b/i],
      ["UST", /\b(treasury|yield|fed|federal reserve|bond|cpi|pce|inflation)\b/i],
      ["BTC", /\b(bitcoin|btc)\b/i],
    ],
    fallbackTag: "MKT",
  },
};

const LOW_SIGNAL_PATTERN = /\b(motley fool|fool\.com|zacks|investorplace|benzinga|insider monkey|insidermonkey|simply wall st|simplywall|tipranks|24\/7 wall st|247wallst|marketbeat|stocknews|guru ?focus)\b|^(prediction:|should you buy|here are \d+ |why .+ could be a top)/i;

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

    // Google News appends " - Publisher" to titles; strip duplicate suffix cleanly.
    const dashIndex = title.lastIndexOf(" - ");
    if (dashIndex > 20 && title.length - dashIndex < 45) {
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

async function fetchText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; GaryDashboardsNewsBot/1.0)",
        accept: "application/rss+xml, application/xml, text/xml, */*",
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function detectTag(title, tagRules, fallbackTag) {
  for (const [tag, regex] of tagRules) {
    if (regex.test(title)) return tag;
  }
  return fallbackTag;
}

function normalizeTitleKey(title) {
  return title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, "").slice(0, 64);
}

async function fetchGroupNews(groupKey, config) {
  const urls = [
    {
      url: `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(config.yahooTickers.join(","))}&region=US&lang=en-US`,
      source: "Yahoo Finance",
    },
    ...config.googleQueries.map((q) => ({
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`,
      source: "Google News",
    })),
  ];

  const settled = await Promise.allSettled(
    urls.map(async ({ url, source }) => parseRss(await fetchText(url), source)),
  );

  const rawItems = [];
  for (const result of settled) {
    if (result.status === "fulfilled") rawItems.push(...result.value);
  }

  rawItems.sort((a, b) => b.timestamp - a.timestamp);

  const seenUrls = new Set();
  const seenTitles = new Set();
  const primary = [];
  const secondary = [];

  for (const item of rawItems) {
    if (config.relevancePattern && !config.relevancePattern.test(item.title)) continue;
    const titleKey = normalizeTitleKey(item.title);
    if (!titleKey || seenUrls.has(item.url) || seenTitles.has(titleKey)) continue;
    seenUrls.add(item.url);
    seenTitles.add(titleKey);

    const formatted = {
      tag: detectTag(item.title, config.tagRules, config.fallbackTag),
      title: item.title,
      source: item.source,
      url: item.url,
      publishedAt: item.publishedAt,
    };

    if (LOW_SIGNAL_PATTERN.test(item.source) || LOW_SIGNAL_PATTERN.test(item.title) || LOW_SIGNAL_PATTERN.test(item.url)) {
      secondary.push(formatted);
    } else {
      primary.push(formatted);
    }
  }

  // Prefer higher-signal publishers while ensuring diversity across tickers (max 2 per ticker in top slice).
  const ordered = [...primary, ...secondary];
  const selected = [];
  const tagCounts = new Map();

  for (const item of ordered) {
    if (selected.length >= MAX_ITEMS_PER_GROUP) break;
    const count = tagCounts.get(item.tag) || 0;
    if (count >= 2 && ordered.length > MAX_ITEMS_PER_GROUP) continue;
    selected.push(item);
    tagCounts.set(item.tag, count + 1);
  }

  if (selected.length < MAX_ITEMS_PER_GROUP) {
    for (const item of ordered) {
      if (selected.length >= MAX_ITEMS_PER_GROUP) break;
      if (!selected.includes(item)) selected.push(item);
    }
  }

  console.log(`[news] ${groupKey}: ${selected.length} items (from ${rawItems.length} raw)`);
  return selected;
}

async function main() {
  let existing = null;
  try {
    existing = JSON.parse(await readFile(OUTPUT_FILE, "utf8"));
  } catch {
    existing = null;
  }

  const groups = {};
  let totalCount = 0;

  for (const [groupKey, config] of Object.entries(GROUP_CONFIG)) {
    const items = await fetchGroupNews(groupKey, config);
    if (items.length > 0) {
      groups[groupKey] = items;
      totalCount += items.length;
    } else if (existing?.groups?.[groupKey]?.length) {
      groups[groupKey] = existing.groups[groupKey];
      totalCount += groups[groupKey].length;
    } else {
      groups[groupKey] = [];
    }
  }

  if (totalCount === 0) {
    console.warn("[news] No fresh items fetched; keeping existing snapshot if present.");
    return;
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    groups,
  };
  await writeFile(OUTPUT_FILE, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`[news] Saved ${totalCount} items to ${OUTPUT_FILE.pathname}`);
}

main().catch((error) => {
  console.warn("[news] Refresh failed, keeping last snapshot:", error.message);
});
