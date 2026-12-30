import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = path => readFileSync(new URL(path, import.meta.url));
const oldRoot = 'https://game.test/gary-dashboards/flashcards/';
const newRoot = 'https://game.test/gary-dashboards/game-for-sheeran-koo/';
const code = read('./sw.js').toString();
const narration = read('./assets/island/narration.js').toString();
const voices = runInNewContext(narration + '; NARRATION_FILES').map(name => './assets/island/' + name);
const art = ['island', 'sprites'].flatMap(dir => {
  const root = './assets/' + dir + '/';
  return readdirSync(new URL(root, import.meta.url)).filter(s => s.endsWith('.webp')).map(s => root + s);
});

// Use actual media bytes with an in-memory CacheStorage and controlled network.
function worker(scope, stores = new Map()) {
  const events = {}, downloads = [], failures = new Set();
  const state = { stores, downloads, failures, ready: false, tabs: [], transient: new Set(), priorities: [] };
  const key = req => new URL(req.url || req, scope).href;
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async name => stores.delete(name),
    match: async (req, options) => stores.get(options.cacheName)?.match(req),
    async open(name) {
      if (!stores.has(name)) {
        const files = new Map();
        stores.set(name, {
          put: async (req, res) => files.set(key(req), res),
          add: async req => files.set(key(req), await fetch(req)),
          match: async req => files.get(key(req))?.clone(),
          keys: async () => [...files.keys()].map(url => ({ url })),
          delete: async req => files.delete(key(req))
        });
      }
      return stores.get(name);
    }
  };
  const fetch = async req => {
    const path = './' + key(req).slice(scope.length);
    if (!art.includes(path) && !voices.includes(path)) return new Response('shell');
    downloads.push(path);
    state.priorities.push(req.priority);
    if (state.transient.delete(path)) return new Response('gateway unavailable',{status:503});
    return new Response(failures.has(path) ? 'corrupt' : read(path));
  };
  const self = {
    registration: { scope }, location: new URL(scope),
    clients: { claim() {}, matchAll: async () => state.tabs },
    skipWaiting() { state.ready = true; },
    addEventListener(type, listener) { events[type] = listener; }
  };
  const ctx = { self, URL, Response, caches, fetch, setTimeout, clearTimeout, AbortController, crypto: webcrypto, importScripts() {},
    Request: class { constructor(url, opts) { this.url = key(url); this.priority = opts?.priority; } } };
  const config = runInNewContext(narration + '\n' + code + '\n;({MEDIA_CACHE,CACHE_NAME,ART_HASHES,media})', ctx);
  async function send(type, path, data) {
    let result;
    const tasks = [];
    events[type]?.({ data, waitUntil: task => tasks.push(task), respondWith: value => { result = value; },
      request: { method: 'GET', url: key(path || './') } });
    await Promise.all(tasks);
    return result;
  }
  return Object.assign(state, config, { caches, send });
}

test('offline manifest covers every shipped WebP and exactly the current MP3 index', () => {
  const w = worker(newRoot);
  assert.deepEqual(Object.keys(w.ART_HASHES).sort(), [...art].sort());
  for (const path of art) {
    const hash = createHash('sha256').update(read(path)).digest('hex').slice(0, 16);
    assert.equal(w.ART_HASHES[path], hash, 'run node flashcards/tools/media.mjs');
  }
  const required = [...w.media.values()].filter(item => item.required).map(item => item.path);
  assert.deepEqual(required.sort(), [...voices, ...['storm','worlds','tempest','horizons','awakening','fable'].map(file => './assets/island/' + file + '.webp')].sort());
});

test('migrate old install, reject stale art, share media without deleting another entry point', async () => {
  const old = worker(oldRoot);
  const legacy = await old.caches.open('voxel-arcade-daily-v11');
  for (const path of [...voices, ...art]) await legacy.put(path, new Response(read(path)));
  await legacy.put(art[0], new Response('old art'));
  await old.caches.open('unrelated');
  await old.send('install');
  assert.deepEqual(old.downloads, [art[0]]);
  assert.equal(old.ready, true);
  assert.ok(old.stores.has('voxel-arcade-daily-v11'));
  await old.send('activate');
  assert.ok(!old.stores.has('voxel-arcade-daily-v11'));
  const fresh = worker(newRoot, old.stores);
  await fresh.send('install');
  await fresh.send('activate');
  assert.deepEqual(fresh.downloads, []);
  assert.ok(fresh.stores.has(old.CACHE_NAME) && fresh.stores.has('unrelated'));
  assert.equal((await fresh.stores.get(fresh.MEDIA_CACHE).keys()).length, voices.length + art.length);
  assert.deepEqual(Buffer.from(await (await fresh.send('fetch', voices[0])).arrayBuffer()), read(voices[0]));
  assert.deepEqual(old.downloads, [art[0]]);
  assert.deepEqual(fresh.downloads, []);
});

test('bad new recording keeps old game installed and retry only fills missing files', async () => {
  const w = worker(newRoot);
  const current = await w.caches.open('brick-island-address-v12');
  const last = voices.at(-1);
  for (const path of [...voices, ...art]) {
    if (path !== last) await current.put(path, new Response(read(path)));
  }
  w.failures.add(last);
  await assert.rejects(w.send('install'), /离线资源/);
  assert.equal(w.ready, false);
  assert.ok(w.stores.has('brick-island-address-v12'));
  w.failures.clear();
  await w.send('install');
  assert.deepEqual(w.downloads, [last, last]);
  await w.send('activate');
  assert.equal(w.ready, true);
  assert.ok(!w.stores.has('brick-island-address-v12'));
  const files = w.stores.get(w.MEDIA_CACHE);
  await files.delete(last);
  await w.send('fetch', last);
  await w.send('fetch', last);
  assert.deepEqual(w.downloads, [last, last, last]);
});

