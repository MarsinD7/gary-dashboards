"use strict";

const storageKey = "series-100-watchlist-v1";
const statuses = {
  none: "未标记",
  queue: "待看",
  watching: "在看",
  watched: "已看完",
};
const seed = {};
const byId = new Map(CATALOG.map((show, index) => [show.imdbId, { ...show, rank: index + 1 }]));
const shows = [...byId.values()];
const archive = {};
const editorial = {
  tt0903747: {
    tt3032476: "同一叙事宇宙，专注角色如何一步步越过自己的道德底线。",
    tt5071412: "一个家庭被犯罪生意拖进泥潭，越想脱身，越得把局做大。",
    tt0141842: "家庭生活和犯罪事业纠缠在一起，越了解主角，越难替他辩护。",
    tt0286486: "核心人物越擅长解决眼前问题，自己制造的长期麻烦便越难收拾。",
    tt5348176: "擅长犯罪的人渴望换一种人生，旧日选择却一直塑造他的关系。",
  },
  tt7660850: {
    tt0804503: "把职场里的地位、欲望与身份伪装都写进复杂的人物关系。",
    tt1870479: "同样通过新闻公司观察传媒、资本和政治如何互相牵动。",
    tt1856010: "适合想继续看权力交易、私人关系和机构运作交缠的人。",
    tt0248654: "一家人的共同生意逼他们面对各自的家庭角色和长期积累的矛盾。",
    tt2575988: "把投资、创始团队和控制权争夺拍成冷幽默喜剧。",
  },
  tt5687612: {
    tt4374208: "亲密关系的狼狈和可爱并存，用尖刻幽默写成年人相处。",
    tt4370596: "从女性日常和家庭关系里捕捉温柔与尴尬，人物说话留有余地。",
    tt5024912: "女性友情与亲密关系并行，角色在尴尬与误会中逐渐看清自己。",
    tt3228420: "让不擅长亲密的人谈恋爱，用黑色幽默写自我破坏和脆弱。",
    tt4094300: "同样把叙事形式变成主角的心理语言，观众能听见她如何理解自己。",
  },
};
const el = id => document.getElementById(id);
const detail = el("detail");
const detailBody = el("detail-body");
const settings = el("settings");
const grid = el("grid");
const search = el("search");
const genre = el("genre");
const format = el("format");
const sort = el("sort");
let view = "all";
let filter = "all";
let selected = null;
let detailTab = "info";
let includeWatched = false;
let toastTimer;

const emptyRecord = { status: "none", favorite: false, rating: null, note: "", updated: "" };
let notionSync = { syncedAt: "", records: {} };

function normalizeRecords(input) {
  const normalized = {};
  if (input === null || typeof input !== "object" || Array.isArray(input)) return normalized;
  for (const [id, value] of Object.entries(input)) {
    if (!byId.has(id) || !value || typeof value !== "object" ||
        !Object.hasOwn(statuses, value.status) || typeof value.favorite !== "boolean") continue;
    normalized[id] = {
      status: value.status,
      favorite: value.favorite,
      rating: typeof value.rating === "number" && value.rating >= 0 && value.rating <= 10
        ? value.rating : null,
      note: typeof value.note === "string" ? value.note.slice(0, 10000) : "",
      updated: typeof value.updated === "string" ? value.updated : "",
    };
  }
  return normalized;
}

function readRecords() {
  try {
    return { ...seed, ...normalizeRecords(JSON.parse(localStorage.getItem(storageKey))) };
  } catch {
    return { ...seed };
  }
}

function formatSyncTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d).replace("T", " ");
}

function hasExplicitData(rec) {
  return Boolean(rec && (rec.status !== "none" || rec.favorite || rec.rating !== null || rec.note));
}

let records = readRecords();
function recordFor(id) {
  const local = records[id];
  const remote = notionSync.records[id];
  if (!local && !remote) return emptyRecord;
  if (!local) return remote;
  if (!remote) return local;
  if (!local.updated) return hasExplicitData(remote) ? remote : local;
  if (remote.updated && remote.updated > local.updated) return remote;
  return local;
}
const isWatched = id => recordFor(id).status === "watched";
const escapeHtml = text => String(text).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);

function updateSyncUI() {
  const stamp = formatSyncTime(notionSync.syncedAt);
  const footer = el("sync-status");
  if (footer) footer.textContent = stamp ? "观剧档案 · 已同步 Notion（" + stamp + "）" : "观剧档案";
  const note = el("sync-note");
  if (note && stamp) {
    note.textContent = "已自动同步 Notion 剧集库（" + stamp + "）。本机操作保存在当前浏览器，Notion 有更新时会自动生效。";
  }
  const clearBtn = el("clear-local");
  if (clearBtn) {
    const count = Object.keys(records).length;
    clearBtn.hidden = !(stamp && count > 0);
    if (count > 0) clearBtn.textContent = "以 Notion 为准清除本机覆盖（" + count + "）";
  }
}

