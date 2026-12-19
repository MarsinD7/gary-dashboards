(() => {
  "use strict";

  const TRANSPARENT_PX =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  const blobCache = new Map();
  const inFlightAssets = new Map();
  let vaultCryptoKey = null;
  let unlocked = false;
  let unlocking = false;

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function decryptPackedBuffer(packedArrayBuffer) {
    if (!vaultCryptoKey) throw new Error("Missing vault key");
    const packed = new Uint8Array(packedArrayBuffer);
    if (packed.byteLength < 28) throw new Error("Invalid encrypted payload");
    const iv = packed.slice(0, 12);
    const ciphertext = packed.slice(12);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv }, vaultCryptoKey, ciphertext);
  }

  async function fetchDecryptedBuffer(relPath) {
    const res = await fetch(relPath, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${relPath}`);
    return decryptPackedBuffer(await res.arrayBuffer());
  }

  async function resolveEncryptedImage(encPath, mime = "image/webp") {
    if (!encPath) return "";
    if (!encPath.startsWith("vault/")) return encPath;
    if (blobCache.has(encPath)) return blobCache.get(encPath);
    if (inFlightAssets.has(encPath)) return inFlightAssets.get(encPath);

    const p = fetchDecryptedBuffer(encPath)
      .then((plainBuf) => {
        const url = URL.createObjectURL(new Blob([plainBuf], { type: mime || "image/webp" }));
        blobCache.set(encPath, url);
        inFlightAssets.delete(encPath);
        return url;
      })
      .catch((err) => {
        inFlightAssets.delete(encPath);
        throw err;
      });
    inFlightAssets.set(encPath, p);
    return p;
  }

  window.addEventListener("pagehide", () => {
    for (const url of blobCache.values()) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }
    blobCache.clear();
  });

  function setGateStatus(msg, isError = false) {
    const el = document.getElementById("vaultGateStatus");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("is-error", Boolean(isError));
  }

  function updateGateUI(authState) {
    const signInBtn = document.getElementById("vaultSignInBtn");
    const standaloneLink = document.getElementById("vaultStandaloneLink");
    const signOutBtn = document.getElementById("vaultSignOutBtn");
    const embedded = Boolean(window.GaryNotionSync?.isEmbedded?.());

    if (embedded && !authState.authorized) {
      signInBtn.hidden = true;
      standaloneLink.href = location.href;
      standaloneLink.hidden = false;
      signOutBtn.hidden = true;
      setGateStatus("在嵌入页中无法直接弹窗登录，请点击上方按钮在浏览器新标签页解锁。");
      return;
    }

    standaloneLink.hidden = true;
    if (!authState.ready) {
      signInBtn.hidden = true;
      signOutBtn.hidden = true;
      setGateStatus("正在检查登录状态…");
      return;
    }
    if (authState.denied) {
      signInBtn.hidden = true;
      signOutBtn.hidden = false;
      setGateStatus("当前 Google 账号无访问权限，请切换为本人账号。", true);
      return;
    }
    if (!authState.signedIn) {
      signInBtn.hidden = false;
      signOutBtn.hidden = true;
      setGateStatus(authState.error || "点击上方按钮完成 Google 登录即可解密浏览。", Boolean(authState.error));
      return;
    }
    if (!authState.authorized) {
      signInBtn.hidden = true;
      signOutBtn.hidden = false;
      setGateStatus(authState.error || "正在向云端验证身份…", Boolean(authState.error));
      return;
    }
    signInBtn.hidden = true;
    signOutBtn.hidden = true;
    setGateStatus("身份验证通过，正在解密手账与创作画廊…");
    unlockVault();
  }

  async function unlockVault() {
    if (unlocked || unlocking) return;
    unlocking = true;
    try {
      const keyRes = await window.GaryNotionSync.fetchMaokuKey();
      const rawKey = base64ToBytes(keyRes.keyBase64);
      vaultCryptoKey = await crypto.subtle.importKey(
        "raw",
        rawKey,
        { name: "AES-GCM" },
        false,
        ["decrypt"]
      );

      const dataBuf = await fetchDecryptedBuffer("./vault/data.enc");
      const DATA = JSON.parse(new TextDecoder().decode(dataBuf));

      setGateStatus("正在解密画廊缩略图…");
      await Promise.all(
        (DATA.artworks || []).map(async (art) => {
          if (art.thumb) {
            art.thumbUrl = await resolveEncryptedImage(art.thumb, art.mime);
          }
        })
      );

      unlocked = true;
      document.getElementById("vaultGate").hidden = true;
      for (const id of ["appHeader", "appNav", "appMain", "appFooter"]) {
        const node = document.getElementById(id);
        if (node) node.hidden = false;
      }
      if (DATA.meta?.title) {
        document.title = DATA.meta.title;
      }

      bootMaoku(DATA, async (art) => {
        if (!art) return "";
        if (!art.srcUrl && art.src) {
          art.srcUrl = await resolveEncryptedImage(art.src, art.mime);
        }
        return art.srcUrl || art.thumbUrl || TRANSPARENT_PX;
      });

      // Warm full-res images in background after initial paint
      const featured = (DATA.artworks || [])[0];
      if (featured?.src) {
        resolveEncryptedImage(featured.src, featured.mime)
          .then((url) => {
            featured.srcUrl = url;
            const img = document.querySelector(`#art-${featured.id} img`);
            if (img) img.src = url;
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error("[maoku] Vault unlock failed:", err);
      setGateStatus("解密失败，请刷新重试或重新登录。", true);
      document.getElementById("vaultSignOutBtn").hidden = false;
    } finally {
      unlocking = false;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("vaultSignInBtn")?.addEventListener("click", () => {
      window.GaryNotionSync?.signIn();
    });
    document.getElementById("vaultSignOutBtn")?.addEventListener("click", () => {
      window.GaryNotionSync?.signOut();
    });
    if (window.GaryNotionSync) {
      window.GaryNotionSync.register("maoku", {
        onAuthChange: updateGateUI,
      });
    } else {
      setGateStatus("未加载登录模块，请刷新页面。", true);
    }
  });

  function bootMaoku(DATA, ensureFullAsset) {
  const STORAGE_KEY = DATA.meta.storageKey || "maoku-board-local-v1";
  const TABS = ["ideas", "stories", "gallery"];

  const state = {
    tab: "ideas",
    stageFilter: "全部",
    typeFilter: "全部",
    seriesFilter: "全部",
    drawnIdeaId: null,
    editingNoteId: null,
    lightboxList: DATA.artworks,
    lightboxIndex: 0,
    zoom: 1,
    panX: 0,
    panY: 0,
    local: loadLocal(),
  };

  const storyMap = new Map(DATA.stories.map((s) => [s.id, s]));
  const ideaMap = new Map(DATA.ideas.map((i) => [i.id, i]));
  const artMap = new Map(DATA.artworks.map((a) => [a.id, a]));

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { played: {}, starred: {}, notes: {} };
      const parsed = JSON.parse(raw);
      return {
        played: parsed && typeof parsed.played === "object" ? parsed.played : {},
        starred: parsed && typeof parsed.starred === "object" ? parsed.starred : {},
        notes: parsed && typeof parsed.notes === "object" ? parsed.notes : {},
      };
    } catch {
      return { played: {}, starred: {}, notes: {} };
    }
  }

  function saveLocal() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.local));
    } catch {
      // Ignore storage quota / private mode failures
    }
    updateLocalBadge();
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2200);
  }

  function countLocalMarks() {
    const played = Object.values(state.local.played).filter(Boolean).length;
    const starred = Object.values(state.local.starred).filter(Boolean).length;
    const notes = Object.values(state.local.notes).filter((v) => v && v.trim()).length;
    return { played, starred, notes, total: played + starred + notes };
  }

  function updateLocalBadge() {
    const { total } = countLocalMarks();
    const badge = document.getElementById("localCountBadge");
    if (total > 0) {
      badge.textContent = String(total);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  function setTab(tabName, updateHash = true, focusTab = false) {
    if (!TABS.includes(tabName)) tabName = "ideas";
    state.tab = tabName;
    for (const name of TABS) {
      const btn = document.getElementById(`tab-${name}`);
      const panel = document.getElementById(`panel-${name}`);
      const active = name === tabName;
      btn.setAttribute("aria-selected", active ? "true" : "false");
      btn.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
      if (active && focusTab) btn.focus();
    }
    if (updateHash && location.hash !== `#${tabName}`) {
      history.replaceState(null, "", `#${tabName}`);
    }
  }

  function jumpToElement(tabName, elementId) {
    setTab(tabName);
    requestAnimationFrame(() => {
      const target = document.getElementById(elementId);
      if (!target) return;
      if (target.tagName === "DETAILS") target.open = true;
      let parent = target.parentElement;
      while (parent) {
        if (parent.tagName === "DETAILS") parent.open = true;
        parent = parent.parentElement;
      }
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      target.classList.remove("is-flash");
      void target.offsetWidth;
      target.classList.add("is-flash");
    });
  }

  // ---------- 金点子 ----------
  function getFilteredIdeas() {
    return DATA.ideas.filter((idea) => {
      const played = Boolean(state.local.played[idea.id]);
      const starred = Boolean(state.local.starred[idea.id]);

      if (state.stageFilter === "下次一起" && idea.stage !== "下次一起") return false;
      if (state.stageFilter === "想试试" && idea.stage !== "想试试") return false;
      if (state.stageFilter === "本机已玩" && !played) return false;
      if (state.stageFilter === "星标" && !starred) return false;

      if (state.typeFilter !== "全部" && idea.type !== state.typeFilter) return false;
      return true;
    });
  }

  function renderIdeaFilters() {
    const stageOptions = ["全部", "下次一起", "想试试", "本机已玩", "星标"];
    const typeOptions = ["全部", ...Array.from(new Set(DATA.ideas.map((i) => i.type)))];

    const stageBox = document.getElementById("stageFilters");
    stageBox.innerHTML = stageOptions
      .map(
        (opt) =>
          `<button type="button" class="chip" data-stage="${escapeHtml(opt)}" aria-pressed="${
            state.stageFilter === opt
          }">${escapeHtml(opt)}</button>`
      )
      .join("");

    const typeBox = document.getElementById("typeFilters");
    typeBox.innerHTML = typeOptions
      .map(
        (opt) =>
          `<button type="button" class="chip" data-type="${escapeHtml(opt)}" aria-pressed="${
            state.typeFilter === opt
          }">${escapeHtml(opt)}</button>`
      )
      .join("");
  }

  function renderDrawnSpot() {
    const box = document.getElementById("drawnSpot");
    if (!state.drawnIdeaId || !ideaMap.has(state.drawnIdeaId)) {
      box.hidden = true;
      box.innerHTML = "";
      return;
    }
    const idea = ideaMap.get(state.drawnIdeaId);
    const played = Boolean(state.local.played[idea.id]);
    const feedback = (idea.feedback || "").trim();
    box.hidden = false;
    box.innerHTML = `
      <div class="drawn-head">
        <span class="drawn-kicker">这次抽到的点子 · ${escapeHtml(idea.type)} · 约 ${idea.minutes} 分钟</span>
        <div class="drawn-actions">
          <button type="button" class="btn-mini" data-action="redraw">换一个</button>
          <button type="button" class="btn-mini" data-action="close-drawn">收起</button>
        </div>
      </div>
      <h3>${escapeHtml(idea.title)}</h3>
      <div class="opener-box">
        <span class="opener-label">开场一句</span>
        <p class="opener-text">“${escapeHtml(idea.opener)}”</p>
      </div>
      <p class="idea-guide">${escapeHtml(idea.guide)}</p>
      ${feedback ? `<p class="idea-feedback"><strong>体验反馈：</strong>${escapeHtml(feedback)}</p>` : ""}
      <div class="card-foot-actions">
        <button type="button" class="btn-mini is-done-btn" data-action="toggle-played" data-id="${escapeHtml(
          idea.id
        )}" aria-pressed="${played}">${played ? "✓ 本机已标记玩过" : "标记这次玩过了"}</button>
        <button type="button" class="btn-mini" data-action="locate-idea" data-id="${escapeHtml(
          idea.id
        )}">定位到卡片</button>
      </div>
    `;
  }

  function renderIdeas() {
    renderIdeaFilters();
    renderDrawnSpot();

    const list = getFilteredIdeas();
    const status = document.getElementById("ideasStatus");
    status.textContent =
      list.length === DATA.ideas.length
        ? `共 ${list.length} 个金点子`
        : `当前筛出 ${list.length} / ${DATA.ideas.length} 个金点子`;

    const grid = document.getElementById("ideasGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state">这一组还没有匹配的条目，可以点「全部」切回完整列表。</div>`;
      return;
    }

    grid.innerHTML = list
      .map((idea) => {
        const played = Boolean(state.local.played[idea.id]);
        const starred = Boolean(state.local.starred[idea.id]);
        const note = (state.local.notes[idea.id] || "").trim();
        const feedback = (idea.feedback || "").trim();
        const isEditing = state.editingNoteId === idea.id;

        const storyLinks = (idea.storyIds || [])
          .map((sid) => storyMap.get(sid))
          .filter(Boolean)
          .map(
            (st) =>
              `<button type="button" class="link-jump" data-jump-tab="stories" data-jump-id="story-${escapeHtml(
                st.id
              )}">灵感来自：${escapeHtml(st.title)} →</button>`
          )
          .join("");

        const hintHtml = idea.materialHint
          ? `<span class="clue-hint">线索书名：${escapeHtml(idea.materialHint)}</span>`
          : "";

        return `
          <article class="idea-card ${played ? "is-played" : ""}" id="idea-${escapeHtml(idea.id)}">
            <div class="card-badges">
              <span class="tag tag-type-${escapeHtml(idea.type)}">${escapeHtml(idea.type)}</span>
              <span class="tag tag-time">约 ${idea.minutes} 分钟</span>
              <span class="tag tag-stage-${escapeHtml(idea.stage)}">${escapeHtml(idea.stage)}</span>
              ${played ? `<span class="tag tag-played">本机已玩</span>` : ""}
            </div>
            <h3>${escapeHtml(idea.title)}</h3>
            <div class="opener-box">
              <span class="opener-label">开场一句</span>
              <p class="opener-text">“${escapeHtml(idea.opener)}”</p>
            </div>
            <p class="idea-guide">${escapeHtml(idea.guide)}</p>
            ${
              feedback
                ? `<p class="idea-feedback"><strong>体验反馈：</strong>${escapeHtml(feedback)}</p>`
                : ""
            }
            ${hintHtml || storyLinks ? `<div class="idea-clues">${hintHtml}${storyLinks}</div>` : ""}
            ${
              note && !isEditing
                ? `<p class="local-note-display"><strong>本机随记：</strong>${escapeHtml(note)}</p>`
                : ""
            }
            ${
              isEditing
                ? `<form class="note-editor" data-note-form="${escapeHtml(idea.id)}">
                     <input type="text" name="note" maxlength="160" placeholder="记一句毛裤当时的反应或原话…" value="${escapeHtml(
                       note
                     )}" aria-label="随手记一句">
                     <button type="submit">保存</button>
                   </form>`
                : ""
            }
            <div class="card-foot">
              <div class="card-foot-actions">
                <button type="button" class="btn-mini is-done-btn" data-action="toggle-played" data-id="${escapeHtml(
                  idea.id
                )}" aria-pressed="${played}">${played ? "✓ 玩过了" : "玩过了"}</button>
                <button type="button" class="btn-mini is-star-btn" data-action="toggle-star" data-id="${escapeHtml(
                  idea.id
                )}" aria-pressed="${starred}">${starred ? "★ 已星标" : "☆ 星标"}</button>
                <button type="button" class="btn-mini" data-action="edit-note" data-id="${escapeHtml(
                  idea.id
                )}">${note ? "改随记" : "记一句"}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function drawRandomIdea() {
    const pool = getFilteredIdeas();
    const unplayedPool = pool.filter((i) => !state.local.played[i.id]);
    const candidates = unplayedPool.length ? unplayedPool : pool.length ? pool : DATA.ideas;
    if (!candidates.length) return;

    let filtered = candidates.filter((i) => i.id !== state.drawnIdeaId);
    if (!filtered.length) filtered = candidates;
    const pick = filtered[Math.floor(Math.random() * filtered.length)];
    state.drawnIdeaId = pick.id;
    renderDrawnSpot();
  }

  // ---------- 成长履历 ----------
  function renderQuotes(quotes) {
    if (!quotes || !quotes.length) return "";
    return `
      <div class="quotes-list">
        ${quotes
          .map(
            (q) => `
              <blockquote class="kid-quote">
                <p>“${escapeHtml(q.text)}”</p>
                ${q.context ? `<footer>${escapeHtml(q.context)}</footer>` : ""}
              </blockquote>
            `
          )
          .join("")}
      </div>
    `;
  }

  function renderStoryCard(story) {
    const ideaButtons = (story.ideaIds || [])
      .map((iid) => ideaMap.get(iid))
      .filter(Boolean)
      .map(
        (idea) =>
          `<button type="button" class="idea-pill-link" data-jump-tab="ideas" data-jump-id="idea-${escapeHtml(
            idea.id
          )}">去金点子：${escapeHtml(idea.title)} →</button>`
      )
      .join("");

    let bodyHtml = "";

    if (story.chapters && story.chapters.length) {
      bodyHtml = `
        <div class="chapters">
          ${story.chapters
            .map((ch, idx) => {
              const thumbs = (ch.artworkIds || [])
                .map((aid) => artMap.get(aid))
                .filter(Boolean);
              const thumbsHtml = thumbs.length
                ? `<div class="chapter-thumbs">
                    ${thumbs
                      .map(
                        (art) => `
                          <button type="button" class="thumb-btn" data-open-art="${escapeHtml(art.id)}">
                            <img src="${escapeHtml(art.thumbUrl || art.thumb)}" alt="${escapeHtml(art.title)}" loading="lazy" width="720" height="405">
                            <span>${escapeHtml(art.title)}</span>
                          </button>
                        `
                      )
                      .join("")}
                  </div>`
                : "";

              const metaBits = [];
              if (ch.quotes && ch.quotes.length) metaBits.push(`${ch.quotes.length} 句原话`);
              if (thumbs.length) metaBits.push(`${thumbs.length} 张图`);
              const metaText = metaBits.join(" · ");

              return `
                <details class="chapter" id="chapter-${escapeHtml(ch.id)}"${idx === 0 ? " open" : ""}>
                  <summary class="chapter-summary">
                    <div class="chapter-summary-main">
                      <div class="chapter-top">
                        <h4 class="chapter-title">${escapeHtml(ch.title)}</h4>
                        <span class="chapter-date">${escapeHtml(ch.date)}</span>
                      </div>
                      <div class="chapter-sub-row">
                        ${ch.noteTag ? `<span class="chapter-notetag">${escapeHtml(ch.noteTag)}</span>` : ""}
                        ${metaText ? `<span class="chapter-meta-hint">${escapeHtml(metaText)}</span>` : ""}
                      </div>
                    </div>
                    <span class="chapter-chevron" aria-hidden="true"></span>
                  </summary>
                  <div class="chapter-body">
                    ${renderQuotes(ch.quotes)}
                    ${
                      ch.details && ch.details.length
                        ? `<ul class="detail-list">${ch.details
                            .map((d) => `<li>${escapeHtml(d)}</li>`)
                            .join("")}</ul>`
                        : ""
                    }
                    ${
                      ch.observation
                        ? `<p class="story-observation"><strong>观察：</strong>${escapeHtml(ch.observation)}</p>`
                        : ""
                    }
                    ${thumbsHtml}
                  </div>
                </details>
              `;
            })
            .join("")}
        </div>
      `;
    } else {
      const questionsHtml =
        story.questions && story.questions.length
          ? `<div class="story-sub-block">
               <p class="story-sub-title">毛裤连着问的问题</p>
               <ul class="detail-list">${story.questions
                 .map((q) => `<li>${escapeHtml(q)}</li>`)
                 .join("")}</ul>
             </div>`
          : "";

      const thoughtHtml = story.kidThought
        ? `<div class="kid-thought-box"><strong>毛裤自己的判断</strong>${escapeHtml(story.kidThought)}</div>`
        : "";

      const scienceHtml =
        story.scienceFacts && story.scienceFacts.length
          ? `<details class="science-toggle">
               <summary>一起聊到的现实科学（展开 ${story.scienceFacts.length} 条）</summary>
               <ul>${story.scienceFacts.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
             </details>`
          : "";

      const detailsHtml =
        story.details && story.details.length
          ? `<ul class="detail-list">${story.details
              .map((d) => `<li>${escapeHtml(d)}</li>`)
              .join("")}</ul>`
          : "";

      const obsHtml = story.observation
        ? `<p class="story-observation"><strong>观察：</strong>${escapeHtml(story.observation)}</p>`
        : "";

      bodyHtml = `${renderQuotes(story.quotes)}${questionsHtml}${thoughtHtml}${detailsHtml}${scienceHtml}${obsHtml}`;
    }

    return `
      <article class="story-card ${story.isPlan ? "is-plan" : ""}" id="story-${escapeHtml(story.id)}">
        <div class="story-head">
          <div class="story-meta">
            <span class="story-date">${escapeHtml(story.dateRange)}</span>
            <span class="tag tag-kind-${escapeHtml(story.kind)}">${escapeHtml(story.kind)}</span>
            <span class="tag tag-time">${escapeHtml(story.theme)}</span>
          </div>
          ${
            story.realityBadge
              ? `<span class="tag tag-reality">${escapeHtml(story.realityBadge)}</span>`
              : ""
          }
        </div>
        <h3>${escapeHtml(story.title)}</h3>
        <p class="story-summary">${escapeHtml(story.summary)}</p>
        ${bodyHtml}
        ${
          story.nextStep || ideaButtons
            ? `<div class="story-next">
                 ${
                   story.nextStep
                     ? `<p class="story-next-text"><strong>下次可以继续：</strong>${escapeHtml(
                         story.nextStep
                       )}</p>`
                     : ""
                 }
                 ${ideaButtons ? `<div class="story-idea-links">${ideaButtons}</div>` : ""}
               </div>`
            : ""
        }
      </article>
    `;
  }

  function renderStories() {
    const realStories = DATA.stories.filter((s) => !s.isPlan);
    const planStories = DATA.stories.filter((s) => s.isPlan);

    document.getElementById("storiesList").innerHTML = realStories.map(renderStoryCard).join("");

    const plansSection = document.getElementById("plansSection");
    if (planStories.length) {
      plansSection.hidden = false;
      document.getElementById("plansList").innerHTML = planStories.map(renderStoryCard).join("");
    } else {
      plansSection.hidden = true;
    }
  }

  // ---------- 方块画廊 ----------
  function getFilteredArtworks() {
    if (state.seriesFilter === "全部") return DATA.artworks;
    return DATA.artworks.filter((a) => a.series === state.seriesFilter);
  }

  function renderGallery() {
    const counts = new Map();
    for (const art of DATA.artworks) {
      counts.set(art.series, (counts.get(art.series) || 0) + 1);
    }
    const seriesOptions = ["全部", ...Array.from(counts.keys())];
    const filterBox = document.getElementById("seriesFilters");
    filterBox.innerHTML = seriesOptions
      .map((opt) => {
        const count = opt === "全部" ? DATA.artworks.length : counts.get(opt) || 0;
        return `<button type="button" class="chip" data-series="${escapeHtml(opt)}" aria-pressed="${
          state.seriesFilter === opt
        }">${escapeHtml(opt)}<span class="chip-count">${count}</span></button>`;
      })
      .join("");

    const items = getFilteredArtworks();
    const grid = document.getElementById("galleryGrid");
    grid.innerHTML = items
      .map((art, idx) => {
        const featured = state.seriesFilter === "全部" && idx === 0;
        const hasStory = Boolean(art.storyId && storyMap.has(art.storyId));
        const targetId = art.chapterId ? `chapter-${art.chapterId}` : `story-${art.storyId}`;
        return `
          <article class="art-card ${featured ? "is-featured" : ""}" id="art-${escapeHtml(art.id)}">
            <button type="button" class="art-frame" data-open-art="${escapeHtml(art.id)}" aria-label="全屏查看 ${escapeHtml(
          art.title
        )}">
              <img src="${escapeHtml(featured ? (art.srcUrl || art.thumbUrl || TRANSPARENT_PX) : (art.thumbUrl || TRANSPARENT_PX))}" alt="${escapeHtml(
          art.title
        )}" loading="${idx < 2 ? "eager" : "lazy"}" width="${art.width}" height="${art.height}">
              <span class="art-zoom-hint">全屏看细节</span>
            </button>
            <div class="art-body">
              <div class="art-meta">
                <span class="art-series">${escapeHtml(art.series)}</span>
                <span>${escapeHtml(art.date)}</span>
              </div>
              <h3>${escapeHtml(art.title)}</h3>
              <p class="art-caption">${escapeHtml(art.caption)}</p>
              <div class="art-foot">
                <div class="art-tags">
                  ${(art.tags || [])
                    .map((t) => `<span class="art-tag">${escapeHtml(t)}</span>`)
                    .join("")}
                </div>
                ${
                  hasStory
                    ? `<button type="button" class="link-jump" data-jump-tab="stories" data-jump-id="${escapeHtml(
                        targetId
                      )}">看对应故事 →</button>`
                    : ""
                }
              </div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // ---------- 灯箱（支持双指缩放、拖拽平移、双击/滚轮缩放） ----------
  const lightbox = document.getElementById("lightbox");
  const lbImg = document.getElementById("lbImg");
  const lbImgWrap = document.getElementById("lbImgWrap");
  const lbZoomBtn = document.getElementById("lbZoomBtn");
  const lbJumpStoryBtn = document.getElementById("lbJumpStoryBtn");

  const MIN_ZOOM = 1;
  const MAX_ZOOM = 3.5;

  function clampLightboxPan(zoom, panX, panY) {
    if (zoom <= 1.02) return { x: 0, y: 0 };
    const wrapRect = lbImgWrap.getBoundingClientRect();
    const baseW = lbImg.offsetWidth || wrapRect.width;
    const baseH = lbImg.offsetHeight || wrapRect.height;
    const maxX = Math.max(0, (baseW * zoom - wrapRect.width) / 2 + 12);
    const maxY = Math.max(0, (baseH * zoom - wrapRect.height) / 2 + 12);
    return {
      x: clamp(panX, -maxX, maxX),
      y: clamp(panY, -maxY, maxY),
    };
  }

  function applyLightboxTransform(animate = false) {
    state.zoom = clamp(state.zoom, MIN_ZOOM, MAX_ZOOM);
    if (state.zoom <= 1.02) {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
    } else {
      const clamped = clampLightboxPan(state.zoom, state.panX, state.panY);
      state.panX = clamped.x;
      state.panY = clamped.y;
    }
    const zoomed = state.zoom > 1.02;
    lbImg.classList.toggle("is-animating", animate);
    lbImg.style.transform = zoomed
      ? `translate3d(${state.panX.toFixed(1)}px, ${state.panY.toFixed(1)}px, 0) scale(${state.zoom.toFixed(3)})`
      : "";
    lbImgWrap.classList.toggle("is-zoomed", zoomed);
    lbZoomBtn.setAttribute("aria-pressed", zoomed ? "true" : "false");
    lbZoomBtn.textContent = zoomed ? `还原 (${Math.round(state.zoom * 100)}%)` : "放大看标注";
  }

  function resetLightboxZoom(animate = false) {
    state.zoom = 1;
    state.panX = 0;
    state.panY = 0;
    applyLightboxTransform(animate);
  }

  function toggleLightboxZoom(targetScale = 2.15) {
    if (state.zoom > 1.05) {
      resetLightboxZoom(true);
    } else {
      state.zoom = targetScale;
      state.panX = 0;
      state.panY = 0;
      applyLightboxTransform(true);
    }
  }

  function openLightbox(artId) {
    const list = state.tab === "gallery" ? getFilteredArtworks() : DATA.artworks;
    const idx = list.findIndex((a) => a.id === artId);
    state.lightboxList = idx >= 0 ? list : DATA.artworks;
    state.lightboxIndex = idx >= 0 ? idx : Math.max(0, DATA.artworks.findIndex((a) => a.id === artId));
    resetLightboxZoom(false);
    updateLightbox();
    if (!lightbox.open) lightbox.showModal();
  }

  function updateLightbox() {
    const art = state.lightboxList[state.lightboxIndex];
    if (!art) return;
    const requestedId = art.id;
    lbImg.src = art.srcUrl || art.thumbUrl || TRANSPARENT_PX;
    lbImg.alt = art.title;
    if (!art.srcUrl) {
      ensureFullAsset(art)
        .then((fullUrl) => {
          const cur = state.lightboxList[state.lightboxIndex];
          if (cur && cur.id === requestedId && fullUrl) {
            lbImg.src = fullUrl;
          }
        })
        .catch(() => {});
    }
    document.getElementById("lbCounter").textContent = `${state.lightboxIndex + 1} / ${state.lightboxList.length}`;
    document.getElementById("lbTitle").textContent = art.title;
    document.getElementById("lbDate").textContent = `${art.date} · ${art.series}`;
    document.getElementById("lbText").textContent = art.caption;
    lbJumpStoryBtn.hidden = !(art.storyId && storyMap.has(art.storyId));
    applyLightboxTransform(false);
  }

  function stepLightbox(delta) {
    if (!state.lightboxList.length) return;
    resetLightboxZoom(false);
    state.lightboxIndex = (state.lightboxIndex + delta + state.lightboxList.length) % state.lightboxList.length;
    updateLightbox();
  }

  // ---------- 本机记录弹窗 ----------
  const localModal = document.getElementById("localModal");

  function renderLocalSummary() {
    const { played, starred, notes } = countLocalMarks();
    document.getElementById("localSummary").textContent =
      `当前本机记录：已标记玩过 ${played} 条 · 星标 ${starred} 条 · 随手记 ${notes} 条。`;
  }

  function exportLocalJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      source: "maoku-board",
      ...state.local,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const day = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `maoku-local-notes-${day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    document.getElementById("localNotice").textContent = "已导出本机记录 JSON。";
  }

  function importLocalJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const incoming = JSON.parse(String(reader.result || "{}"));
        if (incoming.played && typeof incoming.played === "object") {
          Object.assign(state.local.played, incoming.played);
        }
        if (incoming.starred && typeof incoming.starred === "object") {
          Object.assign(state.local.starred, incoming.starred);
        }
        if (incoming.notes && typeof incoming.notes === "object") {
          for (const [k, v] of Object.entries(incoming.notes)) {
            if (typeof v === "string" && v.trim()) state.local.notes[k] = v.trim();
          }
        }
        saveLocal();
        renderIdeas();
        renderLocalSummary();
        document.getElementById("localNotice").textContent = "导入并合并完成。";
      } catch {
        document.getElementById("localNotice").textContent = "JSON 格式有误，未能导入。";
      }
    };
    reader.readAsText(file);
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    const tabsTrack = document.querySelector(".tabs-track");
    tabsTrack.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-tab]");
      if (!btn) return;
      setTab(btn.dataset.tab);
    });

    tabsTrack.addEventListener("keydown", (e) => {
      const btn = e.target.closest("button[data-tab]");
      if (!btn) return;
      const idx = TABS.indexOf(btn.dataset.tab);
      if (idx < 0) return;

      let nextIdx = null;
      if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
      else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
      else if (e.key === "Home") nextIdx = 0;
      else if (e.key === "End") nextIdx = TABS.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        setTab(TABS[nextIdx], true, true);
      }
    });

    document.getElementById("drawIdeaBtn").addEventListener("click", drawRandomIdea);

    document.getElementById("stageFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-stage]");
      if (!btn) return;
      state.stageFilter = btn.dataset.stage;
      renderIdeas();
    });

    document.getElementById("typeFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-type]");
      if (!btn) return;
      state.typeFilter = btn.dataset.type;
      renderIdeas();
    });

    document.getElementById("seriesFilters").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-series]");
      if (!btn) return;
      state.seriesFilter = btn.dataset.series;
      renderGallery();
    });

    document.addEventListener("click", (e) => {
      const jump = e.target.closest("[data-jump-tab]");
      if (jump) {
        jumpToElement(jump.dataset.jumpTab, jump.dataset.jumpId);
        return;
      }

      const artTrigger = e.target.closest("[data-open-art]");
      if (artTrigger) {
        openLightbox(artTrigger.dataset.openArt);
        return;
      }

      const actionBtn = e.target.closest("[data-action]");
      if (!actionBtn) return;

      const action = actionBtn.dataset.action;
      const id = actionBtn.dataset.id;

      if (action === "redraw") {
        drawRandomIdea();
      } else if (action === "close-drawn") {
        state.drawnIdeaId = null;
        renderDrawnSpot();
      } else if (action === "locate-idea" && id) {
        state.stageFilter = "全部";
        state.typeFilter = "全部";
        renderIdeas();
        jumpToElement("ideas", `idea-${id}`);
      } else if (action === "toggle-played" && id) {
        state.local.played[id] = !state.local.played[id];
        if (!state.local.played[id]) delete state.local.played[id];
        saveLocal();
        renderIdeas();
        showToast(state.local.played[id] ? "已在本机标记：玩过了（仅当前浏览器）" : "已取消玩过标记");
      } else if (action === "toggle-star" && id) {
        state.local.starred[id] = !state.local.starred[id];
        if (!state.local.starred[id]) delete state.local.starred[id];
        saveLocal();
        renderIdeas();
      } else if (action === "edit-note" && id) {
        state.editingNoteId = state.editingNoteId === id ? null : id;
        renderIdeas();
        if (state.editingNoteId) {
          const input = document.querySelector(`form[data-note-form="${id}"] input`);
          if (input) input.focus();
        }
      }
    });

    document.addEventListener("submit", (e) => {
      const form = e.target.closest("form[data-note-form]");
      if (!form) return;
      e.preventDefault();
      const id = form.dataset.noteForm;
      const val = form.elements.note.value.trim();
      if (val) {
        state.local.notes[id] = val;
      } else {
        delete state.local.notes[id];
      }
      state.editingNoteId = null;
      saveLocal();
      renderIdeas();
      showToast(val ? "已保存到本机浏览器" : "已清空这条随记");
    });

    // 灯箱按钮与键盘
    document.getElementById("lbCloseBtn").addEventListener("click", () => lightbox.close());
    document.getElementById("lbPrevBtn").addEventListener("click", () => stepLightbox(-1));
    document.getElementById("lbNextBtn").addEventListener("click", () => stepLightbox(1));
    lbZoomBtn.addEventListener("click", () => toggleLightboxZoom());
    lightbox.addEventListener("close", () => resetLightboxZoom(false));

    lbJumpStoryBtn.addEventListener("click", () => {
      const art = state.lightboxList[state.lightboxIndex];
      lightbox.close();
      if (!art || !art.storyId) return;
      const targetId = art.chapterId ? `chapter-${art.chapterId}` : `story-${art.storyId}`;
      jumpToElement("stories", targetId);
    });

    document.addEventListener("keydown", (e) => {
      if (!lightbox.open) return;
      if (e.key === "ArrowLeft") stepLightbox(-1);
      else if (e.key === "ArrowRight") stepLightbox(1);
    });

    // 移动端双指缩放、单指平移/切图、双击缩放
    const gesture = {
      mode: "none",
      startDist: 0,
      startZoom: 1,
      startMidX: 0,
      startMidY: 0,
      startX: 0,
      startY: 0,
      startPanX: 0,
      startPanY: 0,
      moved: false,
      lastTapTime: 0,
      lastTapX: 0,
      lastTapY: 0,
      justTouchedAt: 0,
    };

    function touchDistance(t1, t2) {
      return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
    }

    lbImgWrap.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const [t1, t2] = e.touches;
          gesture.mode = "pinch";
          gesture.startDist = Math.max(10, touchDistance(t1, t2));
          gesture.startZoom = state.zoom;
          gesture.startMidX = (t1.clientX + t2.clientX) / 2;
          gesture.startMidY = (t1.clientY + t2.clientY) / 2;
          gesture.startPanX = state.panX;
          gesture.startPanY = state.panY;
          gesture.moved = true;
        } else if (e.touches.length === 1) {
          gesture.startX = e.touches[0].clientX;
          gesture.startY = e.touches[0].clientY;
          gesture.startPanX = state.panX;
          gesture.startPanY = state.panY;
          gesture.moved = false;
          gesture.mode = state.zoom > 1.02 ? "pan" : "swipe";
        }
      },
      { passive: false }
    );

    lbImgWrap.addEventListener(
      "touchmove",
      (e) => {
        if (gesture.mode === "pinch" && e.touches.length === 2) {
          e.preventDefault();
          const [t1, t2] = e.touches;
          const dist = touchDistance(t1, t2);
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          state.zoom = clamp(gesture.startZoom * (dist / gesture.startDist), MIN_ZOOM, MAX_ZOOM);
          state.panX = gesture.startPanX + (midX - gesture.startMidX);
          state.panY = gesture.startPanY + (midY - gesture.startMidY);
          applyLightboxTransform(false);
        } else if (gesture.mode === "pan" && e.touches.length === 1) {
          e.preventDefault();
          const dx = e.touches[0].clientX - gesture.startX;
          const dy = e.touches[0].clientY - gesture.startY;
          if (Math.hypot(dx, dy) > 6) gesture.moved = true;
          state.panX = gesture.startPanX + dx;
          state.panY = gesture.startPanY + dy;
          applyLightboxTransform(false);
        } else if (gesture.mode === "swipe" && e.touches.length === 1) {
          const dx = e.touches[0].clientX - gesture.startX;
          const dy = e.touches[0].clientY - gesture.startY;
          if (Math.hypot(dx, dy) > 8) gesture.moved = true;
        }
      },
      { passive: false }
    );

    function finishTouch(e) {
      gesture.justTouchedAt = Date.now();
      if (gesture.mode === "pinch" && e.touches.length < 2) {
        if (state.zoom < 1.08) resetLightboxZoom(true);
        gesture.mode = "none";
        return;
      }

      if (e.touches.length > 0) return;

      const touch = e.changedTouches[0];
      if (!touch) {
        gesture.mode = "none";
        return;
      }

      if (gesture.mode === "swipe") {
        const dx = touch.clientX - gesture.startX;
        const dy = touch.clientY - gesture.startY;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          stepLightbox(dx > 0 ? -1 : 1);
          gesture.lastTapTime = 0;
          gesture.mode = "none";
          return;
        }
      }

      if (!gesture.moved && (gesture.mode === "swipe" || gesture.mode === "pan")) {
        const now = Date.now();
        const closeTap =
          now - gesture.lastTapTime < 280 &&
          Math.hypot(touch.clientX - gesture.lastTapX, touch.clientY - gesture.lastTapY) < 30;
        if (closeTap) {
          toggleLightboxZoom(2.2);
          gesture.lastTapTime = 0;
        } else {
          gesture.lastTapTime = now;
          gesture.lastTapX = touch.clientX;
          gesture.lastTapY = touch.clientY;
        }
      }

      gesture.mode = "none";
    }

    lbImgWrap.addEventListener("touchend", finishTouch, { passive: true });
    lbImgWrap.addEventListener("touchcancel", finishTouch, { passive: true });

    // 桌面端拖拽平移、单击缩放、滚轮缩放
    let mouseDrag = null;
    let suppressNextClick = false;

    lbImgWrap.addEventListener("mousedown", (e) => {
      if (e.button !== 0 || state.zoom <= 1.02) return;
      mouseDrag = {
        startX: e.clientX,
        startY: e.clientY,
        startPanX: state.panX,
        startPanY: state.panY,
        moved: false,
      };
      lbImgWrap.classList.add("is-dragging");
      e.preventDefault();
    });

    window.addEventListener("mousemove", (e) => {
      if (!mouseDrag) return;
      const dx = e.clientX - mouseDrag.startX;
      const dy = e.clientY - mouseDrag.startY;
      if (Math.hypot(dx, dy) > 5) mouseDrag.moved = true;
      state.panX = mouseDrag.startPanX + dx;
      state.panY = mouseDrag.startPanY + dy;
      applyLightboxTransform(false);
    });

    window.addEventListener("mouseup", () => {
      if (!mouseDrag) return;
      if (mouseDrag.moved) suppressNextClick = true;
      mouseDrag = null;
      lbImgWrap.classList.remove("is-dragging");
    });

    lbImg.addEventListener("click", () => {
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      if (Date.now() - gesture.justTouchedAt < 400) return;
      toggleLightboxZoom(2.15);
    });

    lbImgWrap.addEventListener(
      "wheel",
      (e) => {
        if (!lightbox.open) return;
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
        state.zoom = clamp(state.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        applyLightboxTransform(false);
      },
      { passive: false }
    );

    window.addEventListener("resize", () => {
      if (lightbox.open && state.zoom > 1.02) applyLightboxTransform(false);
    });

    // 本机记录弹窗
    document.getElementById("openLocalBtn").addEventListener("click", () => {
      document.getElementById("localNotice").textContent = "";
      renderLocalSummary();
      localModal.showModal();
    });
    document.getElementById("closeLocalBtn").addEventListener("click", () => localModal.close());
    localModal.addEventListener("click", (e) => {
      if (e.target === localModal) localModal.close();
    });
    document.getElementById("exportLocalBtn").addEventListener("click", exportLocalJson);
    const importInput = document.getElementById("importFileInput");
    document.getElementById("importLocalBtn").addEventListener("click", () => importInput.click());
    importInput.addEventListener("change", () => {
      if (importInput.files && importInput.files[0]) {
        importLocalJson(importInput.files[0]);
        importInput.value = "";
      }
    });
    document.getElementById("clearLocalBtn").addEventListener("click", () => {
      if (!window.confirm("确定清空当前浏览器里所有的玩过标记、星标和随记吗？")) return;
      state.local = { played: {}, starred: {}, notes: {} };
      saveLocal();
      renderIdeas();
      renderLocalSummary();
      document.getElementById("localNotice").textContent = "已清空本机记录。";
    });
  }

  function init() {
    document.getElementById("pageTitle").textContent = DATA.meta.title;
    document.getElementById("pageSubtitle").textContent = DATA.meta.subtitle;

    const ageBadge = document.getElementById("ageBadge");
    const ageNote = (DATA.meta.ageNote || "").trim();
    if (ageNote) {
      ageBadge.textContent = ageNote;
      ageBadge.hidden = false;
    } else {
      ageBadge.textContent = "";
      ageBadge.hidden = true;
    }

    document.getElementById("footerSync").textContent = `数据同步自 Notion · ${DATA.meta.syncedAt}`;
    document.getElementById("count-ideas").textContent = String(DATA.ideas.length);
    document.getElementById("count-stories").textContent = String(DATA.stories.length);
    document.getElementById("count-gallery").textContent = String(DATA.artworks.length);

    updateLocalBadge();
    renderIdeas();
    renderStories();
    renderGallery();
    bindEvents();

    const hashTab = location.hash.replace(/^#/, "");
    setTab(TABS.includes(hashTab) ? hashTab : "ideas", false);
  }

  init();
  }
})();
