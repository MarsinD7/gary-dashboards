import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {worlds} from '../app/worlds.mjs';
import {activity,journey,create,check,advance,room,blank,write,read,storageKey,validState,cargo,intro,place} from '../app/engine.mjs';
import {activeKey,familyKey,familyRelay,points,packageChanges} from '../app/relay.mjs';
import {spoken} from '../app/cues.mjs';
const source=f=>readFileSync('site/play/explore/'+f,'utf8');
if(typeof Learning==='undefined')runInThisContext(source('learning.js'));
const bank=runInThisContext('(()=>{'+source('bank.js')+'return bank})()');
const disk=()=>{const m=new Map();return {getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}};
for(const w of worlds)test(w.id+' · routes, cues, interaction variants and exactly six activities per subject',()=>{
 const stories=[];
 const save=blank(),events=[];
 for(const branch of [0,1]){
  const totals={zh:0,en:0,math:0};
  const r=save.runs[w.id]=journey(branch),story=[];
  r.branch=branch;
  const prefs=branch?{difficulty:'hard',mathDifficulty:'hard'}:save.prefs;
  for(let i=0;i<18;i++){
   assert.equal(r.n,i);
   const q=r.q=create(w,r,bank,prefs,events,'sample');
   assert.deepEqual(create(w,r,bank,prefs,events,'sample'),q);
   assert.ok(Learning.valid(q));
   const [name,x,y]=room(w,r);assert.ok(x>=9&&x<=91&&y>=10&&y<=88);
   story.push(name);
   totals[q.lang]++;
   r.stage='task';advance(save,w);assert.equal(r.n,i);
   if(q.action==='pack')q.progress=q.answer;
   if(q.action==='count')q.selected=q.d.fruits.flatMap((f,j)=>f==='apple'?[j]:[]);
   if(q.kind==='order')assert.equal(check(q,Learning.hintIndex(q)),'partial');
   assert.equal(check(q,Learning.hintIndex(q)),true);
   events.push(Learning.record(q,'explore','2025-06-01',q.hard,'done'));
   r.stage='won';advance(save,w);advance(save,w);assert.equal(r.n,i+1);
  }
  stories.push(story);
  assert.deepEqual(totals,{zh:6,en:6,math:6});assert.equal(r.stage,'end');
  assert.equal(save.prizes[w.id].branch,0);
 }
 assert.notDeepEqual(stories[0],stories[1]);assert.notEqual(...w.results);
 assert.equal(Object.keys(save.prizes).length,1);
 for(const text of spoken([w]))assert.ok(bank.audio[text]);
 assert.ok(events.some(q=>q.form==='order'));
});
test('packing always leaves room, accepts only the requested quantity and limits finite supplies',()=>{
 const ids=new Set();
 for(const w of worlds)for(let n=0;n<18;n++){
   const r={...journey(),n,branch:0};
   if(activity(w,r)[0]!=='pack')continue;
   for(const hard of [false,true]){
     const q=create(w,r,bank,{mathDifficulty:hard?'hard':'normal'});
     ids.add(q.question_id);
     const slots=hard?7:6,limit=q.topic==='sub'?q.d.a:slots;
     assert.ok(q.total<limit&&limit<=slots);
     for(const hinted of [false,true])for(let count=q.given;count<=slots;count++){
       q.hinted=hinted;q.progress=count-q.given;
       assert.deepEqual(cargo(q),{count,slots,canAdd:count<limit});
       assert.equal(check(q,NaN),count===q.total);
     }
   }
 }
 assert.equal(ids.size,25);
});
test('replay varies both quantities and the answer, never the active challenge or the knowledge point',async()=>{
 const {cinemaPrompt}=await import('../app/cinema.mjs');
 let tested=0;
 for(const w of worlds){
  const offline=new Set(spoken([w]));
  for(let n=0;n<18;n++){
   const base={...journey(),n,branch:0,stage:'task'};
   if(activity(w,base)[0]!=='pack')continue;
   tested++;
   const otherN=Array.from({length:18},(_,i)=>i).find(i=>i%3===n%3&&place({branch:1,n:i})===place(base));
   const ids=new Set(),pairs=new Set();
   let last;
   for(let round=0;round<40;round++){
    const r={...base,round};
    const q=r.q=create(w,r,bank,blank().prefs,[],'day-a');
    const again=create(w,{...base,n:otherN,round,branch:1},bank,{mathDifficulty:'hard'},[],'day-b');
    assert.equal(q.question_id,again.question_id);
    assert.deepEqual(q.d,again.d);
    assert.ok(q.total<cargo(q).slots&&q.answer>=1);
    assert.equal(q.total,q.given+q.answer);
    const numbers=[q.d.a,q.d.b].join('/');
    if(last){
     assert.equal(q.knowledge_id,last.knowledge_id);
     assert.notEqual(q.answer,last.answer);
     assert.notEqual(q.d.a,last.d.a);
     assert.notEqual(q.d.b,last.d.b);
     assert.notEqual(q.total,last.total);
    }
    if(round%10===0){ids.clear();pairs.clear()}
    assert.ok(!ids.has(q.question_id)&&!pairs.has(numbers));
    ids.add(q.question_id);pairs.add(numbers);
    const prompt=cinemaPrompt(w,r).filter(Boolean);
    assert.ok(prompt.join('').includes(intro(w,r)));
    for(const key of prompt)assert.ok(offline.has(key)&&bank.audio[key]?.length===5,key);
    assert.equal(intro(w,r),q.speakText.replace(/^装满/,''));
    // Some cues also contain 一共, so check the quantities with their measure words.
    const quantities=[...intro(w,r).matchAll(/([一两三四五六])(?=[瓶滴只颗辆个块张根面])/g)].map(m=>'零一两三四五六'.indexOf(m[1]));
    assert.deepEqual(quantities,q.given?[q.total,q.given]:[q.d.a,q.d.b],intro(w,r));
    for(let i=0;i<=cargo(q).slots-q.given;i++){
     q.progress=i;
     assert.equal(check(q,NaN),i===q.answer);
    }
    last=q;
   }
  }
 }
 assert.equal(tested,25);
});
test('the original oxygen checkpoint still opens, including a rack above the new capacity',async()=>{
 const {cinemaPrompt}=await import('../app/cinema.mjs');
 const w=worlds[0],save=blank(),d=disk();
 const r=save.runs.station={...journey(),approach:1,n:2,stage:'task'};
 const q=r.q=create(w,r,bank,save.prefs);
 assert.equal(q.question_id,'math_add.add.1rjz0mh-1qjl5jz');
 r.round=3; // Before rotation, every round used this same question.
 q.progress=8;
 write(d,save,worlds);
 const restored=read(d,worlds).runs.station;
 assert.deepEqual(cargo(restored.q),{count:10,slots:10,canAdd:false});
 assert.deepEqual(cinemaPrompt(w,restored).filter(Boolean),['四瓶氧气，已经有两瓶。','还差多少？把它们送过去。']);
 restored.q.progress=2;
 assert.deepEqual(cargo(restored.q),{count:4,slots:6,canAdd:true});
 assert.ok(check(restored.q,NaN));
});
test('reject unknown media, incorrect word links and inaccessible scenes',()=>{
 const w=structuredClone(worlds[0]),r=journey();
 w.chapters[0][4][0][2]='';
 assert.throws(()=>create(w,r,bank,blank().prefs));
 const s=blank();s.runs.invalid=journey();
 assert.equal(validState(s,worlds),false);
 const empty={...bank,audio:{}};
 assert.throws(()=>create(worlds[0],r,empty,blank().prefs));
});
test('resume from previous known state if damaged, never write through a stale tab',()=>{
 const d=disk(),a=read(d,worlds),b=read(d,worlds);
 a.runs.station=journey();
 write(d,a,worlds);assert.throws(()=>write(d,b,worlds));
 a.runs.station.stage='task';write(d,a,worlds);
 d.setItem(storageKey,'damaged');
 assert.equal(read(d,worlds).runs.station.stage,'look');
 assert.equal(d.getItem('voxel_flashcard_arcade_v1'),undefined);
});
test('deduplicate a simulated authorized multi-device delivery and an interrupted retry',()=>{
 const q=create(worlds[0],journey(),bank,blank().prefs);
 const old=Learning.record(q,'explore','2025-05-01',false,'miss','示例',10);
 const done=Learning.record(q,'explore','2025-05-01',false,'done','',11);
 const delayed={...old,time:12};
 const record=[old,done,delayed,done].reduce(Learning.merge,[]);
 assert.equal(record.length,1);assert.equal(record[0].done,true);
 assert.equal(record[0].first,'wrong');assert.equal(record[0].errors,1);
});

