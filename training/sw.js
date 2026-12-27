/* 力量训练手册 V3 · 全量离线缓存 Service Worker（由 build-offline.mjs 自动生成） */
const CACHE_PREFIX = 'gary-strength-';
const CACHE_NAME = 'gary-strength-v3-81adc8efa041';
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./data.js?v=train8",
  "./state-core.js?v=train8",
  "./app.js?v=train8",
  "./style.css?v=train8"
];
const OPTIONAL_ASSETS = [
  "../shared/notion-sync.js?v=train8"
];
const MEDIA_ASSETS = [
  "./media/arnold-press-1.webp",
  "./media/arnold-press-2.webp",
  "./media/arnold-press-3.webp",
  "./media/banded-lateral-walk-1.webp",
  "./media/banded-lateral-walk-2.webp",
  "./media/banded-lateral-walk-3.webp",
  "./media/barbell-row-1.webp",
  "./media/barbell-row-2.webp",
  "./media/barbell-row-3.webp",
  "./media/bench-dip-1.webp",
  "./media/bench-dip-2.webp",
  "./media/bench-dip-3.webp",
  "./media/bench-press-1.webp",
  "./media/bench-press-2.webp",
  "./media/bench-press-3.webp",
  "./media/bicep-curl-1.webp",
  "./media/bicep-curl-2.webp",
  "./media/bicep-curl-3.webp",
  "./media/bulgarian-split-squat-1.webp",
  "./media/bulgarian-split-squat-2.webp",
  "./media/bulgarian-split-squat-3.webp",
  "./media/cable-curl-1.webp",
  "./media/cable-curl-2.webp",
  "./media/cable-curl-3.webp",
  "./media/cable-fly-1.webp",
  "./media/cable-fly-2.webp",
  "./media/cable-fly-3.webp",
  "./media/cable-lateral-raise-1.webp",
  "./media/cable-lateral-raise-2.webp",
  "./media/cable-lateral-raise-3.webp",
  "./media/chest-supported-row-1.webp",
  "./media/chest-supported-row-2.webp",
  "./media/chest-supported-row-3.webp",
  "./media/close-grip-bench-press-1.webp",
  "./media/close-grip-bench-press-2.webp",
  "./media/close-grip-bench-press-3.webp",
  "./media/dead-bug-1.webp",
  "./media/dead-bug-2.webp",
  "./media/dead-bug-3.webp",
  "./media/decline-sit-up-1.webp",
  "./media/decline-sit-up-2.webp",
  "./media/decline-sit-up-3.webp",
  "./media/dumbbell-bench-press-1.webp",
  "./media/dumbbell-bench-press-2.webp",
  "./media/dumbbell-bench-press-3.webp",
  "./media/dumbbell-hip-thrust-1.webp",
  "./media/dumbbell-hip-thrust-2.webp",
  "./media/dumbbell-hip-thrust-3.webp",
  "./media/dumbbell-romanian-deadlift-1.webp",
  "./media/dumbbell-romanian-deadlift-2.webp",
  "./media/dumbbell-romanian-deadlift-3.webp",
  "./media/dumbbell-skull-crusher-1.webp",
  "./media/dumbbell-skull-crusher-2.webp",
  "./media/dumbbell-skull-crusher-3.webp",
  "./media/ez-bar-curl-1.webp",
  "./media/ez-bar-curl-2.webp",
  "./media/ez-bar-curl-3.webp",
  "./media/face-pull-1.webp",
  "./media/face-pull-2.webp",
  "./media/face-pull-3.webp",
  "./media/glute-bridge-1.webp",
  "./media/glute-bridge-2.webp",
  "./media/glute-bridge-3.webp",
  "./media/goblet-squat-1.webp",
  "./media/goblet-squat-2.webp",
  "./media/goblet-squat-3.webp",
  "./media/hack-squat-1.webp",
  "./media/hack-squat-2.webp",
  "./media/hack-squat-3.webp",
  "./media/hammer-curl-1.webp",
  "./media/hammer-curl-2.webp",
  "./media/hammer-curl-3.webp",
  "./media/hanging-knee-raise-1.webp",
  "./media/hanging-knee-raise-2.webp",
  "./media/hanging-knee-raise-3.webp",
  "./media/hip-abduction-machine-1.webp",
  "./media/hip-abduction-machine-2.webp",
  "./media/hip-abduction-machine-3.webp",
  "./media/hip-adduction-machine-1.webp",
  "./media/hip-adduction-machine-2.webp",
  "./media/hip-adduction-machine-3.webp",
  "./media/hip-airplane-1.webp",
  "./media/hip-airplane-2.webp",
  "./media/hip-airplane-3.webp",
  "./media/hip-thrust-1.webp",
  "./media/hip-thrust-2.webp",
  "./media/hip-thrust-3.webp",
  "./media/incline-dumbbell-curl-1.webp",
  "./media/incline-dumbbell-curl-2.webp",
  "./media/incline-dumbbell-curl-3.webp",
  "./media/incline-dumbbell-press-1.webp",
  "./media/incline-dumbbell-press-2.webp",
  "./media/incline-dumbbell-press-3.webp",
  "./media/kettlebell-swing-1.webp",
  "./media/kettlebell-swing-2.webp",
  "./media/kettlebell-swing-3.webp",
  "./media/lat-pulldown-1.webp",
  "./media/lat-pulldown-2.webp",
  "./media/lat-pulldown-3.webp",
  "./media/lateral-raise-1.webp",
  "./media/lateral-raise-2.webp",
  "./media/lateral-raise-3.webp",
  "./media/leg-extension-1.webp",
  "./media/leg-extension-2.webp",
  "./media/leg-extension-3.webp",
  "./media/leg-press-1.webp",
  "./media/leg-press-2.webp",
  "./media/leg-press-3.webp",
  "./media/leg-press-calf-raise-1.webp",
  "./media/leg-press-calf-raise-2.webp",
  "./media/leg-press-calf-raise-3.webp",
  "./media/lying-leg-curl-1.webp",
  "./media/lying-leg-curl-2.webp",
  "./media/lying-leg-curl-3.webp",
  "./media/machine-chest-press-1.webp",
  "./media/machine-chest-press-2.webp",
  "./media/machine-chest-press-3.webp",
  "./media/one-arm-dumbbell-row-1.webp",
  "./media/one-arm-dumbbell-row-2.webp",
  "./media/one-arm-dumbbell-row-3.webp",
  "./media/overhead-press-1.webp",
  "./media/overhead-press-2.webp",
  "./media/overhead-press-3.webp",
  "./media/overhead-tricep-extension-1.webp",
  "./media/overhead-tricep-extension-2.webp",
  "./media/overhead-tricep-extension-3.webp",
  "./media/pallof-press-1.webp",
  "./media/pallof-press-2.webp",
  "./media/pallof-press-3.webp",
  "./media/parallel-bar-dip-1.webp",
  "./media/parallel-bar-dip-2.webp",
  "./media/parallel-bar-dip-3.webp",
  "./media/pec-deck-1.webp",
  "./media/pec-deck-2.webp",
  "./media/pec-deck-3.webp",
  "./media/plate-front-pulldown-1.webp",
  "./media/plate-front-pulldown-2.webp",
  "./media/plate-front-pulldown-3.webp",
  "./media/plate-seated-row-1.webp",
  "./media/plate-seated-row-2.webp",
  "./media/plate-seated-row-3.webp",
  "./media/preacher-curl-1.webp",
  "./media/preacher-curl-2.webp",
  "./media/preacher-curl-3.webp",
  "./media/pull-up-1.webp",
  "./media/pull-up-2.webp",
  "./media/pull-up-3.webp",
  "./media/rear-delt-fly-1.webp",
  "./media/rear-delt-fly-2.webp",
  "./media/rear-delt-fly-3.webp",
  "./media/reverse-pec-deck-1.webp",
  "./media/reverse-pec-deck-2.webp",
  "./media/reverse-pec-deck-3.webp",
  "./media/roman-chair-back-extension-1.webp",
  "./media/roman-chair-back-extension-2.webp",
  "./media/roman-chair-back-extension-3.webp",
  "./media/romanian-deadlift-1.webp",
  "./media/romanian-deadlift-2.webp",
  "./media/romanian-deadlift-3.webp",
  "./media/rope-tricep-pushdown-1.webp",
  "./media/rope-tricep-pushdown-2.webp",
  "./media/rope-tricep-pushdown-3.webp",
  "./media/seated-calf-raise-1.webp",
  "./media/seated-calf-raise-2.webp",
  "./media/seated-calf-raise-3.webp",
  "./media/seated-dumbbell-press-1.webp",
  "./media/seated-dumbbell-press-2.webp",
  "./media/seated-dumbbell-press-3.webp",
  "./media/seated-leg-curl-1.webp",
  "./media/seated-leg-curl-2.webp",
  "./media/seated-leg-curl-3.webp",
  "./media/seated-row-1.webp",
  "./media/seated-row-2.webp",
  "./media/seated-row-3.webp",
  "./media/short-foot-arch-1.webp",
  "./media/short-foot-arch-2.webp",
  "./media/side-plank-1.webp",
  "./media/side-plank-2.webp",
  "./media/side-plank-3.webp",
  "./media/single-leg-calf-raise-1.webp",
  "./media/single-leg-calf-raise-2.webp",
  "./media/single-leg-calf-raise-3.webp",
  "./media/single-leg-romanian-deadlift-1.webp",
  "./media/single-leg-romanian-deadlift-2.webp",
  "./media/single-leg-romanian-deadlift-3.webp",
  "./media/smith-incline-press-1.webp",
  "./media/smith-incline-press-2.webp",
  "./media/smith-incline-press-3.webp",
  "./media/smith-machine-squat-1.webp",
  "./media/smith-machine-squat-2.webp",
  "./media/smith-machine-squat-3.webp",
  "./media/split-squat-1.webp",
  "./media/split-squat-2.webp",
  "./media/split-squat-3.webp",
  "./media/squat-1.webp",
  "./media/squat-2.webp",
  "./media/squat-3.webp",
  "./media/standing-calf-raise-1.webp",
  "./media/standing-calf-raise-2.webp",
  "./media/standing-calf-raise-3.webp",
  "./media/step-down-1.webp",
  "./media/step-down-2.webp",
  "./media/step-down-3.webp",
  "./media/straight-arm-pulldown-1.webp",
  "./media/straight-arm-pulldown-2.webp",
  "./media/straight-arm-pulldown-3.webp",
  "./media/t-bar-row-1.webp",
  "./media/t-bar-row-2.webp",
  "./media/t-bar-row-3.webp",
  "./media/tibialis-raise-1.webp",
  "./media/tibialis-raise-2.webp",
  "./media/upright-row-1.webp",
  "./media/upright-row-2.webp",
  "./media/upright-row-3.webp",
  "./media/v-squat-1.webp",
  "./media/v-squat-2.webp",
  "./media/v-squat-3.webp",
  "./media/wall-calf-stretch-1.webp",
  "./media/wall-calf-stretch-2.webp",
  "./media/wall-calf-stretch-3.webp",
  "./media/worlds-greatest-stretch-1.webp",
  "./media/worlds-greatest-stretch-2.webp",
  "./media/worlds-greatest-stretch-3.webp"
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Use cache: 'reload' so a new SW never pulls stale HTTP-cached bytes into the new cache
    await Promise.all(
      CORE_ASSETS.map(async url => {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (!res.ok) throw new Error(`Failed to precache ${url}: ${res.status}`);
        await cache.put(url, res);
      })
    );
    if (OPTIONAL_ASSETS.length) {
      await Promise.allSettled(
        OPTIONAL_ASSETS.map(async url => {
          const res = await fetch(new Request(url, { cache: 'reload' }));
          if (res.ok) await cache.put(url, res);
        })
      );
    }
    // 分批预缓存全部 223 帧动作线稿，避免并发拥塞
    const batchSize = 12;
    for (let i = 0; i < MEDIA_ASSETS.length; i += batchSize) {
      const slice = MEDIA_ASSETS.slice(i, i + batchSize);
      await Promise.allSettled(slice.map(url => cache.add(url)));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
        .map(k => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache sw.js itself
  const swUrl = new URL('sw.js', self.registration.scope);
  if (url.pathname === swUrl.pathname) return;

  const isHtmlNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const hasSearch = Boolean(url.search);
  const isCodeAsset = /\.(?:m?js|css)$/i.test(url.pathname);

  // HTML 导航：网络优先（在线立即拿到最新带版本号的 index.html），断网回退缓存
  if (isHtmlNav) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put('./index.html', res.clone());
        }
        return res;
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // 带版本号的资源或 JS/CSS：严格精确匹配，绝不使用 ignoreSearch: true
  if (hasSearch || isCodeAsset) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      if (cached) {
        if (!hasSearch) {
          event.waitUntil(
            fetch(req).then(res => {
              if (res && res.ok) return cache.put(req, res.clone());
            }).catch(() => {})
          );
        }
        return cached;
      }
      const res = await fetch(req);
      if (res && res.ok) {
        await cache.put(req, res.clone());
      }
      return res;
    })());
    return;
  }

  // 图片与其余静态资源：精确缓存优先，地库零信号秒开
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) {
        await cache.put(req, res.clone());
      }
      return res;
    } catch {
      return Response.error();
    }
  })());
});
