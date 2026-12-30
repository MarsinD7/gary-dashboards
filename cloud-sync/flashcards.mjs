import { recordApprovedCards } from "./flashcard-album.mjs";

// The API accepts catalog entries only. Database rows, property names and
// document paths are resolved server-side, never supplied by the browser.
const paired = keys => keys.split(" ").flatMap(k => [k+"__lego", k+"__mc"]);
export const albums = {
  builds: paired("rocket dino castle steam-train robot fire-truck ufo submarine volcano pirate-ship treehouse cake penguin shark panda minecart helicopter lighthouse snowman whale balloon"),
  monsters: paired("creeper slime dragon enderman skeleton octopus mech spider yeti ghost golem croc bat boss"),
  cars: "f1-red monster-truck police-interceptor thunder-bolt cyber-drift golden-gt dino-buggy space-rover shark-jet phoenix bullet-express night-panther excavator ice-rally jade-dragon".split(" "),
  gems: "diamond-crystal emerald-block ruby-heart gold-crown amethyst-cluster amber-fossil treasure-chest nether-star sea-pearl moon-sapphire phoenix-plume dragon-egg compass ice-hourglass star-wand".split(" "),
};
const characters = new Set("石水门火车春夏秋冬山风云星桥手雨花鸟木");
export const lessons = {
  "snowy-treehouse": {"page": "43954584e153817884faddea46032d96", "words": ["snow", "knock", "door", "fox", "scarf", "sled"]},
  "steam-train": {"page": "43954584e15381a19316e2f1652de909", "words": ["train", "bridge", "ticket", "tunnel", "panda", "box"]},
  "sky-island": {"page": "43954584e153810587cedd5a70b9ef3f", "words": ["cloud", "island", "owl", "nest", "swing", "feather"]},
  "thailand-trip": {"page": "43954584e1538115b036c28d5976a84c", "words": ["mango"]},
  "space-station": {"page": "43a54584e1538114b413f6ce19a5bf16", "words": ["rocket", "star"]},
  "deep-sea": {"page": "43a54584e15381749747f4a6217fcda9", "words": ["shark", "whale", "turtle", "coral", "ship", "pearl"]},
  "dino-fossil": {"page": "43a54584e15381429abdc7cec42cd505", "words": ["dino", "egg", "dig", "fossil", "camp", "fern"]},
  "robot-workshop": {"page": "43a54584e15381ae88a7ceda18388949", "words": ["robot", "gear", "screw", "drone", "switch", "oil"]},
  "time-machine": {"page": "43a54584e1538161bc43cd716e9a4207", "words": ["clock"]},
  "concert-night": {"page": "43a54584e1538148816ac86818296096", "words": ["music", "guitar", "drum", "ball", "band", "toy"]},
  "volcano-lava": {"page": "43c54584e15381e3bc71d29bcea52ea3", "words": ["lava", "bug", "crystal", "stone", "trophy"]},
  "pirate-island": {"page": "43c54584e15381feb9ddfeac3cd91737", "words": ["pirate", "gold"]},
  "arctic-polar": {"page": "43c54584e1538127ac8ff8a7547f0d18", "words": ["penguin"]},
  "treehouse-jungle": {"page": "43c54584e15381bcbfcefa51bcbf602b", "words": ["forest", "rope", "ladder", "monkey", "slide", "basket"]},
  "candy-factory": {"page": "43c54584e15381a7942ecacf264b6f81", "words": ["cake", "candy", "magic"]},
  "market-trip": {"page": "43f54584e15381bcae3ad41b9c90b157", "words": ["apple", "cart"]},
  "kitchen-chef": {"page": "43f54584e1538116b6fff8db214ecf41", "words": ["spoon"]},
  "farm-day": {"page": "43f54584e15381438701e559dd7970ac", "words": ["cow", "duck"]},
  "fire-truck": {"page": "43f54584e15381e9aefcff561921b184", "words": ["fire", "truck"]},
  "rainy-day": {"page": "43f54584e1538103bbbfc4271566207c", "words": ["rain", "boot", "splash"]},
  "bunker-adventure": {"page": "43754584e15381f6b790ccef106e611b", "words": ["stairs", "bed", "tank", "exit", "garden"]},
  "water-lab": {"page": "43454584e153815c8698e4dd70e837e7", "words": ["water", "bubble", "pour", "drop", "mix", "full"]},
  "racing-team": {"page": "43454584e153819495f2ecb3f72e5db4", "words": ["car", "driver", "helmet", "tire", "wheel", "engine"]},
  "secret-mine": {"page": "43454584e15381c4b3b0cbd99620d1bd", "words": ["cave", "map", "coal", "diamond", "compass"]},
  "jobs-az": {"page": "43354584e1538169820bcd7dfbb48867", "words": ["artist", "baker", "chef", "doctor", "teacher"]},
  "space-mission": {"page": "43354584e153816b9eccd54ec8ef1944", "words": ["rover", "crater", "suit", "Earth", "Mars"]},
  "alphabet-friends": {"page": "43354584e153816dae37e5323f566e61", "words": ["cat", "dog", "fish", "book", "sun", "moon"]},
  "treasure-hunt": {"page": "43354584e153817bb5a7f1b33a7a34e5", "words": ["up", "down", "left", "right", "near", "far"]},
  "airplane-zeppelin": {"page": "43354584e15381a7a472e1a005482446", "words": ["frog", "lion", "kite", "dolphin", "airplane"]},
  "building-workshop": {"page": "43354584e15381b9830cf8c18d985922", "words": ["brick", "window", "torch", "chest", "ice"]},
};

