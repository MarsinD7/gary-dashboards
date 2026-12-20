(() => {
  'use strict';

  const DATA = window.MUSIC_DATA;
  if (!DATA || !Array.isArray(DATA.tracks)) return;

  const THEME_KEY = 'gary_music_theme_v1';
  const CACHE_KEY = 'gary_music_cache_v1';
  const PAGE_CHUNK = 60;

  const STATUS_OPTIONS = ['未表态', '常听循环', '在听', '待听', '暂别'];
  const PREF_OPTIONS = ['喜欢', '一般', '不喜欢'];

  const state = {
    view: 'library',
    craftTab: 'guitar',
    activePresetId: DATA.tastePresets?.[0]?.id || 'mayday-live',
    recSeed: 0,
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
    live: {
      signedIn: false,
      syncedAt: null,
      records: {},
      extraTracks: [],
      hiddenIds: new Set(),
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

  function normalizeSongTitle(title) {
    let s = String(title || '').toLowerCase();
    s = s.replace(/\([^)]*(live|版本|新版|重录|reimagined|taylor|single|remaster|acoustic|demo|电影|电视|插曲|主题曲|片头|片尾|加长|remix|feat\.[^)]*)[^)]*\)/gi, '');
    s = s.replace(/\[[^\]]*(live|life live)[^\]]*\]/gi, '');
    s = s.replace(/#maydayblue20th/gi, '');
    s = s.replace(/（[^）]*）/g, '');
    s = s.replace(/[-–—]\s*(live|single|新版|重录版).*$/i, '');
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function hexToAmbientRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return '224, 122, 60';
    let r = parseInt(clean.slice(0, 2), 16);
    let g = parseInt(clean.slice(2, 4), 16);
    let b = parseInt(clean.slice(4, 6), 16);
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (luma < 36 || luma > 228) return '224, 122, 60';
    // Gently saturate dark/mid colors so ambient glow feels rich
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
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 3200);
  }

  // ==================== Data & Live Merge ====================
  function defaultRecord(track) {
    return {
      status: '未表态',
      preference: '',
      rating: null,
      reason: '',
      review: '',
      tags: Array.isArray(track?.tags) ? [...track.tags] : [],
      pageId: track?.notionId || '',
      updatedAt: '',
    };
  }

  function findLiveRecord(track) {
    if (!track) return null;
    const recs = state.live.records || {};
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
          status: live.status || base.status,
          preference: live.preference || base.preference,
          rating: live.rating != null ? Number(live.rating) : null,
          reason: live.reason || '',
          review: live.review || '',
          tags: Array.isArray(live.tags) && live.tags.length ? [...live.tags] : base.tags,
          pageId: live.pageId || raw.notionId || '',
          updatedAt: live.updatedAt || '',
        }
      : base;

    return {
      ...raw,
      notionId: rec.pageId || raw.notionId || '',
      playlistStatus: live?.playlistStatus || raw.playlistStatus || (isExtra ? '手动补充' : 'All in 在列'),
      tags: rec.tags.length ? rec.tags : raw.tags || [],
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
    const libKeys = new Set(lib.map((t) => `${normalizeSongTitle(t.title)}::${String(t.artist || '').toLowerCase()}`));

    return (DATA.discoveryPool || []).map((d) => {
      const inLib =
        (d.appleId && libAppleIds.has(String(d.appleId))) ||
        libKeys.has(`${normalizeSongTitle(d.title)}::${String(d.artist || '').toLowerCase()}`);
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
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          records: state.live.records,
          extraTracks: state.live.extraTracks,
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
      state.live.records = { ...payload.records };
    }
    if (Array.isArray(payload.extraTracks)) {
      state.live.extraTracks = payload.extraTracks.slice();
    }
    if (Array.isArray(payload.removedIds)) {
      state.live.hiddenIds = new Set(payload.removedIds);
    }
    state.live.syncedAt = payload.syncedAt || new Date().toISOString();
    state.live.signedIn = true;
    saveCache();
    updateSyncStatusPill();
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

  function updateTrackMutation(track, nextPatch, changedKey) {
    if (!canMutateNotion()) return false;
    const prev = { ...track.record };
    const mergedRec = {
      status: nextPatch.status !== undefined ? nextPatch.status : prev.status,
      preference: nextPatch.preference !== undefined ? nextPatch.preference : prev.preference,
      rating: nextPatch.rating !== undefined ? nextPatch.rating : prev.rating,
      reason: nextPatch.reason !== undefined ? nextPatch.reason : prev.reason,
      review: nextPatch.review !== undefined ? nextPatch.review : prev.review,
      tags: nextPatch.tags !== undefined ? nextPatch.tags : prev.tags,
      pageId: track.notionId || prev.pageId || '',
      updatedAt: new Date().toISOString(),
    };

    const key = track.id;
    state.live.records[key] = mergedRec;
    if (track.notionId) state.live.records[track.notionId] = mergedRec;
    if (track.appleId) state.live.records[`aid:${track.appleId}`] = mergedRec;
    saveCache();

    window.GaryNotionSync?.push('music', {
      id: track.id,
      appleId: track.appleId,
      pageId: mergedRec.pageId,
      title: track.title,
      artist: track.artist,
      status: mergedRec.status,
      preference: mergedRec.preference,
      rating: mergedRec.rating,
      reason: mergedRec.reason,
      review: mergedRec.review,
      tags: mergedRec.tags,
      guitarScore: track.guitarScore || '',
      rawStatus: prev.status,
      rawPreference: prev.preference,
      changedKey: changedKey || '',
    });

    renderAll();
    return true;
  }

  function addTrackToNotion(trackInput, initialPatch = {}) {
    if (!canMutateNotion()) return false;
    const id = trackInput.id || `custom-${Date.now()}`;
    const newItem = {
      id,
      appleId: String(trackInput.appleId || id),
      title: String(trackInput.title || '').trim(),
      artist: String(trackInput.artist || '').trim(),
      album: String(trackInput.album || '').trim(),
      partition: trackInput.partition || '华语流行与民谣',
      language: trackInput.language || '国语',
      version: trackInput.version || '录音室版',
      playlistStatus: trackInput.playlistStatus || '推荐池收录',
      year: trackInput.year || null,
      genre: trackInput.genre || '',
      durationSec: trackInput.durationSec || 0,
      tags: Array.isArray(trackInput.tags) ? trackInput.tags : [],
      guitarScore: trackInput.guitarScore || '',
      previewUrl: trackInput.previewUrl || '',
      appleUrl: trackInput.appleUrl || '',
      artwork: trackInput.artwork || '',
      bgColor: trackInput.bgColor || '#241d18',
    };

    const rec = {
      status: initialPatch.status || '待听',
      preference: initialPatch.preference || '',
      rating: initialPatch.rating != null ? initialPatch.rating : null,
      reason: initialPatch.reason || '',
      review: initialPatch.review || '',
      tags: newItem.tags,
      pageId: '',
      updatedAt: new Date().toISOString(),
    };

    state.live.extraTracks = [newItem, ...(state.live.extraTracks || []).filter((x) => x.id !== newItem.id)];
    state.live.records[newItem.id] = rec;
    if (newItem.appleId) state.live.records[`aid:${newItem.appleId}`] = rec;
    saveCache();

    window.GaryNotionSync?.create('music', {
      ...newItem,
      status: rec.status,
      preference: rec.preference,
      rating: rec.rating,
      reason: rec.reason,
      review: rec.review,
    });

    showToast(`已将《${newItem.title}》加入 Notion 曲库`);
    renderAll();
    return true;
  }

  // ==================== Sync Status UI ====================
  function updateSyncStatusPill() {
    const pill = document.getElementById('syncStatusPill');
    const text = document.getElementById('syncStatusText');
    const heroTag = document.getElementById('heroSyncTag');
    const signedIn = window.GaryNotionSync?.isSignedIn?.();
    const ready = window.GaryNotionSync?.journalReady?.();

    pill?.classList.remove('is-live', 'is-syncing');
    if (ready) {
      pill?.classList.add('is-live');
      const shortDate = state.live.syncedAt
        ? new Date(state.live.syncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
        : '实时';
      if (text) text.textContent = `Notion 已连接 · ${shortDate}`;
      if (heroTag) heroTag.textContent = '双向同步已就绪';
    } else if (signedIn) {
      pill?.classList.add('is-syncing');
      if (text) text.textContent = '正在同步 Notion…';
      if (heroTag) heroTag.textContent = '正在拉取个人记录';
    } else {
      if (text) text.textContent = '公开曲库 · 只读浏览';
      if (heroTag) heroTag.textContent = '登录后可实时表态写回 Notion';
    }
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

    document.body.classList.toggle('is-playing', Boolean(state.player.playing));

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

  function playTrack(track, queue = null) {
    if (!track) return;
    if (Array.isArray(queue) && queue.length) {
      state.player.queue = queue.map((q) => q.id);
    }
    const preview = safeUrl(track.previewUrl);
    if (!preview) {
      showToast(`《${track.title}》暂无 30s 试听片段，请点右侧 Apple Music ↗ 播放`);
      return;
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

    state.player.trackId = track.id;
    state.player.currentTime = 0;
    state.player.duration = 30;
    audioEl.src = preview;
    audioEl.currentTime = 0;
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
    const nextIdx = curIdx === -1 ? 0 : (curIdx + delta + q.length) % q.length;
    const target = map.get(q[nextIdx]);
    if (target) playTrack(target, null);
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

  // ==================== Card Rendering ====================
  function renderTrackCard(track, options = {}) {
    const { showWhy = false, showAddBtn = false, listQueueIds = null } = options;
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

    const footRight = showAddBtn
      ? track.inLibrary
        ? `<span class="badge badge-guitar">✓ 已收录到曲库</span>`
        : `<button class="btn-copper btn-xs" type="button" data-add-discovery="${esc(track.id)}">+ 收录曲库</button>`
      : `
        <button class="like-pill ${likedClass}" type="button" data-quick-like="${esc(track.id)}">${likeText}</button>
        <button class="status-chip" type="button" data-open-detail="${esc(track.id)}">${esc(rec.status)}</button>
        ${rec.rating != null ? `<span class="rating-chip">${Number(rec.rating).toFixed(1)}</span>` : ''}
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
    const activeLib = lib.filter((t) => t.playlistStatus !== '已移出歌单');
    const triaged = lib.filter((t) => t.record.status !== '未表态' || t.record.preference || t.record.rating != null);
    const liked = lib.filter((t) => t.record.preference === '喜欢');
    const notesCount = lib.filter((t) => t.record.reason || t.record.review).length;
    const guitarAll = lib.filter((t) => t.guitarScore).length + disc.filter((d) => d.guitarScore).length;
    const pendingTriage = activeLib.filter((t) => t.record.status === '未表态').length;

    document.getElementById('statPlaylistCount').textContent = String(activeLib.length);
    document.getElementById('statTriagedCount').textContent = String(triaged.length);
    document.getElementById('statLikedCount').textContent = String(liked.length);
    document.getElementById('statGuitarCount').textContent = String(guitarAll);
    document.getElementById('statDiscoveryCount').textContent = String(disc.length);

    document.getElementById('navLibraryCount').textContent = String(lib.length);
    document.getElementById('navDiscoveryCount').textContent = String(disc.length);
    document.getElementById('navTriageCount').textContent = String(pendingTriage);
    document.getElementById('navNotesCount').textContent = String(notesCount);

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
      if (f.status !== 'all' && t.record.status !== f.status) return false;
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

    const hasActiveFilter =
      state.filters.search ||
      state.filters.partition !== 'all' ||
      state.filters.status !== 'all' ||
      state.filters.preference !== 'all' ||
      state.filters.feature !== 'all' ||
      state.filters.language !== 'all';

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

  // ==================== Dual-Pool Recommender ====================
  function scoreTrackForPreset(track, preset, likedProfile) {
    let score = 0;
    const normTitle = normalizeSongTitle(track.title);
    if (preset) {
      if (preset.partitions?.includes(track.partition)) score += 32;
      if (preset.artists?.some((a) => String(track.artist).includes(a))) score += 40;
      if (preset.hasGuitarScore && track.guitarScore) score += 44;
      for (const tag of preset.tags || []) {
        if ((track.tags || []).includes(tag)) score += 18;
      }
    }
    if (likedProfile) {
      if (likedProfile.artists.has(track.artist)) score += 26;
      const pWeight = likedProfile.partitions.get(track.partition) || 0;
      score += Math.min(24, pWeight * 6);
      for (const t of track.tags || []) {
        score += Math.min(14, (likedProfile.tags.get(t) || 0) * 4);
      }
      if (likedProfile.dislikedTitles.has(normTitle)) score -= 60;
    }
    if (track.guitarScore) score += 6;
    if (track.previewUrl) score += 4;
    // Slight deterministic jitter from recSeed for "换一批思路"
    const hash = Array.from(String(track.appleId || track.id)).reduce((acc, c) => acc + c.charCodeAt(0), 0);
    score += ((hash + state.recSeed * 17) % 11);
    return score;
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

    const libCandidates = lib
      .filter((t) => t.record.status === '未表态' && t.record.preference !== '不喜欢' && t.playlistStatus !== '已移出歌单')
      .map((t) => ({ track: t, score: scoreTrackForPreset(t, activePreset, profile) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map((x) => x.track);

    const discCandidates = disc
      .filter((d) => !d.inLibrary)
      .map((d) => ({ track: d, score: scoreTrackForPreset(d, activePreset, profile) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 15)
      .map((x) => x.track);

    document.getElementById('recLibraryMeta').textContent = `从 ${lib.filter((t) => t.record.status === '未表态').length} 首未表态中精选 Top ${libCandidates.length}`;
    document.getElementById('recDiscoveryMeta').textContent = `当前池内剩余 ${disc.filter((d) => !d.inLibrary).length} 首未入库候选，展示最契合的 ${discCandidates.length} 首`;

    document.getElementById('recLibraryGrid').innerHTML = libCandidates
      .map((t) => renderTrackCard(t, { listQueueIds: 'rec-lib' }))
      .join('');
    document.getElementById('recDiscoveryGrid').innerHTML = discCandidates
      .map((d) => renderTrackCard(d, { showWhy: true, showAddBtn: true, listQueueIds: 'rec-disc' }))
      .join('');

    window.__MUSIC_REC_LIB_QUEUE = libCandidates;
    window.__MUSIC_REC_DISC_QUEUE = discCandidates;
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
  function renderTriageView() {
    const lib = getMergedLibrary().filter((t) => t.playlistStatus !== '已移出歌单');
    const triagedCount = lib.filter((t) => t.record.status !== '未表态').length;
    const pct = lib.length ? Math.round((triagedCount / lib.length) * 100) : 0;

    document.getElementById('triageProgressText').textContent = `已表态 ${triagedCount} / ${lib.length} 首 (${pct}%)`;
    document.getElementById('triageProgressBar').style.width = `${pct}%`;

    const queue = lib.filter((t) => {
      if (t.record.status !== '未表态') return false;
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
    const draftPref = current.record.preference || '';
    const draftStatus = current.record.status === '未表态' ? '在听' : current.record.status;
    const draftRating = current.record.rating;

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

          <div class="muted" style="font-size:12px">归入听歌状态：</div>
          <div class="chip-group" id="triageStatusGroup">
            ${['常听循环', '在听', '待听', '暂别'].map((st) => `<button class="choice-chip ${draftStatus === st ? 'is-active' : ''}" type="button" data-triage-status="${st}">${st}</button>`).join('')}
          </div>

          <div class="muted" style="font-size:12px">十分制评分（可选）：</div>
          <div class="chip-group" id="triageScoreGroup">
            ${[7.0, 7.5, 8.0, 8.5, 9.0, 9.5].map((sc) => `<button class="choice-chip ${draftRating === sc ? 'is-active' : ''}" type="button" data-triage-score="${sc}">${sc.toFixed(1)}</button>`).join('')}
          </div>

          <input class="triage-reason-input" id="triageReasonInput" type="text" placeholder="留一句喜好理由或编曲记忆点（可选）..." value="${esc(current.record.reason || '')}">

          <div class="triage-submit-row">
            <button class="btn-ghost" type="button" id="triageSkipBtn">先跳过，下一首 →</button>
            <button class="btn-copper" type="button" id="triageSaveNextBtn">保存表态并下一首 ✓</button>
          </div>
        </div>
      </div>
    `;

    let chosenPref = draftPref;
    let chosenStatus = draftStatus;
    let chosenRating = draftRating;

    stage.querySelectorAll('[data-triage-pref]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chosenPref = btn.getAttribute('data-triage-pref');
        stage.querySelectorAll('[data-triage-pref]').forEach((b) => b.classList.toggle('is-active', b === btn));
        if (chosenPref === '喜欢' && chosenStatus === '待听') {
          chosenStatus = '常听循环';
          stage.querySelectorAll('[data-triage-status]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-triage-status') === chosenStatus));
        } else if (chosenPref === '不喜欢') {
          chosenStatus = '暂别';
          stage.querySelectorAll('[data-triage-status]').forEach((b) => b.classList.toggle('is-active', b.getAttribute('data-triage-status') === chosenStatus));
        }
      });
    });

    stage.querySelectorAll('[data-triage-status]').forEach((btn) => {
      btn.addEventListener('click', () => {
        chosenStatus = btn.getAttribute('data-triage-status');
        stage.querySelectorAll('[data-triage-status]').forEach((b) => b.classList.toggle('is-active', b === btn));
      });
    });

    stage.querySelectorAll('[data-triage-score]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-triage-score'));
        chosenRating = chosenRating === val ? null : val;
        stage.querySelectorAll('[data-triage-score]').forEach((b) => b.classList.toggle('is-active', Number(b.getAttribute('data-triage-score')) === chosenRating));
      });
    });

    document.getElementById('triageSkipBtn')?.addEventListener('click', () => {
      state.triage.skippedIds.add(current.id);
      const nextTrack = queue[1] || null;
      state.triage.currentId = nextTrack?.id || null;
      renderTriageView();
      if (state.triage.autoPlay && nextTrack) playTrack(nextTrack, queue);
    });

    document.getElementById('triageSaveNextBtn')?.addEventListener('click', () => {
      const reason = (document.getElementById('triageReasonInput')?.value || '').trim();
      const ok = updateTrackMutation(
        current,
        {
          status: chosenStatus || '在听',
          preference: chosenPref || '',
          rating: chosenRating,
          reason,
        },
        'triage'
      );
      if (!ok) return;
      const nextTrack = queue[1] || null;
      state.triage.currentId = nextTrack?.id || null;
      showToast(`已表态《${current.title}》`);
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
            <h3>All in 歌单内已关联吉他谱（${libG.length} 首）</h3>
            <span class="muted">已对齐 Notion 弹唱谱 / 指弹谱目录</span>
          </div>
          <div class="track-grid">${libG.map((t) => renderTrackCard(t, { listQueueIds: 'craft' })).join('')}</div>
        </div>
        <div class="dual-pool-block">
          <div class="section-head">
            <h3>歌单外发现池 · 有吉他谱可练（${discG.length} 首）</h3>
            <span class="muted">点「+ 收录曲库」即可同步入 Notion 曲库</span>
          </div>
          <div class="track-grid">${discG.map((d) => renderTrackCard(d, { showWhy: true, showAddBtn: true, listQueueIds: 'craft' })).join('')}</div>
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
        <span class="muted">对比录音室原版、不同巡演 Live 版或 Reimagined 重录版的编曲与声场差异</span>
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
  function renderNotesView() {
    const lib = getMergedLibrary();
    const touched = lib.filter(
      (t) =>
        t.record.status !== '未表态' ||
        t.record.preference ||
        t.record.rating != null ||
        t.record.reason ||
        t.record.review
    );
    const rated = lib.filter((t) => t.record.rating != null);
    const avgScore = rated.length
      ? (rated.reduce((sum, t) => sum + Number(t.record.rating), 0) / rated.length).toFixed(2)
      : '—';

    document.getElementById('notesStats').innerHTML = `
      <div class="stat-cell"><span class="stat-num">${lib.filter((t) => t.record.status === '常听循环').length}</span><span class="stat-label">常听循环</span></div>
      <div class="stat-cell"><span class="stat-num">${lib.filter((t) => t.record.preference === '喜欢').length}</span><span class="stat-label">标记喜欢</span></div>
      <div class="stat-cell"><span class="stat-num">${rated.length}</span><span class="stat-label">已打分曲目</span></div>
      <div class="stat-cell"><span class="stat-num">${avgScore}</span><span class="stat-label">个人均分</span></div>
      <div class="stat-cell"><span class="stat-num">${lib.filter((t) => t.record.reason || t.record.review).length}</span><span class="stat-label">文字听感/理由</span></div>
    `;

    const q = state.notesSearch.trim().toLowerCase();
    const list = touched.filter((t) => {
      if (state.notesFilter === 'has-notes' && !t.record.reason && !t.record.review) return false;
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
          <div style="display:flex;gap:5px;align-items:center">
            ${t.record.preference === '喜欢' ? `<span class="badge badge-like">❤ 喜欢</span>` : ''}
            <span class="badge">${esc(t.record.status)}</span>
            ${t.record.rating != null ? `<span class="rating-chip">${Number(t.record.rating).toFixed(1)}</span>` : ''}
          </div>
        </div>
        ${t.record.reason ? `<div class="note-body"><strong>理由：</strong>${esc(t.record.reason)}</div>` : ''}
        ${t.record.review ? `<div class="note-body">${esc(t.record.review)}</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center">
          <button class="btn-ghost btn-xs" type="button" data-play-track="${esc(t.id)}">▶ 试听 30s</button>
          <button class="btn-link" type="button" data-open-detail="${esc(t.id)}">编辑 / 写听感 →</button>
        </div>
      </article>
    `
      )
      .join('');
  }

  // ==================== Detail Modal ====================
  function openTrackModal(trackId) {
    const track = getAllPlayableMap().get(trackId);
    if (!track) return;
    state.modalTrackId = track.id;
    applyAmbientFromTrack(track);

    const rec = track.record || defaultRecord(track);
    const isDiscoveryOnly = Boolean(track.why && !track.inLibrary && !getMergedLibrary().some((l) => l.id === track.id));
    const modal = document.getElementById('trackModal');
    const body = document.getElementById('trackModalBody');
    const art = safeUrl(track.artwork);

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

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
        <button class="btn-copper btn-sm" type="button" data-play-track="${esc(track.id)}">▶ 试听 30s 片段</button>
        ${safeUrl(track.appleUrl) ? `<a class="btn-ghost btn-sm" style="text-decoration:none" href="${esc(safeUrl(track.appleUrl))}" target="_blank" rel="noopener noreferrer">在 Apple Music 打开 ↗</a>` : ''}
        ${isDiscoveryOnly ? `<button class="btn-copper btn-sm" type="button" id="modalAddDiscoveryBtn">+ 收录到 Notion 曲库</button>` : ''}
      </div>

      ${track.why ? `<p class="track-why" style="margin-bottom:14px">${esc(track.why)}</p>` : ''}

      <div class="tag-row" style="margin-bottom:16px">
        ${track.guitarScore ? `<span class="badge badge-guitar">🎸 吉他谱联动：${esc(track.guitarScore)}</span>` : ''}
        ${(track.tags || []).map((t) => `<span class="badge">${esc(t)}</span>`).join('')}
      </div>

      ${
        isDiscoveryOnly
          ? `<p class="muted" style="font-size:13px">该曲目目前在「歌单外发现池」，点击上方「+ 收录到 Notion 曲库」后即可记录个人评分与听感。</p>`
          : `
        <form id="modalEditForm" class="modal-form">
          <div class="form-row">
            <label>
              <span>听歌状态</span>
              <select name="status">
                ${STATUS_OPTIONS.map((s) => `<option value="${s}" ${rec.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </label>
            <label>
              <span>快捷喜好</span>
              <select name="preference">
                <option value="">未选择</option>
                ${PREF_OPTIONS.map((p) => `<option value="${p}" ${rec.preference === p ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="form-row">
            <label>
              <span>个人评分（0-10）</span>
              <input type="number" name="rating" min="0" max="10" step="0.5" placeholder="例如 9.0" value="${rec.rating != null ? rec.rating : ''}">
            </label>
            <label>
              <span>一句话喜好理由</span>
              <input type="text" name="reason" placeholder="最抓你的配器、旋律或记忆点" value="${esc(rec.reason || '')}">
            </label>
          </div>
          <label>
            <span>听感随手记</span>
            <textarea name="review" rows="4" placeholder="支持多条时间线笔记：耳机声场、现场感受、吉他指法备注...">${esc(rec.review || '')}</textarea>
          </label>
          <div class="form-actions">
            <button class="btn-ghost" type="button" id="modalCloseInnerBtn">关闭</button>
            <button class="btn-copper" type="submit">保存并同步 Notion</button>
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
      if (addTrackToNotion(track, { status: '待听', reason: track.why || '' })) {
        modal.hidden = true;
      }
    });

    document.getElementById('modalEditForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rawRating = String(fd.get('rating') || '').trim();
      const rating = rawRating === '' ? null : Math.max(0, Math.min(10, Number(rawRating)));
      const ok = updateTrackMutation(
        track,
        {
          status: String(fd.get('status') || '未表态'),
          preference: String(fd.get('preference') || ''),
          rating: Number.isFinite(rating) ? rating : null,
          reason: String(fd.get('reason') || '').trim(),
          review: String(fd.get('review') || '').trim(),
        },
        'modal'
      );
      if (ok) {
        showToast(`已保存《${track.title}》到 Notion`);
        modal.hidden = true;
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
    };
    downloadFile(`music-library-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), 'application/json');
    showToast('已导出 JSON 备份文件');
  }

  function handleExportMarkdown() {
    const lib = getMergedLibrary().filter(
      (t) => t.record.status !== '未表态' || t.record.preference || t.record.rating != null || t.record.reason || t.record.review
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
        if (track) playTrack(track, queueMap[ctx] || window.__MUSIC_LIB_QUEUE || getMergedLibrary());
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
          const nextStatus =
            nextPref === '喜欢' && track.record.status === '未表态' ? '常听循环' : track.record.status;
          updateTrackMutation(track, { preference: nextPref, status: nextStatus }, 'preference');
        }
        return;
      }

      const addDiscBtn = e.target.closest('[data-add-discovery]');
      if (addDiscBtn) {
        const id = addDiscBtn.getAttribute('data-add-discovery');
        const disc = getMergedDiscovery().find((d) => d.id === id);
        if (disc) addTrackToNotion(disc, { status: '待听', reason: disc.why || '' });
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
      if (state.player.trackId) openTrackModal(state.player.trackId);
      else showToast('先点击任意曲目上的试听或标题');
    });
    document.getElementById('playerLikeBtn')?.addEventListener('click', () => {
      if (!state.player.trackId) return showToast('先选择一首歌曲试听');
      const track = getMergedLibrary().find((t) => t.id === state.player.trackId);
      if (!track) {
        const disc = getMergedDiscovery().find((d) => d.id === state.player.trackId);
        if (disc) addTrackToNotion(disc, { status: '常听循环', preference: '喜欢', reason: disc.why || '' });
        return;
      }
      const nextPref = track.record.preference === '喜欢' ? '' : '喜欢';
      const nextStatus = nextPref === '喜欢' && track.record.status === '未表态' ? '常听循环' : track.record.status;
      updateTrackMutation(track, { preference: nextPref, status: nextStatus }, 'preference');
    });

    // Modals
    const closeAllModals = () => {
      document.getElementById('trackModal').hidden = true;
      document.getElementById('addTrackModal').hidden = true;
      document.getElementById('backupModal').hidden = true;
    };
    document.getElementById('closeTrackModal')?.addEventListener('click', closeAllModals);
    document.getElementById('closeAddTrackModal')?.addEventListener('click', closeAllModals);
    document.getElementById('cancelAddTrackBtn')?.addEventListener('click', closeAllModals);
    document.getElementById('closeBackupModal')?.addEventListener('click', closeAllModals);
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
          state.live.records = { ...state.live.records, ...parsed.records };
        }
        if (Array.isArray(parsed.extraTracks)) {
          state.live.extraTracks = parsed.extraTracks;
        }
        saveCache();
        renderAll();
        document.getElementById('backupModal').hidden = true;
        showToast('已从 JSON 备份恢复视图数据');
      } catch {
        showToast('JSON 备份格式无效');
      }
      e.target.value = '';
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash && hash !== state.view) setView(hash, false);
    });
  }

  // ==================== Boot ====================
  initTheme();
  bindEvents();

  window.GaryJournal?.mount('music', () =>
    getMergedLibrary().map((t) => ({
      id: t.id,
      title: t.title,
      pageId: t.notionId || t.record.pageId,
      done: t.record.status === '常听循环',
      rec: state.live.records[t.id] || state.live.records[t.notionId] || t.record,
    }))
  );

  const initialHash = window.location.hash.replace(/^#/, '');
  setView(initialHash || 'library', false);
  renderAll();
  updateSyncStatusPill();

  window.GaryNotionSync?.register('music', {
    onLiveState: (payload) => {
      applyNotionPayload(payload);
    },
    onAuthChange: () => {
      updateSyncStatusPill();
    },
    onSynced: ({ op, result }) => {
      if (result?.pageId && op?.id) {
        const extra = (state.live.extraTracks || []).find((x) => x.id === op.id);
        if (extra && !extra.notionId) {
          extra.notionId = result.pageId;
        }
        if (state.live.records[op.id]) {
          state.live.records[op.id].pageId = result.pageId;
          state.live.records[result.pageId] = state.live.records[op.id];
        }
        saveCache();
      }
      updateSyncStatusPill();
    },
  });
})();
