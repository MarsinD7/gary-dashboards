// Private game saves. These documents are separate from the approved album and Notion.
import { randomBytes, createHash } from 'node:crypto';
import { manageStories, exchangeStories } from './expedition-save.mjs';
import { albums, mergeAlbum } from './island-catalog.mjs';

const langs=['zh','en','math'];
const level=v=>v==='hard'||v==='normal';
const validDay=d=>typeof d==='string' && /^20\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
export const islandDay=ms=>new Date(ms+8*3600000).toISOString().slice(0,10);
const token=()=>randomBytes(32).toString('base64url');
const digest=s=>createHash('sha256').update(s).digest('hex');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const unique=(a,b)=>[...new Set([...a,...b])];
const object=v=>v!==null && typeof v==='object' && !Array.isArray(v);
const fail=(code,status=400)=>{throw Object.assign(new Error(code),{status})};
const valid=(x,msg='Invalid game save')=>{if(!x)fail(msg)};
const num=(n,limit=1e7)=>Number.isSafeInteger(n)&&n>=0&&n<=limit;
const id=x=>typeof x==='string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x) && !Object.hasOwn(Object.prototype,x);
function subjects(row){
  valid(object(row)&&Object.keys(row).every(k=>langs.includes(k)&&level(row[k])));
  return Object.fromEntries(langs.filter(k=>row[k]).map(k=>[k,row[k]]));
}
function addSubjects(to,from){
  for(const k of langs)if(from[k]&&!to[k])to[k]=from[k];
}
const complete=row=>langs.every(k=>level(row[k]));
function seed(data,day){
  const {voyage:v,stamps:s,coins}=data;
  valid(object(v)&&num(v.cleared,40)&&object(s)&&num(coins)&&num(s.pending));
  for(const d of [s.finished,s.date,v.clearedOn])valid(d===''||validDay(d)&&d<=day);
  valid(Array.isArray(s.days)&&s.days.length<=2&&s.days.every(d=>validDay(d)&&d<=day));
  return {cleared:v.cleared,clearedOn:v.clearedOn,coins,
    stamps:{goal:3,days:[...new Set(s.days)].sort(),date:s.date,subjects:subjects(s.subjects),pending:s.pending,finished:s.finished}};
}

// Replay distinct subject wins, in calendar order, on top of the parent's original checkpoint.
// A late offline subject can complete a past day without changing today's unfinished subjects.
export function score(base,wins,claimed){
  const result=structuredClone(base),s=result.stamps;
  for(const day of Object.keys(wins).sort()){
    if(s.date!==day){s.date=day;s.subjects={}}
    addSubjects(s.subjects,wins[day]);
    if(!complete(s.subjects)||s.finished===day)continue;
    if(!s.days.includes(day)){
      s.days.push(day);
      if(result.clearedOn!==day&&result.cleared<40){result.cleared++;result.clearedOn=day}
    }
    if(s.days.length>=3||langs.every(k=>s.subjects[k]==='hard')){
      s.days=[];s.pending++;s.finished=day;
    }
  }
  result.coins=Math.max(base.coins,claimed);
  s.pending=Math.max(0,s.pending-(result.coins-base.coins));
  return result;
}

