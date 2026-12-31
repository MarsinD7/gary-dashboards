import test from 'node:test';
import assert from 'node:assert/strict';
import {manageIsland,joinIsland,playIsland,playExpedition,islandDay} from './island-save.mjs';
import {albums, mergeAlbum} from './island-catalog.mjs';
import * as review from './flashcards.mjs';

test('standalone cloud save and review use the same 100 game IDs and merge dates',()=>{
  assert.equal(new Set(Object.values(albums).flat()).size,100);
  assert.deepEqual(albums,review.albums);
  const all=Object.fromEntries(Object.entries(albums).map(([wing,ids])=>
    [wing,Object.fromEntries(ids.map(id=>[id,'08-12']))]));
  const first={gems:{[albums.gems[0]]:'01-01'}};
  for(const merge of [mergeAlbum,review.mergeAlbum]){
    assert.deepEqual(merge(first,all),{...all,gems:{...all.gems,...first.gems}});
    assert.throws(()=>merge(first,{cars:{unknown:'01-01'}}),{status:400});
  }
});

const now=Date.parse('2026-12-30T10:12:00+08:00'),today='2026-12-30',day=86400000;
const owner={uid:'parent',provider:'google.com',authTime:now/1000};
function memory(){
  const docs=new Map();
  function collection(path){return {doc:k=>({path:path+'/'+k,collection:n=>collection(path+'/'+k+'/'+n)})}}
  let queue=Promise.resolve();
  const db={collection,runTransaction(fn){
    const p=queue.then(async()=>{
      const writes=new Map();
      const result=await fn({
        get:({path})=>{assert.equal(writes.size,0);return {data:()=>structuredClone(docs.get(path))}},
        set:({path},v)=>writes.set(path,structuredClone(v)),delete:({path})=>writes.set(path,null)
      });
      for(const [p,x] of writes)x?docs.set(p,x):docs.delete(p);
      return structuredClone(result);
    });
    queue=p.catch(()=>{});
    return p;
  }};
  return {db,docs};
}
function progress(){
  return {
    stars:28,coins:0,hero:2,
    voyage:{cleared:1,clearedOn:'2026-12-29',buddy:'foxkit',pets:[0]},
    stamps:{date:'2026-12-29',days:['2026-12-28','2026-12-29'],pending:0,finished:'',subjects:{zh:'normal',en:'normal',math:'normal'}},
    awake:{moves:{spark:1},pals:{},found:{foxkit:'2026-12-29'},eggs:0,reviews:{},garage:{},layout:[{key:'star',x:30,y:50,size:22}]},
    story:{trends:{},track:1},math:{skills:{},badges:['add']},weakItems:{en_01:{count:2,wrongDates:[]}},mistakes:{},
    masteryStats:{glue_so:{policy:2,streak:2}},prefs:{private:'secret-authority'},unlockedCars:['trophy']
  };
}
async function setup(data=progress()){
  const {db,docs}=memory();
  const admin=(op,args={},date=now,user=owner)=>manageIsland(db,{...user,authTime:user.authTime+(date-now)/1000},{op,profile:'kid',...args},date);
  const first=await admin('bind',{seed:data});
  const second=async()=>joinIsland(db,{code:(await admin('invite')).code},now);
  const play=(d,body={},time=now)=>playIsland(db,'Island '+d.secret,{op:'get',epoch:d.epoch,...body},time);
  const push=(d,wins={},args={},time=now)=>{
    const prizes=Object.fromEntries(Object.entries(wins).map(([day,row])=>[day,Object.fromEntries(
      Object.keys(row).map(k=>[k,{game:'build',stars:6,card:{wing:'builds',id:'rocket__mc',date:day.slice(5)}}]))]));
    return play(d,{op:'sync',seq:(d.seq||0)+1,request:'test1',wins,prizes,after:d.state,before:d.state,...args},time);
  };
  return {docs,db,admin,first,second,play,push};
}
const full={zh:'normal',en:'hard',math:'normal'},pro={zh:'hard',en:'hard',math:'hard'};

