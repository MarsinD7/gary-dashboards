import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {worlds} from '../app/worlds.mjs';
import {activity,journey,create,check,advance,room,blank,write,read,storageKey,validState} from '../app/engine.mjs';
import {spoken} from '../app/cues.mjs';
const source=f=>readFileSync('site/play/explore/'+f,'utf8');
runInThisContext(source('learning.js'));
const bank=runInThisContext(source('bank.js')+'bank');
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
   for(const text of cinemaPrompt(w,r).filter(Boolean))assert.ok(bank.audio[text],text);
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
   if(!path.startsWith('media/'))assert.doesNotMatch(source(path),/islandDemo|notion[.]com|notion-learned|cloudLink|voxel_flashcard_arcade_|\/api\/island|speechSynthesis/i);
 }
 const hub=readFileSync('site/play/index.html','utf8');
 assert.doesNotMatch(hub,/<script|\.mp3|\.mjs|localStorage/i);
 assert.match(hub,/href="explore\/"/);
 assert.match(hub,/href="\.\.\/flashcards\/"/);
});
