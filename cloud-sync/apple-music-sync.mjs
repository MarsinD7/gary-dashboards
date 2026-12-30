import { getText, normalizeKey } from "./notion-codec.mjs";
import { loadPrivateCatalog, savePrivateCatalog } from "./private-catalog.mjs";

const HTTP_TIMEOUT_MS = 20000;

const ROCK_ZH_ARTISTS = new Set([
  "五月天",
  "五月天 阿信",
  "五月天 怪兽",
  "五月天 石头",
  "八三夭",
  "刺猬",
  "麻园诗人",
  "Beyond",
  "告五人",
  "气运联盟",
  "鹿先森乐队",
  "橘子海",
  "银河快递",
  "七月半",
  "陈粒",
  "万能青年旅店",
  "回春丹",
  "白鲨JAWS",
  "海龟先生",
  "康士坦的变化球",
  "苏打绿",
  "茄子蛋",
  "旅行团乐队",
  "飞儿乐团",
  "二手玫瑰",
  "二手玫瑰乐队",
  "棉花糖",
  "朴树",
  "柳爽",
  "午睡留声机",
  "ToNick",
]);

const MANDOPOP_ARTISTS = new Set([
  "周杰伦",
  "林俊杰",
  "梁静茹",
  "孙燕姿",
  "沈以诚",
  "陶喆",
  "方大同",
  "薛之谦",
  "王心凌",
  "丁当",
  "en",
  "杨丞琳",
  "张惠妹",
  "刘若英",
  "光良",
  "李荣浩",
  "萧敬腾",
  "蔡依林",
  "JOLIN蔡依林",
  "邓紫棋",
  "卢广仲",
  "吴青峰",
  "周深",
  "林宥嘉",
  "林志炫",
  "单依纯",
  "杨宗纬",
  "曹格",
  "胡歌",
  "陈鸿宇",
  "刘惜君",
  "刘瑞琦",
  "廖俊涛",
  "赵政豪",
  "颜人中",
  "欧得洋",
  "范玮琪",
  "萧亚轩",
  "潘玮柏",
  "S.H.E",
  "F4",
  "CORSAK胡梦周",
  "易烊千玺",
  "门尼",
  "HuangKun",
  "白慕寒",
  "LÜCY",
  "林一峰",
  "Nicholas 张栋梁",
  "徐秉龙",
  "言承旭",
  "陈奕迅",
  "陈绮贞",
  "田馥甄",
  "汪苏泷",
  "胡夏",
  "韦礼安",
  "吴克群",
  "毛不易",
  "阿桑",
  "窦靖童",
  "周柏豪",
  "王力宏",
  "焦迈奇",
  "Mr. Miss",
  "周华健",
  "杨郡安",
  "JS",
  "陈麒名",
  "曾沛慈",
  "郭顶",
  "张学友",
  "林家谦",
  "刘欢",
  "老狼",
  "罗森涛",
  "By2",
  "Tyson Yoshi",
  "唐汉霄",
  "孙楠",
  "李玖哲",
  "魏如萱",
  "杜宣达",
  "王菲",
  "张震岳",
  "欧阳娜娜",
  "叶明净",
  "YELLOW黄宣",
  "谷蓝帝",
  "许光汉",
  "阿肆",
  "A-Lin",
  "刘雨昕",
  "YUQI",
  "杨千嬅",
]);

const EN_ROCK_ARTISTS = new Set([
  "Queen",
  "Muse",
  "LINKIN PARK",
  "Coldplay",
  "Imagine Dragons",
  "Fall Out Boy",
  "Eagles",
  "The Beatles",
  "My Chemical Romance",
  "Panic! At the Disco",
  "Disturbed",
  "Eve 6",
  "Iron & Wine",
  "twenty one pilots",
  "K.Flay",
  "OneRepublic",
  "Lorde",
  "Nirvana",
  "David Bowie",
  "The Strokes",
  "Green Day",
  "Sum 41",
  "The Fray",
  "Sixx:A.M.",
  "Lostprophets",
  "BOYS LIKE GIRLS",
  "Djo",
  "Temper City",
]);

const EN_RAP_ARTISTS = new Set([
  "Eminem",
  "Kendrick Lamar",
  "Macklemore & Ryan Lewis",
  "G-Eazy, Kehlani",
  "B.o.B",
  "Wiz Khalifa",
  "Lil Nas X",
  "Nicki Minaj",
]);

const JP_KR_INST_ARTISTS = new Set([
  "King Gnu",
  "YOASOBI",
  "Mrs. GREEN APPLE",
  "Aimer",
  "back number",
  "米津玄师",
  "凡人谱",
  "大澤翔",
  "illion",
  "Creepy Nuts",
  "Yiruma",
  "Dept",
  "Official胡子男dism",
  "RADWIMPS",
  "YUI",
  "Ram Wire",
  "ラムジ",
  "りょーくん",
  "Jyukai",
  "H△G",
  "脸红的思春期",
  "JEON SOMI",
  "Andrea Lam",
]);

const APPLE_WEB_ORIGIN = "https://music.apple.com";
const APPLE_AMP_API_ORIGIN = "https://amp-api.music.apple.com";
const MAX_PLAYLIST_PAGES = 50;

