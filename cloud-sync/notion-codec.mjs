export const NOTION_DATABASES = {
  books: {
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
  "business-english": {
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
};

export const DASHBOARD_TO_DB = {
  books: "books",
  cosmic: "books",
  series: "series",
  steam: "steam",
  "business-english": "business-english",
  spire: "spire",
  music: "music",
};

export const VALID_DASHBOARDS = Object.keys(DASHBOARD_TO_DB);

// ---------- Property Readers ----------

export function getText(prop) {
  if (!prop || typeof prop !== "object") return "";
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

export function getDate(prop) {
  if (!prop || typeof prop !== "object") return "";
  const raw = String(prop.date?.start || "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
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

export function normalizeUuid(id) {
  return String(id || "").replace(/-/g, "").toLowerCase().trim();
}

function clampRating10(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 10) return null;
  return Math.round(num * 100) / 100;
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
      if (safeUrl && /douban\.com/i.test(safeUrl)) entry.url = safeUrl;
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
      if (safeUrl && /goodreads\.com/i.test(safeUrl)) entry.url = safeUrl;
      ratings.goodreads = entry;
    }
  }

  return ratings;
}

// ---------- Property Writers ----------

export function chunkRichText(value, maxTotal = 12000, chunkSize = 1900) {
  const text = String(value ?? "").trim().slice(0, maxTotal);
  if (!text) return [];
  const chunks = [];
  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push({ type: "text", text: { content: text.slice(i, i + chunkSize) } });
  }
  return chunks;
}

export function richTextProp(value, maxTotal = 12000) {
  return { rich_text: chunkRichText(value, maxTotal) };
}

export function titleProp(value) {
  return { title: chunkRichText(value, 500, 500) };
}

export function selectProp(name) {
  const clean = String(name || "").trim();
  return { select: clean ? { name: clean } : null };
}

export function multiSelectProp(names, validSet = null) {
  const seen = new Set();
  const list = [];
  for (const raw of Array.isArray(names) ? names : []) {
    const clean = String(raw || "").trim();
    if (!clean || seen.has(clean)) continue;
    if (validSet && !validSet.has(clean)) continue;
    seen.add(clean);
    list.push({ name: clean });
  }
  return { multi_select: list };
}

export function numberProp(val) {
  if (val === null || val === undefined || val === "") return { number: null };
  const num = Number(val);
  return { number: Number.isFinite(num) ? num : null };
}

export function checkboxProp(val) {
  return { checkbox: Boolean(val) };
}

export function urlProp(val) {
  const clean = String(val || "").trim();
  if (!clean) return { url: null };
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return { url: clean };
    }
  } catch {
    // invalid URL ignored
  }
  return { url: null };
}

export function normalizeIsoDate(val) {
  const clean = String(val ?? "").trim();
  if (!clean) return "";
  const match = clean.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return "";
  const iso = match[1];
  const parsed = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(parsed) ? "" : iso;
}

export function dateProp(val) {
  const clean = normalizeIsoDate(val);
  return { date: clean ? { start: clean } : null };
}

// ---------- Constants & Mappings ----------

const BOOK_STATUS_TO_FRONT = {
  已读: "read",
  阅读中: "reading",
  想读: "want",
  搁置: "paused",
  未确认: "unknown",
};

const BOOK_STATUS_TO_NOTION = {
  read: "已读",
  reading: "阅读中",
  want: "想读",
  paused: "搁置",
  unknown: "未确认",
};

const COSMIC_STATUS_TO_FRONT = {
  已读: "read",
  阅读中: "reading",
  想读: "unread",
  搁置: "unread",
  未确认: "unknown",
};

const COSMIC_STATUS_TO_NOTION = {
  read: "已读",
  reading: "阅读中",
  unread: "想读",
  unknown: "未确认",
};

const VALID_PREFERENCES = new Set(["喜欢", "一般", "不喜欢"]);

const VALID_BOOK_PARTITIONS = new Set([
  "科幻",
  "悬疑与推理",
  "历史与历史小说",
  "文学与人文",
  "非虚构",
]);

const SERIES_STATUS_TO_FRONT = {
  已看完: "watched",
  观看中: "watching",
  待看: "queue",
  未确认: "none",
  弃剧: "dropped",
};

const SERIES_STATUS_TO_NOTION = {
  watched: "已看完",
  watching: "观看中",
  queue: "待看",
  none: "未确认",
  dropped: "弃剧",
};

const VALID_GAME_STATUSES = new Set(["未确认", "未玩", "游玩中", "已通关", "搁置", "已玩"]);
const PLAYED_GAME_STATUSES = new Set(["已玩", "游玩中", "已通关", "搁置"]);

const VALID_MASTERY = new Set(["待学", "复习中", "已掌握"]);
const VALID_ENGLISH_COLLECTIONS = new Set(["MD&A", "继承之战"]);

const VALID_MUSIC_STATUSES = new Set(["未表态", "常听循环", "在听", "待听", "暂别"]);
const VALID_MUSIC_PLAYLIST_STATUSES = new Set(["All in 在列", "推荐池收录", "已移出歌单", "手动补充"]);
const VALID_MUSIC_PARTITIONS = new Set([
  "华语青春摇滚",
  "华语流行与民谣",
  "欧美流行与律动",
  "欧美摇滚与另类",
  "英文说唱",
  "日韩与原声器乐",
]);
const VALID_MUSIC_LANGUAGES = new Set(["国语", "粤语", "英语", "日语", "韩语", "纯音乐"]);
const VALID_MUSIC_VERSIONS = new Set(["录音室版", "Live 现场", "重录/新版", "Acoustic/翻唱"]);
const VALID_MUSIC_GUITAR = new Set(["", "弹唱谱", "指弹谱", "弹唱+指弹"]);
const VALID_MUSIC_TAGS = new Set([
  "乐队合奏",
  "吉他 Solo",
  "贝斯律动",
  "弦乐编排",
  "鼓点/律动",
  "人声张力",
  "现场 Live",
  "HiFi 试音参考",
]);

const SPIRE_KIND_TO_NUM = {
  核心卡: 0,
  共用卡: 1,
  条件卡: 2,
  稀缺卡: 3,
  基础牌: 4,
};

const SPIRE_NUM_TO_KIND = ["核心卡", "共用卡", "条件卡", "稀缺卡", "基础牌"];

const SPIRE_ROLE_PATHS = {
  defect: ["球组集中", "状态转化", "零费回收"],
  necrobinder: ["奥斯提", "灾厄", "灵魂循环", "虚无"],
};

const SPIRE_RANKS = new Set(["S", "A", "B", "C", "—"]);

