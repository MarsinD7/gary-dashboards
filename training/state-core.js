(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TrainingStateCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const EPOCH_ISO = '1970-01-01T00:00:00.000Z';

  function tsMs(iso) {
    if (!iso) return 0;
    const n = Date.parse(String(iso));
    return Number.isFinite(n) ? n : 0;
  }

  function ensureMeta(meta) {
    const m = meta && typeof meta === 'object' ? meta : {};
    return {
      sets: m.sets && typeof m.sets === 'object' ? { ...m.sets } : {},
      reps: m.reps && typeof m.reps === 'object' ? { ...m.reps } : {},
      weights: m.weights && typeof m.weights === 'object' ? { ...m.weights } : {},
      notes: m.notes && typeof m.notes === 'object' ? { ...m.notes } : {},
      dates: m.dates && typeof m.dates === 'object' ? { ...m.dates } : {},
      swaps: m.swaps && typeof m.swaps === 'object' ? { ...m.swaps } : {},
      restored: m.restored && typeof m.restored === 'object' ? { ...m.restored } : {},
      extrasDeleted: m.extrasDeleted && typeof m.extrasDeleted === 'object' ? { ...m.extrasDeleted } : {},
      sessionModes: m.sessionModes && typeof m.sessionModes === 'object' ? { ...m.sessionModes } : {},
      slotTargets: m.slotTargets && typeof m.slotTargets === 'object' ? { ...m.slotTargets } : {},
    };
  }

  function normalizeWeekObj(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      sets: src.sets && typeof src.sets === 'object' ? { ...src.sets } : {},
      reps: src.reps && typeof src.reps === 'object' ? { ...src.reps } : {},
      weights: src.weights && typeof src.weights === 'object' ? { ...src.weights } : {},
      notes: src.notes && typeof src.notes === 'object' ? { ...src.notes } : {},
      dates: src.dates && typeof src.dates === 'object' ? { ...src.dates } : {},
      swaps: src.swaps && typeof src.swaps === 'object' ? { ...src.swaps } : {},
      extras: src.extras && typeof src.extras === 'object' ? { ...src.extras } : {},
      restored: src.restored && typeof src.restored === 'object' ? { ...src.restored } : {},
      sessionModes: src.sessionModes && typeof src.sessionModes === 'object' ? { ...src.sessionModes } : {},
      slotTargets: src.slotTargets && typeof src.slotTargets === 'object' ? { ...src.slotTargets } : {},
      meta: ensureMeta(src.meta),
    };
  }

  function recordSetChange(week, slotId, idx, checked, totalCount, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    const prev = Array.isArray(w.sets[slotId]) ? w.sets[slotId].slice() : [];
    const len = Math.max(prev.length, totalCount || idx + 1);
    const next = Array.from({ length: len }, (_, i) => Boolean(prev[i]));
    next[idx] = Boolean(checked);
    w.sets[slotId] = next;
    w.meta.sets[slotId] = { ...(w.meta.sets[slotId] || {}), [String(idx)]: { v: Boolean(checked), ts } };
    return next;
  }

  function recordRepChange(week, slotId, idx, repVal, totalCount, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    const prev = Array.isArray(w.reps[slotId]) ? w.reps[slotId].slice() : [];
    const len = Math.max(prev.length, totalCount || idx + 1);
    const next = Array.from({ length: len }, (_, i) => (prev[i] != null ? String(prev[i]) : ''));
    const clean = String(repVal ?? '').trim();
    next[idx] = clean;
    w.reps[slotId] = next;
    w.meta.reps[slotId] = { ...(w.meta.reps[slotId] || {}), [String(idx)]: { v: clean, ts } };
    return next;
  }

  function recordScalarField(week, field, slotId, value, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    const clean = value == null ? '' : String(value).trim();
    if (clean) {
      w[field][slotId] = clean;
    } else {
      delete w[field][slotId];
    }
    w.meta[field][slotId] = { v: clean, ts };
  }

  function recordSwapChange(week, slotId, targetMoveIdOrNull, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    if (targetMoveIdOrNull) {
      w.swaps[slotId] = targetMoveIdOrNull;
      w.meta.swaps[slotId] = { v: targetMoveIdOrNull, ts };
    } else {
      delete w.swaps[slotId];
      w.meta.swaps[slotId] = { v: '', ts };
    }
  }

  function recordRestoredChange(week, slotId, isRestored, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    if (isRestored) {
      w.restored[slotId] = true;
    } else {
      delete w.restored[slotId];
    }
    w.meta.restored[slotId] = { v: Boolean(isRestored), ts };
  }

  function recordSessionMode(week, sessionId, mode, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    const clean = mode === 'm30' ? 'm30' : 'm45';
    w.sessionModes[sessionId] = clean;
    w.meta.sessionModes[sessionId] = { v: clean, ts };
  }

  function recordSlotTarget(week, slotId, target, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    if (!target || typeof target !== 'object') return;
    const norm = {
      sets: Number(target.sets) || 0,
      upperBound: target.upperBound == null ? null : Number(target.upperBound),
      mode: target.mode === 'm30' ? 'm30' : 'm45',
    };
    w.slotTargets[slotId] = norm;
    w.meta.slotTargets[slotId] = { v: norm, ts };
  }

  function recordExtraAdd(week, sessionId, extraObj, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    w.extras[sessionId] = Array.isArray(w.extras[sessionId]) ? w.extras[sessionId].slice() : [];
    const entry = { ...extraObj, updatedAt: extraObj.updatedAt || ts };
    w.extras[sessionId].push(entry);
    delete w.meta.extrasDeleted[entry.slotId];
    return entry;
  }

  function recordExtraDelete(week, sessionId, slotId, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    w.extras[sessionId] = (w.extras[sessionId] || []).filter((ex) => ex && ex.slotId !== slotId);
    if (!w.extras[sessionId].length) delete w.extras[sessionId];
    w.meta.extrasDeleted[slotId] = ts;
  }

  function pickLwwEntry(lEntry, rEntry, preferLocalOnTie) {
    if (lEntry && !rEntry) return lEntry;
    if (!lEntry && rEntry) return rEntry;
    if (!lEntry && !rEntry) return null;
    const lMs = tsMs(lEntry.ts);
    const rMs = tsMs(rEntry.ts);
    if (lMs > rMs) return lEntry;
    if (rMs > lMs) return rEntry;
    return preferLocalOnTie ? lEntry : rEntry;
  }

  function synthIndexedMeta(arr, explicitSlotMeta, fallbackTs) {
    const out = {};
    if (Array.isArray(arr)) {
      for (let i = 0; i < arr.length; i++) {
        out[String(i)] = { v: arr[i], ts: fallbackTs };
      }
    }
    if (explicitSlotMeta && typeof explicitSlotMeta === 'object') {
      for (const [idx, entry] of Object.entries(explicitSlotMeta)) {
        if (entry && typeof entry === 'object' && 'v' in entry) {
          out[idx] = { v: entry.v, ts: entry.ts || fallbackTs };
        }
      }
    }
    return out;
  }

  function synthScalarMeta(mapObj, explicitFieldMeta, fallbackTs) {
    const out = {};
    for (const [k, v] of Object.entries(mapObj || {})) {
      out[k] = { v, ts: fallbackTs };
    }
    for (const [k, entry] of Object.entries(explicitFieldMeta || {})) {
      if (entry && typeof entry === 'object' && 'v' in entry) {
        out[k] = { v: entry.v, ts: entry.ts || fallbackTs };
      }
    }
    return out;
  }

  function mergeWeekRecord(localW, remoteW, { localFallbackTs = EPOCH_ISO, remoteFallbackTs = EPOCH_ISO, preferLocalOnTie = false } = {}) {
    const l = normalizeWeekObj(localW);
    const r = normalizeWeekObj(remoteW);
    const out = normalizeWeekObj({});

    // 1. Sets (per-slot, per-index LWW with explicit boolean false tombstones)
    const setSlotIds = new Set([
      ...Object.keys(l.sets), ...Object.keys(r.sets),
      ...Object.keys(l.meta.sets), ...Object.keys(r.meta.sets),
    ]);
    for (const slotId of setSlotIds) {
      const lMap = synthIndexedMeta(l.sets[slotId], l.meta.sets[slotId], localFallbackTs);
      const rMap = synthIndexedMeta(r.sets[slotId], r.meta.sets[slotId], remoteFallbackTs);
      const allIdxs = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
      let maxIdx = -1;
      const mergedSlotMeta = {};
      for (const idxStr of allIdxs) {
        const idx = Number(idxStr);
        if (!Number.isInteger(idx) || idx < 0) continue;
        if (idx > maxIdx) maxIdx = idx;
        const win = pickLwwEntry(lMap[idxStr], rMap[idxStr], preferLocalOnTie);
        if (win) mergedSlotMeta[idxStr] = { v: Boolean(win.v), ts: win.ts };
      }
      if (maxIdx >= 0) {
        const arr = Array.from({ length: maxIdx + 1 }, (_, i) => Boolean(mergedSlotMeta[String(i)]?.v));
        out.sets[slotId] = arr;
        out.meta.sets[slotId] = mergedSlotMeta;
      }
    }

    // 2. Reps (per-slot, per-index LWW with explicit empty-string tombstones)
    const repSlotIds = new Set([
      ...Object.keys(l.reps), ...Object.keys(r.reps),
      ...Object.keys(l.meta.reps), ...Object.keys(r.meta.reps),
    ]);
    for (const slotId of repSlotIds) {
      const lMap = synthIndexedMeta(l.reps[slotId], l.meta.reps[slotId], localFallbackTs);
      const rMap = synthIndexedMeta(r.reps[slotId], r.meta.reps[slotId], remoteFallbackTs);
      const allIdxs = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
      let maxIdx = -1;
      const mergedSlotMeta = {};
      for (const idxStr of allIdxs) {
        const idx = Number(idxStr);
        if (!Number.isInteger(idx) || idx < 0) continue;
        if (idx > maxIdx) maxIdx = idx;
        const win = pickLwwEntry(lMap[idxStr], rMap[idxStr], preferLocalOnTie);
        if (win) {
          const val = win.v == null ? '' : String(win.v).trim();
          mergedSlotMeta[idxStr] = { v: val, ts: win.ts };
        }
      }
      if (maxIdx >= 0) {
        const arr = Array.from({ length: maxIdx + 1 }, (_, i) => mergedSlotMeta[String(i)]?.v || '');
        if (arr.some(Boolean)) out.reps[slotId] = arr;
        out.meta.reps[slotId] = mergedSlotMeta;
      }
    }

    // 3. String scalar maps (weights, notes, dates, swaps, sessionModes)
    for (const field of ['weights', 'notes', 'dates', 'swaps', 'sessionModes']) {
      const lMap = synthScalarMeta(l[field], l.meta[field], localFallbackTs);
      const rMap = synthScalarMeta(r[field], r.meta[field], remoteFallbackTs);
      const keys = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
      for (const k of keys) {
        const win = pickLwwEntry(lMap[k], rMap[k], preferLocalOnTie);
        if (!win) continue;
        const val = win.v == null ? '' : String(win.v).trim();
        out.meta[field][k] = { v: val, ts: win.ts };
        if (val) out[field][k] = val;
      }
    }

    // 4. Boolean scalar map (restored)
    {
      const lMap = synthScalarMeta(l.restored, l.meta.restored, localFallbackTs);
      const rMap = synthScalarMeta(r.restored, r.meta.restored, remoteFallbackTs);
      const keys = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
      for (const k of keys) {
        const win = pickLwwEntry(lMap[k], rMap[k], preferLocalOnTie);
        if (!win) continue;
        const val = Boolean(win.v);
        out.meta.restored[k] = { v: val, ts: win.ts };
        if (val) out.restored[k] = true;
      }
    }

    // 5. Object scalar map (slotTargets)
    {
      const lMap = synthScalarMeta(l.slotTargets, l.meta.slotTargets, localFallbackTs);
      const rMap = synthScalarMeta(r.slotTargets, r.meta.slotTargets, remoteFallbackTs);
      const keys = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
      for (const k of keys) {
        const win = pickLwwEntry(lMap[k], rMap[k], preferLocalOnTie);
        if (!win || !win.v || typeof win.v !== 'object') continue;
        out.meta.slotTargets[k] = { v: win.v, ts: win.ts };
        out.slotTargets[k] = win.v;
      }
    }

    // 6. Extras + tombstones (deleted extras never resurrect unless re-added later)
    const deletedMap = { ...l.meta.extrasDeleted };
    for (const [slotId, ts] of Object.entries(r.meta.extrasDeleted || {})) {
      if (!deletedMap[slotId] || tsMs(ts) > tsMs(deletedMap[slotId])) {
        deletedMap[slotId] = ts;
      }
    }
    out.meta.extrasDeleted = deletedMap;

    const exSessions = new Set([...Object.keys(l.extras), ...Object.keys(r.extras)]);
    for (const sid of exSessions) {
      const byId = new Map();
      const ingest = (list, fallbackTs) => {
        for (const item of list || []) {
          if (!item || !item.slotId) continue;
          const itemTs = item.updatedAt || fallbackTs;
          const existing = byId.get(item.slotId);
          if (!existing || tsMs(itemTs) > tsMs(existing.updatedAt || EPOCH_ISO)) {
            byId.set(item.slotId, { ...item, updatedAt: itemTs });
          }
        }
      };
      ingest(r.extras[sid], remoteFallbackTs);
      ingest(l.extras[sid], localFallbackTs);

      const kept = [];
      for (const [slotId, item] of byId.entries()) {
        const delTs = deletedMap[slotId];
        if (delTs && tsMs(delTs) >= tsMs(item.updatedAt || EPOCH_ISO)) {
          continue; // Tombstone wins: deleted extra does NOT resurrect
        }
        kept.push(item);
      }
      if (kept.length) out.extras[sid] = kept;
    }

    return out;
  }

  function normalizeRollbackEpoch(raw) {
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : 0;
  }

  function cloneWeeksNormalized(weeks) {
    const out = {};
    for (const [wk, val] of Object.entries(weeks || {})) {
      const cloned = typeof structuredClone === 'function' ? structuredClone(val) : JSON.parse(JSON.stringify(val || {}));
      out[wk] = normalizeWeekObj(cloned);
    }
    return out;
  }

  function mergeTrainingStates(localState, remoteState) {
    const localEpoch = normalizeRollbackEpoch(localState?.rollbackEpoch);
    const remoteEpoch = normalizeRollbackEpoch(remoteState?.rollbackEpoch);
    if (remoteEpoch > localEpoch) {
      return {
        split: remoteState?.split || localState?.split || 'bodypart',
        activeSession: remoteState?.activeSession || localState?.activeSession || 'chest',
        mode: remoteState?.mode || localState?.mode || 'm45',
        autoTimer: typeof remoteState?.autoTimer === 'boolean' ? remoteState.autoTimer : Boolean(localState?.autoTimer),
        timerSound: typeof remoteState?.timerSound === 'boolean' ? remoteState.timerSound : (localState?.timerSound !== false),
        weeks: cloneWeeksNormalized(remoteState?.weeks),
        rollbackEpoch: remoteEpoch,
        rolledBackAt: typeof remoteState?.rolledBackAt === 'string' ? remoteState.rolledBackAt : '',
        adoptedRollback: 'remote',
      };
    }
    if (localEpoch > remoteEpoch) {
      return {
        split: localState?.split || remoteState?.split || 'bodypart',
        activeSession: localState?.activeSession || remoteState?.activeSession || 'chest',
        mode: localState?.mode || remoteState?.mode || 'm45',
        autoTimer: typeof localState?.autoTimer === 'boolean' ? localState.autoTimer : Boolean(remoteState?.autoTimer),
        timerSound: typeof localState?.timerSound === 'boolean' ? localState.timerSound : (remoteState?.timerSound !== false),
        weeks: cloneWeeksNormalized(localState?.weeks),
        rollbackEpoch: localEpoch,
        rolledBackAt: typeof localState?.rolledBackAt === 'string' ? localState.rolledBackAt : '',
        adoptedRollback: 'local',
      };
    }

    const localTs = tsMs(localState?.updatedAt);
    const remoteTs = tsMs(remoteState?.updatedAt);
    const preferLocalOnTie = localTs >= remoteTs;

    // Entries without their own timestamp must NEVER borrow the whole-record updatedAt,
    // otherwise touching an unrelated exercise could overwrite timestamped sets/tombstones.
    const localFallbackTs = EPOCH_ISO;
    const remoteFallbackTs = EPOCH_ISO;

    const allWeeks = new Set([
      ...Object.keys(localState?.weeks || {}),
      ...Object.keys(remoteState?.weeks || {}),
    ]);
    const mergedWeeks = {};
    for (const wk of allWeeks) {
      mergedWeeks[wk] = mergeWeekRecord(
        localState?.weeks?.[wk],
        remoteState?.weeks?.[wk],
        { localFallbackTs, remoteFallbackTs, preferLocalOnTie }
      );
    }

    const basePrefs = preferLocalOnTie ? localState : remoteState;
    const altPrefs = preferLocalOnTie ? remoteState : localState;
    return {
      split: basePrefs?.split || altPrefs?.split || 'bodypart',
      activeSession: basePrefs?.activeSession || altPrefs?.activeSession || 'chest',
      mode: basePrefs?.mode || altPrefs?.mode || 'm45',
      autoTimer: typeof basePrefs?.autoTimer === 'boolean' ? basePrefs.autoTimer : Boolean(altPrefs?.autoTimer),
      timerSound: typeof basePrefs?.timerSound === 'boolean' ? basePrefs.timerSound : (altPrefs?.timerSound !== false),
      weeks: mergedWeeks,
      rollbackEpoch: Math.max(localEpoch, remoteEpoch),
      rolledBackAt: preferLocalOnTie
        ? (localState?.rolledBackAt || remoteState?.rolledBackAt || '')
        : (remoteState?.rolledBackAt || localState?.rolledBackAt || ''),
    };
  }

  function parseRepUpperBound(repsText) {
    const text = String(repsText || '');
    if (!text || /秒|分钟|米/.test(text)) return null;
    const rangeMatch = /(\d+)\s*[–\-~至到]\s*(\d+)/.exec(text);
    if (rangeMatch) return Number(rangeMatch[2]);
    const singleMatch = /(\d+)/.exec(text);
    if (singleMatch) return Number(singleMatch[1]);
    return null;
  }

  /**
   * Resolves target sets & rep upper bound for a slot in a recorded week.
   * For historical evaluation (`strictRecorded = true`):
   * - Uses explicit slotTargets[slotId] first
   * - Falls back to sessionModes[sessionId] if recorded
   * - If neither exists (legacy pre-P0-3 data), returns modeUnknown: true without guessing.
   */
  function resolveSlotTarget(weekObj, slot, sessionId, { strictRecorded = false, displayMode = 'm45' } = {}) {
    if (!strictRecorded) {
      const rx = slot.rx || slot[displayMode] || slot.m45;
      return {
        sets: Number(rx?.sets) || 0,
        upperBound: parseRepUpperBound(rx?.reps),
        mode: displayMode === 'm30' ? 'm30' : 'm45',
        modeUnknown: false,
      };
    }

    const w = normalizeWeekObj(weekObj);
    const savedTarget = w.slotTargets?.[slot.slotId];
    if (savedTarget && Number(savedTarget.sets) > 0) {
      return {
        sets: Number(savedTarget.sets),
        upperBound: savedTarget.upperBound == null ? null : Number(savedTarget.upperBound),
        mode: savedTarget.mode === 'm30' ? 'm30' : 'm45',
        modeUnknown: false,
      };
    }

    const savedMode = w.sessionModes?.[sessionId];
    if (savedMode === 'm30' || savedMode === 'm45') {
      const rx = slot[savedMode] || slot.rx || slot.m45;
      return {
        sets: Number(rx?.sets) || 0,
        upperBound: parseRepUpperBound(rx?.reps),
        mode: savedMode,
        modeUnknown: false,
      };
    }

    const rx = slot.rx || slot.m45 || slot.m30;
    return {
      sets: Number(rx?.sets) || 0,
      upperBound: parseRepUpperBound(rx?.reps),
      mode: null,
      modeUnknown: true,
    };
  }

  function evaluateSlotProgression(weekObj, slot, sessionId, { strictRecorded = false, displayMode = 'm45' } = {}) {
    const w = normalizeWeekObj(weekObj);
    const target = resolveSlotTarget(w, slot, sessionId, { strictRecorded, displayMode });
    const setCount = target.sets;
    const rawSets = Array.isArray(w.sets?.[slot.slotId]) ? w.sets[slot.slotId] : [];
    const rawReps = Array.isArray(w.reps?.[slot.slotId]) ? w.reps[slot.slotId] : [];
    const checks = Array.from({ length: setCount }, (_, i) => Boolean(rawSets[i]));
    const reps = Array.from({ length: setCount }, (_, i) => (rawReps[i] != null ? String(rawReps[i]) : ''));
    const weightVal = (w.weights?.[slot.slotId] || '').trim();
    const upperBound = target.upperBound;
    const allDone = !target.modeUnknown && setCount > 0 && checks.every(Boolean);

    const parsedReps = reps.map((v) => {
      const n = Number(String(v).trim());
      return Number.isFinite(n) && n > 0 ? n : null;
    });
    const recordedCount = parsedReps.filter((n) => n != null).length;
    const allRepsRecorded = upperBound != null && setCount > 0 && recordedCount === setCount;
    const allRepsHitTarget = allRepsRecorded && parsedReps.every((n) => n >= upperBound);
    const repsSummary = recordedCount > 0 ? parsedReps.map((n) => (n == null ? '-' : String(n))).join('/') : '';

    const isWorking = slot.block !== 'warmup';
    const hitOverload = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && (upperBound == null || allRepsHitTarget)
    );
    const needsRepsHint = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && upperBound != null && !allRepsRecorded
    );
    const shortRepsHint = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && upperBound != null && allRepsRecorded && !allRepsHitTarget
    );

    return {
      checks,
      reps,
      parsedReps,
      weightVal,
      upperBound,
      targetSets: setCount,
      mode: target.mode,
      modeUnknown: target.modeUnknown,
      allDone,
      allRepsRecorded,
      allRepsHitTarget,
      repsSummary,
      hitOverload,
      needsRepsHint,
      shortRepsHint,
    };
  }

  return {
    EPOCH_ISO,
    ensureMeta,
    normalizeWeekObj,
    parseRepUpperBound,
    resolveSlotTarget,
    evaluateSlotProgression,
    recordSetChange,
    recordRepChange,
    recordScalarField,
    recordSwapChange,
    recordRestoredChange,
    recordSessionMode,
    recordSlotTarget,
    recordExtraAdd,
    recordExtraDelete,
    mergeWeekRecord,
    mergeTrainingStates,
  };
});
