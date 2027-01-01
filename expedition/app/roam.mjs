import {gear,places,guidance,toolIDs,bitFor,available} from './roam-scenes.mjs';
import {equipment,companion,prop} from './roam-art.mjs';
import {effect,unlock} from './sound.mjs';
import {speaker,flourish,completeMark} from './feedback.mjs';
export {equipment};

// Coordinates live in the part of the image between the controls. The actor can
// cross a river on a phone without the landing or a control being clipped.
const sets={
 station:{points:[[31,31],[57,42],[82,31]],sprite:'star',start:[21,74]},
 castle:{points:[[42,46],[61,20],[80,46]],sprite:'flower',start:[22,77]},
 mars:{points:[[35,68],[54,59],[73,65]],sprite:'car',start:[16,51],walk:true},
 ship:{points:[[26,31],[51,47],[80,20]],sprite:'drop',start:[21,74]},
 ocean:{points:[[34,58],[53,34],[72,54]],sprite:'fish',start:[15,62],walk:true},
 dino:{points:[[34,67],[53,61],[72,55]],sprite:'leaf',start:[16,52],walk:true},
 city:{points:[[40,56],[58,31],[76,56]],sprite:'gear',start:[19,73]},
 train:{points:[[34,65],[56,18],[79,65]],sprite:'star',start:[18,75],walk:true},
 sky:{points:[[33,29],[54,51],[75,72]],sprite:'fan',start:[17,67]},
 ice:{points:[[34,37],[53,55],[72,73]],sprite:'snow',start:[16,25],walk:true},
 valley:{points:[[32,30],[57,49],[80,30]],sprite:'bug',start:[20,76]}
};
const findPoints=[[68,41],[64,61],[72,30],[53,32],[74,59],[61,49]];
const attr=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const xy=(x,y)=>' style="--x:'+x+'%;--y:'+y+'%"';
const btn=(action,label,body,cls='',attrs='')=>'<button type="button" class="'+cls+'" data-roam="'+action+'" aria-label="'+attr(label)+'"'+attrs+'>'+body+'</button>';
const still=(obj,x,y,cls='')=>'<span aria-hidden="true" class="roam-object '+cls+'"'+xy(x,y)+'>'+prop(obj)+'</span>';
const artFor=way=>gear[way.source]?equipment(way.source).art:prop(way.art);
const wayLabel=way=>gear[way.source]?gear[way.source][0]+'，'+way.label:way.label;
const footprint=(id,step)=>{
 const s=sets[id];
 if(!s.walk||!step||id==='train')return s.start;
 if(step===3)return {mars:[84,52],ice:[84,72],dino:[83,38],ocean:[82,36]}[id];
 const [x,y]=s.points[step-1];
 return [x,y-(id==='ocean'?4:15)];
};
function line(d,ink,size=5,extra=''){
 return '<path d="'+d+'" fill="none" stroke="'+ink+'" stroke-width="'+size+'" stroke-linecap="round" stroke-linejoin="round" '+extra+'/>';
}
function stream(surface,step,landing){
 let water='<defs><linearGradient id="ra-stream" x2="0" y2="1">'+
   '<stop stop-color="#75ffdb" stop-opacity="0"/><stop offset=".34" stop-color="#7be9da" stop-opacity=".68"/>'+
   '<stop offset=".82" stop-color="#149bc2" stop-opacity=".83"/><stop offset="1" stop-color="#036c99" stop-opacity=".32"/>'+
   '</linearGradient></defs><path fill="url(#ra-stream)" d="M376 151 Q305 208 330 260 C342 319 195 330 228 417 S74 499 147 600 H910 C851 460 710 464 813 345 S650 248 679 155Z"/>';
 water+=line('M316 285Q217 339 224 396M228 463Q143 508 145 545M725 240Q874 257 808 348M795 471Q848 493 866 526','#d3f7db80',11)+
   line('M322 314q60 10 138-20M436 491l229-31M287 529l62-10M654 527l115-14M572 283l110-18','#cbfffb',5,'stroke-dasharray="48 24" class="roam-wave"');
 if(!step)return water;
 const end=[248,436,627,827][step];
 const span='M248 418L'+end+' '+(418-(end-248)*.19);
 if(surface==='wood'){
  water+=line(span,'#693c20',44)+line(span,'#bd7638',30);
  for(let n=0;n<step*4;n++){
   const x=249+n*48,y=418-n*9;
   const drop=landing&&n>=(step-1)*4;
   water+=(drop?'<g class="new-plank" style="animation-delay:'+((n%4)*34)+'ms">':'')+
    '<g transform="translate('+x+' '+y+') rotate(-11)"><rect x="-1" y="-36" rx="6" width="45" height="78" stroke="#995323" stroke-width="4" fill="#e9a64c"/>'+
    line('M6-30H36M10 14Q14 10 11-14','#ffe09e',5)+'<circle cx="22" cy="24" r="5" fill="#905035"/></g>'+(drop?'</g>':'');
  }
 }else if(surface==='grown'){
  water+=line(span,'#067165',65)+line(span,'#4ed195',54)+line(span,'#d3ff9c',10,'stroke-dasharray="5 46"');
 }else if(surface==='ice'){
  water+=line(span,'#519fe6',78)+line(span,'#adfffb',66)+line(span,'#fff',8,'stroke-dasharray="24 58"');
 }else if(surface==='baby'){
  water+=line(span,'#f4ffffb0',7,'stroke-dasharray="6 12" class="roam-wave"');
 }
 return water;
}
// The stage changes as each child action lands. The objects at the targets are
// separate from these painted surfaces and keep their aspect ratio on rotation.
function setDressing(id,way,mask,landing=false){
 const step=countSteps(mask);
 let lines='',things='';
 switch(id){
  case 'station':
   lines=line('M80 36Q540 436 935 88','#3c3851',12)+line('M80 36Q540 436 935 88','#ffdb87');
   things=sets.station.points.map(([x,y],i)=>mask&(1<<i)?still('star',x,y,'roam-lamp'):'').join('');
   break;
  case 'castle':
   lines=line('M605 539Q540 381 607 199','#086455',24)+line('M605 539Q540 381 607 199','#c0f075',9);
   things=still('grass',58,83,'roam-bed')+still('crystal',61,48,'roam-plant');
   if(step===3)things+=still('flower',61,42,'roam-bloom');
   break;
  case 'mars':
   lines=line('M-10 460Q220 413 395 418T1040 361','#784335ad',38)+
     line('M-10 460Q220 413 395 418T1040 361','#ffe5a4',5,'stroke-dasharray="4 20"');
   break;
  case 'ship':
   things=still(['leaf','grass','grass','flower'][step],69,78,'roam-seed grow-'+step);
   break;
  case 'ocean':
   things=[12,24,49,70,88].map((x,i)=>still('grass',x,90-(i%2)*7,'roam-kelp')).join('');
   if(step===3)things+=still('shell',82,67,'roam-bed');
   break;
  case 'dino':{
   lines=stream(way.object,step,landing);
   things=still('grass',87,51,'roam-bed')+still('grass',9,84,'roam-kelp');
   if(way.object==='wood')things+=still('leaf',85,39,'roam-snack');
   if(way.object==='grown'&&step)things+=still('grown',[0,43,62,78][step],[0,63,57,51][step],'roam-grown');
   break;
  }
  case 'city':
   lines=line('M400 336 580 186 760 336 888 186','#18365e',20)+
    line('M400 336 580 186 760 336 888 186','#8eedff',7,'stroke-dasharray="11 9"');
   things=still('fan',88,27,'roam-rotor'+(step===3?' turning':''));
   break;
  case 'train':{
   const d='M315 395H825L715 492H433Z',sails='M340 390 560 108V390L790 390 560 108';
   lines=line(d,'#fcd680',6)+line(sails,'#fff9d387',4,'stroke-dasharray="5 22"')+
    line(sails,'#fff7ab',9,'pathLength="3" stroke-dasharray="'+step+' 4" class="roam-lightline"');
   break;
  }
  case 'sky':
   things=still('cloud',76,20,'roam-bed')+still('balloon',72,[85,62,43,16][step],'roam-balloon');
   break;
  case 'ice':
   lines=line('M-10 180Q415 191 529 331T903 496','#3d73ba',56)+line('M-10 175Q415 186 529 326T903 491','#c8f9ff',42)+
    line('M-10 160Q415 171 529 311T903 476','#fff',7)+line('M580 548Q644 532 742 548T1030 548','#9bffff',9,'stroke-dasharray="38 20"');
   things=still('snow',93,85,'roam-ice');
   break;
  case 'valley':
   things=[39,55,74].map((x,i)=>still('flower',x,[85,76,88][i],'roam-petals')).join('');
   break;
 }
 return '<div class="roam-scene" aria-hidden="true"><svg viewBox="0 0 1000 600" preserveAspectRatio="none">'+lines+'</svg>'+things+'</div>';
}

