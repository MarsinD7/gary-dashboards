export const NOTION_TRAINING_LOG_DB = {
  label: "力量训练日志｜Workout Log",
  databaseId: process.env.NOTION_DB_TRAINING_LOG || "44154584-e153-81b5-9cf8-f057eff6c05d",
  dataSourceId: process.env.NOTION_DS_TRAINING_LOG || "44154584-e153-81cb-b308-000be5750a36",
};

export const ALLOWED_TRAINING_LOG_TAGS = new Set([
  "胸",
  "背",
  "肩",
  "二头三头",
  "下肢 A",
  "下肢 B",
  "上肢 A",
  "上肢 B",
  "足踝稳定",
  "自定义",
]);

function roundNum(val, decimals = 1) {
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
}

function richText(content) {
  const text = String(content ?? "").slice(0, 1900);
  if (!text) return [];
  return [{ type: "text", text: { content: text } }];
}

function formatSetCell(entry, isBodyweight) {
  if (!entry || typeof entry !== "object") return "";
  const reps = String(entry.reps ?? "").trim() || "-";
  const weight = String(entry.weight ?? "").trim();
  if (entry.unit === "sec") {
    return weight ? `+${weight}kg×${reps}秒` : `${reps}秒`;
  }
  if (weight) {
    return isBodyweight ? `+${weight}kg×${reps}` : `${weight}×${reps}`;
  }
  return isBodyweight ? `自重×${reps}` : `${reps}次`;
}

export function validateTrainingLogInput(log) {
  if (!log || typeof log !== "object" || Array.isArray(log)) {
    const err = new Error("Invalid training log payload");
    err.status = 400;
    throw err;
  }
  const date = String(log.date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const err = new Error("Training log date must be YYYY-MM-DD");
    err.status = 400;
    throw err;
  }
  const exercises = Array.isArray(log.exercises) ? log.exercises.filter((e) => e && typeof e === "object") : [];
  if (!exercises.length) {
    const err = new Error("Training log must contain at least one exercise");
    err.status = 400;
    throw err;
  }
  if (exercises.length > 80) {
    const err = new Error("Too many exercises in one training log");
    err.status = 400;
    throw err;
  }

  const rawTags = Array.isArray(log.tags) ? log.tags : [];
  const tags = [];
  for (const t of rawTags) {
    const clean = String(t || "").trim();
    if (ALLOWED_TRAINING_LOG_TAGS.has(clean) && !tags.includes(clean)) {
      tags.push(clean);
    }
  }
  if (!tags.length) tags.push("自定义");

  const title = String(log.title || "").trim() || `${date} · ${tags.join(" + ")}`;
  const bodyWeightKg = roundNum(log.bodyWeightKg, 1);
  const durationMin = roundNum(log.durationMin, 0);
  const totalSets = roundNum(log.totalSets, 0) ?? exercises.reduce((sum, ex) => sum + (Array.isArray(ex.sets) ? ex.sets.length : 0), 0);
  const totalVolumeKg = roundNum(log.totalVolumeKg, 1) ?? 0;
  const estimatedKcal = roundNum(log.estimatedKcal, 0) ?? 0;
  const kcalMin = roundNum(log.kcalMin, 0);
  const kcalMax = roundNum(log.kcalMax, 0);
  const effectiveMet = roundNum(log.effectiveMet, 1);
  const note = String(log.note || "").trim().slice(0, 1800);
  const formulaText = String(log.formulaText || "").trim().slice(0, 400);
  const notionPageId = String(log.notionPageId || "").trim();

  return {
    id: String(log.id || date).slice(0, 60),
    date,
    title: title.slice(0, 140),
    tags,
    bodyWeightKg: bodyWeightKg != null && bodyWeightKg > 0 ? bodyWeightKg : null,
    durationMin: durationMin != null && durationMin >= 0 ? durationMin : null,
    totalSets: Math.max(0, totalSets),
    totalVolumeKg: Math.max(0, totalVolumeKg),
    estimatedKcal: Math.max(0, estimatedKcal),
    kcalMin,
    kcalMax,
    effectiveMet,
    formulaText,
    note,
    notionPageId,
    exercises: exercises.map((ex) => ({
      name: String(ex.name || ex.moveId || "未命名动作").slice(0, 80),
      part: String(ex.part || "").slice(0, 30),
      equipment: String(ex.equipment || "").slice(0, 30),
      sessionTitle: String(ex.sessionTitle || "").slice(0, 40),
      block: String(ex.block || "").slice(0, 20),
      volumeKg: Math.max(0, roundNum(ex.volumeKg, 1) ?? 0),
      note: String(ex.note || "").trim().slice(0, 300),
      sets: (Array.isArray(ex.sets) ? ex.sets : []).slice(0, 30).map((s) => ({
        weight: String(s?.weight ?? "").trim().slice(0, 16),
        reps: String(s?.reps ?? "").trim().slice(0, 16),
        unit: s?.unit === "sec" ? "sec" : "reps",
      })),
    })),
  };
}