function parseSpireCost(raw) {
  const text = String(raw ?? "").trim().toUpperCase();
  if (!text) return undefined;
  if (text === "X") return "X";
  if (/^\d{1,2}$/.test(text)) return Number(text);
  return undefined;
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

// ---------- Read Transformers (Notion pages -> Frontend payload + pageIndex) ----------

export function transformDashboard(dashboard, pages, catalogIndex, syncedAt) {
  switch (dashboard) {
    case "books":
      return transformBooksLibrary(pages, catalogIndex.books || [], syncedAt);
    case "music":
      return transformMusicLibrary(pages, catalogIndex.music || [], syncedAt);
    case "cosmic":
      return transformCosmic(pages, catalogIndex.cosmic || [], syncedAt);
    case "series":
      return transformSeries(pages, catalogIndex.series || [], syncedAt);
    case "steam":
      return transformSteam(pages, catalogIndex.steam || [], syncedAt);
    case "business-english":
      return transformEnglish(pages, syncedAt);
    case "spire":
      return transformSpire(pages, catalogIndex.spire || [], syncedAt);
    default:
      throw new Error(`Unsupported dashboard: ${dashboard}`);
  }
}

function transformBooksLibrary(pages, baseBooks, syncedAt) {
  const byNotionId = new Map();
  const byId = new Set();
  const byTitle = new Map();

  for (const book of baseBooks) {
    if (book.id) byId.add(book.id);
    if (book.notionId) byNotionId.set(normalizeUuid(book.notionId), book.id);
    if (book.title) byTitle.set(normalizeKey(book.title), book.id);
    if (book.en) byTitle.set(normalizeKey(book.en), book.id);
  }

  const records = {};
  const extraBooks = [];
  const pageIndex = new Map();
  const pageByTitle = new Map();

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
    const status = BOOK_STATUS_TO_FRONT[rawStatus] || "unknown";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const progressText = getText(props["当前进度"]).slice(0, 2000);
    const progress = status === "read" ? 100 : status === "reading" ? parsePercent(progressText) : 0;
    const review = getText(props["读后感"]).slice(0, 12000);
    const reason = getText(props["喜好理由"]).slice(0, 4000);
    const nextStep = getText(props["下一步"]).slice(0, 1000);
    const shelf = getText(props["书架位置"]).slice(0, 80);
    const collectionSources = getMultiSelect(props["收藏来源"]);
    const versionScope = getText(props["版本与范围"]).slice(0, 400);
    const tags = getMultiSelect(props["题材标签"]);
    const summary = getText(props["无剧透简介"]).slice(0, 1000);
    const coverFiles = Array.isArray(props["封面"]?.files) ? props["封面"].files : [];
    const rawCoverUrl = coverFiles[0]?.external?.url || coverFiles[0]?.file?.url || "";
    const coverUrl = /^https:\/\//i.test(rawCoverUrl) ? rawCoverUrl.trim() : "";
    const extText = getText(props["外部评分原文"]);
    const extUrl = getUrl(props["评分出处"]);
    const parsedRatings = parseExternalRatings(extText, extUrl);
    const safeExtUrl = isSafePublicReferenceUrl(extUrl) ? extUrl : "";
    const startDate = getDate(props["开始日期"]);
    const endDate = getDate(props["结束日期"]);
    const lastExperienceDate = getDate(props["上次体验"]);
    const updated = getUpdated(page) || syncedAt;

    const meta = { pageId, rawStatus, rawPreference: preference, rawProgress: progressText, rawReason: reason, title: zh || en };
    if (zh) pageByTitle.set(normalizeKey(zh), meta);
    if (en) pageByTitle.set(normalizeKey(en), meta);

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
        collectionSources,
        versionScope,
        tags,
        summary,
        startDate,
        endDate,
        lastExperienceDate,
        updated,
      };
      if (coverUrl) rec.cover = coverUrl;
      if (Object.keys(parsedRatings).length > 0) rec.ratings = parsedRatings;
      if (safeExtUrl) rec.ratingSourceUrl = safeExtUrl;
      records[id] = rec;
      pageIndex.set(id, meta);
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
        if (parsedRatings.douban && !parsedRatings.douban.url) parsedRatings.douban.url = fallbackDouban;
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
          pageId,
          status,
          preference,
          favorite,
          rating,
          progress,
          progressText,
          review,
          reason,
          nextStep,
          shelf,
          startDate,
          endDate,
          lastExperienceDate,
          updated,
        },
      });
      pageIndex.set(extraId, meta);
      if (rawSiteId) pageIndex.set(rawSiteId, meta);
    }
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, records, extraBooks },
    pageIndex,
    pageByTitle,
  };
}

function transformCosmic(pages, catalogBooks, syncedAt) {
  const knownIds = new Set(catalogBooks.map((b) => b.id));
  const byTitle = new Map();
  for (const book of catalogBooks) {
    if (book.title) byTitle.set(normalizeKey(book.title), book.id);
    if (book.en) byTitle.set(normalizeKey(book.en), book.id);
  }

  const records = {};
  const pageIndex = new Map();
  const pageByTitle = new Map();

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
    const rawId = getText(props["历史站点书目 ID"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);
    const rawStatus = getSelect(props["阅读状态"]);
    const preference = getSelect(props["快捷喜好"]);
    const progressText = getText(props["当前进度"]);
    const rawReason = getText(props["喜好理由"]);
    const meta = { pageId, rawStatus, rawPreference: preference, rawProgress: progressText, rawReason, title: zh || en };
    if (zh) pageByTitle.set(normalizeKey(zh), meta);
    if (en) pageByTitle.set(normalizeKey(en), meta);

    let id = knownIds.has(rawId) ? rawId : "";
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";
    if (!id) continue;

    const status = COSMIC_STATUS_TO_FRONT[rawStatus] || "unknown";
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"])) ?? 0;
    const progress = status === "read" ? 100 : status === "reading" ? parsePercent(progressText) : 0;
    const reviewOnly = getText(props["读后感"]).slice(0, 12000);
    // Use 读后感 directly when present; fall back to joined note only for display when 读后感 is empty
    const review = reviewOnly || joinUniqueNotes([rawReason], 12000);
    const startDate = getDate(props["开始日期"]);
    const endDate = getDate(props["结束日期"]);
    const lastExperienceDate = getDate(props["上次体验"]);

    records[id] = {
      pageId,
      status,
      favorite,
      preference,
      rating,
      progress,
      review,
      startDate,
      endDate,
      lastExperienceDate,
      updated: getUpdated(page) || syncedAt,
    };
    pageIndex.set(id, meta);
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, records },
    pageIndex,
    pageByTitle,
  };
}

function isSafeNotionPrivateUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(String(url).trim());
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "app.notion.com" || host === "notion.so" || host === "www.notion.so" || host.endsWith(".notion.site");
  } catch {
    return false;
  }
}