function normalizeColor(hex, fallback) {
  const clean = String(hex || "").replace(/^#/, "").trim();
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toLowerCase()}` : fallback;
}

function formatArtworkUrl(templateUrl, size = 300) {
  const raw = String(templateUrl || "").trim();
  if (!raw) return "";
  return raw
    .replace(/\{w\}/g, String(size))
    .replace(/\{h\}/g, String(size))
    .replace(/\{f\}/g, "webp");
}

function splitArtistNames(artistName) {
  const raw = String(artistName || "").trim();
  if (!raw) return [];
  return raw
    .split(/\s*(?:,|&|、|feat\.|ft\.)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function normalizeAmpApiTrack(item, index = 1) {
  const appleId = String(item?.id || "").trim();
  const attrs = item?.attributes || {};
  const title = String(attrs.name || "").trim();
  if (!appleId || !title) return null;

  const artist = String(attrs.artistName || "未知艺人").trim();
  const artists = splitArtistNames(artist);
  const art = attrs.artwork || {};
  const releaseYear = String(attrs.releaseDate || "").slice(0, 4);
  const genres = Array.isArray(attrs.genreNames) ? attrs.genreNames.filter((g) => g && g !== "音乐" && g !== "Music") : [];
  const previewUrl = String(attrs.previews?.[0]?.url || "").trim();

  return {
    appleId,
    index,
    title,
    artists: artists.length ? artists : [artist],
    artist,
    album: String(attrs.albumName || "").trim(),
    year: /^\d{4}$/.test(releaseYear) ? Number(releaseYear) : null,
    genre: String(genres[0] || attrs.genreNames?.[0] || "").trim(),
    durationSec: Math.max(0, Math.round((Number(attrs.durationInMillis) || 0) / 1000)),
    previewUrl,
    appleUrl: String(attrs.url || "").trim(),
    artwork: formatArtworkUrl(art.url, 300),
    bgColor: normalizeColor(art.bgColor, "#241d19"),
    textColor1: normalizeColor(art.textColor1, "#f5efe6"),
  };
}

export function extractPlaylistPageFromHtml(html) {
  const rawHtml = String(html || "");
  const match = rawHtml.match(
    /<script[^>]*\bid=["']serialized-server-data["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (!match) {
    throw new Error("Could not find serialized-server-data in Apple Music playlist HTML");
  }

  const parsed = JSON.parse(match[1]);
  const songs = [];
  const seenIds = new Set();
  let nextUrl = "";

  function walk(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    if (
      !nextUrl &&
      node.$kind === "PlaylistPaginationIntent" &&
      typeof node.url === "string" &&
      node.url.trim()
    ) {
      nextUrl = node.url.trim();
    }
    if (
      !nextUrl &&
      node.nextIntent &&
      typeof node.nextIntent.url === "string" &&
      node.nextIntent.url.trim()
    ) {
      nextUrl = node.nextIntent.url.trim();
    }

    const kind = node.contentDescriptor?.kind;
    const adamId = node.contentDescriptor?.identifiers?.storeAdamID;
    if (kind === "song" && adamId && node.title) {
      const appleId = String(adamId).trim();
      if (appleId && !seenIds.has(appleId)) {
        seenIds.add(appleId);
        const artists = Array.isArray(node.subtitleLinks)
          ? node.subtitleLinks.map((l) => String(l?.title || "").trim()).filter(Boolean)
          : [];
        const dict = node.artwork?.dictionary || {};
        songs.push({
          appleId,
          index: songs.length + 1,
          title: String(node.title || "").trim(),
          artists,
          artist: artists.join(", ") || "未知艺人",
          album: String(node.tertiaryLinks?.[0]?.title || "").trim(),
          durationSec: Math.max(0, Math.round((Number(node.duration) || 0) / 1000)),
          appleUrl: String(node.contentDescriptor?.url || "").trim(),
          artwork: formatArtworkUrl(dict.url, 300),
          bgColor: normalizeColor(dict.bgColor, "#241d19"),
          textColor1: normalizeColor(dict.textColor1, "#f5efe6"),
        });
      }
    }

    for (const val of Object.values(node)) {
      walk(val);
    }
  }

  walk(parsed);
  if (songs.length === 0) {
    throw new Error("Apple Music serialized-server-data contained 0 song entries");
  }

  const scriptSrcs = [...rawHtml.matchAll(/<script[^>]+src=["']([^"']+\.js)["']/gi)]
    .map((m) => String(m[1] || "").trim())
    .filter(Boolean);
  const bundleSrcs = [
    ...scriptSrcs.filter((s) => /\/assets\/index[^/]*\.js/i.test(s)),
    ...scriptSrcs.filter((s) => /\/assets\/[^/]*\.js/i.test(s) && !/\/assets\/index[^/]*\.js/i.test(s)),
  ];

  return { songs, nextUrl, bundleSrcs };
}

export function extractPlaylistSongsFromHtml(html) {
  return extractPlaylistPageFromHtml(html).songs;
}

async function discoverAppleWebToken(bundleSrcs, fetchImpl = fetch) {
  for (const src of bundleSrcs) {
    const fullUrl = src.startsWith("http")
      ? src
      : `${APPLE_WEB_ORIGIN}${src.startsWith("/") ? "" : "/"}${src}`;
    const res = await fetchWithTimeout(
      fullUrl,
      { headers: { "User-Agent": "Mozilla/5.0" } },
      fetchImpl
    );
    if (!res.ok) continue;
    const jsText = await res.text();
    const match = jsText.match(/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/);
    if (match?.[0]) return match[0];
  }
  throw new Error("Could not extract Apple Music public web token for playlist pagination");
}

export async function fetchAppleMusicPlaylistTracks(
  playlistUrl = (process.env.APPLE_MUSIC_PLAYLIST_URL || "").trim(),
  fetchImpl = fetch
) {
  const htmlRes = await fetchWithTimeout(
    playlistUrl,
    { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "zh-CN,zh;q=0.9" } },
    fetchImpl
  );
  if (!htmlRes.ok) {
    throw new Error(`Apple Music playlist HTML returned HTTP ${htmlRes.status}`);
  }
  const html = await htmlRes.text();
  const { songs, nextUrl, bundleSrcs } = extractPlaylistPageFromHtml(html);

  if (!nextUrl) {
    return songs;
  }

  // Playlist exceeds Apple Music's 300-song SSR cap: paginate cleanly through amp-api.
  // CRITICAL: if pagination fails mid-way, throw rather than returning a truncated 300-song slice
  // (which would falsely mark songs #301+ as removed).
  const token = await discoverAppleWebToken(bundleSrcs, fetchImpl);
  const seenIds = new Set(songs.map((s) => s.appleId));
  const combined = [...songs];
  let cursor = nextUrl;
  let pagesFetched = 0;

  while (cursor) {
    if (pagesFetched >= MAX_PLAYLIST_PAGES) {
      throw new Error(`Apple Music pagination exceeded safety limit (${MAX_PLAYLIST_PAGES} pages)`);
    }
    const apiUrl = cursor.startsWith("http")
      ? cursor
      : `${APPLE_AMP_API_ORIGIN}${cursor.startsWith("/") ? "" : "/"}${cursor}`;
    const res = await fetchWithTimeout(
      apiUrl,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Origin: APPLE_WEB_ORIGIN,
          Referer: `${APPLE_WEB_ORIGIN}/`,
          "User-Agent": "Mozilla/5.0",
        },
      },
      fetchImpl
    );
    if (!res.ok) {
      throw new Error(`Apple Music pagination HTTP ${res.status} at ${cursor}`);
    }
    const body = await res.json();
    const items = Array.isArray(body?.data) ? body.data : [];
    for (const item of items) {
      const normalized = normalizeAmpApiTrack(item, combined.length + 1);
      if (!normalized || seenIds.has(normalized.appleId)) continue;
      seenIds.add(normalized.appleId);
      combined.push(normalized);
    }
    pagesFetched += 1;
    cursor = typeof body?.next === "string" && body.next.trim() ? body.next.trim() : "";
  }

  return combined.map((track, idx) => ({ ...track, index: idx + 1 }));
}

export function classifyMusicTrack(raw, { guitarScore = "" } = {}) {
  const title = String(raw.title || "").trim();
  const artist = String(raw.artist || "未知艺人").trim();
  const artists = Array.isArray(raw.artists) && raw.artists.length ? raw.artists : splitArtistNames(artist);
  const primary = String(artists[0] || artist).trim();
  const album = String(raw.album || "").trim();
  const genre = String(raw.genre || "").trim();
  const hasJapaneseKana = /[\u3041-\u3096\u30a1-\u30fa]/.test(`${title} ${artist}`);
  const hasKoreanHangul = /[\uac00-\ud7af]/.test(`${title} ${artist}`);

  let language = "英语";
  if (
    artist === "Yiruma" ||
    artist === "Andrea Lam" ||
    /纯音乐|Instrumental|古典|Classical/i.test(genre) ||
    /Guitar Version/i.test(title)
  ) {
    language = "纯音乐";
  } else if (
    artist === "Beyond" ||
    artist === "林一峰" ||
    artist === "林家谦" ||
    artist === "ToNick" ||
    genre === "粤语流行"
  ) {
    language = "粤语";
  } else if (
    hasJapaneseKana ||
    genre === "J-Pop" ||
    genre === "动画" ||
    ["King Gnu", "YOASOBI", "Mrs. GREEN APPLE", "Aimer", "back number", "米津玄师", "凡人谱", "大澤翔", "illion", "Creepy Nuts", "Official胡子男dism", "RADWIMPS", "YUI", "Ram Wire", "ラムジ", "りょーくん", "Jyukai", "H△G"].some(
      (k) => artist === k || primary === k || artist.includes(k)
    )
  ) {
    language = "日语";
  } else if (
    hasKoreanHangul ||
    artist === "脸红的思春期" ||
    artist === "JEON SOMI" ||
    artist === "Dept" ||
    genre === "K-Pop"
  ) {
    language = /[A-Za-z]/.test(title) && !hasKoreanHangul && artist === "Dept" ? "英语" : "韩语";
  } else if (
    /[\u4e00-\u9fff]/.test(title) ||
    /国语流行|中国音乐/.test(genre) ||
    artists.some((a) => ROCK_ZH_ARTISTS.has(a) || MANDOPOP_ARTISTS.has(a))
  ) {
    language = "国语";
  }

  let partition = "欧美流行与律动";
  if (
    artist.includes("五月天") ||
    ROCK_ZH_ARTISTS.has(primary) ||
    ROCK_ZH_ARTISTS.has(artist) ||
    artists.some((a) => ROCK_ZH_ARTISTS.has(a))
  ) {
    partition = "华语青春摇滚";
  } else if (
    EN_RAP_ARTISTS.has(primary) ||
    EN_RAP_ARTISTS.has(artist) ||
    (language === "英语" && /嘻哈|说唱|Hip-Hop|Rap/i.test(genre))
  ) {
    partition = "英文说唱";
  } else if (
    JP_KR_INST_ARTISTS.has(artist) ||
    JP_KR_INST_ARTISTS.has(primary) ||
    language === "日语" ||
    language === "韩语" ||
    language === "纯音乐"
  ) {
    partition = "日韩与原声器乐";
  } else if (EN_ROCK_ARTISTS.has(primary) || EN_ROCK_ARTISTS.has(artist)) {
    partition = "欧美摇滚与另类";
  } else if (language === "国语" || language === "粤语") {
    partition = "华语流行与民谣";
  } else if (
    ["另类音乐", "摇滚", "硬摇滚", "金属", "Rock & Roll", "Alternative", "Rock", "Adult Alternative"].includes(genre) &&
    !["Taylor Swift", "Billie Eilish", "多米尼克·菲克", "Olivia Rodrigo", "阿肆"].includes(artist)
  ) {
    partition = "欧美摇滚与另类";
  }

  const tl = title.toLowerCase();
  const al = album.toLowerCase();
  let version = "录音室版";
  if (tl.includes("live") || al.includes("live") || title.includes("现场") || album.includes("演唱会")) {
    version = "Live 现场";
  } else if (
    tl.includes("taylor's version") ||
    tl.includes("taylor’s version") ||
    title.includes("新版") ||
    tl.includes("reimagined") ||
    tl.includes("20th") ||
    tl.includes("2019 mix") ||
    tl.includes("movie mix")
  ) {
    version = "重录/新版";
  } else if (tl.includes("acoustic") || title.includes("破碎版") || title.includes("guitar version")) {
    version = "Acoustic/翻唱";
  }

  const tags = [];
  if (version === "Live 现场") tags.push("现场 Live");
  if (partition === "华语青春摇滚" || partition === "欧美摇滚与另类" || artist.includes("五月天")) {
    tags.push("乐队合奏");
  }
  if (
    ["五月天", "Eagles", "Queen", "Muse", "LINKIN PARK", "麻园诗人", "刺猬", "陶喆", "Beyond", "Mrs. GREEN APPLE", "King Gnu", "万能青年旅店", "回春丹", "白鲨JAWS", "海龟先生", "康士坦的变化球", "Nirvana", "Green Day", "The Strokes", "Sum 41", "RADWIMPS", "YUI"].some((k) =>
      artist.includes(k)
    )
  ) {
    tags.push("吉他 Solo");
  }
  if (
    ["Bruno Mars", "Silk Sonic", "Mark Ronson", "Muse", "The Weeknd", "Charlie Puth", "Sabrina Carpenter", "Billie Eilish", "Dua Lipa", "方大同", "陶喆", "Official胡子男dism", "YELLOW黄宣", "郭顶"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("贝斯律动");
  }
  if (
    ["Bruno Mars", "Silk Sonic", "Mark Ronson", "Eminem", "Kendrick Lamar", "Macklemore", "Imagine Dragons", "LINKIN PARK", "Fall Out Boy", "周杰伦", "王心凌", "Maroon 5", "Justin Timberlake", "Ariana Grande"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("鼓点/律动");
  }
  if (
    ["好好", "后来的我们", "成名在望", "仓颉", "后青春期的诗", "第二人生", "恒星的恒心", "倔强", "宠上天", "纯真", "克卜勒", "Bohemian Rhapsody", "Hotel California", "Hey Jude", "Chandelier", "Lemon", "会呼吸的痛", "可惜不是你", "连名带姓", "突然好想你", "知足", "温柔", "如烟", "转眼", "任意门", "Viva La Vida", "Welcome to the Black Parade", "烟花易冷", "夜曲", "七里香", "晴天", "水星记", "十万嬉皮"].some(
      (k) => title.includes(k)
    )
  ) {
    tags.push("弦乐编排");
  }
  if (
    ["梁静茹", "孙燕姿", "林俊杰", "周深", "Adele", "Sia", "单依纯", "杨宗纬", "林志炫", "Taylor Swift", "Olivia Rodrigo", "Aimer", "陈奕迅", "王菲", "张学友", "田馥甄", "A-Lin", "孙楠", "RAYE"].some(
      (k) => artist.includes(k)
    )
  ) {
    tags.push("人声张力");
  }
  if (
    (version === "Live 现场" && ["Eagles", "五月天", "周杰伦", "陈奕迅"].some((k) => artist.includes(k))) ||
    ["Bohemian Rhapsody", "Hotel California", "Leave The Door Open", "Feeling Good", "HUMBLE.", "Faint", "In the End", "Attention", "bad guy", "BIRDS OF A FEATHER", "爱爱爱", "才二十三", "流沙", "不能说的秘密", "白日", "Space Oddity", "Smells Like Teen Spirit", "Uptown Funk", "Viva La Vida", "十万嬉皮", "水星记", "Pretender", "SPECIALZ", "Peace Piece"].some(
      (k) => title.includes(k)
    )
  ) {
    tags.push("HiFi 试音参考");
  }
  if (!tags.length) {
    tags.push(language === "国语" || language === "粤语" || language === "英语" ? "人声张力" : "乐队合奏");
  }

  const uniqueTags = [...new Set(tags)];
  if (uniqueTags.length > 4 && uniqueTags.includes("HiFi 试音参考")) {
    const rest = uniqueTags.filter((t) => t !== "HiFi 试音参考").slice(0, 3);
    uniqueTags.splice(0, uniqueTags.length, ...rest, "HiFi 试音参考");
  }

  return {
    id: `am-${raw.appleId}`,
    appleId: String(raw.appleId),
    title,
    artist,
    album,
    partition,
    language,
    version,
    playlistStatus: raw.playlistStatus || "All in 在列",
    year: raw.year ?? null,
    genre,
    durationSec: Number(raw.durationSec) || 0,
    tags: uniqueTags.slice(0, 4),
    guitarScore: raw.guitarScore ?? guitarScore,
    previewUrl: String(raw.previewUrl || "").trim(),
    appleUrl: String(raw.appleUrl || "").trim(),
    artwork: String(raw.artwork || "").trim(),
    bgColor: normalizeColor(raw.bgColor, "#241d19"),
    index: Number(raw.index) || null,
    ...(raw.notionId ? { notionId: raw.notionId } : {}),
    textColor1: normalizeColor(raw.textColor1, "#f5efe6"),
  };
}

export function diffPlaylistTracks(existingTracks, scrapedTracks, enrichedById = new Map()) {
  const scrapedByAppleId = new Map(scrapedTracks.map((t) => [String(t.appleId), t]));
  const existingByAppleId = new Map((existingTracks || []).map((t) => [String(t.appleId), t]));

  const addedTracks = [];
  const removedTracks = [];
  const readdedTracks = [];
  let orderChanged = false;

  const updatedTracks = (existingTracks || []).map((track) => {
    const appleId = String(track.appleId || "");
    const live = scrapedByAppleId.get(appleId);
    if (live) {
      const next = { ...track };
      if (next.index !== live.index) {
        next.index = live.index;
        orderChanged = true;
      }
      if (next.playlistStatus === "已移出歌单") {
        next.playlistStatus = "All in 在列";
        readdedTracks.push(next);
      }
      return next;
    }

    if (track.playlistStatus === "All in 在列") {
      const next = { ...track, playlistStatus: "已移出歌单" };
      removedTracks.push(next);
      return next;
    }
    return { ...track };
  });

  for (const scraped of scrapedTracks) {
    if (existingByAppleId.has(scraped.appleId)) continue;
    const itunes = enrichedById.get(scraped.appleId) || {};
    const built = classifyMusicTrack({
      ...scraped,
      year: scraped.year ?? itunes.year ?? null,
      genre: scraped.genre || itunes.genre || "",
      previewUrl: scraped.previewUrl || itunes.previewUrl || "",
      appleUrl: scraped.appleUrl || itunes.appleUrl || "",
      artwork: scraped.artwork || itunes.artwork || "",
      durationSec: scraped.durationSec || itunes.durationSec || 0,
      album: scraped.album || itunes.album || "",
      playlistStatus: "All in 在列",
    });
    updatedTracks.push(built);
    addedTracks.push(built);
  }

  updatedTracks.sort((a, b) => {
    const aIn = a.playlistStatus === "All in 在列" ? 0 : 1;
    const bIn = b.playlistStatus === "All in 在列" ? 0 : 1;
    if (aIn !== bIn) return aIn - bIn;
    return (Number(a.index) || 999999) - (Number(b.index) || 999999);
  });

  return {
    updatedTracks,
    addedTracks,
    removedTracks,
    readdedTracks,
    orderChanged,
  };
}

export function buildMusicNotionProperties(track, { isNew = true } = {}) {
  const richText = (value) => ({
    rich_text: value ? [{ type: "text", text: { content: String(value).slice(0, 2000) } }] : [],
  });
  const props = {
    歌单状态: { select: { name: track.playlistStatus || "All in 在列" } },
  };
  if (track.index != null) {
    props["歌单序号"] = { number: Number(track.index) };
  }
  if (!isNew) return props;

  props["曲目"] = { title: [{ type: "text", text: { content: String(track.title || "未命名曲目").slice(0, 2000) } }] };
  props["艺人"] = richText(track.artist);
  if (track.album) props["专辑"] = richText(track.album);
  props["Apple ID"] = richText(track.appleId);
  if (track.partition) props["曲库分区"] = { select: { name: track.partition } };
  if (track.language) props["语种"] = { select: { name: track.language } };
  props["听歌状态"] = { select: { name: "未表态" } };
  if (track.tags?.length) {
    props["器乐与编排亮点"] = { multi_select: track.tags.slice(0, 4).map((name) => ({ name })) };
  }
  if (track.guitarScore) props["吉他谱联动"] = { select: { name: track.guitarScore } };
  if (track.version) props["歌曲版本"] = { select: { name: track.version } };
  if (track.year) props["发行年份"] = { number: Number(track.year) };
  if (track.genre) props["流派"] = richText(track.genre);
  if (track.durationSec) props["时长（秒）"] = { number: Number(track.durationSec) };
  if (track.previewUrl) props["试听链接"] = { url: track.previewUrl };
  if (track.appleUrl) props["Apple Music 链接"] = { url: track.appleUrl };
  if (track.artwork) props["封面链接"] = { url: track.artwork };
  return props;
}

async function fetchWithTimeout(url, options = {}, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupItunesTracks(appleIds, fetchImpl = fetch) {
  const enriched = new Map();
  const ids = [...new Set(appleIds.map((x) => String(x || "").trim()).filter(Boolean))];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(chunk.join(","))}&country=cn`;
    try {
      const res = await fetchWithTimeout(url, {}, fetchImpl);
      if (!res.ok) continue;
      const json = await res.json();
      for (const item of json.results || []) {
        const id = String(item.trackId || "").trim();
        if (!id) continue;
        const releaseYear = String(item.releaseDate || "").slice(0, 4);
        enriched.set(id, {
          previewUrl: String(item.previewUrl || "").trim(),
          year: /^\d{4}$/.test(releaseYear) ? Number(releaseYear) : null,
          genre: String(item.primaryGenreName || "").trim(),
          album: String(item.collectionName || "").trim(),
          artwork: String(item.artworkUrl100 || "").replace("100x100bb", "300x300bb.webp"),
          durationSec: Math.round((Number(item.trackTimeMillis) || 0) / 1000),
          appleUrl: String(item.trackViewUrl || "").trim(),
        });
      }
    } catch (err) {
      console.warn(`[sync-apple-music] iTunes lookup chunk failed: ${err.message}`);
    }
  }
  return enriched;
}