for(const w of worlds)test(w.id+' · all four tool and companion combinations have linked media and resume within bounds',async()=>{
 const {shot}=await import('../app/film.mjs');
 const {cinemaPrompt}=await import('../app/cinema.mjs');
 const {facts}=await import('../app/cues.mjs');
 const {realmSet,realmCaption}=await import('../app/realms.mjs');
 if(w.id!=='station')for(const cue of facts(w))assert.ok(bank.audio[cue]);
 assert.ok(w.prize?.length);
 for(const approach of [0,1])for(const branch of [0,1]){
  const save=blank(),r=save.runs[w.id]=journey(approach);
  const verify=()=>{
   for(const text of cinemaPrompt(w,r).filter(Boolean)){
     assert.ok(bank.audio[text],text);
     // Two legacy cues are ambiguous by ear. Don't reactivate them without reviewing both speeds.
     assert.ok(!['你找到小黄鸭了！','听，门里面有声音。'].includes(text),text);
   }
   if(!bank.worlds||w.id==='station')return;
   const stage=shot(r);
   const html=realmSet({w,r,button:(key,label,inside)=>inside,img:key=>{assert.ok(bank.images[key],key);return ''},icon:()=>''},0);
   assert.ok(!/undefined|null/.test(html));
   if(stage!=='end')assert.ok(realmCaption(w,r));
   for(const [,file] of html.matchAll(/media\/([\w-]+\.webp)/g))assert.ok(readFileSync('site/play/explore/media/'+file).length>0);
  };
  assert.equal(shot(r),'opening');verify();
  r.approach=approach;
  for(let i=0;i<18;i++){
   if(i===6){verify();r.branch=branch;r.stage='look'}
   if(i%3===0){
    assert.equal(shot(r),i===15?'rescue':i===0||i===(approach?9:12)?'steer':'find');
    verify();
   }
   if(i===0){
    r.flight={n:0,step:2};assert.ok(validState(save,worlds));
    r.flight.step=4;assert.ok(!validState(save,worlds));delete r.flight;
   }
   r.stage='task';r.q=create(w,r,bank,save.prefs,[],'2030-01-01');
   assert.equal(r.q.knowledge_id,Learning.describe(r.q).knowledge_id);
   verify();assert.ok(validState(save,worlds));
   Learning.record(r.q,'explore','2030-01-01',false,'done');
   r.stage='won';verify();advance(save,w);
  }
  assert.ok(validState(save,worlds));verify();assert.equal(save.prizes[w.id].branch,branch);
 }
});

