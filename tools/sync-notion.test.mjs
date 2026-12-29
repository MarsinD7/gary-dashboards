import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCatalogMeta,
  parseExternalRatings,
  sanitizePublicEnglishPayload,
  transformBooks,
  mergeSteamCatalog,
  transformGames,
  transformReadingLibrary,
  transformMusicLibrary,
  transformFlashcardsProgress,
} from "./sync-notion.mjs";
import { renderHomeHtml } from "./build-home.mjs";
import {
  extractPlaylistPageFromHtml,
  extractPlaylistSongsFromHtml,
  fetchAppleMusicPlaylistTracks,
  classifyMusicTrack,
  diffPlaylistTracks,
  buildMusicNotionProperties,
} from "./sync-apple-music.mjs";

const makeTitle = (content) => ({ type: "title", title: content ? [{ plain_text: content }] : [] });
const makeText = (content) => ({ type: "rich_text", rich_text: content ? [{ plain_text: content }] : [] });
const makeSelect = (name) => ({ type: "select", select: name ? { name } : null });
const makeMulti = (names) => ({ type: "multi_select", multi_select: names.map((name) => ({ name })) });
const makeNum = (num) => ({ type: "number", number: num });
const makeUrl = (url) => ({ type: "url", url: url || null });

test("parseExternalRatings extracts Douban and Goodreads scores, counts, and URLs", () => {
  const dual = parseExternalRatings(
    "豆瓣 9.1（10,307人）｜Goodreads 4.28（324,397人）",
    "https://book.douban.com/subject/25941890/"
  );
  assert.deepEqual(dual, {
    douban: { score: 9.1, count: 10307, url: "https://book.douban.com/subject/25941890/" },
    goodreads: { score: 4.28, count: 324397 },
  });

  const single = parseExternalRatings("豆瓣 8.6", "https://book.douban.com/subject/123456/");
  assert.deepEqual(single, {
    douban: { score: 8.6, url: "https://book.douban.com/subject/123456/" },
  });

  const privateUrl = parseExternalRatings("豆瓣 8.0", "https://app.notion.com/p/secret");
  assert.deepEqual(privateUrl, {
    douban: { score: 8.0 },
  });
});