// No preferences, identity, arbitrary HTML, approval flags, album or external data in a device write.
const pickId=x=>id(x)?x:null;
const amount=(x,limit=1e7)=>num(x,limit)?x:0;
const date=x=>validDay(x)?x:'';
const array=(v,n)=>Array.isArray(v)?v.slice(-n):[];
function entries(v,fn){
  valid(object(v)&&Object.keys(v).length<=500);
  const out={};
  for(const [key,value] of Object.entries(v)){
    valid(id(key));
    const item=fn(value);
    if(item!==undefined)out[key]=item;
  }
  return out;
}
const numbers=(v,max)=>array(v,max).filter(i=>num(i,max-1));
const ids=(v,n)=>array(v,n).filter(id);
function clean(data){
  valid(object(data)&&Buffer.byteLength(JSON.stringify(data))<=145000);
  const {voyage:v,awake:a,story:s,math:m}=data;
  valid([v,a,s,m].every(object)&&num(data.stars));
  const r=s.reel;
  return {
    stars:data.stars,hero:amount(data.hero,3),car:pickId(data.car),gem:pickId(data.gem),
    voyage:{buddy:pickId(v.buddy),build:pickId(v.build),storm:v.storm===true,pets:numbers(v.pets,2),pet:amount(v.pet,1)},
    awake:{moves:entries(a.moves,x=>amount(x,5)),pals:entries(a.pals,x=>amount(x,3)),found:entries(a.found,date),
      reviews:entries(a.reviews,x=>validDay(x?.date)?{date:x.date,step:amount(x.step,4),mode:/^[a-z_:]{1,40}$/.test(x.mode||'')?x.mode:''}:undefined),
      layout:array(a.layout,12).filter(p=>id(p?.key)).map(p=>({key:p.key,x:amount(p.x,100),y:amount(p.y,100),size:amount(p.size,30)})),
      garage:entries(a.garage,x=>array(x,4).map(v=>amount(v,4))),eggs:amount(a.eggs,4),night:a.night===true},
    story:{adapt:s.adapt!==false,trends:entries(s.trends,x=>array(x,12).filter(k=>['clean','hint','miss'].includes(k))),
      winner:pickId(s.winner),track:amount(s.track,2),cups:amount(s.cups,9999),digs:amount(s.digs,12),
      found:numbers(s.found,6),fitted:numbers(s.fitted,6),museum:amount(s.museum,2),joined:s.joined===true,
      reel:r?{hero:amount(r.hero,3),move:spells.includes(r.move)?r.move:null,rank:amount(r.rank,2),pals:ids(r.pals,3)}:null},
    math:{day:date(m.day),played:date(m.played),worn:pickId(m.worn),badges:ids(m.badges,16),
      skills:entries(m.skills,x=>({total:amount(x?.total),clean:amount(x?.clean)}))},
    mistakes:entries(data.mistakes,x=>amount(x,5)),
    weakItems:entries(data.weakItems,x=>{
      valid(object(x));
      const item={count:amount(x.count),lastWrongDay:date(x.lastWrongDay),cleanStreak:amount(x.cleanStreak,1),
        wrongDates:array(x.wrongDates,20).filter(validDay)};
      if(id(x.opponent))item.opponent=x.opponent;
      if(typeof x.context==='string')item.context=x.context.replace(/[<>\x00-\x1f]/g,'').slice(0,160);
      return item;
    }),
    masteryStats:entries(data.masteryStats,x=>{
      if(x?.policy!==2||!num(x.streak,5)||!x.streak)return;
      const item={policy:2,streak:x.streak};
      if(x.streak===5)item.parentStatus='confirmed';
      if(typeof x.confirmedAt==='string'&&/^\d\d-\d\d \d\d:\d\d$/.test(x.confirmedAt))item.confirmedAt=x.confirmedAt;
      return item;
    })
  };
}

function patchMap(out,base,local,combine){
  for(const k of unique(Object.keys(base),Object.keys(local))){
    if(same(base[k],local[k]))continue;
    if(same(out[k],base[k])){
      if(k in local)out[k]=local[k];else delete out[k];
    }else if(combine){
      const merged=combine(out[k],local[k],base[k]);
      if(merged===undefined)delete out[k];else out[k]=merged;
    }
  }
}
function mergeProgress(out,base,local){
  // Only change fields this device actually touched. A read on an old phone cannot undo the other phone.
  function update(obj,b,l,keys){
    for(const k of keys)if(!same(b[k],l[k])&&same(obj[k],b[k]))obj[k]=l[k];
  }
  update(out,base,local,['hero','car','gem']);
  update(out.voyage,base.voyage,local.voyage,['buddy','build','pet']);
  const a=out.awake;
  update(a,base.awake,local.awake,['layout','night']);
  for(const k of ['garage','reviews'])patchMap(a[k],base.awake[k],local.awake[k]);
  const s=out.story;
  update(s,base.story,local.story,['adapt']);
  patchMap(s.trends,base.story.trends,local.story.trends);
  if(local.story.joined&&!s.joined&&(s.reel||out.voyage.storm)){
    s.joined=true;out.voyage.storm=true;
    a.pals.tempest=3;
    a.found.tempest ||= local.awake.found.tempest||'';
  }
  update(out.math,base.math,local.math,['worn']);
  patchMap(out.math.skills,base.math.skills,local.math.skills,(x,y)=>({total:Math.max(x?.total||0,y?.total||0),clean:Math.max(x?.clean||0,y?.clean||0)}));
  patchMap(out.weakItems,base.weakItems,local.weakItems,(x,y)=>x&&y&&y.lastWrongDay>x.lastWrongDay?y:x||y);
  patchMap(out.mistakes,base.mistakes,local.mistakes,(x,y)=>Math.max(x||0,y||0));
  patchMap(out.masteryStats,base.masteryStats,local.masteryStats,(x,y)=>!x||!y?undefined:x.streak>y.streak?x:y);
}

