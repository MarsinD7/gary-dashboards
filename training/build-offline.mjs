#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mediaDir = path.join(__dirname, 'media');

const mediaFiles = fs.readdirSync(mediaDir)
  .filter(f => f.endsWith('.webp'))
  .sort();

/* 1. 生成含全量帧精准清单的 PWA Service Worker (sw.js) */
const coreAssets = [
  './',
  './index.html',
  './style.css',
  './data.js',
  './state-core.js',
  './app.js',
  './manifest.json',
  './icon.svg'
];
const mediaAssets = mediaFiles.map(f => `./media/${f}`);

const swCode = `/* 力量训练手册 V3 · 全量离线缓存 Service Worker（由 build-offline.mjs 自动生成） */
const CACHE_NAME = 'gary-strength-v3-20261222';
const CORE_ASSETS = ${JSON.stringify(coreAssets, null, 2)};
const MEDIA_ASSETS = ${JSON.stringify(mediaAssets, null, 2)};

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(CORE_ASSETS);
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
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 导航与核心资源：缓存优先并后台静默刷新，确保地库零信号秒开
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      event.waitUntil(
        fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(() => {})
      );
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') {
        return (await cache.match('./index.html')) || Response.error();
      }
      return Response.error();
    }
  })());
});
`;

fs.writeFileSync(path.join(__dirname, 'sw.js'), swCode, 'utf8');

/* 2. 生成 100% 自包含单文件离线 HTML (training-offline.html) */
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');
const dataJs = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const stateCoreJs = fs.readFileSync(path.join(__dirname, 'state-core.js'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const iconSvg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');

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
  .replace(/<link rel="stylesheet" href="\.\/style\.css">/i, `<style>\n${css}\n</style>`)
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
console.log(`Generated sw.js (${mediaAssets.length} media assets) and training-offline.html (${sizeKb} KB)`);
