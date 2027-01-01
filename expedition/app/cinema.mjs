// The camera owns no score or quiz state. Every successful interaction goes through engine.check.
import {place,room,intro,taskLines} from './engine.mjs';
import {shot,film} from './film.mjs';
import {phrases as line} from './station-story.mjs';
import {effect,quietEffects} from './sound.mjs';
import {onWin,speaker,tint} from './feedback.mjs';
import {mountTask} from './station-tasks.mjs';
import {lines,facts} from './cues.mjs';
import {realmPrompt,realmCaption,realmSet,weather} from './realms.mjs';

const sets=['deck','lab','garden','habitat','ring','pool'];
export const isCinema=w=>!!(w&&bank.cinema&&(w.id==='station'||bank.worlds));

export function cinemaPrompt(w,r){
 if(w.id!=='station')return realmPrompt(w,r);
 const q=r.q,loc=place(r);
 switch(shot(r)){
  case 'opening':return [line.float,film.station.ask];
  case 'steer':return [!r.n?(r.approach?line.steps:line.catch):loc===4?line.wheel:loc===3?line.catLeads:line.wind];
  case 'find':return [[null,line.feather,line.wheat,line.kitten,line.wheel,line.floatDown][loc]];
  case 'choice':return [line.decide];
  case 'rescue':return [film.station.use[r.branch][2]];
  case 'task':return [r.n===3||r.n===12?room(w,r)[3]:null,...taskLines(w,r),
    q.action==='shape'?line.tapEdges:q.action==='code'?line.lights:q.object==='氧气瓶'?lines.pack:null,q.topic?null:q.speakText];
  case 'won':return q.topic?[[lines.done,line.next,r.n===11?line.wind:lines.done,line.catLeads,line.star,line.safe][loc]]:[q.fullWord||q.speakText];
  case 'end':return [r.branch?line.catEnd:line.wheatEnd,w.closing];
 }
}
const picture=key=>'<img class="stage-prop" draggable="false" alt="" src="media/'+key+'.webp">';
const glint='<i class="glint"></i>';
const paw='<svg viewBox="0 0 100 100"><g fill="#fff5bf" stroke="#ffb034" stroke-width="3"><ellipse cx="19" cy="40" rx="11" ry="15" transform="rotate(-22 19 40)"/><ellipse cx="39" cy="22" rx="10" ry="14"/><ellipse cx="64" cy="23" rx="10" ry="15"/><ellipse cx="82" cy="42" rx="11" ry="15" transform="rotate(20 82 42)"/><path d="M27 84Q9 76 34 52Q49 32 67 53Q96 84 68 86Q49 79 27 84Z"/></g></svg>';
const wheat=picture('grain');
const quill='<svg viewBox="0 0 100 110"><path d="M15 89Q-7 30 87 9L74 41 62 44 73 45Q57 87 15 89Z" fill="#ffcc42" stroke="#fffac2" stroke-width="3"/><path fill="none" d="M7 104Q24 65 72 25" stroke="#ffffd8" stroke-linecap="round" stroke-width="5"/></svg>';
const dial='<svg class="gyroscope" viewBox="0 0 120 120"><circle r="51" cx="60" cy="60" stroke-width="5" stroke="#ffe293" fill="#152850b0"/><circle r="40" cx="60" cy="60" fill="none" stroke-width="2" stroke="#fff" stroke-dasharray="2 5"/><path d="M60 12V60L20 85M60 60L100 85" stroke="#ffde88" stroke-width="6"/><circle r="15" cx="60" cy="60" fill="#0d5867" stroke="#a2fafa" stroke-width="4"/><circle cx="60" cy="12" r="10" fill="white" stroke="#ffa12a" stroke-width="5"/></svg>';
const cube='<svg viewBox="0 0 98 98" fill="#157bd2ba" stroke="#b8fbff" stroke-width="3" stroke-linejoin="round"><path d="M5 27L55 9 94 24V71L42 91 5 72Z"/><path d="M5 27L42 44 94 24 55 9Z" fill="#88feff8c"/><path d="M41 44V90L5 72V27Z" fill="#5eeefd88"/><path d="M12 42V67L31 75M49 51L86 36" stroke="white" fill="none"/></svg>';
function track(r){
 // Persist each tiny action, independently of the three scored interactions per room.
 return (r.flight?.n===r.n?r.flight.step:0)||0;
}
function routeTool(r){
 if(!r.n)return r.approach?'cube':'rope';
 return sets[place(r)];
}
function discover(loc){
 return [null,['漂浮的羽毛',quill],['窗边的麦穗',wheat],['藏起来的小猫',picture('kitten')],['转动把手',dial]][loc];
}
function caption(w,r,message){
 const loc=place(r);
 switch(shot(r)){
  case 'task':return (message?message+' ':'')+intro(w,r)+(r.q.object==='氧气瓶'?'还差几瓶？':'');
  case 'opening':return '小黄鸭飘走了！怎么追上它呢？';
  case 'find':return ['','碰一碰这根黄羽毛','找一找，哪一束麦穗在发光？','找找那双小耳朵','转动把手，启动旋转环'][loc];
  case 'steer':return {rope:'拉一拉黄绳，让小黄鸭靠过来',cube:'踩着发光的方块，跳过去',garden:'跟着麦穗，追到旋转环',habitat:'跟着小猫，点点它的脚印',ring:'转动把手，启动旋转环'}[routeTool(r)];
  case 'choice':return '麦穗往左飘，小猫往右跑。跟谁走呢？';
  case 'rescue':return r.branch?'跟着脚印，轻轻碰一下水面':'把麦穗撒在水面上';
  case 'won':return r.q.topic?['氧气瓶装好了，舱门打开啦！','苹果收好了！你发现了两条线索。','小苗喝到水了！','小碗摆好了，跟着小猫走！','方块靴亮了！下面有水声。','灯都亮了！小黄鸭回家啦！'][loc]:r.q.fullWord||r.q.speakText;
  default:return '';
 }
}
function makeSet(r,{button,icon,w,img}){
 const stage=shot(r),loc=place(r),prop=r.branch?paw:wheat;
 const anchor=(act,label,inside,cls,show=false)=>button(act,label,inside+glint+(show?'<b>'+label+'</b>':''),'cue '+cls);
 switch(stage){
  case 'opening':return button('peek','小黄鸭',picture('ducky'),'chase-duck floating')+
    anchor('approach-0','拉安全绳','','reel',true)+anchor('approach-1','穿方块靴','','boot',true);
  case 'steer':{
   const tool=routeTool(r),rope=tool==='rope',step=track(r);
   const piece={rope:'',cube,garden:wheat,habitat:paw,ring:dial}[tool];
   const target={rope:'拉住绳把',cube:'踩方块',garden:'追麦穗',habitat:'跟着爪印',ring:'转动把手'}[tool];
   return (rope?'<svg class="rope-path" viewBox="0 0 1000 625" preserveAspectRatio="none"><path/><path/><path/></svg>':'')+
    '<div class="chase-duck">'+picture('ducky')+'</div>'+
    (tool==='habitat'?'<div class="pet">'+picture('kitten')+'</div>':'')+
    '<div class="flight '+tool+'" data-step="'+step+'">'+
    (['cube','habitat'].includes(tool)?('<span class="trail">'+piece+'</span>').repeat(2):'')+anchor('steer',target,piece,'lever')+'</div>';
  }
  case 'find':{
   const [name,glyph]=discover(loc);
   return anchor('discover',name,glyph,'clue clue-'+loc);
  }
  case 'choice':return '<div class="portal plants"></div><div class="portal pets"></div>'+
    anchor('route-0','跟着麦穗',wheat,'plants',true)+anchor('route-1','跟着小猫',picture('kitten'),'pets',true);
  case 'rescue':return '<div class="chase-duck swim">'+picture('ducky')+'</div>'+anchor('use',r.branch?'跟着脚印':'撒麦穗',prop,'watermark');
  case 'task':return r.q.object==='氧气瓶'?button('companion','听伙伴再说一次',picture('ducky'),'hatch-duck'):'';
  case 'won':{
   const q=r.q,answer=q.lang==='en'?q.speakText:null;
   const special={duck:'ducky',boot:'spaceboot',cat:'kitten'};
   const cargo=[
    '<span class="hatch"><i></i><i></i></span>',
    '<span class="leads">'+wheat+paw+'</span>',
    '<span class="spring">'+wheat+'</span>',
    '<span class="feeding">'+picture('kitten')+paw+'</span>',
    picture('spaceboot'),
    '<span class="lights">'+Array.from({length:6},(_,i)=>'<i style="--n:'+i+'"></i>').join('')+'</span><span class="falling">'+picture('ducky')+'</span>'
   ];
   const glyph=answer?(special[answer]?picture(special[answer]):img(answer)):
    q.lang==='zh'?'<strong>'+q.fullWord+'</strong>':cargo[loc];
   return button('next','继续','<span class="reaction">'+glyph+'</span>','cut');
  }
  case 'end':return '<div class="chase-duck home-duck">'+picture('ducky')+'</div><div class="helper">'+(r.branch?picture('kitten'):wheat)+'</div>'+
   '<div class="credits"><h2>小黄鸭回家了！</h2><p>'+w.results[r.branch]+'</p><div class="keepsake">'+picture('spaceboot')+' 纪念品 · '+w.prize+'</div><div class="controls">'+button('again','再探索','再探索','secondary')+button('gift','送礼物','送礼物'+icon('arrow'),'gold')+'</div></div>';
 }
}


