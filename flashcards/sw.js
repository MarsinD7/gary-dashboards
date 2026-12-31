/* 积木闪卡游乐场 · 离线全缓存 Service Worker */
importScripts('./assets/island/narration.js?v=98b0f7d95647');
// 新入口与已安装的旧入口共用站点存储，只清理各自旧版本的离线缓存。
const CACHE_PREFIX = new URL(self.registration.scope).pathname.endsWith('/game-for-sheeran-koo/')
  ? 'brick-island-' : 'voxel-arcade-';
const CACHE_NAME = CACHE_PREFIX + 'family-v6';
const CORE_ASSETS = [
  "./assets/family.js?v=7",
  "./assets/cloud.js?v=4",
  "./assets/cloud.css?v=1",
  "./assets/island.css?v=16",
  "./assets/island.js?v=21",
  "./assets/awake.js?v=4",
  "./assets/story.js?v=3",
  "./assets/story.css?v=1",
  "./assets/awake.css?v=1",
  "./assets/voyage.js?v=15",
  "./assets/learning.js?v=1",
  "./assets/practice.js?v=1",
  "./assets/math.js?v=15",
  "./assets/math.css?v=11",
  "./assets/voyage.css?v=9",
  "./assets/island/narration.js?v=98b0f7d95647",
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./icon-180.png",
  "./icon-512.png"
];
const OPTIONAL_ASSETS = [];

// 两个游戏入口共用大文件。录音文件名自带内容指纹，图片不改原网址，另给缓存键带上指纹。
const MEDIA_CACHE = 'maoku-island-media-v1';
const SCOPE = self.registration.scope;
const MEDIA_ROOT = SCOPE.replace(/\/flashcards\/$/, '/game-for-sheeran-koo/');
const REQUIRED_ART = ['worlds.webp', 'storm.webp', 'tempest.webp', 'horizons.webp', 'awakening.webp', 'fable.webp'];
// 修改图片后运行 node flashcards/tools/media.mjs
const ART_HASHES = {
  "./assets/island/awakening.webp": "80cd679383ac830b",
  "./assets/island/battleground.webp": "60bc68bb6f04f1a4",
  "./assets/island/build0.webp": "58b0ffdfa803edc4",
  "./assets/island/build1.webp": "f5c76cc0950be60c",
  "./assets/island/build2.webp": "738129f3f8b3732e",
  "./assets/island/build3.webp": "396f13383ce80c4d",
  "./assets/island/cars.webp": "24f13d23cb7a446d",
  "./assets/island/cars2.webp": "8b0a199b03c4db0c",
  "./assets/island/cavern.webp": "7d5b3b66c7b602ea",
  "./assets/island/fable.webp": "b309dc6f21157fdf",
  "./assets/island/foes.webp": "d860250514cc3e93",
  "./assets/island/friends.webp": "1f6f5d7f95d942bb",
  "./assets/island/gems.webp": "60d45760ebdf13a5",
  "./assets/island/gems2.webp": "767cf089813a8736",
  "./assets/island/heroes.webp": "908e1223b85b134f",
  "./assets/island/horizons.webp": "2e4e09524ece473b",
  "./assets/island/rescue.webp": "bc45fe2971b85ab0",
  "./assets/island/speedway.webp": "99c3112926c8407f",
  "./assets/island/storm.webp": "e97058de16141e0d",
  "./assets/island/tempest.webp": "7de81120ee00bdac",
  "./assets/island/valley.webp": "2f288a6b66b1c7f7",
  "./assets/island/welcome.webp": "26de129bce56106f",
  "./assets/island/words1.webp": "8450bcc77f67ffce",
  "./assets/island/words10.webp": "c28889e4bb2e3e2a",
  "./assets/island/words11.webp": "c592cf3ca56e97d0",
  "./assets/island/words12.webp": "25fe8fd962228b38",
  "./assets/island/words2.webp": "3b11bc6e1ef8a3c1",
  "./assets/island/words3.webp": "afb8c68a08d4d2b2",
  "./assets/island/words4.webp": "0280b34ba8bd1f1f",
  "./assets/island/words5.webp": "c89afe1fd7816f79",
  "./assets/island/words6.webp": "4cc02f99741acf35",
  "./assets/island/words7.webp": "d3059bab80fcad1b",
  "./assets/island/words8.webp": "3aea650cdec044b3",
  "./assets/island/words9.webp": "8c67a991d0e08805",
  "./assets/island/worlds.webp": "bbb766bf5e897854",
  "./assets/sprites/build_castle__lego.webp": "18dc11a067b7cd38",
  "./assets/sprites/build_castle__mc.webp": "c6d7598552d4128a",
  "./assets/sprites/build_dino__lego.webp": "10d75951f63b5fbe",
  "./assets/sprites/build_dino__mc.webp": "a2330df144b4786a",
  "./assets/sprites/build_fire-truck__lego.webp": "f9119314d64bca8f",
  "./assets/sprites/build_fire-truck__mc.webp": "037f27be9bce5fad",
  "./assets/sprites/build_robot__lego.webp": "7c197f1aa090ac3c",
  "./assets/sprites/build_robot__mc.webp": "a7145e92bef4bfe2",
  "./assets/sprites/build_rocket__lego.webp": "e33d9135ea7d21f9",
  "./assets/sprites/build_rocket__mc.webp": "008bc51891e5fc3f",
  "./assets/sprites/build_steam-train__lego.webp": "c08960c4abdacd99",
  "./assets/sprites/build_steam-train__mc.webp": "bdf999d980f9b7e9",
  "./assets/sprites/build_submarine__lego.webp": "1f773b8da280c181",
  "./assets/sprites/build_submarine__mc.webp": "812fa0c7c2dafa4c",
  "./assets/sprites/build_ufo__lego.webp": "c080e5b0188ff77c",
  "./assets/sprites/build_ufo__mc.webp": "bfe7ea0b8bdcf90e",
  "./assets/sprites/build_volcano__lego.webp": "a27f863c77bab38f",
  "./assets/sprites/build_volcano__mc.webp": "2d9cf5bacf02c7be"
};

