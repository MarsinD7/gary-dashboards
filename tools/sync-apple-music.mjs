#!/usr/bin/env node
/**
 * 增量同步 Apple Music「All in」公开歌单到 music/data.json + music/data.js 及 Notion Music Library。
 *
 * 设计约束：
 * 1. 只抓取公开歌单新增与移出，绝不覆盖 Notion 中的个人听歌状态、喜欢、评分、理由与听感随手记。
 * 2. 歌单中移除的曲目仅标记 playlistStatus = "已移出歌单"，不删除条目与笔记。
 * 3. music/data.json 与 music/data.js 保持纯公开参考目录，严格不包含任何个人偏好/笔记/Notion 内链。
 * 4. 当 Notion Music DB 尚未授权 Integration 或临时网络故障时，发出警告但不阻断 Pages 发布。
 */

import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildMusicArtifacts, validateMusicData } from "../music/build-data.mjs";
import {
  DATABASES,
  getText,
  normalizeKey,
  notionRequest,
  queryNotionCollection,
} from "./sync-notion.mjs";

export const ALL_IN_PLAYLIST_URL =
  "https://music.apple.com/cn/playlist/all-in/pl.u-JPAZbdqTEXGMlr";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const NOTION_VERSION = "2025-09-03";
const HTTP_TIMEOUT_MS = 20000;

const ROCK_ZH_ARTISTS = new Set([
  "五月天",
  "五月天 阿信",
  "八三夭",
  "刺猬",
  "麻园诗人",
  "Beyond",
  "告五人",
  "气运联盟",
  "鹿先森乐队",
  "橘子海",
  "银河快递",
  "七月半",
  "陈粒",
]);

const MANDOPOP_ARTISTS = new Set([
  "周杰伦",
  "林俊杰",
  "梁静茹",
  "孙燕姿",
  "沈以诚",
  "陶喆",
  "方大同",
  "薛之谦",
  "王心凌",
  "丁当",
  "en",
  "杨丞琳",
  "张惠妹",
  "刘若英",
  "光良",
  "李荣浩",
  "萧敬腾",
  "蔡依林",
  "JOLIN蔡依林",
  "邓紫棋",
  "卢广仲",
  "吴青峰",
  "周深",
  "林宥嘉",
  "林志炫",
  "单依纯",
  "杨宗纬",
  "曹格",
  "胡歌",
  "陈鸿宇",
  "刘惜君",
  "刘瑞琦",
  "廖俊涛",
  "赵政豪",
  "颜人中",
  "欧得洋",
  "范玮琪",
  "萧亚轩",
  "潘玮柏",
  "S.H.E",
  "F4",
  "CORSAK胡梦周",
  "易烊千玺",
  "门尼",
  "HuangKun",
  "白慕寒",
  "LÜCY",
  "林一峰",
  "Nicholas 张栋梁",
  "徐秉龙",
  "言承旭",
]);

const EN_ROCK_ARTISTS = new Set([
  "Queen",
  "Muse",
  "LINKIN PARK",
  "Coldplay",
  "Imagine Dragons",
  "Fall Out Boy",
  "Eagles",
  "The Beatles",
  "My Chemical Romance",
  "Panic! At the Disco",
  "Disturbed",
  "Eve 6",
  "Iron & Wine",
  "twenty one pilots",
  "K.Flay",
  "OneRepublic",
  "Lorde",
]);

const EN_RAP_ARTISTS = new Set([
  "Eminem",
  "Kendrick Lamar",
  "Macklemore & Ryan Lewis",
  "G-Eazy, Kehlani",
]);

const JP_KR_INST_ARTISTS = new Set([
  "King Gnu",
  "YOASOBI",
  "Mrs. GREEN APPLE",
  "Aimer",
  "back number",
  "米津玄师",
  "凡人谱",
  "大澤翔",
  "illion",
  "Creepy Nuts",
  "Yiruma",
  "Dept",
]);

