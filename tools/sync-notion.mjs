import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_SITE_DIR = path.join(REPO_ROOT, "site");

const NOTION_API_BASE = "https://api.notion.com/v1";
const NOTION_VERSION_NEW = "2025-09-03";
const NOTION_VERSION_LEGACY = "2022-06-28";
const FETCH_TIMEOUT_MS = 20000;
const MAX_RETRIES = 3;

export const DATABASES = {
  cosmic: {
    label: "Books｜阅读书库",
    databaseId: process.env.NOTION_DB_BOOKS || "43354584-e153-81eb-a904-f96a26de4435",
    dataSourceId: process.env.NOTION_DS_BOOKS || "43354584-e153-810f-96d5-000bc438af79",
  },
  series: {
    label: "Series Watchlist｜剧集库",
    databaseId: process.env.NOTION_DB_SERIES || "43354584-e153-817e-9ba5-d1c4d12f3a71",
    dataSourceId: process.env.NOTION_DS_SERIES || "43354584-e153-816c-9b41-000b4818a1c7",
  },
  steam: {
    label: "Games｜个人游戏库",
    databaseId: process.env.NOTION_DB_GAMES || "43354584-e153-818e-b7b6-e39653ed6363",
    dataSourceId: process.env.NOTION_DS_GAMES || "43354584-e153-814c-99f9-000b5989be91",
  },
  businessEnglish: {
    label: "Financial English｜商业财务英语",
    databaseId: process.env.NOTION_DB_ENGLISH || "43354584-e153-815f-85da-f76cb2d92a66",
    dataSourceId: process.env.NOTION_DS_ENGLISH || "43354584-e153-8155-82f1-000b98382a53",
  },
  spire: {
    label: "A10｜卡牌历史档案",
    databaseId: process.env.NOTION_DB_SPIRE || "43354584-e153-811b-9664-f0ed149f2a21",
    dataSourceId: process.env.NOTION_DS_SPIRE || "43354584-e153-81d0-b853-000bfab821f1",
  },
  music: {
    label: "Music Library｜音乐曲库",
    databaseId: process.env.NOTION_DB_MUSIC || "43c54584-e153-815a-a99b-f3e96ac50ac8",
    dataSourceId: process.env.NOTION_DS_MUSIC || "43c54584-e153-81ea-966d-000bb0b4ad8a",
  },
  flashcards: {
    label: "Learning Resources｜学习资源",
    databaseId: process.env.NOTION_DB_FLASHCARDS || "43354584-e153-8102-94b3-de0e53c11d81",
    dataSourceId: process.env.NOTION_DS_FLASHCARDS || "43354584-e153-8151-9d58-000bc86de17a",
  },
};

// ---------- Notion property extractors ----------

export function getText(prop) {
  if (!prop || typeof prop !== "object") return "";
  if (prop.type === "title" && Array.isArray(prop.title)) {
    return prop.title.map((t) => t?.plain_text || "").join("").trim();
  }
  if (prop.type === "rich_text" && Array.isArray(prop.rich_text)) {
    return prop.rich_text.map((t) => t?.plain_text || "").join("").trim();
  }
  if (Array.isArray(prop.title)) {
    return prop.title.map((t) => t?.plain_text || "").join("").trim();
  }
  if (Array.isArray(prop.rich_text)) {
    return prop.rich_text.map((t) => t?.plain_text || "").join("").trim();
  }
  return "";
}

export function getSelect(prop) {
  if (!prop || typeof prop !== "object") return "";
  return String(prop.select?.name || prop.status?.name || "").trim();
}

export function getNumber(prop) {
  if (!prop || typeof prop !== "object") return null;
  return typeof prop.number === "number" && Number.isFinite(prop.number) ? prop.number : null;
}

export function getCheckbox(prop) {
  return Boolean(prop && typeof prop === "object" && prop.checkbox === true);
}

export function getUrl(prop) {
  if (!prop || typeof prop !== "object" || typeof prop.url !== "string") return "";
  return prop.url.trim();
}

export function getMultiSelect(prop) {
  if (!prop || typeof prop !== "object" || !Array.isArray(prop.multi_select)) return [];
  return prop.multi_select.map((o) => String(o?.name || "").trim()).filter(Boolean);
}

export function getUpdated(page) {
  const props = page?.properties || {};
  const propTime =
    props["最近更新"]?.last_edited_time ||
    props["最后编辑时间"]?.last_edited_time ||
    "";
  const candidate = String(page?.last_edited_time || propTime || "").trim();
  return /^\d{4}-\d{2}-\d{2}T/.test(candidate) ? candidate : "";
}

export function normalizeKey(str) {
  return String(str || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·•:：\-—–_'"`’‘“”《》【】()（）!?！？,，.。]/g, "")
    .trim();
}

function clampRating10(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 0 || value > 10) return null;
  return Math.round(value * 100) / 100;
}

function joinUniqueNotes(parts, maxLen = 10000) {
  const seen = new Set();
  const out = [];
  for (const raw of parts) {
    const text = String(raw || "").trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
  }
  return out.join("\n\n").slice(0, maxLen);
}

function parsePercent(text) {
  const m = String(text || "").match(/(\d{1,3})\s*%/);
  if (!m) return 0;
  return Math.max(0, Math.min(99, Number(m[1])));
}

function isSafePublicReferenceUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "chatgpt.com" ||
      host.endsWith(".chatgpt.com") ||
      host === "notion.so" ||
      host.endsWith(".notion.so") ||
      host.endsWith(".notion.site") ||
      host === "app.notion.com"
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ---------- Notion HTTP client ----------

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function notionRequest(token, method, apiPath, version, body = undefined) {
  let lastErr;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(`${NOTION_API_BASE}${apiPath}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Notion-Version": version,
          "Content-Type": "application/json",
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (response.status === 429 || (response.status >= 500 && response.status <= 599)) {
        const retryAfterSec = Number(response.headers.get("retry-after"));
        const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(retryAfterSec * 1000, 10000)
          : attempt * 1000;
        if (attempt < MAX_RETRIES) {
          await sleep(delayMs);
          continue;
        }
      }

      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { message: text.slice(0, 300) };
      }

      if (!response.ok) {
        const err = new Error(
          `Notion API ${response.status} on ${method} ${apiPath} (${version}): ${data?.message || response.statusText}`
        );
        err.status = response.status;
        err.code = data?.code || "";
        throw err;
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (err?.status && err.status >= 400 && err.status < 500 && err.status !== 429) {
        throw err;
      }
      if (attempt < MAX_RETRIES) {
        await sleep(attempt * 800);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function paginateQuery(token, apiPath, version) {
  const pages = [];
  let cursor = undefined;
  while (true) {
    const payload = { page_size: 100 };
    if (cursor) payload.start_cursor = cursor;
    const data = await notionRequest(token, "POST", apiPath, version, payload);
    for (const page of data.results || []) {
      if (page && page.object === "page" && !page.archived && !page.in_trash) {
        pages.push(page);
      }
    }
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return pages;
}

export async function queryNotionCollection(token, { databaseId, dataSourceId }) {
  // 1. Prefer Notion API 2025-09-03 data_sources endpoint
  if (dataSourceId) {
    try {
      return await paginateQuery(token, `/data_sources/${dataSourceId}/query`, NOTION_VERSION_NEW);
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 400) throw err;
    }
  }

  // 2. Discover data_source_id via Retrieve Database (2025-09-03)
  if (databaseId) {
    try {
      const db = await notionRequest(token, "GET", `/databases/${databaseId}`, NOTION_VERSION_NEW);
      const discovered = db?.data_sources?.[0]?.id;
      if (discovered && discovered !== dataSourceId) {
        return await paginateQuery(token, `/data_sources/${discovered}/query`, NOTION_VERSION_NEW);
      }
    } catch (err) {
      if (err?.status !== 404 && err?.status !== 400) throw err;
    }

    // 3. Fallback to legacy 2022-06-28 databases query endpoint
    return await paginateQuery(token, `/databases/${databaseId}/query`, NOTION_VERSION_LEGACY);
  }

  throw new Error("Missing both databaseId and dataSourceId");
}

// ---------- Local catalog loaders (for fallback ID matching) ----------

async function loadJsonFromJsAssignment(filePath, assignRegex) {
  const raw = await readFile(filePath, "utf8");
  const match = raw.match(assignRegex);
  if (!match) throw new Error(`Could not extract JSON from ${filePath}`);
  return JSON.parse(match[1]);
}

async function loadCatalogs(siteDir) {
  const cosmicCatalog = await loadJsonFromJsAssignment(
    path.join(siteDir, "cosmic", "data.js"),
    /const\s+catalog\s*=\s*(\{[\s\S]*\})\s*;?\s*$/
  );
  const seriesCatalog = await loadJsonFromJsAssignment(
    path.join(siteDir, "series", "catalog.js"),
    /const\s+CATALOG\s*=\s*(\[[\s\S]*\])\s*;?\s*$/
  );
  const steamGames = await loadJsonFromJsAssignment(
    path.join(siteDir, "steam", "games.js"),
    /window\.GAMES\s*=\s*(\[[\s\S]*\])\s*;?\s*$/
  );
  const spireCards = JSON.parse(await readFile(path.join(siteDir, "spire", "cards.json"), "utf8"));
  let readingBooks = [];
  try {
    const booksData = JSON.parse(await readFile(path.join(siteDir, "books", "data.json"), "utf8"));
    readingBooks = Array.isArray(booksData?.books) ? booksData.books : [];
  } catch {
    readingBooks = [];
  }
  let musicTracks = [];
  try {
    const musicData = JSON.parse(await readFile(path.join(siteDir, "music", "data.json"), "utf8"));
    musicTracks = Array.isArray(musicData?.tracks) ? musicData.tracks : [];
  } catch {
    musicTracks = [];
  }
  return {
    cosmicBooks: cosmicCatalog.books || [],
    readingBooks,
    musicTracks,
    seriesShows: seriesCatalog || [],
    steamGames: steamGames || [],
    spireCards: spireCards || [],
  };
}

// ---------- Additional Steam purchases (static catalog overlay) ----------
// Merge after unpacking the legacy site archive and before reading Notion.
// Existing IDs and App IDs win, so imported games and local mark keys stay stable.
export function mergeSteamCatalog(base, additions) {
  if (!Array.isArray(base) || !Array.isArray(additions)) {
    throw new TypeError("Steam catalogs must be arrays");
  }
  const result = [...base];
  const ids = new Set(base.map((game) => String(game.id).toLowerCase()));
  const apps = new Set(base.map((game) => Number(game.app)).filter((app) => Number.isInteger(app) && app > 0));
  for (const game of additions) {
    if (!game || typeof game.id !== "string" || !game.id || !Number.isInteger(game.app) || game.app <= 0) {
      throw new Error("Invalid additional Steam game");
    }
    const key = game.id.toLowerCase();
    if (ids.has(key) || apps.has(game.app)) continue;
    result.push(game);
    ids.add(key);
    apps.add(game.app);
  }
  return result;
}

async function mergeSteamAdditions(siteDir) {
  const additionsPath = path.join(siteDir, "steam", "catalog-additions.json");
  let additions;
  try {
    additions = JSON.parse(await readFile(additionsPath, "utf8"));
  } catch (err) {
    if (err?.code === "ENOENT") return;
    throw err;
  }
  const catalogPath = path.join(siteDir, "steam", "games.js");
  const base = await loadJsonFromJsAssignment(catalogPath, /window\.GAMES\s*=\s*(\[[\s\S]*\])\s*;?\s*$/);
  const merged = mergeSteamCatalog(base, additions);
  await writeFile(catalogPath, "window.GAMES = " + JSON.stringify(merged, null, 2) + ";\n", "utf8");
  console.log("[sync-notion] Steam catalog additions:", merged.length - base.length);
}

// ---------- Per-dashboard transformers ----------

const COSMIC_STATUS_MAP = {
  已读: "read",
  阅读中: "reading",
  想读: "unread",
  搁置: "unread",
  未确认: "unknown",
};

export function transformBooks(pages, catalogBooks, syncedAt) {
  const knownIds = new Set(catalogBooks.map((b) => b.id));
  const byTitle = new Map();
  for (const book of catalogBooks) {
    if (book.title) byTitle.set(normalizeKey(book.title), book.id);
    if (book.en) byTitle.set(normalizeKey(book.en), book.id);
  }

  const records = {};
  let matched = 0;
  let liked = 0;

  for (const page of pages) {
    const props = page.properties || {};
    const rawId = getText(props["历史站点书目 ID"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);

    let id = knownIds.has(rawId) ? rawId : "";
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";
    if (!id) continue;

    const rawStatus = getSelect(props["阅读状态"]);
    const status = COSMIC_STATUS_MAP[rawStatus] || "unknown";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"])) ?? 0;
    const progressText = getText(props["当前进度"]);
    const progress = status === "read" ? 100 : status === "reading" ? parsePercent(progressText) : 0;
    const review = joinUniqueNotes(
      [
        getText(props["读后感"]),
        getText(props["喜好理由"]),
        status === "reading" && progressText ? `当前进度：${progressText}` : "",
      ],
      12000
    );

    records[id] = {
      pageId: String(page.id || "").trim(),
      status,
      favorite,
      preference,
      rating,
      progress,
      review,
      updated: getUpdated(page) || syncedAt,
    };
    matched++;
    if (favorite) liked++;
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, records },
    stats: { totalPages: pages.length, matched, liked },
  };
}

const SERIES_STATUS_MAP = {
  已看完: "watched",
  观看中: "watching",
  待看: "queue",
  未确认: "none",
  弃剧: "none",
};

export function transformSeries(pages, catalogShows, syncedAt) {
  const knownIds = new Set(catalogShows.map((s) => s.imdbId));
  const byTitle = new Map();
  for (const show of catalogShows) {
    if (show.zh) byTitle.set(normalizeKey(show.zh), show.imdbId);
    if (show.en) byTitle.set(normalizeKey(show.en), show.imdbId);
  }

  const records = {};
  let matched = 0;
  let liked = 0;

  for (const page of pages) {
    const props = page.properties || {};
    const imdbId = getText(props["IMDb ID"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);

    let id = knownIds.has(imdbId) ? imdbId : "";
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";
    if (!id) continue;

    const rawStatus = getSelect(props["观看状态"]);
    const status = SERIES_STATUS_MAP[rawStatus] || "none";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const progressText = getText(props["当前进度"]);
    const reasonText = getText(props["喜好理由"]);
    const note = joinUniqueNotes(
      [
        rawStatus === "弃剧" ? "状态：弃剧" : "",
        progressText ? `进度：${progressText}` : "",
        reasonText,
      ],
      10000
    );

    records[id] = {
      pageId: String(page.id || "").trim(),
      status,
      favorite,
      preference,
      rating,
      note,
      updated: getUpdated(page) || syncedAt,
    };
    matched++;
    if (favorite) liked++;
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, records },
    stats: { totalPages: pages.length, matched, liked },
  };
}

const PLAYED_GAME_STATUSES = new Set(["已玩", "游玩中", "已通关", "搁置"]);

export function transformGames(pages, steamGames, syncedAt) {
  const knownIds = new Map(steamGames.map((g) => [g.id.toLowerCase(), g.id]));
  const byApp = new Map();
  const byTitle = new Map();
  for (const game of steamGames) {
    if (game.app) byApp.set(Number(game.app), game.id);
    if (game.name) byTitle.set(normalizeKey(game.name), game.id);
    if (game.en) byTitle.set(normalizeKey(game.en), game.id);
    if (game.appName) byTitle.set(normalizeKey(game.appName), game.id);
  }

  const records = {};
  let matched = 0;
  let liked = 0;

  for (const page of pages) {
    const props = page.properties || {};
    const rawId = getText(props["历史条目 ID"]);
    const appId = getNumber(props["Steam App ID"]);
    const title = getText(props["游戏名"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);

    let id = rawId ? knownIds.get(rawId.toLowerCase()) || "" : "";
    if (!id && appId != null) id = byApp.get(Number(appId)) || "";
    if (!id && title) id = byTitle.get(normalizeKey(title)) || "";
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";
    if (!id) continue;

    const rawStatus = getSelect(props["游戏状态"]);
    const done = rawStatus === "已通关";
    const played = done || PLAYED_GAME_STATUSES.has(rawStatus);
    const preference = getSelect(props["快捷喜好"]);
    const legacyLike = getCheckbox(props["喜欢"]);
    // Explicit 快捷喜好 takes precedence; legacy 喜欢 checkbox only applies when 快捷喜好 is blank
    const isLiked = preference ? preference === "喜欢" : legacyLike;
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const progress = getText(props["当前进度"]).slice(0, 2000);
    const reason = getText(props["喜好理由"]).slice(0, 4000);

    records[id] = {
      pageId: String(page.id || "").trim(),
      played,
      done,
      liked: isLiked,
      status: rawStatus,
      preference,
      rating,
      progress,
      reason,
      updated: getUpdated(page) || syncedAt,
    };
    matched++;
    if (isLiked) liked++;
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, records },
    stats: { totalPages: pages.length, matched, liked },
  };
}

const VALID_MASTERY = new Set(["待学", "复习中", "已掌握"]);

export function transformEnglish(pages, syncedAt) {
  const entries = [];
  const counts = { 待学: 0, 复习中: 0, 已掌握: 0 };

  for (const page of pages) {
    const props = page.properties || {};
    const term = getText(props["英文词汇／短语"]);
    const meaning = getText(props["中文释义"]);
    const collection = getSelect(props["词集"]);
    if (!term || !collection) continue;

    const group = getSelect(props["主题分类"]) || getText(props["主题"]) || "其他";
    const ref = getText(props["章节／集数"]);
    const usage = getText(props["使用场景"]);
    const example = getText(props["例句"]);
    const rawSource = getUrl(props["来源"]);
    const source = isSafePublicReferenceUrl(rawSource) ? rawSource : "";
    const rawMastery = getSelect(props["掌握状态"]);
    const mastery = VALID_MASTERY.has(rawMastery) ? rawMastery : "待学";
    counts[mastery]++;

    const item = {
      pageId: String(page.id || "").trim(),
      term,
      meaning,
      group,
      collection,
      ref,
      usage,
      example,
      mastery,
      updated: getUpdated(page) || syncedAt,
    };
    if (source) item.source = source;
    entries.push(item);
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, entries },
    stats: { totalPages: pages.length, matched: entries.length, ...counts },
  };
}

const SPIRE_KIND_MAP = {
  核心卡: 0,
  共用卡: 1,
  条件卡: 2,
  稀缺卡: 3,
  基础牌: 4,
};

const SPIRE_ROLE_PATHS = {
  defect: ["球组集中", "状态转化", "零费回收"],
  necrobinder: ["奥斯提", "灾厄", "灵魂循环", "虚无"],
};

const SPIRE_RANKS = new Set(["S", "A", "B", "C", "—"]);

function parseSpireCost(raw) {
  const text = String(raw || "").trim().toUpperCase();
  if (!text) return undefined;
  if (text === "X") return "X";
  if (/^\d{1,2}$/.test(text)) return Number(text);
  return undefined;
}

export function transformSpire(pages, spireCards, syncedAt) {
  const byId = new Map(spireCards.map((c) => [c.id, c]));
  const byTitle = new Map();
  for (const card of spireCards) {
    if (card.name) byTitle.set(`${card.role}:${normalizeKey(card.name)}`, card.id);
    if (card.en) byTitle.set(`${card.role}:${normalizeKey(card.en)}`, card.id);
  }

  const cards = {};
  let matched = 0;

  for (const page of pages) {
    const props = page.properties || {};
    const rawId = getText(props["卡牌 ID"]);
    const roleLabel = getSelect(props["角色"]);
    const role = roleLabel === "机堡" ? "defect" : roleLabel === "亡灵契约师" ? "necrobinder" : "";
    const name = getText(props["卡牌"]);
    const en = getText(props["英文名"]);

    let id = byId.has(rawId) ? rawId : "";
    if (!id && role && name) id = byTitle.get(`${role}:${normalizeKey(name)}`) || "";
    if (!id && role && en) id = byTitle.get(`${role}:${normalizeKey(en)}`) || "";
    if (!id) continue;

    const baseCard = byId.get(id);
    const update = {};
    const rank = getText(props["抓取等级"]);
    if (SPIRE_RANKS.has(rank)) update.rank = rank;

    const kindLabel = getSelect(props["抓取分类"]);
    if (Object.hasOwn(SPIRE_KIND_MAP, kindLabel)) update.kind = SPIRE_KIND_MAP[kindLabel];

    const cost = parseSpireCost(getText(props["费用"]));
    if (cost !== undefined) update.cost = cost;

    const costUp = parseSpireCost(getText(props["升级费用"]));
    if (costUp !== undefined) update.costUp = costUp;

    const effect = getText(props["效果"]);
    if (effect) update.effect = effect;

    const upgraded = getText(props["升级效果"]);
    if (upgraded) update.upgraded = upgraded;

    const version = getText(props["历史版本"]);
    if (version) update.version = version;

    const pathText = getText(props["流派"]);
    const rolePaths = SPIRE_ROLE_PATHS[baseCard.role] || [];
    if (pathText && rolePaths.length) {
      const parsedPaths = pathText
        .split(/[、,，/]/)
        .map((s) => rolePaths.indexOf(s.trim()))
        .filter((idx) => idx >= 0);
      if (parsedPaths.length) update.paths = [...new Set(parsedPaths)];
    }

    if (Object.keys(update).length > 0) {
      update.pageId = String(page.id || "").trim();
      update.updated = getUpdated(page) || syncedAt;
      cards[id] = update;
      matched++;
    }
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, cards },
    stats: { totalPages: pages.length, matched },
  };
}

const BOOK_LIBRARY_STATUS_MAP = {
  已读: "read",
  阅读中: "reading",
  想读: "want",
  搁置: "paused",
  未确认: "unknown",
};

const VALID_BOOK_PARTITIONS = new Set([
  "科幻",
  "悬疑与推理",
  "历史与历史小说",
  "文学与人文",
  "非虚构",
]);

function normalizeUuid(id) {
  return String(id || "").replace(/-/g, "").toLowerCase().trim();
}

export function parseExternalRatings(text, sourceUrl = "") {
  const raw = String(text || "").trim();
  const safeUrl = isSafePublicReferenceUrl(sourceUrl) ? sourceUrl : "";
  const ratings = {};

  const dbMatch = raw.match(/豆瓣\s*([0-9]+(?:\.[0-9]+)?)(?:\s*[（(]\s*([\d,]+)\s*人?\s*[)）])?/i);
  if (dbMatch) {
    const score = Number(dbMatch[1]);
    if (Number.isFinite(score) && score >= 0 && score <= 10) {
      const entry = { score: Math.round(score * 10) / 10 };
      if (dbMatch[2]) {
        const cnt = Number(dbMatch[2].replace(/,/g, ""));
        if (Number.isFinite(cnt) && cnt > 0) entry.count = cnt;
      }
      if (safeUrl && /douban\.com/i.test(safeUrl)) {
        entry.url = safeUrl;
      }
      ratings.douban = entry;
    }
  }

  const grMatch = raw.match(/Goodreads\s*([0-9]+(?:\.[0-9]+)?)(?:\s*[（(]\s*([\d,]+)\s*人?\s*[)）])?/i);
  if (grMatch) {
    const score = Number(grMatch[1]);
    if (Number.isFinite(score) && score >= 0 && score <= 5) {
      const entry = { score: Math.round(score * 100) / 100 };
      if (grMatch[2]) {
        const cnt = Number(grMatch[2].replace(/,/g, ""));
        if (Number.isFinite(cnt) && cnt > 0) entry.count = cnt;
      }
      if (safeUrl && /goodreads\.com/i.test(safeUrl)) {
        entry.url = safeUrl;
      }
      ratings.goodreads = entry;
    }
  }

  return ratings;
}

export function transformReadingLibrary(pages, baseBooks, syncedAt) {
  const byNotionId = new Map();
  const byId = new Set();
  const byTitle = new Map();

  for (const book of baseBooks || []) {
    if (book.id) byId.add(book.id);
    if (book.notionId) byNotionId.set(normalizeUuid(book.notionId), book.id);
    if (book.title) byTitle.set(normalizeKey(book.title), book.id);
    if (book.en) byTitle.set(normalizeKey(book.en), book.id);
  }

  const records = {};
  const extraBooks = [];
  let matched = 0;
  let liked = 0;

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
    const normPageId = normalizeUuid(pageId);
    const rawSiteId = getText(props["历史站点书目 ID"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);
    if (!zh && !en) continue;

    let id = normPageId ? byNotionId.get(normPageId) || "" : "";
    if (!id && rawSiteId && byId.has(rawSiteId)) id = rawSiteId;
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";

    const rawStatus = getSelect(props["阅读状态"]);
    const status = BOOK_LIBRARY_STATUS_MAP[rawStatus] || "unknown";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const progressText = getText(props["当前进度"]).slice(0, 2000);
    const progress = status === "read" ? 100 : status === "reading" ? parsePercent(progressText) : 0;
    const review = getText(props["读后感"]).slice(0, 12000);
    const reason = getText(props["喜好理由"]).slice(0, 4000);
    const nextStep = getText(props["下一步"]).slice(0, 1000);
    const shelf = getText(props["书架位置"]).slice(0, 80);
    const tags = getMultiSelect(props["题材标签"]);
    const summary = getText(props["无剧透简介"]).slice(0, 1000);
    const coverFiles = Array.isArray(props["封面"]?.files) ? props["封面"].files : [];
    const rawCoverUrl = coverFiles[0]?.external?.url || coverFiles[0]?.file?.url || "";
    const coverUrl = /^https:\/\//i.test(rawCoverUrl) ? rawCoverUrl.trim() : "";
    const extText = getText(props["外部评分原文"]);
    const extUrl = getUrl(props["评分出处"]);
    const parsedRatings = parseExternalRatings(extText, extUrl);
    const safeExtUrl = isSafePublicReferenceUrl(extUrl) ? extUrl : "";
    const updated = getUpdated(page) || syncedAt;

    if (favorite) liked++;

    if (id) {
      const rec = {
        pageId,
        status,
        favorite,
        preference,
        rating,
        progress,
        progressText,
        review,
        reason,
        nextStep,
        shelf,
        tags,
        summary,
        updated,
      };
      if (coverUrl) {
        rec.cover = coverUrl;
      }
      if (Object.keys(parsedRatings).length > 0) {
        rec.ratings = parsedRatings;
      }
      if (safeExtUrl) {
        rec.ratingSourceUrl = safeExtUrl;
      }
      records[id] = rec;
      matched++;
    } else {
      const title = zh || en;
      const extraId = normPageId ? `notion-${normPageId.slice(0, 12)}` : `notion-${normalizeKey(title).slice(0, 20)}`;
      const rawPartition = getSelect(props["阅读分区"]);
      const partition = VALID_BOOK_PARTITIONS.has(rawPartition) ? rawPartition : "文学与人文";
      const author = getText(props["作者"]) || "作者待补充";
      const yearVal = getNumber(props["首次出版年份"]);
      const year = typeof yearVal === "number" && yearVal >= 1000 && yearVal <= 2100 ? Math.round(yearVal) : null;
      const series = getText(props["系列"]);
      const collectionSources = getMultiSelect(props["收藏来源"]);
      const versionScope = getText(props["版本与范围"]);

      const links = [];
      if (parsedRatings.douban?.url) {
        links.push({ label: "豆瓣读书", url: parsedRatings.douban.url, kind: "douban" });
      } else if (safeExtUrl && /douban\.com/i.test(safeExtUrl)) {
        links.push({ label: "豆瓣读书", url: safeExtUrl, kind: "douban" });
      } else {
        const fallbackDouban = `https://search.douban.com/book/subject_search?search_text=${encodeURIComponent(title)}`;
        if (parsedRatings.douban && !parsedRatings.douban.url) {
          parsedRatings.douban.url = fallbackDouban;
        }
        links.push({ label: "豆瓣搜索", url: fallbackDouban, kind: "douban" });
      }
      if (parsedRatings.goodreads?.url) {
        links.push({ label: "Goodreads", url: parsedRatings.goodreads.url, kind: "goodreads" });
      } else if (safeExtUrl && /goodreads\.com/i.test(safeExtUrl)) {
        links.push({ label: "Goodreads", url: safeExtUrl, kind: "goodreads" });
      }
      if (normPageId) {
        links.push({ label: "Notion 原页", url: `https://app.notion.com/p/${normPageId}`, kind: "notion" });
      }

      extraBooks.push({
        id: extraId,
        notionId: pageId,
        title,
        en: zh ? en : "",
        author,
        year,
        partition,
        tags,
        series,
        volume: null,
        shelf,
        collectionSources,
        versionScope,
        summary,
        ratings: parsedRatings,
        links,
        cover: coverUrl,
        match: null,
        initialRecord: {
          status,
          preference,
          favorite,
          rating,
          progress,
          progressText,
          review,
          reason,
          nextStep,
          updated,
        },
      });
    }
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, records, extraBooks },
    stats: { totalPages: (pages || []).length, matched, added: extraBooks.length, liked },
  };
}

