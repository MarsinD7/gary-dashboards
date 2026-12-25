export const MAX_TRAINING_SNAPSHOTS = 5;
export const MAX_PRE_ROLLBACK_SNAPSHOTS = 2;

export function shanghaiDayKey(iso = new Date().toISOString()) {
  const d = new Date(iso);
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(safe);
}

export function rebaselineWeeksForRollback(weeks, nowIso) {
  if (!weeks || typeof weeks !== "object" || Array.isArray(weeks)) return {};
  const out = {};
  for (const [wk, rawW] of Object.entries(weeks)) {
    if (!rawW || typeof rawW !== "object") continue;
    const w = structuredClone(rawW);
    const meta = w.meta && typeof w.meta === "object" ? w.meta : {};
    const nextMeta = {
      sets: {},
      reps: {},
      weights: {},
      notes: {},
      dates: {},
      swaps: {},
      restored: {},
      extrasDeleted: {},
      sessionModes: {},
      slotTargets: {},
      setLogsDeleted: {},
      setLogsTouched: {},
    };

    // Indexed arrays: sets & reps
    for (const field of ["sets", "reps"]) {
      const slotIds = new Set([
        ...Object.keys(w[field] && typeof w[field] === "object" ? w[field] : {}),
        ...Object.keys(meta[field] && typeof meta[field] === "object" ? meta[field] : {}),
      ]);
      for (const slotId of slotIds) {
        const slotMeta = {};
        const arr = Array.isArray(w[field]?.[slotId]) ? w[field][slotId] : [];
        for (let i = 0; i < arr.length; i++) {
          slotMeta[String(i)] = {
            v: field === "sets" ? Boolean(arr[i]) : (arr[i] == null ? "" : String(arr[i]).trim()),
            ts: nowIso,
          };
        }
        const rawSlotMeta = meta[field]?.[slotId];
        if (rawSlotMeta && typeof rawSlotMeta === "object") {
          for (const [idx, entry] of Object.entries(rawSlotMeta)) {
            if (entry && typeof entry === "object" && "v" in entry) {
              slotMeta[idx] = {
                v: field === "sets" ? Boolean(entry.v) : (entry.v == null ? "" : String(entry.v).trim()),
                ts: nowIso,
              };
            }
          }
        }
        nextMeta[field][slotId] = slotMeta;
      }
    }

    // String scalar maps
    for (const field of ["weights", "notes", "dates", "swaps", "sessionModes"]) {
      const keys = new Set([
        ...Object.keys(w[field] && typeof w[field] === "object" ? w[field] : {}),
        ...Object.keys(meta[field] && typeof meta[field] === "object" ? meta[field] : {}),
      ]);
      for (const k of keys) {
        const rawEntry = meta[field]?.[k];
        const val = rawEntry && typeof rawEntry === "object" && "v" in rawEntry
          ? (rawEntry.v == null ? "" : String(rawEntry.v).trim())
          : (w[field]?.[k] == null ? "" : String(w[field][k]).trim());
        nextMeta[field][k] = { v: val, ts: nowIso };
      }
    }

    // Boolean scalar map: restored
    {
      const keys = new Set([
        ...Object.keys(w.restored && typeof w.restored === "object" ? w.restored : {}),
        ...Object.keys(meta.restored && typeof meta.restored === "object" ? meta.restored : {}),
      ]);
      for (const k of keys) {
        const rawEntry = meta.restored?.[k];
        const val = rawEntry && typeof rawEntry === "object" && "v" in rawEntry
          ? Boolean(rawEntry.v)
          : Boolean(w.restored?.[k]);
        nextMeta.restored[k] = { v: val, ts: nowIso };
      }
    }

    // Object scalar map: slotTargets
    {
      const keys = new Set([
        ...Object.keys(w.slotTargets && typeof w.slotTargets === "object" ? w.slotTargets : {}),
        ...Object.keys(meta.slotTargets && typeof meta.slotTargets === "object" ? meta.slotTargets : {}),
      ]);
      for (const k of keys) {
        const rawEntry = meta.slotTargets?.[k];
        const val = rawEntry && typeof rawEntry === "object" && "v" in rawEntry
          ? rawEntry.v
          : w.slotTargets?.[k];
        if (val && typeof val === "object") {
          nextMeta.slotTargets[k] = { v: val, ts: nowIso };
        }
      }
    }

    // Extras tombstones
    if (meta.extrasDeleted && typeof meta.extrasDeleted === "object") {
      for (const slotId of Object.keys(meta.extrasDeleted)) {
        nextMeta.extrasDeleted[slotId] = nowIso;
      }
    }

    // Extras items
    if (w.extras && typeof w.extras === "object") {
      const nextExtras = {};
      for (const [sid, list] of Object.entries(w.extras)) {
        if (!Array.isArray(list)) continue;
        nextExtras[sid] = list.map((item) =>
          item && typeof item === "object" ? { ...item, updatedAt: nowIso } : item
        );
      }
      w.extras = nextExtras;
    }

    // Dynamic setLogs & tombstones
    if (meta.setLogsDeleted && typeof meta.setLogsDeleted === "object") {
      for (const entryId of Object.keys(meta.setLogsDeleted)) {
        nextMeta.setLogsDeleted[entryId] = nowIso;
      }
    }
    if (meta.setLogsTouched && typeof meta.setLogsTouched === "object") {
      for (const slotId of Object.keys(meta.setLogsTouched)) {
        nextMeta.setLogsTouched[slotId] = nowIso;
      }
    }
    if (w.setLogs && typeof w.setLogs === "object") {
      const nextSetLogs = {};
      for (const [slotId, list] of Object.entries(w.setLogs)) {
        if (!Array.isArray(list)) continue;
        nextSetLogs[slotId] = list.map((item) =>
          item && typeof item === "object" ? { ...item, updatedAt: nowIso } : item
        );
      }
      w.setLogs = nextSetLogs;
    }

    w.meta = nextMeta;
    out[wk] = w;
  }
  return out;
}

