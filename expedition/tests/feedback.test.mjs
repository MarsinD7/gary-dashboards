import test from 'node:test';
import assert from 'node:assert/strict';
import {worlds} from '../app/worlds.mjs';
import {flourish,onWin,speaker,tint} from '../app/feedback.mjs';
import {printEffect} from '../app/foley.mjs';

test('all 11 worlds have their own response, no answer cues in the English narrator',()=>{
 const styles=new Set(),wave=speaker('station',true);
 assert.equal(worlds.length,11);
 for(const {id} of worlds){
  const markup=flourish(id);
  styles.add(markup.match(/flourish (fx-[a-z]+)/)[1]);
  assert.equal(markup.split('<i ').length,7);
  assert.ok(tint(id));
  assert.doesNotMatch(markup,/undefined|NaN|<button|<image/);
  assert.equal(speaker(id,true),wave);
  assert.notEqual(speaker(id),wave);
  assert.doesNotMatch(onWin(id,{action:'hear',answerWord:'gold'}),/gold-ride/);
  const result=onWin(id,{action:'pair',answerWord:'gold'},()=>'<svg/>');
  assert.ok(result.includes('completion-seal'));
  assert.equal(result.includes('gold-ride'),id==='castle');
 }
 assert.equal(styles.size,11);
});

test('short synthesized physical effects stay distinct, finite and quiet',()=>{
 for(const kind of ['pop','land']){
  const clips=[];
  for(const {id} of worlds){
   const data=printEffect(id,kind);
   assert.ok(data.length>=2400&&data.length<24000,id);
   assert.ok(data.every(x=>Number.isFinite(x)&&Math.abs(x)<.15),id);
   assert.ok(data.some(x=>Math.abs(x)>.02),id);
   assert.ok(Math.abs(data[0])+Math.abs(data.at(-1))<.0001,id);
   if(kind==='land')assert.ok(data.length>printEffect(id,'pop').length,id);
   assert.deepEqual(data,printEffect(id,kind));
   for(const clip of clips)assert.notDeepEqual(data,clip);
   clips.push(data);
  }
 }
 for(const cue of ['retry','undo'])assert.ok(printEffect('station',cue).length<4800);
});

test('rapid taps replace effects, an old ended callback cannot cut off a new one, mute and page hide silence them',async t=>{
 const nodes=[],doc={hidden:false};
 class Audio {
  state='running';
  createBuffer(ch,n,rate){
   assert.equal(ch,1);assert.equal(rate,24000);
   const a=new Float32Array(n);
   return {getChannelData:()=>a};
  }
  createBufferSource(){
   const source={connect(){},disconnect(){this.disconnected=true},
    start(){this.live=true},stop(){this.live=false}};
   nodes.push(source);
   return source;
  }
 }
 const {effect,stop,unlock,say}=await import('../app/sound.mjs?test-fx');
 for(const [key,value] of Object.entries({window:{AudioContext:Audio},document:doc})){
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key]});
  Object.defineProperty(globalThis,key,{configurable:true,value});
 }
 effect('pop','station');
 assert.equal(nodes.length,0);
 unlock();effect('pop','station');effect('pop','station');
 assert.equal(nodes.length,2);
 assert.strictEqual(nodes[0].buffer,nodes[1].buffer);
 assert.equal(nodes[0].live,false);assert.ok(nodes[0].disconnected);
 nodes[0].onended();
 assert.ok(nodes[1].live);
 await say([],{muted:true});
 assert.equal(nodes[1].live,false);
 doc.hidden=true;effect('land','castle');
 assert.equal(nodes.length,2);
 doc.hidden=false;effect('land','castle');
 stop();stop();
 assert.equal(nodes.length,3);
 assert.ok(nodes.every(n=>n.disconnected&&!n.live));
});
