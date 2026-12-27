"use strict";

const storageKey = "cosmic-reading-archive.v1";
const statuses = { unknown: "未确认", unread: "未读", reading: "在读", read: "已读" };
const genres = ["硬科幻", "文明史诗", "哲学科幻", "其他科幻"];
const featureIds = ["fire-upon-deep", "deepness", "children-of-time", "blindsight", "diaspora"];
const favoritesSeed = [];
const ideas = [
  "黑暗森林是文明博弈的必然结果吗？",
  "意识复制与意识转移，哪一种才是真正的永生？",
  "高维文明会将低维文明视为观察对象吗？",
  "文明的发展最终会破坏宇宙本身吗？",
  "智能与意识可以完全分离吗？"
];
const views = ["library", "discover", "concepts", "sandbox", "notes"];
const blankState = () => ({ version: 1, books: [], records: {}, notes: [] });
const blankRecord = () => ({ status: "unknown", previous: "unknown", favorite: false, rating: 0, progress: 0, undoProgress: 0, review: "", startDate: "", endDate: "", lastExperienceDate: "", updated: "" });
const view = document.querySelector("#view");
const modal = document.querySelector("#dialog");
const filters = { q: "", genre: "", tag: "", series: "", status: "", sort: "recommended" };
let bookLimit = 12;
let toastTimeout;
let conceptFilters = { theme: "", origin: "" };
let notesQuery = "";
let importedFile;
let state;
let storageProblem = false;
let backfillMode = false;
let notionSync = { syncedAt: "", records: {} };

try {
  state = readBackup(window.GaryNotionSync.readStored(storageKey) || JSON.stringify(blankState()));
} catch {
  state = blankState();
  storageProblem = true;
}

const bookList = () => [...catalog.books, ...state.books];
const bookById = id => bookList().find(book => book.id === id);
function recordFor(id) {
  const local = state.records[id];
  const remote = notionSync.records[id];
  if (!local && !remote) return blankRecord();
  if (!local) return { ...blankRecord(), ...remote };
  if (!remote) return local;
  if (remote.updated && (!local.updated || remote.updated > local.updated)) {
    return { ...blankRecord(), ...remote };
  }
  return local;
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
    hour12: false
  }).format(d).replace("T", " ");
}
function updateSyncFooter() {
  const el = document.querySelector("#sync-status");
  if (!el) return;
  const stamp = formatSyncTime(notionSync.syncedAt);
  el.textContent = "思想笔记仅存本机，建议定期备份。 " + (stamp
    ? `已同步 Notion（${stamp}）· 本机修改保留在当前浏览器`
    : "阅读记录保存在当前浏览器。跨设备可通过备份迁移。");
}
const getPage = () => views.includes(location.hash.slice(1)) ? location.hash.slice(1) : "library";
const now = () => new Date().toISOString();
const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hans"));
const escape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const option = (value, label, current) => `<option value="${escape(value)}"${value === current ? " selected" : ""}>${escape(label)}</option>`;
const options = (values, current) => values.map(([value, label]) => option(value, label, current)).join("");
const labelOptions = (values, current) => options(values.map(name => [name, name]), current);
const chip = name => `<span class="chip">${escape(name)}</span>`;
const dataButton = (action, label, id = "", css = "button") => `<button type="button" class="${css}" data-action="${action}" data-id="${escape(id)}">${escape(label)}</button>`;

function save(message) {
  try {
    if (!window.GaryNotionSync.saveStored(storageKey, JSON.stringify(state))) throw Error();
    storageProblem = false;
    notify(message);
  } catch {
    storageProblem = true;
    notify("浏览器存储不可用。请导出备份以保留这次修改。");
  }
}

function notify(message) {
    if (window.GaryNotionSync.hasStorageError()) message = "本机存储失败，请在离开前导出记录";
  const messageBox = document.querySelector("#toast");
  messageBox.textContent = message;
  messageBox.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { messageBox.hidden = true; }, 3600);
}

function todayLocalIso() {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
}

function updateRecord(id, rawChanges) {
  const prev = recordFor(id);
  const changes = { ...rawChanges };
  if (!backfillMode && changes.status === "reading" && changes.progress !== prev.progress) changes.lastExperienceDate = todayLocalIso();
  // P1-7: auto-record 开始日期 (on -> reading, if empty) and 结束日期 (on -> read, if empty), unless backfillMode is on
  if (!backfillMode) {
    if (changes.status === "reading" && !Object.hasOwn(changes, "startDate") && !prev.startDate) {
      changes.startDate = todayLocalIso();
    }
    if (changes.status === "read" && !Object.hasOwn(changes, "endDate") && !prev.endDate) {
      changes.endDate = todayLocalIso();
      if (!Object.hasOwn(changes, "lastExperienceDate")) {
        changes.lastExperienceDate = changes.endDate;
      }
    }
  }
  state.records[id] = { ...prev, ...changes, updated: now() };
  save("阅读记录已更新");
  const book = bookById(id);
  const remotePatch = {};
  const before = {};
  for (const key of ["status", "favorite", "rating", "progress", "review", "startDate", "endDate", "lastExperienceDate"]) {
    if (Object.hasOwn(changes, key)) {
      remotePatch[key] = changes[key];
      if (Object.hasOwn(prev, key)) before[key] = prev[key];
    }
  }
  if (Object.keys(remotePatch).length > 0) {
    window.GaryNotionSync?.push("cosmic", {
      id,
      pageId: notionSync.records[id]?.pageId || "",
      title: book?.title || "",
      en: book?.en || "",
      patch: remotePatch,
      before,
    });
  }
}

