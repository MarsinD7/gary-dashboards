// Run with node --test expedition/tests/roam.test.mjs. No server or game build needed.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {encounter,equipment,roamView} from '../app/roam.mjs';
import {available,bitFor,gear,guidance,places,roamCues,toolIDs} from '../app/roam-scenes.mjs';
import {companion,prop} from '../app/roam-art.mjs';
import {validMemory} from '../app/engine.mjs';

const expected=['station','castle','mars','ship','ocean','dino','city','train','sky','ice','valley'];
const titles=['玻璃方块靴','七彩矿石手套','宝石探测器','机器人伙伴','海豚哨子','恐龙孵化蛋','万能机械臂','时空车票','风之披风','冰晶发射器','星辰守护徽章'];
const start=()=>({endings:5,seen:125,visits:0,room:0,finds:0,tasks:0,pairs:0,tools:0});
const owned=ids=>Object.fromEntries(ids.map(id=>[id,{branch:0}]));
const oldCues=JSON.parse(readFileSync(new URL('../narration.json',import.meta.url)));
const known=new Set([...Object.keys(oldCues),...roamCues()]);

// Exercise the actual view's click, drag, render, save and cleanup paths with
// inert markup sinks. Device geometry and focus are covered separately in Chromium.
function mount(id,{memory=start(),inventory=expected,mute=false,write=()=>true}={}){
 const events=new Map(),nodes=new Map(),spoke=[],writes=[],locations=[];
 let stops=0;
 const snapshot={prizes:owned(inventory),runs:{[id]:{round:1,n:1,stage:'task'}},memories:{[id]:memory}};
 const $=key=>{
  if(!nodes.has(key))nodes.set(key,{innerHTML:'',style:{},contains:()=>true,
    close(){this.open=false},showModal(){this.open=true},
    getBoundingClientRect:()=>({x:50,y:50,left:50,top:50,width:60,height:60}),
    firstElementChild:{style:{},remove(){}}
  });
  return nodes.get(key);
 };
 const root={
  dataset:{},querySelector:$,contains:node=>node.isConnected,
  addEventListener:(name,fn)=>events.set(name,fn),
  removeEventListener:(name,fn)=>{assert.equal(events.get(name),fn);events.delete(name)},
  ownerDocument:{elementFromPoint:()=>null}
 };
 const w={id,title:'本地冒险',chapters:Array.from({length:6},(_,i)=>['地点'+i])};
 const main={firstElementChild:root};
 const view=roamView(main,{w,save:snapshot,icon:k=>'<i>'+k+'</i>',worldArt:(w,n)=>w.id+'-'+n+'.webp',
  muted:()=>mute,voice:lines=>{
   assert.ok(lines.every(x=>known.has(x)),JSON.stringify(lines));
   spoke.push(lines);
  },stop:()=>stops++,
  persist:()=>{
   assert.ok(validMemory(memory));
   writes.push({...memory});
   return write();
  },leave:()=>locations.push('map'),tree:()=>locations.push('tree')});
 const html=()=>[...nodes.values()].map(x=>x.innerHTML).join('');
 const ui=()=>['.roam-field','.roam-nav','.roam-dock'].map(k=>$(k).innerHTML).join('');
 const target=action=>({isConnected:true,dataset:{roam:action},closest(){return this}});
 const dispatch=(action,verify=true)=>{
  if(verify)assert.ok(($('.roam-bag').open?$('.roam-bag').innerHTML:ui()).includes('data-roam="'+action+'"'),id+' '+root.dataset.stage+' missing '+action);
  events.get('click')?.({target:target(action)});
 };
 const dragTo=action=>{
  const gesture={target:target('use'),button:0,isPrimary:true,pointerId:7,clientX:80,clientY:440};
  events.get('pointerdown')(gesture);
  gesture.clientY=210;
  events.get('pointermove')(gesture);
  root.ownerDocument.elementFromPoint=()=>target(action);
  events.get('pointerup')({...gesture,preventDefault(){}});
 };
 return {root,events,locations,snapshot,memory,writes,spoke,stops:()=>stops,html,ui,stage:()=>root.dataset.stage,press:dispatch,dragTo,dispose:view.dispose};
}

