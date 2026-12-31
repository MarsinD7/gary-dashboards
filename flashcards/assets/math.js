/* Vol.10 · 数学学院。题面和答案共用一份数据，数字、坐标和图形在本机生成。 */
const MATH_NAMES={mix:'混合',add:'加法',sub:'减法',count:'统计',grid:'坐标',compare:'比大小',
  shape:'几何',split:'数的分合',pattern:'找规律',measure:'测量估算',logic:'逻辑推理',space:'空间积木'};
const MATH_TOPICS=Object.keys(MATH_NAMES).slice(1);
const mathLines={
  add:'加一加，一共有多少呢？',
  sub:'减一减，还剩下多少呢？',
  count:'数一数，有几个苹果？',
  stats:'看一看两根柱子，相差几格呢？',
  grid:'宝箱在哪里？先往右数，再往上数。',
  route:'从宝箱出发，跟着箭头走，最后停在哪一格？',
  compare:'比一比，中间放哪个符号呢？',
  sides:'沿着外圈数一数，一共有几条边？',
  corners:'数一数，这个图形有几个角？',
  mirror:'看一看，镜子里会是什么样子？',
  split:'分一分，另一边应该放几块？',
  ten:'还差几格，就能凑成十呢？',
  missing:'问号里藏着哪个数？',
  pattern:'找找规律，下一个是什么呢？',
  series:'数字排排队，下一个是几？',
  measure:'量一量，小火车有几块积木那么长？',
  ruler:'看刻度，这支铅笔长几格？',
  tall:'哪座塔最高？',
  heavy:'哪一边更重？',
  estimate:'估一估，最接近几个？',
  odd:'哪只小怪兽和大家不一样？',
  horns:'找一找，哪只有两只角？',
  wings:'找一找，哪只长着翅膀？',
  both:'找出有两只角，还有翅膀的小怪兽。',
  noWing:'找出有两只角，没有翅膀的小怪兽。',
  noHorn:'找出没有角，但是有翅膀的小怪兽。',
  neither:'找出没有角，也没有翅膀的小怪兽。',
  space:'这里用了几块积木？可以转一转，看看背面。',
  hidden:'数数一共有几块，下面藏着的积木也要算哦！',
  tipAdd:'把两种颜色的积木合起来数。',
  tipSub:'只数留下的积木，打叉的不用数。',
  tipGraph:'从短的那根往上数，看看多了几格。',
  tipGrid:'先看下面的数字，再看左边的数字。',
  tipCompare:'大口朝着大数，一样大就用等号。',
  tipShape:'从小圆点出发，遇到拐弯，就数一次。',
  tipMirror:'沿着虚线对折，看哪一块能对上。',
  tipSplit:'先数有颜色的，再数空格。',
  tipPattern:'看看前面，哪一组又出现了？',
  tipNumber:'先看前两个数，相差多少。',
  tipRuler:'从左边开始，只数中间的格子。',
  tipLogic:'先看看头上的角，再看看两边的翅膀。',
  tipSpace:'一层一层地数，再加起来。',
  tipScale:'重的那一边，压得更低。',
  tipHigh:'从同一条线出发，看谁离天空最近。',
  tipEstimate:'五个一组，看看大约有几组。',
  tipCount:'只数红苹果，每个苹果数一次。',
  newBadge:'毛裤，新的徽章到手啦！快去基地看看吧！',
  win:'六道数学题都完成啦，真棒！',
  defend:'小怪兽来了！我们一起守护城堡吧！',
  choose:'选个位置，放上小炮塔吧！'
};
const isMath=()=>store.prefs.lang==='math';
const isGuard=()=>getGameType()==='guard';
const mathInt=(a,b)=>a+Math.floor((session.lessonRandom||Math.random)()*(b-a+1));
const mathPick=arr=>arr[mathInt(0,arr.length-1)];
const sequence=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const repeatArt=(n,fn)=>sequence(n,fn).join('');
const mathPoint=(x,y)=>'('+x+', '+y+')';
const mathSign=(x,y)=>x===y?'=':x>y?'>':'<';

