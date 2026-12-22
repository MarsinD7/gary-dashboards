export const MAX_TRAINING_SNAPSHOTS = 5;

export function summarizeTrainingWeeks(weeks) {
  if (!weeks || typeof weeks !== "object" || Array.isArray(weeks)) {
    return { summaryWeeks: 0, summarySets: 0 };
  }
  let summaryWeeks = 0;
  let summarySets = 0;
  for (const w of Object.values(weeks)) {
    if (!w || typeof w !== "object") continue;
    let wkSets = 0;
    const setsMap = w.sets && typeof w.sets === "object" ? w.sets : {};
    for (const arr of Object.values(setsMap)) {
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

export function sanitizeTrainingPayload(body, savedBy, nextRev, nowIso = new Date().toISOString()) {
  const weeks = body.weeks && typeof body.weeks === "object" && !Array.isArray(body.weeks)
    ? body.weeks
    : {};
  const lastWeights = body.lastWeights && typeof body.lastWeights === "object" && !Array.isArray(body.lastWeights)
    ? body.lastWeights
    : {};
  const updatedAt = typeof body.updatedAt === "string" && body.updatedAt
    ? body.updatedAt
    : nowIso;
  return {
    version: 3,
    rev: Number(nextRev) || 1,
    split: body.split === "upper-lower" ? "upper-lower" : "bodypart",
    activeSession: typeof body.activeSession === "string" ? body.activeSession.slice(0, 40) : "chest",
    mode: body.mode === "m30" ? "m30" : "m45",
    autoTimer: Boolean(body.autoTimer),
    timerSound: body.timerSound !== false,
    weeks,
    lastWeights,
    updatedAt,
    savedBy: String(savedBy || ""),
  };
}

function toSnapshotMeta(id, doc) {
  return {
    id,
    rev: Number(doc?.rev || 0),
    createdAt: doc?.createdAt || "",
    updatedAt: doc?.updatedAt || "",
    summaryWeeks: Number(doc?.summaryWeeks || 0),
    summarySets: Number(doc?.summarySets || 0),
    reason: doc?.reason || "auto",
  };
}

export async function listTrainingSnapshots(db, limit = MAX_TRAINING_SNAPSHOTS) {
  const col = db.collection("training_state").doc("owner").collection("snapshots");
  const snap = await col.orderBy("createdAt", "desc").limit(limit).get();
  const items = [];
  for (const doc of snap.docs || []) {
    items.push(toSnapshotMeta(doc.id, doc.data()));
  }
  return items;
}

export async function pruneTrainingSnapshots(db, keep = MAX_TRAINING_SNAPSHOTS) {
  const col = db.collection("training_state").doc("owner").collection("snapshots");
  const snap = await col.orderBy("createdAt", "desc").get();
  const docs = snap.docs || [];
  const stale = docs.slice(keep);
  for (const d of stale) {
    await d.ref.delete();
  }
  return docs.slice(0, keep).map((d) => toSnapshotMeta(d.id, d.data()));
}

export async function getTrainingStateWithSnapshots(db) {
  const docRef = db.collection("training_state").doc("owner");
  const snap = await docRef.get();
  const data = snap.exists ? snap.data() : null;
  const rev = data ? Number(data.rev || 0) : 0;
  const snapshots = await listTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS);
  return {
    ok: true,
    state: data,
    rev,
    updatedAt: data?.updatedAt || null,
    snapshots,
  };
}

export async function saveTrainingStateWithLock(db, body, userEmail, nowIso = new Date().toISOString()) {
  const docRef = db.collection("training_state").doc("owner");
  const snapshotsCol = docRef.collection("snapshots");

  const hasBaseRev = body.baseRev !== undefined && body.baseRev !== null && body.baseRev !== "";
  const requestedBaseRev = hasBaseRev ? Number(body.baseRev) : null;

  const txResult = await db.runTransaction(async (tx) => {
    const snap = await tx.get(docRef);
    const current = snap.exists ? snap.data() : null;
    const currentRev = current ? Number(current.rev || 0) : 0;

    if (current && requestedBaseRev !== null && requestedBaseRev !== currentRev) {
      return {
        conflict: true,
        rev: currentRev,
        state: current,
        updatedAt: current.updatedAt || null,
      };
    }

    const nextRev = currentRev + 1;
    const payload = sanitizeTrainingPayload(body, userEmail, nextRev, nowIso);

    if (current) {
      const snapId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-r${currentRev}`;
      const summary = summarizeTrainingWeeks(current.weeks);
      tx.set(snapshotsCol.doc(snapId), {
        createdAt: nowIso,
        rev: currentRev,
        updatedAt: current.updatedAt || nowIso,
        summaryWeeks: summary.summaryWeeks,
        summarySets: summary.summarySets,
        reason: "auto",
        state: current,
      });
    }

    tx.set(docRef, payload, { merge: false });
    return {
      conflict: false,
      rev: nextRev,
      updatedAt: payload.updatedAt,
      state: payload,
    };
  });

  if (txResult.conflict) {
    return txResult;
  }

  const snapshots = await pruneTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS);
  return {
    conflict: false,
    ok: true,
    rev: txResult.rev,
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
    const nextRev = currentRev + 1;

    if (current) {
      const backupId = `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-r${currentRev}`;
      const summary = summarizeTrainingWeeks(current.weeks);
      tx.set(snapshotsCol.doc(backupId), {
        createdAt: nowIso,
        rev: currentRev,
        updatedAt: current.updatedAt || nowIso,
        summaryWeeks: summary.summaryWeeks,
        summarySets: summary.summarySets,
        reason: "pre-rollback",
        state: current,
      });
    }

    const restored = sanitizeTrainingPayload(
      { ...targetData.state, updatedAt: nowIso },
      userEmail,
      nextRev,
      nowIso
    );
    tx.set(docRef, restored, { merge: false });
    return { rev: nextRev, updatedAt: nowIso, state: restored };
  });

  const snapshots = await pruneTrainingSnapshots(db, MAX_TRAINING_SNAPSHOTS);
  return {
    ok: true,
    rev: txResult.rev,
    updatedAt: txResult.updatedAt,
    state: txResult.state,
    snapshots,
  };
}