const hatchlings=['foxkit','sprig','bubblecat','moonowl'];
const spells=['spark','fire','frost'];
const guards=['griffin','rhino','manta','tempest'];
const badges=['add','sub','count','grid','compare','shape','split','pattern','measure','logic','space'];
const wings={build:'builds',battle:'monsters',race:'cars',mine:'gems'};
// Credit only the first committed victory per subject, even if two devices played offline.
// The acknowledgement lets only that device keep a local nomination, separate from the album.
function awardFirst(data,award,day,lang,after){
  const {game,card,stars}=award;
  valid(Object.hasOwn(wings,game)||game==='rescue'||game==='guard'&&lang==='math');
  valid(stars===6||stars===8&&['race','mine','battle'].includes(game));
  const a=data.awake,s=data.story,m=data.math;
  if(card)valid(card.wing===wings[game]&&albums[card.wing]?.includes(card.id)&&card.date===day.slice(5));
  data.stars+=stars;
  if(game==='battle'){
    const enemy=card?.id||award.guard;
    valid(card||guards.includes(enemy));
    if(enemy!=='tempest')a.found[enemy] ||= day;
    const move=award.move,pal=award.pal;
    if(spells.includes(move))a.moves[move]=Math.min(5,(a.moves[move]||0)+1);
    if(albums.monsters.includes(pal)||guards.includes(pal)||hatchlings.includes(pal))
      a.pals[pal]=Math.min(3,(a.pals[pal]||0)+1);
    if(enemy==='tempest'&&award.reel&&!s.reel)s.reel=after.story.reel;
  }
  if(game==='race'&&award.cup?.index===s.track&&albums.cars.includes(award.cup.car)){
    s.track=(s.track+1)%3;
    if(!s.track){s.cups++;s.winner=award.cup.car}
  }
  if(game==='rescue'&&num(award.pet,1))data.voyage.pets=unique(data.voyage.pets,[award.pet]);
  if(lang==='math'){
    if(m.played<day)m.played=day;
    if(badges.includes(award.badge)&&!m.badges.includes(award.badge)){
      m.badges.push(award.badge);
      if(m.day<day)m.day=day;
    }
  }
}
const hatched=a=>hatchlings.filter(k=>a.found[k]).length;
const usedDigs=s=>s.museum*6+s.found.length;
function initial(save,day){
  const base=seed(save,day),data=clean(save);
  return {since:day,epoch:1,rev:1,base,claimed:base.coins,wins:{},data};
}
function current(game){
  const {cleared,clearedOn,stamps,coins}=score(game.base,game.wins,game.claimed);
  return {...game.data,voyage:{...game.data.voyage,cleared,clearedOn},stamps,coins};
}
function rowAt(game,day){
  const row=game.base.stamps.date===day?{...game.base.stamps.subjects}:{};
  addSubjects(row,game.wins[day]||{});
  return row;
}
function apply(game,body,day,since){
  const {data}=game,accepted=[];
  valid(object(body.wins)&&Object.keys(body.wins).length<=366);
  const before=clean(body.before),after=clean(body.after);
  let eggs=data.awake.eggs+hatched(data.awake),digs=data.story.digs+usedDigs(data.story);
  const existing=data.awake.found;
  const oldHatch=hatchlings.filter(k=>existing[k]);
  for(const d of Object.keys(body.wins).sort()){
    valid(validDay(d)&&d>=since&&d<=day,'Check device date');
    const old=rowAt(game,d),row=subjects(body.wins[d]);
    if(!Object.keys(row).length)continue;
    for(const lang of Object.keys(row)){
      if(old[lang])continue;
      const prize=body.prizes?.[d]?.[lang];
      valid(object(prize));
      awardFirst(data,prize,d,lang,after);
      (game.wins[d]??={})[lang]=row[lang];
      accepted.push(d+'/'+lang);
      digs++;
    }
    if(!complete(old)&&complete(rowAt(game,d)))eggs++;
  }
  if(!Object.keys(body.wins).length||accepted.length)mergeProgress(data,before,after);
  // Two phones may have hatched the same egg in different ways. Keep the first hatch.
  for(const key of hatchlings)if(after.awake.found[key]&&!oldHatch.includes(key)&&hatched(data.awake)<eggs)
    existing[key]=after.awake.found[key];
  data.awake.eggs=Math.max(0,Math.min(4,eggs)-hatched(data.awake));
  const s=data.story,t=after.story;
  if(t.museum>s.museum&&usedDigs(t)<=digs){
    s.museum=t.museum;s.found=t.found;s.fitted=t.fitted;
  }else if(t.museum===s.museum){
    s.found=unique(s.found,t.found).slice(0,Math.max(0,digs-6*s.museum));
    s.fitted=unique(s.fitted,t.fitted).filter(id=>s.found.includes(id));
    if(s.fitted.length===6&&s.museum<2){s.museum++;s.found=[];s.fitted=[]}
  }
  data.story.digs=Math.max(0,Math.min(12,digs)-usedDigs(data.story));
  if(Buffer.byteLength(JSON.stringify(game))>200000)fail('Save is full',413);
  return accepted;
}