export function summarizeTrainingWeeks(weeks) {
  if (!weeks || typeof weeks !== "object" || Array.isArray(weeks)) {
    return { summaryWeeks: 0, summarySets: 0 };
  }
  let summaryWeeks = 0;
  let summarySets = 0;
  for (const w of Object.values(weeks)) {
    if (!w || typeof w !== "object") continue;
    let wkSets = 0;
    const setLogsMap = w.setLogs && typeof w.setLogs === "object" ? w.setLogs : {};
    const setsMap = w.sets && typeof w.sets === "object" ? w.sets : {};
    const slotIds = new Set([...Object.keys(setLogsMap), ...Object.keys(setsMap)]);
    for (const slotId of slotIds) {
      if (Array.isArray(setLogsMap[slotId]) && setLogsMap[slotId].length > 0) {
        wkSets += setLogsMap[slotId].length;
        continue;
      }
      const arr = setsMap[slotId];
      if (!Array.isArray(arr)) continue;
      for (const v of arr) {
        if (v === true) wkSets += 1;
      }
    }
    if (wkSets > 0) summaryWeeks += 1;
    summarySets += wkSets;
  }
  return { summaryWeeks, summarySets };
}

function parseNonNegInt(raw) {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  }
  if (typeof raw === "string" && /^\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  return null;
}

export function sanitizeTrainingPayload(body, savedBy, nextRev, nowIso = new Date().toISOString()) {
  const weeks = body.weeks && typeof body.weeks === "object" && !Array.isArray(body.weeks)
    ? body.weeks
    : {};
  const lastWeights = body.lastWeights && typeof body.lastWeights === "object" && !Array.isArray(body.lastWeights)
    ? body.lastWeights
    : {};
  const workoutLogs = body.workoutLogs && typeof body.workoutLogs === "object" && !Array.isArray(body.workoutLogs)
    ? body.workoutLogs
    : {};
  const bodyWeightKg = typeof body.bodyWeightKg === "string" || typeof body.bodyWeightKg === "number"
    ? String(body.bodyWeightKg).trim().slice(0, 16)
    : "";
  const bodyWeightUpdatedAt = typeof body.bodyWeightUpdatedAt === "string" ? body.bodyWeightUpdatedAt : "";
  const updatedAt = typeof body.updatedAt === "string" && body.updatedAt
    ? body.updatedAt
    : nowIso;
  const rollbackEpoch = parseNonNegInt(body.rollbackEpoch) ?? 0;
  const rolledBackAt = typeof body.rolledBackAt === "string" ? body.rolledBackAt : "";
  return {
    version: 3,
    rev: Number(nextRev) || 1,
    rollbackEpoch,
    rolledBackAt,
    split: body.split === "upper-lower" ? "upper-lower" : "bodypart",
    activeSession: typeof body.activeSession === "string" ? body.activeSession.slice(0, 40) : "chest",
    mode: body.mode === "m30" ? "m30" : "m45",
    autoTimer: Boolean(body.autoTimer),
    timerSound: body.timerSound !== false,
    bodyWeightKg,
    bodyWeightUpdatedAt,
    workoutLogs,
    weeks,
    lastWeights,
    updatedAt,
    savedBy: String(savedBy || ""),
  };
}

function toSnapshotMeta(id, doc) {
  const dayKey = doc?.dayKey
    || (id.startsWith("day-") ? id.slice(4) : "")
    || shanghaiDayKey(doc?.createdAt || "");
  return {
    id,
    dayKey,
    rev: Number(doc?.rev || 0),
    createdAt: doc?.createdAt || "",
    updatedAt: doc?.updatedAt || "",
    summaryWeeks: Number(doc?.summaryWeeks || 0),
    summarySets: Number(doc?.summarySets || 0),
    reason: doc?.reason || "daily",
  };
}

