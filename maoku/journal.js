// The public layout contains no journal entries. Keep private data in this
// document only and request an image when it actually enters the viewport.
(() => {
  "use strict";

  const api = window.GaryNotionSync;
  const STORAGE_KEY = "maoku-board-local-v1";
  const byId = id => document.getElementById(id);
  const controller = new AbortController();
  const urls = new Map();
  const tasks = new Map();
  const allowed = () => !controller.signal.aborted && api?.isSignedIn();
  let localFiles, loading = 0, opened = false;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) {
      observer.unobserve(entry.target);
      loadArt(entry.target);
    }
  }, {rootMargin:"300px"});

  function clearPrivate() {
    document.documentElement.style.visibility = "hidden";
    observer.disconnect();
    controller.abort();
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    localFiles = null;
  }
  function lock() {
    clearPrivate();
    location.reload();
  }
  addEventListener("pagehide", clearPrivate);
  addEventListener("pageshow", event => { if (event.persisted) lock(); });
  byId("signOut").onclick = async () => {
    clearPrivate();
    try { await api.signOut(); } finally { location.reload(); }
  };

  function observeImages(parent) {
    parent.querySelectorAll("img[data-image]").forEach(img => observer.observe(img));
  }
  async function imageURL(slot) {
    if (!allowed()) throw Error();
    if (urls.has(slot)) return urls.get(slot);
    if (tasks.has(slot)) return tasks.get(slot);
    const task = (async () => {
      const blob = localFiles ? localFiles[slot] : await api.journalRequest(slot, controller.signal);
      if (!allowed() || !blob || !blob.size || blob.type !== "image/webp") throw Error();
      const url = URL.createObjectURL(blob);
      urls.set(slot, url);
      return url;
    })();
    tasks.set(slot, task);
    try { return await task; } finally { tasks.delete(slot); }
  }
  async function loadArt(img) {
    const slot = Number(img.dataset.image);
    try {
      const url = await imageURL(slot);
      if (img.isConnected && allowed() && slot === Number(img.dataset.image)) img.src = url;
    } catch (err) {
      if (err.status === 401 || err.status === 403) return lock();
      if (allowed() && slot === Number(img.dataset.image)) {
        img.alt = "作品暂时无法加载，点按重试";
        img.onclick = event => {
          event.stopPropagation();
          img.onclick = null;
          loadArt(img);
        };
      }
    }
  }

  // Only slice the first, stored journal record. Never extract ZIP paths,
  // evaluate scripts, or upload any part of a file selected on the device.
  async function openBackup(file) {
    const invalid = () => { throw Error("invalid journal"); };
    if (!file || file.size > 128 * 1024 * 1024) invalid();
    const header = new DataView(await file.slice(0, 45).arrayBuffer());
    const decoder = new TextDecoder();
    if (header.getUint32(0,true) !== 0x04034b50 || header.getUint16(6,true) ||
        header.getUint16(8,true) || header.getUint16(26,true) !== 11 ||
        header.getUint16(28,true) || decoder.decode(new Uint8Array(header.buffer,30,11)) !== "journal.bin") invalid();
    const end = 41 + header.getUint32(18,true);
    const length = header.getUint32(41,true);
    if (length > 2e6 || end > file.size || 45 + length > end) invalid();
    const {format,data,sizes} = JSON.parse(await file.slice(45,45+length).text());
    if (format !== "journal-1" || !Array.isArray(sizes) || sizes.length !== 2*data.artworks.length) invalid();
    let offset = 45 + length;
    const files = sizes.map(size => {
      if (!Number.isSafeInteger(size) || size <= 12 || size > 12e6 || offset + size > end) invalid();
      const image = file.slice(offset, offset + size, "image/webp");
      offset += size;
      return image;
    });
    if (offset !== end) invalid();
    return {data,files};
  }
  function showError(title, message) {
    byId("loadTitle").textContent = title;
    byId("loadMessage").textContent = message;
    byId("loadActions").hidden = false;
    byId("retryCloud").disabled = false;
    try {
      const old = JSON.parse(localStorage.getItem(STORAGE_KEY));
      byId("exportPrevious").hidden = !["played","starred","notes"].some(key => Object.keys(old?.[key] || {}).length);
    } catch { /* Storage can be unavailable in private browsing. */ }
  }
  byId("exportPrevious").onclick = () => {
    if (!allowed()) return;
    try {
      const {played,starred,notes} = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([JSON.stringify({played,starred,notes})],{type:"application/json"}));
      link.download = "maoku-local-notes.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { byId("loadMessage").textContent = "暂时无法导出本机记录，请检查浏览器存储设置。"; }
  };
  async function open(file) {
    if (!allowed() || opened) return;
    const request = ++loading;
    byId("retryCloud").disabled = true;
    byId("loadMessage").textContent = file ? "正在读取本机手账…" : "正在读取手账…";
    const slow = setTimeout(() => {
      if (request === loading && allowed() && !opened) showError("正在等待云端手账","可以继续等待，或先打开本机手账包。");
    }, 12000);
    try {
      const source = file ? await openBackup(file) : await api.journalRequest();
      if (!allowed() || request !== loading) return;
      const data = source?.data;
      if (!data?.meta || ![data.ideas,data.stories,data.artworks].every(Array.isArray) ||
          data.artworks.length > 5000 || (!file && source.ok !== true)) throw Error();
      data.artworks.forEach((art, i) => {
        art.src = i*2;
        art.thumb = i*2+1;
        art.width = Number(art.width) || 720;
        art.height = Number(art.height) || 405;
      });
      localFiles = source.files;
      render(data);
      opened = true;
      if (file) byId("footerSync").textContent = "本机手账 · " + data.meta.syncedAt;
    } catch (err) {
      if (request !== loading || !allowed()) return;
      if (err.status === 401 || err.status === 403) return lock();
      if (file) showError("没有读到手账","请重新选择完整的手账包。原有星标和随记都保留着。");
      else if (err.status === 404 || err.status === 503)
        showError("从本机打开手账","已通过账号验证。云端手账尚未就绪，你可以先打开保存在设备上的手账包。");
      else showError("暂时无法读取手账","请检查网络后重试，或打开保存在设备上的手账包。");
    } finally { clearTimeout(slow); }
  }
  byId("chooseArchive").onclick = () => byId("archiveFile").click();
  byId("archiveFile").onchange = e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) open(file);
  };
  byId("retryCloud").onclick = () => open();
  if (!allowed()) {
    byId("loadMessage").textContent = "请从手账入口重新登录。";
    return;
  }
  open();

  function render(DATA) {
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
                              <img data-image="${art.thumb}" alt="${escapeHtml(art.title)}" loading="lazy" width="720" height="405">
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

        const storyThumbs = (story.artworkIds || [])
          .map((aid) => artMap.get(aid))
          .filter(Boolean);
        const storyThumbsHtml = storyThumbs.length
          ? `<div class="chapter-thumbs">
              ${storyThumbs
                .map(
                  (art) => `
                    <button type="button" class="thumb-btn" data-open-art="${escapeHtml(art.id)}">
                      <img data-image="${art.thumb}" alt="${escapeHtml(art.title)}" loading="lazy" width="720" height="405">
                      <span>${escapeHtml(art.title)}</span>
                    </button>
                  `
                )
                .join("")}
            </div>`
          : "";

        bodyHtml = `${renderQuotes(story.quotes)}${questionsHtml}${thoughtHtml}${detailsHtml}${scienceHtml}${obsHtml}${storyThumbsHtml}`;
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
                <img data-image="${featured ? art.src : art.thumb}" alt="${escapeHtml(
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
      lbImg.removeAttribute("src");
      lbImg.dataset.image = art.src;
      loadArt(lbImg);
      lbImg.alt = art.title;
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
            for (const [id, flag] of Object.entries(incoming.played)) if (ideaMap.has(id) && typeof flag === "boolean") state.local.played[id] = flag;
          }
          if (incoming.starred && typeof incoming.starred === "object") {
            for (const [id, flag] of Object.entries(incoming.starred)) if (ideaMap.has(id) && typeof flag === "boolean") state.local.starred[id] = flag;
          }
          if (incoming.notes && typeof incoming.notes === "object") {
            for (const [k, v] of Object.entries(incoming.notes)) {
              if (ideaMap.has(k) && typeof v === "string" && v.trim()) state.local.notes[k] = v.trim();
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
        observeImages(document.getElementById("galleryGrid"));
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
      document.getElementById("pageSubtitle").textContent = "个人手账 · 金点子、成长记录和方块画";

      const ageBadge = document.getElementById("ageBadge");
      const ageNote = (DATA.meta.ageNote || "").trim();
      if (ageNote) {
        ageBadge.textContent = ageNote;
        ageBadge.hidden = false;
      } else {
        ageBadge.textContent = "";
        ageBadge.hidden = true;
      }

      document.getElementById("footerSync").textContent = `Notion 快照 · ${DATA.meta.syncedAt}`;
      document.getElementById("count-ideas").textContent = String(DATA.ideas.length);
      document.getElementById("count-stories").textContent = String(DATA.stories.length);
      document.getElementById("count-gallery").textContent = String(DATA.artworks.length);

      updateLocalBadge();
      renderIdeas();
      renderStories();
      renderGallery();
      bindEvents();
      observeImages(document);

      const hashTab = location.hash.replace(/^#/, "");
      setTab(TABS.includes(hashTab) ? hashTab : "ideas", false);
      document.body.classList.remove('journal-wait');
      document.getElementById('journalLoad').hidden = true;
    }

    init();
  }
})();