export function transformMusicLibrary(pages, baseTracks, syncedAt) {
  const byNotionId = new Map();
  const byAppleId = new Map();
  const byId = new Set();
  const byTitleArtist = new Map();

  for (const track of baseTracks || []) {
    if (!track) continue;
    if (track.id) byId.add(track.id);
    if (track.notionId) byNotionId.set(normalizeUuid(track.notionId), track.id);
    if (track.appleId) byAppleId.set(String(track.appleId).trim(), track.id);
    if (track.title && track.artist) {
      byTitleArtist.set(`${normalizeKey(track.title)}::${normalizeKey(track.artist)}`, track.id);
    }
  }

  const records = {};
  const extraTracks = [];
  let matched = 0;
  let liked = 0;

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
    const normPageId = normalizeUuid(pageId);
    const title = getText(props["曲目"]);
    const artist = getText(props["艺人"]);
    if (!title && !artist) continue;

    const appleId = getText(props["Apple ID"]);
    let id = normPageId ? byNotionId.get(normPageId) || "" : "";
    if (!id && appleId) id = byAppleId.get(appleId) || "";
    if (!id && appleId && byId.has(`am-${appleId}`)) id = `am-${appleId}`;
    if (!id && title && artist) {
      id = byTitleArtist.get(`${normalizeKey(title)}::${normalizeKey(artist)}`) || "";
    }

    const status = getSelect(props["听歌状态"]) || "未表态";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const reason = getText(props["喜好理由"]).slice(0, 4000);
    const review = getText(props["听感随手记"]).slice(0, 12000);
    const tags = getMultiSelect(props["器乐与编排亮点"]);
    const guitarScore = getSelect(props["吉他谱联动"]);
    const playlistStatus = getSelect(props["歌单状态"]) || (id ? "All in 在列" : "手动补充");
    const updated = getUpdated(page) || syncedAt;

    const rec = {
      pageId,
      status,
      preference,
      favorite,
      rating,
      reason,
      review,
      tags,
      guitarScore,
      playlistStatus,
      updatedAt: updated,
    };

    if (favorite) liked++;

    if (id) {
      records[id] = rec;
      if (appleId) records[`aid:${appleId}`] = rec;
      matched++;
    } else {
      const extraId = appleId ? `am-${appleId}` : `notion-${normPageId || matched + extraTracks.length + 1}`;
      records[extraId] = rec;
      if (appleId) records[`aid:${appleId}`] = rec;
      const previewUrl = getUrl(props["试听链接"]);
      const appleUrl = getUrl(props["Apple Music 链接"]);
      const artwork = getUrl(props["封面链接"]);
      const trackObj = {
        id: extraId,
        appleId: appleId || extraId,
        notionId: pageId,
        index: getNumber(props["歌单序号"]),
        title,
        artist: artist || "未知艺人",
        album: getText(props["专辑"]),
        partition: getSelect(props["曲库分区"]) || "华语流行与民谣",
        language: getSelect(props["语种"]) || "国语",
        version: getSelect(props["歌曲版本"]) || "录音室版",
        playlistStatus,
        year: getNumber(props["发行年份"]),
        genre: getText(props["流派"]),
        durationSec: getNumber(props["时长（秒）"]) || 0,
        tags,
        guitarScore,
        previewUrl: isSafePublicReferenceUrl(previewUrl) ? previewUrl : "",
        appleUrl: isSafePublicReferenceUrl(appleUrl) ? appleUrl : "",
        artwork: isSafePublicReferenceUrl(artwork) ? artwork : "",
        bgColor: "#241d19",
        textColor1: "#f5efe6",
        initialRecord: rec,
      };
      extraTracks.push(trackObj);
    }
  }

  return {
    payload: { version: 1, source: "notion", syncedAt, records, extraTracks },
    stats: { totalPages: (pages || []).length, matched, added: extraTracks.length, liked },
  };
}

