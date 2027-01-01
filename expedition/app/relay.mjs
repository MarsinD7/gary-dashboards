import {journey,blank,read,write,storageKey,validMemory} from './engine.mjs';
import {resumePath} from './film.mjs';
import {worlds} from './worlds.mjs';

const legacy=['station','castle','mars','ship','ocean'];
const keys=o=>Object.keys(o);
const same=(a,b)=>a===b||!!a&&!!b&&keys(a).length===keys(b).length&&keys(a).every(k=>a[k]===b[k]);
const choice=v=>[null,0,1].includes(v);
const int=(v,max=1e8)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const valid=ok=>{if(!ok)throw Error('Unexpected story checkpoint')};
export const activeKey=storageKey+'.follow';
export const familyKey=id=>storageKey+'.family.'+id;

// Only completed interactions travel. A half-finished question stays on its own phone.
export function points(save){
 const result={};
 for(const w of worlds){
  const r=save.runs[w.id];
  if(!r)continue;
  const won=r.stage==='won'&&r.q?.observation?.done;
  const n=won?r.n+1:r.n;
  const stage=won?(n===18?'end':n===6?'choice':n%3===0?'look':'task'):r.stage;
  const route={...r};
  resumePath(w,route);
  result[w.id]={round:r.round??0,n,stage,branch:r.branch,approach:route.approach??null,
    step:stage==='look'?(route.flight?.step||0):0,prize:save.prizes[w.id]?.branch??(n===18?r.branch:null)};
 }
 return result;
}
function fromPoint(p){
 valid(p&&keys(p).length===7);
 const {round,n,stage,branch,approach,step,prize}=p;
 valid(int(round,100000)&&int(n,18)&&choice(branch)&&choice(approach)&&choice(prize)&&int(step,3));
 valid(['look','choice','task','end'].includes(stage)&&(stage==='end')===(n===18));
 valid((branch===null)===(n<6||stage==='choice')&&(stage!=='choice'||n===6));
 valid((prize!==null)===(round>0||n===18)&&(stage!=='look'||n%3===0)&&(!step||stage==='look'));
 valid(round||n!==18||prize===branch);
 const r={...journey(round),n,stage,branch};
 if(approach!==null)r.approach=approach;
 if(step)r.flight={n,step};
 return r;
}
export function packageChanges(save,base=save.relay?.worlds||{}){
 const changes={};
 for(const [id,point] of Object.entries(points(save))){
   const row=base[id],memory=save.memories?.[id],update={base:row?.rev||0};
   valid(int(update.base));
   fromPoint(point);
   if(!same(point,row?.point))update.point=point;
   if(memory!==undefined){
     valid(validMemory(memory));
     if(!same(memory,row?.memory)&&(row?.memory||Object.values(memory).some(Boolean))){
       update.memory={...memory};
       update.memoryBase=row?.memoryRev||0;
       valid(int(update.memoryBase));
     }
   }
   if(update.point||update.memory)changes[id]=update;
 }
 return changes;
}
// Old servers only receive a legacy point, even when that world also has new discoveries.
function forService(changes,schema){
 if(schema===2)return changes;
 const accepted={};
 for(const [id,{point,base}] of Object.entries(changes)){
   if(legacy.includes(id)&&point)accepted[id]={point,base};
 }
 return accepted;
}
const pendingV2=save=>save.relay.schema===1&&Object.entries(packageChanges(save))
 .some(([id,change])=>!legacy.includes(id)||change.memory);