function mathState(raw={}){
  const badges=MATH_TOPICS.filter(k=>raw?.badges?.includes?.(k));
  return {badges,played:raw?.played||'',worn:badges.includes(raw?.worn)?raw.worn:null,day:typeof raw?.day==='string'?raw.day:'',
    recent:Array.isArray(raw?.recent)?raw.recent.filter(t=>MATH_TOPICS.includes(t)).slice(-32):[],
    seen:Array.isArray(raw?.seen)?raw.seen.filter(s=>typeof s==='string').slice(-90):[],
    skills:raw?.skills&&typeof raw.skills==='object'?raw.skills:{}};
}
function mathNumberOptions(answer,lo=0,hi=20){
  const near=shuffle([-3,-2,-1,1,2,3]).map(n=>answer+n).filter(n=>n>=lo&&n<=hi);
  return shuffle([answer,...near.slice(0,2)]);
}
function mathProblem(topic,hard){
  const rand=mathInt,pick=mathPick;
  let task=topic,tip,answer,values,d={};
  switch(topic){
    case 'add':
    case 'sub':{
      // 进阶交替使用跨十和不跨十的算式，所有结果在 0 到 20 内。
      const minus=topic==='sub',limit=hard?20:10;
      const cross=hard&&rand(0,2)>0;
      const total=cross?rand(11,17):rand(hard?11:2,limit);
      const b=cross?rand(total-9,9):rand(1,minus?total:total-1);
      d={a:minus?total:total-b,b,op:minus?'−':'+'};
      answer=Learning.operation(topic,d.a,b);
      tip=minus?'tipSub':'tipAdd';
      break;
    }
    case 'count':{
      if(hard){
        task='stats';tip='tipGraph';
        const [a,b]=shuffle(sequence(9,i=>i+1));
        d={a,b};answer=Math.abs(a-b);
      }else{
        tip='tipCount';
        answer=rand(1,8);
        d.fruits=shuffle(sequence(rand(answer+1,10),i=>i<answer?'apple':'pear'));
      }
      break;
    }
    case 'grid':{
      const size=hard?5:3, x=rand(1,size),y=rand(1,size);
      const dest=n=>pick(sequence(size,i=>i+1).filter(k=>k!==n&&Math.abs(k-n)<=2));
      const u=hard?dest(x):x,v=hard?dest(y):y;
      d={size,x,y,u,v};
      task=hard?'route':'grid';tip='tipGrid';
      answer=mathPoint(u,v);
      const near=hard?[mathPoint(x,v),mathPoint(u,y),mathPoint(x,y)]:
        [mathPoint(dest(x),y),mathPoint(x,dest(y))];
      values=shuffle([answer,...shuffle(near).slice(0,2)]);
      break;
    }
    case 'compare':{
      const n=hard?20:10;
      const a=rand(1,n),b=rand(0,3)===0?a:rand(1,n);
      const expr=x=>{
        if(!hard)return String(x);
        const plus=x===20||(x>1&&rand(0,1));
        const v=rand(1,plus?x-1:n-x);
        return plus?(x-v)+' + '+v:(x+v)+' − '+v;
      };
      d={a,b,left:expr(a),right:expr(b)};
      answer=Learning.operation(topic,a,b);values=['<','=','>'];tip='tipCompare';
      break;
    }
    case 'shape':{
      if(hard&&rand(0,2)===0){
        task='mirror';tip='tipMirror';
        // 三乘三格，唯一的镜像。拒绝左右或上下对称的原图。
        const flipX=m=>m.map(i=>i+2-2*(i%3)).sort();
        const flipY=m=>m.map(i=>i+6-6*Math.floor(i/3)).sort();
        const start=pick([[0,1,3,6],[0,3,4,5,7],[0,1,4,7],[1,4,5,6,7],[0,1,2,3,7]]);
        const a=rand(0,1)?flipY(start):start;
        const form=rand(0,1)?a:flipX(a);
        d={form};answer=flipX(form).join('');
        values=shuffle([answer,form.join(''),flipY(form).join('')]);
      }else{
        task=pick(['sides','corners']);tip='tipShape';
        answer=rand(hard?5:3,hard?9:6);
        d={n:answer,angle:hard?rand(1,35):pick([0,15,30])};
        values=mathNumberOptions(answer,3,10);
      }
      break;
    }
    case 'split':{
      task=hard?pick(['ten','missing','missing']):'split';tip='tipSplit';
      const total=task==='ten'?10:hard?rand(11,20):rand(4,10);
      const a=rand(1,total-1);
      d={total,a,reverse:hard&&task==='missing'&&!!rand(0,1)};
      answer=Learning.operation(topic,total,a);values=mathNumberOptions(answer,0,total);
      break;
    }
    case 'pattern':{
      if(hard&&rand(0,1)){
        const jump=pick([2,3,4]),desc=rand(0,1),low=rand(0,20-4*jump);
        d.row=sequence(5,i=>low+(desc?4-i:i)*jump);
        answer=d.row.pop();task='series';tip='tipNumber';
      }else{
        tip='tipPattern';
        const pieces=shuffle(['star','heart','drop','leaf']);
        const pattern=hard?pick(['001','011','012','010']):'01';
        const k=2*pattern.length+rand(0,1);
        d.row=sequence(k,i=>pieces[pattern[i%pattern.length]]);
        d.period=pattern.length;
        answer=pieces[pattern[k%pattern.length]];
        values=shuffle(pieces.slice(0,3));
      }
      break;
    }
    case 'measure':{
      task=hard?pick(['ruler','ruler','estimate']):pick(['measure','tall','heavy']);
      if(task==='heavy'){
        d.low=rand(0,1);tip='tipScale';values=['左边','右边'];answer=values[d.low];
      }else if(task==='tall'){
        d.heights=shuffle([2,3,4,5,6]).slice(0,3);tip='tipHigh';
        values=['左边','中间','右边'];answer=values[d.heights.indexOf(Math.max(...d.heights))];
      }else if(task==='estimate'){
        answer=pick([5,10,15]);tip='tipEstimate';
        d.n=answer+pick([-2,-1,1,2]);values=[5,10,15];
      }else{
        d.start=hard?rand(1,4):0;
        answer=rand(2,hard?10-d.start:7);
        d.end=d.start+answer;tip='tipRuler';
      }
      break;
    }
    case 'logic':{
      // 位 1 代表角，位 2 代表翅膀。进阶的两个干扰项各满足一个条件。
      tip='tipLogic';
      if(hard){
        answer=rand(0,3);task=['neither','noWing','noHorn','both'][answer];
        values=shuffle([answer,answer^1,answer^2]);
      }else{
        task=pick(['odd','horns','wings']);
        const attr=rand(0,3),change=pick([1,2,3]);
        d.faces=task==='odd'?[attr,attr,attr^change]:task==='horns'?[0,2,pick([1,3])]:[0,1,pick([2,3])];
        const order=shuffle([0,1,2]);
        d.faces=order.map(i=>d.faces[i]);
        answer=order.indexOf(2);values=[0,1,2];
      }
      break;
    }
    case 'space':{
      tip='tipSpace';task=hard?'hidden':'space';
      const w=hard?3:2,h=2;
      const heights=hard?sequence(w*h,()=>rand(1,3)):shuffle([1,1,rand(1,2),rand(0,2)]);
      d={w,h,heights};answer=heights.reduce((sum,x)=>sum+x,0);
      break;
    }
    default:throw Error('Unknown math topic '+topic);
  }
  values??=mathNumberOptions(answer,0,hard?20:10);
  return {kind:'math_'+topic,lang:'zh',topic,task,tip,hard,d,answer,speakText:mathLines[task],
    choices:values.map(value=>({value,isAnswer:value===answer}))};
}


