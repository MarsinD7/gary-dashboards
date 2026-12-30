import test from "node:test";
import assert from "node:assert/strict";
import {
  getAppleMusicPendingOps,
  getAppleMusicSyncStatus,
  syncPrivateAppleMusic,
} from "./apple-music-sync.mjs";
import {
  invalidateCatalogCache,
  loadPrivateCatalog,
  savePrivateCatalog,
} from "./private-catalog.mjs";

function memoryDb({ withTransaction = false, failCatalogIndexSave = false } = {}) {
  const records = new Map();
  let failIndexOnce = failCatalogIndexSave;
  function collection(prefix) {
    return {
      doc(id) {
        const ref = `${prefix}/${id}`;
        return {
          _ref: ref,
          async get() {
            return { exists: records.has(ref), data: () => records.get(ref) };
          },
          async set(data) {
            if (failIndexOnce && ref === "private_catalogs/catalog-index") {
              failIndexOnce = false;
              throw new Error("simulated catalog-index write failure");
            }
            records.set(ref, data);
          },
          collection(child) {
            return collection(`${ref}/${child}`);
          },
        };
      },
    };
  }
  const db = {
    collection,
    _records: records,
    armFailCatalogIndexOnce() {
      failIndexOnce = true;
    },
  };
  if (withTransaction) {
    db.runTransaction = async (fn) => {
      const tx = {
        async get(docRef) {
          return docRef.get();
        },
        set(docRef, data) {
          records.set(docRef._ref, data);
        },
      };
      return fn(tx);
    };
  }
  return db;
}

function makePlaylistHtml(songs) {
  const items = songs.map((s) => ({
    contentDescriptor: {
      kind: "song",
      identifiers: { storeAdamID: String(s.appleId) },
      url: `https://example.invalid/test?i=${s.appleId}`,
    },
    title: s.title,
    subtitleLinks: [{ title: s.artist || "Demo artist" }],
    tertiaryLinks: [{ title: s.album || "Local QA" }],
    duration: 100000,
  }));
  return `<script id="serialized-server-data" type="application/json">${JSON.stringify({ data: items })}</script>`;
}

function makeNotionPage(id, { appleId, title, artist = "Demo artist", status = "All in 在列", index = 1 }) {
  return {
    id,
    properties: {
      "Apple ID": { rich_text: [{ plain_text: String(appleId) }] },
      曲目: { title: [{ plain_text: title }] },
      艺人: { rich_text: [{ plain_text: artist }] },
      歌单状态: { select: { name: status } },
      歌单序号: { number: index },
    },
  };
}

function makeFetch(htmlRef) {
  return async (url) =>
    new Response(
      String(url).includes("example.invalid/list")
        ? typeof htmlRef === "function"
          ? htmlRef()
          : htmlRef
        : JSON.stringify({ results: [] })
    );
}

