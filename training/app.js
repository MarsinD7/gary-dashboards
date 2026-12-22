(function () {
  'use strict';

  const DATA = window.TRAINING_V2;
  const CORE = window.TrainingStateCore;
  if (!DATA || !CORE) return;

  const STORAGE_KEY = 'gary-strength-v2';
  const IS_SINGLE_FILE = Boolean(window.TRAINING_OFFLINE_SINGLEFILE);
  const INLINE_MEDIA = window.TRAINING_INLINE_MEDIA || null;
  const TOTAL_FRAMES = DATA.moves.reduce((sum, m) => sum + (m.frames ? m.frames.length : 0), 0);

  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);

  function mediaSrc(relPath) {
    if (INLINE_MEDIA && INLINE_MEDIA[relPath]) return INLINE_MEDIA[relPath];
    return './' + relPath;
  }

  /* ── ISO 周次工具 ── */
  function getMonday(date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diff = (d.getDay() + 6) % 7;
    d.setDate(d.getDate() - diff);
    return d;
  }

  function isoWeekFromDate(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  }

  function mondayOfIsoWeek(weekKey) {
    const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
    if (!m) return getMonday(new Date());
    const year = Number(m[1]);
    const week = Number(m[2]);
    const jan4 = new Date(Date.UTC(year, 0, 4));
    const jan4Day = jan4.getUTCDay() || 7;
    const week1Mon = new Date(jan4);
    week1Mon.setUTCDate(jan4.getUTCDate() - jan4Day + 1);
    const target = new Date(week1Mon);
    target.setUTCDate(week1Mon.getUTCDate() + (week - 1) * 7);
    return new Date(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  }

  function shiftIsoWeek(weekKey, delta) {
    const mon = mondayOfIsoWeek(weekKey);
    mon.setDate(mon.getDate() + delta * 7);
    return isoWeekFromDate(mon);
  }

  function formatWeekSpan(weekKey) {
    const mon = mondayOfIsoWeek(weekKey);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const fmt = d => `${d.getMonth() + 1}/${d.getDate()}`;
    return `${fmt(mon)}–${fmt(sun)}`;
  }

  function formatClock(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('sv-SE', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(d);
  }

  const CURRENT_WEEK = isoWeekFromDate(new Date());

  /* ── 分化方案工具 ── */
  function getSplitConfig(splitId) {
    const splits = DATA.splits || {};
    return splits[splitId] || splits.bodypart || {
      id: 'bodypart',
      name: '按部位单练',
      badge: '方案 C',
      desc: '',
      sessionIds: DATA.sessions.map(s => s.id),
      weeklyTarget: 4
    };
  }

  function getVisibleSessions(splitId = state.split) {
    const cfg = getSplitConfig(splitId);
    return cfg.sessionIds.map(id => DATA.sessions.find(s => s.id === id)).filter(Boolean);
  }

  function getSession(id) {
    return DATA.sessions.find(s => s.id === id) || getVisibleSessions()[0] || DATA.sessions[0];
  }

  /* ── 次数上限解析（原则 03 精准加重判据） ── */
  function parseRepUpperBound(repsText) {
    const text = String(repsText || '');
    if (!text || /秒|分钟|米/.test(text)) return null;
    const rangeMatch = /(\d+)\s*[–\-~至到]\s*(\d+)/.exec(text);
    if (rangeMatch) return Number(rangeMatch[2]);
    const singleMatch = /(\d+)/.exec(text);
    if (singleMatch) return Number(singleMatch[1]);
    return null;
  }

  function normalizeRepValue(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return '';
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return '';
    return String(Math.min(999, Math.round(n)));
  }

  /* ── 状态读写与云同步快照 ── */
  function defaultState() {
    return {
      version: 3,
      split: 'bodypart',
      activeView: 'workout',
      activeSession: 'chest',
      activeWeek: CURRENT_WEEK,
      mode: 'm45',
      autoTimer: false,
      timerSound: true,
      rollbackEpoch: 0,
      rolledBackAt: '',
      weeks: {},
      lastWeights: {},
      updatedAt: ''
    };
  }

  function normalizeWeekObj(raw) {
    return CORE.normalizeWeekObj(raw);
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const split = parsed.split === 'upper-lower' ? 'upper-lower' : 'bodypart';
          const visibleIds = getSplitConfig(split).sessionIds;
          const activeSession = visibleIds.includes(parsed.activeSession)
            ? parsed.activeSession
            : visibleIds[0];
          const weeks = {};
          if (parsed.weeks && typeof parsed.weeks === 'object') {
            for (const [wk, val] of Object.entries(parsed.weeks)) {
              weeks[wk] = normalizeWeekObj(val);
            }
          }
          const parsedEpoch = Number(parsed.rollbackEpoch);
          return {
            ...base,
            split,
            activeSession,
            mode: parsed.mode === 'm30' ? 'm30' : 'm45',
            autoTimer: Boolean(parsed.autoTimer),
            timerSound: parsed.timerSound !== false,
            rollbackEpoch: Number.isInteger(parsedEpoch) && parsedEpoch >= 0 ? parsedEpoch : 0,
            rolledBackAt: typeof parsed.rolledBackAt === 'string' ? parsed.rolledBackAt : '',
            weeks,
            lastWeights: parsed.lastWeights && typeof parsed.lastWeights === 'object' ? parsed.lastWeights : {},
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : ''
          };
        }
      }
    } catch {}
    return base;
  }

  let state = loadState();
  let openNoteSlots = new Set();
  let libFilter = { query: '', part: '', equipment: '' };
  let cloudAuth = { ready: false, signedIn: false, authorized: false, denied: false, error: '' };
  let cloudSnapshots = [];
  let cloudRev = null;

  function buildCloudSnapshot() {
    return {
      version: 3,
      split: state.split,
      activeSession: state.activeSession,
      mode: state.mode,
      autoTimer: state.autoTimer,
      timerSound: state.timerSound,
      rollbackEpoch: Number.isInteger(Number(state.rollbackEpoch)) && Number(state.rollbackEpoch) >= 0 ? Number(state.rollbackEpoch) : 0,
      rolledBackAt: typeof state.rolledBackAt === 'string' ? state.rolledBackAt : '',
      weeks: state.weeks,
      lastWeights: state.lastWeights,
      updatedAt: state.updatedAt || new Date().toISOString()
    };
  }

  function saveState({ sync = true, touchTimestamp = true } = {}) {
    if (touchTimestamp) {
      state.updatedAt = new Date().toISOString();
    }
    const snapshot = buildCloudSnapshot();
    let ok = false;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      ok = true;
    } catch {
      ok = false;
    }
    if (sync && !IS_SINGLE_FILE && window.GaryNotionSync && typeof window.GaryNotionSync.pushTrainingState === 'function') {
      window.GaryNotionSync.pushTrainingState(snapshot);
    }
    return ok;
  }

  function ensureWeek(weekKey) {
    state.weeks[weekKey] = normalizeWeekObj(state.weeks[weekKey]);
    return state.weeks[weekKey];
  }

  function getEffectiveMoveId(weekData, slot) {
    const swapped = weekData.swaps && weekData.swaps[slot.slotId];
    if (swapped && DATA.moveMap[swapped]) return swapped;
    return slot.moveId;
  }

  function getSessionSlots(session, weekKey, mode) {
    const w = state.weeks[weekKey] || normalizeWeekObj({});
    const active = [];
    const omitted = [];

    for (const slot of session.slots) {
      const rx = slot[mode];
      const forceRestored = Boolean(w.restored && w.restored[slot.slotId]);
      if (!rx && !forceRestored) {
        omitted.push({ ...slot, effectiveMoveId: getEffectiveMoveId(w, slot), fallbackRx: slot.m45 });
        continue;
      }
      const useRx = rx || slot.m45;
      active.push({
        ...slot,
        rx: useRx,
        effectiveMoveId: getEffectiveMoveId(w, slot),
        isSwapped: Boolean(w.swaps && w.swaps[slot.slotId] && w.swaps[slot.slotId] !== slot.moveId),
        isExtra: false,
        wasOmitted: !rx && forceRestored
      });
    }

    const extras = (w.extras && w.extras[session.id]) || [];
    for (const ex of extras) {
      if (!DATA.moveMap[ex.moveId]) continue;
      active.push({
        slotId: ex.slotId,
        block: ex.block || 'accessory',
        moveId: ex.moveId,
        effectiveMoveId: ex.moveId,
        alts: DATA.moveMap[ex.moveId].alts || [],
        rx: { sets: ex.sets || 3, reps: ex.reps || '8–12 次', rest: ex.rest || 90, rir: ex.rir || '2' },
        note: '本课临时加菜动作。',
        isSwapped: false,
        isExtra: true
      });
    }

    return { active, omitted };
  }

  function getSetChecks(weekKey, slotId, count) {
    const arr = (state.weeks[weekKey]?.sets?.[slotId]) || [];
    const out = [];
    for (let i = 0; i < count; i++) out.push(Boolean(arr[i]));
    return out;
  }

  function getSetReps(weekKey, slotId, count) {
    const arr = (state.weeks[weekKey]?.reps?.[slotId]) || [];
    const out = [];
    for (let i = 0; i < count; i++) out.push(arr[i] != null ? String(arr[i]) : '');
    return out;
  }

  function stampSlotTarget(w, sessionId, slotId, mode, nowIso = new Date().toISOString()) {
    const session = getSession(sessionId);
    const { active } = getSessionSlots(session, state.activeWeek, mode);
    const slot = active.find(s => s.slotId === slotId);
    if (!slot) return;
    CORE.recordSessionMode(w, sessionId, mode, nowIso);
    CORE.recordSlotTarget(w, slotId, {
      sets: slot.rx.sets,
      upperBound: CORE.parseRepUpperBound(slot.rx.reps),
      mode
    }, nowIso);
  }

  function evaluateSlotRule03(weekKey, slot, sessionId = state.activeSession, opts = {}) {
    const w = state.weeks[weekKey] || normalizeWeekObj({});
    return CORE.evaluateSlotProgression(w, slot, sessionId, {
      strictRecorded: Boolean(opts.strictRecorded),
      displayMode: opts.displayMode || state.mode
    });
  }

  function sessionStats(session, weekKey, mode) {
    const w = state.weeks[weekKey] || normalizeWeekObj({});
    const effectiveMode = mode || w.sessionModes?.[session.id] || 'm45';
    const { active } = getSessionSlots(session, weekKey, effectiveMode);
    let workingTotal = 0;
    let workingDone = 0;
    let totalSlots = 0;
    let doneSlots = 0;
    for (const item of active) {
      const checks = getSetChecks(weekKey, item.slotId, item.rx.sets);
      const doneCount = checks.filter(Boolean).length;
      if (item.block !== 'warmup') {
        workingTotal += item.rx.sets;
        workingDone += doneCount;
        totalSlots += 1;
        if (doneCount === item.rx.sets && item.rx.sets > 0) doneSlots += 1;
      }
    }
    return {
      workingTotal,
      workingDone,
      totalSlots,
      doneSlots,
      isComplete: totalSlots > 0 && doneSlots === totalSlots,
      hasProgress: workingDone > 0
    };
  }

  /* ── 跨分化统一统计：重量历史、原则 03、部位组数、连续周数 ── */
  function recomputeMoveStats(moveId) {
    const weekKeys = Object.keys(state.weeks).sort();
    const history = [];

    for (const wk of weekKeys) {
      const w = state.weeks[wk] || normalizeWeekObj({});
      let bestForWeek = null;
      for (const session of DATA.sessions) {
        const recMode = w.sessionModes?.[session.id] || 'm45';
        const { active } = getSessionSlots(session, wk, recMode);
        for (const slot of active) {
          if (slot.effectiveMoveId !== moveId || slot.block === 'warmup') continue;
          const ev = evaluateSlotRule03(wk, slot, session.id, { strictRecorded: true });
          if (!ev.weightVal) continue;
          bestForWeek = {
            week: wk,
            weight: ev.weightVal,
            repsSummary: ev.repsSummary,
            hitTarget: ev.hitOverload,
            mode: ev.mode,
            modeUnknown: ev.modeUnknown,
            allDone: ev.allDone
          };
        }
      }
      if (bestForWeek) {
        history.push(bestForWeek);
      }
    }

    if (history.length > 0) {
      const latest = history[history.length - 1];
      state.lastWeights[moveId] = {
        weight: latest.weight,
        week: latest.week,
        repsSummary: latest.repsSummary,
        hitTarget: latest.hitTarget,
        mode: latest.mode,
        modeUnknown: latest.modeUnknown,
        history: history.slice(-6)
      };
    } else {
      delete state.lastWeights[moveId];
    }
  }

  function recomputeAllMoveStats() {
    const touched = new Set(Object.keys(state.lastWeights || {}));
    for (const wk of Object.keys(state.weeks)) {
      const w = state.weeks[wk] || normalizeWeekObj({});
      for (const session of DATA.sessions) {
        const recMode = w.sessionModes?.[session.id] || 'm45';
        const { active } = getSessionSlots(session, wk, recMode);
        for (const slot of active) {
          if (slot.block !== 'warmup') touched.add(slot.effectiveMoveId);
        }
      }
    }
    for (const moveId of touched) {
      if (DATA.moveMap[moveId]) recomputeMoveStats(moveId);
      else delete state.lastWeights[moveId];
    }
  }

  function computeWeekTotalWorkingSets(weekKey) {
    let total = 0;
    const w = state.weeks[weekKey] || normalizeWeekObj({});
    for (const session of DATA.sessions) {
      const { active } = getSessionSlots(session, weekKey, 'm45');
      for (const slot of active) {
        if (slot.block === 'warmup') continue;
        const arr = Array.isArray(w.sets?.[slot.slotId]) ? w.sets[slot.slotId] : [];
        total += arr.filter(Boolean).length;
      }
    }
    return total;
  }

  function computeWeeklyPartVolume(weekKey) {
    const counts = {};
    for (const p of DATA.parts) counts[p] = 0;
    const w = state.weeks[weekKey] || normalizeWeekObj({});
    for (const session of DATA.sessions) {
      const { active } = getSessionSlots(session, weekKey, 'm45');
      for (const slot of active) {
        if (slot.block === 'warmup') continue;
        const move = DATA.moveMap[slot.effectiveMoveId];
        if (!move) continue;
        const arr = Array.isArray(w.sets?.[slot.slotId]) ? w.sets[slot.slotId] : [];
        const done = arr.filter(Boolean).length;
        if (done > 0) {
          counts[move.part] = (counts[move.part] || 0) + done;
        }
      }
    }
    return counts;
  }

  function computeWeeklyStreak() {
    let cursor = CURRENT_WEEK;
    if (computeWeekTotalWorkingSets(cursor) === 0) {
      cursor = shiftIsoWeek(cursor, -1);
    }
    let streak = 0;
    for (let i = 0; i < 104; i++) {
      if (computeWeekTotalWorkingSets(cursor) > 0) {
        streak += 1;
        cursor = shiftIsoWeek(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  /* ── 云端与本地无损合并 ── */
  function hasAnyDataInState(st) {
    if (!st || !st.weeks) return false;
    for (const wk of Object.values(st.weeks)) {
      if (!wk) continue;
      if (Object.keys(wk.sets || {}).length) return true;
      if (Object.keys(wk.weights || {}).length) return true;
      if (Object.keys(wk.reps || {}).length) return true;
      if (Object.keys(wk.notes || {}).length) return true;
    }
    return false;
  }

  function mergeWeekRecord(localW, remoteW, preferLocal) {
    return CORE.mergeWeekRecord(localW, remoteW, {
      localFallbackTs: CORE.EPOCH_ISO,
      remoteFallbackTs: CORE.EPOCH_ISO,
      preferLocalOnTie: Boolean(preferLocal),
    });
  }

  function syncCloudMetaFromPayload(payload) {
    if (payload && typeof payload.rev === 'number') cloudRev = payload.rev;
    if (payload && Array.isArray(payload.snapshots)) cloudSnapshots = payload.snapshots;
  }

  function adoptRemoteSnapshotState(remote, remoteUpdatedAt) {
    const parsedEpoch = Number(remote?.rollbackEpoch);
    state.split = remote.split === 'upper-lower' ? 'upper-lower' : 'bodypart';
    state.mode = remote.mode === 'm30' ? 'm30' : 'm45';
    state.autoTimer = Boolean(remote.autoTimer);
    state.timerSound = remote.timerSound !== false;
    state.rollbackEpoch = Number.isInteger(parsedEpoch) && parsedEpoch >= 0 ? parsedEpoch : 0;
    state.rolledBackAt = typeof remote.rolledBackAt === 'string' ? remote.rolledBackAt : '';
    const visibleIds = getSplitConfig(state.split).sessionIds;
    state.activeSession = visibleIds.includes(remote.activeSession) ? remote.activeSession : visibleIds[0];
    state.weeks = {};
    for (const [wk, val] of Object.entries(remote.weeks || {})) {
      state.weeks[wk] = normalizeWeekObj(val);
    }
    state.updatedAt = remoteUpdatedAt || remote.updatedAt || new Date().toISOString();
    recomputeAllMoveStats();
  }

  function mergeWithRemoteState(remote, remoteUpdatedAt) {
    const merged = CORE.mergeTrainingStates(
      { ...state, updatedAt: state.updatedAt || CORE.EPOCH_ISO },
      { ...remote, updatedAt: remote.updatedAt || remoteUpdatedAt || CORE.EPOCH_ISO }
    );
    state.split = merged.split;
    state.mode = merged.mode;
    state.autoTimer = merged.autoTimer;
    state.timerSound = merged.timerSound;
    state.rollbackEpoch = merged.rollbackEpoch || 0;
    state.rolledBackAt = merged.rolledBackAt || '';
    const visibleIds = getSplitConfig(state.split).sessionIds;
    if (!visibleIds.includes(state.activeSession)) {
      state.activeSession = visibleIds.includes(merged.activeSession) ? merged.activeSession : visibleIds[0];
    }
    state.weeks = merged.weeks;
    recomputeAllMoveStats();
    return merged;
  }

  function applyRemoteTrainingState(payload) {
    syncCloudMetaFromPayload(payload);
    const remote = payload && payload.state;
    if (!remote || typeof remote !== 'object') {
      if (hasAnyDataInState(state)) {
        saveState({ sync: true, touchTimestamp: true });
      }
      if (state.activeView === 'log') renderLogView();
      return;
    }

    const localEpoch = Number(state.rollbackEpoch || 0);
    const remoteEpoch = Number(remote.rollbackEpoch || payload.rollbackEpoch || 0);
    if (remoteEpoch > localEpoch) {
      adoptRemoteSnapshotState({ ...remote, rollbackEpoch: remoteEpoch }, payload.updatedAt);
      saveState({ sync: false, touchTimestamp: false });
      if (state.activeView === 'workout') renderWorkout();
      if (state.activeView === 'log') renderLogView();
      showToast('云端已恢复历史快照，已同步为恢复后的版本');
      return;
    }

    const beforeStr = JSON.stringify({ split: state.split, mode: state.mode, weeks: state.weeks });
    const remoteStr = JSON.stringify({
      split: remote.split || 'bodypart',
      mode: remote.mode || 'm45',
      weeks: Object.fromEntries(Object.entries(remote.weeks || {}).map(([k, v]) => [k, normalizeWeekObj(v)])),
    });

    mergeWithRemoteState(remote, payload.updatedAt);

    const afterStr = JSON.stringify({ split: state.split, mode: state.mode, weeks: state.weeks });
    const needsPushUp = afterStr !== remoteStr;
    if (!needsPushUp) {
      state.updatedAt = remote.updatedAt || payload.updatedAt || state.updatedAt || new Date().toISOString();
    }

    saveState({ sync: needsPushUp, touchTimestamp: needsPushUp });

    if (afterStr !== beforeStr) {
      if (state.activeView === 'workout') renderWorkout();
      if (state.activeView === 'log') renderLogView();
    } else if (state.activeView === 'log') {
      renderLogView();
    }
  }

  function handleTrainingConflict(conflictPayload) {
    syncCloudMetaFromPayload(conflictPayload);
    const remote = conflictPayload && conflictPayload.state;
    const localEpoch = Number(state.rollbackEpoch || 0);
    const remoteEpoch = Number(remote?.rollbackEpoch ?? conflictPayload?.rollbackEpoch ?? 0);
    if (remote && typeof remote === 'object' && remoteEpoch > localEpoch) {
      adoptRemoteSnapshotState({ ...remote, rollbackEpoch: remoteEpoch }, conflictPayload.updatedAt);
      saveState({ sync: false, touchTimestamp: false });
      if (state.activeView === 'workout') renderWorkout();
      if (state.activeView === 'log') renderLogView();
      showToast('云端已恢复历史快照，已放弃本地旧记录');
      return { acceptRemote: true };
    }
    if (remote && typeof remote === 'object') {
      mergeWithRemoteState(remote, conflictPayload.updatedAt);
    }
    state.updatedAt = new Date().toISOString();
    saveState({ sync: false, touchTimestamp: false });
    if (state.activeView === 'workout') renderWorkout();
    if (state.activeView === 'log') renderLogView();
    return buildCloudSnapshot();
  }

  function handleTrainingRollback(result) {
    syncCloudMetaFromPayload(result);
    const restored = result && result.state;
    if (!restored || typeof restored !== 'object') return;
    adoptRemoteSnapshotState(
      { ...restored, rollbackEpoch: result.rollbackEpoch ?? restored.rollbackEpoch ?? (Number(state.rollbackEpoch || 0) + 1) },
      result.updatedAt || restored.updatedAt
    );
    saveState({ sync: false, touchTimestamp: false });
    if (state.activeView === 'workout') renderWorkout();
    if (state.activeView === 'log') renderLogView();
    showToast('已恢复选中的云端历史快照');
  }

  /* ── 轻提示 Toast ── */
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
  }

  /* ── 组间倒计时（含离线 Web Audio 提示音） ── */
  let timerInterval = null;
  let timerEndAt = 0;
  let timerName = '';

  function playChime() {
    if (!state.timerSound) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      [587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.16;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.36);
      });
    } catch {}
  }

  function updateTimerDisplay() {
    const remaining = Math.max(0, Math.ceil((timerEndAt - Date.now()) / 1000));
    const mm = String(Math.floor(remaining / 60)).padStart(2, '0');
    const ss = String(remaining % 60).padStart(2, '0');
    $('timer-readout').textContent = `${mm}:${ss}`;
    if (remaining === 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      $('timer-bar').dataset.done = 'yes';
      $('timer-label').textContent = `${timerName} · 休息结束`;
      playChime();
    }
  }

  function startRestTimer(seconds, label) {
    clearInterval(timerInterval);
    timerName = label || '组间休息';
    timerEndAt = Date.now() + Math.max(5, seconds) * 1000;
    const bar = $('timer-bar');
    bar.hidden = false;
    bar.dataset.done = 'no';
    $('timer-label').textContent = timerName;
    $('timer-sound').setAttribute('aria-pressed', String(state.timerSound));
    $('timer-sound').textContent = state.timerSound ? '有声' : '静音';
    updateTimerDisplay();
    timerInterval = setInterval(updateTimerDisplay, 250);
  }

  function adjustTimer(delta) {
    if ($('timer-bar').hidden) return;
    const now = Date.now();
    const base = Math.max(now, timerEndAt);
    timerEndAt = Math.max(now + 1000, base + delta * 1000);
    $('timer-bar').dataset.done = 'no';
    $('timer-label').textContent = timerName;
    updateTimerDisplay();
    if (!timerInterval) timerInterval = setInterval(updateTimerDisplay, 250);
  }

  function stopRestTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    $('timer-bar').hidden = true;
  }

  /* ── 视图切换 ── */
  function setView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll('.nav-tab').forEach(btn => {
      btn.setAttribute('aria-selected', String(btn.dataset.view === viewName));
    });
    ['workout', 'library', 'log'].forEach(v => {
      $('view-' + v).hidden = v !== viewName;
    });
    if (viewName === 'workout') renderWorkout();
    if (viewName === 'library') renderLibrary();
    if (viewName === 'log') renderLogView();
  }

  function renderOverloadTagHtml(ev, lastW, isWarmup) {
    if (isWarmup) return '';
    if (ev.hitOverload) {
      return '<span class="tag tag-overload" title="所有正式组已打勾且实际次数全部达到上限，下次可试最小幅加重">达标 · 可试加片</span>';
    }
    if (lastW && lastW.hitTarget && (!ev.weightVal || ev.weightVal === lastW.weight)) {
      return '<span class="tag tag-overload" title="上次同重量已全组打满上限，本次可试最小幅加重">上次达标 · 可试加片</span>';
    }
    if (ev.needsRepsHint) {
      return '<span class="tag tag-reps-hint" title="填完每组实际次数，按原则 03 精准判断是否加重">记满次数判加重</span>';
    }
    if (ev.shortRepsHint) {
      return '<span class="tag tag-reps-hint" title="尚未全组达到目标次数上限，下次稳住当前重量继续冲次数">稳住重量冲上限</span>';
    }
    return '';
  }

  function todayLocalIso() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }

  function stampSlotDate(w, slotId, nowIso) {
    if (!w.dates || !w.dates[slotId]) {
      CORE.recordScalarField(w, 'dates', slotId, todayLocalIso(), nowIso);
    }
  }

  /* ── 渲染课表视图 ── */
  function renderWorkout() {
    const splitCfg = getSplitConfig(state.split);
    const visibleSessions = getVisibleSessions(state.split);
    if (!visibleSessions.some(s => s.id === state.activeSession)) {
      state.activeSession = visibleSessions[0].id;
    }

    const session = getSession(state.activeSession);
    const weekKey = state.activeWeek;
    const mode = state.mode;
    const weekData = state.weeks[weekKey] || normalizeWeekObj({});

    // 0. 分化方案切换条
    $('split-bodypart').setAttribute('aria-pressed', String(state.split === 'bodypart'));
    $('split-upper-lower').setAttribute('aria-pressed', String(state.split === 'upper-lower'));
    $('split-desc').textContent = splitCfg.desc;

    // 1. 训练日槽位标签
    const tabsEl = $('session-tabs');
    tabsEl.dataset.split = state.split;
    tabsEl.innerHTML = visibleSessions.map(s => {
      const st = sessionStats(s, weekKey, mode);
      const selected = s.id === session.id;
      const progText = st.isComplete ? '已完成' : `${st.workingDone}/${st.workingTotal}组`;
      return `<button type="button" role="tab" class="session-tab${s.isMicro ? ' is-micro' : ''}" data-session="${s.id}" aria-selected="${selected}">
        <span class="session-tab-top">
          <span class="session-code">${esc(s.code)}</span>
          <span class="session-progress${st.isComplete ? ' is-complete' : ''}">${progText}</span>
        </span>
        <span class="session-name">${esc(s.title)}</span>
        <span class="session-sub">${esc(s.subtitle.split(' · ')[0])}</span>
      </button>`;
    }).join('');

    // 2. 30 / 45 分钟速切标签
    const m30Btn = $('mode-30');
    const m45Btn = $('mode-45');
    m30Btn.setAttribute('aria-pressed', String(mode === 'm30'));
    m45Btn.setAttribute('aria-pressed', String(mode === 'm45'));
    if (session.isMicro) {
      m30Btn.innerHTML = '<strong>10 分钟</strong><span>跑前精简</span>';
      m45Btn.innerHTML = '<strong>20 分钟</strong><span>完整专项</span>';
    } else {
      m30Btn.innerHTML = '<strong>30 分钟</strong><span>精简</span>';
      m45Btn.innerHTML = '<strong>45 分钟</strong><span>标准</span>';
    }

    // 3. 周次标签
    const isCurrent = weekKey === CURRENT_WEEK;
    $('week-current').textContent = `${isCurrent ? '本周 · ' : ''}${weekKey} (${formatWeekSpan(weekKey)})`;

    // 4. 课表标题与摘要指标
    const { active, omitted } = getSessionSlots(session, weekKey, mode);
    const st = sessionStats(session, weekKey, mode);
    const mainDoneWeeks = visibleSessions.filter(s => !s.isMicro && sessionStats(s, weekKey, mode).isComplete).length;
    const weekTarget = splitCfg.weeklyTarget || 4;
    const estMinutes = session.minutes[mode];

    $('session-header').innerHTML = `
      <div class="session-header-main">
        <h2>
          <span class="session-header-code">${esc(session.code)}</span>
          <span>${esc(session.title)} · ${esc(session.subtitle)}</span>
        </h2>
        <p class="session-focus">${esc(session.focus)}</p>
        <p class="session-shoe">${esc(session.shoeNote)}</p>
      </div>
      <div class="session-kpis">
        <div class="kpi-cell">
          <span class="kpi-val">${st.workingDone}/${st.workingTotal}</span>
          <span class="kpi-lbl">正式组进度</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-val">约 ${estMinutes}′</span>
          <span class="kpi-lbl">${mode === 'm30' ? '精简档' : '标准档'}</span>
        </div>
        <div class="kpi-cell">
          <span class="kpi-val">${mainDoneWeeks}/${weekTarget}</span>
          <span class="kpi-lbl">本周完成课次</span>
        </div>
      </div>`;

    // 5. 四段积木模块账本
    const blockHtml = DATA.blocks.map(block => {
      const items = active.filter(item => item.block === block.id);
      if (!items.length) return '';
      const blockSets = items.reduce((sum, it) => sum + it.rx.sets, 0);

      const rowsHtml = items.map(item => {
        const move = DATA.moveMap[item.effectiveMoveId];
        if (!move) return '';
        const ev = evaluateSlotRule03(weekKey, item);
        const lastW = state.lastWeights[move.id];
        const placeholder = lastW ? `上次 ${lastW.weight}` : '参考';
        const isWarmup = item.block === 'warmup';
        const overloadHtml = renderOverloadTagHtml(ev, lastW, isWarmup);
        const userNote = weekData.notes?.[item.slotId] || '';
        const trainedDate = weekData.dates?.[item.slotId] || '';
        const noteExpanded = openNoteSlots.has(item.slotId) || Boolean(userNote);
        const showRepInputs = !isWarmup && ev.upperBound != null;

        const dotsHtml = ev.checks.map((checked, idx) => {
          const repVal = ev.reps[idx] || '';
          const repNum = ev.parsedReps[idx];
          const isHit = showRepInputs && repNum != null && repNum >= ev.upperBound;
          return `<div class="set-unit">
            <button type="button" class="set-dot" data-slot="${item.slotId}" data-set="${idx}" data-rest="${item.rx.rest}" data-move-name="${esc(move.name)}" aria-pressed="${checked}" aria-label="${esc(move.name)} 第 ${idx + 1} 组${checked ? '已完成' : ''}">${checked ? '✓' : idx + 1}</button>
            ${showRepInputs ? `<input type="text" inputmode="numeric" maxlength="3" class="rep-input${isHit ? ' is-hit' : ''}" data-rep-slot="${item.slotId}" data-rep-set="${idx}" data-move-id="${move.id}" data-upper="${ev.upperBound}" value="${esc(repVal)}" placeholder="${ev.upperBound}" title="第 ${idx + 1} 组实际完成次数（目标上限 ${ev.upperBound} 次）" aria-label="${esc(move.name)} 第 ${idx + 1} 组次数">` : ''}
          </div>`;
        }).join('');

        return `<article class="ex-row" data-slot="${item.slotId}" data-move-id="${move.id}" data-complete="${ev.allDone ? 'yes' : 'no'}">
          <div class="ex-main">
            <button type="button" class="thumb-trigger" data-open-demo="${move.id}" data-demo-slot="${item.slotId}" aria-label="查看 ${esc(move.name)} 标准图示">
              <img src="${mediaSrc(move.frames[0])}" alt="${esc(move.name)}" loading="lazy" decoding="async">
            </button>
            <div class="ex-info">
              <div class="ex-title-line">
                <button type="button" class="name-trigger" data-open-demo="${move.id}" data-demo-slot="${item.slotId}">${esc(move.name)}</button>
                <button type="button" class="tag tag-demo" data-open-demo="${move.id}" data-demo-slot="${item.slotId}">图示 ${move.frames.length}帧</button>
                <span class="tag">${esc(move.equipment)}</span>
                ${trainedDate ? `<button type="button" class="tag tag-date" data-toggle-note="${item.slotId}" title="训练日期（点击可修改或清空）">${esc(trainedDate)}</button>` : ''}
                ${item.isSwapped ? '<span class="tag tag-swapped">已替换</span>' : ''}
                <span class="overload-slot" data-overload-slot="${item.slotId}">${overloadHtml}</span>
              </div>
              <div class="ex-rx">
                <strong>${item.rx.sets} 组 × ${esc(item.rx.reps)}</strong>
                <span>·</span>
                <span>${/^\d/.test(item.rx.rir) ? `RIR ${esc(item.rx.rir)}` : esc(item.rx.rir)}</span>
                <span>·</span>
                <span>休 ${item.rx.rest}s</span>
              </div>
              ${item.note ? `<p class="ex-note">${esc(item.note)}</p>` : ''}
              <div class="ex-sub-actions">
                <button type="button" class="link-btn" data-open-swap="${move.id}" data-demo-slot="${item.slotId}">换动作</button>
                ${item.isSwapped ? `<button type="button" class="link-btn" data-restore-default="${item.slotId}">恢复默认</button>` : ''}
                ${item.isExtra ? `<button type="button" class="link-btn link-btn-danger" data-remove-extra="${item.slotId}">移出加菜</button>` : ''}
                ${item.wasOmitted ? `<button type="button" class="link-btn" data-reomit="${item.slotId}">重新精简</button>` : ''}
              </div>
            </div>
          </div>

          <div class="ex-controls">
            <div class="set-dots" role="group" aria-label="${esc(move.name)} 按组打卡与实际次数">${dotsHtml}</div>
            <div class="ex-tools-row">
              ${showRepInputs ? `<button type="button" class="fill-reps-btn" data-fill-reps="${item.slotId}" data-move-id="${move.id}" data-sets="${item.rx.sets}" data-upper="${ev.upperBound}" title="一键全部打勾并记满上限 ${ev.upperBound} 次">全满 ${ev.upperBound}次</button>` : ''}
              ${!isWarmup ? `<label class="weight-field" title="选填当前工作重量（kg）">
                <input type="text" inputmode="decimal" data-weight-slot="${item.slotId}" data-move-id="${move.id}" value="${esc(ev.weightVal)}" placeholder="${esc(placeholder)}" aria-label="${esc(move.name)} 参考重量">
                <span>kg</span>
              </label>` : ''}
              <button type="button" class="rest-btn" data-start-rest="${item.rx.rest}" data-rest-name="${esc(move.name)}">休 ${item.rx.rest}s</button>
              <button type="button" class="note-toggle-btn${userNote || trainedDate ? ' has-note' : ''}" data-toggle-note="${item.slotId}" aria-expanded="${noteExpanded}">备注/日期</button>
            </div>
          </div>

          ${noteExpanded ? `<div class="user-note-row">
            <label class="slot-date-edit">
              <span>日期</span>
              <input type="date" data-date-slot="${item.slotId}" value="${esc(trainedDate)}" aria-label="${esc(move.name)} 训练日期">
              ${trainedDate ? `<button type="button" class="link-btn" data-clear-date-slot="${item.slotId}">清空</button>` : '<span class="slot-date-empty">未记日期</span>'}
            </label>
            <input type="text" data-note-slot="${item.slotId}" value="${esc(userNote)}" placeholder="记录安全杆孔位、体感或左右侧差异（自动保存）" aria-label="${esc(move.name)} 个人备注">
          </div>` : ''}
        </article>`;
      }).join('');

      return `<section class="module-block">
        <div class="module-head">
          <div class="module-title-group">
            <span class="module-code">${block.code}</span>
            <h3>${esc(block.name)}</h3>
            <span class="module-hint">${esc(block.hint)}</span>
          </div>
          <span class="module-sets">${blockSets} 组</span>
        </div>
        ${rowsHtml}
      </section>`;
    }).join('');

    $('workout-ledger').innerHTML = blockHtml;

    // 6. 30 分钟精简省略栏
    const omittedBar = $('omitted-bar');
    if (omitted.length > 0) {
      omittedBar.hidden = false;
      const names = omitted.map(o => {
        const mv = DATA.moveMap[o.effectiveMoveId];
        return `<button type="button" class="link-btn" data-restore-omitted="${o.slotId}" title="临时加回本课">+ ${esc(mv ? mv.name : o.moveId)}</button>`;
      }).join('　');
      omittedBar.innerHTML = `<span>精简档已省去 ${omitted.length} 项：${names}</span><button type="button" class="btn-ghost btn-sm" id="btn-switch-m45">切回标准档</button>`;
    } else {
      omittedBar.hidden = true;
      omittedBar.innerHTML = '';
    }

    // 7. 是否有自定义替换/加菜
    const hasCustom = session.slots.some(s => Boolean(weekData.swaps?.[s.slotId]) || Boolean(weekData.restored?.[s.slotId]))
      || Boolean((weekData.extras?.[session.id] || []).length);
    $('btn-reset-swaps').hidden = !hasCustom;
    $('auto-timer-toggle').checked = state.autoTimer;
  }

  function refreshRowOverloadBadge(row, slotId, moveId) {
    if (!row) return;
    const session = getSession(state.activeSession);
    const { active } = getSessionSlots(session, state.activeWeek, state.mode);
    const slot = active.find(s => s.slotId === slotId);
    if (!slot) return;
    const ev = evaluateSlotRule03(state.activeWeek, slot);
    const lastW = state.lastWeights[moveId];
    const target = row.querySelector(`[data-overload-slot="${slotId}"]`);
    if (target) {
      target.innerHTML = renderOverloadTagHtml(ev, lastW, slot.block === 'warmup');
    }
    row.dataset.complete = ev.allDone ? 'yes' : 'no';
  }

  /* ── 渲染动作图鉴视图 ── */
  function renderLibrary() {
    const parts = ['全部', ...DATA.parts];
    const equips = ['全部器械', '杠铃', '哑铃', '器械', '绳索', '自重', '弹力带'];

    $('part-filters').innerHTML = parts.map(p => {
      const val = p === '全部' ? '' : p;
      const count = val ? DATA.moves.filter(m => m.part === val).length : DATA.moves.length;
      return `<button type="button" class="filter-chip" data-part="${val}" aria-pressed="${libFilter.part === val}">${esc(p)} (${count})</button>`;
    }).join('');

    $('equip-filters').innerHTML = equips.map(eq => {
      const val = eq === '全部器械' ? '' : eq;
      return `<button type="button" class="filter-chip" data-equip="${val}" aria-pressed="${libFilter.equipment === val}">${esc(eq)}</button>`;
    }).join('');

    const q = libFilter.query.trim().toLowerCase();
    const matches = DATA.moves.filter(m => {
      if (libFilter.part && m.part !== libFilter.part) return false;
      if (libFilter.equipment && m.equipment !== libFilter.equipment) return false;
      if (!q) return true;
      return [m.name, m.en, m.part, m.pattern, m.equipment, m.cue].some(f => f.toLowerCase().includes(q));
    });

    $('library-count').textContent = `${matches.length} / ${DATA.moves.length} 个动作`;
    $('library-grid').innerHTML = matches.length ? matches.map(m => `
      <button type="button" class="lib-card" data-open-demo="${m.id}">
        <span class="lib-thumb">
          <img src="${mediaSrc(m.frames[0])}" alt="${esc(m.name)}" loading="lazy" decoding="async">
        </span>
        <span>
          <span class="lib-meta">${esc(m.part)} · ${esc(m.equipment)}</span>
          <h3>${esc(m.name)}</h3>
          <span class="lib-pattern">${esc(m.pattern)} · ${m.frames.length} 帧图示</span>
        </span>
      </button>
    `).join('') : '<div class="empty-state">没有匹配的动作，换个关键词或清空筛选试试。</div>';
  }

  /* ── 渲染周记录、统计与云同步视图 ── */
  function renderLogView() {
    recomputeAllMoveStats();

    const weekSet = new Set([CURRENT_WEEK, state.activeWeek, ...Object.keys(state.weeks)]);
    const weeksSorted = Array.from(weekSet).sort().reverse().slice(0, 14);
    const activeSplitIds = new Set(getSplitConfig(state.split).sessionIds);

    let totalDoneSetsAll = 0;
    for (const wk of Object.keys(state.weeks)) {
      totalDoneSetsAll += computeWeekTotalWorkingSets(wk);
    }

    const activeWeekSets = computeWeekTotalWorkingSets(state.activeWeek);
    const streakWeeks = computeWeeklyStreak();

    // 云同步卡片状态
    let cloudVal = '本地模式';
    let cloudSub = '登录右下角 Google 账号上云';
    let cloudClass = '';
    if (IS_SINGLE_FILE) {
      cloudVal = '离线单文件';
      cloudSub = `${TOTAL_FRAMES} 帧内嵌，仅存本机`;
    } else if (cloudAuth.authorized) {
      const pending = window.GaryNotionSync?.pendingCount?.('training') || 0;
      const syncedIso = window.GaryNotionSync?.lastSyncedAt?.() || state.updatedAt;
      cloudVal = pending > 0 ? '待上云' : '已云同步';
      cloudSub = syncedIso ? `最近同步 ${formatClock(syncedIso)}` : 'Firestore 私有云已连通';
      cloudClass = pending > 0 ? 'is-accent' : 'is-done';
    } else if (cloudAuth.denied) {
      cloudVal = '无权限';
      cloudSub = '请切换本人账号';
      cloudClass = 'is-accent';
    }

    $('log-kpis').innerHTML = `
      <div class="log-kpi-card">
        <span class="log-kpi-label">STREAK · 连续打卡</span>
        <span class="log-kpi-value${streakWeeks > 0 ? ' is-done' : ''}">${streakWeeks} 周</span>
        <span class="log-kpi-sub">${streakWeeks > 0 ? '每周至少完成一组即延续' : '本周打完第一组开启连续记录'}</span>
      </div>
      <div class="log-kpi-card">
        <span class="log-kpi-label">CURRENT · ${esc(state.activeWeek)}</span>
        <span class="log-kpi-value">${activeWeekSets} 组</span>
        <span class="log-kpi-sub">${formatWeekSpan(state.activeWeek)} 正式组合计</span>
      </div>
      <div class="log-kpi-card">
        <span class="log-kpi-label">ALL TIME · 累计正式组</span>
        <span class="log-kpi-value">${totalDoneSetsAll} 组</span>
        <span class="log-kpi-sub">共记录 ${Object.keys(state.weeks).filter(wk => computeWeekTotalWorkingSets(wk) > 0).length} 个训练周</span>
      </div>
      <div class="log-kpi-card">
        <span class="log-kpi-label">CLOUD SYNC · 私有云</span>
        <span class="log-kpi-value ${cloudClass}">${esc(cloudVal)}</span>
        <span class="log-kpi-sub">${esc(cloudSub)}</span>
      </div>`;

    // 本周各部位正式组分布
    const partCounts = computeWeeklyPartVolume(state.activeWeek);
    const maxPart = Math.max(12, ...Object.values(partCounts));
    $('part-volume-week').textContent = `${state.activeWeek} (${formatWeekSpan(state.activeWeek)})`;
    $('part-volume').innerHTML = DATA.parts.map(part => {
      const count = partCounts[part] || 0;
      const pct = Math.min(100, Math.round((count / maxPart) * 100));
      const targetThreshold = (part === '足踝' || part === '核心') ? 4 : 8;
      const hitClass = count >= targetThreshold ? ' is-target' : '';
      return `<div class="part-bar-row">
        <span class="part-bar-name">${esc(part)}</span>
        <div class="part-bar-track" aria-hidden="true">
          <div class="part-bar-fill${hitClass}" style="width:${pct}%"></div>
        </div>
        <span class="part-bar-val">${count} 组</span>
      </div>`;
    }).join('');

    // 近期周打卡记录（展示当前分化课次 + 该周实际练过的其他分化课次，按该周记录档位判定完成度）
    const rows = weeksSorted.map(wk => {
      let wkSets = 0;
      const chips = [];
      const wkObj = state.weeks[wk] || normalizeWeekObj({});
      for (const s of DATA.sessions) {
        const recMode = wkObj.sessionModes?.[s.id] || 'm45';
        const st = sessionStats(s, wk, recMode);
        wkSets += st.workingDone;
        if (!activeSplitIds.has(s.id) && !st.hasProgress) continue;
        const cls = st.isComplete ? 'is-done' : (st.hasProgress ? 'is-partial' : '');
        const shortName = s.isMicro
          ? '足踝'
          : s.title.replace(/训练$/, '').replace(/\s+/g, '');
        chips.push(`<span class="day-chip ${cls}">${esc(shortName)}</span>`);
      }
      return `<button type="button" class="week-row" data-jump-week="${wk}">
        <span class="week-row-key">${wk}${wk === CURRENT_WEEK ? ' · 本周' : ''}</span>
        <span class="week-row-days">${chips.join('')}</span>
        <span class="week-row-sets">${wkSets} 组</span>
      </button>`;
    }).join('');

    $('week-history').innerHTML = rows;
    $('log-summary-stat').textContent = `累计记录 ${totalDoneSetsAll} 个正式组`;

    // 动作重量趋势与参考
    const weightEntries = Object.entries(state.lastWeights)
      .filter(([id]) => DATA.moveMap[id])
      .sort((a, b) => (b[1].week || '').localeCompare(a[1].week || ''));

    $('weight-board').innerHTML = weightEntries.length ? weightEntries.map(([id, info]) => {
      const mv = DATA.moveMap[id];
      const hist = Array.isArray(info.history) ? info.history : [];
      const trendWeights = hist.map(h => h.weight);
      const trendText = trendWeights.length > 1
        ? `趋势：${trendWeights.join(' → ')} kg`
        : `记录于 ${info.week}`;
      const modeBadge = info.modeUnknown
        ? '<span class="tag tag-reps-hint" title="历史记录未保存训练档位，不自动猜测达标">档位未知</span>'
        : (info.mode === 'm30' ? '<span class="tag">30′档</span>' : '');
      return `<div class="weight-row">
        <div class="weight-row-main">
          <div class="weight-row-title">
            <span>${esc(mv.name)}</span>
            ${modeBadge}
            ${info.hitTarget ? '<span class="tag tag-overload">可加片</span>' : ''}
          </div>
          <span class="weight-row-trend">${esc(trendText)}</span>
        </div>
        <div class="weight-row-right">
          <span class="weight-row-val">${esc(info.weight)} kg</span>
          ${info.repsSummary ? `<span class="weight-row-reps">${esc(info.repsSummary)} 次</span>` : `<span class="weight-row-reps">${esc(info.week)}</span>`}
        </div>
      </div>`;
    }).join('') : '<p style="margin:6px 0;color:var(--ink-muted);font-size:0.86rem;">尚未记录重量。在课表中填一次重量与每组次数，这里会自动生成趋势与加重判断。</p>';

    $('rules-grid').innerHTML = DATA.rules.map(r => `
      <article class="rule-card">
        <span class="rule-num">RULE ${r.code}</span>
        <h4>${esc(r.title)}</h4>
        <p>${esc(r.body)}</p>
      </article>
    `).join('');

    const snapPanel = $('snapshots-panel');
    if (snapPanel) {
      const snaps = cloudSnapshots.length ? cloudSnapshots : (window.GaryNotionSync?.getTrainingSnapshots?.() || []);
      const curRev = cloudRev != null ? cloudRev : window.GaryNotionSync?.getTrainingRev?.();
      if (!IS_SINGLE_FILE && cloudAuth.authorized) {
        snapPanel.hidden = false;
        $('snapshots-rev-label').textContent = curRev != null ? `当前云端版本 v${curRev}` : '云端已连接';
        $('snapshots-list').innerHTML = snaps.length ? snaps.map(sn => {
          const dt = sn.createdAt ? new Date(sn.createdAt) : null;
          const timeStr = dt && !Number.isNaN(dt.getTime())
            ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(dt)
            : (sn.createdAt || '');
          const reasonLabel = sn.reason === 'pre-rollback'
            ? '回滚前自动备份'
            : (sn.dayKey ? `${sn.dayKey} 每日快照` : '自动保存快照');
          return `<div class="snapshot-row">
            <div class="snapshot-meta">
              <span class="snapshot-title">v${sn.rev} · ${esc(timeStr)}</span>
              <span class="snapshot-sub">${esc(reasonLabel)} · ${sn.summaryWeeks} 周 / 累计 ${sn.summarySets} 组</span>
            </div>
            <button type="button" class="btn-outline btn-sm" data-rollback-snapshot="${esc(sn.id)}" data-snapshot-rev="${sn.rev}">恢复此快照</button>
          </div>`;
        }).join('') : '<p style="margin:4px 0 0;color:var(--ink-muted);font-size:0.84rem;">云端会按北京时间保留最近 5 天的每日初始快照。</p>';
      } else if (!IS_SINGLE_FILE) {
        snapPanel.hidden = false;
        $('snapshots-rev-label').textContent = '需登录云端';
        $('snapshots-list').innerHTML = '<p style="margin:4px 0 0;color:var(--ink-muted);font-size:0.84rem;">使用右下角本人 Google 账号登录后，即可查看并一键恢复最近 5 天的云端每日快照。</p>';
      } else {
        snapPanel.hidden = true;
      }
    }

    if (IS_SINGLE_FILE) {
      $('btn-offline-download').hidden = true;
      $('cache-detail').textContent = `单文件离线版 · ${TOTAL_FRAMES} 帧已内嵌`;
    }
  }

  /* ── 原地弹出示范抽屉（支持点图/滑图/循环播/原地换动作） ── */
  const drawer = {
    open: false,
    moveId: null,
    slotId: null,
    frameIdx: 0,
    playTimer: null,
    touchStartX: 0
  };

  function stopDrawerPlay() {
    if (drawer.playTimer) {
      clearInterval(drawer.playTimer);
      drawer.playTimer = null;
    }
    const btn = $('btn-play-frames');
    if (btn) btn.textContent = '循环演示';
  }

  function renderDrawerFrame() {
    const move = DATA.moveMap[drawer.moveId];
    if (!move) return;
    const total = move.frames.length;
    const idx = ((drawer.frameIdx % total) + total) % total;
    drawer.frameIdx = idx;

    const img = $('plate-img');
    img.src = mediaSrc(move.frames[idx]);
    img.alt = `${move.name} · ${move.frameLabels[idx] || `第 ${idx + 1} 帧`}`;
    $('plate-badge').textContent = `${String(idx + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')} · ${move.frameLabels[idx] || ''}`;

    $('frame-pills').innerHTML = move.frames.map((_, i) =>
      `<button type="button" class="frame-pill" data-frame-idx="${i}" aria-pressed="${i === idx}">${String(i + 1).padStart(2, '0')} ${esc(move.frameLabels[i] || `帧 ${i + 1}`)}</button>`
    ).join('');
  }

  function openDemoDrawer(moveId, slotId = null, scrollToSwap = false) {
    const move = DATA.moveMap[moveId];
    if (!move) return;

    stopDrawerPlay();
    drawer.open = true;
    drawer.moveId = moveId;
    drawer.slotId = slotId;
    drawer.frameIdx = 0;

    $('drawer-meta').textContent = `${move.part} · ${move.pattern} · ${move.equipment}`;
    $('drawer-title').textContent = move.name;
    $('drawer-en').textContent = move.en;
    $('drawer-cue').textContent = move.cue;
    $('drawer-steps').innerHTML = move.steps.map(s => `<li>${esc(s)}</li>`).join('');
    $('drawer-tempo').textContent = `节奏：${move.tempo}`;
    $('drawer-mistake').innerHTML = `<strong>常见错误：</strong>${esc(move.mistake)}`;

    const noteEl = $('drawer-note');
    if (move.note) {
      noteEl.hidden = false;
      noteEl.textContent = move.note;
    } else {
      noteEl.hidden = true;
    }

    const swapBox = $('drawer-swap');
    const addWrap = $('drawer-add-wrap');
    if (slotId) {
      const session = getSession(state.activeSession);
      const slot = session.slots.find(s => s.slotId === slotId);
      const weekData = state.weeks[state.activeWeek] || {};
      const isSwapped = Boolean(slot && weekData.swaps?.[slotId] && weekData.swaps[slotId] !== slot.moveId);

      swapBox.hidden = false;
      addWrap.hidden = true;
      $('btn-restore-slot').hidden = !isSwapped;
      const anyLabel = $('swap-any-label');
      if (anyLabel) anyLabel.textContent = `或从全部 ${DATA.moves.length} 个动作中指定`;

      const candIds = [];
      const addCand = id => {
        if (id && id !== moveId && DATA.moveMap[id] && !candIds.includes(id)) candIds.push(id);
      };
      if (slot) {
        addCand(slot.moveId);
        (slot.alts || []).forEach(addCand);
      }
      (move.alts || []).forEach(addCand);

      $('swap-chips').innerHTML = candIds.map(cid => {
        const cm = DATA.moveMap[cid];
        const isOrig = slot && cid === slot.moveId;
        return `<button type="button" class="swap-option" data-apply-swap="${cid}">
          <img src="${mediaSrc(cm.frames[0])}" alt="${esc(cm.name)}" decoding="async">
          <span>
            <strong>${esc(cm.name)}${isOrig ? '（原默认）' : ''}</strong>
            <small>${esc(cm.equipment)} · ${esc(cm.pattern)}</small>
          </span>
          <span class="swap-go">替换 →</span>
        </button>`;
      }).join('');

      const opts = ['<option value="">选择任意动作替换此槽位…</option>'];
      for (const part of DATA.parts) {
        const list = DATA.moves.filter(m => m.part === part && m.id !== moveId);
        if (!list.length) continue;
        opts.push(`<optgroup label="${esc(part)}">${list.map(m => `<option value="${m.id}">${esc(m.name)}（${esc(m.equipment)}）</option>`).join('')}</optgroup>`);
      }
      $('swap-any-select').innerHTML = opts.join('');
    } else {
      swapBox.hidden = true;
      addWrap.hidden = false;
      const curSession = getSession(state.activeSession);
      $('btn-drawer-add-to-session').textContent = `加入当前课表（${curSession.title}）`;
    }

    $('drawer-credit').innerHTML = move.source === 'wg'
      ? `图示来源：<a href="${esc(move.sourceUrl)}" target="_blank" rel="noopener">Workout Guide / Everkinetic</a> · CC BY-SA 4.0（纸底炭墨线适配）`
      : '图示来源：本手册足踝专项配套线稿';

    renderDrawerFrame();

    $('drawer-backdrop').hidden = false;
    $('demo-drawer').hidden = false;
    document.body.classList.add('drawer-open');
    $('drawer-body').scrollTop = 0;

    if (scrollToSwap && !swapBox.hidden) {
      requestAnimationFrame(() => swapBox.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
  }

  function closeDemoDrawer() {
    if (!drawer.open) return;
    stopDrawerPlay();
    drawer.open = false;
    $('drawer-backdrop').hidden = true;
    $('demo-drawer').hidden = true;
    document.body.classList.remove('drawer-open');
  }

  function applySwap(slotId, targetMoveId) {
    if (!DATA.moveMap[targetMoveId]) return;
    const nowIso = new Date().toISOString();
    const w = ensureWeek(state.activeWeek);
    const session = getSession(state.activeSession);
    const baseSlot = session.slots.find(s => s.slotId === slotId);
    if (baseSlot && baseSlot.moveId === targetMoveId) {
      CORE.recordSwapChange(w, slotId, null, nowIso);
    } else {
      CORE.recordSwapChange(w, slotId, targetMoveId, nowIso);
    }
    const extras = w.extras[session.id] || [];
    const extraMatch = extras.find(e => e.slotId === slotId);
    if (extraMatch) {
      extraMatch.moveId = targetMoveId;
      extraMatch.updatedAt = nowIso;
    }

    recomputeAllMoveStats();
    saveState();
    renderWorkout();
    showToast(`已替换为：${DATA.moveMap[targetMoveId].name}`);
    if (drawer.open && drawer.slotId === slotId) {
      openDemoDrawer(targetMoveId, slotId, false);
    }
  }

  /* ── 临时加动作弹窗 ── */
  function openPickerModal() {
    $('picker-search').value = '';
    renderPickerList();
    $('picker-backdrop').hidden = false;
    $('picker-modal').hidden = false;
    $('picker-search').focus();
  }

  function closePickerModal() {
    $('picker-backdrop').hidden = true;
    $('picker-modal').hidden = true;
  }

  function renderPickerList() {
    const q = $('picker-search').value.trim().toLowerCase();
    const list = DATA.moves.filter(m => !q || [m.name, m.en, m.part, m.pattern, m.equipment].some(f => f.toLowerCase().includes(q)));
    $('picker-list').innerHTML = list.map(m => `
      <button type="button" class="swap-option" data-pick-move="${m.id}">
        <img src="${mediaSrc(m.frames[0])}" alt="${esc(m.name)}" decoding="async">
        <span>
          <strong>${esc(m.name)}</strong>
          <small>${esc(m.part)} · ${esc(m.equipment)} · ${esc(m.pattern)}</small>
        </span>
        <span class="swap-go">+ 加入</span>
      </button>
    `).join('') || '<p style="color:var(--ink-muted);padding:12px;">没有匹配的动作。</p>';
  }

  function addExtraToSession(moveId, blockId) {
    const move = DATA.moveMap[moveId];
    if (!move) return;
    const nowIso = new Date().toISOString();
    const w = ensureWeek(state.activeWeek);
    const sid = state.activeSession;
    const isFootOrCore = move.part === '足踝' || move.part === '核心';
    CORE.recordExtraAdd(w, sid, {
      slotId: `ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      block: blockId || (isFootOrCore ? 'finisher' : 'accessory'),
      moveId,
      sets: isFootOrCore ? 2 : 3,
      reps: isFootOrCore ? '12–15 次' : '8–12 次',
      rest: isFootOrCore ? 60 : 90,
      rir: '2',
      updatedAt: nowIso
    }, nowIso);
    saveState();
    renderWorkout();
    showToast(`已将「${move.name}」加入${getSession(sid).title}`);
  }

  /* ── JSON 导出与导入（兼容 V3 / V2 完整备份 + V1 旧版当周勾选） ── */
  function exportBackup() {
    const payload = {
      schema: 'gary-strength-v3',
      exportedAt: new Date().toISOString(),
      split: state.split,
      mode: state.mode,
      autoTimer: state.autoTimer,
      timerSound: state.timerSound,
      weeks: state.weeks,
      lastWeights: state.lastWeights
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gary-strength-v3-backup-${CURRENT_WEEK}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupStatus('已导出 V3 完整备份（含分化偏好、全部历史周次、每组次数与重量趋势）。', false);
  }

  function setBackupStatus(msg, isError) {
    const el = $('backup-status');
    el.textContent = msg;
    el.className = isError ? 'status-msg is-error' : 'status-msg';
  }

  function importV1Checklist(data) {
    const parts = String(data.week).split('-').map(Number);
    const targetWeek = parts.length === 3 ? isoWeekFromDate(new Date(parts[0], parts[1] - 1, parts[2])) : CURRENT_WEEK;
    const w = ensureWeek(targetWeek);
    const v1Map = {
      '0-1': 'la-p1', '0-2': 'la-p2', '0-3': 'la-a1', '0-4': 'la-a2', '0-5': 'la-f1',
      '1-1': 'ua-p1', '1-2': 'ua-p2', '1-3': 'ua-a1', '1-4': 'ua-a2', '1-5': 'ua-a3', '1-6': 'ua-f1',
      '2-1': 'lb-p1', '2-2': 'lb-p2', '2-3': 'lb-a1', '2-4': 'lb-a2', '2-5': 'lb-f1',
      '3-1': 'ub-p1', '3-2': 'ub-p2', '3-3': 'ub-a1', '3-4': 'ub-a2', '3-5': 'ub-a3', '3-6': 'ub-f1'
    };
    let count = 0;
    for (const [k, done] of Object.entries(data.completion || {})) {
      if (!done || !v1Map[k]) continue;
      const slotId = v1Map[k];
      const session = DATA.sessions.find(s => s.slots.some(sl => sl.slotId === slotId));
      const slot = session?.slots.find(sl => sl.slotId === slotId);
      if (slot) {
        w.sets[slotId] = Array(slot.m45.sets).fill(true);
        count += 1;
      }
    }
    state.activeWeek = targetWeek;
    recomputeAllMoveStats();
    saveState();
    renderWorkout();
    renderLogView();
    setBackupStatus(`已兼容导入 V1 勾选备份（${targetWeek}，共迁入 ${count} 项已完成动作）。`, false);
  }

  async function handleImportFile(file) {
    try {
      if (file.size > 2 * 1024 * 1024) throw Error('文件过大，请选择本看板导出的 JSON 备份。');
      const data = JSON.parse(await file.text());
      if (data && (data.schema === 'gary-strength-v3' || data.schema === 'gary-strength-v2') && data.weeks && typeof data.weeks === 'object') {
        for (const [wk, val] of Object.entries(data.weeks)) {
          state.weeks[wk] = mergeWeekRecord(state.weeks[wk], val, false);
        }
        if (data.split === 'bodypart' || data.split === 'upper-lower') state.split = data.split;
        if (data.mode === 'm30' || data.mode === 'm45') state.mode = data.mode;
        recomputeAllMoveStats();
        saveState();
        renderWorkout();
        renderLogView();
        setBackupStatus(`已导入备份并合并 ${Object.keys(data.weeks).length} 周记录。`, false);
        return;
      }
      if (data && typeof data.week === 'string' && data.completion && typeof data.completion === 'object') {
        importV1Checklist(data);
        return;
      }
      throw Error('未识别的备份格式，请确认是力量训练看板导出的 JSON。');
    } catch (err) {
      setBackupStatus(err instanceof SyntaxError ? 'JSON 格式无效，无法读取。' : err.message, true);
    }
  }

  /* ── 离线状态与 Service Worker 注册 ── */
  function updateOfflineBadge(mode, text) {
    const pill = $('offline-pill');
    const lbl = $('offline-label');
    const detail = $('cache-detail');
    pill.dataset.state = mode;
    lbl.textContent = text;
    if (detail) detail.textContent = text;
  }

  function initOfflineLayer() {
    if (IS_SINGLE_FILE) {
      updateOfflineBadge('ready', '单文件离线版');
      return;
    }
    if (location.protocol === 'file:') {
      updateOfflineBadge('ready', '本地离线直开');
      return;
    }
    if (!navigator.onLine) {
      updateOfflineBadge('offline', '断网离线运行中');
    }

    window.addEventListener('online', () => updateOfflineBadge('ready', '离线缓存已就绪'));
    window.addEventListener('offline', () => updateOfflineBadge('offline', '断网离线运行中'));

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
        const refreshBtn = $('btn-refresh-cache');
        if (refreshBtn) {
          refreshBtn.hidden = false;
          refreshBtn.addEventListener('click', async () => {
            try {
              await reg.update();
              showToast('已检查并刷新离线缓存');
            } catch {
              showToast('当前离线，继续使用本地缓存');
            }
          });
        }
        if (navigator.serviceWorker.controller || reg.active) {
          updateOfflineBadge(navigator.onLine ? 'ready' : 'offline', navigator.onLine ? '离线缓存已就绪' : '断网离线运行中');
        } else {
          updateOfflineBadge('syncing', '正在缓存动作图…');
          navigator.serviceWorker.ready.then(() => {
            updateOfflineBadge(navigator.onLine ? 'ready' : 'offline', navigator.onLine ? '离线缓存已就绪' : '断网离线运行中');
          });
        }
      }).catch(() => {
        updateOfflineBadge('ready', '在线模式');
      });
    } else {
      updateOfflineBadge('ready', '在线模式');
    }
  }

  function initCloudSync() {
    if (IS_SINGLE_FILE || !window.GaryNotionSync) return;
    window.GaryNotionSync.register('training', {
      onLiveState: payload => {
        applyRemoteTrainingState(payload);
      },
      onConflict: conflictPayload => handleTrainingConflict(conflictPayload),
      onRollback: result => {
        handleTrainingRollback(result);
      },
      onAuthChange: status => {
        cloudAuth = status || cloudAuth;
        if (state.activeView === 'log') renderLogView();
      },
      onSynced: ({ result } = {}) => {
        syncCloudMetaFromPayload(result);
        if (state.activeView === 'log') renderLogView();
      }
    });
  }

  /* ── 事件绑定 ── */
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  document.querySelectorAll('.split-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextSplit = btn.dataset.split === 'upper-lower' ? 'upper-lower' : 'bodypart';
      if (state.split === nextSplit) return;
      state.split = nextSplit;
      const visibleIds = getSplitConfig(nextSplit).sessionIds;
      if (!visibleIds.includes(state.activeSession)) {
        state.activeSession = visibleIds[0];
      }
      saveState();
      renderWorkout();
      showToast(`已切换为：${getSplitConfig(nextSplit).name}`);
    });
  });

  $('session-tabs').addEventListener('click', e => {
    const tab = e.target.closest('[data-session]');
    if (!tab) return;
    state.activeSession = tab.dataset.session;
    saveState();
    renderWorkout();
  });

  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      saveState();
      renderWorkout();
    });
  });

  $('week-prev').addEventListener('click', () => {
    state.activeWeek = shiftIsoWeek(state.activeWeek, -1);
    renderWorkout();
  });
  $('week-next').addEventListener('click', () => {
    state.activeWeek = shiftIsoWeek(state.activeWeek, 1);
    renderWorkout();
  });
  $('week-current').addEventListener('click', () => {
    if (state.activeWeek !== CURRENT_WEEK) {
      state.activeWeek = CURRENT_WEEK;
      renderWorkout();
      showToast('已回到本周');
    }
  });

  $('workout-ledger').addEventListener('click', e => {
    const demoBtn = e.target.closest('[data-open-demo]');
    if (demoBtn) {
      openDemoDrawer(demoBtn.dataset.openDemo, demoBtn.dataset.demoSlot || null, false);
      return;
    }

    const swapBtn = e.target.closest('[data-open-swap]');
    if (swapBtn) {
      openDemoDrawer(swapBtn.dataset.openSwap, swapBtn.dataset.demoSlot || null, true);
      return;
    }

    const restoreBtn = e.target.closest('[data-restore-default]');
    if (restoreBtn) {
      const sid = restoreBtn.dataset.restoreDefault;
      const w = ensureWeek(state.activeWeek);
      CORE.recordSwapChange(w, sid, null);
      recomputeAllMoveStats();
      saveState();
      renderWorkout();
      showToast('已恢复该项默认动作');
      return;
    }

    const rmBtn = e.target.closest('[data-remove-extra]');
    if (rmBtn) {
      const sid = rmBtn.dataset.removeExtra;
      const w = ensureWeek(state.activeWeek);
      CORE.recordExtraDelete(w, state.activeSession, sid);
      recomputeAllMoveStats();
      saveState();
      renderWorkout();
      showToast('已移出该项加菜动作');
      return;
    }

    const reomitBtn = e.target.closest('[data-reomit]');
    if (reomitBtn) {
      const w = ensureWeek(state.activeWeek);
      CORE.recordRestoredChange(w, reomitBtn.dataset.reomit, false);
      saveState();
      renderWorkout();
      return;
    }

    // 一键记满本动作全部组的上限次数并打勾
    const fillBtn = e.target.closest('[data-fill-reps]');
    if (fillBtn) {
      const nowIso = new Date().toISOString();
      const slotId = fillBtn.dataset.fillReps;
      const moveId = fillBtn.dataset.moveId;
      const setsCount = Number(fillBtn.dataset.sets) || 3;
      const upper = String(fillBtn.dataset.upper || '');
      const w = ensureWeek(state.activeWeek);
      stampSlotTarget(w, state.activeSession, slotId, state.mode, nowIso);
      stampSlotDate(w, slotId, nowIso);
      for (let i = 0; i < setsCount; i++) {
        CORE.recordSetChange(w, slotId, i, true, setsCount, nowIso);
        CORE.recordRepChange(w, slotId, i, upper, setsCount, nowIso);
      }
      recomputeMoveStats(moveId);
      saveState();
      renderWorkout();
      showToast(`已记录全部 ${setsCount} 组 × ${upper} 次`);
      return;
    }

    // 按组圆点打卡
    const dot = e.target.closest('.set-dot');
    if (dot) {
      const nowIso = new Date().toISOString();
      const slotId = dot.dataset.slot;
      const setIdx = Number(dot.dataset.set);
      const w = ensureWeek(state.activeWeek);
      const row = dot.closest('.ex-row');
      const totalDots = row.querySelectorAll('.set-dot').length;
      const arr = getSetChecks(state.activeWeek, slotId, totalDots);
      const nextVal = !arr[setIdx];
      stampSlotTarget(w, state.activeSession, slotId, state.mode, nowIso);
      if (nextVal) stampSlotDate(w, slotId, nowIso);
      CORE.recordSetChange(w, slotId, setIdx, nextVal, totalDots, nowIso);

      const moveId = row.dataset.moveId;
      if (moveId) recomputeMoveStats(moveId);

      saveState();
      renderWorkout();

      if (nextVal && state.autoTimer) {
        startRestTimer(Number(dot.dataset.rest) || 90, dot.dataset.moveName);
      }
      return;
    }

    const clearDateBtn = e.target.closest('[data-clear-date-slot]');
    if (clearDateBtn) {
      const slotId = clearDateBtn.dataset.clearDateSlot;
      const w = ensureWeek(state.activeWeek);
      CORE.recordScalarField(w, 'dates', slotId, '');
      saveState();
      renderWorkout();
      showToast('已清空该动作记录日期');
      return;
    }

    const restBtn = e.target.closest('[data-start-rest]');
    if (restBtn) {
      startRestTimer(Number(restBtn.dataset.startRest) || 90, restBtn.dataset.restName);
      return;
    }

    const noteBtn = e.target.closest('[data-toggle-note]');
    if (noteBtn) {
      const slotId = noteBtn.dataset.toggleNote;
      if (openNoteSlots.has(slotId)) openNoteSlots.delete(slotId);
      else openNoteSlots.add(slotId);
      renderWorkout();
      const input = document.querySelector(`[data-note-slot="${slotId}"]`);
      if (input && openNoteSlots.has(slotId)) input.focus();
    }
  });

  function handleLedgerFieldUpdate(e) {
    const rInput = e.target.closest('[data-rep-slot]');
    if (rInput) {
      const nowIso = new Date().toISOString();
      const slotId = rInput.dataset.repSlot;
      const setIdx = Number(rInput.dataset.repSet);
      const moveId = rInput.dataset.moveId;
      const upper = Number(rInput.dataset.upper) || 0;
      const row = rInput.closest('.ex-row');
      const totalDots = row ? row.querySelectorAll('.set-dot').length : (setIdx + 1);
      const w = ensureWeek(state.activeWeek);
      const cleanVal = normalizeRepValue(rInput.value);
      stampSlotTarget(w, state.activeSession, slotId, state.mode, nowIso);
      CORE.recordRepChange(w, slotId, setIdx, cleanVal, totalDots, nowIso);

      const num = Number(cleanVal);
      rInput.classList.toggle('is-hit', upper > 0 && Number.isFinite(num) && num >= upper);

      // 输入有效次数时自动勾选对应组（保持输入焦点不重绘整行）
      if (cleanVal) {
        stampSlotDate(w, slotId, nowIso);
        const checks = getSetChecks(state.activeWeek, slotId, totalDots);
        if (!checks[setIdx]) {
          CORE.recordSetChange(w, slotId, setIdx, true, totalDots, nowIso);
          const dotBtn = row?.querySelector(`.set-dot[data-set="${setIdx}"]`);
          if (dotBtn) {
            dotBtn.setAttribute('aria-pressed', 'true');
            dotBtn.textContent = '✓';
          }
        }
      }

      if (moveId) recomputeMoveStats(moveId);
      refreshRowOverloadBadge(row, slotId, moveId);
      saveState();
      return;
    }

    const wInput = e.target.closest('[data-weight-slot]');
    if (wInput) {
      const nowIso = new Date().toISOString();
      const slotId = wInput.dataset.weightSlot;
      const moveId = wInput.dataset.moveId;
      const w = ensureWeek(state.activeWeek);
      const val = wInput.value.trim();
      if (val) stampSlotTarget(w, state.activeSession, slotId, state.mode, nowIso);
      CORE.recordScalarField(w, 'weights', slotId, val, nowIso);
      recomputeMoveStats(moveId);
      const lastW = state.lastWeights[moveId];
      wInput.placeholder = lastW ? `上次 ${lastW.weight}` : '参考';
      refreshRowOverloadBadge(wInput.closest('.ex-row'), slotId, moveId);
      saveState();
      return;
    }

    const dInput = e.target.closest('[data-date-slot]');
    if (dInput) {
      const slotId = dInput.dataset.dateSlot;
      const w = ensureWeek(state.activeWeek);
      CORE.recordScalarField(w, 'dates', slotId, dInput.value || '');
      saveState();
      renderWorkout();
      return;
    }

    const nInput = e.target.closest('[data-note-slot]');
    if (nInput) {
      const w = ensureWeek(state.activeWeek);
      CORE.recordScalarField(w, 'notes', nInput.dataset.noteSlot, nInput.value.trim());
      saveState();
    }
  }

  $('workout-ledger').addEventListener('input', handleLedgerFieldUpdate);
  $('workout-ledger').addEventListener('change', handleLedgerFieldUpdate);

  $('omitted-bar').addEventListener('click', e => {
    if (e.target.id === 'btn-switch-m45') {
      state.mode = 'm45';
      saveState();
      renderWorkout();
      return;
    }
    const restoreOmitted = e.target.closest('[data-restore-omitted]');
    if (restoreOmitted) {
      const w = ensureWeek(state.activeWeek);
      CORE.recordRestoredChange(w, restoreOmitted.dataset.restoreOmitted, true);
      saveState();
      renderWorkout();
      showToast('已临时加回本课');
    }
  });

  $('btn-add-extra').addEventListener('click', openPickerModal);
  $('btn-reset-swaps').addEventListener('click', () => {
    const nowIso = new Date().toISOString();
    const w = ensureWeek(state.activeWeek);
    const session = getSession(state.activeSession);
    session.slots.forEach(s => {
      if (w.swaps[s.slotId]) CORE.recordSwapChange(w, s.slotId, null, nowIso);
      if (w.restored[s.slotId]) CORE.recordRestoredChange(w, s.slotId, false, nowIso);
    });
    for (const ex of (w.extras[session.id] || []).slice()) {
      CORE.recordExtraDelete(w, session.id, ex.slotId, nowIso);
    }
    recomputeAllMoveStats();
    saveState();
    renderWorkout();
    showToast('已恢复本课默认动作组合');
  });

  $('auto-timer-toggle').addEventListener('change', e => {
    state.autoTimer = e.target.checked;
    saveState();
    showToast(state.autoTimer ? '已开启：打完一组自动计时' : '已关闭自动计时');
  });
  $('btn-print-day').addEventListener('click', () => window.print());

  /* ── 动作图鉴交互 ── */
  $('lib-search').addEventListener('input', e => {
    libFilter.query = e.target.value;
    renderLibrary();
  });
  $('part-filters').addEventListener('click', e => {
    const chip = e.target.closest('[data-part]');
    if (!chip) return;
    libFilter.part = chip.dataset.part;
    renderLibrary();
  });
  $('equip-filters').addEventListener('click', e => {
    const chip = e.target.closest('[data-equip]');
    if (!chip) return;
    libFilter.equipment = chip.dataset.equip;
    renderLibrary();
  });
  $('library-grid').addEventListener('click', e => {
    const card = e.target.closest('[data-open-demo]');
    if (card) openDemoDrawer(card.dataset.openDemo, null, false);
  });

  /* ── 周记录与备份交互 ── */
  $('week-history').addEventListener('click', e => {
    const row = e.target.closest('[data-jump-week]');
    if (!row) return;
    state.activeWeek = row.dataset.jumpWeek;
    setView('workout');
    showToast(`已切换到 ${state.activeWeek}`);
  });
  $('snapshots-list')?.addEventListener('click', async e => {
    const btn = e.target.closest('[data-rollback-snapshot]');
    if (!btn || !window.GaryNotionSync?.rollbackTrainingSnapshot) return;
    const snapId = btn.dataset.rollbackSnapshot;
    const rev = btn.dataset.snapshotRev || '';
    if (!window.confirm(`确认恢复到云端历史快照 v${rev}？当前记录也会先自动留存为一份快照。`)) return;
    btn.disabled = true;
    try {
      await window.GaryNotionSync.rollbackTrainingSnapshot(snapId);
    } catch (err) {
      showToast(err?.message || '恢复快照失败，请稍后重试');
      btn.disabled = false;
    }
  });
  $('btn-export').addEventListener('click', exportBackup);
  $('btn-import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f) handleImportFile(f);
  });

  /* ── 示范抽屉交互 ── */
  $('drawer-close').addEventListener('click', closeDemoDrawer);
  $('drawer-backdrop').addEventListener('click', closeDemoDrawer);

  $('plate-stage').addEventListener('click', () => {
    stopDrawerPlay();
    drawer.frameIdx += 1;
    renderDrawerFrame();
  });
  $('plate-stage').addEventListener('touchstart', e => {
    drawer.touchStartX = e.changedTouches[0].clientX;
  }, { passive: true });
  $('plate-stage').addEventListener('touchend', e => {
    const dx = e.changedTouches[0].clientX - drawer.touchStartX;
    if (Math.abs(dx) > 36) {
      stopDrawerPlay();
      drawer.frameIdx += dx < 0 ? 1 : -1;
      renderDrawerFrame();
    }
  }, { passive: true });

  $('frame-pills').addEventListener('click', e => {
    const btn = e.target.closest('[data-frame-idx]');
    if (!btn) return;
    stopDrawerPlay();
    drawer.frameIdx = Number(btn.dataset.frameIdx);
    renderDrawerFrame();
  });

  $('btn-play-frames').addEventListener('click', () => {
    if (drawer.playTimer) {
      stopDrawerPlay();
      return;
    }
    $('btn-play-frames').textContent = '暂停演示';
    drawer.frameIdx += 1;
    renderDrawerFrame();
    drawer.playTimer = setInterval(() => {
      drawer.frameIdx += 1;
      renderDrawerFrame();
    }, 950);
  });

  $('swap-chips').addEventListener('click', e => {
    const btn = e.target.closest('[data-apply-swap]');
    if (btn && drawer.slotId) applySwap(drawer.slotId, btn.dataset.applySwap);
  });
  $('swap-any-select').addEventListener('change', e => {
    if (e.target.value && drawer.slotId) applySwap(drawer.slotId, e.target.value);
  });
  $('btn-restore-slot').addEventListener('click', () => {
    if (!drawer.slotId) return;
    const session = getSession(state.activeSession);
    const slot = session.slots.find(s => s.slotId === drawer.slotId);
    if (slot) applySwap(drawer.slotId, slot.moveId);
  });
  $('btn-drawer-add-to-session').addEventListener('click', () => {
    if (!drawer.moveId) return;
    addExtraToSession(drawer.moveId);
    closeDemoDrawer();
    setView('workout');
  });

  /* ── 临时加动作弹窗交互 ── */
  $('picker-close').addEventListener('click', closePickerModal);
  $('picker-backdrop').addEventListener('click', closePickerModal);
  $('picker-search').addEventListener('input', renderPickerList);
  $('picker-list').addEventListener('click', e => {
    const btn = e.target.closest('[data-pick-move]');
    if (!btn) return;
    addExtraToSession(btn.dataset.pickMove, $('picker-block').value);
    closePickerModal();
  });

  /* ── 计时器控制 ── */
  $('timer-minus').addEventListener('click', () => adjustTimer(-15));
  $('timer-plus').addEventListener('click', () => adjustTimer(15));
  $('timer-sound').addEventListener('click', () => {
    state.timerSound = !state.timerSound;
    saveState();
    $('timer-sound').setAttribute('aria-pressed', String(state.timerSound));
    $('timer-sound').textContent = state.timerSound ? '有声' : '静音';
  });
  $('timer-close').addEventListener('click', stopRestTimer);

  /* ── 键盘快捷键与页面切后台保护 ── */
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (!$('picker-modal').hidden) closePickerModal();
      else if (drawer.open) closeDemoDrawer();
    } else if (drawer.open && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      stopDrawerPlay();
      drawer.frameIdx += e.key === 'ArrowRight' ? 1 : -1;
      renderDrawerFrame();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopDrawerPlay();
  });

  /* ── 启动 ── */
  recomputeAllMoveStats();
  initOfflineLayer();
  initCloudSync();
  setView('workout');
})();