function titleBlock(title, primary = "", isLibrary = false) {
  const heading = isLibrary ? "h2" : "h1";
  return `<header class="section-top"><${heading}>${title}</${heading}>${primary}</header>`;
}

function renderStats() {
  const books = bookList();
  const read = books.filter(book => recordFor(book.id).status === "read").length;
  const reading = books.filter(book => recordFor(book.id).status === "reading").length;
  const favorites = books.filter(book => recordFor(book.id).favorite).length;
  const stats = [
    ["", "收录作品", books.length, ""],
    ["reading", "在读", reading, ""],
    ["read", "已读", read, `<span class="progress">${books.length ? Math.round(100 * read / books.length) : 0}%</span>`],
    ["favorite", "收藏", favorites, ""]
  ];
  document.querySelector("#stats").innerHTML = stats.map(([id, label, count, sub]) =>
    `<button class="stat ${filters.status === id ? "active" : ""}" data-action="stat" data-id="${id}" aria-pressed="${filters.status === id}"><small>${label}</small><strong>${count}${sub}</strong></button>`
  ).join("");
}

function render() {
  const page = getPage();
  document.querySelector("#hero").hidden = page !== "library";
  document.querySelector("#stats").hidden = page !== "library";
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  ({ library: renderLibrary, discover: renderDiscover, concepts: renderConcepts, sandbox: renderSandbox, notes: renderNotes })[page]();
}

function renderLibrary() {
  const books = bookList();
  const tags = ["文明博弈", "第一接触", "时间因果", "意识", "空间维度", "文明演化"];
  view.innerHTML = titleBlock("阅读库", dataButton("add-book", "+ 添加书籍"), true) +
    `<div class="filters">
      <input id="book-search" type="search" value="${escape(filters.q)}" placeholder="搜索书名、作者或关键词" aria-label="搜索书籍">
      <select data-filter="genre" aria-label="科幻分类">${option("", "全部分类", filters.genre)}${labelOptions(genres, filters.genre)}</select>
      <select data-filter="status" aria-label="阅读状态">${options([["", "全部状态"], ...Object.entries(statuses), ["favorite", "已收藏"]], filters.status)}</select>
      <select data-filter="tag" aria-label="主题标签">${option("", "全部主题", filters.tag)}${labelOptions(unique(books.flatMap(book => book.tags)), filters.tag)}</select>
      <select data-filter="series" aria-label="所属系列">${option("", "全部系列", filters.series)}${labelOptions(unique(books.map(b => b.series)), filters.series)}</select>
      <select data-filter="sort" aria-label="书籍排序">${options([["recommended", "推荐排序"], ["newest", "出版从新到旧"], ["oldest", "出版从旧到新"], ["personal", "我的评分"], ["external", "Goodreads 评分"], ["title", "书名排序"]], filters.sort)}</select>
    </div>
    <div class="chips" aria-label="热门主题">
      ${tags.map(tag => `<button type="button" class="chip" data-action="tag" data-id="${tag}" aria-pressed="${filters.tag === tag}">${tag}</button>`).join("")}
    </div>
    <div id="book-results"></div>`;
  renderBooks();
}

function renderBooks() {
  const query = filters.q.trim().toLowerCase();
  const books = bookList().filter(book => {
    const record = recordFor(book.id);
    const searchable = [book.title, book.en, book.cover?.title, book.author, book.series, book.genre, book.description, ...book.tags].join(" ").toLowerCase();
    return (!query || searchable.includes(query)) &&
      (!filters.genre || book.genre === filters.genre) &&
      (!filters.status || (filters.status === "favorite" ? record.favorite : record.status === filters.status)) &&
      (!filters.series || book.series === filters.series) &&
      (!filters.tag || book.tags.includes(filters.tag));
  });
  const priority = id => featureIds.includes(id) ? featureIds.indexOf(id) + 1 : 100;
  const sorters = {
    recommended: (a, b) => priority(a.id) - priority(b.id) || b.match - a.match,
    newest: (a, b) => (b.year || 0) - (a.year || 0),
    oldest: (a, b) => (a.year || Infinity) - (b.year || Infinity),
    personal: (a, b) => recordFor(b.id).rating - recordFor(a.id).rating,
    external: (a, b) => (b.rating?.score || 0) - (a.rating?.score || 0),
    title: (a, b) => a.title.localeCompare(b.title, "zh-Hans")
  };
  books.sort(sorters[filters.sort]);
  const hasFilter = filters.q || filters.genre || filters.tag || filters.status || filters.series || filters.sort !== "recommended";
  document.querySelector("#book-results").innerHTML = `<div class="results-heading"><span>${books.length} 部作品${filters.tag ? " · " + escape(filters.tag) : ""}</span>
    <label class="backfill-toggle" title="补录过往科幻书时开启：改在读/已读不自动填今天"><input type="checkbox" id="cosmic-backfill"${backfillMode ? " checked" : ""}> 补录旧作品（不自动记今天）</label>
    ${hasFilter ? dataButton("reset", "重置筛选", "", "text-button") : "<span>点书名查看详情和记录进度</span>"}</div>
    ${books.length ? `<div class="book-grid">${books.slice(0, bookLimit).map(book => card(book)).join("")}</div>` : '<div class="empty">没有符合条件的作品。</div>'}
    ${books.length > bookLimit ? `<div class="more">${dataButton("more", `显示更多（剩余 ${books.length - bookLimit} 部）`)}</div>` : ""}`;
  for (const chip of view.querySelectorAll('[data-action="tag"]')) chip.setAttribute("aria-pressed", chip.dataset.id === filters.tag);
  renderStats();
}