test("control, query-fail, and create-fail recover cleanly on the next run with zero lost or duplicated Notion rows", async () => {
  const html = makePlaylistHtml([{ appleId: "123456781", title: "QA demo" }]);

  for (const mode of ["control", "query-fail", "create-fail"]) {
    invalidateCatalogCache();
    const db = memoryDb();
    await savePrivateCatalog(db, "music", { meta: {}, tracks: [], discoveryPool: [] });
    await savePrivateCatalog(db, "catalog-index", { music: [] });

    const notionPages = [];
    let run = 0;
    let queries = 0;
    let createAttempts = 0;
    let patchAttempts = 0;

    const opts = {
      db,
      playlistUrl: "https://example.invalid/list",
      musicDb: {},
      fetchImpl: makeFetch(html),
      queryCollection: async () => {
        queries++;
        if (run === 1 && mode === "query-fail") {
          throw new Error("simulated temporary Notion query outage");
        }
        return notionPages;
      },
      createNotionPage: async (_dbCfg, props) => {
        createAttempts++;
        if (run === 1 && mode === "create-fail") {
          throw new Error("simulated temporary Notion create outage");
        }
        const page = makeNotionPage(`notion-page-${notionPages.length + 1}`, {
          appleId: props["Apple ID"].rich_text[0].text.content,
          title: props["曲目"].title[0].text.content,
          status: props["歌单状态"].select.name,
          index: props["歌单序号"].number,
        });
        notionPages.push(page);
        return { id: page.id };
      },
      patchNotionPage: async () => {
        patchAttempts++;
        throw new Error("unexpected patch");
      },
    };

    run = 1;
    const r1 = await syncPrivateAppleMusic(opts);
    const s1 = await getAppleMusicSyncStatus(db);
    const p1 = await getAppleMusicPendingOps(db);

    if (mode === "control") {
      assert.equal(r1.ok, true);
      assert.equal(r1.partial, false);
      assert.equal(r1.changed, true);
      assert.equal(s1.status, "ok");
      assert.equal(s1.pendingCount, 0);
      assert.equal(p1.length, 0);
      assert.equal(notionPages.length, 1);
    } else {
      assert.equal(r1.ok, false, `${mode} run 1 must NOT claim ok:true`);
      assert.equal(r1.partial, true, `${mode} run 1 must report partial:true`);
      assert.equal(s1.status, "partial", `${mode} run 1 status must be partial`);
      assert.equal(s1.pendingCount, 1);
      assert.equal(p1.length, 1);
      assert.equal(p1[0].appleId, "123456781");
      assert.equal(notionPages.length, 0);
    }

    run = 2;
    const r2 = await syncPrivateAppleMusic(opts);
    const s2 = await getAppleMusicSyncStatus(db);
    const p2 = await getAppleMusicPendingOps(db);

    assert.equal(r2.ok, true, `${mode} run 2 should recover cleanly`);
    assert.equal(r2.partial, false);
    assert.equal(s2.status, "ok");
    assert.equal(s2.pendingCount, 0);
    assert.equal(p2.length, 0);
    assert.equal(notionPages.length, 1, `${mode} must end with exactly 1 Notion page`);
    assert.equal(patchAttempts, 0);
    if (mode === "control") {
      assert.equal(r2.changed, false);
      assert.equal(r2.recovered, 0);
      assert.equal(queries, 1, "control run 2 should skip Notion query when nothing pending");
      assert.equal(createAttempts, 1);
    } else {
      assert.equal(r2.recovered, 1, `${mode} run 2 should report 1 recovered track`);
    }

    // Run 3 with unchanged playlist does zero extra Notion calls
    const queriesBeforeRun3 = queries;
    run = 3;
    const r3 = await syncPrivateAppleMusic(opts);
    assert.equal(r3.ok, true);
    assert.equal(r3.changed, false);
    assert.equal(queries, queriesBeforeRun3);
    assert.equal(notionPages.length, 1);
  }
});

test("timeout after Notion actually created the page never creates a duplicate on retry", async () => {
  invalidateCatalogCache();
  const db = memoryDb();
  await savePrivateCatalog(db, "music", { meta: {}, tracks: [], discoveryPool: [] });
  await savePrivateCatalog(db, "catalog-index", { music: [] });

  const html = makePlaylistHtml([{ appleId: "223456781", title: "Timeout Track" }]);
  const notionPages = [];
  let createCalls = 0;
  let patchCalls = 0;

  const opts = {
    db,
    playlistUrl: "https://example.invalid/list",
    musicDb: {},
    fetchImpl: makeFetch(html),
    queryCollection: async () => notionPages,
    createNotionPage: async (_dbCfg, props) => {
      createCalls++;
      // Server actually persisted the page before the HTTP response timed out
      notionPages.push(
        makeNotionPage("notion-timeout-1", {
          appleId: props["Apple ID"].rich_text[0].text.content,
          title: props["曲目"].title[0].text.content,
          status: props["歌单状态"].select.name,
          index: props["歌单序号"].number,
        })
      );
      throw new Error("socket hang up (simulated post-create timeout)");
    },
    patchNotionPage: async () => {
      patchCalls++;
      return { id: "notion-timeout-1" };
    },
  };

  const r1 = await syncPrivateAppleMusic(opts);
  assert.equal(r1.ok, false);
  assert.equal(r1.partial, true);
  assert.equal(r1.pendingCount, 1);
  assert.equal(notionPages.length, 1);

  // Retry queries Notion, finds the page by Apple ID already matching status & index, binds notionId without duplicate create
  const r2 = await syncPrivateAppleMusic(opts);
  assert.equal(r2.ok, true);
  assert.equal(r2.partial, false);
  assert.equal(r2.recovered, 1);
  assert.equal(createCalls, 1, "must NOT call createNotionPage a second time");
  assert.equal(patchCalls, 0, "matching status & index needs no redundant patch");
  assert.equal(notionPages.length, 1);

  const catalog = await loadPrivateCatalog(db, "music", { forceFresh: true });
  assert.equal(catalog.tracks[0].notionId, "notion-timeout-1");
});