test('owner initializes exactly once, guest gets only approved album and cannot mint rewards',async()=>{
  const {first,admin,second,push,docs,db}=await setup();
  assert.equal(first.state.voyage.cleared,1);
  assert.deepEqual(first.state.stamps.days,['2026-12-28','2026-12-29']);
  assert.equal(first.state.awake.moves.spark,1);
  assert.equal(first.state.awake.layout[0].key,'star');
  assert.equal(first.state.weakItems.en_01.count,2);
  assert.equal(first.state.masteryStats.glue_so.streak,2);
  assert.ok(!JSON.stringify(first.state).includes('secret-authority'));
  await assert.rejects(admin('bind',{seed:progress()}),{status:409});
  await assert.rejects(admin('bind',{profile:'test'}),{status:400});
  await assert.rejects(admin('invite',{},now,{...owner,authTime:0}),{status:403});
  await assert.rejects(admin('invite',{},now,{...owner,provider:'password'}),{status:403});
  await assert.rejects(manageIsland(db,{uid:'wrong',authTime:now/1000,provider:'google.com'},{op:'bind',profile:'kid'},now),{status:409});
  docs.set('flashcardAlbums/parent',{album:{cars:{phoenix:'12-29'}}});
  const guest=await second();
  assert.deepEqual(guest.state,first.state);
  assert.equal(guest.own,false);
  assert.deepEqual(guest.album.cars,{phoenix:'12-29'});
  const result=await push(guest,{}, {after:{...guest.state,voyage:{cleared:40},coins:100,stamps:{days:['2026-12-30'],pending:20},unlockedCars:['fake']}});
  assert.equal(result.state.voyage.cleared,1);
  assert.equal(result.state.stamps.pending+result.state.coins,0);
  assert.equal(result.state.unlockedCars,undefined);
  assert.equal(JSON.stringify([...docs]).includes(first.secret),false);
  assert.equal(JSON.stringify([...docs]).includes(guest.secret),false);
});

test('single-use invitations expire, rotate and revoke without touching the other device',async()=>{
  const {admin,db,first,play}=await setup();
  const invite=async()=> (await admin('invite')).code;
  const expired=await invite();
  await assert.rejects(joinIsland(db,{code:expired},now+600000),{status:401});
  const old=await invite(),code=await invite();
  await assert.rejects(joinIsland(db,{code:old},now),{status:401});
  const joins=await Promise.allSettled([1,2].map(()=>joinIsland(db,{code},now)));
  assert.deepEqual(joins.map(j=>j.status),['fulfilled','rejected']);
  const guest=joins[0].value;
  assert.equal((await admin('status')).devices.length,2);
  await assert.rejects(play(guest,{op:'claim'}),{status:400});
  await assert.rejects(playIsland(db,'Bearer '+guest.secret,{op:'get'}),{status:401});
  await admin('revoke',{device:guest.device});
  await assert.rejects(play(guest),{status:401});
  assert.equal((await play(first)).state.voyage.cleared,1);
});

test('Singapore date, split devices and offline retries produce one light, egg and physical coin',async()=>{
  const {first,second,admin,play,push}=await setup();
  assert.equal(islandDay(Date.parse('2026-12-29T16:00:00Z')),today);
  const guest=await second();
  const zh=await push(first,{[today]:{zh:'normal'}});
  assert.equal(zh.state.stamps.pending,0);
  const other=await push(guest,{[today]:{en:'hard',math:'normal'}});
  const retry=await push(guest,{[today]:{en:'hard',math:'normal'}});
  assert.deepEqual(retry,other);
  assert.equal(other.state.stamps.pending,1);
  assert.equal(other.state.voyage.cleared,2);
  assert.equal(other.state.awake.eggs,1);
  assert.equal(other.state.story.digs,3);
  assert.equal(other.state.stars,46);
  const dup=await push({...first,...zh},{[today]:pro});
  assert.equal(dup.state.stars,46);
  assert.deepEqual(dup.accepted,[]);
  assert.deepEqual(dup.state.stamps.subjects,full);
  assert.equal(dup.state.stamps.pending,1);
  assert.equal(dup.state.awake.eggs,1);
  const result=await admin('claim',{rev:dup.rev,coins:0});
  assert.equal(result.coins,1);
  await assert.rejects(admin('claim',{rev:dup.rev,coins:0}),{status:409});
  const synced=await play(guest);
  assert.equal(synced.state.coins,1);
  assert.equal(synced.state.stamps.pending,0);
  await assert.rejects(push(first,{[today]:full},{request:'other'}),{status:409});
  await assert.rejects(push({...guest,...synced},{'2027-01-01':full}),{status:400});
  await assert.rejects(push({...guest,...synced},{'2026-12-29':full}),{status:400});
  await assert.rejects(push({...guest,...synced},{[today]:{zh:'yes'}}),{status:400});
});

