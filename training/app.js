(function () {
  'use strict';

  const DATA = window.TRAINING_V2;
  const CORE = window.TrainingStateCore;
  if (!DATA || !CORE) return;

  const STORAGE_KEY = 'gary-strength-v2';
  const IS_SINGLE_FILE = Boolean(window.TRAINING_OFFLINE_SINGLEFILE);
  const INLINE_MEDIA = window.TRAINING_INLINE_MEDIA || null;
  const TOTAL_FRAMES = DATA.moves.reduce((sum, m) => sum + (m.frames ? m.frames.length : 0), 0);

  const SESSION_TO_TAG = {
    chest: '胸',
    back: '背',
    shoulders: '肩',
    arms: '二头三头',
    'lower-a': '下肢 A',
    'lower-b': '下肢 B',
    'upper-a': '上肢 A',
    'upper-b': '上肢 B',
    'foot-ankle': '足踝稳定',
  };

  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);

  function mediaSrc(relPath) {
    if (INLINE_MEDIA && INLINE_MEDIA[relPath]) return INLINE_MEDIA[relPath];
    return './' + relPath;
  }

  /* ── ISO 周次与日期工具 ── */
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

  function todayLocalIso() {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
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

  function isBodyweightMove(move) {
    return Boolean(move && move.equipment === '自重');
  }

  function isTimedSlot(slot) {
    const rxText = slot?.rx?.reps || slot?.m45?.reps || slot?.m30?.reps || '';
    return CORE.isTimedPrescription(rxText);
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
      bodyWeightKg: '',
      bodyWeightUpdatedAt: '',
      workoutLogs: {},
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
            bodyWeightKg: CORE.normalizeWeightStr(parsed.bodyWeightKg),
            bodyWeightUpdatedAt: typeof parsed.bodyWeightUpdatedAt === 'string' ? parsed.bodyWeightUpdatedAt : '',
            workoutLogs: CORE.normalizeWorkoutLogs(parsed.workoutLogs),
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
  let draftInputs = new Map(); // slotId -> { weight, reps }
  let editingSet = null; // { slotId, entryId }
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
      bodyWeightKg: CORE.normalizeWeightStr(state.bodyWeightKg),
      bodyWeightUpdatedAt: state.bodyWeightUpdatedAt || '',
      workoutLogs: state.workoutLogs || {},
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
    const move = DATA.moveMap[slot.effectiveMoveId || slot.moveId];
    return CORE.evaluateSlotProgression(w, slot, sessionId, {
      strictRecorded: Boolean(opts.strictRecorded),
      displayMode: opts.displayMode || state.mode,
      isBodyweight: isBodyweightMove(move),
    });
  }

  function getSlotLoggedCount(weekObj, slot) {
    const unit = isTimedSlot(slot) ? 'sec' : 'reps';
    return CORE.getEffectiveSetLogs(weekObj, slot.slotId, { defaultUnit: unit }).length;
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
      const doneCount = getSlotLoggedCount(w, item);
      if (item.block !== 'warmup') {
        workingTotal += item.rx.sets;
        workingDone += doneCount;
        totalSlots += 1;
        if (doneCount >= item.rx.sets && item.rx.sets > 0) doneSlots += 1;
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

  /* ── 跨分化统一统计：重量历史、Top-Set 原则 03、部位组数、连续周数 ── */
  function recomputeMoveStats(moveId) {
    const weekKeys = Object.keys(state.weeks).sort();
    const history = [];
    const move = DATA.moveMap[moveId];

    for (const wk of weekKeys) {
      const w = state.weeks[wk] || normalizeWeekObj({});
      let bestForWeek = null;
      for (const session of DATA.sessions) {
        const recMode = w.sessionModes?.[session.id] || 'm45';
        const { active } = getSessionSlots(session, wk, recMode);
        for (const slot of active) {
          if (slot.effectiveMoveId !== moveId || slot.block === 'warmup') continue;
          const ev = evaluateSlotRule03(wk, slot, session.id, { strictRecorded: true });
          const hasLogs = ev.loggedCount > 0;
          if (!ev.weightVal && !(isBodyweightMove(move) && hasLogs)) continue;
          const lastEntry = ev.setLogs && ev.setLogs.length ? ev.setLogs[ev.setLogs.length - 1] : null;
          bestForWeek = {
            week: wk,
            weight: ev.weightVal,
            repsSummary: ev.repsSummary,
            detailSummary: ev.detailSummary || '',
            lastRep: lastEntry?.reps || '',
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
        detailSummary: latest.detailSummary,
        lastRep: latest.lastRep,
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
        total += getSlotLoggedCount(w, slot);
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
        const done = getSlotLoggedCount(w, slot);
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

  /* ── 按日期聚合全部已记录动作（跨部位 / 跨专项统一结算） ── */
  function collectExercisesForDate(dateIso) {
    const items = [];
    const seenKeys = new Set();
    const weekKeys = Object.keys(state.weeks).sort();

    for (const wk of weekKeys) {
      const w = state.weeks[wk] || normalizeWeekObj({});
      for (const session of DATA.sessions) {
        const { active } = getSessionSlots(session, wk, 'm45');
        for (const slot of active) {
          const move = DATA.moveMap[slot.effectiveMoveId];
          if (!move) continue;
          const unit = isTimedSlot(slot) ? 'sec' : 'reps';
          const allLogs = CORE.getEffectiveSetLogs(w, slot.slotId, { defaultUnit: unit });
          if (!allLogs.length) continue;

          const matched = allLogs.filter(entry => {
            const d = entry.date || w.dates?.[slot.slotId] || '';
            return d === dateIso;
          });
          if (!matched.length) continue;

          const dedupeKey = `${wk}:${slot.slotId}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          let volumeKg = 0;
          let weightedSets = 0;
          const timestamps = [];
          for (const l of matched) {
            if (l.ts) timestamps.push(l.ts);
            const wn = Number(l.weight);
            const rn = Number(l.reps);
            if (l.unit !== 'sec' && Number.isFinite(wn) && wn > 0) {
              weightedSets += 1;
              if (Number.isFinite(rn) && rn > 0) {
                volumeKg += wn * rn;
              }
            }
          }

          items.push({
            key: dedupeKey,
            weekKey: wk,
            sessionId: session.id,
            sessionTitle: session.title,
            tag: SESSION_TO_TAG[session.id] || '自定义',
            slotId: slot.slotId,
            moveId: move.id,
            name: move.name,
            part: move.part,
            equipment: move.equipment,
            block: slot.block,
            isPrimary: slot.block === 'primary',
            volumeKg: Math.round(volumeKg * 10) / 10,
            weightedSets,
            note: (w.notes?.[slot.slotId] || '').trim(),
            timestamps,
            earliestMs: timestamps.length ? Math.min(...timestamps.map(t => Date.parse(t) || Infinity)) : Infinity,
            sets: matched.map(l => ({
              weight: l.weight || '',
              reps: l.reps || '',
              unit: l.unit === 'sec' ? 'sec' : 'reps',
              ts: l.ts || ''
            }))
          });
        }
      }
    }

    items.sort((a, b) => a.earliestMs - b.earliestMs);
    return items;
  }

  function summarizeCollectedExercises(items) {
    let totalSets = 0;
    let totalVolumeKg = 0;
    let primarySets = 0;
    let weightedSets = 0;
    const timestamps = [];
    const tags = [];

    for (const ex of items) {
      totalSets += ex.sets.length;
      totalVolumeKg += ex.volumeKg;
      if (ex.isPrimary) primarySets += ex.sets.length;
      weightedSets += ex.weightedSets;
      for (const ts of ex.timestamps) timestamps.push(ts);
      if (ex.tag && !tags.includes(ex.tag)) tags.push(ex.tag);
    }

    return {
      exerciseCount: items.length,
      totalSets,
      totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
      primarySets,
      weightedSets,
      timestamps,
      tags: tags.length ? tags : ['自定义'],
    };
  }

  function findExistingLogForDate(dateIso) {
    const entries = Object.values(state.workoutLogs || {}).filter(l => l && l.date === dateIso);
    if (!entries.length) return null;
    entries.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return entries[0];
  }

  function formatNotionCopyText(log) {
    const lines = [
      `# ${log.title}`,
      `- 日期：${log.date}｜部位：${(log.tags || []).join(' / ')}`,
      `- 体重：${log.bodyWeightKg ? log.bodyWeightKg + ' kg' : '未填'}｜时长：${log.durationMin || '-'} 分钟｜总组数：${log.totalSets} 组｜总容量：${log.totalVolumeKg.toLocaleString('en-US')} kg（按录入值）`,
      `- 估算消耗：约 ${log.estimatedKcal} kcal${log.kcalMin && log.kcalMax ? `（区间 ${log.kcalMin}–${log.kcalMax}）` : ''}`,
    ];
    if (log.formulaText) lines.push(`- 算式：${log.formulaText}`);
    if (log.note) lines.push(`- 备注：${log.note}`);
    lines.push('', '| 动作 | 部位/器械 | 逐组记录 | 组数 | 容量(kg) |', '| --- | --- | --- | --- | --- |');
    for (const ex of log.exercises || []) {
      const isBw = ex.equipment === '自重';
      const detail = (ex.sets || []).map(s => CORE.formatSetEntryShort(s, isBw)).join(' / ');
      const vol = ex.volumeKg > 0 ? ex.volumeKg.toLocaleString('en-US') : '-';
      lines.push(`| ${ex.name} | ${ex.part}·${ex.equipment} | ${detail} | ${ex.sets.length} 组 | ${vol} |`);
    }
    return lines.join('\n');
  }

  /* ── 云端与本地无损合并 ── */
  function hasAnyDataInState(st) {
    if (!st) return false;
    if (st.bodyWeightKg) return true;
    if (st.workoutLogs && Object.keys(st.workoutLogs).length) return true;
    if (!st.weeks) return false;
    for (const wk of Object.values(st.weeks)) {
      if (!wk) continue;
      if (Object.keys(wk.setLogs || {}).length) return true;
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
    state.bodyWeightKg = CORE.normalizeWeightStr(remote.bodyWeightKg);
    state.bodyWeightUpdatedAt = typeof remote.bodyWeightUpdatedAt === 'string' ? remote.bodyWeightUpdatedAt : '';
    state.workoutLogs = CORE.normalizeWorkoutLogs(remote.workoutLogs);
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
    state.bodyWeightKg = merged.bodyWeightKg || '';
    state.bodyWeightUpdatedAt = merged.bodyWeightUpdatedAt || '';
    state.workoutLogs = merged.workoutLogs || {};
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

    const pickComparable = st => JSON.stringify({
      split: st.split || 'bodypart',
      mode: st.mode || 'm45',
      bodyWeightKg: CORE.normalizeWeightStr(st.bodyWeightKg),
      workoutLogs: CORE.normalizeWorkoutLogs(st.workoutLogs),
      weeks: Object.fromEntries(Object.entries(st.weeks || {}).map(([k, v]) => [k, normalizeWeekObj(v)])),
    });

    const beforeStr = pickComparable(state);
    const remoteStr = pickComparable(remote);

    mergeWithRemoteState(remote, payload.updatedAt);

    const afterStr = pickComparable(state);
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

  function handleTrainingNotionSynced({ log, result } = {}) {
    if (!log || !result || !result.ok) return;
    const logId = log.id || result.logId || log.date;
    const existing = state.workoutLogs[logId] || log;
    state.workoutLogs[logId] = {
      ...existing,
      id: logId,
      notionPageId: result.pageId || existing.notionPageId || '',
      notionUrl: result.url || existing.notionUrl || '',
      notionSyncedAt: result.syncedAt || new Date().toISOString(),
      notionSyncState: 'synced',
      updatedAt: new Date().toISOString(),
    };
    saveState({ sync: true, touchTimestamp: true });
    if (state.activeView === 'workout') renderDailyFinishBar();
    if (state.activeView === 'log') renderLogView();
  }

  /* ── 轻提示 Toast ── */
  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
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
      const label = ev.topWeightVal ? `${esc(ev.topWeightVal)}kg 达标 · 可试加片` : '达标 · 可试进阶';
      return `<span class="tag tag-overload" title="本次最高工作重量已达到目标组数且每组打满次数上限，下次可试最小幅加重">${label}</span>`;
    }
    if (lastW && lastW.hitTarget && (!ev.weightVal || ev.weightVal === lastW.weight)) {
      const wTxt = lastW.weight ? `${esc(lastW.weight)}kg ` : '';
      return `<span class="tag tag-overload" title="上次同重量已全组打满上限，本次可试最小幅加重">上次 ${wTxt}达标 · 可加片</span>`;
    }
    if (ev.needsRepsHint) {
      return '<span class="tag tag-reps-hint" title="补齐最高工作重量每组次数后，自动按原则 03 判定加重">记满次数判加重</span>';
    }
    if (ev.shortRepsHint) {
      return '<span class="tag tag-reps-hint" title="最高工作重量尚未全组打满目标上限，下次稳住当前重量继续冲次数">稳住重量冲上限</span>';
    }
    return '';
  }

  function getDraftForSlot(slot, move, ev, lastW) {
    const existing = draftInputs.get(slot.slotId);
    if (existing) return existing;
    const isTimed = isTimedSlot(slot);
    if (ev.setLogs && ev.setLogs.length > 0) {
      const last = ev.setLogs[ev.setLogs.length - 1];
      return {
        weight: isTimed ? '' : (last.weight || ''),
        reps: last.reps || CORE.parseDefaultRepHint(slot.rx.reps),
      };
    }
    if (lastW && !isTimed) {
      return {
        weight: lastW.weight || '',
        reps: lastW.lastRep || CORE.parseDefaultRepHint(slot.rx.reps),
      };
    }
    return {
      weight: '',
      reps: CORE.parseDefaultRepHint(slot.rx.reps),
    };
  }

  function renderDailyFinishBar() {
    const bar = $('daily-finish-bar');
    if (!bar) return;
    const today = todayLocalIso();
    const collected = collectExercisesForDate(today);
    const sum = summarizeCollectedExercises(collected);
    const existing = findExistingLogForDate(today);

    if (sum.exerciseCount > 0) {
      const volText = sum.totalVolumeKg > 0 ? ` · ${sum.totalVolumeKg.toLocaleString('en-US')} kg（按录入值）` : '';
      const syncedSub = existing
        ? `已结算（约 ${existing.estimatedKcal} kcal · ${existing.notionSyncState === 'synced' ? '已写入 Notion' : (existing.notionSyncState === 'queued' ? 'Notion 待补传' : '仅存本机')}）`
        : '点右侧完成结算，输入当前体重即可估算今日消耗并一键传回 Notion';
      bar.innerHTML = `
        <div class="daily-finish-info">
          <span class="daily-finish-eyebrow">TODAY · ${esc(today)}</span>
          <span class="daily-finish-stats">今日已记 ${sum.exerciseCount} 个动作 · ${sum.totalSets} 组${volText}</span>
          <span class="daily-finish-sub">${esc(syncedSub)}</span>
        </div>
        <div class="daily-finish-actions">
          <button type="button" class="btn-solid btn-accent" id="btn-open-checkout">${existing ? '更新今日结算与 Notion' : '今日训练完成'}</button>
        </div>`;
    } else {
      bar.innerHTML = `
        <div class="daily-finish-info">
          <span class="daily-finish-eyebrow">TODAY · ${esc(today)}</span>
          <span class="daily-finish-stats">今日尚未记录组次</span>
          <span class="daily-finish-sub">每个动作记下「kg × 次」后，可在这里一键完成结算、算消耗并传回 Notion</span>
        </div>
        <div class="daily-finish-actions">
          <button type="button" class="btn-outline" id="btn-open-checkout">结算 / 补录其他日期</button>
        </div>`;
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
      const progText = st.isComplete ? `已满 ${st.workingDone}组` : `${st.workingDone}/${st.workingTotal}组`;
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
          <span class="kpi-lbl">已记/参考组</span>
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

    // 5. 四段积木模块账本（动态逐组 kg × 次）
    const blockHtml = DATA.blocks.map(block => {
      const items = active.filter(item => item.block === block.id);
      if (!items.length) return '';
      const blockLoggedSets = items.reduce((sum, it) => sum + getSlotLoggedCount(weekData, it), 0);
      const blockTargetSets = items.reduce((sum, it) => sum + it.rx.sets, 0);

      const rowsHtml = items.map(item => {
        const move = DATA.moveMap[item.effectiveMoveId];
        if (!move) return '';
        const ev = evaluateSlotRule03(weekKey, item);
        const lastW = state.lastWeights[move.id];
        const isWarmup = item.block === 'warmup';
        const isBw = isBodyweightMove(move);
        const isTimed = isTimedSlot(item);
        const overloadHtml = renderOverloadTagHtml(ev, lastW, isWarmup);
        const userNote = weekData.notes?.[item.slotId] || '';
        const trainedDate = weekData.dates?.[item.slotId] || '';
        const noteExpanded = openNoteSlots.has(item.slotId) || Boolean(userNote);
        const draft = getDraftForSlot(item, move, ev, lastW);
        const loggedSets = ev.setLogs || [];
        const nextSetNum = loggedSets.length + 1;

        const chipsHtml = loggedSets.length
          ? loggedSets.map((entry, idx) => {
            const isEditing = editingSet && editingSet.slotId === item.slotId && editingSet.entryId === entry.id;
            if (isEditing) {
              return `<span class="set-chip is-editing" data-edit-wrap="${esc(entry.id)}">
                <span class="set-chip-idx">#${idx + 1}</span>
                ${!isTimed ? `<input type="text" inputmode="decimal" class="set-chip-edit-input" data-edit-weight value="${esc(entry.weight)}" placeholder="${isBw ? '自重' : 'kg'}" aria-label="编辑重量">` : ''}
                ${!isTimed ? '<span class="composer-x">×</span>' : ''}
                <input type="text" inputmode="numeric" class="set-chip-edit-input is-reps" data-edit-reps value="${esc(entry.reps)}" placeholder="${isTimed ? '秒' : '次'}" aria-label="编辑次数">
                <button type="button" class="set-chip-save" data-save-setlog="${item.slotId}" data-entry-id="${esc(entry.id)}" data-move-id="${move.id}">存</button>
              </span>`;
            }
            const label = CORE.formatSetEntryShort(entry, isBw);
            return `<span class="set-chip">
              <span class="set-chip-idx">#${idx + 1}</span>
              <button type="button" class="set-chip-val" data-edit-setlog="${item.slotId}" data-entry-id="${esc(entry.id)}" title="点击修改这一组">${esc(label)}</button>
              <button type="button" class="set-chip-del" data-del-setlog="${item.slotId}" data-entry-id="${esc(entry.id)}" data-move-id="${move.id}" aria-label="删除第 ${idx + 1} 组">×</button>
            </span>`;
          }).join('')
          : '<div class="set-log-empty">尚未记组 · 在下方填重量与次数点「+ 记一组」</div>';

        const composerHtml = isTimed
          ? `<div class="set-composer" data-composer-slot="${item.slotId}" data-move-id="${move.id}" data-unit="sec">
              <div class="composer-group">
                <input type="text" inputmode="numeric" class="composer-input is-reps" data-draft-reps="${item.slotId}" value="${esc(draft.reps)}" placeholder="30" aria-label="${esc(move.name)} 秒数">
                <span class="composer-unit">秒</span>
              </div>
              <button type="button" class="btn-log-set" data-add-setlog="${item.slotId}" data-move-id="${move.id}" data-rest="${item.rx.rest}" data-move-name="${esc(move.name)}">+ 记第 ${nextSetNum} 组</button>
            </div>`
          : `<div class="set-composer" data-composer-slot="${item.slotId}" data-move-id="${move.id}" data-unit="reps">
              <div class="composer-group">
                <input type="text" inputmode="decimal" class="composer-input" data-draft-weight="${item.slotId}" data-bw="${isBw ? '1' : '0'}" value="${esc(draft.weight)}" placeholder="${isBw ? '自重' : '重量'}" aria-label="${esc(move.name)} 重量(kg)">
                <span class="composer-unit">kg</span>
                <span class="composer-x">×</span>
                <input type="text" inputmode="numeric" class="composer-input is-reps" data-draft-reps="${item.slotId}" value="${esc(draft.reps)}" placeholder="${esc(CORE.parseDefaultRepHint(item.rx.reps) || '次')}" aria-label="${esc(move.name)} 次数">
                <span class="composer-unit">次</span>
              </div>
              <button type="button" class="btn-log-set" data-add-setlog="${item.slotId}" data-move-id="${move.id}" data-rest="${item.rx.rest}" data-move-name="${esc(move.name)}">+ 记第 ${nextSetNum} 组</button>
            </div>`;

        const lastHint = lastW && lastW.week !== weekKey && lastW.detailSummary
          ? `<div class="last-sets-hint">上次 (${esc(lastW.week)})：${esc(lastW.detailSummary)}</div>`
          : '';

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
                <strong>目标 ${item.rx.sets} 组 × ${esc(item.rx.reps)}</strong>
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
            <div class="set-log-list" role="list" aria-label="${esc(move.name)} 已记录组">${chipsHtml}</div>
            ${composerHtml}
            <div class="set-meta-row">
              <span class="set-count-pill${ev.allDone ? ' is-done' : ''}">已记 ${loggedSets.length} 组</span>
              ${ev.totalVolumeKg > 0 ? `<span class="set-vol-pill">${ev.totalVolumeKg.toLocaleString('en-US')} kg</span>` : ''}
              <button type="button" class="rest-btn" data-start-rest="${item.rx.rest}" data-rest-name="${esc(move.name)}">休 ${item.rx.rest}s</button>
              <button type="button" class="note-toggle-btn${userNote || trainedDate ? ' has-note' : ''}" data-toggle-note="${item.slotId}" aria-expanded="${noteExpanded}">备注/日期</button>
            </div>
            ${lastHint}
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
          <span class="module-sets">${blockLoggedSets}/${blockTargetSets} 组</span>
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

    // 7. 今日训练完成汇总条
    renderDailyFinishBar();

    // 8. 是否有自定义替换/加菜
    const hasCustom = session.slots.some(s => Boolean(weekData.swaps?.[s.slotId]) || Boolean(weekData.restored?.[s.slotId]))
      || Boolean((weekData.extras?.[session.id] || []).length);
    $('btn-reset-swaps').hidden = !hasCustom;
    $('auto-timer-toggle').checked = state.autoTimer;
  }

  /* ── 今日训练完成结算弹窗 ── */
  const checkout = {
    open: false,
    date: todayLocalIso(),
    items: [],
    excluded: new Set(),
    durationManual: false,
    durationAutoMeta: null,
  };

  function getCheckoutIncludedItems() {
    return checkout.items.filter(it => !checkout.excluded.has(it.key));
  }

  function renderCheckoutBodyForDate(dateIso) {
    checkout.date = dateIso || todayLocalIso();
    checkout.items = collectExercisesForDate(checkout.date);
    checkout.excluded = new Set();
    checkout.durationManual = false;

    const existing = findExistingLogForDate(checkout.date);
    const sum = summarizeCollectedExercises(checkout.items);
    const autoDur = CORE.estimateWorkoutDuration(sum.timestamps, sum.totalSets);
    checkout.durationAutoMeta = autoDur;

    $('co-date').value = checkout.date;
    $('co-date-meta').textContent = existing
      ? `该日已有结算记录（${existing.notionSyncState === 'synced' ? '已传 Notion' : '本地已存'}）`
      : (checkout.items.length ? `已自动汇总当天 ${sum.tags.join(' + ')}` : '该日暂无记组');

    const bwVal = (existing?.bodyWeightKg ? String(existing.bodyWeightKg) : '') || state.bodyWeightKg || '';
    $('co-weight').value = bwVal;

    const durVal = existing?.durationMin || (checkout.items.length ? autoDur.minutes : 0);
    $('co-duration').value = durVal ? String(durVal) : '';
    $('co-duration-hint').textContent = existing?.durationMin
      ? '沿用该日记录'
      : (autoDur.source === 'timestamps' ? '按首尾记组自动推算' : (checkout.items.length ? '按组数推算，可手改' : ''));

    $('co-note').value = existing?.note || '';
    $('co-force-create').checked = false;
    $('co-dedupe-hint').textContent = existing?.notionPageId
      ? '当天已有 Notion 记录，默认直接更新覆盖（不重复建条）；勾选此项则另建一条新记录'
      : '当天已有 Notion 记录时默认更新覆盖；勾选此项另建一条新记录';
    $('co-status').textContent = '';
    $('co-status').className = 'status-msg';

    renderCheckoutExercises();
    renderCheckoutSummary();
  }

  function renderCheckoutExercises() {
    const listEl = $('co-exercises');
    const includedCount = getCheckoutIncludedItems().length;
    $('co-ex-count').textContent = `${includedCount} / ${checkout.items.length} 项`;

    if (!checkout.items.length) {
      listEl.innerHTML = '<div class="co-empty">这一天还没有已记录的组。先在课表里给动作点「+ 记一组」，或切换上方日期补录其他天。</div>';
      return;
    }

    listEl.innerHTML = checkout.items.map(ex => {
      const checked = !checkout.excluded.has(ex.key);
      const isBw = ex.equipment === '自重';
      const detail = ex.sets.map(s => CORE.formatSetEntryShort(s, isBw)).join(' / ');
      return `<label class="co-ex-item">
        <input type="checkbox" data-co-toggle="${esc(ex.key)}" ${checked ? 'checked' : ''}>
        <div>
          <div class="co-ex-name">${esc(ex.name)} <span style="font-weight:500;color:var(--ink-muted);font-size:0.78rem">· ${esc(ex.part)}</span></div>
          <div class="co-ex-sets">${esc(detail)}</div>
        </div>
        <div class="co-ex-vol">${ex.sets.length} 组${ex.volumeKg > 0 ? `<br>${ex.volumeKg.toLocaleString('en-US')} kg` : ''}</div>
      </label>`;
    }).join('');
  }

  function computeCheckoutPreview() {
    const included = getCheckoutIncludedItems();
    const sum = summarizeCollectedExercises(included);
    const bw = Number(CORE.normalizeWeightStr($('co-weight').value));
    const dur = Number(CORE.normalizeRepsStr($('co-duration').value));
    const cal = CORE.estimateCalories({
      bodyWeightKg: bw,
      durationMin: dur,
      totalSets: sum.totalSets,
      primarySets: sum.primarySets,
      weightedSets: sum.weightedSets,
    });
    return { included, sum, bw: Number.isFinite(bw) && bw > 0 ? bw : null, dur: Number.isFinite(dur) && dur > 0 ? dur : null, cal };
  }

  function renderCheckoutSummary() {
    const { included, sum, cal } = computeCheckoutPreview();
    const card = $('co-summary-card');
    if (!included.length) {
      card.innerHTML = '<div style="font-size:0.84rem;color:var(--ink-muted)">至少勾选 1 个已记录动作后自动计算总容量与估算消耗。</div>';
      $('co-submit').disabled = true;
      $('co-copy').disabled = true;
      return;
    }
    $('co-submit').disabled = false;
    $('co-copy').disabled = false;

    const kcalText = cal.valid ? `约 ${cal.estimatedKcal}` : '填体重';
    const rangeText = cal.valid ? `${cal.kcalMin}–${cal.kcalMax}` : '--';

    card.innerHTML = `
      <div class="co-kpi-grid">
        <div class="co-kpi">
          <span class="co-kpi-val">${sum.totalSets} 组</span>
          <span class="co-kpi-lbl">${sum.exerciseCount} 个动作</span>
        </div>
        <div class="co-kpi">
          <span class="co-kpi-val">${sum.totalVolumeKg.toLocaleString('en-US')}</span>
          <span class="co-kpi-lbl">总容量 kg（按录入值）</span>
        </div>
        <div class="co-kpi">
          <span class="co-kpi-val is-accent">${kcalText}</span>
          <span class="co-kpi-lbl">估算消耗 (kcal)</span>
        </div>
        <div class="co-kpi">
          <span class="co-kpi-val">${rangeText}</span>
          <span class="co-kpi-lbl">参考区间 (kcal)</span>
        </div>
      </div>
      <details class="co-formula-details">
        <summary>查看估算公式与口径说明</summary>
        <p>${cal.valid ? esc(cal.formulaText) : '请输入当前体重（kg）和训练时长（分钟）以计算热量消耗。'}</p>
        <p>说明：基于 ACSM 力量训练 MET 模型（3.5–6.5 MET，随复合动作占比与组数密度微调）；哑铃与自重容量严格按录入值汇总，不做自动翻倍。</p>
      </details>`;
  }

  function buildCheckoutLogObject() {
    const { included, sum, bw, dur, cal } = computeCheckoutPreview();
    const forceCreate = Boolean($('co-force-create').checked);
    const existing = findExistingLogForDate(checkout.date);
    let logId = checkout.date;
    if (forceCreate) {
      let n = 2;
      while (state.workoutLogs[`${checkout.date}-${n}`]) n += 1;
      logId = `${checkout.date}-${n}`;
    } else if (existing) {
      logId = existing.id;
    }

    const title = `${checkout.date} · ${sum.tags.join(' + ')}`;
    return {
      log: {
        id: logId,
        date: checkout.date,
        title,
        tags: sum.tags,
        bodyWeightKg: bw,
        durationMin: dur,
        durationSource: checkout.durationManual ? 'manual' : (checkout.durationAutoMeta?.source || 'auto'),
        totalSets: sum.totalSets,
        totalVolumeKg: sum.totalVolumeKg,
        estimatedKcal: cal.valid ? cal.estimatedKcal : 0,
        kcalMin: cal.valid ? cal.kcalMin : 0,
        kcalMax: cal.valid ? cal.kcalMax : 0,
        effectiveMet: cal.valid ? cal.effectiveMet : 0,
        formulaText: cal.valid ? cal.formulaText : '',
        note: $('co-note').value.trim(),
        exercises: included.map(ex => ({
          slotId: ex.slotId,
          moveId: ex.moveId,
          name: ex.name,
          part: ex.part,
          equipment: ex.equipment,
          sessionTitle: ex.sessionTitle,
          block: ex.block,
          volumeKg: ex.volumeKg,
          note: ex.note,
          sets: ex.sets.map(s => ({ weight: s.weight, reps: s.reps, unit: s.unit })),
        })),
        notionPageId: !forceCreate && existing?.notionPageId ? existing.notionPageId : '',
        notionUrl: !forceCreate && existing?.notionUrl ? existing.notionUrl : '',
        notionSyncedAt: !forceCreate && existing?.notionSyncedAt ? existing.notionSyncedAt : '',
        notionSyncState: 'local',
        updatedAt: new Date().toISOString(),
      },
      forceCreate,
      bw,
      dur,
    };
  }

  function openCheckoutModal(dateIso = todayLocalIso()) {
    checkout.open = true;
    renderCheckoutBodyForDate(dateIso);
    $('checkout-backdrop').hidden = false;
    $('checkout-modal').hidden = false;
    const modalBody = $('checkout-modal').querySelector('.checkout-body');
    if (modalBody) modalBody.scrollTop = 0;
    document.body.classList.add('drawer-open');
    if (IS_SINGLE_FILE) {
      $('co-submit').textContent = '保存本次结算（离线本机）';
    } else {
      $('co-submit').textContent = '确认完成并传回 Notion';
    }
  }

  function closeCheckoutModal() {
    if (!checkout.open) return;
    checkout.open = false;
    $('checkout-backdrop').hidden = true;
    $('checkout-modal').hidden = true;
    document.body.classList.remove('drawer-open');
  }

  async function submitCheckout() {
    const statusEl = $('co-status');
    const built = buildCheckoutLogObject();
    if (!built.log.exercises.length) {
      statusEl.textContent = '请至少勾选 1 个已记录动作。';
      statusEl.className = 'status-msg is-error';
      return;
    }
    if (!built.bw) {
      statusEl.textContent = '请输入当前体重（kg）以计算本次消耗量。';
      statusEl.className = 'status-msg is-error';
      $('co-weight').focus();
      return;
    }
    if (!built.dur) {
      statusEl.textContent = '请输入有效训练时长（分钟）。';
      statusEl.className = 'status-msg is-error';
      $('co-duration').focus();
      return;
    }

    const nowIso = new Date().toISOString();
    state.bodyWeightKg = String(built.bw);
    state.bodyWeightUpdatedAt = nowIso;
    state.workoutLogs[built.log.id] = built.log;
    saveState({ sync: true, touchTimestamp: true });
    renderDailyFinishBar();

    if (IS_SINGLE_FILE || !window.GaryNotionSync || typeof window.GaryNotionSync.submitTrainingNotionLog !== 'function') {
      statusEl.textContent = `已保存本机（约 ${built.log.estimatedKcal} kcal）。离线版可点右侧「复制 Notion 摘要」粘贴存档。`;
      statusEl.className = 'status-msg';
      showToast('今日训练结算已保存');
      return;
    }

    const submitBtn = $('co-submit');
    submitBtn.disabled = true;
    statusEl.textContent = '正在传回 Notion「力量训练日志」…';
    statusEl.className = 'status-msg';

    try {
      const resp = await window.GaryNotionSync.submitTrainingNotionLog(built.log, { forceCreate: built.forceCreate });
      if (resp && resp.ok && resp.result) {
        const res = resp.result;
        state.workoutLogs[built.log.id] = {
          ...built.log,
          notionPageId: res.pageId || built.log.notionPageId || '',
          notionUrl: res.url || built.log.notionUrl || '',
          notionSyncedAt: res.syncedAt || nowIso,
          notionSyncState: 'synced',
          updatedAt: new Date().toISOString(),
        };
        saveState({ sync: true, touchTimestamp: true });
        renderDailyFinishBar();
        if (state.activeView === 'log') renderLogView();
        const verb = res.mode === 'updated' ? '已更新当天 Notion 记录' : '已写入 Notion 力量训练日志';
        statusEl.innerHTML = `${verb}（约 ${built.log.estimatedKcal} kcal）${res.url ? ` · <a href="${esc(res.url)}" target="_blank" rel="noopener">在 Notion 中查看 ↗</a>` : ''}`;
        statusEl.className = 'status-msg';
        showToast(verb);
      } else {
        state.workoutLogs[built.log.id] = {
          ...built.log,
          notionSyncState: resp?.queued ? 'queued' : 'local',
          updatedAt: new Date().toISOString(),
        };
        saveState({ sync: true, touchTimestamp: true });
        renderDailyFinishBar();
        if (state.activeView === 'log') renderLogView();
        statusEl.textContent = resp?.message || resp?.error || '已保存在本机并加入待传队列，可先点「复制 Notion 摘要」备用。';
        statusEl.className = resp?.reason === 'unauthorized' ? 'status-msg is-error' : 'status-msg';
      }
    } catch (err) {
      statusEl.textContent = err?.message || '回传 Notion 失败，记录已保存在本机。';
      statusEl.className = 'status-msg is-error';
    } finally {
      submitBtn.disabled = false;
    }
  }

  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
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

  /* ── 渲染已结算训练日志（视图三） ── */
  function renderWorkoutLogsList() {
    const listEl = $('workout-logs-list');
    const pendingEl = $('workout-logs-pending');
    const flushBtn = $('btn-flush-notion-logs');
    if (!listEl) return;

    const queued = !IS_SINGLE_FILE && window.GaryNotionSync?.getTrainingNotionQueue
      ? window.GaryNotionSync.getTrainingNotionQueue()
      : [];
    const queuedKeys = new Set(queued.map(q => q.key));

    if (pendingEl) {
      pendingEl.textContent = queued.length
        ? `${queued.length} 条待补传 Notion`
        : (state.bodyWeightKg ? `最近体重 ${state.bodyWeightKg} kg` : '结算后自动归档在此');
    }
    if (flushBtn) {
      flushBtn.hidden = IS_SINGLE_FILE || !queued.length;
    }

    const logs = Object.values(state.workoutLogs || {})
      .filter(l => l && l.date)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
      .slice(0, 15);

    if (!logs.length) {
      listEl.innerHTML = '<p style="margin:6px 0;color:var(--ink-muted);font-size:0.86rem;">暂无已结算记录。在课表页记完组后点底部「今日训练完成」，输入体重即可算消耗并传回 Notion。</p>';
      return;
    }

    listEl.innerHTML = logs.map(log => {
      const isQueued = queuedKeys.has(log.id);
      const isSynced = !isQueued && log.notionSyncState === 'synced';
      const statusTag = isSynced
        ? (log.notionUrl
          ? `<a class="tag tag-synced" href="${esc(log.notionUrl)}" target="_blank" rel="noopener">已传 Notion ↗</a>`
          : '<span class="tag tag-synced">已传 Notion</span>')
        : (isQueued
          ? '<span class="tag tag-queued">待传 Notion</span>'
          : '<span class="tag">本地已存</span>');
      const bwStr = log.bodyWeightKg ? `体重 ${log.bodyWeightKg}kg` : '';
      const durStr = log.durationMin ? `${log.durationMin}分钟` : '';
      const volStr = log.totalVolumeKg > 0 ? `容量 ${log.totalVolumeKg.toLocaleString('en-US')}kg` : '';
      const kcalStr = log.estimatedKcal > 0 ? `约 ${log.estimatedKcal} kcal` : '';
      const metrics = [bwStr, durStr, `${log.totalSets} 组`, volStr, kcalStr].filter(Boolean).join(' · ');

      return `<div class="wlog-row">
        <div class="wlog-main">
          <div class="wlog-title-line">
            <span class="wlog-title">${esc(log.title)}</span>
            ${statusTag}
          </div>
          <div class="wlog-metrics">${esc(metrics)}</div>
        </div>
        <div class="wlog-actions">
          <button type="button" class="btn-ghost btn-sm" data-open-checkout-date="${esc(log.date)}">查看/更新</button>
          <button type="button" class="btn-ghost btn-sm" data-copy-wlog="${esc(log.id)}">复制摘要</button>
          ${!IS_SINGLE_FILE && !isSynced ? `<button type="button" class="btn-outline btn-sm" data-resync-wlog="${esc(log.id)}">传回 Notion</button>` : ''}
        </div>
      </div>`;
    }).join('');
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

    let cloudVal = '本地模式';
    let cloudSub = '登录右下角 Google 账号上云';
    let cloudClass = '';
    if (IS_SINGLE_FILE) {
      cloudVal = '离线单文件';
      cloudSub = `${TOTAL_FRAMES} 帧内嵌，仅存本机`;
    } else if (cloudAuth.authorized) {
      const pending = window.GaryNotionSync?.pendingCount?.('training') || 0;
      const syncedIso = window.GaryNotionSync?.lastSyncedAt?.() || state.updatedAt;
      cloudVal = pending > 0 ? '待同步' : '已云同步';
      cloudSub = syncedIso ? `最近同步 ${formatClock(syncedIso)}` : 'Firestore 与 Notion 通道就绪';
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
        <span class="log-kpi-sub">${streakWeeks > 0 ? '每周至少完成一组即延续' : '本周记下第一组开启连续记录'}</span>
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

    renderWorkoutLogsList();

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

    const weightEntries = Object.entries(state.lastWeights)
      .filter(([id]) => DATA.moveMap[id])
      .sort((a, b) => (b[1].week || '').localeCompare(a[1].week || ''));

    $('weight-board').innerHTML = weightEntries.length ? weightEntries.map(([id, info]) => {
      const mv = DATA.moveMap[id];
      const hist = Array.isArray(info.history) ? info.history : [];
      const trendWeights = hist.map(h => h.weight).filter(Boolean);
      const trendText = trendWeights.length > 1
        ? `最高重趋势：${trendWeights.join(' → ')} kg`
        : (info.detailSummary ? info.detailSummary : `记录于 ${info.week}`);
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
          <span class="weight-row-val">${info.weight ? `${esc(info.weight)} kg` : '自重'}</span>
          ${info.repsSummary ? `<span class="weight-row-reps">${esc(info.repsSummary)} 次</span>` : `<span class="weight-row-reps">${esc(info.week)}</span>`}
        </div>
      </div>`;
    }).join('') : '<p style="margin:6px 0;color:var(--ink-muted);font-size:0.86rem;">尚未记录重量。在课表中记下每组重量与次数，这里会自动生成最高工作重量趋势与加重判断。</p>';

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

    draftInputs.delete(slotId);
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
      bodyWeightKg: state.bodyWeightKg,
      bodyWeightUpdatedAt: state.bodyWeightUpdatedAt,
      workoutLogs: state.workoutLogs,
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
    setBackupStatus('已导出 V3 完整备份（含逐组 kg×次 记录、体重、结算日志与重量趋势）。', false);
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
      if (file.size > 4 * 1024 * 1024) throw Error('文件过大，请选择本看板导出的 JSON 备份。');
      const data = JSON.parse(await file.text());
      if (data && (data.schema === 'gary-strength-v3' || data.schema === 'gary-strength-v2') && data.weeks && typeof data.weeks === 'object') {
        for (const [wk, val] of Object.entries(data.weeks)) {
          state.weeks[wk] = mergeWeekRecord(state.weeks[wk], val, false);
        }
        if (data.bodyWeightKg) {
          state.bodyWeightKg = CORE.normalizeWeightStr(data.bodyWeightKg);
          state.bodyWeightUpdatedAt = data.bodyWeightUpdatedAt || new Date().toISOString();
        }
        if (data.workoutLogs && typeof data.workoutLogs === 'object') {
          state.workoutLogs = { ...state.workoutLogs, ...CORE.normalizeWorkoutLogs(data.workoutLogs) };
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
      onTrainingNotionSynced: info => {
        handleTrainingNotionSynced(info);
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

  /* ── 提交单个动作的动态「记一组」 ── */
  function logSetFromComposer(composerEl, restSeconds, moveName) {
    if (!composerEl) return;
    const slotId = composerEl.dataset.composerSlot;
    const moveId = composerEl.dataset.moveId;
    const unit = composerEl.dataset.unit === 'sec' ? 'sec' : 'reps';
    const wEl = composerEl.querySelector(`[data-draft-weight="${slotId}"]`);
    const rEl = composerEl.querySelector(`[data-draft-reps="${slotId}"]`);

    const rawWeight = wEl ? wEl.value : '';
    const rawReps = rEl ? rEl.value : '';
    const cleanWeight = unit === 'sec' ? '' : CORE.normalizeWeightStr(rawWeight);
    const cleanReps = CORE.normalizeRepsStr(rawReps);

    if (!cleanReps) {
      showToast(unit === 'sec' ? '请先输入保持秒数' : '请先输入本组完成次数');
      if (rEl) rEl.focus();
      return;
    }

    const nowIso = new Date().toISOString();
    const w = ensureWeek(state.activeWeek);
    // 若用户手动改过该动作的日期，则沿用该日期；否则默认记为今天
    const entryDate = (w.dates?.[slotId] && state.activeWeek !== CURRENT_WEEK)
      ? w.dates[slotId]
      : todayLocalIso();

    stampSlotTarget(w, state.activeSession, slotId, state.mode, nowIso);
    CORE.recordSetLogAdd(w, slotId, {
      weight: cleanWeight,
      reps: cleanReps,
      unit,
      date: entryDate,
      ts: nowIso,
      updatedAt: nowIso,
    }, { defaultUnit: unit, ts: nowIso });

    // 下次草稿自动沿用刚记完这一组的重量与次数，连记多组只需一点
    draftInputs.set(slotId, { weight: cleanWeight, reps: cleanReps });
    editingSet = null;
    if (moveId) recomputeMoveStats(moveId);
    saveState();
    renderWorkout();

    const move = DATA.moveMap[moveId];
    const shortLabel = CORE.formatSetEntryShort({ weight: cleanWeight, reps: cleanReps, unit }, isBodyweightMove(move));
    showToast(`已记：${moveName || move?.name || ''} ${shortLabel}`);

    if (state.autoTimer) {
      startRestTimer(Number(restSeconds) || 90, moveName || move?.name);
    }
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
    editingSet = null;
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
    editingSet = null;
    renderWorkout();
  });
  $('week-next').addEventListener('click', () => {
    state.activeWeek = shiftIsoWeek(state.activeWeek, 1);
    editingSet = null;
    renderWorkout();
  });
  $('week-current').addEventListener('click', () => {
    if (state.activeWeek !== CURRENT_WEEK) {
      state.activeWeek = CURRENT_WEEK;
      editingSet = null;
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
      draftInputs.delete(sid);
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
      draftInputs.delete(sid);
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

    // 动态「+ 记一组」
    const addSetBtn = e.target.closest('[data-add-setlog]');
    if (addSetBtn) {
      const composer = addSetBtn.closest('.set-composer');
      logSetFromComposer(composer, addSetBtn.dataset.rest, addSetBtn.dataset.moveName);
      return;
    }

    // 点击已记组进入行内编辑
    const editBtn = e.target.closest('[data-edit-setlog]');
    if (editBtn) {
      editingSet = { slotId: editBtn.dataset.editSetlog, entryId: editBtn.dataset.entryId };
      renderWorkout();
      const wrap = document.querySelector(`[data-edit-wrap="${editingSet.entryId}"]`);
      const firstInput = wrap?.querySelector('input');
      if (firstInput) firstInput.focus();
      return;
    }

    // 保存行内编辑的某一组
    const saveEditBtn = e.target.closest('[data-save-setlog]');
    if (saveEditBtn) {
      const slotId = saveEditBtn.dataset.saveSetlog;
      const entryId = saveEditBtn.dataset.entryId;
      const moveId = saveEditBtn.dataset.moveId;
      const wrap = saveEditBtn.closest('[data-edit-wrap]');
      const wIn = wrap?.querySelector('[data-edit-weight]');
      const rIn = wrap?.querySelector('[data-edit-reps]');
      const cleanReps = CORE.normalizeRepsStr(rIn ? rIn.value : '');
      if (!cleanReps) {
        showToast('请输入有效次数或秒数');
        if (rIn) rIn.focus();
        return;
      }
      const w = ensureWeek(state.activeWeek);
      const session = getSession(state.activeSession);
      const { active } = getSessionSlots(session, state.activeWeek, state.mode);
      const slot = active.find(s => s.slotId === slotId);
      const unit = isTimedSlot(slot) ? 'sec' : 'reps';
      const patch = { reps: cleanReps };
      if (wIn) patch.weight = wIn.value;
      CORE.recordSetLogUpdate(w, slotId, entryId, patch, { defaultUnit: unit });
      editingSet = null;
      if (moveId) recomputeMoveStats(moveId);
      saveState();
      renderWorkout();
      showToast('已更新该组记录');
      return;
    }

    // 删除某一组（带 tombstone）
    const delBtn = e.target.closest('[data-del-setlog]');
    if (delBtn) {
      const slotId = delBtn.dataset.delSetlog;
      const entryId = delBtn.dataset.entryId;
      const moveId = delBtn.dataset.moveId;
      const w = ensureWeek(state.activeWeek);
      const session = getSession(state.activeSession);
      const { active } = getSessionSlots(session, state.activeWeek, state.mode);
      const slot = active.find(s => s.slotId === slotId);
      const unit = isTimedSlot(slot) ? 'sec' : 'reps';
      CORE.recordSetLogDelete(w, slotId, entryId, { defaultUnit: unit });
      if (editingSet && editingSet.entryId === entryId) editingSet = null;
      if (moveId) recomputeMoveStats(moveId);
      saveState();
      renderWorkout();
      showToast('已删除该组');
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

  $('workout-ledger').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    const composer = e.target.closest('.set-composer');
    if (composer) {
      e.preventDefault();
      const btn = composer.querySelector('[data-add-setlog]');
      logSetFromComposer(composer, btn?.dataset.rest, btn?.dataset.moveName);
      return;
    }
    const editWrap = e.target.closest('[data-edit-wrap]');
    if (editWrap) {
      e.preventDefault();
      editWrap.querySelector('[data-save-setlog]')?.click();
    }
  });

  function handleLedgerFieldUpdate(e) {
    const dwInput = e.target.closest('[data-draft-weight]');
    if (dwInput) {
      const slotId = dwInput.dataset.draftWeight;
      const composer = dwInput.closest('.set-composer');
      const rIn = composer?.querySelector(`[data-draft-reps="${slotId}"]`);
      draftInputs.set(slotId, { weight: dwInput.value, reps: rIn ? rIn.value : '' });
      return;
    }

    const drInput = e.target.closest('[data-draft-reps]');
    if (drInput) {
      const slotId = drInput.dataset.draftReps;
      const composer = drInput.closest('.set-composer');
      const wIn = composer?.querySelector(`[data-draft-weight="${slotId}"]`);
      draftInputs.set(slotId, { weight: wIn ? wIn.value : '', reps: drInput.value });
      return;
    }

    const dInput = e.target.closest('[data-date-slot]');
    if (dInput) {
      const slotId = dInput.dataset.dateSlot;
      const newDate = dInput.value || '';
      const w = ensureWeek(state.activeWeek);
      CORE.recordScalarField(w, 'dates', slotId, newDate);
      // 同步更新该槽位已有动态组的日期，方便补录前几天的记录
      if (newDate && Array.isArray(w.setLogs?.[slotId])) {
        const nowIso = new Date().toISOString();
        for (const entry of w.setLogs[slotId]) {
          entry.date = newDate;
          entry.updatedAt = nowIso;
        }
      }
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

  $('daily-finish-bar').addEventListener('click', e => {
    if (e.target.closest('#btn-open-checkout')) {
      openCheckoutModal(todayLocalIso());
    }
  });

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
    showToast(state.autoTimer ? '已开启：记完一组自动计时' : '已关闭自动计时');
  });
  $('btn-print-day').addEventListener('click', () => window.print());

  /* ── 今日训练完成结算弹窗事件 ── */
  $('checkout-close').addEventListener('click', closeCheckoutModal);
  $('checkout-backdrop').addEventListener('click', closeCheckoutModal);
  $('co-date').addEventListener('change', e => {
    if (e.target.value) renderCheckoutBodyForDate(e.target.value);
  });
  $('co-exercises').addEventListener('change', e => {
    const box = e.target.closest('[data-co-toggle]');
    if (!box) return;
    if (box.checked) checkout.excluded.delete(box.dataset.coToggle);
    else checkout.excluded.add(box.dataset.coToggle);
    $('co-ex-count').textContent = `${getCheckoutIncludedItems().length} / ${checkout.items.length} 项`;
    if (!checkout.durationManual) {
      const sum = summarizeCollectedExercises(getCheckoutIncludedItems());
      const autoDur = CORE.estimateWorkoutDuration(sum.timestamps, sum.totalSets);
      checkout.durationAutoMeta = autoDur;
      $('co-duration').value = sum.totalSets ? String(autoDur.minutes) : '';
    }
    renderCheckoutSummary();
  });
  $('co-weight').addEventListener('input', renderCheckoutSummary);
  $('co-duration').addEventListener('input', () => {
    checkout.durationManual = true;
    $('co-duration-hint').textContent = '已手改';
    renderCheckoutSummary();
  });
  $('co-submit').addEventListener('click', submitCheckout);
  $('co-copy').addEventListener('click', async () => {
    const built = buildCheckoutLogObject();
    if (!built.log.exercises.length) return;
    const text = formatNotionCopyText(built.log);
    const ok = await copyTextToClipboard(text);
    showToast(ok ? '已复制 Notion 排版摘要，可直接粘贴' : '复制失败，请手动选中复制');
    if (ok) {
      $('co-status').textContent = '已复制 Markdown 明细到剪贴板，打开 Notion 粘贴即可生成表格。';
      $('co-status').className = 'status-msg';
    }
  });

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

  /* ── 周记录、已结算日志与备份交互 ── */
  $('workout-logs-list')?.addEventListener('click', async e => {
    const openDateBtn = e.target.closest('[data-open-checkout-date]');
    if (openDateBtn) {
      openCheckoutModal(openDateBtn.dataset.openCheckoutDate);
      return;
    }
    const copyBtn = e.target.closest('[data-copy-wlog]');
    if (copyBtn) {
      const log = state.workoutLogs[copyBtn.dataset.copyWlog];
      if (!log) return;
      const ok = await copyTextToClipboard(formatNotionCopyText(log));
      showToast(ok ? '已复制 Notion 摘要' : '复制失败');
      return;
    }
    const resyncBtn = e.target.closest('[data-resync-wlog]');
    if (resyncBtn && window.GaryNotionSync?.submitTrainingNotionLog) {
      const log = state.workoutLogs[resyncBtn.dataset.resyncWlog];
      if (!log) return;
      resyncBtn.disabled = true;
      try {
        const resp = await window.GaryNotionSync.submitTrainingNotionLog(log, { forceCreate: false });
        if (resp?.ok) showToast('已传回 Notion');
        else showToast(resp?.message || resp?.error || '已保留在待传队列');
        renderLogView();
      } finally {
        resyncBtn.disabled = false;
      }
    }
  });
  $('btn-flush-notion-logs')?.addEventListener('click', async () => {
    if (!window.GaryNotionSync?.flushTrainingNotionQueue) return;
    const res = await window.GaryNotionSync.flushTrainingNotionQueue({ interactive: true });
    renderLogView();
    if (res?.synced > 0) showToast(`已补传 ${res.synced} 条训练日志到 Notion`);
    else if (res?.remaining > 0) showToast('仍有日志待补传，请确认已登录且网络通畅');
  });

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
      if (checkout.open) closeCheckoutModal();
      else if (!$('picker-modal').hidden) closePickerModal();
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
