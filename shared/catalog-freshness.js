(() => {
  'use strict';

  const LAST_VISITED_KEY = 'gary.dashboards.lastVisited.v1';
  const HIDDEN_SLUGS = new Set(['maoku', 'legobank']);
  const STALE_MS = 24 * 3600 * 1000;

  function detectSlug() {
    try {
      const parts = window.location.pathname.split('/').filter(Boolean);
      for (let i = parts.length - 1; i >= 0; i--) {
        const seg = parts[i].toLowerCase();
        if (seg === 'index.html' || seg === 'gary-dashboards') continue;
        return seg;
      }
    } catch {
      // ignore
    }
    return '';
  }

  function recordVisit(slug) {
    if (!slug || HIDDEN_SLUGS.has(slug)) return;
    try {
      localStorage.setItem(LAST_VISITED_KEY, JSON.stringify({ id: slug, slug, visitedAt: new Date().toISOString() }));
    } catch {
      // ignore storage restrictions
    }
  }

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

  function renderFreshnessStrip(meta) {
    if (!meta || !meta.updatedAt) return;
    const ts = Date.parse(meta.updatedAt);
    if (!Number.isFinite(ts)) return;
    if (document.getElementById('gary-catalog-freshness-strip')) return;

    const formatted = formatCnTime(meta.updatedAt);
    const isStale = (Date.now() - ts) > STALE_MS;
    const bar = document.createElement('div');
    bar.id = 'gary-catalog-freshness-strip';
    bar.setAttribute('role', 'status');
    bar.style.cssText = isStale
      ? 'width:100%;box-sizing:border-box;padding:8px 14px;text-align:center;font:600 12px/1.5 system-ui,-apple-system,sans-serif;background:rgba(185,125,44,0.16);color:#b86b00;border-top:1px solid rgba(185,125,44,0.4);'
      : 'width:100%;box-sizing:border-box;padding:7px 14px;text-align:center;font:400 12px/1.5 system-ui,-apple-system,sans-serif;opacity:0.72;';
    bar.textContent = isStale
      ? `公开目录上次更新：${formatted}（超过 24 小时未刷新，可能存在延迟）`
      : `公开目录上次更新：${formatted}（定时更新，可能延迟）`;

    const footer = document.querySelector('footer');
    if (footer && footer.parentNode) {
      footer.parentNode.insertBefore(bar, footer.nextSibling);
    } else if (document.body) {
      document.body.appendChild(bar);
    }
  }

  function init() {
    const slug = detectSlug();
    recordVisit(slug);
    if (HIDDEN_SLUGS.has(slug)) return;
    if (window.location.protocol === 'file:') return;
    fetch('../shared/catalog-meta.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => renderFreshnessStrip(meta?.sources?.[slug]))
      .catch(() => {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