test('late days and concurrent changes survive, but later Pro replays never upgrade the original win',async()=>{
  const data=progress();
  data.stamps.days=[];
  const {first,second,push}=await setup(data);
  const guest=await second();
  const after=structuredClone(first.state);
  after.awake.night=true;after.story.found=[0];
  delete after.weakItems.en_01;
  const a=await push(first,{'2026-12-31':full},{after},now+day);
  const b=structuredClone(guest.state);
  b.awake.garage.phoenix=[1,2,1,0];
  const out=await push(guest,{[today]:full},{after:b},now+day);
  assert.equal(a.state.voyage.cleared,2);
  assert.deepEqual(out.state.stamps.days,[today,'2026-12-31']);
  assert.equal(out.state.voyage.cleared,3);
  assert.equal(out.state.voyage.clearedOn,'2026-12-31');
  assert.equal(out.state.awake.night,true);
  assert.deepEqual(out.state.awake.garage.phoenix,[1,2,1,0]);
  assert.deepEqual(out.state.weakItems,{});
  const proWin=await push({...guest,...out},{[today]:pro},{},now+day);
  assert.equal(proWin.state.stamps.pending,0);
  assert.deepEqual(proWin.state.stamps.days,[today,'2026-12-31']);
});

test('only one device gets the local card, plus first-win battle, pet, stars and math rewards',async()=>{
  const {first,second,push,docs}=await setup();
  const guest=await second();
  const battle={game:'battle',stars:8,move:'fire',pal:'foxkit',card:{wing:'monsters',id:'dragon__mc',date:'12-30'}};
  const prizes={[today]:{zh:battle,math:{game:'guard',stars:6,badge:'grid'}}};
  const wins={[today]:{zh:'normal',math:'hard'}};
  const [a,b]=await Promise.all([push(first,wins,{prizes}),push(guest,{[today]:pro},{prizes:{[today]:{
    zh:{...battle,move:'spark'},math:{game:'guard',stars:6,badge:'sub'},en:{game:'rescue',pet:1,stars:6}}}})]);
  assert.deepEqual(a.accepted,[today+'/zh',today+'/math']);
  assert.deepEqual(b.accepted,[today+'/en']);
  assert.deepEqual(b.state.awake.moves,{spark:1,fire:1});
  assert.equal(b.state.awake.pals.foxkit,1);
  assert.deepEqual(b.state.voyage.pets,[0,1]);
  assert.deepEqual(b.state.math.badges,['add','grid']);
  assert.equal(b.state.stars,48);
  assert.deepEqual(b.album.monsters,{});
  assert.ok(!docs.has('flashcardAlbums/parent'));
  const tampered=structuredClone(b.state);
  Object.assign(tampered,{stars:90000,coins:100});
  tampered.awake.moves.spark=5;tampered.story.cups=700;
  tampered.math.badges.push('sub');tampered.voyage.storm=true;
  const c=await push({...guest,...b},{},{after:tampered});
  assert.deepEqual(c.state,b.state);
});

test('existing same-day wins survive binding, future or pre-pairing days and forged rewards are rejected',async()=>{
  const seed=progress();
  Object.assign(seed.stamps,{date:today,subjects:{zh:'normal'}});
  const {admin,first,db,push}=await setup(seed);
  const a=await push(first,{[today]:pro});
  assert.equal(a.state.stamps.subjects.zh,'normal');
  assert.deepEqual(a.accepted,[today+'/en',today+'/math']);
  const invite=await admin('invite',{},now+day);
  const guest=await joinIsland(db,{code:invite.code},now+day);
  await assert.rejects(push(guest,{[today]:pro},{},now+day),{status:400});
  const d=islandDay(now+day);
  for(const prize of [{game:'mine',stars:9000},{game:'race',stars:6,card:{wing:'gems',id:'star-wand',date:'12-31'}}])
    await assert.rejects(push(guest,{[d]:{zh:'hard'}},{prizes:{[d]:{zh:prize}}},now+day),{status:400});
});

