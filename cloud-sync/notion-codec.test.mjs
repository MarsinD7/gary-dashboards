import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNotionCreateProperties,
  buildNotionPatch,
  chunkRichText,
  transformDashboard,
} from "./notion-codec.mjs";

test("chunkRichText splits long reviews cleanly within Notion 2000-char limit", () => {
  const longText = "甲".repeat(4200);
  const chunks = chunkRichText(longText, 12000, 1900);
  assert.equal(chunks.length, 3);
  assert.equal(chunks[0].text.content.length, 1900);
  assert.equal(chunks[1].text.content.length, 1900);
  assert.equal(chunks[2].text.content.length, 400);
  assert.equal(chunks.map((c) => c.text.content).join(""), longText);
});

test("books partial patch only touches specified fields", () => {
  const props = buildNotionPatch(
    "books",
    { status: "reading", progressText: "第 4 章", rating: 9.2 },
    { rawPreference: "喜欢" }
  );
  assert.deepEqual(Object.keys(props).sort(), ["个人评分（10分）", "当前进度", "阅读状态"]);
  assert.equal(props["阅读状态"].select.name, "阅读中");
  assert.equal(props["个人评分（10分）"].number, 9.2);
  assert.equal(props["当前进度"].rich_text[0].text.content, "第 4 章");
});

test("cosmic partial patch preserves Notion 搁置 when unread is sent and does not clobber preference", () => {
  const props = buildNotionPatch(
    "cosmic",
    { status: "unread" },
    { rawStatus: "搁置", rawPreference: "不喜欢" }
  );
  assert.equal(props["阅读状态"].select.name, "搁置");
  assert.equal("快捷喜好" in props, false);

  const propsUnfav = buildNotionPatch(
    "cosmic",
    { favorite: false },
    { rawPreference: "不喜欢" }
  );
  // Toggling favorite=false must not erase an explicit 不喜欢 preference
  assert.equal("快捷喜好" in propsUnfav, false);
});

test("steam partial patch with changedKey=liked never overwrites 游玩中 status", () => {
  const props = buildNotionPatch(
    "steam",
    { played: true, done: false, liked: true, changedKey: "liked" },
    { rawStatus: "游玩中", rawPreference: "" }
  );
  assert.equal("游戏状态" in props, false);
  assert.equal(props["快捷喜好"].select.name, "喜欢");
  assert.equal(props["喜欢"].checkbox, true);

  const propsPlayed = buildNotionPatch(
    "steam",
    { played: true, done: false, liked: false, changedKey: "played" },
    { rawStatus: "游玩中", rawPreference: "一般" }
  );
  assert.equal(propsPlayed["游戏状态"].select.name, "游玩中");
  assert.equal("快捷喜好" in propsPlayed, false);
});

test("series partial patch strips concatenated progress prefix before saving 喜好理由", () => {
  const props = buildNotionPatch(
    "series",
    { rating: 9.5, note: "进度：S02E05\n\n节奏非常克制，群像扎实" },
    { rawProgress: "S02E05" }
  );
  assert.equal(props["个人评分（10分）"].number, 9.5);
  assert.equal(props["喜好理由"].rich_text[0].text.content, "节奏非常克制，群像扎实");
});

test("business-english validates mastery options", () => {
  const props = buildNotionPatch("business-english", { mastery: "已掌握" });
  assert.equal(props["掌握状态"].select.name, "已掌握");
  assert.throws(() => buildNotionPatch("business-english", { mastery: "随便" }));
});

test("spire patch maps 抓取等级 as rich_text and 抓取分类 as select", () => {
  const props = buildNotionPatch(
    "spire",
    { rank: "S", kind: 0, cost: "X", costUp: 1, version: "v0.99", effect: "新效果", paths: [0, 2] },
    { role: "defect" }
  );
  assert.equal(props["抓取等级"].rich_text[0].text.content, "S");
  assert.equal(props["抓取分类"].select.name, "核心卡");
  assert.equal(props["费用"].rich_text[0].text.content, "X");
  assert.equal(props["升级费用"].rich_text[0].text.content, "1");
  assert.equal(props["流派"].rich_text[0].text.content, "球组集中、零费回收");
});

