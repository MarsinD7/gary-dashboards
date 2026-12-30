/* Vol.13 · 第二章。成长、装扮和复习跟随游戏档案，不进入家庭收藏或兑换账本。 */
const NEW_PALS=[
  ['griffin','逐风狮鹫',0],['rhino','发条铁犀',2],['manta','珊瑚鳐王',4],
  ['foxkit','橘子小狐',8],['sprig','薄荷幼龙',9],['bubblecat','泡泡小猫',10],['moonowl','月牙小鸮',11]
].map(([id,zhName,art])=>({id,zhName,art}));
const extraPal=id=>NEW_PALS.find(p=>p.id===id);
const HATCHLINGS=NEW_PALS.slice(3);
const EVOLUTION={fire:['烈焰旋风','太阳爆发'],frost:['冰晶飞舞','极地冰封'],spark:['连锁闪电','雷霆审判']};
const MOVE_STEPS=[0,2,5],PAL_STEPS=[0,1,3];
const REVIEW_DAYS=[1,3,7,14];
const cap=(n,lo,hi)=>Math.max(lo,Math.min(hi,Number.isFinite(n)?Math.round(n):lo));
function awakeState(raw){
  const a={moves:{},pals:{},found:{},eggs:0,reviews:{},layout:[],night:raw?.night===true,garage:{}};
  if(!raw)return a;
  const entries=o=>Object.entries(o||{}).filter(([id])=>/^[a-z][a-z0-9_-]{0,60}$/i.test(id)&&!Object.hasOwn(Object.prototype,id));
  for(const [id,xp] of entries(raw.moves))if(Object.hasOwn(EVOLUTION,id))a.moves[id]=cap(xp,0,5);
  for(const [id,xp] of entries(raw.pals))a.pals[id]=cap(xp,0,3);
  for(const [id,d] of entries(raw.found))if(validDay(d))a.found[id]=d;
  a.eggs=cap(raw.eggs,0,HATCHLINGS.filter(p=>!a.found[p.id]).length);
  for(const [id,r] of entries(raw.reviews)){
    if(validDay(r?.date))a.reviews[id]={date:r.date,step:cap(r.step,0,4),mode:typeof r.mode==='string'?r.mode:''};
  }
  if(Array.isArray(raw.layout))for(const p of raw.layout.slice(0,12)){
    if(typeof p?.key==='string')a.layout.push({key:p.key,x:cap(p.x,13,87),y:cap(p.y,19,81),size:cap(p.size,13,27)});
  }
  for(const [id,parts] of entries(raw.garage))if(Array.isArray(parts))a.garage[id]=[0,1,2,3].map(i=>cap(parts[i],0,i?2:4));
  return a;
}

/* 从第一次独立作答起计算第 1、3、7、14 天。错过一天就顺延，不在同一天补好几轮。 */
function reviewDelay(r,day){
  if(r.step>=REVIEW_DAYS.length)return -Infinity;
  const gap=REVIEW_DAYS[r.step]-(REVIEW_DAYS[r.step-1]||0);
  return daysSinceKey(r.date,day)-gap;
}
function noteReview(q,restart){
  if(!session.started||isTestProfile()||practiceOnly()||!q)return;
  const id=q.topic?'math_'+q.topic:q.itemId;
  if(!id)return;
  const plan=store.awake.reviews,r=plan[id],date=getTodayKey();
  if(!r||restart||reviewDelay(r,date)>=0){
    plan[id]={date,step:restart||!r?0:r.step+1,mode:q.topic||session.drawMode||''};
    saveStore();
  }
}
function dueReview(pool){
  if(!session.started||isTestProfile()||(challenge().spaced||0)>=2)return;
  const day=getTodayKey(),plan=store.awake.reviews;
  const due=pool.filter(t=>plan[t.id]&&reviewDelay(plan[t.id],day)>=0);
  // 优先逾期的内容，同等条件先换题型，具体语境仍由 freshContext 轮换。
  const score=t=>reviewDelay(plan[t.id],day)*2+Number(plan[t.id].mode!==session.drawMode);
  return shuffle(due).sort((a,b)=>score(b)-score(a))[0];
}
function reviewInfo(){
  if(isTestProfile())return '';
  const plan=store.awake.reviews,day=getTodayKey();
  const count=Object.values(plan).filter(r=>reviewDelay(r,day)>=0).length;
  return `<div class="setting-row"><div class="setting-info"><div class="setting-label">间隔复习 · 待复习 ${count} 项</div>
    <div class="setting-hint">按第 1、3、7、14 天安排复习。英语先避开今天和前三天听过的词，错题也顺延，每局最多优先复习 2 题。单套词少时会提前轮换。答错或用提示会重新计时。</div></div></div>`;
}

