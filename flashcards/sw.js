/* 积木闪卡游乐场 · 离线全缓存 Service Worker */
importScripts('./assets/island/narration.js?v=11');
// 新入口与已安装的旧入口共用站点存储，只清理各自旧版本的离线缓存。
const CACHE_PREFIX = new URL(self.registration.scope).pathname.endsWith('/game-for-sheeran-koo/')
  ? 'brick-island-' : 'voxel-arcade-';
const CACHE_NAME = CACHE_PREFIX + 'address-v12';
const CORE_ASSETS = [
  "./assets/family.js?v=4",
  "./assets/island.css?v=11",
  "./assets/island.js?v=12",
  "./assets/voyage.js?v=11",
  "./assets/math.js?v=11",
  "./assets/math.css?v=11",
  "./assets/voyage.css?v=9",
  "./assets/island/worlds.webp",
  "./assets/island/storm.webp",
  "./assets/island/tempest.webp",
  "./assets/island/narration.js?v=11",
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./icon-180.png",
  "./icon-512.png"
];
const OPTIONAL_ASSETS = [
  "./notion-learned.json"
];
const MEDIA_ASSETS = [
  "./assets/island/battleground.webp",
  "./assets/island/build0.webp",
  "./assets/island/build1.webp",
  "./assets/island/build2.webp",
  "./assets/island/build3.webp",
  "./assets/island/cars.webp",
  "./assets/island/cars2.webp",
  "./assets/island/cavern.webp",
  "./assets/island/foes.webp",
  "./assets/island/friends.webp",
  "./assets/island/gems.webp",
  "./assets/island/gems2.webp",
  "./assets/island/heroes.webp",
  "./assets/island/rescue.webp",
  "./assets/island/speedway.webp",
  "./assets/island/valley.webp",
  "./assets/island/welcome.webp",
  "./assets/island/words1.webp",
  "./assets/island/words2.webp",
  "./assets/island/words3.webp",
  "./assets/island/words4.webp",
  "./assets/island/words5.webp",
  "./assets/sprites/build_castle__lego.webp",
  "./assets/sprites/build_castle__mc.webp",
  "./assets/sprites/build_dino__lego.webp",
  "./assets/sprites/build_dino__mc.webp",
  "./assets/sprites/build_fire-truck__lego.webp",
  "./assets/sprites/build_fire-truck__mc.webp",
  "./assets/sprites/build_robot__lego.webp",
  "./assets/sprites/build_robot__mc.webp",
  "./assets/sprites/build_rocket__lego.webp",
  "./assets/sprites/build_rocket__mc.webp",
  "./assets/sprites/build_steam-train__lego.webp",
  "./assets/sprites/build_steam-train__mc.webp",
  "./assets/sprites/build_submarine__lego.webp",
  "./assets/sprites/build_submarine__mc.webp",
  "./assets/sprites/build_ufo__lego.webp",
  "./assets/sprites/build_ufo__mc.webp",
  "./assets/sprites/build_volcano__lego.webp",
  "./assets/sprites/build_volcano__mc.webp"
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(
      CORE_ASSETS.map(async url => {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (!res.ok) throw new Error(`Failed to precache ${url}: ${res.status}`);
        await cache.put(url, res);
      })
    );
    // Only activate a new release once every clip in its index is available.
    const audio = NARRATION_FILES.map(name => './assets/island/' + name);
    for (let i = 0; i < audio.length; i += 4) {
      await cache.addAll(audio.slice(i,i + 4));
    }
    await Promise.allSettled(
      OPTIONAL_ASSETS.map(async url => {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (res.ok) await cache.put(url, res);
      })
    );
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

  const swUrl = new URL('sw.js', self.registration.scope);
  if (url.pathname === swUrl.pathname) return;

  const isHtmlNav = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');

  // HTML 导航：网络优先，断网秒回退缓存（同时刷新 ./index.html 与 ./ 两个键）
  if (isHtmlNav) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req);
        if (res && res.ok) {
          await cache.put('./index.html', res.clone());
          await cache.put('./', res.clone());
        }
        return res;
      } catch {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // Notion 进度 JSON：网络优先 + 离线缓存兜底（按规范路径键匹配，不受 no-store 影响）
  if (url.pathname.endsWith('/notion-learned.json') || url.pathname.endsWith('/flashcards.json')) {
    const cacheKey = url.pathname.endsWith('/notion-learned.json') ? './notion-learned.json' : './flashcards.json';
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const res = await fetch(req);
        if (res && res.ok) await cache.put(cacheKey, res.clone());
        return res;
      } catch {
        return (await cache.match(cacheKey)) || (await cache.match(req)) || Response.error();
      }
    })());
    return;
  }

  // 精灵图、图标与 manifest：缓存优先，飞行模式秒开
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) await cache.put(req, res.clone());
      return res;
    } catch {
      return Response.error();
    }
  })());
});