function freshOwner(user,now){
  if(!user?.uid||user.provider!=='google.com'||!Number.isSafeInteger(user.authTime)||
      Math.abs(now/1000-user.authTime)>300)fail('Please sign in again',403);
}
const doc=(db,group,key)=>db.collection('island'+group).doc(key);
const slot=(db,uid)=>doc(db,'Saves',uid);
const snapshot=(db,uid,day)=>slot(db,uid).collection('days').doc(day);
const link=(db,key)=>doc(db,'Links',key);
// A one-time, pre-migration copy, separate from the seven rotating daily snapshots.
function protectOriginal(db,tx,uid,root){
  if(root.beforeLearning)return;
  tx.set(slot(db,uid).collection('backups').doc('before-learning-v1'),{game:structuredClone(root.game)});
  root.beforeLearning=1;
}
function remember(db,tx,uid,root,day){
  const dates=unique(root.days,[day]).sort();
  while(dates.length>7)tx.delete(snapshot(db,uid,dates.shift()));
  root.days=dates;
  const snap=current(root.game);
  tx.set(snapshot(db,uid,day),{game:root.game,day,cleared:snap.voyage.cleared});
}
function pair(db,tx,root,uid,now,own){
  const secret=token(),key=digest(secret);
  if(root.devices.length>=12)fail('Device limit',409);
  const device={id:key.slice(0,20),key,own,created:now};
  root.devices.push(device);
  tx.set(link(db,key),{uid,since:islandDay(now),epoch:root.game.epoch,seq:0});
  return {secret,device:device.id,own};
}
function summary(root){
  if(!root)return {ok:true,exists:false};
  const {game}=root,{voyage,stamps,coins}=current(game);
  return {ok:true,exists:true,rev:game.rev,days:root.days,devices:root.devices.map(({id,own,created})=>({id,own,created})),
    cleared:voyage.cleared,stamps:stamps.days.length,coins,pending:stamps.pending};
}
function view(root,album){
  const {game}=root;
  return {ok:true,rev:game.rev,epoch:game.epoch,state:current(game),album:mergeAlbum({},album||{})};
}
async function approved(db,tx,uid){
  return (await tx.get(db.collection('flashcardAlbums').doc(uid))).data()?.album;
}
const inviteKey=()=>Array.from(randomBytes(12),v=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[v%32]).join('');

// Firebase owner routes only. Creating a save is a create-if-absent transaction, never an upsert.
export async function manageIsland(db,user,body,now=Date.now()){
  const uid=user?.uid,day=islandDay(now),op=body?.op;
  valid(body?.profile==='kid'&&['status','bind','invite','revoke','restore','claim','observe','storyOpen','storyPause','storyRestore'].includes(op));
  if(!uid)fail('Sign in required',401);
  if(!['status','claim'].includes(op))freshOwner(user,now);
  // Only the authenticated, recently reverified account may open this shell.
  // There is no consent for reading, collecting or backfilling production observations.
  if(op==='observe')return {ok:true,enabled:false,records:[]};
  const ref=slot(db,uid);
  return db.runTransaction(async tx=>{
    let root=(await tx.get(ref)).data();
    if(op==='status')return root?{...summary(root),story:await manageStories(tx,ref,body,day)}:summary(root);
    if(op.startsWith('story')){
      if(!root)fail('No family save',404);
      const story=await manageStories(tx,ref,body,day);
      return {...summary(root),story};
    }
    if(op==='bind'){
      if(!root&&!body.seed)fail('Original phone required',409);
      if(root&&body.seed)fail('Save already exists',409);
      const album=await approved(db,tx,uid);
      if(!root){
        root={game:initial(body.seed,day),devices:[],days:[]};
        remember(db,tx,uid,root,day);
      }
      const access=pair(db,tx,root,uid,now,true);
      tx.set(ref,root);
      return {...view(root,album),...access};
    }
    if(!root)fail('No cloud save',404);
    const game=root.game;
    if(op==='invite'){
      if(root.devices.length>=12)fail('Device limit',409);
      const code=inviteKey(),key=digest(code),expires=now+600000;
      if(root.invite)tx.delete(doc(db,'Invites',root.invite));
      root.invite=key;
      tx.set(doc(db,'Invites',key),{uid,expires});
      tx.set(ref,root);
      return {ok:true,code,expires};
    }
    if(op==='revoke'){
      const target=root.devices.find(d=>d.id===body.device);
      if(!target)fail('Device not found',404);
      root.devices=root.devices.filter(d=>d.id!==target.id);
      tx.delete(link(db,target.key));
      tx.set(ref,root);
      return summary(root);
    }
    if(body.rev!==game.rev)fail('Refresh first',409);
    if(op==='claim'){
      const {stamps,coins}=current(game);
      if(!stamps.pending||body.coins!==coins)fail('Already claimed',409);
      protectOriginal(db,tx,uid,root);
      game.claimed++;game.rev++;
    }else{
      valid(validDay(body.day)&&root.days.includes(body.day));
      const backup=(await tx.get(snapshot(db,uid,body.day))).data()?.game;
      if(!backup)fail('Backup not found',404);
      // Never roll back physical payouts or replay offline writes from before restoration.
      protectOriginal(db,tx,uid,root);
      root.game={...backup,claimed:Math.max(game.claimed,backup.claimed),epoch:game.epoch+1,rev:game.rev+1};
      if(root.invite){tx.delete(doc(db,'Invites',root.invite));delete root.invite}
    }
    remember(db,tx,uid,root,day);
    tx.set(ref,root);
    return summary(root);
  });
}