export const flashcardDb = {
  databaseId: process.env.NOTION_DB_FLASHCARDS || "43354584-e153-8102-94b3-de0e53c11d81",
  dataSourceId: process.env.NOTION_DS_FLASHCARDS || "43354584-e153-8151-9d58-000bc86de17a",
};

const FLASHCARD_EN_THEME_MATCHERS = [
  { key: "snowy-treehouse", pageId: "43954584e153817884faddea46032d96", pattern: /snowy\s*treehouse|雪山树屋/i },
  { key: "steam-train", pageId: "43954584e15381a19316e2f1652de909", pattern: /steam\s*train|蒸汽火车/i },
  { key: "sky-island", pageId: "43954584e153810587cedd5a70b9ef3f", pattern: /sky\s*island|浮空岛/i },
  { key: "citywalk", pageId: "43954584e15381429b21d69f25266b52", pattern: /citywalk|漫步奇遇/i },
  { key: "thailand-trip", pageId: "43954584e1538115b036c28d5976a84c", pattern: /thailand|热带之旅/i },
  { key: "space-station", pageId: "43a54584e1538114b413f6ce19a5bf16", pattern: /space\s*station|空间站/i },
  { key: "deep-sea", pageId: "43a54584e15381749747f4a6217fcda9", pattern: /submarine|深海潜艇/i },
  { key: "dino-fossil", pageId: "43a54584e15381429abdc7cec42cd505", pattern: /dino\s*fossil|恐龙化石/i },
  { key: "robot-workshop", pageId: "43a54584e15381ae88a7ceda18388949", pattern: /robot\s*gadget|机器人维修/i },
  { key: "time-machine", pageId: "43a54584e1538161bc43cd716e9a4207", pattern: /time\s*machine|时光机/i },
  { key: "concert-night", pageId: "43a54584e1538148816ac86818296096", pattern: /mayday|stadium|演唱会/i },
  { key: "volcano-lava", pageId: "43c54584e15381e3bc71d29bcea52ea3", pattern: /volcano|火山岩浆/i },
  { key: "pirate-island", pageId: "43c54584e15381feb9ddfeac3cd91737", pattern: /pirate|海盗宝藏/i },
  { key: "arctic-polar", pageId: "43c54584e1538127ac8ff8a7547f0d18", pattern: /arctic|极地/i },
  { key: "treehouse-jungle", pageId: "43c54584e15381bcbfcefa51bcbf602b", pattern: /treehouse\s*jungle|森林树屋/i },
  { key: "candy-factory", pageId: "43c54584e15381a7942ecacf264b6f81", pattern: /candy\s*factory|甜品魔法/i },
  { key: "market-trip", pageId: "43f54584e15381bcae3ad41b9c90b157", pattern: /trip\s*to\s*the\s*market|超市小帮手/i },
  { key: "kitchen-chef", pageId: "43f54584e1538116b6fff8db214ecf41", pattern: /kitchen\s*chef|小厨房/i },
  { key: "farm-day", pageId: "43f54584e15381438701e559dd7970ac", pattern: /farm\s*day|小农场/i },
  { key: "fire-truck", pageId: "43f54584e15381e9aefcff561921b184", pattern: /fire\s*truck|消防车/i },
  { key: "rainy-day", pageId: "43f54584e1538103bbbfc4271566207c", pattern: /rainy\s*day|踩水坑/i },
  { key: "bunker-adventure", pageId: "43754584e15381f6b790ccef106e611b", pattern: /bunker\s*adventure|地堡探险/i },
  { key: "water-lab", pageId: "43454584e153815c8698e4dd70e837e7", pattern: /water\s*lab|水的魔法实验室/i },
  { key: "racing-team", pageId: "43454584e153819495f2ecb3f72e5db4", pattern: /racing\s*team|极速赛车队/i },
  { key: "secret-mine", pageId: "43454584e15381c4b3b0cbd99620d1bd", pattern: /secret\s*mine|秘密矿洞探险/i },
  { key: "jobs-az", pageId: "43354584e1538169820bcd7dfbb48867", pattern: /jobs\s*from\s*a\s*to\s*z|长大做什么/i },
  { key: "space-mission", pageId: "43354584e153816b9eccd54ec8ef1944", pattern: /space\s*mission|太空任务/i },
  { key: "alphabet-friends", pageId: "43354584e153816dae37e5323f566e61", pattern: /alphabet\s*adventures|字母王国与英雄伙伴/i },
  { key: "treasure-hunt", pageId: "43354584e153817bb5a7f1b33a7a34e5", pattern: /treasure\s*hunt|方块寻宝/i },
  { key: "airplane-zeppelin", pageId: "43354584e15381a7a472e1a005482446", pattern: /from\s*airplane\s*to\s*zeppelin|从飞机到飞艇/i },
  { key: "building-workshop", pageId: "43354584e15381b9830cf8c18d985922", pattern: /building\s*workshop|建造工坊/i },
];