function partner(id,stage,progress,remember){
 const atHome=stage!=='look'||remember;
 let [x,y]=atHome?footprint(id,progress):[26,69];
 const hero=atHome&&id==='ice'?prop('seal'):companion(id);
 const riding=atHome&&id==='mars'?'<span class="roam-ride">'+prop('car')+'</span>':'';
 const talk=stage==='look'?'<span class="roam-ask">'+prop(remember?'heart':sets[id].sprite)+'</span>':'';
 const figure='<span class="roam-friend">'+hero+riding+'</span>'+talk;
 const cls='roam-hero'+(riding?' driving':'')+(atHome&&id==='ice'?' sliding':'');
 const who=places[id].friend;
 if(stage==='look'){
  // Keep the familiar narrator in view beside the seal it helped.
  if(id==='ice'&&remember){x=22;y=66}
  return btn('friend',who+'的小秘密',id==='ice'&&remember?'<span class="roam-friend">'+companion(id)+'</span>'+talk:figure,cls,xy(x,y))+
    (id==='ice'&&remember?still('seal',81,75,'roam-bed'):'');
 }
 return '<div class="'+cls+'"'+xy(x,y)+'>'+figure+'</div>'+
  (id==='ice'?'<div class="roam-hero onlooker"'+xy(18,76)+'>'+companion(id)+'</div>':'');
}