export function parseNotionGuitarLinksProp(prop, defaultLabel = "Notion 曲谱") {
  if (!prop || typeof prop !== "object") return [];
  const results = [];
  const seen = new Set();

  const pushLink = (label, url) => {
    const cleanUrl = String(url || "").trim();
    if (!isSafeNotionPrivateUrl(cleanUrl) || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    results.push({
      label: String(label || defaultLabel).trim() || defaultLabel,
      url: cleanUrl,
    });
  };

  if (prop.type === "url" || typeof prop.url === "string") {
    pushLink(defaultLabel, prop.url);
    return results;
  }

  if (prop.type === "relation" || Array.isArray(prop.relation)) {
    const rels = Array.isArray(prop.relation) ? prop.relation : [];
    rels.forEach((rel, idx) => {
      const norm = normalizeUuid(rel?.id);
      if (norm) {
        pushLink(rels.length > 1 ? `${defaultLabel} #${idx + 1}` : defaultLabel, `https://app.notion.com/p/${norm}`);
      }
    });
    return results;
  }

  const runs = Array.isArray(prop.rich_text) ? prop.rich_text : [];
  let pendingPrefix = "";
  for (const run of runs) {
    if (run?.href && isSafeNotionPrivateUrl(run.href)) {
      const rawLabel = String(run.plain_text || "").trim();
      const cleanedPrefix = pendingPrefix
        .replace(/[|｜:：\-–—\s]+$/, "")
        .trim();
      const isGeneric = !rawLabel || /^untitled$/i.test(rawLabel) || /^https:\/\//i.test(rawLabel);
      const finalLabel = isGeneric ? cleanedPrefix || defaultLabel : rawLabel;
      pushLink(finalLabel, run.href);
      pendingPrefix = "";
      continue;
    }
    const text = String(run?.plain_text || "");
    if (text.includes("\n")) {
      pendingPrefix = text.slice(text.lastIndexOf("\n") + 1);
    } else {
      pendingPrefix += text;
    }
  }

  const fullText = runs.map((r) => r?.plain_text || "").join("").trim();
  if (fullText) {
    for (const rawLine of fullText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const pipeIdx = line.indexOf("|");
      if (pipeIdx > 0) {
        const label = line.slice(0, pipeIdx).trim();
        const urlPart = line.slice(pipeIdx + 1).trim();
        pushLink(label, urlPart);
        continue;
      }
      const mdMatch = line.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/);
      if (mdMatch) {
        pushLink(mdMatch[1], mdMatch[2]);
        continue;
      }
      const urlMatch = line.match(/https:\/\/[^\s<>()]+/);
      if (urlMatch) {
        const prefix = line.slice(0, urlMatch.index).replace(/[:：\-–—]+$/, "").trim();
        pushLink(prefix || defaultLabel, urlMatch[0]);
      }
    }
  }

  return results;
}

function transformMusicLibrary(pages, baseTracks, syncedAt) {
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
  const pageIndex = new Map();
  const pageByTitle = new Map();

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

    const rawStatus = getSelect(props["听歌状态"]);
    const status = VALID_MUSIC_STATUSES.has(rawStatus) ? rawStatus : "未表态";
    const preference = getSelect(props["快捷喜好"]);
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const reason = getText(props["喜好理由"]).slice(0, 4000);
    const review = getText(props["听感随手记"]).slice(0, 12000);
    const recommendCue = getText(props["推荐线索"]).slice(0, 2000);
    const tags = getMultiSelect(props["器乐与编排亮点"]);
    const guitarScore = getSelect(props["吉他谱联动"]);
    const strumLinks = parseNotionGuitarLinksProp(props["弹唱谱链接"], "弹唱谱");
    const fingerLinks = parseNotionGuitarLinksProp(props["指弹谱链接"], "指弹谱");
    const guitarNote = getText(props["吉他谱备注"]).slice(0, 600);
    const guitarLinks =
      strumLinks.length || fingerLinks.length || guitarNote
        ? { strum: strumLinks, finger: fingerLinks, note: guitarNote }
        : null;
    const playlistStatus = getSelect(props["歌单状态"]) || (id ? "All in 在列" : "手动补充");
    const updatedAt = getUpdated(page) || syncedAt;

    const meta = {
      pageId,
      rawStatus,
      rawPreference: preference,
      rawRating: rating,
      rawReason: reason,
      rawReview: review,
      title,
      artist,
      appleId,
      updatedAt,
    };
    if (title && artist) {
      pageByTitle.set(`${normalizeKey(title)}::${normalizeKey(artist)}`, meta);
    }
    if (title && !pageByTitle.has(normalizeKey(title))) {
      pageByTitle.set(normalizeKey(title), meta);
    }

    const rec = {
      pageId,
      status,
      preference,
      favorite,
      rating,
      reason,
      review,
      recommendCue,
      tags,
      guitarScore,
      ...(guitarLinks ? { guitarLinks } : {}),
      playlistStatus,
      updated: updatedAt,
      updatedAt,
    };

    if (id) {
      records[id] = rec;
      pageIndex.set(id, meta);
      if (appleId) {
        records[`aid:${appleId}`] = rec;
        pageIndex.set(`aid:${appleId}`, meta);
      }
    } else {
      const extraId = appleId ? `am-${appleId}` : `notion-${normPageId || extraTracks.length + 1}`;
      records[extraId] = rec;
      pageIndex.set(extraId, meta);
      if (appleId) {
        records[`aid:${appleId}`] = rec;
        pageIndex.set(`aid:${appleId}`, meta);
      }
      const previewUrl = getUrl(props["试听链接"]);
      const appleUrl = getUrl(props["Apple Music 链接"]);
      const artwork = getUrl(props["封面链接"]);
      extraTracks.push({
        id: extraId,
        appleId: appleId || extraId,
        notionId: pageId,
        index: getNumber(props["歌单序号"]),
        title,
        artist: artist || "未知艺人",
        album: getText(props["专辑"]),
        partition: VALID_MUSIC_PARTITIONS.has(getSelect(props["曲库分区"]))
          ? getSelect(props["曲库分区"])
          : "华语流行与民谣",
        language: VALID_MUSIC_LANGUAGES.has(getSelect(props["语种"]))
          ? getSelect(props["语种"])
          : "国语",
        version: VALID_MUSIC_VERSIONS.has(getSelect(props["歌曲版本"]))
          ? getSelect(props["歌曲版本"])
          : "录音室版",
        playlistStatus,
        year: getNumber(props["发行年份"]),
        genre: getText(props["流派"]),
        durationSec: getNumber(props["时长（秒）"]) || 0,
        tags,
        guitarScore,
        recommendCue,
        previewUrl: isSafePublicReferenceUrl(previewUrl) ? previewUrl : "",
        appleUrl: isSafePublicReferenceUrl(appleUrl) ? appleUrl : "",
        artwork: isSafePublicReferenceUrl(artwork) ? artwork : "",
        bgColor: "#241d19",
        textColor1: "#f5efe6",
        initialRecord: rec,
      });
    }
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, records, extraTracks },
    pageIndex,
    pageByTitle,
  };
}