test('every tool has a stable bit, a standalone drawing, a native use and a use abroad',()=>{
 assert.deepEqual(toolIDs,expected);
 assert.deepEqual(Object.keys(places),expected);
 assert.deepEqual(expected.map(id=>equipment(id).title),titles);
 const gradients=new Set();
 function checkArt(svg){
  assert.match(svg,/^<svg .*viewBox="0 0 120 120".*<\/svg>$/);
  assert.doesNotMatch(svg,/NaN|undefined|<image|<script|href=|@\w/);
  const ids=[...svg.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  for(const id of ids){assert.ok(!gradients.has(id),id);gradients.add(id)}
  for(const [,id] of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.includes(id),id);
 }
 for(const [n,id] of expected.entries()){
  assert.equal(bitFor(id),1<<n);
  const def=places[id],home=available(id,owned([id]));
  const portable=roamCues([{id}]);
  assert.ok(portable.includes(def.request)&&portable.includes(def.recall));
  assert.ok(expected.every(k=>portable.includes(gear[k][1])&&portable.includes(places[k].request)===(k===id)));
  assert.equal(def.finds.length,6);
  assert.deepEqual(home.map(w=>w.source),['local','help',id]);
  assert.equal(new Set(def.ways.map(p=>p.source)).size,5);
  assert.ok(expected.some(k=>k!==id&&places[k].ways.some(p=>p.source===id)));
  checkArt(equipment(id).art);
  checkArt(companion(id));
  for(const [before,after,text] of def.finds){
   assert.notEqual(before,after);assert.ok(text);
   checkArt(prop(before));checkArt(prop(after));
  }
  for(const way of def.ways){checkArt(prop(way.object));checkArt(prop(way.art))}
 }
 assert.equal(bitFor('local'),2048);assert.equal(bitFor('help'),4096);
 assert.equal(new Set(roamCues()).size,roamCues().length);
});

test('return guests come from another world and stay in the same room for that visit',()=>{
 for(const id of expected){
  assert.equal(encounter(id,1),null);
  const rooms=new Set();
  for(let visits=2;visits<=96;visits++){
   const guest=encounter(id,visits);
   assert.notEqual(guest.id,id);
   assert.ok(expected.includes(guest.id));
   assert.deepEqual(encounter(id,visits),guest);
   rooms.add(guest.room);
  }
  assert.deepEqual(rooms,new Set([0,1,2,3,4,5]));
 }
});

for(const id of expected){
 test(id+' · six rooms, revisits, and child/parent in either order',()=>{
  const h=mount(id,{inventory:[id]}),{memory:m,press}=h;
  assert.equal(m.visits,1);assert.equal(h.stage(),'look');
  assert.doesNotMatch(h.html(),/data-act=|undefined|NaN/);
  for(let i=0;i<6;i++){
   assert.equal(m.room,i);assert.ok(h.html().includes(id+'-'+i+'.webp'));
   press('find');
   assert.ok(h.ui().includes(places[id].finds[i][2]));
   const count=h.writes.length;
   press('find');assert.equal(h.writes.length,count);
   press('team');
   const side=i%2;
   press('hand-'+side);press('hand-'+side);
   assert.equal(m.pairs&(1<<i),0);
   press('hand-'+(1-side));
   assert.ok(m.pairs&(1<<i));
   press('team');press('next');
  }
  assert.deepEqual([m.room,m.finds,m.pairs,m.tasks,m.tools],[0,63,63,0,0]);
  press('prev');assert.equal(m.room,5);
  h.dispose();assert.equal(h.events.size,0);
  const back=mount(id,{memory:m});
  assert.equal(m.visits,2);assert.equal(m.room,5);
  assert.ok(back.ui().includes(places[id].finds[5][2]));
  back.press('tree');assert.deepEqual(back.locations,['tree']);assert.equal(back.events.size,0);
 });
 test(id+' · two local solutions and three gear routes, free replay and world memory',()=>{
  const h=mount(id),{memory:m,press}=h;
  const progress=structuredClone(h.snapshot.runs),inventory=structuredClone(h.snapshot.prizes);
  let methods=0,tools=0;
  press('friend');assert.equal(m.room,places[id].home);
  assert.ok(h.spoke.at(-1).includes(places[id].request));
  for(const [i,p] of places[id].ways.entries()){
   assert.equal(h.stage(),'choose');
   press('way-'+p.source);
   assert.equal(h.stage(),'play');
   press('point-0');press('point-0',false);press('point-1');
   assert.equal(m.tasks,methods);assert.equal(h.stage(),'play');
   press('point-2');
   methods|=bitFor(p.source);if(gear[p.source])tools|=bitFor(p.source);
   assert.equal(m.tasks,methods);
   assert.equal(h.stage(),'done');assert.equal(m.tools,tools);
   assert.ok(h.ui().includes(places[id].result));
   if(i<4)press('change');
  }
  press('walk');press('leave');
  assert.deepEqual(h.locations,['map']);assert.equal(h.events.size,0);
  assert.deepEqual(h.snapshot.runs,progress);assert.deepEqual(h.snapshot.prizes,inventory);
  assert.equal(m.seen,125);assert.equal(m.endings,5);
  const revisit=mount(id,{memory:m});
  assert.ok(revisit.ui().includes(places[id].echo));assert.ok(revisit.ui().includes('roam-target set'));
  assert.deepEqual(revisit.spoke[0],[places[id].recall]);
  revisit.dispose();
 });
}

test('newly unlocked island can always be solved without another world, even after cancellation',()=>{
 const h=mount('dino',{inventory:['dino']}),{press,memory:m}=h;
 press('friend');
 assert.ok(!h.ui().includes('way-ice'));press('way-ice',false);assert.equal(h.stage(),'choose');
 press('way-local');press('point-2',false);press('point-0');press('walk');
 assert.equal(m.tasks,0);
 press('friend');press('way-help');press('team');
 press('use');assert.ok(h.spoke.at(-1).includes(guidance.big));
 press('use');assert.ok(h.spoke.at(-1).includes(guidance.little));
 press('use');assert.equal(m.tasks,bitFor('help'));assert.equal(m.pairs,2);assert.equal(m.tools,0);
 press('walk');press('bag');assert.ok(!h.html().includes('equip-station'));press('close');
 h.dispose();
});

test('the bag uses all eleven earned tools in a different room, with tap or drag',()=>{
 const h=mount('dino'),{press,memory:m}=h;
 for(const id of expected){
  press('bag');press('equip-'+id);press('use');
  assert.ok(m.tools&bitFor(id));assert.ok(h.html().includes('power-'+id));assert.equal(m.tasks,0);
 }
 assert.equal(m.tools,2047);
 h.dragTo('friend');assert.equal(h.stage(),'choose');
 press('way-ice');
 h.dragTo('point-0');h.dragTo('point-1');h.dragTo('point-2');
 assert.ok(h.ui().includes('ra-prop-ice'));
 assert.equal(m.tasks,bitFor('ice'));
 press('change');press('way-station');
 press('use');press('use');press('use');
 assert.ok(h.ui().includes('ra-prop-cube'));assert.equal(m.tasks,bitFor('ice')|1);
 h.dispose();
});

test('only registered recordings play, no writes after closing or refused persistence',()=>{
 const prev=globalThis.bank;
 globalThis.bank={audio:{[Object.keys(oldCues)[0]]:true}};
 try{
  const h=mount('ocean',{memory:{...start(),visits:9999}});
  assert.equal(h.memory.visits,9999);
  h.press('friend');assert.ok(!h.spoke.flat().includes(places.ocean.request));
  h.press('way-local');h.press('use');h.press('use');h.press('use');
  assert.ok(h.spoke.flat().every(cue=>oldCues[cue]));
  h.dispose();h.dispose();assert.equal(h.stops(),1);
 }finally{if(prev===undefined)delete globalThis.bank;else globalThis.bank=prev}
 const quiet=mount('castle',{mute:true});
 quiet.press('listen');quiet.press('friend');assert.deepEqual(quiet.spoke,[]);quiet.dispose();
 let calls=0;
 const blocked=mount('train',{write:()=>++calls===1});
 blocked.press('next');assert.equal(blocked.memory.room,0);assert.equal(blocked.events.size,0);
 blocked.press('next',false);assert.equal(calls,2);
 const locked=mount('station',{inventory:[]});
 assert.equal(locked.memory.visits,0);assert.equal(locked.events.size,0);
});
