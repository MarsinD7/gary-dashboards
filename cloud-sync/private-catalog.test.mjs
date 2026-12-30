import test from "node:test";
import assert from "node:assert/strict";
import {
  PRIVATE_CATALOG_BOARDS,
  buildCatalogIndexFromPayloads,
  decodeCatalogDocument,
  encodeCatalogDocument,
  getBookCover,
  getCatalogIndex,
  invalidateCatalogCache,
  isValidCoverName,
  isValidPrivateCatalogBoard,
  loadPrivateCatalog,
  saveBookCover,
  savePrivateCatalog,
} from "./private-catalog.mjs";

function makeFakeDb() {
  const store = new Map();
  function collection(prefix) {
    return {
      doc(id) {
        const key = `${prefix}/${id}`;
        return {
          async set(data) {
            store.set(key, data);
          },
          async get() {
            const exists = store.has(key);
            return { exists, data: () => store.get(key) };
          },
          collection(sub) {
            return collection(`${key}/${sub}`);
          },
        };
      },
    };
  }
  return { collection, store };
}

test("private catalog encodes, compresses, checksums, and round-trips via Firestore", async () => {
  invalidateCatalogCache();
  const db = makeFakeDb();
  const sample = { meta: { version: 1 }, books: [{ id: "b1", title: "Test Book", notionId: "n1" }] };
  const saved = await savePrivateCatalog(db, "books", sample, "2026-12-30T00:00:00.000Z");
  assert.equal(saved.key, "books");
  assert.equal(saved.chunkCount, 0);

  invalidateCatalogCache("books");
  const loaded = await loadPrivateCatalog(db, "books");
  assert.deepEqual(loaded, sample);
});

test("private catalog rejects corrupted checksum or unknown board names", async () => {
  invalidateCatalogCache();
  const encoded = encodeCatalogDocument({ hello: "world" });
  encoded.meta.sha256 = "0".repeat(64);
  assert.throws(() => decodeCatalogDocument(encoded.meta, encoded.chunks), /checksum/i);

  assert.equal(isValidPrivateCatalogBoard("books"), true);
  assert.equal(isValidPrivateCatalogBoard("business-english"), true);
  assert.equal(isValidPrivateCatalogBoard("training"), false);
  assert.equal(isValidPrivateCatalogBoard("../books"), false);
  assert.equal(PRIVATE_CATALOG_BOARDS.length, 6);
});

test("book cover validation blocks traversal and serves stored WebP bytes", async () => {
  invalidateCatalogCache();
  assert.equal(isValidCoverName("changan-lizhi.webp"), true);
  assert.equal(isValidCoverName("1984_cover.webp"), true);
  assert.equal(isValidCoverName("../secret.webp"), false);
  assert.equal(isValidCoverName("sub/dir.webp"), false);
  assert.equal(isValidCoverName("cover.png"), false);
  assert.equal(isValidCoverName("..webp"), false);

  const db = makeFakeDb();
  const bytes = Buffer.from("RIFFxxxxWEBPVP8 ", "ascii");
  await saveBookCover(db, "sample-book.webp", bytes);
  invalidateCatalogCache();
  const fetched = await getBookCover(db, "sample-book.webp");
  assert.equal(fetched.mime, "image/webp");
  assert.deepEqual(fetched.buf, bytes);

  await assert.rejects(() => getBookCover(db, "missing.webp"), (err) => err.status === 404);
  await assert.rejects(() => getBookCover(db, "../etc.webp"), (err) => err.status === 400);
});

test("catalog-index builds cleanly from payloads and loads from Firestore", async () => {
  invalidateCatalogCache();
  const db = makeFakeDb();
  const idx = buildCatalogIndexFromPayloads({
    books: { books: [{ id: "b1", notionId: "nb1", title: "书一", en: "Book 1" }] },
    music: { tracks: [{ id: "m1", appleId: "a1", notionId: "nm1", title: "歌一", artist: "歌手" }] },
    cosmic: { books: [{ id: "c1", title: "海伯利安", en: "Hyperion" }] },
    series: [{ imdbId: "tt1", zh: "剧一", en: "Show 1" }],
    steam: [{ id: "g1", app: 100, name: "游戏一", en: "Game 1", appName: "Game 1" }],
  });
  await savePrivateCatalog(db, "catalog-index", idx);
  invalidateCatalogCache("catalog-index");
  const loaded = await getCatalogIndex(db);
  assert.equal(loaded.books.length, 1);
  assert.equal(loaded.music[0].appleId, "a1");
  assert.equal(loaded.steam[0].app, 100);
});