/* 每个玩法独立保存当前局的题目和提示次数。换页再回来仍是同一道题。 */
function drawMath(mode){
  const state=store.math,hard=isHardMode();
  if(!session.started)return mathProblem(mode==='mix'?'add':mode,hard);
  const b=challenge();
  session.reviewId=null;
  if(b.problem&&b.problem.step===getCurrentRoundStepNum()){
    session.wrongStreak=b.problem.misses||0;
    return b.problem;
  }
  const topics=b.topics??=[];
  let topic=mode;
  if(mode==='mix'){
    // 先补上上一局没练到的，再从较早出现的题型里补足一局。保留随机顺序。
    const last=b.previous??=state.recent.slice(-6);
    const candidates=MATH_TOPICS.filter(k=>!topics.includes(k));
    const fresh=candidates.filter(k=>!last.includes(k));
    const eligible=fresh.length?fresh:shuffle(candidates).sort((a,b)=>state.recent.lastIndexOf(a)-state.recent.lastIndexOf(b)).slice(0,3);
    const due=dueReview(eligible.map(topic=>({topic,id:'math_'+topic})));
    if(due)b.spaced=(b.spaced||0)+1;
    topic=due?.topic||mathPick(eligible);
  }
  const level=pace();
  let q,signature,count=0;
  const history=session.learningRows||[];
  for(let i=0;i<18;i++){
    const option=mathProblem(topic,hard);
    const original=JSON.stringify([option.task,option.d,option.answer]);
    const key=Learning.describe(option).question_id;
    if(!Learning.valid(option))continue;
    if((state.seen.includes(original)||state.seen.includes(key))&&i<17)continue;
    const delta=q?Learning.rank(q,history)-Learning.rank(option,history):0;
    if(!count||delta>0||(!delta&&!state.seen.includes(key)&&level*(mathLoad(option)-mathLoad(q))>0)){
      q=option;signature=key;
    }
    if(++count>=(level||history.length?3:1))break;
  }
  if(!q)throw Error('Missing verified math variant');
  q.step=getCurrentRoundStepNum();
  if(isGuard()&&!q.step)q.intro='defend';
  if(isBattleGame())prepareDuel(q);
  b.problem=q;
  if(practiceOnly())return q;
  if(mode==='mix')state.recent=[...state.recent,topic].slice(-32);
  state.seen=[...state.seen,signature].slice(-90);
  saveStore();
  return q;
}
function mathHit(q){
  const b=challenge();
  (b.topics??=[]).push(q.topic);
  b.problem=null;
  if(practiceOnly())return;
  const key=(q.hard?'hard':'normal')+'_'+q.topic;
  const stats=store.math.skills[key]??={total:0,clean:0};
  stats.total++;
  if(!q.hinted&&!q.misses)stats.clean++;
  saveStore();
}
function mathWin(day){
  const m=store.math;
  const left=(challenge().topics||[]).filter(k=>!m.badges.includes(k));
  session.mathBadge=null;
  if(m.day!==day&&left.length){
    const id=mathPick(left);
    m.day=day;m.badges.push(id);m.worn??=id;
    session.mathBadge=id;
  }
  m.played=day;
}
const medalIcons=['+','−','▥','⌖','=','△','⑩','◆','↔','?','⬡'];
function mathMedal(id){
  const i=MATH_TOPICS.indexOf(id);
  if(i<0)return '';
  return `<span class="math-medal" style="--hue:${(i*137+197)%360}" aria-label="${MATH_NAMES[id]}徽章"><i>${medalIcons[i]}</i></span>`;
}
function showMathWin(){
  const id=session.mathBadge,m=store.math;
  const earned=m.day===getTodayKey();
  el('celebrateSub').innerHTML=id?mathMedal(id)+'获得'+MATH_NAMES[id]+'徽章！':
    m.badges.length===MATH_TOPICS.length?'数学徽章全部集齐啦！':earned?'今天的徽章已获得，明天再来！':'试试还没拿到徽章的题型吧！';
  el('btnCelebrateMuseum').textContent=`去基地换徽章 · ${m.badges.length} / ${MATH_TOPICS.length} ›`;
}
function resetMathRounds(){
  leaveCup();
  // 数学难度与语言分开。只清数学局，保留中英文打到一半的进度。
  session.budgets={};
  session.roundIndex=0;session.lives=getMaxMistakes();
  session.rescue={step:0,buddy:null,route:null};
  session.usedIds.clear();
  resetBattleWithNewMonster();resetRaceWithNewCar();resetMineWithNewGem();
  renderShellChrome();nextQuestion(false);
}
function paintMathTopics(strip){
  const mode=store.prefs.mathMode;
  strip.innerHTML=Object.entries(MATH_NAMES).map(([id,name])=>`<button type="button" data-topic="${id}" class="group-chip ${mode===id?'active':''}" aria-pressed="${mode===id}">${name}${store.math.badges.includes(id)?' ✓':''}</button>`).join('');
}
function mathSettings(){
  const hard=isHardMode();
  const modes=Object.entries(MATH_NAMES).map(([id,name])=>`<button class="seg-opt ${id===store.prefs.mathMode?'active':''}" data-pref="mathMode" data-val="${id}">${name}</button>`).join('');
  const records=MATH_TOPICS.map(k=>{
    const stat=store.math.skills[store.prefs.mathDifficulty+'_'+k];
    return stat?`<span>${MATH_NAMES[k]}　${stat.clean} / ${stat.total}</span>`:'';
  }).join('');
  return `<div class="setting-row"><div class="setting-info"><div class="setting-label">数学难度</div>
    <div class="setting-hint">${hard?'20 以内进退位、路线、读图与推理。每局可提示 3 次，答错 3 次结束。':'10 以内看图计算、数边和找规律。连错两次会有提示，可以一直试。'}只影响数学，切换难度或题型会重开数学挑战。</div></div>
    ${Learning.difficulty('mathDifficulty',hard)}</div>
    <div class="setting-row-col"><div class="setting-label">数学题型</div><div class="setting-hint">混合每局 6 种，优先轮到没练过的题型。也可以选一项单练。</div>
    <div class="math-modes">${modes}</div></div>
    <div class="setting-row-col"><div class="setting-label">${hard?'进阶':'初级'} · 独立答对 / 完成题数</div>
    <div class="math-records">${records||'还没答题，来试试吧！'}</div>
    <div class="setting-hint">用过提示或答错后改对只计入完成题数。每天数学首次通关可得 1 枚徽章，可在基地佩戴。再练不计入统计。</div></div>`;
}

