// Only explicit changes to the original catalogues. The caller authenticates
// the owner and holds the room lock; no URL or Notion property comes from input.
const readingFields = {
  learned: ["已学习"],
  mastered: ["已掌握", "已精通"],
  favorite: ["毛裤喜欢"]
};
const stages = {
  fingers: ["收藏", "待练习", "练习中", "已攻克"],
  songs: ["收藏", "待练习", "练习中", "能弹唱"]
};
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const conflict = () => fail(409, "原库进度或字段有变化，请重新核对");
const badChange = () => fail(400, "原库进度变更格式无效");
const normalize = id => typeof id === "string" ? id.replaceAll("-", "").toLowerCase() : "";

function groupChanges(room, changes) {
  if (!Array.isArray(changes)) badChange();
  const pages = new Map();
  for (const change of changes) {
    if (!change || typeof change !== "object" || Array.isArray(change) ||
        Object.keys(change).length !== 4 ||
        !["id","key","before","value"].every(k => Object.hasOwn(change, k))) badChange();
    const {id, key, before, value} = change;
    if (typeof id !== "string" || !/^[a-f0-9]{32}$/i.test(id) || typeof key !== "string") badChange();
    if (room === "reading") {
      if (!Object.hasOwn(readingFields, key) || typeof before !== "boolean" || typeof value !== "boolean") badChange();
    } else if (key !== "stage" || !Object.values(stages).some(opts => opts.includes(before) && opts.includes(value))) {
      badChange();
    }
    const pageId = normalize(id);
    if (!pages.has(pageId)) pages.set(pageId, new Map());
    const fields = pages.get(pageId);
    const previous = fields.get(key);
    if (previous && (previous.before !== before || previous.value !== value)) badChange();
    fields.set(key, {before, value});
  }
  return pages;
}

function inspect(page, id, sources, changes, expectedSource, verify = false) {
  const parent = normalize(page?.parent?.data_source_id);
  const sourceKey = sources.get(parent);
  if (!sourceKey || normalize(page?.id) !== id || page.archived || page.in_trash ||
      (page.object && page.object !== "page") ||
      (page.parent.type && page.parent.type !== "data_source_id")) fail(404, "未找到有效的原库条目");
  if (expectedSource && expectedSource !== sourceKey) conflict();
  const fields = page.properties;
  if (!fields || typeof fields !== "object") conflict();
  const updates = {};
  for (const [key, {before, value}] of changes) {
    let name, current;
    if (sourceKey === "reading") {
      const names = readingFields[key].filter(k => Object.hasOwn(fields, k));
      if (names.length !== 1) conflict();
      name = names[0];
      const prop = fields[name];
      if (prop?.type !== "checkbox" || typeof prop.checkbox !== "boolean") conflict();
      current = prop.checkbox;
    } else {
      name = "练习进度";
      const prop = fields[name];
      if (prop?.type !== "select" || typeof prop.select?.name !== "string") conflict();
      if (!stages[sourceKey].includes(before) || !stages[sourceKey].includes(value)) badChange();
      current = prop.select.name;
    }
    if (current === value) continue;
    if (verify || current !== before) conflict();
    updates[name] = value;
  }
  return {sourceKey, updates};
}

export async function syncOriginals({room, field, changes, query, source}) {
  if (field !== "progress" || (room !== "reading" && room !== "guitar")) badChange();
  const pages = groupChanges(room, changes);
  if (!pages.size) return;
  const sources = new Map();
  const ids = new Map();
  for (const key of room === "reading" ? ["reading"] : ["fingers", "songs"]) {
    const id = await source(key);
    if (!normalize(id) || sources.has(normalize(id))) fail(503, "原库授权配置有误");
    sources.set(normalize(id), key);
    ids.set(key, id);
  }
  // Validate every page before any write. Select by existing option ID so a
  // renamed/deleted choice cannot be recreated by a name-based Notion PATCH.
  const options = new Map();
  const pending = [];
  for (const [id, fields] of pages) {
    const path = "/pages/" + id;
    const {sourceKey, updates} = inspect(await query("GET", path), id, sources, fields);
    if (!Object.keys(updates).length) continue;
    if (sourceKey !== "reading") {
      if (!options.has(sourceKey)) {
        const ds = await query("GET", "/data_sources/" + encodeURIComponent(ids.get(sourceKey)));
        const prop = ds?.properties?.练习进度;
        if (normalize(ds?.id) !== normalize(ids.get(sourceKey)) || ds.archived || ds.in_trash ||
            prop?.type !== "select" || !Array.isArray(prop.select?.options)) conflict();
        options.set(sourceKey, prop.select.options);
      }
      const matches = options.get(sourceKey).filter(o => o.name === updates.练习进度);
      if (matches.length !== 1 || typeof matches[0].id !== "string" || !matches[0].id) conflict();
      pending.push({id, path, fields, sourceKey, optionId: matches[0].id});
    } else {
      pending.push({id, path, fields, sourceKey});
    }
  }
  for (const {id, path, fields, sourceKey, optionId} of pending) {
    // Re-read immediately before PATCH. Notion does not provide a conditional
    // update across pages, so retries must also skip already-applied changes.
    const {updates} = inspect(await query("GET", path), id, sources, fields, sourceKey);
    const properties = {};
    for (const [name, value] of Object.entries(updates)) {
      properties[name] = optionId ? {select:{id:optionId}} : {checkbox:value};
    }
    if (!Object.keys(properties).length) continue;
    await query("PATCH", path, {properties}, 1);
    inspect(await query("GET", path), id, sources, fields, sourceKey, true);
  }
}
