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
const path=i=>url(build.files[i]),all=build.files.map((_,i)=>i);
const bundles=build.bundles||{core:all};
const slow=self.navigator?.connection?.saveData||/2g/.test(self.navigator?.connection?.effectiveType);
async function pool(entries,process){
 let failure;
 async function work(){
  while(entries.length&&!failure){
   try{await process(entries.shift())}catch(e){failure=e}
  }
 }
 await Promise.all(Array.from({length:slow?1:3},work));
 if(failure)throw failure;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key);
 const old=await Promise.all((await previous()).map(k=>caches.open(k)));
 const core=new Set(bundles.core);
 // A previously saved copy is useful only if its bytes match this release.
 // Never download optional packs on a first visit, even on fast networks.
 const indices=old.length?all.slice():[...core];
 try{
  await pool(indices,async i=>{
   const f=path(i);
   for(const prior of old){
    const res=await prior.match(f);
    if(await matches(f,res)){await cache.put(f,res);return}
   }
   if(core.has(i))await cache.put(f,await download(f));
  });
  // Existing maps gain new audio. Complete just the previously saved maps
  // before switching workers, so an interrupted upgrade stays playable.
  if(old.length&&build.replay?.length){
   const present=new Set((await cache.keys()).map(r=>r.url));
   const clips=new Set(build.replay),needed=new Set();
   for(const [id,ids] of Object.entries(bundles)){
    if(id==='core'||!ids.every(i=>clips.has(i)||present.has(path(i))))continue;
    for(const i of ids)if(clips.has(i)&&!present.has(path(i)))needed.add(i);
   }
   await pool([...needed],async i=>cache.put(path(i),await download(path(i))));
  }
 }catch(error){await caches.delete(key);throw error}
 // Do not replace a worker in the middle of a story.
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await previous())await caches.delete(k);
 await self.clients.claim();
})()));
const pending=new Map();
async function asset(c,target,required){
 const hit=await c.match(target);
 if(hit)return hit;
 if(!pending.has(target)){
  const job=(async()=>{
   const res=await download(target);
   try{await c.put(target,res.clone())}catch(error){if(required)throw error}
   return res;
  })().finally(()=>pending.delete(target));
  pending.set(target,job);
 }
 return (await pending.get(target)).clone();
}
self.addEventListener('fetch',e=>{
 const req=e.request,clean=req.url.split('#')[0],target=clean===url('./')?url('index.html'):clean;
 if(req.method!=='GET'||!files.has(target))return;
 e.respondWith(caches.open(key).then(c=>asset(c,target,false)));
});
async function inventory(c){
 const found=new Set((await c.keys()).map(r=>r.url));
 const sizes={};
 for(const [id,indices] of Object.entries({...bundles,all})){
  sizes[id]=indices.reduce((sum,i)=>sum+(found.has(path(i))?0:build.sizes[i]),0);
 }
 return sizes;
}
let queue=Promise.resolve();
self.addEventListener('message',event=>{
 const {type,id}=event.data||{},port=event.ports?.[0];
 if(!port||type!=='offline'||!Object.hasOwn(bundles,id)&&!['all','status'].includes(id))return;
 const reply=msg=>port.postMessage(msg);
 const task=async()=>{
  const cache=await caches.open(key);
  let error=false;
  if(id!=='status'){
   const needed=id==='all'?all.slice():[...new Set([...bundles.core,...bundles[id]])];
   let loaded=0,total=needed.length;
   try{
    await pool(needed,async i=>{
     await asset(cache,path(i),true);
     loaded++;
     if(loaded%8===0)reply({loaded,total});
    });
   }catch{error=true}
  }
  reply({error,sizes:await inventory(cache)});
 };
 queue=queue.then(task).catch(()=>reply({error:true}));
 event.waitUntil(queue);
});