function transformSeries(pages, catalogShows, syncedAt) {
  const knownIds = new Set(catalogShows.map((s) => s.imdbId));
  const byTitle = new Map();
  for (const show of catalogShows) {
    if (show.zh) byTitle.set(normalizeKey(show.zh), show.imdbId);
    if (show.en) byTitle.set(normalizeKey(show.en), show.imdbId);
  }

  const records = {};
  const extraShows = [];
  const pageIndex = new Map();
  const pageByTitle = new Map();

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
    const normPageId = normalizeUuid(pageId);
    const imdbId = getText(props["IMDb ID"]);
    const zh = getText(props["中文名"]);
    const en = getText(props["英文名"]);
    if (!zh && !en) continue;

    let id = knownIds.has(imdbId) ? imdbId : "";
    if (!id && zh) id = byTitle.get(normalizeKey(zh)) || "";
    if (!id && en) id = byTitle.get(normalizeKey(en)) || "";

    const rawStatus = getSelect(props["观看状态"]);
    const preference = getSelect(props["快捷喜好"]);
    const progressText = getText(props["当前进度"]).slice(0, 2000);
    const reasonText = getText(props["喜好理由"]).slice(0, 4000);
    const nextStep = getText(props["下一步"]).slice(0, 1000);
    const status = SERIES_STATUS_TO_FRONT[rawStatus] || "none";
    const favorite = preference === "喜欢";
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const lastExperienceDate = getDate(props["上次体验"]);
    const updated = getUpdated(page) || syncedAt;

    const meta = {
      pageId,
      rawStatus,
      rawPreference: preference,
      rawProgress: progressText,
      rawReason: reasonText,
      title: zh || en,
    };
    if (zh) pageByTitle.set(normalizeKey(zh), meta);
    if (en) pageByTitle.set(normalizeKey(en), meta);

    const rec = {
      pageId,
      status,
      favorite,
      preference,
      rating,
      progress: progressText,
      reason: reasonText,
      note: reasonText,
      nextStep,
      lastExperienceDate,
      updated,
    };

    if (id) {
      records[id] = rec;
      pageIndex.set(id, meta);
    } else {
      const title = zh || en;
      const validImdb = /^tt\d{5,}$/i.test(imdbId) ? imdbId.toLowerCase() : "";
      const extraId =
        validImdb ||
        (normPageId ? `notion-${normPageId.slice(0, 12)}` : `notion-${normalizeKey(title).slice(0, 20)}`);
      const seasonsVal = getNumber(props["季数"]);
      const seasons = typeof seasonsVal === "number" && seasonsVal >= 1 ? Math.round(seasonsVal) : 1;
      const form = getSelect(props["形式"]);
      const limited = form === "限定剧";
      const finished = getCheckbox(props["完结"]);
      const genres = getMultiSelect(props["类型"]);
      const themes = getText(props["主题"])
        .split(/[、,，/]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const summary = getText(props["简介"]).slice(0, 1000);
      const imdbScore = clampRating10(getNumber(props["IMDb（历史）"]));
      const first = String(props["首播日期"]?.date?.start || "").trim();
      const finalStart = String(props["最终季开播"]?.date?.start || "").trim();
      const finalEnd = String(props["最终季完结"]?.date?.start || "").trim();
      const rawSource = getUrl(props["IMDb 来源"]) || getUrl(props["来源"]);
      const source = isSafePublicReferenceUrl(rawSource) ? rawSource : "";

      extraShows.push({
        imdbId: extraId,
        realImdbId: validImdb,
        notionId: pageId,
        isExtra: true,
        zh: title,
        en: zh ? en : "",
        imdb: imdbScore,
        seasons,
        limited,
        finished,
        genres,
        themes,
        summary,
        first,
        finalStart,
        finalEnd,
        source,
      });
      records[extraId] = rec;
      pageIndex.set(extraId, meta);
    }
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, records, extraShows },
    pageIndex,
    pageByTitle,
  };
}

function transformSteam(pages, steamGames, syncedAt) {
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
  const pageIndex = new Map();
  const pageByTitle = new Map();

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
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

    const rawStatus = getSelect(props["游戏状态"]);
    const preference = getSelect(props["快捷喜好"]);
    const legacyLike = getCheckbox(props["喜欢"]);
    const meta = { pageId, rawStatus, rawPreference: preference, legacyLike, title: title || zh || en };
    if (title) pageByTitle.set(normalizeKey(title), meta);
    if (zh) pageByTitle.set(normalizeKey(zh), meta);
    if (en) pageByTitle.set(normalizeKey(en), meta);
    if (!id) continue;

    const done = rawStatus === "已通关";
    const played = done || PLAYED_GAME_STATUSES.has(rawStatus);
    const isLiked = preference ? preference === "喜欢" : legacyLike;
    const rating = clampRating10(getNumber(props["个人评分（10分）"]));
    const progress = getText(props["当前进度"]).slice(0, 2000);
    const reason = getText(props["喜好理由"]).slice(0, 4000);
    const lastExperienceDate = getDate(props["上次体验"]);

    records[id] = {
      pageId,
      played,
      done,
      liked: isLiked,
      status: rawStatus || "未确认",
      preference,
      rating,
      progress,
      reason,
      lastExperienceDate,
      updated: getUpdated(page) || syncedAt,
    };
    pageIndex.set(id, meta);
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, records },
    pageIndex,
    pageByTitle,
  };
}

function transformEnglish(pages, syncedAt) {
  const entries = [];
  const pageIndex = new Map();
  const pageByTitle = new Map();

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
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
    const updated = getUpdated(page) || syncedAt;

    const item = { pageId, term, meaning, group, collection, ref, usage, example, mastery, updated };
    if (source) item.source = source;
    entries.push(item);

    const compositeKey = `${collection}:${normalizeKey(term)}`;
    const meta = { pageId, rawMastery: mastery, term, collection };
    pageIndex.set(pageId, meta);
    pageIndex.set(normalizeUuid(pageId), meta);
    pageIndex.set(compositeKey, meta);
    pageByTitle.set(normalizeKey(term), meta);
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, entries },
    pageIndex,
    pageByTitle,
  };
}

function transformSpire(pages, spireCards, syncedAt) {
  const byId = new Map(spireCards.map((c) => [c.id, c]));
  const byTitle = new Map();
  for (const card of spireCards) {
    if (card.name) byTitle.set(`${card.role}:${normalizeKey(card.name)}`, card.id);
    if (card.en) byTitle.set(`${card.role}:${normalizeKey(card.en)}`, card.id);
  }

  const cards = {};
  const pageIndex = new Map();
  const pageByTitle = new Map();

  for (const page of pages || []) {
    const props = page.properties || {};
    const pageId = String(page.id || "").trim();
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
    const meta = { pageId, role: baseCard.role, name };
    pageIndex.set(id, meta);
    if (name) pageByTitle.set(`${baseCard.role}:${normalizeKey(name)}`, meta);

    const update = { pageId };
    const rank = getText(props["抓取等级"]);
    if (SPIRE_RANKS.has(rank)) update.rank = rank;

    const kindLabel = getSelect(props["抓取分类"]);
    if (Object.hasOwn(SPIRE_KIND_TO_NUM, kindLabel)) update.kind = SPIRE_KIND_TO_NUM[kindLabel];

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

    update.updated = getUpdated(page) || syncedAt;
    cards[id] = update;
  }

  return {
    payload: { version: 1, source: "notion-live", syncedAt, cards },
    pageIndex,
    pageByTitle,
  };
}

// ---------- Write Patch Builders (Partial, non-clobbering) ----------

function stripSeriesAutoPrefixes(note, existingMeta = {}) {
  let cleaned = String(note ?? "").trim();
  if (!cleaned) return "";
  if (cleaned.startsWith("状态：弃剧")) {
    cleaned = cleaned.replace(/^状态：弃剧\s*/, "").trim();
  }
  if (existingMeta.rawProgress) {
    const prefix = `进度：${existingMeta.rawProgress}`;
    if (cleaned.startsWith(prefix)) {
      cleaned = cleaned.slice(prefix.length).trim();
    }
  }
  return cleaned;
}

