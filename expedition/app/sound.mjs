// Unlock on the child's first tap. Decode only requested packs, never call a device voice.
import {printEffect} from './foley.mjs';
let audio,active,currentEffect;
const buffers=new Map();
const sounds=new Map();
export function unlock(){
 try{
  if(!audio||audio.state==='closed')audio=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state!=='running')audio.resume().catch(()=>{});
 }catch{}
}
function silenceVoice(){
 active?.abort();
 active=null;
}
export function quietEffects(){
 const old=currentEffect;
 if(!old)return;
 currentEffect=null;
 try{old.stop()}catch{}
 old.disconnect();
}
export function stop(){
 silenceVoice();
 quietEffects();
}
function play(buffer,offset,length,signal){
 return new Promise((resolve,reject)=>{
  const node=audio.createBufferSource();
  node.buffer=buffer;node.connect(audio.destination);
  function finish(){
   node.onended=null;
   signal.removeEventListener('abort',cancel);
   node.disconnect();resolve();
  }
  function cancel(){
   try{node.stop()}catch{}
   finish();
  }
  node.onended=finish;
  signal.addEventListener('abort',cancel,{once:true});
  try{node.start(0,offset,length)}catch(error){reject(error);finish()}
 });
}
async function sequence(lines,pace,signal){
 for(const text of lines){
  const cue=bank.audio[text],file=cue[0],i=pace==='slow'?3:1;
  if(!buffers.has(file)){
   const res=await fetch('media/'+file,{signal});
   if(!res.ok)throw Error('Missing clip');
   const buffer=await audio.decodeAudioData(await res.arrayBuffer());
   if(signal.aborted)return false;
   if(buffers.size>=3)buffers.delete(buffers.keys().next().value);
   buffers.set(file,buffer);
  }
  if(signal.aborted)return false;
  if(audio.state!=='running')throw Error('Tap to enable audio');
  await play(buffers.get(file),cue[i],cue[i+1],signal);
  if(signal.aborted)return false;
 }
 return true;
}
// Interruptions during download, decode or playback must not advance a scene.
export async function say(lines,prefs,onError){
 silenceVoice();
 if(prefs.muted)quietEffects();
 const queue=lines.filter(Boolean);
 if(prefs.muted||!queue.length)return false;
 const job=active=new AbortController(),{signal}=job;
 const interrupted=new Promise(resolve=>signal.addEventListener('abort',()=>resolve(false),{once:true}));
 try{
  unlock();
  if(!audio)throw Error('No audio output');
  if(audio.state!=='running'){
   // On iOS resume() may never settle until a later gesture.
   let timer;
   const waiting=new Promise(resolve=>{timer=setTimeout(resolve,1600)});
   try{await Promise.race([audio.resume(),interrupted,waiting])}finally{clearTimeout(timer)}
   if(signal.aborted)return false;
   if(audio.state!=='running')throw Error('Tap to enable audio');
  }
  return await Promise.race([sequence(queue,prefs.readingPace,signal),interrupted])&&!signal.aborted;
 }catch{
  if(!signal.aborted)onError?.();
  return false;
 }finally{
  if(active===job)active=null;
 }
}

// One short effect at a time. Its lifetime is separate from narration replay.
export function effect(kind,world){
 if(!audio||audio.state!=='running'||globalThis.document?.hidden)return;
 const key=world+'-'+kind;
 try{
  if(!sounds.has(key)){
   const samples=printEffect(world,kind),buffer=audio.createBuffer(1,samples.length,24000);
   buffer.getChannelData(0).set(samples);
   if(sounds.size>=8)sounds.delete(sounds.keys().next().value);
   sounds.set(key,buffer);
  }
  quietEffects();
  const node=currentEffect=audio.createBufferSource();
  node.buffer=sounds.get(key);
  node.connect(audio.destination);
  node.onended=()=>{if(currentEffect===node){currentEffect=null;node.disconnect()}};
  node.start();
 }catch{quietEffects()} // An unavailable effect must never block the action.
}
