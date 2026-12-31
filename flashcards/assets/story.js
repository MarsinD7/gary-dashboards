
/* Vol.14 · 冒险手册。跟随游戏档案，不向家庭收藏或字词审批添加条目。 */
const TRACKS=['海湾公路','熔岩弯道','极光冰原'];
const FOSSILS=['暴龙','三角龙'];
const BONE_COUNT=6;
const boneIds=()=>Array.from({length:BONE_COUNT},(_,i)=>i);
function storyState(raw){
  const s=raw||{},r=s.reel,trends={};
  for(const lang of ['zh','en','math'])for(const level of ['normal','hard']){
    const key=lang+'_'+level,history=s.trends?.[key];
    trends[key]=Array.isArray(history)?history.filter(x=>['clean','hint','miss'].includes(x)).slice(-12):[];
  }
  const found=boneIds().filter(i=>Array.isArray(s.found)&&s.found.includes(i));
  const fitted=found.filter(i=>Array.isArray(s.fitted)&&s.fitted.includes(i));
  const museum=cap(s.museum,0,FOSSILS.length);
  return {winner:typeof s.winner==='string'?s.winner:null,adapt:s.adapt!==false,trends,track:cap(s.track,0,2),cups:cap(s.cups,0,9999),
    digs:cap(s.digs,0,Math.max(0,(FOSSILS.length-museum)*BONE_COUNT-found.length)),found,fitted,museum,
    joined:s.joined===true,reel:r?{hero:cap(r.hero,0,3),move:['spark','fire','frost'].includes(r.move)?r.move:null,
      rank:cap(r.rank,0,2),pals:Array.isArray(r.pals)?r.pals.filter(id=>typeof id==='string').slice(0,3):[]}:null};
}

/* 两档各记录最近十二题。第一次求助或失误就记入，重试、游戏结束都不再重复计数。 */
const paceKey=()=>store.prefs.lang+'_'+(isHardMode()?'hard':'normal');
function notePractice(q,outcome){
  if(!session.started||isTestProfile()||practiceOnly()||!store.story.adapt||!q||q.counted)return;
  q.counted=true;
  const list=store.story.trends[paceKey()];
  list.push(outcome);
  if(list.length>12)list.shift();
  saveStore();
}
function pace(){
  if(isTestProfile()||!store.story.adapt)return 0;
  if(session.lessonRandom&&challenge().support)return -1;
  const all=store.story.trends[paceKey()],recent=all.slice(-6);
  const clean=list=>list.filter(v=>v==='clean').length;
  if(recent.length<4)return 0;
  if(clean(recent)<=recent.length/2)return -1;
  if(recent.length===6&&clean(recent)>=5&&clean(all)>=all.length*.75)return 1;
  return 0;
}
function adaptivePanel(){
  if(isTestProfile())return '';
  const on=store.story.adapt,log=store.story.trends[paceKey()];
  return `<div class="setting-row"><div class="setting-info"><div class="setting-label">自适应难度 · ${SUBJECT_NAMES[store.prefs.lang]}${isHardMode()?'进阶':'初级'}</div>
    <div class="setting-hint">${on?['慢慢来','稳步练习','加点挑战'][pace()+1]+' · 独立答对 '+log.filter(x=>x==='clean').length+' / '+log.length+' 题。':'已暂停。'}按本科本档最近 12 题的答错和提示情况微调选题，保留家长选的难度和奖励。</div></div>
    <button id="paceToggle" class="seg-opt ${on?'active':''}" aria-pressed="${on}">${on?'已开启':'已关闭'}</button></div>`;
}
function wordWeight(item,step){
  if(!step)return 1;
  const familiar=store.awake.reviews[item.id]?.step||0;
  const level=item.word?Math.min(1,(item.word.length-4)/3):Math.min(1,(item.confusables?.length||0)/3);
  return 2**(step*(level-Math.min(2,familiar)*.7));
}
function gradedOthers(list,target){
  const level=pace();
  if(!level)return list;
  const close=x=>target.word?Number(x.word[0]===target.word[0])+Number(x.word.length===target.word.length):
    Number(!!target.confusables?.includes(x.char));
  return list.sort((a,b)=>level*(close(b)-close(a)));
}
// 在同一题型、同一难度的合法新题里比较。原有题库负责生成唯一答案和选项。
function mathLoad({d,topic,task,answer}){
  switch(topic){
    case 'add':case 'sub':{
      const total=topic==='add'?answer:d.a;
      return total+(total>10&&total-d.b<10&&d.b<10?10:0);
    }
    case 'count':return d.fruits?.length??(d.a+d.b);
    case 'grid':return Math.abs(d.x-d.u)+Math.abs(d.y-d.v)+(d.u+d.v)/10;
    case 'compare':return Math.max(d.a,d.b)-Math.abs(d.a-d.b)/2;
    case 'shape':return task==='mirror'?11:d.n;
    case 'split':return d.total+Number(!!d.reverse);
    case 'pattern':return task==='series'?5+Math.abs(d.row[1]-d.row[0]):d.row.length/2;
    case 'measure':return task==='estimate'?12:d.end||1;
    case 'logic':return ['wings','horns','both','neither'].includes(task)?1:2;
    case 'space':return answer;
    default:return 0;
  }
}

