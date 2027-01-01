// Exercise the scenes directly against the source curriculum. Build validation
// separately verifies the packaged audio clips, backgrounds and checksums.
import test from 'node:test';
import assert from 'node:assert/strict';
import {runInThisContext} from 'node:vm';
import {loadGame,read} from '../../flashcards/tools/lessons/scan.mjs';
import {worlds} from '../app/worlds.mjs';
import {frontierWorlds} from '../app/frontiers.mjs';
import {frontierArt,frontierRoute,frontierWindows,frontierSeals} from '../app/frontiers-art.mjs';
import {film,shot} from '../app/film.mjs';
import {realmCaption,realmPrompt,realmSet} from '../app/realms.mjs';
import {lines,spoken} from '../app/cues.mjs';
import {journey,create,blank,advance,check,activity,place} from '../app/engine.mjs';

if(typeof Learning==='undefined')runInThisContext(read('assets/learning.js'));
const g=loadGame();
const bank={
 audio:g.cues,
 zh:g.zh.chars.map(c=>({name:c.char,id:c.id,words:c.words.map(w=>w.text)})),
 en:g.en.words.map(w=>({name:w.word,id:w.id})),
 math:runInThisContext('('+read('assets/math.js').split('const MATH_NAMES=')[1].split(';')[0]+')')
};
const img=key=>{
 assert.ok(g.art.includes(key),'Missing art for '+key);
 return '<span data-img="'+key+'"></span>';
};
const button=(id,label,content)=>'<button data-act="'+id+'" aria-label="'+label+'">'+content+'</button>';
const render=(w,r,step=0)=>{
 const html=realmSet({w,r,img,button,icon:()=>''},step);
 assert.doesNotMatch(html,/undefined|null|@(?:sky|red|night|jade)|<script/);
 const ids=[...html.matchAll(/ id="([^"]+)"/g)].map(t=>t[1]);
 assert.equal(ids.length,new Set(ids).size,'Duplicate gradients');
 for(const [,ref] of html.matchAll(/url\(#([^)]*)\)/g))assert.ok(ids.includes(ref),'Unknown gradient '+ref);
 for(const t of realmPrompt(w,r).filter(Boolean))assert.ok(spoken([w]).includes(t)||g.cues[t],t);
 if(r.stage!=='end')assert.ok(realmCaption(w,r));
 return html;
};

test('six appended stories cover 108 distinct mapped lessons in six rooms each',()=>{
 assert.deepEqual(worlds.map(w=>w.id),['station','castle','mars','ship','ocean','dino','city','train','sky','ice','valley']);
 assert.deepEqual(worlds.slice(5),frontierWorlds);
 const lessons=new Set();
 for(const w of frontierWorlds){
  assert.equal(w.chapters.length,6);
  for(const key of [w.icon,w.token,...w.clues])img(key);
  assert.match(frontierArt(w.id),/<svg/);
  assert.ok(frontierWindows[w.id]&&frontierSeals[w.id]);
  assert.notDeepEqual(frontierRoute(w.id,{approach:0}),frontierRoute(w.id,{approach:1}));
  for(let k=0;k<6;k++){
   const subjects=[];
   assert.equal(w.chapters[k][4].length,3);
   for(let i=0;i<3;i++){
    const r={...journey(),n:3*k+i,branch:0};
    const q=create(w,r,bank,blank().prefs,[],'2026-01-01');
    assert.ok(Learning.valid(q));
    subjects.push(q.lang);
    lessons.add(q.question_id);
    if(q.lang==='en')img(q.speakText);
    if(q.lang==='zh'){
     assert.equal(g.cues[q.fullWord].length,5);
     assert.equal(g.cues[q.title].length,5);
    }
    if(q.action==='shape')assert.ok([3,4].includes(q.d.n));
    if(q.action==='pack')img(w.objects[q.object]);
    if(q.action==='code')assert.ok(q.d.total<=8);
   }
   assert.deepEqual(subjects.sort(),['en','math','zh']);
  }
 }
 assert.equal(lessons.size,108);
});

for(const w of frontierWorlds)test(w.title+' · both tools, two orders, help, all tasks and route endings',()=>{
 const m=film[w.id],seen=[];
 for(const approach of [0,1])for(const branch of [0,1]){
  const s=blank(),r=s.runs[w.id]=journey(approach),order=[];
  const opening=render(w,r);
  for(const i of [0,1])assert.ok(opening.includes('approach-'+i));
  r.approach=approach;
  while(r.n<18){
   if(r.stage==='choice'){
    assert.equal(r.n,6);
    const html=render(w,r);
    for(const i of [0,1])assert.ok(html.includes('route-'+i));
    r.branch=branch;
    r.stage='look';
   }
   if(r.stage==='look'){
    order.push(place(r));
    if(shot(r)==='steer'){
     for(let step=0;step<=3;step++){
      r.flight={n:r.n,step};
      const html=render(w,r,step);
      assert.ok(html.includes('data-step="'+step+'"'));
      assert.equal([...html.matchAll(/data-act="target-[012]"/g)].length,3);
      assert.ok(html.includes('data-act="steer"'));
      assert.deepEqual(s.prizes,{});
     }
     delete r.flight;
    }else if(shot(r)==='rescue'){
     assert.match(render(w,r),/data-act="use"/);
     assert.equal(realmPrompt(w,r)[0],m.use[r.branch][2]);
    }else assert.match(render(w,r),/data-act="discover"/);
   }
   r.stage='task';
   const difficulty=branch?'hard':'normal';
   const q=r.q=create(w,r,bank,{difficulty,mathDifficulty:difficulty},seen,'2026-01-01');
   const html=render(w,r);
   if(q.lang==='en')assert.doesNotMatch(html,/data-act="companion"|data-img=/);
   if(q.action!==activity(w,r)[0])assert.ok(realmPrompt(w,r).includes(lines[q.action]));
   if(q.action==='pack')q.progress=q.answer;
   if(q.action==='count')q.selected=q.d.fruits.flatMap((name,i)=>name==='apple'?[i]:[]);
   if(q.kind==='order')assert.equal(check(q,Learning.hintIndex(q)),'partial');
   assert.equal(check(q,Learning.hintIndex(q)),true);
   seen.push(Learning.record(q,'explore','2026-01-01',q.hard,'done'));
   r.stage='won';assert.match(render(w,r),/data-act="next"/);
   advance(s,w);
  }
  assert.deepEqual(order,branch?[0,1,3,2,4,5]:[0,1,2,3,4,5]);
  assert.equal(r.stage,'end');
  assert.ok(render(w,r).includes(w.results[branch]));
  assert.equal(s.prizes[w.id].branch,branch);
 }
});