// The scheduled job must respect the same version identity as interactive edits.
export function playlistPageResolver(pages) {
  const byAppleId = new Map();
  const byTitleArtist = new Map();
  const byPage = new Map();
  const pageKey = id => String(id || "").replaceAll("-", "").toLowerCase();
  const key = (title,artist) => normalizeKey(title) + "::" + normalizeKey(artist);
  function index(map, k, id) {
    map.set(k, map.has(k) ? null : id);
  }
  for (const p of pages) {
    const props = p.properties || {};
    const aid = getText(props["Apple ID"]);
    const title = getText(props["曲目"]);
    const artist = getText(props["艺人"]);
    byPage.set(pageKey(p.id), {aid,id:p.id});
    if (aid) index(byAppleId, aid, p.id);
    if (title && artist) index(byTitleArtist, key(title,artist), p.id);
  }
  return track => {
    const aid = String(track.appleId || "").trim();
    const hint = byPage.get(pageKey(track.notionId));
    if (hint && aid && hint.aid && hint.aid !== aid) throw Error("Apple ID 与页面不符，已跳过");
    const match = aid ? byAppleId.get(aid) : byTitleArtist.get(key(track.title,track.artist));
    if (hint && match && hint.id !== match) throw Error("歌曲标识冲突，已跳过");
    if (hint) return hint.id;
    if (match === null) throw Error("同一标识对应多个页面，已跳过");
    return match;
  };
}

