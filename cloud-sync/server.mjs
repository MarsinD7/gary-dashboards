import {verifyStudioRequest} from "./studio-bridge.mjs";
import { ownerAccess } from "./owner-access.mjs";
import { createJournalStore, loadJournal } from "./journal.mjs";
import {studioRoutes, studioService} from "./studio.mjs";
import { createHash, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import admin from "firebase-admin";
import {
  readAlbum,
  approveFlashcards,
  flashcardDb,
  transformFlashcardsProgress,
  isNonEmptyFlashcardsProgress,
} from "./flashcards.mjs";
import { manageIsland, joinIsland, playIsland, playExpedition } from "./island-save.mjs";
import {
  PRIVATE_CATALOG_BOARDS,
  getBookCover,
  getCatalogIndex,
  isValidCoverName,
  isValidPrivateCatalogBoard,
  loadPrivateCatalog,
} from "./private-catalog.mjs";
import { getAppleMusicSyncStatus, syncPrivateAppleMusic } from "./apple-music-sync.mjs";
import {
  DASHBOARD_TO_DB,
  NOTION_DATABASES,
  VALID_DASHBOARDS,
  buildNotionCreateProperties,
  buildNotionPatch,
  resolveTrack,
  detectFieldConflicts,
  extractLiveRecordByPageId,
  getUpdated,
  isPythonTopic,
  normalizeKey,
  normalizeUuid,
  transformDashboard,
} from "./notion-codec.mjs";
import {
  getTrainingStateWithSnapshots,
  rollbackTrainingSnapshot,
  saveTrainingStateWithLock,
} from "./training-store.mjs";
import {
  NOTION_TRAINING_LOG_DB,
  syncTrainingLogToNotion,
} from "./training-notion.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || "bright-insight-0skhn").trim();
const ALLOWED_EMAIL = (process.env.ALLOWED_EMAIL || "").trim().toLowerCase();
const ownerPolicy = ownerAccess(ALLOWED_EMAIL, process.env.BACKUP_OWNER_HASHES);
const legacyJournal = await loadJournal();
const ALBUM_SOURCE = (process.env.NOTION_DS_FLASHCARD_ALBUM || "").trim();
const IN_CLOUD_RUN = Boolean(process.env.K_SERVICE);
const DEFAULT_ALLOWED_ORIGINS = IN_CLOUD_RUN
  ? "https://marsind7.github.io"
  : "https://marsind7.github.io,http://localhost:8080,http://localhost:4173,http://localhost:3000,http://localhost:5173";
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGINS)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);
const ALLOW_LOCALHOST_ANY_PORT =
  process.env.ALLOW_LOCALHOST_ANY_PORT === "true" ||
  (!IN_CLOUD_RUN && process.env.ALLOW_LOCALHOST_ANY_PORT !== "false");

const NOTION_API_BASE = "https://api.notion.com/v1";
const NOTION_VERSION_NEW = "2025-09-03";
const NOTION_VERSION_LEGACY = "2022-06-28";
const FETCH_TIMEOUT_MS = 20000;
const MAX_RETRIES = 3;
const CACHE_TTL_MS = 45_000;
const MAX_BODY_BYTES = 512 * 1024;
const BUILD_COMMIT = (process.env.BUILD_COMMIT || "").trim() || "unknown";

// Initialize Firebase Admin (only projectId is required for verifying Firebase Auth ID tokens)
if (!admin.apps.length) {
  admin.initializeApp({ projectId: FIREBASE_PROJECT_ID });
}

const journalStore = createJournalStore({
  legacy: legacyJournal,
  getDb: () => admin.firestore(),
});

const LOCAL_CATALOG_INDEX_PATH = path.join(HERE, "catalog-index.json");
async function loadCatalogIndex({ forceFresh = false } = {}) {
  return getCatalogIndex(admin.firestore(), {
    forceFresh,
    fallbackPath: LOCAL_CATALOG_INDEX_PATH,
  });
}

// Per-DB raw pages cache
const dbCache = new Map(); // dbKey -> { fetchedAt, pages, inFlight }
let flashcardsProgressCache = { fetchedAt: 0, payload: null, inFlight: null };