test("transformReadingLibrary matches by notionId, historical site ID, title, and captures new extraBooks", () => {
  const baseBooks = [
    { id: "fire-upon-deep", notionId: "43354584-e153-81e9-aa90-df4d2e7457e0", title: "深渊上的火", en: "A Fire Upon the Deep" },
    { id: "jinse-mengxiang", notionId: "43754584-e153-81c9-90d5-fb9219cb34c6", title: "金色梦乡", en: "Golden Slumber" },
    { id: "santi", notionId: "43354584-e153-81fd-be2a-f3621e720167", title: "三体", en: "The Three-Body Problem" },
  ];

  const pages = [
    {
      id: "43354584-e153-81e9-aa90-df4d2e7457e0",
      last_edited_time: "2026-12-18T08:00:00.000Z",
      properties: {
        中文名: makeTitle("深渊上的火"),
        英文名: makeText("A Fire Upon the Deep"),
        阅读状态: makeSelect("阅读中"),
        快捷喜好: makeSelect("喜欢"),
        "个人评分（10分）": makeNum(9.5),
        当前进度: makeText("42% 第12章"),
        读后感: makeText("界区的概念非常震撼"),
        喜好理由: makeText("硬核宇宙尺度与信息博弈"),
        下一步: makeText("读完接着看天渊"),
        书架位置: makeText(""),
        题材标签: makeMulti(["文明博弈", "非人类智能"]),
        外部评分原文: makeText("豆瓣 8.8（5,480人）｜Goodreads 4.13（69,101人）"),
        评分出处: makeUrl("https://book.douban.com/subject/1146267/"),
      },
    },
    {
      id: "99999999-aaaa-bbbb-cccc-dddddddddddd",
      last_edited_time: "2026-12-18T09:00:00.000Z",
      properties: {
        "历史站点书目 ID": makeText(""),
        中文名: makeTitle("金色梦乡"),
        阅读状态: makeSelect("已读"),
        快捷喜好: makeSelect("喜欢"),
        "个人评分（10分）": makeNum(9),
        读后感: makeText("伊坂最好的一本"),
        喜好理由: makeText("轻松又有后劲"),
        书架位置: makeText("A38"),
        封面: {
          files: [
            {
              name: "jinse-mengxiang.webp",
              type: "external",
              external: { url: "https://marsind7.github.io/gary-dashboards/books/covers/jinse-mengxiang.webp" },
            },
          ],
        },
      },
    },
    {
      id: "11112222-3333-4444-5555-666677778888",
      last_edited_time: "2026-12-18T10:00:00.000Z",
      properties: {
        中文名: makeTitle("挽救计划"),
        英文名: makeText("Project Hail Mary"),
        作者: makeText("安迪·威尔"),
        阅读分区: makeSelect("科幻"),
        首次出版年份: makeNum(2021),
        阅读状态: makeSelect("想读"),
        快捷喜好: makeSelect(""),
        "个人评分（10分）": makeNum(null),
        题材标签: makeMulti(["第一接触", "太空工程"]),
        无剧透简介: makeText("失忆宇航员在太阳系外飞船醒来。"),
        外部评分原文: makeText("豆瓣 9.1（29,428人）"),
        评分出处: makeUrl("https://book.douban.com/subject/35494160/"),
        收藏来源: makeMulti(["Kindle"]),
      },
    },
  ];

  const { payload, stats } = transformReadingLibrary(pages, baseBooks, "2026-12-18T11:00:00.000Z");

  assert.equal(stats.totalPages, 3);
  assert.equal(stats.matched, 2);
  assert.equal(stats.added, 1);
  assert.equal(stats.liked, 2);

  // Matched by notionId: keeps review & reason distinct, extracts progress & ratings
  const fire = payload.records["fire-upon-deep"];
  assert.equal(fire.status, "reading");
  assert.equal(fire.favorite, true);
  assert.equal(fire.rating, 9.5);
  assert.equal(fire.progress, 42);
  assert.equal(fire.review, "界区的概念非常震撼");
  assert.equal(fire.reason, "硬核宇宙尺度与信息博弈");
  assert.equal(fire.ratings.douban.score, 8.8);
  assert.equal(fire.ratings.goodreads.score, 4.13);

  // Matched by Chinese title fallback
  const golden = payload.records["jinse-mengxiang"];
  assert.equal(golden.status, "read");
  assert.equal(golden.progress, 100);
  assert.equal(golden.shelf, "A38");
  assert.equal(golden.cover, "https://marsind7.github.io/gary-dashboards/books/covers/jinse-mengxiang.webp");

  // Brand-new Notion book captured in extraBooks with parsed rating & links
  assert.equal(payload.extraBooks.length, 1);
  const extra = payload.extraBooks[0];
  assert.equal(extra.title, "挽救计划");
  assert.equal(extra.author, "安迪·威尔");
  assert.equal(extra.partition, "科幻");
  assert.equal(extra.year, 2021);
  assert.equal(extra.ratings.douban.score, 9.1);
  assert.equal(extra.ratings.douban.count, 29428);
  assert.equal(extra.ratings.douban.url, "https://book.douban.com/subject/35494160/");
  assert.equal(extra.initialRecord.status, "want");
  assert.equal(extra.initialRecord.rating, null);
  assert.ok(extra.links.some((l) => l.kind === "douban"));
  assert.ok(extra.links.some((l) => l.kind === "notion"));
});

