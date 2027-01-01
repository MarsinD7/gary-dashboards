// Optional third decision. The story player owns the real run. Here a child can
// rewind either fork, even if a new round has already started, without scoring.
import {film} from './film.mjs';
import {equipment,companion,prop} from './roam-art.mjs';
import {places} from './roam-scenes.mjs';
import {afterwords as cue} from './afterwords.mjs';
import {effect} from './sound.mjs';

export function memory(save,id){
 if(!save.prizes[id])return null;
 return save.memories[id]??={endings:0,seen:0,visits:0,finds:0,tasks:0,pairs:0,tools:0,room:0};
}
export function markPath(save,w){
 const id=w.id,r=save.runs[id];
 if(r.stage!=='end')return;
 const mem=memory(save,id);
 if(mem)mem.seen|=1<<((r.approach??0)*2+r.branch);
}
export const unlocked=(worlds,save)=>worlds.every(w=>save.prizes[w.id]);
export function result(a,b,gift,helped){
 if(![a,b,gift].every(i=>i===0||i===1))throw Error('Unknown choice');
 // Both routes have an ordinary ending. Sending a gift connects the worlds.
 return gift?(helped&&a===b?3:2):b;
}
export function capture(mem,a,b,gift){
 const k=result(a,b,gift,mem.tasks!==0);
 mem.seen|=(1<<(a*2+b))|(1<<(4+a*4+b*2+gift));
 mem.endings|=1<<k;
 return k;
}
const routes={
 station:['麦穗漂流','猫咪的脚印','月光泳池'],castle:['水晶花开','金色长桥','彩虹城堡'],mars:['蓝色小河','红宝石洞','火星花园'],
 ship:['第一片叶子','小鼓起航','星空农场'],ocean:['蓝色隧道','珍珠小路','鲸鱼舞会'],dino:['蕨叶信号','螺旋花纹','破壳之夜'],
 city:['花瓣时钟','环形灯海','机械花园'],train:['星星轨道','水晶月亮','银河车站'],sky:['风车送信','泡泡归巢','云上乐园'],
 ice:['冰晶灯塔','雪橇快递','极光之舞'],valley:['蘑菇小鼓','溪水小调','星夜好梦']
};
const act=(i,name)=>'<span class="pa-pic">'+i+'</span><b>'+name+'</b>';
const fireflies=Array.from({length:24},(_,i)=>'<i style="--x:'+((37*i+3)%100)+'%;--t:-'+(i*1.33%7).toFixed(2)+'s;--s:'+(4+i%4*2)+'px"></i>').join('');
const arc=active=>'<span class="pa-links">'+[0,1,2].map(i=>'<i class="'+(i<=active?'traced':'')+'"></i>').join('')+'</span>';
const buttons=(button,opts)=>'<div class="pa-opts">'+opts.map(([name,title,pic,cls])=>button(name,title,act(pic,title),cls||'')).join('')+'</div>';
export function postlude(main,ctx){
 const {w,save,worlds,button,icon,tool,voice,stop,persist,screen,tree,roam,worldArt,muted}=ctx;
 const id=w.id,mem=memory(save,id),f=film[id],r=save.runs[id],gear=equipment(id);
 const friend=companion(id),home=places[id],names=routes[id];
 let phase=screen,a=r?.approach??0,b=r?.branch??save.prizes[id].branch,k=0,spoken,dead=false,stars=0;
 const options=(opts)=>buttons(button,opts);
 const speak=()=>{if(!dead&&spoken)voice(spoken)};
 const ping=()=>{if(!muted)effect('pop',w.id)};
 function view(title,words,mid,foot,loc=5,sub=''){
  stop();spoken=words;
  // The reunion can play with any one saved map. Its backdrop lives in the shell.
  const land=phase==='sky'?'media/'+bank.backgrounds[id]:worldArt(w,loc);
  main.innerHTML='<section class="pa pa-'+phase+'" data-view="'+phase+'" data-result="'+k+'" style="--land:url('+land+');--pahue:'+home.tint+'"><div class="pa-stars" aria-hidden="true">'+fireflies+'</div><header>'+tool(phase==='tree'||phase==='sky'?'shelf':'tree','返回','back')+'<h1><small>'+sub+'</small>'+title+'</h1>'+tool('sound','重听')+'</header><div class="pa-heart">'+mid+'</div><div class="pa-foot">'+foot+'</div></section>';
  speak();
 }
 function forks(){
  const ends=[names[0],names[1],'星空来信',names[2]];
  const trail='<div class="pa-trail">'+[0,1].map(x=>'<div class="pa-path"><span>'+f.ways[x][1]+'</span><div>'+[0,1].map(y=>{
    const hit=mem.seen&(1<<(x*2+y));
    return button('fork-'+(x*2+y),'从'+f.use[y][1]+'重玩',icon(hit?'ok':'arrow')+f.use[y][1],hit?'traced':'');
  }).join('')+'</div></div>').join('')+'</div>';
  const badges=ends.map((label,i)=>{
   const free=!!(mem.endings&(1<<i));
   return button(free?'ending-'+i:'clue-'+i,free?label:'查看线索',act(free?[gear.art,friend,prop('star'),prop('heart')][i]:icon('star'),free?label:['第一条路','第二条路','送出礼物','秘密结局'][i]),free?'traced':'');
  }).join('');
  view('故事树',[cue.road],trail+'<div class="pa-badges">'+badges+'</div><p class="pa-clue" role="status">点一条路，换个结局。不用重做任务。</p>',
    button('roam','自由探索',icon('star')+'自由探索','secondary')+button('rewind','从开头选','从开头选'+icon('arrow'),'gold'),0,w.title);
 }
 function chooseFirst(){
  phase='first';view('怎么出发？',[f.ask],'<div class="pa-buddy">'+friend+'</div>'+arc(0),
   options(f.ways.map((row,i)=>['startpath-'+i,row[1],i?friend:gear.art])),0,w.title);
 }
 function chooseBranch(){
  phase='second';view('跟着哪条线索？',[f.ways[a][2],w.choice[4]],'<div class="pa-buddy">'+(a?friend:gear.art)+'</div>'+arc(1),
   options(f.use.map((row,i)=>['way-'+i,row[1],'<img src="'+worldArt(w,2+i)+'" alt="">'])),a?3:2,f.ways[a][1]);
 }
 function decide(replay=false){
  phase='gift';view('礼物送到哪里？',replay?[f.resolve[b],cue.decide]:[cue.decide],'<div class="pa-duo">'+friend+gear.art+'</div>'+arc(2),
   options([['give-0','留在这里',prop('tree')],['give-1','送给朋友',prop('star')]]),5,f.ways[a][1]+' · '+f.use[b][1]);
 }
 function show(){
  phase='outcome';
  const next=worlds[(worlds.indexOf(w)+1)%worlds.length];
  const title=[names[0],names[1],'星空来信',names[2]][k];
  const reveal=[gear.art,friend,companion(next.id),prop(home.finds[home.home][1])][k];
  const tail=[f.resolve[0],f.resolve[1],next.title+'的伙伴收到礼物，寄来了一颗星星。',home.echo][k];
  view(title,k<2?[f.resolve[k],cue.keep]:k===2?[cue.send]:[home.recall,cue.secret],
   '<div class="pa-delivery">'+(k<2?'':friend)+reveal+'</div><p>'+tail+'</p>',
   button('tree','故事树','故事树','secondary')+button('roam','自由探索','自由探索'+icon('arrow'),'gold'),[2,3,5,home.home][k],k===3?'秘密结局':w.title);
 }
 function sky(){
  phase='sky';
  const constellation=worlds.map((v,i)=>{
    const t=2*Math.PI*i/worlds.length-Math.PI/2;
    return '<span style="--dx:'+Math.cos(t)*41+'%;--dy:'+Math.sin(t)*41+'%;--i:'+i+'">'+companion(v.id)+'</span>';
  }).join('');
  view('星空来信',[cue.final],'<div class="pa-circle">'+constellation+'<div class="pa-sun">'+prop('star')+'</div></div>',
   button('connect','点亮星空','点亮星空'+icon('star'),'gold'),5,'十一世界 · 最后的约定');
 }
 function actOn(name,i){
  if(dead)return false;
  if(name==='tree'){tree();return true}
  if(name==='roam'){roam();return true}
  if(phase==='sky'&&name==='connect'&&!stars){
   stars++;ping();main.querySelector('.pa-circle').classList.add('joined');
   main.querySelector('h1').textContent='我们在一起';
   main.querySelector('.pa-foot').innerHTML=button('shelf','故事地图','故事地图'+icon('arrow'),'gold');
   spoken=[cue.reunion];speak();return true;
  }
  if(phase==='tree'){
   if(name==='clue'){
    main.querySelector('.pa-clue').textContent=[f.use[0][1]+'，再留下礼物。',f.use[1][1]+'，再留下礼物。','出发和线索选不同方向，再送礼物。',mem.tasks?'两次都选左边，再送出礼物。':'自由探索，先帮帮'+home.friend+'。'][i];
    voice([i===3&&!mem.tasks?home.request:i<2?f.use[i][2]:cue.decide]);return true;
   }
   if(name==='ending'&&mem.endings&(1<<i)){k=i;show();return true}
   if(name==='rewind'){chooseFirst();return true}
   if(name==='fork'){a=i>>1;b=i%2;decide(true);return true}
  }
  if(phase==='first'&&name==='startpath'){a=i;chooseBranch();return true}
  if(phase==='second'&&name==='way'){b=i;decide(true);return true}
  if(phase==='gift'&&name==='give'){
   k=capture(mem,a,b,i);if(!persist())return true;
   ping();show();return true;
  }
  return false;
 }
 if(phase==='sky')sky();else if(phase==='tree')forks();else decide();
 return {act:actOn,narrate:speak,dispose(){dead=true;stop()}};
}
