#!/usr/bin/env node
/**
 * 验证 music/data.json（公开参考曲库，无个人偏好/评分/日记）并生成 music/data.js。
 * Usage:
 *   node music/build-data.mjs         # 验证并写入 music/data.js
 *   node music/build-data.mjs --check # 仅校验 schema 与隐私红线
 */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_JSON_PATH = path.join(__dirname, "data.json");
const DATA_JS_PATH = path.join(__dirname, "data.js");

const VALID_PARTITIONS = new Set([
  "华语青春摇滚",
  "华语流行与民谣",
  "欧美流行与律动",
  "欧美摇滚与另类",
  "英文说唱",
  "日韩与原声器乐",
]);

const VALID_LANGUAGES = new Set([
  "国语",
  "粤语",
  "英语",
  "日语",
  "韩语",
  "纯音乐",
]);

const VALID_VERSIONS = new Set([
  "录音室版",
  "Live 现场",
  "重录/新版",
  "Acoustic/翻唱",
]);

const VALID_PLAYLIST_STATUSES = new Set([
  "All in 在列",
  "推荐池收录",
  "已移出歌单",
  "手动补充",
]);

const VALID_GUITAR_SCORES = new Set(["", "弹唱谱", "指弹谱", "弹唱+指弹"]);

const VALID_TAGS = new Set([
  "乐队合奏",
  "吉他 Solo",
  "贝斯律动",
  "弦乐编排",
  "鼓点/律动",
  "人声张力",
  "现场 Live",
  "HiFi 试音参考",
]);

const FORBIDDEN_ITEM_KEYS = [
  "status",
  "preference",
  "liked",
  "rating",
  "reason",
  "review",
  "dossierHint",
  "prefillLike",
  "initialRecord",
];

const FORBIDDEN_SUBSTRINGS = [
  "app.notion.com",
  "notion.so",
  "notion.site",
  "语音档案",
  "口述档案",
];