// A damped tether with a moving endpoint. A tap and a short pull do the same job.
function tether(root,r,paused,still){
 const portrait=matchMedia('(max-aspect-ratio:4/5)');
 const duck=root.querySelector('.chase-duck'),paths=root.querySelectorAll('.rope-path path');
 let x=735-track(r)*125,v=0,time=0,last=performance.now(),frame;
 function tick(now){
  const dt=Math.min(.036,(now-last)/1000);last=now;
  if(!paused()){
   const goal=735-track(r)*125-Number(root.dataset.tension||0);
   if(still)x=goal;
   else{
    time+=dt;
    v+=(115*(goal-x)-14*v)*dt;
    x+=v*dt;
   }
   const y=210+(735-x)*.31+15*Math.sin(time*1.9);
   duck.style.left=(x/10)+'%';duck.style.top=(y/6.25)+'%';
   const sag=Math.max(0,Math.min(170,105+v*.18+18*Math.cos(time*2)));
   const [a,b]=portrait.matches?[155,413]:[95,443];
   const path='M '+a+' '+b+' Q '+((x+a)*.5)+' '+((y+b)*.5+sag)+' '+x+' '+(y+17);
   for(const p of paths)p.setAttribute('d',path);
  }
  frame=requestAnimationFrame(tick);
 }
 tick(last);
 return ()=>cancelAnimationFrame(frame);
}

