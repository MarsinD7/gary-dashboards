// Hydrates a privatized dashboard catalog from the authenticated Cloud Run API
// before executing the board's main script, and lazily proxies private book covers
// via Bearer-authenticated blob URLs that are revoked on sign-out or pagehide.
(() => {
  'use strict';

  const scriptEl = document.currentScript;
  const board = scriptEl?.dataset?.board || '';
  const appSrc = scriptEl?.dataset?.app || '';

  const GLOBAL_BINDINGS = {
    books: 'BOOKS_DATA',
    music: 'MUSIC_DATA',
    cosmic: 'catalog',
    series: 'CATALOG',
    steam: 'GAMES',
    'business-english': 'BUSINESS_ENGLISH_SEED',
  };

  const controller = new AbortController();
  const coverUrls = new Map();
  const coverTasks = new Map();
  const observer = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            observer.unobserve(entry.target);
            loadCover(entry.target);
          }
        }
      }, { rootMargin: '300px' })
    : null;

  function clearPrivate() {
    observer?.disconnect();
    controller.abort();
    for (const url of coverUrls.values()) {
      try { URL.revokeObjectURL(url); } catch {}
    }
    coverUrls.clear();
    coverTasks.clear();
    try { delete window.__GARY_PRIVATE_CATALOG__; } catch { window.__GARY_PRIVATE_CATALOG__ = null; }
  }

  addEventListener('pagehide', clearPrivate);

  function extractCoverName(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    const match = trimmed.match(/^(?:https:\/\/marsind7\.github\.io\/gary-dashboards\/books\/|\.?\/)?covers\/([a-z0-9][a-z0-9._-]{0,120}\.webp)$/i);
    return match ? match[1] : '';
  }

  async function fetchCoverObjectUrl(name) {
    if (controller.signal.aborted) throw new Error('aborted');
    if (coverUrls.has(name)) return coverUrls.get(name);
    if (coverTasks.has(name)) return coverTasks.get(name);
    const task = (async () => {
      const client = window.GaryNotionSync;
      if (!client?.fetchPrivateCover) throw new Error('missing cover client');
      // Wait briefly if Firebase auth inside the mounted board is still settling.
      let attempt = 0;
      while (!client.journalReady?.() && attempt < 40 && !controller.signal.aborted) {
        await new Promise((r) => setTimeout(r, 150));
        attempt++;
      }
      const blob = await client.fetchPrivateCover(name, controller.signal);
      if (controller.signal.aborted || !blob || !blob.size) throw new Error('invalid cover blob');
      const url = URL.createObjectURL(blob);
      coverUrls.set(name, url);
      return url;
    })();
    coverTasks.set(name, task);
    try {
      return await task;
    } finally {
      coverTasks.delete(name);
    }
  }

  async function loadCover(img) {
    const name = img?.dataset?.privateCover || '';
    if (!name || !img.isConnected || controller.signal.aborted) return;
    try {
      const url = await fetchCoverObjectUrl(name);
      if (img.isConnected && !controller.signal.aborted && img.dataset.privateCover === name) {
        img.src = url;
      }
    } catch {
      if (img.isConnected && img.dataset.privateCover === name) {
        img.dispatchEvent(new Event('error'));
      }
    }
  }

  function observeCovers(root = document) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('img[data-private-cover]').forEach((img) => {
      if (img.dataset.coverBound === '1') return;
      img.dataset.coverBound = '1';
      if (observer) observer.observe(img);
      else loadCover(img);
    });
  }

  window.GaryPrivateCatalog = {
    extractCoverName,
    observeCovers,
    clearPrivate,
  };

  function showLoadError(message) {
    const banner = document.createElement('main');
    banner.style.cssText = 'max-width:560px;margin:64px auto;padding:28px 24px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6';
    banner.innerHTML = `<h2 style="margin:0 0 12px">私人目录加载未完成</h2><p style="margin:0 0 16px;opacity:.8">${message}</p><button type="button" id="retry-private-catalog" style="padding:10px 18px;border-radius:10px;border:1px solid #888;background:transparent;color:inherit;cursor:pointer;font-size:15px">重新加载</button>`;
    document.body.replaceChildren(banner);
    document.getElementById('retry-private-catalog')?.addEventListener('click', () => location.reload());
  }

  async function resolveCatalog() {
    const stashed = window.__GARY_PRIVATE_CATALOG__ && Object.hasOwn(window.__GARY_PRIVATE_CATALOG__, board)
      ? window.__GARY_PRIVATE_CATALOG__[board]
      : undefined;
    if (stashed !== undefined) {
      try { delete window.__GARY_PRIVATE_CATALOG__[board]; } catch {}
      return stashed;
    }

    const client = window.GaryNotionSync;
    if (!client?.connectAccess || !client?.fetchPrivateCatalog) {
      throw new Error('缺少账号验证组件，请返回首页重新进入。');
    }

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('登录状态验证超时，请刷新重试。')), 15000);
      client.connectAccess((state) => {
        if (state.authorized) {
          clearTimeout(timer);
          resolve();
        } else if (state.denied) {
          clearTimeout(timer);
          reject(new Error('当前账号没有访问此私有目录的权限。'));
        } else if (state.ready && !state.signedIn) {
          clearTimeout(timer);
          reject(new Error('请先登录授权账号以查看完整目录。'));
        }
      }).catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    return client.fetchPrivateCatalog(board);
  }

  async function boot() {
    if (!board || !Object.hasOwn(GLOBAL_BINDINGS, board) || !appSrc) return;
    try {
      const payload = await resolveCatalog();
      window[GLOBAL_BINDINGS[board]] = payload;
      const script = document.createElement('script');
      script.src = appSrc;
      script.async = false;
      script.onerror = () => showLoadError('看板脚本加载失败，请检查网络后重试。');
      document.body.appendChild(script);
    } catch (err) {
      showLoadError(err?.message || '请检查网络连接或重新登录授权账号。');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