function normalizeSongTitleKey(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/\([^)]*(live|life live|remix|version|ver\.|acoustic|feat\.|reimagined|版|版本|插曲|片尾|片头|主题曲|片名曲)[^)]*\)/gi, "")
    .replace(/（[^）]*(live|life live|版|版本|现场|重录|插曲|片尾|片头|主题曲|片名曲)[^）]*）/gi, "")
    .replace(/\[[^\]]*(live|life live|版|版本|reimagined|acoustic|demo|remaster)[^\]]*\]/gi, "")
    .replace(/\s*[-–—]\s*(live|acoustic|reimagined).*$/i, "")
    .replace(/[\s·•.,'"!?！？\-—–()（）\[\]【】]/g, "");
}

export function recomputeMusicMeta(data, syncedAt) {
  const tracks = data.tracks || [];
  const activeTracks = tracks.filter((t) => t.playlistStatus !== "已移出歌单");
  const activeAppleIds = new Set(activeTracks.map((t) => String(t.appleId || "")));
  const discovery = (data.discoveryPool || []).filter((d) => !activeAppleIds.has(String(d.appleId || "")));
  const combined = [...activeTracks, ...discovery];
  const uniqueGuitar = new Set(
    combined
      .filter((t) => t.guitarScore)
      .map((t) => `${normalizeSongTitleKey(t.title)}::${String(t.artist || "").toLowerCase()}`)
  );
  const uniqueHifi = new Set(combined.filter((t) => (t.tags || []).includes("HiFi 试音参考")).map((t) => t.id));
  const uniqueLive = new Set(
    combined.filter((t) => t.version === "Live 现场" || (t.tags || []).includes("现场 Live")).map((t) => t.id)
  );
  return {
    ...data.meta,
    playlistCount: tracks.filter((t) => t.playlistStatus === "All in 在列").length,
    discoveryCount: discovery.length,
    guitarLinkedCount: uniqueGuitar.size,
    hifiCount: uniqueHifi.size,
    liveCount: uniqueLive.size,
    syncedAt,
  };
}

const MUSIC_SYNC_META_COLLECTION = "private_catalog_meta";
const MUSIC_SYNC_META_DOC = "apple-music";
const MUSIC_SYNC_PENDING_DOC = "apple-music-pending";
const MUSIC_SYNC_LOCK_DOC = "apple-music-lock";
const MUSIC_SYNC_LOCK_TTL_MS = 180_000;

const inProcessDbQueues = new WeakMap();

function sanitizeSyncError(err) {
  const raw = String(err?.message || err || "Sync failed")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/https?:\/\/\S+/gi, "[url]")
    .trim();
  return raw.slice(0, 160) || "Sync failed";
}

