(function (global) {
  "use strict";

  const API_BASE = "https://garykoo-sync.cloud.run";
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyA0a4FY9cIqCn3DwLyOB67PrTPu7lQmKw0",
    appId: "1:265908446641:web:e4000c3f8a938fd54e0990",
    authDomain: "bright-insight-0skhn.firebaseapp.com",
    messagingSenderId: "265908446641",
    projectId: "bright-insight-0skhn",
    storageBucket: "bright-insight-0skhn.firebasestorage.app",
  };
  const QUEUE_PREFIX = "gary.notion-sync.queue.v1.";
  const TRAINING_PENDING_KEY = "gary.training-sync.pending.v1";
  const TRAINING_NOTION_QUEUE_KEY = "gary.training-notion-log.queue.v1";
  const LAST_VISITED_KEY = "gary.dashboards.lastVisited.v1";
  const FIREBASE_SDK_VER = "11.1.0";
  const RELOAD_ON_SIGNOUT = new Set([
    "books",
    "steam",
    "cosmic",
    "series",
    "business-english",
    "python-handbook",
    "music",
    "maoku",
  ]);
  const PUBLIC_TRACKABLE_DASHBOARDS = new Set([
    "books",
    "cosmic",
    "series",
    "steam",
    "business-english",
    "python-handbook",
    "music",
    "training",
  ]);

  const state = {
    dashboard: "",
    handlers: null,
    user: null,
    authorized: null, // null = unchecked, true = server verified, false = 403 denied
    serverInfo: null,
    authReady: false,
    auth: null,
    firebaseMod: null,
    syncing: false,
    pulling: false,
    lastSyncedAt: "",
    lastError: "",
    flashMessage: "",
    flashTimer: null,
    flushTimer: null,
    widget: null,
    isEmbedded: false,
    panelOpen: false,
    confirmDiscardKey: "",
    knownRecords: new Map(), // key -> snapshot of last synced record fields (for P1-5 before)
    trainingRev: null,
    trainingSnapshots: [],
    lastAutoPullMs: 0,
  };

  try {
    state.isEmbedded = window.self !== window.top;
  } catch {
    state.isEmbedded = true;
  }

  function escHtml(v) {
    return String(v ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[ch]);
  }

  // Never let the pre-auth UI or a different visitor read personal records.
  const scoped = new Set(["steam","books","music","series","business-english","cosmic","python-handbook"]);
  let activeOwner = "";
  const volatile = new Map();
  function storageKey(key) {
    return activeOwner ? key + ".uid." + activeOwner : key + ".guest";
  }
  function readStored(key) {
    const scopedKey = storageKey(key);
    if (volatile.has(scopedKey)) return volatile.get(scopedKey);
    try {
      const current = localStorage.getItem(scopedKey);
      if (current !== null || !activeOwner || key.startsWith(QUEUE_PREFIX)) return current;
      // Existing installations stored all records under an unscoped key.
      // Claim these only after the server verifies the owner.
      const old = localStorage.getItem(key);
      if (old !== null) {
        if (saveStored(key,old)) localStorage.removeItem(key);
        return old;
      }
    } catch { return null; }
    return null;
  }
  function saveStored(key,value) {
    const scopedKey = storageKey(key);
    try {
      if (value === null) localStorage.removeItem(scopedKey);
      else localStorage.setItem(scopedKey,value);
      volatile.delete(scopedKey);
      if (!volatile.size) document.getElementById?.("gary-storage-warning")?.remove();
      return true;
    } catch {
      volatile.set(scopedKey,value);
      if (document.body && !document.getElementById("gary-storage-warning")) {
        const bar = document.createElement("div");
        bar.id = "gary-storage-warning";
        bar.setAttribute("role","alert");
        bar.style.cssText = "position:fixed;inset:0 0 auto;z-index:2147483647;padding:12px;background:#7b1b17;color:white;text-align:center";
        bar.textContent = "本机存储失败，修改仅在当前页。离开前请先备份。 ";
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "导出未保存记录";
        button.style.cssText = "color:#111;background:white;padding:6px;border-radius:6px";
        button.onclick = () => {
          const link=document.createElement("a");
          link.href=URL.createObjectURL(new Blob([JSON.stringify(Object.fromEntries(volatile),null,2)],{type:"application/json"}));
          link.download="gary-unsaved.json";
          link.click();
          setTimeout(()=>URL.revokeObjectURL(link.href),3000);
        };
        bar.append(button);
        document.body.append(bar);
        const dialog = document.querySelector("dialog[open]");
        if (dialog) {
          dialog.append(bar);
          dialog.addEventListener("close", () => {
            if (bar.isConnected) document.body.append(bar);
          }, {once:true});
        }
      }
      return false;
    }
  }
  function queueKey(dashboard) {
    return QUEUE_PREFIX + dashboard;
  }
  const sameRevision = (a,b) => entryStableKey(a) === entryStableKey(b) &&
    (a.revision || a.queuedAt) === (b.revision || b.queuedAt);

  // Legacy / guest writes stay separate until explicitly reviewed after sign-in.
  function waitingImports() {
    if (!activeOwner || state.authorized !== true || !scoped.has(state.dashboard)) return [];
    const key = queueKey(state.dashboard);
    return [key,key+".guest"].flatMap(source=>{
      try {
        const rows=JSON.parse(volatile.get(source) ?? localStorage.getItem(source) ?? "[]");
        return Array.isArray(rows) ? rows.filter(x=>x && (x.patch||x.item)).map(op=>({source,op})) : [];
      } catch { return []; }
    });
  }
  function importPending() {
    if (state.syncing || state.pulling || !activeOwner) return;
    const list=waitingImports();
    const current=readQueue(state.dashboard);
    const seen=new Set(current.map(entryStableKey));
    const allowed=list.filter(({op})=>{
      if(seen.has(entryStableKey(op))) return false;
      seen.add(entryStableKey(op));
      return true;
    });
    if (!allowed.length) return setFlash("请先处理当前账号队列的同名记录");
    const names=allowed.map(({op})=>entryDisplayTitle(op)+" · "+(
      state.dashboard==="business-english" && op.patch?.mastery
        ? op.patch.mastery : Object.keys(op.patch||op.item).join("、")));
    if(!confirm("将以下本机修改加入当前账号同步队列？未选中的同名项会保留。\n"+names.join("\n")))return;
    if (!writeQueue(state.dashboard,current.concat(allowed.map(({op})=>({...op,force:false,revision:crypto.randomUUID()}))))) return;
    for (const key of new Set(allowed.map(x=>x.source))) {
      try {
        const left=JSON.parse(volatile.get(key) ?? localStorage.getItem(key) ?? "[]").filter(row=>
          !allowed.some(({source,op})=>source===key && sameRevision(row,op)));
        if (left.length) localStorage.setItem(key,JSON.stringify(left));
        else localStorage.removeItem(key);
        volatile.delete(key);
      } catch { state.lastError = "本机队列未清理，请核对后再导入"; }
    }
    notifyQueueChange(state.dashboard);
    renderWidget();
    scheduleFlush();
  }

  function entryStableKey(entry) {
    if (!entry) return "";
    if (entry.queueKey) return entry.queueKey;
    const base = entry.id || entry.pageId || `${entry.collection || ""}:${entry.term || entry.title || entry.zh || entry.name || ""}`;
    return `${entry.mode || "patch"}::${base}`;
  }

  function entryDisplayTitle(entry) {
    return entry?.title || entry?.zh || entry?.name || entry?.term || entry?.en || entry?.id || "未命名条目";
  }

  function formatDisplayVal(val) {
    if (val === undefined || val === null || val === "") return "（空）";
    if (typeof val === "boolean") return val ? "是" : "否";
    const s = String(val);
    return s.length > 48 ? s.slice(0, 48) + "…" : s;
  }

  function readQueue(dashboard) {
    if (!dashboard) return [];
    try {
      const raw = readStored(queueKey(dashboard));
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.map((item) => ({
        status: "pending",
        error: "",
        errorCode: "",
        conflicts: [],
        ...item,
        queueKey: entryStableKey(item),
      }));
    } catch {
      return [];
    }
  }

  function writeQueue(dashboard, list) {
    if (!dashboard) return false;
    return saveStored(queueKey(dashboard), list.length ? JSON.stringify(list) : null);
  }

  function readTrainingPending() {
    try {
      const raw = localStorage.getItem(TRAINING_PENDING_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function writeTrainingPending(snapshot) {
    try {
      if (!snapshot) localStorage.removeItem(TRAINING_PENDING_KEY);
      else localStorage.setItem(TRAINING_PENDING_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }

  function readTrainingNotionQueue() {
    try {
      const raw = localStorage.getItem(TRAINING_NOTION_QUEUE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x === "object" && x.log) : [];
    } catch {
      return [];
    }
  }

  function writeTrainingNotionQueue(list) {
    try {
      if (!list || !list.length) localStorage.removeItem(TRAINING_NOTION_QUEUE_KEY);
      else localStorage.setItem(TRAINING_NOTION_QUEUE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
  }

  function enqueueTrainingNotionLog(log, { forceCreate = false, error = "" } = {}) {
    if (!log || typeof log !== "object") return [];
    const list = readTrainingNotionQueue();
    const key = String(log.id || log.date || Date.now());
    const item = {
      key,
      log,
      forceCreate: Boolean(forceCreate),
      error: String(error || ""),
      queuedAt: new Date().toISOString(),
    };
    const idx = list.findIndex((x) => x.key === key);
    if (idx >= 0) list[idx] = item;
    else list.push(item);
    writeTrainingNotionQueue(list);
    renderWidget();
    return list;
  }

  function recordLastVisited(dashboard) {
    if (!PUBLIC_TRACKABLE_DASHBOARDS.has(dashboard)) return;
    try {
      localStorage.setItem(LAST_VISITED_KEY, JSON.stringify({
        id: dashboard,
        slug: dashboard,
        path: location.pathname,
        title: document.title || dashboard,
        visitedAt: new Date().toISOString(),
      }));
    } catch {
      // ignore
    }
  }

  function indexKnownRecordsFromPayload(payload) {
    if (!payload || typeof payload !== "object") return;
    const put = (key, rec) => {
      if (!key || !rec || typeof rec !== "object") return;
      state.knownRecords.set(String(key), { ...rec });
    };
    if (payload.records && typeof payload.records === "object") {
      for (const [id, rec] of Object.entries(payload.records)) {
        put(id, rec);
        if (rec?.pageId) put(rec.pageId, rec);
      }
    }
    if (Array.isArray(payload.extraBooks)) {
      for (const b of payload.extraBooks) {
        const rec = b?.initialRecord || b;
        if (b?.id) put(b.id, rec);
        if (b?.notionId) put(b.notionId, rec);
      }
    }
    if (Array.isArray(payload.extraTracks)) {
      for (const t of payload.extraTracks) {
        const rec = t?.initialRecord || t;
        if (t?.id) put(t.id, rec);
        if (t?.notionId) put(t.notionId, rec);
      }
    }
    if (Array.isArray(payload.entries)) {
      for (const e of payload.entries) {
        if (e?.pageId) put(e.pageId, e);
        if (e?.collection && e?.term) {
          put(`${e.collection}:${String(e.term).trim().toLowerCase()}`, e);
        }
      }
    }
  }

  function lookupKnownRecord(entry) {
    if (!entry) return null;
    if (entry.id && state.knownRecords.has(String(entry.id))) return state.knownRecords.get(String(entry.id));
    if (entry.pageId && state.knownRecords.has(String(entry.pageId))) return state.knownRecords.get(String(entry.pageId));
    if (entry.collection && entry.term) {
      const ck = `${entry.collection}:${String(entry.term).trim().toLowerCase()}`;
      if (state.knownRecords.has(ck)) return state.knownRecords.get(ck);
    }
    return null;
  }

  function updateKnownRecordAfterSync(op, result) {
    const patch = op?.patch;
    if (!patch || typeof patch !== "object") return;
    const prev = lookupKnownRecord(op) || {};
    const next = { ...prev, ...patch };
    if (result?.pageId) next.pageId = result.pageId;
    if (op.id) state.knownRecords.set(String(op.id), next);
    if (next.pageId) state.knownRecords.set(String(next.pageId), next);
    if (op.collection && op.term) {
      state.knownRecords.set(`${op.collection}:${String(op.term).trim().toLowerCase()}`, next);
    }
  }

  function formatShortTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(d);
  }

  function formatSyncTime(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  }

  function normPageId(v) {
    return String(v || "").replace(/-/g, "").toLowerCase().trim();
  }

  function queueMatchesTarget(op, target) {
    if (!op || !target || typeof target !== "object") return false;
    if (target.id && op.id && String(op.id) === String(target.id)) return true;
    const tPid = normPageId(target.pageId);
    const oPid = normPageId(op.pageId);
    if (tPid && oPid && tPid === oPid) return true;
    if (target.appleId) {
      const opAid = op.appleId || op.item?.appleId || "";
      if (opAid && String(opAid) === String(target.appleId)) return true;
    }
    return false;
  }

  function notifyQueueChange(dashboard) {
    if (typeof state.handlers?.onQueueChange === "function") {
      try {
        state.handlers.onQueueChange(readQueue(dashboard));
      } catch (err) {
        console.warn("[GaryNotionSync] onQueueChange error:", err);
      }
    }
  }

  function notifySyncError(detail) {
    if (typeof state.handlers?.onSyncError === "function") {
      try {
        state.handlers.onSyncError(detail);
      } catch (err) {
        console.warn("[GaryNotionSync] onSyncError error:", err);
      }
    }
  }

  function notifyAuthChange() {
    if (typeof state.handlers?.onAuthChange === "function") {
      try {
        state.handlers.onAuthChange({
          ready: state.authReady,
          signedIn: Boolean(state.user),
          authorized: state.authorized === true,
          denied: state.authorized === false,
          error: state.lastError,
          me: state.serverInfo,
        });
      } catch (err) {
        console.warn("[GaryNotionSync] onAuthChange error:", err);
      }
    }
  }

  function setFlash(msg, ms = 3200) {
    state.flashMessage = msg;
    renderWidget();
    clearTimeout(state.flashTimer);
    if (msg && ms > 0) {
      state.flashTimer = setTimeout(() => {
        state.flashMessage = "";
        renderWidget();
      }, ms);
    }
  }

  function ensureWidget() {
    if (state.handlers?.hideWidget || state.widget || !document.body) return;
    const host = document.createElement("div");
    host.id = "gary-notion-sync-root";
    host.style.cssText =
      "position:fixed;right:14px;bottom:14px;z-index:2147483000;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans SC',sans-serif;";
    if (state.dashboard === "music") {
      const player = document.querySelector(".mini-player");
      if (player && window.ResizeObserver) {
        const adjust = () => { host.style.bottom = Math.ceil(player.getBoundingClientRect().height + 12) + "px"; };
        new ResizeObserver(adjust).observe(player);
        adjust();
      } else host.style.bottom = "calc(92px + env(safe-area-inset-bottom))";
    }
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif; }
        .wrap { display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
        .panel {
          ${scoped.has(state.dashboard) ? "box-sizing:border-box;" : ""}
          width: min(370px, calc(100vw - 24px));
          max-height: min(62vh, 440px);
          overflow-y: auto;
          background: rgba(24, 24, 27, 0.96);
          color: #f4f4f5;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 14px;
          padding: 12px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.42);
          backdrop-filter: blur(12px);
          -webkit-backdrop-filter: blur(12px);
          font-size: 12.5px;
          line-height: 1.45;
        }
        .panel-head {
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
          padding-bottom: 8px; margin-bottom: 8px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        }
        .panel-title { font-weight: 700; font-size: 13px; }
        .q-list { display: flex; flex-direction: column; gap: 8px; }
        .q-item {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          padding: 9px 10px;
          display: flex; flex-direction: column; gap: 6px;
        }
        .q-item.is-conflict { border-color: rgba(251, 191, 36, 0.55); background: rgba(251, 191, 36, 0.08); }
        .q-item.is-failed { border-color: rgba(248, 113, 113, 0.5); background: rgba(248, 113, 113, 0.08); }
        .q-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .q-name { font-weight: 700; color: #fafafa; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .q-badge {
          font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 999px; flex: none;
          background: rgba(255, 255, 255, 0.12); color: #e4e4e7;
        }
        .q-badge.is-conflict { background: rgba(251, 191, 36, 0.22); color: #fde68a; }
        .q-badge.is-failed { background: rgba(248, 113, 113, 0.22); color: #fecaca; }
        .q-reason { color: #d4d4d8; font-size: 12px; }
        .q-conflicts {
          display: flex; flex-direction: column; gap: 4px;
          background: rgba(0, 0, 0, 0.26); border-radius: 7px; padding: 7px 8px;
          font-size: 11.5px;
        }
        .q-diff-row { display: flex; flex-direction: column; gap: 2px; }
        .q-diff-field { color: #fde68a; font-weight: 600; }
        .q-diff-vals { color: #e4e4e7; word-break: break-word; }
        .q-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
        .q-confirm {
          display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
          background: rgba(248, 113, 113, 0.14); border-radius: 8px; padding: 5px 8px;
          font-size: 11.5px; color: #fecaca;
        }
        .pill {
          display: inline-flex; align-items: center; gap: 7px;
          background: rgba(24, 24, 27, 0.90); color: #f4f4f5;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 999px; padding: 7px 11px;
          box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
          backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
          font-size: 12.5px; line-height: 1.2; max-width: calc(100vw - 28px);
        }
        .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: #a1a1aa; }
        .dot.ok { background: #34d399; box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.18); }
        .dot.busy { background: #fbbf24; animation: pulse 1s infinite ease-in-out; }
        .dot.warn { background: #fb923c; }
        .dot.err { background: #f87171; }
        @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
        .label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 240px; }
        button, a.btn {
          appearance: none; border: 0; border-radius: 999px; cursor: pointer;
          font: inherit; font-size: 12px; font-weight: 600; text-decoration: none;
          padding: 4px 9px; line-height: 1.25; transition: opacity .15s, background .15s;
          white-space: nowrap;
        }
        .primary { background: #f4f4f5; color: #18181b; }
        .primary:hover { opacity: .88; }
        .warn-btn { background: #fbbf24; color: #18181b; }
        .warn-btn:hover { opacity: .9; }
        .danger { background: rgba(248, 113, 113, 0.22); color: #fecaca; }
        .danger:hover { background: rgba(248, 113, 113, 0.34); }
        .ghost { background: rgba(255, 255, 255, 0.12); color: #f4f4f5; }
        .ghost:hover { background: rgba(255, 255, 255, 0.2); }
        .icon { padding: 4px 7px; font-weight: 500; }
        button:disabled { opacity: .45; cursor: wait; }
        .hidden { display: none !important; }
        @media (max-width: 600px) {
          .pill { padding: 6px 9px; font-size: 12px; gap: 5px; }
          .label { max-width: 145px; }
          ${scoped.has(state.dashboard) ? ".pill {box-sizing:border-box;flex-wrap:wrap;justify-content:flex-end;border-radius:16px}" : ""}
        }
      </style>
      <div class="wrap">
        <div class="panel hidden" id="queuePanel" role="dialog" aria-label="同步队列与冲突处理">
          <div class="panel-head">
            <span class="panel-title" id="panelTitle">待同步条目</span>
            <button type="button" class="ghost icon" id="btnClosePanel" aria-label="关闭队列面板">✕</button>
          </div>
          <div class="q-list" id="queueList"></div>
        </div>
        <div class="pill" part="pill" role="region" aria-label="私人数据同步">
          <span class="dot" id="dot" aria-hidden="true"></span>
          <span class="label" id="label">同步准备中…</span>
          <button type="button" class="warn-btn hidden" id="btnImport"></button>
          <button type="button" class="ghost hidden" id="btnInspect">详情</button>
          <button type="button" class="primary hidden" id="btnSignIn">Google 登录</button>
          <a class="btn primary hidden" id="linkStandalone" target="_blank" rel="noopener noreferrer">在浏览器打开登录</a>
          <button type="button" class="primary hidden" id="btnRetry">立即同步</button>
          <button type="button" class="ghost icon hidden" id="btnRefresh" title="从 Notion 立即拉取最新数据" aria-label="从 Notion 立即拉取最新数据">↻</button>
          <button type="button" class="ghost icon hidden" id="btnSignOut" title="退出 Google 登录" aria-label="退出 Google 登录">退出</button>
        </div>
      </div>
    `;
    document.body.appendChild(host);

    const el = {
      queuePanel: shadow.getElementById("queuePanel"),
      panelTitle: shadow.getElementById("panelTitle"),
      queueList: shadow.getElementById("queueList"),
      btnClosePanel: shadow.getElementById("btnClosePanel"),
      dot: shadow.getElementById("dot"),
      label: shadow.getElementById("label"),
      btnImport: shadow.getElementById("btnImport"),
      btnInspect: shadow.getElementById("btnInspect"),
      btnSignIn: shadow.getElementById("btnSignIn"),
      linkStandalone: shadow.getElementById("linkStandalone"),
      btnRetry: shadow.getElementById("btnRetry"),
      btnRefresh: shadow.getElementById("btnRefresh"),
      btnSignOut: shadow.getElementById("btnSignOut"),
    };

    el.btnImport.addEventListener("click", importPending);
    el.btnSignIn.addEventListener("click", () => signIn());
    el.btnRetry.addEventListener("click", () => flushQueue({ interactive: true }));
    el.btnRefresh.addEventListener("click", () => pullLive({ fresh: true, showFeedback: true }));
    el.btnSignOut.addEventListener("click", () => signOut());
    el.btnInspect.addEventListener("click", () => {
      state.panelOpen = !state.panelOpen;
      state.confirmDiscardKey = "";
      renderWidget();
    });
    el.btnClosePanel.addEventListener("click", () => {
      state.panelOpen = false;
      state.confirmDiscardKey = "";
      renderWidget();
    });
    el.queueList.addEventListener("click", (e) => {
      const retryBtn = e.target.closest("[data-retry-key]");
      if (retryBtn) {
        retrySingleEntry(retryBtn.dataset.retryKey, { force: false });
        return;
      }
      const localBtn = e.target.closest("[data-resolve-local]");
      if (localBtn) {
        retrySingleEntry(localBtn.dataset.resolveLocal, { force: true });
        return;
      }
      const remoteBtn = e.target.closest("[data-resolve-remote]");
      if (remoteBtn) {
        adoptRemoteEntry(remoteBtn.dataset.resolveRemote);
        return;
      }
      const askDiscardBtn = e.target.closest("[data-ask-discard]");
      if (askDiscardBtn) {
        state.confirmDiscardKey = askDiscardBtn.dataset.askDiscard;
        renderWidget();
        return;
      }
      const cancelDiscardBtn = e.target.closest("[data-cancel-discard]");
      if (cancelDiscardBtn) {
        state.confirmDiscardKey = "";
        renderWidget();
        return;
      }
      const confirmDiscardBtn = e.target.closest("[data-confirm-discard]");
      if (confirmDiscardBtn) {
        discardEntry(confirmDiscardBtn.dataset.confirmDiscard);
      }
    });

    state.widget = el;
    renderWidget();
  }

  function renderQueuePanel(queue) {
    if (!state.widget) return;
    const { queuePanel, panelTitle, queueList } = state.widget;
    const isNotionQueue = state.dashboard && state.dashboard !== "maoku" && state.dashboard !== "training";
    if (!isNotionQueue || !queue.length || !state.panelOpen) {
      queuePanel.classList.add("hidden");
      return;
    }

    const conflictCount = queue.filter((q) => q.status === "conflict").length;
    const failedCount = queue.filter((q) => q.status === "failed").length;
    panelTitle.textContent = conflictCount
      ? `同步冲突 (${conflictCount}) · 共 ${queue.length} 项`
      : failedCount
        ? `同步异常 (${failedCount}) · 共 ${queue.length} 项`
        : `待同步队列 (${queue.length} 项)`;

    queueList.innerHTML = queue.map((op) => {
      const k = entryStableKey(op);
      const isConflict = op.status === "conflict";
      const isFailed = op.status === "failed";
      const badgeText = isConflict ? "双端冲突" : isFailed ? "同步失败" : "待同步";
      const badgeCls = isConflict ? "is-conflict" : isFailed ? "is-failed" : "";
      const itemCls = isConflict ? "is-conflict" : isFailed ? "is-failed" : "";
      const confirmOpen = state.confirmDiscardKey === k;

      const conflictsHtml = isConflict && Array.isArray(op.conflicts) && op.conflicts.length
        ? `<div class="q-conflicts">${op.conflicts.map((c) => `
            <div class="q-diff-row">
              <span class="q-diff-field">${escHtml(c.label || c.field)}</span>
              <span class="q-diff-vals">本地：${escHtml(formatDisplayVal(c.local))} ｜ 云端：${escHtml(formatDisplayVal(c.remote))}</span>
            </div>
          `).join("")}</div>`
        : "";

      const reasonText = op.error || (op.mode === "create" ? "等待在 Notion 新建条目" : "等待写入 Notion");
      const actionsHtml = confirmOpen
        ? `<div class="q-confirm">
            <span>确定放弃此条本地修改？</span>
            <button type="button" class="danger" data-confirm-discard="${escHtml(k)}">确认放弃</button>
            <button type="button" class="ghost" data-cancel-discard="1">取消</button>
          </div>`
        : isConflict
          ? `<div class="q-actions">
              <button type="button" class="warn-btn" data-resolve-local="${escHtml(k)}">保留本地</button>
              <button type="button" class="primary" data-resolve-remote="${escHtml(k)}">采用云端</button>
              <button type="button" class="danger" data-ask-discard="${escHtml(k)}">放弃</button>
            </div>`
          : `<div class="q-actions">
              <button type="button" class="primary" data-retry-key="${escHtml(k)}">重试</button>
              <button type="button" class="danger" data-ask-discard="${escHtml(k)}">放弃这次修改</button>
            </div>`;

      return `<div class="q-item ${itemCls}">
        <div class="q-top">
          <span class="q-name" title="${escHtml(entryDisplayTitle(op))}">${escHtml(entryDisplayTitle(op))}</span>
          <span class="q-badge ${badgeCls}">${badgeText}</span>
        </div>
        <div class="q-reason">${escHtml(reasonText)}</div>
        ${conflictsHtml}
        ${actionsHtml}
      </div>`;
    }).join("");

    queuePanel.classList.remove("hidden");
  }

  function renderWidget() {
    if (!state.widget) return;
    const { dot, label, btnInspect, btnSignIn, linkStandalone, btnRetry, btnRefresh, btnSignOut } = state.widget;
    const isTraining = state.dashboard === "training";
    const isVaultOnly = state.dashboard === "maoku";
    const queue = isTraining || isVaultOnly ? [] : readQueue(state.dashboard);
    const trainingNotionPending = isTraining ? readTrainingNotionQueue().length : 0;
    const pending = isTraining ? ((readTrainingPending() ? 1 : 0) + trainingNotionPending) : queue.length;
    const conflictCount = queue.filter((q) => q.status === "conflict").length;
    const failedCount = queue.filter((q) => q.status === "failed").length;
    const retryableCount = queue.filter((q) => q.status !== "conflict").length;
    const isHttpsOrLocal = location.protocol === "https:" || location.protocol === "http:";

    const imports=waitingImports().length;
    state.widget.btnImport.classList.toggle("hidden", !imports || state.syncing || state.pulling);
    state.widget.btnImport.textContent = "合入本机 (" + imports + ")";
    renderQueuePanel(queue);

    btnInspect.classList.add("hidden");
    btnSignIn.classList.add("hidden");
    linkStandalone.classList.add("hidden");
    btnRetry.classList.add("hidden");
    btnRefresh.classList.add("hidden");
    btnSignOut.classList.add("hidden");
    btnRefresh.title = isTraining ? "从云端立即拉取最新训练记录" : "从 Notion 立即拉取最新数据";
    btnRefresh.setAttribute("aria-label", btnRefresh.title);

    if (!isHttpsOrLocal) {
      dot.className = "dot";
      label.textContent = "离线本地预览（仅存浏览器）";
      return;
    }

    if (state.syncing || state.pulling) {
      dot.className = "dot busy";
      if (isTraining) {
        label.textContent = state.syncing ? "正在上云同步训练…" : "正在拉取云端训练…";
      } else {
        label.textContent = state.syncing ? "正在写入 Notion…" : "正在同步私人记录…";
      }
      return;
    }

    if (!isTraining && !isVaultOnly && pending > 0) {
      btnInspect.textContent = state.panelOpen
        ? "收起"
        : conflictCount
          ? `处理冲突 (${conflictCount})`
          : failedCount
            ? `查看失败 (${failedCount})`
            : `队列 (${pending})`;
      btnInspect.className = conflictCount ? "warn-btn" : failedCount ? "danger" : "ghost";
      btnInspect.classList.remove("hidden");
    }

    if (state.lastError) {
      dot.className = "dot err";
      label.textContent = state.lastError;
      if (state.isEmbedded) {
        linkStandalone.href = location.href;
        linkStandalone.classList.remove("hidden");
      } else if (!state.user) {
        btnSignIn.classList.remove("hidden");
      } else if (state.authorized === false) {
        // Unauthorized account: only allow sign-out
      } else if (isTraining && pending > 0) {
        btnRetry.textContent = "立即上云";
        btnRetry.classList.remove("hidden");
      } else if (!isTraining && retryableCount > 0) {
        btnRetry.textContent = `重试 (${retryableCount})`;
        btnRetry.classList.remove("hidden");
      } else if (!isVaultOnly) {
        btnRefresh.classList.remove("hidden");
      }
      if (state.user) btnSignOut.classList.remove("hidden");
      return;
    }

    if (!state.user) {
      dot.className = pending > 0 ? "dot warn" : "dot";
      if (isTraining) {
        label.textContent = pending > 0 ? "本地训练待上云" : "登录云同步训练记录";
      } else {
        label.textContent = pending > 0
          ? `本机待确认（${pending} 项）`
          : isVaultOnly
            ? "私密手账已锁定"
            : "登录同步个人记录";
      }
      if (state.isEmbedded) {
        linkStandalone.href = location.href;
        linkStandalone.classList.remove("hidden");
      } else {
        btnSignIn.textContent = pending > 0 ? (isTraining ? "登录并上云" : "登录后确认") : "Google 登录";
        btnSignIn.classList.remove("hidden");
      }
      return;
    }

    if (state.authorized === false) {
      dot.className = "dot err";
      label.textContent = "当前账号无访问权限";
      btnSignOut.classList.remove("hidden");
      return;
    }

    if (state.authorized === null) {
      dot.className = "dot busy";
      label.textContent = "正在验证身份…";
      return;
    }

    if (pending > 0 && !isVaultOnly) {
      dot.className = conflictCount || failedCount ? "dot err" : "dot warn";
      if (isTraining) {
        label.textContent = "训练记录待上云";
        btnRetry.textContent = "立即上云";
        btnRetry.classList.remove("hidden");
      } else if (conflictCount) {
        label.textContent = `有 ${conflictCount} 项冲突待确认`;
      } else if (failedCount) {
        label.textContent = `${failedCount} 项同步失败`;
        btnRetry.textContent = "全部重试";
        btnRetry.classList.remove("hidden");
      } else {
        label.textContent = `待写回 Notion（${pending} 项）`;
        btnRetry.textContent = "立即同步";
        btnRetry.classList.remove("hidden");
      }
      btnSignOut.classList.remove("hidden");
      return;
    }

    dot.className = "dot ok";
    if (state.flashMessage) {
      label.textContent = state.flashMessage;
    } else if (isVaultOnly) {
      label.textContent = "私密手账已解锁";
    } else if (isTraining) {
      label.textContent = state.lastSyncedAt
        ? `训练已云同步 · ${formatShortTime(state.lastSyncedAt)}`
        : "训练云同步已连通";
    } else if (state.lastSyncedAt) {
      label.textContent = `私人记录已同步 · ${formatShortTime(state.lastSyncedAt)}`;
    } else {
      label.textContent = "Notion 已双向连通";
    }
    if (!isVaultOnly) btnRefresh.classList.remove("hidden");
    btnSignOut.classList.remove("hidden");
  }

  let liveUser = null;

  async function initFirebase() {
    if (state.auth) return state.auth;
    if (location.protocol !== "https:" && location.protocol !== "http:") {
      state.authReady = true;
      notifyAuthChange();
      return null;
    }
    try {
      const [appMod, authMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}/firebase-auth.js`),
      ]);
      // A child's game must not inherit or persist the dashboard owner's login.
      const game = state.dashboard === "flashcards";
      const app = game
        ? appMod.initializeApp(FIREBASE_CONFIG, "flashcards-parent")
        : appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      const auth = game
        ? authMod.initializeAuth(app, {
            persistence: authMod.inMemoryPersistence,
            popupRedirectResolver: authMod.browserPopupRedirectResolver,
          })
        : authMod.getAuth(app);
      state.auth = auth;
      state.firebaseMod = authMod;
      authMod.onAuthStateChanged(auth, async (user) => {
        if (liveUser && liveUser !== user && RELOAD_ON_SIGNOUT.has(state.dashboard)) {
          liveUser = null;
          location.reload();
          return;
        }
        state.user = user || null;
        state.authorized = null;
        state.serverInfo = null;
        state.authReady = true;
        state.lastError = "";
        renderWidget();
        notifyAuthChange();

        if (!user) return;

        try {
          const owner = user;
          const verified = await apiRequest("GET", "/api/me");
          if (verified?.ok !== true) throw Error("无法确认登录状态");
          if (owner !== state.user) return;
          state.authorized = true;
          state.serverInfo = verified;
          liveUser = owner;
          if (scoped.has(state.dashboard) && activeOwner !== user.uid) {
            activeOwner = user.uid;
            state.handlers?.onScopeChange?.();
          }
          renderWidget();
          notifyAuthChange();

          if (state.dashboard === "access") return;
          if (state.dashboard === "training") {
            await pullLive({ fresh: false, showFeedback: false });
            await flushQueue({ interactive: false });
          } else if (state.dashboard === "music") {
            await pullLive({ fresh: true, showFeedback:false });
            await flushQueue({ interactive:false });
          } else if (state.dashboard !== "maoku" && state.dashboard !== "flashcards" && state.dashboard !== "studio") {
            await flushQueue({ interactive: false });
            await pullLive({ fresh: Boolean(state.handlers?.refreshOnResume), showFeedback: false });
          }
        } catch (err) {
          if (user !== state.user) return;
          if (err?.status === 403) {
            state.authorized = false;
            state.lastError = "当前账号无访问权限";
          } else {
            state.authorized = null;
            state.lastError = "连接同步服务失败，请稍后重试";
          }
          renderWidget();
          notifyAuthChange();
        }
      });
      return auth;
    } catch (err) {
      console.warn("[GaryNotionSync] Firebase init skipped:", err);
      state.authReady = true;
      renderWidget();
      notifyAuthChange();
      return null;
    }
  }

  async function signIn() {
    if (location.hostname === "127.0.0.1") {
      const next = new URL(location.href);
      next.hostname = "localhost";
      location.replace(next.toString());
      return null;
    }
    const auth = await initFirebase();
    if (!auth || !state.firebaseMod) {
      state.lastError = "当前网络无法加载登录组件";
      renderWidget();
      notifyAuthChange();
      return null;
    }
    try {
      state.lastError = "";
      renderWidget();
      const provider = new state.firebaseMod.GoogleAuthProvider();
      const cred = await state.firebaseMod.signInWithPopup(auth, provider);
      state.user = cred.user;
      renderWidget();
      return cred.user;
    } catch (err) {
      const code = err?.code || "";
      if (code === "auth/popup-blocked" || code === "auth/unauthorized-domain") {
        state.lastError = "弹窗被拦截，请在新标签页打开";
      } else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        state.lastError = "";
      } else {
        state.lastError = "登录失败，请重试";
      }
      renderWidget();
      notifyAuthChange();
      return null;
    }
  }

  async function signOut() {
    if (!state.auth || !state.firebaseMod) return;
    try {
      await state.firebaseMod.signOut(state.auth);
      state.user = null;
      state.authorized = null;
      state.lastError = "";
      state.panelOpen = false;
      renderWidget();
      notifyAuthChange();
    } catch {
      // ignore
    }
  }

  async function getIdToken(forceRefresh = false) {
    if (!state.user) return "";
    return state.user.getIdToken(forceRefresh);
  }

  async function apiRequest(method, apiPath, body) {
    let token = await getIdToken(false);
    if (!token) throw Object.assign(new Error("未登录"), { status: 401 });

    const doFetch = (bearer) =>
      fetch(`${API_BASE}${apiPath}`, {
        method,
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        headers: {
          Authorization: `Bearer ${bearer}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });

    let res = await doFetch(token);
    if (res.status === 401) {
      token = await getIdToken(true);
      if (token) res = await doFetch(token);
    }

    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = { error: text.slice(0, 200) };
    }

    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  async function fetchMaokuKey() {
    if (!state.user || state.authorized !== true) {
      throw Object.assign(new Error("请先使用本人 Google 账号登录"), { status: 401 });
    }
    return apiRequest("GET", "/api/maoku/key");
  }

  async function pullLive({ fresh = false, showFeedback = false } = {}) {
    if (!state.dashboard || state.dashboard === "maoku" || !state.user) return null;
    if (scoped.has(state.dashboard) && !activeOwner) return null;
    if (state.authorized === false) return null;
    if (state.pulling || (state.handlers?.refreshOnResume && state.syncing)) return null;

    const isTraining = state.dashboard === "training";
    state.pulling = true;
    state.lastError = "";
    renderWidget();
    try {
      const suffix = fresh ? "?fresh=1" : "";
      const owner = state.user;
      const endpoint = isTraining ? "/api/training/state" : `/api/state/${state.dashboard}${suffix}`;
      const payload = await apiRequest("GET", endpoint);
      if (owner !== state.user) return null;
      state.authorized = true;
      liveUser = owner;
      state.lastSyncedAt = payload.syncedAt || payload.updatedAt || new Date().toISOString();
      if (isTraining) {
        if (typeof payload.rev === "number") state.trainingRev = payload.rev;
        if (Array.isArray(payload.snapshots)) state.trainingSnapshots = payload.snapshots;
        const remoteEpoch = Number(payload.state?.rollbackEpoch ?? payload.rollbackEpoch ?? 0);
        const pending = readTrainingPending();
        if (pending && Number(pending.rollbackEpoch || 0) < remoteEpoch) {
          writeTrainingPending(null);
        }
      } else {
        state.knownRecords.clear();
        indexKnownRecordsFromPayload(payload);
      }
      if (typeof state.handlers?.onLiveState === "function") {
        state.handlers.onLiveState(payload);
        if (scoped.has(state.dashboard)) window.GaryNav?.restore();
      }
      if (showFeedback) setFlash(isTraining ? "已从云端刷新训练记录" : "已从 Notion 刷新");
      notifyAuthChange();
      return payload;
    } catch (err) {
      if (err?.status === 403) {
        state.authorized = false;
        state.lastError = "当前账号无访问权限";
      } else {
        state.lastError = isTraining ? "拉取云端训练失败，本地记录不受影响" : "拉取 Notion 失败，请稍后重试";
      }
      notifyAuthChange();
      return null;
    } finally {
      state.pulling = false;
      renderWidget();
    }
  }

  function buildBeforeSnapshot(entry, existingBefore = {}) {
    const out = { ...(existingBefore || {}) };
    const patch = entry?.patch || {};
    const explicitBefore = entry?.before && typeof entry.before === "object" ? entry.before : null;
    const known = lookupKnownRecord(entry);

    for (const field of Object.keys(patch)) {
      if (field === "changedKey" || field === "updated") continue;
      if (Object.hasOwn(out, field)) continue; // Preserve original before across repeated offline edits
      if (explicitBefore && Object.hasOwn(explicitBefore, field)) {
        out[field] = explicitBefore[field];
      } else if (known && Object.hasOwn(known, field)) {
        out[field] = known[field];
      }
    }
    return out;
  }

  function enqueue(dashboard, entry) {
    const list = readQueue(dashboard);
    entry = { ...entry, revision: crypto.randomUUID() };
    const key = entryStableKey(entry);
    const idx = list.findIndex((x) => entryStableKey(x) === key);
    if (idx >= 0) {
      const prev = list[idx];
      const mergedBefore = buildBeforeSnapshot(entry, prev.before);
      list[idx] = {
        ...prev,
        ...entry,
        queueKey: key,
        patch: prev.patch || entry.patch ? { ...(prev.patch || {}), ...(entry.patch || {}) } : undefined,
        before: mergedBefore,
        item: prev.item || entry.item ? { ...(prev.item || {}), ...(entry.item || {}) } : undefined,
        status: "pending",
        error: "",
        errorCode: "",
        conflicts: [],
        queuedAt: new Date().toISOString(),
      };
      if (prev.patch?.changedKey && entry.patch?.changedKey && prev.patch.changedKey !== entry.patch.changedKey) {
        delete list[idx].patch.changedKey;
      }
    } else {
      const before = entry.mode === "create" ? undefined : buildBeforeSnapshot(entry, {});
      list.push({
        ...entry,
        queueKey: key,
        before,
        status: "pending",
        error: "",
        errorCode: "",
        conflicts: [],
        queuedAt: new Date().toISOString(),
      });
    }
    const stored=writeQueue(dashboard, list);
    renderWidget();
    notifyQueueChange(dashboard);
    return stored;
  }

  // A second edit queued during PATCH now starts from our acknowledged values.
  function afterWrite(row, sent) {
    if (entryStableKey(row) !== entryStableKey(sent)) return row;
    const before = {...row.before};
    for (const [key, value] of Object.entries(sent.patch || {})) {
      if (Object.hasOwn(row.patch || {}, key) && key !== "changedKey") before[key] = value;
    }
    return {...row, before};
  }

  function formatSyncError(err) {
    if (err?.status === 404) return "Notion 中未找到该条目（可能已删除或改名）";
    if (err?.status === 400 || err?.status === 422) {
      const detail = err?.message ? `：${err.message.slice(0, 80)}` : "";
      return `属性不匹配或格式无效${detail}`;
    }
    if (err?.status === 409 && err?.data?.code === "FIELD_CONFLICT") {
      return "同一字段在本地与云端均有修改";
    }
    if (err?.status === 403) return "当前账号无访问权限";
    return err?.message ? `写入失败：${err.message.slice(0, 80)}` : "网络异常，已保留在本地队列";
  }

  async function executeSingleNotionOp(dashboard, op, { force = false } = {}) {
    state.handlers?.beforeWrite?.(op);
    const isCreate = op.mode === "create";
    const endpoint = isCreate
      ? `/api/sync/${dashboard}/create`
      : `/api/sync/${dashboard}`;
    const method = isCreate ? "POST" : "PATCH";
    return apiRequest(method, endpoint, {
      id: op.id,
      pageId: op.pageId,
      title: op.title,
      zh: op.zh,
      name: op.name,
      en: op.en,
      term: op.term,
      collection: op.collection,
      role: op.role,
      appleId: op.appleId,
      artist: op.artist,
      createIfMissing: op.createIfMissing,
      item: op.item,
      patch: op.patch,
      before: !isCreate && !force && op.before && Object.keys(op.before).length ? op.before : undefined,
      force: Boolean(force),
    });
  }

  async function retrySingleEntry(targetKey, { force = false } = {}) {
    const dashboard = state.dashboard;
    if (!dashboard || dashboard === "maoku" || dashboard === "training") return;
    if (!state.user) {
      const u = await signIn();
      if (!u) return;
    }
    if (state.authorized !== true || !activeOwner || state.syncing) return;

    const queue = readQueue(dashboard);
    const target = queue.find((q) => entryStableKey(q) === targetKey);
    if (!target) return;

    state.syncing = true;
    state.lastError = "";
    renderWidget();

    try {
      const result = await executeSingleNotionOp(dashboard, target, { force });
      state.authorized = true;
      if (result?.skipped) {
        const msg = "服务端未检测到有效写入字段，已跳过写入";
        state.lastError = msg;
        const nextQueue = readQueue(dashboard).map((q) =>
          sameRevision(q,target)
            ? { ...q, status: "failed", errorCode: "SKIPPED", error: msg }
            : q
        );
        writeQueue(dashboard, nextQueue);
        notifySyncError({ op: target, result, skipped: true, message: msg });
        notifyQueueChange(dashboard);
        return;
      }
      state.lastSyncedAt = result.updated || new Date().toISOString();
      updateKnownRecordAfterSync(target, result);
      const nextQueue = readQueue(dashboard).filter(q => !sameRevision(q,target)).map(q => afterWrite(q,target));
      writeQueue(dashboard, nextQueue);
      if (nextQueue.some(q=>entryStableKey(q)===targetKey)) scheduleFlush();
      if (!nextQueue.length) state.panelOpen = false;
      if (typeof state.handlers?.onSynced === "function") {
        state.handlers.onSynced({ op: target, result });
      }
      notifyQueueChange(dashboard);
      setFlash(force ? "已按本地版本覆盖写入 Notion" : "已重试写入 Notion");
    } catch (err) {
      const errMsg = formatSyncError(err);
      const nextQueue = readQueue(dashboard).map((q) => {
        if (!sameRevision(q,target)) return q;
        if (err?.status === 409 && err?.data?.code === "FIELD_CONFLICT") {
          return {
            ...q,
            status: "conflict",
            errorCode: "FIELD_CONFLICT",
            error: errMsg,
            conflicts: err.data.conflicts || [],
            remoteRecord: err.data.remoteRecord || null,
          };
        }
        return {
          ...q,
          status: "failed",
          errorCode: String(err?.status || "ERR"),
          error: errMsg,
        };
      });
      writeQueue(dashboard, nextQueue);
      if (err?.status === 403) {
        state.authorized = false;
        state.lastError = "当前账号无访问权限";
      }
      notifySyncError({ op: target, error: err, status: err?.status || 0, message: errMsg });
      notifyQueueChange(dashboard);
    } finally {
      state.syncing = false;
      renderWidget();
    }
  }

  async function adoptRemoteEntry(targetKey) {
    const dashboard=state.dashboard;
    const target=readQueue(dashboard).find(q=>entryStableKey(q)===targetKey);
    if (!target || state.syncing || state.pulling) return;
    const fresh=await pullLive({fresh:true});
    if (!fresh || !readQueue(dashboard).some(q=>sameRevision(q,target))) return;
    if (!lookupKnownRecord(target)) return setFlash("未找到云端记录，已保留本机修改");
    discardEntry(targetKey, "已采用云端版本");
  }

  function discardEntry(targetKey, message="已放弃该条本地修改") {
    const dashboard=state.dashboard;
    if (!dashboard || state.syncing) return;
    const queue=readQueue(dashboard);
    const target=queue.find(q=>entryStableKey(q)===targetKey);
    if (!target) return;
    const left=queue.filter(q=>!sameRevision(q,target));
    if (!writeQueue(dashboard,left)) return;
    state.handlers?.onDiscard?.(target);
    state.confirmDiscardKey="";
    if (!left.length) {
      state.panelOpen=false;
      state.lastError="";
    }
    notifyQueueChange(dashboard);
    setFlash(message);
  }

  async function flushTrainingState({ interactive = false, attempt = 0 } = {}) {
    const snapshot = readTrainingPending();
    if (!snapshot) return;

    if (!state.user) {
      if (!interactive) {
        renderWidget();
        return;
      }
      const u = await signIn();
      if (!u) return;
    }
    if (state.authorized === false) {
      renderWidget();
      return;
    }
    if (state.syncing) return;

    if (state.trainingRev === null) {
      await pullLive({ fresh: false, showFeedback: false });
      const postPull = readTrainingPending();
      if (!postPull) return;
    }

    if (state.trainingRev === null) {
      state.lastError = "未能获取云端版本号，暂缓覆盖";
      renderWidget();
      return;
    }

    const activeSnapshot = readTrainingPending();
    if (!activeSnapshot) return;

    state.syncing = true;
    state.lastError = "";
    renderWidget();

    const sentUpdatedAt = activeSnapshot.updatedAt || "";
    let retryAfterConflict = false;
    try {
      const body = { ...activeSnapshot, baseRev: state.trainingRev };
      const result = await apiRequest("PUT", "/api/training/state", body);
      state.authorized = true;
      if (typeof result.rev === "number") state.trainingRev = result.rev;
      if (Array.isArray(result.snapshots)) state.trainingSnapshots = result.snapshots;
      state.lastSyncedAt = result.updatedAt || new Date().toISOString();
      const latestPending = readTrainingPending();
      if (!latestPending || (latestPending.updatedAt || "") === sentUpdatedAt) {
        writeTrainingPending(null);
      }
      if (typeof state.handlers?.onSynced === "function") {
        state.handlers.onSynced({ result });
      }
      state.lastError = "";
      setFlash(attempt > 0 ? "已合并云端新版并同步" : "训练记录已同步到云端");
    } catch (err) {
      if (err?.status === 409 && err?.data?.code === "VERSION_CONFLICT") {
        if (typeof err.data.rev === "number") state.trainingRev = err.data.rev;
        if (typeof state.handlers?.onConflict === "function") {
          const outcome = state.handlers.onConflict(err.data);
          if (outcome && outcome.acceptRemote) {
            writeTrainingPending(null);
            state.lastError = "";
            setFlash("云端已恢复历史快照，已同步为恢复后的版本");
          } else if (outcome && typeof outcome === "object") {
            writeTrainingPending(outcome);
            if (attempt < 3) {
              retryAfterConflict = true;
            } else {
              state.lastError = "多端同时修改，请点立即上云重试";
            }
          }
        } else {
          state.lastError = "云端有新版本，请先刷新后再同步";
        }
      } else if (err?.status === 403) {
        state.authorized = false;
        state.lastError = "当前账号无访问权限";
      } else {
        state.lastError = "上云同步失败，已保存在本机";
      }
    } finally {
      state.syncing = false;
      renderWidget();
      if (retryAfterConflict) {
        await flushTrainingState({ interactive: false, attempt: attempt + 1 });
        return;
      }
      const stillPending = readTrainingPending();
      if (stillPending && (stillPending.updatedAt || "") !== sentUpdatedAt && state.user && state.authorized === true) {
        scheduleFlush(600);
      }
    }
  }

  async function rollbackTrainingSnapshot(snapshotId) {
    if (!state.user || state.authorized !== true) {
      throw Object.assign(new Error("请先使用本人 Google 账号登录"), { status: 401 });
    }
    state.syncing = true;
    state.lastError = "";
    renderWidget();
    try {
      const result = await apiRequest("POST", "/api/training/rollback", { snapshotId });
      if (typeof result.rev === "number") state.trainingRev = result.rev;
      if (Array.isArray(result.snapshots)) state.trainingSnapshots = result.snapshots;
      state.lastSyncedAt = result.updatedAt || new Date().toISOString();
      writeTrainingPending(null);
      if (typeof state.handlers?.onRollback === "function") {
        state.handlers.onRollback(result);
      }
      setFlash("已恢复云端历史快照");
      return result;
    } finally {
      state.syncing = false;
      renderWidget();
    }
  }

  let trainingNotionFlushing = false;
  async function flushTrainingNotionQueue({ interactive = false } = {}) {
    if (trainingNotionFlushing) return { synced: 0, remaining: readTrainingNotionQueue().length, busy: true };
    const queue = readTrainingNotionQueue();
    if (!queue.length) return { synced: 0, remaining: 0 };

    if (!state.user) {
      if (!interactive) {
        renderWidget();
        return { synced: 0, remaining: queue.length, needsAuth: true };
      }
      const u = await signIn();
      if (!u) return { synced: 0, remaining: queue.length, needsAuth: true };
    }
    if (state.authorized === false || navigator.onLine === false) {
      renderWidget();
      return { synced: 0, remaining: queue.length };
    }

    trainingNotionFlushing = true;
    const remaining = [];
    let synced = 0;
    try {
      for (const entry of queue) {
        try {
          const result = await apiRequest("POST", "/api/training/notion-log", {
            log: entry.log,
            forceCreate: Boolean(entry.forceCreate),
          });
          state.authorized = true;
          synced += 1;
          state.lastSyncedAt = result.syncedAt || new Date().toISOString();
          if (typeof state.handlers?.onTrainingNotionSynced === "function") {
            state.handlers.onTrainingNotionSynced({ log: entry.log, result });
          }
        } catch (err) {
          const errMsg = formatSyncError(err);
          if (err?.status === 403) {
            state.authorized = false;
            state.lastError = "当前账号无访问权限";
          } else {
            state.lastError = errMsg;
          }
          remaining.push({ ...entry, error: errMsg });
        }
      }
      writeTrainingNotionQueue(remaining);
      if (synced > 0 && !remaining.length) {
        state.lastError = "";
        setFlash(synced === 1 ? "训练总结已补传到 Notion" : `已补传 ${synced} 条训练总结到 Notion`);
      }
      renderWidget();
      return { synced, remaining: remaining.length };
    } finally {
      trainingNotionFlushing = false;
    }
  }

  async function submitTrainingNotionLog(log, { forceCreate = false } = {}) {
    if (!log || typeof log !== "object") {
      throw new Error("缺少可同步的训练记录");
    }
    const isHttpsOrLocal = location.protocol === "https:" || location.protocol === "http:";
    if (!isHttpsOrLocal || navigator.onLine === false || !state.user || state.authorized !== true) {
      const reason = !isHttpsOrLocal
        ? "local-file"
        : navigator.onLine === false
          ? "offline"
          : (!state.user ? "signed-out" : "unauthorized");
      if (isHttpsOrLocal && state.authorized !== false) {
        enqueueTrainingNotionLog(log, { forceCreate });
      }
      return {
        ok: false,
        queued: isHttpsOrLocal && state.authorized !== false,
        reason,
        message:
          reason === "offline"
            ? "当前断网，已加入 Notion 待传队列，联网后自动补传"
            : reason === "signed-out"
              ? "已保存在本机并加入待传队列，登录右下角 Google 账号后自动写入 Notion"
              : reason === "unauthorized"
                ? "当前登录账号无写入权限"
                : "当前为本地离线文件，请使用「复制 Notion 摘要」粘贴存档",
      };
    }

    state.syncing = true;
    state.lastError = "";
    renderWidget();
    try {
      const result = await apiRequest("POST", "/api/training/notion-log", {
        log,
        forceCreate: Boolean(forceCreate),
      });
      state.authorized = true;
      state.lastSyncedAt = result.syncedAt || new Date().toISOString();
      const key = String(log.id || log.date || "");
      const remaining = readTrainingNotionQueue().filter((x) => x.key !== key);
      writeTrainingNotionQueue(remaining);
      if (typeof state.handlers?.onTrainingNotionSynced === "function") {
        state.handlers.onTrainingNotionSynced({ log, result });
      }
      setFlash(result.mode === "updated" ? "已更新当天 Notion 训练日志" : "已写入 Notion 训练日志");
      return { ok: true, result };
    } catch (err) {
      const isEndpointMissing = err?.status === 404 && !err?.data?.code && /^Not found$/i.test(String(err?.message || "").trim());
      const errMsg = isEndpointMissing
        ? "云端服务尚未更新部署 /api/training/notion-log 接口，已保留在待传队列"
        : formatSyncError(err);
      if (err?.status === 403) {
        state.authorized = false;
        state.lastError = "当前账号无访问权限";
        return { ok: false, queued: false, reason: "unauthorized", error: errMsg };
      }
      enqueueTrainingNotionLog(log, { forceCreate, error: errMsg });
      state.lastError = errMsg;
      return { ok: false, queued: true, reason: isEndpointMissing ? "backend-pending" : "network", error: errMsg };
    } finally {
      state.syncing = false;
      renderWidget();
    }
  }

  async function flushQueue({ interactive = false } = {}) {
    const dashboard = state.dashboard;
    if (!dashboard || dashboard === "maoku") return;
    if (dashboard === "training") {
      await flushTrainingState({ interactive });
      await flushTrainingNotionQueue({ interactive });
      return;
    }
    let queue = readQueue(dashboard);
    if (!queue.length) return;

    const toProcess = queue.filter((op) => op.status !== "conflict");
    if (!toProcess.length) {
      if (interactive) state.panelOpen = true;
      renderWidget();
      return;
    }

    if (!state.user) {
      if (!interactive) {
        renderWidget();
        return;
      }
      await signIn();
      return;
    }
    if (state.authorized !== true || !activeOwner) {
      renderWidget();
      return;
    }
    if (state.syncing) return;

    // A write started while refreshing could be acknowledged before the older
    // read finishes. Keep it queued until the snapshot has been reconciled.
    if (state.handlers?.refreshOnResume && state.pulling) {
      scheduleFlush(500);
      return;
    }
    state.syncing = true;
    state.lastError = "";
    renderWidget();

    const remaining = [];
    const attempted = [];
    const owner = activeOwner;
    let syncedCount = 0;
    let sawConflict = false;
    let sawFatalAuth = false;

    try {
      for (const op of toProcess) {
        if (owner !== activeOwner || !state.user || state.authorized !== true) break;
        if (!readQueue(dashboard).some(row=>sameRevision(row,op))) continue;
        attempted.push(op);
        try {
          const result = await executeSingleNotionOp(dashboard, op, { force: Boolean(op.force) });
          state.authorized = true;
          if (result?.skipped) {
            const msg = "服务端未检测到有效写入字段，已跳过写入";
            state.lastError = msg;
            remaining.push({ ...op, status: "failed", errorCode: "SKIPPED", error: msg });
            notifySyncError({ op, result, skipped: true, message: msg });
            continue;
          }
          syncedCount++;
          state.lastSyncedAt = result.updated || new Date().toISOString();
          updateKnownRecordAfterSync(op, result);
          if (typeof state.handlers?.onSynced === "function") {
            state.handlers.onSynced({ op, result });
          }
        } catch (err) {
          const errMsg = formatSyncError(err);
          if (err?.status === 403) {
            state.authorized = false;
            state.lastError = "当前账号无访问权限";
            remaining.push({ ...op, status: "failed", errorCode: "403", error: errMsg });
            notifySyncError({ op, error: err, status: 403, message: state.lastError });
            sawFatalAuth = true;
            break;
          } else if (err?.status === 409 && err?.data?.code === "FIELD_CONFLICT") {
            sawConflict = true;
            remaining.push({
              ...op,
              status: "conflict",
              errorCode: "FIELD_CONFLICT",
              error: errMsg,
              conflicts: err.data.conflicts || [],
              remoteRecord: err.data.remoteRecord || null,
            });
            notifySyncError({ op, error: err, status: 409, message: errMsg });
          } else {
            // Single-item failure does NOT block remaining healthy items!
            remaining.push({
              ...op,
              status: "failed",
              errorCode: String(err?.status || "ERR"),
              error: errMsg,
            });
            notifySyncError({ op, error: err, status: err?.status || 0, message: errMsg });
          }
        }
      }
    } finally {
      const latest = readQueue(dashboard);
      const newlyAdded = latest.filter(q=>!queue.some(row=>sameRevision(row,q)));
      // A response acknowledges only the revision we actually sent. Never revive
      // discarded items, drop unattempted ones or overwrite edits made in flight.
      const mergedQueue = latest.flatMap(q=>{
        const sent = attempted.find(op => entryStableKey(op) === entryStableKey(q));
        if (!sent) return [q];
        if (!sameRevision(q,sent)) return remaining.some(op=>sameRevision(op,sent)) ? [q] : [afterWrite(q,sent)];
        const failed=remaining.find(op=>sameRevision(q,op));
        return failed ? [failed] : [];
      });
      writeQueue(dashboard, mergedQueue);
      state.syncing = false;

      if (sawConflict) {
        state.panelOpen = true;
        state.lastError = "";
      }

      if (syncedCount > 0 && mergedQueue.length === 0 && !volatile.size) {
        state.lastError = "";
        state.panelOpen = false;
        setFlash(syncedCount === 1 ? "已同步写入 Notion" : `已同步 ${syncedCount} 项到 Notion`);
      } else if (syncedCount > 0 && remaining.length > 0 && !sawFatalAuth) {
        setFlash(`已同步 ${syncedCount} 项，另有 ${remaining.length} 项待处理`);
      } else {
        renderWidget();
      }
      notifyQueueChange(dashboard);
      if (newlyAdded.length > 0 && !sawFatalAuth && state.user && state.authorized === true) {
        scheduleFlush(250);
      }
    }
  }

  function scheduleFlush(delayMs = 280) {
    clearTimeout(state.flushTimer);
    state.flushTimer = setTimeout(() => {
      flushQueue({ interactive: false });
    }, delayMs);
  }

  function push(dashboard, payload) {
    if (!dashboard || !payload) return;
    const stored = enqueue(dashboard, { ...payload, mode: "patch" });
    if (state.user && state.authorized === true) scheduleFlush(280);
    return stored;
  }

  function pushTrainingState(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return;
    writeTrainingPending(snapshot);
    renderWidget();
    if (state.user && state.authorized === true && navigator.onLine !== false) {
      scheduleFlush(900);
    }
  }

  function create(dashboard, payload) {
    if (!dashboard || !payload) return;
    const stored = enqueue(dashboard, { ...payload, mode: "create", createIfMissing: true });
    if (state.user && state.authorized === true) scheduleFlush(150);
    return stored;
  }

  function triggerResumeSync() {
    if (!state.user || state.authorized !== true || navigator.onLine === false) return;
    if (state.handlers?.refreshOnResume) {
      // Focus and visibilitychange often fire together. Finish local writes
      // before reading a fresh snapshot from the other device.
      if (state.syncing || state.pulling || document.hidden) return;
      const owner=state.user;
      flushQueue().then(()=>{
        if (owner === state.user && !state.syncing && !state.pulling)
          return pullLive({fresh:true});
      });
      return;
    }
    const now = Date.now();
    if (now - state.lastAutoPullMs < 8000) {
      flushQueue({ interactive: false });
      return;
    }
    state.lastAutoPullMs = now;
    if (state.dashboard === "training") {
      pullLive({ fresh: false, showFeedback: false }).then(() => {
        flushQueue({ interactive: false });
      });
    } else if (state.dashboard && state.dashboard !== "maoku") {
      flushQueue({ interactive: false });
    }
  }

  function renderCatalogFreshnessBar(meta) {
    if (scoped.has(state.dashboard)) {
      const source = meta?.sources?.[state.dashboard];
      if (source?.status !== "ok") return;
      meta = { updatedAt:source.checkedAt };
    }
    if (!meta || !meta.updatedAt || state.dashboard === "maoku" || state.dashboard === "legobank") return;
    if (document.getElementById("gary-catalog-freshness-strip")) return;
    const ts = Date.parse(meta.updatedAt);
    if (!Number.isFinite(ts)) return;
    const formatted = formatSyncTime(meta.updatedAt);
    const isStale = (Date.now() - ts) > 24 * 3600 * 1000;
    const bar = document.createElement("div");
    bar.id = "gary-catalog-freshness-strip";
    bar.setAttribute("role", "status");
    bar.style.cssText = isStale
      ? "width:100%;box-sizing:border-box;padding:8px 14px;text-align:center;font:600 12px/1.5 system-ui,-apple-system,sans-serif;background:rgba(185,125,44,0.16);color:#d98a1b;border-top:1px solid rgba(185,125,44,0.4);"
      : "width:100%;box-sizing:border-box;padding:7px 14px;text-align:center;font:400 12px/1.5 system-ui,-apple-system,sans-serif;opacity:0.68;";
    bar.textContent = isStale
      ? `${scoped.has(state.dashboard) ? "该目录核对时间" : "公开目录上次更新"}：${formatted}（超过 24 小时未刷新，可能存在延迟）`
      : `${scoped.has(state.dashboard) ? "该目录核对时间" : "公开目录上次更新"}：${formatted}（定时更新，可能延迟）`;
    const footer = document.querySelector("footer");
    if (footer && footer.parentNode) {
      footer.parentNode.insertBefore(bar, footer.nextSibling);
    } else if (document.body) {
      document.body.appendChild(bar);
    }
  }

  function loadCatalogFreshness() {
    if (!state.dashboard || state.dashboard === "maoku" || state.dashboard === "legobank") return;
    if (window.location.protocol === "file:") return;
    fetch("../shared/catalog-meta.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => renderCatalogFreshnessBar(meta))
      .catch(() => {});
  }

  function register(dashboard, handlers = {}) {
    state.dashboard = dashboard;
    state.handlers = handlers;
    if (scoped.has(dashboard)) window.addEventListener("beforeunload", event => {
      if (volatile.size) { event.preventDefault(); event.returnValue = ""; }
    });
    recordLastVisited(dashboard);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        ensureWidget();
        initFirebase();
        loadCatalogFreshness();
      }, { once: true });
    } else {
      ensureWidget();
      initFirebase();
      loadCatalogFreshness();
    }
    window.addEventListener("online", () => {
      triggerResumeSync();
    });
    window.addEventListener("focus", () => {
      if (state.dashboard === "training" || handlers.refreshOnResume) triggerResumeSync();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && (state.dashboard === "training" || handlers.refreshOnResume)) triggerResumeSync();
    });
    if (handlers.refreshOnResume) window.addEventListener("pageshow", event=>{
      if(event.persisted)triggerResumeSync();
    });
  }

  // Undo is available only while the imported values are still untouched.
  function offerUndo(key, button, snapshot, restore) {
    const scope = storageKey(key);
    const after = JSON.stringify(snapshot());
    button.hidden = false;
    button.onclick = () => {
      const raw = readStored(key);
      if (scope !== storageKey(key) || !raw || after !== JSON.stringify(snapshot())) {
        button.hidden = true;
        alert("记录已发生变化，已取消撤销以保留后续编辑。");
        return;
      }
      if (!confirm("恢复导入前的本机记录？云端和待发队列保持不变。")) return;
      restore(JSON.parse(raw));
      if (!volatile.size) { saveStored(key, null); button.hidden = true; }
    };
  }
  function clearLocalQueue(dashboard) {
    if (state.syncing || state.pulling) {
      alert("正在同步，请稍后再清除。");
      return false;
    }
    const count=readQueue(dashboard).length;
    if (!confirm("清除当前本机覆盖记录"+(count ? "，同时放弃 "+count+" 项未同步修改" : "")+"？不会删除云端记录。")) return false;
    if (!writeQueue(dashboard,[])) return false;
    notifyQueueChange(dashboard);
    renderWidget();
    return true;
  }
  global.GaryNotionSync = {
    clearLocalQueue,
    offerUndo,
    API_BASE,
    // The launcher only verifies identity. No per-board reads, queue replay
    // or interaction with a child's separate in-memory account here.
    connectAccess(onAuthChange) {
      state.dashboard = "access";
      state.handlers = {onAuthChange, hideWidget:true};
      return initFirebase();
    },
    // The journal shares the verified launcher session. Only numeric image
    // slots can be requested, never a URL supplied by a document.
    async journalRequest(slot, signal) {
      const owner = liveUser;
      function checkOwner() {
        if (!owner || owner !== state.user || owner !== liveUser || !state.authorized)
          throw Object.assign(Error("请重新登录"), {status:401});
      }
      checkOwner();
      if (slot === undefined) {
        const result = await apiRequest("GET", "/api/maoku/journal");
        checkOwner();
        return result;
      }
      if (!Number.isInteger(slot) || slot < 0 || slot > 9999) throw Error("未知的作品");
      for (const refresh of [false, true]) {
        const token = await getIdToken(refresh);
        checkOwner();
        const response = await fetch(API_BASE + "/api/maoku/art/" + slot, {
          headers: {Authorization: "Bearer " + token}, signal, cache:"no-store",
          redirect:"error", credentials:"omit", referrerPolicy:"no-referrer"
        });
        if (response.status === 401 && !refresh) continue;
        if (!response.ok || response.headers.get("Content-Type") !== "image/webp")
          throw Object.assign(Error("作品载入失败"), {status:response.status});
        const blob = await response.blob();
        checkOwner();
        return blob;
      }
    },
    async fetchPrivateCatalog(board, { forceFresh = false } = {}) {
      const owner = liveUser;
      function checkOwner() {
        if (!owner || owner !== state.user || owner !== liveUser || state.authorized !== true)
          throw Object.assign(Error("请重新登录"), { status: 401 });
      }
      if (!["books", "cosmic", "music", "steam", "series", "business-english"].includes(board)) {
        throw Object.assign(Error("未知目录"), { status: 404 });
      }
      checkOwner();
      const query = forceFresh ? "?fresh=1" : "";
      const payload = await apiRequest("GET", `/api/catalog/${encodeURIComponent(board)}${query}`);
      checkOwner();
      return payload;
    },
    async fetchPrivateCover(filename, signal) {
      const owner = liveUser;
      function checkOwner() {
        if (!owner || owner !== state.user || owner !== liveUser || state.authorized !== true)
          throw Object.assign(Error("请重新登录"), { status: 401 });
      }
      if (typeof filename !== "string" || !/^[a-z0-9][a-z0-9._-]{0,120}\.webp$/i.test(filename) || filename.includes("..")) {
        throw Object.assign(Error("无效封面文件名"), { status: 400 });
      }
      checkOwner();
      for (const refresh of [false, true]) {
        const token = await getIdToken(refresh);
        checkOwner();
        const response = await fetch(`${API_BASE}/api/catalog/books/cover/${encodeURIComponent(filename)}`, {
          headers: { Authorization: "Bearer " + token },
          signal,
          cache: "no-store",
          redirect: "error",
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        if (response.status === 401 && !refresh) continue;
        if (!response.ok || response.headers.get("Content-Type") !== "image/webp") {
          throw Object.assign(Error("封面载入失败"), { status: response.status });
        }
        const blob = await response.blob();
        checkOwner();
        return blob;
      }
    },
    async syncAppleMusic() {
      if (!liveUser || liveUser !== state.user || state.authorized !== true) {
        throw Object.assign(Error("请先登录管理员账号"), { status: 401 });
      }
      return apiRequest("POST", "/api/sync/apple-music", {});
    },
    getServerInfo: () => state.serverInfo,
    // Flashcards draws its own controls in the parent drawer. It needs
    // authentication only, without the generic dashboard widget or journal.
    connectStudio(onAuthChange) {
      state.dashboard = "studio";
      state.handlers = {onAuthChange, hideWidget:true};
      if (state.authReady) notifyAuthChange();
      return initFirebase();
    },
    async studioRequest(room,path="",body) {
      if(state.dashboard!=="studio" || !liveUser || liveUser!==state.user || !state.authorized) {
        throw Object.assign(new Error("请先验证账号"),{status:401});
      }
      const url="/api/studio/"+encodeURIComponent(room);
      if(path) {
        if (!/^\/file\/[0-9a-f-]{32,36}\/\d{1,2}$/i.test(path)) throw Error("文件编号无效");
        const res=await fetch(API_BASE+url+path,{headers:{Authorization:"Bearer "+await getIdToken()},cache:"no-store",redirect:"error",referrerPolicy:"no-referrer"});
        if(!res.ok)throw Object.assign(Error("未能打开私人文件"),{status:res.status});
        return res.blob();
      }
      return apiRequest(body?"PUT":"GET",url,body);
    },
    connectFlashcards(onAuthChange) {
      state.dashboard = "flashcards";
      state.handlers = { onAuthChange };
      return initFirebase();
    },
    async islandParent(action) {
      const owner = state.user;
      if (state.dashboard !== "flashcards" || !owner || state.authorized !== true)
        throw Object.assign(new Error("请先登录家长账号"), {status:401});
      return apiRequest("POST", "/api/island/parent", {...action,profile:"kid"});
    },
    readFlashcardAlbum() {
      if (state.dashboard !== "flashcards" || !state.user || state.authorized !== true)
        throw Error("请先登录家长账号");
      return apiRequest("POST", "/api/flashcards/album", {profile: "kid"});
    },
    fetchFlashcardsProgress({ forceFresh = false } = {}) {
      if (state.dashboard !== "flashcards" || !state.user || state.authorized !== true)
        throw Object.assign(Error("请先登录家长账号"), { status: 401 });
      const query = forceFresh ? "?fresh=1" : "";
      return apiRequest("GET", "/api/flashcards/progress" + query);
    },
    async approveFlashcards(selection, stillOpen) {
      const owner = state.user;
      const valid = () => state.dashboard === "flashcards" && owner && owner === state.user &&
        state.authorized === true && stillOpen();
      if (!valid()) throw Error("请重新打开家长审核");
      const provider = new state.firebaseMod.GoogleAuthProvider();
      provider.setCustomParameters({prompt: "select_account"});
      await state.firebaseMod.reauthenticateWithPopup(owner, provider);
      await owner.getIdToken(true);
      if (!valid()) throw Error("审核已取消");
      // The original owner-only /me API also works before the review service
      // is deployed. In this case authorize a local import only, with no upload.
      if (selection.kind === "local") {
        const me = await apiRequest("GET", "/api/me");
        return {ok: me?.ok === true && valid(), local: true};
      }
      return apiRequest("POST", "/api/flashcards/approve", selection);
    },
    journalReady: () => Boolean(liveUser && liveUser === state.user && state.authorized === true),
    freshJournal: async (target) => {
      if (!liveUser || liveUser !== state.user || state.authorized !== true) {
        throw Error("请先登录并同步。");
      }
      const queue = readQueue(state.dashboard);
      const blocked = target && typeof target === "object"
        ? queue.some((op) => queueMatchesTarget(op, target))
        : queue.length > 0;
      if (blocked) {
        throw Error(target ? "当前条目仍有待同步修改，请先同步后再保存随手记。" : "请先同步待写入的记录，再保存随手记。");
      }
      return apiRequest("GET", "/api/state/" + state.dashboard + "?fresh=1");
    },
    writeJournal: async (body) => {
      const canCreate = Boolean(body?.createIfMissing && body?.item);
      if (!liveUser || liveUser !== state.user || state.authorized !== true || (!body?.pageId && !canCreate)) {
        throw Error("请重新同步。");
      }
      const result = await apiRequest("PATCH", "/api/sync/" + state.dashboard, body);
      if (!result?.ok || result.skipped) throw Error("未能写入，请刷新后再试。");
      return result;
    },
    fetchMaokuKey,
    pushTrainingState,
    rollbackTrainingSnapshot,
    submitTrainingNotionLog,
    flushTrainingNotionQueue,
    getTrainingNotionQueue: () => readTrainingNotionQueue(),
    getTrainingSnapshots: () => state.trainingSnapshots.slice(),
    getTrainingRev: () => state.trainingRev,
    storageKey, readStored, saveStored,
    hasStorageError: () => volatile.size > 0,
    register,
    push,
    create,
    pullLive,
    flushQueue,
    signIn,
    signOut,
    isSignedIn: () => Boolean(state.user && state.authorized === true),
    isEmbedded: () => state.isEmbedded,
    isSyncing: () => Boolean(state.syncing || state.pulling),
    lastSyncedAt: () => state.lastSyncedAt,
    lastError: () => state.lastError,
    getQueue: (dashboard) => readQueue(dashboard || state.dashboard),
    pendingImports: () => waitingImports().length,
    importPending,
    removeQueueItems: (dashboard, predicate) => {
      const d = dashboard || state.dashboard;
      if (!d || typeof predicate !== "function") return;
      const next = readQueue(d).filter((op) => !predicate(op));
      writeQueue(d, next);
      renderWidget();
      notifyQueueChange(d);
    },
    pendingCount: (dashboard) => {
      const d = dashboard || state.dashboard;
      return d === "training"
        ? ((readTrainingPending() ? 1 : 0) + readTrainingNotionQueue().length)
        : readQueue(d).length;
    },
  };
})(window);