test('a round in progress can still play the previous Mandarin packs until its last tab leaves', async () => {
  for (const scope of [oldRoot, newRoot]) {
    const w = worker(scope);
    const previous = await w.caches.open((scope === oldRoot ? 'voxel-arcade-' : 'brick-island-') + 'previous');
    const shared = await w.caches.open(w.MEDIA_CACHE);
    const path = './assets/island/voice-zh-0123456789.mp3';
    const key = new URL(path, newRoot).href;
    await shared.put(key, new Response('last release'));
    await previous.put('./media-keys', new Response(JSON.stringify([key])));
    w.tabs = [{ id: 'playing', url: scope }, { id: 'album', url: scope + '?saved' }];
    await w.send('install');
    await w.send('activate');
    assert.equal(await (await w.send('fetch', path)).text(), 'last release');
    w.tabs[0] = { id: 'reloaded', url: scope };
    await w.send('fetch', './assets/island/narration.js');
    assert.equal(await (await w.send('fetch', path)).text(), 'last release');
    w.tabs.pop();
    await w.send('fetch', './assets/island/narration.js');
    assert.equal(await shared.match(key), undefined);
    assert.ok(await shared.match(new URL(voices[0], newRoot).href));
  }
});

test('startup fetches frequently used speech before albums at background priority and recovers from a 503',async()=>{
  const w=worker(newRoot);
  const intro=voices.find(file=>file.includes('voice-intro-'));
  const firstEN=voices.find(file=>file.includes('voice-en-'));
  const firstMath=voices.find(file=>file.includes('voice-math-'));
  const album=voices.find(file=>file.includes('voice-album-'));
  w.transient.add(firstEN);
  await w.send('install');
  assert.equal(w.ready,true);
  for (const file of [intro,firstEN,firstMath]) assert.ok(w.downloads.indexOf(file)<w.downloads.indexOf(album));
  assert.equal(w.downloads.filter(path=>path===firstEN).length,2);
  assert.ok(w.priorities.every(p=>p==='low'));
});

test('the active worker repairs only missing audio and coalesces simultaneous requests',async()=>{
  const w=worker(oldRoot);
  await w.send('install');
  await w.send('activate');
  const cache=w.stores.get(w.MEDIA_CACHE);
  const repair=[voices[1],voices.at(-1)];
  for (const file of repair) await cache.delete(new URL(file,newRoot).href);
  w.downloads.length=0;
  await Promise.all([1,2].map(()=>w.send('message',null,{type:'repair-voices'})));
  assert.deepEqual(w.downloads.sort(),repair.sort());
  for (const file of repair) assert.deepEqual(Buffer.from(await (await cache.match(new URL(file,newRoot).href)).arrayBuffer()),read(file));
});

test('new world and guardian artwork must be ready before the offline game can replace an older one',async()=>{
  const w=worker(newRoot);
  const old=await w.caches.open('brick-island-old');
  for(const path of [...voices,...art])if(!path.endsWith('awakening.webp'))await old.put(path,new Response(read(path)));
  const missing='./assets/island/awakening.webp';
  w.failures.add(missing);
  await assert.rejects(w.send('install'));
  assert.equal(w.ready,false);
  assert.ok(w.stores.has('brick-island-old'));
  w.failures.clear();
  await w.send('install');
  await w.send('activate');
  assert.ok(w.ready);
  assert.ok(w.downloads.every(path=>path===missing));
  assert.deepEqual(Buffer.from(await (await w.send('fetch',missing)).arrayBuffer()),read(missing));
});

test('activate purges stale notion-learned.json across game caches without touching MEDIA_CACHE or unrelated caches', async () => {
  const w = worker(newRoot);
  const oldSame = await w.caches.open('brick-island-family-v2');
  await oldSame.put('./notion-learned.json', new Response('{"learnedZhChars":["石"]}'));
  const sibling = await w.caches.open('voxel-arcade-family-v2');
  await sibling.put(new URL('./notion-learned.json', oldRoot).href, new Response('{"learnedZhChars":["石"]}'));
  await sibling.put(new URL('./index.html', oldRoot).href, new Response('sibling-html'));
  const unrelated = await w.caches.open('other-dashboard-v1');
  await unrelated.put('https://game.test/other/data.json', new Response('keep-me'));

  await w.send('install');
  await w.send('activate');

  assert.equal(w.stores.has('brick-island-family-v2'), false);
  assert.equal(w.stores.has('voxel-arcade-family-v2'), true);
  assert.equal(await sibling.match(new URL('./notion-learned.json', oldRoot).href), undefined);
  assert.ok(await sibling.match(new URL('./index.html', oldRoot).href));
  assert.equal(w.stores.has('other-dashboard-v1'), true);
  assert.ok(await unrelated.match('https://game.test/other/data.json'));
  assert.ok(w.stores.has(w.MEDIA_CACHE));
  assert.equal(await (await w.caches.open(w.CACHE_NAME)).match('./notion-learned.json'), undefined);
});