function message(text) {
  const toast = el("toast");
  toast.textContent = text;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3500);
}

function commit(successMessage) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
    if (successMessage) message(successMessage);
  } catch {
    message("浏览器无法保存记录。可先导出备份，保留本次修改。");
  }
  updateSyncUI();
  renderCatalog();
}

function updateRecord(id, patch, successMessage) {
  records[id] = { ...recordFor(id), ...patch, updated: new Date().toISOString() };
  commit(successMessage);
  const show = byId.get(id);
  window.GaryNotionSync?.push("series", {
    id,
    pageId: notionSync.records[id]?.pageId || "",
    zh: show?.zh || "",
    en: show?.en || "",
    createIfMissing: Boolean(show),
    item: show ? { imdbId: show.imdbId, zh: show.zh, en: show.en } : undefined,
    patch,
  });
}

function score(show) {
  return show.imdb.toFixed(1);
}

function dateLabel(date) {
  return date.replaceAll("-", ".");
}

function dates(show) {
  const start = dateLabel(show.finalStart);
  const end = dateLabel(show.finalEnd);
  const finalRange = start === end ? start : start + " 至 " + end;
  return '<dl class="dates"><div><dt>首播</dt><dd>' + dateLabel(show.first) +
    '</dd></div><div><dt>最终季</dt><dd>' + finalRange + '</dd></div></dl>';
}

function tags(labels, theme = false) {
  return labels.map(label => '<span class="tag' + (theme ? ' theme' : '') + '">' +
    escapeHtml(label) + '</span>').join("");
}

function formatLabel(show) {
  return show.limited ? "限定剧" : show.seasons + " 季";
}

function checkButton(id) {
  const checked = isWatched(id);
  return '<button type="button" class="action" data-action="watched" data-id="' + id +
    '" aria-label="看完标记：' + escapeHtml(byId.get(id).zh) + '" aria-pressed="' + checked + '"><span class="checkmark" aria-hidden="true">' +
    (checked ? "✓" : "") + '</span><span>' + (checked ? "已看完" : "看完") + '</span></button>';
}

function likeButton(id) {
  const liked = recordFor(id).favorite;
  return '<button type="button" class="action" data-action="favorite" data-id="' + id +
    '" aria-label="喜欢：' + escapeHtml(byId.get(id).zh) + '" aria-pressed="' + liked +
    '"><span class="heart" aria-hidden="true">' + (liked ? "♥" : "♡") + "</span></button>";
}

function scoreMarkup(show) {
  return '<span class="score"><small>IMDb</small><strong>' + score(show) + '</strong></span>';
}

function renderCard(show) {
  const id = show.imdbId;
  const record = recordFor(id);
  const myScore = record.rating !== null ? '<span>我的 ' + record.rating + '</span>' : '';
  return '<article class="card"><div class="card-top"><span class="card-meta"><span class="rank">#' +
    String(show.rank).padStart(2, "0") + '</span><span>' + formatLabel(show) +
    '</span>' + myScore + '</span>' + scoreMarkup(show) + '</div><h3><button type="button" data-action="info" data-id="' +
    id + '">' + escapeHtml(show.zh) + '</button></h3><p class="english" lang="en">' +
    escapeHtml(show.en) + '</p><div class="tags">' + tags(show.genres) +
    '</div><p class="summary">' + escapeHtml(show.summary) + '</p>' + dates(show) +
    '<div class="card-bottom"><div class="actions-start">' + checkButton(id) + likeButton(id) +
    '</div><button class="action quiet" type="button" data-action="similar" data-id="' + id +
    '" aria-label="相似推荐：' + escapeHtml(show.zh) + '">相似推荐</button></div></article>';
}

function searchKey(text) {
  return text.normalize("NFKD").toLowerCase().replace(/\p{Mark}|\p{Punctuation}/gu, "");
}

const searchIndex = new Map(shows.map(show => [show.imdbId, searchKey(
  [show.zh, show.en, ...show.genres, ...show.themes].join(" "),
)]));

function compare(first, second) {
  switch (sort.value) {
    case "end": return second.finalEnd.localeCompare(first.finalEnd) || first.rank - second.rank;
    case "first": return first.first.localeCompare(second.first) || first.rank - second.rank;
    case "short": return first.seasons - second.seasons || first.rank - second.rank;
    default: return first.rank - second.rank;
  }
}