// The invite is consumed and replaced by a game-only device token within one transaction.
export async function joinIsland(db,body,now=Date.now()){
  const code=body?.code;
  if(typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{12}$/.test(code))fail('Invalid or expired code',401);
  const key=digest(code),ref=doc(db,'Invites',key);
  return db.runTransaction(async tx=>{
    const entry=(await tx.get(ref)).data();
    if(!entry||entry.expires<=now)fail('Invalid or expired code',401);
    const {uid}=entry;
    const root=(await tx.get(slot(db,uid))).data();
    if(!root||root.invite!==key)fail('Invalid or expired code',401);
    const album=await approved(db,tx,uid);
    const access=pair(db,tx,root,uid,now,false);
    tx.delete(ref);
    delete root.invite;
    tx.set(slot(db,uid),root);
    return {...view(root,album),...access};
  });
}

export const playIsland=(db,auth,body,now=Date.now())=>withDevice(db,auth,body,now,false);
export const playExpedition=(db,auth,body,now=Date.now())=>withDevice(db,auth,body,now,true);
async function withDevice(db,auth,body,now,story){
  if(!/^Island [\w-]{43}$/.test(auth||''))fail('Device authorization required',401);
  const key=digest(auth.slice(7)),ref=link(db,key),day=islandDay(now);
  return db.runTransaction(async tx=>{
    const dev=(await tx.get(ref)).data();
    if(!dev)fail('Device revoked',401);
    const {uid}=dev,home=slot(db,uid);
    const root=(await tx.get(home)).data();
    const device=root?.devices.find(d=>d.key===key);
    if(!device)fail('Device revoked',401);
    if(story)return exchangeStories(tx,home,device,body,day);
    const game=root.game;
    if(body?.op==='leave'){
      root.devices=root.devices.filter(d=>d.key!==key);
      tx.delete(ref);tx.set(home,root);
      return {ok:true};
    }
    valid(body?.op==='get'||body?.op==='sync');
    if(body.op==='get'&&body.rev===game.rev&&body.epoch===game.epoch&&body.album!==true)
      return {ok:true,unchanged:true,rev:game.rev,epoch:game.epoch};
    const album=await approved(db,tx,uid);
    const stale=body.epoch!==game.epoch;
    if(body.op==='sync'&&!stale){
      if(dev.epoch!==game.epoch){dev.epoch=game.epoch;dev.seq=0}
      valid(num(body.seq)&&body.seq>0);
      if(body.seq<dev.seq||body.seq>dev.seq+1)fail('Invalid sequence',409);
      if(body.seq===dev.seq&&body.request!==dev.request)fail('Other tab is syncing',409);
      if(body.seq===dev.seq+1){
        valid(id(body.request));
        protectOriginal(db,tx,uid,root);
        dev.accepted=apply(game,body,day,dev.since);
        game.rev++;
        dev.seq=body.seq;dev.request=body.request;
        remember(db,tx,uid,root,day);
        tx.set(home,root);tx.set(ref,dev);
      }
    }
    return {...view(root,album),seq:dev.epoch===game.epoch?dev.seq:0,
      accepted:!stale&&body.op==='sync'?dev.accepted:[],restored:stale};
  });
}
