#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const JSON_PATH = path.join(DIR, "data.json");
const JS_PATH = path.join(DIR, "data.js");
const IMG_DIR = path.join(DIR, "img");
const VAULT_DIR = path.join(DIR, "vault");

// Family-shareable public board privacy guard
const FORBIDDEN_PATTERNS = [
  /sheeran/i,
  /四岁/,
  /4岁/,
  /大班/,
  /幼儿园/,
  /上海/,
  /外滩/,
  /浦东/,
  /糖尿病/,
  /一型/,
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
];

function validateData(data) {
  for (const key of ["meta", "ideas", "stories", "artworks"]) {
    if (!(key in data)) throw new Error(`Missing required key "${key}" in data.json`);
  }

  const ideas = new Map(data.ideas.map((i) => [i.id, i]));
  const stories = new Map(data.stories.map((s) => [s.id, s]));
  const chapters = new Map();
  for (const s of data.stories) {
    for (const c of s.chapters || []) {
      chapters.set(c.id, c);
    }
  }
  const arts = new Map(data.artworks.map((a) => [a.id, a]));

  for (const idea of data.ideas) {
    for (const sid of idea.storyIds || []) {
      if (!stories.has(sid)) throw new Error(`Idea "${idea.id}" references missing storyId "${sid}"`);
    }
  }
  for (const story of data.stories) {
    for (const iid of story.ideaIds || []) {
      if (!ideas.has(iid)) throw new Error(`Story "${story.id}" references missing ideaId "${iid}"`);
    }
    for (const aid of story.artworkIds || []) {
      if (!arts.has(aid)) throw new Error(`Story "${story.id}" references missing artworkId "${aid}"`);
    }
    for (const ch of story.chapters || []) {
      for (const aid of ch.artworkIds || []) {
        if (!arts.has(aid)) throw new Error(`Chapter "${ch.id}" references missing artworkId "${aid}"`);
      }
    }
  }

  const referenced = new Set();
  for (const art of data.artworks) {
    if (art.storyId && !stories.has(art.storyId)) {
      throw new Error(`Artwork "${art.id}" references missing storyId "${art.storyId}"`);
    }
    if (art.chapterId && !chapters.has(art.chapterId)) {
      throw new Error(`Artwork "${art.id}" references missing chapterId "${art.chapterId}"`);
    }
    for (const field of ["src", "thumb"]) {
      const rel = art[field];
      if (!rel) throw new Error(`Artwork "${art.id}" missing "${field}"`);
      const full = path.join(DIR, rel);
      if (!existsSync(full)) throw new Error(`Missing image file: ${rel}`);
      referenced.add(path.basename(rel));
    }
  }

  if (existsSync(IMG_DIR)) {
    const actual = readdirSync(IMG_DIR).filter((f) => /\.(webp|png|jpe?g|gif)$/i.test(f));
    const extras = actual.filter((f) => !referenced.has(f));
    if (extras.length) {
      throw new Error(`Unreferenced image files in maoku/img/: ${extras.join(", ")}`);
    }
  }
}

function checkPrivacy() {
  if (existsSync(VAULT_DIR)) {
    throw new Error("Stale maoku/vault/ directory exists; remove it for public mode");
  }
  const files = ["index.html", "style.css", "app.js", "data.json", "data.js"];
  for (const name of files) {
    const p = path.join(DIR, name);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, "utf8");
    for (const re of FORBIDDEN_PATTERNS) {
      if (re.test(text)) {
        throw new Error(`Privacy guard triggered in maoku/${name}: matched ${re}`);
      }
    }
  }
}

function renderJs(parsed) {
  return `// Auto-generated from data.json by build-data.mjs. Do not edit manually.\nwindow.MAOKU_DATA = ${JSON.stringify(parsed, null, 2)};\n`;
}

const args = process.argv.slice(2);
if (!existsSync(JSON_PATH)) {
  throw new Error(`Missing ${JSON_PATH}`);
}
const parsed = JSON.parse(readFileSync(JSON_PATH, "utf8"));
validateData(parsed);

if (args[0] === "--check") {
  if (!existsSync(JS_PATH)) {
    throw new Error("Missing maoku/data.js; run: node maoku/build-data.mjs");
  }
  const expected = renderJs(parsed);
  const actual = readFileSync(JS_PATH, "utf8");
  if (actual !== expected) {
    throw new Error("maoku/data.js is out of sync with maoku/data.json; run: node maoku/build-data.mjs");
  }
  checkPrivacy();
  console.log(
    `[maoku/build-data] OK: ${parsed.ideas.length} ideas, ${parsed.stories.length} stories, ${parsed.artworks.length} artworks (public desensitized mode).`
  );
} else {
  writeFileSync(JS_PATH, renderJs(parsed), "utf8");
  checkPrivacy();
  console.log(
    `[maoku/build-data] Synced data.js: ${parsed.ideas.length} ideas, ${parsed.stories.length} stories, ${parsed.artworks.length} artworks.`
  );
}
