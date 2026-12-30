#!/usr/bin/env node
/**
 * Final pre-publish privacy gate for the GitHub Pages staging directory (`site/`).
 *
 * Verifies two independent properties:
 * 1. Every gated entry serves a valid 5-item visitor preview pinned to its layout.json SHA-256.
 * 2. The entire published artifact (including ZIP entries) contains ZERO private catalogs,
 *    book covers, private journal assets, backup slices, bundles, or hardcoded private playlist URLs.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = fileURLToPath(new URL("../", import.meta.url));

const FORBIDDEN_PATHS = new Set([
  "books/data.json",
  "books/data.js",
  "music/data.json",
  "music/data.js",
  "cosmic/data.js",
  "series/catalog.js",
  "steam/games.js",
  "steam/catalog-additions.json",
  "business-english/entries-seed.js",
  "business-english/notion-entries.json",
  "shared/compare.html",
  "shared/deploy/gary-sync-release.zip",
  "cloud-sync/catalog-index.json",
  "flashcards/notion-learned.json",
  "game-for-sheeran-koo/notion-learned.json",
]);

const FORBIDDEN_PREFIXES = [
  "books/covers/",
  "maoku/img/",
  "maoku/vault/",
];

const FORBIDDEN_BASENAME_PATTERNS = [
  /^maoku-private/i,
  /^journal\.enc$/i,
  /^catalog-index\.json$/i,
  /^notion-learned\.json$/i,
  /\.zip\.\d{3}$/i,
  /\.bundle$/i,
  /\.pack$/i,
  /\.bin$/i,
];

const FORBIDDEN_ZIP_ENTRY_PATTERNS = [
  /(^|\/)catalog-index\.json$/i,
  /(^|\/)notion-learned\.json$/i,
  /(^|\/)books\/data\.json$/i,
  /(^|\/)music\/data\.json$/i,
  /(^|\/)maoku\/data\./i,
  /(^|\/)journal\.enc$/i,
  /maoku-private/i,
];

const PRIVATIZED_BOARDS = new Set([
  "books",
  "cosmic",
  "music",
  "steam",
  "series",
  "business-english",
]);

const FORBIDDEN_TEXT_PATTERNS = [
  { label: "hardcoded personal Apple Music playlist ID", re: /pl\.u-JPAZbdqTEXGMlr/i },
];

async function walkFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(full, base)));
    } else if (entry.isFile()) {
      results.push({
        full,
        rel: path.relative(base, full).split(path.sep).join("/"),
      });
    }
  }
  return results;
}

/**
 * Parse ZIP entry names from the End of Central Directory + Central Directory headers
 * without invoking external tools or extracting any bytes to disk.
 */
export function listZipEntries(buf) {
  let eocd = -1;
  const minOffset = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Invalid ZIP archive (missing EOCD)");
  const totalEntries = buf.readUInt16LE(eocd + 10);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const names = [];
  let cursor = cdOffset;
  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      throw new Error("Invalid ZIP central directory entry");
    }
    const nameLen = buf.readUInt16LE(cursor + 28);
    const extraLen = buf.readUInt16LE(cursor + 30);
    const commentLen = buf.readUInt16LE(cursor + 32);
    const name = buf.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
    names.push(name);
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return names;
}

