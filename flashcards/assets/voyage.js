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
function rotateTargets(pool){
  // 错题优先级和本局去重由 pickWeightedItem 处理。未见过的搭配之间仍按原权重抽。
  const last=new Map();
  for(const r of store.recentDraws)if(r.mode===session.drawMode)last.set(r.id,r);
  const fresh=pool.filter(t=>!last.has(t.id));
  if(fresh.length)return fresh;
  const oldest=store.recentDraws.find(r=>last.get(r.id)===r && pool.some(t=>t.id===r.id));
  return oldest?pool.filter(t=>t.id===oldest.id):pool;
}
function fillText(p){return p.before+p.answer+p.after}
function questionContext(q){
  return q?.fullWord||q?.fullPhrase||q?.storyTemplate||q?.sentence||q?.answerText||q?.speakText||'';
}
function freshContext(id,options,text=x=>x){
  if(options.length<2)return options[0];
  const wrong=store.weakItems[id];
  const skip=wrong && session.reviewId===id ? wrong.context : '';
  const last=new Map();
  store.recentDraws.forEach((r,i)=>{if(r.id===id)last.set(r.text,i+1)});
  // 拼词、按顺序组词和听音选词共用同一份记录。
  const score=x=>text(x)===skip ? Infinity : (last.get(text(x))||0);
  return shuffle(options).sort((a,b)=>score(a)-score(b))[0];
}
function rememberDraw(q){
  const date=getTodayKey();
  store.recentDraws.push({date,mode:session.drawMode,id:q.itemId,text:questionContext(q)});
  if(store.recentDraws.length>MAX_DRAWS)store.recentDraws.shift();
  saveStore();
}

/* Vol.9 · 五座岛。只记本机冒险，不写入金币、印章或家庭收藏。 */
const WORLDS=[
  {name:'迷雾森林',short:'森林',guard:'golem',intro:'forestKing'},
  {name:'熔岩火山',short:'火山',guard:'dragon',intro:'lavaKing'},
  {name:'深海王国',short:'深海',guard:'octopus',intro:'oceanKing'},
  {name:'冰雪大陆',short:'冰雪',guard:'yeti',intro:'iceKing'},
  {name:'星空之城',short:'星空',guard:'tempest',intro:'stormKing'}
];
const STORM={id:'tempest',zhName:'凋零风暴王'};
const FINAL_GATE=WORLDS.length*5;
const worldFor=n=>Math.floor((n-1)/5);
function voyageState(raw){
  const v=raw||{};
  return {cleared:Number.isInteger(v.cleared)?Math.max(0,Math.min(FINAL_GATE,v.cleared)):0,
    date:typeof v.date==='string'?v.date:'',zh:v.zh===true,en:v.en===true,
    buddy:v.buddy||null,build:v.build||null,storm:v.storm===true,
    pets:[0,1].filter(i=>v.pets?.includes?.(i)),pet:v.pet===1?1:0};
}
function todaysQuest(){
  const v=store.voyage,same=v.date===getTodayKey(),zh=same&&v.zh,en=same&&v.en;
  return {zh,en,stage:Math.max(1,Math.min(FINAL_GATE,v.cleared+(zh&&en?0:1)))};
}
function voyageWon(){
  const v=store.voyage,today=getTodayKey(),lang=store.prefs.lang;
  if(v.date!==today)Object.assign(v,{date:today,zh:false,en:false});
  session.advanced=false;
  if(!v[lang]){
    v[lang]=true;
    if(v.zh&&v.en&&v.cleared<FINAL_GATE){v.cleared++;session.advanced=true}
  }
  saveCompanions();
  saveStore();
}
function saveCompanions(){
  const v=store.voyage;
  if(isRescue()){
    const pet=session.rescue.buddy;
    if([0,1].includes(pet)&&!v.pets.includes(pet)){v.pets.push(pet);v.pet=pet}
  }
  if(isBattleGame()&&session.battle.storm)v.storm=true;
}
function questNote(){
  const {zh,en,stage}=todaysQuest();
  if(store.voyage.cleared===FINAL_GATE)return '五个世界全亮啦！挑一关再玩吧。';
  if(zh&&en)return '第 '+stage+' 关已点亮，明天到第 '+(stage+1)+' 关';
  return '第 '+stage+' 关 · '+(zh?'再赢一局英语':en?'再赢一局中文':'今天中文、英语各赢一局');
}
function guardian(index){
  const {guard}=WORLDS[index];
  return guard==='tempest'?STORM:getMonsterById(guard+'__lego');
}
function opponentId(){return session.battle.storm?STORM.id:session.battle.monsterId}
function opponent(){return session.battle.storm?STORM:getMonsterById(session.battle.monsterId)}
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
      if(!b.storm){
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
    if(rival && rival!==opponentId() && (rival===STORM.id||VOXEL_MONSTERS.some(m=>m.id===rival)))
      q.visitor=rival;
  }
  if(b.transform){q.intro='stormChange';b.transform=false}
}
function tempestArt(armored=false){
  return `<img class="storm-art" alt="" src="${islandUrl(armored?'tempest.webp':'storm.webp')}">`;
}
function buddyArt(id){
  return id===STORM.id?tempestArt():artForSprite('mon_'+id);
}
function currentBuddy(){
  const v=store.voyage;
  if(v.buddy===STORM.id && v.storm)return STORM.id;
  if(store.defeatedMonsters.includes(v.buddy))return v.buddy;
  return null;
}
function recruit(){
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
  el('winMove').innerHTML=move?skillIcon(b.skill)+'最后一击 · '+move.name:'';
  el('btnRecruit').hidden=!isBattleGame();
  if(isBattleGame()){
    el('btnRecruit').textContent=currentBuddy()===opponentId()?'已加入队伍 ✓':'带它出战 ＋';
    if(b.storm)el('winFlip').hidden=true;
  }
  const preview=isTestProfile()&&isBattleGame()&&b.stage>todaysQuest().stage;
  el('questMsg').textContent=preview?'家长试玩 · 第 '+b.stage+' 关':questNote();
  if(session.advanced&&store.voyage.cleared===FINAL_GATE)cue('journeyEnd');
}
function paintVoyage(){
  const {stage}=todaysQuest();
  el('homeMap').innerHTML=`<i class="world-land w${worldFor(stage)}"></i>冒险地图 <em>${stage}</em>`;
  el('homeBase').innerHTML=tile('rescue',3)+'我的基地';
  el('testFinal').hidden=!isTestProfile();
}