const media = new Map();
for (const file of NARRATION_FILES) {
  const path = './assets/island/' + file;
  const hash = file.match(/-([0-9a-f]{10})\.mp3$/)[1];
  media.set(new URL(path, SCOPE).href, { path, hash, key: new URL(path, MEDIA_ROOT).href, required: true });
}
for (const [path, hash] of Object.entries(ART_HASHES)) {
  const key = new URL(path, MEDIA_ROOT).href + '?rev=' + hash;
  const required = REQUIRED_ART.includes(path.split('/').pop());
  media.set(new URL(path, SCOPE).href, { path, hash, key, required });
}

// 首次升级可从原书签或新网址的旧缓存搬过来。只读这两个游戏的文件，不碰同域其他页面。
async function legacyCaches() {
  const oldRoot = MEDIA_ROOT.replace(/\/game-for-sheeran-koo\/$/, '/flashcards/');
  const sources = [];
  for (const name of await caches.keys()) {
    if (name === CACHE_NAME) continue;
    if (name.startsWith('voxel-arcade-')) sources.push({ name, root: oldRoot });
    if (name.startsWith('brick-island-')) sources.push({ name, root: MEDIA_ROOT });
  }
  return sources;
}

async function matchesFile(res, hash) {
  if (res?.status !== 200) return false;
  let bytes;
  try {
    bytes = await res.clone().arrayBuffer();
  } catch {
    return false;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest.slice(0, hash.length / 2), n => n.toString(16).padStart(2, '0')).join('') === hash;
}