function sortDocsByCreatedDesc(docs) {
  return docs.slice().sort((a, b) => {
    const av = String(a.data()?.createdAt || "");
    const bv = String(b.data()?.createdAt || "");
    return bv.localeCompare(av);
  });
}

function partitionSnapshots(docs) {
  const preRollback = [];
  const daily = [];
  const legacyAuto = [];
  for (const d of docs) {
    const data = d.data() || {};
    if (data.reason === "pre-rollback") {
      preRollback.push(d);
    } else if (data.reason === "daily" || d.id.startsWith("day-")) {
      daily.push(d);
    } else {
      legacyAuto.push(d);
    }
  }
  daily.sort((a, b) => {
    const ak = String(a.data()?.dayKey || (a.id.startsWith("day-") ? a.id.slice(4) : "") || a.data()?.createdAt || "");
    const bk = String(b.data()?.dayKey || (b.id.startsWith("day-") ? b.id.slice(4) : "") || b.data()?.createdAt || "");
    return bk.localeCompare(ak);
  });
  return {
    preRollback: sortDocsByCreatedDesc(preRollback),
    daily,
    legacyAuto: sortDocsByCreatedDesc(legacyAuto),
  };
}

export async function listTrainingSnapshots(db, keepDays = MAX_TRAINING_SNAPSHOTS) {
  const col = db.collection("training_state").doc("owner").collection("snapshots");
  const snap = await col.orderBy("createdAt", "desc").get();
  const { preRollback, daily, legacyAuto } = partitionSnapshots(snap.docs || []);
  const keptLegacy = legacyAuto.slice(0, Math.max(0, keepDays - daily.length));
  const kept = sortDocsByCreatedDesc([
    ...daily.slice(0, keepDays),
    ...keptLegacy,
    ...preRollback.slice(0, MAX_PRE_ROLLBACK_SNAPSHOTS),
  ]);
  return kept.map((d) => toSnapshotMeta(d.id, d.data()));
}

export async function pruneTrainingSnapshots(db, keepDays = MAX_TRAINING_SNAPSHOTS, keepPreRollback = MAX_PRE_ROLLBACK_SNAPSHOTS) {
  const col = db.collection("training_state").doc("owner").collection("snapshots");
  const snap = await col.orderBy("createdAt", "desc").get();
  const { preRollback, daily, legacyAuto } = partitionSnapshots(snap.docs || []);
  const keepDaily = daily.slice(0, keepDays);
  const keepLegacy = legacyAuto.slice(0, Math.max(0, keepDays - keepDaily.length));
  const keepRollback = preRollback.slice(0, keepPreRollback);

  const stale = [
    ...daily.slice(keepDays),
    ...legacyAuto.slice(keepLegacy.length),
    ...preRollback.slice(keepPreRollback),
  ];
  for (const d of stale) {
    await d.ref.delete();
  }
  const kept = sortDocsByCreatedDesc([...keepDaily, ...keepLegacy, ...keepRollback]);
  return kept.map((d) => toSnapshotMeta(d.id, d.data()));
}

export async function getTrainingStateWithSnapshots(db) {
  const docRef = db.collection("training_state").doc("owner");
  const snap = await docRef.get();
  const data = snap.exists ? snap.data() : null;
  const rev = data ? Number(data.rev || 0) : 0;
  const rollbackEpoch = data ? Number(data.rollbackEpoch || 0) : 0;
  const snapshots = await listTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS);
  return {
    ok: true,
    state: data,
    rev,
    rollbackEpoch,
    updatedAt: data?.updatedAt || null,
    snapshots,
  };
}

