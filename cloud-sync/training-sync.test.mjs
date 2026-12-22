import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  MAX_TRAINING_SNAPSHOTS,
  getTrainingStateWithSnapshots,
  rollbackTrainingSnapshot,
  saveTrainingStateWithLock,
} from "./training-store.mjs";

const require = createRequire(import.meta.url);
const CORE = require("../training/state-core.js");

function createFakeFirestore() {
  const docs = new Map();
  const colApi = (prefix) => ({
    doc(id) {
      const key = `${prefix}/${id}`;
      return {
        id,
        key,
        async get() {
          const val = docs.get(key);
          return {
            id,
            exists: val !== undefined,
            data: () => (val === undefined ? undefined : structuredClone(val)),
          };
        },
        async set(data) {
          docs.set(key, structuredClone(data));
        },
        async delete() {
          docs.delete(key);
        },
        collection(sub) {
          return colApi(`${key}/${sub}`);
        },
      };
    },
    orderBy(field, dir = "asc") {
      let maxCount = Infinity;
      const query = {
        limit(n) {
          maxCount = n;
          return query;
        },
        async get() {
          const entries = [];
          for (const [k, v] of docs.entries()) {
            if (!k.startsWith(prefix + "/")) continue;
            const rest = k.slice(prefix.length + 1);
            if (rest.includes("/")) continue;
            entries.push({ id: rest, key: k, val: v });
          }
          entries.sort((a, b) => {
            const av = String(a.val?.[field] || "");
            const bv = String(b.val?.[field] || "");
            return dir === "desc" ? bv.localeCompare(av) : av.localeCompare(bv);
          });
          return {
            docs: entries.slice(0, maxCount).map((e) => ({
              id: e.id,
              data: () => structuredClone(e.val),
              ref: {
                async delete() {
                  docs.delete(e.key);
                },
              },
            })),
          };
        },
      };
      return query;
    },
  });

  return {
    collection: (name) => colApi(name),
    async runTransaction(fn) {
      const staged = [];
      const tx = {
        async get(ref) {
          return ref.get();
        },
        set(ref, data) {
          staged.push({ ref, data: structuredClone(data) });
        },
      };
      const result = await fn(tx);
      for (const op of staged) {
        await op.ref.set(op.data);
      }
      return result;
    },
  };
}

test("P0-2: optimistic lock rejects stale baseRev with conflict and preserves newer cloud state", async () => {
  const db = createFakeFirestore();

  const r1 = await saveTrainingStateWithLock(db, {
    baseRev: 0,
    weeks: { "2026-W52": { sets: { "ch-p1": [true, true, true, true] } } },
    updatedAt: "2026-12-22T01:00:00.000Z",
  }, "owner@example.com", "2026-12-22T01:00:00.000Z");
  assert.equal(r1.conflict, false);
  assert.equal(r1.rev, 1);

  const r2 = await saveTrainingStateWithLock(db, {
    baseRev: 1,
    weeks: { "2026-W52": { sets: { "ch-p1": [true, true, true, true], "bk-p1": [true, true, true] } } },
    updatedAt: "2026-12-22T01:05:00.000Z",
  }, "owner@example.com", "2026-12-22T01:05:00.000Z");
  assert.equal(r2.conflict, false);
  assert.equal(r2.rev, 2);

  // Stale client still thinks baseRev is 1 -> must get 409 conflict without overwriting rev 2
  const stale = await saveTrainingStateWithLock(db, {
    baseRev: 1,
    weeks: { "2026-W52": { sets: { "ch-p1": [true, false, false, false] } } },
    updatedAt: "2026-12-22T01:06:00.000Z",
  }, "owner@example.com", "2026-12-22T01:06:00.000Z");
  assert.equal(stale.conflict, true);
  assert.equal(stale.rev, 2);
  assert.deepEqual(stale.state.weeks["2026-W52"].sets["bk-p1"], [true, true, true]);
});