test("transformBooks keeps existing /cosmic/ behavior completely backward-compatible", () => {
  const cosmicCatalog = [
    { id: "fire-upon-deep", title: "深渊上的火", en: "A Fire Upon the Deep" },
  ];
  const pages = [
    {
      id: "43354584-e153-81e9-aa90-df4d2e7457e0",
      last_edited_time: "2026-12-18T08:00:00.000Z",
      properties: {
        "历史站点书目 ID": makeText("fire-upon-deep"),
        中文名: makeTitle("深渊上的火"),
        阅读状态: makeSelect("阅读中"),
        快捷喜好: makeSelect("喜欢"),
        "个人评分（10分）": makeNum(9),
        当前进度: makeText("50%"),
        读后感: makeText("不错"),
        喜好理由: makeText("很宏大"),
      },
    },
  ];
  const { payload, stats } = transformBooks(pages, cosmicCatalog, "2026-12-18T11:00:00.000Z");
  assert.equal(stats.matched, 1);
  assert.equal(payload.records["fire-upon-deep"].status, "reading");
  assert.equal(payload.records["fire-upon-deep"].progress, 50);
  assert.equal(payload.records["fire-upon-deep"].favorite, true);
  assert.match(payload.records["fire-upon-deep"].review, /不错/);
  assert.match(payload.records["fire-upon-deep"].review, /很宏大/);
});

test("Steam purchase overlay deduplicates App IDs and preserves old IDs", () => {
  const base = [{ id: "deadcells", app: 588650, score: 95 }];
  const additions = [
    { id: "dead-cells-duplicate", app: 588650, score: 12 },
    { id: "astralascent", app: 1280930, score: 98 },
    { id: "astralascent", app: 1280930, score: 98 },
  ];
  const merged = mergeSteamCatalog(base, additions);
  assert.deepEqual(merged.map((g) => g.id), ["deadcells", "astralascent"]);
  assert.deepEqual(base, [{ id: "deadcells", app: 588650, score: 95 }]);
  assert.deepEqual(mergeSteamCatalog(merged, additions), merged);

  const { payload } = transformGames([{
    properties: {
      游戏名: makeTitle("星界战士"),
      "Steam App ID": makeNum(1280930),
      游戏状态: makeSelect("未玩"),
    },
  }], merged, "2026-12-18T11:00:00.000Z");
  assert.equal(payload.records.astralascent.status, "未玩");
  assert.equal(payload.records.astralascent.played, false);
});

test("public English sanitizer strips personal mastery and Notion pageIds", () => {
  const cleanEng = sanitizePublicEnglishPayload({
    version: 1,
    source: "notion",
    syncedAt: "2026-12-19T00:00:00.000Z",
    entries: [
      {
        pageId: "secret-page-id",
        term: "mix shift",
        meaning: "业务结构变化",
        group: "科技",
        collection: "MD&A",
        mastery: "已掌握",
        updated: "2026-12-18T10:00:00.000Z",
      },
    ],
  });
  assert.equal(cleanEng.entries[0].mastery, "待学");
  assert.equal("pageId" in cleanEng.entries[0], false);
  assert.equal("updated" in cleanEng.entries[0], false);
});