export function sanitizePublicEnglishPayload(payload) {
  const entries = Array.isArray(payload?.entries)
    ? payload.entries.map(({ pageId, updated, ...rest }) => ({
        ...rest,
        mastery: "待学",
      }))
    : [];
  return {
    version: payload?.version || 1,
    source: "notion-public-catalog",
    syncedAt: payload?.syncedAt || "",
    entries,
  };
}

export function sanitizePublicSpirePayload(payload) {
  const cards = {};
  for (const [id, card] of Object.entries(payload?.cards || {})) {
    if (!card || typeof card !== "object") continue;
    const { pageId, ...rest } = card;
    cards[id] = rest;
  }
  return {
    version: payload?.version || 1,
    source: "notion-public-catalog",
    syncedAt: payload?.syncedAt || "",
    cards,
  };
}

// ---------- Main CLI runner ----------

async function writeJson(filePath, data) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
}

const FLASHCARD_EN_THEME_MATCHERS = [
  { key: "snowy-treehouse", pageId: "43954584e153817884faddea46032d96", pattern: /snowy\s*treehouse|雪山树屋/i },
  { key: "steam-train", pageId: "43954584e15381a19316e2f1652de909", pattern: /steam\s*train|蒸汽火车/i },
  { key: "sky-island", pageId: "43954584e153810587cedd5a70b9ef3f", pattern: /sky\s*island|浮空岛/i },
  { key: "citywalk", pageId: "43954584e15381429b21d69f25266b52", pattern: /citywalk|漫步奇遇/i },
  { key: "thailand-trip", pageId: "43954584e1538115b036c28d5976a84c", pattern: /thailand|热带之旅/i },
  { key: "space-station", pageId: "43a54584e1538114b413f6ce19a5bf16", pattern: /space\s*station|空间站/i },
  { key: "deep-sea", pageId: "43a54584e15381749747f4a6217fcda9", pattern: /submarine|深海潜艇/i },
  { key: "dino-fossil", pageId: "43a54584e15381429abdc7cec42cd505", pattern: /dino\s*fossil|恐龙化石/i },
  { key: "robot-workshop", pageId: "43a54584e15381ae88a7ceda18388949", pattern: /robot\s*gadget|机器人维修/i },
  { key: "time-machine", pageId: "43a54584e1538161bc43cd716e9a4207", pattern: /time\s*machine|时光机/i },
  { key: "concert-night", pageId: "43a54584e1538148816ac86818296096", pattern: /mayday|stadium|演唱会/i },
  { key: "volcano-lava", pageId: "43c54584e15381e3bc71d29bcea52ea3", pattern: /volcano|火山岩浆/i },
  { key: "pirate-island", pageId: "43c54584e15381feb9ddfeac3cd91737", pattern: /pirate|海盗宝藏/i },
  { key: "arctic-polar", pageId: "43c54584e1538127ac8ff8a7547f0d18", pattern: /arctic|极地/i },
  { key: "treehouse-jungle", pageId: "43c54584e15381bcbfcefa51bcbf602b", pattern: /treehouse\s*jungle|森林树屋/i },
  { key: "candy-factory", pageId: "43c54584e15381a7942ecacf264b6f81", pattern: /candy\s*factory|甜品魔法/i },
  { key: "market-trip", pageId: "43f54584e15381bcae3ad41b9c90b157", pattern: /trip\s*to\s*the\s*market|超市小帮手/i },
  { key: "kitchen-chef", pageId: "43f54584e1538116b6fff8db214ecf41", pattern: /kitchen\s*chef|小厨房/i },
  { key: "farm-day", pageId: "43f54584e15381438701e559dd7970ac", pattern: /farm\s*day|小农场/i },
  { key: "fire-truck", pageId: "43f54584e15381e9aefcff561921b184", pattern: /fire\s*truck|消防车/i },
  { key: "rainy-day", pageId: "43f54584e1538103bbbfc4271566207c", pattern: /rainy\s*day|踩水坑/i },
];