async function saveMedia(cache, entry, sources) {
  const { path, hash, key } = entry;
  const saved = await cache.match(key);
  if (await matchesFile(saved, hash)) return;
  for (const { name, root } of sources) {
    const old = await caches.match(new URL(path, root).href, { cacheName: name });
    if (await matchesFile(old, hash)) {
      await cache.put(key, old);
      return;
    }
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let res;
    try {
      res = await fetch(new Request(path, { cache: 'reload', priority: 'low', signal: controller.signal }));
      if (!res.ok) throw Error('下载失败 ' + path);
      if (await matchesFile(res, hash)) {
        await cache.put(key, res);
        return;
      }
    } catch (error) {
      if (attempt || res?.ok || (res && res.status < 500 && res.status !== 408)) throw error;
      await new Promise(resolve => setTimeout(resolve, 650));
      continue;
    } finally { clearTimeout(timer); }
    throw Error('无法核对离线资源 ' + path);
  }
}

// 第一次进岛，三个学科和开场先于收藏。网络繁忙时为当前题的高优先级请求留出连接。
const firstPacks = new Set(['毛裤，今天你来带路！','clock','石','加一加，一共有多少呢？',
  'I feel so happy!','火车','选个位置，放上小炮塔吧！'].map(key => NARRATION_FILES[NARRATION[key]?.[0]]));
function mediaOrder(entry) {
  if (firstPacks.has(entry.path.split('/').pop())) return 0;
  if (entry.path.includes('voice-album-')) return 2;
  return entry.required ? 1 : 3;
}

async function saveBatch(entries, sources) {
  const files = await caches.open(MEDIA_CACHE);
  const queue = entries.slice().sort((a,b) => mediaOrder(a) - mediaOrder(b));
  const parallel = self.navigator?.connection?.saveData || /2g/.test(self.navigator?.connection?.effectiveType) ? 1 : 3;
  for (let i = 0; i < queue.length; i += parallel) {
    await Promise.all(queue.slice(i, i + parallel).map(async entry => {
      try { await saveMedia(files, entry, sources); }
      catch (err) { if (entry.required) throw err; }
    }));
  }
  return files;
}

// 浏览器清理了个别音频时，已激活的版本没有新的 install 事件。
let repair;
self.addEventListener('message', event => {
  if (event.data?.type !== 'repair-voices') return;
  if (!repair) repair = (async () => {
    const files = await caches.open(MEDIA_CACHE);
    const saved = new Set((await files.keys()).map(req => req.url));
    const missing = [...media.values()].filter(entry => entry.path.endsWith('.mp3') && !saved.has(entry.key));
    if (missing.length) await saveBatch(missing, []);
  })().finally(() => { repair = null; });
  event.waitUntil(repair.then(() => event.ports?.[0]?.postMessage('ready'),
    () => event.ports?.[0]?.postMessage('paused')));
});

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(CORE_ASSETS.map(async url => {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error(`Failed to precache ${url}: ${res.status}`);
      await cache.put(url, res);
    }));

    const entries = [...media.values()];
    const files = await saveBatch(entries, await legacyCaches());
    await Promise.allSettled(OPTIONAL_ASSETS.map(url => cache.add(new Request(url, { cache: 'reload' }))));
    const saved = new Set((await files.keys()).map(req => req.url));
    if (entries.some(entry => entry.required && !saved.has(entry.key))) {
      throw Error('离线配音或场景图未存齐');
    }
    // 两个入口可能停在不同版本。登记各自的文件，避免清掉另一个入口还需要的录音。
    await cache.put('./media-keys', new Response(JSON.stringify(entries.map(entry => entry.key))));
    await self.skipWaiting();
  })());
});