function serializeByDb(db, fn) {
  if (!db || typeof db !== "object") return fn();
  const prev = inProcessDbQueues.get(db) || Promise.resolve();
  let releaseCurrent;
  const current = new Promise((resolve) => {
    releaseCurrent = resolve;
  });
  const chained = prev.then(() => current);
  inProcessDbQueues.set(db, chained);

  return prev.then(async () => {
    try {
      return await fn();
    } finally {
      releaseCurrent();
      if (inProcessDbQueues.get(db) === chained) {
        inProcessDbQueues.delete(db);
      }
    }
  });
}

async function acquireFirestoreLease(db) {
  if (typeof db?.runTransaction !== "function") {
    return null;
  }
  const ref = db.collection(MUSIC_SYNC_META_COLLECTION).doc(MUSIC_SYNC_LOCK_DOC);
  const lockId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const nowMs = Date.now();
  const expiresAtMs = nowMs + MUSIC_SYNC_LOCK_TTL_MS;

  const acquired = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap?.exists ? snap.data() : null;
    if (data && typeof data.expiresAtMs === "number" && data.expiresAtMs > nowMs) {
      return false;
    }
    tx.set(ref, {
      lockId,
      acquiredAt: new Date(nowMs).toISOString(),
      expiresAtMs,
    });
    return true;
  });

  if (!acquired) {
    const err = new Error("歌单同步正在进行中，请稍候片刻再试");
    err.status = 409;
    err.code = "SYNC_IN_PROGRESS";
    throw err;
  }

  return async function releaseLease() {
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap?.exists && snap.data()?.lockId === lockId) {
          tx.set(ref, { lockId: "", releasedAt: new Date().toISOString(), expiresAtMs: 0 });
        }
      });
    } catch (err) {
      console.warn("[sync-apple-music] lock release skipped:", sanitizeSyncError(err));
    }
  };
}