/* 地图与基地共用一个全屏面板，回到游戏时保留题面和答题进度。 */
let selectedGate=1,baseTab='monsters';
const canVisit=n=>Number.isInteger(n)&&n>=1&&n<=FINAL_GATE&&(n<=todaysQuest().stage||isTestProfile());
function openVoyage(base=false,gate=todaysQuest().stage){
  SoundFX.unlock();
  selectedGate=gate;
  openPanel('voyageOverlay');
  if(base){drawBase();cue('baseTour')}
  else{drawMap();cue('voyageStart')}
}
function drawVoyage(title,scene,controls,base){
  el('voyageSheet').innerHTML=`<header>
      <button data-view="map" aria-pressed="${!base}" ${session.locked?'hidden':''}>冒险地图</button>
      <button data-view="base" aria-pressed="${base}">我的基地</button>
      <button data-view="close" aria-label="返回">✕</button></header>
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
      ${here&&!locked?`<span class="traveler">${car?artForSprite('car_'+car):tile('heroes',heroIndex())}</span>`:''}
      ${id}</button>`;
  }).join('');
  const scene=`<div class="world-land w${i}"></div>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.join(' ')}"/><polyline points="${points.join(' ')}"/></svg>
    <span class="map-boss ${n%5===0&&!locked?'awaken':''}">${buddyArt(guard.id)}</span>${path}
    <div class="boss-caption">第 ${5*(i+1)} 关 · ${plainName(guard)}</div>`;
  const tabs=WORLDS.map((r,j)=>`<button data-zone="${j}" aria-pressed="${i===j}">
    <span class="world-land w${j}"></span>${r.short}</button>`).join('');
  const label=preview?'家长试玩':n<=v.cleared?'再玩一次':'第 '+n+' 关';
  const buttons=locked?`<button class="to-today" data-gate="${today.stage}">回到第 ${today.stage} 关 ›</button>`:
    ['zh','en','math'].map(lang=>`<button data-duel="${lang}">${lang==='zh'?'中文':lang==='math'?'数学':'英语'}${today[lang]&&!preview?' ✓':''}<small>${lang==='math'?'加练':label} ›</small></button>`).join('');
  drawVoyage(w.name,scene,`<div class="quest-tabs zones">${tabs}</div>
    <div class="quest-count"><b>点亮 ${v.cleared} / 25</b><span>${preview?'家长测试 · 独立存档':locked?'先点亮前面的关卡':questNote()}</span></div>
    <div class="quest-actions">${buttons}</div>
    <small>中英各赢一局点亮一关。数学选玩，进度在本机。</small>`,false);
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
  if(k==='monsters'&&v.storm)items.unshift(STORM);
  return items.map(item=>({id:item.id,name:plainName(item)+(item.style?(' · '+(item.style==='mc'?'像素':'拼装')):''),
    art:k==='monsters'?buddyArt(item.id):artForSprite(({gems:'gem',cars:'car',builds:'build'})[k]+'_'+item.id)}));
}
function drawBase(){
  const v=store.voyage;
  const chosen={badges:store.math.worn,monsters:currentBuddy(),builds:v.build,cars:store.equippedCarId,gems:store.equippedGemId,pets:String(v.pet)};
  let shelf='',scene=`<div class="world-land w5"></div><span class="base-hero">${tile('heroes',heroIndex())}</span>`;
  for(const key of Object.keys(SHELVES)){
    const items=shelfItems(key),active=items.find(x=>x.id===chosen[key]);
    if(active)scene+=`<button class="base-piece ${key}" data-shelf="${key}" aria-label="更换${active.name}">${active.art}</button>`;
    if(key!==baseTab)continue;
    const [,help,remove]=SHELVES[key];
    if(!items.length){shelf=`<p>${help}</p>`;continue}
    const picks=items.map(x=>`<button data-equip="${x.id}" aria-pressed="${active===x}">${x.art}<small>${x.name}</small></button>`);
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
  changeLanguage(lang);
  const b=session.battle;
  if(b.stage&&b.stage!==n){
    resetBattleWithNewMonster();
    session.usedIds.clear();
    delete session.budgets.battle;
  }
  session.visit=n;
  store.prefs[isMath()?'mathGame':'gameType']='battle';
  saveStore();
  hidePanel('voyageOverlay');
  begin(lang);
}
function bindVoyage(){
  document.documentElement.style.setProperty('--worlds','url("'+islandUrl('worlds.webp')+'")');
  el('btnRecruit').onclick=recruit;
  el('homeMap').onclick=()=>openVoyage();
  el('testFinal').onclick=()=>{if(isTestProfile())openVoyage(false,FINAL_GATE)};
  el('homeBase').onclick=()=>openVoyage(true);
  el('btnBuddy').onclick=()=>{baseTab='monsters';openVoyage(true)};
  el('voyageSheet').onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    const {view,gate,zone,duel,shelf,equip}=btn.dataset;
    if(view==='close'){
      hidePanel('voyageOverlay');
      SpeechFX.stop();
      renderBattleArena();
      renderRaceArena();
      if(el('celebrateOverlay').classList.contains('open')&&isBattleGame()){
        el('btnRecruit').textContent=currentBuddy()===opponentId()?'已加入队伍 ✓':'带它出战 ＋';
      }
      if(session.started&&!session.locked)speakQuestion(session.currentQ);
    }
    if(view==='base'){drawBase();cue('baseTour')}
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
  el('skillTitle').textContent=final?'最后一击，毛裤来！':'能量满啦，学个绝招！';
  el('skillHint').textContent=final?'打败'+plainName(opponent())+'！':'第 3 题答对啦 · 选一个试试';
  const wrap=el('skillList');
  wrap.innerHTML=choices.map(id=>`<button class="move ${id}" data-cast="${id}">
    <span>${skillIcon(id)}</span>${final?'释放':''}${MOVES[id].name}</button>`).join('');
  wrap.onclick=e=>{
    const btn=e.target.closest('[data-cast]');
    if(!btn||session.battle!==b||!session.locked||b.qCount!==hit-1)return;
    wrap.onclick=null;
    b.skill=btn.dataset.cast;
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
  el('battleSky').className=`world-land w${i}`;
  el('battleSky').hidden=!b.stage;
  el('btnBuddy').innerHTML=id?buddyArt(id)+'伙伴':'＋伙伴';
  el('battleBuddy').innerHTML=id?buddyArt(id):'';
  el('battleBuddy').hidden=!id;
  el('battleGuest').innerHTML=q?.visitor?buddyArt(q.visitor):'';
  el('battleGuest').hidden=!q?.visitor;
  el('battleMonsterName').textContent=plainName(mon);
  el('heroSvgWrap').insertAdjacentHTML('beforeend',store.math.worn?mathMedal(store.math.worn):'');
  el('monsterSvgWrap').setAttribute('aria-label',b.storm?'查看星空之城':'查看怪兽图鉴');
  el('battleMonsterStyle').textContent=q?.rematch?'复仇战':changed?'风暴觉醒':(b.stage||1)+' 关 · '+WORLDS[i].name;
  el('battleMonsterStyle').className='style-tag voyage-tag';
  el('monsterSvgWrap').dataset.species=b.storm?'storm':mon.speciesId;
  if(b.storm){
    el('monsterSvgWrap').innerHTML=`<span class="cyclone ${changed?'charged':''}">
        <i></i><i></i>${tempestArt(changed)}<b></b></span>`;
  }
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
    stampWin();
    store.stars+=stars;
    saveStore();
    animateStarToChest(sourceEl);
  }
  if(skill){
    const fx=MOVES[skill].effect;
    SoundFX.atkUlt(fx);
    triggerBattleFx('atk3',victory,fx);
    Confetti.launch(false,48);
    celebrationSpeech={text:guideLines[skill+'Move'],lang:'zh'};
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