const xpRank=(xp,steps)=>xp>=steps[2]?2:xp>=steps[1]?1:0;
const moveRank=id=>xpRank(store.awake.moves[id],MOVE_STEPS);
const palRank=id=>xpRank(store.awake.pals[id],PAL_STEPS);
const moveName=(id,rank=moveRank(id))=>rank?EVOLUTION[id][rank-1]:MOVES[id].name;
function growTeam(day,first){
  const a=store.awake,b=session.battle;
  session.growth='';
  if(session.newStamp&&a.eggs<HATCHLINGS.filter(p=>!a.found[p.id]).length){
    a.eggs++;session.growth='神秘蛋可以孵化啦！';
  }
  if(!isBattleGame())return;
  const enemy=opponentId();
  if(enemy&&!a.found[enemy]&&!store.defeatedMonsters.includes(enemy)&&!(b.storm&&store.voyage.storm))a.found[enemy]=day;
  if(!first)return;
  const buddy=currentBuddy(),id=b.skill,unlocks=[];
  if(id&&MOVES[id]){
    const prev=moveRank(id);
    a.moves[id]=Math.min(5,(a.moves[id]||0)+1);
    if(moveRank(id)>prev)unlocks.push('学会'+moveName(id));
  }
  if(buddy){
    const prev=palRank(buddy);
    a.pals[buddy]=Math.min(3,(a.pals[buddy]||0)+1);
    if(palRank(buddy)>prev)unlocks.push(palRank(buddy)===2?'解锁'+palTale(buddy)[2]:'伙伴进化啦');
  }
  session.growth=[...unlocks,session.growth].filter(Boolean).join(' · ');
}
function hatchOne(){
  const a=store.awake,left=HATCHLINGS.filter(p=>!a.found[p.id]);
  if(!a.eggs||!left.length)return null;
  const pal=shuffle(left)[0];
  a.eggs--;
  a.found[pal.id]=getTodayKey();
  saveStore();
  return pal.id;
}