function normalizeColor(hex, fallback) {
  const clean = String(hex || "").replace(/^#/, "").trim();
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toLowerCase()}` : fallback;
}

function formatArtworkUrl(templateUrl, size = 300) {
  const raw = String(templateUrl || "").trim();
  if (!raw) return "";
  return raw
    .replace(/\{w\}/g, String(size))
    .replace(/\{h\}/g, String(size))
    .replace(/\{f\}/g, "webp");
}

export function extractPlaylistSongsFromHtml(html) {
  const match = String(html || "").match(
    /<script[^>]*\bid=["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (!match) {
    throw new Error("Could not find serialized-server-data in Apple Music playlist HTML");
  }

  const parsed = JSON.parse(match[1]);
  const songs = [];
  const seenIds = new Set();

  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    const kind = node.contentDescriptor?.kind;
    const adamId = node.contentDescriptor?.identifiers?.storeAdamID;
    if (kind === "song" && adamId && node.title) {
      const appleId = String(adamId).trim();
      if (appleId && !seenIds.has(appleId)) {
        seenIds.add(appleId);
        const artists = Array.isArray(node.subtitleLinks)
          ? node.subtitleLinks.map((l) => String(l?.title || "").trim()).filter(Boolean)
          : [];
        const dict = node.artwork?.dictionary || {};
        songs.push({
          appleId,
          index: songs.length + 1,
          title: String(node.title || "").trim(),
          artists,
          artist: artists.join(", ") || "未知艺人",
          album: String(node.tertiaryLinks?.[0]?.title || "").trim(),
          durationSec: Math.max(0, Math.round((Number(node.duration) || 0) / 1000)),
          appleUrl: String(node.contentDescriptor?.url || "").trim(),
          artwork: formatArtworkUrl(dict.url, 300),
          bgColor: normalizeColor(dict.bgColor, "#241d19"),
          textColor1: normalizeColor(dict.textColor1, "#f5efe6"),
        });
      }
    }

    for (const val of Object.values(node)) {
      walk(val);
    }
  }

  walk(parsed);
  if (songs.length === 0) {
    throw new Error("Apple Music serialized-server-data contained 0 song entries");
  }
  return songs;
}

export function classifyMusicTrack(raw, { guitarScore = "" } = {}) {
  const title = String(raw.title || "").trim();
  const artist = String(raw.artist || "未知艺人").trim();
  const artists = Array.isArray(raw.artists) && raw.artists.length ? raw.artists : [artist];
  const primary = String(artists[0] || artist).trim();
  const album = String(raw.album || "").trim();
  const genre = String(raw.genre || "").trim();

  let language = "英语";
  if (artist === "Yiruma" || /纯音乐|Instrumental/i.test(genre)) {
    language = "纯音乐";
  } else if (artist === "Beyond" || artist === "林一峰" || genre === "粤语流行") {
    language = "粤语";
  } else if (
    JP_KR_INST_ARTISTS.has(artist) ||
    JP_KR_INST_ARTISTS.has(primary) ||
    genre === "J-Pop" ||
    genre === "动画"
  ) {
    language = "日语";
  } else if (artist === "Dept" || genre === "K-Pop") {
    language = /[A-Za-z]/.test(title) && !/[\uac00-\ud7af]/.test(title) ? "英语" : "韩语";
  } else if (
    /[\u4e00-\u9fff]/.test(title) ||
    artists.some((a) => ROCK_ZH_ARTISTS.has(a) || MANDOPOP_ARTISTS.has(a))
  ) {
    language = "国语";
  }

  let partition = "欧美流行与律动";
  if (
    artist.includes("五月天") ||
    ROCK_ZH_ARTISTS.has(primary) ||
    ROCK_ZH_ARTISTS.has(artist)
  ) {
    partition = "华语青春摇滚";
  } else if (EN_RAP_ARTISTS.has(primary) || EN_RAP_ARTISTS.has(artist)) {
    partition = "英文说唱";
  } else if (
    JP_KR_INST_ARTISTS.has(artist) ||
    JP_KR_INST_ARTISTS.has(primary) ||
    language === "日语" ||
    language === "韩语" ||
    language === "纯音乐"
  ) {
    partition = "日韩与原声器乐";
  } else if (EN_ROCK_ARTISTS.has(primary) || EN_ROCK_ARTISTS.has(artist)) {
    partition = "欧美摇滚与另类";
  } else if (language === "国语" || language === "粤语") {
    partition = "华语流行与民谣";
  } else if (
    ["另类音乐", "摇滚", "硬摇滚", "Rock & Roll", "Alternative", "Rock"].includes(genre) &&
    !["Taylor Swift", "Billie Eilish", "多米尼克·菲克"].includes(artist)
  ) {
    partition = "欧美摇滚与另类";
  }

  const tl = title.toLowerCase();
  const al = album.toLowerCase();
  let version = "录音室版";
  if (tl.includes("live") || al.includes("live") || title.includes("现场") || album.includes("演唱会")) {
    version = "Live 现场";
  } else if (
    tl.includes("taylor's version") ||
    tl.includes("taylor’s version") ||
    title.includes("新版") ||
    tl.includes("reimagined") ||
    tl.includes("20th")
  ) {
    version = "重录/新版";
  } else if (tl.includes("acoustic") || title.includes("破碎版")) {
    version = "Acoustic/翻唱";
  }

  const tags = [];
  if (version === "Live 现场") tags.push("现场 Live");
  if (partition === "华语青春摇滚" || partition === "欧美摇滚与另类" || artist.includes("五月天")) {
    tags.push("乐队合奏");
  }
  if (
    ["五月天", "Eagles", "Queen", "Muse", "LINKIN PARK", "麻园诗人", "刺猬", "陶喆", "Beyond", "Mrs. GREEN APPLE", "King Gnu"].some((k) =>
      artist.includes(k)
    )
  ) {
    tags.push("吉他 Solo");
  }
  if (
    ["Bruno Mars", "Silk Sonic", "Muse", "The Weeknd", "Charlie Puth", "Sabrina Carpenter", "Billie Eilish", "Dua Lipa", "方大同", "陶喆"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("贝斯律动");
  }
  if (
    ["Bruno Mars", "Silk Sonic", "Eminem", "Kendrick Lamar", "Macklemore", "Imagine Dragons", "LINKIN PARK", "Fall Out Boy", "周杰伦", "王心凌"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("鼓点/律动");
  }
  if (
    ["好好", "后来的我们", "成名在望", "仓颉", "后青春期的诗", "第二人生", "恒星的恒心", "倔强", "宠上天", "纯真", "克卜勒", "Bohemian Rhapsody", "Hotel California", "Hey Jude", "Chandelier", "Lemon", "会呼吸的痛", "可惜不是你", "连名带姓"].some(
      (k) => title.includes(k)
    )
  ) {
    tags.push("弦乐编排");
  }
  if (
    ["梁静茹", "孙燕姿", "林俊杰", "周深", "Adele", "Sia", "单依纯", "杨宗纬", "林志炫", "Taylor Swift", "Olivia Rodrigo", "Aimer"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("人声张力");
  }
  if (
    (version === "Live 现场" && ["Eagles", "五月天", "周杰伦"].some((k) => artist.includes(k))) ||
    ["Bohemian Rhapsody", "Hotel California", "Leave The Door Open", "Feeling Good", "HUMBLE.", "Faint", "In the End", "Attention", "bad guy", "BIRDS OF A FEATHER", "爱爱爱", "才二十三", "流沙", "不能说的秘密", "白日"].some(
      (k) => title.includes(k)
    )
  ) {
    tags.push("HiFi 试音参考");
  }
  if (!tags.length) {
    tags.push(language === "国语" || language === "粤语" || language === "英语" ? "人声张力" : "乐队合奏");
  }

  const uniqueTags = [...new Set(tags)];
  if (uniqueTags.length > 4 && uniqueTags.includes("HiFi 试音参考")) {
    const rest = uniqueTags.filter((t) => t !== "HiFi 试音参考").slice(0, 3);
    uniqueTags.splice(0, uniqueTags.length, ...rest, "HiFi 试音参考");
  }

  return {
    id: `am-${raw.appleId}`,
    appleId: String(raw.appleId),
    title,
    artist,
    album,
    partition,
    language,
    version,
    playlistStatus: raw.playlistStatus || "All in 在列",
    year: raw.year ?? null,
    genre,
    durationSec: Number(raw.durationSec) || 0,
    tags: uniqueTags.slice(0, 4),
    guitarScore,
    previewUrl: String(raw.previewUrl || "").trim(),
    appleUrl: String(raw.appleUrl || "").trim(),
    artwork: String(raw.artwork || "").trim(),
    bgColor: normalizeColor(raw.bgColor, "#241d19"),
    index: Number(raw.index) || null,
    ...(raw.notionId ? { notionId: raw.notionId } : {}),
    textColor1: normalizeColor(raw.textColor1, "#f5efe6"),
  };
}

export function diffPlaylistTracks(existingTracks, scrapedTracks, enrichedById = new Map()) {
  const scrapedByAppleId = new Map(scrapedTracks.map((t) => [String(t.appleId), t]));
  const existingByAppleId = new Map((existingTracks || []).map((t) => [String(t.appleId), t]));

  const addedTracks = [];
  const removedTracks = [];
  const readdedTracks = [];
  let orderChanged = false;

  const updatedTracks = (existingTracks || []).map((track) => {
    const appleId = String(track.appleId || "");
    const live = scrapedByAppleId.get(appleId);
    if (live) {
      const next = { ...track };
      if (next.index !== live.index) {
        next.index = live.index;
        orderChanged = true;
      }
      if (next.playlistStatus === "已移出歌单") {
        next.playlistStatus = "All in 在列";
        readdedTracks.push(next);
      }
      return next;
    }

    if (track.playlistStatus === "All in 在列") {
      const next = { ...track, playlistStatus: "已移出歌单" };
      removedTracks.push(next);
      return next;
    }
    return { ...track };
  });

  for (const scraped of scrapedTracks) {
    if (existingByAppleId.has(scraped.appleId)) continue;
    const itunes = enrichedById.get(scraped.appleId) || {};
    const built = classifyMusicTrack({
      ...scraped,
      year: itunes.year ?? null,
      genre: itunes.genre || "",
      previewUrl: itunes.previewUrl || "",
      appleUrl: scraped.appleUrl || itunes.appleUrl || "",
      artwork: scraped.artwork || itunes.artwork || "",
      durationSec: scraped.durationSec || itunes.durationSec || 0,
      album: scraped.album || itunes.album || "",
      playlistStatus: "All in 在列",
    });
    updatedTracks.push(built);
    addedTracks.push(built);
  }

  updatedTracks.sort((a, b) => {
    const aIn = a.playlistStatus === "All in 在列" ? 0 : 1;
    const bIn = b.playlistStatus === "All in 在列" ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    return (Number(a.index) || 999999) - (Number(b.index) || 999999);
  });

  return {
    updatedTracks,
    addedTracks,
    removedTracks,
    readdedTracks,
    orderChanged,
  };
}

export function buildMusicNotionProperties(track, { isNew = true } = {}) {
  const richText = (value) => ({
    rich_text: value ? [{ type: "text", text: { content: String(value).slice(0, 2000) } }] : [],
  });
  const props = {
    歌单状态: { select: { name: track.playlistStatus || "All in 在列" } },
  };
  if (track.index != null) {
    props["歌单序号"] = { number: Number(track.index) };
  }
  if (!isNew) return props;

  props["曲目"] = { title: [{ type: "text", text: { content: String(track.title || "未命名曲目").slice(0, 2000) } }] };
  props["艺人"] = richText(track.artist);
  if (track.album) props["专辑"] = richText(track.album);
  props["Apple ID"] = richText(track.appleId);
  if (track.partition) props["曲库分区"] = { select: { name: track.partition } };
  if (track.language) props["语种"] = { select: { name: track.language } };
  props["听歌状态"] = { select: { name: "未表态" } };
  if (track.tags?.length) {
    props["器乐与编排亮点"] = { multi_select: track.tags.slice(0, 4).map((name) => ({ name })) };
  }
  if (track.guitarScore) props["吉他谱联动"] = { select: { name: track.guitarScore } };
  if (track.version) props["歌曲版本"] = { select: { name: track.version } };
  if (track.year) props["发行年份"] = { number: Number(track.year) };
  if (track.genre) props["流派"] = richText(track.genre);
  if (track.durationSec) props["时长（秒）"] = { number: Number(track.durationSec) };
  if (track.previewUrl) props["试听链接"] = { url: track.previewUrl };
  if (track.appleUrl) props["Apple Music 链接"] = { url: track.appleUrl };
  if (track.artwork) props["封面链接"] = { url: track.artwork };
  return props;
}

async function fetchWithTimeout(url, options = {}, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupItunesTracks(appleIds, fetchImpl = fetch) {
  const enriched = new Map();
  const ids = [...new Set(appleIds.map((x) => String(x || "").trim()).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(chunk.join(","))}&country=cn`;
    try {
      const res = await fetchWithTimeout(url, {}, fetchImpl);
      if (!res.ok) continue;
      const json = await res.json();
      for (const item of json.results || []) {
        const id = String(item.trackId || "").trim();
        if (!id) continue;
        const releaseYear = String(item.releaseDate || "").slice(0, 4);
        enriched.set(id, {
          previewUrl: String(item.previewUrl || "").trim(),
          year: /^\d{4}$/.test(releaseYear) ? Number(releaseYear) : null,
          genre: String(item.primaryGenreName || "").trim(),
          album: String(item.collectionName || "").trim(),
          artwork: String(item.artworkUrl100 || "").replace("100x100bb", "300x300bb.webp"),
          durationSec: Math.round((Number(item.trackTimeMillis) || 0) / 1000),
          appleUrl: String(item.trackViewUrl || "").trim(),
        });
      }
    } catch (err) {
      console.warn(`[sync-apple-music] iTunes lookup chunk failed: ${err.message}`);
    }
  }
  return enriched;
}