export async function runPrivacyGate(siteDir) {
  const root = path.resolve(siteDir);
  const errors = [];
  const files = await walkFiles(root);
  const relSet = new Set(files.map((f) => f.rel));

  // 1. Forbidden files, directories, slices, bundles, and private journal leaks
  for (const { rel, full } of files) {
    if (FORBIDDEN_PATHS.has(rel)) {
      errors.push(`Forbidden private file in build output: ${rel}`);
    }
    for (const prefix of FORBIDDEN_PREFIXES) {
      if (rel.startsWith(prefix)) {
        errors.push(`Forbidden private directory file in build output: ${rel}`);
      }
    }
    const base = path.posix.basename(rel);
    for (const re of FORBIDDEN_BASENAME_PATTERNS) {
      if (re.test(base)) {
        errors.push(`Forbidden archive/private artifact name in build output: ${rel}`);
      }
    }
    if (rel.startsWith("maoku/") && !["maoku/index.html", "maoku/layout.json", "maoku/journal.js", "maoku/style.css"].includes(rel)) {
      errors.push(`Unexpected file in public maoku directory: ${rel}`);
    }

    // 2. Inspect ZIP archives
    if (rel.toLowerCase().endsWith(".zip")) {
      try {
        const entries = listZipEntries(await readFile(full));
        for (const name of entries) {
          for (const re of FORBIDDEN_ZIP_ENTRY_PATTERNS) {
            if (re.test(name)) {
              errors.push(`Forbidden private entry "${name}" inside ZIP: ${rel}`);
            }
          }
        }
      } catch (err) {
        errors.push(`Failed inspecting ZIP archive ${rel}: ${err.message}`);
      }
    }

    // 3. Check HTML files for noindex and text leaks
    if (/\.(html?|js|json|mjs)$/i.test(rel)) {
      const text = await readFile(full, "utf8");
      if (/\.html?$/i.test(rel) && !/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(text)) {
        errors.push(`Missing noindex meta tag in HTML: ${rel}`);
      }
      for (const { label, re } of FORBIDDEN_TEXT_PATTERNS) {
        if (re.test(text)) {
          errors.push(`Detected ${label} in ${rel}`);
        }
      }
    }
  }

  // 4. Verify all 16 preview entries have 5 safe guest rows and pinned layout.json SHA-256
  if (!relSet.has("dashboards.json")) {
    errors.push("Missing dashboards.json in build output");
  } else {
    const manifest = JSON.parse(await readFile(path.join(root, "dashboards.json"), "utf8"));
    const gated = [
      ...manifest.dashboards.filter((d) => d.id !== "flashcards").map((d) => ({ id: d.id, url: d.url })),
      { id: "studio-reading", url: "./shared/studio/reading/" },
    ];
    for (const entry of gated) {
      const dirRel = entry.url.replace(/^\.\//, "");
      const htmlRel = `${dirRel}index.html`;
      const layoutRel = `${dirRel}layout.json`;
      if (!relSet.has(htmlRel) || !relSet.has(layoutRel)) {
        errors.push(`Missing preview shell or layout.json for ${entry.id}`);
        continue;
      }
      const html = await readFile(path.join(root, htmlRel), "utf8");
      const layoutRaw = await readFile(path.join(root, layoutRel), "utf8");
      const match = html.match(/<script id="preview-config" type="application\/json">([\s\S]*?)<\/script>/);
      if (!match) {
        errors.push(`Missing preview-config in ${htmlRel}`);
        continue;
      }
      const config = JSON.parse(match[1]);
      if (!Array.isArray(config.rows) || config.rows.length !== 5) {
        errors.push(`Preview entry ${entry.id} must have exactly 5 guest rows`);
      }
      const expectedIntegrity = "sha256-" + createHash("sha256").update(layoutRaw).digest("base64");
      if (config.integrity !== expectedIntegrity) {
        errors.push(`Integrity mismatch between ${htmlRel} and ${layoutRel}`);
      }
      const layout = JSON.parse(layoutRaw);
      if (layout.id !== entry.id || typeof layout.html !== "string") {
        errors.push(`Malformed layout.json for ${entry.id}`);
      }
      if (PRIVATIZED_BOARDS.has(entry.id)) {
        if (/\bsrc=["'](?:\.\/)?(?:data\.js|catalog\.js|games\.js|entries-seed\.js)["']/i.test(layout.html)) {
          errors.push(`Privatized board ${entry.id} still references a public static catalog script in layout.json`);
        }
        if (!layout.html.includes("private-catalog.js")) {
          errors.push(`Privatized board ${entry.id} is missing shared/private-catalog.js bootstrap`);
        }
      }
    }
  }

const FORBIDDEN_FLASHCARD_COMMENT_PATTERNS = [
  { label: "personal learning-status comment (当前均已勾选)", re: /当前均已勾选/ },
  { label: "personal learning-status comment (（已学习）)", re: /（已学习）/ },
  { label: "personal learning-status comment (已学英文闪卡)", re: /已学英文闪卡/ },
];

  // 5. Verify both public flashcards game addresses remain published and contain no embedded child progress snapshot
  for (const gamePath of ["flashcards/index.html", "game-for-sheeran-koo/index.html"]) {
    if (!relSet.has(gamePath)) {
      errors.push(`Expected public flashcards entry missing: ${gamePath}`);
      continue;
    }
    const gameHtml = await readFile(path.join(root, gamePath), "utf8");
    if (/\blearned\s*:\s*true\b/.test(gameHtml)) {
      errors.push(`Embedded child learning snapshot (learned: true) detected in ${gamePath}`);
    }
    if (/\bmastered\s*:\s*true\b/.test(gameHtml)) {
      errors.push(`Embedded child mastery snapshot (mastered: true) detected in ${gamePath}`);
    }
    if (gameHtml.includes("内置学习进度快照")) {
      errors.push(`Legacy snapshot label (内置学习进度快照) detected in ${gamePath}`);
    }
    if (/fetch\(\s*['"]\.\/notion-learned\.json/i.test(gameHtml)) {
      errors.push(`Public fetch("./notion-learned.json") detected in ${gamePath}`);
    }
    for (const { label, re } of FORBIDDEN_FLASHCARD_COMMENT_PATTERNS) {
      if (re.test(gameHtml)) {
        errors.push(`Detected ${label} in ${gamePath}`);
      }
    }
  }

  if (errors.length > 0) {
    const err = new Error(`Privacy gate failed with ${errors.length} issue(s):\n- ${errors.join("\n- ")}`);
    err.errors = errors;
    throw err;
  }

  return { ok: true, filesChecked: files.length };
}

export async function runRepoPrivacyGate(repoDir = REPO) {
  const root = path.resolve(repoDir);
  const errors = [];
  const forbiddenRepoFiles = [
    "flashcards/notion-learned.json",
    "game-for-sheeran-koo/notion-learned.json",
  ];
  for (const rel of forbiddenRepoFiles) {
    try {
      await readFile(path.join(root, rel));
      errors.push(`Forbidden personal progress file tracked in repo: ${rel}`);
    } catch {
      // Expected missing
    }
  }

  const flashHtmlPath = path.join(root, "flashcards/index.html");
  try {
    const html = await readFile(flashHtmlPath, "utf8");
    if (/\blearned\s*:\s*true\b/.test(html)) {
      errors.push("Embedded learned: true detected in source flashcards/index.html");
    }
    if (/\bmastered\s*:\s*true\b/.test(html)) {
      errors.push("Embedded mastered: true detected in source flashcards/index.html");
    }
    if (/fetch\(\s*['"]\.\/notion-learned\.json/i.test(html)) {
      errors.push('Public fetch("./notion-learned.json") detected in source flashcards/index.html');
    }
    for (const { label, re } of [
      { label: "personal learning-status comment (当前均已勾选)", re: /当前均已勾选/ },
      { label: "personal learning-status comment (（已学习）)", re: /（已学习）/ },
      { label: "personal learning-status comment (已学英文闪卡)", re: /已学英文闪卡/ },
    ]) {
      if (re.test(html)) {
        errors.push(`Detected ${label} in source flashcards/index.html`);
      }
    }
  } catch {
    // Allow synthetic temp repo dirs without full HTML
  }

  const langTestPath = path.join(root, "flashcards/language.test.mjs");
  try {
    const testSrc = await readFile(langTestPath, "utf8");
    // Guard against re-introducing multi-item personal learning snapshots in public test fixtures
    for (const m of testSrc.matchAll(/learnedZhChars\s*:\s*\[([^\]]*)\]/g)) {
      const items = m[1].split(",").map((s) => s.trim()).filter(Boolean);
      if (items.length > 4) {
        errors.push(`Oversized learnedZhChars fixture (${items.length} items) in flashcards/language.test.mjs; use tiny synthetic fixtures`);
      }
    }
    for (const m of testSrc.matchAll(/masteredEnThemes\s*:\s*\[([^\]]*)\]/g)) {
      const items = m[1].split(",").map((s) => s.trim()).filter(Boolean);
      if (items.length > 2) {
        errors.push(`Oversized masteredEnThemes fixture (${items.length} items) in flashcards/language.test.mjs; use tiny synthetic fixtures`);
      }
    }
  } catch {
    // Allow synthetic temp repo dirs
  }

  if (errors.length > 0) {
    const err = new Error(`Repo privacy gate failed with ${errors.length} issue(s):\n- ${errors.join("\n- ")}`);
    err.errors = errors;
    throw err;
  }
  return { ok: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const repoFlag = process.argv.includes("--repo");
  const posArg = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (repoFlag) {
    runRepoPrivacyGate(posArg ? path.resolve(posArg) : REPO)
      .then(() => console.log("[privacy-gate] REPO PASS"))
      .catch((err) => {
        console.error(err.message);
        process.exit(1);
      });
  } else {
    const target = posArg ? path.resolve(posArg) : path.join(REPO, "site");
    runPrivacyGate(target)
      .then((res) => console.log(`[privacy-gate] PASS (${res.filesChecked} files checked)`))
      .catch((err) => {
        console.error(err.message);
        process.exit(1);
      });
  }
}
