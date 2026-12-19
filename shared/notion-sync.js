(function (global) {
  "use strict";

  const API_BASE = "https://gary-dashboards-sync-265908446641.us-east1.run.app";
  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyA0a4FY9cIqCn3DwLyOB67PrTPu7lQmKw0",
    appId: "1:265908446641:web:e4000c3f8a938fd54e0990",
    authDomain: "bright-insight-0skhn.firebaseapp.com",
    messagingSenderId: "265908446641",
    projectId: "bright-insight-0skhn",
    storageBucket: "bright-insight-0skhn.firebasestorage.app",
  };
  const QUEUE_PREFIX = "gary.notion-sync.queue.v1.";
  const FIREBASE_SDK_VER = "11.1.0";
  const RELOAD_ON_SIGNOUT = new Set([
    "books",
    "steam",
    "cosmic",
    "series",
    "business-english",
    "maoku",
  ]);

  const state = {
    dashboard: "",
    handlers: null,
    user: null,
    authorized: null, // null = unchecked, true = server verified, false = 403 denied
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
  };

  try {
    state.isEmbedded = window.self !== window.top;
  } catch {
    state.isEmbedded = true;
  }

  function queueKey(dashboard) {
    return QUEUE_PREFIX + dashboard;
  }

  function readQueue(dashboard) {
    if (!dashboard) return [];
    try {
      const raw = localStorage.getItem(queueKey(dashboard));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function writeQueue(dashboard, list) {
    if (!dashboard) return;
    try {
      if (!list.length) localStorage.removeItem(queueKey(dashboard));
      else localStorage.setItem(queueKey(dashboard), JSON.stringify(list));
    } catch {
      // ignore storage quota errors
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

  function notifyAuthChange() {
    if (typeof state.handlers?.onAuthChange === "function") {
      try {
        state.handlers.onAuthChange({
          ready: state.authReady,
          signedIn: Boolean(state.user),
          authorized: state.authorized === true,
          denied: state.authorized === false,
          error: state.lastError,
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
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans SC", sans-serif; }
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
        .ghost { background: rgba(255, 255, 255, 0.12); color: #f4f4f5; }
        .ghost:hover { background: rgba(255, 255, 255, 0.2); }
        .icon { padding: 4px 7px; font-weight: 500; }
        button:disabled { opacity: .45; cursor: wait; }
        .hidden { display: none !important; }
        @media (max-width: 600px) {
          .pill { padding: 6px 9px; font-size: 12px; gap: 5px; }
          .label { max-width: 155px; }
        }
      </style>
      <div class="pill" part="pill" role="region" aria-label="私人数据同步">
        <span class="dot" id="dot" aria-hidden="true"></span>
        <span class="label" id="label">同步准备中…</span>
        <button type="button" class="primary hidden" id="btnSignIn">Google 登录</button>
        <a class="btn primary hidden" id="linkStandalone" target="_blank" rel="noopener noreferrer">在浏览器打开登录</a>
        <button type="button" class="primary hidden" id="btnRetry">立即同步</button>
        <button type="button" class="ghost icon hidden" id="btnRefresh" title="从 Notion 立即拉取最新数据" aria-label="从 Notion 立即拉取最新数据">↻</button>
        <button type="button" class="ghost icon hidden" id="btnSignOut" title="退出 Google 登录" aria-label="退出 Google 登录">退出</button>
      </div>
    `;
    document.body.appendChild(host);

    const el = {
      dot: shadow.getElementById("dot"),
      label: shadow.getElementById("label"),
      btnSignIn: shadow.getElementById("btnSignIn"),
      linkStandalone: shadow.getElementById("linkStandalone"),
      btnRetry: shadow.getElementById("btnRetry"),
      btnRefresh: shadow.getElementById("btnRefresh"),
      btnSignOut: shadow.getElementById("btnSignOut"),
    };

    el.btnSignIn.addEventListener("click", () => signIn());
    el.btnRetry.addEventListener("click", () => flushQueue({ interactive: true }));
    el.btnRefresh.addEventListener("click", () => pullLive({ fresh: true, showFeedback: true }));
    el.btnSignOut.addEventListener("click", () => signOut());
    state.widget = el;
    renderWidget();
  }

  function renderWidget() {
    if (!state.widget) return;
    const { dot, label, btnSignIn, linkStandalone, btnRetry, btnRefresh, btnSignOut } = state.widget;
    const pending = readQueue(state.dashboard).length;
    const isHttpsOrLocal = location.protocol === "https:" || location.protocol === "http:";
    const isVaultOnly = state.dashboard === "maoku";

    btnSignIn.classList.add("hidden");
    linkStandalone.classList.add("hidden");
    btnRetry.classList.add("hidden");
    btnRefresh.classList.add("hidden");
    btnSignOut.classList.add("hidden");

    if (!isHttpsOrLocal) {
      dot.className = "dot";
      label.textContent = "离线本地预览（仅存浏览器）";
      return;
    }

    if (state.syncing || state.pulling) {
      dot.className = "dot busy";
      label.textContent = state.syncing ? "正在写入 Notion…" : "正在同步私人记录…";
      return;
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
      } else if (pending > 0) {
        btnRetry.textContent = `重试 (${pending})`;
        btnRetry.classList.remove("hidden");
      } else if (!isVaultOnly) {
        btnRefresh.classList.remove("hidden");
      }
      if (state.user) btnSignOut.classList.remove("hidden");
      return;
    }

    if (!state.user) {
      dot.className = pending > 0 ? "dot warn" : "dot";
      label.textContent = pending > 0
        ? `待写回 Notion（${pending} 项）`
        : isVaultOnly
          ? "私密手账已锁定"
          : "登录同步个人记录";
      if (state.isEmbedded) {
        linkStandalone.href = location.href;
        linkStandalone.classList.remove("hidden");
      } else {
        btnSignIn.textContent = pending > 0 ? "登录并写回" : "Google 登录";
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
      dot.className = "dot warn";
      label.textContent = `待写回 Notion（${pending} 项）`;
      btnRetry.textContent = "立即同步";
      btnRetry.classList.remove("hidden");
      btnSignOut.classList.remove("hidden");
      return;
    }

    dot.className = "dot ok";
    if (state.flashMessage) {
      label.textContent = state.flashMessage;
    } else if (isVaultOnly) {
      label.textContent = "私密手账已解锁";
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
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      const auth = authMod.getAuth(app);
      state.auth = auth;
      state.firebaseMod = authMod;
      authMod.onAuthStateChanged(auth, async (user) => {
        if (liveUser && liveUser !== user && RELOAD_ON_SIGNOUT.has(state.dashboard)) {
          liveUser = null;
          location.reload();
          return;
        }
        state.user = user || null;
        state.authorized = user ? null : null;
        state.authReady = true;
        state.lastError = "";
        renderWidget();
        notifyAuthChange();

        if (!user) return;

        try {
          const owner = user;
          await apiRequest("GET", "/api/me");
          if (owner !== state.user) return;
          state.authorized = true;
          liveUser = owner;
          renderWidget();
          notifyAuthChange();

          if (state.dashboard !== "maoku") {
            await flushQueue({ interactive: false });
            await pullLive({ fresh: false, showFeedback: false });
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
    if (state.authorized === false) return null;
    if (state.pulling) return null;

    state.pulling = true;
    state.lastError = "";
    renderWidget();
    try {
      const suffix = fresh ? "?fresh=1" : "";
      const owner = state.user;
      const payload = await apiRequest("GET", `/api/state/${state.dashboard}${suffix}`);
      if (owner !== state.user) return null;
      state.authorized = true;
      liveUser = owner;
      state.lastSyncedAt = payload.syncedAt || new Date().toISOString();
      if (typeof state.handlers?.onLiveState === "function") {
        state.handlers.onLiveState(payload);
      }
      if (showFeedback) setFlash("已从 Notion 刷新");
      notifyAuthChange();
      return payload;
    } catch (err) {
      if (err?.status === 403) {
        state.authorized = false;
        state.lastError = "当前账号无访问权限";
      } else {
        state.lastError = "拉取 Notion 失败，请稍后重试";
      }
      notifyAuthChange();
      return null;
    } finally {
      state.pulling = false;
      renderWidget();
    }
  }

  function enqueue(dashboard, entry) {
    const list = readQueue(dashboard);
    const key = entry.id || `${entry.collection || ""}:${entry.term || entry.title || ""}`;
    const idx = list.findIndex((x) => {
      const k = x.id || `${x.collection || ""}:${x.term || x.title || ""}`;
      return k === key && x.mode === entry.mode;
    });
    if (idx >= 0) {
      const prev = list[idx];
      list[idx] = {
        ...prev,
        ...entry,
        patch: { ...(prev.patch || {}), ...(entry.patch || {}) },
        item: prev.item || entry.item ? { ...(prev.item || {}), ...(entry.item || {}) } : undefined,
        queuedAt: new Date().toISOString(),
      };
      if (prev.patch?.changedKey && entry.patch?.changedKey && prev.patch.changedKey !== entry.patch.changedKey) {
        delete list[idx].patch.changedKey;
      }
    } else {
      list.push({ ...entry, queuedAt: new Date().toISOString() });
    }
    writeQueue(dashboard, list);
    renderWidget();
  }

  async function flushQueue({ interactive = false } = {}) {
    const dashboard = state.dashboard;
    if (!dashboard || dashboard === "maoku") return;
    let queue = readQueue(dashboard);
    if (!queue.length) return;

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

    state.syncing = true;
    state.lastError = "";
    renderWidget();

    const remaining = [];
    let syncedCount = 0;

    try {
      queue = readQueue(dashboard);
      for (const op of queue) {
        try {
          const isCreate = op.mode === "create";
          const endpoint = isCreate
            ? `/api/sync/${dashboard}/create`
            : `/api/sync/${dashboard}`;
          const method = isCreate ? "POST" : "PATCH";
          const result = await apiRequest(method, endpoint, {
            id: op.id,
            pageId: op.pageId,
            title: op.title,
            zh: op.zh,
            name: op.name,
            en: op.en,
            term: op.term,
            collection: op.collection,
            role: op.role,
            createIfMissing: op.createIfMissing,
            item: op.item,
            patch: op.patch,
          });
          syncedCount++;
          state.authorized = true;
          state.lastSyncedAt = result.updated || new Date().toISOString();
          if (typeof state.handlers?.onSynced === "function") {
            state.handlers.onSynced({ op, result });
          }
        } catch (err) {
          remaining.push(op);
          if (err?.status === 403) {
            state.authorized = false;
            state.lastError = "当前账号无访问权限";
            break;
          } else if (err?.status === 404) {
            state.lastError = "Notion 中未找到该条目";
          } else {
            state.lastError = "写入 Notion 失败，已保留本机队列";
          }
        }
      }
    } finally {
      const latest = readQueue(dashboard);
      const flushedIds = new Set(queue.map((q) => q.queuedAt + ":" + (q.id || q.title || q.term || "")));
      const newlyAdded = latest.filter((q) => !flushedIds.has(q.queuedAt + ":" + (q.id || q.title || q.term || "")));
      writeQueue(dashboard, [...remaining, ...newlyAdded]);
      state.syncing = false;
      if (syncedCount > 0 && remaining.length === 0) {
        state.lastError = "";
        setFlash(syncedCount === 1 ? "已同步写入 Notion" : `已同步 ${syncedCount} 项到 Notion`);
      } else {
        renderWidget();
      }
      if (newlyAdded.length > 0 && remaining.length === 0 && state.user && state.authorized === true) {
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
    enqueue(dashboard, { ...payload, mode: "patch" });
    if (state.user && state.authorized === true) scheduleFlush(280);
  }

  function create(dashboard, payload) {
    if (!dashboard || !payload) return;
    enqueue(dashboard, { ...payload, mode: "create", createIfMissing: true });
    if (state.user && state.authorized === true) scheduleFlush(150);
  }

  function register(dashboard, handlers = {}) {
    state.dashboard = dashboard;
    state.handlers = handlers;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => {
        ensureWidget();
        initFirebase();
      }, { once: true });
    } else {
      ensureWidget();
      initFirebase();
    }
    window.addEventListener("online", () => {
      if (state.user && state.authorized === true) flushQueue({ interactive: false });
    });
  }

  global.GaryNotionSync = {
    API_BASE,
    journalReady: () => Boolean(liveUser && liveUser === state.user && state.authorized === true),
    freshJournal: async () => {
      if (!liveUser || liveUser !== state.user || state.authorized !== true) {
        throw Error("请先登录并同步。");
      }
      if (readQueue(state.dashboard).length) {
        throw Error("请先同步待写入的记录，再保存随手记。");
      }
      return apiRequest("GET", "/api/state/" + state.dashboard + "?fresh=1");
    },
    writeJournal: async (body) => {
      if (!liveUser || liveUser !== state.user || state.authorized !== true || !body.pageId) {
        throw Error("请重新同步。");
      }
      const result = await apiRequest("PATCH", "/api/sync/" + state.dashboard, body);
      if (!result?.ok || result.skipped) throw Error("未能写入，请刷新后再试。");
      return result;
    },
    fetchMaokuKey,
    register,
    push,
    create,
    pullLive,
    flushQueue,
    signIn,
    signOut,
    isSignedIn: () => Boolean(state.user && state.authorized === true),
    isEmbedded: () => state.isEmbedded,
    pendingCount: (dashboard) => readQueue(dashboard || state.dashboard).length,
  };
})(window);
