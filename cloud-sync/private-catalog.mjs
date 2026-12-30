import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";

export const PRIVATE_CATALOG_BOARDS = [
  "books",
  "cosmic",
  "music",
  "steam",
  "series",
  "business-english",
];

const ALL_CATALOG_KEYS = new Set([...PRIVATE_CATALOG_BOARDS, "catalog-index"]);
const CATALOG_COLLECTION = "private_catalogs";
const COVER_COLLECTION = "private_catalog_covers";
const CHUNK_CHAR_LIMIT = 650_000;
const CATALOG_TTL_MS = 5 * 60_000;
const COVER_TTL_MS = 10 * 60_000;
const MAX_COVER_CACHE = 96;
const COVER_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,120}\.webp$/i;

const catalogCache = new Map(); // key -> { fetchedAt, value, inFlight }
const coverCache = new Map(); // name -> { fetchedAt, buf }

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function makeError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

export function isValidPrivateCatalogBoard(board) {
  return typeof board === "string" && PRIVATE_CATALOG_BOARDS.includes(board);
}

export function isValidCoverName(name) {
  return typeof name === "string" && COVER_NAME_RE.test(name) && !name.includes("..");
}

export function encodeCatalogDocument(payload, updatedAt = new Date().toISOString()) {
  const rawJson = Buffer.from(JSON.stringify(payload), "utf8");
  const compressed = gzipSync(rawJson, { level: 9 });
  const encoded = compressed.toString("base64");
  const sha256 = sha256Hex(rawJson);

  if (encoded.length <= CHUNK_CHAR_LIMIT) {
    return {
      meta: {
        version: 1,
        encoding: "gzip-base64",
        chunked: false,
        chunkCount: 0,
        bytes: rawJson.length,
        compressedBytes: compressed.length,
        sha256,
        updatedAt,
        data: encoded,
      },
      chunks: [],
    };
  }

  const chunks = [];
  for (let offset = 0; offset < encoded.length; offset += CHUNK_CHAR_LIMIT) {
    chunks.push(encoded.slice(offset, offset + CHUNK_CHAR_LIMIT));
  }
  return {
    meta: {
      version: 1,
      encoding: "gzip-base64",
      chunked: true,
      chunkCount: chunks.length,
      bytes: rawJson.length,
      compressedBytes: compressed.length,
      sha256,
      updatedAt,
    },
    chunks,
  };
}

export function decodeCatalogDocument(meta, chunks = []) {
  if (!meta || typeof meta !== "object") {
    throw makeError("Private catalog document missing", 404);
  }
  let encoded = "";
  if (meta.chunked) {
    const expected = Number(meta.chunkCount || 0);
    if (!Number.isInteger(expected) || expected <= 0 || chunks.length !== expected) {
      throw makeError("Private catalog chunks incomplete", 503);
    }
    encoded = chunks.join("");
  } else if (typeof meta.data === "string" && meta.data.length > 0) {
    encoded = meta.data;
  } else {
    throw makeError("Private catalog data missing", 503);
  }

  const compressed = Buffer.from(encoded, "base64");
  const rawJson = gunzipSync(compressed);
  if (meta.sha256 && sha256Hex(rawJson) !== meta.sha256) {
    throw makeError("Private catalog checksum mismatch", 503);
  }
  return JSON.parse(rawJson.toString("utf8"));
}

export async function savePrivateCatalog(db, key, payload, updatedAt = new Date().toISOString()) {
  if (!ALL_CATALOG_KEYS.has(key)) {
    throw makeError(`Invalid private catalog key: ${key}`, 400);
  }
  const { meta, chunks } = encodeCatalogDocument(payload, updatedAt);
  const docRef = db.collection(CATALOG_COLLECTION).doc(key);
  await docRef.set(meta);
  if (chunks.length > 0) {
    const sub = docRef.collection("chunks");
    for (let i = 0; i < chunks.length; i++) {
      await sub.doc(String(i)).set({ index: i, data: chunks[i], updatedAt });
    }
  }
  catalogCache.set(key, { fetchedAt: Date.now(), value: payload, inFlight: null });
  return {
    key,
    bytes: meta.bytes,
    compressedBytes: meta.compressedBytes,
    chunkCount: meta.chunkCount,
    sha256: meta.sha256,
    updatedAt,
  };
}