function checked(data){
 const {schema=2,epoch,rev,worlds:rows}=data;
 valid(schema===1||schema===2);
 valid(int(epoch)&&epoch>0&&int(rev)&&rev>0&&rows&&typeof rows==='object'&&!Array.isArray(rows));
 for(const [id,row] of Object.entries(rows)){
   const {point,rev,memory,memoryRev}=row;
   valid(worlds.some(w=>w.id===id)&&(schema===2||legacy.includes(id))&&int(rev)&&rev>0);
   valid(keys(row).length===2||schema===2&&keys(row).length===4&&validMemory(memory)&&int(memoryRev)&&memoryRev>0);
   fromPoint(point);
 }
 return {schema,epoch,rev,worlds:rows};
}
function accepted(row,{point,memory}){
 if(point)valid(row&&same(row.point,point));
 if(memory)valid(row?.memory&&row.memory.visits>=memory.visits&&
   ['endings','seen','finds','tasks','pairs','tools'].every(k=>(row.memory[k]&memory[k])===memory[k]));
}

// The per-device copy and the unbound browser copy never share a storage slot.
// This also protects a local visitor's game when a device joins or leaves a family.
export function familyRelay({disk,device,request,atHome,onReload,notify,online}){
 let key=storageKey,label='',detail='',working=false,waiting=false,conflict=false,timer,serial=0;
 let seen=device()?.id;
 const text=(a,b='')=>{label=a;detail=b;notify()};
 const active=()=>key!==storageKey;
 const current=id=>!!id&&device()?.id===id&&key===familyKey(id)&&disk.getItem(activeKey)===id;
 const limited=()=>text('待同步','家庭服务还在用旧版。新世界和探索记忆保存在本机，服务升级后会自动重试。');
 async function lookup(id,still){
   try{return await request(id,{op:'read',schema:2})}
   catch(err){
     // Only the read-only probe may fall back. Never replay a rejected v2 write as v1.
     if(err.status!==400||!still())throw err;
     return request(id,{op:'read',schema:1});
   }
 }
 function refreshIdentity(){
   const id=device()?.id,next=id&&disk.getItem(activeKey)===id?familyKey(id):storageKey;
   if(id===seen&&key===next)return;
   const changed=key!==next;
   key=next;seen=id;serial++;conflict=false;waiting=false;
   clearTimeout(timer);
   text(active()?'正在核对':'本机存档');
   if(changed)onReload(true);
   if(active())later(40);
 }
 function start(){
   const id=device()?.id;
   if(id&&disk.getItem(activeKey)===id){key=familyKey(id);later(50)}
 }
 function later(delay=800){
   clearTimeout(timer);
   if(active()&&!conflict)timer=setTimeout(()=>sync(),delay);
 }
 function saved(save){
   if(!active())return;
   if(!current(seen))throw Error('Device changed');
   if(!conflict&&keys(packageChanges(save)).length){
     text('待同步',online()?'进度已在本机保存。':'联网后自动重试。');
     later();
   }
 }
 function local(message){
   clearTimeout(timer);serial++;waiting=false;conflict=false;
   disk.removeItem(activeKey);
   key=storageKey;
   text('本机存档',message);
   onReload(true);
 }
 function failure(err){
   if(err.status===401&&active())return local('设备授权已解除，已切回本机档。');
   if(err.status===401||err.status===403)return text('需要授权','请从积木岛的云存档核对本机授权。');
   if(err.status===409)return text('请重新核对','家庭档已有变化。请重新取回，原档已保留。');
   if(err.status===404||err.status===400||err.status===503)return text(active()?'待同步':'暂用本机','家庭接力服务尚未就绪，进度留在本机。');
   if(err.name==='QuotaExceededError')return text('存储空间不足','请留出一些存储空间再试，不要清除游戏数据。');
   text(active()?'待同步':'本机存档','暂时连不上，进度留在本机。联网后可重试。');
 }
 function checkpoint(save,data,reset=false){
   const remote=checked(data),out=reset?{...blank(),prefs:save.prefs,revision:save.revision}:structuredClone(save);
   const localPoints=points(out);
   for(const [id,{point:p,memory}] of Object.entries(remote.worlds)){
     if(!same(localPoints[id],p))out.runs[id]=fromPoint(p);
     if(p.prize!==null)out.prizes[id]={branch:p.prize};
     if(memory)out.memories[id]={...memory};
   }
   // Resolving an old route conflict cannot replace data the v1 service never stored.
   // A parent restore has a different epoch and must not replay an earlier device copy.
   if(reset&&remote.schema===1&&save.relay.epoch===remote.epoch){
     for(const id of keys(save.runs))if(!legacy.includes(id)){
       out.runs[id]=save.runs[id];
       if(save.prizes[id])out.prizes[id]=save.prizes[id];
     }
     out.memories=save.memories;
   }
   out.relay=remote;
   return out;
 }
 function recoverCopy(k,save){
   if(save.revision)disk.setItem(k+'.before',JSON.stringify(save));
 }
 async function connect(confirm){
   const auth=device();
   if(!auth||working||active()||!atHome())return;
   const id=auth.id,version=serial;
   const still=()=>device()?.id===id&&!active()&&serial===version&&atHome();
   working=true;text('正在核对','先检查家庭进度。');
   try{
     const solo=read(disk,worlds);
     let result=await lookup(id,still);
     if(!still())return;
     if(!result.enabled)return text('尚未开启','请爸爸在积木岛的设备管理中开启探险接力。');
     const remote=checked(result),empty=!keys(remote.worlds).length;
     const target=familyKey(id),old=read(disk,worlds,target);
     if(old.relay?.schema===2&&remote.schema===1)
       return text('暂用本机','家庭服务已退回旧版。原家庭副本已保留，服务升级后请重新连接。');
     if(old.relay&&old.relay.epoch===remote.epoch){
       if(!confirm('继续这台设备的家庭档？本机档会单独保留。')||!still())return text('本机存档');
       disk.setItem(activeKey,id);key=target;
       onReload(true);text('正在核对');later(0);return;
     }
     const seed=auth.own&&empty&&keys(solo.runs).length>0;
     const warning=seed?'家庭探险档为空。用这台手机的故事进度建档？原本机档会保留。':
       (empty?'家庭探险档尚未开始。':'家庭档已探索 '+keys(remote.worlds).length+' 个世界。')+
       '切到家庭档？本机档单独保留，不会上传。';
     if(!confirm(warning)||!still())return text('本机存档');
     if(seed){
       if(read(disk,worlds).revision!==solo.revision)throw Error('Local save changed');
       const changes=forService(packageChanges(solo,{}),remote.schema);
       if(keys(changes).length)result=await request(id,{op:'seed',schema:remote.schema,epoch:remote.epoch,changes});
       if(!still())return;
       if(!result.enabled||result.restored||result.conflicts?.length)return text('请重新核对','家庭档已有变化。本机档保留。');
       const stored=checked(result);
       for(const [name,change] of Object.entries(changes))accepted(stored.worlds[name],change);
     }
     if(!still())return;
     if(read(disk,worlds).revision!==solo.revision)return text('请重新核对','本机进度有变化，重新连接后再继续。');
     const initial=seed?{...solo,revision:old.revision}:{...blank(),prefs:solo.prefs,revision:old.revision};
     const copy=checkpoint(initial,result);
     recoverCopy(target,old);
     write(disk,copy,worlds,target);
     disk.setItem(activeKey,id);key=target;conflict=false;
     onReload(true);
     if(pendingV2(copy))limited();else text('已同步','已接上家庭存档。');
   }catch(err){if(still())failure(err)}
   finally{working=false;notify()}
 }
 async function sync(replace=false){
   if(working){waiting=true;return}
   const auth=device(),id=auth?.id,version=serial;
   if(!active())return;
   if(!current(id)){refreshIdentity();return}
   if(conflict&&!replace)return;
   if(!online())return text('待同步','联网后自动重试。');
   working=true;waiting=false;clearTimeout(timer);
   const still=()=>serial===version&&current(id);
   try{
     const initial=read(disk,worlds,key),base=initial.relay;
     if(!base)return local('请重新连接家庭档。');
     valid(int(base.epoch)&&base.epoch>0&&int(base.rev)&&base.rev>0);
     let changes=replace?{}:packageChanges(initial);
     text('同步中');
     let schema=base.schema,result;
     // Probe legacy family copies before sending anything. This also notices an upgrade.
     if(schema!==2||!keys(changes).length){
       result=await lookup(id,still);
       if(!still())return;
       if(!result.enabled)return local('爸爸暂停了接力，已切回本机档。');
       const probe=checked(result);
       if(schema===2&&probe.schema===1)return limited();
       schema=probe.schema;
       changes=probe.epoch===base.epoch?forService(changes,schema):{};
     }
     if(keys(changes).length)result=await request(id,{op:'sync',schema,epoch:base.epoch,changes});
     if(!still())return;
     if(!result.enabled)return local('爸爸暂停了接力，已切回本机档。');
     const remote=checked(result),latest=read(disk,worlds,key);
     if(latest.relay?.schema===2&&remote.schema===1)return limited();
     if(!latest.relay||latest.relay.rev>remote.rev||latest.relay.epoch>remote.epoch)
       return text('请重新核对','家庭档版本有变化，已保留本机进度。');
     const reset=base.epoch!==remote.epoch||replace;
     if((reset&&!atHome())||(!replace&&(result.conflicts?.length||
        (reset&&keys(packageChanges(latest)).length)))){
       conflict=true;
       return text('核对进度','另一台手机或爸爸的备份更新了进度。回到故事地图后可取回，当前进度会另存。');
     }
     if(reset){
       if(!atHome()||latest.revision!==initial.revision){waiting=true;return}
       recoverCopy(key,latest);
       const next=checkpoint(latest,result,true);
       write(disk,next,worlds,key);conflict=false;
       onReload(false);
       if(pendingV2(next))limited();else text('已同步','已取回家庭档。原进度已单独备份。');
       return;
     }
     // A reply that arrives during play can acknowledge a sent milestone, never replace an active scene.
     const canLoad=atHome()&&latest.revision===initial.revision;
     const ack={...latest.relay,schema:remote.schema,rev:remote.rev,worlds:{...latest.relay.worlds}};
     for(const [name,{point,memory}] of Object.entries(changes)){
       const row=remote.worlds[name];
       accepted(row,{point,memory});
       const known={...ack.worlds[name]};
       if(point){
         known.rev=row.rev;known.point=row.point;
       }
       if(memory){
         known.memory=memory;
         // A concurrent discovery will be fetched at the map. Don't claim it was seen during play.
         if(same(row.memory,memory))known.memoryRev=row.memoryRev;
       }
       ack.worlds[name]=known;
     }
     const next=canLoad?checkpoint(latest,result):{...latest,relay:ack};
     if(JSON.stringify(next.relay)!==JSON.stringify(latest.relay)||
        canLoad&&JSON.stringify(next.memories)!==JSON.stringify(latest.memories)){
       write(disk,next,worlds,key);
       onReload(false,next,canLoad);
     }
     if(pendingV2(next))limited();
     else if(!canLoad&&keys(packageChanges(next)).length){
       text('待同步');waiting=true;
     }else if(!canLoad&&Object.entries(remote.worlds).some(([name,row])=>
       row.rev!==ack.worlds[name]?.rev||row.memoryRev!==ack.worlds[name]?.memoryRev||!same(row.memory,ack.worlds[name]?.memory))){
       text('回地图更新','家庭档有新进度，回到故事地图后取回。');
     }else text('已同步','故事位置、纪念品和探索记忆已同步。');
   }catch(err){if(still())failure(err)}
   finally{
     working=false;notify();
     if(waiting&&active()&&!conflict)later(200);
   }
 }
 return {start,refreshIdentity,saved,connect,sync,local,active,later,
  key:()=>key,canWrite:()=>active()?current(seen):!device()||disk.getItem(activeKey)!==device()?.id,
  status:()=>({active:active(),linked:!!device(),label:label||(active()?'待同步':'本机存档'),detail,working,conflict})};
}