function recordAdventure(first){
  const s=store.story,b=session.battle,c=session.cup;
  if(first&&s.digs+s.found.length<(FOSSILS.length-s.museum)*BONE_COUNT)s.digs++;
  if(c&&!c.finished&&isRaceGame()&&session.race.heroPos===RACE_CONFIG.trackSteps&&c.index===s.track){
    c.finished=true;
    s.track=(s.track+1)%TRACKS.length;
    if(!s.track){s.cups++;s.winner=getActiveRaceCarId()}
  }
  if(isBattleGame()&&b.storm&&b.stage===FINAL_GATE&&b.qCount===6&&!s.reel){
    const pals=[...new Set([b.castPal,currentBuddy(),...Object.keys(store.awake.found).reverse(),...store.defeatedMonsters.slice().reverse()])];
    s.reel={hero:heroIndex(),move:b.skill,rank:b.rank||0,pals:pals.filter(id=>id&&id!==STORM.id&&knownPal(id)).slice(0,3)};
    b.premiere=true;
  }
}
function knownPal(id){
  return !!extraPal(id)||VOXEL_MONSTERS.some(x=>x.id===id);
}
const hasMovie=()=>!!(store.story.reel||store.voyage.storm);
const awaitingFriend=()=>hasMovie()&&!store.story.joined;
// 最终守卫在电影结束后由孩子邀请，回放不会改变当前队伍。
function acceptStorm(){
  if(!awaitingFriend())return;
  store.story.joined=true;
  store.voyage.storm=true;
  store.voyage.buddy=STORM.id;
  store.awake.pals.tempest=PAL_STEPS[2];
  store.awake.found.tempest??=getTodayKey();
  saveStore();
}
function adventureWin(){
  const c=session.cup;
  if(c?.finished&&isRaceGame()){
    el('celebrateTitle').textContent=store.story.track?TRACKS[c.index]+' · 冲线成功！':'三站全胜！毛裤是总冠军！';
    const result=document.createElement('button');
    result.className='finish-cup';
    result.textContent=store.story.track?'下一站 · '+TRACKS[store.story.track]+' ›':'🏆 领奖台 · 第 '+store.story.cups+' 座奖杯';
    result.onclick=()=>{
      resetCurrentGameProgress();
      hidePanel('celebrateOverlay');
      session.locked=false;
      goHome();
      showCup();
    };
    el('questMsg').append(result);
  }
  if(!isBattleGame()||!session.battle.storm||!hasMovie())return;
  if(!store.voyage.storm){
    el('btnRecruit').hidden=false;
    el('btnRecruit').textContent='听听它的心愿 ›';
  }
  if(session.battle.premiere){
    session.battle.premiere=false;
    startMovie(true);
  }
}