test('retain seven daily backups, never roll back payouts or replay an older epoch',async()=>{
  const {docs,admin,first,second,push,play}=await setup();
  const guest=await second();
  let d=first;
  for(let i=0;i<10;i++){
    const result=await push(d,{[islandDay(now+day*i)]:full},{},now+day*i);
    d={...d,...result};
  }
  const list=await admin('status');
  assert.equal(d.state.voyage.cleared,11);
  assert.equal(list.days.length,7);
  assert.equal([...docs.keys()].filter(k=>k.includes('/days/')).length,7);
  const paid=await admin('claim',{coins:0,rev:list.rev},now+day*9);
  const restored=await admin('restore',{day:list.days[0],rev:paid.rev},now+day*9);
  assert.equal(restored.cleared,5);
  const old=await push(guest,{[today]:full},{},now+day*9);
  assert.equal(old.restored,true);
  assert.equal(old.state.coins,1);
  assert.equal(old.state.voyage.cleared,5);
  assert.equal((await play(first)).epoch,2);
});

test('observation shell is owner-only, fresh, disconnected and read-only',async()=>{
  const {admin,db,docs,play,second}=await setup();
  const device=await second();
  const body={profile:'kid',op:'observe'},before=structuredClone(docs);
  await assert.rejects(manageIsland(db,null,body,now),{status:401});
  await assert.rejects(manageIsland(db,owner,body,now+301000),{status:403});
  await assert.rejects(manageIsland(db,{...owner,provider:'anonymous'},body,now),{status:403});
  await assert.rejects(play(device,body),{status:400});
  assert.deepEqual(await admin('observe'),{ok:true,enabled:false,records:[]});
  assert.deepEqual(docs,before);
});
test('preserve pre-update game through duplicate sync and rotation, without link keys',async()=>{
  const {docs,first,push}=await setup();
  const initial=structuredClone(docs.get('islandSaves/parent').game);
  const key='islandSaves/parent/backups/before-learning-v1';
  const next=await push(first,{[today]:full});
  assert.deepEqual(docs.get(key),{game:initial});
  await push(first,{[today]:full});
  await push({...next,secret:first.secret},{},{request:'test2'},now+day);
  assert.deepEqual(docs.get(key),{game:initial});
});

const point=(n,branch=n>=6?1:null,extra={})=>({
  n,branch,round:0,approach:0,step:0,stage:n===18?'end':n%3?'task':'look',prize:n===18?branch:null,...extra
});
const change=(value,base=0)=>({base,point:value});
const stories=(db,d,body={},date=now)=>playExpedition(db,'Island '+d.secret,{op:'read',schema:1,...body},date);
const relay=(db,d,changes,epoch=1,date=now)=>stories(db,d,{op:'sync',changes,epoch},date);

test('parent opt-in, owner import, separate story rights and revocation on both apps',async()=>{
  const {first,admin,db,second,docs,play}=await setup();
  const guest=await second();
  assert.equal((await stories(db,guest)).enabled,false);
  const home=structuredClone(docs.get('islandSaves/parent'));
  await assert.rejects(playExpedition(db,'',{op:'read',schema:1}),{status:401});
  await assert.rejects(admin('storyOpen',{storyRev:0},now,{...owner,authTime:0}),{status:403});
  for(const op of ['storyOpen','storyPause','storyRestore','invite','claim','leave','observe']){
    await assert.rejects(stories(db,guest,{op}),{status:400});
  }
  const {story}=await admin('storyOpen',{storyRev:0});
  assert.deepEqual(story,{enabled:true,rev:1,days:[],started:0,prizes:0});
  const seed={op:'seed',epoch:1,changes:{station:change(point(9))}};
  await assert.rejects(stories(db,guest,seed),{status:403});
  const imported=await stories(db,first,seed);
  assert.equal(imported.worlds.station.point.n,9);
  assert.deepEqual(await stories(db,first,seed),imported);
  await assert.rejects(stories(db,first,{...seed,changes:{mars:change(point(1))}}),{status:409});
  const other=await stories(db,guest);
  assert.deepEqual(Object.keys(other).sort(),['enabled','epoch','ok','rev','schema','worlds']);
  assert.equal(other.worlds.station.point.n,9);
  assert.deepEqual(docs.get('islandSaves/parent'),home);
  await admin('revoke',{device:guest.device});
  await assert.rejects(stories(db,guest),{status:401});
  await assert.rejects(play(guest),{status:401});
  assert.deepEqual(await stories(db,first),other);
});

