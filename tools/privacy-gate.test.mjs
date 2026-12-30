import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { listZipEntries, runPrivacyGate, runRepoPrivacyGate } from "./check-privacy-gate.mjs";

async function makeMinimalValidSite() {
  const dir = await mkdtemp(path.join(os.tmpdir(), "privacy-gate-test-"));
  const manifest = {
    categories: [{ id: "reading", label: "阅读" }, { id: "family", label: "家庭" }],
    dashboards: [
      { id: "books", title: "藏书", category: "reading", url: "./books/", desc: "阅读" },
      { id: "maoku", title: "手账", category: "family", url: "./maoku/", desc: "手账" },
      { id: "flashcards", title: "闪卡", category: "family", url: "./game-for-sheeran-koo/", desc: "游戏" },
    ],
  };
  await writeFile(path.join(dir, "dashboards.json"), JSON.stringify(manifest));

  const gated = [
    { id: "books", rel: "books", html: '<html><head><meta name="robots" content="noindex"></head><body><script src="../shared/private-catalog.js" data-board="books"></script></body></html>' },
    { id: "maoku", rel: "maoku", html: '<html><head><meta name="robots" content="noindex"></head><body><script src="./journal.js"></script></body></html>' },
    { id: "studio-reading", rel: "shared/studio/reading", html: '<html><head><meta name="robots" content="noindex"></head><body></body></html>' },
  ];
  for (const item of gated) {
    await mkdir(path.join(dir, item.rel), { recursive: true });
    const layoutRaw = JSON.stringify({ id: item.id, html: item.html });
    const integrity = "sha256-" + createHash("sha256").update(layoutRaw).digest("base64");
    const cfg = { id: item.id, rows: [["a", "b", "c"], ["d", "e", "f"], ["g", "h", "i"], ["j", "k", "l"], ["m", "n", "o"]], integrity };
    await writeFile(path.join(dir, item.rel, "layout.json"), layoutRaw);
    await writeFile(
      path.join(dir, item.rel, "index.html"),
      `<!doctype html><html><head><meta name="robots" content="noindex"></head><body><script id="preview-config" type="application/json">${JSON.stringify(cfg)}</script></body></html>`
    );
  }
  await writeFile(path.join(dir, "maoku/journal.js"), "// ok\n");
  await writeFile(path.join(dir, "maoku/style.css"), "/* ok */\n");
  for (const g of ["flashcards", "game-for-sheeran-koo"]) {
    await mkdir(path.join(dir, g), { recursive: true });
    await writeFile(path.join(dir, g, "index.html"), '<!doctype html><html><head><meta name="robots" content="noindex"></head><body></body></html>');
  }
  return dir;
}