function formatShanghaiMinute(isoStr) {
  const date = new Date(isoStr || Date.now());
  if (Number.isNaN(date.getTime())) return String(isoStr || "").slice(0, 16).replace("T", " ");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (t) => parts.find((p) => p.type === t)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

export function transformFlashcardsProgress(pages, syncedAt) {
  const learnedZh = [];
  const masteredZh = [];
  const learnedEn = [];
  const masteredEn = [];
  const seenZhL = new Set();
  const seenZhM = new Set();
  const seenEnL = new Set();
  const seenEnM = new Set();

  for (const page of pages || []) {
    const props = page?.properties || {};
    const moduleName = getSelect(props["学习模块"]);
    const isLearned = getCheckbox(props["已学习"]);
    const isMastered = getCheckbox(props["已掌握"]);
    if (!isLearned && !isMastered) continue;

    if (moduleName === "中文识字") {
      const coreText = getText(props["核心字"]);
      const chars = coreText.match(/[\u4e00-\u9fff]/g) || [];
      for (const ch of chars) {
        if ((isLearned || isMastered) && !seenZhL.has(ch)) {
          seenZhL.add(ch);
          learnedZh.push(ch);
        }
        if (isMastered && !seenZhM.has(ch)) {
          seenZhM.add(ch);
          masteredZh.push(ch);
        }
      }
      continue;
    }

    if (moduleName === "英文学习") {
      const cleanId = String(page?.id || "").replace(/-/g, "").toLowerCase();
      const titleText = `${getText(props["材料"])} ${getText(props["主题"])}`;
      const matched = FLASHCARD_EN_THEME_MATCHERS.find(
        (m) => (cleanId && m.pageId === cleanId) || m.pattern.test(titleText)
      );
      if (matched) {
        if ((isLearned || isMastered) && !seenEnL.has(matched.key)) {
          seenEnL.add(matched.key);
          learnedEn.push(matched.key);
        }
        if (isMastered && !seenEnM.has(matched.key)) {
          seenEnM.add(matched.key);
          masteredEn.push(matched.key);
        }
      }
    }
  }

  return {
    payload: {
      version: 1,
      updatedAt: formatShanghaiMinute(syncedAt),
      syncedAt,
      learnedZhChars: learnedZh,
      masteredZhChars: masteredZh,
      learnedEnThemes: learnedEn,
      masteredEnThemes: masteredEn,
    },
    stats: {
      totalPages: Array.isArray(pages) ? pages.length : 0,
      learnedZh: learnedZh.length,
      masteredZh: masteredZh.length,
      learnedEnThemes: learnedEn.length,
    },
  };
}

export function buildCatalogMeta({ syncedAt, succeeded = [], failed = [], previousMeta = null }) {
  const hasSuccess = succeeded.length > 0;
  const updatedAt = hasSuccess ? syncedAt : (previousMeta?.updatedAt || syncedAt);
  return {
    version: 1,
    updatedAt,
    checkedAt: syncedAt,
    cadence: "定时更新，可能延迟",
    status: hasSuccess ? (failed.length > 0 ? "partial" : "ok") : "fallback",
    syncedDashboards: succeeded,
  };
}

async function readJsonSafe(filePath) {
  try {
    return JSON.parse(await readFile(filePath, "utf8"));
  } catch {
    return null;
  }
}

async function runSync(siteDir = DEFAULT_SITE_DIR) {
  await mergeSteamAdditions(siteDir);
  const metaOut = path.join(siteDir, "shared", "catalog-meta.json");
  const prevMeta = await readJsonSafe(metaOut);
  const syncedAt = new Date().toISOString();
  const token = (process.env.NOTION_TOKEN || "").trim();
  if (!token) {
    console.log("[sync-notion] NOTION_TOKEN is not set; skipping Notion sync (existing static dashboards remain unchanged).");
    if (!prevMeta?.updatedAt) {
      await writeJson(metaOut, buildCatalogMeta({ syncedAt, succeeded: [], failed: [], previousMeta: prevMeta }));
    }
    return;
  }

  const catalogs = await loadCatalogs(siteDir);
  const succeeded = [];
  const failed = [];

  // Privacy boundary: personal state for cosmic, books, series, and steam is NEVER written to public Pages.
  // It is fetched strictly after Google Sign-In via the authenticated Cloud Run backend.
  // Only sanitized public reference catalogs (business-english terms without mastery, spire card reference) are published here.
  const jobs = [
    {
      name: "business-english",
      db: DATABASES.businessEnglish,
      outputs: [
        {
          label: "business-english (public catalog only)",
          out: path.join(siteDir, "business-english", "notion-entries.json"),
          transform: (pages) => {
            const { payload, stats } = transformEnglish(pages, syncedAt);
            return { payload: sanitizePublicEnglishPayload(payload), stats: { totalPages: stats.totalPages, matched: stats.matched } };
          },
        },
      ],
    },
    {
      name: "spire",
      db: DATABASES.spire,
      outputs: [
        {
          label: "spire (public card catalog)",
          out: path.join(siteDir, "spire", "notion-cards.json"),
          transform: (pages) => {
            const { payload, stats } = transformSpire(pages, catalogs.spireCards, syncedAt);
            return { payload: sanitizePublicSpirePayload(payload), stats };
          },
        },
      ],
    },
    {
      name: "flashcards",
      db: DATABASES.flashcards,
      outputs: [
        {
          label: "flashcards (desensitized learned progress)",
          out: path.join(siteDir, "flashcards", "notion-learned.json"),
          transform: (pages) => transformFlashcardsProgress(pages, syncedAt),
        },
      ],
    },
  ];

  for (const job of jobs) {
    try {
      const pages = await queryNotionCollection(token, job.db);
      for (const target of job.outputs) {
        const { payload, stats } = target.transform(pages);
        await writeJson(target.out, payload);
        console.log(`[sync-notion] ${target.label} (${job.db.label}): synced`, stats);
      }
      succeeded.push(job.name);
    } catch (err) {
      failed.push(job.name);
      const hint =
        err?.status === 404 || err?.status === 403
          ? ` — make sure "${job.db.label}" is shared with your Notion integration (Add connections).`
          : "";
      console.warn(`[sync-notion] WARN ${job.name} (${job.db.label}) failed: ${err.message}${hint}`);
    }
  }

  const meta = buildCatalogMeta({ syncedAt, succeeded, failed, previousMeta: prevMeta });
  await writeJson(metaOut, meta);

  console.log(`[sync-notion] Done: ${succeeded.length} succeeded, ${failed.length} failed (syncedAt=${syncedAt}, catalogUpdatedAt=${meta.updatedAt}).`);
  if (succeeded.length === 0 && failed.length > 0) {
    console.warn("[sync-notion] All Notion sync jobs failed; continuing Pages deployment with static fallbacks.");
  }
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  const siteDir = process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_SITE_DIR;
  runSync(siteDir).catch((err) => {
    console.warn("[sync-notion] Unexpected error:", err);
    process.exitCode = 0; // Never break Pages deployment on transient Notion API outage
  });
}
