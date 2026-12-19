import test from "node:test";
import assert from "node:assert/strict";
import {
  parseExternalRatings,
  sanitizePublicEnglishPayload,
  sanitizePublicSpirePayload,
  transformBooks,
  mergeSteamCatalog,
  transformGames,
  transformReadingLibrary,
} from "./sync-notion.mjs";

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

test("public English and Spire sanitizers strip personal mastery and Notion pageIds", () => {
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

  const cleanSpire = sanitizePublicSpirePayload({
    version: 1,
    syncedAt: "2026-12-19T00:00:00.000Z",
    cards: {
      zap: { pageId: "secret-card-id", rank: "A", cost: 1 },
    },
  });
  assert.equal(cleanSpire.cards.zap.rank, "A");
  assert.equal("pageId" in cleanSpire.cards.zap, false);
});