export function buildTrainingLogProperties(rawLog) {
  const log = validateTrainingLogInput(rawLog);
  const props = {
    "训练标题": {
      title: richText(log.title),
    },
    "训练日期": {
      date: { start: log.date },
    },
    "课表与部位": {
      multi_select: log.tags.map((name) => ({ name })),
    },
    "总组数": {
      number: log.totalSets,
    },
    "总容量 (kg)": {
      number: log.totalVolumeKg,
    },
    "估算消耗 (kcal)": {
      number: log.estimatedKcal,
    },
    "备注": {
      rich_text: richText(log.note),
    },
  };
  if (log.bodyWeightKg != null) {
    props["当前体重 (kg)"] = { number: log.bodyWeightKg };
  } else {
    props["当前体重 (kg)"] = { number: null };
  }
  if (log.durationMin != null) {
    props["时长 (分)"] = { number: log.durationMin };
  } else {
    props["时长 (分)"] = { number: null };
  }
  return props;
}

export function buildTrainingLogBlocks(rawLog) {
  const log = validateTrainingLogInput(rawLog);
  const summaryParts = [];
  if (log.bodyWeightKg != null) summaryParts.push(`体重 ${log.bodyWeightKg} kg`);
  if (log.durationMin != null) summaryParts.push(`时长 ${log.durationMin} 分钟`);
  summaryParts.push(`共 ${log.exercises.length} 个动作 / ${log.totalSets} 组`);
  if (log.totalVolumeKg > 0) summaryParts.push(`总容量 ${log.totalVolumeKg.toLocaleString("en-US")} kg（按录入值）`);
  if (log.estimatedKcal > 0) {
    const range = log.kcalMin && log.kcalMax ? `（区间 ${log.kcalMin}–${log.kcalMax}）` : "";
    summaryParts.push(`估算消耗约 ${log.estimatedKcal} kcal${range}`);
  }

  const calloutLines = [summaryParts.join(" · ")];
  if (log.formulaText) {
    calloutLines.push(`估算依据：${log.formulaText}`);
  }

  const blocks = [
    {
      object: "block",
      type: "callout",
      callout: {
        icon: { type: "emoji", emoji: "📋" },
        color: "gray_background",
        rich_text: richText(calloutLines.join("\n")),
      },
    },
    {
      object: "block",
      type: "heading_2",
      heading_2: {
        rich_text: richText("动作明细（逐组 kg × 次）"),
      },
    },
  ];

  const headerRow = {
    object: "block",
    type: "table_row",
    table_row: {
      cells: [
        richText("动作"),
        richText("部位 / 器械"),
        richText("逐组记录"),
        richText("组数"),
        richText("容量 (kg)"),
      ],
    },
  };

  const dataRows = log.exercises.map((ex) => {
    const isBw = ex.equipment === "自重";
    const detail = ex.sets.map((s) => formatSetCell(s, isBw)).join(" / ") || "-";
    const meta = [ex.part, ex.equipment].filter(Boolean).join(" · ") || "-";
    const volStr = ex.volumeKg > 0 ? ex.volumeKg.toLocaleString("en-US") : "-";
    return {
      object: "block",
      type: "table_row",
      table_row: {
        cells: [
          richText(ex.name),
          richText(meta),
          richText(detail),
          richText(`${ex.sets.length} 组`),
          richText(volStr),
        ],
      },
    };
  });

  blocks.push({
    object: "block",
    type: "table",
    table: {
      table_width: 5,
      has_column_header: true,
      has_row_header: false,
      children: [headerRow, ...dataRows],
    },
  });

  const extraNotes = [];
  if (log.note) extraNotes.push(`总结备注：${log.note}`);
  for (const ex of log.exercises) {
    if (ex.note) extraNotes.push(`${ex.name}：${ex.note}`);
  }
  if (extraNotes.length) {
    blocks.push({
      object: "block",
      type: "heading_3",
      heading_3: {
        rich_text: richText("训练备注"),
      },
    });
    for (const line of extraNotes) {
      blocks.push({
        object: "block",
        type: "bulleted_list_item",
        bulleted_list_item: {
          rich_text: richText(line),
        },
      });
    }
  }

  return blocks;
}

