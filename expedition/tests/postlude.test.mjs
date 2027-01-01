import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,blank,validState,validMemory} from '../app/engine.mjs';
import {worlds} from '../app/worlds.mjs';
import {markPath,result,capture,memory,unlocked} from '../app/postlude.mjs';
import {encounter} from '../app/roam.mjs';
import {places} from '../app/roam-scenes.mjs';
import {prop,companion} from '../app/roam-art.mjs';

for(const w of worlds)test(w.id+' · three decisions, four replayable outcomes, return guest, no second score',()=>{
 const s=blank(),id=w.id;
 assert.equal(memory(s,id),null);
 s.runs[id]={...journey(),branch:1,approach:0,n:18,stage:'end'};
 s.prizes[id]={branch:1};
 const before=JSON.stringify([s.prizes,s.runs,s.prefs]);
 markPath(s,w);const m=s.memories[id];assert.equal(m.seen,2);
 const possibilities=new Set(),seenGuests=new Set();
 assert.equal(encounter(id,1),null);
 for(let visits=2;visits<=50;visits++){
  const visitor=encounter(id,visits);
  assert.deepEqual(visitor,encounter(id,visits));assert.notEqual(visitor.id,id);
  assert.ok(worlds.some(x=>x.id===visitor.id));assert.ok(visitor.room>=0&&visitor.room<6);
  seenGuests.add(visitor.id);assert.ok(companion(visitor.id).includes('<svg'));
 }
 assert.ok(seenGuests.size>=3);
 assert.ok(prop(places[id].finds[places[id].home][1]).includes('<svg'));
 for(const tasks of [0,1])for(const a of [0,1])for(const b of [0,1])for(const gift of [0,1]){
  m.tasks=tasks;
  const k=capture(m,a,b,gift);
  assert.equal(k,result(a,b,gift,!!m.tasks));assert.ok(tasks||k!==3);
  const copy=structuredClone(m);assert.equal(capture(m,a,b,gift),k);
  assert.deepEqual(m,copy);possibilities.add(k);
 }
 assert.deepEqual([...possibilities].sort(),[0,1,2,3]);
 assert.equal(m.seen,4095);assert.equal(m.endings,15);
 assert.ok(validMemory(m));assert.ok(validState(s,worlds));
 assert.equal(before,JSON.stringify([s.prizes,s.runs,s.prefs]));
});
test('the star letter requires all real destinations, independent of repeated chapters',()=>{
 const s=blank();
 for(const w of worlds){
  assert.equal(unlocked(worlds,s),false);
  s.prizes[w.id]={branch:0};
 }
 assert.equal(unlocked(worlds,s),true);
 assert.throws(()=>result(-1,1,0,false));
});