function extractPlainText(prop) {
  if (!prop || typeof prop !== "object") return "";
  const arr = Array.isArray(prop.title) ? prop.title : Array.isArray(prop.rich_text) ? prop.rich_text : [];
  return arr.map((t) => t?.plain_text || "").join("").trim();
}

function extractSelectName(prop) {
  if (!prop || typeof prop !== "object") return "";
  return String(prop.select?.name || prop.status?.name || "").trim();
}

function formatShanghaiMinute(isoStr) {
  const date = new Date(isoStr || Date.now());
  if (Number.isNaN(date.getTime())) return String(isoStr || "").slice(0, 16).replace("T", " ");
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const pick = (t) => parts.find((p) => p.type === t)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

export function isNonEmptyFlashcardsProgress(payload) {
  if (!payload || typeof payload !== "object") return false;
  const zh = Array.isArray(payload.learnedZhChars) ? payload.learnedZhChars.length : 0;
  const en = Array.isArray(payload.learnedEnThemes) ? payload.learnedEnThemes.length : 0;
  return zh > 0 || en > 0;
}

export function transformFlashcardsProgress(pages, syncedAt = new Date().toISOString()) {
  const learnedZh = [];
  const masteredZh = [];
  const learnedEn = [];
  const masteredEn = [];
  const seenZhL = new Set();
  const seenZhM = new Set();
  const seenEnL = new Set();
  const seenEnM = new Set();

  for (const page of pages || []) {
    if (!page || page.archived || page.in_trash) continue;
    const props = page.properties || {};
    const moduleName = extractSelectName(props["学习模块"]);
    const isLearned = props["已学习"]?.checkbox === true;
    const isMastered = props["已掌握"]?.checkbox === true;
    if (!isLearned && !isMastered) continue;

    if (moduleName === "中文识字") {
      const coreText = extractPlainText(props["核心字"]);
      const chars = coreText.match(/[\u4e00-\u9fff]/g) || [];
      for (const ch of chars) {
        if ((isLearned || isMastered) && !seenZhL.has(ch)) {
          seenZhL.add(ch);
          learnedZh.push(ch);
        }
        if (isMastered && !seenZhM.has(ch)) {
          seenZhM.add(ch);
          masteredZh.push(ch);
        }
      }
      continue;
    }

    if (moduleName === "英文学习") {
      const cleanId = String(page.id || "").replace(/-/g, "").toLowerCase();
      const titleText = `${extractPlainText(props["材料"])} ${extractPlainText(props["主题"])}`;
      const matched =
        FLASHCARD_EN_THEME_MATCHERS.find((m) => m.pageId === cleanId) ||
        FLASHCARD_EN_THEME_MATCHERS.find((m) => m.pattern.test(titleText));
      if (matched) {
        if ((isLearned || isMastered) && !seenEnL.has(matched.key)) {
          seenEnL.add(matched.key);
          learnedEn.push(matched.key);
        }
        if (isMastered && !seenEnM.has(matched.key)) {
          seenEnM.add(matched.key);
          masteredEn.push(matched.key);
        }
      }
    }
  }

  return {
    payload: {
      version: 2,
      updatedAt: formatShanghaiMinute(syncedAt),
      syncedAt,
      learnedZhChars: learnedZh,
      masteredZhChars: masteredZh,
      learnedEnThemes: learnedEn,
      masteredEnThemes: masteredEn,
    },
    stats: {
      totalPages: Array.isArray(pages) ? pages.length : 0,
      learnedZh: learnedZh.length,
      masteredZh: masteredZh.length,
      learnedEnThemes: learnedEn.length,
    },
  };
}

function requireValid(value) {
  if (!value) throw Object.assign(new Error("Invalid flashcard data"), { status: 400 });
}

export function mergeAlbum(previous, incoming) {
  requireValid(incoming && typeof incoming === "object" && !Array.isArray(incoming));
  const result = {};
  for (const [wing, allowed] of Object.entries(albums)) {
    const cards = incoming[wing] ?? {};
    requireValid(typeof cards === "object" && !Array.isArray(cards));
    const saved = result[wing] = {...previous?.[wing]};
    for (const [id, date] of Object.entries(cards)) {
      requireValid(allowed.includes(id) && typeof date === "string" &&
        (!date || /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)));
      if (!saved[id]) saved[id] = date;
    }
  }
  return result;
}

