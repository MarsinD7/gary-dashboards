// Both story documents share one transaction, independent of the island save.
// Even a v1 server reads just the original five journeys from adventures/v1.
const legacy=['station','castle','mars','ship','ocean'];
const additions=['dino','city','train','sky','ice','valley'];
const worlds=[...legacy,...additions];
const reject=(status=400)=>{throw Object.assign(new Error('Invalid story request'),{status})};
const valid=ok=>{if(!ok)reject()};
const number=(x,max=1e8)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const choice=x=>x===null||x===0||x===1;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const location=(home,version='v1')=>home.collection('adventures').doc(version);
const snapshot=(ref,date)=>ref.collection('history').doc(date);
const safety=(ref,name)=>ref.collection('safety').doc(name);
const emptyExtras=()=>({worlds:{},memories:{}});
async function extras(tx,ref,s){
  const data=(await tx.get(ref)).data();
  if(!!data!==!!s.hasV2)reject(503);
  return data||emptyExtras();
}
function view(s,extra,schema){
  const rows={...s.worlds};
  if(schema===2){
    Object.assign(rows,extra.worlds);
    for(const [id,m] of Object.entries(extra.memories))rows[id]={...rows[id],...m};
  }
  return {ok:true,schema,enabled:true,epoch:s.epoch,rev:s.rev,worlds:rows};
}
function summary(s,extra){
  const rows=[...Object.values(s.worlds),...Object.values(extra.worlds)];
  return {enabled:s.enabled,rev:s.rev,days:s.days,started:rows.length,
    prizes:rows.filter(row=>row.point.prize!==null).length};
}
function clean(value){
  valid(fields(value,['round','n','branch','approach','stage','step','prize']));
  const {round,n,branch,approach,stage,step,prize}=value;
  valid(number(round,100000)&&number(n,18)&&choice(branch)&&choice(approach)&&number(step,3)&&choice(prize));
  valid(['look','choice','task','end'].includes(stage)&&(stage==='end')===(n===18));
  valid(!step||stage==='look');
  valid(stage!=='look'||n%3===0);
  valid(stage!=='choice'||n===6);
  valid((branch===null)===(n<6||stage==='choice'));
  valid((prize!==null)===(round>0||n===18));
  if(!round&&n===18)valid(branch===prize);
  return {round,n,branch,approach,stage,step,prize};
}
const masks=['endings','seen','finds','tasks','pairs','tools'];
function mergeMemory(prev,value,base){
  valid(fields(value,[...masks,'visits','room'])&&number(value.visits,9999)&&number(value.room,5));
  const result={};
  for(const k of masks){
    valid(number(value[k],k==='endings'?15:65535));
    result[k]=(prev?.memory[k]||0)|value[k];
  }
  const prior=prev?.memory;
  result.visits=Math.max(prior?.visits||0,value.visits);
  // A room is a cursor. A late retry from the same visit cannot move it back.
  result.room=!prior||value.visits>prior.visits||value.visits===prior.visits&&base===prev.memoryRev
    ?value.room:prior.room;
  return result;
}
const same=(a,b)=>Object.keys(a).every(k=>a[k]===b[k]);
const phase=p=>p.stage==='choice'?0:p.stage==='task'?6:p.stage==='end'?7:1+(p.approach!==null?1:0)+p.step;
function forward(old,next){
  if(!old)return true;
  if(old.prize!==null&&old.prize!==next.prize)return false;
  // A replay can restart at scene one only when a keepsake already exists.
  if(next.round!==old.round)return next.round>old.round&&next.prize!==null&&
    (old.prize!==null||old.branch===null||next.prize===old.branch);
  if((old.approach!==null&&next.approach!==old.approach)||(old.branch!==null&&next.branch!==old.branch))return false;
  return next.n>old.n||next.n===old.n&&phase(next)>=phase(old);
}
function remember(tx,ref,second,s,extra,date){
  s.days=[...new Set([...s.days,date])].sort();
  while(s.days.length>7){
    const old=s.days.shift();
    tx.delete(snapshot(ref,old));
    if(s.hasV2)tx.delete(snapshot(second,old));
  }
  const entry={worlds:s.worlds};
  if(s.hasV2){
    entry.v2Rev=s.rev;
    tx.set(snapshot(second,date),{...extra,rev:s.rev});
    tx.set(second,extra);
  }
  tx.set(snapshot(ref,date),entry);
  tx.set(ref,s);
}
// Called exclusively from the authenticated owner transaction. Modification requires fresh Google auth.
export async function manageStories(tx,home,body,date){
  const ref=location(home),second=location(home,'v2'),s=(await tx.get(ref)).data()||
    {enabled:false,epoch:0,rev:0,days:[],worlds:{}};
  let extra=await extras(tx,second,s);
  if(body.op==='status')return summary(s,extra);
  if(body.storyRev!==s.rev)reject(409);
  if(body.op==='storyRestore'){
    valid(s.enabled&&s.days.includes(body.day));
    const prior=(await tx.get(snapshot(ref,body.day))).data();
    if(!prior?.worlds)reject(404);
    let restored=emptyExtras();
    if(s.hasV2||prior.v2Rev!==undefined){
      const pair=(await tx.get(snapshot(second,body.day))).data();
      if(prior.v2Rev!==undefined||pair){
        if(!s.hasV2||!prior.v2Rev||pair?.rev!==prior.v2Rev||!pair.worlds||!pair.memories)reject(503);
        restored={worlds:pair.worlds,memories:pair.memories};
      }
    }
    // An old, five-world snapshot intentionally restores an empty second document.
    tx.set(safety(ref,'before-restore'),{worlds:s.worlds,rev:s.rev});
    if(s.hasV2)tx.set(safety(second,'before-restore'),{...extra,rev:s.rev});
    s.worlds=prior.worlds;
    extra=restored;
  }else{
    valid(body.op==='storyOpen'||body.op==='storyPause');
    s.enabled=body.op==='storyOpen';
  }
  s.rev++;s.epoch++;
  if(body.op==='storyRestore')remember(tx,ref,second,s,extra,date);
  else tx.set(ref,s);
  return summary(s,extra);
}
export async function exchangeStories(tx,home,device,body,date){
  valid(fields(body,['op','schema','epoch','changes'])&&[1,2].includes(body.schema));
  const {op,schema}=body;
  valid(['read','sync','seed'].includes(op));
  if(op==='read')valid(fields(body,['op','schema']));
  const ref=location(home),second=location(home,'v2'),s=(await tx.get(ref)).data();
  if(!s?.enabled)return {ok:true,schema,enabled:false};
  const extra=await extras(tx,second,s);
  if(op==='read')return view(s,extra,schema);
  if(op==='seed'&&!device.own)reject(403);
  valid(number(body.epoch)&&body.epoch>0);
  if(body.epoch!==s.epoch)return {...view(s,extra,schema),restored:true};
  valid(fields(body.changes,schema===1?legacy:worlds)&&Object.keys(body.changes).length>0);
  const conflicts=[],before=!s.hasV2&&schema===2?structuredClone(s):null;
  let changed=false;
  for(const [id,update] of Object.entries(body.changes)){
    valid(fields(update,schema===1?['base','point']:['base','point','memory','memoryBase'])&&number(update.base));
    const rows=legacy.includes(id)?s.worlds:extra.worlds;
    const prev=rows[id],prior=extra.memories[id];
    const hasPoint=Object.hasOwn(update,'point'),hasMemory=Object.hasOwn(update,'memory');
    valid((hasPoint||hasMemory&&prev)&&hasMemory===Object.hasOwn(update,'memoryBase'));
    if(hasMemory)valid(number(update.memoryBase));
    const point=hasPoint?clean(update.point):prev.point;
    const memory=hasMemory?mergeMemory(prior,update.memory,update.memoryBase):null;
    const move=!prev||!same(point,prev.point);
    const collect=memory&&(!prior||!same(memory,prior.memory));
    if(!move&&!collect)continue; // A lost reply never advances either revision twice.
    if(op==='seed'&&(prev||s.days.length>0))reject(409);
    if((move&&(update.base!==(prev?.rev??0)||!forward(prev?.point,point)))||
       (hasMemory&&update.memoryBase>(prior?.memoryRev??0))){
      conflicts.push(id);
      continue;
    }
    if(move)rows[id]={rev:(prev?.rev??0)+1,point};
    if(collect)extra.memories[id]={memoryRev:(prior?.memoryRev??0)+1,memory};
    changed=true;
  }
  if(changed){
    if(before&&(Object.keys(extra.worlds).length||Object.keys(extra.memories).length)){
      tx.set(safety(ref,'before-v2'),before);
      s.hasV2=true;
    }
    s.rev++;
    remember(tx,ref,second,s,extra,date);
  }
  return {...view(s,extra,schema),conflicts};
}