/* 插图均使用同一坐标系。格子、物品和刻度按题目的原始数值绘制。 */
const mColors=['#248ae6','#ff9c28','#26b887','#b67cfc','#ea4a75','#05acc8'];
const mText=(x,y,t,size=25,c='#183865')=>`<text x="${x}" y="${y}" text-anchor="middle" fill="${c}" font-weight="900" font-size="${size}">${t}</text>`;
const mRect=(x,y,w,h,c,r=5,more='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}" ${more}/>`;
const mLine=(x,y,X,Y,c='#85a8c7',w=2,more='')=>`<path d="M${x} ${y}L${X} ${Y}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" ${more}/>`;
const mGroup=(x,y,k,what)=>`<g transform="translate(${x} ${y}) scale(${k})">${what}</g>`;
const mDot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
function mathSvg(content,w=360,h=190){
  return `<svg viewBox="0 0 ${w} ${h}" class="m-art" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${content}</svg>`;
}
function mathBrick(x,y,w,c=mColors[0]){
  return mGroup(x,y,w/30,mRect(0,0,30,30,c,7)+mRect(0,5,30,25,'#16205b24',7)+mRect(1,1,28,23,c,6)+mRect(4,2,22,4,'#fff6',3)+mDot(15,15,7,'#16205b28')+mDot(15,13,7,c)+mLine(12,10,16,9,'#ffffff88',2));
}
function counters(total,a,minus,empty=false){
  const w=total>10?28:37,cols=total>10?10:5,rows=Math.ceil(total/cols);
  const x=180-Math.min(total,cols)*w/2+2,y=125-(rows*w)/2;
  return repeatArt(total,i=>{
    const u=x+i%cols*w,v=y+Math.floor(i/cols)*w,k=w-4;
    if(i>=a&&empty)return mRect(u,v,k,k,'#fff',5,'stroke="#9ab5d2" stroke-width="2" stroke-dasharray="5 3"');
    return mathBrick(u,v,k,i<a?mColors[0]:minus?'#c8d3df':mColors[1])+
      (minus&&i>=a?mLine(u+5,v+5,u+k-5,v+k-5,'#df395c',4)+mLine(u+k-5,v+5,u+5,v+k-5,'#df395c',4):'');
  });
}
function mathFruit(x,y,apple,scale=1){
  return mGroup(x,y,scale,`<path d="M0 -11Q0 -24 -6 -26" fill="none" stroke="#794514" stroke-width="3"/>
    <path d="M0 -17Q1 -30 15 -26Q10 -16 0 -17" fill="#278642"/>
    <path d="${apple?'M0 -14 C23 -26 28 5 13 18 Q8 23 0 20 Q-10 24 -15 16 C-27 -3 -19 -25 0 -14':'M0 -17 C13 -17 8 -6 17 5 Q27 26 0 23 Q-27 26 -17 5 C-8 -6 -13 -17 0 -17'}" fill="${apple?'#e53650':'#9cc716'}"/>
    <path d="M-11 -4Q-14 -1 -13 5" stroke="white" stroke-opacity=".7" fill="none" stroke-width="5" stroke-linecap="round"/>`);
}
function mathChart(q){
  const {a,b}=q.d,hi=Math.max(a,b),lo=Math.min(a,b);
  return repeatArt(10,j=>mLine(94,168-16*j,266,168-16*j,'#d5e6f4')+mText(78,173-16*j,j,14))+
    [a,b].map((h,i)=>repeatArt(h,j=>mRect(109+i*84,153-16*j,58,15,mColors[i],3))).join('')+
    (q.hinted?mLine(103,168-16*lo,283,168-16*lo,'#643db5',3,'stroke-dasharray="6 6"')+
    repeatArt(hi-lo,j=>mDot(279,160-16*(lo+j),5,'#8b47cf')):'');
}
function mathCompass(q){
  const {size,x,y,u,v}=q.d,w=size===3?47:30,ox=size===3?115:56,oy=158;
  const X=i=>ox+(i-.5)*w,Y=j=>oy-(j-.5)*w;
  let s=repeatArt(size,i=>mText(X(i+1),181,i+1,20,'#176abc')+mText(ox-17,Y(i+1)+7,i+1,20,'#137852')+
    repeatArt(size,j=>mRect(ox+i*w+1,oy-(j+1)*w+1,w-2,w-2,((i+j)%2?'#c5edfc':'#d6f3e8'),5)));
  const arrows=(u>x?'→':'←').repeat(Math.abs(u-x))+' '+(v>y?'↑':'↓').repeat(Math.abs(v-y));
  if(size===5)s+=mText(284,73,'跟着走',20)+mRect(212,88,144,52,'#fff0c6',14)+mText(284,124,arrows,27,'#994500');
  if(q.hinted||q.solved){
    s+=mLine(X(x),Y(y),X(u),Y(y),'#923ebe',5)+mLine(X(u),Y(y),X(u),Y(v),'#923ebe',5);
    s+=mLine(X(u),Y(v),X(u),oy+4,'#176abc',3,'stroke-dasharray="4 5"')+mLine(ox-5,Y(v),X(u),Y(v),'#137852',3,'stroke-dasharray="4 5"');
    if(size===5)s+=mDot(X(u),Y(v),8,'#923ebe');
  }
  return s+mGroup(X(x),Y(y),w/36,mRect(-15,-12,30,25,'#814016',5)+mRect(-13,-11,26,8,'#ffb121',3)+mRect(-13,0,26,10,'#d16a1a',2)+mRect(-4,-5,8,10,'#ffdc40',2)+mDot(0,-1,2,'#774d00'));
}
function mathPolygon(q){
  const {n,angle}=q.d;
  const pts=sequence(n,i=>{
    const a=2*Math.PI*i/n+angle*Math.PI/180-Math.PI/2;
    return [180+81*Math.cos(a),95+81*Math.sin(a)];
  });
  let s=`<polygon points="${pts.join(' ')}" fill="#bbebff" stroke="#1570ba" stroke-width="6" stroke-linejoin="round"/>`;
  pts.forEach(([x,y],i)=>{
    const [u,v]=pts[(i+1)%n];
    if(q.hinted)s+=mLine(x,y,u,v,mColors[i%6],6);
    if(q.hinted||i===0)s+=mDot(x,y,8,'#fff')+mDot(x,y,5,i===0?'#df394f':'#1e518a');
  });
  return s;
}
const mathMosaic=mask=>repeatArt(9,i=>mRect(2+i%3*30,2+Math.floor(i/3)*30,27,27,mask.includes(String(i))?'#078ed1':'#dfebf6',5));
function mathSymbol(shape){
  const path={heart:'M0 18C-38 -5 -11 -29 0 -13C11 -29 38 -5 0 18',star:'M0 -23L7 -8L22 -6L11 5L14 21L0 13L-14 21L-11 5L-22 -6L-7 -8Z',drop:'M0 -23C60 37 -60 37 0 -23',leaf:'M-15 17Q-26 -21 18 -19Q24 26 -15 17'}[shape];
  const c={heart:'#eb4564',star:'#ffb200',drop:'#1794dd',leaf:'#18b783'}[shape];
  return `<path d="${path}" transform="translate(0 4)" fill="#1f386744"/><path d="${path}" fill="${c}"/>`+mDot(-5,-5,4,'#ffffff77');
}

function mathMonster(bits,body='#8862df'){
  const horns=bits&1,wings=bits&2;
  return `<g stroke="#493267" stroke-width="2" stroke-linejoin="round">
    ${wings?'<path d="M32 56Q28 30 1 26Q0 39 8 43Q-1 47 19 55Q12 60 32 66M68 56Q72 30 99 26Q100 39 92 43Q101 47 81 55Q88 60 68 66" fill="#7de9ff"/>':''}
    <ellipse cx="36" cy="78" rx="12" ry="7" fill="${body}"/><ellipse cx="64" cy="78" rx="12" ry="7" fill="${body}"/>
    ${horns?'<path d="M24 37L25 3L44 30M76 37L75 3L56 30" fill="#ffbf30"/>':''}
    <rect x="21" y="24" width="58" height="51" rx="21" fill="${body}"/>
    <ellipse cx="38" cy="45" rx="10" ry="12" fill="white"/><ellipse cx="62" cy="45" rx="10" ry="12" fill="white"/>
    <path d="M42 61Q50 70 58 61" stroke-width="3" fill="#fff" stroke-linecap="round"/></g>`+
    [39,61].map(x=>mDot(x,46,6,'#27224e')+mDot(x+2,43,2.5,'#fff')).join('');
}
function mathBalance(d){
  const x=d.low?65:130,y=195-x;
  return mLine(67,x,293,y,'#126898',10)+`<path d="M180 94L138 165H222Z" fill="#ffab1f" stroke="#ae6000" stroke-width="4"/>`+
    mDot(180,97,11,'#fff')+mDot(180,97,7,'#2468b3')+
    [x,y].map((h,i)=>mLine(41+209*i,h,110+209*i,h,'#275380',9)+mathBrick(52+i*208,h-55,52,mColors[i])).join('');
}
function mathMeasure(q){
  const {start,end}=q.d,train=q.task==='measure',w=train?39:31,x=180-w*(train?7:10)/2;
  let s='';
  if(train){
    s=repeatArt(end,i=>mathBrick(x+i*w+1,109,w-2,mColors[i%2]));
    s+=mGroup(x,0,1,mRect(0,60,w*end,35,'#e94841',10)+mRect(5,37,36,40,'#ee514a')+mRect(12,43,22,22,'#b5f1ff')+
      mRect(w*end-24,38,14,27,'#1c6190')+mRect(w*end-28,37,22,8,'#103557')+
      repeatArt(end,i=>mDot(w*(i+.5),94,12,'#163453')+mDot(w*(i+.5),94,6,'#e1f0ff')));
  }else{
    s=mRect(x-10,91,w*10+20,68,'#ffda69',9)+repeatArt(11,i=>mLine(x+i*w,93,x+i*w,115,'#794200',3)+mText(x+i*w,144,i,18,'#66360f'));
    s+=mGroup(x+start*w,35,1,mRect(0,0,(end-start)*w-23,32,'#f39822')+mRect(0,16,(end-start)*w-23,16,'#ee7624')+mRect(0,0,16,32,'#ed6687')+mRect(15,0,11,32,'#99b4c4',0)+
      `<path d="M${(end-start)*w-24} 0l24 16-24 16" fill="#efb773"/><path d="M${(end-start)*w-9} 10l9 6-9 6" fill="#273549"/>`);
    for(const i of [start,end])s+=mLine(x+i*w,69,x+i*w,91,'#664bba',3,'stroke-dasharray="4 5"');
  }
  if(q.hinted)s+=repeatArt(end-start,i=>mDot(x+(start+i+.5)*w,train?161:102,6,'#17815f'));
  return s;
}

/* 在三维网格上放方块，按当前观察方向投影，远处先画。 */
function mathStack(q){
  const {w,h,heights}=q.d,angle=(q.angle||0)+Math.PI/4;
  const cs=Math.cos(angle),sn=Math.sin(angle);
  const layers=Math.max(...heights),scale=layers>=3?28:33;
  const depth=(x,y)=>x*sn+y*cs;
  const project=([x,y,z])=>[165+(x*cs-y*sn)*scale,95+(depth(x,y)*.52+(layers/2-z)*.854)*scale];
  const face=(points,color)=>`<polygon points="${points.map(project).join(' ')}" fill="${color}" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/>`;
  const cubes=[];
  heights.forEach((n,i)=>{
    const x=i%w-w/2,y=Math.floor(i/w)-h/2;
    for(let j=0;j<n;j++)cubes.push([x,y,j]);
  });
  let s=face([[-w/2,-h/2,0],[w/2,-h/2,0],[w/2,h/2,0],[-w/2,h/2,0]],'#bdd5ea');
  const colors=[['#2796eb','#2254b7','#76daff'],['#fe9525','#e45316','#ffdb52'],['#2dc183','#0b8b74','#97e88e']];
  cubes.sort(([x,y,z],[a,b,c])=>depth(x-a,y-b)+(z-c)*.6);
  for(const [x,y,z] of cubes){
    const palette=colors[z],u=sn>=0?x+1:x,v=cs>=0?y+1:y;
    s+=face([[u,y,z],[u,y+1,z],[u,y+1,z+1],[u,y,z+1]],palette[0]);
    s+=face([[x,v,z],[x+1,v,z],[x+1,v,z+1],[x,v,z+1]],palette[1]);
    s+=face([[x,y,z+1],[x+1,y,z+1],[x+1,y+1,z+1],[x,y+1,z+1]],palette[2]);
  }
  if(q.hinted)s+=repeatArt(layers,i=>mathBrick(286,132-i*41,27,colors[i][0])+mText(332,154-i*41,heights.filter(n=>n>i).length,24));
  return s;
}
function mathDiagram(q){
  const {task,d,hinted,solved,answer}=q;
  const unknown=solved?answer:'?';
  const equation=(s,high=false)=>mText(180,high?67:115,s,47);
  const guide=hinted||!q.hard;
  switch(task){
    case 'add':
    case 'sub':{
      const sub=task==='sub';
      return equation(`${d.a} ${d.op} ${d.b} = ${unknown}`,guide)+(guide?counters(sub?d.a:answer,sub?answer:d.a,sub):'');
    }
    case 'split':
    case 'missing':
    case 'ten':{
      const exp=d.reverse?`${d.total} − ${unknown} = ${d.a}`:`${d.a} + ${unknown} = ${d.total}`;
      return equation(exp,guide||task==='ten')+(guide||task==='ten'?counters(d.total,d.a,false,!solved):'');
    }
    case 'count':return d.fruits.map((fruit,i)=>mathFruit(50+i%5*65,d.fruits.length>5?60+Math.floor(i/5)*79:94,fruit==='apple',1.18)).join('');
    case 'stats':return mathChart(q);
    case 'grid':case 'route':return mathCompass(q);
    case 'compare':{
      const row=guide?76:111;
      const symbol=unknown==='<'?'&lt;':unknown==='>'?'&gt;':unknown;
      return mText(80,row,d.left,34)+mText(280,row,d.right,34)+mRect(149,row-44,62,60,'#ffeaaf',15)+mText(180,row+2,symbol,43,'#954203')+
        (guide?[d.a,d.b].map((n,i)=>hinted&&q.hard?mText(80+200*i,146,n,39,mColors[i]):
          repeatArt(n,k=>mathBrick(12+200*i+k%5*28,97+Math.floor(k/5)*29,26,mColors[i]))).join(''):'');
    }
    case 'sides':case 'corners':return mathPolygon(q);
    case 'mirror':return mGroup(34,31,1.4,mathMosaic(d.form.join('')))+mLine(180,17,180,173,'#aa52cf',4,'stroke-dasharray="6 6"')+
      mGroup(198,31,1.4,mathMosaic(solved?answer:hinted?answer.split('').filter(v=>v%3===0).join(''):''))+(solved?'':mText(266,109,'?',40));
    case 'series':return [...d.row,unknown].map((n,i)=>mRect(10+i*69,66,62,61,i===4?'#ffedc9':'#d8efff',15)+mText(41+i*69,109,n,34)).join('')+
        (hinted?repeatArt(4,i=>mText(75+69*i,53,(d.row[1]>d.row[0]?'+':'')+(d.row[1]-d.row[0]),21,'#7d48c7')):'');
    case 'pattern':{
      const w=344/(d.row.length+1);
      return [...d.row,unknown].map((shape,i)=>{
        const x=8+(i+.5)*w;
        return (shape==='?'?mText(x,109,'?',38):mGroup(x,94,w/54,mathSymbol(shape)))+
          (hinted?mLine(x-w*.44,140,x+w*.44,140,mColors[Math.floor(i/d.period)%3],6):'');
      }).join('');
    }
    case 'heavy':return mathBalance(d);
    case 'tall':return mLine(17,172,343,172,'#246180',4)+d.heights.map((h,i)=>repeatArt(h,j=>mathBrick(57+i*110,145-26*j,26,mColors[i]))).join('');
    case 'measure':case 'ruler':return mathMeasure(q);
    case 'estimate':return repeatArt(d.n,i=>mGroup(31+i%5*59+(i%3)*6,27+Math.floor(i/5)*45,.78,mathSymbol('star')));
    case 'space':case 'hidden':return mathStack(q);
    case 'odd':case 'wings':case 'horns':case 'both':case 'noHorn':case 'noWing':case 'neither':{
      const code={odd:'找不同',horns:'有角',wings:'有翅膀',both:'有角  ＋  有翅膀',noHorn:'没角  ＋  有翅膀',noWing:'有角  ＋  没翅膀',neither:'没角  ＋  没翅膀'};
      return mText(180,64,code[task],30,'#3f398e')+q.choices.map(({value},i)=>`<g data-logic="${i}">${mGroup(22+110*i,84,.95,mathMonster(d.faces?d.faces[value]:value))}</g>`).join('');
    }
  }
}
function choiceLabel(q,value){
  if(q.topic==='logic')return ['左边','中间','右边'][q.choices.findIndex(c=>c.value===value)];
  if(q.task==='mirror')return mathSvg(mathMosaic(value),92,92);
  if(q.task==='pattern')return mathSvg(mGroup(30,30,1,mathSymbol(value)),60,60);
  return String(value).replace('<','&lt;');
}
function renderMath(q,prompt,board){
  const short={odd:'哪只不一样？',route:'跟着箭头走到哪里？',compare:'中间填什么符号？',stats:'两根柱子相差几格？',grid:'宝箱在哪一格？',
    hidden:'一共有几块积木？',space:'转一转，有几块积木？',measure:'火车有几块积木长？',sides:'有几条边？',corners:'有几个角？',mirror:'找出镜子里的图形',
    pattern:'下一个是什么？',series:'下一个数是几？',count:'有几个苹果？',estimate:'大约有几颗星？',ruler:'铅笔长几格？',split:'另一边分几块？',ten:'还差几格凑成十？'};
  const title=q.topic==='logic'&&q.task!=='odd'?'找出符合条件的怪兽':short[q.task]||q.speakText;
  prompt.innerHTML=`<div class="prompt-text-wrap"><div class="prompt-main">${title}</div>
    <div class="prompt-sub">${q.hinted?mathLines[q.tip]:MATH_NAMES[q.topic]+(q.topic==='grid'?' · 先横后竖':' · 选一个答案')}</div></div>`;
  const rotation=q.topic==='space'?'<button class="turn-stack" aria-label="旋转积木">↻ 转一转</button>':'';
  board.innerHTML=`<div class="m-question" data-task="${q.task}"><div class="m-scene">${mathSvg(mathDiagram(q))}${rotation}</div>
    <div class="m-answers ${q.topic==='logic'?'logic-choices':''}" style="--n:${q.choices.length}">${q.choices.map(({value,isAnswer},i)=>
      `<button class="choice-card ${q.hinted&&isAnswer&&(!q.hard||['heavy','tall','estimate','count','odd','wings','horns','noHorn','noWing','neither','both'].includes(q.task))?'is-hint':''}" data-idx="${i}" aria-label="${mathChoiceName(q,value,i)}">${choiceLabel(q,value)}</button>`).join('')}</div></div>`;
}
function mathChoiceName(q,v,i){
  if(q.task==='pattern')return {leaf:'叶子',heart:'爱心',star:'星星',drop:'水滴'}[v];
  if(q.task==='mirror')return '图案 '+(i+1);
  return q.topic==='logic'?['左边','中间','右边'][i]:v==='<'?'小于':v==='>'?'大于':v;
}
function mathTip(q){
  q.hinted=true;
  Study.record('hint');
  renderQuestion();
  SpeechFX.speak(mathLines[q.tip],'zh');
}
function answerMath(q,btn,idx){
  if(!q.choices[idx])return;
  if(!Learning.correct(q,idx)){
    q.misses=(q.misses||0)+1;
    applyWrongFeedback(btn);
    return;
  }
  q.solved=true;
  btn.classList.remove('is-hint');
  btn.classList.add('correct');
  el('boardStage').querySelector('.m-scene svg').innerHTML=mathDiagram(q);
  SpeechFX.stop();
  SoundFX.brickSnap();
  completeCurrentRound(btn,null);
}

/* 守城是回合制，怪兽等孩子想好再前进。部署和升级都由孩子选。 */
const towerColors=['#1578dc','#ed6125','#8737d9'];
const towerNames=['水晶炮','火花炮','星云炮'];
function turret(i,level){
  const c=towerColors[i];
  return mathSvg(mRect(17,41,62,36,'#3b4879',7)+mRect(19,39,58,30,c,6)+
    repeatArt(3,j=>mRect(16+j*23,28,18,20,c,4))+
    mRect(27,52,44,13,'#203863')+repeatArt(level,j=>mDot(35+j*14,58,5,'#ffde5b'))+
    mRect(47,15,41,17,'#22355c',4)+mRect(74,12,10,23,'#ffbf2e',4)+mDot(41,24,19,'#253b64')+
    mDot(41,24,15,c)+mDot(41,24,8,'#8febff')+mDot(37,21,4,'white'),96,79);
}
function guardScene(b){
  const towers=b.towers||[0,0,0],step=b.step||0;
  const enemies=['slime','spider','dragon','bat','yeti','boss'];
  return `<div class="guard-land world-land w0"></div>
    <div class="guard-head"><b>${step===6?'城堡守住啦！':'守卫城堡'}</b><i>${step} / 6</i></div>
    <span class="guard-castle">${artForSprite('build_castle__lego')}</span>
    <span class="guard-enemy">${step===6?tile('heroes',heroIndex()):artForSprite('mon_'+enemies[step]+'__lego')}</span>
    ${towers.map((n,i)=>`<span class="outpost" style="left:${25+19*i}%">${n?turret(i,n):'+'}</span>`).join('')}`;
}
function paintGuard(){
  el('guardField').innerHTML=guardScene(challenge());
}
function guardTurn(){
  const b=challenge(),q=session.currentQ;
  const towers=b.towers??=[0,0,0];
  const scene=el('guardField');
  const options=el('guardOptions');
  options.innerHTML=towers.map((n,i)=>`<button data-tower="${i}" ${n===3?'disabled':''}>${turret(i,Math.min(3,n+1))}
      <b>${towerNames[i]}</b><small>${['建造','升到 2 级','升到 3 级','已满级'][n]}</small></button>`).join('');
  el('guardPreview').innerHTML=guardScene(b);
  options.onclick=e=>{
    const btn=e.target.closest('[data-tower]');
    if(!btn||btn.disabled||!session.locked||session.currentQ!==q||challenge()!==b)return;
    const i=Number(btn.dataset.tower);
    if(!(towers[i]<3))return;
    options.onclick=null;
    hidePanel('guardOverlay');
    SpeechFX.stop();
    towers[i]++;
    b.step=(b.step||0)+1;
    const win=b.step===6;
    const post=scene.querySelectorAll('.outpost')[i];
    post.innerHTML=turret(i,towers[i]);
    const foe=scene.querySelector('.guard-enemy');
    const shots=towers[i];
    for(let j=0;j<shots;j++){
      const ball=document.createElement('i');
      ball.className='guard-shot';
      ball.style.setProperty('--shot',towerColors[i]);
      ball.style.left=(32+19*i)+'%';
      ball.style.animationDelay=(j*.1)+'s';
      scene.append(ball);
    }
    foe.classList.add('foe-fall');
    SoundFX.atkNormal();
    if(win){
      stampWin(6);
    }
    afterAnswer(null,980,()=>{
      renderShellChrome();paintGuard();
      if(!win){nextQuestion(true);return}
      el('celebrateBuildBox').innerHTML=artForSprite('build_castle__lego');
      el('celebrateStarsRow').textContent='★★★★★★';
      el('celebrateTitle').textContent='城堡守住啦！';
      el('celebrateSub').textContent=`守住 6 波，赢得 6 颗星星！`;
      SoundFX.fanfare();Confetti.launch(false,90);
      renderCelebrateMasteryBox();endRound();
    });
  };
  afterAnswer(null,430,()=>{
    if(session.currentQ!==q)return;
    openPanel('guardOverlay');
    SpeechFX.speak(mathLines.choose,'zh');
  });
}
function bindMath(){
  el('groupStrip').addEventListener('click',e=>{
    const topic=e.target.closest('[data-topic]')?.dataset.topic;
    if(!isMath()||!Object.hasOwn(MATH_NAMES,topic)||store.prefs.mathMode===topic)return;
    store.prefs.mathMode=topic;
    saveStore();SpeechFX.stop();resetMathRounds();
    if(!rescueSetup())speakQuestion(session.currentQ);
  });
  const board=el('boardStage');
  let drag;
  function rotate(q,angle){
    if(session.currentQ!==q||session.locked||q.topic!=='space')return;
    q.angle=angle;
    board.querySelector('.m-scene svg').innerHTML=mathStack(q);
  }
  board.addEventListener('pointerdown',e=>{
    const q=session.currentQ;
    if(q?.topic!=='space'||session.locked||!e.isPrimary||!e.target.closest('.m-scene svg'))return;
    drag={q,x:e.clientX,start:q.angle||0,id:e.pointerId};
    board.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove',e=>{
    if(drag&&drag.id===e.pointerId)rotate(drag.q,drag.start+(e.clientX-drag.x)*Math.PI/board.clientWidth);
  });
  board.addEventListener('lostpointercapture',()=>{drag=null});
  board.addEventListener('click',e=>{
    if(session.locked)return;
    const monster=e.target.closest('[data-logic]');
    if(monster){
      board.querySelector(`[data-idx="${monster.dataset.logic}"]`)?.click();
      return;
    }
    if(!e.target.closest('.turn-stack'))return;
    const q=session.currentQ;
    SoundFX.click();
    const from=q.angle||0,started=performance.now();
    const end=from+Math.PI/2;
    const button=e.target.closest('.turn-stack');
    button.disabled=true;
    function frame(t){
      const p=Math.min(1,Math.max(0,(t-started)/340));
      rotate(q,from+(end-from)*p*(2-p));
      if(p!==1&&session.currentQ===q&&!session.locked)requestAnimationFrame(frame);
      else button.disabled=false;
    }
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)frame(started+350);
    else requestAnimationFrame(frame);
  });
}