test("books create payload sets title, partition, tags, and external rating", () => {
  const props = buildNotionCreateProperties("books", {
    id: "custom-new-book",
    title: "金色梦乡",
    author: "伊坂幸太郎",
    partition: "悬疑与推理",
    status: "want",
    tags: ["多线叙事", "逃亡与阴谋"],
    summary: "无剧透简介测试",
    externalRatingsText: "豆瓣 8.7（60000人）",
    ratingSourceUrl: "https://book.douban.com/subject/4881690/",
    coverUrl: "https://marsind7.github.io/gary-dashboards/books/covers/custom-new-book.webp",
  });
  assert.equal(props["中文名"].title[0].text.content, "金色梦乡");
  assert.equal(props["阅读分区"].select.name, "悬疑与推理");
  assert.equal(props["阅读状态"].select.name, "想读");
  assert.equal(props["题材标签"].multi_select.length, 2);
  assert.equal(props["评分出处"].url, "https://book.douban.com/subject/4881690/");
  assert.equal(props["封面"].files[0].external.url, "https://marsind7.github.io/gary-dashboards/books/covers/custom-new-book.webp");
  assert.equal(props["封面版本来源"].url, "https://book.douban.com/subject/4881690/");
});

test("transformDashboard returns pageId and indexes for all 6 dashboards", () => {
  const catalogIndex = {
    books: [{ id: "b1", notionId: "11111111-1111-1111-1111-111111111111", title: "三体", en: "The Three-Body Problem" }],
    cosmic: [{ id: "three-body", title: "三体", en: "The Three-Body Problem" }],
    series: [{ imdbId: "tt7660850", zh: "继承之战", en: "Succession" }],
    steam: [{ id: "balatro", app: 2379780, name: "小丑牌", en: "Balatro" }],
    spire: [{ id: "zap", role: "defect", name: "电击", en: "Zap" }],
  };

  const bookPages = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      last_edited_time: "2026-12-18T10:00:00.000Z",
      properties: {
        "中文名": { title: [{ plain_text: "三体" }] },
        "阅读状态": { select: { name: "已读" } },
        "快捷喜好": { select: { name: "喜欢" } },
        "个人评分（10分）": { number: 9.5 },
        "读后感": { rich_text: [{ plain_text: "震撼" }] },
        "封面": { files: [{ name: "santi.webp", type: "external", external: { url: "https://marsind7.github.io/gary-dashboards/books/covers/santi.webp" } }] },
      },
    },
  ];
  const booksRes = transformDashboard("books", bookPages, catalogIndex, "2026-12-18T12:00:00.000Z");
  assert.equal(booksRes.payload.records.b1.pageId, "11111111-1111-1111-1111-111111111111");
  assert.equal(booksRes.payload.records.b1.status, "read");
  assert.equal(booksRes.payload.records.b1.cover, "https://marsind7.github.io/gary-dashboards/books/covers/santi.webp");

  const cosmicRes = transformDashboard("cosmic", bookPages, catalogIndex, "2026-12-18T12:00:00.000Z");
  assert.equal(cosmicRes.payload.records["three-body"].pageId, "11111111-1111-1111-1111-111111111111");
  assert.equal(cosmicRes.payload.records["three-body"].favorite, true);

  const engPages = [
    {
      id: "22222222-2222-2222-2222-222222222222",
      last_edited_time: "2026-12-18T10:00:00.000Z",
      properties: {
        "英文词汇／短语": { title: [{ plain_text: "gross margin" }] },
        "中文释义": { rich_text: [{ plain_text: "毛利率" }] },
        "词集": { select: { name: "MD&A" } },
        "掌握状态": { select: { name: "复习中" } },
      },
    },
  ];
  const engRes = transformDashboard("business-english", engPages, catalogIndex, "2026-12-18T12:00:00.000Z");
  assert.equal(engRes.payload.entries[0].pageId, "22222222-2222-2222-2222-222222222222");
  assert.equal(engRes.payload.entries[0].mastery, "复习中");
});