test("transformMusicLibrary matches Apple ID/notionId and extracts private records + extraTracks", () => {
  const baseTracks = [
    { id: "am-1158763993", appleId: "1158763993", notionId: "43c54584-e153-8100-aaaa-000000000001", title: "任意门", artist: "五月天" },
    { id: "am-220365871", appleId: "220365871", title: "爱爱爱", artist: "方大同" },
  ];
  const pages = [
    {
      id: "43c54584-e153-8100-aaaa-000000000001",
      last_edited_time: "2026-12-20T08:00:00.000Z",
      properties: {
        曲目: makeTitle("任意门"),
        艺人: makeText("五月天"),
        "Apple ID": makeText("1158763993"),
        听歌状态: makeSelect("常听循环"),
        快捷喜好: makeSelect("喜欢"),
        "个人评分（10分）": makeNum(9.8),
        喜好理由: makeText("主歌叙事与尾奏合唱极具生命力"),
        听感随手记: makeText("〔2026-12-20〕副歌进场双吉他层次感极强"),
        器乐与编排亮点: makeMulti(["乐队合奏", "吉他 Solo"]),
        吉他谱联动: makeSelect("弹唱+指弹"),
        歌单状态: makeSelect("All in 在列"),
      },
    },
    {
      id: "43c54584-e153-8100-bbbb-000000000002",
      last_edited_time: "2026-12-20T08:15:00.000Z",
      properties: {
        曲目: makeTitle("爱爱爱"),
        艺人: makeText("方大同"),
        "Apple ID": makeText("220365871"),
        听歌状态: makeSelect("在听"),
        快捷喜好: makeSelect("一般"),
        "个人评分（10分）": makeNum(8.5),
      },
    },
    {
      id: "43c54584-e153-8100-cccc-000000000003",
      last_edited_time: "2026-12-20T08:30:00.000Z",
      properties: {
        曲目: makeTitle("人生有限公司 (Life Live)"),
        艺人: makeText("五月天"),
        专辑: makeText("人生无限公司 Live"),
        "Apple ID": makeText("1464877105"),
        曲库分区: makeSelect("华语青春摇滚"),
        语种: makeSelect("国语"),
        歌曲版本: makeSelect("Live 现场"),
        歌单状态: makeSelect("推荐池收录"),
        听歌状态: makeSelect("待听"),
        快捷喜好: makeSelect("喜欢"),
        "个人评分（10分）": makeNum(9.2),
        器乐与编排亮点: makeMulti(["现场 Live", "贝斯律动"]),
        "试听链接": makeUrl("https://audio-ssl.itunes.apple.com/preview.m4a"),
        "Apple Music 链接": makeUrl("https://music.apple.com/cn/album/test/1464877093?i=1464877105"),
      },
    },
  ];

  const { payload, stats } = transformMusicLibrary(pages, baseTracks, "2026-12-20T09:00:00.000Z");
  assert.equal(stats.totalPages, 3);
  assert.equal(stats.matched, 2);
  assert.equal(stats.added, 1);
  assert.equal(stats.liked, 2);
  assert.equal(payload.records["am-1158763993"].status, "常听循环");
  assert.equal(payload.records["am-1158763993"].favorite, true);
  assert.equal(payload.records["am-1158763993"].guitarScore, "弹唱+指弹");
  assert.equal(payload.records["aid:220365871"].rating, 8.5);
  assert.equal(payload.extraTracks.length, 1);
  assert.equal(payload.extraTracks[0].id, "am-1464877105");
  assert.equal(payload.extraTracks[0].initialRecord.status, "待听");
});

test("Apple Music HTML extractor, incremental diff, and Notion payload builder preserve removed songs without overwriting", () => {
  const html = `<html><head></head><body><script id="serialized-server-data" type="application/json">${JSON.stringify({
    data: [
      { contentDescriptor: { kind: "playlist", identifiers: { storeAdamID: "pl.u-test" } }, title: "All in" },
      {
        contentDescriptor: { kind: "song", identifiers: { storeAdamID: "1158763993" }, url: "https://music.apple.com/cn/album/a/1?i=1158763993" },
        title: "任意门",
        subtitleLinks: [{ title: "五月天" }],
        tertiaryLinks: [{ title: "自传" }],
        duration: 274000,
        artwork: { dictionary: { bgColor: "123456", textColor1: "abcdef", url: "https://is1-ssl.mzstatic.com/image/thumb/{w}x{h}bb.{f}" } },
      },
      {
        contentDescriptor: { kind: "song", identifiers: { storeAdamID: "999888777" }, url: "https://music.apple.com/cn/album/b/2?i=999888777" },
        title: "Hotel California (Live)",
        subtitleLinks: [{ title: "Eagles" }],
        tertiaryLinks: [{ title: "Hell Freezes Over (Live)" }],
        duration: 432000,
        artwork: { dictionary: { bgColor: "221100", url: "https://is1-ssl.mzstatic.com/image/thumb/{w}x{h}bb.{f}" } },
      },
    ],
  })}</script></body></html>`;

  const scraped = extractPlaylistSongsFromHtml(html);
  assert.equal(scraped.length, 2);
  assert.equal(scraped[0].appleId, "1158763993");
  assert.equal(scraped[0].artwork, "https://is1-ssl.mzstatic.com/image/thumb/300x300bb.webp");
  assert.equal(scraped[1].bgColor, "#221100");

  const existingTracks = [
    classifyMusicTrack({
      appleId: "1158763993",
      title: "任意门",
      artist: "五月天",
      index: 2,
      playlistStatus: "All in 在列",
      notionId: "page-1",
    }),
    classifyMusicTrack({
      appleId: "555666",
      title: "旧歌保留",
      artist: "方大同",
      index: 1,
      playlistStatus: "All in 在列",
      notionId: "page-old",
    }),
  ];

  const enriched = new Map([["999888777", { year: 1994, genre: "摇滚", previewUrl: "https://audio-ssl.itunes.apple.com/hotel.m4a" }]]);
  const diff = diffPlaylistTracks(existingTracks, scraped, enriched);

  assert.equal(diff.addedTracks.length, 1);
  assert.equal(diff.addedTracks[0].appleId, "999888777");
  assert.equal(diff.addedTracks[0].partition, "欧美摇滚与另类");
  assert.equal(diff.addedTracks[0].version, "Live 现场");
  assert.ok(diff.addedTracks[0].tags.includes("HiFi 试音参考"));
  assert.equal(diff.removedTracks.length, 1);
  assert.equal(diff.removedTracks[0].appleId, "555666");
  assert.equal(diff.updatedTracks.find((t) => t.appleId === "555666")?.playlistStatus, "已移出歌单");
  assert.equal(diff.updatedTracks.find((t) => t.appleId === "1158763993")?.notionId, "page-1");

  const patchProps = buildMusicNotionProperties(diff.removedTracks[0], { isNew: false });
  assert.equal(patchProps["歌单状态"].select.name, "已移出歌单");
  assert.equal("听歌状态" in patchProps, false);
  assert.equal("个人评分（10分）" in patchProps, false);

  const createProps = buildMusicNotionProperties(diff.addedTracks[0], { isNew: true });
  assert.equal(createProps["曲目"].title[0].text.content, "Hotel California (Live)");
  assert.equal(createProps["听歌状态"].select.name, "未表态");
});