export function buildNotionPatch(dashboard, patch, existingMeta = {}) {
  if (!patch || typeof patch !== "object") {
    throw new Error("patch must be an object");
  }
  const properties = {};

  if (dashboard === "books") {
    if (Object.hasOwn(patch, "status") && Object.hasOwn(BOOK_STATUS_TO_NOTION, patch.status)) {
      properties["阅读状态"] = selectProp(BOOK_STATUS_TO_NOTION[patch.status]);
    }
    if (Object.hasOwn(patch, "preference")) {
      const pref = String(patch.preference || "").trim();
      properties["快捷喜好"] = selectProp(VALID_PREFERENCES.has(pref) ? pref : "");
    } else if (Object.hasOwn(patch, "favorite")) {
      if (patch.favorite === true) {
        properties["快捷喜好"] = selectProp("喜欢");
      } else if (existingMeta.rawPreference === "喜欢" || !existingMeta.rawPreference) {
        properties["快捷喜好"] = selectProp("");
      }
    }
    if (Object.hasOwn(patch, "rating")) {
      properties["个人评分（10分）"] = numberProp(clampRating10(patch.rating));
    }
    if (Object.hasOwn(patch, "progressText")) {
      properties["当前进度"] = richTextProp(patch.progressText, 2000);
    } else if (Object.hasOwn(patch, "progress")) {
      const p = Number(patch.progress);
      if (Number.isFinite(p) && p > 0 && p < 100) {
        properties["当前进度"] = richTextProp(`${Math.round(p)}%`, 2000);
      } else if (p === 0 && patch.status !== "reading") {
        properties["当前进度"] = richTextProp("", 2000);
      }
    }
    if (Object.hasOwn(patch, "review")) {
      properties["读后感"] = richTextProp(patch.review, 12000);
    }
    if (Object.hasOwn(patch, "reason")) {
      properties["喜好理由"] = richTextProp(patch.reason, 4000);
    }
    if (Object.hasOwn(patch, "nextStep")) {
      properties["下一步"] = richTextProp(patch.nextStep, 1000);
    }
    if (Object.hasOwn(patch, "shelf")) {
      properties["书架位置"] = richTextProp(patch.shelf, 80);
    }
    if (Object.hasOwn(patch, "summary")) {
      properties["无剧透简介"] = richTextProp(patch.summary, 1000);
    }
    if (Object.hasOwn(patch, "startDate")) {
      properties["开始日期"] = dateProp(patch.startDate);
    }
    if (Object.hasOwn(patch, "endDate")) {
      properties["结束日期"] = dateProp(patch.endDate);
    }
    if (Object.hasOwn(patch, "lastExperienceDate")) {
      properties["上次体验"] = dateProp(patch.lastExperienceDate);
    }
    return properties;
  }

  if (dashboard === "cosmic") {
    if (Object.hasOwn(patch, "status") && Object.hasOwn(COSMIC_STATUS_TO_NOTION, patch.status)) {
      // Preserve Notion 搁置 when cosmic sends unread and Notion already had 搁置
      const target =
        patch.status === "unread" && existingMeta.rawStatus === "搁置"
          ? "搁置"
          : COSMIC_STATUS_TO_NOTION[patch.status];
      properties["阅读状态"] = selectProp(target);
    }
    if (Object.hasOwn(patch, "favorite")) {
      if (patch.favorite === true) {
        properties["快捷喜好"] = selectProp("喜欢");
      } else if (existingMeta.rawPreference === "喜欢" || !existingMeta.rawPreference) {
        properties["快捷喜好"] = selectProp("");
      }
    }
    if (Object.hasOwn(patch, "rating")) {
      const num = Number(patch.rating);
      properties["个人评分（10分）"] = numberProp(num > 0 ? clampRating10(num) : null);
    }
    if (Object.hasOwn(patch, "progress")) {
      const p = Number(patch.progress);
      if (patch.status === "reading" && Number.isFinite(p) && p > 0) {
        properties["当前进度"] = richTextProp(`${Math.min(99, Math.round(p))}%`, 2000);
      } else if (patch.status === "read" || p === 0) {
        if (existingMeta.rawProgress && /^\d{1,3}%$/.test(existingMeta.rawProgress.trim())) {
          properties["当前进度"] = richTextProp("", 2000);
        }
      }
    }
    if (Object.hasOwn(patch, "review")) {
      properties["读后感"] = richTextProp(patch.review, 12000);
    }
    if (Object.hasOwn(patch, "startDate")) {
      properties["开始日期"] = dateProp(patch.startDate);
    }
    if (Object.hasOwn(patch, "endDate")) {
      properties["结束日期"] = dateProp(patch.endDate);
    }
    if (Object.hasOwn(patch, "lastExperienceDate")) {
      properties["上次体验"] = dateProp(patch.lastExperienceDate);
    }
    return properties;
  }

  if (dashboard === "series") {
    if (Object.hasOwn(patch, "status") && Object.hasOwn(SERIES_STATUS_TO_NOTION, patch.status)) {
      properties["观看状态"] = selectProp(SERIES_STATUS_TO_NOTION[patch.status]);
    }
    if (Object.hasOwn(patch, "preference")) {
      const pref = String(patch.preference || "").trim();
      properties["快捷喜好"] = selectProp(VALID_PREFERENCES.has(pref) ? pref : "");
    } else if (Object.hasOwn(patch, "favorite")) {
      if (patch.favorite === true) {
        properties["快捷喜好"] = selectProp("喜欢");
      } else if (existingMeta.rawPreference === "喜欢" || !existingMeta.rawPreference) {
        properties["快捷喜好"] = selectProp("");
      }
    }
    if (Object.hasOwn(patch, "rating")) {
      properties["个人评分（10分）"] = numberProp(clampRating10(patch.rating));
    }
    if (Object.hasOwn(patch, "reason")) {
      properties["喜好理由"] = richTextProp(patch.reason, 4000);
    } else if (Object.hasOwn(patch, "note")) {
      properties["喜好理由"] = richTextProp(stripSeriesAutoPrefixes(patch.note, existingMeta), 4000);
    }
    if (Object.hasOwn(patch, "progress")) {
      properties["当前进度"] = richTextProp(patch.progress, 2000);
    }
    if (Object.hasOwn(patch, "nextStep")) {
      properties["下一步"] = richTextProp(patch.nextStep, 1000);
    }
    if (Object.hasOwn(patch, "lastExperienceDate")) {
      properties["上次体验"] = dateProp(patch.lastExperienceDate);
    }
    return properties;
  }

  if (dashboard === "steam") {
    const touchedKey = patch.changedKey; // optional: "played" | "done" | "liked"
    const updateStatus = !touchedKey || touchedKey === "played" || touchedKey === "done" || Object.hasOwn(patch, "status");
    const updateLiked = !touchedKey || touchedKey === "liked" || Object.hasOwn(patch, "preference");

    if (updateStatus) {
      if (Object.hasOwn(patch, "status") && VALID_GAME_STATUSES.has(patch.status)) {
        properties["游戏状态"] = selectProp(patch.status);
      } else if (Object.hasOwn(patch, "played") || Object.hasOwn(patch, "done")) {
        const done = Boolean(patch.done);
        const played = done || Boolean(patch.played);
        if (done) {
          properties["游戏状态"] = selectProp("已通关");
        } else if (played) {
          const keep = existingMeta.rawStatus === "游玩中" || existingMeta.rawStatus === "搁置"
            ? existingMeta.rawStatus
            : "已玩";
          properties["游戏状态"] = selectProp(keep);
        } else {
          properties["游戏状态"] = selectProp("未确认");
        }
      }
    }

    if (updateLiked) {
      if (Object.hasOwn(patch, "preference")) {
        const pref = String(patch.preference || "").trim();
        properties["快捷喜好"] = selectProp(VALID_PREFERENCES.has(pref) ? pref : "");
        properties["喜欢"] = checkboxProp(pref === "喜欢");
      } else if (Object.hasOwn(patch, "liked")) {
        const liked = Boolean(patch.liked);
        if (liked) {
          properties["快捷喜好"] = selectProp("喜欢");
          properties["喜欢"] = checkboxProp(true);
        } else {
          if (existingMeta.rawPreference === "喜欢" || !existingMeta.rawPreference) {
            properties["快捷喜好"] = selectProp("");
          }
          properties["喜欢"] = checkboxProp(false);
        }
      }
    }

    if (Object.hasOwn(patch, "rating")) {
      properties["个人评分（10分）"] = numberProp(clampRating10(patch.rating));
    }
    if (Object.hasOwn(patch, "progress")) {
      properties["当前进度"] = richTextProp(patch.progress, 2000);
    }
    if (Object.hasOwn(patch, "reason")) {
      properties["喜好理由"] = richTextProp(patch.reason, 4000);
    }
    if (Object.hasOwn(patch, "lastExperienceDate")) {
      properties["上次体验"] = dateProp(patch.lastExperienceDate);
    }
    return properties;
  }

  if (dashboard === "business-english") {
    if (Object.hasOwn(patch, "mastery")) {
      const m = String(patch.mastery || "").trim();
      if (!VALID_MASTERY.has(m)) {
        throw new Error(`Invalid mastery value: ${m}`);
      }
      properties["掌握状态"] = selectProp(m);
    }
    if (Object.hasOwn(patch, "meaning")) {
      properties["中文释义"] = richTextProp(patch.meaning, 1000);
    }
    if (Object.hasOwn(patch, "group")) {
      const g = String(patch.group || "").trim();
      if (g) {
        properties["主题分类"] = selectProp(g);
        properties["主题"] = richTextProp(g, 120);
      }
    }
    if (Object.hasOwn(patch, "ref")) {
      properties["章节／集数"] = richTextProp(patch.ref, 300);
    }
    if (Object.hasOwn(patch, "usage")) {
      properties["使用场景"] = richTextProp(patch.usage, 4000);
    }
    if (Object.hasOwn(patch, "example")) {
      properties["例句"] = richTextProp(patch.example, 4000);
    }
    if (Object.hasOwn(patch, "source")) {
      const safe = isSafePublicReferenceUrl(patch.source) ? patch.source : "";
      properties["来源"] = urlProp(safe);
    }
    return properties;
  }

  if (dashboard === "spire") {
    if (Object.hasOwn(patch, "rank") && SPIRE_RANKS.has(String(patch.rank))) {
      properties["抓取等级"] = richTextProp(String(patch.rank), 20);
    }
    if (Object.hasOwn(patch, "kind")) {
      const label = SPIRE_NUM_TO_KIND[Number(patch.kind)];
      if (label) properties["抓取分类"] = selectProp(label);
    }
    if (Object.hasOwn(patch, "cost")) {
      const parsed = parseSpireCost(patch.cost);
      if (parsed !== undefined) properties["费用"] = richTextProp(String(parsed), 10);
    }
    if (Object.hasOwn(patch, "costUp")) {
      const parsed = parseSpireCost(patch.costUp);
      if (parsed !== undefined) properties["升级费用"] = richTextProp(String(parsed), 10);
    }
    if (Object.hasOwn(patch, "effect")) {
      properties["效果"] = richTextProp(patch.effect, 2000);
    }
    if (Object.hasOwn(patch, "upgraded")) {
      properties["升级效果"] = richTextProp(patch.upgraded, 2000);
    }
    if (Object.hasOwn(patch, "version")) {
      properties["历史版本"] = richTextProp(patch.version, 80);
    }
    if (Object.hasOwn(patch, "paths") && Array.isArray(patch.paths) && existingMeta.role) {
      const rolePaths = SPIRE_ROLE_PATHS[existingMeta.role] || [];
      const names = patch.paths.map((idx) => rolePaths[Number(idx)]).filter(Boolean);
      if (names.length) properties["流派"] = richTextProp([...new Set(names)].join("、"), 200);
    }
    return properties;
  }

  if (dashboard === "music") {
    if (Object.hasOwn(patch, "status") && VALID_MUSIC_STATUSES.has(String(patch.status))) {
      properties["听歌状态"] = selectProp(String(patch.status));
    }
    if (Object.hasOwn(patch, "preference")) {
      const pref = String(patch.preference || "").trim();
      properties["快捷喜好"] = selectProp(VALID_PREFERENCES.has(pref) ? pref : "");
    } else if (Object.hasOwn(patch, "favorite")) {
      if (patch.favorite === true) {
        properties["快捷喜好"] = selectProp("喜欢");
      } else if (existingMeta.rawPreference === "喜欢" || !existingMeta.rawPreference) {
        properties["快捷喜好"] = selectProp("");
      }
    }
    if (Object.hasOwn(patch, "rating")) {
      properties["个人评分（10分）"] = numberProp(clampRating10(patch.rating));
    }
    if (Object.hasOwn(patch, "reason")) {
      properties["喜好理由"] = richTextProp(patch.reason, 4000);
    }
    if (Object.hasOwn(patch, "review")) {
      properties["听感随手记"] = richTextProp(patch.review, 12000);
    }
    if (Object.hasOwn(patch, "tags") && Array.isArray(patch.tags)) {
      properties["器乐与编排亮点"] = multiSelectProp(patch.tags.slice(0, 6), VALID_MUSIC_TAGS);
    }
    if (Object.hasOwn(patch, "guitarScore")) {
      const gs = String(patch.guitarScore || "").trim();
      properties["吉他谱联动"] = selectProp(VALID_MUSIC_GUITAR.has(gs) ? gs : "");
    }
    if (Object.hasOwn(patch, "playlistStatus") && VALID_MUSIC_PLAYLIST_STATUSES.has(String(patch.playlistStatus))) {
      properties["歌单状态"] = selectProp(String(patch.playlistStatus));
    }
    return properties;
  }

  throw new Error(`Unsupported dashboard: ${dashboard}`);
}