export function findExistingLogPageByDate(pages, dateIso) {
  if (!Array.isArray(pages) || !dateIso) return null;
  const matches = pages.filter((p) => {
    if (!p || p.archived || p.in_trash) return false;
    const start = p.properties?.["训练日期"]?.date?.start || "";
    return String(start).slice(0, 10) === dateIso;
  });
  if (!matches.length) return null;
  matches.sort((a, b) => String(b.last_edited_time || "").localeCompare(String(a.last_edited_time || "")));
  return matches[0];
}

async function replacePageChildren(pageId, blocks, notionRequest, version) {
  let cursor = undefined;
  const existingIds = [];
  while (true) {
    const qs = cursor ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}` : "?page_size=100";
    const res = await notionRequest("GET", `/blocks/${pageId}/children${qs}`, version);
    for (const blk of res?.results || []) {
      if (blk?.id && !blk.archived && !blk.in_trash) {
        existingIds.push(blk.id);
      }
    }
    if (!res?.has_more || !res?.next_cursor) break;
    cursor = res.next_cursor;
  }

  for (const blkId of existingIds) {
    try {
      await notionRequest("DELETE", `/blocks/${blkId}`, version);
    } catch {
      // Ignore already-archived blocks
    }
  }

  if (blocks.length) {
    await notionRequest("PATCH", `/blocks/${pageId}/children`, version, { children: blocks });
  }
}

export async function syncTrainingLogToNotion(rawLog, {
  forceCreate = false,
  notionRequest,
  queryCollection,
  dbConfig = NOTION_TRAINING_LOG_DB,
  versionNew = "2025-09-03",
  versionLegacy = "2022-06-28",
} = {}) {
  const log = validateTrainingLogInput(rawLog);
  const properties = buildTrainingLogProperties(log);
  const children = buildTrainingLogBlocks(log);
  const syncedAt = new Date().toISOString();

  let targetPage = null;

  if (!forceCreate) {
    // 1. Prefer explicit notionPageId if still active
    if (log.notionPageId) {
      try {
        const candidate = await notionRequest("GET", `/pages/${log.notionPageId}`, versionNew);
        if (candidate && !candidate.archived && !candidate.in_trash) {
          targetPage = candidate;
        }
      } catch {
        targetPage = null;
      }
    }

    // 2. Fall back to querying database for an existing active entry on the same date (idempotent)
    if (!targetPage && typeof queryCollection === "function") {
      const pages = await queryCollection(dbConfig);
      targetPage = findExistingLogPageByDate(pages, log.date);
    }
  }

  if (targetPage && targetPage.id) {
    const updated = await notionRequest("PATCH", `/pages/${targetPage.id}`, versionNew, { properties });
    await replacePageChildren(targetPage.id, children, notionRequest, versionNew);
    return {
      ok: true,
      mode: "updated",
      logId: log.id,
      date: log.date,
      pageId: updated.id || targetPage.id,
      url: updated.url || targetPage.url || "",
      syncedAt,
    };
  }

  let created = null;
  if (dbConfig.dataSourceId) {
    try {
      created = await notionRequest("POST", "/pages", versionNew, {
        parent: { type: "data_source_id", data_source_id: dbConfig.dataSourceId },
        properties,
        children,
      });
    } catch (err) {
      if (err?.notionStatus !== 404 && err?.notionStatus !== 400) throw err;
    }
  }
  if (!created) {
    created = await notionRequest("POST", "/pages", versionLegacy, {
      parent: { database_id: dbConfig.databaseId },
      properties,
      children,
    });
  }

  return {
    ok: true,
    mode: "created",
    logId: log.id,
    date: log.date,
    pageId: created.id,
    url: created.url || "",
    syncedAt,
  };
}