test('two journeys merge independently, duplicate deliveries and stale writes preserve branch and keepsake',async()=>{
  const {first,admin,db,second,docs}=await setup();
  const guest=await second();
  await admin('storyOpen',{storyRev:0});
  const a={station:change(point(6,null,{stage:'choice'}))},b={mars:change(point(18,1))};
  const [x,y]=await Promise.all([relay(db,first,a),relay(db,guest,b)]);
  assert.equal(x.rev,2);assert.equal(y.rev,3);
  assert.equal((await relay(db,guest,b)).rev,3);
  const step=await relay(db,first,{station:change(point(7,0),1)});
  const stale=await relay(db,guest,{station:change(point(9,1),1)});
  assert.deepEqual(stale.conflicts,['station']);
  assert.deepEqual(stale.worlds,step.worlds);
  for(const stalePoint of [point(3),point(9,1),point(9,0,{approach:1})]){
    assert.deepEqual((await relay(db,guest,{station:change(stalePoint,2)})).conflicts,['station']);
  }
  const replay=await relay(db,first,{mars:change(point(0,null,{round:1,prize:1}),1)});
  assert.equal(replay.worlds.mars.point.prize,1);
  assert.equal((await admin('status')).story.prizes,1);
  assert.equal(docs.get('islandSaves/parent').game.rev,1);
  assert.equal((await relay(db,guest,{mars:change(point(1,null,{round:1,prize:0}),2)})).rev,replay.rev);
});

test('story data is allowlisted and the original island game, device secrets and study logs stay out',async()=>{
  const {first,admin,db,docs}=await setup();
  await admin('storyOpen',{storyRev:0});
  const before=structuredClone(docs);
  for(const changes of [{},{bogus:change(point(0))},{ship:{point:point(3)}},
    ...[{answer:'x'},{q:{}},{wrong:'x'},{secret:'x'},{n:21},{n:-1},{n:1.1},{step:4},{prize:1},{branch:1},{stage:'won'},{stage:'end'},{stars:10},{round:1}]
      .map(p=>({ocean:change({...point(0),...p})}))]){
    await assert.rejects(relay(db,first,changes),{status:400});
  }
  await assert.rejects(stories(db,first,{profile:'test'}),{status:400});
  await assert.rejects(stories(db,first,{op:'read',schema:0}),{status:400});
  assert.deepEqual(docs,before);
  await relay(db,first,{castle:change(point(0,null,{step:2}))});
  for(const [name,data] of docs)if(name.includes('/adventures/')){
    assert.doesNotMatch(JSON.stringify(data),/secret|stats|cloudLink|observation|notion|album|stamps|coins/i);
  }
});

test('story restore and pause isolate offline clients, preserve seven backups and never restore island rewards',async()=>{
  const {first,admin,db,second,docs}=await setup();
  const guest=await second();
  await admin('storyOpen',{storyRev:0});
  const initial=structuredClone(docs.get('islandSaves/parent'));
  for(let i=1;i<=9;i++)await relay(db,first,{ship:change(point(i),i-1)},1,now+day*i);
  const {story}=await admin('status');
  assert.equal(story.days.length,7);
  assert.equal([...docs.keys()].filter(k=>k.includes('/history/')).length,7);
  await assert.rejects(admin('storyRestore',{storyRev:story.rev-1,day:story.days[0]}),{status:409});
  await admin('storyRestore',{storyRev:story.rev,day:story.days[0]},now+day*10);
  const stale=await relay(db,guest,{ship:change(point(15),9)});
  assert.equal(stale.restored,true);
  assert.equal(stale.worlds.ship.point.n,3);
  assert.equal(docs.get('islandSaves/parent/adventures/v1/safety/before-restore').worlds.ship.point.n,9);
  const off=await admin('storyPause',{storyRev:stale.rev});
  assert.equal((await stories(db,guest)).enabled,false);
  assert.equal((await relay(db,guest,{ship:change(point(4),3)},2)).enabled,false);
  await admin('storyOpen',{storyRev:off.story.rev});
  assert.equal((await relay(db,guest,{ship:change(point(4),3)},2)).restored,true);
  assert.deepEqual(initial,docs.get('islandSaves/parent'));
  await playIsland(db,'Island '+guest.secret,{op:'leave'});
  await assert.rejects(stories(db,guest),{status:401});
});