test("partial batch failure retries only failed tracks and remove/readd only patches playlist properties", async () => {
  invalidateCatalogCache();
  const db = memoryDb();
  await savePrivateCatalog(db, "music", { meta: {}, tracks: [], discoveryPool: [] });
  await savePrivateCatalog(db, "catalog-index", { music: [] });

  let currentHtml = makePlaylistHtml([
    { appleId: "300001", title: "Track One" },
    { appleId: "300002", title: "Track Two" },
  ]);

  const notionPages = new Map();
  const createdIds = [];
  const patchedPayloads = [];
  let failSecondTrackOnce = true;
  let failRemoveOnce = true;
  let failReaddOnce = true;

  const opts = {
    db,
    playlistUrl: "https://example.invalid/list",
    musicDb: {},
    fetchImpl: makeFetch(() => currentHtml),
    queryCollection: async () => [...notionPages.values()],
    createNotionPage: async (_dbCfg, props) => {
      const aid = props["Apple ID"].rich_text[0].text.content;
      if (aid === "300002" && failSecondTrackOnce) {
        failSecondTrackOnce = false;
        throw new Error("rate limited on track 2");
      }
      createdIds.push(aid);
      const id = `page-${aid}`;
      notionPages.set(
        id,
        makeNotionPage(id, {
          appleId: aid,
          title: props["曲目"].title[0].text.content,
          status: props["歌单状态"].select.name,
          index: props["歌单序号"].number,
        })
      );
      return { id };
    },
    patchNotionPage: async (pageId, props) => {
      const targetStatus = props["歌单状态"]?.select?.name;
      if (targetStatus === "已移出歌单" && failRemoveOnce) {
        failRemoveOnce = false;
        throw new Error("temporary remove patch failure");
      }
      if (targetStatus === "All in 在列" && failReaddOnce) {
        failReaddOnce = false;
        throw new Error("temporary readd patch failure");
      }
      patchedPayloads.push({ pageId, keys: Object.keys(props).sort(), status: targetStatus });
      const existing = notionPages.get(pageId);
      if (existing) {
        existing.properties["歌单状态"] = { select: { name: targetStatus } };
        if (props["歌单序号"]) existing.properties["歌单序号"] = props["歌单序号"];
      }
      return { id: pageId };
    },
  };

  // Run 1: Track 1 succeeds, Track 2 fails
  const r1 = await syncPrivateAppleMusic(opts);
  assert.equal(r1.ok, false);
  assert.equal(r1.partial, true);
  assert.equal(r1.notion.created, 1);
  assert.equal(r1.notion.failed, 1);
  assert.equal(r1.pendingCount, 1);
  assert.deepEqual(createdIds, ["300001"]);

  // Run 2: Only Track 2 is retried; Track 1 is NOT recreated or patched
  const r2 = await syncPrivateAppleMusic(opts);
  assert.equal(r2.ok, true);
  assert.equal(r2.recovered, 1);
  assert.deepEqual(createdIds, ["300001", "300002"]);
  assert.equal(patchedPayloads.length, 0);

  // Run 3: Remove Track 2 from Apple Music -> patch fails transiently
  currentHtml = makePlaylistHtml([{ appleId: "300001", title: "Track One" }]);
  const r3 = await syncPrivateAppleMusic(opts);
  assert.equal(r3.ok, false);
  assert.equal(r3.partial, true);
  assert.equal(r3.removed, 1);
  assert.equal(r3.pendingCount, 1);

  // Run 4: Same playlist -> recovers remove patch using playlist-only properties
  const r4 = await syncPrivateAppleMusic(opts);
  assert.equal(r4.ok, true);
  assert.equal(r4.recovered, 1);
  assert.equal(patchedPayloads.length, 1);
  assert.deepEqual(patchedPayloads[0], {
    pageId: "page-300002",
    keys: ["歌单序号", "歌单状态"],
    status: "已移出歌单",
  });

  // Run 5: Readd Track 2 -> patch fails transiently
  currentHtml = makePlaylistHtml([
    { appleId: "300001", title: "Track One" },
    { appleId: "300002", title: "Track Two" },
  ]);
  const r5 = await syncPrivateAppleMusic(opts);
  assert.equal(r5.ok, false);
  assert.equal(r5.partial, true);
  assert.equal(r5.readded, 1);
  assert.equal(r5.pendingCount, 1);

  // Run 6: Recovers readd patch, never touching likes/ratings/notes
  const r6 = await syncPrivateAppleMusic(opts);
  assert.equal(r6.ok, true);
  assert.equal(r6.recovered, 1);
  assert.equal(patchedPayloads.length, 2);
  assert.deepEqual(patchedPayloads[1], {
    pageId: "page-300002",
    keys: ["歌单序号", "歌单状态"],
    status: "All in 在列",
  });
});