test('the old in-flight controller resumes one to three completed moves without granting a prize',async()=>{
 const {shot,resumePath}=await import('../app/film.mjs');
 for(const w of worlds.slice(1))for(const n of [0,3,6,9,12,15])for(const count of [1,2,3]){
  const save=blank(),r=save.runs[w.id]={...journey(),branch:n>=6?1:null,n,motion:{at:n,count}};
  resumePath(w,r);resumePath(w,r);
  assert.deepEqual(r.flight,{n,step:count});assert.equal(shot(r),'steer');
  assert.equal(r.branch,n>=6?1:null);assert.ok(validState(save,worlds));
  assert.equal(r.q,null);assert.deepEqual(save.prizes,{});
 }
});

test('published story has a separate scope, no sandbox adapter and byte-exact offline entries',async()=>{
 const {createHash}=await import('node:crypto');
 const {readdirSync}=await import('node:fs');
 const root='site/play/explore/';
 const worker=source('sw.js');
 const {files,digests}=JSON.parse(worker.slice('const build='.length,worker.indexOf(';\n')));
 assert.equal(JSON.parse(source('manifest.webmanifest')).scope,'./');
 assert.ok(source('index.html').includes('<head><meta name="robots" content="noindex">'));
 assert.ok(!source('index.html').includes('demo.js'));
 const actual=readdirSync(root,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()&&f.name!=='sw.js')
  .map(f=>f.parentPath.endsWith('media')?'media/'+f.name:f.name).sort();
 assert.deepEqual(files,actual);
 for(const [i,path] of files.entries()){
   assert.equal(createHash('sha256').update(readFileSync(root+path)).digest('hex'),digests[i],path);
   if(path.startsWith('media/'))continue;
   assert.doesNotMatch(source(path),/islandDemo|notion[.]com|notion-learned|speechSynthesis|\/api\/island\/(?:join|parent|play)/i);
   if(path!=='device.mjs')assert.doesNotMatch(source(path),/cloudLink|voxel_flashcard_arcade_|Authorization:/i);
   if(path==='device.mjs')assert.match(source(path),/credentials:'omit',redirect:'error'/);
 }
 const hub=readFileSync('site/play/index.html','utf8');
 assert.doesNotMatch(hub,/<script|\.mp3|\.mjs|localStorage/i);
 assert.match(hub,/href="explore\/"/);
 assert.match(hub,/href="\.\.\/flashcards\/"/);
});