export async function getAppleMusicSyncStatus(db) {
  if (!db) return null;
  try {
    const snap = await db.collection(MUSIC_SYNC_META_COLLECTION).doc(MUSIC_SYNC_META_DOC).get();
    if (!snap?.exists) return null;
    const d = snap.data();
    return d && typeof d === "object" ? d : null;
  } catch {
    return null;
  }
}

export async function getAppleMusicPendingOps(db) {
  if (!db) return [];
  try {
    const snap = await db.collection(MUSIC_SYNC_META_COLLECTION).doc(MUSIC_SYNC_PENDING_DOC).get();
    if (!snap?.exists) return [];
    const data = snap.data();
    return Array.isArray(data?.ops) ? data.ops.filter((op) => op && op.appleId) : [];
  } catch {
    return [];
  }
}

async function saveAppleMusicPendingOps(db, ops, updatedAt) {
  if (!db) return;
  const ref = db.collection(MUSIC_SYNC_META_COLLECTION).doc(MUSIC_SYNC_PENDING_DOC);
  await ref.set({
    version: 1,
    updatedAt,
    count: ops.length,
    ops,
  });
}

async function saveAppleMusicSyncStatus(db, patch) {
  if (!db) return;
  try {
    const ref = db.collection(MUSIC_SYNC_META_COLLECTION).doc(MUSIC_SYNC_META_DOC);
    let prev = {};
    try {
      const snap = await ref.get();
      if (snap?.exists && snap.data()) prev = snap.data();
    } catch {
      prev = {};
    }
    await ref.set({ ...prev, ...patch });
  } catch (err) {
    console.warn("[sync-apple-music] status metadata write skipped:", sanitizeSyncError(err));
  }
}

function compactTrackSnapshot(track) {
  return {
    id: track.id,
    appleId: String(track.appleId || ""),
    title: String(track.title || ""),
    artist: String(track.artist || ""),
    album: String(track.album || ""),
    partition: String(track.partition || ""),
    language: String(track.language || ""),
    version: String(track.version || ""),
    playlistStatus: String(track.playlistStatus || "All in 在列"),
    year: track.year ?? null,
    genre: String(track.genre || ""),
    durationSec: Number(track.durationSec) || 0,
    tags: Array.isArray(track.tags) ? track.tags.slice(0, 4) : [],
    guitarScore: String(track.guitarScore || ""),
    previewUrl: String(track.previewUrl || ""),
    appleUrl: String(track.appleUrl || ""),
    artwork: String(track.artwork || ""),
    bgColor: String(track.bgColor || "#241d19"),
    textColor1: String(track.textColor1 || "#f5efe6"),
    index: track.index != null ? Number(track.index) : null,
    ...(track.notionId ? { notionId: String(track.notionId) } : {}),
  };
}

function mergePendingNotionOps(existingOps, { addedTracks, readdedTracks, removedTracks }, updatedByAppleId, nowIso) {
  const byAppleId = new Map();
  for (const op of existingOps || []) {
    const aid = String(op?.appleId || "").trim();
    if (!aid) continue;
    const latest = updatedByAppleId.get(aid);
    byAppleId.set(aid, {
      ...op,
      appleId: aid,
      index: latest?.index ?? op.index ?? null,
      track: latest ? compactTrackSnapshot(latest) : op.track,
    });
  }

  for (const track of addedTracks || []) {
    const aid = String(track.appleId || "").trim();
    if (!aid) continue;
    const prev = byAppleId.get(aid);
    byAppleId.set(aid, {
      appleId: aid,
      action: "add",
      targetStatus: "All in 在列",
      index: track.index ?? null,
      queuedAt: prev?.queuedAt || nowIso,
      attempts: prev?.attempts || 0,
      lastError: prev?.lastError || "",
      lastAttemptAt: prev?.lastAttemptAt || "",
      track: compactTrackSnapshot(track),
    });
  }

  for (const track of readdedTracks || []) {
    const aid = String(track.appleId || "").trim();
    if (!aid) continue;
    const prev = byAppleId.get(aid);
    byAppleId.set(aid, {
      appleId: aid,
      action: prev?.action === "add" ? "add" : "readd",
      targetStatus: "All in 在列",
      index: track.index ?? null,
      queuedAt: prev?.queuedAt || nowIso,
      attempts: prev?.attempts || 0,
      lastError: prev?.lastError || "",
      lastAttemptAt: prev?.lastAttemptAt || "",
      track: compactTrackSnapshot(track),
    });
  }

  for (const track of removedTracks || []) {
    const aid = String(track.appleId || "").trim();
    if (!aid) continue;
    const prev = byAppleId.get(aid);
    byAppleId.set(aid, {
      appleId: aid,
      action: "remove",
      targetStatus: "已移出歌单",
      index: track.index ?? null,
      queuedAt: prev?.queuedAt || nowIso,
      attempts: prev?.attempts || 0,
      lastError: prev?.lastError || "",
      lastAttemptAt: prev?.lastAttemptAt || "",
      track: compactTrackSnapshot(track),
    });
  }

  return [...byAppleId.values()];
}

