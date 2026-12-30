(() => {
  'use strict';

  const DATA = window.BOOKS_DATA;
  if (!DATA || !Array.isArray(DATA.books)) {
    document.body.innerHTML = '<main style="padding:40px;font-family:sans-serif">数据文件 books/data.js 未加载，请先运行 <code>node books/build-data.mjs</code>。</main>';
    return;
  }

  const STORAGE_KEY = 'gary.reading-library.v1';
  const THEME_KEY = 'gary.reading-library.theme';
  const PAGE_SIZE = 24;
  const REVIEW_MAX = 12000;

  const STATUS_META = {
    read: { label: '已读', cls: 'is-read' },
    reading: { label: '在读', cls: 'is-reading' },
    want: { label: '想读', cls: 'is-want' },
    paused: { label: '搁置', cls: 'is-paused' },
    unknown: { label: '待表态', cls: '' },
  };

  const RATING_PRESETS = [10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5];

  const PARTITIONS = DATA.partitions || [];
  const PARTITION_MAP = new Map(PARTITIONS.map((p) => [p.id, p]));

  // ==================== App State ====================
  const state = {
    view: 'library',
    libraryFilter: {
      query: '',
      partition: 'all',
      status: 'all',
      tag: '',
      sort: 'default',
      limit: PAGE_SIZE,
    },
    recommend: {
      selectedTags: new Set(),
      pool: 'all', // all | library | discovery
      mode: 'any', // any | all
      minScore: 0,
      activePreset: '',
    },
    notesFilter: {
      query: '',
      partition: '',
      likedOnly: false,
      sort: 'updated_desc',
    },
    shelfFilter: 'all', // all | unknown | read | favorite
    localStore: loadLocalStore(),
    notionSync: {
      loaded: false,
      syncedAt: '',
      records: {},
      extraBooks: [],
    },
    popoverBookId: null,
    activeModalBookId: null,
    activeModalIsDiscovery: false,
    backfillMode: false,
  };

  // ==================== Helpers ====================
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeTitle(t) {
    return String(t || '').trim().toLowerCase().replace(/[\s·・:：\-—《》()（）]/g, '');
  }

  function parseTimestamp(ts) {
    if (!ts) return 0;
    const n = Date.parse(String(ts).replace(' ', 'T'));
    return Number.isFinite(n) ? n : 0;
  }

  function formatCount(n) {
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, '')}万人`;
    return `${n.toLocaleString('zh-CN')}人`;
  }

  function formatDateShort(iso) {
    if (!iso) return '';
    const d = new Date(String(iso).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatScore(n) {
    if (n === null || n === undefined || n === '' || Number.isNaN(Number(n))) return '';
    const v = Math.round(Number(n) * 10) / 10;
    return Number.isInteger(v) ? `${v}.0` : String(v);
  }

  function shelfSortKey(shelf) {
    const s = String(shelf || '').trim().toUpperCase();
    if (!s) return 'ZZ999';
    const m = s.match(/^([A-Z])\s*(\d+)/);
    if (!m) return `Z${s}`;
    return `${m[1]}${m[2].padStart(3, '0')}${s}`;
  }

  function getTone(partition) {
    return PARTITION_MAP.get(partition)?.tone || 'indigo';
  }

  function getPrimaryAuthor(author) {
    return String(author || '').split(/[\/／、,，]/)[0].trim();
  }

  function showToast(msg) {
    if (window.GaryNotionSync.hasStorageError()) msg = "本机存储失败，请在离开前导出记录";
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = msg;
    region.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2600);
  }

  // ==================== Storage & 3-Layer Merge ====================
  function loadLocalStore() {
    try {
      const raw = window.GaryNotionSync.readStored(STORAGE_KEY);
      if (!raw) return { version: 1, records: {}, customBooks: [] };
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        records: parsed && typeof parsed.records === 'object' && parsed.records ? parsed.records : {},
        customBooks: Array.isArray(parsed?.customBooks) ? parsed.customBooks : [],
      };
    } catch {
      return { version: 1, records: {}, customBooks: [] };
    }
  }

  function saveLocalStore() {
    try {
      window.GaryNotionSync.saveStored(STORAGE_KEY, JSON.stringify(state.localStore));
    } catch {
      showToast('浏览器本地存储已满，请先导出 JSON 备份');
    }
  }

  function getAllLibraryBooks() {
    const base = DATA.books.slice();
    const seenIds = new Set(base.map((b) => b.id));
    const seenNotion = new Set(base.map((b) => b.notionId).filter(Boolean));


    for (const eb of state.notionSync.extraBooks || []) {
      if (!eb || !eb.title) continue;
      if (seenIds.has(eb.id) || (eb.notionId && seenNotion.has(eb.notionId))) {
        continue;
      }
      seenIds.add(eb.id);
      if (eb.notionId) seenNotion.add(eb.notionId);
      base.push(eb);
    }

    for (const cb of state.localStore.customBooks || []) {
      if (!cb || !cb.title) continue;
      if (seenIds.has(cb.id)) continue;
      seenIds.add(cb.id);
      base.push(cb);
    }

    return base;
  }

  function getBookEffective(book) {
    const init = book.initialRecord || {
      status: 'unknown',
      preference: '',
      favorite: false,
      rating: null,
      progress: 0,
      progressText: '',
      review: '',
      reason: '',
      nextStep: '',
      startDate: '',
      endDate: '',
      lastExperienceDate: '',
      updated: '',
    };
    const notionRec = state.notionSync.records[book.id] || (book.notionId ? state.notionSync.records[book.notionId] : null);
    const localRec = state.localStore.records[book.id];

    let rec = { startDate: '', endDate: '', lastExperienceDate: '', ...init };
    let tags = Array.isArray(book.tags) ? book.tags.slice() : [];
    let shelf = book.shelf || '';
    let collectionSources = Array.isArray(book.collectionSources) ? book.collectionSources.slice() : [];
    let versionScope = book.versionScope || '';
    let ratings = book.ratings ? { ...book.ratings } : {};
    let links = Array.isArray(book.links) ? book.links.slice() : [];
    let summary = book.summary || '';
    let cover = book.cover || '';

    if (notionRec) {
      rec = {
        status: notionRec.status || rec.status,
        preference: notionRec.preference !== undefined ? notionRec.preference : rec.preference,
        favorite: typeof notionRec.favorite === 'boolean' ? notionRec.favorite : notionRec.preference === '喜欢',
        rating: notionRec.rating !== undefined ? notionRec.rating : rec.rating,
        progress: typeof notionRec.progress === 'number' ? notionRec.progress : rec.progress,
        progressText: notionRec.progressText !== undefined ? notionRec.progressText : rec.progressText,
        review: notionRec.review !== undefined ? notionRec.review : rec.review,
        reason: notionRec.reason !== undefined ? notionRec.reason : rec.reason,
        nextStep: notionRec.nextStep !== undefined ? notionRec.nextStep : rec.nextStep,
        startDate: notionRec.startDate !== undefined ? notionRec.startDate : (rec.startDate || ''),
        endDate: notionRec.endDate !== undefined ? notionRec.endDate : (rec.endDate || ''),
        lastExperienceDate: notionRec.lastExperienceDate !== undefined ? notionRec.lastExperienceDate : (rec.lastExperienceDate || ''),
        updated: notionRec.updated || rec.updated,
      };
      if (Array.isArray(notionRec.tags) && notionRec.tags.length > 0) {
        tags = Array.from(new Set([...notionRec.tags, ...tags])).slice(0, 5);
      }
      if (notionRec.shelf) shelf = notionRec.shelf;
      if (Array.isArray(notionRec.collectionSources) && notionRec.collectionSources.length > 0) {
        collectionSources = notionRec.collectionSources.slice();
      }
      if (notionRec.versionScope) versionScope = notionRec.versionScope;
      if (notionRec.summary && !summary) summary = notionRec.summary;
      if (notionRec.cover && !cover) cover = notionRec.cover;
      if (notionRec.ratings) {
        ratings = { ...ratings, ...notionRec.ratings };
      }
      if (notionRec.ratingSourceUrl && !links.some((l) => l.url === notionRec.ratingSourceUrl)) {
        links.unshift({ label: '评分出处', url: notionRec.ratingSourceUrl, kind: 'douban' });
      }
      if (notionRec.pageId && !links.some((l) => l.kind === 'notion')) {
        const cleanPageId = String(notionRec.pageId).replace(/-/g, '').trim();
        if (cleanPageId) {
          links.push({ label: 'Notion 原页', url: `https://app.notion.com/p/${cleanPageId}`, kind: 'notion' });
        }
      }
    }

    let isLocalOverride = false;
    if (localRec) {
      const localTs = parseTimestamp(localRec.updated);
      const notionTs = parseTimestamp(notionRec?.updated);
      if (!notionRec || localTs >= notionTs) {
        rec = {
          ...rec,
          ...localRec,
          favorite: typeof localRec.favorite === 'boolean' ? localRec.favorite : localRec.preference === '喜欢',
        };
        isLocalOverride = true;
      }
    }

    if (!window.GaryNotionSync.journalReady()) {
      rec.reason = rec.review = '';
    } else if (isLocalOverride && typeof localRec.shelf === 'string') {
      shelf = localRec.shelf;
    }
    return {
      ...book,
      cover,
      tags,
      shelf,
      collectionSources,
      versionScope,
      summary,
      ratings,
      links,
      record: rec,
      isLocalOverride,
      inLibrary: true,
    };
  }

  function getMergedLibrary() {
    return getAllLibraryBooks().map(getBookEffective);
  }

  function buildExternalRatingMeta(book) {
    const parts = [];
    let sourceUrl = '';
    if (book?.ratings?.douban?.score != null) {
      const cnt = book.ratings.douban.count ? `（${book.ratings.douban.count}人）` : '';
      parts.push(`豆瓣 ${book.ratings.douban.score}${cnt}`);
      if (book.ratings.douban.url) sourceUrl = book.ratings.douban.url;
    }
    if (book?.ratings?.goodreads?.score != null) {
      const cnt = book.ratings.goodreads.count ? `（${book.ratings.goodreads.count}人）` : '';
      parts.push(`Goodreads ${book.ratings.goodreads.score}${cnt}`);
      if (!sourceUrl && book.ratings.goodreads.url) sourceUrl = book.ratings.goodreads.url;
    }
    return { externalRatingsText: parts.join(' / '), ratingSourceUrl: sourceUrl };
  }

  function todayLocalIso() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function chapterNote(value) {
    return String(value || '').replace(/^\d{1,3}\s*%\s*(?:[·|｜,，]\s*)?/, '').trim();
  }

  function updateBookRecord(bookId, rawPatch) {
    const all = getAllLibraryBooks();
    const book = all.find((b) => b.id === bookId);
    if (!book) return;
    const current = getBookEffective(book).record;
    const patch = { ...rawPatch };
    if ('progress' in patch || 'progressText' in patch) {
      const text = patch.progressText ?? current.progressText;
      const pct = patch.progress || Number(patch.progressText?.match(/^(\d{1,3})\s*%/)?.[1] || 0);
      patch.progress = patch.status === 'read' ? 100 : Math.min(100, Math.round(pct));
      if (patch.progress === 100 && patch.status === 'reading') patch.status = 'read';
      if (patch.progress > 0 && ['unknown','want'].includes(patch.status)) {
        patch.status = patch.progress === 100 ? 'read' : 'reading';
      }
      patch.progressText = [patch.progress ? patch.progress + '%' : '', chapterNote(text)].filter(Boolean).join(' · ');
      if (!state.backfillMode && patch.status === 'reading' && patch.progress !== current.progress) {
        patch.lastExperienceDate = todayLocalIso();
      }
    }

    // P1-7: auto-record 开始日期 (on -> reading, if empty) and 结束日期 (on -> read, if empty), unless backfillMode is on
    if (!state.backfillMode) {
      if (patch.status === 'reading' && !Object.hasOwn(patch, 'startDate') && !current.startDate) {
        patch.startDate = todayLocalIso();
      }
      if (patch.status === 'read' && !Object.hasOwn(patch, 'endDate') && !current.endDate) {
        patch.endDate = todayLocalIso();
        if (!Object.hasOwn(patch, 'lastExperienceDate')) {
          patch.lastExperienceDate = patch.endDate;
        }
      }
    }

    const next = {
      ...current,
      ...patch,
      updated: new Date().toISOString(),
    };
    if (patch.preference !== undefined) {
      next.favorite = patch.preference === '喜欢';
    } else if (patch.favorite !== undefined) {
      next.preference = patch.favorite ? '喜欢' : (current.preference === '喜欢' ? '' : current.preference);
    }
    if (next.status === 'read' && !next.progress) {
      next.progress = 100;
    }
    const {review: privateReview, reason: privateReason, ...publicRecord} = next;
    state.localStore.records[bookId] = window.GaryNotionSync.journalReady() ? next : publicRecord;
    const live = state.notionSync.records[bookId];
    if (live && window.GaryNotionSync.journalReady()) {
      if ('review' in patch) live.review = privateReview;
      if ('reason' in patch) live.reason = privateReason;
    }
    saveLocalStore();
    renderAll();

    const remotePatch = { ...patch };
    if (patch.preference !== undefined) remotePatch.preference = next.preference;
    else if (patch.favorite !== undefined) remotePatch.favorite = next.favorite;
    const before = {};
    for (const k of Object.keys(remotePatch)) {
      if (Object.hasOwn(current, k)) before[k] = current[k];
    }
    const pageId = state.notionSync.records[book.id]?.pageId || book.notionId || '';
    const ext = buildExternalRatingMeta(book);
    window.GaryNotionSync?.push('books', {
      id: book.id,
      pageId,
      title: book.title,
      en: book.en || '',
      createIfMissing: Boolean(book.isCustom),
      item: book.isCustom
        ? {
            id: book.id,
            title: book.title,
            en: book.en || '',
            author: book.author,
            year: book.year,
            partition: book.partition,
            tags: book.tags,
            summary: book.summary,
            ...ext,
          }
        : undefined,
      patch: remotePatch,
      before,
    });
  }

  function addDiscoveryToLibrary(discoveryId) {
    const item = (DATA.discoveryPool || []).find((d) => d.id === discoveryId);
    if (!item) return;
    const existing = getAllLibraryBooks().find((b) => normalizeTitle(b.title) === normalizeTitle(item.title));
    if (existing) {
      updateBookRecord(existing.id, { status: 'want' });
      showToast(`《${existing.title}》已在书库中，已标为「想读」`);
      return existing.id;
    }
    const newId = `custom-${item.id.replace(/^rec-/, '')}`;
    const newBook = {
      id: newId,
      notionId: '',
      title: item.title,
      en: item.en || '',
      author: item.author,
      year: item.year,
      partition: item.partition,
      tags: item.tags.slice(),
      series: '',
      volume: null,
      shelf: '',
      collectionSources: [],
      versionScope: '',
      summary: item.summary,
      ratings: item.ratings || {},
      links: (item.links || []).slice(),
      cover: item.cover || '',
      match: null,
      isCustom: true,
      initialRecord: {
        status: 'want',
        preference: '',
        favorite: false,
        rating: null,
        progress: 0,
        progressText: '',
        review: '',
        reason: '',
        nextStep: '',
        updated: new Date().toISOString(),
      },
    };
    state.localStore.customBooks.push(newBook);
    state.localStore.records[newId] = { ...newBook.initialRecord };
    saveLocalStore();
    renderAll();

    const ext = buildExternalRatingMeta(newBook);
    const coverAbs = newBook.cover && /^https?:|^(\.|\/)/i.test(newBook.cover)
      ? (() => { try { return new URL(newBook.cover, window.location.href).href; } catch { return ''; } })()
      : '';
    window.GaryNotionSync?.create('books', {
      id: newId,
      title: newBook.title,
      en: newBook.en,
      item: {
        id: newId,
        title: newBook.title,
        en: newBook.en,
        author: newBook.author,
        year: newBook.year,
        partition: newBook.partition,
        tags: newBook.tags,
        summary: newBook.summary,
        status: 'want',
        coverUrl: coverAbs && !coverAbs.startsWith('https://marsind7.github.io/') ? coverAbs : '',
        ...ext,
      },
    });

    showToast(`已将《${item.title}》加入书库并标为「想读」`);
    return newId;
  }

  // ==================== Notion Live Fetch ====================
  function applyNotionPayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    state.notionSync = {
      loaded: true,
      syncedAt: payload.syncedAt || '',
      records: payload.records || {},
      extraBooks: Array.isArray(payload.extraBooks) ? payload.extraBooks : [],
    };
    renderAll();
  }

  async function fetchNotionSync() {
    try {
      const resp = await fetch('./notion-library.json', { cache: 'no-cache' });
      if (!resp.ok) return;
      const payload = await resp.json();
      if (!window.GaryNotionSync.journalReady()) applyNotionPayload(payload);
    } catch {
      // Offline or file:// preview cleanly stays on static snapshot + localStorage
    }
  }

  // ==================== Theme ====================
  function initTheme() {
    let theme = 'light';
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        theme = saved;
      }
    } catch {
      // ignore
    }
    applyTheme(theme, false);
  }

  function applyTheme(theme, persist = true) {
    document.documentElement.dataset.theme = theme;
    const icon = document.getElementById('themeIcon');
    const btn = document.getElementById('btnThemeToggle');
    if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
    if (btn) {
      btn.title = theme === 'dark' ? '切换到温暖纸感浅色模式' : '切换到深夜低眩光暗色模式';
      btn.setAttribute('aria-label', btn.title);
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // ignore
      }
    }
  }

  // ==================== Cover & Rating Badge Markup ====================
  function renderJacketHtml(book, clickable = true) {
    const tone = getTone(book.partition);
    const partitionShort = PARTITION_MAP.get(book.partition)?.short || book.partition;
    const yearStr = book.year ? String(book.year) : '';
    const authorShort = getPrimaryAuthor(book.author);
    const typoHtml = `
      <div class="jacket-typo">
        <div class="jacket-typo-title">${esc(book.title)}</div>
        <div class="jacket-obi">
          <div class="jacket-obi-author">${esc(authorShort)}</div>
          <div class="jacket-obi-meta">${esc(partitionShort)}${yearStr ? ' · ' + esc(yearStr) : ''}</div>
        </div>
      </div>
    `;
    const privateCoverName = window.GaryPrivateCatalog?.extractCoverName?.(book.cover) || '';
    const inner = privateCoverName
      ? `<img data-private-cover="${esc(privateCoverName)}" alt="${esc(book.title)} 封面" data-fallback-jacket="1"><div class="jacket-fallback" hidden>${typoHtml}</div>`
      : book.cover
        ? `<img src="${esc(book.cover)}" alt="${esc(book.title)} 封面" loading="lazy" data-fallback-jacket="1"><div class="jacket-fallback" hidden>${typoHtml}</div>`
        : typoHtml;
    const attr = clickable ? `data-open-detail="${esc(book.id)}" data-is-discovery="${book.inLibrary === false ? '1' : '0'}"` : '';
    return `<div class="book-jacket" ${attr} title="查看《${esc(book.title)}》详情">${inner}</div>`;
  }

  function bindJacketFallbacks(root) {
    root.querySelectorAll('img[data-fallback-jacket]').forEach((img) => {
      img.addEventListener('error', () => {
        const fb = img.nextElementSibling;
        img.remove();
        if (fb) fb.hidden = false;
      }, { once: true });
    });
    window.GaryPrivateCatalog?.observeCovers?.(root);
  }

  function renderExternalRatingsHtml(book) {
    const db = book.ratings?.douban;
    const gr = book.ratings?.goodreads;
    const parts = [];
    if (db && typeof db.score === 'number') {
      const cnt = db.count ? ` · ${formatCount(db.count)}` : '';
      const badge = db.badge ? ` · ${db.badge}` : '';
      const tip = `豆瓣评分 ${db.score.toFixed(1)}${cnt}${badge}（快照 ${db.date || DATA.meta.ratingSnapshot}），点击打开豆瓣读书页`;
      parts.push(
        `<a class="score-pill score-douban" href="${esc(db.url)}" target="_blank" rel="noopener noreferrer" title="${esc(tip)}" data-stop-card="1">豆瓣 ${db.score.toFixed(1)}</a>`
      );
    } else {
      const searchLink = (book.links || []).find((l) => l.kind === 'douban');
      if (searchLink) {
        parts.push(
          `<a class="score-pill score-unrated" href="${esc(searchLink.url)}" target="_blank" rel="noopener noreferrer" title="豆瓣暂无单一版本评分，点击打开豆瓣搜索" data-stop-card="1">暂无评分 ↗</a>`
        );
      } else {
        parts.push(`<span class="score-pill score-unrated">暂无评分</span>`);
      }
    }
    if (gr && typeof gr.score === 'number') {
      const cnt = gr.count ? ` · ${formatCount(gr.count)}` : '';
      parts.push(
        `<a class="score-pill score-goodreads" href="${esc(gr.url)}" target="_blank" rel="noopener noreferrer" title="Goodreads ${gr.score.toFixed(2)}/5${cnt}" data-stop-card="1">GR ${gr.score.toFixed(2)}</a>`
      );
    }
    return `<div class="rating-badges">${parts.join('')}</div>`;
  }

  // ==================== View Routing ====================
  function setView(viewName, updateHash = true) {
    const valid = ['library', 'recommend', 'notes', 'shelf'];
    const target = valid.includes(viewName) ? viewName : 'library';
    state.view = target;
    document.querySelectorAll('.nav-tab').forEach((tab) => {
      const active = tab.dataset.view === target;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.view-section').forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.viewPanel === target);
    });
    closeRatingPopover();
    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
    if (target === 'recommend') renderRecommendView();
    if (target === 'notes') renderNotesView();
    if (target === 'shelf') renderShelfView();
  }

  // ==================== Stats & Header Sync ====================
  function renderHeaderAndStats(books) {
    const total = books.length;
    const readCount = books.filter((b) => b.record.status === 'read').length;
    const readingBooks = books.filter(b => b.record.status === 'reading').sort((a, b) =>
      parseTimestamp(b.record.lastExperienceDate || b.record.updated) - parseTimestamp(a.record.lastExperienceDate || a.record.updated) ||
      parseTimestamp(b.record.updated) - parseTimestamp(a.record.updated));
    const favCount = books.filter((b) => b.record.favorite).length;
    const shelfCount = books.filter((b) => b.shelf).length;
    const notedCount = books.filter((b) => (b.record.review || '').trim() || (b.record.reason || '').trim()).length;

    document.getElementById('tabCountLibrary').textContent = String(total);
    document.getElementById('tabCountRecommend').textContent = String(buildCandidatePool(books, buildTasteProfile(books)).length);
    document.getElementById('tabCountNotes').textContent = String(notedCount);
    document.getElementById('tabCountShelf').textContent = String(shelfCount);
    document.getElementById('brandSub').textContent = `${total} 本藏书 · 豆瓣口碑与双池推书`;

    document.getElementById('statValAll').textContent = String(total);
    document.getElementById('statValRead').textContent = String(readCount);
    document.getElementById('statSubRead').textContent = total ? `占比 ${Math.round((readCount / total) * 100)}%` : '0%';
    document.getElementById('statValReading').textContent = String(readingBooks.length);
    document.getElementById('statValFavorite').textContent = String(favCount);
    document.getElementById('statValShelf').textContent = String(shelfCount);
    document.getElementById('statValNoted').textContent = String(notedCount);

    // Highlight active stat card
    const currentStatus = state.libraryFilter.status;
    document.querySelectorAll('.stat-cell').forEach((cell) => {
      cell.classList.toggle('is-selected', cell.dataset.statFilter === currentStatus);
    });

    // Continue reading shortcut
    const readingCard = document.getElementById('btnContinueReading');
    const readingTitleEl = document.getElementById('readingShortcutTitle');
    const readingMetaEl = document.getElementById('readingShortcutMeta');
    const currentReading = readingBooks[0] || books.find((b) => b.record.status === 'want');
    if (!currentReading && readingCard) {
      delete readingCard.dataset.bookId;
      readingCard.querySelector('.shortcut-kicker').textContent = '书库';
      readingTitleEl.textContent = '从书库选一本';
      readingMetaEl.textContent = '标为在读，之后可从这里继续 →';
    }
    if (currentReading && readingCard) {
      readingCard.dataset.bookId = currentReading.id;
      const kicker = readingCard.querySelector('.shortcut-kicker');
      if (kicker) kicker.textContent = currentReading.record.status === 'reading' ? '正在读' : '下一本想读';
      readingTitleEl.textContent = `《${currentReading.title}》`;
      const prog = currentReading.record.progressText || (currentReading.record.progress ? `已读 ${currentReading.record.progress}%` : '点击打开详情与进度记录');
      readingMetaEl.textContent = `${currentReading.author} · ${prog} →`;
    }

    // Sync indicator
    const syncDot = document.getElementById('syncDot');
    const heroSyncTag = document.getElementById('heroSyncTag');
    const footerNote = document.getElementById('footerSyncNote');
    if (state.notionSync.loaded) {
      syncDot.classList.add('is-live');
      const shortDate = state.notionSync.syncedAt ? state.notionSync.syncedAt.slice(0, 16).replace('T', ' ') + ' UTC' : '已连接';
      heroSyncTag.textContent = `Notion 已同步 · ${shortDate}`;
      footerNote.textContent = `最近 Notion 同步：${shortDate}；本机改动即时存入 localStorage 并按时间戳合并。`;
    } else {
      syncDot.classList.remove('is-live');
      heroSyncTag.textContent = `评分快照 · ${DATA.meta.ratingSnapshot}`;
    }
  }

  // ==================== View 1: Library Filter & Render ====================
  function populateSelectControls() {
    const tagSel = document.getElementById('tagSelect');
    const notesPartSel = document.getElementById('notesPartitionSelect');
    const addPartSel = document.getElementById('addBookPartition');

    if (tagSel && tagSel.options.length <= 1) {
      for (const p of PARTITIONS) {
        const grp = document.createElement('optgroup');
        grp.label = p.label;
        for (const tag of p.tags) {
          const opt = document.createElement('option');
          opt.value = tag;
          opt.textContent = tag;
          grp.appendChild(opt);
        }
        tagSel.appendChild(grp);
      }
    }

    if (notesPartSel && notesPartSel.options.length <= 1) {
      for (const p of PARTITIONS) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.label;
        notesPartSel.appendChild(opt);
      }
    }

    if (addPartSel && addPartSel.options.length === 0) {
      for (const p of PARTITIONS) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.label;
        addPartSel.appendChild(opt);
      }
    }
  }

  function renderPartitionPills(books) {
    const container = document.getElementById('partitionPills');
    if (!container) return;
    const counts = new Map();
    for (const b of books) {
      counts.set(b.partition, (counts.get(b.partition) || 0) + 1);
    }
    const items = [
      { id: 'all', label: '全部分区', count: books.length, tone: '' },
      ...PARTITIONS.map((p) => ({
        id: p.id,
        label: p.short,
        count: counts.get(p.id) || 0,
        tone: p.tone,
      })),
    ];
    container.innerHTML = items.map((item) => {
      const active = state.libraryFilter.partition === item.id;
      const dot = item.tone ? `<span class="pill-dot" style="background:var(--tone-${item.tone})"></span>` : '';
      return `<button type="button" class="filter-pill ${active ? 'is-active' : ''}" data-partition="${esc(item.id)}">${dot}${esc(item.label)} <span class="pill-num">${item.count}</span></button>`;
    }).join('');
  }

  function getFilteredLibrary(books) {
    const f = state.libraryFilter;
    const q = f.query.trim().toLowerCase();

    const filtered = books.filter((b) => {
      if (f.partition !== 'all' && b.partition !== f.partition) return false;
      if (f.tag && !b.tags.includes(f.tag)) return false;

      if (f.status === 'favorite') {
        if (!b.record.favorite) return false;
      } else if (f.status === 'shelf') {
        if (!b.shelf) return false;
      } else if (f.status === 'noted') {
        if (!(b.record.review || '').trim() && !(b.record.reason || '').trim()) return false;
      } else if (f.status !== 'all') {
        if (b.record.status !== f.status) return false;
      }

      if (q) {
        const hay = [
          b.title, b.en, b.author, b.series, b.shelf, b.partition,
          b.summary, b.record.review, b.record.reason, ...(b.tags || []),
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sortMode = f.sort;
    filtered.sort((a, b) => {
      const da = a.ratings?.douban?.score ?? -1;
      const db = b.ratings?.douban?.score ?? -1;
      const pa = typeof a.record.rating === 'number' ? a.record.rating : -1;
      const pb = typeof b.record.rating === 'number' ? b.record.rating : -1;

      if (sortMode === 'douban_desc') {
        if (db !== da) return db - da;
        return (b.ratings?.douban?.count || 0) - (a.ratings?.douban?.count || 0);
      }
      if (sortMode === 'personal_desc') {
        if (pb !== pa) return pb - pa;
        if (b.record.favorite !== a.record.favorite) return b.record.favorite ? 1 : -1;
        return db - da;
      }
      if (sortMode === 'year_desc') {
        return (b.year || 0) - (a.year || 0);
      }
      if (sortMode === 'shelf_asc') {
        return shelfSortKey(a.shelf).localeCompare(shelfSortKey(b.shelf));
      }
      if (sortMode === 'title_asc') {
        return a.title.localeCompare(b.title, 'zh-CN');
      }

      // Default: reading first -> favorite / personal rated -> read -> Douban score
      const rankStatus = (book) => {
        if (book.record.status === 'reading') return 4;
        if (book.record.favorite || (typeof book.record.rating === 'number' && book.record.rating >= 8)) return 3;
        if (book.record.status === 'want') return 2;
        if (book.record.status === 'read') return 1;
        return 0;
      };
      const ra = rankStatus(a);
      const rb = rankStatus(b);
      if (rb !== ra) return rb - ra;
      if (db !== da) return db - da;
      return a.title.localeCompare(b.title, 'zh-CN');
    });

    return filtered;
  }

  function renderLibraryCard(book) {
    const tone = getTone(book.partition);
    const st = STATUS_META[book.record.status] || STATUS_META.unknown;
    const isRead = book.record.status === 'read';
    const isFav = !!book.record.favorite;
    const hasPersonalScore = typeof book.record.rating === 'number';
    const noteText = (book.record.review || '').trim() || (book.record.reason || '').trim();
    const noteLabel = (book.record.review || '').trim() ? '读后感' : '喜好理由';
    const doubanLink = (book.links || []).find((l) => l.kind === 'douban');

    const statusBtnLabel = isRead
      ? '✓ 已读'
      : book.record.status === 'reading'
        ? '在读 · 标已读'
        : book.record.status === 'want'
          ? '想读 · 标已读'
          : book.record.status === 'paused'
            ? '搁置 · 标已读'
            : '标为已读';

    return `
      <article class="book-card tone-${tone}" data-book-id="${esc(book.id)}">
        <div class="book-card-main">
          <div class="jacket-col">
            ${renderJacketHtml(book, true)}
            ${book.shelf ? `<span class="shelf-tag" title="实体书架编号 ${esc(book.shelf)}">架 ${esc(book.shelf)}</span>` : ''}
          </div>
          <div class="book-info">
            <div class="book-top-meta">
              <span class="partition-badge tone-${tone}">${esc(PARTITION_MAP.get(book.partition)?.short || book.partition)}</span>
              ${renderExternalRatingsHtml(book)}
            </div>
            <button type="button" class="book-title-btn" data-open-detail="${esc(book.id)}" data-is-discovery="0">${esc(book.title)}</button>
            <div class="book-author-line">
              <span>${esc(book.author)}</span>
              ${book.year ? `<span>· ${book.year}</span>` : ''}
              ${book.series ? `<span class="series-chip">${esc(book.series)}${book.volume ? ' #' + book.volume : ''}</span>` : ''}
            </div>
            ${book.summary ? `<p class="book-summary">${esc(book.summary)}</p>` : ''}
            <div class="book-tags">
              ${(book.tags || []).slice(0, 4).map((t) => `<button type="button" class="tag-chip ${state.libraryFilter.tag === t ? 'is-matched' : ''}" data-filter-tag="${esc(t)}" title="按「${esc(t)}」筛选同类书">${esc(t)}</button>`).join('')}
            </div>
          </div>
        </div>

        ${noteText ? `
          <div class="card-note-excerpt" data-open-detail="${esc(book.id)}" data-is-discovery="0" data-focus-review="1" title="点击编辑感想">
            <span class="note-kicker">${noteLabel}</span>${esc(noteText)}
          </div>
        ` : ''}

        <div class="card-actions">
          <div class="card-actions-left">
            <button type="button" class="qa-btn qa-status ${st.cls}" data-quick-read="${esc(book.id)}" title="${isRead ? '点击取消已读状态' : '一键标记为已读'}">
              ${statusBtnLabel}
            </button>
            <button type="button" class="qa-btn qa-fav ${isFav ? 'is-active' : ''}" data-quick-fav="${esc(book.id)}" aria-pressed="${isFav ? 'true' : 'false'}" title="标记喜欢（会影响推书权重）">
              ${isFav ? '♥ 已喜欢' : '♡ 喜欢'}
            </button>
            <button type="button" class="qa-btn qa-score ${hasPersonalScore ? 'is-rated' : ''}" data-quick-rate="${esc(book.id)}" title="点击快捷打 0–10 分">
              ${hasPersonalScore ? '我的 ' + formatScore(book.record.rating) : '☆ 打分'}
            </button>
          </div>
          <div class="card-actions-right">
            ${doubanLink ? `<a class="qa-link" href="${esc(doubanLink.url)}" target="_blank" rel="noopener noreferrer" title="打开豆瓣读书页面">豆瓣 ↗</a>` : ''}
            <button type="button" class="qa-btn" data-open-detail="${esc(book.id)}" data-is-discovery="0">
              ${noteText ? '编辑感想' : '详情'}
            </button>
          </div>
        </div>
        <button class="gj-write" type="button" data-note="${esc(book.id)}">✎ 随手记</button>
      </article>
    `;
  }

  function renderLibraryView(books) {
    renderPartitionPills(books);

    // Sync status pills active state
    document.querySelectorAll('#statusPills .filter-pill').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.status === state.libraryFilter.status);
    });
    const tagSel = document.getElementById('tagSelect');
    if (tagSel) tagSel.value = state.libraryFilter.tag;
    const sortSel = document.getElementById('sortSelect');
    if (sortSel) sortSel.value = state.libraryFilter.sort;

    const filtered = getFilteredLibrary(books);
    const visible = filtered.slice(0, state.libraryFilter.limit);

    // Result summary & active filter chips
    document.getElementById('libraryResultMeta').textContent = `显示 ${visible.length} / ${filtered.length} 本（书库共 ${books.length} 本）`;

    const chips = [];
    if (state.libraryFilter.query.trim()) {
      chips.push({ label: `关键词：${state.libraryFilter.query.trim()}`, clear: 'query' });
    }
    if (state.libraryFilter.partition !== 'all') {
      chips.push({ label: `分区：${state.libraryFilter.partition}`, clear: 'partition' });
    }
    if (state.libraryFilter.status !== 'all') {
      const map = { read: '已读', reading: '在读', want: '想读', unknown: '待表态', favorite: '喜欢 ♥', shelf: '实体书架', noted: '有感想', paused: '搁置' };
      chips.push({ label: `状态：${map[state.libraryFilter.status] || state.libraryFilter.status}`, clear: 'status' });
    }
    if (state.libraryFilter.tag) {
      chips.push({ label: `题材：${state.libraryFilter.tag}`, clear: 'tag' });
    }
    const chipsBox = document.getElementById('activeFilterChips');
    chipsBox.innerHTML = chips.map((c) => `
      <span class="active-chip">${esc(c.label)} <button type="button" data-clear-filter="${c.clear}" aria-label="移除筛选">×</button></span>
    `).join('');
    document.getElementById('btnResetFilters').hidden = chips.length === 0;

    const grid = document.getElementById('libraryGrid');
    if (visible.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>当前筛选条件下没有匹配书目</h3>
          <p>可以放宽状态或题材条件，或者直接去「选题材推书」发现库外高分新书。</p>
          <button type="button" class="btn btn-secondary" id="btnEmptyReset">清空筛选条件</button>
        </div>
      `;
      const btn = document.getElementById('btnEmptyReset');
      if (btn) btn.addEventListener('click', resetLibraryFilters);
    } else {
      grid.innerHTML = visible.map(renderLibraryCard).join('');
      bindJacketFallbacks(grid);
    }

    const pagination = document.getElementById('libraryPagination');
    const remain = filtered.length - visible.length;
    pagination.hidden = remain <= 0;
    if (remain > 0) {
      document.getElementById('btnLoadMore').textContent = `加载更多（剩余 ${remain} 本）`;
    }
  }

  function resetLibraryFilters() {
    state.libraryFilter = {
      query: '',
      partition: 'all',
      status: 'all',
      tag: '',
      sort: state.libraryFilter.sort,
      limit: PAGE_SIZE,
    };
    const inp = document.getElementById('searchInput');
    if (inp) inp.value = '';
    const clr = document.getElementById('btnClearSearch');
    if (clr) clr.hidden = true;
    renderAll();
  }

  // ==================== View 2: Dual-Pool Multi-Tag Recommender ====================
  function buildTasteProfile(mergedLibrary) {
    const tagWeights = new Map();
    const authorWeights = new Map();
    const positiveSeeds = [];
    const excludedTitles = new Set();
    let likedCount = 0;
    let highRatedCount = 0;
    let excludedCount = 0;

    // Seed baseline authors gently from Notion taste archive
    for (const seedAuthor of (DATA.tasteNotes?.seedFavoriteAuthors || [])) {
      authorWeights.set(seedAuthor, 1.4);
    }

    for (const book of mergedLibrary) {
      const r = book.record;
      const author = getPrimaryAuthor(book.author);
      const isExcluded = r.status === 'read' || r.status === 'reading' || r.preference === '不喜欢';
      if (isExcluded) {
        excludedTitles.add(normalizeTitle(book.title));
        excludedCount += 1;
      }

      let posSignal = 0;
      if (r.favorite || r.preference === '喜欢') {
        posSignal += 2.4;
        likedCount += 1;
      }
      if (typeof r.rating === 'number') {
        if (r.rating >= 7.5) {
          posSignal += (r.rating - 6.5) * 0.85;
          highRatedCount += 1;
        } else if (r.rating <= 5.5) {
          posSignal -= (6 - r.rating) * 0.8;
        }
      }
      if (r.preference === '不喜欢') {
        posSignal -= 2.6;
      }

      if (posSignal > 0) {
        positiveSeeds.push({ book, weight: posSignal });
        for (const t of (book.tags || [])) {
          tagWeights.set(t, (tagWeights.get(t) || 0) + posSignal);
        }
        if (author) {
          authorWeights.set(author, (authorWeights.get(author) || 0) + posSignal * 1.15);
        }
      } else if (posSignal < 0) {
        for (const t of (book.tags || [])) {
          tagWeights.set(t, (tagWeights.get(t) || 0) + posSignal * 0.45);
        }
        if (author) {
          authorWeights.set(author, Math.min(0, (authorWeights.get(author) || 0) + posSignal));
        }
      }
    }

    positiveSeeds.sort((a, b) => b.weight - a.weight);
    return { tagWeights, authorWeights, positiveSeeds, excludedTitles, likedCount, highRatedCount, excludedCount };
  }

  function buildCandidatePool(mergedLibrary, profile) {
    const libraryTitleSet = new Set(mergedLibrary.map((b) => normalizeTitle(b.title)));
    const candidates = [];

    // Pool A: unread / want / unknown / paused books in user's library
    for (const b of mergedLibrary) {
      const r = b.record;
      if (r.status === 'read' || r.status === 'reading' || r.preference === '不喜欢') continue;
      if (typeof r.rating === 'number' && r.rating <= 5) continue;
      candidates.push({ ...b, poolSource: 'library' });
    }

    // Pool B: curated discovery pool (deduplicated against library)
    for (const d of (DATA.discoveryPool || [])) {
      const norm = normalizeTitle(d.title);
      if (libraryTitleSet.has(norm) || profile.excludedTitles.has(norm)) continue;
      candidates.push({ ...d, inLibrary: false, poolSource: 'discovery' });
    }

    return candidates;
  }

  function scoreCandidate(book, selectedTags, profile) {
    const tags = book.tags || [];
    const matchedTags = selectedTags.filter((t) => tags.includes(t));

    // 1. TagMatch (0..52)
    let tagScore = 0;
    if (selectedTags.length > 0) {
      const ratio = matchedTags.length / selectedTags.length;
      tagScore = ratio * 38 + Math.min(matchedTags.length, 3) * 4.8;
    }

    // 2. TasteAffinity (0..24) + best seed book match
    let rawAffinity = 0;
    for (const t of tags) {
      rawAffinity += profile.tagWeights.get(t) || 0;
    }
    const tasteScore = Math.max(-8, Math.min(24, rawAffinity * 2.1));

    let bestSeed = null;
    let bestSeedOverlap = 0;
    for (const seed of profile.positiveSeeds) {
      const overlap = tags.filter((t) => (seed.book.tags || []).includes(t)).length;
      if (overlap > 0) {
        const weighted = overlap * seed.weight;
        if (weighted > bestSeedOverlap) {
          bestSeedOverlap = weighted;
          bestSeed = seed.book;
        }
      }
    }

    // 3. AuthorBoost (0..14)
    const primaryAuthor = getPrimaryAuthor(book.author);
    const authorWeight = profile.authorWeights.get(primaryAuthor) || 0;
    const authorScore = authorWeight > 0 ? Math.min(14, 4.5 + authorWeight * 2.2) : (authorWeight < 0 ? -10 : 0);

    // 4. ExternalRating (0..18)
    const db = book.ratings?.douban;
    const gr = book.ratings?.goodreads;
    let baseTen = 7.4;
    let confidence = 0.88;
    if (db && typeof db.score === 'number') {
      baseTen = db.score;
      confidence = db.count ? Math.min(1, 0.78 + Math.log10(db.count + 10) * 0.045) : 0.90;
    } else if (gr && typeof gr.score === 'number') {
      baseTen = gr.score * 2;
      confidence = gr.count ? Math.min(1, 0.78 + Math.log10(gr.count + 10) * 0.045) : 0.90;
    }
    const extScore = Math.max(0, (baseTen - 5.5) * 4.2) * confidence;

    // 5. Gentle nudge for physical shelf unread books waiting at home
    const shelfBonus = book.poolSource === 'library' && book.shelf ? 1.4 : 0;

    const total = tagScore + tasteScore + authorScore + extScore + shelfBonus;

    // Build crisp, spoiler-free human explanation
    const reasons = [];
    if (matchedTags.length > 0) {
      reasons.push(`命中「${matchedTags.join('」「')}」`);
    }
    if (authorWeight >= 2.0) {
      reasons.push(`偏好作者 ${primaryAuthor}`);
    }
    if (bestSeed) {
      reasons.push(`与你喜欢的《${bestSeed.title}》口味同频`);
    }
    if (book.poolSource === 'library' && book.shelf) {
      reasons.push(`就在实体书架 ${book.shelf}`);
    } else if (book.poolSource === 'library' && book.record?.status === 'want') {
      reasons.push('已在你的想读清单');
    } else if (db?.badge) {
      reasons.push(db.badge);
    } else if (db && db.score >= 8.8) {
      reasons.push(`豆瓣高口碑 ${db.score.toFixed(1)}`);
    }

    return {
      book,
      score: Math.round(total * 10) / 10,
      matchedTags,
      reasonText: reasons.slice(0, 3).join(' · ') || '综合评分与你的跨分区阅读口味匹配',
    };
  }

  function renderRecommendView() {
    const mergedLibrary = getMergedLibrary();
    const profile = buildTasteProfile(mergedLibrary);
    const allCandidates = buildCandidatePool(mergedLibrary, profile);
    const selectedArr = Array.from(state.recommend.selectedTags);

    // Update tab badge
    document.getElementById('tabCountRecommend').textContent = String(allCandidates.length);

    // 1. Presets
    const presetBox = document.getElementById('presetChips');
    presetBox.innerHTML = (DATA.tastePresets || []).map((preset) => {
      const isActive = state.recommend.activePreset === preset.id;
      return `
        <button type="button" class="preset-chip ${isActive ? 'is-active' : ''}" data-preset-id="${esc(preset.id)}">
          <span class="preset-chip-title">${esc(preset.label)}</span>
          <span class="preset-chip-desc">${esc(preset.desc)}</span>
        </button>
      `;
    }).join('');

    document.getElementById('btnClearRecTags').hidden = selectedArr.length === 0;
    document.getElementById('recSelectedSummary').textContent = selectedArr.length > 0
      ? `（已选 ${selectedArr.length} 个：${selectedArr.join(' / ')}）`
      : '（未选时按你的口味与口碑综合推荐）';

    // 2. Pool-filtered candidate counts per tag for matrix badges
    const poolScoped = allCandidates.filter((c) => {
      if (state.recommend.pool !== 'all' && c.poolSource !== state.recommend.pool) return false;
      if (state.recommend.minScore > 0) {
        const s = c.ratings?.douban?.score || 0;
        if (s < state.recommend.minScore) return false;
      }
      return true;
    });

    const tagCounts = new Map();
    for (const c of poolScoped) {
      for (const t of (c.tags || [])) {
        tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
      }
    }

    const matrix = document.getElementById('tagMatrix');
    matrix.innerHTML = PARTITIONS.map((p) => `
      <div class="matrix-group">
        <div class="matrix-group-head">
          <span class="partition-badge tone-${p.tone}">${esc(p.label)}</span>
        </div>
        <div class="matrix-tags">
          ${p.tags.map((tag) => {
            const isSel = state.recommend.selectedTags.has(tag);
            const cnt = tagCounts.get(tag) || 0;
            return `<button type="button" class="matrix-tag-btn ${isSel ? 'is-selected' : ''}" data-rec-tag="${esc(tag)}" aria-pressed="${isSel ? 'true' : 'false'}">${esc(tag)} <span class="matrix-tag-cnt">${cnt}</span></button>`;
          }).join('')}
        </div>
      </div>
    `).join('');

    // Sync segmented controls
    document.querySelectorAll('#recPoolControl .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.pool === state.recommend.pool);
    });
    document.querySelectorAll('#recModeControl .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mode === state.recommend.mode);
    });
    document.querySelectorAll('#recScoreControl .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', Number(b.dataset.minScore) === state.recommend.minScore);
    });

    // 3. Taste signal bar
    const topAuthors = Array.from(profile.authorWeights.entries())
      .filter(([, w]) => w >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name);
    document.getElementById('tasteSignalBar').innerHTML = `
      <span><strong>实时口味信号：</strong>已吸收 <strong>${profile.likedCount}</strong> 本喜欢、<strong>${profile.highRatedCount}</strong> 本高分评价</span>
      <span>· 自动避开 <strong>${profile.excludedCount}</strong> 本已读 / 在读 / 不喜欢</span>
      ${topAuthors.length ? `<span>· 高权重作者：${esc(topAuthors.join('、'))}</span>` : ''}
    `;

    // 4. Filter & rank candidates
    const matched = poolScoped.filter((c) => {
      if (selectedArr.length === 0) return true;
      const tags = c.tags || [];
      if (state.recommend.mode === 'all') {
        return selectedArr.every((t) => tags.includes(t));
      }
      return selectedArr.some((t) => tags.includes(t));
    });

    const ranked = matched
      .map((c) => scoreCandidate(c, selectedArr, profile))
      .sort((a, b) => b.score - a.score);

    const topList = ranked.slice(0, 24);
    const libHits = ranked.filter((r) => r.book.poolSource === 'library').length;
    const discHits = ranked.filter((r) => r.book.poolSource === 'discovery').length;

    document.getElementById('recResultsCount').textContent = ranked.length > 0
      ? `为你找到 ${ranked.length} 本匹配书目（库内待读 ${libHits} 本 · 精选新书 ${discHits} 本），展示前 ${topList.length} 本`
      : '当前交集条件下暂无完全匹配的书目';

    const recGrid = document.getElementById('recGrid');
    if (topList.length === 0) {
      recGrid.innerHTML = `
        <div class="empty-state">
          <h3>当前多选题材的交集过窄</h3>
          <p>可以切换为「任一命中（发散）」模式、降低豆瓣门槛，或点击右上角「复制 AI 深度推书 Prompt」让大模型继续深挖冷门佳作。</p>
          <button type="button" class="btn btn-secondary" id="btnSwitchRecAny">切换为「任一命中」查看推荐</button>
        </div>
      `;
      const btn = document.getElementById('btnSwitchRecAny');
      if (btn) {
        btn.addEventListener('click', () => {
          state.recommend.mode = 'any';
          state.recommend.minScore = 0;
          renderRecommendView();
        });
      }
      return;
    }

    recGrid.innerHTML = topList.map((entry, idx) => {
      const b = entry.book;
      const tone = getTone(b.partition);
      const isLib = b.poolSource === 'library';
      const sourceBadge = isLib
        ? (b.shelf ? `<span class="source-pill source-library">实体书架 ${esc(b.shelf)}</span>` : '<span class="source-pill source-library">库内待读</span>')
        : '<span class="source-pill source-discovery">精选新书</span>';
      const doubanLink = (b.links || []).find((l) => l.kind === 'douban');
      const isWant = isLib && b.record?.status === 'want';

      return `
        <article class="rec-card tone-${tone}">
          <div class="rec-card-top">
            <div class="rec-rank-group">
              <span class="rec-rank">#${String(idx + 1).padStart(2, '0')}</span>
              ${sourceBadge}
              <span class="partition-badge tone-${tone}">${esc(PARTITION_MAP.get(b.partition)?.short || b.partition)}</span>
            </div>
            ${renderExternalRatingsHtml(b)}
          </div>

          <div class="book-card-main">
            <div class="jacket-col">
              ${renderJacketHtml(b, true)}
            </div>
            <div class="book-info">
              <button type="button" class="book-title-btn" data-open-detail="${esc(b.id)}" data-is-discovery="${isLib ? '0' : '1'}">${esc(b.title)}</button>
              <div class="book-author-line">
                <span>${esc(b.author)}</span>
                ${b.year ? `<span>· ${b.year}</span>` : ''}
              </div>
              <p class="book-summary">${esc(b.summary)}</p>
              <div class="book-tags">
                ${(b.tags || []).map((t) => `<span class="tag-chip ${entry.matchedTags.includes(t) ? 'is-matched' : ''}">${esc(t)}</span>`).join('')}
              </div>
            </div>
          </div>

          <div class="rec-reason-box">
            <strong>推荐理由：</strong>${esc(entry.reasonText)}
          </div>

          <div class="card-actions">
            <div class="card-actions-left">
              ${isLib ? `
                <button type="button" class="qa-btn qa-status ${isWant ? 'is-want' : ''}" data-rec-want="${esc(b.id)}">${isWant ? '✓ 已在想读' : '+ 标为想读'}</button>
                <button type="button" class="qa-btn" data-quick-read="${esc(b.id)}">已读过了</button>
              ` : `
                <button type="button" class="qa-btn qa-status is-want" data-add-discovery="${esc(b.id)}">+ 加入我的想读</button>
              `}
            </div>
            <div class="card-actions-right">
              ${doubanLink ? `<a class="qa-link" href="${esc(doubanLink.url)}" target="_blank" rel="noopener noreferrer">豆瓣 ↗</a>` : ''}
              <button type="button" class="qa-btn" data-open-detail="${esc(b.id)}" data-is-discovery="${isLib ? '0' : '1'}">详情</button>
            </div>
          </div>
        </article>
      `;
    }).join('');
    bindJacketFallbacks(recGrid);
  }

  function buildAiPrompt() {
    const books = getMergedLibrary();
    const selectedTags = Array.from(state.recommend.selectedTags);
    const liked = books.filter((b) => b.record.favorite || (typeof b.record.rating === 'number' && b.record.rating >= 8));
    const readTitles = books.filter((b) => b.record.status === 'read' || b.record.status === 'reading').map((b) => `《${b.title}》`);
    const disliked = books.filter((b) => b.record.preference === '不喜欢' || (typeof b.record.rating === 'number' && b.record.rating <= 5));

    const lines = [
      '请根据我的个人阅读档案，为我深度推荐 8 本高口碑、无剧透的新书（优先简体中文易得版本，每本附豆瓣参考分与推荐理由）：',
      '',
      `1. 本次想看的题材方向：${selectedTags.length ? selectedTags.join('、') : '不限单一题材，请结合我的历史阅读口味跨界推荐'}`,
      `   - 匹配偏好：${state.recommend.mode === 'all' ? '尽量同时满足上述题材交集' : '围绕上述题材发散延伸'}`,
      `   - 豆瓣门槛：${state.recommend.minScore > 0 ? `豆瓣 ${state.recommend.minScore} 分以上` : '优先 8.0 分以上或公认佳作'}`,
      '',
      '2. 我的阅读口味锚点：',
      `   - ${DATA.tasteNotes?.summary || '偏爱现代感表达与结构精巧的作品'}`,
    ];

    if (liked.length > 0) {
      lines.push('   - 我标记过喜欢或高分的作品：');
      for (const b of liked.slice(0, 15)) {
        const scorePart = typeof b.record.rating === 'number' ? `（我的评分 ${formatScore(b.record.rating)}）` : '（喜欢）';
        const note = (b.record.reason || b.record.review || '').trim().slice(0, 80);
        lines.push(`     · 《${b.title}》（${b.author}）${scorePart}${note ? '：' + note : ''}`);
      }
    }

    if (disliked.length > 0) {
      lines.push(`   - 我明确不太对胃口的书（请避开类似风格）：${disliked.map((b) => `《${b.title}》`).join('、')}`);
    }

    lines.push('');
    lines.push(`3. 已读或在读排重清单（请勿重复推荐）：${readTitles.join('、') || '暂无'}`);
    lines.push('');
    lines.push('4. 输出要求：严禁剧透核心反转与结局；说明每本书为什么切中我这次选的题材以及和哪本我喜欢的书气质相通。');
    return lines.join('\n');
  }

  async function copyAiPrompt() {
    const text = buildAiPrompt();
    const ta = document.getElementById('aiPromptTextarea');
    if (ta) ta.value = text;
    try {
      await navigator.clipboard.writeText(text);
      showToast('已复制 AI 深度推书 Prompt 到剪贴板');
    } catch {
      const dlg = document.getElementById('promptModal');
      if (dlg) dlg.showModal();
      showToast('已生成 AI 推书 Prompt，请直接复制');
      return;
    }
    const dlg = document.getElementById('promptModal');
    if (dlg) dlg.showModal();
  }

  // ==================== View 3: Notes Journal ====================
  function renderNotesView() {
    const books = getMergedLibrary();
    const f = state.notesFilter;
    const q = f.query.trim().toLowerCase();

    let list = books.filter((b) => {
      const hasNote = Boolean((b.record.review || '').trim() || (b.record.reason || '').trim() || typeof b.record.rating === 'number');
      if (!hasNote) return false;
      if (f.partition && b.partition !== f.partition) return false;
      if (f.likedOnly && !b.record.favorite) return false;
      if (q) {
        const hay = [b.title, b.author, b.record.review, b.record.reason, ...(b.tags || [])].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (f.sort === 'personal_desc') {
        const pa = typeof a.record.rating === 'number' ? a.record.rating : -1;
        const pb = typeof b.record.rating === 'number' ? b.record.rating : -1;
        if (pb !== pa) return pb - pa;
      }
      if (f.sort === 'douban_desc') {
        const da = a.ratings?.douban?.score ?? -1;
        const db = b.ratings?.douban?.score ?? -1;
        if (db !== da) return db - da;
      }
      return parseTimestamp(b.record.updated) - parseTimestamp(a.record.updated);
    });

    const btnLiked = document.getElementById('btnNotesLikedOnly');
    if (btnLiked) {
      btnLiked.classList.toggle('is-active', f.likedOnly);
      btnLiked.setAttribute('aria-pressed', f.likedOnly ? 'true' : 'false');
    }

    const container = document.getElementById('notesList');
    if (list.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <h3>还没有符合条件的感想记录</h3>
          <p>在「全部书库」点开任意一本书，写下几句读后感或喜好理由，这里就会自动归档成你的书评手账。</p>
        </div>
      `;
    } else {
      container.innerHTML = list.map((b) => {
        const tone = getTone(b.partition);
        const st = STATUS_META[b.record.status] || STATUS_META.unknown;
        const hasPersonal = typeof b.record.rating === 'number';
        return `
          <article class="note-journal-card">
            <div class="note-journal-head">
              <div>
                <h3 class="note-journal-title" data-open-detail="${esc(b.id)}" data-is-discovery="0" data-focus-review="1">《${esc(b.title)}》</h3>
                <div class="book-author-line">
                  <span class="partition-badge tone-${tone}">${esc(PARTITION_MAP.get(b.partition)?.short || b.partition)}</span>
                  <span>${esc(b.author)}</span>
                  <span class="qa-status ${st.cls}" style="padding:1px 7px;border-radius:999px;font-size:11.5px">${st.label}</span>
                  ${b.record.favorite ? '<span style="color:var(--cinnabar);font-weight:600">♥ 喜欢</span>' : ''}
                </div>
              </div>
              <div class="rating-badges">
                ${hasPersonal ? `<span class="score-pill" style="background:var(--cinnabar);color:#fffaf5">我的 ${formatScore(b.record.rating)}</span>` : ''}
                ${renderExternalRatingsHtml(b)}
              </div>
            </div>

            ${(b.record.reason || '').trim() ? `<div class="note-reason-pill"><strong>喜好理由：</strong>${esc(b.record.reason)}</div>` : ''}
            ${(b.record.review || '').trim() ? `<p class="note-prose">${esc(b.record.review)}</p>` : '<p class="muted-text">暂未撰写长篇读后感，点击下方可随时补充。</p>'}

            <div class="note-journal-foot">
              <span>${b.record.updated ? '更新于 ' + formatDateShort(b.record.updated) : '来自初始档案'}</span>
              <button type="button" class="link-btn" data-open-detail="${esc(b.id)}" data-is-discovery="0" data-focus-review="1">编辑感想 →</button>
            </div>
          </article>
        `;
      }).join('');
    }

    const refBody = document.getElementById('tasteReferenceBody');
    if (refBody && !refBody.dataset.rendered) {
      const notes = DATA.tasteNotes || {};
      const hasNotes = Boolean((notes.summary || '').trim() || (notes.authors || []).length);
      const refDetails = refBody.closest('details');
      if (!hasNotes) {
        if (refDetails) refDetails.hidden = true;
      } else {
        if (refDetails) refDetails.hidden = false;
        refBody.innerHTML = `
          <p style="margin:0;color:var(--ink-secondary)">${esc(notes.summary || '')}</p>
          <div class="taste-author-grid">
            ${(notes.authors || []).map((a) => `
              <div class="taste-author-item">
                <strong>${esc(a.name)}</strong>
                <span style="color:var(--ink-secondary)">${esc(a.note)}</span>
              </div>
            `).join('')}
          </div>
        `;
      }
      refBody.dataset.rendered = '1';
    }
  }

  // ==================== View 4: Physical Bookshelf ====================
  function renderShelfView() {
    const books = getMergedLibrary().filter((b) => b.shelf);
    const triaged = books.filter((b) => b.record.status !== 'unknown' || b.record.favorite || typeof b.record.rating === 'number').length;
    const pct = books.length ? Math.round((triaged / books.length) * 100) : 0;

    document.getElementById('shelfProgressLabel').textContent = `已表态 ${triaged} / ${books.length} 本（${pct}%）`;
    document.getElementById('shelfProgressFill').style.width = `${pct}%`;

    document.querySelectorAll('#shelfFilterControl .seg-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.shelfFilter === state.shelfFilter);
    });

    const filtered = books.filter((b) => {
      if (state.shelfFilter === 'unknown') return b.record.status === 'unknown';
      if (state.shelfFilter === 'read') return b.record.status === 'read';
      if (state.shelfFilter === 'favorite') return b.record.favorite;
      return true;
    }).sort((a, b) => shelfSortKey(a.shelf).localeCompare(shelfSortKey(b.shelf)));

    const rowA = filtered.filter((b) => String(b.shelf).toUpperCase().startsWith('A'));
    const rowB = filtered.filter((b) => String(b.shelf).toUpperCase().startsWith('B'));
    const rowOther = filtered.filter((b) => !/^[AB]/i.test(String(b.shelf)));

    const renderGroup = (title, items) => {
      if (items.length === 0) return '';
      return `
        <section class="shelf-section">
          <h3 class="shelf-section-title">${esc(title)} <span class="tab-count">${items.length}</span></h3>
          <div class="shelf-grid">
            ${items.map((b) => {
              const isRead = b.record.status === 'read';
              const isFav = !!b.record.favorite;
              const hasScore = typeof b.record.rating === 'number';
              const st = STATUS_META[b.record.status] || STATUS_META.unknown;
              return `
                <article class="shelf-item-card">
                  <div class="shelf-item-top">
                    <span class="shelf-coord">${esc(b.shelf)}</span>
                    <div class="shelf-item-info">
                      <button type="button" class="book-title-btn" style="font-size:15.5px" data-open-detail="${esc(b.id)}" data-is-discovery="0">${esc(b.title)}</button>
                      <div class="book-author-line">${esc(b.author)} · ${esc(PARTITION_MAP.get(b.partition)?.short || b.partition)}</div>
                    </div>
                    ${renderExternalRatingsHtml(b)}
                  </div>
                  <div class="card-actions" style="padding-top:8px">
                    <div class="card-actions-left">
                      <button type="button" class="qa-btn qa-status ${st.cls}" data-quick-read="${esc(b.id)}">${isRead ? '✓ 已读' : '标已读'}</button>
                      <button type="button" class="qa-btn qa-fav ${isFav ? 'is-active' : ''}" data-quick-fav="${esc(b.id)}">${isFav ? '♥ 喜欢' : '♡ 喜欢'}</button>
                      <button type="button" class="qa-btn qa-score ${hasScore ? 'is-rated' : ''}" data-quick-rate="${esc(b.id)}">${hasScore ? formatScore(b.record.rating) : '打分'}</button>
                    </div>
                    <button type="button" class="qa-btn" data-open-detail="${esc(b.id)}" data-is-discovery="0">详情</button>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        </section>
      `;
    };

    const container = document.getElementById('shelfRows');
    const html = renderGroup('A 排书架（A00–A38）', rowA)
      + renderGroup('B 排书架（B01–B32）', rowB)
      + renderGroup('其他书架位置', rowOther);

    container.innerHTML = html || (books.length === 0 && !window.GaryNotionSync?.isSignedIn()
      ? `
      <div class="empty-state">
        <h3>实体书架编号已做隐私保护</h3>
        <p>请点击右下角「Google 登录」，即可从 Notion 自动加载你的实体书架排号与阅读记录。</p>
      </div>
    `
      : `
      <div class="empty-state">
        <h3>当前筛选下没有实体书架藏书</h3>
        <p>切换上方筛选标签即可查看全部实体书。</p>
      </div>
    `);
  }

  // ==================== Inline Quick Rating Popover ====================
  function openRatingPopover(bookId, anchorBtn) {
    const book = getMergedLibrary().find((b) => b.id === bookId);
    if (!book) return;
    state.popoverBookId = bookId;

    const pop = document.getElementById('ratingPopover');
    document.getElementById('ratingPopoverTitle').textContent = `给《${book.title}》打分`;
    const cur = book.record.rating;
    document.getElementById('ratingPresets').innerHTML = RATING_PRESETS.map((v) => `
      <button type="button" class="rating-preset-btn ${cur === v ? 'is-active' : ''}" data-preset-score="${v}">${formatScore(v)}</button>
    `).join('');
    document.getElementById('ratingCustomInput').value = typeof cur === 'number' ? String(cur) : '';

    pop.hidden = false;
    const rect = anchorBtn.getBoundingClientRect();
    const popW = pop.offsetWidth || 264;
    const popH = pop.offsetHeight || 168;
    let left = rect.left;
    let top = rect.bottom + 6;
    if (left + popW > window.innerWidth - 12) left = window.innerWidth - popW - 12;
    if (left < 12) left = 12;
    if (top + popH > window.innerHeight - 12) top = rect.top - popH - 6;
    if (top < 12) top = 12;

    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  function closeRatingPopover() {
    const pop = document.getElementById('ratingPopover');
    if (pop) pop.hidden = true;
    state.popoverBookId = null;
  }

  // ==================== Book Detail Modal ====================
  function openBookModal(bookId, isDiscovery = false, focusReview = false) {
    closeRatingPopover();
    const mergedLibrary = getMergedLibrary();
    let book = isDiscovery
      ? (DATA.discoveryPool || []).find((d) => d.id === bookId)
      : mergedLibrary.find((b) => b.id === bookId);

    if (!book) {
      book = mergedLibrary.find((b) => b.id === bookId) || (DATA.discoveryPool || []).find((d) => d.id === bookId);
      isDiscovery = book ? book.inLibrary === false : false;
    }
    if (!book) return;

    state.activeModalBookId = book.id;
    window.GaryNav?.remember(book.id);
    state.activeModalIsDiscovery = isDiscovery;

    const tone = getTone(book.partition);
    const db = book.ratings?.douban;
    const gr = book.ratings?.goodreads;
    const rec = book.record || {};
    const canJournal = window.GaryNotionSync.journalReady();

    // Compute 3 similar books
    const profile = buildTasteProfile(mergedLibrary);
    const similarCandidates = buildCandidatePool(mergedLibrary, profile)
      .filter((c) => normalizeTitle(c.title) !== normalizeTitle(book.title))
      .map((c) => scoreCandidate(c, book.tags || [], profile))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    const body = document.getElementById('bookModalBody');
    body.innerHTML = `
      <div class="detail-hero tone-${tone}">
        ${renderJacketHtml(book, false)}
        <div>
          <span class="partition-badge tone-${tone}">${esc(book.partition)}</span>
          ${book.shelf ? `<span class="shelf-tag" style="margin-left:6px">实体书架 ${esc(book.shelf)}</span>` : ''}
          ${isDiscovery ? '<span class="source-pill source-discovery" style="margin-left:6px">精选推荐池</span>' : ''}
          <h3 id="modalBookTitle" class="detail-title">${esc(book.title)}</h3>
          ${book.en ? `<div class="detail-en">${esc(book.en)}</div>` : ''}
          <div class="detail-meta-list">
            <span>作者：<strong>${esc(book.author)}</strong></span>
            ${book.year ? `<span>首版：${book.year}</span>` : ''}
            ${book.series ? `<span>系列：${esc(book.series)}${book.volume ? ' · 第 ' + book.volume + ' 卷' : ''}</span>` : ''}
            ${(book.collectionSources || []).length ? `<span>来源：${esc(book.collectionSources.join(' / '))}</span>` : ''}
          </div>
          ${book.versionScope ? `<div class="muted-text" style="margin:6px 0 0;font-size:12px">版本注记：${esc(book.versionScope)}</div>` : ''}
        </div>
      </div>

      <div class="detail-ratings-strip">
        <div class="detail-score-cards">
          ${db && typeof db.score === 'number' ? `
            <div class="detail-score-item">
              <span class="detail-score-big">${db.score.toFixed(1)}</span>
              <div>
                <div style="font-size:12.5px;font-weight:600;color:var(--douban)">豆瓣评分${db.badge ? ' · ' + esc(db.badge) : ''}</div>
                <div style="font-size:11.5px;color:var(--ink-muted)">${db.count ? formatCount(db.count) + '评价 · ' : ''}快照 ${esc(db.date || DATA.meta.ratingSnapshot)}</div>
              </div>
            </div>
          ` : `<div class="muted-text" style="margin:0">豆瓣暂无单一版本评分</div>`}
          ${gr && typeof gr.score === 'number' ? `
            <div class="detail-score-item" style="padding-left:10px;border-left:1px solid var(--border-hairline)">
              <span class="detail-score-big" style="color:var(--goodreads);font-size:20px">${gr.score.toFixed(2)}</span>
              <div>
                <div style="font-size:12px;font-weight:600;color:var(--goodreads)">Goodreads / 5</div>
                <div style="font-size:11.5px;color:var(--ink-muted)">${gr.count ? formatCount(gr.count) : ''}</div>
              </div>
            </div>
          ` : ''}
        </div>
        <div class="detail-links-row">
          ${(book.links || []).map((l) => `<a class="ext-link-btn" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}
        </div>
      </div>

      ${book.summary ? `<p class="detail-summary-box">${esc(book.summary)}</p>` : ''}

      <div class="detail-tags-row">
        ${(book.tags || []).map((t) => `<span class="tag-chip">${esc(t)}</span>`).join('')}
        ${(book.tags || []).length ? `<button type="button" class="link-btn" id="btnModalRecommendByTags" style="margin-left:6px">按这些题材自动推书 →</button>` : ''}
      </div>

      ${isDiscovery ? `
        <div class="record-form">
          <h4 class="record-form-title">这本书目前在库外推荐池</h4>
          <p class="muted-text" style="margin:0">加入个人书库后即可标记阅读状态、喜欢、个人十分制评分并撰写读后感。</p>
          <div>
            <button type="button" class="btn btn-primary" id="btnModalAddDiscovery">+ 加入我的想读并开始记录</button>
          </div>
        </div>
      ` : `
        <form id="modalRecordForm" class="record-form">
          <h4 class="record-form-title">我的阅读记录与感想</h4>

          <div class="field">
            <span class="field-label">阅读状态</span>
            <div class="status-choice-row" id="modalStatusChoices">
              ${Object.entries(STATUS_META).map(([key, meta]) => `
                <button type="button" class="choice-pill ${rec.status === key ? 'is-active' : ''}" data-modal-status="${key}">${meta.label}</button>
              `).join('')}
            </div>
            <input type="hidden" name="status" value="${esc(rec.status || 'unknown')}">
          </div>

          <div class="field-row field-row-2">
            <div class="field">
              <span class="field-label">快捷喜好</span>
              <div class="pref-choice-row" id="modalPrefChoices">
                <button type="button" class="choice-pill ${rec.preference === '喜欢' ? 'is-fav-active' : ''}" data-modal-pref="喜欢">♥ 喜欢</button>
                <button type="button" class="choice-pill ${rec.preference === '一般' ? 'is-active' : ''}" data-modal-pref="一般">一般</button>
                <button type="button" class="choice-pill ${rec.preference === '不喜欢' ? 'is-active' : ''}" data-modal-pref="不喜欢">不喜欢</button>
              </div>
              <input type="hidden" name="preference" value="${esc(rec.preference || '')}">
            </div>

            <label class="field">
              <span class="field-label">个人评分（0–10，支持 0.5 步进）</span>
              <input type="number" name="rating" min="0" max="10" step="0.5" placeholder="例如 9.0" value="${typeof rec.rating === 'number' ? rec.rating : ''}">
            </label>
          </div>

          <div class="field-row field-row-2">
            <label class="field">
              <span class="field-label">阅读进度（%）</span>
              <input type="number" name="progress" min="0" max="100" step="1" value="${typeof rec.progress === 'number' ? rec.progress : 0}">
            </label>
            <label class="field">
              <span class="field-label">进度备注 / 当前章节</span>
              <input type="text" name="progressText" placeholder="章节备注，如第 3 章" value="${esc(chapterNote(rec.progressText))}">
            </label>
          </div>

          <div class="field-row field-row-2">
            <div class="field">
              <span class="field-label"><span>开始日期</span>${rec.startDate ? '' : '<span class="muted-text">日期不详</span>'}</span>
              <div class="date-input-row">
                <input type="date" name="startDate" value="${esc(rec.startDate || '')}">
                <button type="button" class="btn btn-ghost btn-xs" data-clear-modal-date="startDate">清空</button>
              </div>
            </div>
            <div class="field">
              <span class="field-label"><span>结束日期</span>${rec.endDate ? '' : '<span class="muted-text">日期不详</span>'}</span>
              <div class="date-input-row">
                <input type="date" name="endDate" value="${esc(rec.endDate || '')}">
                <button type="button" class="btn btn-ghost btn-xs" data-clear-modal-date="endDate">清空</button>
              </div>
            </div>
          </div>

          <label class="field">
            <span class="field-label">评论 · 喜好理由${canJournal ? '' : '（登录同步后可编辑）'}</span>
            <input type="text" name="reason" maxlength="4000" ${canJournal ? '' : 'disabled'} placeholder="例如：多线伏笔收束极爽，合上书后劲很足" value="${esc(rec.reason || '')}">
          </label>

          <label class="field">
            <span class="field-label">
              <span>读后感 / 书评手记</span>
              <span id="reviewCharCount">${(rec.review || '').length} / ${REVIEW_MAX}</span>
            </span>
            <textarea name="review" ${canJournal ? '' : 'disabled'} id="modalReviewTextarea" rows="5" maxlength="${REVIEW_MAX}" placeholder="写下触动你的桥段、思考、摘录或槽点…">${esc(rec.review || '')}</textarea>
          </label>

          <label class="field">
            <span class="field-label">下一步计划（选填）</span>
            <input type="text" name="nextStep" placeholder="例如：读完接着看《天渊》" value="${esc(rec.nextStep || '')}">
          </label>

          <div class="modal-actions">
            ${book.isCustom ? `<button type="button" class="btn btn-danger-ghost" id="btnDeleteCustomBook" style="margin-right:auto">移除此自建书</button>` : ''}
            <button type="button" class="btn btn-ghost" id="btnCancelBookModal">取消</button>
            <button type="submit" class="btn btn-primary">保存记录</button>
          </div>
        </form>
      `}

      ${similarCandidates.length > 0 ? `
        <div class="similar-section">
          <h4 class="similar-title">同题材相似推荐</h4>
          <div class="similar-grid">
            ${similarCandidates.map((s) => `
              <button type="button" class="similar-card" data-open-detail="${esc(s.book.id)}" data-is-discovery="${s.book.poolSource === 'discovery' ? '1' : '0'}">
                <strong>《${esc(s.book.title)}》</strong>
                <span>${esc(s.book.author)} · ${s.book.ratings?.douban?.score ? '豆瓣 ' + s.book.ratings.douban.score.toFixed(1) : s.book.partition}</span>
                <span>${esc(s.matchedTags.slice(0, 2).join(' / ') || s.book.partition)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;

    bindJacketFallbacks(body);

    const dlg = document.getElementById('bookModal');
    if (!dlg.open) dlg.showModal();

    // Wire modal internal handlers
    const btnRecByTags = document.getElementById('btnModalRecommendByTags');
    if (btnRecByTags) {
      btnRecByTags.addEventListener('click', () => {
        state.recommend.selectedTags = new Set(book.tags || []);
        state.recommend.activePreset = '';
        state.recommend.mode = 'any';
        dlg.close();
        setView('recommend');
      });
    }

    const btnAddDisc = document.getElementById('btnModalAddDiscovery');
    if (btnAddDisc) {
      btnAddDisc.addEventListener('click', () => {
        const createdId = addDiscoveryToLibrary(book.id);
        if (createdId) openBookModal(createdId, false, true);
      });
    }

    const form = document.getElementById('modalRecordForm');
    if (form) {
      form.querySelectorAll('[data-modal-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
          form.elements.status.value = btn.dataset.modalStatus;
          form.querySelectorAll('[data-modal-status]').forEach((b) => b.classList.toggle('is-active', b === btn));
          if (btn.dataset.modalStatus === 'read' && Number(form.elements.progress.value) === 0) {
            form.elements.progress.value = '100';
          }
        });
      });

      form.querySelectorAll('[data-modal-pref]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.dataset.modalPref;
          const next = form.elements.preference.value === val ? '' : val;
          form.elements.preference.value = next;
          form.querySelectorAll('[data-modal-pref]').forEach((b) => {
            const active = b.dataset.modalPref === next;
            b.classList.toggle('is-fav-active', active && next === '喜欢');
            b.classList.toggle('is-active', active && next !== '喜欢');
          });
        });
      });

      form.querySelectorAll('[data-clear-modal-date]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const field = btn.dataset.clearModalDate;
          if (form.elements[field]) {
            form.elements[field].value = '';
            form.elements[field].dataset.explicitClear = '1';
          }
        });
      });

      const ta = document.getElementById('modalReviewTextarea');
      const cnt = document.getElementById('reviewCharCount');
      if (ta && cnt) {
        ta.addEventListener('input', () => {
          cnt.textContent = `${ta.value.length} / ${REVIEW_MAX}`;
        });
        if (focusReview) {
          setTimeout(() => ta.focus(), 60);
        }
      }

      const btnCancel = document.getElementById('btnCancelBookModal');
      if (btnCancel) btnCancel.addEventListener('click', () => dlg.close());

      const btnDel = document.getElementById('btnDeleteCustomBook');
      if (btnDel) {
        btnDel.addEventListener('click', () => {
          if (!confirm(`确定移除自建书籍《${book.title}》吗？`)) return;
          state.localStore.customBooks = state.localStore.customBooks.filter((c) => c.id !== book.id);
          delete state.localStore.records[book.id];
          saveLocalStore();
          dlg.close();
          renderAll();
          showToast(`已移除《${book.title}》`);
        });
      }

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawRating = String(form.elements.rating.value || '').trim();
        const parsedRating = rawRating === '' ? null : Math.max(0, Math.min(10, Math.round(Number(rawRating) * 2) / 2));
        const pref = form.elements.preference.value;
        const submitPatch = {
          status: form.elements.status.value || 'unknown',
          preference: pref,
          favorite: pref === '喜欢',
          rating: Number.isNaN(parsedRating) ? null : parsedRating,
          progress: Math.max(0, Math.min(100, Number(form.elements.progress.value) || 0)),
          progressText: form.elements.progressText.value.trim(),
          ...(canJournal && form.elements.reason.value !== form.elements.reason.defaultValue ? {reason: form.elements.reason.value.trim()} : {}),
          ...(canJournal && form.elements.review.value !== form.elements.review.defaultValue ? {review: form.elements.review.value.trim()} : {}),
          nextStep: form.elements.nextStep.value.trim(),
        };
        const sdEl = form.elements.startDate;
        if (sdEl && (sdEl.value !== sdEl.defaultValue || sdEl.dataset.explicitClear === '1')) {
          submitPatch.startDate = sdEl.value || '';
        }
        const edEl = form.elements.endDate;
        if (edEl && (edEl.value !== edEl.defaultValue || edEl.dataset.explicitClear === '1')) {
          submitPatch.endDate = edEl.value || '';
        }
        updateBookRecord(book.id, submitPatch);
        if (window.GaryNotionSync.hasStorageError()) return;
        dlg.close();
        showToast(`已保存《${book.title}》的阅读记录`);
      });
    }
  }

  // ==================== Backup / Export / Import ====================
  function openBackupModal() {
    const books = getMergedLibrary();
    const overrideCount = Object.keys(state.localStore.records || {}).length;
    const customCount = (state.localStore.customBooks || []).length;
    const syncInfo = state.notionSync.loaded
      ? `已加载（同步于 ${state.notionSync.syncedAt || '未知时间'}，含 ${state.notionSync.extraBooks.length} 本 Notion 新增书）`
      : '公开目录模式（个人阅读记录、评分与实体书架编号需登录右下角 Google 账号后实时同步）';

    document.getElementById('backupStatusBox').innerHTML = `
      <div><strong>当前书库总数：</strong>${books.length} 本（内置基线 ${DATA.books.length} 本 · 本机新增 ${customCount} 本）</div>
      <div><strong>Notion 自动同步：</strong>${esc(syncInfo)}</div>
      <div><strong>本机 localStorage 改动：</strong>${overrideCount} 条书籍记录覆盖</div>
    `;
    const dialog = document.getElementById('backupModal');
    if (!dialog.open) dialog.showModal();
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportJsonBackup(full = false) {
    if (full && (!window.GaryNotionSync.journalReady() || !state.notionSync.loaded)) return showToast('请先登录并完成同步');
    const books = getMergedLibrary();
    const payload = {
      version: 2, full,
      exportedAt: new Date().toISOString(),
      source: 'gary-reading-library',
      records: full ? Object.fromEntries(books.filter(b => state.localStore.records[b.id] || state.notionSync.records[b.id])
        .map(b => [b.id, {...b.record, shelf:b.shelf, pageId:state.notionSync.records[b.id]?.pageId}])) : state.localStore.records,
      customBooks: full ? [...state.notionSync.extraBooks, ...state.localStore.customBooks] : state.localStore.customBooks,
      pending: window.GaryNotionSync.getQueue('books'),
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`reading-library-backup-${stamp}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    showToast('已导出 JSON 备份文件');
  }

  function exportMarkdownJournal() {
    const books = getMergedLibrary();
    const noted = books.filter((b) => b.record.status === 'read' || b.record.favorite || typeof b.record.rating === 'number' || (b.record.review || '').trim() || (b.record.reason || '').trim());
    const lines = [
      `# 个人阅读书库手账（导出于 ${new Date().toISOString().slice(0, 10)}）`,
      '',
      `总计收录 ${books.length} 本，其中已读 / 评分 / 写过感想共 ${noted.length} 本。`,
      '',
    ];
    for (const b of noted) {
      const db = b.ratings?.douban?.score ? `豆瓣 ${b.ratings.douban.score.toFixed(1)}` : '豆瓣暂无';
      const mine = typeof b.record.rating === 'number' ? ` · 我的评分 ${formatScore(b.record.rating)}` : '';
      const fav = b.record.favorite ? ' · ♥ 喜欢' : '';
      lines.push(`## 《${b.title}》 — ${b.author}`);
      lines.push(`- 分区：${b.partition} · 状态：${STATUS_META[b.record.status]?.label || b.record.status} · ${db}${mine}${fav}`);
      if (b.ratings?.douban?.url) lines.push(`- 豆瓣链接：${b.ratings.douban.url}`);
      if ((b.record.reason || '').trim()) lines.push(`- 喜好理由：${b.record.reason.trim()}`);
      if ((b.record.review || '').trim()) {
        lines.push('');
        lines.push(b.record.review.trim());
      }
      lines.push('');
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`reading-notes-${stamp}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('已导出 Markdown 阅读手账');
  }

  function handleImportJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (parsed?.source !== 'gary-reading-library' || ![1,2].includes(parsed.version) ||
            !Array.isArray(parsed.customBooks) || !parsed.records || Array.isArray(parsed.records) ||
            typeof parsed.records !== 'object') throw new Error();
        const additions = new Map();
        const current = new Map(getMergedLibrary().map(b => [b.id, b.record]));
        for (const b of parsed.customBooks) {
          if (!/^(custom|notion)-[\w-]+$/.test(b?.id) || typeof b.title !== 'string') throw new Error();
          if (current.has(b.id)) continue;
          additions.set(b.id, {...b, links: (Array.isArray(b.links) ? b.links : []).filter(link => /^https?:\/\//i.test(link?.url)),
            tags: Array.isArray(b.tags) ? b.tags : [], isCustom:true});
        }
        const rows = Object.entries(parsed.records).filter(([id, rec]) => {
          if (!rec || typeof rec !== 'object' || !Object.hasOwn(STATUS_META, rec.status)) throw new Error();
          if (!current.has(id)) return additions.has(id);
          const latest = current.get(id).updated;
          return !latest || parseTimestamp(rec.updated) > parseTimestamp(latest);
        });
        if ((parsed.full || parsed.customBooks.some(b => b.initialRecord?.review || b.initialRecord?.reason || b.shelf) || rows.some(([,r]) => r.reason || r.review || r.shelf)) && !window.GaryNotionSync.journalReady()) {
          return showToast('含私人记录，请登录并完成同步后恢复');
        }
        const mergedCount = rows.length, addedCustom = additions.size;
        if (!confirm(`合并 ${mergedCount} 条记录，新增 ${addedCustom} 本书。跳过较新或相同记录，保留导入前快照，不自动上传。`)) return;
        if (!window.GaryNotionSync.saveStored('books.beforeImport', JSON.stringify(state.localStore))) return;
        state.localStore.customBooks.push(...additions.values());
        for (const [id, rec] of rows) state.localStore.records[id] = rec;
        saveLocalStore();
        window.GaryNotionSync.offerUndo('books.beforeImport', document.getElementById('undoImport'),
          () => state.localStore, snapshot => {
            state.localStore = snapshot;
            saveLocalStore();
            renderAll();
            openBackupModal();
          });
        renderAll();
        openBackupModal();
        showToast(`导入成功：合并 ${mergedCount} 条记录、新增 ${addedCustom} 本自建书`);
      } catch {
        showToast('JSON 备份格式无效，请检查文件内容');
      }
    };
    reader.readAsText(file, 'utf-8');
  }

  // ==================== Master Render ====================
  function renderAll() {
    const books = getMergedLibrary();
    renderHeaderAndStats(books);
    renderLibraryView(books);
    if (state.view === 'recommend') renderRecommendView();
    if (state.view === 'notes') renderNotesView();
    if (state.view === 'shelf') renderShelfView();
  }

  // ==================== Event Delegation & Wiring ====================
  function bindEvents() {
    // Primary nav tabs
    document.querySelectorAll('.nav-tab').forEach((tab) => {
      tab.addEventListener('click', () => setView(tab.dataset.view));
    });
    document.getElementById('brandHomeLink').addEventListener('click', (e) => {
      e.preventDefault();
      setView('library');
    });

    // Theme toggle
    document.getElementById('btnThemeToggle').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
    });

    // Hero shortcuts
    document.getElementById('btnContinueReading').addEventListener('click', (e) => {
      const id = e.currentTarget.dataset.bookId;
      if (id) openBookModal(id, false);
      else document.getElementById('libraryGrid').scrollIntoView();
    });
    document.getElementById('btnGoRecommend').addEventListener('click', () => setView('recommend'));
    document.getElementById('btnQuickTriage').addEventListener('click', () => {
      state.libraryFilter.status = 'unknown';
      state.libraryFilter.partition = 'all';
      state.libraryFilter.limit = 10;
      renderAll();
      document.getElementById('libraryGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // Stat ledger quick filter
    document.querySelectorAll('.stat-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        state.libraryFilter.status = cell.dataset.statFilter || 'all';
        state.libraryFilter.limit = PAGE_SIZE;
        renderAll();
      });
    });

    // Library search & dropdowns
    const searchInput = document.getElementById('searchInput');
    const clearSearch = document.getElementById('btnClearSearch');
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      clearSearch.hidden = !searchInput.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.libraryFilter.query = searchInput.value;
        state.libraryFilter.limit = PAGE_SIZE;
        renderLibraryView(getMergedLibrary());
      }, 120);
    });
    clearSearch.addEventListener('click', () => {
      searchInput.value = '';
      clearSearch.hidden = true;
      state.libraryFilter.query = '';
      renderLibraryView(getMergedLibrary());
    });

    document.getElementById('tagSelect').addEventListener('change', (e) => {
      state.libraryFilter.tag = e.target.value;
      state.libraryFilter.limit = PAGE_SIZE;
      renderLibraryView(getMergedLibrary());
    });
    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.libraryFilter.sort = e.target.value;
      renderLibraryView(getMergedLibrary());
    });

    document.getElementById('partitionPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-partition]');
      if (!btn) return;
      state.libraryFilter.partition = btn.dataset.partition;
      state.libraryFilter.limit = PAGE_SIZE;
      renderLibraryView(getMergedLibrary());
    });

    document.getElementById('statusPills').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-status]');
      if (!btn) return;
      state.libraryFilter.status = btn.dataset.status;
      state.libraryFilter.limit = PAGE_SIZE;
      renderAll();
    });

    document.getElementById('activeFilterChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-clear-filter]');
      if (!btn) return;
      const key = btn.dataset.clearFilter;
      if (key === 'query') {
        state.libraryFilter.query = '';
        searchInput.value = '';
        clearSearch.hidden = true;
      } else if (key === 'partition') {
        state.libraryFilter.partition = 'all';
      } else if (key === 'status') {
        state.libraryFilter.status = 'all';
      } else if (key === 'tag') {
        state.libraryFilter.tag = '';
      }
      renderAll();
    });

    document.getElementById('btnResetFilters').addEventListener('click', resetLibraryFilters);

    document.getElementById('btnLoadMore').addEventListener('click', () => {
      state.libraryFilter.limit += PAGE_SIZE;
      renderLibraryView(getMergedLibrary());
    });
    document.getElementById('btnShowAll').addEventListener('click', () => {
      state.libraryFilter.limit = 9999;
      renderLibraryView(getMergedLibrary());
    });

    // Recommend controls
    document.getElementById('presetChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset-id]');
      if (!btn) return;
      const preset = (DATA.tastePresets || []).find((p) => p.id === btn.dataset.presetId);
      if (!preset) return;
      if (state.recommend.activePreset === preset.id) {
        state.recommend.activePreset = '';
        state.recommend.selectedTags.clear();
      } else {
        state.recommend.activePreset = preset.id;
        state.recommend.selectedTags = new Set(preset.tags);
      }
      renderRecommendView();
    });

    document.getElementById('btnClearRecTags').addEventListener('click', () => {
      state.recommend.selectedTags.clear();
      state.recommend.activePreset = '';
      renderRecommendView();
    });

    document.getElementById('tagMatrix').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rec-tag]');
      if (!btn) return;
      const tag = btn.dataset.recTag;
      if (state.recommend.selectedTags.has(tag)) {
        state.recommend.selectedTags.delete(tag);
      } else {
        state.recommend.selectedTags.add(tag);
      }
      state.recommend.activePreset = '';
      renderRecommendView();
    });

    document.getElementById('recPoolControl').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pool]');
      if (!btn) return;
      state.recommend.pool = btn.dataset.pool;
      renderRecommendView();
    });

    document.getElementById('recModeControl').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-mode]');
      if (!btn) return;
      state.recommend.mode = btn.dataset.mode;
      renderRecommendView();
    });

    document.getElementById('recScoreControl').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-min-score]');
      if (!btn) return;
      state.recommend.minScore = Number(btn.dataset.minScore) || 0;
      renderRecommendView();
    });

    document.getElementById('btnCopyAiPrompt').addEventListener('click', copyAiPrompt);

    // Notes controls
    document.getElementById('notesSearchInput').addEventListener('input', (e) => {
      state.notesFilter.query = e.target.value;
      renderNotesView();
    });
    document.getElementById('notesPartitionSelect').addEventListener('change', (e) => {
      state.notesFilter.partition = e.target.value;
      renderNotesView();
    });
    document.getElementById('btnNotesLikedOnly').addEventListener('click', () => {
      state.notesFilter.likedOnly = !state.notesFilter.likedOnly;
      renderNotesView();
    });
    document.getElementById('notesSortSelect').addEventListener('change', (e) => {
      state.notesFilter.sort = e.target.value;
      renderNotesView();
    });
    document.getElementById('btnExportMdFromNotes').addEventListener('click', exportMarkdownJournal);

    // Shelf controls
    document.getElementById('shelfFilterControl').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-shelf-filter]');
      if (!btn) return;
      state.shelfFilter = btn.dataset.shelfFilter;
      renderShelfView();
    });

    // Global delegated clicks on cards / modals
    document.addEventListener('click', (e) => {
      // Quick read toggle
      const readBtn = e.target.closest('[data-quick-read]');
      if (readBtn) {
        const id = readBtn.dataset.quickRead;
        const book = getMergedLibrary().find((b) => b.id === id);
        if (book) {
          const nextStatus = book.record.status === 'read' ? 'unknown' : 'read';
          updateBookRecord(id, { status: nextStatus, progress: nextStatus === 'read' ? 100 : 0 });
          showToast(nextStatus === 'read' ? `已将《${book.title}》标为「已读」` : `已取消《${book.title}》的已读状态`);
        }
        return;
      }

      // Quick favorite toggle
      const favBtn = e.target.closest('[data-quick-fav]');
      if (favBtn) {
        const id = favBtn.dataset.quickFav;
        const book = getMergedLibrary().find((b) => b.id === id);
        if (book) {
          const nextFav = !book.record.favorite;
          updateBookRecord(id, { favorite: nextFav });
          showToast(nextFav ? `已喜欢《${book.title}》 ♥（已更新推书权重）` : `已取消喜欢《${book.title}》`);
        }
        return;
      }

      // Quick rating popover trigger
      const rateBtn = e.target.closest('[data-quick-rate]');
      if (rateBtn) {
        const id = rateBtn.dataset.quickRate;
        if (state.popoverBookId === id) {
          closeRatingPopover();
        } else {
          openRatingPopover(id, rateBtn);
        }
        return;
      }

      // Filter by tag on library card
      const tagBtn = e.target.closest('[data-filter-tag]');
      if (tagBtn) {
        const tag = tagBtn.dataset.filterTag;
        state.libraryFilter.tag = state.libraryFilter.tag === tag ? '' : tag;
        state.libraryFilter.limit = PAGE_SIZE;
        renderLibraryView(getMergedLibrary());
        return;
      }

      // Recommend want toggle (library book)
      const recWantBtn = e.target.closest('[data-rec-want]');
      if (recWantBtn) {
        const id = recWantBtn.dataset.recWant;
        const book = getMergedLibrary().find((b) => b.id === id);
        if (book) {
          const nextStatus = book.record.status === 'want' ? 'unknown' : 'want';
          updateBookRecord(id, { status: nextStatus });
          showToast(nextStatus === 'want' ? `已将《${book.title}》加入想读` : `已取消《${book.title}》的想读标记`);
        }
        return;
      }

      // Recommend add discovery book
      const addDiscBtn = e.target.closest('[data-add-discovery]');
      if (addDiscBtn) {
        addDiscoveryToLibrary(addDiscBtn.dataset.addDiscovery);
        return;
      }

      // Open detail modal
      const detailTrigger = e.target.closest('[data-open-detail]');
      if (detailTrigger && !e.target.closest('[data-stop-card]')) {
        openBookModal(
          detailTrigger.dataset.openDetail,
          detailTrigger.dataset.isDiscovery === '1',
          detailTrigger.dataset.focusReview === '1'
        );
        return;
      }

      // Close popover if clicking outside
      const pop = document.getElementById('ratingPopover');
      if (pop && !pop.hidden && !e.target.closest('#ratingPopover')) {
        closeRatingPopover();
      }
    });

    // Popover buttons
    document.getElementById('btnCloseRatingPopover').addEventListener('click', closeRatingPopover);
    document.getElementById('ratingPresets').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preset-score]');
      if (!btn || !state.popoverBookId) return;
      const score = Number(btn.dataset.presetScore);
      const book = getMergedLibrary().find((b) => b.id === state.popoverBookId);
      updateBookRecord(state.popoverBookId, { rating: score });
      closeRatingPopover();
      if (book) showToast(`已给《${book.title}》打分 ${formatScore(score)}`);
    });
    document.getElementById('btnApplyCustomRating').addEventListener('click', () => {
      if (!state.popoverBookId) return;
      const val = Number(document.getElementById('ratingCustomInput').value);
      if (Number.isNaN(val) || val < 0 || val > 10) {
        showToast('请输入 0 到 10 之间的评分');
        return;
      }
      const rounded = Math.round(val * 2) / 2;
      const book = getMergedLibrary().find((b) => b.id === state.popoverBookId);
      updateBookRecord(state.popoverBookId, { rating: rounded });
      closeRatingPopover();
      if (book) showToast(`已给《${book.title}》打分 ${formatScore(rounded)}`);
    });
    document.getElementById('btnClearRating').addEventListener('click', () => {
      if (!state.popoverBookId) return;
      updateBookRecord(state.popoverBookId, { rating: null });
      closeRatingPopover();
      showToast('已清除个人评分');
    });

    // Book Modal close & backdrop click
    const bookModal = document.getElementById('bookModal');
    document.getElementById('btnCloseBookModal').addEventListener('click', () => bookModal.close());
    bookModal.addEventListener('click', (e) => {
      if (e.target === bookModal) bookModal.close();
    });

    // Add Book Modal
    const addModal = document.getElementById('addBookModal');
    const addForm = document.getElementById('addBookForm');
    document.getElementById('btnAddBook').addEventListener('click', () => {
      addForm.reset();
      addModal.showModal();
    });
    document.getElementById('btnCloseAddBook').addEventListener('click', () => addModal.close());
    document.getElementById('btnCancelAddBook').addEventListener('click', () => addModal.close());
    addModal.addEventListener('click', (e) => {
      if (e.target === addModal) addModal.close();
    });
    addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = addForm.elements.title.value.trim();
      const author = addForm.elements.author.value.trim();
      if (!title || !author) return;
      const id = `custom-${Date.now().toString(36)}`;
      const partition = addForm.elements.partition.value || '科幻';
      const yearRaw = addForm.elements.year.value.trim();
      const year = yearRaw ? Number(yearRaw) : null;
      const same = getAllLibraryBooks().find(b => normalizeTitle(b.title) === normalizeTitle(title));
      if (same && !confirm(`已有同名书《${same.title}》 · ${same.author} · ${same.year || '年份未知'}。仍单独加入这个版本吗？`)) return;
      const status = addForm.elements.status.value || 'want';
      const dbScoreRaw = addForm.elements.doubanScore.value.trim();
      const dbUrl = addForm.elements.doubanUrl.value.trim();
      const tags = addForm.elements.tags.value.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
      const summary = addForm.elements.summary.value.trim();
      const ratingRaw = addForm.elements.rating.value.trim();
      const rating = ratingRaw !== '' ? Math.max(0, Math.min(10, Math.round(Number(ratingRaw) * 2) / 2)) : null;
      const pref = addForm.elements.preference.value;
      const review = addForm.elements.review.value.trim();
      const startDate = String(addForm.elements.startDate?.value || '').trim();
      const endDate = String(addForm.elements.endDate?.value || '').trim();
      if (review && !window.GaryNotionSync.journalReady()) return showToast('请先登录并同步，再填写感受');

      const ratings = {};
      const links = [];
      if (dbScoreRaw !== '' && !Number.isNaN(Number(dbScoreRaw))) {
        const url = /^https?:\/\//i.test(dbUrl)
          ? dbUrl
          : `https://search.douban.com/book/subject_search?search_text=${encodeURIComponent(title)}`;
        ratings.douban = { score: Number(dbScoreRaw), url, date: new Date().toISOString().slice(0, 7) };
        links.push({ label: /^https?:\/\//i.test(dbUrl) ? '豆瓣读书' : '豆瓣搜索', url, kind: 'douban' });
      } else if (/^https?:\/\//i.test(dbUrl)) {
        links.push({ label: '豆瓣读书', url: dbUrl, kind: 'douban' });
      } else {
        links.push({ label: '豆瓣搜索', url: `https://search.douban.com/book/subject_search?search_text=${encodeURIComponent(title)}`, kind: 'douban' });
      }

      const newBook = {
        id,
        notionId: '',
        title,
        en: '',
        author,
        year,
        partition,
        tags: tags.length ? tags : [PARTITION_MAP.get(partition)?.tags?.[0] || '随笔与杂文'],
        series: '',
        volume: null,
        shelf: '',
        collectionSources: [],
        versionScope: '',
        summary,
        ratings,
        links,
        cover: '',
        match: null,
        isCustom: true,
        initialRecord: {
          status,
          preference: pref,
          favorite: pref === '喜欢',
          rating,
          progress: status === 'read' ? 100 : 0,
          progressText: '',
          review,
          reason: '',
          nextStep: '',
          startDate,
          endDate,
          lastExperienceDate: endDate || '',
          updated: new Date().toISOString(),
        },
      };
      state.localStore.customBooks.push(newBook);
      state.localStore.records[id] = { ...newBook.initialRecord };
      saveLocalStore();
      if (!window.GaryNotionSync.hasStorageError()) addModal.close();
      renderAll();

      const ext = buildExternalRatingMeta(newBook);
      const createItem = {
        id,
        title,
        author,
        year,
        partition,
        tags: newBook.tags,
        summary,
        status,
        preference: pref,
        favorite: pref === '喜欢',
        rating,
        review,
        ...ext,
      };
      if (startDate) createItem.startDate = startDate;
      if (endDate) createItem.endDate = endDate;
      window.GaryNotionSync?.create('books', {
        id,
        title,
        en: '',
        item: createItem,
      });
      showToast(`已将《${title}》加入个人阅读书库`);
    });

    document.getElementById('backfillModeToggle')?.addEventListener('change', (e) => {
      state.backfillMode = Boolean(e.target.checked);
      showToast(state.backfillMode ? '已开启补录模式：改状态不自动填写今天日期' : '已关闭补录模式');
    });

    // Backup Modal
    const backupModal = document.getElementById('backupModal');
    document.getElementById('btnBackup').addEventListener('click', openBackupModal);
    document.getElementById('btnCloseBackup').addEventListener('click', () => backupModal.close());
    backupModal.addEventListener('click', (e) => {
      if (e.target === backupModal) backupModal.close();
    });
    document.getElementById('btnExportJson').addEventListener('click', () => exportJsonBackup(true));
    document.getElementById('btnExportLocal').addEventListener('click', () => exportJsonBackup());
    document.getElementById('btnExportMd').addEventListener('click', exportMarkdownJournal);
    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      handleImportJson(e.target.files?.[0]);
      e.target.value = '';
    });
    document.getElementById('btnResetLocal').addEventListener('click', () => {
      if (!window.GaryNotionSync.clearLocalQueue('books')) return;
      state.localStore = { version: 1, records: {}, customBooks: [] };
      saveLocalStore();
      backupModal.close();
      renderAll();
      showToast('已重置为 Notion / 基线快照状态');
    });

    // Prompt Modal
    const promptModal = document.getElementById('promptModal');
    document.getElementById('btnClosePromptModal').addEventListener('click', () => promptModal.close());
    document.getElementById('btnClosePromptModal2').addEventListener('click', () => promptModal.close());
    promptModal.addEventListener('click', (e) => {
      if (e.target === promptModal) promptModal.close();
    });
    document.getElementById('btnCopyPromptAgain').addEventListener('click', async () => {
      const ta = document.getElementById('aiPromptTextarea');
      ta.select();
      try {
        await navigator.clipboard.writeText(ta.value);
        showToast('已再次复制 Prompt');
      } catch {
        document.execCommand('copy');
        showToast('已复制 Prompt');
      }
    });

    // Hash change + Escape key for popover
    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash && hash !== state.view) setView(hash, false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeRatingPopover();
    });
  }

  // ==================== Boot ====================
  window.GaryJournal.mount('books', () => getMergedLibrary().map(b => ({
    id:b.id,title:b.title,pageId:b.notionId,done:b.record.status==='read',
    rec:state.notionSync.records[b.id] || state.notionSync.records[b.notionId] || b.record
  })));
  initTheme();
  populateSelectControls();
  bindEvents();
  const initialHash = window.location.hash.replace(/^#/, '');
  setView(initialHash || 'library', false);
  renderAll();
  window.GaryNav?.connect(openBookModal);
  window.GaryNotionSync?.register('books', {
    onScopeChange() { state.localStore=loadLocalStore(); renderAll(); },
    onDiscard({id}) {
      delete state.localStore.records[id];
      saveLocalStore();
      renderAll();
      if (state.activeModalBookId === id && document.querySelector('dialog[open] #modalReviewTextarea')) openBookModal(id);
    },
    onLiveState: applyNotionPayload,
    onSynced: ({ op, result }) => {
      if (result?.pageId && op?.id) {
        const custom = state.localStore.customBooks.find((b) => b.id === op.id);
        if (custom && !custom.notionId) {
          custom.notionId = result.pageId;
          saveLocalStore();
        }
      }
    },
  });
})();