function bookCover(book, detail = false) {
  const palette = ["a", "b", "c", "d", "e", "f"];
  const index = [...book.id].reduce((total, char) => total + char.charCodeAt(0), 0) % palette.length;
  const image = book.cover ? `<img class="cover-image" src="${escape(book.cover.file)}" alt="${detail ? escape(book.title + "封面") : ""}"${detail ? "" : ' loading="lazy"'} decoding="async">` : "";
  return `<div class="cover cover-${palette[index]}"${detail ? "" : ' aria-hidden="true"'}><span aria-hidden="true">${escape(book.en || book.title)}</span>${image}</div>`;
}

function card(book, reason = "") {
  const record = recordFor(book.id);
  const read = record.status === "read";
  return `<article class="book">
    <div class="card-main">
      ${bookCover(book)}
      <div><h3>${dataButton("book", book.title, book.id, "book-title")}</h3>
      ${book.en ? `<p class="en">${escape(book.en)}</p>` : ""}
      <p class="meta">${[book.author, book.year].filter(Boolean).map(escape).join(" · ")}${book.rating ? ` <span class="score" aria-label="Goodreads 评分 ${book.rating.score.toFixed(2)}" title="Goodreads 评分">· ${book.rating.score.toFixed(2)}</span>` : ""}</p>
      <p class="summary">${escape(book.description)}</p></div>
    </div>
    <div class="book-tags">${[book.genre, ...book.tags.slice(0, 2)].map(chip).join("")}</div>
    ${reason ? `<p class="reason">${escape(reason)}</p>` : ""}
    <div class="card-footer">
      <button type="button" class="status-button${read ? " is-read" : ""}" data-action="read" data-id="${escape(book.id)}" aria-pressed="${read}" aria-label="${read ? "取消已读" : "标为已读"}：${escape(book.title)}"><span class="check" aria-hidden="true">${read ? "✓" : ""}</span>${statuses[record.status]}${record.status === "reading" ? ` · ${record.progress}%` : ""}</button>
      <div class="card-actions">
        ${record.rating ? `<span class="fit" title="我的评分">${record.rating}/10</span>` : ""}
        <button type="button" class="icon-button" data-action="favorite" data-id="${escape(book.id)}" aria-pressed="${record.favorite}" aria-label="收藏：${escape(book.title)}" title="收藏">${record.favorite ? "★" : "☆"}</button>
      </div>
    </div>
  </article>`;
}

function renderDiscover() {
  view.innerHTML = titleBlock("找下一本") +
    '<p class="subhead">根据你的收藏、已读、个人评分和主题标签推荐。已读与在读的作品会自动跳过。</p>';
  const books = bookList();
  const readerSignals = books.filter(book => {
    const record = recordFor(book.id);
    return record.favorite || record.rating > 0 || record.status === "read";
  });
  const results = books.filter(book => ["unknown", "unread"].includes(recordFor(book.id).status))
    .map(book => {
      const featureIndex = featureIds.indexOf(book.id);
      let score = book.match * 2 + (featureIndex < 0 ? 0 : 10 - featureIndex);
      let match = null;
      let strongest = 0;
      for (const signal of readerSignals) {
        if (signal.id === book.id) continue;
        const profile = recordFor(signal.id);
        const overlap = book.tags.filter(tag => signal.tags.includes(tag));
        const weight = Number(profile.favorite) * 2 + Number(profile.status === "read") + (profile.rating ? (profile.rating - 6) * 0.5 : 0);
        const weighted = overlap.length * weight;
        score += weighted;
        if (weighted > strongest) {
          strongest = weighted;
          match = { title: signal.title, tags: overlap };
        }
      }
      return { book, score, reason: match ? `与《${match.title}》共享主题：${match.tags.join("、")}。` : book.feature || `从${book.tags[0] || book.genre}切入，延伸你的科幻书单。` };
    }).filter(entry => readerSignals.length || !favoritesSeed.includes(entry.book.id))
    .sort((a, b) => b.score - a.score).slice(0, 9);
  view.insertAdjacentHTML("beforeend", results.length
    ? `<div class="book-grid">${results.map(({book, reason}) => card(book, reason)).join("")}</div>`
    : '<div class="empty">当前书架已没有待推荐的作品。</div>');
}

function renderConcepts() {
  const { theme, origin } = conceptFilters;
  const set = catalog.concepts.filter(concept => (!theme || theme === concept.theme) && (!origin || origin === concept.origin));
  view.innerHTML = titleBlock("概念图鉴") +
    `<p class="subhead">从小说里的想法出发，追问它的科学边界与哲学含义。展开条目会看到原著剧透。</p>
    <div class="filters">
      <select data-concept-filter="origin" aria-label="来源作品">${option("", "全部作品", origin)}${labelOptions(unique(catalog.concepts.map(c => c.origin)), origin)}</select>
      <select data-concept-filter="theme" aria-label="概念主题">${option("", "全部主题", theme)}${labelOptions(unique(catalog.concepts.map(c => c.theme)), theme)}</select>
    </div>
    <div class="results-heading">${set.length} 个概念</div>
    ${set.length ? `<div class="concepts-grid">${set.map(concept => `<article class="panel" id="concept-${concept.id}">
      ${chip(concept.theme)}<h3>${escape(concept.name)}</h3><p class="meta">来源 · ${escape(concept.origin)}</p>
      <details><summary>展开概念与剧透</summary><div class="details-copy">
        <p>${escape(concept.meaning)}</p><p>${escape(concept.boundary)}</p><p><strong>${escape(concept.question)}</strong></p>
        <div class="related">${concept.books.map(id => dataButton("book", bookById(id).title, id, "button compact")).join("")}
        ${dataButton("new-note", "记一条笔记", "concept:" + concept.id, "button compact")}</div>
      </div></details></article>`).join("")}</div>` : '<div class="empty">没有符合条件的概念。</div>'}
    <section class="panel" style="margin-top:12px"><h3>《海伯利安》剧情回顾</h3><details><summary>展开重大剧透</summary>
      <div class="details-copy">从书架挑选作品，或按科幻主题筛选。</div>
    </details></section>`;
}