function matchesStatus(show) {
  const record = recordFor(show.imdbId);
  if (filter === "favorite") return record.favorite;
  if (filter === "unwatched") return record.status !== "watched";
  if (filter === "all") {
    return view === "all" || record.status !== "none" || record.favorite ||
      record.rating !== null || Boolean(record.note);
  }
  return record.status === filter;
}

function renderCatalog() {
  const query = searchKey(search.value).trim().split(/\s+/).filter(Boolean);
  const activeGenre = genre.value;
  const activeFormat = format.value;
  const filtered = shows.filter(show => matchesStatus(show) &&
    (!activeGenre || show.genres.includes(activeGenre)) &&
    (!activeFormat || show.limited === (activeFormat === "limited")) &&
    query.every(word => searchIndex.get(show.imdbId).includes(word))
  ).sort(compare);
  grid.innerHTML = filtered.map(renderCard).join("");
  el("result-count").textContent = filtered.length + " 部剧集";
  el("empty").hidden = filtered.length > 0;
  el("empty-description").textContent = (query.length || activeGenre || activeFormat)
    ? "试试其他关键词或筛选条件。"
    : "可以在任一剧集上勾选看完、点喜欢，或在详情中加入待看。";
  for (const button of document.querySelectorAll("[data-view]")) {
    if (button.dataset.view === view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  for (const button of document.querySelectorAll("[data-filter]")) {
    button.setAttribute("aria-pressed", String(button.dataset.filter === filter));
    button.hidden = view === "library" && button.dataset.filter === "unwatched";
  }
  el("catalog-title").textContent = view === "library" ? "我的片单" : "剧集目录";
  el("catalog-description").textContent = view === "library"
    ? "按观看状态查看收藏与进度。"
    : "精选英美剧、国际佳作与限定剧，IMDb 评分可排序。";
  const entries = shows.map(show => recordFor(show.imdbId));
  const watched = entries.filter(record => record.status === "watched").length;
  el("progress-count").textContent = watched + " / " + shows.length;
  el("progress-bar").value = watched;
  el("watching-count").textContent = entries.filter(record => record.status === "watching").length;
  el("queue-count").textContent = entries.filter(record => record.status === "queue").length;
  el("favorite-count").textContent = entries.filter(record => record.favorite).length;
}

function browse(nextView, nextFilter = "all", scroll = true) {
  view = nextView;
  filter = nextFilter;
  search.value = "";
  genre.value = "";
  format.value = "";
  renderCatalog();
  if (scroll) el("catalog").scrollIntoView({ block: "start" });
}

function renderArchive(show) {
  const saved = archive[show.imdbId];
  if (!saved) return "";
  return '<details class="archive"><summary>展开历史讨论（含剧透）</summary>' +
    '<h4>档案记录的用户观点与问题</h4><ul>' +
    saved.points.map(point => "<li>" + escapeHtml(point) + "</li>").join("") +
    '</ul><p class="detail-note">讨论主题：' + escapeHtml(saved.topics) +
    '</p><p class="detail-note">来源：《影视观赏与思考档案》</p></details>';
}

function renderInfo(show) {
  const id = show.imdbId;
  const record = recordFor(id);
  const statusChoices = Object.entries(statuses).map(([value, label]) =>
    '<option value="' + value + '"' + (value === record.status ? " selected" : "") +
    '>' + label + '</option>').join("");
  return '<div class="tags">' + tags(show.genres) + tags(show.themes, true) +
    '</div><p class="summary">' + escapeHtml(show.summary) + '</p>' + dates(show) +
    (show.note ? '<p class="detail-note">' + escapeHtml(show.note) + '</p>' : '') +
    '<div class="details-actions">' + checkButton(id) + likeButton(id) +
    '<label>观看状态<select id="watch-status">' + statusChoices + '</select></label></div>' +
    '<p class="links"><a href="https://www.imdb.com/title/' + id +
    '/" target="_blank" rel="noopener">IMDb 评分</a><a href="' +
    escapeHtml(show.source) + '" target="_blank" rel="noopener">播出日期来源</a></p>' +
    '<form id="personal-record" class="record"><h3>我的记录</h3>' +
    '<label>个人评分（0–10） <input id="personal-rating" type="number" min="0" max="10" step="any" value="' +
    (record.rating ?? "") + '"></label><label>观剧笔记<textarea id="personal-note" maxlength="10000" rows="3">' +
    escapeHtml(record.note) +
    '</textarea></label><button type="submit" class="action primary">保存记录</button></form>' +
    renderArchive(show);
}

function recommendationList(show) {
  const curated = editorial[show.imdbId] ?? {};
  const curatedIds = Object.keys(curated);
  return shows.filter(candidate => candidate !== show &&
    (includeWatched || !isWatched(candidate.imdbId))
  ).map(candidate => {
    const sharedGenres = show.genres.filter(label => candidate.genres.includes(label));
    const sharedThemes = show.themes.filter(label => candidate.themes.includes(label));
    const reason = curated[candidate.imdbId];
    const genreWeight = sharedGenres.filter(label => label !== "剧情").length * 2.5;
    const weight = reason ? 40 - 3 * curatedIds.indexOf(candidate.imdbId)
      : 5 * sharedThemes.length + genreWeight;
    return { candidate, sharedGenres, sharedThemes, reason, weight };
  }).filter(match => match.weight > 0).sort((first, second) =>
    second.weight + second.candidate.imdb - first.weight - first.candidate.imdb ||
    first.candidate.rank - second.candidate.rank
  ).slice(0, 8);
}

function renderSimilar(show) {
  const recommendations = recommendationList(show);
  const cards = recommendations.map(({ candidate, sharedGenres, sharedThemes, reason }) => {
    const common = [...sharedThemes, ...sharedGenres.filter(genre => genre !== "剧情")];
    const why = reason ? '<p>' + escapeHtml(reason) + '</p>' : '';
    return '<article class="match"><h3><button type="button" class="text-btn" data-action="info" data-id="' +
      candidate.imdbId + '">' + escapeHtml(candidate.zh) + '</button> <span class="tag">IMDb ' +
      score(candidate) + '</span></h3>' +
      (common.length ? '<p>相似之处 · ' + escapeHtml(common.join(" · ")) + '</p>' : '') +
      why + (isWatched(candidate.imdbId) ? '<p>已看完</p>' : '') + '</article>';
  }).join("");
  return '<p class="recommendations-intro">从百部清单中匹配相近的主题和类型，并参考 IMDb 评分。</p>' +
    '<label class="recommendations-intro"><input id="include-watched" type="checkbox"' +
    (includeWatched ? " checked" : "") + '> 显示已看完的剧集</label>' +
    '<div id="recommendations" class="recommendations">' + (cards ||
      '<p class="detail-note">暂无符合条件的剧集。</p>') + '</div>';
}

function renderDetail() {
  const show = selected;
  el("detail-kicker").textContent = "剧集档案 · " + formatLabel(show);
  detailBody.innerHTML = '<div class="detail-header"><div><h2 id="detail-title">' + escapeHtml(show.zh) +
    '</h2><p class="english" lang="en">' + escapeHtml(show.en) + '</p></div>' + scoreMarkup(show) +
    '</div><div class="detail-tabs" aria-label="详情内容">' +
    ['info', 'similar'].map(tab => '<button type="button" data-detail-tab="' + tab + '" aria-pressed="' +
      (tab === detailTab) + '">' + (tab === "info" ? "简介与记录" : "相似推荐") + '</button>').join("") +
    '</div>' + (detailTab === "similar" ? renderSimilar(show) : renderInfo(show));
}

function showDetail(id, tab) {
  selected = byId.get(id);
  detailTab = tab;
  includeWatched = false;
  renderDetail();
  detail.scrollTop = 0;
  if (!detail.open) detail.showModal();
  detailBody.querySelector('[data-detail-tab="' + tab + '"]').focus({ preventScroll: true });
}

function syncDetailControls() {
  if (!detail.open || detailTab !== "info") return;
  const id = selected.imdbId;
  for (const [action, markup] of [["watched", checkButton(id)], ["favorite", likeButton(id)]]) {
    const button = detailBody.querySelector('[data-action="' + action + '"]');
    const focused = document.activeElement === button;
    button.outerHTML = markup;
    if (focused) detailBody.querySelector('[data-action="' + action + '"]').focus();
  }
  el("watch-status").value = recordFor(id).status;
}

function onAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { id, action } = button.dataset;
  if (action === "info" || action === "similar") {
    showDetail(id, action);
    return;
  }
  if (action === "favorite") {
    const favorite = !recordFor(id).favorite;
    updateRecord(id, { favorite }, favorite ? "已加入喜欢" : "已取消喜欢");
  } else if (action === "watched") {
    const status = isWatched(id) ? "none" : "watched";
    updateRecord(id, { status }, status === "watched" ? "已标记为看完" : "已撤销看完标记");
  }
  syncDetailControls();
  if (!detail.open) {
    grid.querySelector('[data-id="' + id + '"][data-action="' + action + '"]')?.focus({
      preventScroll: true,
    });
  }
}

const genres = [...new Set(shows.flatMap(show => show.genres))].sort((first, second) =>
  first.localeCompare(second, "zh-Hans")
);
for (const label of genres) genre.add(new Option(label, label));
search.addEventListener("input", renderCatalog);
for (const select of [genre, format, sort]) select.addEventListener("change", renderCatalog);
grid.addEventListener("click", onAction);
detailBody.addEventListener("click", onAction);
for (const button of document.querySelectorAll("[data-filter]")) {
  button.addEventListener("click", () => {
    filter = button.dataset.filter;
    renderCatalog();
  });
}
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => browse(button.dataset.view));
}
for (const button of document.querySelectorAll("[data-quick]")) {
  button.addEventListener("click", () => browse("library", button.dataset.quick));
}
el("reset-filters").addEventListener("click", () => browse("all"));
el("home").addEventListener("click", () => browse("all", "all", false));
for (const dialog of [detail, settings]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
}
for (const button of [el("open-settings"), el("footer-settings")]) {
  button.addEventListener("click", () => settings.showModal());
}
detailBody.addEventListener("click", event => {
  const button = event.target.closest("[data-detail-tab]");
  if (!button || button.dataset.detailTab === detailTab) return;
  detailTab = button.dataset.detailTab;
  renderDetail();
  detailBody.querySelector('[data-detail-tab="' + detailTab + '"]').focus();
});
detailBody.addEventListener("change", event => {
  if (event.target.id === "watch-status") {
    updateRecord(selected.imdbId, { status: event.target.value }, "观看状态已保存");
    syncDetailControls();
  }
  if (event.target.id === "include-watched") {
    includeWatched = event.target.checked;
    renderDetail();
    el("include-watched").focus({ preventScroll: true });
  }
});
detailBody.addEventListener("submit", event => {
  event.preventDefault();
  const rating = el("personal-rating").valueAsNumber;
  updateRecord(selected.imdbId, {
    rating: Number.isNaN(rating) ? null : rating,
    note: el("personal-note").value,
  }, "观剧记录已保存");
});

