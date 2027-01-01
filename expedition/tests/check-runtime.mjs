// In-memory checks, no server, player data or generated assets required.
import assert from 'node:assert/strict';
import {say,stop} from '../app/sound.mjs';
let starts=[],errors=0,block=false;
const prefs={readingPace:'normal'},err=()=>errors++;
globalThis.window={AudioContext:class {
 state='running';resume(){return Promise.resolve()}
 async decodeAudioData(){if(block)return new Promise(()=>{});return {}}
 createBufferSource(){
  return {connect(){},disconnect(){},start(t,o,l){starts.push([o,l]);this.timer=setTimeout(()=>this.onended?.(),10)},stop(){clearTimeout(this.timer)}}
 }
}};
globalThis.bank={audio:{a:['a.mp3',.1,2,3,4],b:['b.mp3',.2,5,6,7],c:['c.mp3',.1,2,3,4],d:['d.mp3',.1,2,3,4]}};
let downloads=0;
globalThis.fetch=async url=>{downloads++;return new Response('OK',{status:url.includes('d.mp3')?404:200})};
assert.equal(await say(['a','b',null],prefs,err),true);
assert.deepEqual(starts,[[.1,2],[.2,5]]);
assert.equal(await say(['b'],{readingPace:'slow'},err),true);
assert.deepEqual(starts.at(-1),[6,7]);assert.equal(downloads,2);
const first=say(['a','b'],prefs,err),replacement=say(['b'],prefs,err);
assert.equal(await first,false);
assert.equal(await replacement,true);
assert.equal(await say(['a'],{muted:true},err),false);
assert.equal(await say([],prefs,err),false);
block=true;
const blocked=say(['c'],prefs,err);
setTimeout(stop,10);
assert.equal(await blocked,false);
block=false;
assert.equal(errors,0);
assert.equal(await say(['d'],prefs,err),false);
assert.equal(errors,1);
assert.equal(await say(['unknown'],prefs,err),false);
assert.equal(errors,2);
assert.equal(await say(['a'],prefs,err),true);
console.log('Playback: sequential, replay, slow, muted, interrupt while playing and decoding, missing + 404, recovery passed');

import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const entries=new Map(),scope='https://local.test/explore/',url=f=>new URL(f,scope).href;
const caches={
 async keys(){return [...entries.keys()]},async delete(key){entries.delete(key)},
 async open(key){
  if(!entries.has(key))entries.set(key,new Map());
  const m=entries.get(key);
  return {async match(u){return m.get(u)?.clone()},async put(u,res){m.set(u,res.clone())},
    async keys(){return Array.from(m.keys(),url=>({url}))}}
 }
};
let fetched=[];
const source=readFileSync(new URL('../app/sw.js',import.meta.url),'utf8');
const register=(version,expected,actual=expected,bundles,replay)=>{
 const handlers={},self={addEventListener(e,h){handlers[e]=h},registration:{scope},clients:{async claim(){}}};
 const build={version,files:Object.keys(expected),sizes:Object.values(expected).map(v=>v.length),bundles,replay,
   digests:Object.values(expected).map(v=>createHash('sha256').update(v).digest('hex'))};
 const fetch=async f=>{f=f.slice(scope.length);fetched.push(f);return new Response(actual[f])};
 runInNewContext(source,{build,crypto,caches,fetch,self,URL});
 const fire=(type,path)=>{
  let result;
  let response;
  handlers[type]({request:{method:'GET',url:url(path)},waitUntil:p=>result=p,respondWith:p=>result=p,
   data:{type:'offline',id:path},ports:[{postMessage(data){response=data}}]});
  return type==='message'&&result?result.then(()=>response):result;
 };
 return fire;
};
const unrelated=await caches.open('expedition-v1-aaaaaaaaaaaaaa');
await unrelated.put('https://local.test/other/index.html',new Response('legacy'));
const old=register('1',{'index.html':'old','media/n.mp3':'voice','media/art.png':'image'});
await old('install');await old('activate');assert.equal(fetched.length,3);
fetched=[];
const broken=register('2',{'index.html':'new','media/n.mp3':'voice','media/art.png':'image'},{'index.html':'wrong'});
await assert.rejects(broken('install'));
assert.deepEqual(fetched,['index.html']);
assert.equal(await (await old('fetch','')).text(),'old');
assert.equal((await caches.keys()).length,2);
fetched=[];
const next=register('3',{'index.html':'new','media/n.mp3':'voice','media/art.png':'image'});
await next('install');
assert.deepEqual(fetched,['index.html']);
assert.equal(await (await old('fetch','')).text(),'old');
await next('activate');
assert.equal((await caches.keys()).length,2);
assert((await caches.keys()).includes('expedition-v1-aaaaaaaaaaaaaa'));
assert.equal(await (await next('fetch','')).text(),'new');
assert.equal(await (await next('fetch','media/n.mp3')).text(),'voice');
assert.equal(await next('fetch','elsewhere'),undefined);
assert.equal(fetched.length,1);
console.log('Worker: install, scope, SHA validation, reject stale response, rollback, recache only changed, old chapter stable, offline passed');

// Simulate the production five-world worker's unscoped cache name.
const current=(await caches.keys()).find(k=>k.endsWith('-3'));
entries.set('expedition-v1-00000000000003',entries.get(current));
entries.delete(current);
const data={'index.html':'newer','media/n.mp3':'voice','media/art.png':'image','media/dino.webp':'green'};
const packs={core:[0],station:[1,2],dino:[1,3]};
const actual={...data,'media/dino.webp':'stale'};
fetched=[];
const split=register('4',data,actual,packs);
await split('install');
await split('activate');
assert.deepEqual(fetched,['index.html']);
assert.deepEqual({...(await split('message','status')).sizes},{core:0,station:0,dino:5,all:5});
assert.equal(await split('message','unknown'),undefined);
assert.equal((await split('message','dino')).error,true);
assert.equal((await split('message','status')).sizes.dino,5);
actual['media/dino.webp']='green';
assert.equal((await split('message','dino')).sizes.all,0);
assert.deepEqual(fetched,['index.html','media/dino.webp','media/dino.webp']);
assert((await caches.keys()).includes('expedition-v1-aaaaaaaaaaaaaa'));
console.log('Worker: upgrade v1 in scope, reuse, selective world, reject corrupted map, recover passed');

// Don't drop a saved world when replay recordings arrive, or download another
// world's recordings just because its cover and shared files were present.
const expand={...data,'media/a.mp3':'new voice','media/b.mp3':'another voice','media/lake.webp':'lake'};
const larger={core:[0],station:[1,2,4],dino:[1,3,4],lake:[1,6,5]};
fetched=[];
const corrupt=register('5',expand,{...expand,'media/a.mp3':'incomplete'},larger,[4,5]);
await assert.rejects(corrupt('install'));
assert.deepEqual(fetched,['media/a.mp3']);
assert.equal((await split('message','status')).sizes.all,0);
fetched=[];
const upgraded=register('6',expand,expand,larger,[4,5]);
await upgraded('install');await upgraded('activate');
assert.deepEqual(fetched,['media/a.mp3']);
const updated=(await upgraded('message','status')).sizes;
assert.equal(updated.station,0);assert.equal(updated.dino,0);assert.ok(updated.lake>0);
console.log('Worker: keep saved maps available and fetch only their missing replay clips');