async function syncNotionMusicChanges({ token, musicDb, addedTracks, removedTracks, readdedTracks }) {
  if (!token || (!addedTracks.length && !removedTracks.length && !readdedTracks.length)) {
    return { accessible: Boolean(token), created: 0, updated: 0 };
  }

  let pages;
  try {
    pages = await queryNotionCollection(token, musicDb);
  } catch (err) {
    const hint =
      err?.status === 404 || err?.status === 403
        ? ` — make sure "${musicDb.label}" is shared with your Notion integration (Add connections).`
        : "";
    console.warn(`[sync-apple-music] WARN Notion query skipped: ${err.message}${hint}`);
    return { accessible: false, created: 0, updated: 0 };
  }

  const byAppleId = new Map();
  const byTitleArtist = new Map();
  for (const p of pages) {
    const props = p.properties || {};
    const aid = getText(props["Apple ID"]);
    const title = getText(props["曲目"]);
    const artist = getText(props["艺人"]);
    if (aid) byAppleId.set(aid, p.id);
    if (title && artist) byTitleArtist.set(`${normalizeKey(title)}::${normalizeKey(artist)}`, p.id);
  }

  let created = 0;
  let updated = 0;

  for (const track of addedTracks) {
    const existingPageId =
      track.notionId ||
      byAppleId.get(track.appleId) ||
      byTitleArtist.get(`${normalizeKey(track.title)}::${normalizeKey(track.artist)}`);
    try {
      if (existingPageId) {
        await notionRequest(token, "PATCH", `/pages/${existingPageId}`, NOTION_VERSION, {
          properties: buildMusicNotionProperties(track, { isNew: false }),
        });
        track.notionId = existingPageId;
        updated++;
      } else {
        const createdPage = await notionRequest(token, "POST", "/pages", NOTION_VERSION, {
          parent: { database_id: musicDb.databaseId },
          properties: buildMusicNotionProperties(track, { isNew: true }),
        });
        if (createdPage?.id) track.notionId = createdPage.id;
        created++;
      }
    } catch (err) {
      console.warn(`[sync-apple-music] WARN failed syncing added track "${track.title}": ${err.message}`);
    }
  }

  for (const track of [...readdedTracks, ...removedTracks]) {
    const pageId =
      track.notionId ||
      byAppleId.get(track.appleId) ||
      byTitleArtist.get(`${normalizeKey(track.title)}::${normalizeKey(track.artist)}`);
    if (!pageId) continue;
    try {
      await notionRequest(token, "PATCH", `/pages/${pageId}`, NOTION_VERSION, {
        properties: buildMusicNotionProperties(track, { isNew: false }),
      });
      updated++;
    } catch (err) {
      console.warn(`[sync-apple-music] WARN failed updating playlist status for "${track.title}": ${err.message}`);
    }
  }

  return { accessible: true, created, updated };
}