// This endpoint is also reachable by older installed PWAs. Never accept
// their background uploads, even from a valid parent session.
export async function readAlbum(db, uid, body) {
  requireValid(body?.profile === "kid" && Object.keys(body).length === 1);
  const snap = await db.collection("flashcardAlbums").doc(uid).get();
  return {ok: true, album: mergeAlbum({}, snap.data()?.album ?? {})};
}

// Only called after the server has verified the ID token and owner email.
// auth_time comes from Google/Firebase, not the browser or token refresh time.
export async function approveFlashcards(user, body, services) {
  const {db, query, patch} = services;
  const age = Math.floor(Date.now() / 1000) - user.authTime;
  if (!user.uid || user.provider !== "google.com" || !Number.isSafeInteger(user.authTime) ||
      age < -30 || age > 120) {
    throw Object.assign(new Error("Please reauthenticate to approve"), {status: 403});
  }
  requireValid(body?.profile === "kid" && body.review === 1);
  if (body.kind === "album") {
    requireValid(!body.results && Object.keys(body.album ?? {}).every(wing => Object.hasOwn(albums, wing)));
    const selected = mergeAlbum({}, body.album);
    requireValid(Object.values(selected).some(wing => Object.keys(wing).length));
    return recordApprovedCards(user.uid, selected, services, () => syncAlbum(db, user.uid, selected));
  }
  requireValid(body.kind === "mastery" && !body.album && body.results?.length);
  return syncMastery(body, query, patch);
}

// Merge inside a Firestore transaction so two simultaneous first plays on
// different phones can never drop one another's unlocks. No key deletes.
export async function syncAlbum(db, uid, incoming) {
  const ref = db.collection("flashcardAlbums").doc(uid);
  return db.runTransaction(async tx => {
    const snap = await tx.get(ref);
    const prev = snap.data()?.album;
    const album = mergeAlbum(prev, incoming);
    if (JSON.stringify(prev) !== JSON.stringify(album)) tx.set(ref, {album});
    return {ok: true, album};
  });
}

// Accept only the local v2 five-round results. No answer history, test
// accounts, client-supplied page IDs or other Notion fields are required.
export async function syncMastery(payload, query, patch) {
  const english = new Set(Object.values(lessons).flatMap(l => l.words));
  requireValid(payload?.profile === "kid" && payload.policy === 2 && Array.isArray(payload.results)
    && payload.results.length <= characters.size + english.size);
  const achieved = new Set();
  for (const entry of payload.results) {
    requireValid(entry?.rounds === 5 && (characters.has(entry.value) || english.has(entry.value)));
    achieved.add(entry.value);
  }
  const done = [];
  if (!achieved.size) return {ok:true, done};
  const pages = await query(flashcardDb);
  for (const page of pages) {
    if (!page.id || page.archived || page.in_trash) continue;
    const props = page.properties || {};
    const module = props["学习模块"]?.select?.name || props["学习模块"]?.status?.name;
    const mastered = props["已掌握"]?.checkbox;
    if (typeof mastered !== "boolean" || (!mastered && props["已学习"]?.checkbox !== true)) continue;
    let required;
    if (module === "中文识字") {
      const core = props["核心字"];
      const text = (core?.rich_text || core?.title || []).map(t => t.plain_text).join("");
      required = [...new Set(text.match(/[\u4e00-\u9fff]/g))];
    } else if (module === "英文学习") {
      // A stable exact ID is mandatory for writes, even where the read-only
      // importer can use an approximate title match.
      const id = page.id.replaceAll("-", "").toLowerCase();
      required = Object.values(lessons).find(l => l.page === id)?.words;
    }
    if (!required?.length || !required.every(value => achieved.has(value))) continue;
    if (!mastered) await patch(page.id, {"已掌握":{checkbox:true}});
    done.push(...required);
  }
  return {ok:true, done:[...new Set(done)]};
}
