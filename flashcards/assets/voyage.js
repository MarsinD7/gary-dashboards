/* Vol.9 · 只记真正展示过的题。档案各自保留最近 30 天的题型和语境。 */
const MAX_DRAWS = 1200;
function recentDraws(raw){
  if(!Array.isArray(raw))return [];
  const today=getTodayKey();
  return raw.slice(-MAX_DRAWS).filter(r=>r && typeof r.id==='string' &&
    typeof r.mode==='string' && typeof r.text==='string' && daysSinceKey(r.date,today)<30);
}
function refreshDeck(){
  if(store.recentDraws.at(-1)?.date!==getTodayKey())store.recentDraws=recentDraws(store.recentDraws);
}
/* Vol.16 · 听过的核心词在各题型间共用间隔，连故事、胶水词里顺带念出的词也算。 */
const EN_REST_DAYS=3;
function englishDeck(){
  const day=getTodayKey();
  const draws=store.recentDraws.concat(session.practiceDraws||[]).filter(r=>r.mode?.startsWith('en:')&&r.date<=day);
  const targets=new Map(),heard=new Map(),names=new Map(),ages=new Map();
  // 例句只对核心词做整词匹配。常用功能词仍能自然地出现在不同句子里。
  for(const {word,id} of GAME_DATA.en.words){
    const name=word.toLowerCase();
    names.set(name,id);
    names.set(name+'s',id);
  }
  if(names.has('dino'))for(const key of ['dinosaur','dinosaurs'])names.set(key,names.get('dino'));
  const mentions=line=>(line.toLowerCase().match(/[a-z]+/g)||[]).map(w=>names.get(w)).filter(Boolean);
  const mark=(map,id,date)=>{
    if(!date||date>day)return;
    if(!ages.has(date))ages.set(date,daysSinceKey(date,day));
    const age=ages.get(date);
    if(age<30 && age<(map.get(id)??Infinity))map.set(id,age);
  };
  // 换手机时还可参考同步过来的复习日期，不上传逐题记录。
  for(const [id,review] of Object.entries(store.awake.reviews))mark(targets,id,review.date);
  for(const [id,weak] of Object.entries(store.weakItems||{}))mark(targets,id,weak?.lastWrongDay);
  for(const r of draws){
    mark(targets,r.id,r.date);
    if(r.mode==='en:story'||r.mode==='en:glue'){
      for(const id of mentions(r.text))mark(heard,id,r.date);
    }
  }
  const ageOf=id=>Math.min(targets.get(id)??Infinity,heard.get(id)??Infinity);
  const overlaps=line=>mentions(line).some(id=>ageOf(id)<=EN_REST_DAYS);
  return {draws,targets,overlaps,
    eligible(pool){
      // 单套闪卡不足时逐天放宽，只回退到当前题型可用的最早一批。
      const gap=Math.min(EN_REST_DAYS+1,Math.max(...pool.map(t=>ageOf(t.id))));
      const available=pool.filter(t=>ageOf(t.id)>=gap);
      if(session.drawMode==='en:glue'||session.drawMode==='en:story'){
        const clear=available.filter(t=>(t.sentences||[t.story,...(t.moreStories||[])]).some(s=>!overlaps(s)));
        if(clear.length)return clear;
      }
      return available;
    },
    heardRecently:word=>ageOf(names.get(word.toLowerCase()))<=EN_REST_DAYS
  };
}
function rotateTargets(pool){
  // 错题优先级和本局去重由 pickWeightedItem 处理。未见过的搭配之间仍按原权重抽。
  const deck=session.enDeck;
  if(deck){
    const unseen=pool.filter(t=>!deck.targets.has(t.id));
    if(unseen.length)return unseen;
  }
  const last=new Map();
  const draws=deck?.draws||store.recentDraws;
  for(const r of draws)if(r.mode===session.drawMode)last.set(r.id,r);
  const fresh=pool.filter(t=>!last.has(t.id));
  if(fresh.length)return fresh;
  const oldest=draws.find(r=>last.get(r.id)===r && pool.some(t=>t.id===r.id));
  return oldest?pool.filter(t=>t.id===oldest.id):pool;
}
function fillText(p){return p.before+p.answer+p.after}
function questionContext(q){
  if(q?.kind==='en_letter')return q.mask;
  return q?.fullWord||q?.fullPhrase||q?.storyTemplate||q?.sentence||q?.answerText||q?.speakText||'';
}
function freshContext(id,options,text=x=>x){
  if(options.length<2)return options[0];
  const wrong=store.weakItems[id];
  const skip=wrong && session.reviewId===id ? wrong.context : '';
  const last=new Map();
  const deck=session.enDeck;
  (deck?.draws||store.recentDraws).forEach((r,i)=>{
    if(r.id!==id)return;
    // 旧版补字母只记整词。旧记录对应的就是原来的第一个空位。
    const oldMask=deck&&session.drawMode==='en:letter'&&r.mode==='en:letter'&&!r.text.includes('_');
    last.set(oldMask?text(options[0]):r.text,i+1);
  });
  if(deck && ['en:story','en:glue'].includes(session.drawMode)){
    const fresh=options.filter(x=>!deck.overlaps(text(x)));
    if(fresh.length)options=fresh;
  }
  // 拼词、按顺序组词和听音选词共用同一份记录。
  const score=x=>text(x)===skip ? Infinity : (last.get(text(x))||0);
  return shuffle(options).sort((a,b)=>score(a)-score(b))[0];
}
function rememberDraw(q){
  const date=getTodayKey();
  const draw={date,mode:session.drawMode,id:q.itemId,text:questionContext(q)};
  if(practiceOnly()){
    // 只在本次打开期间轮换，再练不写存档、学习记录和云端。
    if(q.lang==='en')session.practiceDraws=[...(session.practiceDraws||[]),draw].slice(-120);
    return;
  }
  store.recentDraws.push(draw);
  if(store.recentDraws.length>MAX_DRAWS)store.recentDraws.shift();
  saveStore();
}

