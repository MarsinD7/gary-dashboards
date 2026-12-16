#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const jsonPath = resolve(dir, "data.json");
const jsPath = resolve(dir, "data.js");

const raw = readFileSync(jsonPath, "utf8");
const parsed = JSON.parse(raw);

// Validate minimal structure so accidental typos fail loudly before push.
for (const key of ["meta", "ideas", "stories", "artworks"]) {
  if (!parsed[key]) throw new Error(`Missing required key "${key}" in data.json`);
}

const out = `// Auto-generated from data.json by build-data.mjs. Do not edit manually.\nwindow.MAOKU_DATA = ${JSON.stringify(parsed, null, 2)};\n`;
writeFileSync(jsPath, out, "utf8");
console.log(
  `Synced data.js: ${parsed.ideas.length} ideas, ${parsed.stories.length} stories, ${parsed.artworks.length} artworks.`
);
