import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNotionCreateProperties,
  buildNotionPatch,
  chunkRichText,
  detectFieldConflicts,
  extractLiveRecordByPageId,
  normalizeKey,
  transformDashboard,
  resolveTrack,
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

test("existing negotiation cards support progress sync by title and by Notion page ID", () => {
  const dashboard="business-english";
  const page={id:"33333333-3333-3333-3333-333333333333",properties:{
    "英文词汇／短语":{title:[{plain_text:"payment terms"}]},
    "词集":{select:{name:"商务谈判"}},
    "主题分类":{select:{name:"账期与回款"}},
    "掌握状态":{select:{name:"复习中"}}
  }};
  const {pageIndex,payload}=transformDashboard(dashboard,[page],{},"2026-12-29");
  assert.equal(pageIndex.get("商务谈判:"+normalizeKey("payment terms")).pageId,page.id);
  const entry=extractLiveRecordByPageId(dashboard,payload,page.id);
  assert.equal(entry.mastery,"复习中");
  assert.equal(entry.group,"账期与回款");
  const patch={mastery:"已掌握"};
  assert.equal(detectFieldConflicts(dashboard,patch,{mastery:"待学"},entry).length,1);
  assert.deepEqual(buildNotionPatch(dashboard,patch),{"掌握状态":{select:{name:"已掌握"}}});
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

test("transformDashboard returns pageId and indexes for the catalog dashboards", () => {
  const catalogIndex = {
    books: [{ id: "b1", notionId: "11111111-1111-1111-1111-111111111111", title: "三体", en: "The Three-Body Problem" }],
    cosmic: [{ id: "three-body", title: "三体", en: "The Three-Body Problem" }],
    series: [{ imdbId: "tt7660850", zh: "继承之战", en: "Succession" }],
    steam: [{ id: "balatro", app: 2379780, name: "小丑牌", en: "Balatro" }],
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

test("series transform preserves preference, progress, dropped status, and captures extraShows outside Top 100", () => {
  const catalogIndex = {
    series: [{ imdbId: "tt5753856", zh: "暗黑", en: "Dark" }],
  };
  const pages = [
    {
      id: "aaaa1111-1111-1111-1111-111111111111",
      last_edited_time: "2026-12-18T10:00:00.000Z",
      properties: {
        "中文名": { title: [{ plain_text: "暗黑" }] },
        "IMDb ID": { rich_text: [{ plain_text: "tt5753856" }] },
        "观看状态": { select: { name: "观看中" } },
        "快捷喜好": { select: { name: "喜欢" } },
        "当前进度": { rich_text: [{ plain_text: "S1E5" }] },
        "喜好理由": { rich_text: [{ plain_text: "时间线结构极强" }] },
      },
    },
    {
      id: "bbbb2222-2222-2222-2222-222222222222",
      last_edited_time: "2026-12-18T11:00:00.000Z",
      properties: {
        "中文名": { title: [{ plain_text: "漫长的季节" }] },
        "英文名": { rich_text: [{ plain_text: "The Long Season" }] },
        "观看状态": { select: { name: "已看完" } },
        "快捷喜好": { select: { name: "喜欢" } },
        "个人评分（10分）": { number: 9.5 },
        "季数": { number: 1 },
        "形式": { select: { name: "限定剧" } },
        "完结": { checkbox: true },
        "类型": { multi_select: [{ name: "悬疑" }, { name: "剧情" }] },
      },
    },
  ];
  const res = transformDashboard("series", pages, catalogIndex, "2026-12-18T12:00:00.000Z");
  assert.equal(res.payload.records.tt5753856.status, "watching");
  assert.equal(res.payload.records.tt5753856.progress, "S1E5");
  assert.equal(res.payload.records.tt5753856.preference, "喜欢");
  assert.equal(res.payload.records.tt5753856.reason, "时间线结构极强");
  assert.equal(res.payload.extraShows.length, 1);
  assert.equal(res.payload.extraShows[0].zh, "漫长的季节");
  assert.equal(res.payload.extraShows[0].limited, true);
  assert.equal(res.payload.records[res.payload.extraShows[0].imdbId].rating, 9.5);
});

test("series and business-english create payloads map Notion properties cleanly", () => {
  const sProps = buildNotionCreateProperties("series", {
    zh: "繁花",
    en: "Blossoms Shanghai",
    seasons: 1,
    limited: false,
    finished: true,
    genres: ["剧情"],
    status: "watching",
    preference: "喜欢",
    progress: "第 8 集",
    rating: 8.5,
  });
  assert.equal(sProps["中文名"].title[0].text.content, "繁花");
  assert.equal("IMDb ID" in sProps, false);
  assert.equal(sProps["观看状态"].select.name, "观看中");
  assert.equal(sProps["当前进度"].rich_text[0].text.content, "第 8 集");

  const eProps = buildNotionCreateProperties("business-english", {
    term: "operating leverage",
    meaning: "经营杠杆",
    collection: "MD&A",
    group: "收入与利润",
    ref: "Microsoft FY2026",
    usage: "解释固定成本占比下的利润弹性。",
    example: "Higher revenue drove operating leverage across the cloud segment.",
    mastery: "复习中",
  });
  assert.equal(eProps["英文词汇／短语"].title[0].text.content, "operating leverage");
  assert.equal(eProps["词集"].select.name, "MD&A");
  assert.equal(eProps["主题分类"].select.name, "收入与利润");
  assert.equal(eProps["掌握状态"].select.name, "复习中");
});

test("music dashboard transform, partial journal patch, and create map Notion properties cleanly", () => {
  const catalogIndex = {
    music: [
      { id: "am-1158763993", appleId: "1158763993", notionId: "11111111-1111-1111-1111-111111111111", title: "任意门", artist: "五月天" },
    ],
  };
  const pages = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      last_edited_time: "2026-12-20T09:00:00.000Z",
      properties: {
        "曲目": { title: [{ plain_text: "任意门" }] },
        "艺人": { rich_text: [{ plain_text: "五月天" }] },
        "Apple ID": { rich_text: [{ plain_text: "1158763993" }] },
        "听歌状态": { select: { name: "常听循环" } },
        "快捷喜好": { select: { name: "喜欢" } },
        "个人评分（10分）": { number: 9.8 },
        "喜好理由": { rich_text: [{ plain_text: "现场记忆点很强" }] },
        "听感随手记": { rich_text: [{ plain_text: "〔2026-12-20〕间奏吉他张力很足" }] },
        "器乐与编排亮点": { multi_select: [{ name: "乐队合奏" }, { name: "吉他 Solo" }] },
        "吉他谱联动": { select: { name: "弹唱+指弹" } },
        "歌单状态": { select: { name: "All in 在列" } },
      },
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      last_edited_time: "2026-12-20T09:30:00.000Z",
      properties: {
        "曲目": { title: [{ plain_text: "爱在西元前" }] },
        "艺人": { rich_text: [{ plain_text: "周杰伦" }] },
        "Apple ID": { rich_text: [{ plain_text: "535780421" }] },
        "曲库分区": { select: { name: "华语流行与民谣" } },
        "语种": { select: { name: "国语" } },
        "歌曲版本": { select: { name: "录音室版" } },
        "歌单状态": { select: { name: "推荐池收录" } },
        "听歌状态": { select: { name: "待听" } },
        "快捷喜好": { select: { name: "喜欢" } },
      },
    },
  ];

  const transformed = transformDashboard("music", pages, catalogIndex, "2026-12-20T10:00:00.000Z");
  assert.equal(transformed.payload.records["am-1158763993"].status, "常听循环");
  assert.equal(transformed.payload.records["am-1158763993"].guitarScore, "弹唱+指弹");
  assert.equal(transformed.payload.extraTracks.length, 1);
  assert.equal(transformed.payload.extraTracks[0].id, "am-535780421");
  assert.equal(transformed.payload.extraTracks[0].initialRecord.status, "待听");
  assert.equal(transformed.pageIndex.get("aid:1158763993").pageId, "11111111-1111-1111-1111-111111111111");

  // Partial journal patch should not overwrite preference or status
  const jPatch = buildNotionPatch("music", { rating: 9.5, review: "夜间耳机解析力优秀" });
  assert.equal(jPatch["个人评分（10分）"].number, 9.5);
  assert.equal(jPatch["听感随手记"].rich_text[0].text.content, "夜间耳机解析力优秀");
  assert.equal("听歌状态" in jPatch, false);
  assert.equal("快捷喜好" in jPatch, false);

  // Distinguish 0 score, explicit clear (null), and untouched (omitted)
  const zeroPatch = buildNotionPatch("music", { rating: 0 });
  assert.equal(zeroPatch["个人评分（10分）"].number, 0);
  const clearPatch = buildNotionPatch("music", { rating: null });
  assert.equal(clearPatch["个人评分（10分）"].number, null);
  const untouchedPatch = buildNotionPatch("music", { preference: "喜欢" });
  assert.equal("个人评分（10分）" in untouchedPatch, false);
  assert.equal("听歌状态" in untouchedPatch, false);

  const mCreate = buildNotionCreateProperties("music", {
    appleId: "1464877105",
    title: "人生有限公司 (Life Live)",
    artist: "五月天",
    album: "人生无限公司 Live",
    partition: "华语青春摇滚",
    language: "国语",
    version: "Live 现场",
    playlistStatus: "推荐池收录",
    status: "待听",
    recommendCue: "现场器乐 Solo 分工清晰。",
    tags: ["现场 Live", "贝斯律动"],
    previewUrl: "https://audio-ssl.itunes.apple.com/preview.m4a",
  });
  assert.equal(mCreate["曲目"].title[0].text.content, "人生有限公司 (Life Live)");
  assert.equal(mCreate["歌单状态"].select.name, "推荐池收录");
  assert.equal(mCreate["听歌状态"].select.name, "待听");
  assert.equal(mCreate["推荐线索"].rich_text[0].text.content, "现场器乐 Solo 分工清晰。");
  assert.equal("喜好理由" in mCreate, false);
  assert.equal("听感随手记" in mCreate, false);
});

test("music transform parses private Notion guitar score links (multi-line rich_text, url, relation) and rejects non-Notion URLs", () => {
  const catalogIndex = {
    music: [
      { id: "am-1158763993", appleId: "1158763993", notionId: "11111111-1111-1111-1111-111111111111", title: "好好 (想把你写成一首歌)", artist: "五月天" },
      { id: "am-1464877102", appleId: "1464877102", notionId: "22222222-2222-2222-2222-222222222222", title: "好好 (想把你写成一首歌) [Life Live]", artist: "五月天" },
      { id: "am-220365871", appleId: "220365871", notionId: "33333333-3333-3333-3333-333333333333", title: "爱爱爱", artist: "方大同" },
    ],
  };
  const pages = [
    {
      id: "11111111-1111-1111-1111-111111111111",
      last_edited_time: "2026-12-20T10:00:00.000Z",
      properties: {
        "曲目": { title: [{ plain_text: "好好 (想把你写成一首歌)" }] },
        "艺人": { rich_text: [{ plain_text: "五月天" }] },
        "Apple ID": { rich_text: [{ plain_text: "1158763993" }] },
        "吉他谱联动": { select: { name: "弹唱+指弹" } },
        "弹唱谱链接": {
          type: "rich_text",
          rich_text: [
            {
              plain_text:
                "木鸣吉他教室版（C调夹1品·72BPM）| https://app.notion.com/p/aaaa1111aaaa1111aaaa1111aaaa1111\n和弦简谱 3′37″ 版 | https://app.notion.com/p/bbbb2222bbbb2222bbbb2222bbbb2222\n忽略外站 | https://evil.example.com/phish",
            },
          ],
        },
        "指弹谱链接": { type: "url", url: "https://app.notion.com/p/cccc3333cccc3333cccc3333cccc3333" },
        "吉他谱备注": { rich_text: [{ plain_text: "适用录音室原版（原调 D♭，C调夹1品 72 BPM；指弹为标准调弦 67 BPM）。" }] },
      },
    },
    {
      id: "22222222-2222-2222-2222-222222222222",
      last_edited_time: "2026-12-20T10:00:00.000Z",
      properties: {
        "曲目": { title: [{ plain_text: "好好 (想把你写成一首歌) [Life Live]" }] },
        "艺人": { rich_text: [{ plain_text: "五月天" }] },
        "Apple ID": { rich_text: [{ plain_text: "1464877102" }] },
        "吉他谱联动": { select: { name: "弹唱+指弹" } },
        "弹唱谱链接": { type: "relation", relation: [{ id: "aaaa1111-aaaa-1111-aaaa-1111aaaa1111" }] },
        "指弹谱链接": { type: "relation", relation: [{ id: "cccc3333-cccc-3333-cccc-3333cccc3333" }] },
        "吉他谱备注": { rich_text: [{ plain_text: "Life Live 现场版含前奏与尾奏延长，以下为录音室标准谱，可供和声与副歌参考。" }] },
      },
    },
    {
      id: "33333333-3333-3333-3333-333333333333",
      last_edited_time: "2026-12-20T10:00:00.000Z",
      properties: {
        "曲目": { title: [{ plain_text: "爱爱爱" }] },
        "艺人": { rich_text: [{ plain_text: "方大同" }] },
        "Apple ID": { rich_text: [{ plain_text: "220365871" }] },
        "吉他谱联动": { select: { name: "弹唱谱" } },
      },
    },
  ];

  const transformed = transformDashboard("music", pages, catalogIndex, "2026-12-20T11:00:00.000Z");
  const studio = transformed.payload.records["am-1158763993"];
  assert.equal(studio.guitarLinks.strum.length, 2);
  assert.equal(studio.guitarLinks.strum[0].label, "木鸣吉他教室版（C调夹1品·72BPM）");
  assert.equal(studio.guitarLinks.finger.length, 1);
  assert.match(studio.guitarLinks.note, /录音室原版/);

  const live = transformed.payload.records["am-1464877102"];
  assert.equal(live.guitarLinks.strum[0].url, "https://app.notion.com/p/aaaa1111aaaa1111aaaa1111aaaa1111");
  assert.equal(live.guitarLinks.finger[0].url, "https://app.notion.com/p/cccc3333cccc3333cccc3333cccc3333");
  assert.match(live.guitarLinks.note, /Life Live/);

  const unmatched = transformed.payload.records["am-220365871"];
  assert.equal(unmatched.guitarScore, "弹唱谱");
  assert.equal(unmatched.guitarLinks, undefined);

  const mentionTransformed = transformDashboard(
    "music",
    [
      {
        id: "page-mention-test",
        last_edited_time: "2026-12-26T22:50:00.000Z",
        properties: {
          "曲目": { title: [{ plain_text: "测试曲目" }] },
          "Apple ID": { rich_text: [{ plain_text: "999000111" }] },
          "弹唱谱链接": {
            type: "rich_text",
            rich_text: [
              { plain_text: "版一（C调夹1品） | ", href: null },
              { plain_text: "Untitled", href: "https://app.notion.com/p/test0000mention000000001" },
              { plain_text: "\n版二（和弦+简谱） | ", href: null },
              { plain_text: "Untitled", href: "https://app.notion.com/p/test0000mention000000002" },
            ],
          },
        },
      },
    ],
    { music: [{ id: "am-999000111", appleId: "999000111", notionId: "page-mention-test", title: "测试曲目", artist: "测试" }] },
    "2026-12-26T22:50:00.000Z"
  );
  assert.deepEqual(mentionTransformed.payload.records["am-999000111"].guitarLinks.strum, [
    { label: "版一（C调夹1品）", url: "https://app.notion.com/p/test0000mention000000001" },
    { label: "版二（和弦+简谱）", url: "https://app.notion.com/p/test0000mention000000002" },
  ]);
});

test("P1-5: detectFieldConflicts auto-merges disjoint field edits and flags same-field dual edits", () => {
  const liveRecord = {
    pageId: "11111111-1111-1111-1111-111111111111",
    status: "reading",
    rating: 8,
    review: "云端新增了读后感",
  };

  // Disjoint fields: local only changed rating (8 -> 9), cloud only changed review -> 0 conflicts
  const noConflict = detectFieldConflicts(
    "books",
    { rating: 9 },
    { rating: 8 },
    liveRecord
  );
  assert.equal(noConflict.length, 0);

  // Same field changed on both sides (before review="" -> local="本地笔记", cloud="云端新增了读后感")
  const conflicts = detectFieldConflicts(
    "books",
    { rating: 9, review: "本地笔记" },
    { rating: 8, review: "" },
    liveRecord
  );
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].field, "review");
  assert.equal(conflicts[0].local, "本地笔记");
  assert.equal(conflicts[0].remote, "云端新增了读后感");

  // Converged to same value -> 0 conflicts
  const converged = detectFieldConflicts(
    "books",
    { review: "云端新增了读后感" },
    { review: "" },
    liveRecord
  );
  assert.equal(converged.length, 0);

  // extractLiveRecordByPageId finds record cleanly
  const found = extractLiveRecordByPageId(
    "books",
    { records: { b1: liveRecord } },
    "11111111111111111111111111111111"
  );
  assert.equal(found?.review, "云端新增了读后感");
});

test("P1-6: steam six-status menu, independent preference, and uncheck -> 未确认 bug fix", () => {
  // Legacy uncheck played=false must write 未确认 (not 未玩)
  const uncheckPatch = buildNotionPatch(
    "steam",
    { played: false, done: false, changedKey: "played" },
    { rawStatus: "已玩", rawPreference: "喜欢" }
  );
  assert.equal(uncheckPatch["游戏状态"].select.name, "未确认");
  assert.equal("快捷喜好" in uncheckPatch, false);

  // Explicit six-status values map directly without touching preference
  for (const st of ["未确认", "未玩", "游玩中", "已玩", "已通关", "搁置"]) {
    const p = buildNotionPatch("steam", { status: st }, { rawPreference: "一般" });
    assert.equal(p["游戏状态"].select.name, st);
    assert.equal("快捷喜好" in p, false);
  }

  // Independent preference updates without touching 游戏状态
  const prefNeutral = buildNotionPatch("steam", { preference: "一般" }, { rawStatus: "游玩中" });
  assert.equal("游戏状态" in prefNeutral, false);
  assert.equal(prefNeutral["快捷喜好"].select.name, "一般");
  assert.equal(prefNeutral["喜欢"].checkbox, false);

  const prefDislike = buildNotionPatch("steam", { preference: "不喜欢" }, { rawStatus: "搁置" });
  assert.equal(prefDislike["快捷喜好"].select.name, "不喜欢");
  assert.equal(prefDislike["喜欢"].checkbox, false);

  const prefClear = buildNotionPatch("steam", { preference: "" }, { rawStatus: "已通关" });
  assert.equal(prefClear["快捷喜好"].select, null);
  assert.equal(prefClear["喜欢"].checkbox, false);

  // transformSteam normalizes empty Notion 游戏状态 to 未确认 and preserves 游玩中/搁置
  const catalogIndex = {
    steam: [
      { id: "balatro", app: 2379780, name: "小丑牌", en: "Balatro" },
      { id: "hades", app: 1145360, name: "哈迪斯", en: "Hades" },
    ],
  };
  const res = transformDashboard(
    "steam",
    [
      {
        id: "aaaa1111-1111-1111-1111-111111111111",
        last_edited_time: "2026-12-21T10:00:00.000Z",
        properties: {
          "历史条目 ID": { rich_text: [{ plain_text: "balatro" }] },
          "游戏状态": { select: null },
          "快捷喜好": { select: { name: "一般" } },
        },
      },
      {
        id: "bbbb2222-2222-2222-2222-222222222222",
        last_edited_time: "2026-12-21T10:05:00.000Z",
        properties: {
          "历史条目 ID": { rich_text: [{ plain_text: "hades" }] },
          "游戏状态": { select: { name: "游玩中" } },
          "快捷喜好": { select: { name: "喜欢" } },
        },
      },
    ],
    catalogIndex,
    "2026-12-21T12:00:00.000Z"
  );
  assert.equal(res.payload.records.balatro.status, "未确认");
  assert.equal(res.payload.records.balatro.preference, "一般");
  assert.equal(res.payload.records.hades.status, "游玩中");
  assert.equal(res.payload.records.hades.played, true);
  assert.equal(res.payload.records.hades.liked, true);
});

test("P1-7: date properties read, patch, clear to null, and omit empty dates on backfill create", () => {
  // Books patch: set startDate/endDate, clear endDate to null
  const bPatch = buildNotionPatch("books", { startDate: "2026-12-22", endDate: "" });
  assert.deepEqual(bPatch["开始日期"], { date: { start: "2026-12-22" } });
  assert.deepEqual(bPatch["结束日期"], { date: null });

  // Cosmic patch: set endDate & lastExperienceDate
  const cPatch = buildNotionPatch("cosmic", { endDate: "2026-12-22", lastExperienceDate: "2026-12-22" });
  assert.deepEqual(cPatch["结束日期"], { date: { start: "2026-12-22" } });
  assert.deepEqual(cPatch["上次体验"], { date: { start: "2026-12-22" } });

  // Series & Steam patch: set and clear 上次体验
  const sPatch = buildNotionPatch("series", { lastExperienceDate: "2026-12-22" });
  assert.deepEqual(sPatch["上次体验"], { date: { start: "2026-12-22" } });
  const gClear = buildNotionPatch("steam", { lastExperienceDate: "" });
  assert.deepEqual(gClear["上次体验"], { date: null });

  // Backfill creation without dates MUST NOT set date properties
  const bCreate = buildNotionCreateProperties("books", { title: "旧书补录", status: "read", startDate: "", endDate: "" });
  assert.equal("开始日期" in bCreate, false);
  assert.equal("结束日期" in bCreate, false);
  const sCreate = buildNotionCreateProperties("series", { zh: "旧剧补录", status: "watched", lastExperienceDate: "" });
  assert.equal("上次体验" in sCreate, false);

  // Explicit dates on creation are preserved
  const bCreateWithDate = buildNotionCreateProperties("books", { title: "有日期新书", status: "read", startDate: "2025-05-01", endDate: "2025-05-12" });
  assert.deepEqual(bCreateWithDate["开始日期"], { date: { start: "2025-05-01" } });
  assert.deepEqual(bCreateWithDate["结束日期"], { date: { start: "2025-05-12" } });

  // Read transformers extract ISO dates cleanly
  const catalogIndex = {
    books: [{ id: "b1", title: "三体" }],
    series: [{ imdbId: "tt0903747", zh: "绝命毒师" }],
    steam: [{ id: "hades", name: "哈迪斯" }],
  };
  const bRead = transformDashboard(
    "books",
    [{
      id: "11111111-1111-1111-1111-111111111111",
      last_edited_time: "2026-12-22T01:00:00.000Z",
      properties: {
        "中文名": { title: [{ plain_text: "三体" }] },
        "阅读状态": { select: { name: "已读" } },
        "开始日期": { date: { start: "2026-01-10" } },
        "结束日期": { date: { start: "2026-01-20" } },
        "上次体验": { date: { start: "2026-01-20" } },
      },
    }],
    catalogIndex,
    "2026-12-22T01:00:00.000Z"
  );
  assert.equal(bRead.payload.records.b1.startDate, "2026-01-10");
  assert.equal(bRead.payload.records.b1.endDate, "2026-01-20");
  assert.equal(bRead.payload.records.b1.lastExperienceDate, "2026-01-20");

  const sRead = transformDashboard(
    "series",
    [{
      id: "22222222-2222-2222-2222-222222222222",
      last_edited_time: "2026-12-22T01:00:00.000Z",
      properties: {
        "中文名": { title: [{ plain_text: "绝命毒师" }] },
        "IMDb ID": { rich_text: [{ plain_text: "tt0903747" }] },
        "观看状态": { select: { name: "观看中" } },
        "上次体验": { date: { start: "2026-12-21" } },
      },
    }],
    catalogIndex,
    "2026-12-22T01:00:00.000Z"
  );
  assert.equal(sRead.payload.records.tt0903747.lastExperienceDate, "2026-12-21");

  const gRead = transformDashboard(
    "steam",
    [{
      id: "33333333-3333-3333-3333-333333333333",
      last_edited_time: "2026-12-22T01:00:00.000Z",
      properties: {
        "历史条目 ID": { rich_text: [{ plain_text: "hades" }] },
        "游戏状态": { select: { name: "游玩中" } },
        "上次体验": { date: { start: "2026-12-22" } },
      },
    }],
    catalogIndex,
    "2026-12-22T01:00:00.000Z"
  );
  assert.equal(gRead.payload.records.hades.lastExperienceDate, "2026-12-22");
});




test("combined book progress survives edits from both readers and an empty note", () => {
  const progress = props => props["当前进度"].rich_text[0]?.text.content || "";
  assert.equal(progress(buildNotionPatch("books",{progress:45,progressText:""})), "45%");
  assert.equal(progress(buildNotionPatch("books",{progress:45,progressText:"45% · 第三章"})), "45% · 第三章");
  assert.equal(progress(buildNotionPatch("cosmic",{progress:50},{rawProgress:"45% · 第三章"})), "50% · 第三章");
  assert.equal(progress(buildNotionCreateProperties("books",{title:"book",progress:60,progressText:"第五章"})), "60% · 第五章");
});

const notionText = plain_text => ({rich_text:[{plain_text}]});
test("a custom sci-fi book returns its stable identity, metadata, dates and percentage", () => {
  const id = "custom-76543210-1234-5555-8888-555555555555";
  const page = {id:"abc",properties:{
    "阅读分区":{select:{name:"科幻"}}, "历史站点书目 ID":notionText(id),
    "中文名":notionText("书名"), "阅读状态":{select:{name:"阅读中"}},
    "开始日期":{date:{start:"2027-01-02"}}, "当前进度":notionText("45% · 第三章")
  }};
  for (const name of ["cosmic","books"]) {
    const data = transformDashboard(name,[page],{[name]:[{id:"other",title:"书名"}]},"").payload;
    assert.equal(data.extraBooks[0].id,id);
    const rec = data.records[id] || data.extraBooks[0].initialRecord;
    assert.equal(rec.startDate,"2027-01-02");
    assert.equal(rec.progress,45);
  }
});
test("distinct Apple IDs and ambiguous title/artist pairs cannot overwrite another track", () => {
  const page = (id,aid) => ({id,properties:{"曲目":notionText("Same"),"艺人":notionText("Artist"),"Apple ID":notionText(aid)}});
  const library = [{id:"track",appleId:"123",title:"Same",artist:"Artist"}];
  const view = transformDashboard("music",[page("p1","456"),page("p2","789")],{music:library},"");
  assert.equal(view.payload.records.track,undefined);
  const op = {...library[0]};
  assert.equal(resolveTrack(view,op),null);
  assert.equal(resolveTrack(view,{...op,appleId:"456"}).pageId,"p1");
  assert.throws(()=>resolveTrack(view,{...op,pageId:"p1"}),/版本/);
  assert.throws(()=>resolveTrack(view,{...op,appleId:""}),/多个版本/);
});

test("Python progress uses a stable topic key and only stores stage and favorite", () => {
  const made = buildNotionCreateProperties("python-handbook", {
    id:"data-access:2", title:"CSV", favorite:true, stage:2, practice:{s:[true]}, recent:["ignore"]
  });
  assert.deepEqual(Object.keys(made).sort(), ["主题名称","主题编号","学习状态","收藏"].sort());
  assert.equal(made["主题编号"].rich_text[0].text.content, "data-access:2");
  assert.equal(made["学习状态"].select.name, "已练习");
  assert.equal(made["收藏"].checkbox,true);
  const page = {id:"test-id", properties:{
    "主题编号":{rich_text:[{plain_text:"data-access:2"}]},
    "学习状态":made["学习状态"],"收藏":made["收藏"]
  }};
  const result = transformDashboard("python-handbook",[page],{},"today");
  const rec = result.payload.records["data-access:2"];
  assert.deepEqual(rec,{pageId:"test-id",stage:2,favorite:true});
  assert.equal(result.pageIndex.get("data-access:2").pageId,"test-id");
  assert.equal(detectFieldConflicts("python-handbook",{stage:1},{stage:0},rec).length,1);
  assert.deepEqual(buildNotionPatch("python-handbook",{favorite:false}),{"收藏":{checkbox:false}});
  assert.deepEqual(buildNotionPatch("python-handbook",{stage:3}),{"学习状态":{select:{name:"已掌握"}}});
  assert.throws(()=>transformDashboard("python-handbook",[page,page],{},"today"),/重复/);
  for (const id of ["unknown:1","pandas:41","excel:0","numpy:03","__proto__"]) {
    assert.throws(()=>buildNotionCreateProperties("python-handbook",{id,title:"invalid"}));
  }
  for (const patch of [{favorite:"false"},{stage:4},{stage:"3"},{stage:-1}]) {
    assert.throws(()=>buildNotionPatch("python-handbook",patch));
  }
});
