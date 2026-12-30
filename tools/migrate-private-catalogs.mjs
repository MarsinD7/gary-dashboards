#!/usr/bin/env node
/**
 * One-time / on-demand migration utility to upload the 6 private dashboard catalogs,
 * catalog-index, and books/covers/*.webp into Firestore (`private_catalogs` and
 * `private_catalog_covers`) via the Firestore REST API using gcloud auth.
 *
 * Usage:
 *   node tools/migrate-private-catalogs.mjs [--project=bright-insight-0skhn] [--dry-run]
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import {
  buildCatalogIndexFromPayloads,
  decodeCatalogDocument,
  encodeCatalogDocument,
  isValidCoverName,
} from "../cloud-sync/private-catalog.mjs";
import { mergeSteamCatalog } from "./sync-notion.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArg(prefix, fallback) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
}

function extractJsExpression(code, expr) {
  const sandbox = { window: {} };
  vm.runInNewContext(`${code}\n;globalThis.__EXTRACTED__ = (${expr});`, sandbox, { timeout: 5000 });
  return sandbox.__EXTRACTED__;
}

function getAccessToken() {
  return execFileSync("gcloud", ["auth", "print-access-token", "--quiet"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function toFirestoreValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) {
    return { bytesValue: Buffer.from(v).toString("base64") };
  }
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === "string") return { stringValue: v };
  throw new Error(`Unsupported Firestore value type: ${typeof v}`);
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return { fields };
}

function fromFirestoreValue(val) {
  if (!val || typeof val !== "object") return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("bytesValue" in val) return Buffer.from(val.bytesValue, "base64");
  if ("nullValue" in val) return null;
  return undefined;
}

function fromFirestoreDoc(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc?.fields || {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

async function firestoreRequest(project, token, method, docPath, body = undefined) {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/(default)/documents/${docPath}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Goog-User-Project": project,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Firestore ${method} ${docPath} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : {};
}

async function loadAllLocalCatalogs() {
  const books = JSON.parse(await readFile(path.join(REPO_ROOT, "books", "data.json"), "utf8"));
  const music = JSON.parse(await readFile(path.join(REPO_ROOT, "music", "data.json"), "utf8"));
  const cosmicRaw = await readFile(path.join(REPO_ROOT, "cosmic", "data.js"), "utf8");
  const seriesRaw = await readFile(path.join(REPO_ROOT, "series", "catalog.js"), "utf8");
  const steamRaw = await readFile(path.join(REPO_ROOT, "steam", "games.js"), "utf8");
  const englishRaw = await readFile(path.join(REPO_ROOT, "business-english", "entries-seed.js"), "utf8");

  const cosmic = extractJsExpression(cosmicRaw, "catalog");
  const series = extractJsExpression(seriesRaw, "CATALOG");
  const steamBase = extractJsExpression(steamRaw, "window.GAMES");
  let steamAdditions = [];
  try {
    steamAdditions = JSON.parse(await readFile(path.join(REPO_ROOT, "steam", "catalog-additions.json"), "utf8"));
  } catch {
    steamAdditions = [];
  }
  const steam = mergeSteamCatalog(steamBase, steamAdditions);
  const businessEnglish = extractJsExpression(englishRaw, "window.BUSINESS_ENGLISH_SEED");

  if (!Array.isArray(books?.books) || books.books.length === 0) throw new Error("books payload empty");
  if (!Array.isArray(music?.tracks) || music.tracks.length === 0) throw new Error("music payload empty");
  if (!Array.isArray(cosmic?.books) || cosmic.books.length === 0) throw new Error("cosmic payload empty");
  if (!Array.isArray(series) || series.length === 0) throw new Error("series payload empty");
  if (!Array.isArray(steam) || steam.length === 0) throw new Error("steam payload empty");
  if (!Array.isArray(businessEnglish) || businessEnglish.length === 0) throw new Error("business-english payload empty");

  const catalogIndex = buildCatalogIndexFromPayloads({ books, music, cosmic, series, steam });

  return {
    books,
    cosmic,
    music,
    steam,
    series,
    "business-english": businessEnglish,
    "catalog-index": catalogIndex,
  };
}

async function main() {
  const project = parseArg("--project=", "bright-insight-0skhn");
  const dryRun = process.argv.includes("--dry-run");
  const now = new Date().toISOString();

  const catalogs = await loadAllLocalCatalogs();
  const coversDir = path.join(REPO_ROOT, "books", "covers");
  const coverNames = (await readdir(coversDir)).filter((f) => isValidCoverName(f)).sort();

  console.log(`Prepared ${Object.keys(catalogs).length} catalogs and ${coverNames.length} book covers.`);
  for (const [key, payload] of Object.entries(catalogs)) {
    const enc = encodeCatalogDocument(payload, now);
    console.log(
      `  catalog ${key}: raw=${enc.meta.bytes}B compressed=${enc.meta.compressedBytes}B chunks=${enc.chunks.length} sha256=${enc.meta.sha256.slice(0, 12)}`
    );
  }

  if (dryRun) {
    console.log("[dry-run] Skipping Firestore upload.");
    return;
  }

  const token = getAccessToken();

  // 1. Upload & verify all 7 catalog documents
  for (const [key, payload] of Object.entries(catalogs)) {
    const { meta, chunks } = encodeCatalogDocument(payload, now);
    await firestoreRequest(project, token, "PATCH", `private_catalogs/${encodeURIComponent(key)}`, toFirestoreFields(meta));
    for (let i = 0; i < chunks.length; i++) {
      await firestoreRequest(
        project,
        token,
        "PATCH",
        `private_catalogs/${encodeURIComponent(key)}/chunks/${i}`,
        toFirestoreFields({ index: i, data: chunks[i], updatedAt: now })
      );
    }

    // Read-back verification
    const readDoc = fromFirestoreDoc(
      await firestoreRequest(project, token, "GET", `private_catalogs/${encodeURIComponent(key)}`)
    );
    const readChunks = [];
    if (readDoc.chunked) {
      for (let i = 0; i < readDoc.chunkCount; i++) {
        const cDoc = fromFirestoreDoc(
          await firestoreRequest(project, token, "GET", `private_catalogs/${encodeURIComponent(key)}/chunks/${i}`)
        );
        readChunks.push(cDoc.data || "");
      }
    }
    const decoded = decodeCatalogDocument(readDoc, readChunks);
    const origHash = sha256Hex(Buffer.from(JSON.stringify(payload), "utf8"));
    const readHash = sha256Hex(Buffer.from(JSON.stringify(decoded), "utf8"));
    if (origHash !== readHash) {
      throw new Error(`Read-back SHA-256 mismatch for catalog ${key}`);
    }
    console.log(`  [VERIFIED] private_catalogs/${key} (sha256=${readHash.slice(0, 12)})`);
  }

  // 2. Upload & verify all 183 book covers with bounded concurrency
  const concurrency = 12;
  let uploaded = 0;
  for (let i = 0; i < coverNames.length; i += concurrency) {
    const batch = coverNames.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (filename) => {
        const buf = await readFile(path.join(coversDir, filename));
        const sha = sha256Hex(buf);
        const docPath = `private_catalog_covers/${encodeURIComponent(filename)}`;
        await firestoreRequest(
          project,
          token,
          "PATCH",
          docPath,
          toFirestoreFields({
            contentType: "image/webp",
            size: buf.length,
            sha256: sha,
            updatedAt: now,
            data: buf,
          })
        );
        const check = fromFirestoreDoc(await firestoreRequest(project, token, "GET", docPath));
        if (!Buffer.isBuffer(check.data) || check.data.length !== buf.length || sha256Hex(check.data) !== sha) {
          throw new Error(`Cover read-back verification failed: ${filename}`);
        }
        uploaded++;
      })
    );
    if (uploaded % 48 === 0 || uploaded === coverNames.length) {
      console.log(`  [VERIFIED] book covers: ${uploaded}/${coverNames.length}`);
    }
  }

  console.log(`Migration complete: 7 catalogs + ${uploaded} covers verified in Firestore (${project}).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