test("P0-2: keeps at most 5 cloud snapshots and rolls back cleanly while backing up pre-rollback state", async () => {
  const db = createFakeFirestore();
  for (let i = 0; i < 8; i++) {
    const ts = `2026-12-22T01:0${i}:00.000Z`;
    const res = await saveTrainingStateWithLock(db, {
      baseRev: i,
      weeks: { "2026-W52": { sets: { "ch-p1": Array(i + 1).fill(true) } } },
      updatedAt: ts,
    }, "owner@example.com", ts);
    assert.equal(res.conflict, false);
    assert.equal(res.rev, i + 1);
  }

  const loaded = await getTrainingStateWithSnapshots(db);
  assert.equal(loaded.rev, 8);
  assert.equal(loaded.snapshots.length, MAX_TRAINING_SNAPSHOTS);
  assert.deepEqual(loaded.snapshots.map((s) => s.rev), [7, 6, 5, 4, 3]);

  const targetSnap = loaded.snapshots.find((s) => s.rev === 5);
  const rolled = await rollbackTrainingSnapshot(db, targetSnap.id, "owner@example.com", "2026-12-22T02:00:00.000Z");
  assert.equal(rolled.ok, true);
  assert.equal(rolled.rev, 9);
  assert.equal(rolled.state.weeks["2026-W52"].sets["ch-p1"].length, 5);
  assert.equal(rolled.snapshots.length, MAX_TRAINING_SNAPSHOTS);
  assert.equal(rolled.snapshots[0].reason, "pre-rollback");
  assert.equal(rolled.snapshots[0].rev, 8);
});

test("P0-2: two-device LWW merge preserves independent edits and tombstones prevent resurrection", () => {
  const baseWeek = CORE.normalizeWeekObj({});
  CORE.recordSetChange(baseWeek, "ch-p1", 0, true, 4, "2026-12-22T01:00:00.000Z");
  CORE.recordSetChange(baseWeek, "ch-p1", 1, true, 4, "2026-12-22T01:00:00.000Z");
  CORE.recordRepChange(baseWeek, "ch-p1", 0, "8", 4, "2026-12-22T01:00:00.000Z");
  CORE.recordRepChange(baseWeek, "ch-p1", 1, "8", 4, "2026-12-22T01:00:00.000Z");
  CORE.recordScalarField(baseWeek, "weights", "ch-p1", "70", "2026-12-22T01:00:00.000Z");
  CORE.recordExtraAdd(baseWeek, "chest", { slotId: "ex-1", moveId: "ez-bar-curl", sets: 3 }, "2026-12-22T01:00:00.000Z");

  // Device A: unchecks set 2, clears reps[1], deletes extra ex-1
  const devA = {
    updatedAt: "2026-12-22T01:05:00.000Z",
    weeks: { "2026-W52": structuredClone(baseWeek) },
  };
  CORE.recordSetChange(devA.weeks["2026-W52"], "ch-p1", 1, false, 4, "2026-12-22T01:05:00.000Z");
  CORE.recordRepChange(devA.weeks["2026-W52"], "ch-p1", 1, "", 4, "2026-12-22T01:05:00.000Z");
  CORE.recordExtraDelete(devA.weeks["2026-W52"], "chest", "ex-1", "2026-12-22T01:05:00.000Z");

  // Device B (stale copy of baseWeek): edits another exercise bk-p1
  const devB = {
    updatedAt: "2026-12-22T01:04:00.000Z",
    weeks: { "2026-W52": structuredClone(baseWeek) },
  };
  CORE.recordSetChange(devB.weeks["2026-W52"], "bk-p1", 0, true, 3, "2026-12-22T01:04:00.000Z");
  CORE.recordScalarField(devB.weeks["2026-W52"], "weights", "bk-p1", "60", "2026-12-22T01:04:00.000Z");

  const merged = CORE.mergeTrainingStates(devB, devA);
  const w = merged.weeks["2026-W52"];

  // Both devices' edits survive
  assert.equal(w.sets["bk-p1"][0], true);
  assert.equal(w.weights["bk-p1"], "60");
  assert.equal(w.sets["ch-p1"][0], true);
  assert.equal(w.reps["ch-p1"][0], "8");

  // Device A's uncheck, cleared rep, and deleted extra do NOT resurrect
  assert.equal(w.sets["ch-p1"][1], false);
  assert.equal(w.reps["ch-p1"][1], "");
  assert.equal(w.extras["chest"], undefined);
});