// ---------- Page Creation Payloads ----------

export function buildNotionCreateProperties(dashboard, item) {
  if (!item || typeof item !== "object") {
    throw new Error("item is required");
  }

  if (dashboard === "books" || dashboard === "cosmic") {
    const title = String(item.title || "").trim();
    if (!title) throw new Error("Book title is required");
    const properties = {
      "中文名": titleProp(title),
    };
    if (item.en) properties["英文名"] = richTextProp(item.en, 300);
    if (item.author) properties["作者"] = richTextProp(item.author, 200);
    if (item.id) properties["历史站点书目 ID"] = richTextProp(item.id, 120);
    const partition = VALID_BOOK_PARTITIONS.has(item.partition)
      ? item.partition
      : dashboard === "cosmic"
        ? "科幻"
        : "文学与人文";
    properties["阅读分区"] = selectProp(partition);

    const statusMap = dashboard === "cosmic" ? COSMIC_STATUS_TO_NOTION : BOOK_STATUS_TO_NOTION;
    const status = statusMap[item.status] || "想读";
    properties["阅读状态"] = selectProp(status);

    if (item.preference && VALID_PREFERENCES.has(item.preference)) {
      properties["快捷喜好"] = selectProp(item.preference);
    } else if (item.favorite) {
      properties["快捷喜好"] = selectProp("喜欢");
    }
    const rating = clampRating10(item.rating);
    if (rating !== null) properties["个人评分（10分）"] = numberProp(rating);
    if (item.year && Number.isFinite(Number(item.year))) {
      properties["首次出版年份"] = numberProp(Math.round(Number(item.year)));
    }
    if (item.series) properties["系列"] = richTextProp(item.series, 200);
    if (item.shelf) properties["书架位置"] = richTextProp(item.shelf, 80);
    if (item.summary) properties["无剧透简介"] = richTextProp(item.summary, 1000);
    if (item.review) properties["读后感"] = richTextProp(item.review, 12000);
    if (item.reason) properties["喜好理由"] = richTextProp(item.reason, 4000);
    if (item.nextStep) properties["下一步"] = richTextProp(item.nextStep, 1000);
    if (Array.isArray(item.tags) && item.tags.length) {
      properties["题材标签"] = multiSelectProp(item.tags);
    }
    if (item.externalRatingsText) {
      properties["外部评分原文"] = richTextProp(item.externalRatingsText, 300);
    }
    if (item.ratingSourceUrl) {
      const u = urlProp(item.ratingSourceUrl);
      if (u.url) {
        properties["评分出处"] = u;
        properties["封面版本来源"] = u;
      }
    }
    if (item.coverUrl) {
      const u = urlProp(item.coverUrl);
      if (u.url) {
        const fname = u.url.split("/").pop() || "cover.webp";
        properties["封面"] = {
          files: [{ name: fname.slice(0, 80), type: "external", external: { url: u.url } }],
        };
      }
    }
    if (normalizeIsoDate(item.startDate)) {
      properties["开始日期"] = dateProp(item.startDate);
    }
    if (normalizeIsoDate(item.endDate)) {
      properties["结束日期"] = dateProp(item.endDate);
    }
    if (normalizeIsoDate(item.lastExperienceDate)) {
      properties["上次体验"] = dateProp(item.lastExperienceDate);
    }
    return properties;
  }

  if (dashboard === "steam") {
    const name = String(item.name || item.title || "").trim();
    if (!name) throw new Error("Game name is required");
    const properties = {
      "游戏名": titleProp(name),
      "中文名": richTextProp(name, 300),
    };
    if (item.en) properties["英文名"] = richTextProp(item.en, 300);
    if (item.id) properties["历史条目 ID"] = richTextProp(item.id, 120);
    if (item.app && Number.isFinite(Number(item.app))) {
      properties["Steam App ID"] = numberProp(Number(item.app));
    }
    const patchProps = buildNotionPatch("steam", item, {});
    if (patchProps["上次体验"] && !patchProps["上次体验"].date) delete patchProps["上次体验"];
    Object.assign(properties, patchProps);
    return properties;
  }

  if (dashboard === "series") {
    const title = String(item.zh || item.title || "").trim();
    if (!title) throw new Error("Series title is required");
    const properties = {
      "中文名": titleProp(title),
    };
    if (item.en) properties["英文名"] = richTextProp(item.en, 300);
    const candidateImdb = String(item.realImdbId || item.imdbId || item.id || "").trim();
    if (/^tt\d{5,}$/i.test(candidateImdb)) {
      properties["IMDb ID"] = richTextProp(candidateImdb.toLowerCase(), 60);
    }
    if (item.seasons != null && Number.isFinite(Number(item.seasons)) && Number(item.seasons) >= 1) {
      properties["季数"] = numberProp(Math.round(Number(item.seasons)));
    }
    if (typeof item.limited === "boolean") {
      properties["形式"] = selectProp(item.limited ? "限定剧" : "常规剧集");
    }
    if (typeof item.finished === "boolean") {
      properties["完结"] = checkboxProp(item.finished);
    }
    if (Array.isArray(item.genres) && item.genres.length) {
      properties["类型"] = multiSelectProp(item.genres);
    }
    if (Array.isArray(item.themes) && item.themes.length) {
      properties["主题"] = richTextProp(item.themes.join("、"), 500);
    } else if (typeof item.themes === "string" && item.themes.trim()) {
      properties["主题"] = richTextProp(item.themes.trim(), 500);
    }
    if (item.summary) properties["简介"] = richTextProp(item.summary, 1000);
    const imdbVal = clampRating10(item.imdb);
    if (imdbVal !== null) properties["IMDb（历史）"] = numberProp(imdbVal);
    if (item.source && isSafePublicReferenceUrl(item.source)) {
      properties["来源"] = urlProp(item.source);
    }
    const patchProps = buildNotionPatch("series", item, {});
    if (patchProps["上次体验"] && !patchProps["上次体验"].date) delete patchProps["上次体验"];
    Object.assign(properties, patchProps);
    return properties;
  }

  if (dashboard === "business-english") {
    const term = String(item.term || "").trim();
    if (!term) throw new Error("Term is required");
    const collection = String(item.collection || "").trim();
    if (!VALID_ENGLISH_COLLECTIONS.has(collection)) {
      throw new Error(`Invalid collection: ${collection}`);
    }
    const properties = {
      "英文词汇／短语": titleProp(term),
      "词集": selectProp(collection),
      "掌握状态": selectProp(VALID_MASTERY.has(item.mastery) ? item.mastery : "待学"),
    };
    if (item.meaning) properties["中文释义"] = richTextProp(item.meaning, 1000);
    if (item.group) {
      properties["主题分类"] = selectProp(String(item.group).trim());
      properties["主题"] = richTextProp(String(item.group).trim(), 120);
    }
    if (item.ref) properties["章节／集数"] = richTextProp(item.ref, 300);
    if (item.usage) properties["使用场景"] = richTextProp(item.usage, 4000);
    if (item.example) properties["例句"] = richTextProp(item.example, 4000);
    if (item.source && isSafePublicReferenceUrl(item.source)) {
      properties["来源"] = urlProp(item.source);
    }
    return properties;
  }

  if (dashboard === "music") {
    const title = String(item.title || "").trim();
    if (!title) throw new Error("Track title is required");
    const properties = {
      "曲目": titleProp(title),
      "艺人": richTextProp(String(item.artist || "未知艺人").trim(), 200),
    };
    if (item.album) properties["专辑"] = richTextProp(item.album, 300);
    const appleId = String(item.appleId || "").trim();
    if (appleId) properties["Apple ID"] = richTextProp(appleId, 80);
    const partition = VALID_MUSIC_PARTITIONS.has(item.partition) ? item.partition : "华语流行与民谣";
    properties["曲库分区"] = selectProp(partition);
    const language = VALID_MUSIC_LANGUAGES.has(item.language) ? item.language : "国语";
    properties["语种"] = selectProp(language);
    const version = VALID_MUSIC_VERSIONS.has(item.version) ? item.version : "录音室版";
    properties["歌曲版本"] = selectProp(version);
    const playlistStatus = VALID_MUSIC_PLAYLIST_STATUSES.has(item.playlistStatus)
      ? item.playlistStatus
      : "手动补充";
    properties["歌单状态"] = selectProp(playlistStatus);
    if (item.index != null && Number.isFinite(Number(item.index))) {
      properties["歌单序号"] = numberProp(Math.round(Number(item.index)));
    }
    if (item.year && Number.isFinite(Number(item.year))) {
      properties["发行年份"] = numberProp(Math.round(Number(item.year)));
    }
    if (item.genre) properties["流派"] = richTextProp(item.genre, 120);
    if (item.durationSec && Number.isFinite(Number(item.durationSec))) {
      properties["时长（秒）"] = numberProp(Math.round(Number(item.durationSec)));
    }
    if (item.previewUrl && isSafePublicReferenceUrl(item.previewUrl)) {
      properties["试听链接"] = urlProp(item.previewUrl);
    }
    if (item.appleUrl && isSafePublicReferenceUrl(item.appleUrl)) {
      properties["Apple Music 链接"] = urlProp(item.appleUrl);
    }
    if (item.artwork && isSafePublicReferenceUrl(item.artwork)) {
      properties["封面链接"] = urlProp(item.artwork);
    }
    const recommendCue = String(item.recommendCue || item.why || "").trim();
    if (recommendCue) {
      properties["推荐线索"] = richTextProp(recommendCue, 2000);
    }
    const initialPatch = {
      status: VALID_MUSIC_STATUSES.has(item.status) ? item.status : "未表态",
    };
    if (Object.hasOwn(item, "preference")) initialPatch.preference = item.preference;
    if (Object.hasOwn(item, "favorite")) initialPatch.favorite = item.favorite;
    if (Object.hasOwn(item, "rating")) initialPatch.rating = item.rating;
    if (item.reason) initialPatch.reason = item.reason;
    if (item.review) initialPatch.review = item.review;
    if (Array.isArray(item.tags) && item.tags.length) initialPatch.tags = item.tags;
    if (item.guitarScore) initialPatch.guitarScore = item.guitarScore;
    const patchProps = buildNotionPatch("music", initialPatch, {});
    Object.assign(properties, patchProps);
    return properties;
  }

  throw new Error(`Page creation is not supported for dashboard: ${dashboard}`);
}

