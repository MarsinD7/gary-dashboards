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

  function parseNumeric(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  function parsePositiveNumber(raw) {
    const n = parseNumeric(raw);
    return n != null && n > 0 ? n : null;
  }

  function normalizeWeightStr(raw) {
    const s = String(raw ?? '').trim().replace(/^\+/, '');
    if (!s) return '';
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0 || n > 2000) return '';
    if (n === 0) return '0';
    return String(Math.round(n * 100) / 100);
  }

  function normalizeRepsStr(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return '';
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return '';
    return String(Math.min(9999, Math.round(n)));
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
      setLogsDeleted: m.setLogsDeleted && typeof m.setLogsDeleted === 'object' ? { ...m.setLogsDeleted } : {},
      setLogsTouched: m.setLogsTouched && typeof m.setLogsTouched === 'object' ? { ...m.setLogsTouched } : {},
    };
  }

  function normalizeSetLogItem(item, fallbackTs = EPOCH_ISO) {
    if (!item || typeof item !== 'object' || !item.id) return null;
    const unit = item.unit === 'sec' ? 'sec' : 'reps';
    return {
      id: String(item.id),
      weight: normalizeWeightStr(item.weight),
      reps: normalizeRepsStr(item.reps),
      unit,
      date: typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : '',
      ts: typeof item.ts === 'string' && item.ts ? item.ts : fallbackTs,
      updatedAt: typeof item.updatedAt === 'string' && item.updatedAt ? item.updatedAt : (typeof item.ts === 'string' && item.ts ? item.ts : fallbackTs),
    };
  }

  function normalizeSetLogsMap(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [slotId, list] of Object.entries(raw)) {
      if (!Array.isArray(list)) continue;
      const clean = list.map((it) => normalizeSetLogItem(it)).filter(Boolean);
      if (clean.length) out[slotId] = clean;
    }
    return out;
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
      setLogs: normalizeSetLogsMap(src.setLogs),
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

  /* ── 动态逐组（kg × 次）读写与 V3 兼容镜像 ── */
  function isDynamicSlotActive(weekObj, slotId) {
    if (!weekObj || typeof weekObj !== 'object') return false;
    const hasArr = Array.isArray(weekObj.setLogs?.[slotId]) && weekObj.setLogs[slotId].length > 0;
    const touched = Boolean(weekObj.meta?.setLogsTouched?.[slotId]);
    return hasArr || touched;
  }

  function getEffectiveSetLogs(weekObj, slotId, { defaultUnit = 'reps' } = {}) {
    const w = normalizeWeekObj(weekObj);
    if (isDynamicSlotActive(w, slotId)) {
      return (w.setLogs[slotId] || []).slice();
    }
    const rawSets = Array.isArray(w.sets?.[slotId]) ? w.sets[slotId] : [];
    const rawReps = Array.isArray(w.reps?.[slotId]) ? w.reps[slotId] : [];
    const scalarWeight = normalizeWeightStr(w.weights?.[slotId]);
    const slotDate = typeof w.dates?.[slotId] === 'string' ? w.dates[slotId] : '';
    const out = [];
    for (let i = 0; i < rawSets.length; i++) {
      if (!rawSets[i]) continue;
      const metaTs = w.meta?.sets?.[slotId]?.[String(i)]?.ts || '';
      out.push({
        id: `legacy-${slotId}-${i}`,
        weight: scalarWeight,
        reps: normalizeRepsStr(rawReps[i]),
        unit: defaultUnit === 'sec' ? 'sec' : 'reps',
        date: slotDate,
        ts: metaTs,
        updatedAt: metaTs || EPOCH_ISO,
        isLegacy: true,
        legacyIndex: i,
      });
    }
    return out;
  }

  function syncLegacyMirrorsFromSetLogs(week, slotId, ts = new Date().toISOString()) {
    const w = week;
    w.meta = ensureMeta(w.meta);
    const logs = Array.isArray(w.setLogs?.[slotId]) ? w.setLogs[slotId] : [];
    const prevSetsLen = Array.isArray(w.sets?.[slotId]) ? w.sets[slotId].length : 0;
    const prevRepsLen = Array.isArray(w.reps?.[slotId]) ? w.reps[slotId].length : 0;
    const maxLen = Math.max(logs.length, prevSetsLen, prevRepsLen);

    if (maxLen > 0) {
      const nextSets = [];
      const nextReps = [];
      const setMeta = { ...(w.meta.sets[slotId] || {}) };
      const repMeta = { ...(w.meta.reps[slotId] || {}) };
      for (let i = 0; i < maxLen; i++) {
        const entry = logs[i];
        const checked = Boolean(entry);
        const repStr = entry ? (entry.reps || '') : '';
        nextSets.push(checked);
        nextReps.push(repStr);
        setMeta[String(i)] = { v: checked, ts };
        repMeta[String(i)] = { v: repStr, ts };
      }
      w.sets[slotId] = nextSets;
      w.meta.sets[slotId] = setMeta;
      if (nextReps.some(Boolean)) w.reps[slotId] = nextReps;
      else delete w.reps[slotId];
      w.meta.reps[slotId] = repMeta;
    }

    // Mirror top working weight to scalar weights[slotId] for V3 compatibility
    let topNum = null;
    let topStr = '';
    let latestDate = '';
    for (const entry of logs) {
      const n = parsePositiveNumber(entry.weight);
      if (n != null && (topNum == null || n > topNum)) {
        topNum = n;
        topStr = entry.weight;
      } else if (!topStr && entry.weight === '0') {
        topStr = '0';
      }
      if (entry.date && (!latestDate || entry.date > latestDate)) {
        latestDate = entry.date;
      }
    }
    recordScalarField(w, 'weights', slotId, topStr, ts);
    if (latestDate) {
      recordScalarField(w, 'dates', slotId, latestDate, ts);
    }
  }

  function materializeLegacySetLogsIfNeeded(week, slotId, defaultUnit = 'reps', ts = new Date().toISOString()) {
    const w = week;
    w.setLogs = w.setLogs && typeof w.setLogs === 'object' ? w.setLogs : {};
    w.meta = ensureMeta(w.meta);
    if (isDynamicSlotActive(w, slotId)) return;
    const legacy = getEffectiveSetLogs(w, slotId, { defaultUnit });
    if (legacy.length) {
      w.setLogs[slotId] = legacy.map((it) => ({
        id: it.id,
        weight: it.weight,
        reps: it.reps,
        unit: it.unit,
        date: it.date,
        ts: it.ts || ts,
        updatedAt: it.ts || ts,
      }));
    }
    w.meta.setLogsTouched[slotId] = ts;
  }

  function recordSetLogAdd(week, slotId, entryObj, { defaultUnit = 'reps', ts = new Date().toISOString() } = {}) {
    const w = week;
    w.setLogs = w.setLogs && typeof w.setLogs === 'object' ? w.setLogs : {};
    w.meta = ensureMeta(w.meta);
    materializeLegacySetLogsIfNeeded(w, slotId, defaultUnit, ts);

    const id = String(entryObj?.id || `sl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
    const entry = {
      id,
      weight: normalizeWeightStr(entryObj?.weight),
      reps: normalizeRepsStr(entryObj?.reps),
      unit: entryObj?.unit === 'sec' ? 'sec' : (defaultUnit === 'sec' ? 'sec' : 'reps'),
      date: typeof entryObj?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entryObj.date) ? entryObj.date : '',
      ts: entryObj?.ts || ts,
      updatedAt: entryObj?.updatedAt || ts,
    };

    const list = Array.isArray(w.setLogs[slotId]) ? w.setLogs[slotId].slice() : [];
    list.push(entry);
    w.setLogs[slotId] = list;
    w.meta.setLogsTouched[slotId] = ts;
    delete w.meta.setLogsDeleted[id];
    syncLegacyMirrorsFromSetLogs(w, slotId, ts);
    return entry;
  }

  function recordSetLogUpdate(week, slotId, entryId, patch, { defaultUnit = 'reps', ts = new Date().toISOString() } = {}) {
    const w = week;
    w.setLogs = w.setLogs && typeof w.setLogs === 'object' ? w.setLogs : {};
    w.meta = ensureMeta(w.meta);
    materializeLegacySetLogsIfNeeded(w, slotId, defaultUnit, ts);

    const list = Array.isArray(w.setLogs[slotId]) ? w.setLogs[slotId].slice() : [];
    const idx = list.findIndex((it) => it && it.id === entryId);
    if (idx < 0) return null;
    const prev = list[idx];
    const next = {
      ...prev,
      weight: 'weight' in patch ? normalizeWeightStr(patch.weight) : prev.weight,
      reps: 'reps' in patch ? normalizeRepsStr(patch.reps) : prev.reps,
      unit: 'unit' in patch ? (patch.unit === 'sec' ? 'sec' : 'reps') : prev.unit,
      date: 'date' in patch && typeof patch.date === 'string' ? patch.date : prev.date,
      updatedAt: ts,
    };
    list[idx] = next;
    w.setLogs[slotId] = list;
    w.meta.setLogsTouched[slotId] = ts;
    syncLegacyMirrorsFromSetLogs(w, slotId, ts);
    return next;
  }

  function recordSetLogDelete(week, slotId, entryId, { defaultUnit = 'reps', ts = new Date().toISOString() } = {}) {
    const w = week;
    w.setLogs = w.setLogs && typeof w.setLogs === 'object' ? w.setLogs : {};
    w.meta = ensureMeta(w.meta);
    materializeLegacySetLogsIfNeeded(w, slotId, defaultUnit, ts);

    const list = (w.setLogs[slotId] || []).filter((it) => it && it.id !== entryId);
    if (list.length) w.setLogs[slotId] = list;
    else delete w.setLogs[slotId];
    w.meta.setLogsTouched[slotId] = ts;
    w.meta.setLogsDeleted[entryId] = ts;
    syncLegacyMirrorsFromSetLogs(w, slotId, ts);
    return list;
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

    // 6. Extras + tombstones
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
          continue;
        }
        kept.push(item);
      }
      if (kept.length) out.extras[sid] = kept;
    }

    // 7. Dynamic setLogs + tombstones (per-entry id LWW, deleted entries never resurrect)
    const setLogsDeleted = { ...l.meta.setLogsDeleted };
    for (const [entryId, ts] of Object.entries(r.meta.setLogsDeleted || {})) {
      if (!setLogsDeleted[entryId] || tsMs(ts) > tsMs(setLogsDeleted[entryId])) {
        setLogsDeleted[entryId] = ts;
      }
    }
    out.meta.setLogsDeleted = setLogsDeleted;

    const setLogsTouched = { ...l.meta.setLogsTouched };
    for (const [slotId, ts] of Object.entries(r.meta.setLogsTouched || {})) {
      if (!setLogsTouched[slotId] || tsMs(ts) > tsMs(setLogsTouched[slotId])) {
        setLogsTouched[slotId] = ts;
      }
    }
    out.meta.setLogsTouched = setLogsTouched;

    const logSlots = new Set([
      ...Object.keys(l.setLogs),
      ...Object.keys(r.setLogs),
      ...Object.keys(setLogsTouched),
    ]);
    for (const slotId of logSlots) {
      const byId = new Map();
      const ingestLogs = (list, fallbackTs) => {
        for (const rawItem of list || []) {
          const item = normalizeSetLogItem(rawItem, fallbackTs);
          if (!item) continue;
          const existing = byId.get(item.id);
          if (!existing) {
            byId.set(item.id, item);
          } else {
            const cmp = tsMs(item.updatedAt) - tsMs(existing.updatedAt);
            if (cmp > 0 || (cmp === 0 && preferLocalOnTie && fallbackTs === localFallbackTs)) {
              byId.set(item.id, item);
            }
          }
        }
      };
      ingestLogs(r.setLogs[slotId], remoteFallbackTs);
      ingestLogs(l.setLogs[slotId], localFallbackTs);

      const kept = [];
      for (const [entryId, item] of byId.entries()) {
        const delTs = setLogsDeleted[entryId];
        if (delTs && tsMs(delTs) >= tsMs(item.updatedAt || EPOCH_ISO)) {
          continue;
        }
        kept.push(item);
      }
      kept.sort((a, b) => tsMs(a.ts) - tsMs(b.ts) || a.id.localeCompare(b.id));
      if (kept.length) {
        out.setLogs[slotId] = kept;
      }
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

  function normalizeWorkoutLogs(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [id, entry] of Object.entries(raw)) {
      if (!entry || typeof entry !== 'object') continue;
      const cloned = typeof structuredClone === 'function' ? structuredClone(entry) : JSON.parse(JSON.stringify(entry));
      out[id] = { ...cloned, id: cloned.id || id };
    }
    return out;
  }

  function mergeWorkoutLogs(localLogs, remoteLogs, preferLocalOnTie) {
    const l = normalizeWorkoutLogs(localLogs);
    const r = normalizeWorkoutLogs(remoteLogs);
    const allIds = new Set([...Object.keys(l), ...Object.keys(r)]);
    const out = {};
    for (const id of allIds) {
      const a = l[id];
      const b = r[id];
      if (a && !b) { out[id] = a; continue; }
      if (!a && b) { out[id] = b; continue; }
      const diff = tsMs(a.updatedAt) - tsMs(b.updatedAt);
      const win = diff > 0 ? a : (diff < 0 ? b : (preferLocalOnTie ? a : b));
      const lose = win === a ? b : a;
      // Preserve Notion page binding if one side already synced it
      out[id] = {
        ...win,
        notionPageId: win.notionPageId || lose.notionPageId || '',
        notionUrl: win.notionUrl || lose.notionUrl || '',
        notionSyncedAt: win.notionSyncedAt || lose.notionSyncedAt || '',
      };
    }
    return out;
  }

  function mergeBodyWeight(localState, remoteState, preferLocalOnTie) {
    const lVal = normalizeWeightStr(localState?.bodyWeightKg);
    const rVal = normalizeWeightStr(remoteState?.bodyWeightKg);
    const lTs = localState?.bodyWeightUpdatedAt || (lVal ? EPOCH_ISO : '');
    const rTs = remoteState?.bodyWeightUpdatedAt || (rVal ? EPOCH_ISO : '');
    if (!lVal && !rVal) return { bodyWeightKg: '', bodyWeightUpdatedAt: '' };
    if (lVal && !rVal) return { bodyWeightKg: lVal, bodyWeightUpdatedAt: lTs };
    if (!lVal && rVal) return { bodyWeightKg: rVal, bodyWeightUpdatedAt: rTs };
    const diff = tsMs(lTs) - tsMs(rTs);
    if (diff > 0 || (diff === 0 && preferLocalOnTie)) {
      return { bodyWeightKg: lVal, bodyWeightUpdatedAt: lTs };
    }
    return { bodyWeightKg: rVal, bodyWeightUpdatedAt: rTs };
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
        bodyWeightKg: normalizeWeightStr(remoteState?.bodyWeightKg),
        bodyWeightUpdatedAt: typeof remoteState?.bodyWeightUpdatedAt === 'string' ? remoteState.bodyWeightUpdatedAt : '',
        workoutLogs: normalizeWorkoutLogs(remoteState?.workoutLogs),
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
        bodyWeightKg: normalizeWeightStr(localState?.bodyWeightKg),
        bodyWeightUpdatedAt: typeof localState?.bodyWeightUpdatedAt === 'string' ? localState.bodyWeightUpdatedAt : '',
        workoutLogs: normalizeWorkoutLogs(localState?.workoutLogs),
        weeks: cloneWeeksNormalized(localState?.weeks),
        rollbackEpoch: localEpoch,
        rolledBackAt: typeof localState?.rolledBackAt === 'string' ? localState.rolledBackAt : '',
        adoptedRollback: 'local',
      };
    }

    const localTs = tsMs(localState?.updatedAt);
    const remoteTs = tsMs(remoteState?.updatedAt);
    const preferLocalOnTie = localTs >= remoteTs;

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
    const bw = mergeBodyWeight(localState, remoteState, preferLocalOnTie);

    return {
      split: basePrefs?.split || altPrefs?.split || 'bodypart',
      activeSession: basePrefs?.activeSession || altPrefs?.activeSession || 'chest',
      mode: basePrefs?.mode || altPrefs?.mode || 'm45',
      autoTimer: typeof basePrefs?.autoTimer === 'boolean' ? basePrefs.autoTimer : Boolean(altPrefs?.autoTimer),
      timerSound: typeof basePrefs?.timerSound === 'boolean' ? basePrefs.timerSound : (altPrefs?.timerSound !== false),
      bodyWeightKg: bw.bodyWeightKg,
      bodyWeightUpdatedAt: bw.bodyWeightUpdatedAt,
      workoutLogs: mergeWorkoutLogs(localState?.workoutLogs, remoteState?.workoutLogs, preferLocalOnTie),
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

  function parseDefaultRepHint(repsText) {
    const text = String(repsText || '');
    if (!text) return '';
    const rangeMatch = /(\d+)\s*[–\-~至到]\s*(\d+)/.exec(text);
    if (rangeMatch) return String(Math.round((Number(rangeMatch[1]) + Number(rangeMatch[2])) / 2));
    const singleMatch = /(\d+)/.exec(text);
    return singleMatch ? singleMatch[1] : '';
  }

  function isTimedPrescription(repsText) {
    return /秒|分钟/.test(String(repsText || ''));
  }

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

  function formatSetEntryShort(entry, isBodyweight = false) {
    if (!entry) return '';
    const reps = entry.reps || '-';
    if (entry.unit === 'sec') {
      return entry.weight ? `+${entry.weight}kg × ${reps}秒` : `${reps}秒`;
    }
    if (entry.weight) {
      return isBodyweight ? `+${entry.weight}kg × ${reps}` : `${entry.weight}kg × ${reps}`;
    }
    return isBodyweight ? `自重 × ${reps}` : `${reps}次`;
  }

  function evaluateSlotProgression(weekObj, slot, sessionId, { strictRecorded = false, displayMode = 'm45', isBodyweight = false } = {}) {
    const w = normalizeWeekObj(weekObj);
    const target = resolveSlotTarget(w, slot, sessionId, { strictRecorded, displayMode });
    const setCount = target.sets;
    const upperBound = target.upperBound;
    const isWorking = slot.block !== 'warmup';
    const rxText = slot.rx?.reps || slot[displayMode]?.reps || slot.m45?.reps || '';
    const defaultUnit = isTimedPrescription(rxText) ? 'sec' : 'reps';

    // Dynamic setLogs path (per-set kg x reps, Top-Set Rule 03)
    if (isDynamicSlotActive(w, slot.slotId)) {
      const logs = (w.setLogs[slot.slotId] || []).slice();
      const loggedCount = logs.length;
      const allDone = !target.modeUnknown && setCount > 0 && loggedCount >= setCount;

      let totalVolumeKg = 0;
      let topWeightNum = null;
      let topWeightVal = '';
      for (const l of logs) {
        const wn = parsePositiveNumber(l.weight);
        const rn = parsePositiveNumber(l.reps);
        if (l.unit !== 'sec' && wn != null && rn != null) {
          totalVolumeKg += wn * rn;
        }
        if (wn != null && (topWeightNum == null || wn > topWeightNum)) {
          topWeightNum = wn;
          topWeightVal = l.weight;
        }
      }
      totalVolumeKg = Math.round(totalVolumeKg * 10) / 10;

      // Top-Set sets: all sets performed at the highest working weight (warmup lighter sets excluded)
      const topSets = topWeightNum != null
        ? logs.filter((l) => parsePositiveNumber(l.weight) === topWeightNum)
        : (isBodyweight ? logs : []);

      const topRepsParsed = topSets.map((l) => parsePositiveNumber(l.reps));
      const topSetCount = topSets.length;
      const topHasEnoughSets = !target.modeUnknown && setCount > 0 && topSetCount >= setCount;
      const topAllRepsRecorded = upperBound != null && topHasEnoughSets && topRepsParsed.every((n) => n != null);
      const topAllRepsHitTarget = topAllRepsRecorded && topRepsParsed.every((n) => n >= upperBound);

      const hasWeightBasis = Boolean(topWeightVal) || isBodyweight;
      const hitOverload = Boolean(
        isWorking && hasWeightBasis && topHasEnoughSets && (upperBound == null || topAllRepsHitTarget)
      );
      const needsRepsHint = Boolean(
        isWorking && hasWeightBasis && topHasEnoughSets && upperBound != null && !topAllRepsRecorded
      );
      const shortRepsHint = Boolean(
        isWorking && hasWeightBasis && topHasEnoughSets && upperBound != null && topAllRepsRecorded && !topAllRepsHitTarget
      );

      const repsSummary = topSets.length
        ? topSets.map((l) => (l.reps || '-')).join('/')
        : (logs.length ? logs.map((l) => (l.reps || '-')).join('/') : '');
      const detailSummary = logs.map((l) => formatSetEntryShort(l, isBodyweight)).join(' · ');

      return {
        isDynamic: true,
        setLogs: logs,
        loggedCount,
        checks: logs.map(() => true),
        reps: logs.map((l) => l.reps || ''),
        parsedReps: logs.map((l) => parsePositiveNumber(l.reps)),
        weightVal: topWeightVal,
        topWeightVal,
        topSetCount,
        totalVolumeKg,
        upperBound,
        targetSets: setCount,
        mode: target.mode,
        modeUnknown: target.modeUnknown,
        allDone,
        allRepsRecorded: topAllRepsRecorded,
        allRepsHitTarget: topAllRepsHitTarget,
        repsSummary,
        detailSummary,
        hitOverload,
        needsRepsHint,
        shortRepsHint,
      };
    }

    // Legacy V3 path (fixed sets[] + reps[] + single weights[slotId])
    const rawSets = Array.isArray(w.sets?.[slot.slotId]) ? w.sets[slot.slotId] : [];
    const rawReps = Array.isArray(w.reps?.[slot.slotId]) ? w.reps[slot.slotId] : [];
    const checks = Array.from({ length: setCount }, (_, i) => Boolean(rawSets[i]));
    const reps = Array.from({ length: setCount }, (_, i) => (rawReps[i] != null ? String(rawReps[i]) : ''));
    const weightVal = (w.weights?.[slot.slotId] || '').trim();
    const allDone = !target.modeUnknown && setCount > 0 && checks.every(Boolean);

    const parsedReps = reps.map((v) => {
      const n = Number(String(v).trim());
      return Number.isFinite(n) && n > 0 ? n : null;
    });
    const recordedCount = parsedReps.filter((n) => n != null).length;
    const allRepsRecorded = upperBound != null && setCount > 0 && recordedCount === setCount;
    const allRepsHitTarget = allRepsRecorded && parsedReps.every((n) => n >= upperBound);
    const repsSummary = recordedCount > 0 ? parsedReps.map((n) => (n == null ? '-' : String(n))).join('/') : '';

    const hitOverload = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && (upperBound == null || allRepsHitTarget)
    );
    const needsRepsHint = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && upperBound != null && !allRepsRecorded
    );
    const shortRepsHint = Boolean(
      isWorking && !target.modeUnknown && weightVal && allDone && upperBound != null && allRepsRecorded && !allRepsHitTarget
    );

    const virtualLogs = getEffectiveSetLogs(w, slot.slotId, { defaultUnit });
    let totalVolumeKg = 0;
    const wNum = parsePositiveNumber(weightVal);
    if (wNum != null && defaultUnit !== 'sec') {
      for (let i = 0; i < checks.length; i++) {
        if (checks[i] && parsedReps[i] != null) totalVolumeKg += wNum * parsedReps[i];
      }
    }

    return {
      isDynamic: false,
      setLogs: virtualLogs,
      loggedCount: checks.filter(Boolean).length,
      checks,
      reps,
      parsedReps,
      weightVal,
      topWeightVal: weightVal,
      topSetCount: checks.filter(Boolean).length,
      totalVolumeKg: Math.round(totalVolumeKg * 10) / 10,
      upperBound,
      targetSets: setCount,
      mode: target.mode,
      modeUnknown: target.modeUnknown,
      allDone,
      allRepsRecorded,
      allRepsHitTarget,
      repsSummary,
      detailSummary: virtualLogs.map((l) => formatSetEntryShort(l, isBodyweight)).join(' · '),
      hitOverload,
      needsRepsHint,
      shortRepsHint,
    };
  }

  /* ── 自动时长推算 + 体重 × 时长 × 强度 MET 消耗量估算 ── */
  function estimateWorkoutDuration(timestamps, totalSets) {
    const sets = Math.max(1, Number(totalSets) || 1);
    const minMinutes = Math.max(8, Math.round(sets * 1.4));
    const maxMinutes = Math.max(20, Math.round(sets * 5.2));
    const fallbackMinutes = Math.max(10, Math.round(sets * 2.5 + 5));

    const validMs = (timestamps || [])
      .map(tsMs)
      .filter((ms) => ms > Date.UTC(2020, 0, 1))
      .sort((a, b) => a - b);

    if (validMs.length < 2) {
      return { minutes: fallbackMinutes, source: 'sets-fallback', rawSpanMin: null };
    }

    const spanMin = Math.round((validMs[validMs.length - 1] - validMs[0]) / 60000) + 2;
    if (spanMin < minMinutes) {
      return { minutes: Math.max(minMinutes, fallbackMinutes), source: 'clamped-min', rawSpanMin: spanMin };
    }
    if (spanMin > maxMinutes) {
      return { minutes: Math.min(maxMinutes, Math.max(fallbackMinutes, Math.round(sets * 3.0 + 6))), source: 'clamped-max', rawSpanMin: spanMin };
    }
    return { minutes: spanMin, source: 'timestamps', rawSpanMin: spanMin };
  }

  function estimateCalories({ bodyWeightKg, durationMin, totalSets, primarySets = 0, weightedSets = 0 }) {
    const bw = parsePositiveNumber(bodyWeightKg);
    const mins = parsePositiveNumber(durationMin);
    const sets = Math.max(0, Number(totalSets) || 0);
    if (bw == null || mins == null || sets === 0) {
      return {
        valid: false,
        estimatedKcal: 0,
        kcalMin: 0,
        kcalMax: 0,
        effectiveMet: 0,
        formulaText: '',
      };
    }

    const primaryRatio = sets > 0 ? Math.min(1, Math.max(0, primarySets / sets)) : 0;
    const weightedRatio = sets > 0 ? Math.min(1, Math.max(0, weightedSets / sets)) : 0;
    const density = sets / Math.max(10, mins); // sets per minute

    let met;
    if (weightedRatio === 0 && primaryRatio < 0.25) {
      // Pure bodyweight / foot-ankle / mobility session
      met = 3.5 + Math.min(0.6, Math.max(0, (density - 0.3) * 1.5));
    } else {
      const base = 4.6;
      const compoundBonus = primaryRatio * 1.0;
      const densityAdj = Math.max(-0.5, Math.min(0.7, (density - 0.35) * 2.5));
      met = base + compoundBonus + densityAdj;
    }

    const effectiveMet = Math.round(Math.max(3.5, Math.min(6.5, met)) * 10) / 10;
    const rawKcal = effectiveMet * bw * (mins / 60);
    const estimatedKcal = Math.max(5, Math.round(rawKcal));
    const kcalMin = Math.max(5, Math.round((estimatedKcal * 0.86) / 5) * 5);
    const kcalMax = Math.max(kcalMin + 5, Math.round((estimatedKcal * 1.14) / 5) * 5);
    const formulaText = `${effectiveMet} MET × ${bw} kg × (${mins} / 60 h) ≈ ${estimatedKcal} kcal（区间 ${kcalMin}–${kcalMax}）`;

    return {
      valid: true,
      estimatedKcal,
      kcalMin,
      kcalMax,
      effectiveMet,
      formulaText,
    };
  }

  return {
    EPOCH_ISO,
    ensureMeta,
    normalizeWeekObj,
    normalizeWeightStr,
    normalizeRepsStr,
    normalizeWorkoutLogs,
    parseRepUpperBound,
    parseDefaultRepHint,
    isTimedPrescription,
    isDynamicSlotActive,
    getEffectiveSetLogs,
    formatSetEntryShort,
    resolveSlotTarget,
    evaluateSlotProgression,
    estimateWorkoutDuration,
    estimateCalories,
    recordSetChange,
    recordRepChange,
    recordSetLogAdd,
    recordSetLogUpdate,
    recordSetLogDelete,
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