/* 三科可以任意顺序完成，地图和结算使用同一枚印章的三个标记。 */
const STORY_TASK={zh:'解开封印',en:'召唤伙伴',math:'击破护盾'};
function storyProgress(){
  const {subjects}=dailyProgress();
  return '<div class="story-steps">'+SUBJECTS.map(id=>`<span class="${subjects[id]?'done':''}">${subjects[id]?'✓ ':''}${STORY_TASK[id]}</span>`).join('')+'</div>';
}
function storyReward(){
  const {complete}=dailyProgress();
  const n=store.voyage.cleared;
  let line=complete?'今天的冒险已完成':STORY_TASK[store.prefs.lang]+'成功！';
  if(session.newStamp)line='三科通关，第 '+n+' 关已点亮！';
  if(n===FINAL_GATE&&complete)line=hasMovie()?'八个世界都亮啦！毛裤守护了积木岛！':'八个世界都亮啦！去地图挑战风暴王吧！';
  return line+(session.growth?' '+session.growth:'');
}
function worldClass(i){
  return i<4?'world-land w'+i:i===7?'world-land w4':'world-land horizon w'+(i-4);
}
function duelPhase(b){
  if(!b.stage||b.stage%5!==0||b.qCount>=6)return '';
  return b.qCount<3?'armor':b.qCount<5?'summon':'awaken';
}
const PHASE_TEXT={armor:'护甲守卫',summon:'破甲 · 召唤',awaken:'最终形态'};
function paintGuardian(b,mon){
  const box=el('monsterSvgWrap'),phase=duelPhase(b);
  box.dataset.phase=phase;
  if(b.elite)box.innerHTML=islandSprite(tile('awakening',mon.art+Number(b.qCount>=5)),{});
  if(phase==='armor')box.insertAdjacentHTML('beforeend','<i class="shell-guard"></i>');
  if(phase==='summon'){
    const art=tile('foes',[1,0,5,2,3,4,5,7][worldFor(b.stage)]);
    box.insertAdjacentHTML('beforeend',`<span class="summons">${art}${b.qCount===3?art:''}</span>`);
  }
}
function empoweredFx(b,final){
  const layer=el('battleFxLayer'),id=b.skill;
  if(!id)return;
  const pal=currentBuddy(),combo=final&&pal&&b.castPal===pal&&b.castRank===2;
  if(!b.rank&&!combo)return;
  const count=b.rank===2?5:3;
  const charms=Array.from({length:count},(_,i)=>`<i style="--angle:${i*360/count}deg">${skillIcon(id)}</i>`).join('');
  const name=combo?palTale(pal)[2]:moveName(id,b.rank);
  if(combo){
    const art=picture(COMBO_ART[pal.split('__')[0]],buddyArt(pal));
    layer.insertAdjacentHTML('beforeend',`<div class="combo-trail">${art}${art}${art}</div>`);
  }
  layer.insertAdjacentHTML('beforeend',`<span class="nova move ${id} tier-${b.rank}">${charms}</span>
    <b class="skill-banner move ${id}">${combo?buddyArt(pal)+'合击 · ':''}${name}</b>`);
}

/* 图鉴的故事与合击按物种配对，拼装版和像素版各记各的相遇日。 */
const PAL_TALES={
  creeper:['珊瑚湾的吹泡泡冠军，每次紧张都会鼓成一颗球。','害羞','泡泡礼花'],
  slime:['在果冻湖长大，喜欢弹到树梢帮小鸟搭窝。','爱帮忙','弹跳星雨'],
  dragon:['它从火山口探出头，打了个喷嚏，烤熟了第一块饼干。','贪吃','熔岩流星'],
  enderman:['从星星图书馆借来一支笔，专给迷路的船画航线。','细心','银河墨迹'],
  skeleton:['住在山洞音乐厅，跑起来就像一架小木琴。','爱唱歌','咔哒鼓点'],
  octopus:['深海邮局的快递员，八条手臂一次能送八封信。','热心','八爪旋涡'],
  mech:['从钟表店溜出来的小铁匠，爱把坏玩具修得比原来更酷。','爱动手','钢铁轰鸣'],
  spider:['它在洞口织了一张蹦床，等朋友们来玩。','有耐心','天罗星网'],
  yeti:['从雪山顶一路滑到山下，怀里还抱着给大家的冰棒。','大方','雪山翻滚'],
  ghost:['藏在旧灯塔里，最拿手的本领是给夜航的船点灯。','顽皮','幽光闪烁'],
  golem:['它在森林里睡了一千觉，肩上都长出了小树。','沉稳','大地震波'],
  croc:['沼泽河的摆渡员，背上的小木桥专给蚂蚁过河。','可靠','浪花突袭'],
  bat:['住在月亮洞，闭着眼睛也能听见伙伴的脚步声。','机灵','回声飞翼'],
  boss:['小王冠是朋友们折的，披风下总藏着一颗糖。','外冷内热','暗影王冠'],
  griffin:['它守着天空城的风车，翅膀一扇，整座城就有了面包香。','勇敢','飓风之翼'],
  rhino:['机械都市的报时员，每天清晨都把太阳的发条拧紧。','守时','齿轮冲锋'],
  manta:['从海底遗迹的石门间游过，能叫醒沉睡的珊瑚花。','温柔','珊瑚潮汐'],
  tempest:['星空之城最后的守卫。它把闪电藏进星核，只等勇敢的朋友来挑战。','骄傲','星核风暴'],
  foxkit:['从暖烘烘的蛋里钻出来，尾巴尖藏着一束晨光。','好奇','晨光飞跃'],
  sprig:['在树屋里长出了小翅膀，呼出的气有薄荷香。','活泼','薄荷旋风'],
  bubblecat:['头盔是一颗大泡泡，戴着它就能去海底找朋友。','爱冒险','泡泡彗星'],
  moonowl:['月光照亮了它的蛋壳，第一声晚安说给了星星。','安静','弯月光环']
};
const COMBO_ART={
  creeper:'bubble',slime:'star',dragon:'lava',enderman:'magic',skeleton:'drum',octopus:'wave',mech:'gear',
  spider:'crystal',yeti:'snow',ghost:'torch',golem:'stone',croc:'splash',bat:'music',boss:'gold',
  griffin:'windmill',rhino:'wheel',manta:'coral',tempest:'storm',foxkit:'sun',sprig:'leaves',bubblecat:'bubble',moonowl:'moon'
};
const palTale=id=>PAL_TALES[id.split('__')[0]];
function palDate(id){
  const date=store.awake.found[id]||store.defeatedDates?.[id]||'';
  return validDay(date)||/^\d\d[-/]\d\d$/.test(date)?'相遇于 '+date:'老朋友';
}
function palArt(id){
  const rank=palRank(id);
  const art=id===STORM.id?tempestArt(rank>0):extraPal(id)?.art<6?tile('awakening',extraPal(id).art+Number(rank>0)):buddyArt(id);
  return `<span class="pal-portrait rank-${rank}">${art}${rank?'<b>'+(rank===2?'♛':'★')+'</b>':''}</span>`;
}

