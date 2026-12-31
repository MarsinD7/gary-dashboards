// This application only owns its own exact, same-origin file list.
const prefix='expedition-v2-'+encodeURIComponent(self.registration.scope)+'-',key=prefix+build.version;
const url=f=>new URL(f,self.registration.scope).href;
const files=new Map(build.files.map((f,i)=>[url(f),build.digests[i]]));
async function previous(){
 const names=[];
 for(const k of await caches.keys()){
  if(k===key)continue;
  if(k.startsWith(prefix)||(/^expedition-v1-[0-9a-f]{14}$/.test(k)&&await (await caches.open(k)).match(url('index.html'))))names.push(k);
 }
 return names;
}
async function matches(f,res){
 if(!res?.ok||res.redirected||(!f.endsWith('.html')&&res.headers.get('Content-Type')?.includes('text/html')))return false;
 const bytes=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer());
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')===files.get(f);
}
async function download(f){
 const res=await fetch(f,{cache:'no-cache',redirect:'error',priority:'low'});
 if(!await matches(f,res))throw Error('Incomplete or stale offline asset');
 return res;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key);
 const old=await Promise.all((await previous()).map(k=>caches.open(k)));
 // Finish the small shell before fetching the bulk of the two-speed audio.
 const entries=[...files.keys()].sort((a,b)=>Number(b.endsWith('.mp3'))-Number(a.endsWith('.mp3')));
 async function fill(){
  while(entries.length){
   const f=entries.pop();
   let source;
   for(const prior of old){
    const res=await prior.match(f);
    if(await matches(f,res)){source=res;break}
   }
   await cache.put(f,source||await download(f));
  }
 }
 try{await Promise.all(Array.from({length:self.navigator?.connection?.saveData||/2g/.test(self.navigator?.connection?.effectiveType)?1:3},fill))}
 catch(error){entries.length=0;await caches.delete(key);throw error}
 // Let an unfinished chapter continue with its installed version.
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await previous())await caches.delete(k);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const req=e.request,clean=req.url.split('#')[0],target=clean===url('./')?url('index.html'):clean;
 if(req.method!=='GET'||!files.has(target))return;
 e.respondWith(caches.open(key).then(async c=>{
  const hit=await c.match(target);
  if(hit)return hit;
  const res=await download(target);
  try{await c.put(target,res.clone())}catch{}
  return res;
 }));
});