test("P2-8/P2-9: renderHomeHtml groups dashboards and excludes hidden entries from default HTML", () => {
  const html = renderHomeHtml({
    title: "测试导航",
    categories: [
      { id: "study", label: "学习" },
      { id: "entertainment", label: "娱乐" },
    ],
    dashboards: [
      { id: "business-english", title: "商务英语看板", url: "./business-english/", category: "study", hidden: false },
      { id: "python-handbook", title: "财务 Python 代码手册", url: "./python-handbook/", category: "study", hidden: false },
      { id: "maoku", title: "私密手账", url: "./maoku/", category: "entertainment", hidden: true },
    ],
  });
  assert.ok(html.includes("./business-english/"));
  assert.ok(html.includes("./python-handbook/"));
  assert.ok(html.includes("继续上次"));
  assert.equal(html.includes("./maoku/"), false);
  assert.equal(html.includes("私密手账"), false);
});

test("P2-11: buildCatalogMeta refreshes updatedAt on success and preserves prior updatedAt on total failure", () => {
  const fresh = buildCatalogMeta({
    syncedAt: "2026-12-22T04:00:00.000Z",
    succeeded: ["business-english"],
    failed: [],
    previousMeta: { updatedAt: "2026-12-20T01:00:00.000Z" },
  });
  assert.equal(fresh.updatedAt, "2026-12-22T04:00:00.000Z");
  assert.equal(fresh.status, "ok");
  assert.equal(fresh.cadence, "定时更新，可能延迟");

  // When all sync jobs fail, preserve previous updatedAt so >24h staleness alert can trigger honestly
  const staleFallback = buildCatalogMeta({
    syncedAt: "2026-12-22T04:00:00.000Z",
    succeeded: [],
    failed: ["business-english"],
    previousMeta: { updatedAt: "2026-12-20T01:00:00.000Z" },
  });
  assert.equal(staleFallback.updatedAt, "2026-12-20T01:00:00.000Z");
  assert.equal(staleFallback.status, "fallback");
});