function questLandmarks(subjects){
  const ally=currentBuddy(),complete=SUBJECTS.every(k=>subjects[k]);
  return `<div class="quest-relics ${complete?'lit':''}" aria-hidden="true">
    ${subjects.zh?picture('star'):picture('knock')}
    ${subjects.en?(ally?buddyArt(ally):tile('awakening',8)):picture('egg')}
    ${subjects.math?picture('diamond'):picture('stone')}</div>`;
}

/* Vol.13 · 基地工坊。列表只取当前档案可用的物品，保留上次横向滚动的位置。 */
const WORKSHOPS={home:'陈列',garden:'搭建',book:'图鉴',nest:'孵蛋',garage:'车库',tree:'绝招'};
let basePage='home',bookId=null,focusPiece=-1,paintCar=null,skillPage='spark',hatched=null,dragPiece=null;
function atelierNav(){
  return '<nav class="workshop" aria-label="基地活动">'+Object.entries(WORKSHOPS).map(([k,label])=>
    `<button data-page="${k}" aria-pressed="${basePage===k}">${label}${k==='nest'&&store.awake.eggs?'<i></i>':''}</button>`).join('')+'</nav>';
}
function openPalBook(id){
  bookId=id;
  openVoyage(true,undefined,'book');
}
function drawWorkshop(){
  ({tree:drawTree,book:drawBook,nest:drawNest,garden:drawGarden,garage:drawGarage})[basePage]();
  const selected=el('voyageSheet').querySelector('.shelf [aria-pressed=true]');
  if(selected)selected.parentElement.scrollLeft=selected.offsetLeft-selected.parentElement.clientWidth/2+selected.clientWidth/2;
}
function refreshWorkshop(){
  const shelf=el('voyageSheet').querySelector('.shelf'),left=shelf?.scrollLeft;
  drawBase();
  const fresh=el('voyageSheet').querySelector('.shelf');
  if(fresh&&left!==undefined)fresh.scrollLeft=left;
}
function drawTree(){
  const id=skillPage,rank=moveRank(id),xp=store.awake.moves[id]||0;
  const scene=`<div class="world-land w4"></div><div class="tree-badge move ${id}">
    <i></i>${skillIcon(id)}</div><div class="boss-caption">${moveName(id)} · ${rank+1} 阶</div>`;
  const tabs=Object.keys(MOVES).map(k=>`<button data-move="${k}" class="move ${k}" aria-pressed="${k===id}">${skillIcon(k)}${MOVES[k].name}</button>`).join('');
  const steps=MOVE_STEPS.map((goal,i)=>`<li class="move ${id} ${i<=rank?'lit':''}">${skillIcon(id)}
    <b>${moveName(id,i)}</b><span>${i<=rank?'已学会 ✓':'还差 '+(goal-xp)+' 次'}</span></li>`).join('');
  drawVoyage('绝招进化',scene,`<div class="quest-tabs skill-path">${tabs}</div><ol class="growth-list">${steps}</ol>
    <small>打怪兽时第 3 题选招，第 6 题释放。每天每科首次通关时，所选绝招成长一次，自动用最高阶。</small>`,true);
}
function drawBook(){
  const team=shelfItems('monsters');
  const member=team.find(x=>x.id===bookId)||team.find(x=>x.id===currentBuddy())||team[0];
  const list=team.map(x=>`<button data-book="${x.id}" aria-pressed="${member===x}">${x.art}<small>${x.name}</small></button>`).join('');
  if(!member){
    drawVoyage('伙伴图鉴','<div class="world-land w0"></div><div class="portrait-stage">'+tile('awakening',6)+'</div>',
      '<p>打败一只怪兽，或孵出一只小伙伴，来这里翻开它的故事吧！</p><div class="quest-actions"><button data-page="nest">去看神秘蛋 ›</button></div>',true);
    return;
  }
  const id=bookId=member.id;
  const [story,trait,combo]=palTale(id),rank=palRank(id),xp=store.awake.pals[id]||0;
  const equipped=currentBuddy()===id;
  const zone=WORLDS.findIndex(w=>w.guard===id.split('__')[0]);
  const scene=`<div class="${worldClass(zone===-1?0:zone)}"></div><div class="portrait-stage">${member.art}</div>
    <div class="boss-caption">${palDate(id)} · ${trait}</div>`;
  const next=rank===2?'合击 · '+combo:'再成长 '+(PAL_STEPS[rank+1]-xp)+' 次'+(rank?'学会「'+combo+'」':'可进化');
  drawVoyage(member.name,scene,`<div class="tale"><p>${story}</p>
    <b>${['初遇','进化','默契'][rank]} · ${next}${!rank?' · 合击「'+combo+'」':''}</b></div>
    <div class="quest-actions"><button data-pal="${id}">${equipped?'已出战 ✓ · 休息':'一起出战 ›'}</button></div>
    <div class="shelf">${list}</div><small>每天每科首次通关时，同行的伙伴成长一次。</small>`,true);
}
function drawNest(){
  const a=store.awake,done=HATCHLINGS.filter(p=>a.found[p.id]);
  const complete=done.length===HATCHLINGS.length;
  const newborn=extraPal(hatched)&&a.found[hatched]?extraPal(hatched):null;
  const hero=newborn||complete&&done.at(-1);
  const art=hero?buddyArt(hero.id):tile('awakening',a.eggs||dailyProgress().left.length===1?7:6);
  const scene=`<div class="world-land horizon w3"></div><div class="nest-center ${hero?'newborn':a.eggs?'ready':''}">${art}</div>
    <div class="boss-caption">小伙伴 ${done.length} / ${HATCHLINGS.length}</div>`;
  const row=HATCHLINGS.map(p=>a.found[p.id]?`<button data-book="${p.id}">${buddyArt(p.id)}${p.zhName}</button>`:
    `<span>${tile('awakening',6)}未知</span>`).join('');
  const action=a.eggs?`<button data-hatch="one">点我破壳 · ${a.eggs} 枚</button>`:
    hero?`<button data-book="${hero.id}">认识${hero.zhName} ›</button>`:isTestProfile()?'<button data-hatch="demo">家长试玩 · 模拟破壳</button>':'';
  drawVoyage(newborn?'你好，'+newborn.zhName+'！':'神秘蛋小屋',scene,`<div class="egg-row">${row}</div>
    ${complete?'':storyProgress()}${action?'<div class="quest-actions">'+action+'</div>':''}
    <small>${complete?'四个伙伴都到家啦，去图鉴看看吧！':'一天集齐三科就有一枚蛋。可以留着以后孵，小伙伴不会重复。'}</small>`,true);
}