function isSafeHttpsUrl(value) {
  if (!value) return true;
  try {
    const u = new URL(String(value));
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateMusicData(data) {
  if (!data || typeof data !== "object") {
    throw new Error("music/data.json root must be an object");
  }
  const { meta, partitions, tastePresets, tracks, discoveryPool } = data;
  if (!meta || typeof meta !== "object") {
    throw new Error("Missing meta object in music/data.json");
  }
  if (!Array.isArray(partitions) || partitions.length !== VALID_PARTITIONS.size) {
    throw new Error(`Expected ${VALID_PARTITIONS.size} partitions in music/data.json`);
  }
  for (const p of partitions) {
    if (!VALID_PARTITIONS.has(p?.name)) {
      throw new Error(`Invalid partition entry: ${JSON.stringify(p)}`);
    }
  }
  if (!Array.isArray(tastePresets) || tastePresets.length < 4) {
    throw new Error("Expected at least 4 tastePresets in music/data.json");
  }
  if (!Array.isArray(tracks) || tracks.length === 0) {
    throw new Error("Expected non-empty tracks array in music/data.json");
  }
  if (!Array.isArray(discoveryPool) || discoveryPool.length === 0) {
    throw new Error("Expected non-empty discoveryPool array in music/data.json");
  }

  const rawText = JSON.stringify(data);
  for (const forbidden of FORBIDDEN_SUBSTRINGS) {
    if (rawText.toLowerCase().includes(forbidden.toLowerCase())) {
      throw new Error(`Privacy check failed: forbidden string "${forbidden}" found in music/data.json`);
    }
  }

  const seenTrackIds = new Set();
  const seenTrackAppleIds = new Set();
  const seenDiscIds = new Set();
  const seenDiscAppleIds = new Set();

  function checkItem(item, kind, idx) {
    if (!item || typeof item !== "object") {
      throw new Error(`${kind}[${idx}] is not an object`);
    }
    for (const k of FORBIDDEN_ITEM_KEYS) {
      if (k in item && item[k] != null && item[k] !== "") {
        throw new Error(`Privacy check failed: ${kind}[${idx}] ("${item.title}") contains personal field "${k}"`);
      }
    }
    for (const req of ["id", "appleId", "title", "artist", "partition", "language", "version", "playlistStatus"]) {
      if (!String(item[req] || "").trim()) {
        throw new Error(`${kind}[${idx}] missing required field "${req}"`);
      }
    }
    if (!VALID_PARTITIONS.has(item.partition)) {
      throw new Error(`${kind}[${idx}] invalid partition: ${item.partition}`);
    }
    if (!VALID_LANGUAGES.has(item.language)) {
      throw new Error(`${kind}[${idx}] invalid language: ${item.language}`);
    }
    if (!VALID_VERSIONS.has(item.version)) {
      throw new Error(`${kind}[${idx}] invalid version: ${item.version}`);
    }
    if (!VALID_PLAYLIST_STATUSES.has(item.playlistStatus)) {
      throw new Error(`${kind}[${idx}] invalid playlistStatus: ${item.playlistStatus}`);
    }
    const gs = String(item.guitarScore || "");
    if (!VALID_GUITAR_SCORES.has(gs)) {
      throw new Error(`${kind}[${idx}] invalid guitarScore: ${gs}`);
    }
    if (!Array.isArray(item.tags)) {
      throw new Error(`${kind}[${idx}] tags must be an array`);
    }
    for (const t of item.tags) {
      if (!VALID_TAGS.has(t)) {
        throw new Error(`${kind}[${idx}] invalid tag: ${t}`);
      }
    }
    for (const urlField of ["appleUrl", "previewUrl", "artwork"]) {
      if (!isSafeHttpsUrl(item[urlField])) {
        throw new Error(`${kind}[${idx}] unsafe URL in ${urlField}: ${item[urlField]}`);
      }
    }
    if (kind === "tracks") {
      if (seenTrackIds.has(item.id)) throw new Error(`Duplicate track id: ${item.id}`);
      if (seenTrackAppleIds.has(item.appleId)) throw new Error(`Duplicate track appleId: ${item.appleId}`);
      seenTrackIds.add(item.id);
      seenTrackAppleIds.add(item.appleId);
    } else {
      if (seenDiscIds.has(item.id)) throw new Error(`Duplicate discovery id: ${item.id}`);
      if (seenDiscAppleIds.has(item.appleId)) throw new Error(`Duplicate discovery appleId: ${item.appleId}`);
      seenDiscIds.add(item.id);
      seenDiscAppleIds.add(item.appleId);
    }
  }

  tracks.forEach((t, i) => checkItem(t, "tracks", i));
  discoveryPool.forEach((d, i) => {
    checkItem(d, "discoveryPool", i);
    if (!String(d.why || "").trim()) {
      throw new Error(`discoveryPool[${i}] ("${d.title}") missing "why"`);
    }
  });
}

export function buildMusicJsContent(data) {
  return `// Auto-generated from music/data.json — do not edit manually\nwindow.MUSIC_DATA = ${JSON.stringify(data)};\n`;
}

export function buildMusicArtifacts({ checkOnly = false } = {}) {
  const rawJson = fs.readFileSync(DATA_JSON_PATH, "utf8");
  const data = JSON.parse(rawJson);
  validateMusicData(data);

  const expectedJs = buildMusicJsContent(data);
  if (checkOnly) {
    if (!fs.existsSync(DATA_JS_PATH)) {
      throw new Error("music/data.js is missing; run node music/build-data.mjs");
    }
    const existingJs = fs.readFileSync(DATA_JS_PATH, "utf8");
    const sandbox = { window: {} };
    vm.runInNewContext(existingJs, sandbox);
    const parsedJs = JSON.stringify(sandbox.window.MUSIC_DATA);
    const parsedJson = JSON.stringify(data);
    if (parsedJs !== parsedJson) {
      throw new Error("music/data.js is out of sync with music/data.json; run node music/build-data.mjs");
    }
    console.log(
      `[music/build-data] Check OK: ${data.tracks.length} tracks + ${data.discoveryPool.length} discovery tracks (privacy & schema clean).`
    );
    return data;
  }

  fs.writeFileSync(DATA_JS_PATH, expectedJs, "utf8");
  console.log(
    `[music/build-data] Built music/data.js: ${data.tracks.length} tracks + ${data.discoveryPool.length} discovery tracks.`
  );
  return data;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const checkOnly = process.argv.includes("--check");
  try {
    buildMusicArtifacts({ checkOnly });
  } catch (err) {
    console.error(`[music/build-data] ERROR: ${err.message}`);
    process.exit(1);
  }
}
