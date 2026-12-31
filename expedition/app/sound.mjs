// Unlock on the child's first tap. Decode only requested packs, never call a device voice.
let audio,active;
const buffers=new Map();
export function unlock(){
 try{
  if(!audio||audio.state==='closed')audio=new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state!=='running')audio.resume().catch(()=>{});
 }catch{}
}
export function stop(){
 active?.abort();
 active=null;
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
 stop();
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

// Short non-musical feedback, local and optional.
export function effect(kind){
 if(!audio||audio.state!=='running')return;
 const osc=audio.createOscillator(),amp=audio.createGain(),t=audio.currentTime;
 osc.type='sine';const land=kind==='land';
 osc.frequency.setValueAtTime(land?285:440,t);
 osc.frequency.exponentialRampToValueAtTime(land?810:720,t+.08);
 amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(.075,t+.012);
 amp.gain.exponentialRampToValueAtTime(.0001,t+(land?.31:.15));
 osc.connect(amp).connect(audio.destination);osc.start(t);osc.stop(t+.34);
}