/* Vol.13 · 两章八座岛。地图随首胜进度同步，家庭收藏另行审核。 */
const WORLDS=[
  {name:'迷雾森林',short:'森林',guard:'golem',intro:'forestKing'},
  {name:'熔岩火山',short:'火山',guard:'dragon',intro:'lavaKing'},
  {name:'深海王国',short:'深海',guard:'octopus',intro:'oceanKing'},
  {name:'冰雪大陆',short:'冰雪',guard:'yeti',intro:'iceKing'},
  {name:'天空城',short:'天空',guard:'griffin',intro:'guide0'},
  {name:'机械都市',short:'机械',guard:'rhino',intro:'guide0'},
  {name:'海底遗迹',short:'遗迹',guard:'manta',intro:'guide0'},
  {name:'星空之城',short:'星空',guard:'tempest',intro:'stormKing'}
];
const STORM={id:'tempest',zhName:'凋零风暴王'};
const FINAL_GATE=WORLDS.length*5;
const worldFor=n=>Math.floor((n-1)/5);
function voyageState(raw){
  const v=raw||{};
  return {cleared:Number.isInteger(v.cleared)?Math.max(0,Math.min(FINAL_GATE,v.cleared)):0,
    clearedOn:validDay(v.clearedOn)?v.clearedOn:v.zh&&v.en&&validDay(v.date)?v.date:'',
    buddy:v.buddy||null,build:v.build||null,storm:v.storm===true,
    pets:[0,1].filter(i=>v.pets?.includes?.(i)),pet:v.pet===1?1:0};
}
function todaysQuest(){
  const v=store.voyage,day=getTodayKey(),lit=v.clearedOn===day;
  const {subjects,left}=dailyProgress(day);
  return {subjects,left,stage:Math.max(1,Math.min(FINAL_GATE,v.cleared+(lit?0:1)))};
}
function voyageWon(day){
  const v=store.voyage;
  session.advanced=session.newStamp&&v.clearedOn!==day&&v.cleared<FINAL_GATE;
  if(session.advanced){v.cleared++;v.clearedOn=day}
  saveCompanions();
}
function saveCompanions(){
  const v=store.voyage;
  if(isRescue()){
    const pet=session.rescue.buddy;
    if([0,1].includes(pet)&&!v.pets.includes(pet)){v.pets.push(pet);v.pet=pet}
  }
}
function questNote(){
  const {left,stage}=todaysQuest();
  if(store.voyage.cleared===FINAL_GATE)return '八个世界全亮啦！挑一关再玩吧。';
  if(!left.length)return '第 '+stage+' 关已点亮，明天到第 '+(stage+1)+' 关';
  return '第 '+stage+' 关 · 今日通关 '+(SUBJECTS.length-left.length)+' / '+SUBJECTS.length+' 科';
}
function guardian(index){
  const {guard}=WORLDS[index];
  return guard==='tempest'?STORM:extraPal(guard)||getMonsterById(guard+'__lego');
}
function opponentId(){return session.battle.storm?STORM.id:session.battle.elite||session.battle.monsterId}
function opponent(){return session.battle.storm?STORM:extraPal(session.battle.elite)||getMonsterById(session.battle.monsterId)}
function prepareDuel(q){
  const b=session.battle;
  const review=!!q.itemId&&session.reviewId===q.itemId;
  const rival=review&&store.weakItems[q.itemId]?.opponent;
  if(!b.stage){
    b.stage=session.visit||todaysQuest().stage;
    const i=worldFor(b.stage);
    b.storm=b.stage===FINAL_GATE;
    if(b.stage%5===0){
      const {guard,intro}=WORLDS[i];
      if(extraPal(guard))b.elite=guard;
      else if(!b.storm){
        const forms=VOXEL_MONSTERS.filter(m=>m.speciesId===guard);
        b.monsterId=(forms.find(m=>!store.defeatedMonsters.includes(m.id))||shuffle(forms)[0]).id;
      }
      q.intro=intro;
    }else if(VOXEL_MONSTERS.some(m=>m.id===rival)){
      b.monsterId=rival;
    }
  }
  if(review){
    q.rematch=true;
    if(!q.intro)q.intro='rematch';
    if(rival && rival!==opponentId() && VOXEL_MONSTERS.some(m=>m.id===rival))
      q.visitor=rival;
  }
  if(b.transform){q.intro='stormChange';b.transform=false}
}
function tempestArt(armored=false){
  return `<img class="storm-art" alt="" src="${islandUrl(armored?'tempest.webp':'storm.webp')}">`;
}
function buddyArt(id){
  const pal=extraPal(id);
  return id===STORM.id?tempestArt():pal?tile('awakening',pal.art):artForSprite('mon_'+id);
}
function currentBuddy(){
  const v=store.voyage;
  if(v.buddy===STORM.id && v.storm)return STORM.id;
  if(extraPal(v.buddy)&&store.awake.found[v.buddy])return v.buddy;
  if(store.defeatedMonsters.includes(v.buddy))return v.buddy;
  return null;
}
function recruit(){
  if(session.practiceWin)return;
  if(session.battle.storm&&!store.voyage.storm){startMovie(true);return}
  store.voyage.buddy=opponentId();
  saveStore();
  SoundFX.brickSnap();
  el('btnRecruit').textContent='已加入队伍 ✓';
  cue('withPal');
}
function showQuestWin(){
  const b=session.battle;
  // 结算徽记和最后一击都用第三题学习的技能，英雄和伙伴只做动作。
  const move=isBattleGame()&&MOVES[b.skill];
  el('winMove').hidden=!move;
  el('winMove').className=move?'move '+b.skill:'';
  el('winMove').innerHTML=move?skillIcon(b.skill)+'最后一击 · '+moveName(b.skill,b.rank):'';
  el('btnRecruit').hidden=!isBattleGame()||session.practiceWin||
    (!!store.cloudLink&&!b.elite&&!b.storm&&!store.defeatedMonsters.includes(b.monsterId));
  if(isBattleGame()){
    el('btnRecruit').textContent=currentBuddy()===opponentId()?'已加入队伍 ✓':'带它出战 ＋';
    if(b.storm||b.elite)el('winFlip').hidden=true;
  }
  const preview=isTestProfile()&&isBattleGame()&&b.stage>todaysQuest().stage;
  el('questMsg').innerHTML=preview?'家长试玩 · 第 '+b.stage+' 关':storyReward()+storyProgress();
}
function paintVoyage(){
  const {stage}=todaysQuest();
  el('homeMap').innerHTML=`<i class="${worldClass(worldFor(stage))}"></i>${stage===FINAL_GATE?'挑战风暴王':'冒险地图'} <em>${stage}</em>`;
  el('homeBase').innerHTML=(store.awake.eggs?tile('awakening',7):tile('rescue',3))+'我的基地'+(store.awake.eggs?'<em>孵蛋</em>':'');
  el('testFinal').hidden=!isTestProfile();
}

