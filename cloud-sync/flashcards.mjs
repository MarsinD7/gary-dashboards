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
  "snowy-treehouse": {"page": "43954584e153817884faddea46032d96", "words": ["snow", "knock", "door"]},
  "steam-train": {"page": "43954584e15381a19316e2f1652de909", "words": ["train", "bridge"]},
  "sky-island": {"page": "43954584e153810587cedd5a70b9ef3f", "words": ["cloud", "island"]},
  "thailand-trip": {"page": "43954584e1538115b036c28d5976a84c", "words": ["mango"]},
  "space-station": {"page": "43a54584e1538114b413f6ce19a5bf16", "words": ["rocket", "star"]},
  "deep-sea": {"page": "43a54584e15381749747f4a6217fcda9", "words": ["shark"]},
  "dino-fossil": {"page": "43a54584e15381429abdc7cec42cd505", "words": ["dino"]},
  "robot-workshop": {"page": "43a54584e15381ae88a7ceda18388949", "words": ["robot", "gear"]},
  "time-machine": {"page": "43a54584e1538161bc43cd716e9a4207", "words": ["clock"]},
  "concert-night": {"page": "43a54584e1538148816ac86818296096", "words": ["music"]},
  "volcano-lava": {"page": "43c54584e15381e3bc71d29bcea52ea3", "words": ["lava"]},
  "pirate-island": {"page": "43c54584e15381feb9ddfeac3cd91737", "words": ["pirate", "gold"]},
  "arctic-polar": {"page": "43c54584e1538127ac8ff8a7547f0d18", "words": ["penguin"]},
  "treehouse-jungle": {"page": "43c54584e15381bcbfcefa51bcbf602b", "words": ["forest"]},
  "candy-factory": {"page": "43c54584e15381a7942ecacf264b6f81", "words": ["cake", "candy", "magic"]},
  "market-trip": {"page": "43f54584e15381bcae3ad41b9c90b157", "words": ["apple", "cart"]},
  "kitchen-chef": {"page": "43f54584e1538116b6fff8db214ecf41", "words": ["spoon"]},
  "farm-day": {"page": "43f54584e15381438701e559dd7970ac", "words": ["cow", "duck"]},
  "fire-truck": {"page": "43f54584e15381e9aefcff561921b184", "words": ["fire", "truck"]},
  "rainy-day": {"page": "43f54584e1538103bbbfc4271566207c", "words": ["rain", "boot", "splash"]},
};

export const flashcardDb = {
  databaseId: process.env.NOTION_DB_FLASHCARDS || "43354584-e153-8102-94b3-de0e53c11d81",
  dataSourceId: process.env.NOTION_DS_FLASHCARDS || "43354584-e153-8151-9d58-000bc86de17a",
};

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
  requireValid(payload?.profile === "kid" && payload.policy === 2 && Array.isArray(payload.results) && payload.results.length <= 53);
  const english = new Set(Object.values(lessons).flatMap(l => l.words));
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