export function recomputeMusicMeta(data, syncedAt) {
  const tracks = data.tracks || [];
  const discovery = data.discoveryPool || [];
  const combined = [...tracks, ...discovery];
  const uniqueGuitar = new Set(combined.filter((t) => t.guitarScore).map((t) => t.id));
  const uniqueHifi = new Set(combined.filter((t) => (t.tags || []).includes("HiFi 试音参考")).map((t) => t.id));
  const uniqueLive = new Set(
    combined.filter((t) => t.version === "Live 现场" || (t.tags || []).includes("现场 Live")).map((t) => t.id)
  );
  return {
    ...data.meta,
    playlistCount: tracks.filter((t) => t.playlistStatus === "All in 在列").length,
    discoveryCount: discovery.length,
    guitarLinkedCount: uniqueGuitar.size,
    hifiCount: uniqueHifi.size,
    liveCount: uniqueLive.size,
    syncedAt,
  };
}

export async function syncAppleMusicPlaylist({
  repoRoot = REPO_ROOT,
  siteDir = "",
  token = (process.env.NOTION_TOKEN || "").trim(),
  fetchImpl = fetch,
} = {}) {
  const dataJsonPath = path.join(repoRoot, "music", "data.json");
  const dataJsPath = path.join(repoRoot, "music", "data.js");
  const existing = JSON.parse(await readFile(dataJsonPath, "utf8"));

  let html;
  try {
    const res = await fetchWithTimeout(
      ALL_IN_PLAYLIST_URL,
      { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "zh-CN,zh;q=0.9" } },
      fetchImpl
    );
    if (!res.ok) {
      console.warn(`[sync-apple-music] WARN Apple Music returned HTTP ${res.status}; keeping static snapshot.`);
      return { changed: false, skipped: true };
    }
    html = await res.text();
  } catch (err) {
    console.warn(`[sync-apple-music] WARN Apple Music fetch failed: ${err.message}; keeping static snapshot.`);
    return { changed: false, skipped: true };
  }

  let scraped;
  try {
    scraped = extractPlaylistSongsFromHtml(html);
  } catch (err) {
    console.warn(`[sync-apple-music] WARN playlist parse skipped: ${err.message}`);
    return { changed: false, skipped: true };
  }

  const existingIds = new Set((existing.tracks || []).map((t) => String(t.appleId)));
  const newIds = scraped.filter((s) => !existingIds.has(s.appleId)).map((s) => s.appleId);
  const enrichedById = newIds.length ? await lookupItunesTracks(newIds, fetchImpl) : new Map();

  const { updatedTracks, addedTracks, removedTracks, readdedTracks, orderChanged } = diffPlaylistTracks(
    existing.tracks,
    scraped,
    enrichedById
  );

  if (!addedTracks.length && !removedTracks.length && !readdedTracks.length && !orderChanged) {
    console.log(`[sync-apple-music] No playlist changes (${scraped.length} songs in All in).`);
    return { changed: false, count: scraped.length };
  }

  const notionSummary = await syncNotionMusicChanges({
    token,
    musicDb: DATABASES.music,
    addedTracks,
    removedTracks,
    readdedTracks,
  });

  const syncedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const nextData = {
    ...existing,
    tracks: updatedTracks,
    meta: recomputeMusicMeta({ ...existing, tracks: updatedTracks }, syncedAt),
  };
  validateMusicData(nextData);

  await writeFile(dataJsonPath, JSON.stringify(nextData, null, 2) + "\n", "utf8");
  buildMusicArtifacts();

  if (siteDir) {
    const siteMusicDir = path.join(siteDir, "music");
    await mkdir(siteMusicDir, { recursive: true });
    await copyFile(dataJsonPath, path.join(siteMusicDir, "data.json"));
    await copyFile(dataJsPath, path.join(siteMusicDir, "data.js"));
  }

  console.log(
    `[sync-apple-music] Updated All in: +${addedTracks.length} added, ${readdedTracks.length} re-added, -${removedTracks.length} removed (Notion created=${notionSummary.created}, updated=${notionSummary.updated}).`
  );
  return {
    changed: true,
    added: addedTracks.length,
    removed: removedTracks.length,
    readded: readdedTracks.length,
    notion: notionSummary,
  };
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  const siteArg = process.argv[2] ? path.resolve(process.argv[2]) : "";
  syncAppleMusicPlaylist({ siteDir: siteArg }).catch((err) => {
    console.warn("[sync-apple-music] Unexpected error:", err);
    process.exitCode = 0; // Never fail Pages build on upstream Apple/Notion glitch
  });
}