function renderRecapTable(part) {
  const rows = part.split("\n").slice(2);
  return `<dl class="detail-list">${rows.map(row => {
    const [name, detail] = row.split("|").slice(1, 3).map(text => text.trim());
    return `<div><dt>${escape(name)}</dt><dd>${escape(detail)}</dd></div>`;
  }).join("")}</dl>`;
}

function renderSandbox() {
  view.innerHTML = titleBlock("宇宙文明沙盘") +
    `<p class="subhead">歌者文明与边缘世界 · 《死神永生》</p>
    <section class="panel"><h3>原著线索</h3><details><summary>展开重大剧透</summary>
      <p class="details-copy sandbox-copy">《死神永生》提及歌者所在世界和边缘世界之间的战争。歌者负责清理暴露的文明，其所在文明考虑过转向低维空间以适应战争环境。双方交战的规模、过程与结果只留下了零散线索。</p>
    </details></section>
    <section class="panel"><h3>读者解读</h3><details><summary>展开重大剧透</summary>
      <p class="details-copy sandbox-copy">歌者发射二向箔与太阳系遭受打击的纪年存在差异。一种读法认为打击来自另一个文明，另一种读法把这视为时间线问题。原著未明确给出答案。</p>
    </details></section>
    <section class="panel"><h3>原创设想</h3><details><summary>展开 5 个虚构概念</summary>
      <div class="details-copy concepts-grid">${catalog.weapons.map(weapon => `<article class="panel">${chip(weapon.theme)}<h3>${escape(weapon.name)}</h3><p>${escape(weapon.meaning)}</p></article>`).join("")}</div>
      <p class="details-copy">如果文明能改写宇宙的物理规律，最后幸存的一方还能在那个宇宙里生活吗？</p>
    </details></section>`;
}

function linkLabel(link) {
  if (!link || !link.includes(":")) return "";
  const [type, id] = link.split(":");
  if (type === "book") return bookById(id)?.title || "";
  if (type === "concept") return catalog.concepts.find(c => c.id === id)?.name || "";
  return "";
}

function renderNotes() {
  view.innerHTML = titleBlock("思想笔记", dataButton("new-note", "+ 新建笔记", "", "button accent")) +
    `<div class="filters"><input id="note-search" type="search" value="${escape(notesQuery)}" placeholder="搜索标题、关联作品或笔记正文" aria-label="搜索笔记"></div>
    <div id="note-results"></div>
    <section class="panel" style="margin-top:12px"><h3>可继续探索的问题</h3><ul>
      ${ideas.map((idea, index) => `<li>${dataButton("prompt-note", idea, String(index), "text-button")}</li>`).join("")}
    </ul></section>`;
  renderNoteResults();
}

function renderNoteResults() {
  const query = notesQuery.trim().toLowerCase();
  const entries = state.notes.filter(note =>
    [note.title, note.body, linkLabel(note.link)].join(" ").toLowerCase().includes(query)
  ).sort((a, b) => b.updated.localeCompare(a.updated));
  const reviews = bookList().map(book => ({ book, record: recordFor(book.id) }))
    .filter(({ book, record }) => record.review && [book.title, record.review].join(" ").toLowerCase().includes(query));
  document.querySelector("#note-results").innerHTML = [
    ...entries.map(note => `<article class="panel"><h3>${escape(note.title)}</h3><p class="meta">${escape(linkLabel(note.link) || "独立笔记")}</p>
      <p class="note-content">${escape(note.body)}</p><div class="related">${note.link ? dataButton(note.link.split(":")[0], "返回关联条目", note.link.split(":")[1], "button compact") : ""}${dataButton("edit-note", "编辑", note.id, "button compact")}</div></article>`),
    ...reviews.map(({ book, record }) => `<article class="panel"><h3>《${escape(book.title)}》读后感</h3><p class="note-content">${escape(record.review)}</p>
      <div class="related">${dataButton("book", "打开书籍记录", book.id, "button compact")}</div></article>`)
  ].join("") || '<div class="empty">这里会汇集你的思想笔记和读后感。</div>';
}