export function cinemaView(main,ctx){
 const {r,w,prefs,pick,img,save,enter,choose,tool,button,icon,voice,paused}=ctx;
 const other=w.id!=='station',stage=shot(r),loc=place(r);
 const set=other?w.id+'-'+loc:stage==='opening'?'pilot':sets[loc];
 const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const text=(other?realmCaption:caption)(w,r,ctx.message),again=main.querySelector('.cinema')?.dataset.set===set;
 const header=tool('shelf','故事地图','back')+
  (stage==='opening'?'':'<span class="room-name">'+(stage==='choice'?'两条线索':room(w,r)[0])+'</span>')+
  tool('prefs','设置')+'<span class="air"></span>'+
  (stage==='steer'?tool('help','帮帮我','hint'):stage==='task'?tool('hint','提示'):'')+
  tool('sound','重听')+tool('pause','暂停');
 const vertical={pilot:'tall',deck:'airlock'}[set];
 const plate='<picture>'+(vertical?'<source media="(max-aspect-ratio: 4/5)" srcset="media/'+vertical+'.webp">':'')+
  '<img class="plate" draggable="false" alt="" src="media/'+set+'.webp"></picture>';
 const dust=Array.from({length:19},(_,i)=>'<i style="left:'+(6+i*31%89)+'%;top:'+(11+i*47%72)+'%;animation-delay:-'+(i*.61)+'s;--size:'+(i%4+2)+'px"></i>').join('');
 const science=other?'小发现':'太空小发现';
 const fact=stage==='end'?button('science','一起发现',science,'st-fact'):'';
 main.innerHTML='<section class="cinema'+(other?' realm':'')+(again?'':' arrive')+'" data-world="'+w.id+'" data-path="'+(r.branch??r.approach??0)+'" data-stage="'+stage+'" data-step="'+r.n+'" data-set="'+set+'" style="--tint:'+tint(w.id)+';--plate:url(media/'+set+'.webp)">'+
  '<div class="cinema-back"></div><div class="frame">'+plate+
  (other?realmSet(ctx,track(r)):'<div class="dust" aria-hidden="true">'+dust+'</div>'+makeSet(r,ctx))+'</div>'+
  '<div class="task-mount"></div><div class="trim">'+header+'</div>'+fact+
  '<p class="subtitle" aria-live="polite">'+(text?speaker(w.id,stage==='task'&&r.q.lang==='en'):'')+
  '<span class="guide-text">'+text+'</span></p></section>';
 const root=main.firstElementChild,$=sel=>root.querySelector(sel);
 const clean=[],pending=new Set();
 if(other)clean.push(weather(root,w,r,paused,still));
 let dead=false,busy=false,sequence=0,autoplay=false,tip=0;
 const chime=(id='pop')=>{if(!prefs.muted&&!paused())effect(id,w.id)};
 function later(action,delay){
  const timer=setTimeout(()=>{
   pending.delete(timer);
   if(dead)return;
   if(paused())later(action,180);else action();
  },delay);
  pending.add(timer);
 }
 function notice(label){
  const t=++tip;
  $('.guide-text').textContent=label;
  later(()=>{if(t===tip)$('.guide-text').textContent=text},2350);
 }
 function open(){
  if(dead)return;
  delete r.flight;
  if(other&&r.motion?.at===r.n)delete r.motion;
  r.stage='task';enter();
 }
 function reveal(){
  if(busy)return;
  busy=true;root.classList.add('reveal');chime('land');
  later(open,still?100:stage==='rescue'?1050:570);
 }
 function pull(){
  if(busy)return;
  const step=Math.min(3,track(r)+1);
  r.flight={n:r.n,step};
  if(!save())return;
  $('.flight').dataset.step=step;
  root.style.setProperty('--pull',step);
  if(step===3)return reveal();
  chime();
  if(autoplay)later(pull,520);
 }
 let departing=false,departed=false;
 function act(name,i){
  if(name==='next'&&stage==='won'&&$('.mine-ready')&&!still&&!departed){
   // Auto-advance, a tap and a second tap must share a single departure.
   if(!departing){
    departing=true;root.classList.add('depart');chime('land');
    later(()=>{departed=true;choose('next')},585);
   }
   return true;
  }
  if(stage==='task'&&name==='companion'){choose('sound');return true}
  if(stage==='end'&&name==='science'){
   const panel=document.querySelector('#panel');
   panel.innerHTML='<header><h2>'+science+'</h2>'+tool('close','关闭')+'</header><p>'+w.fact+'</p>';
   panel.showModal();voice(other?facts(w):[w.chapters[1][3],w.chapters[4][3],line.newBoots]);return true;
  }
  if(stage==='opening'&&name==='peek'){
   narrate();
   const prop=$('.floating img');
   if(!still)prop?.animate?.([{translate:'0 0'},{translate:'15% -24%',rotate:'12deg',offset:.38},{translate:'0 0'}],{duration:940});
   chime();return true;
  }
  if(stage==='opening'&&name==='approach'&&(i===0||i===1)){
   r.approach=i;enter();chime();return true;
  }
  if(stage==='steer'){
   if(name==='help'){if(!autoplay){autoplay=true;pull()}return true}
   if(name==='steer'||(other&&name==='target'&&i>=track(r))){if(!autoplay)pull();return true}
  }
  if((stage==='find'&&name==='discover')||(stage==='rescue'&&name==='use')){reveal();return true}
  return false;
 }
 function narrate(){
  const stamp=++sequence;
  const done=voice(cinemaPrompt(w,r));
  if(stage==='won'&&!departing)done.then(played=>{
   if(dead||sequence!==stamp)return;
   later(()=>{if(sequence===stamp)choose('next')},played?650:1450);
  });
 }
 if(stage==='task')clean.push(mountTask($('.task-mount'),{q:r.q,w,r,prefs,pick,chime,submit:()=>pick(NaN),save,art:img,notice,replay:()=>choose('sound')}));
 if(stage==='won'){
  const cut=$('.cut');
  cut.insertAdjacentHTML('beforeend',onWin(w.id,r.q,icon));
  if($('.gold-ride')){
   cut.classList.add('mine-ready');
   cut.setAttribute('aria-label','矿车出发');
  }
  chime($('.gold-ride')?'pop':'land');
  // A reload in between beats has no gesture to unlock audio.
  later(()=>{if(!sequence)choose('next')},1800);
 }
 if(stage==='steer'){
  root.style.setProperty('--pull',track(r));
  if(!other&&routeTool(r)==='rope')clean.push(tether(root,r,paused,still));
  if(track(r)>=3)reveal();
  const lever=$('.lever');
  let grip;
  lever.addEventListener('pointerdown',e=>{
   if(!e.isPrimary)return;
   lever.setPointerCapture(e.pointerId);
   grip=[e.clientX,e.clientY];
  });
  lever.addEventListener('pointermove',e=>{
   if(!grip||!e.isPrimary||busy)return;
   root.dataset.tension=String(Math.min(118,Math.hypot(e.clientX-grip[0],e.clientY-grip[1])*2));
   if(other&&!still){
    const clamp=v=>Math.max(-54,Math.min(54,v));
    lever.style.transform='translate('+clamp(e.clientX-grip[0])+'px,'+clamp(e.clientY-grip[1])+'px)';
   }
  });
  lever.addEventListener('pointerup',e=>{
   delete root.dataset.tension;lever.style.transform='';
   if(!grip||!e.isPrimary)return;
   const [x,y]=grip;grip=null;
   if(Math.hypot(e.clientX-x,e.clientY-y)>23){
    e.preventDefault();lever.dataset.dragged='1';act('steer');
   }
  });
  lever.addEventListener('pointercancel',()=>{grip=null;delete root.dataset.tension;lever.style.transform=''});
  lever.addEventListener('click',e=>{if(lever.dataset.dragged){delete lever.dataset.dragged;e.stopPropagation()}});
  lever.addEventListener('pointerdown',()=>{delete lever.dataset.dragged});
 }
 return {act,narrate,dispose(){
  dead=true;quietEffects();
  for(const t of pending)clearTimeout(t);
  for(const fn of clean)fn?.();
 }};
}
