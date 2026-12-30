// Unlike public preview layouts this file contains no static records.
// Callers supply only an integer slot and cannot select a filesystem path.
// Supports both Firestore private collections (`private_maoku_journal` / `private_maoku_art`)
// and legacy encrypted archive (`journal.enc` + `JOURNAL_CONTENT_KEY`).
import { createDecipheriv, createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { gunzipSync, gzipSync } from "node:zlib";

export const MAOKU_JOURNAL_COLLECTION = "private_maoku_journal";
export const MAOKU_JOURNAL_DOC_ID = "current";
export const MAOKU_ART_COLLECTION = "private_maoku_art";

const JOURNAL_TTL_MS = 5 * 60_000;
const NEGATIVE_TTL_MS = 30_000;
const ART_TTL_MS = 10 * 60_000;
const MAX_ART_CACHE = 48;

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function isWebpBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 13 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  );
}

export function validateJournalData(data) {
  if (
    !data ||
    typeof data !== "object" ||
    !data.meta ||
    typeof data.meta !== "object" ||
    ![data.ideas, data.stories, data.artworks].every(Array.isArray) ||
    data.artworks.length > 5000
  ) {
    throw Error("Invalid journal data structure");
  }
  return data;
}

export function encodeJournalDocument(data, updatedAt = new Date().toISOString()) {
  validateJournalData(data);
  const rawJson = Buffer.from(JSON.stringify(data), "utf8");
  const compressed = gzipSync(rawJson, { level: 9 });
  return {
    version: 1,
    encoding: "gzip-base64",
    slotCount: data.artworks.length * 2,
    bytes: rawJson.length,
    compressedBytes: compressed.length,
    sha256: sha256Hex(rawJson),
    updatedAt,
    data: compressed.toString("base64"),
  };
}

export function decodeJournalDocument(doc) {
  if (!doc || typeof doc !== "object" || typeof doc.data !== "string" || !doc.data) {
    throw Error("Invalid journal document");
  }
  const compressed = Buffer.from(doc.data, "base64");
  const rawJson = gunzipSync(compressed);
  if (doc.sha256 && sha256Hex(rawJson) !== doc.sha256) {
    throw Error("Journal checksum mismatch");
  }
  const parsed = JSON.parse(rawJson.toString("utf8"));
  validateJournalData(parsed);
  const expectedSlots = parsed.artworks.length * 2;
  if (doc.slotCount !== undefined && Number(doc.slotCount) !== expectedSlots) {
    throw Error("Journal slot count mismatch");
  }
  return { data: parsed, slotCount: expectedSlots };
}

export function decodeJournal(ciphertext, key) {
  if (!/^[0-9a-f]{64}$/.test(key) || ciphertext.length < 32) throw Error("Invalid journal configuration");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), ciphertext.subarray(0, 12));
  decipher.setAuthTag(ciphertext.subarray(12, 28));
  const raw = Buffer.concat([decipher.update(ciphertext.subarray(28)), decipher.final()]);
  const length = raw.readUInt32LE(0);
  if (!length || length > 2e6) throw Error("Invalid journal metadata");
  const { format, data, sizes } = JSON.parse(raw.subarray(4, 4 + length).toString("utf8"));
  if (
    format !== "journal-1" ||
    !data?.meta ||
    ![data.ideas, data.stories, data.artworks, sizes].every(Array.isArray) ||
    sizes.length !== data.artworks.length * 2 ||
    sizes.length > 10000
  ) {
    throw Error("Invalid archive");
  }
  let offset = 4 + length;
  const images = sizes.map((size) => {
    if (!Number.isSafeInteger(size) || size < 13 || size > 12e6 || offset + size > raw.length) {
      throw Error("Invalid asset length");
    }
    const img = raw.subarray(offset, offset + size);
    offset += size;
    if (!isWebpBuffer(img)) throw Error("Invalid asset type");
    return img;
  });
  if (offset !== raw.length) throw Error("Invalid payload size");
  return {
    data,
    image(slot) {
      return Number.isSafeInteger(slot) && slot >= 0 && slot < images.length ? images[slot] : null;
    },
  };
}

export async function loadJournal() {
  const key = process.env.JOURNAL_CONTENT_KEY;
  if (!key) return null;
  return decodeJournal(await readFile(new URL("./journal.enc", import.meta.url)), key);
}

export function createJournalStore({ legacy = null, getDb = null } = {}) {
  let docCache = null; // { fetchedAt, entry: { data, slotCount } | null }
  let docInFlight = null;
  const artCache = new Map(); // slot -> { fetchedAt, buf }

  function putArtCache(slot, buf) {
    if (artCache.has(slot)) {
      artCache.delete(slot);
    } else if (artCache.size >= MAX_ART_CACHE) {
      const oldest = artCache.keys().next().value;
      if (oldest !== undefined) artCache.delete(oldest);
    }
    artCache.set(slot, { fetchedAt: Date.now(), buf });
  }

  async function readFirestoreJournal({ forceFresh = false } = {}) {
    if (typeof getDb !== "function") return null;
    const now = Date.now();
    if (!forceFresh && docCache) {
      const ttl = docCache.entry ? JOURNAL_TTL_MS : NEGATIVE_TTL_MS;
      if (now - docCache.fetchedAt < ttl) return docCache.entry;
    }
    if (docInFlight) return docInFlight;

    docInFlight = (async () => {
      try {
        const db = getDb();
        if (!db) return null;
        const snap = await db.collection(MAOKU_JOURNAL_COLLECTION).doc(MAOKU_JOURNAL_DOC_ID).get();
        if (!snap?.exists) {
          docCache = { fetchedAt: Date.now(), entry: null };
          return null;
        }
        const entry = decodeJournalDocument(snap.data());
        docCache = { fetchedAt: Date.now(), entry };
        return entry;
      } catch {
        if (docCache?.entry) return docCache.entry;
        docCache = { fetchedAt: Date.now(), entry: null };
        return null;
      } finally {
        docInFlight = null;
      }
    })();

    return docInFlight;
  }

  async function getData({ forceFresh = false } = {}) {
    const fsEntry = await readFirestoreJournal({ forceFresh });
    if (fsEntry?.data) return fsEntry.data;
    return legacy?.data || null;
  }

  async function hasJournal() {
    if (legacy?.data) return true;
    const fsEntry = await readFirestoreJournal();
    return Boolean(fsEntry?.data);
  }

  async function getArt(slot) {
    if (!Number.isSafeInteger(slot) || slot < 0 || slot >= 10000) return null;

    const fsEntry = await readFirestoreJournal();
    if (fsEntry) {
      if (slot >= fsEntry.slotCount) return null;
      const cached = artCache.get(slot);
      if (cached && Date.now() - cached.fetchedAt < ART_TTL_MS) {
        artCache.delete(slot);
        artCache.set(slot, cached);
        return cached.buf;
      }
      const db = typeof getDb === "function" ? getDb() : null;
      if (!db) return null;
      const snap = await db.collection(MAOKU_ART_COLLECTION).doc(String(slot)).get();
      if (!snap?.exists) return null;
      const raw = snap.data()?.data;
      const buf = Buffer.isBuffer(raw)
        ? raw
        : raw instanceof Uint8Array
          ? Buffer.from(raw)
          : typeof raw === "string"
            ? Buffer.from(raw, "base64")
            : null;
      if (!isWebpBuffer(buf)) return null;
      putArtCache(slot, buf);
      return buf;
    }

    return legacy?.image(slot) || null;
  }

  function invalidate() {
    docCache = null;
    artCache.clear();
  }

  return { hasJournal, getData, getArt, invalidate };
}