function openDialog(title, content) {
  modal.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${escape(title)}</h2><button type="button" class="icon-button" data-action="close" aria-label="关闭">×</button></div>${content}`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

function showBook(id) {
  const book = bookById(id);
  const record = recordFor(id);
  const rating = book.rating;
  window.GaryNav?.remember(id);
  const relatedConcepts = catalog.concepts.filter(c => c.books.includes(id));
  const fact = (label, content) => `<div><dt>${label}</dt><dd>${content}</dd></div>`;
  const externalLink = (url, label) => `<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>`;
  const external = rating
    ? `${externalLink(rating.url, rating.source + " " + rating.score.toFixed(2) + "/5")} · ${rating.count.toLocaleString("zh-Hans")} 人 · ${rating.date} 查询快照`
    : "待核验";
  openDialog(book.title, `
    ${book.en ? `<p class="en">${escape(book.en)}</p>` : ""}
    <div class="book-overview">
      ${book.cover ? `<figure class="detail-cover">${bookCover(book, true)}<figcaption>${externalLink(book.cover.source, book.cover.label)}</figcaption></figure>` : ""}
      <dl class="detail-list">
        ${fact("作者", escape(book.author))}
        ${fact("单行本首版", escape(book.year || "待补充"))}
        ${fact("系列", escape(book.series ? book.series + (book.volume ? " · 第 " + book.volume + " 册" : "") : "—"))}
        ${fact("口味匹配", book.match ? book.match + "/5 · 来自阅读档案" : "—")}
        ${fact("国际评分", external)}
        ${fact("奖项", book.awards?.map(award => externalLink(award.url, award.label)).join("；") || "待核验")}
      </dl>
    </div>
    <p>${escape(book.description)}</p>
    <div class="related">${[book.genre, ...book.tags].map(chip).join("")}</div>
    ${relatedConcepts.length ? `<div class="related">${relatedConcepts.map(c => dataButton("concept", c.name, c.id, "button compact")).join("")}</div>` : ""}
    <form data-form="record" data-id="${escape(id)}" style="margin-top:15px">
      <div class="grid-fields">
        <label class="field">阅读状态<select name="status">${options(Object.entries(statuses), record.status)}</select></label>
        <label class="field" data-progress${record.status !== "reading" ? " hidden" : ""}>阅读进度（%）<input type="number" name="progress" min="0" max="99" value="${record.progress === 100 ? 0 : record.progress}"></label>
        <label class="field">我的评分（0–10）<input type="number" name="rating" min="0" max="10" step="any" placeholder="0–10" value="${record.rating || ""}"></label>
      </div>
      <div class="grid-fields">
        <div class="field"><span>开始日期${record.startDate ? "" : "（日期不详）"}</span><div class="date-input-row"><input type="date" name="startDate" value="${escape(record.startDate || "")}"><button type="button" class="button compact" data-action="clear-cosmic-date" data-field="startDate">清空</button></div></div>
        <div class="field"><span>结束日期${record.endDate ? "" : "（日期不详）"}</span><div class="date-input-row"><input type="date" name="endDate" value="${escape(record.endDate || "")}"><button type="button" class="button compact" data-action="clear-cosmic-date" data-field="endDate">清空</button></div></div>
      </div>
      <label class="field">读后感<textarea name="review" maxlength="12000" placeholder="写下读完后想留下的内容">${escape(record.review)}</textarea></label>
      <div class="dialog-actions">
        <button class="button accent" type="submit">保存记录</button>
        ${dataButton("new-note", "新建关联笔记", "book:" + id)}
        ${state.books.some(entry => entry.id === id) ? dataButton("edit-book", "编辑书籍", id) : ""}
      </div>
    </form>`);
}

function showBookEditor(id = "") {
  const book = id ? bookById(id) : {};
  openDialog(id ? "编辑书籍" : "添加书籍", `
    <form data-form="book" data-id="${escape(id)}">
      <div class="grid-fields">
        <label class="field">中文名<input required name="title" maxlength="130" value="${escape(book.title)}"></label>
        <label class="field">英文名<input name="en" maxlength="180" value="${escape(book.en)}"></label>
        <label class="field">作者<input required name="author" maxlength="120" value="${escape(book.author)}"></label>
        <label class="field">单行本首版年份<input type="number" name="year" min="1" max="9999" value="${escape(book.year || "")}"></label>
        <label class="field">分类<select name="genre">${labelOptions(genres, book.genre || "其他科幻")}</select></label>
        <label class="field">系列<input name="series" maxlength="100" value="${escape(book.series)}"></label>
        <label class="field">分册序号<input type="number" name="volume" min="1" max="999" value="${escape(book.volume || "")}"></label>
        <label class="field">主题标签<input name="tags" maxlength="200" placeholder="以逗号分隔" value="${escape(book.tags?.join("、"))}"></label>
      </div>
      <label class="field">无剧透简介<textarea name="description" maxlength="2000">${escape(book.description)}</textarea></label>
      <div class="dialog-actions"><button class="button accent" type="submit">保存书籍</button></div>
    </form>`);
}

function showNote(id = "", link = "", title = "") {
  const note = state.notes.find(entry => entry.id === id) || { title, link, body: "" };
  openDialog(id ? "编辑思想笔记" : "新建思想笔记", `
    <form data-form="note" data-id="${escape(id)}">
      <label class="field">标题<input name="title" required maxlength="180" value="${escape(note.title)}"></label>
      <label class="field">关联到<select name="link">
        ${option("", "独立笔记", note.link)}
        <optgroup label="书籍">${options(bookList().map(book => ["book:" + book.id, book.title]), note.link)}</optgroup>
        <optgroup label="概念">${options(catalog.concepts.map(c => ["concept:" + c.id, c.name]), note.link)}</optgroup>
      </select></label>
      <label class="field">笔记正文<textarea name="body" required maxlength="20000" rows="5">${escape(note.body)}</textarea></label>
      <div class="dialog-actions"><button class="button accent" type="submit">保存笔记</button></div>
    </form>`);
}

function showBackup() {
  importedFile = undefined;
  const syncStamp = formatSyncTime(notionSync.syncedAt);
  const localCount = Object.keys(state.records).length;
  openDialog("备份与恢复", `
    <p>${syncStamp ? `已自动同步 Notion 书库（${escape(syncStamp)}）。在页面内的勾选和修改保存在当前浏览器，Notion 有更新时会自动生效。` : "记录保存在当前浏览器。换设备或清理浏览器数据前，可导出备份，再从文件恢复。"}</p>
    ${storageProblem ? '<p class="attention">浏览器存储目前不可用。请先导出，保留本次修改。</p>' : ""}
    <div class="dialog-actions">
      ${dataButton("export", "导出 JSON", "json", "button accent")}
      ${dataButton("export", "导出 Markdown", "md")}
      ${syncStamp && localCount ? dataButton("clear-local-records", `以 Notion 为准清除本机覆盖（${localCount}）`, "") : ""}
    </div>
    <form data-form="import" style="margin-top:16px">
      <label class="field">选择本看板导出的备份文件<input type="file" required accept=".json,.md,application/json,text/markdown"></label>
      <p class="meta">导入会合并书籍与笔记。同一条记录保留更新时间较新的版本。</p>
      <p id="import-error" class="attention" role="alert"></p>
      <div class="dialog-actions"><button class="button" type="submit">合并导入</button></div>
    </form>`);
}

function downloadBackup(format) {
  const mergedRecords = {};
  for (const book of bookList()) {
    const r = recordFor(book.id);
    if (r.status !== "unknown" || r.favorite || r.rating || r.review || state.records[book.id]) {
      mergedRecords[book.id] = r;
    }
  }
  const exportState = { ...state, records: mergedRecords };
  const json = JSON.stringify(exportState, null, 2);
  const lines = ["# 宇宙书房 · 阅读备份", "", "## 阅读记录", ""];
  for (const book of bookList()) {
    const r = mergedRecords[book.id];
    if (!r) continue;
    lines.push(`- 《${book.title}》 · ${statuses[r.status]}${r.status === "reading" ? " " + r.progress + "%" : ""}${r.favorite ? " · 收藏" : ""}${r.rating ? " · " + r.rating + "/10" : ""}`);
    if (r.review) lines.push("", ...r.review.split("\n").map(line => "  > " + line), "");
  }
  lines.push("", "## 自建书籍", "", ...state.books.map(book => `- 《${book.title}》 · ${book.author}`));
  lines.push("", "## 思想笔记", "");
  for (const note of state.notes) lines.push("### " + note.title, "", ...(linkLabel(note.link) ? [linkLabel(note.link), ""] : []), note.body, "");
  const backup = Array.from(new TextEncoder().encode(json), byte => String.fromCharCode(byte)).join("");
  const markdown = lines.join("\n") + "\n\n<!-- cosmic-archive-backup " + btoa(backup) + " -->\n";
  const blob = new Blob([format === "md" ? markdown : json], { type: format === "md" ? "text/markdown;charset=utf-8" : "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "cosmic-reading-backup-" + now().slice(0, 10) + "." + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readBackup(content) {
  const entry = content.match(/<!-- cosmic-archive-backup ([A-Za-z0-9+/=]+) -->\s*$/);
  const json = entry ? new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(entry[1]), char => char.charCodeAt(0))) : content;
  const source = JSON.parse(json);
  if (!source || source.version !== 1 || !Array.isArray(source.books) || !Array.isArray(source.notes) ||
      !source.records || Array.isArray(source.records) || typeof source.records !== "object") throw new Error("无效的备份结构");
  const str = (value, size) => typeof value === "string" ? value.slice(0, size) : "";
  const num = (value, max) => Number.isInteger(value) ? Math.max(0, Math.min(max, value)) : 0;
  const score10 = value => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(10, Math.round(value * 100) / 100)) : 0;
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value ? value : "";
  const stamp = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value) ? value : "";
  const known = new Set(catalog.books.map(book => book.id));
  const result = blankState();
  for (const book of source.books) {
    if (!book || !/^custom-[0-9a-f-]{36}$/.test(book.id) || known.has(book.id) || !str(book.title, 130).trim()) continue;
    known.add(book.id);
    result.books.push({
      id: book.id, title: str(book.title, 130), en: str(book.en, 180), author: str(book.author, 120), year: num(book.year, 9999),
      genre: genres.includes(book.genre) ? book.genre : "其他科幻", description: str(book.description, 2000),
      tags: Array.isArray(book.tags) ? book.tags.slice(0, 12).map(tag => str(tag, 45)).filter(Boolean) : [],
      series: str(book.series, 100), volume: num(book.volume, 999), match: 0, updated: stamp(book.updated)
    });
  }
  for (const [id, record] of Object.entries(source.records)) {
    if (!known.has(id) || !record) continue;
    const status = Object.hasOwn(statuses, record.status) ? record.status : "unknown";
    result.records[id] = {
      status, previous: Object.hasOwn(statuses, record.previous) ? record.previous : "unknown",
      favorite: record.favorite === true, rating: score10(record.rating),
      progress: status === "read" ? 100 : num(record.progress, 99), undoProgress: num(record.undoProgress, 99),
      startDate: date(record.startDate), endDate: date(record.endDate), lastExperienceDate: date(record.lastExperienceDate),
      review: str(record.review, 12000), updated: stamp(record.updated)
    };
  }
  const noteIds = new Set();
  for (const note of source.notes) {
    if (!note || !/^[0-9a-f-]{36}$/.test(note.id) || noteIds.has(note.id) || !str(note.title, 180).trim()) continue;
    noteIds.add(note.id);
    const [type, key] = str(note.link, 100).split(":");
    const linked = type === "book" && known.has(key) || type === "concept" && catalog.concepts.some(c => c.id === key);
    result.notes.push({ id: note.id, title: str(note.title, 180), body: str(note.body, 20000),
      link: linked ? type + ":" + key : "", updated: stamp(note.updated) });
  }
  return result;
}

function mergeBackups(localState, incoming) {
  const mergeEntries = (local, added) => {
    const entries = new Map(local.map(entry => [entry.id, entry]));
    for (const entry of added) {
      if (!entries.has(entry.id) || entries.get(entry.id).updated < entry.updated) entries.set(entry.id, entry);
    }
    return [...entries.values()];
  };
  const records = { ...localState.records };
  for (const [id, record] of Object.entries(incoming.records)) {
    if (!records[id] || records[id].updated < record.updated) records[id] = record;
  }
  return { version: 1, books: mergeEntries(localState.books, incoming.books), notes: mergeEntries(localState.notes, incoming.notes), records };
}

function clearBookFilters(status = "") {
  Object.assign(filters, { q: "", genre: "", tag: "", series: "", status, sort: "recommended" });
  bookLimit = 12;
}

function showConcept(id) {
  modal.close();
  conceptFilters = { theme: "", origin: "" };
  if (getPage() !== "concepts") history.pushState(null, "", "#concepts");
  render();
  const target = document.querySelector("#concept-" + id);
  if (!target) return;
  target.querySelector("details").open = true;
  const summary = target.querySelector("summary");
  summary.focus({ preventScroll: true });
  target.scrollIntoView({ block: "center" });
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "close") modal.close();
  if (action === "book") showBook(id);
  if (action === "backup") showBackup();
  if (action === "export") downloadBackup(id);
  if (action === "clear-local-records") {
    if (!window.GaryNotionSync.clearLocalQueue("cosmic")) return;
    state.records = {};
    save("已清除本机覆盖，按 Notion 记录显示");
    modal.close();
    render();
  }
  if (action === "add-book") showBookEditor();
  if (action === "edit-book") showBookEditor(id);
  if (action === "new-note") showNote("", id);
  if (action === "edit-note") showNote(id);
  if (action === "prompt-note") showNote("", "", ideas[Number(id)]);
  if (action === "concept") showConcept(id);
  if (action === "more") {
    bookLimit += 12;
    renderBooks();
  }
  if (action === "reset" || action === "stat") {
    clearBookFilters(action === "stat" ? id : "");
    renderLibrary();
    if (action === "stat") view.scrollIntoView({ block: "start" });
  }
  if (action === "tag") {
    filters.tag = filters.tag === id ? "" : id;
    bookLimit = 12;
    view.querySelector('[data-filter="tag"]').value = filters.tag;
    renderBooks();
  }
  if (action === "clear-cosmic-date") {
    const field = button.dataset.field;
    const input = button.closest("form")?.elements?.[field];
    if (input) {
      input.value = "";
      input.dataset.explicitClear = "1";
    }
    return;
  }
  if (action === "read" || action === "favorite") {
    const record = recordFor(id);
    if (action === "favorite") updateRecord(id, { favorite: !record.favorite });
    if (action === "read") {
      if (record.status === "read") updateRecord(id, { status: record.previous === "read" ? "unread" : record.previous, progress: record.undoProgress || 0 });
      else updateRecord(id, { status: "read", previous: record.status, progress: 100, undoProgress: record.progress });
    }
    if (getPage() === "library") renderBooks();
    if (getPage() === "discover") renderDiscover();
    view.querySelector(`[data-action="${action}"][data-id="${id}"]`)?.focus({ preventScroll: true });
  }
});

document.addEventListener("input", event => {
  if (event.target.id === "book-search") {
    filters.q = event.target.value;
    bookLimit = 12;
    renderBooks();
  }
  if (event.target.id === "note-search") {
    notesQuery = event.target.value;
    renderNoteResults();
  }
});

document.addEventListener("change", event => {
  const element = event.target;
  if (element.id === "cosmic-backfill") {
    backfillMode = Boolean(element.checked);
    notify(backfillMode ? "已开启补录模式：改在读/已读不自动填写今天日期" : "已关闭补录模式");
    return;
  }
  if (element.dataset.filter) {
    filters[element.dataset.filter] = element.value;
    bookLimit = 12;
    renderBooks();
  }
  if (element.dataset.conceptFilter) {
    conceptFilters[element.dataset.conceptFilter] = element.value;
    renderConcepts();
  }
  if (element.name === "status") element.form.querySelector("[data-progress]").hidden = element.value !== "reading";
  if (element.type === "file") importedFile = element.files[0];
});

document.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.target;
  const { form: type, id } = form.dataset;
  const data = new FormData(form);
  const value = field => String(data.get(field) || "").trim();
  if (type === "record") {
    const status = value("status");
    const previous = recordFor(id);
    const rawRating = value("rating");
    const parsedRating = rawRating === "" ? 0 : Number(rawRating);
    const safeRating = Number.isFinite(parsedRating) ? Math.max(0, Math.min(10, Math.round(parsedRating * 100) / 100)) : 0;
    const patch = {
      status, previous: previous.status === "read" ? previous.previous : previous.status, undoProgress: previous.status === "read" ? previous.undoProgress : previous.progress,
      rating: safeRating, progress: status === "read" ? 100 : status === "reading" ? Number(value("progress")) : 0, review: value("review")
    };
    const sdEl = form.elements.startDate;
    if (sdEl && (sdEl.value !== sdEl.defaultValue || sdEl.dataset.explicitClear === "1")) {
      patch.startDate = sdEl.value || "";
    }
    const edEl = form.elements.endDate;
    if (edEl && (edEl.value !== edEl.defaultValue || edEl.dataset.explicitClear === "1")) {
      patch.endDate = edEl.value || "";
    }
    updateRecord(id, patch);
  }
  if (type === "book") {
    if (!value("title") || !value("author")) {
      notify("请填写书名和作者。");
      return;
    }
    const book = {
      id: id || "custom-" + crypto.randomUUID(),
      title: value("title"), en: value("en"), author: value("author"), year: Number(value("year")), genre: value("genre"),
      series: value("series"), volume: Number(value("volume")), description: value("description"),
      tags: unique(value("tags").split(/[,，、]/).map(tag => tag.trim().slice(0, 45))).slice(0, 12), match: 0, updated: now()
    };
    state.books = [...state.books.filter(entry => entry.id !== book.id), book];
    save("书籍已保存");
    window.GaryNotionSync?.create("cosmic", {
      id: book.id,
      title: book.title,
      en: book.en,
      item: {
        id: book.id,
        title: book.title,
        en: book.en,
        author: book.author,
        year: book.year || null,
        series: book.series,
        partition: "科幻",
        status: "want",
        summary: book.description,
        tags: book.tags,
      },
    });
    if (!id && getPage() === "library") {
      clearBookFilters();
      filters.q = book.title;
    }
  }
  if (type === "note") {
    if (!value("title") || !value("body")) {
      notify("请填写笔记标题与正文。");
      return;
    }
    const note = { id: id || crypto.randomUUID(), title: value("title"), body: value("body"), link: value("link"), updated: now() };
    state.notes = [...state.notes.filter(entry => entry.id !== note.id), note];
    save("笔记已保存");
    notesQuery = "";
    if (getPage() !== "notes") history.pushState(null, "", "#notes");
  }
  if (type === "import") {
    const error = form.querySelector("#import-error");
    try {
      if (!importedFile || importedFile.size > 16 * 1024 * 1024) throw new Error("文件太大或缺失");
      const incoming = readBackup(await importedFile.text());
      state = mergeBackups(state, incoming);
      save("备份已合并");
    } catch {
      error.textContent = "无法读取备份。请选择本看板导出的 JSON 或 Markdown 文件，最大 16 MB。";
      return;
    }
  }
  if (!window.GaryNotionSync.hasStorageError()) modal.close();
  render();
});

function applyNotionPayload(data) {
  if (!data || typeof data.records !== "object" || Array.isArray(data.records)) return;
  if (Array.isArray(data.extraBooks)) {
    const extras = readBackup(JSON.stringify({...blankState(), books:data.extraBooks}));
    const ids = new Set(bookList().map(book => book.id));
    state.books.push(...extras.books.filter(book => !ids.has(book.id)));
    if (extras.books.length) window.GaryNotionSync.saveStored(storageKey, JSON.stringify(state));
  }
  const known = new Set(bookList().map(book => book.id));
  const parsed = {};
  for (const [id, rec] of Object.entries(data.records)) {
    if (!known.has(id) || !rec || typeof rec !== "object") continue;
    const status = Object.hasOwn(statuses, rec.status) ? rec.status : "unknown";
    const rating = typeof rec.rating === "number" && Number.isFinite(rec.rating)
      ? Math.max(0, Math.min(10, Math.round(rec.rating * 100) / 100)) : 0;
    const progress = status === "read" ? 100
      : typeof rec.progress === "number" && Number.isFinite(rec.progress)
        ? Math.max(0, Math.min(99, Math.round(rec.progress))) : 0;
    parsed[id] = {
      pageId: typeof rec.pageId === "string" ? rec.pageId : "",
      status,
      previous: status,
      favorite: rec.favorite === true,
      rating,
      progress,
      undoProgress: 0,
      review: typeof rec.review === "string" ? rec.review.slice(0, 12000) : "",
      startDate: typeof rec.startDate === "string" ? rec.startDate.slice(0, 10) : "",
      endDate: typeof rec.endDate === "string" ? rec.endDate.slice(0, 10) : "",
      lastExperienceDate: typeof rec.lastExperienceDate === "string" ? rec.lastExperienceDate.slice(0, 10) : "",
      updated: typeof rec.updated === "string" ? rec.updated : (data.syncedAt || "")
    };
  }
  notionSync = { syncedAt: typeof data.syncedAt === "string" ? data.syncedAt : "", records: parsed };
  updateSyncFooter();
  if (!modal.open) render();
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

document.addEventListener("error", event => {
  if (event.target instanceof HTMLImageElement && event.target.classList.contains("cover-image")) event.target.hidden = true;
}, true);
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
window.addEventListener("storage", event => {
  if (event.key !== window.GaryNotionSync.storageKey(storageKey) || !event.newValue) return;
  try { state = mergeBackups(state, readBackup(event.newValue)); render(); }
  catch { notify("另一标签页的记录暂时无法读取。"); }
});
render();
window.GaryNav?.connect(id => { if (bookById(id)) showBook(id); });
window.GaryNotionSync?.register("cosmic", {
  onScopeChange() {
    try { state = readBackup(window.GaryNotionSync.readStored(storageKey) || JSON.stringify(blankState())); }
    catch { state=blankState(); storageProblem=true; }
    render();
  },
  onDiscard({id}) { delete state.records[id]; save("已撤回本机覆盖"); render(); },
  onLiveState: applyNotionPayload
});