test("P0-3: short mode completion hits overload, full mode missing 1 set does not, legacy unknown does not guess, and switching mode preserves history", () => {
  const benchSlot = {
    slotId: "ch-p1",
    block: "primary",
    moveId: "bench-press",
    m30: { sets: 3, reps: "5–8 次", rest: 150, rir: "2" },
    m45: { sets: 4, reps: "5–8 次", rest: 150, rir: "2" },
  };

  // Case 1: Logged in 30-min mode (3 sets x 8 reps @ 70kg) -> hitOverload must be true even when displayMode is switched to m45
  const wShort = CORE.normalizeWeekObj({});
  CORE.recordSessionMode(wShort, "chest", "m30", "2026-12-22T01:00:00.000Z");
  CORE.recordSlotTarget(wShort, "ch-p1", { sets: 3, upperBound: 8, mode: "m30" }, "2026-12-22T01:00:00.000Z");
  for (let i = 0; i < 3; i++) {
    CORE.recordSetChange(wShort, "ch-p1", i, true, 3, "2026-12-22T01:00:00.000Z");
    CORE.recordRepChange(wShort, "ch-p1", i, "8", 3, "2026-12-22T01:00:00.000Z");
  }
  CORE.recordScalarField(wShort, "weights", "ch-p1", "70", "2026-12-22T01:00:00.000Z");
  const evShortUnderM45 = CORE.evaluateSlotProgression(wShort, benchSlot, "chest", { strictRecorded: true, displayMode: "m45" });
  assert.equal(evShortUnderM45.modeUnknown, false);
  assert.equal(evShortUnderM45.mode, "m30");
  assert.equal(evShortUnderM45.targetSets, 3);
  assert.equal(evShortUnderM45.hitOverload, true);

  // Case 2: Logged in 45-min mode (4 sets target), only completed 3 sets -> must NOT trigger hitOverload even if UI switches to m30
  const wFullShorted = CORE.normalizeWeekObj({});
  CORE.recordSessionMode(wFullShorted, "chest", "m45", "2026-12-22T02:00:00.000Z");
  CORE.recordSlotTarget(wFullShorted, "ch-p1", { sets: 4, upperBound: 8, mode: "m45" }, "2026-12-22T02:00:00.000Z");
  for (let i = 0; i < 3; i++) {
    CORE.recordSetChange(wFullShorted, "ch-p1", i, true, 4, "2026-12-22T02:00:00.000Z");
    CORE.recordRepChange(wFullShorted, "ch-p1", i, "8", 4, "2026-12-22T02:00:00.000Z");
  }
  CORE.recordScalarField(wFullShorted, "weights", "ch-p1", "70", "2026-12-22T02:00:00.000Z");
  const evFullUnderM30 = CORE.evaluateSlotProgression(wFullShorted, benchSlot, "chest", { strictRecorded: true, displayMode: "m30" });
  assert.equal(evFullUnderM30.modeUnknown, false);
  assert.equal(evFullUnderM30.mode, "m45");
  assert.equal(evFullUnderM30.targetSets, 4);
  assert.equal(evFullUnderM30.hitOverload, false);

  // Case 3: Legacy record with NO sessionModes and NO slotTargets -> marked modeUnknown, must NOT guess or trigger hitOverload
  const wLegacy = CORE.normalizeWeekObj({
    sets: { "ch-p1": [true, true, true] },
    reps: { "ch-p1": ["8", "8", "8"] },
    weights: { "ch-p1": "70" },
  });
  const evLegacy = CORE.evaluateSlotProgression(wLegacy, benchSlot, "chest", { strictRecorded: true, displayMode: "m30" });
  assert.equal(evLegacy.modeUnknown, true);
  assert.equal(evLegacy.hitOverload, false);
});

test("P1-7: training slot dates sync across devices and clearing date writes tombstone without resurrecting", () => {
  const base = CORE.normalizeWeekObj({});
  CORE.recordScalarField(base, "dates", "ch-p1", "2026-12-21", "2026-12-21T10:00:00.000Z");

  const devA = { updatedAt: "2026-12-22T02:00:00.000Z", weeks: { "2026-W52": structuredClone(base) } };
  CORE.recordScalarField(devA.weeks["2026-W52"], "dates", "ch-p1", "", "2026-12-22T02:00:00.000Z");

  const devB = { updatedAt: "2026-12-22T01:00:00.000Z", weeks: { "2026-W52": structuredClone(base) } };
  CORE.recordScalarField(devB.weeks["2026-W52"], "dates", "bk-p1", "2026-12-22", "2026-12-22T01:00:00.000Z");

  const merged = CORE.mergeTrainingStates(devB, devA);
  assert.equal(merged.weeks["2026-W52"].dates["ch-p1"], undefined);
  assert.equal(merged.weeks["2026-W52"].dates["bk-p1"], "2026-12-22");
});