test("Apple Music playlist fetcher paginates beyond 300 SSR tracks, deduplicates IDs, and aborts on partial pagination failure", async () => {
  const fakeJwt = "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJhcHBsZS1tdXNpYy1wdWJsaWMifQ.sig1234567890abcdef1234567890";
  const htmlWithNext = `<html><head><script src="/assets/index~abc123.js"></script></head><body><script id="serialized-server-data" type="application/json">${JSON.stringify({
    data: [
      {
        data: {
          sections: [
            {
              items: [
                {
                  contentDescriptor: { kind: "song", identifiers: { storeAdamID: "1001" }, url: "https://music.apple.com/cn/album/a/1?i=1001" },
                  title: "爱错",
                  subtitleLinks: [{ title: "en" }],
                  tertiaryLinks: [{ title: "爱错 - Single" }],
                  duration: 210000,
                  artwork: { dictionary: { bgColor: "112233", url: "https://is1-ssl.mzstatic.com/image/{w}x{h}bb.{f}" } },
                },
              ],
            },
          ],
          nextIntent: {
            $kind: "PlaylistPaginationIntent",
            url: "/v1/catalog/cn/playlists/pl.u-test/tracks?l=zh-Hans-CN&offset=300",
          },
        },
      },
    ],
  })}</script></body></html>`;

  const parsedPage = extractPlaylistPageFromHtml(htmlWithNext);
  assert.equal(parsedPage.songs.length, 1);
  assert.equal(parsedPage.nextUrl, "/v1/catalog/cn/playlists/pl.u-test/tracks?l=zh-Hans-CN&offset=300");
  assert.deepEqual(parsedPage.bundleSrcs, ["/assets/index~abc123.js"]);

  const mockFetchOk = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("/cn/playlist/all-in/")) return { ok: true, status: 200, text: async () => htmlWithNext };
    if (u.includes("/assets/index~abc123.js")) return { ok: true, status: 200, text: async () => `const devToken = "${fakeJwt}";` };
    if (u.includes("offset=300")) {
      assert.equal(opts.headers?.Authorization, `Bearer ${fakeJwt}`);
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: "1001", attributes: { name: "爱错", artistName: "en", durationInMillis: 210000 } },
            {
              id: "2002",
              attributes: {
                name: "旅行的意义",
                artistName: "陈绮贞",
                albumName: "华丽的冒险",
                releaseDate: "2005-09-23",
                genreNames: ["国语流行", "音乐"],
                durationInMillis: 244000,
                url: "https://music.apple.com/cn/album/x/2?i=2002",
                previews: [{ url: "https://audio-ssl.itunes.apple.com/travel.m4a" }],
                artwork: { url: "https://is1-ssl.mzstatic.com/image/{w}x{h}bb.{f}", bgColor: "223344" },
              },
            },
          ],
          next: "/v1/catalog/cn/playlists/pl.u-test/tracks?l=zh-Hans-CN&offset=400",
        }),
      };
    }
    if (u.includes("offset=400")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            {
              id: "3003",
              attributes: {
                name: "Shallow",
                artistName: "Lady Gaga & 布莱德利・古柏",
                albumName: "A Star Is Born",
                releaseDate: "2018-09-27",
                genreNames: ["原声音乐"],
                durationInMillis: 215000,
                url: "https://music.apple.com/cn/album/x/3?i=3003",
                previews: [{ url: "https://audio-ssl.itunes.apple.com/shallow.m4a" }],
                artwork: { url: "https://is1-ssl.mzstatic.com/image/{w}x{h}bb.{f}", bgColor: "334455" },
              },
            },
          ],
          next: null,
        }),
      };
    }
    return { ok: false, status: 404, text: async () => "not found" };
  };

  const full = await fetchAppleMusicPlaylistTracks("https://music.apple.com/cn/playlist/all-in/pl.u-test", mockFetchOk);
  assert.equal(full.length, 3);
  assert.deepEqual(
    full.map((t) => [t.index, t.appleId, t.title]),
    [
      [1, "1001", "爱错"],
      [2, "2002", "旅行的意义"],
      [3, "3003", "Shallow"],
    ]
  );
  const classifiedShallow = classifyMusicTrack(full[2]);
  assert.equal(classifiedShallow.language, "英语");
  assert.equal(classifiedShallow.partition, "欧美流行与律动");

  const mockFetchFailMidway = async (url) => {
    const u = String(url);
    if (u.includes("/cn/playlist/all-in/")) return { ok: true, status: 200, text: async () => htmlWithNext };
    if (u.includes("/assets/index~abc123.js")) return { ok: true, status: 200, text: async () => `const t = "${fakeJwt}";` };
    if (u.includes("offset=300")) return { ok: false, status: 500, text: async () => "Upstream error" };
    return { ok: false, status: 404, text: async () => "" };
  };

  await assert.rejects(
    () => fetchAppleMusicPlaylistTracks("https://music.apple.com/cn/playlist/all-in/pl.u-test", mockFetchFailMidway),
    /Apple Music pagination HTTP 500/
  );
});