const roles=['小手','大手'];
function hand(n){
 return '<span class="roam-hand role-'+n+'">'+prop('hand')+roles[n]+'</span>';
}
function targets(id,way,mask,stage,team){
 const {points,sprite,walk}=sets[id],turn=countSteps(mask)%2;
 return points.map(([x,y],n)=>{
  const hit=!!(mask&(1<<n)),live=stage==='play'&&!hit&&(!walk||mask===(1<<n)-1);
  if(hit&&id==='dino'&&['wood','grown'].includes(way.object))
   return '<div class="roam-target set"'+xy(x,y)+'></div>';
  const target=hit?way.object:id==='dino'?way.art:sprite;
  const settled=hit&&({station:'star',castle:'flower',city:'gear',train:'star',valley:'bug'})[id];
  const model=hit&&id==='valley'?'flower':settled||target;
  const seal=hit&&settled&&way.object!==settled?'<i class="roam-token">'+prop(way.object)+'</i>':'';
  const art='<span class="roam-model">'+prop(model)+seal+'</span>';
  const cls='roam-target '+(hit?'set':live?'hot':'wait');
  if(!live)return '<div class="'+cls+'"'+xy(x,y)+'>'+art+'</div>';
  return btn('point-'+n,(team?roles[turn]+'，':'')+way.action+' '+(n+1),art+(team?hand(turn):''),cls,xy(x,y));
 }).join('');
}