el("export").addEventListener("click", () => {
  const merged = {};
  for (const show of shows) {
    const r = recordFor(show.imdbId);
    if (hasExplicitData(r) || records[show.imdbId]) merged[show.imdbId] = r;
  }
  const backup = JSON.stringify({ schema: 1, exportedAt: new Date().toISOString(), records: merged }, null, 2);
  const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "series-watchlist-backup.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
});
el("import").addEventListener("click", () => el("backup-file").click());
el("clear-local")?.addEventListener("click", () => {
  records = {};
  commit("已清除本机覆盖，按 Notion 记录显示");
  syncDetailControls();
  settings.close();
});
el("backup-file").addEventListener("change", async event => {
  const input = event.target;
  const [file] = input.files;
  if (!file) return;
  try {
    if (file.size > 5_000_000) throw new Error("File too large");
    const backup = JSON.parse(await file.text());
    if (backup?.schema !== 1) throw new Error("Unsupported backup");
    const imported = normalizeRecords(backup.records);
    const count = Object.keys(imported).length;
    if (count === 0) throw new Error("No records");
    records = { ...records, ...imported };
    commit("已导入 " + count + " 部剧集的记录");
    settings.close();
  } catch {
    message("无法导入。请选择从本看板导出的 JSON 备份。");
  } finally {
    input.value = "";
  }
});

function applyNotionPayload(data) {
  if (!data || typeof data.records !== "object" || Array.isArray(data.records)) return;
  const normalized = normalizeRecords(data.records);
  for (const [id, rec] of Object.entries(normalized)) {
    const rawPageId = data.records[id]?.pageId;
    if (typeof rawPageId === "string" && rawPageId) rec.pageId = rawPageId;
  }
  notionSync = {
    syncedAt: typeof data.syncedAt === "string" ? data.syncedAt : "",
    records: normalized,
  };
  updateSyncUI();
  renderCatalog();
  syncDetailControls();
}

async function loadNotionSync() {
  try {
    const res = await fetch("./notion-state.json", { cache: "no-store" });
    if (!res.ok) return;
    applyNotionPayload(await res.json());
  } catch {
    // Offline or Notion snapshot not yet generated
  }
}

window.addEventListener("storage", event => {
  if (event.key !== storageKey && event.key !== null) return;
  records = readRecords();
  updateSyncUI();
  renderCatalog();
  syncDetailControls();
});
updateSyncUI();
renderCatalog();
loadNotionSync();
window.GaryNotionSync?.register("series", { onLiveState: applyNotionPayload });