/* 庭院中的坐标按舞台百分比保存。点选后再点空地，与直接拖放等效。 */
function materials(){
  const starters=[['windmill','风车'],['flower','小花'],['bricks','砖块'],['sprout','嫩芽'],['star','星星']];
  return [...starters.map(([key,name])=>({key,name,art:picture(key)})),
    ...['builds','gems'].flatMap(k=>shelfItems(k).map(p=>({...p,key:k+'-'+p.id})))];
}
function homeGarden(editing){
  const a=store.awake,pool=materials(),tag=editing?'button':'span';
  return `<div class="world-land ${a.night?'horizon ':''}w5"></div>`+a.layout.map(({key,x,y,size},i)=>{
    const item=pool.find(p=>p.key===key);
    return item?`<${tag} class="garden-piece" ${editing?'data-piece="'+i+'" aria-pressed="'+(i===focusPiece)+'" aria-label="'+item.name+'"':''}
      style="left:${x}%;top:${y}%;width:${size}%">${item.art}</${tag}>`:'';
  }).join('');
}
function drawGarden(){
  const a=store.awake,full=a.layout.length>=12,chosen=a.layout[focusPiece];
  const list=materials().map((it,i)=>`<button data-material="${i}" ${full?'disabled':''}>${it.art}<small>${it.name}</small></button>`).join('');
  const tools=[['sky',a.night?'白天':'夜晚'],['shrink','缩小'],['grow','放大'],['remove','收起']].map(([k,name])=>
    `<button data-tool="${k}" ${k!=='sky'&&!chosen?'disabled':''}>${name}</button>`).join('');
  drawVoyage('自由搭建 · '+a.layout.length+'/12',homeGarden(true),`<div class="quest-tabs">${tools}</div><div class="shelf">${list}</div>
    <small>${full?'选中物品，点「收起」就能腾出空位。':'点下方的积木或宝石放入基地。拖一拖，或选中后点空地移动。'}</small>`,true);
}
function positionPiece(d,e){
  const rect=d.stage.getBoundingClientRect(),p=store.awake.layout[d.index];
  if(!p||!rect.width||!rect.height)return;
  p.x=cap(100*(e.clientX-rect.left-d.dx)/rect.width,13,87);
  p.y=cap(100*(e.clientY-rect.top-d.dy)/rect.height,19,81);
  d.btn.style.left=p.x+'%';d.btn.style.top=p.y+'%';
}
function bindWorkshop(){
  for(const file of ['horizons','awakening'])document.documentElement.style.setProperty('--'+file,'url("'+islandUrl(file+'.webp')+'")');
  const wrap=el('voyageSheet');
  wrap.onpointerdown=e=>{
    const btn=e.target.closest('button[data-piece]');
    if(!btn||!e.isPrimary||e.button!==0||dragPiece)return;
    const stage=btn.parentElement,r=btn.getBoundingClientRect();
    dragPiece={btn,stage,index:+btn.dataset.piece,pointer:e.pointerId,dx:e.clientX-r.left-r.width/2,dy:e.clientY-r.top-r.height/2};
    btn.setPointerCapture(e.pointerId);
  };
  wrap.onpointermove=e=>{
    if(dragPiece?.pointer===e.pointerId)positionPiece(dragPiece,e);
  };
  wrap.onpointerup=wrap.onpointercancel=wrap.onlostpointercapture=e=>{
    if(dragPiece?.pointer!==e.pointerId)return;
    focusPiece=dragPiece.index;dragPiece=null;
    saveStore();refreshWorkshop();
  };
  wrap.addEventListener('click',e=>{
    if(basePage!=='garden'||!e.target.matches('.base-scene,.base-scene>.world-land'))return;
    const btn=wrap.querySelector('[data-piece][aria-pressed=true]');
    if(!btn)return;
    positionPiece({btn,stage:btn.parentElement,index:focusPiece,dx:0,dy:0},e);
    saveStore();
  });
}
function gardenTool(action){
  const a=store.awake,p=a.layout[focusPiece];
  if(action==='sky')a.night=!a.night;
  else if(p&&action==='remove'){a.layout.splice(focusPiece,1);focusPiece=-1}
  else if(p)p.size=cap(p.size+(action==='grow'?4:-4),13,27);
}

