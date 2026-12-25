#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.join(__dirname, 'media');

const mediaFiles = fs.readdirSync(mediaDir)
  .filter(f => f.endsWith('.webp'))
  .sort();

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
const dataJs = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const stateCoreJs = fs.readFileSync(path.join(__dirname, 'state-core.js'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const iconSvg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
const manifestJson = fs.readFileSync(path.join(__dirname, 'manifest.json'), 'utf8');

/* 1. 从 index.html 提取带版本号的脚本与样式路径，确保预缓存精确 URL */
const coreAssetSet = new Set(['./', './index.html', './manifest.json', './icon.svg']);
const optionalAssetSet = new Set();
for (const m of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)) {
  const ref = m[1];
  if (!ref || /^(?:https?:|data:|#|\/\/)/i.test(ref)) continue;
  if (ref.startsWith('./')) coreAssetSet.add(ref);
  else if (ref.startsWith('../shared/')) optionalAssetSet.add(ref);
}
for (const m of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/gi)) {
  const ref = m[1];
  if (!ref || /^(?:https?:|data:|#|\/\/)/i.test(ref)) continue;
  if (ref.startsWith('./')) coreAssetSet.add(ref);
  else if (ref.startsWith('../shared/')) optionalAssetSet.add(ref);
}

const coreAssets = Array.from(coreAssetSet);
const optionalAssets = Array.from(optionalAssetSet);
const mediaAssets = mediaFiles.map(f => `./media/${f}`);

const swRuntimeBody = `self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Use cache: 'reload' so a new SW never pulls stale HTTP-cached bytes into the new cache
    await Promise.all(
      CORE_ASSETS.map(async url => {
        const res = await fetch(new Request(url, { cache: 'reload' }));
        if (!res.ok) throw new Error(\`Failed to precache \${url}: \${res.status}\`);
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
    // 分批预缓存全部 ${mediaAssets.length} 帧动作线稿，避免并发拥塞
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
  const isCodeAsset = /\\.(?:m?js|css)$/i.test(url.pathname);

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
`;

/* 2. 按核心文件、引用清单、SW 逻辑与动作图内容自动生成 SHA-256 缓存名 */
const hasher = crypto.createHash('sha256');
hasher.update('sw-runtime\0').update(swRuntimeBody).update('\0');
hasher.update('core-assets\0').update(JSON.stringify(coreAssets)).update('\0');
hasher.update('optional-assets\0').update(JSON.stringify(optionalAssets)).update('\0');
for (const [name, content] of [
  ['index.html', html],
  ['style.css', css],
  ['data.js', dataJs],
  ['state-core.js', stateCoreJs],
  ['app.js', appJs],
  ['icon.svg', iconSvg],
  ['manifest.json', manifestJson],
]) {
  hasher.update(name).update('\0').update(content).update('\0');
}
for (const ref of optionalAssets) {
  const relPath = ref.split('?')[0];
  const fullPath = path.resolve(__dirname, relPath);
  if (fs.existsSync(fullPath)) {
    hasher.update(ref).update('\0').update(fs.readFileSync(fullPath)).update('\0');
  }
}
for (const f of mediaFiles) {
  hasher.update(`media/${f}`).update('\0').update(fs.readFileSync(path.join(mediaDir, f))).update('\0');
}
const contentHash = hasher.digest('hex').slice(0, 12);
const cacheName = `gary-strength-v3-${contentHash}`;

const swCode = `/* 力量训练手册 V3 · 全量离线缓存 Service Worker（由 build-offline.mjs 自动生成） */
const CACHE_PREFIX = 'gary-strength-';
const CACHE_NAME = '${cacheName}';
const CORE_ASSETS = ${JSON.stringify(coreAssets, null, 2)};
const OPTIONAL_ASSETS = ${JSON.stringify(optionalAssets, null, 2)};
const MEDIA_ASSETS = ${JSON.stringify(mediaAssets, null, 2)};

${swRuntimeBody}`;

fs.writeFileSync(path.join(__dirname, 'sw.js'), swCode, 'utf8');

/* 2. 生成 100% 自包含单文件离线 HTML (training-offline.html) */
const inlineMedia = {};
for (const file of mediaFiles) {
  const b64 = fs.readFileSync(path.join(mediaDir, file)).toString('base64');
  inlineMedia[`media/${file}`] = `data:image/webp;base64,${b64}`;
}

const iconDataUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg, 'utf8').toString('base64')}`;

const safeInlineScript = js => js.replace(/<\/script/gi, '<\\/script');

let offlineHtml = html
  .replace(/<link rel="manifest" href="\.\/manifest\.json">\s*/i, '')
  .replace(/<link rel="icon" type="image\/svg\+xml" href="\.\/icon\.svg">/i, `<link rel="icon" type="image/svg+xml" href="${iconDataUri}">`)
  .replace(/<link rel="stylesheet" href="\.\/style\.css(?:\?[^"]*)?">/i, `<style>\n${css}\n</style>`)
  .replace(/<script defer src="\.\.\/shared\/notion-sync\.js(?:\?[^"]*)?"><\/script>\s*/i, '')
  .replace(
    /<script defer src="\.\/data\.js(?:\?[^"]*)?"><\/script>\s*<script defer src="\.\/state-core\.js(?:\?[^"]*)?"><\/script>\s*<script defer src="\.\/app\.js(?:\?[^"]*)?"><\/script>/i,
    `<script>\nwindow.TRAINING_OFFLINE_SINGLEFILE = true;\nwindow.TRAINING_INLINE_MEDIA = ${JSON.stringify(inlineMedia)};\n</script>\n<script>\n${safeInlineScript(dataJs)}\n</script>\n<script>\n${safeInlineScript(stateCoreJs)}\n</script>\n<script>\n${safeInlineScript(appJs)}\n</script>`
  );

if (!offlineHtml.includes('window.TRAINING_INLINE_MEDIA =') || !offlineHtml.includes('window.TRAINING_V2 =')) {
  throw new Error('Failed to inline training scripts into training-offline.html (check index.html script tags)');
}

const offlinePath = path.join(__dirname, 'training-offline.html');
fs.writeFileSync(offlinePath, offlineHtml, 'utf8');

const sizeKb = (fs.statSync(offlinePath).size / 1024).toFixed(1);
console.log(`Generated sw.js (cache=${cacheName}, ${coreAssets.length} core, ${optionalAssets.length} optional, ${mediaAssets.length} media) and training-offline.html (${sizeKb} KB)`);