function relayFixture({request,own=false}){
 const store=new Map(),id='fixture';
 const disk={getItem:k=>store.get(k),setItem:(k,x)=>store.set(k,x),removeItem:k=>store.delete(k)};
 let home=true,bound=true;
 const relay=familyRelay({disk,device:()=>bound?{id,own}:null,request,online:()=>true,
    atHome:()=>home,onReload(){},notify(){}});
 return {disk,relay,id,go:state=>{home=state},disconnect:()=>{bound=false},
   save:()=>read(disk,worlds,relay.key()),edit:change=>{
    const s=read(disk,worlds,relay.key());change(s);write(disk,s,worlds,relay.key());return s;
   }};
}
const snapshot=(worlds={},rev=1,epoch=1)=>({enabled:true,worlds,rev,epoch});
test('a new device reconstructs replay quantities but never receives taps, attempts or the answer',async()=>{
 const w=worlds[0],s=blank(),r=s.runs.station={...journey(3),n:2,stage:'task',approach:1};
 s.prizes.station={branch:0};
 const q=r.q=create(w,r,bank,s.prefs,[],'day-one');
 q.progress=1;
 Learning.record(q,'explore','2026-01-01',false,'hint');
 const point=packageChanges(s).station.point;
 assert.deepEqual(point,{round:3,n:2,stage:'task',branch:null,approach:1,step:0,prize:0});
 const f=relayFixture({request:async()=>snapshot({station:{point,rev:1}})});
 await f.relay.connect(()=>true);
 const next=f.save().runs.station;
 assert.equal(next.q,null);
 const fresh=next.q=create(w,next,bank,{mathDifficulty:'hard'},[],'another-day');
 assert.equal(fresh.question_id,q.question_id);
 assert.equal(intro(w,next),intro(w,r));
 assert.equal(fresh.answer,q.answer);
 assert.equal(fresh.progress,0);
 assert.equal(fresh.observation,undefined);
});
test('all 180 completed interactions hand off at the next scene without uploading answers or awarding again',()=>{
 for(const w of worlds)for(const branch of [0,1]){
  const save=blank(),r=save.runs[w.id]=journey();
  r.approach=branch;
  for(let i=0;i<18;i++){
   if(i===6)r.branch=branch;
   r.stage='won';r.q=create(w,r,bank,save.prefs);
   Learning.record(r.q,'explore','2026-01-01',false,'done');
   const pending=packageChanges(save)[w.id];
   assert.equal(pending.point.n,i+1);
   assert.deepEqual(Object.keys(pending.point).sort(),['approach','branch','n','prize','round','stage','step']);
   advance(save,w);
   assert.deepEqual(packageChanges(save)[w.id],pending);
   assert.equal(pending.point.prize,i===17?branch:null);
  }
 }
});
test('an interrupted request or canceled join never changes the original or silently opts a player in',async()=>{
 let reply;
 const f=relayFixture({own:true,request:()=>new Promise(resolve=>reply=resolve)});
 f.edit(s=>s.runs.mars=journey());
 const original=f.disk.getItem(storageKey);
 const join=f.relay.connect(()=>true);
 f.disconnect();f.relay.refreshIdentity();reply(snapshot());await join;
 assert.equal(f.relay.active(),false);assert.equal(f.disk.getItem(activeKey),undefined);
 assert.equal(f.disk.getItem(storageKey),original);
 const g=relayFixture({request:async()=>snapshot()});
 await g.relay.connect(()=>false);
 assert.equal(g.relay.active(),false);
 assert.equal(g.disk.getItem(familyKey(g.id)),undefined);
});
test('late acknowledgement does not overwrite live play or drop work after a restore',async()=>{
 let reply,server=snapshot();
 const f=relayFixture({request:async(_,body)=>body.op==='read'?server:new Promise(resolve=>reply=resolve)});
 await f.relay.connect(()=>true);
 f.go(false);
 const start=f.edit(s=>s.runs.ship=journey());
 const updating=f.relay.sync();
 f.edit(s=>s.runs.ship.approach=1);
 reply(snapshot({ship:{point:points(start).ship,rev:1}},2));await updating;
 assert.equal(f.save().runs.ship.approach,1);
 assert.equal(packageChanges(f.save()).ship.base,1);
 f.go(true);
 const sync=f.relay.sync();
 server=snapshot({},3,2);reply(server);await sync;
 assert.equal(f.relay.status().conflict,true);
 assert.equal(f.save().runs.ship.approach,1);
 await f.relay.sync(true);
 assert.deepEqual(f.save().runs,{});
 assert.equal(JSON.parse(f.disk.getItem(familyKey(f.id)+'.before')).runs.ship.approach,1);
 f.relay.local();
});
test('device test profile, untrusted origin and unbound browser have no authority',async()=>{
 const {device}=await import('../app/device.mjs');
 const oldLocation=globalThis.location,oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const fake=disk();
 try{
  Object.defineProperty(globalThis,'localStorage',{value:fake,configurable:true});
  globalThis.location={origin:'https://marsind7.github.io'};
  assert.equal(device(),null);
  const row={device:'a'.repeat(20),secret:'x'.repeat(43),own:true};
  fake.setItem('voxel_flashcard_arcade_v1',JSON.stringify({cloudLink:row}));
  assert.deepEqual(device(),{id:row.device,own:true});
  globalThis.location.origin='https://localhost';
  assert.equal(device(),null);
  globalThis.location.origin='https://marsind7.github.io';
  fake.setItem('voxel_flashcard_arcade_profile_v1','test');
  assert.equal(device(),null);
 }finally{
  if(oldLocation)globalThis.location=oldLocation;else delete globalThis.location;
  if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else delete globalThis.localStorage;
 }
});