/* 车库 · 原画各自的轮心坐标和尾翼高度，按 100 × 100 的车图比例定位。 */
const AXLES=[
  [36,[10,59,11],[45,71,12]],[34,[12,65,17],[39,71,19]],[38,[10,59,13],[44,70,13]],
  [39,[12,55,11],[52,66,12]],[35,[10,55,11],[45,66,13]],[35,[10,54,11],[44,65,13]],
  [43,[12,67,14],[47,73,15]],[43,[12,69,12],[25,72,12],[48,75,12]],
  [39,[18,64,12],[41,76,13]],[33,[13,62,11],[41,72,12]],[37,[9,59,11],[20,64,11],[37,74,12]],
  [28,[16,54,13],[44,69,14]],[35,[10,60,12],[31,68,14]],[33,[10,59,12],[39,71,14]],
  [38,[14,61,12],[50,70,13]]
];
const PARTS=[['车漆','原色','暖橘','青绿','蓝紫','玫红'],['轮胎','原装','星轮','磁悬轮'],['尾翼','原装','飞翼','双层翼'],['喷射','关闭','烈焰','电光']];
const partsOf=id=>store.awake.garage[id]||[0,0,0,0];
function tunedCar(id){
  const [hue,wheel,wing,jet]=partsOf(id),art=artForSprite('car_'+id);
  if(!art||(!hue&&!wheel&&!wing&&!jet))return art;
  const [tail,...centers]=AXLES[VOXEL_CARS.findIndex(c=>c.id===id)];
  const rims=!wheel?'':centers.map(([x,y,r])=>`<g transform="translate(${x} ${y}) scale(${r/14} ${r/10})">
    <circle r="10" fill="#112240" stroke="#293656" stroke-width="2.3"/>
    <circle r="8" fill="#213864" stroke="${wheel===2?'#4fffee':'#ffb624'}" stroke-width="2"/>
    ${wheel===1?'<path fill="#ffde68" d="M0-7 2-2 7-2 3 1 4 6 0 3-4 6-3 1-7-2-2-2Z"/>':'<circle r="4.5" fill="none" stroke="#5ef6ff" stroke-width="3" stroke-dasharray="6 3"/>'}
    <circle r="1.8" fill="white"/></g>`).join('');
  const spoiler=!wing?'':`<g transform="translate(1 ${tail-13})" stroke="#191b40" stroke-width="1.3" stroke-linejoin="round">
    <path fill="#485686" d="M8 6H13L19 18H15ZM29 4H34L38 16H34Z"/>
    <path fill="${wing===1?'#f85b25':'#2285ff'}" d="M0 0L36-4 45 2 7 7 0 4Z"/>
    <path fill="#fff9b3" stroke="none" d="M2 1L36-3 38-1 7 3Z"/>
    ${wing===2?'<path fill="#21e1ff" d="M1 7L35 4 43 8 6 13Z"/>':''}</g>`;
  return `<span class="tuned-car"><i style="filter:${hue?'sepia(.65) saturate(3) hue-rotate('+[0,336,100,202,283][hue]+'deg)':'none'}">${art}</i>
    ${jet?'<i class="jet jet-'+jet+'" style="top:'+(tail+11)+'%"></i>':''}
    <svg viewBox="0 0 100 100" aria-hidden="true">${spoiler}${rims}</svg></span>`;
}
function carFigure(id){
  return store.awake.garage[id]?islandSprite(tunedCar(id),{}):renderCarSvg(id,true);
}
function garageCars(){
  return VOXEL_CARS.filter(c=>store.unlockedCars.includes(c.id));
}
function drawGarage(){
  const cars=garageCars();
  const car=cars.find(c=>c.id===paintCar)||cars.find(c=>c.id===store.equippedCarId)||cars[0];
  const floor='<div class="world-land horizon w4"></div>';
  if(!car){
    drawVoyage('赛车工坊',floor+'<div class="turntable preview">'+artForSprite('car_phoenix')+'</div>',
      '<p>跑赢一场赛车，把第一辆车开回家，就能在这里改装啦！</p>'+
      (isTestProfile()?'<div class="quest-actions"><button data-demo-car="1">家长试玩 · 试装赛车</button></div>':''),true);
    return;
  }
  const id=paintCar=car.id,parts=partsOf(id);
  const show=`<div class="turntable">${tunedCar(id)}</div><div class="boss-caption">${plainName(car)}</div>`;
  const list=cars.map(c=>`<button data-car="${c.id}" aria-pressed="${id===c.id}">${artForSprite('car_'+c.id)}<small>${plainName(c)}</small></button>`).join('');
  const controls=PARTS.map(([name,...options],i)=>`<div class="part-row"><b>${name}</b>${options.map((o,j)=>
    `<button aria-label="${name} · ${o}" data-part="${i}" data-value="${j}" aria-pressed="${parts[i]===j}">${i===0&&j?'<i class="paint paint-'+j+'"></i>':o}</button>`).join('')}</div>`).join('');
  drawVoyage('赛车工坊',floor+show,`<div class="part-set">${controls}</div>
    <div class="quest-actions"><button data-drive="${id}">${store.equippedCarId===id?'已装备 ✓':'选这辆车'}</button></div>
    ${cars.length>1?'<div class="shelf car-shelf">'+list+'</div>':''}`,true);
}
function atelierClick(btn){
  const d=btn.dataset,a=store.awake;
  if(d.page){
    basePage=d.page;hatched=null;focusPiece=-1;
    bookId=currentBuddy();paintCar=store.equippedCarId;
  }else if(d.move)skillPage=d.move;
  else if(d.book){bookId=d.book;basePage='book'}
  else if(d.pal){
    if(!shelfItems('monsters').some(p=>p.id===d.pal))return true;
    store.voyage.buddy=currentBuddy()===d.pal?null:d.pal;
    if(currentBuddy())cue('withPal');
  }else if(d.hatch){
    if(d.hatch==='demo'&&isTestProfile()&&!a.eggs)a.eggs=1;
    hatched=hatchOne();
    if(hatched)SoundFX.fanfare();
  }else if(d.piece!==undefined)focusPiece=+d.piece;
  else if(d.material!==undefined){
    const part=materials()[+d.material];
    if(part&&a.layout.length<12){
      focusPiece=a.layout.length;
      a.layout.push({key:part.key,x:17+focusPiece%4*22,y:75-Math.floor(focusPiece/4)*22,size:20});
    }
  }else if(d.tool)gardenTool(d.tool);
  else if(d.demoCar&&isTestProfile()){
    store.unlockedCars.push('phoenix','jade-dragon');
    paintCar='phoenix';
  }else if(d.car)paintCar=d.car;
  else if(d.part!==undefined&&garageCars().some(c=>c.id===paintCar)){
    const parts=partsOf(paintCar);
    parts[+d.part]=+d.value;
    a.garage[paintCar]=parts;
  }else if(d.drive&&garageCars().some(c=>c.id===d.drive)){
    store.equippedCarId=d.drive;
    session.race.carId=d.drive;
  }else return false;
  saveStore();SoundFX.brickSnap();
  if(d.page||d.hatch||d.book||d.car)drawBase();
  else refreshWorkshop();
  return true;
}