function sunlight(){
 return Array.from({length:18},(_,i)=>'<i style="--x:'+(3+i*41%95)+'%;--y:'+(6+i*27%91)+'%;--size:'+(2+i%5)+'px;--lag:-'+i*.37+'s"></i>').join('');
}
function burst(){
 return Array.from({length:12},(_,i)=>'<i style="--angle:'+i*30+'deg;--pulse:'+(i%3)*.075+'s"></i>').join('');
}
function ability(id){
 let items='';
 switch(id){
  case 'station':items=still('cube',31,75)+still('cube',49,60)+still('cube',67,45);break;
  case 'castle':items=still('rainbow',50,37);break;
  case 'mars':items='<span class="roam-scan"></span>'+still('crystal',64,39);break;
  case 'ship':items=still('gear',75,40)+still('heart',48,53);break;
  case 'ocean':items=still('bubble',25,54)+still('bubble',69,45)+still('dolphin',50,47);break;
  case 'dino':items=still('egg',53,52)+still('baby',53,46);break;
  case 'city':items='<span class="roam-joint"></span>'+still('gear',67,40);break;
  case 'train':items='<span class="roam-track"></span>'+still('train',50,62);break;
  case 'sky':items=still('cloud',40,49)+still('feather',57,43);break;
  case 'ice':items=still('ice',29,68)+still('ice',53,63)+still('snow',70,44);break;
  case 'valley':items=still('star',24,48)+still('star',49,29)+still('star',75,48)+still('heart',50,49);break;
 }
 return '<div class="roam-magic power-'+id+'">'+equipment(id).art+items+'</div>';
}

const countSteps=mask=>(mask&1)+((mask>>1)&1)+((mask>>2)&1);
const baseLook='点一点发光的地方。',baseHelp='看一看，亮起来的地方。';
const baseDone='我们一起放好了。',baseFind='你找到了！';
const hasClip=cue=>typeof bank==='undefined'||!!bank.audio?.[cue];
const clip=(cue,fallback)=>hasClip(cue)?cue:fallback;

