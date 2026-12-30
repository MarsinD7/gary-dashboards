#!/usr/bin/env node
/**
 * Upload an out-of-repo prepared Maoku journal bundle (data.json + img/<slot>.webp)
 * into Firestore private collections (`private_maoku_journal/current` and
 * `private_maoku_art/<slot>`) via Firestore REST API using gcloud auth, with
 * SHA-256 read-back verification.
 *
 * Usage:
 *   node tools/sync-maoku-firestore.mjs /tmp/maoku-sync-work [--project=bright-insight-0skhn] [--dry-run]
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  MAOKU_ART_COLLECTION,
  MAOKU_JOURNAL_COLLECTION,
  MAOKU_JOURNAL_DOC_ID,
  decodeJournalDocument,
  encodeJournalDocument,
  validateJournalData,
} from "../cloud-sync/journal.mjs";

function parseArg(prefix, fallback) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

function sha256Hex(buf) {
  return createHash("sha256").update(buf).digest("hex");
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

async function main() {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!dir) {
    throw new Error("Usage: node tools/sync-maoku-firestore.mjs <work-dir> [--project=...] [--dry-run]");
  }
  const project = parseArg("--project=", "bright-insight-0skhn");
  const dryRun = process.argv.includes("--dry-run");
  const now = new Date().toISOString();

  const dataPath = path.join(dir, "data.json");
  const data = validateJournalData(JSON.parse(await readFile(dataPath, "utf8")));
  const slotCount = data.artworks.length * 2;
  const encodedDoc = encodeJournalDocument(data, now);

  const slots = [];
  for (let slot = 0; slot < slotCount; slot++) {
    const buf = await readFile(path.join(dir, "img", `${slot}.webp`));
    if (buf.length < 13 || buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
      throw new Error(`Slot ${slot} is not a valid WebP file`);
    }
    if (buf.length > 900_000) {
      throw new Error(`Slot ${slot} exceeds safe Firestore document size (${buf.length}B)`);
    }
    slots.push({ slot, buf, sha256: sha256Hex(buf) });
  }

  console.log(
    `Prepared maoku journal: ${data.ideas.length} ideas, ${data.stories.length} stories, ${data.artworks.length} artworks (${slotCount} WebP slots, doc=${encodedDoc.compressedBytes}B gzipped).`
  );
  if (dryRun) {
    console.log("[dry-run] Skipping Firestore upload.");
    return;
  }

  const token = getAccessToken();

  // 1. Upload all WebP slots first so data.json never references an unuploaded slot
  const concurrency = 8;
  let verifiedSlots = 0;
  for (let i = 0; i < slots.length; i += concurrency) {
    const batch = slots.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async ({ slot, buf, sha256 }) => {
        const docPath = `${MAOKU_ART_COLLECTION}/${slot}`;
        await firestoreRequest(
          project,
          token,
          "PATCH",
          docPath,
          toFirestoreFields({
            slot,
            contentType: "image/webp",
            size: buf.length,
            sha256,
            updatedAt: now,
            data: buf,
          })
        );
        const check = fromFirestoreDoc(await firestoreRequest(project, token, "GET", docPath));
        if (!Buffer.isBuffer(check.data) || check.data.length !== buf.length || sha256Hex(check.data) !== sha256) {
          throw new Error(`Read-back SHA-256 mismatch for art slot ${slot}`);
        }
        verifiedSlots++;
      })
    );
    if (verifiedSlots % 16 === 0 || verifiedSlots === slots.length) {
      console.log(`  [VERIFIED] ${MAOKU_ART_COLLECTION}: ${verifiedSlots}/${slots.length}`);
    }
  }

  // 2. Upload and verify the journal metadata/text document atomically last
  const journalPath = `${MAOKU_JOURNAL_COLLECTION}/${MAOKU_JOURNAL_DOC_ID}`;
  await firestoreRequest(project, token, "PATCH", journalPath, toFirestoreFields(encodedDoc));
  const readDoc = fromFirestoreDoc(await firestoreRequest(project, token, "GET", journalPath));
  const decoded = decodeJournalDocument(readDoc);
  const origHash = sha256Hex(Buffer.from(JSON.stringify(data), "utf8"));
  const readHash = sha256Hex(Buffer.from(JSON.stringify(decoded.data), "utf8"));
  if (origHash !== readHash) {
    throw new Error("Journal JSON read-back SHA-256 mismatch");
  }
  console.log(`  [VERIFIED] ${journalPath} (sha256=${readHash.slice(0, 12)}, slots=${decoded.slotCount})`);
  console.log(`Maoku Firestore sync complete (${project}).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
