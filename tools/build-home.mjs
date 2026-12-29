import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = path.join(REPO_ROOT, "dashboards.json");
const DEFAULT_OUT_PATH = path.join(REPO_ROOT, "index.html");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[ch]);
}

export function renderHomeHtml(manifest) {
  const categories = Array.isArray(manifest?.categories) ? manifest.categories : [];
  const allDashboards = Array.isArray(manifest?.dashboards) ? manifest.dashboards : [];
  const publicDashboards = allDashboards.filter((d) => !d.hidden);

  const publicLookup = {};
  const categoryLabels = {};
  for (const cat of categories) {
    categoryLabels[cat.id] = cat.label;
  }
  for (const item of publicDashboards) {
    publicLookup[item.id] = {
      id: item.id,
      title: item.title,
      desc: item.desc || "",
      url: item.url,
      category: categoryLabels[item.category] || item.category || "",
    };
  }

  const sectionsHtml = categories
    .map((cat) => {
      const items = publicDashboards.filter((d) => d.category === cat.id);
      if (!items.length) return "";
      const cardsHtml = items
        .map(
          (item) => `        <a class="card" href="${esc(item.url)}" data-dash-id="${esc(item.id)}">
          <div class="card-head">
            <h3>${esc(item.title)}</h3>
            ${item.badge ? `<span class="badge">${esc(item.badge)}</span>` : ""}
          </div>
          <p>${esc(item.desc || "")}</p>
          <span class="card-go" aria-hidden="true">打开 →</span>
        </a>`
        )
        .join("\n");
      return `    <section class="group" aria-labelledby="cat-${esc(cat.id)}">
      <div class="group-head">
        <h2 id="cat-${esc(cat.id)}">${esc(cat.label)}</h2>
        ${cat.desc ? `<span class="group-desc">${esc(cat.desc)}</span>` : ""}
      </div>
      <div class="grid">
${cardsHtml}
      </div>
    </section>`;
    })
    .filter(Boolean)
    .join("\n\n");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta name="robots" content="noindex, nofollow, noarchive, noimageindex">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(manifest.title || "个人看板导航")}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f4ef;
      --surface: #ffffff;
      --surface-alt: #f0ece3;
      --line: #e2dcd0;
      --line-hover: #b8aa93;
      --text: #1c1915;
      --muted: #696259;
      --accent: #2d6a4f;
      --accent-soft: rgba(45, 106, 79, 0.11);
      --warn-bg: #fff5e5;
      --warn-line: #e2a44b;
      --warn-text: #8c4d00;
      --radius: 16px;
      font-family: Inter, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111414;
        --surface: #181d1d;
        --surface-alt: #1f2626;
        --line: #2b3433;
        --line-hover: #536761;
        --text: #f1f4ee;
        --muted: #9aa7a3;
        --accent: #95d5b2;
        --accent-soft: rgba(149, 213, 178, 0.13);
        --warn-bg: #2e2212;
        --warn-line: #b97d2c;
        --warn-text: #ffd089;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; text-decoration: none; }
    main {
      width: min(100% - 32px, 1080px);
      margin: 0 auto;
      padding: 40px 0 56px;
    }
    .hero {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 14px 20px;
      padding-bottom: 22px;
      border-bottom: 1px solid var(--line);
    }
    .studio-group {
      display:flex; align-items:center; flex-wrap:wrap; gap:4px 12px;
      background:#1c3433; color:#f6f4e9; border-radius:16px; padding:12px 18px; margin-top:22px;
    }
    .studio-group a {display:flex;align-items:center;min-height:44px;padding:4px 8px;font-size:14px}
    .studio-group a:first-child {gap:10px;font-weight:700;font-size:19px;margin-right:auto}
    .studio-group strong {font:italic 20px Georgia,serif;color:#f2d098}
    .studio-group a:hover {color:#f2d098;text-decoration:underline;text-underline-offset:5px}
    @media(max-width:820px){.studio-group{gap:0 4px;padding:10px 14px}.studio-group a:first-child{width:100%}}
    .hero h1 {
      margin: 0;
      font-size: clamp(1.75rem, 4.2vw, 2.5rem);
      letter-spacing: -0.03em;
      line-height: 1.15;
    }
    .hero-sub {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 0.94rem;
    }
    .freshness-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--muted);
      font-size: 0.8rem;
      font-variant-numeric: tabular-nums;
    }
    .freshness-pill .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      flex: none;
    }
    .freshness-pill.is-stale {
      background: var(--warn-bg);
      border-color: var(--warn-line);
      color: var(--warn-text);
      font-weight: 600;
    }
    .freshness-pill.is-stale .dot {
      background: var(--warn-line);
    }
    .continue-card {
      margin-top: 22px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 18px;
      padding: 16px 20px;
      border-radius: var(--radius);
      border: 1px solid var(--accent);
      background: var(--accent-soft);
      transition: transform 0.14s ease, border-color 0.14s ease;
    }
    .continue-card:hover {
      transform: translateY(-1px);
    }
    .continue-kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--accent);
      letter-spacing: 0.04em;
    }
    .continue-title {
      margin: 4px 0 2px;
      font-size: 1.12rem;
      font-weight: 800;
    }
    .continue-meta {
      margin: 0;
      font-size: 0.84rem;
      color: var(--muted);
    }
    .continue-cta {
      display: inline-flex;
      align-items: center;
      padding: 8px 15px;
      border-radius: 10px;
      background: var(--accent);
      color: #fff;
      font-size: 0.88rem;
      font-weight: 700;
      white-space: nowrap;
    }
    @media (prefers-color-scheme: dark) {
      .continue-cta { color: #0e1a14; }
    }
    .group {
      margin-top: 30px;
    }
    .group-head {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 12px;
      margin-bottom: 12px;
    }
    .group-head h2 {
      margin: 0;
      font-size: 1.14rem;
      font-weight: 800;
      letter-spacing: -0.01em;
    }
    .group-desc {
      font-size: 0.84rem;
      color: var(--muted);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    .card {
      display: flex;
      flex-direction: column;
      padding: 16px 18px;
      border-radius: var(--radius);
      border: 1px solid var(--line);
      background: var(--surface);
      transition: border-color 0.14s ease, transform 0.14s ease;
    }
    .card:hover {
      border-color: var(--line-hover);
      transform: translateY(-2px);
    }
    .card:focus-visible, .continue-card:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .card h3 {
      margin: 0;
      font-size: 1.02rem;
      font-weight: 760;
    }
    .badge {
      flex: none;
      padding: 2px 8px;
      border-radius: 999px;
      background: var(--surface-alt);
      color: var(--muted);
      font-size: 0.72rem;
      font-weight: 600;
    }
    .card p {
      margin: 8px 0 14px;
      font-size: 0.86rem;
      color: var(--muted);
      flex: 1;
    }
    .card-go {
      font-size: 0.82rem;
      font-weight: 700;
      color: var(--accent);
    }
    footer {
      margin-top: 42px;
      padding-top: 18px;
      border-top: 1px solid var(--line);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px 16px;
      font-size: 0.82rem;
      color: var(--muted);
    }
    .favorites { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:20px 0; }
    .favorites a, .favorites button, #pin-options button {
      background: var(--surface); color:var(--accent); font:600 .86rem system-ui;
      padding:9px 13px; border:1px solid var(--line); border-radius:12px; cursor:pointer;
    }
    .favorites button {color:var(--muted); font-weight:400}
    #pin-options {display:flex; flex-wrap:wrap; gap:8px}
    #pin-options button[aria-pressed=true] { background:var(--accent-soft); border-color:var(--accent); }
    #pin-options button:disabled { opacity:.55; cursor:default; }
    .source-status {display:block; color:var(--muted); font-size:.76rem; margin-bottom:10px}
    .source-status.stale {color:var(--warn-text)}
    [hidden] { display: none !important; }
    @media (max-width: 860px) {
      .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      main { width: calc(100% - 24px); padding: 24px 0 40px; }
      .grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <main>
    <header class="hero">
      <div>
        <h1>${esc(manifest.title || "个人看板导航")}</h1>
        <p class="hero-sub">${esc(manifest.subtitle || "学习、娱乐、运动与市场工具统一入口")}</p>
      </div>
      <div id="catalog-freshness" class="freshness-pill" hidden>
        <span class="dot" aria-hidden="true"></span>
        <span id="catalog-freshness-text">数据时间见各看板</span>
      </div>
    </header>

    <nav class="favorites" aria-label="常用看板">
      <button type="button" id="pin-edit" aria-expanded="false" aria-controls="pin-options">＋ 固定常用看板 · 最多 3 个</button>
    </nav>
    <div id="pin-options" hidden></div>
    <a id="continue-card" class="continue-card" href="#" hidden>
      <div>
        <div class="continue-kicker">继续上次 · <span id="continue-cat"></span></div>
        <div class="continue-title" id="continue-title"></div>
        <p class="continue-meta" id="continue-meta"></p>
      </div>
      <span class="continue-cta">继续打开 →</span>
    </a>

${sectionsHtml}

    <section id="hidden-group" class="group" aria-labelledby="cat-hidden" hidden>
      <div class="group-head">
        <h2 id="cat-hidden">隐藏入口</h2>
        <span class="group-desc">仅通过 URL 参数显式展开，默认不上首页</span>
      </div>
      <div class="grid" id="hidden-grid"></div>
    </section>

    <nav class="studio-group" aria-label="生活看板">
      <a href="./shared/studio/"><strong>Studio</strong> 生活看板</a>
      <a href="./shared/studio/guitar/">吉他练习室</a>
      <a href="./shared/studio/reading/">亲子共读室</a>
      <a href="./shared/studio/museum/">创作博物馆</a>
      <a href="./shared/studio/hifi/">HiFi 试听室</a>
      <a href="./shared/studio/running/">跑步与装备</a>
    </nav>

    <footer>
      <span>共 ${publicDashboards.length} 个常规看板和 5 个生活看板 · 私人资料需登录</span>
      <span id="footer-freshness">各看板按来源显示数据时间</span>
    </footer>
  </main>

  <script>
  (() => {
    'use strict';
    const PUBLIC_MAP = ${JSON.stringify(publicLookup)};
    const LAST_KEY = 'gary.dashboards.lastVisited.v1';

    function formatCnTime(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(d).replace('T', ' ');
    }

    function escHtml(v) {
      return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    const pinKey = "gary.pinned.v1";
    const edit = document.getElementById("pin-edit");
    const options = document.getElementById("pin-options");
    let pins = [];
    try {
      const saved = JSON.parse(localStorage.getItem(pinKey));
      if (Array.isArray(saved)) pins = saved.filter(id=>Object.hasOwn(PUBLIC_MAP, id)).slice(0,3);
    } catch {}
    function drawPins() {
      document.querySelectorAll(".favorites a").forEach(a => a.remove());
      edit.textContent = options.hidden ? (pins.length ? "管理常用" : "＋ 固定常用看板 · 最多 3 个") : "完成 · " + pins.length + "/3";
      for (const id of pins) {
        const a = document.createElement("a");
        a.href = PUBLIC_MAP[id].url;
        a.textContent = PUBLIC_MAP[id].title;
        a.dataset.dashId = id;
        edit.before(a);
      }
      options.replaceChildren();
      for (const item of Object.values(PUBLIC_MAP)) {
        const btn = document.createElement("button");
        const active = pins.includes(item.id);
        btn.textContent = (active ? "✓ " : "") + item.title;
        btn.setAttribute("aria-pressed", active);
        btn.disabled = !active && pins.length >= 3;
        btn.onclick = () => {
          pins = active ? pins.filter(id=>id!==item.id) : [...pins, item.id];
          try { localStorage.setItem(pinKey, JSON.stringify(pins)); }
          catch { alert("浏览器未能保存，固定项仅本次有效"); }
          drawPins();
        };
        options.append(btn);
      }
    }
    edit.onclick = () => {
      options.hidden = !options.hidden;
      edit.setAttribute("aria-expanded", !options.hidden);
      drawPins();
    };
    drawPins();

    // 1. Render "继续上次" card from localStorage (only for non-hidden dashboards)
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
      const key = saved && (saved.slug || saved.id);
      const hit = Object.hasOwn(PUBLIC_MAP, key) && PUBLIC_MAP[key];
      if (hit) {
        const card = document.getElementById('continue-card');
        card.href = hit.url + (key === 'training' ? '' : '?resume=1');
        document.getElementById('continue-cat').textContent = hit.category || '看板';
        document.getElementById('continue-title').textContent = hit.title;
        const when = formatCnTime(saved.visitedAt);
        document.getElementById('continue-meta').textContent = when
          ? '上次访问：' + when + ' · ' + hit.desc
          : hit.desc;
        card.hidden = false;
      }
    } catch {
      // ignore storage errors
    }

    // Record click from homepage too so even immediate navigation updates lastVisited
    document.addEventListener('click', (e) => {
      const link = e.target.closest('[data-dash-id]');
      if (!link) return;
      const slug = link.dataset.dashId;
      if (!PUBLIC_MAP[slug]) return;
      try {
        localStorage.setItem(LAST_KEY, JSON.stringify({ slug, visitedAt: new Date().toISOString() }));
      } catch {
        // ignore
      }
    });

    // 2. Optional ?showHidden=1 parameter reveals hidden dashboards dynamically from dashboards.json
    const params = new URLSearchParams(window.location.search);
    if (params.get('showHidden') === '1' || params.get('hidden') === '1' || params.get('all') === '1') {
      fetch('./dashboards.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const hiddenItems = (data?.dashboards || []).filter((d) => d.hidden);
          if (!hiddenItems.length) return;
          const grid = document.getElementById('hidden-grid');
          grid.innerHTML = hiddenItems
            .map(
              (item) => '<a class="card" href="' + escHtml(item.url) + '">'
                + '<div class="card-head"><h3>' + escHtml(item.title) + '</h3>'
                + (item.badge ? '<span class="badge">' + escHtml(item.badge) + '</span>' : '')
                + '</div><p>' + escHtml(item.desc || '') + '</p>'
                + '<span class="card-go" aria-hidden="true">打开 →</span></a>'
            )
            .join('');
          document.getElementById('hidden-group').hidden = false;
        })
        .catch(() => {});
    }

    // Keep each date attached to the source that produced it.
    function annotate(id, message, stale=false) {
      const card = document.querySelector('.card[data-dash-id="' + id + '"]');
      if (!card) return;
      const info = document.createElement('span');
      info.className = "source-status" + (stale ? " stale" : "");
      info.textContent = message;
      card.querySelector(".card-go").before(info);
    }
    fetch('./shared/catalog-meta.json', {cache:'no-store'}).then(r=>r.json()).then(meta => {
      for (const [id,label] of [["business-english","词库"],["music","歌单"]]) {
        const source = meta.sources?.[id];
        const stamp = source?.status === 'ok' ? source.checkedAt : source?.updatedAt;
        const stale = source?.status !== "ok" || !stamp || Date.now() - Date.parse(stamp) > 86400000;
        annotate(id,label + (source?.status === 'ok' ? '核对于 ' : '暂用快照 ') +
          formatCnTime(stamp) + (stale ? " · 待更新" : ""), stale);
      }
      if (meta.sources?.markets?.observed) annotate("markets", "美债最近观测日 " + meta.sources.markets.observed);
      if (meta.sources?.books?.generated) annotate("books", "书目快照 " + meta.sources.books.generated);
    }).catch(()=>{ document.getElementById('footer-freshness').textContent = '无法核对目录更新时间'; });
  })();
  </script>
</body>
</html>
`;
}

async function main() {
  const args = process.argv.slice(2);
  const checkOnly = args.includes("--check");
  const outArg = args.find((a) => !a.startsWith("-"));
  const outPath = outArg ? path.resolve(outArg) : DEFAULT_OUT_PATH;

  const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
  const expected = renderHomeHtml(manifest);

  if (checkOnly) {
    let actual = "";
    try {
      actual = await readFile(outPath, "utf8");
    } catch {
      console.error(`[build-home] Missing ${outPath}; run: node tools/build-home.mjs`);
      process.exitCode = 1;
      return;
    }
    if (actual !== expected) {
      console.error(`[build-home] ${path.relative(REPO_ROOT, outPath)} is out of sync with dashboards.json; run: node tools/build-home.mjs`);
      process.exitCode = 1;
      return;
    }
    console.log(`[build-home] OK: ${path.relative(REPO_ROOT, outPath)} matches dashboards.json.`);
    return;
  }

  await writeFile(outPath, expected, "utf8");
  console.log(`[build-home] Generated ${path.relative(REPO_ROOT, outPath)} from dashboards.json.`);
}

const isCli = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isCli) {
  main().catch((err) => {
    console.error("[build-home] Failed:", err);
    process.exitCode = 1;
  });
}