// ---------- P1-5: Field-Level Conflict Detection ----------

const FIELD_LABELS = {
  status: "状态",
  preference: "快捷喜好",
  favorite: "喜欢",
  liked: "喜欢",
  played: "已玩",
  done: "已通关",
  rating: "个人评分",
  progress: "当前进度",
  progressText: "当前进度",
  review: "随手记／读后感",
  reason: "喜好理由",
  note: "喜好理由",
  nextStep: "下一步",
  shelf: "书架位置",
  summary: "简介",
  mastery: "掌握状态",
  meaning: "中文释义",
  group: "主题分类",
  ref: "章节／集数",
  usage: "使用场景",
  example: "例句",
  rank: "抓取等级",
  kind: "抓取分类",
  cost: "费用",
  costUp: "升级费用",
  effect: "效果",
  upgraded: "升级效果",
  version: "历史版本",
  paths: "流派",
  tags: "标签",
  guitarScore: "吉他谱联动",
  startDate: "开始日期",
  endDate: "结束日期",
  lastExperienceDate: "上次体验",
};

const NON_DATA_PATCH_KEYS = new Set(["changedKey", "updated", "pageId", "id", "createIfMissing"]);

function normalizeConflictValue(val) {
  if (val === undefined || val === null) return "";
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return Number.isFinite(val) ? val : "";
  if (Array.isArray(val)) return val.map((v) => String(v ?? "").trim()).filter(Boolean).join("、");
  return String(val).trim();
}