export async function loadPrivateCatalog(db, key, { forceFresh = false } = {}) {
  if (!ALL_CATALOG_KEYS.has(key)) {
    throw makeError(`Unknown private catalog: ${key}`, 404);
  }
  const existing = catalogCache.get(key);
  const now = Date.now();
  if (!forceFresh && existing?.value !== undefined && now - existing.fetchedAt < CATALOG_TTL_MS) {
    return existing.value;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const task = (async () => {
    const docRef = db.collection(CATALOG_COLLECTION).doc(key);
    const snap = await docRef.get();
    if (!snap?.exists) {
      throw makeError(`Private catalog not provisioned: ${key}`, 503);
    }
    const meta = snap.data();
    let chunks = [];
    if (meta?.chunked) {
      const count = Number(meta.chunkCount || 0);
      const sub = docRef.collection("chunks");
      const reads = [];
      for (let i = 0; i < count; i++) {
        reads.push(sub.doc(String(i)).get());
      }
      const snaps = await Promise.all(reads);
      chunks = snaps.map((s) => (s?.exists ? s.data()?.data || "" : ""));
    }
    const value = decodeCatalogDocument(meta, chunks);
    catalogCache.set(key, { fetchedAt: Date.now(), value, inFlight: null });
    return value;
  })().catch((err) => {
    if (existing?.value !== undefined) {
      catalogCache.set(key, { fetchedAt: existing.fetchedAt, value: existing.value, inFlight: null });
    } else {
      catalogCache.delete(key);
    }
    throw err;
  });

  catalogCache.set(key, { fetchedAt: existing?.fetchedAt || 0, value: existing?.value, inFlight: task });
  return task;
}

export async function getCatalogIndex(db, { forceFresh = false, fallbackPath = "" } = {}) {
  try {
    return await loadPrivateCatalog(db, "catalog-index", { forceFresh });
  } catch (err) {
    if (fallbackPath) {
      try {
        const local = JSON.parse(await readFile(fallbackPath, "utf8"));
        catalogCache.set("catalog-index", { fetchedAt: Date.now(), value: local, inFlight: null });
        return local;
      } catch {
        // Ignore fallback failure and surface original error
      }
    }
    throw err;
  }
}

export async function saveBookCover(db, filename, buf, updatedAt = new Date().toISOString()) {
  if (!isValidCoverName(filename)) {
    throw makeError(`Invalid cover filename: ${filename}`, 400);
  }
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const sha256 = sha256Hex(bytes);
  await db.collection(COVER_COLLECTION).doc(filename).set({
    contentType: "image/webp",
    size: bytes.length,
    sha256,
    updatedAt,
    data: bytes,
  });
  putCoverCache(filename, bytes);
  return { filename, size: bytes.length, sha256 };
}

function putCoverCache(filename, buf) {
  if (coverCache.has(filename)) {
    coverCache.delete(filename);
  } else if (coverCache.size >= MAX_COVER_CACHE) {
    const oldest = coverCache.keys().next().value;
    if (oldest) coverCache.delete(oldest);
  }
  coverCache.set(filename, { fetchedAt: Date.now(), buf });
}

export async function getBookCover(db, filename) {
  if (!isValidCoverName(filename)) {
    throw makeError("Invalid cover name", 400);
  }
  const cached = coverCache.get(filename);
  if (cached && Date.now() - cached.fetchedAt < COVER_TTL_MS) {
    coverCache.delete(filename);
    coverCache.set(filename, cached);
    return { buf: cached.buf, mime: "image/webp" };
  }
  const snap = await db.collection(COVER_COLLECTION).doc(filename).get();
  if (!snap?.exists) {
    throw makeError("Cover not found", 404);
  }
  const doc = snap.data();
  const raw = doc?.data;
  const buf = Buffer.isBuffer(raw)
    ? raw
    : raw instanceof Uint8Array
      ? Buffer.from(raw)
      : typeof raw === "string"
        ? Buffer.from(raw, "base64")
        : null;
  if (!buf || buf.length === 0) {
    throw makeError("Cover data missing", 404);
  }
  putCoverCache(filename, buf);
  return { buf, mime: doc?.contentType || "image/webp" };
}

export function buildCatalogIndexFromPayloads({ books, music, cosmic, series, steam }, generatedAt = new Date().toISOString()) {
  return {
    generatedAt,
    books: (books?.books || []).map((b) => ({
      id: b.id,
      notionId: b.notionId || "",
      title: b.title || "",
      en: b.en || "",
    })),
    music: (music?.tracks || []).map((t) => ({
      id: t.id,
      appleId: t.appleId || "",
      notionId: t.notionId || "",
      title: t.title || "",
      artist: t.artist || "",
    })),
    cosmic: (cosmic?.books || []).map((b) => ({
      id: b.id,
      title: b.title || "",
      en: b.en || "",
    })),
    series: (Array.isArray(series) ? series : []).map((s) => ({
      imdbId: s.imdbId,
      zh: s.zh || "",
      en: s.en || "",
    })),
    steam: (Array.isArray(steam) ? steam : []).map((g) => ({
      id: g.id,
      app: g.app ?? null,
      name: g.name || "",
      en: g.en || "",
      appName: g.appName || "",
    })),
  };
}

export function invalidateCatalogCache(key = null) {
  if (key) {
    catalogCache.delete(key);
  } else {
    catalogCache.clear();
    coverCache.clear();
  }
}
