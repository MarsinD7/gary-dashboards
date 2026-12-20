import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..");
const TARBALL = path.join(REPO_ROOT, "dashboards-site.tar.gz");

function extractFromTar(entryPath) {
  return execFileSync("tar", ["-xOzf", TARBALL, entryPath], {
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
  });
}

function parseJsAssignment(raw, regex, label) {
  const m = raw.match(regex);
  if (!m) throw new Error(`Failed to extract JSON from ${label}`);
  return JSON.parse(m[1]);
}

async function main() {
  const booksData = JSON.parse(await readFile(path.join(REPO_ROOT, "books", "data.json"), "utf8"));
  let musicData = { tracks: [] };
  try {
    musicData = JSON.parse(await readFile(path.join(REPO_ROOT, "music", "data.json"), "utf8"));
  } catch {
    musicData = { tracks: [] };
  }
  const cosmicRaw = extractFromTar("site/cosmic/data.js");
  const seriesRaw = extractFromTar("site/series/catalog.js");
  const steamRaw = extractFromTar("site/steam/games.js");
  const spireRaw = extractFromTar("site/spire/cards.json");

  const cosmicCatalog = parseJsAssignment(cosmicRaw, /const\s+catalog\s*=\s*(\{[\s\S]*\})\s*;?\s*$/, "cosmic/data.js");
  const seriesCatalog = parseJsAssignment(seriesRaw, /const\s+CATALOG\s*=\s*(\[[\s\S]*\])\s*;?\s*$/, "series/catalog.js");
  const steamGamesBase = parseJsAssignment(steamRaw, /window\.GAMES\s*=\s*(\[[\s\S]*\])\s*;?\s*$/, "steam/games.js");
  let steamAdditions = [];
  try {
    steamAdditions = JSON.parse(await readFile(path.join(REPO_ROOT, "steam", "catalog-additions.json"), "utf8"));
  } catch {
    steamAdditions = [];
  }
  const steamGames = [...steamGamesBase];
  const seenSteamIds = new Set(steamGames.map((g) => String(g.id).toLowerCase()));
  const seenSteamApps = new Set(steamGames.map((g) => Number(g.app)).filter((a) => Number.isInteger(a) && a > 0));
  for (const g of Array.isArray(steamAdditions) ? steamAdditions : []) {
    if (!g?.id) continue;
    if (seenSteamIds.has(String(g.id).toLowerCase()) || (g.app && seenSteamApps.has(Number(g.app)))) continue;
    steamGames.push(g);
    seenSteamIds.add(String(g.id).toLowerCase());
    if (g.app) seenSteamApps.add(Number(g.app));
  }
  const spireCards = JSON.parse(spireRaw);

  const index = {
    generatedAt: new Date().toISOString(),
    books: (booksData.books || []).map((b) => ({
      id: b.id,
      notionId: b.notionId || "",
      title: b.title || "",
      en: b.en || "",
    })),
    music: (musicData.tracks || []).map((t) => ({
      id: t.id,
      appleId: t.appleId || "",
      notionId: t.notionId || "",
      title: t.title || "",
      artist: t.artist || "",
    })),
    cosmic: (cosmicCatalog.books || []).map((b) => ({
      id: b.id,
      title: b.title || "",
      en: b.en || "",
    })),
    series: (seriesCatalog || []).map((s) => ({
      imdbId: s.imdbId,
      zh: s.zh || "",
      en: s.en || "",
    })),
    steam: (steamGames || []).map((g) => ({
      id: g.id,
      app: g.app ?? null,
      name: g.name || "",
      en: g.en || "",
      appName: g.appName || "",
    })),
    spire: (spireCards || []).map((c) => ({
      id: c.id,
      role: c.role || "",
      name: c.name || "",
      en: c.en || "",
    })),
  };

  const outPath = path.join(HERE, "catalog-index.json");
  await writeFile(outPath, JSON.stringify(index) + "\n", "utf8");
  console.log("Wrote catalog-index.json:", {
    books: index.books.length,
    music: index.music.length,
    cosmic: index.cosmic.length,
    series: index.series.length,
    steam: index.steam.length,
    spire: index.spire.length,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