// 旧标签页还拿着之前的配音索引。仅在这些页面都离开后回收旧录音。
const pendingKey = './retired-voices';
async function cleanMedia(activating = false) {
  const keep = new Set([...media.values()].map(entry => entry.key));
  const retired = new Set();
  const shell = await caches.open(CACHE_NAME);
  const pending = await shell.match(pendingKey);
  if (!activating && !pending) return;
  if (pending) {
    const { clients, voices } = await pending.json();
    const live = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (live.some(c => clients.includes(c.id))) return;
    for (const key of voices) retired.add(key);
  }
  for (const { name, root } of await legacyCaches()) {
    const list = await caches.match(new URL('./media-keys', root).href, { cacheName: name });
    if (!list) continue;
    const target = activating && name.startsWith(CACHE_PREFIX) ? retired : keep;
    for (const key of await list.json()) target.add(key);
    const prior = await caches.match(new URL(pendingKey, root).href, { cacheName: name });
    if (prior) for (const key of (await prior.json()).voices) target.add(key);
  }
  if (!pending) {
    const voices = [...retired].filter(k => !keep.has(k) && k.endsWith('.mp3'));
    if (voices.length) {
      const live = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const clients = live.filter(c => c.url.startsWith(SCOPE)).map(c => c.id);
      if (clients.length) {
        await shell.put(pendingKey, new Response(JSON.stringify({ clients, voices })));
        for (const key of voices) keep.add(key);
      }
    }
  }
  // 仅回收已经退役的清单中的文件，保留下载中断后可以续用的部分。
  const files = await caches.open(MEDIA_CACHE);
  for (const key of retired) {
    if (!keep.has(key)) await files.delete(key);
  }
  if (pending) await shell.delete(pendingKey);
}

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await cleanMedia(true).catch(() => {});
    const keys = await caches.keys();
    const retired = keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME);
    await Promise.all(retired.map(k => caches.delete(k)));
    // 清理旧版/同域另一入口游戏缓存里残留的 notion-learned.json，绝不触碰 MEDIA_CACHE、localStorage、IndexedDB 或其他看板缓存。
    const gameCaches = keys.filter(
      k => !retired.includes(k) && (k.startsWith('voxel-arcade-') || k.startsWith('brick-island-'))
    );
    await Promise.all(gameCaches.map(async name => {
      const cache = await caches.open(name);
      const entries = await cache.keys();
      await Promise.all(
        entries
          .filter(req => new URL(req.url).pathname.endsWith('/notion-learned.json'))
          .map(req => cache.delete(req))
      );
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const swUrl = new URL('sw.js', self.registration.scope);
  if (url.pathname === swUrl.pathname || url.pathname.startsWith(new URL('./assets/parent/',SCOPE).pathname)) return;
  if (url.pathname.endsWith('/notion-learned.json')) return;
  if (url.pathname === new URL('./assets/island/narration.js', SCOPE).pathname) {
    event.waitUntil(cleanMedia().catch(() => {}));
  }
  let entry = media.get(req.url);
  if (!entry && req.url.startsWith(SCOPE)) {
    const path = req.url.slice(SCOPE.length);
    const match = path.match(/^assets\/island\/voice-[a-z]+-([0-9a-f]{10})\.mp3$/);
    if (match) entry = { key: MEDIA_ROOT + path, hash: match[1] };
  }
  if (entry) {
    event.respondWith((async () => {
      const cache = await caches.open(MEDIA_CACHE);
      const saved = await cache.match(entry.key);
      if (saved) return saved;
      // 手动腾空间或系统回收后，按需补回缺少的文件。
      const res = await fetch(req, { cache: 'reload' });
      if (!await matchesFile(res, entry.hash)) return Response.error();
      await cache.put(entry.key, res.clone()).catch(() => {});
      return res;
    })());
    return;
  }

  // 页面和脚本随安装一起切换。新版本未装完时不覆盖上一版可离线启动的首页。
  if (req.mode === 'navigate' && [SCOPE, SCOPE + 'index.html'].includes(url.origin + url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match('./index.html')) || (await cache.match('./')) || fetch(req);
    })());
    return;
  }

  // 自托管可选完整词库 JSON：网络优先 + 离线缓存兜底
  if (url.pathname.endsWith('/flashcards.json')) {
    const cacheKey = './flashcards.json';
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

  // 脚本、样式、图标与 manifest：缓存优先，飞行模式秒开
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