export async function saveTrainingStateWithLock(db, body, userEmail, nowIso = new Date().toISOString()) {
  const requestedBaseRev = parseNonNegInt(body?.baseRev);
  if (requestedBaseRev === null) {
    return {
      invalidBaseRev: true,
      conflict: false,
      code: "BASE_REV_REQUIRED",
      error: "baseRev is required and must be a non-negative integer",
    };
  }

  const docRef = db.collection("training_state").doc("owner");
  const snapshotsCol = docRef.collection("snapshots");
  const dayKey = shanghaiDayKey(nowIso);
  const dailyRef = snapshotsCol.doc(`day-${dayKey}`);

  const txResult = await db.runTransaction(async (tx) => {
    const [snap, dailySnap] = await Promise.all([tx.get(docRef), tx.get(dailyRef)]);
    const current = snap.exists ? snap.data() : null;
    const currentRev = current ? Number(current.rev || 0) : 0;
    const currentEpoch = current ? Number(current.rollbackEpoch || 0) : 0;
    const requestedEpoch = parseNonNegInt(body?.rollbackEpoch) ?? 0;

    if (requestedBaseRev !== currentRev || (current && requestedEpoch < currentEpoch)) {
      return {
        conflict: true,
        rev: currentRev,
        rollbackEpoch: currentEpoch,
        state: current,
        updatedAt: current?.updatedAt || null,
      };
    }

    const nextRev = currentRev + 1;
    const effectiveEpoch = Math.max(currentEpoch, requestedEpoch);
    const effectiveRolledBackAt =
      requestedEpoch === currentEpoch && current?.rolledBackAt
        ? current.rolledBackAt
        : (typeof body.rolledBackAt === "string" ? body.rolledBackAt : "");
    const payload = sanitizeTrainingPayload(
      { ...body, rollbackEpoch: effectiveEpoch, rolledBackAt: effectiveRolledBackAt },
      userEmail,
      nextRev,
      nowIso
    );

    if (current && !dailySnap.exists) {
      const summary = summarizeTrainingWeeks(current.weeks);
      tx.set(dailyRef, {
        createdAt: nowIso,
        dayKey,
        rev: currentRev,
        updatedAt: current.updatedAt || nowIso,
        summaryWeeks: summary.summaryWeeks,
        summarySets: summary.summarySets,
        reason: "daily",
        state: current,
      });
    }

    tx.set(docRef, payload, { merge: false });
    return {
      conflict: false,
      rev: nextRev,
      rollbackEpoch: effectiveEpoch,
      updatedAt: payload.updatedAt,
      state: payload,
    };
  });

  if (txResult.conflict) {
    return txResult;
  }

  const snapshots = await pruneTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS, MAX_PRE_ROLLBACK_SNAPSHOTS);
  return {
    conflict: false,
    ok: true,
    rev: txResult.rev,
    rollbackEpoch: txResult.rollbackEpoch,
    updatedAt: txResult.updatedAt,
    snapshots,
  };
}

export async function rollbackTrainingSnapshot(db, snapshotId, userEmail, nowIso = new Date().toISOString()) {
  const cleanId = String(snapshotId || "").trim();
  if (!cleanId || cleanId.includes("/")) {
    const err = new Error("Invalid snapshotId");
    err.status = 400;
    throw err;
  }

  const docRef = db.collection("training_state").doc("owner");
  const snapshotsCol = docRef.collection("snapshots");
  const targetRef = snapshotsCol.doc(cleanId);

  const txResult = await db.runTransaction(async (tx) => {
    const [curSnap, targetSnap] = await Promise.all([tx.get(docRef), tx.get(targetRef)]);
    if (!targetSnap.exists) {
      const err = new Error("Snapshot not found");
      err.status = 404;
      throw err;
    }
    const targetData = targetSnap.data();
    if (!targetData?.state || typeof targetData.state !== "object") {
      const err = new Error("Snapshot data is corrupted");
      err.status = 422;
      throw err;
    }

    const current = curSnap.exists ? curSnap.data() : null;
    const currentRev = current ? Number(current.rev || 0) : 0;
    const currentEpoch = current ? Number(current.rollbackEpoch || 0) : 0;
    const nextRev = currentRev + 1;
    const nextEpoch = currentEpoch + 1;

    if (current) {
      const backupId = `pre-rollback-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-r${currentRev}`;
      const summary = summarizeTrainingWeeks(current.weeks);
      tx.set(snapshotsCol.doc(backupId), {
        createdAt: nowIso,
        dayKey: shanghaiDayKey(nowIso),
        rev: currentRev,
        updatedAt: current.updatedAt || nowIso,
        summaryWeeks: summary.summaryWeeks,
        summarySets: summary.summarySets,
        reason: "pre-rollback",
        state: current,
      });
    }

    const rebaselinedWeeks = rebaselineWeeksForRollback(targetData.state.weeks, nowIso);
    const restored = sanitizeTrainingPayload(
      {
        ...targetData.state,
        weeks: rebaselinedWeeks,
        rollbackEpoch: nextEpoch,
        rolledBackAt: nowIso,
        updatedAt: nowIso,
      },
      userEmail,
      nextRev,
      nowIso
    );
    tx.set(docRef, restored, { merge: false });
    return { rev: nextRev, rollbackEpoch: nextEpoch, updatedAt: nowIso, state: restored };
  });

  const snapshots = await pruneTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS, MAX_PRE_ROLLBACK_SNAPSHOTS);
  return {
    ok: true,
    rev: txResult.rev,
    rollbackEpoch: txResult.rollbackEpoch,
    updatedAt: txResult.updatedAt,
    state: txResult.state,
    snapshots,
  };
}
