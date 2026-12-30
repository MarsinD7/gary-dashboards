import test from "node:test";
import assert from "node:assert/strict";
import { createCipheriv, randomBytes } from "node:crypto";
import {
  MAOKU_ART_COLLECTION,
  MAOKU_JOURNAL_COLLECTION,
  MAOKU_JOURNAL_DOC_ID,
  createJournalStore,
  decodeJournal,
  decodeJournalDocument,
  encodeJournalDocument,
} from "./journal.mjs";

const image = Buffer.from("RIFF1234WEBPfixture");
const key = randomBytes(32);
const data = { meta: { title: "测试手账", syncedAt: "2026-12-30" }, ideas: [], stories: [], artworks: [{ id: "sample" }] };

function archive(sizes = [image.length, image.length]) {
  const json = Buffer.from(JSON.stringify({ format: "journal-1", data, sizes }));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(json.length);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const bytes = Buffer.concat([cipher.update(Buffer.concat([header, json, image, image])), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]);
}

test("only valid numeric journal slots return WebP bytes", () => {
  const journal = decodeJournal(archive(), key.toString("hex"));
  assert.deepEqual(journal.data, data);
  assert.deepEqual(journal.image(0), image);
  assert.deepEqual(journal.image(1), image);
  for (const bad of [-1, 2, 1.5, "0", "../journal.enc", undefined]) assert.equal(journal.image(bad), null);
});

test("an incomplete or corrupted private collection never becomes ready", () => {
  const wrongSize = archive([image.length, image.length - 1]);
  const broken = archive();
  broken[broken.length - 1] ^= 1;
  for (const invalid of [archive([]), wrongSize, broken, Buffer.alloc(0)]) {
    assert.throws(() => decodeJournal(invalid, key.toString("hex")));
  }
  assert.throws(() => decodeJournal(archive(), ""));
});

test("Firestore journal document encodes/decodes and detects tampering", () => {
  const encoded = encodeJournalDocument(data, "2026-12-30T00:00:00Z");
  assert.equal(encoded.slotCount, 2);
  const decoded = decodeJournalDocument(encoded);
  assert.deepEqual(decoded.data, data);
  assert.equal(decoded.slotCount, 2);
  assert.throws(() => decodeJournalDocument({ ...encoded, sha256: "0".repeat(64) }));
  assert.throws(() => decodeJournalDocument({ ...encoded, slotCount: 99 }));
});

test("createJournalStore reads Firestore journal and WebP art slots safely", async () => {
  const encoded = encodeJournalDocument(data, "2026-12-30T00:00:00Z");
  const docs = new Map([
    [`${MAOKU_JOURNAL_COLLECTION}/${MAOKU_JOURNAL_DOC_ID}`, encoded],
    [`${MAOKU_ART_COLLECTION}/0`, { slot: 0, contentType: "image/webp", data: image }],
    [`${MAOKU_ART_COLLECTION}/1`, { slot: 1, contentType: "image/webp", data: image }],
  ]);
  const fakeDb = {
    collection(col) {
      return {
        doc(id) {
          return {
            async get() {
              const val = docs.get(`${col}/${id}`);
              return { exists: Boolean(val), data: () => val };
            },
          };
        },
      };
    },
  };
  const store = createJournalStore({ getDb: () => fakeDb });
  assert.equal(await store.hasJournal(), true);
  assert.deepEqual(await store.getData(), data);
  assert.deepEqual(await store.getArt(0), image);
  assert.deepEqual(await store.getArt(1), image);
  for (const bad of [-1, 2, 1.5, "0", "../x", undefined]) {
    assert.equal(await store.getArt(bad), null);
  }
});