async function getFlashcardsProgress({ forceFresh = false } = {}) {
  const nowMs = Date.now();
  if (!forceFresh && flashcardsProgressCache.payload && nowMs - flashcardsProgressCache.fetchedAt < CACHE_TTL_MS) {
    return flashcardsProgressCache.payload;
  }
  if (flashcardsProgressCache.inFlight) {
    return flashcardsProgressCache.inFlight;
  }
  const task = queryCollection(flashcardDb)
    .then((pages) => {
      const { payload } = transformFlashcardsProgress(pages, new Date().toISOString());
      if (isNonEmptyFlashcardsProgress(payload)) {
        flashcardsProgressCache = { fetchedAt: Date.now(), payload, inFlight: null };
        return payload;
      }
      flashcardsProgressCache = {
        fetchedAt: flashcardsProgressCache.fetchedAt,
        payload: flashcardsProgressCache.payload,
        inFlight: null,
      };
      const err = new Error("Flashcards learning progress is temporarily empty");
      err.status = 503;
      throw err;
    })
    .catch((err) => {
      flashcardsProgressCache = {
        fetchedAt: flashcardsProgressCache.fetchedAt,
        payload: flashcardsProgressCache.payload,
        inFlight: null,
      };
      throw err;
    });
  flashcardsProgressCache = {
    fetchedAt: flashcardsProgressCache.fetchedAt,
    payload: flashcardsProgressCache.payload,
    inFlight: task,
  };
  return task;
}