test("transformFlashcardsProgress extracts learned/mastered Hanzi and desensitized English theme keys", () => {
  const makeCheck = (v) => ({ type: "checkbox", checkbox: Boolean(v) });
  const pages = [
    {
      id: "43954584-e153-81ed-884b-ebccf5042df6",
      properties: {
        材料: makeTitle("01 秘密矿洞 · 石｜Secret Mine"),
        学习模块: makeSelect("中文识字"),
        核心字: makeText("石"),
        已学习: makeCheck(true),
        已掌握: makeCheck(true),
      },
    },
    {
      id: "43954584-e153-8193-8ab7-c8d54907e0b5",
      properties: {
        材料: makeTitle("07 夏日海岛 · 夏｜Summer Island"),
        学习模块: makeSelect("中文识字"),
        核心字: makeText("夏"),
        已学习: makeCheck(false),
        已掌握: makeCheck(false),
      },
    },
    {
      id: "43954584-e153-8178-84fa-ddea46032d96",
      properties: {
        材料: makeTitle("雪山树屋的敲门声｜Snowy Treehouse"),
        主题: makeText("雪山树屋的敲门声｜Snowy Treehouse"),
        学习模块: makeSelect("英文学习"),
        已学习: makeCheck(true),
        已掌握: makeCheck(false),
      },
    },
    {
      id: "99999999-0000-0000-0000-000000000001",
      properties: {
        材料: makeTitle("雨天踩水坑｜Rainy Day Fun"),
        学习模块: makeSelect("英文学习"),
        已学习: makeCheck(true),
        已掌握: makeCheck(false),
      },
    },
  ];

  const { payload, stats } = transformFlashcardsProgress(pages, "2026-12-27T00:00:00.000Z");
  assert.deepEqual(payload.learnedZhChars, ["石"]);
  assert.deepEqual(payload.masteredZhChars, ["石"]);
  assert.deepEqual(payload.learnedEnThemes, ["snowy-treehouse", "rainy-day"]);
  assert.deepEqual(payload.masteredEnThemes, []);
  assert.equal(payload.updatedAt, "2026-12-27 08:00");
  assert.equal(stats.learnedZh, 1);
  assert.equal(stats.learnedEnThemes, 2);
  const serialized = JSON.stringify(payload);
  assert.ok(!serialized.includes("notion.so"), "Must not leak Notion URLs");
});

test("exact flashcard page IDs take precedence over a different title and agree with family review",async()=>{
  const {lessons}=await import("../cloud-sync/flashcards.mjs");
  const entries=Object.entries(lessons).filter(([,v])=>v.words.length>=5);
  assert.equal(entries.length,19);
  const pages=entries.map(([k,v])=>({id:v.page,properties:{
    材料:makeTitle("机器人维修工坊｜Robot Gadget Workshop"),学习模块:makeSelect("英文学习"),
    已学习:{checkbox:true},已掌握:{checkbox:k==="jobs-az"}
  }}));
  const {payload}=transformFlashcardsProgress(pages,"2026-12-29T12:40:00Z");
  assert.equal(payload.version,2);
  assert.deepEqual(payload.learnedEnThemes,entries.map(([key])=>key));
  assert.deepEqual(payload.masteredEnThemes,["jobs-az"]);
  assert.ok(!pages.some(p=>JSON.stringify(payload).includes(p.id)));
});