/* 地图与基地共用一个全屏面板，回到游戏时保留题面和答题进度。 */
let selectedGate=1,baseTab='monsters';
const canVisit=n=>Number.isInteger(n)&&n>=1&&n<=FINAL_GATE&&(n<=todaysQuest().stage||isTestProfile());
function openVoyage(base=false,gate=todaysQuest().stage,page='home'){
  SoundFX.unlock();
  basePage=page;
  selectedGate=gate;
  openPanel('voyageOverlay');
  if(base){drawBase();cue('baseTour')}
  else{drawMap();cue('voyageStart')}
}
function drawVoyage(title,scene,controls,base){
  el('voyageSheet').dataset.room=base?basePage:'map';
  el('voyageSheet').innerHTML=`<header>
      <button data-view="map" aria-pressed="${!base}" ${session.locked?'hidden':''}>冒险地图</button>
      <button data-view="base" aria-pressed="${base}">我的基地</button>
      <button data-view="close" aria-label="返回">✕</button></header>
    ${base?atelierNav():''}
    <div class="voyage-body">
      <div class="voyage-scene ${base?'base-scene':''}">${scene}<strong>${title}</strong></div>
      <div class="voyage-controls">${controls}</div>
    </div>`;
}
function drawMap(){
  const i=worldFor(selectedGate),v=store.voyage,w=WORLDS[i],guard=guardian(i),today=todaysQuest();
  const n=selectedGate,locked=!canVisit(n),preview=isTestProfile()&&n>today.stage;
  const car=store.unlockedCars.includes(store.equippedCarId)?store.equippedCarId:null;
  const points=[[10,74],[29,53],[48,68],[66,48],[87,67]];
  const path=points.map(([x,y],j)=>{
    const id=i*5+j+1,done=id<=v.cleared,here=id===n;
    return `<button data-gate="${id}" class="gate ${done?'done':''}" style="left:${x}%;top:${y}%"
      aria-label="第 ${id} 关${done?'已点亮':''}" aria-pressed="${here}" ${canVisit(id)?'':'disabled'}>
      ${here&&!locked?`<span class="traveler">${car?tunedCar(car):tile('heroes',heroIndex())}</span>`:''}
      ${id}</button>`;
  }).join('');
  const scene=`<div class="${worldClass(i)}"></div>
    ${locked||preview?'':questLandmarks(today.subjects)}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.join(' ')}"/><polyline points="${points.join(' ')}"/></svg>
    <span class="map-boss ${n%5===0&&!locked?'awaken':''}">${buddyArt(guard.id)}</span>${path}
    <div class="boss-caption">第 ${5*(i+1)} 关 · ${plainName(guard)}</div>`;
  const chapter=Math.floor(i/4),start=chapter*4;
  const chapters=['第一章 · 启航','第二章 · 追星'].map((title,j)=>{
    const zone=cap(worldFor(today.stage),j*4,j*4+3);
    return `<button data-zone="${zone}" aria-pressed="${chapter===j}">${title}</button>`;
  }).join('');
  const tabs=WORLDS.slice(start,start+4).map((r,j)=>`<button data-zone="${start+j}" aria-pressed="${i===start+j}">
    <span class="${worldClass(start+j)}"></span>${r.short}</button>`).join('');
  const label=preview?'家长试玩':'第 '+n+' 关';
  const buttons=locked?`<button class="to-today" data-gate="${today.stage}">回到第 ${today.stage} 关 ›</button>`:
    SUBJECTS.map(lang=>`<button data-duel="${lang}">${SUBJECT_NAMES[lang]}${today.subjects[lang]&&!preview?' ✓':''}<small>${practiceOnly(getTodayKey(),lang,n)?'练习 · 不存档':label} ›</small></button>`).join('');
  drawVoyage(w.name,scene,`<div class="quest-tabs chapters">${chapters}</div><div class="quest-tabs zones">${tabs}</div>
    <div class="quest-count"><b>点亮 ${v.cleared} / ${FINAL_GATE}</b><span>${preview?'家长测试 · 独立存档':locked?'先点亮前面的关卡':questNote()}</span></div>
    <div class="quest-actions">${buttons}</div>
    ${preview||locked?'':storyProgress()}
    <small>每天每科只记首次通关。集齐三科，点亮一关。</small>`,false);
}
const plainName=x=>x.zhName.replace(/^[^一-龥]+/,'');
const SHELVES={
  monsters:['伙伴','打败怪兽，就能带它一起出战。','暂时休息'],
  builds:['积木','搭好一座积木，就能摆进基地。','收好积木'],
  cars:['赛车','赢得赛车，开着它去看地图吧！','随机出战'],
  gems:['宝石','挖到一颗宝石，给英雄的武器附魔。','取下宝石'],
  badges:['徽章','完成一局数学，赢得一枚徽章。','收好徽章'],
  pets:['恐龙','去救援里送宝宝回家，它就会留在这里。','']
};
function shelfItems(k){
  const v=store.voyage;
  if(k==='badges')return store.math.badges.map(id=>({id,name:MATH_NAMES[id]+'徽章',art:mathMedal(id)}));
  if(k==='pets')return v.pets.map(i=>({id:String(i),name:['大牙','角角'][i],art:tile('rescue',i)}));
  const [catalog,owned]=albums()[k];
  const items=catalog.filter(item=>owned.includes(item.id));
  if(k==='monsters'){
    if(v.storm)items.unshift(STORM);
    items.unshift(...NEW_PALS.filter(p=>store.awake.found[p.id]));
  }
  return items.map(item=>({id:item.id,name:plainName(item)+(item.style?(' · '+(item.style==='mc'?'像素':'拼装')):''),
    art:k==='monsters'?palArt(item.id):k==='cars'?tunedCar(item.id):artForSprite(({gems:'gem',builds:'build'})[k]+'_'+item.id)}));
}
function drawBase(){
  if(basePage!=='home')return drawWorkshop();
  const v=store.voyage;
  const chosen={badges:store.math.worn,monsters:currentBuddy(),builds:v.build,cars:store.equippedCarId,gems:store.equippedGemId,pets:String(v.pet)};
  let shelf='',scene=`${homeGarden(false)}<span class="base-hero">${tile('heroes',heroIndex())}</span>`;
  for(const key of Object.keys(SHELVES)){
    const items=shelfItems(key),active=items.find(x=>x.id===chosen[key]);
    if(active)scene+=`<button class="base-piece ${key}" data-shelf="${key}" aria-label="更换${active.name}">${active.art}</button>`;
    if(key!==baseTab)continue;
    const [,help,remove]=SHELVES[key];
    if(!items.length){shelf=`<p>${help}</p>`;continue}
    const picks=items.map(x=>`<button data-equip="${x.id}" aria-pressed="${active===x}" aria-label="${x.name}，已点亮">${x.art}<small>${x.name}</small></button>`);
    if(active&&remove)picks.unshift(`<button data-equip="">${remove}</button>`);
    shelf=picks.join('');
  }
  const tabs=Object.entries(SHELVES).map(([key,[name]])=>`<button data-shelf="${key}" aria-pressed="${baseTab===key}">${name}</button>`).join('');
  drawVoyage(HEROES[heroIndex()].name+'的小窝',scene,`<div class="quest-tabs">${tabs}</div>
    <div class="shelf">${shelf}</div><small>点选已获得的收藏，布置基地和出战队伍。</small>`,true);
}
function equipBase(id){
  if(id&&!shelfItems(baseTab).some(x=>x.id===id))return;
  const v=store.voyage;
  if(baseTab==='monsters')v.buddy=id||null;
  if(baseTab==='badges')store.math.worn=id||null;
  if(baseTab==='builds')v.build=id||null;
  if(baseTab==='cars'){
    store.equippedCarId=id||null;
    session.race.carId=id||session.race.rewardCarId;
  }
  if(baseTab==='gems')store.equippedGemId=id||null;
  if(baseTab==='pets'&&id)v.pet=Number(id);
  saveStore();
  SoundFX.brickSnap();
  if(id&&baseTab==='monsters')cue('withPal');
  if(id&&baseTab==='pets')cue('petDino');
  const left=el('voyageSheet').querySelector('.shelf').scrollLeft;
  drawBase();
  el('voyageSheet').querySelector('.shelf').scrollLeft=left;
}
function embark(n,lang){
  if(session.locked||!canVisit(n))return;
  leaveCup();
  session.visit=n;
  hidePanel('voyageOverlay');
  begin(lang);
}
function alignDuel(){
  const b=session.battle;
  if(b.stage&&b.stage!==(session.visit||todaysQuest().stage)){
    resetBattleWithNewMonster();
    session.usedIds.clear();
    delete session.budgets.battle;
  }
}
function bindVoyage(){
  bindWorkshop();
  document.documentElement.style.setProperty('--worlds','url("'+islandUrl('worlds.webp')+'")');
  el('btnRecruit').onclick=recruit;
  el('homeMap').onclick=()=>openVoyage();
  el('testFinal').onclick=()=>{if(isTestProfile())openVoyage(false,FINAL_GATE)};
  el('homeBase').onclick=()=>openVoyage(true);
  el('btnBuddy').onclick=()=>{baseTab='monsters';openVoyage(true)};
  el('voyageSheet').onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled||atelierClick(btn))return;
    const {view,gate,zone,duel,shelf,equip}=btn.dataset;
    if(view==='close'){
      hidePanel('voyageOverlay');
      SpeechFX.stop();
      renderBattleArena();
      renderRaceArena();
      if(el('celebrateOverlay').classList.contains('open')&&isBattleGame()&&(!session.battle.storm||store.voyage.storm)){
        el('btnRecruit').textContent=currentBuddy()===opponentId()?'已加入队伍 ✓':'带它出战 ＋';
      }
      if(session.started&&!session.locked)speakQuestion(session.currentQ);
    }
    if(view==='base'){basePage='home';drawBase();cue('baseTour')}
    if(view==='map')drawMap();
    if(shelf){baseTab=shelf;drawBase()}
    if(equip!==undefined)equipBase(equip);
    if(gate&&canVisit(+gate)){selectedGate=+gate;drawMap();SoundFX.brickSnap()}
    if(zone!==undefined){
      const start=+zone*5+1;
      selectedGate=Math.max(start,Math.min(todaysQuest().stage,start+4));
      drawMap();SoundFX.click();
    }
    if(duel)embark(selectedGate,duel);
  };
}