/* 独立三站的驾驶进度。暂存原有普通赛车局，离开时恢复它的答题预算。 */
function startCup(lang){
  if(!SUBJECTS.includes(lang)||session.started)return;
  closeStory();
  changeLanguage(lang);
  session.visit=null;
  session.cup={index:store.story.track,lang,race:session.race,budget:session.budgets.race,used:session.usedIds};
  session.race={...session.race};
  session.usedIds=new Set();
  delete session.budgets.race;
  resetRaceWithNewCar();
  begin(lang);
}
function leaveCup(){
  const c=session.cup;
  if(!c)return;
  session.race=c.race;
  if(c.budget)session.budgets.race=c.budget;
  else delete session.budgets.race;
  session.usedIds=c.used;
  session.cup=null;
}
function paintCup(car){
  const c=session.cup,arena=el('raceArenaCard');
  if(!c){delete arena.dataset.track;return}
  arena.dataset.track=c.index;
  const [,wheel,wing,jet]=partsOf(car.id);
  arena.dataset.wake=jet===1?'flame':jet===2?'spark':wheel===2?'hover':wheel?'star':wing?'wind':'road';
  el('raceRewardTag').textContent='第 '+(c.index+1)+' 站 · '+TRACKS[c.index];
}
const trackLand=i=>i?'world-land fable w'+(i+1):'world-land seaside';
function cupCar(){
  return store.unlockedCars.includes(store.equippedCarId)?store.equippedCarId:'phoenix';
}
function showCup(){
  const s=store.story,i=s.track,podium=!i&&s.cups>0;
  const id=podium&&VOXEL_CARS.some(c=>c.id===s.winner)?s.winner:cupCar(),parts=partsOf(id).map((p,i)=>p?PARTS[i][p+1]:'').filter(Boolean);
  const steps=TRACKS.map((name,n)=>`<div class="${n<i||podium?'won':n===i?'next':''}"><i class="${trackLand(n)}"></i>${n<i||podium?'✓ ':''}${name}</div>`).join('');
  const subjects=SUBJECTS.map(k=>`<button data-start-cup="${k}" class="launch ${k}">${SUBJECT_NAMES[k]}<small>${dailyProgress().subjects[k]?'再练一局':'出发 ›'}</small></button>`).join('');
  const title=podium?'冠军毛裤 · 第 '+s.cups+' 座奖杯':'第 '+(i+1)+' 站 · '+TRACKS[i];
  const scene=`<div class="${trackLand(podium?2:i)}"></div>${podium?`<div class="cup-trophy">${picture('trophy')}</div>`:''}
    <div class="cup-car">${tunedCar(id)}</div><b class="scene-title">${podium?'🏆 ':''}${title}</b>`;
  storySheet('赛车锦标赛',scene,`<div class="route-steps">${steps}</div>
    <p>${parts.length?parts.join(' · '):podium?'三站全胜！':store.equippedCarId?'选一科，答对 6 题冲过终点！':'随机赛车 · 答对 6 题冲线！'}</p>
    <div class="cup-start">${subjects}</div>
    <small>每天每科首次通关才保存赛程。已点亮的科目可以自由练习。</small>`);
}

/* 树屋共读。只读已有练习记录；对照词库中的录音键和插画，不把存档文本当成 HTML。 */
const storyText=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function readingPicture(cn){
  const images={'大火':'fire','火光':'fire','秋千':'swing','春雨':'rain','鲜花':'flower','大桥':'bridge','云朵':'cloud','星星':'star','行星':'Earth','流星':'star','海鸟':'bird','台风':'storm','矿石':'stone','开门':'door','门口':'door','木板':'','木头':''};
  const tag=images[cn.text]??zhArt[cn.emoji];
  return picture(tag)||questionPicture({lang:'zh',text:cn.text,emoji:storyText(cn.emoji||'')})||picture('book');
}
function bookKeys(){
  const recent=store.recentDraws.slice().reverse();
  const find=(all,fallback)=>{
    const map=new Map(all.map(x=>[x.id,x]));
    const draw=recent.find(r=>map.has(r.id));
    return [map.get(draw?.id)||fallback.find(x=>x.learned)||fallback[0],draw?.text];
  };
  const [zh,word]=find(GAME_DATA.zh.chars,getActiveZhPool());
  const [en]=find(GAME_DATA.en.words,getActiveEnPool());
  const [glue,line]=find(GAME_DATA.en.glueWords,GAME_DATA.en.glueWords);
  const spoken=zh.words.filter(w=>Object.hasOwn(NARRATION,w.text));
  const cn=spoken.find(w=>w.text===word)||spoken[0]||{text:zh.char,emoji:zh.emoji};
  return [
    {text:cn.text,audio:cn.text,lang:'zh',art:readingPicture(cn)},
    {text:en.word,audio:en.word,lang:'en',art:picture(en.word)||picture('star')},
    {text:glue.word,audio:glue.sentences.includes(line)?line:glue.sentences[0],lang:'en',art:picture('magic')}
  ];
}
let reading;
function startBook(){
  reading={keys:bookKeys(),hero:heroIndex(),pal:currentBuddy(),page:0,path:0};
  turnPage(0);
}
function turnPage(page){
  const r=reading;
  if(!r||page<0||page>5)return;
  r.page=page;
  const [zh,en,glue]=r.keys,companion=HEROES[r.hero].name;
  const [place,gift]=r.path?['冰湖','一朵雪花']:['森林','一片树叶'];
  const [land,words,key]=[
    ['fable w4',`毛裤和${companion}翻开一本书。<br>咦？书里的小星星掉了！`],
    ['w5','树屋里亮起了一个词。<br>毛裤念出口令，小路出现了！',zh],
    ['fable w5','小星星迷路了。<br>毛裤想去哪儿找它呢？'],
    [r.path?'w3':'w0',`${place}里藏着一块路牌。<br>毛裤用英语读出了口令。`,en],
    ['w4','听！小星星说了一句英语。<br>毛裤听见了这个小小的词。',glue],
    ['fable w4',`毛裤把星星送回书里。<br>星星送给毛裤${gift}当书签。`]
  ][page];
  const art=key?.art||(page===5?picture(r.path?'snow':'leaves'):picture('star'));
  const partner=r.pal?buddyArt(r.pal):picture(page===0?'book':'compass');
  const scene=`<div class="world-land ${land}"></div><div class="reader">${tile('heroes',r.hero)}</div>
    <div class="reading-pal">${partner}</div><div class="book-glow">${art}</div>`;
  const spell=(k,i)=>`<button class="spell" data-read="${i}" lang="${k.lang}"><span>▶</span> ${storyText(k.text)}</button>`;
  const sentence=page===4?`<div class="line" lang="en">${glue.audio.split(/\b/).map(w=>w.toLowerCase()===glue.text.toLowerCase()?'<mark>'+storyText(w)+'</mark>':storyText(w)).join('')}</div>`:'';
  const actions=page===2?'<button data-path="0">去森林</button><button data-path="1">去冰湖</button>':
    `<button data-turn="${page===5?0:page+1}">${page===5?'再读一遍':'下一页 ›'}</button>`;
  storySheet('毛裤和迷路的星星',scene,`<div class="book-lines">${words}</div>${sentence}
    <div class="spells">${key?spell(key,r.keys.indexOf(key)):page===5?r.keys.map(spell).join(''):''}</div>
    <div class="story-actions">${page?'<button class="secondary" data-turn="'+(page-1)+'">‹ 上一页</button>':''}${actions}</div>
    <small>第 ${page+1} / 6 页${key?'　点词听'+(page===4?'整句':'录音'):''}</small>`,'book');
  if(key)readKey(r.keys.indexOf(key));
}
function readKey(i){
  const key=reading.keys[i];
  SpeechFX.speak(key.audio,key.lang,null,()=>{
    const hint=el('storySheet').querySelector('small');
    if(hint)hint.textContent='录音还没准备好，点词再试一次';
  },true);
}


