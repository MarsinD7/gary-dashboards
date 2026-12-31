// A separate Firestore document and independent revision stream. Only milestones travel.
const worlds=['station','castle','mars','ship','ocean'];
const reject=(status=400)=>{throw Object.assign(new Error('Invalid story request'),{status})};
const valid=ok=>{if(!ok)reject()};
const number=(x,max=1e8)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const choice=x=>x===null||x===0||x===1;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const fields=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const location=home=>home.collection('adventures').doc('v1');
const snapshot=(ref,date)=>ref.collection('history').doc(date);
const view=s=>({ok:true,schema:1,enabled:true,epoch:s.epoch,rev:s.rev,worlds:s.worlds});
function summary(s){
  return {enabled:s.enabled,rev:s.rev,days:s.days,started:Object.keys(s.worlds).length,
    prizes:Object.values(s.worlds).filter(row=>row.point.prize!==null).length};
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
function remember(tx,ref,s,date){
  s.days=[...new Set([...s.days,date])].sort();
  while(s.days.length>7)tx.delete(snapshot(ref,s.days.shift()));
  tx.set(snapshot(ref,date),{worlds:s.worlds});
  tx.set(ref,s);
}
// Called exclusively from the authenticated owner transaction. Modification requires fresh Google auth.
export async function manageStories(tx,home,body,date){
  const ref=location(home),s=(await tx.get(ref)).data()||
    {enabled:false,epoch:0,rev:0,days:[],worlds:{}};
  if(body.op==='status')return summary(s);
  if(body.storyRev!==s.rev)reject(409);
  if(body.op==='storyRestore'){
    valid(s.enabled&&s.days.includes(body.day));
    const prior=(await tx.get(snapshot(ref,body.day))).data();
    if(!prior?.worlds)reject(404);
    // Never overwrite the only copy of the state being replaced.
    tx.set(ref.collection('safety').doc('before-restore'),{worlds:s.worlds,rev:s.rev});
    s.worlds=prior.worlds;
  }else{
    valid(body.op==='storyOpen'||body.op==='storyPause');
    s.enabled=body.op==='storyOpen';
  }
  s.rev++;s.epoch++;
  if(body.op==='storyRestore')remember(tx,ref,s,date);
  else tx.set(ref,s);
  return summary(s);
}
export async function exchangeStories(tx,home,device,body,date){
  const ref=location(home),s=(await tx.get(ref)).data();
  valid(fields(body,['op','schema','epoch','changes'])&&body.schema===1);
  valid(['read','sync','seed'].includes(body.op));
  if(!s?.enabled)return {ok:true,schema:1,enabled:false};
  if(body.op==='read')return view(s);
  if(body.op==='seed'&&!device.own)reject(403);
  if(body.epoch!==s.epoch)return {...view(s),restored:true};
  valid(fields(body.changes,worlds)&&Object.keys(body.changes).length>0);
  const conflicts=[];
  let changed=false;
  for(const [id,update] of Object.entries(body.changes)){
    valid(fields(update,['base','point'])&&number(update.base));
    const point=clean(update.point),prev=s.worlds[id];
    if(prev&&same(point,prev.point))continue; // A lost reply must not advance the revision twice.
    if(body.op==='seed'&&(prev||s.days.length>0))reject(409);
    if(update.base!==(prev?.rev??0)||!forward(prev?.point,point)){
      conflicts.push(id);
      continue;
    }
    s.worlds[id]={rev:(prev?.rev??0)+1,point};
    changed=true;
  }
  if(changed){
    s.rev++;
    remember(tx,ref,s,date);
  }
  return {...view(s),conflicts};
}