function pageMatchesPlaylistProps(page, track) {
  if (!page?.properties) return false;
  const status = page.properties["歌单状态"]?.select?.name || "";
  const index = page.properties["歌单序号"]?.number ?? null;
  const wantStatus = track.playlistStatus || "All in 在列";
  const wantIndex = track.index != null ? Number(track.index) : null;
  return status === wantStatus && (wantIndex === null || index === wantIndex);
}

async function runSyncPrivateAppleMusic({
  db,
  playlistUrl = (process.env.APPLE_MUSIC_PLAYLIST_URL || "").trim(),
  musicDb,
  queryCollection,
  patchNotionPage,
  createNotionPage,
  fetchImpl = fetch,
}) {
  if (!playlistUrl) {
    const err = new Error("APPLE_MUSIC_PLAYLIST_URL is not configured on server");
    err.status = 503;
    throw err;
  }

  const releaseLease = await acquireFirestoreLease(db);
  const checkedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  try {
    const [existing, prevPendingOps, prevStatus] = await Promise.all([
      loadPrivateCatalog(db, "music", { forceFresh: true }),
      getAppleMusicPendingOps(db),
      getAppleMusicSyncStatus(db),
    ]);

    const scraped = await fetchAppleMusicPlaylistTracks(playlistUrl, fetchImpl);
    const existingIds = new Set((existing.tracks || []).map((t) => String(t.appleId)));
    const needItunesIds = scraped
      .filter((s) => !existingIds.has(s.appleId) && (!s.previewUrl || !s.year || !s.genre))
      .map((s) => s.appleId);
    const enrichedById = needItunesIds.length ? await lookupItunesTracks(needItunesIds, fetchImpl) : new Map();
    const diff = diffPlaylistTracks(existing.tracks, scraped, enrichedById);
    const { updatedTracks, addedTracks, removedTracks, readdedTracks, orderChanged } = diff;

    const updatedByAppleId = new Map(updatedTracks.map((t) => [String(t.appleId), t]));
    const pendingBefore = mergePendingNotionOps(prevPendingOps, diff, updatedByAppleId, checkedAt);

    const hasCatalogDiff = Boolean(
      addedTracks.length || removedTracks.length || readdedTracks.length || orderChanged
    );
    const hasPendingNotion = pendingBefore.length > 0;
    const needsCatalogIndexRepair = Boolean(prevStatus?.catalogIndexError);

    if (!hasCatalogDiff && !hasPendingNotion && !needsCatalogIndexRepair) {
      const completeAt = prevStatus?.lastNotionCompleteAt || existing.meta?.syncedAt || checkedAt;
      await saveAppleMusicSyncStatus(db, {
        status: "ok",
        changed: false,
        lastAttemptAt: checkedAt,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        lastCatalogSyncAt: prevStatus?.lastCatalogSyncAt || existing.meta?.syncedAt || checkedAt,
        lastNotionCompleteAt: completeAt,
        count: scraped.length,
        added: 0,
        removed: 0,
        readded: 0,
        pendingCount: 0,
        notionAccessible: true,
        catalogIndexError: false,
        error: "",
      });
      return {
        ok: true,
        partial: false,
        status: "ok",
        changed: false,
        recovered: 0,
        count: scraped.length,
        total: updatedTracks.length,
        added: 0,
        removed: 0,
        readded: 0,
        pendingCount: 0,
        catalogIndexError: false,
        checkedAt,
        syncedAt: existing.meta?.syncedAt || checkedAt,
        notion: { accessible: true, created: 0, updated: 0, failed: 0, pending: 0 },
      };
    }

    // Persist pending Notion queue BEFORE writing the updated catalog so a crash
    // or Notion outage can never leave a diff unrecorded for future retries.
    if (hasPendingNotion) {
      await saveAppleMusicPendingOps(db, pendingBefore, checkedAt);
    }

    let notionSummary = { accessible: true, created: 0, updated: 0, failed: 0, pending: 0 };
    let remainingPending = [];
    let notionErrorSummary = "";
    let notionIdLinked = false;
    let recoveredCount = 0;
    const prevPendingIds = new Set(prevPendingOps.map((op) => String(op.appleId)));

    if (hasPendingNotion) {
      let pages = null;
      try {
        pages = await queryCollection(musicDb);
      } catch (err) {
        const msg = sanitizeSyncError(err);
        console.warn("[sync-apple-music] Notion query failed (pending=%d): %s", pendingBefore.length, msg);
        remainingPending = pendingBefore.map((op) => ({
          ...op,
          attempts: (op.attempts || 0) + 1,
          lastAttemptAt: checkedAt,
          lastError: msg,
        }));
        notionSummary = {
          accessible: false,
          created: 0,
          updated: 0,
          failed: remainingPending.length,
          pending: remainingPending.length,
        };
        notionErrorSummary = `Notion 查询失败（${remainingPending.length} 首待同步）：${msg}`;
      }

      if (pages !== null) {
        const findPage = playlistPageResolver(pages);
        const pageById = new Map(pages.map((p) => [p.id, p]));
        let created = 0;
        let updated = 0;
        let failed = 0;
        let firstErr = "";

        for (const op of pendingBefore) {
          const track = updatedByAppleId.get(op.appleId) || op.track;
          const targetTrack = {
            ...track,
            playlistStatus: op.targetStatus || track.playlistStatus || "All in 在列",
            index: op.index ?? track.index ?? null,
          };
          try {
            const existingPageId = findPage(targetTrack);
            if (op.action === "add") {
              if (existingPageId) {
                const existingPage = pageById.get(existingPageId);
                if (!pageMatchesPlaylistProps(existingPage, targetTrack)) {
                  await patchNotionPage(existingPageId, buildMusicNotionProperties(targetTrack, { isNew: false }));
                  updated++;
                }
                if (track && track.notionId !== existingPageId) {
                  track.notionId = existingPageId;
                  notionIdLinked = true;
                }
              } else {
                const createdPage = await createNotionPage(
                  musicDb,
                  buildMusicNotionProperties(targetTrack, { isNew: true })
                );
                if (!createdPage?.id) {
                  throw new Error("Notion create returned no page id");
                }
                if (track) {
                  track.notionId = createdPage.id;
                  notionIdLinked = true;
                }
                created++;
              }
            } else if (op.action === "readd") {
              if (existingPageId) {
                const existingPage = pageById.get(existingPageId);
                if (!pageMatchesPlaylistProps(existingPage, targetTrack)) {
                  await patchNotionPage(existingPageId, buildMusicNotionProperties(targetTrack, { isNew: false }));
                  updated++;
                }
                if (track && track.notionId !== existingPageId) {
                  track.notionId = existingPageId;
                  notionIdLinked = true;
                }
              } else {
                const createdPage = await createNotionPage(
                  musicDb,
                  buildMusicNotionProperties(targetTrack, { isNew: true })
                );
                if (!createdPage?.id) {
                  throw new Error("Notion create returned no page id");
                }
                if (track) {
                  track.notionId = createdPage.id;
                  notionIdLinked = true;
                }
                created++;
              }
            } else if (op.action === "remove") {
              if (existingPageId) {
                const existingPage = pageById.get(existingPageId);
                if (!pageMatchesPlaylistProps(existingPage, targetTrack)) {
                  await patchNotionPage(existingPageId, buildMusicNotionProperties(targetTrack, { isNew: false }));
                  updated++;
                }
                if (track && track.notionId !== existingPageId) {
                  track.notionId = existingPageId;
                  notionIdLinked = true;
                }
              }
            }
            if (prevPendingIds.has(op.appleId)) {
              recoveredCount++;
            }
          } catch (err) {
            const msg = sanitizeSyncError(err);
            if (!firstErr) firstErr = msg;
            failed++;
            remainingPending.push({
              ...op,
              attempts: (op.attempts || 0) + 1,
              lastAttemptAt: checkedAt,
              lastError: msg,
              track: compactTrackSnapshot(targetTrack),
            });
          }
        }

        notionSummary = {
          accessible: true,
          created,
          updated,
          failed,
          pending: remainingPending.length,
        };
        if (failed > 0) {
          console.warn(
            "[sync-apple-music] Notion partial failure: created=%d updated=%d failed=%d",
            created,
            updated,
            failed
          );
          notionErrorSummary = `Notion 同步未完成（${failed} 首待重试）：${firstErr}`;
        }
      }

      await saveAppleMusicPendingOps(db, remainingPending, checkedAt);
    }

    const syncedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
    const shouldSaveCatalog = hasCatalogDiff || notionIdLinked;
    if (shouldSaveCatalog) {
      const nextData = {
        ...existing,
        tracks: updatedTracks,
        meta: recomputeMusicMeta({ ...existing, tracks: updatedTracks }, syncedAt),
      };
      await savePrivateCatalog(db, "music", nextData, syncedAt);
    }

    let catalogIndexError = false;
    let indexErrorMsg = "";
    if (shouldSaveCatalog || needsCatalogIndexRepair) {
      try {
        const idx = await loadPrivateCatalog(db, "catalog-index", { forceFresh: true });
        idx.generatedAt = syncedAt;
        idx.music = updatedTracks.map((t) => ({
          id: t.id,
          appleId: t.appleId || "",
          notionId: t.notionId || "",
          title: t.title || "",
          artist: t.artist || "",
        }));
        await savePrivateCatalog(db, "catalog-index", idx, syncedAt);
      } catch (err) {
        catalogIndexError = true;
        indexErrorMsg = sanitizeSyncError(err);
        console.warn("[sync-apple-music] catalog-index update failed:", indexErrorMsg);
      }
    }

    const pendingCount = remainingPending.length;
    const hasPartialFailure = Boolean(pendingCount > 0 || !notionSummary.accessible || catalogIndexError);
    const status = hasPartialFailure ? "partial" : "ok";
    const combinedError = [
      notionErrorSummary,
      catalogIndexError ? `索引更新失败：${indexErrorMsg}` : "",
    ]
      .filter(Boolean)
      .join("；");

    await saveAppleMusicSyncStatus(db, {
      status,
      changed: hasCatalogDiff,
      lastAttemptAt: syncedAt,
      lastCheckedAt: syncedAt,
      lastCatalogSyncAt: shouldSaveCatalog ? syncedAt : (prevStatus?.lastCatalogSyncAt || existing.meta?.syncedAt || syncedAt),
      lastNotionCompleteAt: hasPartialFailure ? (prevStatus?.lastNotionCompleteAt || "") : syncedAt,
      lastSuccessAt: hasPartialFailure ? (prevStatus?.lastSuccessAt || "") : syncedAt,
      count: scraped.length,
      added: addedTracks.length,
      removed: removedTracks.length,
      readded: readdedTracks.length,
      pendingCount,
      notionAccessible: notionSummary.accessible,
      catalogIndexError,
      error: hasPartialFailure ? combinedError : "",
    });

    return {
      ok: !hasPartialFailure,
      partial: hasPartialFailure,
      status,
      changed: hasCatalogDiff,
      recovered: recoveredCount,
      checkedAt: syncedAt,
      syncedAt,
      count: scraped.length,
      added: addedTracks.length,
      removed: removedTracks.length,
      readded: readdedTracks.length,
      pendingCount,
      total: updatedTracks.length,
      catalogIndexError,
      notion: notionSummary,
      ...(hasPartialFailure ? { error: combinedError } : {}),
    };
  } catch (err) {
    await saveAppleMusicSyncStatus(db, {
      status: "error",
      lastAttemptAt: checkedAt,
      lastCheckedAt: checkedAt,
      error: sanitizeSyncError(err),
    });
    throw err;
  } finally {
    if (releaseLease) await releaseLease();
  }
}

export async function syncPrivateAppleMusic(options) {
  return serializeByDb(options?.db, () => runSyncPrivateAppleMusic(options));
}