/* 从沙地挖出的骨片直接落入拼装托盘。找到和拼好分开保存，中途离开也能捡回来。 */
function remainingDigs(){
  const s=store.story;
  if(s.museum>=FOSSILS.length)return 0;
  return Math.min(BONE_COUNT-s.found.length,isTestProfile()?BONE_COUNT:s.digs);
}
function unearth(id){
  const s=store.story;
  if(!boneIds().includes(id)||s.found.includes(id)||!remainingDigs())return false;
  if(s.digs)s.digs--;
  s.found.push(id);
  saveStore();
  return true;
}
function fitFossil(id,slot){
  const s=store.story;
  if(id!==slot||!s.found.includes(id)||s.fitted.includes(id))return false;
  s.fitted.push(id);
  if(s.fitted.length===BONE_COUNT){
    s.museum++;
    s.found=[];s.fitted=[];
  }
  saveStore();
  return true;
}

// 每个骨片共用标本的 440 × 220 坐标，轮廓、手中小图和落位后的骨头始终对齐。
const BONE_NAMES=['尾巴','后腿','肋骨','前肢','脖子','头骨'];
const BONE_BOXES=[[5,44,145,70],[108,96,110,118],[142,52,119,101],[212,101,90,105],[240,44,70,65],[295,4,141,108]];
function fossilParts(horns){
  const fill=d=>`<path d="${d}"/>`;
  const stroke=(d,w=8)=>`<path fill="none" stroke="currentColor" stroke-width="${w}" d="${d}"/>`;
  const joint=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`;
  const bone=(x,y,u,v,w=9)=>stroke('M'+x+' '+y+'L'+u+' '+v,w)+joint(x,y,w*.64)+joint(u,v,w*.64);
  const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
  const tail=repeat(12,i=>{
    const point=j=>[10+11*j,Math.round(55+4*j-8*Math.sin(j/2))];
    const [x,y]=point(i),[u,v]=point(i+1);
    return bone(x,y,u,v,3+i*.59)+(i>4?stroke(`M${x} ${y}l-4 -${i+4}`,4):'');
  });
  const hip=fill('M128 86Q124 73 139 72L180 72Q193 78 166 96L158 115Q150 126 144 105Z')+joint(153,92,11);
  const legs=`<g class="far-bone">${bone(167,104,195,142)}${bone(195,147,172,183)}${bone(172,183,179,199)}${bone(179,199,205,199,6)}</g>`+
    bone(148,103,157,145,14)+bone(155,150,126,180,11)+bone(126,182,138,204)+bone(138,204,167,204,7)+fill('M151 196Q179 190 185 207L169 205Z');
  const ribs=repeat(7,i=>{
    const x=161+i*13,y=75-Math.sin(i*.46)*11,b=122+Math.sin(i*.46)*22;
    return stroke(`M${x} ${y} Q${x-15} ${(y+b)/2} ${x+6} ${b}`,6.6)+joint(x,y,7)+stroke(`M${x} ${y}l-3 -12`,5);
  });
  const torso=stroke('M143 82Q191 51 247 74',11)+ribs+stroke('M166 124Q210 159 246 127',4)+hip;
  const arms=horns?`<g class="far-bone">${bone(259,112,267,156)}${bone(267,156,264,197)}${bone(264,197,285,197)}</g>`+
    bone(245,110,231,155,12)+bone(231,159,237,201,10)+bone(237,201,256,201):
    bone(245,105,253,132,7)+bone(255,132,278,123,6)+stroke('M278 123q14 0 14 10M278 123l7 16',4);
  const neck=bone(244,75,249,107,12)+repeat(5,i=>bone(247+11*i,75-i*3,256+11*i,72-i*3,12));
  const eye=`<circle cx="338" cy="58" r="10" fill="#583d39"/><circle cx="341" cy="55" r="3" fill="#ffe9b0"/>`;
  const skull=horns?fill('M328 48Q284-5 275 24Q263 41 293 70L310 94L326 85 362 98 396 92 415 107 415 87 359 46Z')+
    fill('M341 44L399 12Q378 45 358 51ZM381 69L407 48 397 82ZM329 36L365 7 348 40Z')+
    joint(298,40,10)+joint(308,65,8)+stroke('M363 86L394 89',4):
    fill('M302 67Q293 31 321 26L369 32 414 51 422 67 409 75 363 67 339 78Z')+
    fill('M307 65L337 71 357 91 410 84Q416 113 351 105L320 89Z')+
    repeat(6,i=>fill(`M${351+i*10} ${68+i}l5 12 5 -11Z`));
  return [tail,legs,torso,arms,neck,skull+eye+`<path d="M${horns?'388 81l8 3-9 3':'373 48l14 13-20 -2ZM397 56l9 4-4 4Z'}" fill="#583d39"/>`];
}
const boneSvg=(part,box='0 0 440 220')=>`<svg aria-hidden="true" class="fossil-svg" viewBox="${box}">${part}</svg>`;
function fossilSkeleton(species,whole=false){
  const parts=fossilParts(species===1),s=store.story;
  const bones=parts.map((part,i)=>`<g class="${whole||s.fitted.includes(i)?'set-bone':i===activeBone?'pick-bone':'ghost-bone'}">${part}</g>`).join('');
  const slots=[[73,78],[150,165],[192,95],[259,147],[270,70],[365,56]];
  return `<div class="skeleton">${boneSvg(bones)}${whole?'':slots.map(([x,y],i)=>
    `<button aria-label="${BONE_NAMES[i]}的位置" data-slot="${i}" style="left:${x/4.4}%;top:${y/2.2}%" ${s.fitted.includes(i)?'disabled':''}></button>`).join('')}</div>`;
}
let activeBone=-1,dragBone;
function digSite(){
  const s=store.story;
  if(s.museum===FOSSILS.length){exhibit(s.museum-1);return}
  const left=remainingDigs(),spots=boneIds().map(i=>`<button data-dig="${i}" aria-label="挖第 ${i+1} 块" ${!left||s.found.includes(i)?'disabled':''}>${s.found.includes(i)?'✓':'✦'}</button>`).join('');
  const choices=`<div class="story-actions">${s.museum?'<button class="secondary" data-exhibit="0">看展览</button>':''}<button data-story="puzzle">去拼装 · ${s.fitted.length} / 6</button></div>`;
  const caption=left?'点闪光的沙堆，挖一块化石！':s.found.length===6?'化石找齐了，去拼骨架吧！':'今天每科首次通关都能挖一次。';
  storySheet('恐龙考古',`<div class="world-land fable w0"></div><b class="scene-title">${FOSSILS[s.museum]} · 已找到 ${s.found.length} / 6</b><div class="dig-pits">${spots}</div>`,
    `<p>${caption}</p><b>还能挖 ${left} 次</b>${choices}<small>${isTestProfile()?'家长测试可以直接挖齐。':'挖掘机会可以攒起来，放到明天也不会丢。'}</small>`);
}
function puzzle(selected){
  const s=store.story;
  if(s.museum===FOSSILS.length){exhibit(s.museum-1);return}
  const tray=s.found.filter(id=>!s.fitted.includes(id));
  activeBone=tray.includes(selected)?selected:tray[0]??-1;
  const parts=fossilParts(s.museum===1);
  const buttons=tray.map(i=>`<button data-bone="${i}" aria-pressed="${i===activeBone}">${boneSvg(parts[i],i===3&&!s.museum?'235 94 67 62':BONE_BOXES[i].join(' '))}${BONE_NAMES[i]}</button>`).join('');
  const text=buttons?'把'+BONE_NAMES[activeBone]+'放在发光的位置':'再去找找埋在沙子里的化石吧！';
  storySheet(FOSSILS[s.museum]+' · '+s.fitted.length+' / 6',`<div class="world-land fable w1"></div>${fossilSkeleton(s.museum)}`,
    `<p id="fitHint" aria-live="polite">${text}</p><div class="bone-tray">${buttons}</div>
    <div class="story-actions"><button data-story="dig">回发掘场 ›</button></div><small>拖动骨头，或先点骨头再点它的位置。</small>`,'assembly');
}
function placeBone(slot){
  const old=store.story.museum;
  if(activeBone<0)return;
  if(!fitFossil(activeBone,slot)){
    el('fitHint').textContent='转转小眼睛，找一找亮着的轮廓！';
    return;
  }
  activeBone=-1;
  if(old!==store.story.museum){SoundFX.fanfare();exhibit(old);return}
  SoundFX.brickSnap();puzzle();
}
function exhibit(i){
  const s=store.story;
  if(i>=s.museum||i<0)return;
  const facts=['暴龙用强壮的后腿走路，长尾巴帮它保持平衡。','三角龙有两根长眉角，鼻子上还有一根短角。'];
  const more=s.museum<FOSSILS.length?'<button data-story="dig">去挖三角龙 ›</button>':
    `<button data-exhibit="${1-i}">看${FOSSILS[1-i]} ›</button>`;
  storySheet('毛裤的恐龙馆',`<div class="world-land fable w1"></div>${fossilSkeleton(i,true)}<b class="specimen">毛裤拼装 · ${FOSSILS[i]}</b>`,
    `<p>${facts[i]}</p><div class="story-actions">${more}</div><small>已展出 ${s.museum} / 2 副骨架</small>`);
}
function bindBoneDrag(sheet){
  sheet.addEventListener('pointerdown',e=>{
    const b=e.target.closest('[data-bone]');
    if(!b||dragBone||!e.isPrimary)return;
    dragBone={id:e.pointerId,b,x:e.clientX,y:e.clientY};
    b.setPointerCapture(e.pointerId);
  });
  sheet.addEventListener('pointermove',e=>{
    const d=dragBone;
    if(!d||e.pointerId!==d.id||Math.hypot(e.clientX-d.x,e.clientY-d.y)<7&&!d.ghost)return;
    if(!d.ghost){
      activeBone=+d.b.dataset.bone;
      const hulls=sheet.querySelectorAll('.skeleton svg > g');
      hulls.forEach((g,i)=>{if(!g.classList.contains('set-bone'))g.setAttribute('class',i===activeBone?'pick-bone':'ghost-bone')});
      d.ghost=d.b.cloneNode(true);d.ghost.className='flying-bone';
      sheet.append(d.ghost);
    }
    d.ghost.style.left=e.clientX+'px';
    d.ghost.style.top=e.clientY+'px';
  });
  const release=e=>{
    const d=dragBone;
    if(!d||d.id!==e.pointerId)return;
    dragBone=null;
    if(!d.ghost)return;
    d.ghost.remove();
    if(e.type!=='pointerup'){puzzle(activeBone);return}
    const slot=sheet.querySelector('[data-slot="'+activeBone+'"]').getBoundingClientRect();
    const close=Math.hypot(slot.left+slot.width/2-e.clientX,slot.top+slot.height/2-e.clientY)<Math.max(34,slot.width*.84);
    if(close)placeBone(activeBone);
    else puzzle(activeBone);
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture'])sheet.addEventListener(name,release);
}


/* 星空之城 · 首次胜利保存片尾。旧存档已经结识风暴王时，按现有队伍补看。 */
let film;
const starCore=`<svg viewBox="0 0 100 100" aria-hidden="true">
  <path fill="#fc9127" stroke="#fff9ab" stroke-width="2.5" d="M50 3L62 31 96 28 77 52 89 84 57 75 36 97 31 71 3 63 24 42 14 16 40 24Z"/>
  <path fill="#41eaff" stroke="#fff09c" stroke-width="4" d="M50 16L60 39 81 36 68 51 77 73 55 66 41 82 38 63 17 59 33 44 26 29 44 34Z"/>
  <path fill="white" d="M50 16L51 48 26 29 44 34ZM17 59L51 48 41 82 38 63ZM51 48L81 36 68 51 77 73Z"/></svg>`;
function shootingStars(){
  return '<div class="stardust">'+Array.from({length:18},(_,i)=>`<i style="--x:${(i*67)%97}%;--y:${(i*47)%87}%;--delay:-${(i*13)%27/10}s"></i>`).join('')+'</div>';
}
function movieScenes(){
  const reel=store.story.reel||{hero:heroIndex(),pals:[currentBuddy()].filter(Boolean)};
  const hero=HEROES[reel.hero].name,who=tile('heroes',reel.hero);
  const group=reel.pals.filter(knownPal).map(id=>buddyArt(id));
  const party=`<div class="parade">${[who,...group].map((x,i)=>`<span style="--i:${i}">${x}</span>`).join('')}</div>`;
  const skills=Object.keys(MOVES).filter(k=>store.awake.moves[k]||reel.move===k);
  const charges=skills.map(k=>`<i class="move ${k}">${skillIcon(k)}</i>`).join('');
  const move=reel.move?moveName(reel.move,reel.rank):'最后一击';
  const spell=reel.move?`<div class="bolt move ${reel.move}">${skillIcon(reel.move)}</div>`:'';
  const storm=`<div class="film-boss">${tempestArt(true)}</div>`;
  const king=`<div class="film-king">${tempestArt()}</div>`;
  const core=`<div class="heart-star">${starCore}</div>`;
  const small=`<div class="film-hero">${who}</div>`;
  return [
    ['w5',party,`那一天，毛裤和${hero}<br>从小树屋出发了。`,'guide0'],
    ['w0',party+`<div class="power-badges">${charges}</div>`,group.length?'从森林到星空，<br>一路上有好朋友相伴。':'翻过高山，穿过森林，<br>毛裤学会了勇敢。'],
    ['w4',storm+small+spell,`最后一击，${move}！<br>风暴渐渐停了下来。`],
    ['fable w5',king+core,'凋零风暴王低下头，<br>露出一颗小小的、发光的星核。'],
    ['fable w5',king+core,'“毛裤，你真的很厉害。”<br>“我一直在等一个……”'],
    ['fable w5',king+small+core,'“勇敢又聪明的小朋友。”<br>“我等到你啦！”'],
    ['fable w5',king+small+core,'“以后，我可以和你一起<br>守护积木岛吗？”','adopt'],
    ['w5',king+small+core,'从这一天起，毛裤有了新伙伴！<br><em>合击绝招 · 星核风暴</em>','withPal']
  ];
}
function startMovie(win=false){
  if(!hasMovie())return;
  SpeechFX.stop();
  film={win,scenes:movieScenes(),index:0,paused:false};
  playScene(0);
}
function playScene(i){
  if(!film||i<0||i>=film.scenes.length||(i===7&&awaitingFriend()))return;
  clearTimeout(film.timer);
  SpeechFX.stop();
  film.index=i;
  const [land,cast,caption,voice]=film.scenes[i];
  const choice=i===6&&awaitingFriend(),end=i===7;
  const buttons=choice?'<button data-film="friend">好呀，一起守护！</button><button class="secondary" data-film="exit">下次再来</button>':
    end?'<button data-film="replay">再看一遍</button><button data-film="exit">完成 ✓</button>':
    `<button class="secondary" data-film="pause">${film.paused?'继续':'暂停'}</button><button data-film="next">下一幕 ›</button>`;
  const dots=film.scenes.map((_,n)=>`<i class="${n<=i?'on':''}"></i>`).join('');
  storySheet('毛裤与星核的约定',`<div class="world-land ${land}"></div>${shootingStars()}${cast}`,
    `<div class="film-bars">${dots}</div><div class="subtitles" aria-live="polite">${caption}</div>
    <div class="story-actions">${buttons}</div>`,'film scene-'+i+(film.paused?' paused still':''));
  if(end&&el('celebrateOverlay').classList.contains('open')){
    el('btnRecruit').textContent=currentBuddy()===STORM.id?'已加入队伍 ✓':'带它出战 ＋';
  }
  if(!film.paused){
    if(voice&&!(i===6&&!choice))cue(voice);
    if(i===2)SoundFX.atkSkill();
    if(i===3||end)SoundFX.mineGem();
    if(!end&&!choice)film.timer=setTimeout(()=>playScene(i+1),3700);
  }
}
function movieButton(action){
  if(!film)return;
  if(action==='exit'){
    const back=film.win;
    closeStory();if(!back)openStories();
  }else if(action==='friend'&&film.index===6){
    acceptStorm();film.paused=false;playScene(7);
  }else if(action==='replay'){film.paused=false;playScene(0)}
  else if(action==='next')playScene(film.index+1);
  else if(action==='pause'){
    film.paused=!film.paused;
    clearTimeout(film.timer);
    el('storySheet').classList.toggle('paused',film.paused);
    if(!film.paused)el('storySheet').classList.remove('still');
    el('storySheet').querySelector('[data-film=pause]').textContent=film.paused?'继续':'暂停';
    if(film.paused)SpeechFX.stop();
    else film.timer=setTimeout(()=>playScene(film.index+1),3700);
  }
}

function closeStory(){
  clearTimeout(film?.timer);
  film=null;reading=null;dragBone=null;
  SpeechFX.stop();
  hidePanel('storyOverlay');
  el('storySheet').replaceChildren();
}
function storySheet(title,scene,body,style=''){
  const sheet=el('storySheet');
  sheet.className=style;
  const back=film||style==='contents'?'':'<button data-story="menu" aria-label="返回冒险手册">‹</button>';
  sheet.innerHTML=`<header>${back}<h2 id="storyTitle">${title}</h2><button data-story="exit" aria-label="关闭">✕</button></header>
    ${scene?'<div class="story-frame">'+scene+'</div>':''}<div class="story-body">${body}</div>`;
  openPanel('storyOverlay');
  el('storyOverlay').scrollTop=0;
}
function openStories(){
  const s=store.story;
  const options=[
    ['book',4,'毛裤的绘本','迷路的星星',tile('heroes',heroIndex())],
    ['cup',s.track===2?3:2,'赛车锦标赛',s.cups&&!s.track?'冠军奖杯 × '+s.cups:'第 '+(s.track+1)+' 站 · '+TRACKS[s.track],tunedCar(cupCar())],
    ['dig',0,'恐龙考古',s.museum===2?'参观恐龙馆':remainingDigs()?'可挖 '+remainingDigs()+' 块化石':FOSSILS[s.museum]+' · '+s.fitted.length+' / 6',picture('dino')],
    ['cinema',5,'星光影院',hasMovie()?awaitingFriend()?'风暴王在等你':'重温大结局':'打败风暴王解锁',hasMovie()?tempestArt():starCore]
  ];
  const menu=options.map(([key,n,title,text,art])=>`<button data-story="${key}" ${key==='cinema'&&!hasMovie()?'disabled':''}>
    <i class="world-land fable w${n}"><span class="cover-figure">${art}</span></i><b>${title}</b><small>${text}</small></button>`).join('');
  storySheet('毛裤的冒险手册','',menu,'contents');
}
function bindStory(){
  document.documentElement.style.setProperty('--fable','url("'+islandUrl('fable.webp')+'")');
  el('homeStories').innerHTML='<i class="world-land fable w4"></i>冒险手册';
  el('homeStories').onclick=()=>{SoundFX.unlock();SpeechFX.stop();openStories()};
  const sheet=el('storySheet');
  bindBoneDrag(sheet);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&film&&!film.paused&&sheet.querySelector('[data-film=pause]'))movieButton('pause');
  });
  sheet.onclick=e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    const d=btn.dataset;
    if(d.film)return movieButton(d.film);
    if(d.story==='exit')return closeStory();
    SpeechFX.stop();
    if(d.story==='menu')openStories();
    if(d.story==='book')startBook();
    if(d.story==='cup')showCup();
    if(d.story==='cinema')startMovie();
    if(d.story==='dig')digSite();
    if(d.story==='puzzle')puzzle();
    if(d.startCup)startCup(d.startCup);
    if(d.turn!=null)turnPage(+d.turn);
    if(d.read!=null)readKey(+d.read);
    if(d.path!=null){reading.path=+d.path;turnPage(3)}
    if(d.exhibit!=null)exhibit(+d.exhibit);
    if(d.dig!=null&&unearth(+d.dig)){SoundFX.mineDig();puzzle(+d.dig)}
    if(d.bone!=null)puzzle(+d.bone);
    if(d.slot!=null)placeBone(+d.slot);
  };
}