export function extractLiveRecordByPageId(dashboard, payload, targetPageId) {
  const norm = normalizeUuid(targetPageId);
  if (!norm || !payload) return null;

  if (payload.records && typeof payload.records === "object") {
    for (const rec of Object.values(payload.records)) {
      if (rec && normalizeUuid(rec.pageId) === norm) return rec;
    }
  }
  if (Array.isArray(payload.extraBooks)) {
    for (const b of payload.extraBooks) {
      if (normalizeUuid(b?.notionId || b?.initialRecord?.pageId) === norm) {
        return b.initialRecord || b;
      }
    }
  }
  if (Array.isArray(payload.extraTracks)) {
    for (const t of payload.extraTracks) {
      if (normalizeUuid(t?.notionId || t?.initialRecord?.pageId) === norm) {
        return t.initialRecord || t;
      }
    }
  }
  if (Array.isArray(payload.entries)) {
    for (const entry of payload.entries) {
      if (entry && normalizeUuid(entry.pageId) === norm) return entry;
    }
  }
  if (payload.cards && typeof payload.cards === "object") {
    for (const card of Object.values(payload.cards)) {
      if (card && normalizeUuid(card.pageId) === norm) return card;
    }
  }
  return null;
}

export function detectFieldConflicts(dashboard, patch, before, liveRecord) {
  if (!patch || typeof patch !== "object" || !before || typeof before !== "object" || !liveRecord) {
    return [];
  }
  const conflicts = [];
  for (const [field, rawLocal] of Object.entries(patch)) {
    if (NON_DATA_PATCH_KEYS.has(field)) continue;
    if (!Object.hasOwn(before, field)) continue;

    // Resolve alias in liveRecord (e.g., books progressText vs progress, series note vs reason)
    let rawRemote = liveRecord[field];
    if (rawRemote === undefined && field === "note" && liveRecord.reason !== undefined) {
      rawRemote = liveRecord.reason;
    }
    if (rawRemote === undefined && field === "progressText" && liveRecord.progress !== undefined) {
      rawRemote = liveRecord.progress;
    }

    const beforeVal = normalizeConflictValue(before[field]);
    const localVal = normalizeConflictValue(rawLocal);
    const remoteVal = normalizeConflictValue(rawRemote);

    if (localVal === remoteVal) continue; // Already converged
    if (remoteVal === beforeVal) continue; // Only local changed this field

    conflicts.push({
      field,
      label: FIELD_LABELS[field] || field,
      before: beforeVal,
      local: localVal,
      remote: remoteVal,
    });
  }
  return conflicts;
}

