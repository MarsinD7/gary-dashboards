(() => {
  'use strict';

  const DATA = window.MUSIC_DATA;
  if (!DATA || !Array.isArray(DATA.tracks)) return;
  if (DATA.meta?.playlistUrl) {
    const headerLink = document.getElementById('playlistAppleLink');
    if (headerLink) headerLink.href = DATA.meta.playlistUrl;
    const playerLink = document.getElementById('playerAppleLink');
    if (playerLink) playerLink.href = DATA.meta.playlistUrl;
  }

  const THEME_KEY = 'gary_music_theme_v1';
  const CACHE_KEY = 'gary_music_cache_v1';
  const DRAFTS_KEY = 'gary_music_drafts_v1';
  const RECOVERY_KEY = 'gary_music_recovery_v1';
  const SYNC_QUEUE_KEY = 'gary.notion-sync.queue.v1.music';
  const CACHE_SCHEMA_VERSION = 2;
  const PAGE_CHUNK = 60;

  const STATUS_OPTIONS = ['未表态', '常听循环', '在听', '待听', '暂别'];
  const PREF_OPTIONS = ['喜欢', '一般', '不喜欢'];
  const TRIAGED_PREFS = new Set(PREF_OPTIONS);
  const VALID_STATUS_SET = new Set(STATUS_OPTIONS);

  const state = {
    view: 'library',
    craftTab: 'guitar',
    activePresetId: DATA.tastePresets?.[0]?.id || 'mayday-live',
    recSeed: 0,
    recHistory: {},
    recCache: {},
    density: 'grid',
    libraryLimit: PAGE_CHUNK,
    filters: {
      search: '',
      partition: 'all',
      status: 'all',
      preference: 'all',
      feature: 'all',
      language: 'all',
      sort: 'index',
    },
    triage: {
      partition: 'all',
      autoPlay: false,
      skippedIds: new Set(),
      currentId: null,
    },
    notesFilter: 'all',
    notesSearch: '',
    player: {
      queue: [],
      trackId: null,
      playing: false,
      currentTime: 0,
      duration: 30,
    },
    modalTrackId: null,
    modalSaving: false,
    live: {
      signedIn: false,
      syncedAt: null,
      cloudRecords: {},
      cloudExtraTracks: [],
      records: {},
      extraTracks: [],
      hiddenIds: new Set(),
    },
    syncMeta: {
      failedById: {},
      lastError: '',
      pendingQueue: [],
    },
    drafts: {},
    recovery: {
      items: [],
      dismissed: false,
    },
  };

  // ==================== Utilities ====================
  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(val) {
    if (!val) return '';
    try {
      const u = new URL(String(val));
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
    } catch {
      return '';
    }
  }

  function formatSec(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function formatBeijingStamp(date = new Date()) {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(date)
      .slice(0, 16);
  }

  function normalizeSongTitle(title) {
    let s = String(title || '').toLowerCase();
    s = s.replace(/\([^)]*(live|版|版本|新版|重录|reimagined|taylor|single|remaster|acoustic|demo|电影|电视|插曲|主题曲|片头|片尾|加长|remix|feat\.[^)]*)[^)]*\)/gi, '');
    s = s.replace(/\[[^\]]*(live|life live|版|版本|reimagined|acoustic|demo|remaster)[^\]]*\]/gi, '');
    s = s.replace(/#maydayblue20th/gi, '');
    s = s.replace(/（[^）]*）/g, '');
    s = s.replace(/[-–—]\s*(live|single|新版|重录版).*$/i, '');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function normalizeArtistKey(artist) {
    return String(artist || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s·•:：\-—–_'"`’‘“”《》【】()（）!?！？,，.。/]/g, '')
      .trim();
  }

  function songDedupKey(track) {
    return `${normalizeSongTitle(track?.title)}::${normalizeArtistKey(track?.artist)}`;
  }

  function stableHash(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function normalizeRatingValue(raw) {
    if (raw === undefined) return undefined;
    if (raw === null) return null;
    const str = String(raw).trim();
    if (str === '') return null;
    const num = Number(str);
    if (!Number.isFinite(num) || num < 0 || num > 10) return null;
    return Math.round(num * 100) / 100;
  }

  function parseTimelineEntries(reviewText) {
    const raw = String(reviewText || '').trim();
    if (!raw) return [];
    const blocks = raw.split(/\n{2,}(?=〔\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}〕)/);
    return blocks
      .map((block) => {
        const m = block.match(/^〔(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})〕\n?([\s\S]*)$/);
        if (m) return { stamp: m[1], body: m[2].trim() };
        return { stamp: '', body: block.trim() };
      })
      .filter((x) => x.body);
  }

  function appendTimelineEntry(existingReview, noteText, timestamp) {
    const cleanNote = String(noteText || '').trim();
    const base = String(existingReview || '').trim();
    if (!cleanNote) return { nextReview: base, appended: false, deduplicated: false };

    const entries = parseTimelineEntries(base);
    const last = entries.at(-1);
    if (last && last.body === cleanNote) {
      return { nextReview: base, appended: false, deduplicated: true };
    }

    const stamp = timestamp || formatBeijingStamp();
    const block = `〔${stamp}〕\n${cleanNote}`;
    const nextReview = [base, block].filter(Boolean).join('\n\n');
    if (nextReview.length > 12000) {
      throw new Error('听感历史总字数超过 12000 字上限，请缩短本次内容。');
    }
    return { nextReview, appended: true, deduplicated: false };
  }

  function buildTrackDiffPatch(prevRec, nextInput) {
    const prev = prevRec || defaultRecord();
    const patch = {};

    if (Object.hasOwn(nextInput, 'status')) {
      const nextStatus = VALID_STATUS_SET.has(nextInput.status) ? nextInput.status : prev.status || '未表态';
      if (nextStatus !== (prev.status || '未表态')) {
        patch.status = nextStatus;
      }
    }

    if (Object.hasOwn(nextInput, 'preference')) {
      const nextPref = TRIAGED_PREFS.has(nextInput.preference) ? nextInput.preference : '';
      if (nextPref !== (prev.preference || '')) {
        patch.preference = nextPref;
      }
    }

    if (Object.hasOwn(nextInput, 'rating')) {
      const nextRating = normalizeRatingValue(nextInput.rating);
      const prevRating = normalizeRatingValue(prev.rating ?? null);
      if (nextRating !== prevRating) {
        patch.rating = nextRating;
      }
    }

    if (Object.hasOwn(nextInput, 'reason')) {
      const nextReason = String(nextInput.reason ?? '').trim();
      if (nextReason.length > 4000) {
        throw new Error('一句话喜好理由不能超过 4000 字。');
      }
      if (nextReason !== String(prev.reason || '').trim()) {
        patch.reason = nextReason;
      }
    }

    if (Object.hasOwn(nextInput, 'review')) {
      const nextReview = String(nextInput.review ?? '');
      if (nextReview.length > 12000) {
        throw new Error('听感随手记合计上限为 12000 字。');
      }
      if (nextReview !== String(prev.review || '')) {
        patch.review = nextReview;
      }
    }

    if (Object.hasOwn(nextInput, 'tags') && Array.isArray(nextInput.tags)) {
      const prevTags = Array.isArray(prev.tags) ? prev.tags : [];
      if (JSON.stringify(nextInput.tags) !== JSON.stringify(prevTags)) {
        patch.tags = [...nextInput.tags];
      }
    }

    if (Object.hasOwn(nextInput, 'guitarScore')) {
      const nextGs = String(nextInput.guitarScore || '').trim();
      if (nextGs !== String(prev.guitarScore || '').trim()) {
        patch.guitarScore = nextGs;
      }
    }

    return patch;
  }

  // ==================== Single Source of Truth Predicates ====================
  function isTrackTriaged(track) {
    const rec = track?.record || defaultRecord(track);
    return TRIAGED_PREFS.has(rec.preference) || (rec.rating !== null && rec.rating !== undefined);
  }

  function isInSourcePlaylist(track) {
    return track?.playlistStatus === 'All in 在列';
  }

  function countUniqueGuitarSongs(lib, disc) {
    const seen = new Set();
    for (const item of [...(lib || []), ...(disc || []).filter((d) => !d.inLibrary)]) {
      if (!item?.guitarScore) continue;
      seen.add(songDedupKey(item));
    }
    return seen.size;
  }

  function hexToAmbientRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return '224, 122, 60';
    let r = parseInt(clean.slice(0, 2), 16);
    let g = parseInt(clean.slice(2, 4), 16);
    let b = parseInt(clean.slice(4, 6), 16);
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luma < 36 || luma > 228) return '224, 122, 60';
    const factor = luma < 90 ? 1.45 : 1.0;
    r = Math.min(235, Math.round(r * factor));
    g = Math.min(220, Math.round(g * factor));
    b = Math.min(220, Math.round(b * factor));
    return `${r}, ${g}, ${b}`;
  }

  function applyAmbientFromTrack(track) {
    const rgb = hexToAmbientRgb(track?.bgColor);
    document.documentElement.style.setProperty('--ambient-rgb', rgb);
  }

  let toastTimer = null;
  function showToast(msg) {
    if (window.GaryNotionSync.hasStorageError()) msg = "本机存储失败，请在离开前导出记录";
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3400);
  }

  // ==================== Drafts & Legacy Queue Quarantine ====================
  function loadDrafts() {
    try {
      const raw = window.GaryNotionSync.readStored(DRAFTS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      state.drafts = parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      state.drafts = {};
    }
  }

  function persistDrafts() {
    try {
      const keys = Object.keys(state.drafts || {});
      if (!keys.length) window.GaryNotionSync.saveStored(DRAFTS_KEY,null);
      else window.GaryNotionSync.saveStored(DRAFTS_KEY, JSON.stringify(state.drafts));
    } catch {
      // ignore quota
    }
  }

  function setTrackDraft(trackId, draft) {
    if (!trackId) return;
    if (!draft) {
      delete state.drafts[trackId];
    } else {
      state.drafts[trackId] = {
        ...draft,
        updatedAt: new Date().toISOString(),
      };
    }
    persistDrafts();
    renderSyncAlerts();
  }

  function loadRecovery() {
    state.recovery.items = [];
    try {
      const raw = window.GaryNotionSync.readStored(RECOVERY_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && Array.isArray(parsed.items)) {
        state.recovery.items = parsed.items;
      }
    } catch {
      state.recovery.items = [];
    }
  }

  function persistRecovery() {
    try {
      if (!state.recovery.items.length) window.GaryNotionSync.saveStored(RECOVERY_KEY,null);
      else window.GaryNotionSync.saveStored(RECOVERY_KEY, JSON.stringify({ items: state.recovery.items }));
    } catch {
      // ignore quota
    }
  }

  function quarantineLegacyStorageOnBoot() {
    loadDrafts();
    loadRecovery();
    const quarantined = [...state.recovery.items];
    const seenKeys = new Set(quarantined.map((x) => `${x.source}:${x.id}`));

    // 1. Inspect shared Notion sync queue BEFORE GaryNotionSync.register() auto-flushes it
    try {
      const rawQueue = window.GaryNotionSync.readStored(SYNC_QUEUE_KEY);
      const queue = rawQueue ? JSON.parse(rawQueue) : [];
      if (Array.isArray(queue) && queue.length) {
        const cleanQueue = [];
        for (const op of queue) {
          if (!op || typeof op !== 'object') continue;
          const isLegacyPatch =
            op.mode === 'patch' &&
            (!op.patch || typeof op.patch !== 'object' || Object.keys(op.patch).length === 0);
          const isLegacyCreate =
            op.mode === 'create' &&
            (!op.item || typeof op.item !== 'object' || !op.item.title);
          if (isLegacyPatch || isLegacyCreate) {
            const fields = {};
            for (const k of ['status', 'preference', 'rating', 'reason', 'review', 'tags', 'guitarScore']) {
              if (op[k] !== undefined && op[k] !== '' && op[k] !== null) {
                fields[k] = op[k];
              } else if (k === 'rating' && op[k] === 0) {
                fields[k] = 0;
              }
            }
            const recKey = `legacy-queue:${op.id || op.title || 'unknown'}`;
            if ((Object.keys(fields).length > 0 || isLegacyCreate) && !seenKeys.has(recKey)) {
              seenKeys.add(recKey);
              quarantined.push({
                id: op.id || `legacy-${stableHash(op.title || '')}`,
                appleId: op.appleId || '',
                pageId: op.pageId || '',
                title: op.title || '未命名曲目',
                artist: op.artist || '',
                mode: op.mode,
                source: 'legacy-queue',
                capturedAt: op.queuedAt || new Date().toISOString(),
                fields,
                rawItem: isLegacyCreate ? op : null,
              });
            }
          } else {
            cleanQueue.push(op);
          }
        }
        if (cleanQueue.length !== queue.length) {
          if (cleanQueue.length) window.GaryNotionSync.saveStored(SYNC_QUEUE_KEY, JSON.stringify(cleanQueue));
          else window.GaryNotionSync.saveStored(SYNC_QUEUE_KEY,null);
        }
      }
    } catch {
      // ignore malformed storage
    }

    // 2. Inspect legacy v1 cache (from a2b6e27 where failed PATCHes were still cached locally)
    try {
      const rawCache = window.GaryNotionSync.readStored(CACHE_KEY);
      const cache = rawCache ? JSON.parse(rawCache) : null;
      if (cache && typeof cache === 'object' && (!cache.schemaVersion || cache.schemaVersion < CACHE_SCHEMA_VERSION)) {
        const records = cache.records || {};
        const extraTracks = Array.isArray(cache.extraTracks) ? cache.extraTracks : [];
        const baseById = new Map((DATA.tracks || []).map((t) => [t.id, t]));
        const extraById = new Map(extraTracks.map((t) => [t.id, t]));

        for (const [key, rec] of Object.entries(records)) {
          if (!rec || typeof rec !== 'object') continue;
          if (key.startsWith('aid:') || /^[0-9a-f-]{32,36}$/i.test(key)) continue;
          const track = baseById.get(key) || extraById.get(key);
          const hasData =
            (rec.status && rec.status !== '未表态') ||
            Boolean(rec.preference) ||
            rec.rating != null ||
            Boolean(rec.reason) ||
            Boolean(rec.review);
          if (!hasData) continue;
          const recKey = `legacy-cache:${key}`;
          if (seenKeys.has(recKey)) continue;
          seenKeys.add(recKey);
          quarantined.push({
            id: key,
            appleId: track?.appleId || '',
            pageId: rec.pageId || track?.notionId || '',
            title: track?.title || key,
            artist: track?.artist || '',
            mode: extraById.has(key) ? 'create' : 'patch',
            source: 'legacy-cache',
            capturedAt: rec.updatedAt || cache.syncedAt || new Date().toISOString(),
            fields: {
              ...(rec.status ? { status: rec.status } : {}),
              ...(rec.preference ? { preference: rec.preference } : {}),
              ...(rec.rating != null ? { rating: rec.rating } : {}),
              ...(rec.reason ? { reason: rec.reason } : {}),
              ...(rec.review ? { review: rec.review } : {}),
            },
            rawItem: extraById.get(key) || null,
          });
        }
        // Upgrade cache marker without discarding user recovery snapshot
        window.GaryNotionSync.saveStored(
          CACHE_KEY,
          JSON.stringify({ ...cache, schemaVersion: CACHE_SCHEMA_VERSION })
        );
      }
    } catch {
      // ignore
    }

    state.recovery.items = quarantined;
    persistRecovery();
  }

  function getRecoveryDiffEntries() {
    const results = [];
    for (const item of state.recovery.items || []) {
      const cloud =
        state.live.cloudRecords[item.id] ||
        (item.pageId && state.live.cloudRecords[item.pageId]) ||
        (item.appleId && state.live.cloudRecords[`aid:${item.appleId}`]) ||
        null;

      const diffs = [];
      const labels = {
        status: '听歌状态',
        preference: '快捷喜好',
        rating: '个人评分',
        reason: '喜好理由',
        review: '听感随手记',
      };

      for (const field of ['status', 'preference', 'rating', 'reason', 'review']) {
        if (!Object.hasOwn(item.fields || {}, field)) continue;
        const localVal = item.fields[field];
        const cloudVal = cloud ? cloud[field] : field === 'status' ? '未表态' : field === 'rating' ? null : '';
        const normLocal = field === 'rating' ? normalizeRatingValue(localVal) : String(localVal ?? '').trim();
        const normCloud = field === 'rating' ? normalizeRatingValue(cloudVal) : String(cloudVal ?? '').trim();
        if (normLocal !== normCloud) {
          diffs.push({
            field,
            label: labels[field] || field,
            localVal: normLocal === null || normLocal === '' ? '（空）' : String(normLocal),
            cloudVal: normCloud === null || normCloud === '' ? '（空）' : String(normCloud),
            rawLocal: localVal,
            rawCloud: cloudVal,
          });
        }
      }

      if (diffs.length > 0 || (item.mode === 'create' && !cloud)) {
        results.push({ item, cloud, diffs });
      }
    }
    return results;
  }

  function pruneResolvedRecoveryItems() {
    if (!state.recovery.items.length || !state.live.signedIn) return;
    const activeIds = new Set(getRecoveryDiffEntries().map((e) => `${e.item.source}:${e.item.id}`));
    const next = state.recovery.items.filter((x) => activeIds.has(`${x.source}:${x.id}`));
    if (next.length !== state.recovery.items.length) {
      state.recovery.items = next;
      persistRecovery();
    }
  }

  // ==================== Data & Live Merge ====================
  function defaultRecord(track) {
    return {
      status: '未表态',
      preference: '',
      rating: null,
      reason: '',
      review: '',
      recommendCue: track?.why || track?.recommendCue || '',
      tags: Array.isArray(track?.tags) ? [...track.tags] : [],
      guitarScore: track?.guitarScore || '',
      pageId: track?.notionId || '',
      updated: '',
      updatedAt: '',
    };
  }

  function getPendingQueue() {
    return window.GaryNotionSync?.getQueue?.('music') || state.syncMeta.pendingQueue || [];
  }

  function rebuildEffectiveLiveState() {
    const records = {};
    for (const [k, v] of Object.entries(state.live.cloudRecords || {})) {
      records[k] = { ...v, tags: Array.isArray(v.tags) ? [...v.tags] : [] };
    }
    const extraTracks = (state.live.cloudExtraTracks || []).map((t) => ({ ...t }));
    const existingExtraIds = new Set(extraTracks.map((t) => t.id));
    const baseIds = new Set((DATA.tracks || []).map((t) => t.id));

    const queue = getPendingQueue();
    state.syncMeta.pendingQueue = queue;

    for (const op of queue) {
      if (!op || !op.id) continue;
      if (op.mode === 'create' && op.item) {
        const it = op.item;
        const rec = {
          status: VALID_STATUS_SET.has(it.status) ? it.status : '未表态',
          preference: TRIAGED_PREFS.has(it.preference) ? it.preference : '',
          rating: normalizeRatingValue(it.rating ?? null),
          reason: String(it.reason || ''),
          review: String(it.review || ''),
          recommendCue: String(it.recommendCue || it.why || ''),
          tags: Array.isArray(it.tags) ? [...it.tags] : [],
          guitarScore: String(it.guitarScore || ''),
          playlistStatus: it.playlistStatus || '推荐池收录',
          pageId: op.pageId || records[op.id]?.pageId || '',
          updated: op.queuedAt || new Date().toISOString(),
          updatedAt: op.queuedAt || new Date().toISOString(),
        };
        if (!baseIds.has(op.id) && !existingExtraIds.has(op.id)) {
          existingExtraIds.add(op.id);
          extraTracks.unshift({
            ...it,
            id: op.id,
            appleId: String(it.appleId || op.id),
            notionId: op.pageId || '',
            initialRecord: rec,
          });
        }
        records[op.id] = { ...(records[op.id] || {}), ...rec };
        if (it.appleId) records[`aid:${it.appleId}`] = records[op.id];
      } else if (op.mode === 'patch' && op.patch && typeof op.patch === 'object') {
        const prev =
          records[op.id] ||
          (op.pageId && records[op.pageId]) ||
          defaultRecord((DATA.tracks || []).find((t) => t.id === op.id));
        const nextRec = {
          ...prev,
          ...op.patch,
          updated: op.queuedAt || prev.updated || new Date().toISOString(),
          updatedAt: op.queuedAt || prev.updatedAt || new Date().toISOString(),
        };
        records[op.id] = nextRec;
        if (nextRec.pageId) records[nextRec.pageId] = nextRec;
        const matchedTrack = (DATA.tracks || []).find((t) => t.id === op.id) || extraTracks.find((t) => t.id === op.id);
        if (matchedTrack?.appleId) records[`aid:${matchedTrack.appleId}`] = nextRec;
      }
    }

    state.live.records = records;
    state.live.extraTracks = extraTracks;
  }

  function findLiveRecord(track) {
    if (!track) return null;
    const recs = state.live.records || {};
    if (track.appleId && recs[`aid:${track.appleId}`]) return recs[`aid:${track.appleId}`];
    if (track.id && recs[track.id]) return recs[track.id];
    if (track.notionId && recs[track.notionId]) return recs[track.notionId];
    if (track.appleId && recs[`aid:${track.appleId}`]) return recs[`aid:${track.appleId}`];
    return null;
  }

  function findCloudRecord(track) {
    if (!track) return null;
    const recs = state.live.cloudRecords || {};
    if (track.appleId && recs[`aid:${track.appleId}`]) return recs[`aid:${track.appleId}`];
    if (track.id && recs[track.id]) return recs[track.id];
    if (track.notionId && recs[track.notionId]) return recs[track.notionId];
    if (track.appleId && recs[`aid:${track.appleId}`]) return recs[`aid:${track.appleId}`];
    return null;
  }

  function mergeTrack(raw, isExtra = false) {
    const base = defaultRecord(raw);
    const live = findLiveRecord(raw) || raw.initialRecord || null;
    const rec = live
      ? {
          status: VALID_STATUS_SET.has(live.status) ? live.status : base.status,
          preference: TRIAGED_PREFS.has(live.preference) ? live.preference : '',
          rating: normalizeRatingValue(live.rating ?? null),
          reason: String(live.reason || ''),
          review: String(live.review || ''),
          recommendCue: String(live.recommendCue || raw.why || raw.recommendCue || ''),
          tags: Array.isArray(live.tags) && live.tags.length ? [...live.tags] : base.tags,
          guitarScore: live.guitarScore !== undefined ? String(live.guitarScore || '') : base.guitarScore,
          guitarLinks: live.guitarLinks && typeof live.guitarLinks === 'object' ? live.guitarLinks : null,
          pageId: live.pageId || raw.notionId || '',
          updated: live.updated || live.updatedAt || '',
          updatedAt: live.updatedAt || live.updated || '',
        }
      : { ...base, guitarLinks: null };

    return {
      ...raw,
      notionId: rec.pageId || raw.notionId || '',
      playlistStatus: live?.playlistStatus || raw.playlistStatus || (isExtra ? '手动补充' : 'All in 在列'),
      tags: rec.tags.length ? rec.tags : raw.tags || [],
      guitarScore: rec.guitarScore || raw.guitarScore || '',
      guitarLinks: rec.guitarLinks || null,
      recommendCue: rec.recommendCue || raw.why || raw.recommendCue || '',
      isExtra,
      record: rec,
    };
  }

  function getMergedLibrary() {
    const hidden = state.live.hiddenIds;
    const seenAppleIds = new Set();
    const list = [];

    for (const t of DATA.tracks) {
      if (hidden.has(t.id) || (t.notionId && hidden.has(t.notionId))) continue;
      seenAppleIds.add(String(t.appleId || ''));
      list.push(mergeTrack(t, false));
    }

    for (const ex of state.live.extraTracks || []) {
      if (!ex) continue;
      if (ex.appleId && seenAppleIds.has(String(ex.appleId))) continue;
      if (ex.id && list.some((i) => i.id === ex.id)) continue;
      list.push(mergeTrack(ex, true));
    }

    return list;
  }

  function getMergedDiscovery() {
    const lib = getMergedLibrary();
    const libAppleIds = new Set(lib.map((t) => String(t.appleId || '')).filter(Boolean));
    const libKeys = new Set(lib.map((t) => songDedupKey(t)));

    return (DATA.discoveryPool || []).map((d) => {
      const inLib =
        (d.appleId && libAppleIds.has(String(d.appleId))) ||
        libKeys.has(songDedupKey(d));
      return {
        ...d,
        inLibrary: inLib,
        record: defaultRecord(d),
      };
    });
  }

  function getAllPlayableMap() {
    const map = new Map();
    for (const t of getMergedLibrary()) map.set(t.id, t);
    for (const d of getMergedDiscovery()) {
      if (!map.has(d.id)) map.set(d.id, d);
    }
    return map;
  }

  function saveCache() {
    try {
      window.GaryNotionSync.saveStored(
        CACHE_KEY,
        JSON.stringify({
          schemaVersion: CACHE_SCHEMA_VERSION,
          records: state.live.cloudRecords,
          extraTracks: state.live.cloudExtraTracks,
          syncedAt: state.live.syncedAt,
        })
      );
    } catch {
      // ignore quota
    }
  }

  function applyNotionPayload(payload) {
    if (!payload || typeof payload !== 'object') return;
    if (payload.records && typeof payload.records === 'object') {
      state.live.strictTrackIds = payload.strictTrackIds === true;
      const records = { ...payload.records };
      const appleByPage = new Map(Object.entries(records).filter(([id,r]) => id.startsWith('aid:') && r.pageId)
        .map(([id,r]) => [r.pageId, id.slice(4)]));
      state.live.versionMismatches = new Set();
      state.live.appleByPage = appleByPage;
      for (const track of DATA.tracks) {
        const row = records[track.id];
        const aid = row?.appleId || appleByPage.get(row?.pageId);
        if (track.appleId && aid && String(track.appleId) !== String(aid)) {
          state.live.versionMismatches.add(track.id);
          delete records[track.id];
        }
      }
      state.live.cloudRecords = records;
    }
    if (Array.isArray(payload.extraTracks)) {
      state.live.cloudExtraTracks = payload.extraTracks.slice();
    }
    if (Array.isArray(payload.removedIds)) {
      state.live.hiddenIds = new Set(payload.removedIds);
    }
    state.live.syncedAt = payload.syncedAt || new Date().toISOString();
    state.live.signedIn = true;
    rebuildEffectiveLiveState();
    pruneResolvedRecoveryItems();
    saveCache();
    updateSyncStatusPill();
    renderSyncAlerts();
    renderAll();
  }

  function canMutateNotion() {
    if (window.GaryNotionSync?.journalReady?.()) return true;
    if (window.GaryNotionSync?.isSignedIn?.()) {
      showToast('正在拉取 Notion 实时曲库，请稍候 1 秒后再试');
    } else {
      showToast('当前为公开只读浏览 · 请通过右下角登录本人 Google 账号后同步');
    }
    return false;
  }

  function getTrackSyncBadge(trackId) {
    if (state.syncMeta.failedById[trackId]) return 'error';
    if (state.drafts[trackId]) return 'draft';
    if (getPendingQueue().some((op) => op.id === trackId)) return 'pending';
    return '';
  }

  function buildCatalogItemPayload(track) {
    return {
      id: track.id,
      appleId: String(track.appleId || '').trim(),
      title: String(track.title || '').trim(),
      artist: String(track.artist || '未知艺人').trim(),
      album: String(track.album || '').trim(),
      partition: track.partition || '华语流行与民谣',
      language: track.language || '国语',
      version: track.version || '录音室版',
      playlistStatus: track.playlistStatus || 'All in 在列',
      index: track.index != null ? Number(track.index) : null,
      year: track.year != null && track.year !== '' ? Number(track.year) : null,
      genre: String(track.genre || '').trim(),
      durationSec: Number(track.durationSec) || 0,
      tags: Array.isArray(track.tags) ? [...track.tags] : [],
      guitarScore: String(track.guitarScore || '').trim(),
      previewUrl: safeUrl(track.previewUrl),
      appleUrl: safeUrl(track.appleUrl),
      artwork: safeUrl(track.artwork),
      bgColor: track.bgColor || '#241d18',
    };
  }

  function enqueueTrackPatch(track, nextInput) {
    if (!canMutateNotion()) return { ok: false, reason: 'auth' };
    let patch;
    try {
      patch = buildTrackDiffPatch(track.record, nextInput);
    } catch (err) {
      showToast(err.message || '输入校验失败');
      return { ok: false, reason: 'validation' };
    }
    if (Object.keys(patch).length === 0) {
      return { ok: false, reason: 'no-change' };
    }

    const pageId = track.notionId || track.record?.pageId || '';
    delete state.syncMeta.failedById[track.id];

    const payload = {
      id: track.id,
      pageId,
      appleId: track.appleId || '',
      title: track.title,
      artist: track.artist || '',
      patch,
    };
    if (!pageId) {
      payload.createIfMissing = true;
      payload.item = buildCatalogItemPayload(track);
    }

    window.GaryNotionSync?.push('music', payload);

    rebuildEffectiveLiveState();
    updateSyncStatusPill();
    renderSyncAlerts();
    renderAll();
    showToast(`《${track.title}》已加入待同步队列（待同步）`);
    return { ok: true, patch };
  }

  function addTrackToNotion(trackInput, initialPatch = {}) {
    if (!canMutateNotion()) return false;
    const title = String(trackInput.title || '').trim();
    const artist = String(trackInput.artist || '').trim();
    if (!title || !artist) {
      showToast('曲目名称和艺人为必填项');
      return false;
    }

    const deterministicId =
      trackInput.id ||
      (trackInput.appleId
        ? `am-${String(trackInput.appleId).trim()}`
        : `manual-${stableHash(`${normalizeSongTitle(title)}::${normalizeArtistKey(artist)}`)}`);

    // Check existing in library or already queued for create (idempotent retry!)
    const existingQueued = getPendingQueue().find(
      (op) => op.mode === 'create' && (op.id === deterministicId || (trackInput.appleId && op.item?.appleId === String(trackInput.appleId)))
    );
    if (existingQueued) {
      if (state.syncMeta.failedById[existingQueued.id]) {
        delete state.syncMeta.failedById[existingQueued.id];
        window.GaryNotionSync?.flushQueue?.({ interactive: false });
        showToast(`正在重试收录《${title}》（待同步）`);
        renderSyncAlerts();
        return true;
      }
      showToast(`《${title}》已在待同步队列中，请勿重复收录`);
      return false;
    }

    const existingInLib = getMergedLibrary().find(
      (t) =>
        t.id === deterministicId ||
        (trackInput.appleId && String(t.appleId) === String(trackInput.appleId))
    );
    if (existingInLib) {
      showToast(`《${title}》已在你的曲库中`);
      return false;
    }

    const recommendCue = String(trackInput.recommendCue || trackInput.why || '').trim();
    const status = VALID_STATUS_SET.has(initialPatch.status) ? initialPatch.status : '待听';
    const preference = TRIAGED_PREFS.has(initialPatch.preference) ? initialPatch.preference : '';
    const rating = normalizeRatingValue(initialPatch.rating ?? null);
    const reason = String(initialPatch.reason || '').trim();
    const review = String(initialPatch.review || '').trim();

    const fullItem = {
      id: deterministicId,
      appleId: String(trackInput.appleId || '').trim(),
      title,
      artist,
      album: String(trackInput.album || '').trim(),
      partition: trackInput.partition || '华语流行与民谣',
      language: trackInput.language || '国语',
      version: trackInput.version || '录音室版',
      playlistStatus: trackInput.playlistStatus || '推荐池收录',
      year: trackInput.year != null && trackInput.year !== '' ? Number(trackInput.year) : null,
      genre: String(trackInput.genre || '').trim(),
      durationSec: Number(trackInput.durationSec) || 0,
      tags: Array.isArray(trackInput.tags) ? [...trackInput.tags] : [],
      guitarScore: String(trackInput.guitarScore || '').trim(),
      previewUrl: safeUrl(trackInput.previewUrl),
      appleUrl: safeUrl(trackInput.appleUrl),
      artwork: safeUrl(trackInput.artwork),
      bgColor: trackInput.bgColor || '#241d18',
      recommendCue,
      status,
      ...(preference ? { preference } : {}),
      ...(rating != null ? { rating } : {}),
      ...(reason ? { reason } : {}),
      ...(review ? { review } : {}),
    };

    delete state.syncMeta.failedById[deterministicId];

    window.GaryNotionSync?.create('music', {
      id: deterministicId,
      title,
      createIfMissing: true,
      item: fullItem,
    });

    rebuildEffectiveLiveState();
    updateSyncStatusPill();
    renderSyncAlerts();
    renderAll();
    showToast(`《${title}》已加入待同步队列（待同步）`);
    return true;
  }

  // ==================== Sync Status UI & Retry ====================
  let appleMusicSyncing = false;

  function formatStampSafe(iso) {
    if (!iso) return '';
    const dt = new Date(iso);
    return Number.isNaN(dt.getTime()) ? '' : formatBeijingStamp(dt);
  }

  function getAppleMusicPendingCount(status = DATA.meta?.appleMusicSync) {
    return Math.max(0, Number(status?.pendingCount || 0));
  }

  function isAppleMusicPartial(status = DATA.meta?.appleMusicSync) {
    return Boolean(
      status?.status === 'partial' ||
        getAppleMusicPendingCount(status) > 0 ||
        status?.catalogIndexError
    );
  }

  function formatAppleSyncLabel() {
    const status = DATA.meta?.appleMusicSync;
    const checkStamp = formatStampSafe(status?.lastCheckedAt || status?.lastAttemptAt || DATA.meta?.syncedAt);
    const notionStamp = formatStampSafe(status?.lastNotionCompleteAt || status?.lastSuccessAt);
    const pending = getAppleMusicPendingCount(status);
    if (isAppleMusicPartial(status)) {
      const parts = [];
      if (checkStamp) parts.push(`歌单检查 ${checkStamp}`);
      if (pending > 0) parts.push(`待同步 Notion ${pending} 首`);
      else if (status?.catalogIndexError) parts.push('索引待补齐');
      else parts.push('部分曲目待同步 Notion');
      if (notionStamp) parts.push(`上次完整同步 ${notionStamp}`);
      return parts.join(' · ');
    }
    if (status?.status === 'error') {
      return checkStamp
        ? `上次歌单检查异常（${checkStamp}），可点击重试`
        : '上次歌单同步异常，可点击更新重试';
    }
    if (!checkStamp && !notionStamp) return '双向同步已就绪';
    if (checkStamp && notionStamp && checkStamp !== notionStamp) {
      return `歌单检查 ${checkStamp} · Notion 完整同步 ${notionStamp}`;
    }
    return `歌单检查 ${checkStamp || notionStamp} · Notion 已同步`;
  }

  function defaultAppleSyncButtonLabel() {
    const status = DATA.meta?.appleMusicSync;
    const pending = getAppleMusicPendingCount(status);
    if (pending > 0) return `↻ 重试同步 Notion (${pending})`;
    if (status?.catalogIndexError || status?.status === 'partial' || status?.status === 'error') {
      return '↻ 重试更新歌单';
    }
    return '↻ 更新歌单';
  }

  function setAppleSyncButtonsState({ visible, disabled, label, warn } = {}) {
    document.querySelectorAll('[data-sync-apple-music]').forEach((btn) => {
      if (typeof visible === 'boolean') btn.hidden = !visible;
      if (typeof disabled === 'boolean') btn.disabled = disabled;
      if (typeof label === 'string') btn.textContent = label;
      if (typeof warn === 'boolean') btn.classList.toggle('is-warn', warn);
    });
  }

  async function handleSyncAppleMusic() {
    if (appleMusicSyncing) return;
    if (!window.GaryNotionSync?.journalReady?.()) {
      showToast('请先登录管理员账号后再更新歌单');
      return;
    }
    appleMusicSyncing = true;
    setAppleSyncButtonsState({ visible: true, disabled: true, label: '正在更新歌单…', warn: false });
    try {
      const res = await window.GaryNotionSync.syncAppleMusic();
      const fresh = await window.GaryNotionSync.fetchPrivateCatalog('music', { forceFresh: true });
      if (Array.isArray(fresh?.tracks)) {
        DATA.tracks.splice(0, DATA.tracks.length, ...fresh.tracks);
      }
      if (Array.isArray(fresh?.discoveryPool)) {
        DATA.discoveryPool.splice(0, DATA.discoveryPool.length, ...fresh.discoveryPool);
      }
      if (fresh?.meta && typeof fresh.meta === 'object') {
        Object.assign(DATA.meta, fresh.meta);
      }
      const checkedAt = res?.checkedAt || res?.syncedAt || new Date().toISOString();
      const resPending = Math.max(0, Number(res?.pendingCount ?? res?.notion?.pending ?? 0));
      const resPartial = Boolean(
        res?.partial || res?.ok === false || res?.status === 'partial' || resPending > 0 || res?.catalogIndexError
      );
      if (!fresh?.meta?.appleMusicSync) {
        const prevComplete = DATA.meta?.appleMusicSync?.lastNotionCompleteAt || DATA.meta?.appleMusicSync?.lastSuccessAt || '';
        DATA.meta.appleMusicSync = {
          ...(DATA.meta.appleMusicSync || {}),
          status: resPartial ? 'partial' : 'ok',
          changed: Boolean(res?.changed),
          lastAttemptAt: checkedAt,
          lastCheckedAt: checkedAt,
          lastNotionCompleteAt: resPartial ? prevComplete : checkedAt,
          lastSuccessAt: resPartial ? prevComplete : checkedAt,
          pendingCount: resPending,
          catalogIndexError: Boolean(res?.catalogIndexError),
          error: resPartial ? (res?.error || '部分曲目待同步到 Notion') : '',
        };
      }
      try {
        await window.GaryNotionSync.pullLive({ fresh: true, showFeedback: false });
      } catch {
        // Catalog already refreshed; Notion live state will catch up on next pull.
      }
      rebuildEffectiveLiveState();
      renderAll();
      updateSyncStatusPill();
      setAppleSyncButtonsState({
        visible: true,
        disabled: false,
        label: defaultAppleSyncButtonLabel(),
        warn: isAppleMusicPartial(),
      });
      if (resPartial) {
        if (resPending > 0) {
          showToast(`歌单已更新，但有 ${resPending} 首曲目待同步到 Notion，请稍后重试`);
        } else if (res?.catalogIndexError) {
          showToast('歌单已更新，但索引更新未完成，请点击重试补齐');
        } else {
          showToast(res?.error || '歌单已更新，部分曲目待同步到 Notion');
        }
      } else if (res?.changed) {
        const added = Number(res.added || 0);
        const removed = Number(res.removed || 0);
        const readded = Number(res.readded || 0);
        const recovered = Number(res.recovered || 0);
        const parts = [];
        if (added) parts.push(`新增 ${added} 首`);
        if (readded) parts.push(`回归 ${readded} 首`);
        if (removed) parts.push(`移出 ${removed} 首`);
        if (recovered) parts.push(`补齐待同步 ${recovered} 首`);
        showToast(parts.length ? `歌单已更新：${parts.join('、')}（已同步 Notion）` : '歌单顺序已更新');
      } else if (Number(res?.recovered || 0) > 0) {
        showToast(`已补齐 ${res.recovered} 首待同步曲目到 Notion`);
      } else {
        const count = Number(res?.count || DATA.tracks.filter((t) => t.playlistStatus === 'All in 在列').length);
        showToast(`歌单已是最新（共 ${count} 首，Notion 已同步）`);
      }
    } catch (err) {
      setAppleSyncButtonsState({ visible: true, disabled: false, label: '↻ 重试更新歌单', warn: true });
      showToast(err?.message || '歌单同步失败，请稍后重试');
    } finally {
      appleMusicSyncing = false;
    }
  }

  function updateSyncStatusPill() {
    const pill = document.getElementById('syncStatusPill');
    const text = document.getElementById('syncStatusText');
    const heroTag = document.getElementById('heroSyncTag');
    const signedIn = window.GaryNotionSync?.isSignedIn?.();
    const ready = window.GaryNotionSync?.journalReady?.();
    const pendingCount = getPendingQueue().length;
    const draftCount = Object.keys(state.drafts || {}).length;
    const errorCount = Object.keys(state.syncMeta.failedById || {}).length;

    if (!appleMusicSyncing) {
      setAppleSyncButtonsState({
        visible: Boolean(ready),
        disabled: false,
        label: defaultAppleSyncButtonLabel(),
        warn: isAppleMusicPartial() || DATA.meta?.appleMusicSync?.status === 'error',
      });
    }

    pill?.classList.remove('is-live', 'is-syncing', 'is-pending', 'is-error');
    if (errorCount > 0) {
      pill?.classList.add('is-error');
      if (text) text.textContent = `同步失败 · 待重试 (${errorCount})`;
      if (heroTag) heroTag.textContent = '存在未成功写入项，草稿已保留';
    } else if (pendingCount > 0 || draftCount > 0) {
      pill?.classList.add('is-pending');
      const total = pendingCount + draftCount;
      if (text) text.textContent = `待同步 · ${total} 项`;
      if (heroTag) heroTag.textContent = '已保存在本地，等待 Notion 确认写入';
    } else if (ready) {
      pill?.classList.add('is-live');
      const shortDate = state.live.syncedAt
        ? new Date(state.live.syncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        : '实时';
      if (text) text.textContent = `Notion 已连接 · ${shortDate}`;
      if (heroTag) heroTag.textContent = formatAppleSyncLabel();
    } else if (signedIn) {
      pill?.classList.add('is-syncing');
      if (text) text.textContent = '正在同步 Notion…';
      if (heroTag) heroTag.textContent = '正在拉取个人记录';
    } else {
      if (text) text.textContent = '私密曲库 · 请登录';
      if (heroTag) heroTag.textContent = '登录后可实时表态写回 Notion';
    }
  }

  function renderSyncAlerts() {
    const host = document.getElementById('syncAlertHost');
    if (!host) return;
    const banners = [];
    const queue = getPendingQueue();
    const failedList = Object.values(state.syncMeta.failedById || {});
    const draftEntries = Object.entries(state.drafts || {});
    const recoveryDiffs = state.live.signedIn ? getRecoveryDiffEntries() : state.recovery.items.map((item) => ({ item, diffs: [] }));

    if (failedList.length > 0 || queue.length > 0 || draftEntries.length > 0) {
      const isErr = failedList.length > 0 || draftEntries.some(([, d]) => d.lastError);
      const parts = [];
      if (queue.length > 0) parts.push(`${queue.length} 项待同步队列`);
      if (draftEntries.length > 0) parts.push(`${draftEntries.length} 份未同步听感草稿`);
      const detailMsg = failedList[0]?.message || draftEntries.find(([, d]) => d.lastError)?.[1]?.lastError || '网络恢复或点击重试后会核对 Notion 并完成写入。';
      banners.push(`
        <div class="sync-banner ${isErr ? 'is-error' : ''}" role="alert">
          <div>
            <strong>${isErr ? '同步未完成，已保留本地草稿' : '待同步到本地队列'}：</strong>
            <span>${esc(parts.join(' + '))}。${esc(detailMsg)}</span>
          </div>
          <div class="sync-banner-actions">
            <button class="btn-copper btn-xs" type="button" id="retryAllSyncBtn">立即重试同步</button>
            <button class="btn-ghost btn-xs" type="button" id="exportPendingDraftsBtn">导出待同步备份</button>
          </div>
        </div>
      `);
    }

    if (recoveryDiffs.length > 0 && !state.recovery.dismissed) {
      banners.push(`
        <div class="sync-banner is-recovery" role="status">
          <div>
            <strong>发现 ${recoveryDiffs.length} 条旧版未同步本地记录：</strong>
            <span>已隔离保护，不会自动覆盖 Notion 云端最新内容。</span>
          </div>
          <div class="sync-banner-actions">
            <button class="btn-copper btn-xs" type="button" id="openRecoveryModalBtn">查看差异并备份</button>
            <button class="btn-ghost btn-xs" type="button" id="dismissRecoveryBannerBtn">稍后处理</button>
          </div>
        </div>
      `);
    }

    host.innerHTML = banners.join('');

    document.getElementById('retryAllSyncBtn')?.addEventListener('click', () => {
      retryAllPendingAndDrafts();
    });
    document.getElementById('exportPendingDraftsBtn')?.addEventListener('click', () => {
      handleExportPendingBackup();
    });
    document.getElementById('openRecoveryModalBtn')?.addEventListener('click', () => {
      openRecoveryModal();
    });
    document.getElementById('dismissRecoveryBannerBtn')?.addEventListener('click', () => {
      state.recovery.dismissed = true;
      renderSyncAlerts();
    });
  }

  function handleExportPendingBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      type: 'music-pending-and-recovery-backup',
      pendingQueue: getPendingQueue(),
      drafts: state.drafts,
      recoveryItems: state.recovery.items,
    };
    downloadFile(
      `music-pending-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
    showToast('已导出待同步与恢复草稿 JSON 备份');
  }

  async function retrySingleDraft(trackId) {
    const draft = state.drafts[trackId];
    if (!draft) return { ok: true };
    const track = getAllPlayableMap().get(trackId);
    if (!track) return { ok: false, error: '找不到对应曲目' };

    try {
      const fresh = await window.GaryNotionSync.freshJournal({
        id: track.id,
        pageId: track.notionId || track.record?.pageId || '',
        appleId: track.appleId || '',
      });
      const cloudRec =
        fresh?.records?.[trackId] ||
        (track.notionId && fresh?.records?.[track.notionId]) ||
        (track.appleId && fresh?.records?.[`aid:${track.appleId}`]) ||
        null;
      if (!cloudRec?.pageId) {
        throw new Error('未在 Notion 找到该曲目，请先完成收录同步。');
      }

      const baseSnap = draft.snapshot || {};
      const conflicts = [];
      for (const field of ['status', 'preference', 'rating', 'reason', 'review']) {
        if (!draft.touchedFields?.includes(field)) continue;
        const baseVal = field === 'rating' ? normalizeRatingValue(baseSnap[field] ?? null) : String(baseSnap[field] || '');
        const cloudVal = field === 'rating' ? normalizeRatingValue(cloudRec[field] ?? null) : String(cloudRec[field] || '');
        if (baseVal !== cloudVal) conflicts.push(field);
      }

      if (conflicts.length > 0) {
        await window.GaryNotionSync.pullLive({ fresh: true });
        setTrackDraft(trackId, {
          ...draft,
          snapshot: {
            status: cloudRec.status || '未表态',
            preference: cloudRec.preference || '',
            rating: normalizeRatingValue(cloudRec.rating ?? null),
            reason: cloudRec.reason || '',
            review: cloudRec.review || '',
          },
          lastError: '检测到另一端已更新记录，请打开该曲目核对最新历史后再次保存。',
        });
        showToast(`《${track.title}》另一端已有新记录，已保留草稿，请打开确认后保存`);
        return { ok: false, conflict: true };
      }

      const nextInput = {};
      if (draft.touchedFields?.includes('status')) nextInput.status = draft.status;
      if (draft.touchedFields?.includes('preference')) nextInput.preference = draft.preference;
      if (draft.touchedFields?.includes('rating')) nextInput.rating = normalizeRatingValue(draft.ratingRaw);
      if (draft.touchedFields?.includes('reason')) nextInput.reason = draft.reason;

      const patch = buildTrackDiffPatch(cloudRec, nextInput);
      if (draft.note) {
        const res = appendTimelineEntry(cloudRec.review || '', draft.note, draft.noteStamp || formatBeijingStamp());
        if (res.appended) {
          patch.review = res.nextReview;
        }
      }

      if (Object.keys(patch).length > 0) {
        await window.GaryNotionSync.writeJournal({
          id: track.id,
          pageId: cloudRec.pageId,
          patch,
        });
      }

      setTrackDraft(trackId, null);
      await window.GaryNotionSync.pullLive({ fresh: true });
      showToast(`《${track.title}》草稿已核对并保存到 Notion`);
      return { ok: true };
    } catch (err) {
      setTrackDraft(trackId, {
        ...draft,
        lastError: err?.message || '重试写入失败，草稿仍在',
      });
      showToast(err?.message || '重试写入失败，草稿仍在');
      return { ok: false, error: err?.message };
    }
  }

  async function retryAllPendingAndDrafts() {
    if (!canMutateNotion()) return;
    if (navigator.onLine === false) {
      showToast('当前处于离线状态，恢复联网后可立即重试');
      return;
    }

    state.syncMeta.failedById = {};
    renderSyncAlerts();
    updateSyncStatusPill();

    if (getPendingQueue().length > 0) {
      await window.GaryNotionSync.flushQueue({ interactive: false });
    }

    if (getPendingQueue().length === 0) {
      for (const trackId of Object.keys(state.drafts || {})) {
        await retrySingleDraft(trackId);
      }
    }
    updateSyncStatusPill();
    renderSyncAlerts();
    renderAll();
  }

  function openRecoveryModal() {
    const modal = document.getElementById('recoveryModal');
    const body = document.getElementById('recoveryModalBody');
    if (!modal || !body) return;

    const entries = getRecoveryDiffEntries();
    if (!entries.length) {
      body.innerHTML = `<p class="muted" style="margin-top:12px">所有旧版记录均已与 Notion 云端一致，没有需要处理的冲突项。</p>`;
      modal.hidden = false;
      return;
    }

    body.innerHTML = `
      <div class="recovery-toolbar">
        <button class="btn-copper btn-sm" type="button" id="recoveryBackupJsonBtn">1. 先导出本地备份 JSON</button>
        <button class="btn-ghost btn-sm" type="button" id="recoveryIgnoreAllBtn">全部保留云端并清空提示</button>
      </div>
      <div class="recovery-list">
        ${entries
          .map(
            ({ item, diffs }) => `
          <div class="recovery-card" data-recovery-key="${esc(`${item.source}:${item.id}`)}">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${esc(item.title)}${item.artist ? ` · ${esc(item.artist)}` : ''}</strong>
              <span class="badge">${item.source === 'legacy-queue' ? '旧版未发送队列' : '旧版未确认缓存'}</span>
            </div>
            ${
              diffs.length
                ? `
              <table class="recovery-diff-table">
                <thead><tr><th>字段</th><th>本地旧值</th><th>Notion 云端当前值</th></tr></thead>
                <tbody>
                  ${diffs
                    .map(
                      (d) =>
                        `<tr><td>${esc(d.label)}</td><td>${esc(d.localVal)}</td><td>${esc(d.cloudVal)}</td></tr>`
                    )
                    .join('')}
                </tbody>
              </table>
            `
                : `<p class="muted" style="font-size:12px;margin:6px 0">待新建曲目（云端尚无记录）。</p>`
            }
            <div class="sync-banner-actions">
              <button class="btn-copper btn-xs" type="button" data-recovery-apply="${esc(`${item.source}:${item.id}`)}">采用本地值同步</button>
              <button class="btn-ghost btn-xs" type="button" data-recovery-drop="${esc(`${item.source}:${item.id}`)}">保留云端值并忽略</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    modal.hidden = false;

    document.getElementById('recoveryBackupJsonBtn')?.addEventListener('click', () => {
      handleExportPendingBackup();
    });

    document.getElementById('recoveryIgnoreAllBtn')?.addEventListener('click', () => {
      state.recovery.items = [];
      persistRecovery();
      modal.hidden = true;
      renderSyncAlerts();
      showToast('已保留 Notion 云端记录并清空旧版提示');
    });

    body.querySelectorAll('[data-recovery-drop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-recovery-drop');
        state.recovery.items = state.recovery.items.filter((x) => `${x.source}:${x.id}` !== key);
        persistRecovery();
        openRecoveryModal();
        renderSyncAlerts();
      });
    });

    body.querySelectorAll('[data-recovery-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!canMutateNotion()) return;
        const key = btn.getAttribute('data-recovery-apply');
        const entry = entries.find((e) => `${e.item.source}:${e.item.id}` === key);
        if (!entry) return;
        const { item, diffs } = entry;
        if (item.mode === 'create' && item.rawItem) {
          addTrackToNotion(item.rawItem, item.fields || {});
        } else {
          const track = getAllPlayableMap().get(item.id);
          if (track) {
            const patchInput = {};
            for (const d of diffs) patchInput[d.field] = d.rawLocal;
            enqueueTrackPatch(track, patchInput);
          }
        }
        state.recovery.items = state.recovery.items.filter((x) => `${x.source}:${x.id}` !== key);
        persistRecovery();
        openRecoveryModal();
        renderSyncAlerts();
      });
    });
  }

  // ==================== Audio Player Engine ====================
  const audioEl = document.getElementById('audioEl');

  function updateMiniPlayerUI() {
    const track = state.player.trackId ? getAllPlayableMap().get(state.player.trackId) : null;
    const titleEl = document.getElementById('playerTitle');
    const artistEl = document.getElementById('playerArtist');
    const artEl = document.getElementById('playerArt');
    const fallbackEl = document.getElementById('playerArtFallback');
    const playBtn = document.getElementById('playerPlayBtn');
    const likeBtn = document.getElementById('playerLikeBtn');
    const appleLink = document.getElementById('playerAppleLink');
    const curEl = document.getElementById('playerCurrentTime');
    const durEl = document.getElementById('playerDurationTime');
    const fillEl = document.getElementById('playerProgressFill');
    const scrubber = document.getElementById('playerScrubber');

    const miniPlayerEl = document.getElementById('miniPlayer');
    document.body.classList.toggle('is-playing', Boolean(state.player.playing));
    document.body.classList.toggle('player-idle', !track);
    miniPlayerEl?.classList.toggle('is-idle', !track);

    if (track) {
      titleEl.textContent = track.title;
      artistEl.textContent = `${track.artist} · ${track.version}`;
      const art = safeUrl(track.artwork);
      if (art) {
        artEl.src = art;
        artEl.hidden = false;
        fallbackEl.hidden = true;
      } else {
        artEl.hidden = true;
        fallbackEl.hidden = false;
      }
      appleLink.href = safeUrl(track.appleUrl) || DATA.meta.playlistUrl;
      const isLiked = track.record?.preference === '喜欢';
      likeBtn.classList.toggle('is-liked', isLiked);
      likeBtn.textContent = isLiked ? '❤ 已喜欢' : '❤ 喜欢';
    } else {
      titleEl.textContent = '选一首歌试试 30s 音频预览';
      artistEl.textContent = '点击任意曲目封面即可播放';
      artEl.hidden = true;
      fallbackEl.hidden = false;
    }

    playBtn.textContent = state.player.playing ? '⏸' : '▶';
    playBtn.setAttribute('aria-label', state.player.playing ? '暂停试听' : '播放试听');

    const dur = Math.max(1, state.player.duration || 30);
    const cur = Math.min(dur, state.player.currentTime || 0);
    const pct = Math.min(100, Math.max(0, (cur / dur) * 100));
    curEl.textContent = formatSec(cur);
    durEl.textContent = formatSec(dur);
    fillEl.style.width = `${pct}%`;
    scrubber?.setAttribute('aria-valuenow', String(Math.round(cur)));
  }

  const comparePositions = new Map();
  let compareQueue = false;
  function playTrack(track, queue = null, compare = false) {
    if (!track) return;
    const preview = safeUrl(track.previewUrl);
    if (!preview) {
      showToast(`《${track.title}》暂无 30s 试听片段，请点右侧 Apple Music ↗ 播放`);
      return;
    }

    if (compareQueue && state.player.trackId) {
      comparePositions.set(state.player.trackId, audioEl.ended ? 0 : audioEl.currentTime);
    }
    if (Array.isArray(queue) && queue.length) {
      state.player.queue = queue.map(q => q.id);
      compareQueue = compare;
    }
    applyAmbientFromTrack(track);

    if (state.player.trackId === track.id && audioEl.src) {
      if (audioEl.paused) {
        audioEl.play().catch(() => showToast('浏览器拦截了播放，请再点一次播放按钮'));
      } else {
        audioEl.pause();
      }
      return;
    }

    const offset = compareQueue ? comparePositions.get(track.id) || 0 : 0;
    state.player.trackId = track.id;
    state.player.currentTime = offset;
    state.player.duration = 30;
    audioEl.src = preview;
    audioEl.currentTime = offset;
    audioEl.play().catch(() => {
      state.player.playing = false;
      updateMiniPlayerUI();
      showToast('浏览器要求手动触发首次播放，请点击底部 ▶ 按钮');
    });
    updateMiniPlayerUI();
    highlightPlayingCards();
    renderSpotlight();
  }

  function stepQueue(delta) {
    const q = state.player.queue;
    if (!q.length) return;
    const map = getAllPlayableMap();
    const curIdx = q.indexOf(state.player.trackId);
    for (let step = 1; step <= q.length; step++) {
      const target = map.get(q[(curIdx + delta * step + 2*q.length) % q.length]);
      if (target && target.id !== state.player.trackId && safeUrl(target.previewUrl)) return playTrack(target);
    }
    showToast('这一组没有其他可试听版本');
  }

  function highlightPlayingCards() {
    const activeId = state.player.playing ? state.player.trackId : null;
    document.querySelectorAll('[data-track-card-id]').forEach((el) => {
      const id = el.getAttribute('data-track-card-id');
      const isActive = Boolean(activeId && id === activeId);
      el.classList.toggle('is-playing', isActive);
      const btn = el.querySelector('.cover-play-btn');
      if (btn) btn.textContent = isActive ? '⏸' : '▶';
    });
  }

  audioEl.addEventListener('play', () => {
    state.player.playing = true;
    updateMiniPlayerUI();
    highlightPlayingCards();
  });
  audioEl.addEventListener('pause', () => {
    state.player.playing = false;
    updateMiniPlayerUI();
    highlightPlayingCards();
  });
  audioEl.addEventListener('ended', () => {
    state.player.playing = false;
    state.player.currentTime = 0;
    updateMiniPlayerUI();
    highlightPlayingCards();
  });
  audioEl.addEventListener('timeupdate', () => {
    state.player.currentTime = audioEl.currentTime || 0;
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 0) {
      state.player.duration = audioEl.duration;
    }
    updateMiniPlayerUI();
  });
  audioEl.addEventListener('error', () => {
    state.player.playing = false;
    updateMiniPlayerUI();
    highlightPlayingCards();
    showToast('音频预览拉取失败，可直接点击 Apple Music ↗ 收听完整版');
  });

  // Studio handoffs are single-use and same-tab. No song data in the URL.
  let fromStudio = null;
  let studioQuery = '';
  try {
    fromStudio = sessionStorage.getItem('studio.toMusic');
    sessionStorage.removeItem('studio.toMusic');
  } catch {}
  if (fromStudio) setTimeout(() => { fromStudio = null; }, 60000);

  function useStudioSearch() {
    if (!fromStudio || !window.GaryNotionSync?.journalReady?.()) return;
    try {
      const { title, stamp } = JSON.parse(fromStudio);
      if (typeof title !== 'string' || !title || !(stamp <= Date.now() && Date.now() - stamp < 60000)) return;
      const input = document.getElementById('searchInput');
      if (!input) return;
      setView('library', false);
      studioQuery = input.value = title.slice(0, 100);
      input.dispatchEvent(new Event('input'));
      input.scrollIntoView({ block: 'center' });
    } catch {} finally {
      fromStudio = null;
    }
  }

  function openGuitarStudio(track) {
    if (!track || !window.GaryNotionSync?.journalReady?.()) return;
    const links = track.guitarLinks || track.record?.guitarLinks || {};
    const ids = [...(links.finger || []), ...(links.strum || [])]
      .map(l => String(l?.url || '').match(/([0-9a-f]{32})(?:[/?#]|$)/i)?.[1])
      .filter(Boolean).slice(0, 12);
    try {
      sessionStorage.setItem('studio.toGuitar', JSON.stringify({
        stamp: Date.now(), title: normalizeSongTitle(track.title).slice(0, 160), ids,
      }));
      // This is only a hint to retry authentication. Studio checks authorization independently.
      localStorage.setItem('studio.v2.login', 'true');
    } catch {}
    location.assign('../shared/studio/guitar/');
  }

  function renderGuitarLinksBox(track, { compact = false } = {}) {
    const scoreTag = String(track?.guitarScore || '').trim();
    const links = track?.guitarLinks || track?.record?.guitarLinks || null;
    const strum = Array.isArray(links?.strum) ? links.strum.filter((l) => safeUrl(l?.url)) : [];
    const finger = Array.isArray(links?.finger) ? links.finger.filter((l) => safeUrl(l?.url)) : [];
    const note = String(links?.note || '').trim();
    const hasAnyLink = strum.length > 0 || finger.length > 0;
    if (!scoreTag && !hasAnyLink) return '';

    const signedIn = Boolean(window.GaryNotionSync?.journalReady?.());
    if (!signedIn) {
      return `
        <div class="guitar-links-box ${compact ? 'is-compact' : ''}">
          <div class="guitar-links-head">
            <span>🎸 Notion 吉他谱（${esc(scoreTag || '已关联')}）</span>
            <span class="badge">登录后直达私人谱页</span>
          </div>
        </div>
      `;
    }

    const wantsStrum = scoreTag.includes('弹唱') || strum.length > 0;
    const wantsFinger = scoreTag.includes('指弹') || finger.length > 0;
    const pills = [
      `<button class="guitar-link-pill" type="button" data-studio-guitar="${esc(track.id)}">到吉他练习室查谱 →</button>`,
    ];

    if (strum.length > 0) {
      for (const l of strum) {
        pills.push(
          `<a class="guitar-link-pill" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">🎤 弹唱谱：${esc(l.label)} ↗</a>`
        );
      }
    } else if (wantsStrum) {
      pills.push(`<span class="badge badge-pending">弹唱谱：待匹配</span>`);
    }

    if (finger.length > 0) {
      for (const l of finger) {
        pills.push(
          `<a class="guitar-link-pill" href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener noreferrer">🎸 指弹谱：${esc(l.label)} ↗</a>`
        );
      }
    } else if (wantsFinger) {
      pills.push(`<span class="badge badge-pending">指弹谱：待匹配</span>`);
    }

    const statusBadge = hasAnyLink
      ? `<span class="badge badge-guitar">已核验直达</span>`
      : `<span class="badge badge-pending">待匹配</span>`;

    return `
      <div class="guitar-links-box ${compact ? 'is-compact' : ''}" data-guitar-links-for="${esc(track.id)}">
        <div class="guitar-links-head">
          <span>🎸 Notion 吉他谱直达（${esc(scoreTag || '谱页联动')}）</span>
          ${statusBadge}
        </div>
        <div class="guitar-links-row">${pills.join('')}</div>
        ${note ? `<p class="guitar-links-note">${esc(note)}</p>` : ''}
      </div>
    `;
  }

  // ==================== Card Rendering ====================
  function renderTrackCard(track, options = {}) {
    const { showWhy = false, showAddBtn = false, showGuitarLinks = false, listQueueIds = null } = options;
    const isPlaying = Boolean(state.player.playing && state.player.trackId === track.id);
    const rec = track.record || defaultRecord(track);
    const art = safeUrl(track.artwork);
    const isLive = track.version === 'Live 现场';
    const isHiFi = (track.tags || []).includes('HiFi 试音参考');

    const badges = [
      `<span class="badge">${esc(track.partition)}</span>`,
      `<span class="badge">${esc(track.language)}</span>`,
    ];
    if (isLive) badges.push(`<span class="badge badge-live">Live</span>`);
    else if (track.version && track.version !== '录音室版') badges.push(`<span class="badge">${esc(track.version)}</span>`);
    if (track.guitarScore) badges.push(`<span class="badge badge-guitar">🎸 ${esc(track.guitarScore)}</span>`);
    if (isHiFi) badges.push(`<span class="badge badge-hifi">HiFi</span>`);
    for (const tag of track.tags || []) {
      if (tag === '现场 Live' || tag === 'HiFi 试音参考') continue;
      badges.push(`<span class="badge">${esc(tag)}</span>`);
    }

    const likedClass = rec.preference === '喜欢' ? 'is-liked' : rec.preference === '不喜欢' ? 'is-disliked' : '';
    const likeText = rec.preference === '喜欢' ? '❤ 已喜欢' : rec.preference === '不喜欢' ? '✕ 不喜欢' : '♡ 喜欢';
    const syncBadge = !showAddBtn ? getTrackSyncBadge(track.id) : '';
    const syncChipHtml =
      syncBadge === 'error'
        ? `<span class="badge badge-error" title="写入失败，草稿已保留">同步失败</span>`
        : syncBadge === 'draft'
          ? `<span class="badge badge-pending" title="有未同步听感草稿">有草稿</span>`
          : syncBadge === 'pending'
            ? `<span class="badge badge-pending" title="待写入 Notion">待同步</span>`
            : '';

    const footRight = showAddBtn
      ? track.inLibrary
        ? `<span class="badge badge-guitar">✓ 已收录到曲库</span>`
        : `<button class="btn-copper btn-xs" type="button" data-add-discovery="${esc(track.id)}">+ 收录曲库</button>`
      : `
        <button class="like-pill ${likedClass}" type="button" data-quick-like="${esc(track.id)}">${likeText}</button>
        <button class="status-chip" type="button" data-open-detail="${esc(track.id)}">${esc(rec.status)}</button>
        ${rec.rating != null ? `<span class="rating-chip">${Number(rec.rating).toFixed(1)}</span>` : ''}
        ${syncChipHtml}
      `;

    return `
      <article class="track-card ${isPlaying ? 'is-playing' : ''}" data-track-card-id="${esc(track.id)}">
        <div class="track-main">
          <div class="cover-wrap">
            ${art ? `<img src="${esc(art)}" alt="${esc(track.title)} 封面" loading="lazy">` : ''}
            <button class="cover-play-btn" type="button" data-play-track="${esc(track.id)}" data-queue-ctx="${esc(listQueueIds || 'library')}" aria-label="试听 ${esc(track.title)}">
              ${isPlaying ? '⏸' : '▶'}
            </button>
          </div>
          <div class="track-info">
            <div class="track-title-row">
              ${track.index ? `<span class="track-index">#${String(track.index).padStart(3, '0')}</span>` : ''}
              <button class="track-title-btn" type="button" data-open-detail="${esc(track.id)}">${esc(track.title)}</button>
            </div>
            <div class="track-artist">${esc(track.artist)}${track.year ? ` · ${track.year}` : ''}</div>
            <div class="track-album">${esc(track.album || track.genre || '')}</div>
          </div>
        </div>
        <div class="tag-row">${badges.slice(0, 6).join('')}</div>
        ${showWhy && track.why ? `<p class="track-why">${esc(track.why)}</p>` : ''}
        ${showGuitarLinks ? renderGuitarLinksBox(track, { compact: true }) : ''}
        <div class="track-foot">
          <div class="quick-actions">${footRight}</div>
          ${safeUrl(track.appleUrl) ? `<a class="apple-link-xs" href="${esc(safeUrl(track.appleUrl))}" target="_blank" rel="noopener noreferrer">Apple ↗</a>` : ''}
        </div>
      </article>
    `;
  }

  // ==================== View Rendering ====================
  function renderHeroAndStats() {
    const lib = getMergedLibrary();
    const disc = getMergedDiscovery();
    const sourcePlaylist = lib.filter(isInSourcePlaylist);
    const activeLib = lib.filter((t) => t.playlistStatus !== '已移出歌单');
    const triaged = activeLib.filter(isTrackTriaged);
    const pendingTriage = activeLib.filter((t) => !isTrackTriaged(t));
    const liked = activeLib.filter((t) => t.record.preference === '喜欢');
    const notesCount = activeLib.filter((t) => t.record.reason || t.record.review).length;
    const guitarUniqueCount = countUniqueGuitarSongs(activeLib, disc);
    const remainingDiscoveryCount = disc.filter((d) => !d.inLibrary).length;

    document.getElementById('statPlaylistCount').textContent = String(sourcePlaylist.length);
    document.getElementById('statTriagedCount').textContent = String(triaged.length);
    document.getElementById('statLikedCount').textContent = String(liked.length);
    document.getElementById('statGuitarCount').textContent = String(guitarUniqueCount);
    document.getElementById('statDiscoveryCount').textContent = String(remainingDiscoveryCount);

    document.getElementById('navLibraryCount').textContent = String(activeLib.length);
    document.getElementById('navDiscoveryCount').textContent = String(remainingDiscoveryCount);
    document.getElementById('navTriageCount').textContent = String(pendingTriage.length);
    document.getElementById('navNotesCount').textContent = String(notesCount);

    const mobileSummary = document.getElementById('mobileHeroSummary');
    if (mobileSummary) {
      mobileSummary.textContent = `All in ${sourcePlaylist.length} · 已表态 ${triaged.length}`;
    }
    const mobileTriageBadge = document.getElementById('mobileTriageBadge');
    if (mobileTriageBadge) {
      mobileTriageBadge.textContent = String(pendingTriage.length);
    }

    renderSpotlight(lib);
  }

  function renderSpotlight(libArg) {
    const container = document.getElementById('heroSpotlight');
    if (!container) return;
    const lib = libArg || getMergedLibrary();
    const allMap = getAllPlayableMap();
    let spotlight = state.player.trackId ? allMap.get(state.player.trackId) : null;
    if (!spotlight) {
      const hifiPool = lib.filter((t) => t.tags.includes('HiFi 试音参考') && t.previewUrl);
      spotlight = hifiPool[0] || lib[0];
    }
    if (!spotlight) return;
    const art = safeUrl(spotlight.artwork);
    const isPlaying = Boolean(state.player.playing && state.player.trackId === spotlight.id);

    container.innerHTML = `
      <div class="spotlight-head">
        <span class="spotlight-kicker">${state.player.playing ? '正在声场试听 · NOW AUDITIONING' : '今日 HiFi / 曲库焦点'}</span>
        <button class="btn-ghost btn-xs" type="button" id="spotlightRandomBtn">🎲 随机盲听</button>
      </div>
      <div class="spotlight-body">
        <div class="spotlight-sleeve">
          ${art ? `<img src="${esc(art)}" alt="${esc(spotlight.title)} 封面">` : ''}
          <div class="spotlight-disc" aria-hidden="true"></div>
        </div>
        <div class="spotlight-info">
          <h3 class="spotlight-title">${esc(spotlight.title)}</h3>
          <p class="spotlight-artist">${esc(spotlight.artist)} · ${esc(spotlight.album || '')}</p>
          <div class="tag-row">
            <span class="badge">${esc(spotlight.partition)}</span>
            ${spotlight.version === 'Live 现场' ? `<span class="badge badge-live">Live</span>` : ''}
            ${spotlight.guitarScore ? `<span class="badge badge-guitar">🎸 ${esc(spotlight.guitarScore)}</span>` : ''}
            ${(spotlight.tags || []).slice(0, 2).map((t) => `<span class="badge">${esc(t)}</span>`).join('')}
          </div>
        </div>
      </div>
      <div class="spotlight-foot">
        <div class="quick-actions">
          <button class="btn-copper btn-sm" type="button" data-play-track="${esc(spotlight.id)}">
            ${isPlaying ? '⏸ 暂停试听' : '▶ 试听 30s 片段'}
          </button>
          <button class="btn-ghost btn-sm" type="button" data-open-detail="${esc(spotlight.id)}">查看详情/表态</button>
        </div>
        <span class="mono muted">${spotlight.durationSec ? formatSec(spotlight.durationSec) : ''}</span>
      </div>
    `;

    document.getElementById('spotlightRandomBtn')?.addEventListener('click', () => {
      const candidates = getMergedLibrary().filter((t) => safeUrl(t.previewUrl));
      if (!candidates.length) return;
      const pick = candidates[Math.floor(Math.random() * candidates.length)];
      playTrack(pick, candidates);
    });
  }

  function renderPartitionPills(lib) {
    const container = document.getElementById('partitionPills');
    if (!container) return;
    const counts = new Map();
    for (const t of lib) {
      counts.set(t.partition, (counts.get(t.partition) || 0) + 1);
    }
    const items = [
      `<button class="partition-pill ${state.filters.partition === 'all' ? 'is-active' : ''}" data-partition="all" type="button">全部曲目 <span class="mono">${lib.length}</span></button>`,
      ...(DATA.partitions || []).map((p) => {
        const count = counts.get(p.name) || 0;
        const active = state.filters.partition === p.name ? 'is-active' : '';
        return `<button class="partition-pill ${active}" data-partition="${esc(p.name)}" type="button"><span class="pill-dot" style="background:${esc(p.accent)}"></span>${esc(p.name)} <span class="mono">${count}</span></button>`;
      }),
    ];
    container.innerHTML = items.join('');
  }

  function getFilteredLibrary() {
    const lib = getMergedLibrary();
    const f = state.filters;
    const q = f.search.trim().toLowerCase();

    const filtered = lib.filter((t) => {
      if (f.partition !== 'all' && t.partition !== f.partition) return false;
      if (f.status !== 'all') {
        if (f.status === '未表态') {
          if (isTrackTriaged(t)) return false;
        } else if (f.status === '__triaged__') {
          if (!isTrackTriaged(t)) return false;
        } else if (t.record.status !== f.status) {
          return false;
        }
      }
      if (f.preference !== 'all' && t.record.preference !== f.preference) return false;
      if (f.language !== 'all' && t.language !== f.language) return false;
      if (f.feature !== 'all') {
        if (f.feature === 'guitar') {
          if (!t.guitarScore) return false;
        } else if (f.feature === 'Live 现场' || f.feature === '重录/新版') {
          if (t.version !== f.feature) return false;
        } else if (!(t.tags || []).includes(f.feature)) {
          return false;
        }
      }
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.album} ${t.genre} ${t.partition} ${(t.tags || []).join(' ')} ${t.record.reason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (f.sort === 'rating') {
        const ra = a.record.rating ?? -1;
        const rb = b.record.rating ?? -1;
        if (rb !== ra) return rb - ra;
      } else if (f.sort === 'year') {
        const ya = a.year || 0;
        const yb = b.year || 0;
        if (yb !== ya) return yb - ya;
      } else if (f.sort === 'artist') {
        return String(a.artist).localeCompare(String(b.artist), 'zh-CN');
      }
      return (a.index || 9999) - (b.index || 9999);
    });

    return filtered;
  }

  function renderLibraryView() {
    const lib = getMergedLibrary();
    renderPartitionPills(lib);
    const filtered = getFilteredLibrary();
    const visible = filtered.slice(0, state.libraryLimit);

    const grid = document.getElementById('libraryGrid');
    const countLabel = document.getElementById('libraryCountLabel');
    const resetBtn = document.getElementById('resetFiltersBtn');
    const loadMoreWrap = document.getElementById('libraryLoadMoreWrap');

    const activeDropdownCount = [
      state.filters.status !== 'all',
      state.filters.preference !== 'all',
      state.filters.feature !== 'all',
      state.filters.language !== 'all',
      state.filters.sort !== 'index',
    ].filter(Boolean).length;

    const filterBadge = document.getElementById('mobileFilterBadge');
    if (filterBadge) {
      filterBadge.textContent = String(activeDropdownCount);
      filterBadge.hidden = activeDropdownCount === 0;
    }

    const hasActiveFilter =
      state.filters.search ||
      state.filters.partition !== 'all' ||
      activeDropdownCount > 0;

    if (resetBtn) resetBtn.hidden = !hasActiveFilter;
    if (countLabel) {
      countLabel.textContent = `匹配 ${filtered.length} 首曲目（当前展示 ${visible.length} 首）`;
    }

    grid.classList.toggle('is-list', state.density === 'list');
    if (visible.length === 0) {
      grid.innerHTML = `<div class="note-card"><strong>没有匹配的曲目</strong><p class="muted">试试清空搜索关键词或切回全部分区。</p></div>`;
    } else {
      grid.innerHTML = visible.map((t) => renderTrackCard(t, { listQueueIds: 'library' })).join('');
    }

    if (loadMoreWrap) {
      loadMoreWrap.hidden = visible.length >= filtered.length;
    }
    window.__MUSIC_LIB_QUEUE = filtered;
  }

  // ==================== Dual-Pool Diversified Recommender (P1-2) ====================
  const ADJACENT_PARTITIONS = {
    华语青春摇滚: ['华语流行与民谣', '欧美摇滚与另类', '日韩与原声器乐'],
    华语流行与民谣: ['华语青春摇滚', '欧美流行与律动', '日韩与原声器乐'],
    欧美流行与律动: ['欧美摇滚与另类', '华语流行与民谣', '英文说唱'],
    欧美摇滚与另类: ['华语青春摇滚', '欧美流行与律动', '日韩与原声器乐'],
    英文说唱: ['欧美流行与律动', '欧美摇滚与另类'],
    日韩与原声器乐: ['华语流行与民谣', '华语青春摇滚', '欧美摇滚与另类'],
  };

  function scoreTrackBaseRelevance(track, preset, likedProfile) {
    let score = 0;
    const normTitle = normalizeSongTitle(track.title);
    if (preset) {
      if (preset.partitions?.includes(track.partition)) score += 30;
      if (preset.artists?.some((a) => String(track.artist).includes(a))) score += 38;
      if (preset.hasGuitarScore && track.guitarScore) score += 42;
      for (const tag of preset.tags || []) {
        if ((track.tags || []).includes(tag)) score += 16;
      }
    }
    if (likedProfile) {
      if (likedProfile.artists.has(track.artist)) score += 24;
      const pWeight = likedProfile.partitions.get(track.partition) || 0;
      score += Math.min(20, pWeight * 5);
      for (const t of track.tags || []) {
        score += Math.min(12, (likedProfile.tags.get(t) || 0) * 3);
      }
      if (likedProfile.dislikedTitles.has(normTitle)) score -= 80;
    }
    if (track.guitarScore) score += 5;
    if (track.previewUrl) score += 4;
    return score;
  }

  function dedupePoolBySong(tracks, preset, likedProfile) {
    const groups = new Map();
    for (const track of tracks || []) {
      const key = songDedupKey(track);
      const score = scoreTrackBaseRelevance(track, preset, likedProfile);
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, { track, score, key });
      } else {
        const curBetter =
          score > existing.score ||
          (score === existing.score && Boolean(track.previewUrl) && !existing.track.previewUrl);
        if (curBetter) groups.set(key, { track, score, key });
      }
    }
    return Array.from(groups.values());
  }

  function classifyRecTier(track, preset, likedProfile) {
    const presetPartitions = preset?.partitions || [];
    const presetArtists = preset?.artists || [];
    const presetTags = preset?.tags || [];

    const matchesArtist = presetArtists.some((a) => String(track.artist).includes(a));
    const matchesPartition = presetPartitions.includes(track.partition);
    const matchesGuitar = Boolean(preset?.hasGuitarScore && track.guitarScore);
    const matchedTagCount = presetTags.filter((tg) => (track.tags || []).includes(tg)).length;
    const matchesLikedArtist = Boolean(likedProfile?.artists?.has(track.artist));

    if (
      matchesArtist ||
      matchesPartition ||
      matchesGuitar ||
      (!presetPartitions.length && !presetArtists.length && matchedTagCount > 0) ||
      matchesLikedArtist
    ) {
      return 'familiar';
    }

    const adjacentParts = new Set();
    for (const p of presetPartitions) {
      for (const adj of ADJACENT_PARTITIONS[p] || []) adjacentParts.add(adj);
    }
    if (
      adjacentParts.has(track.partition) ||
      matchedTagCount > 0 ||
      (track.tags || []).some((tg) => likedProfile?.tags?.has(tg)) ||
      (preset?.hasGuitarScore && (track.tags || []).includes('吉他 Solo'))
    ) {
      return 'adjacent';
    }

    return 'explore';
  }

  function seededOrderKey(track, seed, poolKey) {
    const raw = `${poolKey}:${seed}:${track.id}:${track.appleId || ''}`;
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function selectDiversifiedBatch(rawPool, { preset, profile, targetCount, poolKey }) {
    const presetId = preset?.id || 'default';
    const historyKey = `${presetId}::${poolKey}`;
    const deduped = dedupePoolBySong(rawPool, preset, profile).filter((e) => e.score > -40);
    const cacheKey = `${historyKey}::${state.recSeed}`;

    if (state.recCache[cacheKey]) {
      const cached = state.recCache[cacheKey];
      const byId = new Map(rawPool.map((t) => [t.id, t]));
      const freshTracks = cached.trackIds.map((id) => byId.get(id)).filter(Boolean);
      if (freshTracks.length > 0 || deduped.length === 0) {
        return {
          ...cached,
          tracks: freshTracks,
          dedupedTotal: deduped.length,
        };
      }
    }

    let hist = state.recHistory[historyKey];
    if (!hist) {
      hist = { lastKeys: new Set(), shownKeys: new Set(), cycle: 1 };
      state.recHistory[historyKey] = hist;
    }

    // Prefer completely unseen songs in current cycle; exclude previous batch strictly when possible
    let candidates = deduped.filter((x) => !hist.shownKeys.has(x.key) && !hist.lastKeys.has(x.key));
    let shortageNote = '';
    let cycled = false;

    if (candidates.length === 0 && deduped.length > 0) {
      // Full rotation completed -> start new cycle while STILL excluding previous batch
      hist.shownKeys = new Set(hist.lastKeys);
      hist.cycle += 1;
      cycled = true;
      candidates = deduped.filter((x) => !hist.lastKeys.has(x.key));
      if (candidates.length === 0) {
        // Pool is smaller than or equal to previous batch size
        candidates = deduped.slice();
        shortageNote = `候选池去重后仅剩 ${deduped.length} 首，已展示全部候选`;
      }
    }

    if (candidates.length < targetCount && !shortageNote) {
      shortageNote =
        hist.shownKeys.size > 0
          ? `本轮未重复新候选仅剩 ${candidates.length} 首，已缩短列表避免与上批重复（再换一批将开启新一轮轮换）`
          : `当前条件下按曲目去重后仅 ${candidates.length} 首可用，已缩短列表`;
    }

    const buckets = { familiar: [], adjacent: [], explore: [] };
    for (const item of candidates) {
      const tier = classifyRecTier(item.track, preset, profile);
      const jitter = seededOrderKey(item.track, state.recSeed + hist.cycle * 31, poolKey);
      // Balanced stochastic order within each tier so each shuffle surfaces genuinely new songs
      buckets[tier].push({ ...item, tier, rank: jitter * 100 + Math.min(25, Math.max(0, item.score) * 0.25) });
    }
    for (const tier of ['familiar', 'adjacent', 'explore']) {
      buckets[tier].sort((a, b) => b.rank - a.rank);
    }

    const effectiveTarget = Math.min(targetCount, candidates.length);
    const quotaFamiliar = Math.round(effectiveTarget * 0.6);
    const quotaExplore = effectiveTarget >= 5 ? Math.max(1, Math.round(effectiveTarget * 0.1)) : 0;
    const quotaAdjacent = Math.max(0, effectiveTarget - quotaFamiliar - quotaExplore);

    const picked = [];
    const pickedKeys = new Set();
    const tierCounts = { familiar: 0, adjacent: 0, explore: 0 };

    const takeFrom = (tier, count) => {
      for (const entry of buckets[tier]) {
        if (tierCounts[tier] >= count && picked.length >= effectiveTarget) break;
        if (picked.length >= effectiveTarget) break;
        if (pickedKeys.has(entry.key)) continue;
        picked.push(entry);
        pickedKeys.add(entry.key);
        tierCounts[tier] += 1;
        if (tierCounts[tier] >= count) break;
      }
    };

    takeFrom('familiar', quotaFamiliar);
    takeFrom('adjacent', quotaAdjacent);
    takeFrom('explore', quotaExplore);

    // Spill any remaining slots (within unseen non-last-batch candidates only!) across tiers
    if (picked.length < effectiveTarget) {
      const spillPool = [...buckets.familiar, ...buckets.adjacent, ...buckets.explore].filter(
        (e) => !pickedKeys.has(e.key)
      );
      spillPool.sort((a, b) => b.rank - a.rank);
      for (const entry of spillPool) {
        if (picked.length >= effectiveTarget) break;
        picked.push(entry);
        pickedKeys.add(entry.key);
        tierCounts[entry.tier] += 1;
      }
    }

    const nextKeys = new Set(picked.map((x) => x.key));
    hist.lastKeys = nextKeys;
    for (const k of nextKeys) hist.shownKeys.add(k);

    const result = {
      tracks: picked.map((x) => x.track),
      trackIds: picked.map((x) => x.track.id),
      dedupedTotal: deduped.length,
      tierCounts,
      shortageNote,
      cycled,
    };

    // Keep cache bounded to current seed
    for (const k of Object.keys(state.recCache)) {
      if (k.startsWith(`${historyKey}::`)) delete state.recCache[k];
    }
    state.recCache[cacheKey] = result;
    return result;
  }

  function buildLikedProfile(lib) {
    const artists = new Set();
    const partitions = new Map();
    const tags = new Map();
    const dislikedTitles = new Set();
    for (const t of lib) {
      const liked = t.record.preference === '喜欢' || (t.record.rating != null && t.record.rating >= 8.5);
      if (liked) {
        artists.add(t.artist);
        partitions.set(t.partition, (partitions.get(t.partition) || 0) + 1);
        for (const tag of t.tags || []) {
          tags.set(tag, (tags.get(tag) || 0) + 1);
        }
      }
      if (t.record.preference === '不喜欢') {
        dislikedTitles.add(normalizeSongTitle(t.title));
      }
    }
    return { artists, partitions, tags, dislikedTitles };
  }

  function renderRecommendView() {
    const lib = getMergedLibrary();
    const disc = getMergedDiscovery();
    const presets = DATA.tastePresets || [];
    const activePreset = presets.find((p) => p.id === state.activePresetId) || presets[0];
    const profile = buildLikedProfile(lib);

    const presetGrid = document.getElementById('presetGrid');
    presetGrid.innerHTML = presets
      .map(
        (p) => `
      <button class="preset-card ${p.id === activePreset?.id ? 'is-active' : ''}" type="button" data-preset-id="${esc(p.id)}">
        <strong>${esc(p.label)}</strong>
        <span>${esc(p.desc)}</span>
      </button>
    `
      )
      .join('');

    const untriagedActive = lib.filter((t) => !isTrackTriaged(t) && t.playlistStatus !== '已移出歌单');
    const libBatch = selectDiversifiedBatch(untriagedActive, {
      preset: activePreset,
      profile,
      targetCount: 12,
      poolKey: 'lib',
    });

    const remainingDisc = disc.filter((d) => !d.inLibrary);
    const discBatch = selectDiversifiedBatch(remainingDisc, {
      preset: activePreset,
      profile,
      targetCount: 15,
      poolKey: 'disc',
    });

    const libTierSummary = `熟悉 ${libBatch.tierCounts.familiar} · 相邻 ${libBatch.tierCounts.adjacent} · 探索 ${libBatch.tierCounts.explore}`;
    document.getElementById('recLibraryMeta').textContent = libBatch.shortageNote
      ? `${libBatch.shortageNote}（${libTierSummary}）`
      : `从未表态 ${untriagedActive.length} 条（去重 ${libBatch.dedupedTotal} 首）精选 ${libBatch.tracks.length} 首 · ${libTierSummary}`;

    const discTierSummary = `熟悉 ${discBatch.tierCounts.familiar} · 相邻 ${discBatch.tierCounts.adjacent} · 探索 ${discBatch.tierCounts.explore}`;
    document.getElementById('recDiscoveryMeta').textContent = discBatch.shortageNote
      ? `${discBatch.shortageNote}（${discTierSummary}）`
      : `剩余 ${remainingDisc.length} 首未入库候选（去重 ${discBatch.dedupedTotal} 首），本批 ${discBatch.tracks.length} 首 · ${discTierSummary}`;

    document.getElementById('recLibraryGrid').innerHTML = libBatch.tracks
      .map((t) => renderTrackCard(t, { listQueueIds: 'rec-lib' }))
      .join('');
    document.getElementById('recDiscoveryGrid').innerHTML = discBatch.tracks
      .map((d) => renderTrackCard(d, { showWhy: true, showAddBtn: true, listQueueIds: 'rec-disc' }))
      .join('');

    window.__MUSIC_REC_LIB_QUEUE = libBatch.tracks;
    window.__MUSIC_REC_DISC_QUEUE = discBatch.tracks;
  }

  function copyAiRecommendPrompt() {
    const lib = getMergedLibrary();
    const liked = lib.filter((t) => t.record.preference === '喜欢' || (t.record.rating != null && t.record.rating >= 8));
    const disliked = lib.filter((t) => t.record.preference === '不喜欢');

    const prompt = [
      '请根据我当前的 Apple Music「All in」曲库听歌偏好，推荐 10 首尚未在列表里的新歌：',
      '',
      '【核心听音偏好】',
      '1. 喜欢有清晰乐器编排（摇滚乐队合奏、吉他 Solo、贝斯律动、弦乐配合、Live 现场合唱张力与 HiFi 声场）。',
      '2. 分区偏好：华语青春摇滚（五月天等）、华语流行与民谣、欧美流行/复古放克（Bruno Mars 等）、欧美摇滚、英文说唱。',
      '3. 硬性排除：不听中文说唱（仅接受英文说唱）；避免口水歌、无律动纯电子神曲。',
      '',
      liked.length
        ? `【已明确喜欢的曲目（共 ${liked.length} 首，摘录前 20 首）】\n` +
          liked.slice(0, 20).map((t) => `- ${t.title} — ${t.artist}${t.record.reason ? `（${t.record.reason}）` : ''}`).join('\n')
        : '【当前代表曲目参考】五月天《好好》《恒星的恒心》《倔强 (Life Live)》《将军令》，Bruno Mars《Just the Way You Are》《Grenade》，Taylor Swift《Blank Space》。',
      disliked.length ? `\n【明确不喜欢的参考】\n${disliked.map((t) => `- ${t.title} — ${t.artist}`).join('\n')}` : '',
      '',
      '【请按以下格式推荐】',
      '- 歌名 — 艺人（建议具体版本，如 Live 版或录音室版）',
      '- 一句话亮点（聚焦编曲/鼓点/吉他/人声张力）',
      '- 不重复我「All in」已有曲目',
    ]
      .filter(Boolean)
      .join('\n');

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(prompt).then(
        () => showToast('已复制 AI 深度推歌 Prompt 到剪贴板'),
        () => fallbackCopy(prompt)
      );
    } else {
      fallbackCopy(prompt);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('已复制 AI 深度推歌 Prompt');
    } catch {
      showToast('复制失败，请手动授权剪贴板');
    }
    ta.remove();
  }

  // ==================== 10-Min Triage View ====================
  const triageDrafts = new Map();
  function renderTriageView() {
    const lib = getMergedLibrary().filter((t) => t.playlistStatus !== '已移出歌单');
    const triagedCount = lib.filter(isTrackTriaged).length;
    const pct = lib.length ? Math.round((triagedCount / lib.length) * 100) : 0;

    document.getElementById('triageProgressText').textContent = `已表态 ${triagedCount} / ${lib.length} 首 (${pct}%)`;
    document.getElementById('triageProgressBar').style.width = `${pct}%`;

    const queue = lib.filter((t) => {
      if (isTrackTriaged(t)) return false;
      if (state.triage.partition !== 'all' && t.partition !== state.triage.partition) return false;
      return !state.triage.skippedIds.has(t.id);
    });

    document.getElementById('triageQueueLeft').textContent = `当前队列剩余 ${queue.length} 首`;

    const stage = document.getElementById('triageStage');
    if (!queue.length) {
      stage.innerHTML = `
        <div class="notes-head">
          <div>
            <h3>当前分区没有未表态曲目了</h3>
            <p class="muted">可以切换上方分区继续，或者点下方按钮重置本轮跳过的曲目。</p>
          </div>
          <button class="btn-copper" type="button" id="resetTriageSkipBtn">重置跳过的曲目</button>
        </div>
      `;
      document.getElementById('resetTriageSkipBtn')?.addEventListener('click', () => {
        state.triage.skippedIds.clear();
        renderTriageView();
      });
      return;
    }

    const current = queue.find((q) => q.id === state.triage.currentId) || queue[0];
    state.triage.currentId = current.id;
    window.__MUSIC_TRIAGE_QUEUE = queue;
    const art = safeUrl(current.artwork);
    const isPlaying = Boolean(state.player.playing && state.player.trackId === current.id);
    const draft = triageDrafts.get(current.id) || {};
    const draftPref = draft.preference ?? current.record.preference ?? '';
    const draftStatus = draft.status ?? current.record.status ?? '未表态';
    const draftRating = Object.hasOwn(draft,'rating') ? draft.rating : current.record.rating;
    const remember = (field, value) => {
      draft[field] = value;
      triageDrafts.set(current.id, draft);
    };
    const index = queue.indexOf(current);
    const nextTrack = queue.length > 1 ? queue[(index+1) % queue.length] : null;

    stage.innerHTML = `
      <div class="triage-deck">
        <div class="triage-art-box">
          ${art ? `<img src="${esc(art)}" alt="${esc(current.title)} 封面">` : ''}
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-copper btn-sm" type="button" data-play-track="${esc(current.id)}" data-queue-ctx="triage">
              ${isPlaying ? '⏸ 暂停 30s 试听' : '▶ 试听 30s 片段'}
            </button>
            ${safeUrl(current.appleUrl) ? `<a class="btn-ghost btn-sm" href="${esc(safeUrl(current.appleUrl))}" target="_blank" rel="noopener noreferrer" style="text-decoration:none">Apple Music ↗</a>` : ''}
          </div>
        </div>

        <div>
          <div class="tag-row" style="margin-bottom:8px">
            <span class="badge mono">#${String(current.index || 0).padStart(3, '0')}</span>
            <span class="badge">${esc(current.partition)}</span>
            <span class="badge">${esc(current.language)}</span>
            ${current.version === 'Live 现场' ? `<span class="badge badge-live">Live 现场</span>` : `<span class="badge">${esc(current.version)}</span>`}
            ${current.guitarScore ? `<span class="badge badge-guitar">🎸 ${esc(current.guitarScore)}</span>` : ''}
          </div>

          <h3 style="margin:0 0 4px;font-size:22px;font-family:var(--font-serif)">${esc(current.title)}</h3>
          <p class="muted" style="margin:0 0 10px">${esc(current.artist)} · ${esc(current.album || '')}${current.year ? ` (${current.year})` : ''}</p>
          <div class="tag-row">${(current.tags || []).map((t) => `<span class="badge">${esc(t)}</span>`).join('')}</div>

          <div class="triage-decision-row" id="triagePrefGroup">
            <button class="triage-btn is-like ${draftPref === '喜欢' ? 'is-active' : ''}" type="button" data-triage-pref="喜欢">❤ 喜欢</button>
            <button class="triage-btn is-mid ${draftPref === '一般' ? 'is-active' : ''}" type="button" data-triage-pref="一般">😐 一般</button>
            <button class="triage-btn is-dislike ${draftPref === '不喜欢' ? 'is-active' : ''}" type="button" data-triage-pref="不喜欢">✕ 不喜欢</button>
          </div>

          <div class="muted" style="font-size:12px">听歌状态（独立保留，可选）：</div>
          <div class="chip-group" id="triageStatusGroup">
            ${STATUS_OPTIONS.map((st) => `<button class="choice-chip ${draftStatus === st ? 'is-active' : ''}" type="button" data-triage-status="${st}">${st}</button>`).join('')}
          </div>

          <div class="muted" style="font-size:12px">十分制评分（可选，选「喜欢/一般/不喜欢」或打分即计入已表态）：</div>
          <div class="chip-group" id="triageScoreGroup">
            ${[0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10].map((sc) => `<button class="choice-chip ${draftRating === sc ? 'is-active' : ''}" type="button" data-triage-score="${sc}">${sc.toFixed(1)}</button>`).join('')}
          </div>

          <input class="triage-reason-input" id="triageReasonInput" type="text" placeholder="留一句喜好理由或编曲记忆点（可选）..." value="${esc(draft.reason ?? current.record.reason ?? '')}">

          <div class="triage-submit-row">
            <button class="btn-ghost" type="button" id="triageSkipBtn">先跳过，下一首 →</button>
            <button class="btn-copper" type="button" id="triageSaveNextBtn">保存表态并下一首 ✓</button>
          </div>
        </div>
      </div>
    `;

    stage.querySelector('#triageReasonInput').addEventListener('input', e => remember('reason', e.target.value));
    let chosenPref = draftPref;
    let chosenStatus = draftStatus;
    let chosenRating = draftRating;

    stage.querySelectorAll('[data-triage-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-triage-pref');
        chosenPref = chosenPref === val ? '' : val;
        remember('preference', chosenPref);
        stage.querySelectorAll('[data-triage-pref]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-triage-pref') === chosenPref));
      });
    });

    stage.querySelectorAll('[data-triage-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chosenStatus = btn.getAttribute('data-triage-status');
        remember('status', chosenStatus);
        stage.querySelectorAll('[data-triage-status]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    stage.querySelectorAll('[data-triage-score]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-triage-score'));
        chosenRating = chosenRating === val ? null : val;
        remember('rating', chosenRating);
        stage.querySelectorAll('[data-triage-score]').forEach((b) => b.classList.toggle('is-active', Number(b.getAttribute('data-triage-score')) === chosenRating));
      });
    });

    document.getElementById('triageSkipBtn')?.addEventListener('click', () => {
      state.triage.skippedIds.add(current.id);
      state.triage.currentId = nextTrack?.id || null;
      renderTriageView();
      if (state.triage.autoPlay && nextTrack) playTrack(nextTrack, queue);
    });

    document.getElementById('triageSaveNextBtn')?.addEventListener('click', () => {
      const reason = (document.getElementById('triageReasonInput')?.value || '').trim();
      const res = enqueueTrackPatch(current, {
        status: chosenStatus,
        preference: chosenPref,
        rating: chosenRating,
        reason,
      });
      if (!res.ok) {
        if (res.reason === 'no-change') {
          showToast('尚未选择喜好、评分或状态；可点「先跳过，下一首」');
        }
        return;
      }
      if (window.GaryNotionSync.hasStorageError()) return;
      triageDrafts.delete(current.id);
      state.triage.skippedIds.add(current.id);
      state.triage.currentId = nextTrack?.id || null;
      renderTriageView();
      if (state.triage.autoPlay && nextTrack) playTrack(nextTrack, queue);
    });
  }

  // ==================== HiFi & Guitar Craft View ====================
  function renderCraftView() {
    const lib = getMergedLibrary();
    const disc = getMergedDiscovery();
    const container = document.getElementById('craftContent');
    if (!container) return;

    document.querySelectorAll('#craftSubtabs .subtab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-craft') === state.craftTab);
    });

    if (state.craftTab === 'guitar') {
      const libG = lib.filter((t) => t.guitarScore);
      const discG = disc.filter((d) => !d.inLibrary && d.guitarScore);
      window.__MUSIC_CRAFT_QUEUE = [...libG, ...discG];
      container.innerHTML = `
        <div class="dual-pool-block">
          <div class="section-head">
            <h3>All in 歌单内已关联吉他谱（${libG.length} 条版本）</h3>
            <span class="muted">登录后可按版本直达 Notion 弹唱谱 / 指弹谱（未确认链接标「待匹配」）</span>
          </div>
          <div class="track-grid">${libG.map((t) => renderTrackCard(t, { listQueueIds: 'craft', showGuitarLinks: true })).join('')}</div>
        </div>
        <div class="dual-pool-block">
          <div class="section-head">
            <h3>歌单外发现池 · 有吉他谱可练（${discG.length} 首）</h3>
            <span class="muted">点「+ 收录曲库」即可同步入 Notion 曲库</span>
          </div>
          <div class="track-grid">${discG.map((d) => renderTrackCard(d, { showWhy: true, showAddBtn: true, listQueueIds: 'craft', showGuitarLinks: true })).join('')}</div>
        </div>
      `;
      return;
    }

    if (state.craftTab === 'hifi') {
      const hifiAll = [...lib, ...disc.filter((d) => !d.inLibrary)].filter((t) =>
        (t.tags || []).includes('HiFi 试音参考')
      );
      window.__MUSIC_CRAFT_QUEUE = hifiAll;
      container.innerHTML = `
        <div class="section-head" style="margin-bottom:14px">
          <h3>HiFi 试音与声场参考曲目（共 ${hifiAll.length} 首）</h3>
          <span class="muted">覆盖低频瞬态、乐队声场分离、Live 空间感与人声结像</span>
        </div>
        <div class="track-grid">${hifiAll.map((t) => renderTrackCard(t, { showWhy: Boolean(t.why), showAddBtn: Boolean(t.why), listQueueIds: 'craft' })).join('')}</div>
      `;
      return;
    }

    // Compare tab: Same normalized song across multiple versions
    const groups = new Map();
    for (const item of [...lib, ...disc.filter((d) => !d.inLibrary)]) {
      const norm = normalizeSongTitle(item.title);
      if (!norm) continue;
      if (!groups.has(norm)) groups.set(norm, []);
      groups.get(norm).push(item);
    }
    const multiGroups = Array.from(groups.entries())
      .filter(([, arr]) => arr.length >= 2)
      .sort((a, b) => b[1].length - a[1].length);

    window.__MUSIC_CRAFT_QUEUE = multiGroups.flatMap(([, arr]) => arr);

    container.innerHTML = `
      <div class="section-head" style="margin-bottom:14px">
        <h3>同曲多版本 A/B 试听对比（共 ${multiGroups.length} 组）</h3>
        <span class="muted">在同组任选两个版本进行 A/B 对比，切换时保留各自的试听位置</span>
      </div>
      ${multiGroups
        .map(([, arr]) => {
          const lead = arr[0];
          return `
            <div class="compare-group">
              <div class="compare-group-head">
                <h3>${esc(lead.title.replace(/[\[(（].*$/, '').trim() || lead.title)}</h3>
                <span class="muted">${arr.length} 个版本</span>
              </div>
              <div class="compare-versions">
                ${arr
                  .map((v) => {
                    const active = state.player.playing && state.player.trackId === v.id;
                    const art = safeUrl(v.artwork);
                    return `
                      <div class="compare-item ${active ? 'is-playing' : ''}" data-track-card-id="${esc(v.id)}">
                        ${art ? `<img src="${esc(art)}" alt="">` : ''}
                        <div style="min-width:0;flex:1">
                          <div style="font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.title)}</div>
                          <div class="muted" style="font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(v.artist)} · ${esc(v.version)} · ${v.year || ''}</div>
                        </div>
                        <button type="button" class="btn-ghost btn-xs" data-compare="${esc(v.id)}" aria-pressed="false" aria-label="固定对比版本 ${esc(v.title)}">＋</button>
                        <button class="btn-ghost btn-xs cover-play-btn" style="position:static;opacity:1;width:32px;height:32px;border-radius:50%;color:var(--text)" type="button" data-play-track="${esc(v.id)}" data-queue-ctx="craft">${active ? '⏸' : '▶'}</button>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `;
        })
        .join('')}
    `;
  }

  // ==================== Notes View ====================
  function renderHistoryDetailsHtml(reviewText, { open = false } = {}) {
    const entries = parseTimelineEntries(reviewText);
    if (!entries.length) return '';
    return `
      <details class="history-details" ${open ? 'open' : ''}>
        <summary>历史听感记录（${entries.length} 条）</summary>
        <div class="history-list">
          ${entries
            .map(
              (entry) => `
            <div class="history-entry">
              ${entry.stamp ? `<span class="history-entry-time">〔${esc(entry.stamp)}〕</span>` : ''}
              <span>${esc(entry.body)}</span>
            </div>
          `
            )
            .join('')}
        </div>
      </details>
    `;
  }

  function renderNotesView() {
    const lib = getMergedLibrary();
    const activeLib = lib.filter((t) => t.playlistStatus !== '已移出歌单');
    const touched = activeLib.filter(
      (t) =>
        isTrackTriaged(t) ||
        t.record.status !== '未表态' ||
        t.record.reason ||
        t.record.review ||
        Boolean(state.drafts[t.id])
    );
    const rated = activeLib.filter((t) => t.record.rating != null);
    const avgScore = rated.length
      ? (rated.reduce((sum, t) => sum + Number(t.record.rating), 0) / rated.length).toFixed(2)
      : '—';

    document.getElementById('notesStats').innerHTML = `
      <div class="stat-cell"><span class="stat-num">${activeLib.filter((t) => t.record.status === '常听循环').length}</span><span class="stat-label">常听循环</span></div>
      <div class="stat-cell"><span class="stat-num">${activeLib.filter((t) => t.record.preference === '喜欢').length}</span><span class="stat-label">标记喜欢</span></div>
      <div class="stat-cell"><span class="stat-num">${rated.length}</span><span class="stat-label">已打分曲目</span></div>
      <div class="stat-cell"><span class="stat-num">${avgScore}</span><span class="stat-label">个人均分</span></div>
      <div class="stat-cell"><span class="stat-num">${activeLib.filter((t) => t.record.reason || t.record.review).length}</span><span class="stat-label">文字听感/理由</span></div>
    `;

    const q = state.notesSearch.trim().toLowerCase();
    const list = touched.filter((t) => {
      if (state.notesFilter === 'has-notes' && !t.record.reason && !t.record.review && !state.drafts[t.id]) return false;
      if (state.notesFilter === '喜欢' && t.record.preference !== '喜欢') return false;
      if (state.notesFilter === '常听循环' && t.record.status !== '常听循环') return false;
      if (state.notesFilter === 'rated' && t.record.rating == null) return false;
      if (q) {
        const hay = `${t.title} ${t.artist} ${t.record.reason} ${t.record.review}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const grid = document.getElementById('notesGrid');
    if (!list.length) {
      grid.innerHTML = `<div class="note-card"><strong>还没有筛选到听感记录</strong><p class="muted">${window.GaryNotionSync?.journalReady?.() ? '可以在「10 分钟表态」或曲目详情里记录评分与听感。' : '请先通过右下角悬浮按钮登录 Gary 账号并同步 Notion。'}</p></div>`;
      return;
    }

    grid.innerHTML = list
      .map(
        (t) => `
      <article class="note-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div>
            <button class="track-title-btn" type="button" data-open-detail="${esc(t.id)}">${esc(t.title)}</button>
            <div class="muted" style="font-size:12px">${esc(t.artist)} · ${esc(t.partition)}</div>
          </div>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;justify-content:flex-end">
            ${t.record.preference === '喜欢' ? `<span class="badge badge-like">❤ 喜欢</span>` : ''}
            <span class="badge">${esc(t.record.status)}</span>
            ${t.record.rating != null ? `<span class="rating-chip">${Number(t.record.rating).toFixed(1)}</span>` : ''}
            ${state.drafts[t.id] ? `<span class="badge badge-pending">有未同步草稿</span>` : ''}
          </div>
        </div>
        ${t.record.reason ? `<div class="note-body"><strong>喜好理由：</strong>${esc(t.record.reason)}</div>` : ''}
        ${renderHistoryDetailsHtml(t.record.review, { open: false })}
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px">
          <button class="btn-ghost btn-xs" type="button" data-play-track="${esc(t.id)}">▶ 试听 30s</button>
          <button class="btn-link" type="button" data-open-detail-note="${esc(t.id)}">追加听感 / 编辑 →</button>
        </div>
      </article>
    `
      )
      .join('');
  }

  // ==================== Detail Modal (Unified Append & Conflict Check) ====================
  function openTrackModal(trackId, options = {}) {
    const { focusNote = false } = options;
    const track = getAllPlayableMap().get(trackId);
    if (!track) return;
    state.modalTrackId = track.id;
    window.GaryNav?.remember(track.id);
    applyAmbientFromTrack(track);

    const rec = track.record || defaultRecord(track);
    const isDiscoveryOnly = Boolean(track.why && !track.inLibrary && !getMergedLibrary().some((l) => l.id === track.id));
    const modal = document.getElementById('trackModal');
    const body = document.getElementById('trackModalBody');
    const art = safeUrl(track.artwork);
    const savedDraft = state.drafts[track.id] || null;
    const recommendCue = track.why || track.recommendCue || rec.recommendCue || '';

    let snapshotOnOpen = {
      status: rec.status || '未表态',
      preference: rec.preference || '',
      rating: normalizeRatingValue(rec.rating ?? null),
      reason: String(rec.reason || ''),
      review: String(rec.review || ''),
      pageId: track.notionId || rec.pageId || '',
    };

    const formStatus = savedDraft?.touchedFields?.includes('status') ? savedDraft.status : snapshotOnOpen.status;
    const formPref = savedDraft?.touchedFields?.includes('preference') ? savedDraft.preference : snapshotOnOpen.preference;
    const formRatingRaw = savedDraft?.touchedFields?.includes('rating')
      ? savedDraft.ratingRaw
      : snapshotOnOpen.rating != null
        ? String(snapshotOnOpen.rating)
        : '';
    const formReason = savedDraft?.touchedFields?.includes('reason') ? savedDraft.reason : snapshotOnOpen.reason;
    const formNote = savedDraft?.note || '';

    body.innerHTML = `
      <div style="display:flex;gap:16px;align-items:center;margin-bottom:16px;flex-wrap:wrap">
        ${art ? `<img src="${esc(art)}" alt="" style="width:96px;height:96px;border-radius:12px;object-fit:cover;border:1px solid var(--border-strong)">` : ''}
        <div style="min-width:200px;flex:1">
          <div class="tag-row" style="margin-bottom:6px">
            <span class="badge">${esc(track.partition)}</span>
            <span class="badge">${esc(track.language)}</span>
            <span class="badge">${esc(track.version)}</span>
            <span class="badge">${esc(track.playlistStatus)}</span>
          </div>
          <h2 id="modalTrackTitle" style="margin:0 0 4px;font-family:var(--font-serif);font-size:21px">${esc(track.title)}</h2>
          <p class="muted" style="margin:0">${esc(track.artist)} · ${esc(track.album || '')}${track.year ? ` (${track.year})` : ''}</p>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <button class="btn-copper btn-sm" type="button" data-play-track="${esc(track.id)}">▶ 试听 30s 片段</button>
        ${safeUrl(track.appleUrl) ? `<a class="btn-ghost btn-sm" style="text-decoration:none" href="${esc(safeUrl(track.appleUrl))}" target="_blank" rel="noopener noreferrer">在 Apple Music 打开 ↗</a>` : ''}
        ${isDiscoveryOnly ? `<button class="btn-copper btn-sm" type="button" id="modalAddDiscoveryBtn">+ 收录到 Notion 曲库</button>` : ''}
      </div>

      ${recommendCue ? `<p class="track-why" style="margin-bottom:14px"><strong>推荐线索：</strong>${esc(recommendCue)}</p>` : ''}

      <div class="tag-row" style="margin-bottom:14px">
        ${track.guitarScore ? `<span class="badge badge-guitar">🎸 吉他谱联动：${esc(track.guitarScore)}</span>` : ''}
        ${(track.tags || []).map((t) => `<span class="badge">${esc(t)}</span>`).join('')}
      </div>

      ${renderGuitarLinksBox(track)}

      ${
        isDiscoveryOnly
          ? `<p class="muted" style="font-size:13px">该曲目目前在「歌单外发现池」，点击上方「+ 收录到 Notion 曲库」后即可记录个人评分与听感（发现池推荐文案不会自动冒充个人听感）。</p>`
          : `
        <form id="modalEditForm" class="modal-form">
          <div class="form-row">
            <label>
              <span>听歌状态（独立保留）</span>
              <select name="status">
                ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${formStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>快捷喜好</span>
              <select name="preference">
                <option value="" ${formPref === '' ? 'selected' : ''}>未选择</option>
                ${PREF_OPTIONS.map((p) => `<option value="${p}" ${formPref === p ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="form-row">
            <label>
              <span>个人评分（0–10，留空即清空）</span>
              <input type="number" name="rating" min="0" max="10" step="0.1" placeholder="例如 9.0（支持 0）" value="${esc(formRatingRaw)}">
            </label>
            <label>
              <span>一句话喜好理由（可随时修改）</span>
              <input type="text" name="reason" placeholder="最抓你的配器、旋律或记忆点" value="${esc(formReason)}">
            </label>
          </div>
          <label>
            <span>本次听感（保存时自动按北京时间追加，不覆盖历史）</span>
            <textarea name="note" rows="3" placeholder="哪一段编曲、现场或音色打动了你？留空则仅保存上方已改动字段...">${esc(formNote)}</textarea>
          </label>
          <div id="modalHistoryHost">${renderHistoryDetailsHtml(snapshotOnOpen.review, { open: false })}</div>
          <div id="modalSyncNotice" class="modal-sync-notice ${savedDraft?.lastError ? 'is-warn' : ''}" role="status">${esc(savedDraft?.lastError || (savedDraft ? '已恢复上次未同步的草稿。' : ''))}</div>
          <div class="form-actions">
            ${savedDraft ? `<button class="btn-ghost btn-sm" type="button" id="modalDiscardDraftBtn">清除草稿</button>` : ''}
            <button class="btn-ghost" type="button" id="modalCloseInnerBtn">关闭</button>
            <button class="btn-copper" type="submit" id="modalSaveBtn">保存并同步 Notion</button>
          </div>
        </form>
      `
      }
    `;

    modal.hidden = false;

    document.getElementById('modalCloseInnerBtn')?.addEventListener('click', () => {
      modal.hidden = true;
    });

    document.getElementById('modalAddDiscoveryBtn')?.addEventListener('click', () => {
      if (addTrackToNotion(track, { status: '待听' })) {
        modal.hidden = true;
      }
    });

    const form = document.getElementById('modalEditForm');
    if (!form) return;

    const statusEl = form.elements.status;
    const prefEl = form.elements.preference;
    const ratingEl = form.elements.rating;
    const reasonEl = form.elements.reason;
    const noteEl = form.elements.note;
    const saveBtn = document.getElementById('modalSaveBtn');
    const noticeEl = document.getElementById('modalSyncNotice');
    const historyHost = document.getElementById('modalHistoryHost');

    if (focusNote) {
      noteEl?.focus({ preventScroll: true });
    }

    function setModalNotice(msg, tone = '') {
      if (!noticeEl) return;
      noticeEl.textContent = msg || '';
      noticeEl.className = `modal-sync-notice${tone ? ` is-${tone}` : ''}`;
    }

    function readCurrentFormState() {
      const nextStatus = String(statusEl.value || '未表态');
      const nextPref = String(prefEl.value || '');
      const nextRatingRaw = String(ratingEl.value ?? '').trim();
      const nextRating = normalizeRatingValue(nextRatingRaw);
      const nextReason = String(reasonEl.value || '').trim();
      const nextNote = String(noteEl.value || '').trim();

      const touchedFields = [];
      if (nextStatus !== snapshotOnOpen.status) touchedFields.push('status');
      if (nextPref !== snapshotOnOpen.preference) touchedFields.push('preference');
      if (nextRating !== snapshotOnOpen.rating) touchedFields.push('rating');
      if (nextReason !== snapshotOnOpen.reason.trim()) touchedFields.push('reason');
      if (nextNote) touchedFields.push('review');

      return {
        status: nextStatus,
        preference: nextPref,
        ratingRaw: nextRatingRaw,
        rating: nextRating,
        reason: nextReason,
        note: nextNote,
        touchedFields,
      };
    }

    function persistLiveDraft(lastError = '', noteStamp = '') {
      const f = readCurrentFormState();
      if (!f.touchedFields.length) {
        setTrackDraft(track.id, null);
        return;
      }
      const existing = state.drafts[track.id];
      setTrackDraft(track.id, {
        status: f.status,
        preference: f.preference,
        ratingRaw: f.ratingRaw,
        reason: f.reason,
        note: f.note,
        noteStamp: noteStamp || (existing?.note === f.note ? existing.noteStamp : '') || formatBeijingStamp(),
        touchedFields: f.touchedFields,
        snapshot: { ...snapshotOnOpen },
        lastError,
      });
    }

    form.addEventListener('input', () => {
      if (!state.modalSaving) {
        persistLiveDraft('');
      }
    });

    document.getElementById('modalDiscardDraftBtn')?.addEventListener('click', () => {
      setTrackDraft(track.id, null);
      openTrackModal(track.id, { focusNote });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.modalSaving) return;
      if (!canMutateNotion()) return;

      const f = readCurrentFormState();
      if (f.ratingRaw !== '' && f.rating === null) {
        setModalNotice('评分需为 0 至 10 之间的有效数字，或留空表示清空评分。', 'error');
        return;
      }
      if (!f.touchedFields.length) {
        setModalNotice('还没有改动。', 'warn');
        return;
      }

      const existingDraft = state.drafts[track.id];
      const submitStamp =
        existingDraft && existingDraft.note === f.note && existingDraft.noteStamp
          ? existingDraft.noteStamp
          : formatBeijingStamp();

      // Persist draft BEFORE touching network so nothing can be lost
      persistLiveDraft('', submitStamp);

      const matchesCurrentTrack = (op) =>
        op &&
        (op.id === track.id ||
          (track.appleId && (op.appleId === track.appleId || op.item?.appleId === track.appleId)) ||
          (snapshotOnOpen.pageId && op.pageId === snapshotOnOpen.pageId));
      const hasPendingQueue = getPendingQueue().some(matchesCurrentTrack);
      if (navigator.onLine === false) {
        const msg = '当前处于离线状态：未写入 Notion，草稿已安全保存在本机。恢复联网后点击重试即可同步。';
        persistLiveDraft(msg, submitStamp);
        setModalNotice(msg, 'error');
        showToast('离线状态，草稿已保留（待同步）');
        updateSyncStatusPill();
        return;
      }

      if (hasPendingQueue) {
        setModalNotice('正在先完成当前曲目的待同步记录，再核对 Notion 写入…', 'warn');
        await window.GaryNotionSync.flushQueue({ interactive: false });
        if (getPendingQueue().some(matchesCurrentTrack)) {
          const msg = '当前曲目仍有未完成的待同步项：草稿已保留在本机，请先在顶部重试后再保存。';
          persistLiveDraft(msg, submitStamp);
          setModalNotice(msg, 'error');
          updateSyncStatusPill();
          return;
        }
      }

      state.modalSaving = true;
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '同步中…';
      }

      // Snapshot exact submitted strings so typing during flight is preserved
      const submittedNoteRaw = noteEl.value;
      const submittedNoteTrim = f.note;
      const submittedReasonRaw = reasonEl.value;

      try {
        setModalNotice('正在核对 Notion 最新记录…', '');
        const fresh = await window.GaryNotionSync.freshJournal({
          id: track.id,
          pageId: snapshotOnOpen.pageId || track.notionId || '',
          appleId: track.appleId || '',
        });
        const cloudRec =
          fresh?.records?.[track.id] ||
          (snapshotOnOpen.pageId &&
            Object.values(fresh?.records || {}).find((x) => x.pageId === snapshotOnOpen.pageId)) ||
          (track.appleId && fresh?.records?.[`aid:${track.appleId}`]) ||
          fresh?.extraTracks?.find((x) => x.id === track.id || (snapshotOnOpen.pageId && x.notionId === snapshotOnOpen.pageId))?.initialRecord ||
          null;

        const baseRec = cloudRec?.pageId ? cloudRec : defaultRecord(track);
        const hasCloudPage = Boolean(cloudRec?.pageId);

        if (hasCloudPage) {
          // Conflict detection against snapshotOnOpen for every field we are touching
          const conflictLabels = [];
          const fieldNames = {
            status: '听歌状态',
            preference: '快捷喜好',
            rating: '个人评分',
            reason: '一句话喜好理由',
            review: '听感历史',
          };
          for (const key of f.touchedFields) {
            const baseVal = key === 'rating' ? normalizeRatingValue(snapshotOnOpen.rating) : String(snapshotOnOpen[key] || '');
            const cloudVal = key === 'rating' ? normalizeRatingValue(cloudRec[key] ?? null) : String(cloudRec[key] || '');
            if (baseVal !== cloudVal) {
              conflictLabels.push(fieldNames[key] || key);
            }
          }

          if (conflictLabels.length > 0) {
            applyNotionPayload(fresh);
            snapshotOnOpen = {
              status: cloudRec.status || '未表态',
              preference: cloudRec.preference || '',
              rating: normalizeRatingValue(cloudRec.rating ?? null),
              reason: String(cloudRec.reason || ''),
              review: String(cloudRec.review || ''),
              pageId: cloudRec.pageId,
            };
            if (historyHost) {
              historyHost.innerHTML = renderHistoryDetailsHtml(snapshotOnOpen.review, { open: true });
            }
            const conflictMsg = `检测到另一端已更新【${conflictLabels.join('、')}】：已保留你的草稿并刷新最新历史，请核对后再次点击保存。`;
            persistLiveDraft(conflictMsg, submitStamp);
            setModalNotice(conflictMsg, 'warn');
            showToast('另一端已有新内容，已保留你的草稿并刷新历史');
            return;
          }
        }

        // Build diff-only patch (only modified keys!)
        const nextInput = {};
        if (f.touchedFields.includes('status')) nextInput.status = f.status;
        if (f.touchedFields.includes('preference')) nextInput.preference = f.preference;
        if (f.touchedFields.includes('rating')) nextInput.rating = f.rating;
        if (f.touchedFields.includes('reason')) nextInput.reason = f.reason;

        const patch = buildTrackDiffPatch(baseRec, nextInput);
        let noteDeduplicated = false;
        if (submittedNoteTrim) {
          const appended = appendTimelineEntry(baseRec.review || '', submittedNoteTrim, submitStamp);
          if (appended.appended) {
            patch.review = appended.nextReview;
          } else if (appended.deduplicated) {
            noteDeduplicated = true;
          }
        }

        if (Object.keys(patch).length === 0) {
          setTrackDraft(track.id, null);
          applyNotionPayload(fresh);
          if (noteEl.value === submittedNoteRaw) noteEl.value = '';
          setModalNotice(noteDeduplicated ? '该条听感已在 Notion 历史中，未重复追加。' : '没有需要写入的新改动。', 'ok');
          return;
        }

        setModalNotice(hasCloudPage ? '正在写入 Notion…' : '正在为该曲目建档并写入 Notion…', '');
        const writePayload = hasCloudPage
          ? {
              id: track.id,
              pageId: cloudRec.pageId,
              patch,
            }
          : {
              id: track.id,
              pageId: '',
              title: track.title,
              createIfMissing: true,
              item: buildCatalogItemPayload(track),
              patch,
            };
        const writeRes = await window.GaryNotionSync.writeJournal(writePayload);
        if (!writeRes?.ok || writeRes.skipped) {
          throw new Error('Notion 未确认写入，请重试。');
        }
        const confirmedPageId = writeRes.pageId || cloudRec?.pageId || '';

        setModalNotice('写入成功，正在回读确认…', '');
        const refreshed = await window.GaryNotionSync.pullLive({ fresh: true });
        const verifiedRec =
          refreshed?.records?.[track.id] ||
          (confirmedPageId && refreshed?.records?.[confirmedPageId]) ||
          (track.appleId && refreshed?.records?.[`aid:${track.appleId}`]) ||
          { ...baseRec, ...patch, pageId: confirmedPageId };

        snapshotOnOpen = {
          status: verifiedRec.status || '未表态',
          preference: verifiedRec.preference || '',
          rating: normalizeRatingValue(verifiedRec.rating ?? null),
          reason: String(verifiedRec.reason || ''),
          review: String(verifiedRec.review || ''),
          pageId: verifiedRec.pageId || cloudRec.pageId,
        };

        if (historyHost) {
          historyHost.innerHTML = renderHistoryDetailsHtml(snapshotOnOpen.review, { open: Boolean(patch.review) });
        }

        // Preserve any additional input typed while request was in flight!
        const noteEditedDuringFlight = noteEl.value !== submittedNoteRaw;
        const reasonEditedDuringFlight = reasonEl.value !== submittedReasonRaw;

        if (noteEditedDuringFlight) {
          if (submittedNoteRaw && noteEl.value.startsWith(submittedNoteRaw)) {
            noteEl.value = noteEl.value.slice(submittedNoteRaw.length).replace(/^\s+/, '');
          }
          persistLiveDraft('已保存上次提交；同步期间继续输入的内容已保留，可再次保存。');
          setModalNotice('已保存到 Notion。你在同步期间继续输入的新内容已保留在输入框中。', 'ok');
        } else if (reasonEditedDuringFlight) {
          noteEl.value = '';
          persistLiveDraft('已保存上次提交；同步期间继续修改的理由已保留。');
          setModalNotice('已保存到 Notion。你在同步期间继续修改的理由已保留。', 'ok');
        } else {
          noteEl.value = '';
          setTrackDraft(track.id, null);
          setModalNotice('已保存到 Notion（回读核对一致）', 'ok');
        }

        showToast(`《${track.title}》已保存到 Notion`);
        updateSyncStatusPill();
        renderSyncAlerts();
      } catch (err) {
        const errMsg = `${err?.message || '写入 Notion 失败'}（草稿已保留，可重试）`;
        persistLiveDraft(errMsg, submitStamp);
        setModalNotice(errMsg, 'error');
        showToast('写入 Notion 失败，草稿已保留');
        updateSyncStatusPill();
        renderSyncAlerts();
      } finally {
        state.modalSaving = false;
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = '保存并同步 Notion';
        }
      }
    });
  }

  // ==================== Export / Import Backup ====================
  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      playlist: DATA.meta.playlistName,
      records: state.live.records,
      extraTracks: state.live.extraTracks,
      pendingQueue: getPendingQueue(),
      drafts: state.drafts,
    };
    downloadFile(`music-library-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('已导出 JSON 备份文件');
  }

  function handleExportMarkdown() {
    const lib = getMergedLibrary().filter(
      (t) => isTrackTriaged(t) || t.record.status !== '未表态' || t.record.reason || t.record.review
    );
    const lines = [
      `# 音乐听感与评分档案（导出于 ${new Date().toISOString().slice(0, 10)}）`,
      '',
      `共收录 ${lib.length} 条已表态/笔记曲目。`,
      '',
      ...lib.map((t) => {
        const meta = [t.artist, t.partition, t.record.status, t.record.preference, t.record.rating != null ? `${t.record.rating}/10` : '']
          .filter(Boolean)
          .join(' · ');
        return [
          `## ${t.title}`,
          `- ${meta}`,
          t.record.reason ? `- **喜好理由**：${t.record.reason}` : '',
          t.record.review ? `\n${t.record.review}` : '',
          '',
        ]
          .filter(Boolean)
          .join('\n');
      }),
    ];
    downloadFile(`music-notes-${new Date().toISOString().slice(0, 10)}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
    showToast('已导出 Markdown 听感清单');
  }

  // ==================== View Switch & Render Coordinator ====================
  function setView(viewName, updateHash = true) {
    const valid = ['library', 'recommend', 'triage', 'craft', 'notes'];
    const target = valid.includes(viewName) ? viewName : 'library';
    state.view = target;
    document.querySelectorAll('#mainNav .nav-tab').forEach((tab) => {
      tab.classList.toggle('is-active', tab.getAttribute('data-view') === target);
    });
    document.querySelectorAll('.view-panel').forEach((panel) => {
      const match = panel.id === `view-${target}`;
      panel.hidden = !match;
      panel.classList.toggle('is-active', match);
    });
    if (updateHash) {
      history.replaceState(null, '', `#${target}`);
    }
    renderActiveView();
  }

  function renderActiveView() {
    if (state.view === 'library') renderLibraryView();
    else if (state.view === 'recommend') renderRecommendView();
    else if (state.view === 'triage') renderTriageView();
    else if (state.view === 'craft') renderCraftView();
    else if (state.view === 'notes') renderNotesView();
  }

  function renderAll() {
    renderHeroAndStats();
    renderActiveView();
    updateMiniPlayerUI();
  }

  // ==================== Events & Boot ====================
  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY) || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    const btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = saved === 'light' ? '🌙' : '☀';
  }

  function bindEvents() {
    document.getElementById('themeToggle')?.addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(THEME_KEY, next);
      document.getElementById('themeToggle').textContent = next === 'light' ? '🌙' : '☀';
    });

    document.querySelectorAll('[data-sync-apple-music]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleSyncAppleMusic();
      });
    });

    document.getElementById('mobileHeroToggle')?.addEventListener('click', () => {
      const hero = document.getElementById('heroSection');
      const btn = document.getElementById('mobileHeroToggle');
      if (!hero || !btn) return;
      const expanded = hero.classList.toggle('is-mobile-expanded');
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      btn.textContent = expanded ? '收起概览 ▴' : '概览与焦点 ▾';
    });

    document.getElementById('mobileContinueTriageBtn')?.addEventListener('click', () => {
      setView('triage');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('mobileFilterToggle')?.addEventListener('click', () => {
      const toolbar = document.getElementById('libraryToolbar');
      const btn = document.getElementById('mobileFilterToggle');
      if (!toolbar || !btn) return;
      const open = toolbar.classList.toggle('is-filters-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    document.getElementById('mainNav')?.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-view]');
      if (tab) setView(tab.getAttribute('data-view'));
    });

    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClear');
    searchInput?.addEventListener('input', () => {
      state.filters.search = searchInput.value;
      state.libraryLimit = PAGE_CHUNK;
      if (searchClear) searchClear.hidden = !searchInput.value;
      renderLibraryView();
    });
    searchClear?.addEventListener('click', () => {
      searchInput.value = '';
      state.filters.search = '';
      searchClear.hidden = true;
      renderLibraryView();
    });

    ['statusFilter', 'preferenceFilter', 'featureFilter', 'languageFilter', 'sortSelect'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', (e) => {
        const keyMap = {
          statusFilter: 'status',
          preferenceFilter: 'preference',
          featureFilter: 'feature',
          languageFilter: 'language',
          sortSelect: 'sort',
        };
        state.filters[keyMap[id]] = e.target.value;
        state.libraryLimit = PAGE_CHUNK;
        renderLibraryView();
      });
    });

    document.getElementById('partitionPills')?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-partition]');
      if (!pill) return;
      state.filters.partition = pill.getAttribute('data-partition');
      state.libraryLimit = PAGE_CHUNK;
      renderLibraryView();
    });

    document.getElementById('resetFiltersBtn')?.addEventListener('click', () => {
      state.filters = { search: '', partition: 'all', status: 'all', preference: 'all', feature: 'all', language: 'all', sort: 'index' };
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      document.getElementById('statusFilter').value = 'all';
      document.getElementById('preferenceFilter').value = 'all';
      document.getElementById('featureFilter').value = 'all';
      document.getElementById('languageFilter').value = 'all';
      document.getElementById('sortSelect').value = 'index';
      renderLibraryView();
    });

    document.getElementById('densityToggle')?.addEventListener('click', (e) => {
      state.density = state.density === 'grid' ? 'list' : 'grid';
      e.target.textContent = state.density === 'list' ? '卡片视图' : '列表视图';
      document.getElementById('libraryGrid')?.classList.toggle('is-list', state.density === 'list');
    });

    document.getElementById('libraryLoadMoreBtn')?.addEventListener('click', () => {
      state.libraryLimit += PAGE_CHUNK;
      renderLibraryView();
    });

    // Global delegated clicks on tracks, play buttons, quick likes, add discovery
    document.addEventListener('click', (e) => {
      const studio = e.target.closest('[data-studio-guitar]');
      if (studio) {
        openGuitarStudio(getAllPlayableMap().get(studio.dataset.studioGuitar));
        return;
      }
      const pick = e.target.closest('[data-compare]');
      if (pick) {
        const group = pick.closest('.compare-group');
        const active = [...group.querySelectorAll('[data-compare][aria-pressed=true]')];
        const chosen = active.includes(pick) ? active.filter(btn => btn !== pick) : [...active, pick].slice(-2);
        for (const btn of group.querySelectorAll('[data-compare]')) {
          btn.setAttribute('aria-pressed', String(chosen.includes(btn)));
          btn.textContent = ['A','B'][chosen.indexOf(btn)] || '＋';
        }
        if (compareQueue && chosen.some(btn => btn.dataset.compare === state.player.trackId)) {
          state.player.queue = chosen.length === 2 ? chosen.map(btn => btn.dataset.compare) :
            [...group.querySelectorAll('[data-play-track]')].map(btn => btn.dataset.playTrack);
        }
        return;
      }
      const playBtn = e.target.closest('[data-play-track]');
      if (playBtn) {
        const id = playBtn.getAttribute('data-play-track');
        const ctx = playBtn.getAttribute('data-queue-ctx');
        const queueMap = {
          library: window.__MUSIC_LIB_QUEUE,
          'rec-lib': window.__MUSIC_REC_LIB_QUEUE,
          'rec-disc': window.__MUSIC_REC_DISC_QUEUE,
          triage: window.__MUSIC_TRIAGE_QUEUE,
          craft: window.__MUSIC_CRAFT_QUEUE,
        };
        const track = getAllPlayableMap().get(id);
        const group = playBtn.closest('.compare-group');
        if (group && track) {
          const map = getAllPlayableMap();
          const versions = [...group.querySelectorAll('[data-play-track]')].map(b => map.get(b.dataset.playTrack)).filter(Boolean);
          const chosen = [...group.querySelectorAll('[data-compare][aria-pressed=true]')].map(btn => map.get(btn.dataset.compare)).filter(Boolean);
          playTrack(track, chosen.length === 2 && chosen.some(v => v.id === id) ? chosen : versions, true);
          return;
        }
        if (track) playTrack(track, queueMap[ctx] || window.__MUSIC_LIB_QUEUE || getMergedLibrary());
        return;
      }

      const detailNoteBtn = e.target.closest('[data-open-detail-note]');
      if (detailNoteBtn) {
        openTrackModal(detailNoteBtn.getAttribute('data-open-detail-note'), { focusNote: true });
        return;
      }

      const detailBtn = e.target.closest('[data-open-detail]');
      if (detailBtn) {
        openTrackModal(detailBtn.getAttribute('data-open-detail'));
        return;
      }

      const likeBtn = e.target.closest('[data-quick-like]');
      if (likeBtn) {
        const id = likeBtn.getAttribute('data-quick-like');
        const track = getMergedLibrary().find((t) => t.id === id);
        if (track) {
          const nextPref = track.record.preference === '喜欢' ? '' : '喜欢';
          // Independent preference toggle: NEVER auto-mutate listening status
          enqueueTrackPatch(track, { preference: nextPref });
        }
        return;
      }

      const addDiscBtn = e.target.closest('[data-add-discovery]');
      if (addDiscBtn) {
        const id = addDiscBtn.getAttribute('data-add-discovery');
        const disc = getMergedDiscovery().find((d) => d.id === id);
        // Never copy discovery recommendation blurb into user personal reason/review
        if (disc) addTrackToNotion(disc, { status: '待听' });
        return;
      }

      const presetBtn = e.target.closest('[data-preset-id]');
      if (presetBtn) {
        state.activePresetId = presetBtn.getAttribute('data-preset-id');
        renderRecommendView();
        return;
      }

      const craftBtn = e.target.closest('[data-craft]');
      if (craftBtn) {
        state.craftTab = craftBtn.getAttribute('data-craft');
        renderCraftView();
        return;
      }
    });

    // Recommend controls
    document.getElementById('shuffleRecBtn')?.addEventListener('click', () => {
      state.recSeed += 1;
      renderRecommendView();
    });
    document.getElementById('copyAiPromptBtn')?.addEventListener('click', copyAiRecommendPrompt);

    // Triage controls
    document.getElementById('triagePartitionFilter')?.addEventListener('change', (e) => {
      state.triage.partition = e.target.value;
      state.triage.currentId = null;
      renderTriageView();
    });
    document.getElementById('triageAutoPlay')?.addEventListener('change', (e) => {
      state.triage.autoPlay = e.target.checked;
    });

    // Notes controls
    document.getElementById('notesSearch')?.addEventListener('input', (e) => {
      state.notesSearch = e.target.value;
      renderNotesView();
    });
    document.getElementById('notesFilter')?.addEventListener('change', (e) => {
      state.notesFilter = e.target.value;
      renderNotesView();
    });

    // Mini Player controls
    document.getElementById('playerPlayBtn')?.addEventListener('click', () => {
      const map = getAllPlayableMap();
      const active = state.player.trackId ? map.get(state.player.trackId) : getMergedLibrary().find((t) => safeUrl(t.previewUrl));
      if (active) playTrack(active, state.player.queue.length ? null : getMergedLibrary());
    });
    document.getElementById('playerPrevBtn')?.addEventListener('click', () => stepQueue(-1));
    document.getElementById('playerNextBtn')?.addEventListener('click', () => stepQueue(1));
    document.getElementById('playerScrubber')?.addEventListener('click', (e) => {
      if (!audioEl.src || !state.player.duration) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      audioEl.currentTime = ratio * state.player.duration;
    });
    document.getElementById('playerTitleBtn')?.addEventListener('click', () => {
      if (state.player.trackId) openTrackModal(state.player.trackId);
    });
    document.getElementById('playerDetailBtn')?.addEventListener('click', () => {
      if (state.player.trackId) openTrackModal(state.player.trackId, { focusNote: true });
      else showToast('先点击任意曲目上的试听或标题');
    });
    document.getElementById('playerLikeBtn')?.addEventListener('click', () => {
      if (!state.player.trackId) return showToast('先选择一首歌曲试听');
      const track = getMergedLibrary().find((t) => t.id === state.player.trackId);
      if (!track) {
        const disc = getMergedDiscovery().find((d) => d.id === state.player.trackId);
        if (disc) addTrackToNotion(disc, { status: '待听', preference: '喜欢' });
        return;
      }
      const nextPref = track.record.preference === '喜欢' ? '' : '喜欢';
      enqueueTrackPatch(track, { preference: nextPref });
    });

    // Modals
    const closeAllModals = () => {
      if (state.modalSaving) return;
      document.getElementById('trackModal').hidden = true;
      document.getElementById('addTrackModal').hidden = true;
      document.getElementById('backupModal').hidden = true;
      const recModal = document.getElementById('recoveryModal');
      if (recModal) recModal.hidden = true;
    };
    document.getElementById('closeTrackModal')?.addEventListener('click', closeAllModals);
    document.getElementById('closeAddTrackModal')?.addEventListener('click', closeAllModals);
    document.getElementById('cancelAddTrackBtn')?.addEventListener('click', closeAllModals);
    document.getElementById('closeBackupModal')?.addEventListener('click', closeAllModals);
    document.getElementById('closeRecoveryModal')?.addEventListener('click', closeAllModals);
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeAllModals();
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });

    document.getElementById('openAddTrackBtn')?.addEventListener('click', () => {
      document.getElementById('addTrackModal').hidden = false;
    });
    document.getElementById('addTrackForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const ok = addTrackToNotion(
        {
          title: String(fd.get('title') || '').trim(),
          artist: String(fd.get('artist') || '').trim(),
          partition: String(fd.get('partition') || '华语流行与民谣'),
          language: String(fd.get('language') || '国语'),
          version: String(fd.get('version') || '录音室版'),
          playlistStatus: '手动补充',
          album: String(fd.get('album') || '').trim(),
          appleUrl: safeUrl(fd.get('appleUrl')),
        },
        {
          status: String(fd.get('status') || '待听'),
          reason: String(fd.get('reason') || '').trim(),
        }
      );
      if (ok) {
        e.target.reset();
        document.getElementById('addTrackModal').hidden = true;
      }
    });

    document.getElementById('openBackupBtn')?.addEventListener('click', () => {
      document.getElementById('backupModal').hidden = false;
    });
    document.getElementById('exportJsonBtn')?.addEventListener('click', handleExportJson);
    document.getElementById('exportMdBtn')?.addEventListener('click', handleExportMarkdown);
    document.getElementById('importJsonInput')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (parsed.records && typeof parsed.records === 'object') {
          state.live.cloudRecords = { ...state.live.cloudRecords, ...parsed.records };
        }
        if (Array.isArray(parsed.extraTracks)) {
          state.live.cloudExtraTracks = parsed.extraTracks;
        }
        rebuildEffectiveLiveState();
        saveCache();
        renderAll();
        document.getElementById('backupModal').hidden = true;
        showToast('已从 JSON 备份恢复本地预览数据');
      } catch {
        showToast('JSON 备份格式无效');
      }
      e.target.value = '';
    });

    window.addEventListener('online', () => {
      renderSyncAlerts();
      updateSyncStatusPill();
    });
    window.addEventListener('offline', () => {
      renderSyncAlerts();
      updateSyncStatusPill();
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash && hash !== state.view) setView(hash, false);
    });
  }

  // ==================== Boot ====================
  // Quarantine legacy malformed queue / unconfirmed v1 cache BEFORE GaryNotionSync.register() runs
  quarantineLegacyStorageOnBoot();
  initTheme();
  bindEvents();

  window.GaryJournal?.mount('music', () =>
    getMergedLibrary().map((t) => ({
      id: t.id,
      title: t.title,
      pageId: t.notionId || t.record.pageId,
      done: isTrackTriaged(t),
      rec: state.live.records[t.id] || state.live.records[t.notionId] || t.record,
    }))
  );

  const initialHash = window.location.hash.replace(/^#/, '');
  setView(initialHash || 'library', false);
  rebuildEffectiveLiveState();
  renderAll();
  updateSyncStatusPill();
  renderSyncAlerts();

  window.GaryNav?.connect(openTrackModal);
  window.GaryNotionSync?.register('music', {
    beforeWrite(op) {
      if (!state.live.signedIn) throw Error('请先刷新曲库，核对歌曲版本后重试');
      const aid = String(op.appleId || op.item?.appleId || '');
      const actual = state.live.appleByPage?.get(op.pageId);
      if (state.live.versionMismatches?.has(op.id) || (actual && aid && actual !== aid)) {
        throw Error('Apple ID 与页面不一致，已保留本机修改');
      }
      if (state.live.strictTrackIds || !aid || state.live.cloudRecords['aid:' + aid] || op.pageId) return;
      const title = normalizeSongTitle(op.title || op.item?.title);
      const artist = normalizeArtistKey(op.artist || op.item?.artist);
      const sameName = [...DATA.tracks, ...state.live.cloudExtraTracks].some(t =>
        String(t.appleId) !== aid && normalizeSongTitle(t.title) === title && normalizeArtistKey(t.artist) === artist);
      if (sameName) throw Error('存在同名版本，等待同步服务支持精确匹配后重试');
    },
    onScopeChange() {
      quarantineLegacyStorageOnBoot();
      rebuildEffectiveLiveState();
      renderAll();
    },
    onLiveState: (payload) => {
      applyNotionPayload(payload);
      useStudioSearch();
    },
    onAuthChange: () => {
      if (studioQuery && !window.GaryNotionSync?.journalReady?.()) {
        if (state.filters.search === studioQuery) document.getElementById('searchClear')?.click();
        studioQuery = '';
      }
      updateSyncStatusPill();
      renderSyncAlerts();
      renderAll();
    },
    onQueueChange: () => {
      rebuildEffectiveLiveState();
      updateSyncStatusPill();
      renderSyncAlerts();
      renderAll();
    },
    onSynced: ({ op, result }) => {
      if (op?.id) {
        delete state.syncMeta.failedById[op.id];
      }
      if (op?.id) {
        const baseCloud = state.live.cloudRecords[op.id] || defaultRecord(getAllPlayableMap().get(op.id));
        if (op.mode === 'create' && op.item) {
          const createdTrack = {
            ...op.item,
            id: op.id,
            notionId: result?.pageId || op.pageId || '',
          };
          const createdRec = {
            ...baseCloud,
            status: op.item.status || '待听',
            preference: op.item.preference || '',
            rating: normalizeRatingValue(op.item.rating ?? null),
            reason: op.item.reason || '',
            review: op.item.review || '',
            recommendCue: op.item.recommendCue || '',
            tags: Array.isArray(op.item.tags) ? [...op.item.tags] : [],
            guitarScore: op.item.guitarScore || '',
            playlistStatus: op.item.playlistStatus || '推荐池收录',
            pageId: result?.pageId || op.pageId || '',
            updated: result?.updated || new Date().toISOString(),
            updatedAt: result?.updated || new Date().toISOString(),
          };
          createdTrack.initialRecord = createdRec;
          state.live.cloudExtraTracks = [
            createdTrack,
            ...(state.live.cloudExtraTracks || []).filter((x) => x.id !== op.id),
          ];
          state.live.cloudRecords[op.id] = createdRec;
          if (createdRec.pageId) state.live.cloudRecords[createdRec.pageId] = createdRec;
          if (op.item.appleId) state.live.cloudRecords[`aid:${op.item.appleId}`] = createdRec;
        } else if (op.mode === 'patch' && op.patch) {
          const nextRec = {
            ...baseCloud,
            ...op.patch,
            pageId: result?.pageId || baseCloud.pageId || op.pageId || '',
            updated: result?.updated || new Date().toISOString(),
            updatedAt: result?.updated || new Date().toISOString(),
          };
          state.live.cloudRecords[op.id] = nextRec;
          if (nextRec.pageId) state.live.cloudRecords[nextRec.pageId] = nextRec;
          const track = getAllPlayableMap().get(op.id);
          if (track?.appleId) state.live.cloudRecords[`aid:${track.appleId}`] = nextRec;
        }
        rebuildEffectiveLiveState();
        saveCache();
      }
      updateSyncStatusPill();
      renderSyncAlerts();
      renderAll();
      if (op?.mode === 'create') {
        showToast(
          result?.deduplicated
            ? `《${op.title || '曲目'}》已在 Notion 中（未重复创建）`
            : `《${op.title || '曲目'}》已保存到 Notion 曲库`
        );
      } else {
        showToast(`《${op?.title || '曲目'}》已保存到 Notion`);
      }
    },
    onSyncError: ({ op, skipped, message }) => {
      if (op?.id) {
        state.syncMeta.failedById[op.id] = {
          id: op.id,
          title: op.title || op.id,
          skipped: Boolean(skipped),
          message: message || '写入 Notion 失败，草稿已保留',
          op,
        };
      }
      state.syncMeta.lastError = message || '写入 Notion 失败';
      updateSyncStatusPill();
      renderSyncAlerts();
      renderAll();
      showToast(
        skipped
          ? `《${op?.title || '曲目'}》未写入 Notion（服务端跳过），请检查后重试`
          : `《${op?.title || '曲目'}》同步失败，已保留本地草稿，可随时重试`
      );
    },
  });
})();