// One surprise per return trip, never a required reward. Remember the room
// for this visit so turning around doesn't move the visitor or start a timer.
export function encounter(id,visits){
 if(visits<2)return null;
 const at=toolIDs.indexOf(id);
 const n=(Math.imul((visits+at*37)^0x243,1664525)+1013904223)>>>0;
 return {room:(n>>>10)%6,id:toolIDs[(at+1+(n>>>6)%10)%11]};
}
export function roamView(main,{w,save,icon,voice,stop,persist,leave,tree,muted,worldArt,menu}){
 const id=w.id,place=places[id],memory=save.memories?.[id],prizes=save.prizes;
 if(!place||!memory||!prizes[id])return {dispose(){}};
 const owned=toolIDs.filter(k=>prizes[k]);
 const paths=available(id,prizes);
 let dead=false,drag,stage='look',way,mask=0,hands=0,roleMask=0,team=false;
 let active=id,caption='',speech=[],lastRoom=-1;
 const quiet=()=>typeof muted==='function'?muted():!!muted;
 const play=(kind='pop')=>{if(!quiet())effect(kind,id)};
 const narrate=()=>{if(!dead&&!quiet()&&speech.length)voice(speech)};
 const collection=()=>memory.tasks&&memory.room===place.home;
 const remembered=()=>way&&(memory.tasks&bitFor(way.source))?way:paths.find(p=>memory.tasks&bitFor(p.source))||paths[0];
 const paired=()=>!!(memory.pairs&(1<<memory.room));

 main.innerHTML='<section class="roam" data-world="'+id+'" style="--tint:'+place.tint+'" aria-label="'+attr(w.title)+'自由探索">'+
   '<div class="roam-land"></div><div class="roam-air" aria-hidden="true">'+sunlight()+'</div>'+
   '<div class="roam-ui"><nav class="roam-nav" aria-label="自由探索"></nav><div class="roam-field"></div>'+
   '<div class="roam-dock"></div></div><div class="roam-effects" aria-hidden="true"></div>'+
   '<dialog class="roam-bag" aria-label="装备背包"></dialog></section>';
 const root=main.firstElementChild,$=s=>root.querySelector(s);
 const field=$('.roam-field'),dock=$('.roam-dock'),overlay=$('.roam-effects'),bag=$('.roam-bag');
 const terrain=$('.roam-land'),nav=$('.roam-nav');
 function remember(patch){
  const prev={...memory};
  Object.assign(memory,patch);
  if(persist()!==false)return true;
  Object.assign(memory,prev);
  dispose();
  return false;
 }
 function paintRoom(){
  if(lastRoom===memory.room)return;
  lastRoom=memory.room;
  const src=attr(worldArt(w,lastRoom)),focus=place.sky[lastRoom];
  terrain.innerHTML='<img alt="" draggable="false" src="'+src+'" style="object-position:'+focus+'% center">';
 }
 function toolbar(){
  const turn=team?'一起玩':'亲子';
  nav.innerHTML=btn('leave','故事地图',icon('back'),'roam-round')+
   '<h1><small>'+attr(w.title)+'</small>'+attr(w.chapters[memory.room][0])+'</h1>'+
   btn('prefs','设置',icon('prefs'),'roam-round')+
   '<span class="roam-space"></span>'+
   btn('tree','剧情树',prop('tree'),'roam-round')+
   btn('team',team?'回到单人探索':'亲子一起玩',prop('duo')+'<span>'+turn+'</span>','roam-round roam-team',' aria-pressed="'+team+'"')+
   btn('listen','重听',icon('sound'),'roam-round')+
   btn('pause','暂停',icon('pause'),'roam-round');
 }
 function prompt(text,cue,fallback=baseLook){
  caption=text;speech=(Array.isArray(cue)?cue:[clip(cue,fallback)]).filter(Boolean);
 }
 function lineOfText(){
  const label=stage==='play'&&team?roles[countSteps(mask)%2]+'，':'';
  const face=stage==='done'?completeMark:speaker(id);
  return '<p class="roam-caption" aria-live="polite">'+face+'<span>'+label+attr(caption)+'</span></p>';
 }
 function medallion(action,art,title,cls=''){
  return btn(action,title,art+'<b>'+title+'</b>','roam-emblem '+cls);
 }
 function gearButton(){
  const item=equipment(active);
  return btn('use','使用'+item.title,item.art+'<b>'+item.title+'</b>','roam-emblem roam-use');
 }
 function bottom(){
  if(stage==='look'){
   dock.innerHTML=medallion('bag',prop('bag'),'背包')+lineOfText()+gearButton();
  }else if(stage==='choose'){
   dock.innerHTML=lineOfText()+'<div class="roam-ways">'+paths.map(p=>
    btn('way-'+p.source,wayLabel(p),artFor(p)+'<b>'+p.label+'</b>','roam-way')).join('')+'</div>';
  }else if(stage==='play'){
   dock.innerHTML=btn('change','换个办法',icon('back')+'换办法','roam-chip')+lineOfText()+
    medallion('use',artFor(way),way.label,'roam-use');
  }else{
   dock.innerHTML=lineOfText()+'<div class="roam-next">'+btn('change','换个办法','换个办法','roam-chip')+
    btn('walk','继续逛逛','继续逛逛'+icon('arrow'),'roam-chip sunny')+'</div>';
  }
 }
 function finds(){
  const [before,after,text]=place.finds[memory.room],found=!!(memory.finds&(1<<memory.room));
  const [x,y]=findPoints[memory.room],pos=collection()?(id==='dino'?[49,82]:[68,16]):[x,y];
  const object=key=>'<span class="roam-model">'+prop(key)+'</span>';
  if(team){
   const y=collection()?21:32;
   const pair=collection()&&sets[id].walk?[25,58]:[30,74];
   const bond=hands===3?still('heart',(pair[0]+pair[1])/2,y,'roam-bond'):'';
   return bond+[before,after].map((key,n)=>{
    const hit=hands&(1<<n);
    return btn('hand-'+n,roles[n]+'点亮这里',object(key)+hand(n),'roam-spot '+(hit?'set':'hot'),xy(pair[n],y));
   }).join('');
  }
  return btn('find',found?text:'找找发光的地方',object(found?after:before),'roam-spot '+(found?'set':'hot'),xy(...pos));
 }
 function visitor(){
  const guest=encounter(id,memory.visits);
  if(!guest||team||guest.room!==memory.room||memory.finds&(64<<guest.room))return '';
  return btn('guest',places[guest.id].friend+'来做客了',companion(guest.id)+prop('star'),'roam-guest');
 }
 function look(){
  const memoryArt=collection()?setDressing(id,remembered(),7)+targets(id,remembered(),7,'look',false):'';
  field.innerHTML=memoryArt+
   btn('prev','上一个地方',icon('back'),'roam-round roam-prev')+
   btn('next','下一个地方',icon('arrow'),'roam-round roam-forward')+
   partner(id,stage,3,collection())+finds()+visitor();
 }
 function quest(landing){
  const step=countSteps(mask);
  const last=$('.roam-hero')?.getBoundingClientRect?.();
  field.innerHTML=setDressing(id,way,mask,landing)+partner(id,stage,step,false)+
   targets(id,way,mask,stage,team)+
   (stage!=='done'?btn('walk','回到自由探索',icon('close'),'roam-round roam-dismiss'):'');
  if(landing&&stage==='done'&&!reduced())field.insertAdjacentHTML?.('beforeend',flourish(id));
  const hero=$('.roam-hero');
  if(!landing||!last||!hero||!step||!sets[id].walk||reduced())return;
  if(id==='mars')hero.classList?.add('rolling');
  const next=hero.getBoundingClientRect();
  const x=last.left-next.left,y=last.top-next.top;
  hero.animate?.([{transform:'translate('+x+'px,'+y+'px)'},{transform:'translate('+(x/2)+'px,'+(y/2-(id==='dino'?38:8))+'px) rotate(-5deg)'},{transform:'none'}],
    {duration:590,easing:'cubic-bezier(.2,.7,.4,1)'});
 }
 function draw(speak=true,landing=false){
  if(dead)return;
  const oldFocus=root.ownerDocument?.activeElement;
  const focus=oldFocus?.matches?.(':focus-visible')?oldFocus.dataset.roam:null;
  root.dataset.stage=stage;root.dataset.team=String(team);
  root.dataset.route=way?.object||'';
  root.dataset.paired=String(paired());
  overlay.innerHTML='';
  paintRoom();toolbar();
  if(stage==='look')look();else quest(landing);
  bottom();
  const nextFocus=focus&&$('[data-roam="'+focus+'"]');
  if(focus)(nextFocus||$('.roam-ways button')||$('.roam-target.hot')||$('.roam-next button')||$('[data-roam="friend"]'))?.focus({preventScroll:true});
  if(speak)narrate();
 }
 function greet(entry=false){
  if(team)prompt('小手和大手，都来点一点',guidance.team);
  else if(memory.tasks&&(entry||collection()))prompt(place.echo,place.recall,baseFind);
  else if(memory.finds&(1<<memory.room))prompt(place.finds[memory.room][2],baseFind);
  else if(entry&&memory.visits>1)prompt(place.friend+'还记得你！',guidance.hello);
  else if(entry)prompt('点点'+place.friend+'，听听小秘密',guidance.hello);
  else prompt('找一找，哪里在发光？',baseLook);
 }
 function reduced(){return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
 function glow(x,y,magic=''){
  if(reduced())return;
  overlay.innerHTML=(magic?ability(magic):'')+
   '<span class="roam-burst" style="left:'+x+'px;top:'+y+'px">'+burst()+'</span>';
 }
 function shineAt(node,magic){
  const box=node?.getBoundingClientRect?.();
  if(!box)return;
  glow(box.left+box.width/2,box.top+box.height/2,magic);
 }
 function explore(room){
  if(room!==memory.room&&!remember({room}))return;
  stage='look';mask=hands=roleMask=0;
  greet();draw();
 }
 function ask(){
  if(place.home!==memory.room&&!remember({room:place.home}))return;
  stage='choose';mask=roleMask=hands=0;
  way=paths.find(p=>p.source===active)||paths[0];
  prompt(place.goal+'，用什么办法？',[clip(place.request,baseLook),clip(guidance.choose,baseHelp)]);
  draw();
 }
 function instruct(){
  prompt(way.action,team?(countSteps(mask)%2?guidance.big:guidance.little):
    !mask&&gear[way.source]?gear[way.source][1]:baseLook);
 }
 function choose(source){
  const next=paths.find(p=>p.source===source);
  if(!next)return;
  way=next;
  if(gear[source])active=source;
  stage='play';mask=roleMask=0;
  instruct();draw();
 }
 function deliver(index){
  if(reduced()||!field.insertAdjacentHTML)return;
  const [x,y]=sets[id].points[index];
  const deliveries={
   station:[way.object,21,68,x,y],castle:[way.object,x,y,61,47],ship:['drop',x,y,69,78],
   sky:[way.object,x,y,73,[85,62,43,16][countSteps(mask)]],city:['gear',x,y,88,27],
   valley:['bug',x,y,[39,55,74][index],[85,76,88][index]]
  };
  if(!deliveries[id])return;
  const [object,x0,y0,x1,y1]=deliveries[id];
  field.insertAdjacentHTML('beforeend',still(object,x0,y0,'roam-delivery'));
  const moving=field.lastElementChild;
  const animation=moving.animate?.([
   {left:x0+'%',top:y0+'%',transform:'scale(.78)'},
   {left:(x0+x1)/2-5+'%',top:Math.max(7,(y0+y1)/2-12)+'%',transform:'scale(1.1) rotate(18deg)',offset:.45},
   {left:x1+'%',top:y1+'%',transform:'scale(.47)',opacity:0}
  ],{duration:890,easing:'ease-in-out',fill:'forwards'});
  if(animation)animation.onfinish=()=>moving.remove();
  else moving.remove();
 }
 function actAt(index){
  const step=countSteps(mask);
  if(!Number.isInteger(index)||index<0||index>2||mask&(1<<index)||(sets[id].walk&&step!==index))return;
  const target=$('[data-roam="point-'+index+'"]');
  const earned=gear[way.source]&&prizes[way.source];
  if(earned&&step===0&&!(memory.tools&bitFor(way.source))&&!remember({tools:memory.tools|bitFor(way.source)}))return;
  if(team)roleMask|=1<<(step%2);
  mask|=1<<index;
  if(mask===7){
   const patch={tasks:memory.tasks|bitFor(way.source)};
   if(roleMask===3)patch.pairs=memory.pairs|(1<<memory.room);
   if(!remember(patch))return;
   stage='done';prompt(place.result,guidance.thanks,baseDone);
  }else instruct();
  const box=target?.getBoundingClientRect?.();
  play(mask===7?'land':'pop');draw(team||mask===7,true);
  deliver(index);
  if(box)glow(box.x+box.width/2,box.y+box.height/2,earned&&step===0?way.source:'');
 }
 function discover(side,tool){
  const bit=1<<memory.room,patch={};
  if(team){
   if(hands===3)hands=0;
   if(hands&(1<<side))return;
   hands|=1<<side;
   if(hands===3)patch.pairs=memory.pairs|bit;
  }
  const revealed=!team||hands===3;
  if(revealed)patch.finds=memory.finds|bit;
  if(tool)patch.tools=memory.tools|bitFor(tool);
  if(Object.keys(patch).some(key=>patch[key]!==memory[key])&&!remember(patch))return;
  if(!revealed)prompt('轮到'+roles[1-side]+'啦！',side?guidance.little:guidance.big);
  else if(team)prompt('一起发现啦！'+place.finds[memory.room][2],baseDone);
  else if(tool)prompt(gear[tool][2],gear[tool][1],baseFind);
  else prompt(place.finds[memory.room][2],baseFind);
  play(revealed?'land':'pop');draw();
  shineAt(team?$('[data-roam="hand-'+side+'"]'):$('.roam-spot'),tool);
 }
 function openBag(){
  stop();
  bag.innerHTML='<div class="roam-bag-title"><h2>我的背包</h2>'+btn('close','收好背包',icon('close'),'roam-round')+'</div>'+
   '<div class="roam-supply">'+owned.map(k=>{
    const item=equipment(k);
    return btn('equip-'+k,item.title,item.art+'<b>'+item.title+'</b>','roam-way',' aria-pressed="'+(active===k)+'"');
   }).join('')+'</div>';
  bag.showModal();
  if(!quiet())voice([clip(guidance.bag,baseHelp)]);
 }
 function use(){
  if(stage==='look')discover(hands===1?1:0,active);
  else if(stage==='play')actAt([0,1,2].find(i=>!(mask&(1<<i))));
 }
 function toggleTeam(){
  team=!team;hands=0;
  if(stage==='look')greet();
  else if(stage==='play')instruct();
  draw();
 }
 function run(action){
  if(dead)return;
  const [name,value]=action.split('-');
  if(bag.open){
   if(name==='close'){bag.close();stop();return}
   if(name==='equip'&&owned.includes(value)){
    active=value;bag.close();
    prompt('点点'+gear[active][0]+'，试一试',guidance.use,baseLook);
    draw();
   }
   return;
  }
  if(name==='leave'||name==='tree'){dispose();(name==='leave'?leave:tree)();return}
  if(name==='prefs'||name==='pause'){cancel();menu?.(name);return}
  if(name==='listen'){stop();narrate();return}
  if(name==='team'){toggleTeam();return}
  if(name==='walk'){explore(memory.room);return}
  if(name==='change'&&stage!=='look'){ask();return}
  if(name==='use'){use();return}
  if(stage==='choose'&&name==='way'){choose(value);return}
  if(stage==='play'&&name==='point'){actAt(Number(value));return}
  if(stage!=='look')return;
  if(name==='guest'&&visitor()){
   const guest=encounter(id,memory.visits);
   const node=$('[data-roam="guest"]');
   if(!remember({finds:memory.finds|(64<<memory.room)}))return;
   prompt(places[guest.id].friend+'来看你啦！它送来了一颗星星。',baseFind);
   play('land');shineAt(node,guest.id);node.remove();bottom();narrate();
   return;
  }
  if(name==='bag')openBag();
  if(name==='friend')ask();
  if(name==='next'||name==='prev')explore((memory.room+(name==='next'?1:5))%6);
  if(name==='find'&&!team)discover(0);
  if(name==='hand'&&team&&(value==='0'||value==='1'))discover(Number(value));
 }

 // One bound listener survives all scene cuts. Dragging the tool, tapping it
 // or tapping the destination are equivalent. No timing or precision gate.
 function click(e){
  const b=e.target.closest('[data-roam]');
  if(!b||!root.contains(b)||dead)return;
  if(!quiet())unlock();
  run(b.dataset.roam);
 }
 function down(e){
  if(dead||bag.open||e.isPrimary===false||e.button!==0)return;
  const button=e.target.closest('button');
  const tool=button?.dataset.roam==='use';
  if(!tool&&(button||stage!=='look'||!field.contains(e.target)))return;
  drag={node:button||field,tool,x:e.clientX,y:e.clientY,id:e.pointerId};
  drag.node.setPointerCapture?.(e.pointerId);
 }
 function move(e){
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)<12)return;
  drag.moved=true;
  if(!drag.tool){
   if(!reduced())terrain.style.translate=Math.max(-9,Math.min(9,dx*.1))+'px 0';
   return;
  }
  if(!drag.copy){
   overlay.innerHTML='<span class="roam-ghost">'+(stage==='look'?equipment(active).art:artFor(way))+'</span>';
   drag.copy=overlay.firstElementChild;
  }
  drag.copy.style.left=e.clientX+'px';drag.copy.style.top=e.clientY+'px';
 }
 function cancel(){
  if(drag?.copy)drag.copy.remove();
  terrain.style.translate='';
  drag=null;
 }
 function up(e){
  if(!drag||e.pointerId!==drag.id||dead)return;
  const {tool,x,y,moved}=drag;cancel();
  if(!tool){
   const dx=e.clientX-x;
   if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(e.clientY-y))run(dx<0?'next':'prev');
   else glow(e.clientX,e.clientY);
  }else if(moved){
   e.preventDefault();
   if(!quiet())unlock();
   const hit=root.ownerDocument.elementFromPoint(e.clientX,e.clientY)?.closest('[data-roam]')?.dataset.roam;
   if(hit?.startsWith('point-'))run(hit);
   else if(hit==='friend')ask();
   else if(hit?.startsWith('hand-'))discover(Number(hit.slice(-1)),active);
   else use();
  }
 }
 function dispose(){
  if(dead)return;
  dead=true;cancel();stop();
  if(bag.open)bag.close();
  for(const [name,fn] of events)root.removeEventListener(name,fn);
 }
 const events=[['click',click],['pointerdown',down],['pointermove',move],['pointercancel',cancel],['pointerup',up]];
 for(const [name,fn] of events)root.addEventListener(name,fn);
 if(remember({visits:Math.min(memory.visits+1,9999)})){greet(true);draw()}
 return {dispose,narrate};
}