test("concurrent manual and cron sync calls serialize and never create duplicate Notion entries", async () => {
  invalidateCatalogCache();
  const db = memoryDb({ withTransaction: true });
  await savePrivateCatalog(db, "music", { meta: {}, tracks: [], discoveryPool: [] });
  await savePrivateCatalog(db, "catalog-index", { music: [] });

  const html = makePlaylistHtml([{ appleId: "400001", title: "Concurrent Song" }]);
  const notionPages = [];
  let createCount = 0;

  const opts = {
    db,
    playlistUrl: "https://example.invalid/list",
    musicDb: {},
    fetchImpl: makeFetch(html),
    queryCollection: async () => notionPages,
    createNotionPage: async (_dbCfg, props) => {
      await new Promise((r) => setTimeout(r, 25));
      createCount++;
      const page = makeNotionPage(`page-${createCount}`, {
        appleId: props["Apple ID"].rich_text[0].text.content,
        title: props["曲目"].title[0].text.content,
        status: props["歌单状态"].select.name,
        index: props["歌单序号"].number,
      });
      notionPages.push(page);
      return { id: page.id };
    },
    patchNotionPage: async () => {
      throw new Error("unexpected patch");
    },
  };

  const [a, b] = await Promise.all([syncPrivateAppleMusic(opts), syncPrivateAppleMusic(opts)]);
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(createCount, 1, "concurrent runs must create only 1 Notion entry");
  assert.equal(notionPages.length, 1);
});

test("active cross-instance Firestore lease rejects overlapping run with 409", async () => {
  invalidateCatalogCache();
  const db = memoryDb({ withTransaction: true });
  await db.collection("private_catalog_meta").doc("apple-music-lock").set({
    lockId: "other-instance",
    acquiredAt: new Date().toISOString(),
    expiresAtMs: Date.now() + 60_000,
  });

  await assert.rejects(
    () =>
      syncPrivateAppleMusic({
        db,
        playlistUrl: "https://example.invalid/list",
        musicDb: {},
        fetchImpl: makeFetch(makePlaylistHtml([{ appleId: "500001", title: "Locked" }])),
        queryCollection: async () => [],
        createNotionPage: async () => ({ id: "nope" }),
        patchNotionPage: async () => ({ id: "nope" }),
      }),
    (err) => err?.status === 409 && err?.code === "SYNC_IN_PROGRESS"
  );
});

test("catalog-index write failure surfaces as partial and repairs on the next run", async () => {
  invalidateCatalogCache();
  const db = memoryDb();
  await savePrivateCatalog(db, "music", { meta: {}, tracks: [], discoveryPool: [] });
  await savePrivateCatalog(db, "catalog-index", { music: [] });
  db.armFailCatalogIndexOnce();

  const html = makePlaylistHtml([{ appleId: "600001", title: "Index Track" }]);
  const notionPages = [];
  const opts = {
    db,
    playlistUrl: "https://example.invalid/list",
    musicDb: {},
    fetchImpl: makeFetch(html),
    queryCollection: async () => notionPages,
    createNotionPage: async (_dbCfg, props) => {
      const page = makeNotionPage("page-600001", {
        appleId: props["Apple ID"].rich_text[0].text.content,
        title: props["曲目"].title[0].text.content,
        status: props["歌单状态"].select.name,
        index: props["歌单序号"].number,
      });
      notionPages.push(page);
      return { id: page.id };
    },
    patchNotionPage: async () => {
      throw new Error("unexpected patch");
    },
  };

  const r1 = await syncPrivateAppleMusic(opts);
  assert.equal(r1.ok, false);
  assert.equal(r1.partial, true);
  assert.equal(r1.catalogIndexError, true);
  assert.equal((await getAppleMusicSyncStatus(db)).status, "partial");

  const r2 = await syncPrivateAppleMusic(opts);
  assert.equal(r2.ok, true);
  assert.equal(r2.partial, false);
  assert.equal(r2.catalogIndexError, false);
  assert.equal((await getAppleMusicSyncStatus(db)).status, "ok");
  const idx = await loadPrivateCatalog(db, "catalog-index", { forceFresh: true });
  assert.equal(idx.music.length, 1);
  assert.equal(idx.music[0].notionId, "page-600001");
});
