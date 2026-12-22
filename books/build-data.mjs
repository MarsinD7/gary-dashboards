#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const jsonPath = resolve(dir, "data.json");
const jsPath = resolve(dir, "data.js");

const raw = readFileSync(jsonPath, "utf8");
const data = JSON.parse(raw);

function assert(cond, msg) {
  if (!cond) throw new Error(`[books/build-data] ${msg}`);
}

for (const key of ["meta", "partitions", "tastePresets", "tasteNotes", "books", "discoveryPool"]) {
  assert(data[key], `Missing required top-level key "${key}"`);
}

const validPartitions = new Set(data.partitions.map((p) => p.id));
const validTags = new Set(data.partitions.flatMap((p) => p.tags));

function normalizeTitle(s) {
  return String(s || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s·•:：\-—–_'"`’‘“”《》【】()（）!?！？,，.。]/g, "")
    .trim();
}

function validateUrl(url, ctx) {
  assert(typeof url === "string" && /^https:\/\//.test(url), `Invalid https URL in ${ctx}: ${url}`);
}

function validateBook(book, poolName, seenIds, seenTitles) {
  assert(book && typeof book === "object", `${poolName}: book must be an object`);
  assert(typeof book.id === "string" && /^[a-z0-9-]+$/.test(book.id), `${poolName}: invalid id "${book.id}"`);
  assert(!seenIds.has(book.id), `Duplicate id "${book.id}"`);
  seenIds.add(book.id);

  assert(typeof book.title === "string" && book.title.trim().length > 0, `${poolName}:${book.id} missing title`);
  const titleKey = normalizeTitle(book.title);
  assert(!seenTitles.has(titleKey), `Duplicate title across library/discovery: "${book.title}"`);
  seenTitles.add(titleKey);

  assert(typeof book.author === "string" && book.author.trim().length > 0, `${poolName}:${book.id} missing author`);
  assert(validPartitions.has(book.partition), `${poolName}:${book.id} invalid partition "${book.partition}"`);
  assert(Array.isArray(book.tags) && book.tags.length >= 1, `${poolName}:${book.id} must have >=1 tag`);
  for (const tag of book.tags) {
    assert(validTags.has(tag), `${poolName}:${book.id} unknown tag "${tag}"`);
  }
  assert(typeof book.summary === "string" && book.summary.trim().length > 0, `${poolName}:${book.id} missing summary`);

  if (book.ratings?.douban) {
    const db = book.ratings.douban;
    assert(typeof db.score === "number" && db.score > 0 && db.score <= 10, `${book.id} invalid Douban score ${db.score}`);
    validateUrl(db.url, `${book.id}.ratings.douban.url`);
  }
  if (book.ratings?.goodreads) {
    const gr = book.ratings.goodreads;
    assert(typeof gr.score === "number" && gr.score > 0 && gr.score <= 5, `${book.id} invalid Goodreads score ${gr.score}`);
    validateUrl(gr.url, `${book.id}.ratings.goodreads.url`);
  }
  assert(Array.isArray(book.links) && book.links.length >= 1, `${book.id} must have >=1 external link`);
  for (const link of book.links) {
    validateUrl(link.url, `${book.id}.links(${link.label})`);
  }
}

const seenIds = new Set();
const seenTitles = new Set();
for (const book of data.books) {
  assert(typeof book.notionId === "string" && book.notionId.length >= 32, `library:${book.id} missing notionId`);
  validateBook(book, "books", seenIds, seenTitles);
}
for (const rec of data.discoveryPool) {
  validateBook(rec, "discoveryPool", seenIds, seenTitles);
}

// Privacy guard: ensure public book catalog never commits personal records, shelf numbers, taste notes, or Notion links
assert(!(data.tasteNotes?.summary || "").trim(), "Privacy guard: tasteNotes.summary must be empty");
assert(!Array.isArray(data.tasteNotes?.authors) || data.tasteNotes.authors.length === 0, "Privacy guard: tasteNotes.authors must be empty");
assert(!Array.isArray(data.tasteNotes?.seedFavoriteAuthors) || data.tasteNotes.seedFavoriteAuthors.length === 0, "Privacy guard: tasteNotes.seedFavoriteAuthors must be empty");
for (const book of data.books) {
  assert(!book.shelf, `Privacy guard: ${book.id} must not commit physical shelf coordinate`);
  assert(!Array.isArray(book.collectionSources) || book.collectionSources.length === 0, `Privacy guard: ${book.id} must not commit personal collectionSources`);
  assert(!book.versionScope, `Privacy guard: ${book.id} must not commit personal versionScope`);
  const ir = book.initialRecord || {};
  assert(!ir.status || ir.status === "unknown", `Privacy guard: ${book.id} initialRecord.status must be unknown`);
  assert(!ir.favorite && !ir.preference && ir.rating == null, `Privacy guard: ${book.id} must not commit personal rating/preference`);
  assert(!ir.review && !ir.reason && !ir.nextStep && !ir.progressText, `Privacy guard: ${book.id} must not commit personal notes`);
  assert(!book.links.some((l) => l.kind === "notion" || /notion\.(so|site|com)/i.test(l.url)), `Privacy guard: ${book.id} must not commit Notion URL`);
}

// Verify every tag in taxonomy has at least 2 total candidates across library + discovery
const tagCounts = new Map([...validTags].map((t) => [t, 0]));
for (const item of [...data.books, ...data.discoveryPool]) {
  for (const t of item.tags) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
}
const sparse = [...tagCounts.entries()].filter(([, n]) => n < 2);
if (sparse.length) {
  console.warn("[books/build-data] WARN sparse tags (<2 books):", sparse);
}

const out = `// Auto-generated from data.json by build-data.mjs. Do not edit manually.\nwindow.BOOKS_DATA = ${JSON.stringify(data, null, 2)};\n`;
writeFileSync(jsPath, out, "utf8");

const doubanLib = data.books.filter((b) => b.ratings?.douban).length;
const doubanRec = data.discoveryPool.filter((b) => b.ratings?.douban).length;
console.log(
  `Synced books/data.js: ${data.books.length} library books (${doubanLib} Douban rated) + ${data.discoveryPool.length} discovery books (${doubanRec} Douban rated), ${validTags.size} theme tags.`
);
