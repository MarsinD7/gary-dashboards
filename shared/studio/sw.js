// Public shell only. Never proxy account checks, APIs, imported data or blob URLs.
const version='life-studio-20261230-2';
const root=self.registration.scope;
const shell=new Set([
  'index.html','home.css','home.js','shared/studio.js','shared/lab.js','shared/lab.css',
  'guitar/index.html','guitar/cedar.svg','guitar/style.css','guitar/guitar.js','guitar/reader.js','guitar/helpers.js','guitar/tools.js','guitar/exercises.js',
  'museum/index.html','museum/art.js','museum/museum.css','museum/museum.js','museum/tour.js',
  'reading/index.html','reading/stories.js','reading/room.js','reading/room.css','reading/paper.svg',
  'hifi/index.html','hifi/style.css','hifi/app.js','hifi/monitor.svg',
  'running/index.html','running/style.css','running/app.js','running/runner.svg','running/import.js'
]);
const lazy=/^(?:shared\/pdf\/(?:[\w.]+\.mjs|(?:cmaps|standard_fonts|wasm)\/[\w.\-]+)|running\/ocr\/[\w.\-]+\.(?:js|gz))$/;
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(version);
  await c.addAll([...shell].map(path=>new Request(root+path,{cache:'reload',credentials:'omit'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('life-studio-')&&k!==version)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||!r.url.startsWith(root)||r.url.includes('?')||r.headers.has('Authorization')||r.headers.has('Range'))return;
  let file=r.url.slice(root.length);
  if(!file||file.endsWith('/'))file+='index.html';
  if(!shell.has(file)&&!lazy.test(file))return;
  e.respondWith((async()=>{
    const c=await caches.open(version);
    const key=root+file;
    try{
      const reply=await fetch(r);
      if(reply.status===200&&!reply.redirected&&reply.type==='basic'&&!/private|no-store/i.test(reply.headers.get('cache-control')||'')){
        try{await c.put(key,reply.clone())}catch{}
      }
      return reply;
    }catch{
      return (await c.match(key))||Response.error();
    }
  })());
});
