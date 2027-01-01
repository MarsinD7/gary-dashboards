import test from 'node:test';
import assert from 'node:assert/strict';
import {worlds} from '../app/worlds.mjs';
import {read,write,blank,journey,storageKey,validState} from '../app/engine.mjs';
import {familyRelay,activeKey,familyKey,points,packageChanges} from '../app/relay.mjs';
import {exchangeStories,manageStories} from '../../cloud-sync/expedition-save.mjs';

const memory=(extra={})=>({endings:0,seen:0,visits:0,finds:0,tasks:0,pairs:0,tools:0,room:0,...extra});
const finished=branch=>({...journey(),n:18,approach:0,branch,stage:'end'});
function disk(){
 const store=new Map();
 return {getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
}
function phone(request,{own=false,id='test-device'}={}){
 const local=disk(),auth={id,own};
 let home=true,online=true,bound=true;
 const relay=familyRelay({disk:local,device:()=>bound?auth:null,request,
  atHome:()=>home,online:()=>online,notify(){},onReload(){}});
 const save=()=>read(local,worlds,relay.key());
 return {relay,local,id,save,edit(fn){
   const s=save();
   fn(s);
   write(local,s,worlds,relay.key());
   return s;
 },home:v=>home=v,online:v=>online=v,bound:v=>bound=v};
}
// In-memory transaction fixtures only. No listening socket, real login or user records.
async function service({legacy=false}={}){
 const docs=new Map(),sent=[],date='2033-01-01';
 const ref=path=>({path,collection:n=>({doc:id=>ref(path+'/'+n+'/'+id)})});
 const home=ref('fixture');
 async function run(fn){
   const tx={get:({path})=>({data:()=>structuredClone(docs.get(path))}),
     set:({path},value)=>writes.set(path,structuredClone(value)),delete:({path})=>writes.set(path,null)};
   const writes=new Map(),result=await fn(tx);
   for(const [key,value] of writes)value?docs.set(key,value):docs.delete(key);
   return structuredClone(result);
 }
 const admin=body=>run(tx=>manageStories(tx,home,body,date));
 await admin({op:'storyOpen',storyRev:0});
 async function request(id,body){
   sent.push(structuredClone(body));
   if(legacy&&body.schema!==1)throw Object.assign(Error('Old service'),{status:400});
   return run(tx=>exchangeStories(tx,home,{own:id==='owner'},body,date));
 }
 return {admin,sent,request,setLegacy:b=>legacy=b};
}

test('five-world saves migrate on the first successful write, with independent fixed and rotating backups',()=>{
 for(const key of [storageKey,familyKey('fixture')]){
   const local=disk(),old=blank();
   delete old.memories;
   old.runs.mars=finished(1);old.prizes.mars={branch:1};old.prefs.muted=true;
   old.revision=4;
   const original=JSON.stringify(old);
   local.setItem(key,original);
   const next=read(local,worlds,key);
   assert.deepEqual(next,{...old,memories:{}});
   assert.equal(local.getItem(key),original);
   assert.equal(local.getItem(key+'.before-v2'),null);
   next.memories.mars=memory({endings:2,visits:1});
   write(local,next,worlds,key);
   const valid=local.getItem(key);
   next.runs.dino=journey();
   write(local,next,worlds,key);
   assert.equal(local.getItem(key+'.before-v2'),original);
   assert.equal(local.getItem(key+'.bak'),valid);
   assert.deepEqual(read(local,worlds,key).prizes,old.prizes);
   const bad={...next,memories:{mars:memory({endings:16})}};
   assert.throws(()=>write(local,bad,worlds,key),/invalid/);
   local.setItem(key,JSON.stringify(bad));
   assert.deepEqual(read(local,worlds,key),JSON.parse(valid));
   assert.equal(local.getItem(key+'.before-v2'),original);
 }
});

test('only the eight bounded memory fields travel with a started journey, even before completion',()=>{
 const save=blank();
 save.memories.city=memory({visits:1,finds:1,tools:64,room:3});
 assert.deepEqual(packageChanges(save),{});
 save.runs.city={...journey(),stage:'task',q:{selected:[3],observation:{fixture:true}}};
 const changed=packageChanges(save);
 assert.deepEqual(changed.city,{base:0,point:points(save).city,memory:save.memories.city,memoryBase:0});
 assert.doesNotMatch(JSON.stringify(changed),/selected|observation|fixture|prefs/);
 save.runs.city.q=null;
 for(const bad of [{seen:65536},{endings:16},{tools:-1},{pairs:1.5},{tasks:65536},{room:6},{visits:10000},
   {finds:'2'},{note:'fixture'}]){
   save.memories.city=memory(bad);
   assert.equal(validState(save,worlds),false);
   assert.throws(()=>packageChanges(save));
 }
 for(const memories of [null,[],{ice:{seen:1}},{unknown:memory()}])
   assert.equal(validState({...save,memories},worlds),false);
});

test('inactive, unbound and paused clients never start a background upload',async()=>{
 const cloud=await service(),f=phone(cloud.request);
 f.relay.start();
 const local=f.edit(s=>s.runs.train=journey());
 f.relay.saved(local);
 await f.relay.sync();
 f.bound(false);
 await f.relay.connect(()=>true);
 assert.equal(cloud.sent.length,0);
 f.bound(true);
 await cloud.admin({op:'storyPause',storyRev:1});
 await f.relay.connect(()=>true);
 assert.equal(f.relay.status().label,'尚未开启');
 assert.equal(f.local.getItem(activeKey),null);
 await f.relay.sync();
 assert.deepEqual(cloud.sent,[{op:'read',schema:2}]);
 assert.deepEqual(f.save(),local);
});

test('a v1 server only gets five-world milestones, then remaining discoveries and journeys sync after upgrade',async()=>{
 const cloud=await service({legacy:true}),f=phone(cloud.request,{own:true,id:'owner'});
 f.edit(s=>{
   s.runs.station=journey();s.runs.dino=finished(1);s.prizes.dino={branch:1};
   s.memories.station=memory({finds:4});
   s.memories.dino=memory({endings:8,seen:5});
 });
 const solo=f.local.getItem(storageKey);
 await f.relay.connect(()=>true);
 assert.equal(f.relay.active(),true);
 assert.equal(f.relay.status().label,'待同步');
 assert.match(f.relay.status().detail,/旧版/);
 assert.equal(f.save().relay.schema,1);
 f.edit(s=>s.runs.station.approach=1);
 await f.relay.sync();
 assert.equal(f.save().relay.worlds.station.point.approach,1);
 assert.equal(f.relay.status().label,'待同步');
 assert.deepEqual(cloud.sent.filter(x=>x.op!=='read').map(x=>x.op),['seed','sync']);
 assert.doesNotMatch(JSON.stringify(cloud.sent),/memory|dino|seen|finds|prefs/);
 assert.deepEqual(f.save().memories.dino,memory({endings:8,seen:5}));
 cloud.setLegacy(false);
 await f.relay.sync();
 const merged=f.save();
 assert.equal(f.relay.status().label,'已同步');
 assert.equal(merged.relay.schema,2);
 assert.deepEqual(packageChanges(merged),{});
 assert.deepEqual(merged.prizes,{dino:{branch:1}});
 assert.deepEqual(merged.relay.worlds.station.memory,memory({finds:4}));
 assert.equal(f.local.getItem(storageKey),solo);
 const guest=phone(cloud.request);
 await guest.relay.connect(()=>true);
 assert.deepEqual(guest.save().runs,merged.runs);
 assert.deepEqual(guest.save().memories,merged.memories);
 assert.deepEqual(guest.save().prizes,merged.prizes);
 const protectedCopy=f.local.getItem(f.relay.key());
 cloud.setLegacy(true);
 await f.relay.sync();
 assert.equal(f.relay.status().label,'待同步');
 assert.equal(f.local.getItem(f.relay.key()),protectedCopy);
});

test('an active #33 family copy keeps offline progress and still syncs legacy worlds before deployment',async()=>{
 const cloud=await service({legacy:true}),f=phone(cloud.request);
 const old=blank(),key=familyKey(f.id);
 delete old.memories;
 old.runs.castle=journey();
 old.relay={epoch:1,rev:1,worlds:{}};
 old.revision=3;
 const original=JSON.stringify(old);
 f.local.setItem(key,original);
 f.local.setItem(activeKey,f.id);
 f.relay.start();
 f.online(false);
 await f.relay.sync();
 assert.equal(cloud.sent.length,0);
 f.online(true);
 await f.relay.sync();
 assert.equal(f.relay.status().label,'已同步');
 assert.equal(f.save().relay.worlds.castle.point.n,0);
 assert.equal(f.local.getItem(key+'.before-v2'),original);
 f.edit(s=>s.runs.valley=journey());
 await f.relay.sync();
 assert.equal(f.relay.status().label,'待同步');
 assert.doesNotMatch(JSON.stringify(cloud.sent),/valley/);
 const sentBefore=cloud.sent.length;
 f.bound(false);
 await f.relay.sync();
 assert.equal(f.relay.active(),false);
 assert.equal(cloud.sent.length,sentBefore);
 assert.deepEqual(JSON.parse(f.local.getItem(key)).runs.valley,journey());
});

test('a new-world-only import is pending on v1 and never sends an empty seed',async()=>{
 const cloud=await service({legacy:true}),f=phone(cloud.request,{own:true,id:'owner'});
 f.edit(s=>s.runs.ice=journey());
 await f.relay.connect(()=>true);
 assert.equal(f.relay.status().label,'待同步');
 assert.ok(cloud.sent.every(x=>x.op==='read'));
 cloud.setLegacy(false);
 await f.relay.sync();
 assert.equal(f.relay.status().label,'已同步');
 assert.deepEqual(f.save().relay.worlds.ice.point,points(f.save()).ice);
});

test('concurrent alternate endings and discoveries merge without restarting or changing the first prize',async()=>{
 const cloud=await service(),a=phone(cloud.request,{own:true,id:'owner'}),b=phone(cloud.request);
 a.edit(s=>{
   s.runs.sky=finished(0);s.prizes.sky={branch:0};s.memories.sky=memory({visits:1,endings:1});
 });
 await a.relay.connect(()=>true);
 await b.relay.connect(()=>true);
 const before=b.save();
 a.edit(s=>Object.assign(s.memories.sky,{endings:3,finds:1,room:4}));
 await a.relay.sync();
 b.home(false);
 b.edit(s=>Object.assign(s.memories.sky,{endings:5,finds:2,room:2}));
 await b.relay.sync();
 assert.equal(b.relay.status().label,'回地图更新');
 assert.equal(b.save().memories.sky.endings,5);
 assert.equal(b.save().memories.sky.room,2);
 assert.deepEqual(packageChanges(b.save()),{});
 assert.equal(cloud.sent.at(-1).changes.sky.point,undefined);
 b.home(true);
 await b.relay.sync();
 const result=b.save();
 assert.equal(b.relay.status().label,'已同步');
 assert.deepEqual(result.memories.sky,memory({endings:7,finds:3,room:4,visits:1}));
 assert.deepEqual(result.runs,before.runs);
 assert.deepEqual(result.prizes,before.prizes);
 assert.equal(result.relay.worlds.sky.rev,1);
 await a.relay.sync();
 assert.deepEqual(a.save().memories,result.memories);
});

test('a late acknowledgment cannot drop a newer memory or overwrite a live route',async()=>{
 const cloud=await service();
 let hold,entered;
 const sent=new Promise(resolve=>entered=resolve);
 const f=phone(async(id,body)=>{
   if(body.op==='sync'&&!hold){
     const wait=new Promise(resolve=>hold=resolve);
     entered();await wait;
   }
   return cloud.request(id,body);
 });
 await f.relay.connect(()=>true);
 f.edit(s=>{s.runs.city=journey();s.memories.city=memory({seen:1})});
 const sync=f.relay.sync();
 await sent;
 f.edit(s=>{s.runs.city.approach=1;s.memories.city.seen|=2});
 hold();await sync;
 assert.equal(f.relay.status().label,'待同步');
 const pending=packageChanges(f.save()).city;
 assert.equal(pending.memoryBase,1);assert.equal(pending.memory.seen,3);
 assert.equal(pending.base,1);assert.equal(pending.point.approach,1);
 await f.relay.sync();
 assert.equal(f.relay.status().label,'已同步');
 assert.deepEqual(packageChanges(f.save()),{});
});

test('revocation and missing routes fail locally, without a second request or a hidden downgrade',async()=>{
 for(const status of [401,403,404,503]){
   let count=0;
   const f=phone(async()=>{count++;throw Object.assign(Error('fixture'),{status})});
   const local=f.edit(s=>s.runs.castle=journey());
   await f.relay.connect(()=>true);
   assert.equal(count,1);
   assert.deepEqual(f.save(),local);
   assert.equal(f.relay.active(),false);
 }
 const cloud=await service();
 let revoked=false;
 const f=phone((id,body)=>{
   if(revoked)throw Object.assign(Error('fixture'),{status:401});
   return cloud.request(id,body);
 });
 f.edit(s=>s.runs.mars=journey());
 await f.relay.connect(()=>true);
 f.edit(s=>s.runs.valley=journey());
 revoked=true;
 await f.relay.sync();
 assert.equal(f.relay.active(),false);
 assert.deepEqual(Object.keys(f.save().runs),['mars']);
 assert.deepEqual(Object.keys(JSON.parse(f.local.getItem(familyKey(f.id))).runs),['valley']);
 assert.equal(f.local.getItem(activeKey),null);
});

test('resolving a legacy route conflict leaves unsupported worlds and memory pending until upgrade',async()=>{
 const cloud=await service({legacy:true}),a=phone(cloud.request,{id:'owner',own:true}),b=phone(cloud.request);
 await a.relay.connect(()=>true);
 await b.relay.connect(()=>true);
 a.edit(s=>s.runs.ship={...journey(),approach:0});
 await a.relay.sync();
 b.edit(s=>{
   s.runs.ship={...journey(),approach:1};
   s.runs.train=finished(1);s.prizes.train={branch:1};
   s.memories.ship=memory({finds:1});
   s.memories.train=memory({endings:8});
 });
 await b.relay.sync();
 assert.equal(b.relay.status().conflict,true);
 await b.relay.sync(true);
 assert.equal(b.relay.status().conflict,false);
 assert.equal(b.relay.status().label,'待同步');
 assert.equal(JSON.parse(b.local.getItem(b.relay.key()+'.before')).runs.ship.approach,1);
 const pending=b.save();
 assert.equal(pending.runs.ship.approach,0);
 assert.deepEqual(pending.runs.train,finished(1));
 assert.equal(pending.memories.ship.finds,1);
 assert.equal(pending.memories.train.endings,8);
 assert.doesNotMatch(JSON.stringify(cloud.sent),/train|memory|endings/);
 cloud.setLegacy(false);
 await b.relay.sync();
 await a.relay.sync();
 assert.deepEqual(a.save().memories,pending.memories);
 assert.deepEqual(a.save().prizes,pending.prizes);
});

test('rejected or malformed responses never replace an existing family save or acknowledge missing memory',async()=>{
 const cloud=await service();
 let fault='';
 const f=phone(async(id,body)=>{
   const result=await cloud.request(id,body);
   if(fault==='extra')result.worlds.city.memory.note='fixture';
   if(fault==='missing'){
     delete result.worlds.city.memory;
     delete result.worlds.city.memoryRev;
   }
   if(fault==='legacy')result.schema=1;
   return result;
 });
 await f.relay.connect(()=>true);
 f.edit(s=>{s.runs.city=journey();s.memories.city=memory({finds:1})});
 const before=f.local.getItem(f.relay.key());
 for(fault of ['extra','missing','legacy']){
   await f.relay.sync();
   assert.equal(f.relay.status().label,'待同步');
   assert.equal(f.local.getItem(f.relay.key()),before);
 }
 fault='';
 await f.relay.sync();
 assert.equal(f.relay.status().label,'已同步');
 assert.equal(f.save().relay.worlds.city.memoryRev,1);
});

test('the device transport only accepts the selected protocol and never persists or forwards credentials in JSON',async()=>{
 const {request}=await import('../app/device.mjs');
 const previous=Object.fromEntries(['fetch','location','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 const local=disk(),id='b'.repeat(20),secret='x'.repeat(43),calls=[];
 local.setItem('voxel_flashcard_arcade_v1',JSON.stringify({cloudLink:{device:id,secret}}));
 let responseSchema=2;
 try{
   Object.defineProperty(globalThis,'localStorage',{value:local,configurable:true});
   globalThis.location={origin:'https://marsind7.github.io'};
   globalThis.fetch=async(url,options)=>{
     calls.push({url,options});
     return {ok:true,json:async()=>({ok:true,enabled:false,schema:responseSchema})};
   };
   await request(id,{op:'read'});
   await assert.rejects(request(id,{op:'read',schema:1}),/Unexpected version/);
   responseSchema=1;
   await request(id,{op:'read',schema:1});
   assert.deepEqual(calls.map(c=>JSON.parse(c.options.body).schema),[2,1,1]);
   for(const {url,options} of calls){
     assert.equal(url,'https://garykoo-sync.cloud.run/api/island/expedition');
     assert.equal(options.method,'POST');
     assert.equal(options.credentials,'omit');
     assert.equal(options.cache,'no-store');
     assert.equal(options.redirect,'error');
     assert.equal(options.referrerPolicy,'no-referrer');
     assert.equal(options.headers.Authorization,'Island '+secret);
     assert.deepEqual(Object.keys(JSON.parse(options.body)).sort(),['op','schema']);
   }
   globalThis.location.origin='https://example.invalid';
   await assert.rejects(request(id,{op:'read'}),{status:401});
   assert.equal(calls.length,3);
 }finally{
   for(const [key,descriptor] of Object.entries(previous)){
     if(descriptor)Object.defineProperty(globalThis,key,descriptor);
     else delete globalThis[key];
   }
 }
});