/* 第三击学会一个绝招，第六击亲自释放。两个按钮都在答题锁内，只结算一次。 */
const MOVES={
  fire:{name:'火焰冲击',effect:'dragon',path:'M30 4C34 22 52 25 52 41A22 22 0 0 1 8 41Q8 31 18 23L19 35Q30 24 30 4Z M30 35Q16 53 30 58Q44 53 30 35Z'},
  frost:{name:'冰冻射线',effect:'beam',path:'M28 3H36V14L45 9L49 15L36 23V27L40 29L53 21L57 28L49 32L57 37L53 44L40 36L36 38V42L49 50L45 56L36 51V62H28V51L19 56L15 50L28 42V38L24 36L11 44L7 37L15 32L7 28L11 21L24 29L28 27V23L15 15L19 9L28 14Z'},
  spark:{name:'闪电风暴',effect:'thunder',path:'M33 3H54L36 26H55L17 62L26 37H9Z'}
};
function skillIcon(id){
  return `<svg viewBox="0 0 64 66" aria-hidden="true"><path fill-rule="evenodd" d="${MOVES[id].path}"/></svg>`;
}
function offerSkill(hit,cast){
  const b=session.battle,final=hit===6;
  const choices=final&&MOVES[b.skill]?[b.skill]:Object.keys(MOVES);
  if(final){b.castPal=currentBuddy();b.castRank=palRank(b.castPal)}
  el('skillTitle').textContent=final?'最后一击，毛裤来！':'能量满啦，学个绝招！';
  el('skillHint').textContent=final?(b.castPal&&b.castRank===2?'伙伴合击 · '+palTale(b.castPal)[2]:'打败'+plainName(opponent())+'！'):'第 3 题答对啦 · 选一个试试';
  const wrap=el('skillList');
  wrap.innerHTML=choices.map(id=>`<button class="move ${id}" data-cast="${id}">
    <span>${skillIcon(id)}</span>${final?'释放':''}${moveName(id,final?b.rank:moveRank(id))}</button>`).join('');
  wrap.onclick=e=>{
    const btn=e.target.closest('[data-cast]');
    if(!btn||session.battle!==b||!session.locked||b.qCount!==hit-1)return;
    wrap.onclick=null;
    b.skill=btn.dataset.cast;
    if(!final)b.rank=moveRank(b.skill);
    hidePanel('skillOverlay');
    SpeechFX.stop();
    cast(b.skill);
  };
  openPanel('skillOverlay');
  cue(final?'finalStrike':'chooseSkill');
}
function paintDuel(b){
  const id=currentBuddy(),q=session.currentQ;
  const i=worldFor(b.stage||1),stage=el('battleArenaCard').querySelector('.battle-stage');
  const mon=opponent();
  const changed=b.storm&&b.qCount>=3;
  stage.classList.toggle('storm-stage',!!b.storm);
  el('battleSky').className=worldClass(i);
  el('battleSky').hidden=!b.stage;
  el('btnBuddy').innerHTML=id?buddyArt(id)+'伙伴':'＋伙伴';
  el('battleBuddy').innerHTML=id?palArt(id):'';
  el('battleBuddy').hidden=!id;
  el('battleGuest').innerHTML=q?.visitor?buddyArt(q.visitor):'';
  el('battleGuest').hidden=!q?.visitor;
  el('battleMonsterName').textContent=plainName(mon);
  el('heroSvgWrap').insertAdjacentHTML('beforeend',store.math.worn?mathMedal(store.math.worn):'');
  el('monsterSvgWrap').setAttribute('aria-label',b.storm||b.elite?'查看冒险地图':'查看怪兽图鉴');
  el('battleMonsterStyle').textContent=PHASE_TEXT[duelPhase(b)]||(q?.rematch?'复仇战':(b.stage||1)+' 关 · '+WORLDS[i].name);
  el('battleMonsterStyle').className='style-tag voyage-tag';
  el('monsterSvgWrap').dataset.species=b.storm?'storm':b.elite||mon.speciesId;
  if(b.storm){
    el('monsterSvgWrap').innerHTML=`<span class="cyclone ${changed?'charged':''}">
        <i></i><i></i>${tempestArt(changed)}<b></b></span>`;
  }
  paintGuardian(b,mon);
  el('knownSkill').innerHTML=b.skill?skillIcon(b.skill):'';
  el('knownSkill').className=b.skill?'move '+b.skill:'';
}
function playMove(b,final){
  const id=b.skill;
  const layer=el('battleFxLayer');
  layer.classList.toggle('frozen',id==='frost'&&b.qCount%3===0);
  if(currentBuddy()&&(b.qCount%3===2||final)){
    el('battleBuddy').animate?.([{transform:'translate(0,0)'},{transform:'translate(115%,-35%) scale(1.3) rotate(-12deg)'},{transform:'translate(0,0)'}],{duration:740});
    layer.insertAdjacentHTML('beforeend','<span class="assist-star">✦</span>');
  }
  if(b.qCount%3!==0)return;
  layer.insertAdjacentHTML('beforeend',`<span class="burst move ${id}">${skillIcon(id)}</span>`);
  empoweredFx(b,final);
  if(!final&&b.storm)b.transform=true;
}
function resolveBattleAttack(sourceEl,celebrationSpeech,skill){
  const b=session.battle;
  const tier=b.qCount%3+1;
  b.monsterHp=Math.max(0,b.monsterHp-tier);
  b.combo=tier%3;
  b.qCount++;
  const victory=b.qCount===6;
  let stars=0;
  if(victory){
    stars=BATTLE_CONFIG.winStars+(b.heroHp>=BATTLE_CONFIG.heroMaxHp&&(!isMath()||!challenge().miss)?BATTLE_CONFIG.flawlessBonus:0);
    if(stampWin(stars))animateStarToChest(sourceEl);
  }
  if(skill){
    const fx=MOVES[skill].effect;
    SoundFX.atkUlt(fx);
    triggerBattleFx('atk3',victory,fx);
    Confetti.launch(false,48);
    // 进阶招式用对应的攻击音效，避免播报初阶招式名。
    celebrationSpeech=b.rank?null:{text:guideLines[skill+'Move'],lang:'zh'};
  }else{
    if(tier===1)SoundFX.atkNormal();else SoundFX.atkSkill();
    triggerBattleFx('atk'+tier,false);
  }
  renderShellChrome();
  renderBattleArena();
  playMove(b,victory);
  afterAnswer(celebrationSpeech,skill?1500:1300,()=>{
    if(victory)openBattleWinModal(stars);
    else nextQuestion(true);
  });
}