test("privacy gate passes on clean site and blocks private catalogs, split archives, and ZIP leaks", async () => {
  const dir = await makeMinimalValidSite();
  try {
    const ok = await runPrivacyGate(dir);
    assert.equal(ok.ok, true);

    // 1. Static private catalog rejected
    await writeFile(path.join(dir, "books/data.json"), "{}");
    await assert.rejects(() => runPrivacyGate(dir), /books\/data\.json/);
    await rm(path.join(dir, "books/data.json"));

    // 2. Book covers directory rejected
    await mkdir(path.join(dir, "books/covers"), { recursive: true });
    await writeFile(path.join(dir, "books/covers/test.webp"), "x");
    await assert.rejects(() => runPrivacyGate(dir), /books\/covers\/test\.webp/);
    await rm(path.join(dir, "books/covers"), { recursive: true });

    // 3. Split archive slice in maoku rejected
    await writeFile(path.join(dir, "maoku/backup.zip.001"), "slice");
    await assert.rejects(() => runPrivacyGate(dir), /backup\.zip\.001/);
    await rm(path.join(dir, "maoku/backup.zip.001"));

    // 4. Hardcoded Apple Music playlist ID rejected
    await writeFile(path.join(dir, "maoku/journal.js"), "const x = 'pl.u-' + 'JPAZbdqTEXGMlr';\n".replace("' + '", ""));
    await assert.rejects(() => runPrivacyGate(dir), /Apple Music playlist ID/);
    await writeFile(path.join(dir, "maoku/journal.js"), "// ok\n");

    // 5. ZIP containing catalog-index.json rejected
    const tmpSrc = path.join(dir, "_zip_src");
    await mkdir(tmpSrc, { recursive: true });
    await writeFile(path.join(tmpSrc, "catalog-index.json"), '{"books":[]}');
    const badZip = path.join(dir, "shared/bad.zip");
    execFileSync("python3", ["-c", `import zipfile, sys; z = zipfile.ZipFile(sys.argv[1], 'w'); z.write(sys.argv[2], 'cloud-sync/catalog-index.json'); z.close()`, badZip, path.join(tmpSrc, "catalog-index.json")]);
    await rm(tmpSrc, { recursive: true });
    assert.deepEqual(listZipEntries(await (await import("node:fs/promises")).readFile(badZip)), ["cloud-sync/catalog-index.json"]);
    await assert.rejects(() => runPrivacyGate(dir), /catalog-index\.json/);
    await rm(badZip);

    // 6. Public flashcards child progress file rejected in both game paths
    await writeFile(path.join(dir, "flashcards/notion-learned.json"), '{"hanzi":["山"]}');
    await assert.rejects(() => runPrivacyGate(dir), /notion-learned\.json/);
    await rm(path.join(dir, "flashcards/notion-learned.json"));

    await writeFile(path.join(dir, "game-for-sheeran-koo/notion-learned.json"), '{"hanzi":["山"]}');
    await assert.rejects(() => runPrivacyGate(dir), /notion-learned\.json/);
    await rm(path.join(dir, "game-for-sheeran-koo/notion-learned.json"));

    // 7. Embedded child learning snapshot in flashcards HTML rejected
    await writeFile(
      path.join(dir, "flashcards/index.html"),
      '<!doctype html><html><head><meta name="robots" content="noindex"></head><body><script>const x = { learned: true };</script></body></html>'
    );
    await assert.rejects(() => runPrivacyGate(dir), /learned: true/);

    await writeFile(
      path.join(dir, "flashcards/index.html"),
      '<!doctype html><html><head><meta name="robots" content="noindex"></head><body><script>const x = { mastered: true };</script></body></html>'
    );
    await assert.rejects(() => runPrivacyGate(dir), /mastered: true/);

    await writeFile(
      path.join(dir, "flashcards/index.html"),
      '<!doctype html><html><head><meta name="robots" content="noindex"></head><body><script>fetch("./notion-learned.json");</script></body></html>'
    );
    await assert.rejects(() => runPrivacyGate(dir), /notion-learned\.json/);

    await writeFile(
      path.join(dir, "flashcards/index.html"),
      '<!doctype html><html><head><meta name="robots" content="noindex"></head><body><!-- 样例（已学习） --></body></html>'
    );
    await assert.rejects(() => runPrivacyGate(dir), /已学习/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("repo privacy gate checks tracked source and test files with synthetic fixtures", async () => {
  // Real repository must pass
  const repoOk = await runRepoPrivacyGate();
  assert.equal(repoOk.ok, true);

  // Synthetic negative tests on an isolated temp repo
  const tmp = await mkdtemp(path.join(os.tmpdir(), "repo-privacy-gate-test-"));
  try {
    await mkdir(path.join(tmp, "flashcards"), { recursive: true });
    await writeFile(path.join(tmp, "flashcards/index.html"), "<!doctype html><html><body>neutral</body></html>");
    await writeFile(
      path.join(tmp, "flashcards/language.test.mjs"),
      "const fixture = { learnedZhChars: ['甲', '乙'], masteredEnThemes: ['demo-a'] };\n"
    );
    assert.equal((await runRepoPrivacyGate(tmp)).ok, true);

    await writeFile(
      path.join(tmp, "flashcards/language.test.mjs"),
      "const fixture = { learnedZhChars: ['甲', '乙', '丙', '丁', '戊'], masteredEnThemes: ['demo-a'] };\n"
    );
    await assert.rejects(() => runRepoPrivacyGate(tmp), /Oversized learnedZhChars/);

    await writeFile(
      path.join(tmp, "flashcards/language.test.mjs"),
      "const fixture = { learnedZhChars: ['甲'], masteredEnThemes: ['demo-a', 'demo-b', 'demo-c'] };\n"
    );
    await assert.rejects(() => runRepoPrivacyGate(tmp), /Oversized masteredEnThemes/);

    await writeFile(
      path.join(tmp, "flashcards/language.test.mjs"),
      "const fixture = { learnedZhChars: ['甲'], masteredEnThemes: ['demo-a'] };\n"
    );
    await writeFile(path.join(tmp, "flashcards/index.html"), "<!-- synthetic 已学英文闪卡 -->");
    await assert.rejects(() => runRepoPrivacyGate(tmp), /已学英文闪卡/);

    await writeFile(path.join(tmp, "flashcards/index.html"), "<!doctype html><html><body>neutral</body></html>");
    await writeFile(path.join(tmp, "flashcards/notion-learned.json"), "{}");
    await assert.rejects(() => runRepoPrivacyGate(tmp), /notion-learned\.json/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