async function getFlashcardsProgressSafe() {
  try {
    const payload = await getFlashcardsProgress({ forceFresh: false });
    return isNonEmptyFlashcardsProgress(payload) ? payload : null;
  } catch {
    return isNonEmptyFlashcardsProgress(flashcardsProgressCache.payload)
      ? flashcardsProgressCache.payload
      : null;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getNotionToken() {
  const token = (process.env.NOTION_TOKEN || "").trim();
  if (!token) {
    const err = new Error("Server is missing NOTION_TOKEN secret");
    err.status = 503;
    throw err;
  }
  return token;
}

async function notionRequest(method, apiPath, version, body = undefined, attempts = MAX_RETRIES) {
  const token = getNotionToken();
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(`${NOTION_API_BASE}${apiPath}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          "Notion-Version": version,
          "Content-Type": "application/json",
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (response.status === 429 || (response.status >= 500 && response.status <= 599)) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, 8000)
          : attempt * 900;
        if (attempt < attempts) {
          await sleep(delayMs);
          continue;
        }
      }

      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { message: text.slice(0, 300) };
      }

      if (!response.ok) {
        const err = new Error(`Notion API ${response.status}: ${data?.message || response.statusText}`);
        err.status = response.status === 401 || response.status === 403 ? 502 : response.status;
        err.notionStatus = response.status;
        err.notionCode = data?.code || "";
        throw err;
      }
      return data;
    } catch (err) {
      lastErr = err;
      if (err?.notionStatus && err.notionStatus >= 400 && err.notionStatus < 500 && err.notionStatus !== 429) {
        throw err;
      }
      if (attempt < attempts) {
        await sleep(attempt * 700);
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function paginateQuery(apiPath, version) {
  const pages = [];
  let cursor = undefined;
  while (true) {
    const payload = { page_size: 100 };
    if (cursor) payload.start_cursor = cursor;
    const data = await notionRequest("POST", apiPath, version, payload);
    for (const page of data.results || []) {
      if (page && page.object === "page" && !page.archived && !page.in_trash) {
        pages.push(page);
      }
    }
    if (!data.has_more || !data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return pages;
}

async function queryCollection(dbConfig) {
  if (dbConfig.dataSourceId) {
    try {
      return await paginateQuery(`/data_sources/${dbConfig.dataSourceId}/query`, NOTION_VERSION_NEW);
    } catch (err) {
      if (err?.notionStatus !== 404 && err?.notionStatus !== 400) throw err;
    }
  }
  if (dbConfig.databaseId) {
    try {
      const db = await notionRequest("GET", `/databases/${dbConfig.databaseId}`, NOTION_VERSION_NEW);
      const discovered = db?.data_sources?.[0]?.id;
      if (discovered && discovered !== dbConfig.dataSourceId) {
        return await paginateQuery(`/data_sources/${discovered}/query`, NOTION_VERSION_NEW);
      }
    } catch (err) {
      if (err?.notionStatus !== 404 && err?.notionStatus !== 400) throw err;
    }
    return await paginateQuery(`/databases/${dbConfig.databaseId}/query`, NOTION_VERSION_LEGACY);
  }
  throw new Error("Missing databaseId and dataSourceId");
}

async function getDbPages(dbKey, { forceFresh = false } = {}) {
  const entry = dbCache.get(dbKey);
  const nowMs = Date.now();
  if (!forceFresh && entry?.pages && nowMs - entry.fetchedAt < CACHE_TTL_MS) {
    return entry.pages;
  }
  if (entry?.inFlight) {
    return entry.inFlight;
  }
  const dbConfig = NOTION_DATABASES[dbKey];
  const promise = queryCollection(dbConfig)
    .then((pages) => {
      dbCache.set(dbKey, { fetchedAt: Date.now(), pages, inFlight: null });
      return pages;
    })
    .catch((err) => {
      if (entry?.pages) {
        dbCache.set(dbKey, { fetchedAt: entry.fetchedAt, pages: entry.pages, inFlight: null });
      } else {
        dbCache.delete(dbKey);
      }
      throw err;
    });
  dbCache.set(dbKey, { fetchedAt: entry?.fetchedAt || 0, pages: entry?.pages || null, inFlight: promise });
  return promise;
}

function invalidateDbCache(dbKey) {
  dbCache.delete(dbKey);
}

async function patchNotionPage(pageId, properties) {
  return notionRequest("PATCH", `/pages/${pageId}`, NOTION_VERSION_NEW, { properties });
}

// An ambiguous create must be checked against the album before retrying.
async function createAlbumCard(source, properties) {
  const result = await notionRequest("POST", "/pages", NOTION_VERSION_NEW, {
    parent: {type: "data_source_id", data_source_id: source.dataSourceId}, properties,
  }, 1);
  if (!result?.id) throw Error("Notion did not confirm album entry");
  await sleep(350);
}

async function createNotionPage(dbConfig, properties) {
  if (dbConfig.dataSourceId) {
    try {
      return await notionRequest("POST", "/pages", NOTION_VERSION_NEW, {
        parent: { type: "data_source_id", data_source_id: dbConfig.dataSourceId },
        properties,
      });
    } catch (err) {
      if (err?.notionStatus !== 400 && err?.notionStatus !== 404) throw err;
    }
  }
  return notionRequest("POST", "/pages", NOTION_VERSION_LEGACY, {
    parent: { database_id: dbConfig.databaseId },
    properties,
  });
}

// ---------- CORS & HTTP Helpers ----------

export function isAllowedOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  if (ALLOW_LOCALHOST_ANY_PORT && /^http:\/\/localhost(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  res.setHeader("Vary", "Origin");
  if (isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Max-Age", "86400");
  }
}

function sendJson(req, res, statusCode, payload) {
  setCorsHeaders(req, res);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const err = new Error("Request body too large");
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    const err = new Error("Invalid JSON body");
    err.status = 400;
    throw err;
  }
}

async function authenticateRequest(req) {
  const header = String(req.headers.authorization || "");
  if (!header.startsWith("Bearer ")) {
    const err = new Error("Missing Bearer token");
    err.status = 401;
    throw err;
  }
  const idToken = header.slice(7).trim();
  if (!idToken) {
    const err = new Error("Empty Bearer token");
    err.status = 401;
    throw err;
  }
  let decoded;
  try {
    decoded = await admin.auth().verifyIdToken(idToken);
  } catch {
    const err = new Error("Invalid or expired Firebase ID token");
    err.status = 401;
    throw err;
  }
  if (!ALLOWED_EMAIL) {
    const err = new Error("Server is missing ALLOWED_EMAIL configuration");
    err.status = 503;
    throw err;
  }
  const email = String(decoded.email || "").toLowerCase();
  if (!ownerPolicy.accepts(decoded)) {
    const err = new Error("Account is not authorized for this dashboard");
    err.status = 403;
    throw err;
  }
  return { uid: decoded.uid, email, authTime: decoded.auth_time, provider: decoded.firebase?.sign_in_provider };
}

const CRON_TOKEN_CACHE_TTL_MS = 5 * 60_000;
let appleMusicCronHashCache = { fetchedAt: 0, tokenSha256: "" };

function sha256Hex(value) {
  return createHash("sha256").update(String(value || ""), "utf8").digest("hex");
}

async function resolveExpectedAppleMusicCronHash(db) {
  const envToken = (process.env.APPLE_MUSIC_CRON_TOKEN || "").trim();
  if (envToken) {
    return sha256Hex(envToken);
  }
  const now = Date.now();
  if (appleMusicCronHashCache.tokenSha256 && now - appleMusicCronHashCache.fetchedAt < CRON_TOKEN_CACHE_TTL_MS) {
    return appleMusicCronHashCache.tokenSha256;
  }
  if (!db) return "";
  try {
    const snap = await db.collection("private_config").doc("apple_music_cron").get();
    const rawHash = snap?.exists ? String(snap.data()?.tokenSha256 || "").trim().toLowerCase() : "";
    if (/^[0-9a-f]{64}$/.test(rawHash)) {
      appleMusicCronHashCache = { fetchedAt: now, tokenSha256: rawHash };
      return rawHash;
    }
  } catch (err) {
    console.warn("[cron-auth] failed to read cron token hash:", err?.message || err);
  }
  return "";
}

async function verifyAppleMusicCronRequest(req, db) {
  const provided = String(req.headers["x-cron-token"] || "").trim();
  if (!provided) {
    const err = new Error("Missing cron token");
    err.status = 401;
    throw err;
  }
  const expectedHex = await resolveExpectedAppleMusicCronHash(db);
  if (!/^[0-9a-f]{64}$/.test(expectedHex)) {
    const err = new Error("Apple Music cron token is not configured");
    err.status = 503;
    throw err;
  }
  const providedBuf = Buffer.from(sha256Hex(provided), "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    const err = new Error("Invalid cron token");
    err.status = 401;
    throw err;
  }
}

// ---------- Page Resolution Helper ----------

function resolveExistingMeta(dashboard, transformed, item) {
  const { pageIndex, pageByTitle } = transformed;
  const id = String(item?.id || "").trim();
  const pageIdHint = String(item?.pageId || "").trim();

  if (dashboard === "python-handbook") {
    if (!isPythonTopic(id)) throw Object.assign(new Error("Invalid Python topic"), {status:400});
    const record = pageIndex.get(id);
    if (pageIdHint && normalizeUuid(record?.pageId) !== normalizeUuid(pageIdHint)) {
      throw Object.assign(new Error("Python 主题编号与页面不匹配"), {status:409});
    }
    return record;
  }
  if (dashboard === "music") return resolveTrack(transformed, item);
  if (id && pageIndex.has(id)) return pageIndex.get(id);
  if (pageIdHint) {
    const normHint = normalizeUuid(pageIdHint);
    for (const meta of pageIndex.values()) {
      if (normalizeUuid(meta.pageId) === normHint) return meta;
    }
    for (const meta of pageByTitle.values()) {
      if (normalizeUuid(meta.pageId) === normHint) return meta;
    }
  }
  if (dashboard === "business-english" && item?.collection && item?.term) {
    const key = `${item.collection}:${normalizeKey(item.term)}`;
    if (pageIndex.has(key)) return pageIndex.get(key);
  }
  if (["books", "cosmic"].includes(dashboard) && id.startsWith("custom-")) return null;
  const candidates = [item?.title, item?.zh, item?.name, item?.en, item?.term].filter(Boolean);
  for (const title of candidates) {
    const found = pageByTitle.get(normalizeKey(title));
    if (found) return found;
  }
  return null;
}

async function applySingleSync(dashboard, body) {
  const dbKey = DASHBOARD_TO_DB[dashboard];
  const dbConfig = NOTION_DATABASES[dbKey];
  const hasBefore = Boolean(body?.before && typeof body.before === "object" && !Array.isArray(body.before) && Object.keys(body.before).length > 0);
  const [pages, catalogIndex] = await Promise.all([
    getDbPages(dbKey, { forceFresh: dashboard === "python-handbook" || (hasBefore && !body?.force) }),
    loadCatalogIndex(),
  ]);
  const transformed = transformDashboard(dashboard, pages, catalogIndex, new Date().toISOString());

  const existing = resolveExistingMeta(dashboard, transformed, body);
  if (existing?.pageId) {
    const patchObj = body.patch || body;
    if (hasBefore && !body?.force) {
      const liveRecord = extractLiveRecordByPageId(dashboard, transformed.payload, existing.pageId);
      const conflicts = detectFieldConflicts(dashboard, patchObj, body.before, liveRecord);
      if (conflicts.length > 0) {
        const err = new Error("同一字段在本地与云端均有修改，请选择保留版本");
        err.status = 409;
        err.extra = {
          ok: false,
          code: "FIELD_CONFLICT",
          pageId: existing.pageId,
          conflicts,
          remoteRecord: liveRecord,
        };
        throw err;
      }
    }
    const properties = buildNotionPatch(dashboard, patchObj, existing);
    if (Object.keys(properties).length === 0) {
      if (body.createIfMissing && body.item && !body.patch) {
        return {
          ok: true,
          created: false,
          deduplicated: true,
          pageId: existing.pageId,
          updated: existing.updatedAt || new Date().toISOString(),
        };
      }
      return { ok: true, skipped: true, pageId: existing.pageId, updated: new Date().toISOString() };
    }
    const updatedPage = await patchNotionPage(existing.pageId, properties);
    invalidateDbCache(dbKey);
    return {
      ok: true,
      created: false,
      pageId: updatedPage.id || existing.pageId,
      updated: getUpdated(updatedPage) || new Date().toISOString(),
    };
  }

  if (dashboard === "python-handbook" && body?.createIfMissing) {
    const properties = buildNotionCreateProperties(dashboard, {
      id:body.id, title:body.item?.title, ...Object.fromEntries(
        Object.entries(body.patch || {}).filter(([k]) => k === "stage" || k === "favorite")
      ),
    });
    // An ambiguous create must be reconciled against a fresh query, not retried blindly.
    try {
      const page = await notionRequest("POST", "/pages", NOTION_VERSION_NEW, {
        parent:{type:"data_source_id", data_source_id:dbConfig.dataSourceId}, properties,
      }, 1);
      if (!page?.id) throw Error("Notion did not confirm topic creation");
      return {ok:true, created:true, pageId:page.id, updated:getUpdated(page)};
    } finally {
      invalidateDbCache(dbKey);
    }
  }

  // Not found in Notion yet: allow create for books, cosmic, steam, series, business-english, music when metadata is provided
  if (["books", "cosmic", "steam", "series", "business-english", "music"].includes(dashboard) && (body.createIfMissing || body.item)) {
    const createInput = { ...(body.item || {}), ...(body.patch || {}), id: body.id || body.item?.id };
    const properties = buildNotionCreateProperties(dashboard, createInput);
    const createdPage = await createNotionPage(dbConfig, properties);
    invalidateDbCache(dbKey);
    return {
      ok: true,
      created: true,
      pageId: createdPage.id,
      updated: getUpdated(createdPage) || new Date().toISOString(),
    };
  }

  const err = new Error(`Matching Notion page not found for ${dashboard}:${body?.id || body?.title || body?.term || "unknown"}`);
  err.status = 404;
  throw err;
}

// ---------- HTTP Router ----------

const studio = studioService(notionRequest, () => admin.firestore());
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "OPTIONS") {
      setCorsHeaders(req, res);
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method === "GET" && pathname === "/health") {
      sendJson(req, res, 200, {
        ok: true,
        service: "gary-dashboards-sync",
        commit: BUILD_COMMIT,
      });
      return;
    }

    if (!pathname.startsWith("/api/")) {
      sendJson(req, res, 404, { error: "Not found" });
      return;
    }

    // BEGIN Studio owner API
    const route = /^\/api\/studio\/([a-z]+)(?:\/file\/([a-f0-9]{32})\/(\d{1,2}))?$/.exec(pathname);
    if (route && studioRoutes.includes(route[1])) {
      const [,room,id,index] = route;
      const signed=!!req.headers['x-studio-signature'];
      if(!signed)await authenticateRequest(req);
      const body=req.method==="PUT"?await readJsonBody(req):undefined;
      if(signed)verifyStudioRequest(req,pathname,body);
      if (id && req.method === "GET") {
        const {buf,mime}=await studio.file(room,id,Number(index));
        setCorsHeaders(req,res);
        res.writeHead(200,{"Content-Type":mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
          "Content-Security-Policy":"default-src 'none'; sandbox","Content-Length":buf.length});
        res.end(buf);return;
      }
      if (!id && req.method === "GET") return sendJson(req,res,200,await studio.read(room));
      if (!id && req.method === "PUT") return sendJson(req,res,200,await studio.save(room,body,"studio-owner"));
    }

    // END Studio owner API
    // A family device has its own credentials, scoped to game saves only.
    if (req.method === "POST" && ["/api/island/join","/api/island/play","/api/island/parent","/api/island/expedition"].includes(pathname)) {
      if (!ALLOWED_EMAIL) return sendJson(req,res,503,{error:"Not configured"});
      if (req.headers.origin && !isAllowedOrigin(req.headers.origin)) return sendJson(req,res,403,{error:"Origin denied"});
      const owner=pathname==="/api/island/parent" ? await authenticateRequest(req) : null;
      const body=await readJsonBody(req);
      const db=admin.firestore();
      // Story requests never fetch lessons, album entries or dashboard data.
      if(pathname==="/api/island/expedition")
        return sendJson(req,res,200,await playExpedition(db,req.headers.authorization,body));
      const result=owner ? await manageIsland(db,owner,body)
        : pathname==="/api/island/join" ? await joinIsland(db,body)
        : await playIsland(db,req.headers.authorization,body);
      const shouldAttachProgress =
        result?.ok === true &&
        (pathname === "/api/island/join" ||
          (pathname === "/api/island/play" && body?.op !== "leave") ||
          (pathname === "/api/island/parent" && ["status", "bind"].includes(body?.op)));
      if (shouldAttachProgress) {
        const notionProgress = await getFlashcardsProgressSafe();
        if (notionProgress) result.notionProgress = notionProgress;
      }
      return sendJson(req,res,200,result);
    }
    if (req.method === "POST" && pathname === "/api/cron/apple-music") {
      await verifyAppleMusicCronRequest(req, admin.firestore());
      const result = await syncPrivateAppleMusic({
        db: admin.firestore(),
        musicDb: NOTION_DATABASES.music,
        queryCollection,
        patchNotionPage,
        createNotionPage,
      });
      if (result.changed || result.recovered > 0) invalidateDbCache("music");
      sendJson(req, res, result.ok ? 200 : 502, result);
      return;
    }
    const user = await authenticateRequest(req);
    // BEGIN authenticated family archive
    if (req.method === "GET" && pathname === "/api/maoku/journal") {
      const data = await journalStore.getData({ forceFresh: url.searchParams.get("fresh") === "1" });
      if (!data) return sendJson(req, res, 503, { ok: false });
      return sendJson(req, res, 200, { ok: true, data });
    }
    const art = /^\/api\/maoku\/art\/(0|[1-9]\d{0,3})$/.exec(pathname);
    if (req.method === "GET" && art) {
      const image = await journalStore.getArt(Number(art[1]));
      if (!image) return sendJson(req, res, 404, { ok: false });
      setCorsHeaders(req,res);
      res.writeHead(200,{"Content-Type":"image/webp","Content-Length":image.length,
        "Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff",
        "Content-Security-Policy":"default-src 'none'; sandbox"});
      return res.end(image);
    }
    // END authenticated family archive
    if (req.method === "GET" && pathname === "/api/flashcards/progress") {
      const forceFresh = url.searchParams.get("fresh") === "1";
      const progress = await getFlashcardsProgress({ forceFresh });
      return sendJson(req, res, 200, { ok: true, ...progress });
    }
    if (req.method === "POST" && pathname === "/api/flashcards/album") {
      const body = await readJsonBody(req);
      return sendJson(req, res, 200, await readAlbum(admin.firestore(), user.uid, body));
    }
    if (req.method === "POST" && pathname === "/api/flashcards/approve") {
      const body = await readJsonBody(req);
      const result = await approveFlashcards(user, body, {
        db: admin.firestore(), query: queryCollection, patch: patchNotionPage,
        create: createAlbumCard, albumSource: ALBUM_SOURCE,
      });
      return sendJson(req, res, 200, result);
    }

    if (req.method === "GET" && pathname === "/api/me") {
      const journalAvailable = await journalStore.hasJournal();
      sendJson(req, res, 200, {
        ok: true,
        email: user.email,
        dashboards: VALID_DASHBOARDS,
        catalogs: PRIVATE_CATALOG_BOARDS,
        studio: studioRoutes,
        studioSync: process.env.STUDIO_VERIFY_KEY ? 2 : 1,
        ownerAccess: ownerPolicy.configured ? 2 : 1,
        journal: journalAvailable,
        trainingSync: true,
        trainingNotionLog: true,
        flashcardReview: ALBUM_SOURCE ? 1 : 0,
        flashcardProgress: 1,
        islandSave: ALLOWED_EMAIL ? 1 : 0,
        appleMusicSync: Boolean((process.env.APPLE_MUSIC_PLAYLIST_URL || "").trim()),
      });
      return;
    }

    // GET /api/catalog/books/cover/:name — owner-only private book cover proxy
    const coverMatch = /^\/api\/catalog\/books\/cover\/([^/]+)$/.exec(pathname);
    if (req.method === "GET" && coverMatch) {
      let filename = "";
      try {
        filename = decodeURIComponent(coverMatch[1]);
      } catch {
        sendJson(req, res, 400, { error: "Invalid cover filename" });
        return;
      }
      if (!isValidCoverName(filename)) {
        sendJson(req, res, 400, { error: "Invalid cover filename" });
        return;
      }
      const { buf, mime } = await getBookCover(admin.firestore(), filename);
      setCorsHeaders(req, res);
      res.writeHead(200, {
        "Content-Type": mime,
        "Content-Length": buf.length,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      });
      res.end(buf);
      return;
    }

    // GET /api/catalog/:dashboard — owner-only private full catalog JSON
    const catalogMatch = /^\/api\/catalog\/([a-z-]+)$/.exec(pathname);
    if (req.method === "GET" && catalogMatch) {
      const board = catalogMatch[1];
      if (!isValidPrivateCatalogBoard(board)) {
        sendJson(req, res, 404, { error: `Unknown catalog: ${board}` });
        return;
      }
      const forceFresh = url.searchParams.get("fresh") === "1";
      const payload = await loadPrivateCatalog(admin.firestore(), board, { forceFresh });
      if (board === "music") {
        const appleMusicSync = await getAppleMusicSyncStatus(admin.firestore());
        if (appleMusicSync) {
          sendJson(req, res, 200, {
            ...payload,
            meta: { ...(payload?.meta || {}), appleMusicSync },
          });
          return;
        }
      }
      sendJson(req, res, 200, payload);
      return;
    }

    // POST /api/sync/apple-music — owner-only Apple Music playlist sync to Notion + private Firestore catalog
    if (req.method === "POST" && pathname === "/api/sync/apple-music") {
      const result = await syncPrivateAppleMusic({
        db: admin.firestore(),
        musicDb: NOTION_DATABASES.music,
        queryCollection,
        patchNotionPage,
        createNotionPage,
      });
      if (result.changed || result.recovered > 0) invalidateDbCache("music");
      sendJson(req, res, 200, result);
      return;
    }

    // GET /api/maoku/key — returns AES-256-GCM vault key exclusively to the verified owner
    if (req.method === "GET" && pathname === "/api/maoku/key") {
      const keyBase64 = (process.env.MAOKU_VAULT_KEY || "").trim();
      if (!keyBase64) {
        sendJson(req, res, 503, { error: "Vault key is not configured on server" });
        return;
      }
      sendJson(req, res, 200, {
        ok: true,
        keyBase64,
        alg: "AES-GCM",
        ivBytes: 12,
      });
      return;
    }

    // GET /api/training/state — owner-only Firestore-backed training log with rev & daily snapshots
    if (req.method === "GET" && pathname === "/api/training/state") {
      const payload = await getTrainingStateWithSnapshots(admin.firestore());
      sendJson(req, res, 200, payload);
      return;
    }

    // PUT /api/training/state — optimistic-locked save (baseRev required) with daily snapshot (max 5 days)
    if (req.method === "PUT" && pathname === "/api/training/state") {
      const body = await readJsonBody(req);
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        sendJson(req, res, 400, { error: "Invalid training state payload" });
        return;
      }
      const result = await saveTrainingStateWithLock(admin.firestore(), body, user.email);
      if (result.invalidBaseRev) {
        sendJson(req, res, 400, {
          ok: false,
          code: result.code || "BASE_REV_REQUIRED",
          error: result.error || "baseRev is required and must be a non-negative integer",
        });
        return;
      }
      if (result.conflict) {
        sendJson(req, res, 409, {
          ok: false,
          code: "VERSION_CONFLICT",
          error: "Cloud training state has a newer version",
          rev: result.rev,
          rollbackEpoch: result.rollbackEpoch,
          state: result.state,
          updatedAt: result.updatedAt,
        });
        return;
      }
      sendJson(req, res, 200, {
        ok: true,
        rev: result.rev,
        rollbackEpoch: result.rollbackEpoch,
        updatedAt: result.updatedAt,
        snapshots: result.snapshots,
      });
      return;
    }

    // POST /api/training/rollback — restore one of the retained cloud snapshots and bump rollbackEpoch
    if (req.method === "POST" && pathname === "/api/training/rollback") {
      const body = await readJsonBody(req);
      const result = await rollbackTrainingSnapshot(admin.firestore(), body?.snapshotId, user.email);
      sendJson(req, res, 200, result);
      return;
    }

    // POST /api/training/notion-log — idempotent upsert of a completed daily workout into Notion Workout Log DB
    if (req.method === "POST" && pathname === "/api/training/notion-log") {
      const body = await readJsonBody(req);
      const logPayload = body?.log && typeof body.log === "object" ? body.log : body;
      const forceCreate = Boolean(body?.forceCreate);
      try {
        const result = await syncTrainingLogToNotion(logPayload, {
          forceCreate,
          notionRequest,
          queryCollection,
          dbConfig: NOTION_TRAINING_LOG_DB,
          versionNew: NOTION_VERSION_NEW,
          versionLegacy: NOTION_VERSION_LEGACY,
        });
        sendJson(req, res, result.mode === "created" ? 201 : 200, result);
      } catch (err) {
        if (err?.notionStatus === 404) {
          const wrapped = new Error(
            "Notion 找不到「力量训练日志｜Workout Log」数据库：请在 Notion 该数据库右上角「⋯ → Connections」中添加当前同步 Integration 后重试。"
          );
          wrapped.status = 502;
          wrapped.extra = { code: "NOTION_DB_ACCESS_MISSING" };
          throw wrapped;
        }
        throw err;
      }
      return;
    }

    // GET /api/state/:dashboard
    const stateMatch = pathname.match(/^\/api\/state\/([a-z-]+)$/);
    if (req.method === "GET" && stateMatch) {
      const dashboard = stateMatch[1];
      if (!Object.hasOwn(DASHBOARD_TO_DB, dashboard)) {
        sendJson(req, res, 404, { error: `Unknown dashboard: ${dashboard}` });
        return;
      }
      const forceFresh = url.searchParams.get("fresh") === "1";
      const dbKey = DASHBOARD_TO_DB[dashboard];
      const [pages, catalogIndex] = await Promise.all([
        getDbPages(dbKey, { forceFresh }),
        loadCatalogIndex({ forceFresh }),
      ]);
      const syncedAt = new Date().toISOString();
      const { payload } = transformDashboard(dashboard, pages, catalogIndex, syncedAt);
      sendJson(req, res, 200, payload);
      return;
    }

    // PATCH /api/sync/:dashboard
    const syncMatch = pathname.match(/^\/api\/sync\/([a-z-]+)$/);
    if (req.method === "PATCH" && syncMatch) {
      const dashboard = syncMatch[1];
      if (!Object.hasOwn(DASHBOARD_TO_DB, dashboard)) {
        sendJson(req, res, 404, { error: `Unknown dashboard: ${dashboard}` });
        return;
      }
      const body = await readJsonBody(req);
      const result = await applySingleSync(dashboard, body);
      sendJson(req, res, 200, result);
      return;
    }

    // POST /api/sync/:dashboard/create
    const createMatch = pathname.match(/^\/api\/sync\/([a-z-]+)\/create$/);
    if (req.method === "POST" && createMatch) {
      const dashboard = createMatch[1];
      if (!["books", "cosmic", "steam", "series", "business-english", "music"].includes(dashboard)) {
        sendJson(req, res, 400, { error: `Create not supported for ${dashboard}` });
        return;
      }
      const body = await readJsonBody(req);
      const result = await applySingleSync(dashboard, { ...body, createIfMissing: true });
      sendJson(req, res, result.created ? 201 : 200, result);
      return;
    }

    // POST /api/sync/:dashboard/batch
    const batchMatch = pathname.match(/^\/api\/sync\/([a-z-]+)\/batch$/);
    if (req.method === "POST" && batchMatch) {
      const dashboard = batchMatch[1];
      if (!Object.hasOwn(DASHBOARD_TO_DB, dashboard)) {
        sendJson(req, res, 404, { error: `Unknown dashboard: ${dashboard}` });
        return;
      }
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
      const results = [];
      for (let i = 0; i < items.length; i++) {
        try {
          const r = await applySingleSync(dashboard, items[i]);
          results.push({ index: i, id: items[i]?.id || "", ...r });
        } catch (err) {
          results.push({ index: i, id: items[i]?.id || "", ok: false, error: err.message });
        }
        if (i < items.length - 1) await sleep(350);
      }
      sendJson(req, res, 200, { ok: true, results });
      return;
    }

    sendJson(req, res, 404, { error: "Not found" });
  } catch (err) {
    const status = Number.isInteger(err?.status) ? err.status : 500;
    if (status >= 500) {
      console.error("[sync-api]", err?.message || err);
    }
    sendJson(req, res, status, {
      ...(err?.extra && typeof err.extra === "object" ? err.extra : {}),
      error: status >= 500 ? (err?.message || "Internal server error") : err.message,
    });
  }
});

if (process.env.NO_LISTEN !== "1") {
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`[gary-dashboards-sync] listening on 0.0.0.0:${PORT} (project=${FIREBASE_PROJECT_ID})`);
  });
}

export { server };
