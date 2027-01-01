// The director only places objects. The shared engine owns answers and progress.
import {place,room,taskLines,activity} from './engine.mjs';
import {film,shot} from './film.mjs';
import {lines} from './cues.mjs';
import {frontierScripts} from './frontiers.mjs';
import {frontierArt,frontierRoute} from './frontiers-art.mjs';

const scripts={
 ...frontierScripts,
 castle:{
  search:['','点亮桥灯','找找蓝水晶','轻推小矿车','找花园里的水滴',''],
  left:['crystal','蓝色的桥'],right:['cart','金色的桥'],
  discover:['','star','crystal','cart','drop',''],move:['点亮桥面','推小矿车','跟着光走'],
  points:[[50,48],[34,55],[60,57],[62,64],[38,59],[50,52]],
  focus:[50,50,59,72,42,50],final:['水晶花开啦！','城堡亮起来了！'],friend:['crystal','cart']
 },
 mars:{
  search:['','点点车轮旁的星星','听听这罐水','找一找红苹果','跟小狗打招呼',''],
  left:['drop','先去净水舱'],right:['apple','先去厨房'],
  discover:['','rover','water','apple','dog',''],move:['开过沙丘','飞上天空','追着星星走'],
  points:[[49,43],[36,61],[31,46],[63,64],[34,58],[51,44]],
  focus:[51,48,34,50,50,43],final:['找到宝石河了！','找到红宝石了！'],friend:['rover','dog']
 },
 ship:{
  search:['','轻碰水管的水滴','捡起种子篮','轻轻敲鼓','和机器人握手',''],
  left:['garden','先去农场'],right:['drum','先去音乐室'],
  discover:['','drop','basket','drum','robot',''],move:['接好电路','转一转齿轮','送去引擎舱'],
  points:[[48,46],[61,48],[32,63],[62,66],[36,53],[50,47]],
  focus:[50,56,34,50,51,50],final:['小苗出发了！','出发的鼓响啦！'],friend:['robot','drum']
 },
 ocean:{
  search:['','拿上宝藏地图','听听海豚的歌','跟着小海龟','找找金色小鱼',''],
  left:['dolphin','先去海豚湾'],right:['turtle','先去海龟隧道'],
  discover:['','map','dolphin','turtle','fish',''],move:['跟着泡泡游','跟着贝壳游','游过水道'],
  points:[[52,46],[37,62],[59,47],[32,58],[65,55],[51,59]],
  focus:[50,52,49,50,50,51],final:['海豚唱起歌了！','珍珠照亮海底啦！'],friend:['dolphin','turtle']
 }
};
const actors=new Set(['crystal','cart','rover','rocket','gear','robot','drum','dog','fish','turtle','dolphin','chest']);
const feature=(w,r)=>film[w.id].ways[r.approach||0];
const travelling=(w,r)=>r.n?film[w.id].trail[place(r)]:feature(w,r)[0];
// A repeat visit can swap the approved sign and word-order exercises.
const instruction=(w,r)=>frontierScripts[w.id]&&r.q.action!==activity(w,r)[0]?[lines[r.q.action]]:taskLines(w,r);
const progressLine=(w,r)=>frontierScripts[w.id]&&r.q.action==='shape'?lines.ok:lines.done;
export function realmPrompt(w,r){
 const m=film[w.id],loc=place(r),q=r.q;
 switch(shot(r)){
  case 'opening':return [m.ask];
  case 'steer':return [r.n?m.peek[loc]:feature(w,r)[2],lines.room];
  case 'find':return [m.peek[loc],lines.room];
  case 'choice':return [w.choice[4]];
  case 'rescue':return [m.use[r.branch][2]];
  case 'task':{
   // In the middle rooms the opening shot has already spoken this line.
   const tell=r.n%3===0&&(!frontierScripts[w.id]||loc===0||loc===5);
   const tapNumber=frontierScripts[w.id]&&q.action==='code';
   return [tell?room(w,r)[3]:null,...instruction(w,r),tapNumber?lines.code:q.topic?null:q.speakText];
  }
  case 'won':return q.topic?[loc===5?m.resolve[r.branch]:progressLine(w,r)]:[q.fullWord||q.speakText];
  case 'end':return [w.closing];
 }
}

export function realmCaption(w,r,message){
 const m=film[w.id],s=scripts[w.id],loc=place(r);
 switch(shot(r)){
  case 'opening':return m.ask;
  case 'steer':{
   const index=frontierScripts[w.id]&&loc>=2?loc:2;
   const move=r.n?s.move[index]||s.move[2]:s.move[r.approach||0];
   return move+'，点一点或拖一拖';
  }
  case 'find':return s.search[loc];
  case 'choice':return w.choice[4];
  case 'rescue':return m.use[r.branch][2];
  case 'task':return (message?message+' ':'')+instruction(w,r).join('');
  case 'won':return r.q.topic?(loc===5?m.resolve[r.branch]:progressLine(w,r)):r.q.fullWord||r.q.speakText;
  default:return '';
 }
}
export function realmSet({r,w,button,icon,img},step){
 const s=scripts[w.id],m=film[w.id],stage=shot(r),loc=place(r),b=r.branch;
 const frontier=frontierScripts[w.id];
 const art=(key,instance='actor')=>(frontier&&frontierArt(key,instance))||
  (actors.has(key)?'<img class="stage-prop" draggable="false" alt="" src="media/prop-'+key+'.webp">':img(key));
 const anchor=(action,[key,label],cls,show=true,cargo='')=>button(action,label,
  '<span class="actor '+key+'">'+art(key)+cargo+'</span><i class="glint"></i>'+(show?'<b>'+label+'</b>':''),'cue '+cls);
 const layer=(key,cls)=>'<div aria-hidden="true" class="figure '+cls+'">'+art(key,cls)+'</div>';
 const [x,y]=s.points[loc];
 const atmosphere='<div class="sunbeams"></div><canvas class="airborne" aria-hidden="true"></canvas>';
 function stagecraft(){
  switch(stage){
   case 'opening':return m.ways.map((obj,i)=>anchor('approach-'+i,obj,'start way-'+i)).join('');
   case 'choice':return [s.left,s.right].map((obj,i)=>
    '<div class="portal room-'+i+'" style="background-image:url(media/'+w.id+'-'+(i+2)+'.webp)"></div>'+
    anchor('route-'+i,obj,'fork way-'+i)).join('');
   case 'find':return anchor('discover',[s.discover[loc],s.search[loc]],'shimmer',false);
   case 'steer':{
    const path=frontierRoute(w.id,r);
    if(path){
     const stops=[0,1,2].map(i=>button('target-'+i,path.label+' '+(i+1),path.marker,'stop mark-'+(i+1))).join('');
     const cargo=r.n?'<span class="fr-cargo">'+art(m.trail[loc],'cargo')+'</span>':'';
     const ride=anchor('steer',[feature(w,r)[0],path.label],'lever',false,cargo);
     return '<div class="flight voyage '+path.type+'" data-step="'+step+'">'+stops+ride+'</div>';
    }
    const key=travelling(w,r),type=key==='gear'?'turn':key==='rocket'?'ascent':key==='rover'||key==='cart'?'drive':w.id==='ocean'?'swim':'hop';
    const mark={castle:'铺彩色玻璃',ship:'接好插孔',mars:'跟着星星',ocean:'碰一碰泡泡'}[w.id];
    const lamps=Array.from({length:3},(_,i)=>button('target-'+i,mark+' '+(i+1),'<i class="beacon"></i>','stop mark-'+(i+1))).join('');
    return '<div class="flight voyage '+type+'" data-step="'+step+'">'+lamps+
     anchor('steer',[key,s.move[r.n?2:r.approach]],'lever',false)+'</div>';
   }
   case 'task':{
    // Don't show the answer (or a fourth "choice") during a listening question.
    if(r.q.lang==='en')return '';
    const friend=b==null?feature(w,r)[0]:s.friend[b];
    const wave='<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 17v6m6-13v20m6-24v28m6-22v16m6-11v6"/></svg>';
    return button('companion','听伙伴再说一次',art(friend)+wave,'guide-friend');
   }
   case 'rescue':{
    const goal=s.goal||{castle:'diamond',mars:b?'dog':'crystal',ship:b?'robot':'gear',ocean:'chest'}[w.id];
    return layer(goal,'destination')+anchor('use',m.use[b],'deliver');
   }
   case 'won':{
    const q=r.q;
    const token=loc===5?s.friend[b]:m.trail[loc];
    const face=q.lang==='zh'?'<strong>'+q.fullWord+'</strong>':q.lang==='en'&&frontier?img(q.speakText):art(q.lang==='en'?q.speakText:token);
    return button('next','继续','<span class="reaction">'+face+'</span>','cut');
   }
   case 'end':return layer(s.friend[b],'companion')+
    layer(s.treasure||({castle:b?'gold':'diamond',mars:b?'crystal':'drop',ship:'rocket',ocean:'chest'})[w.id],'treasure')+
    (w.id==='ocean'?layer('pearl','found-pearl'):w.id==='mars'?'<i class="river"></i>':'')+
    '<div class="credits"><h2>'+s.final[b]+'</h2><p>'+w.results[b]+'</p><div class="keepsake">'+art(w.icon,'keepsake')+' 纪念品 · '+w.prize+
    '</div><div class="controls">'+button('again','再探索','再探索','secondary')+
    button('gift','送礼物','送礼物'+icon('arrow'),'gold')+'</div></div>';
   default:return '';
  }
 }
 return '<div class="scenery'+(frontier?' frontier':'')+'" style="--x:'+x+'%;--y:'+y+'%">'+
  stagecraft()+atmosphere+'</div>';
}

const sceneryColors={
 dino:['#f3ff92','#90ffcf'],city:['#7affff','#ffdd87'],train:['#fdfdba','#e4bcff'],
 sky:['#fffaff','#fce690'],ice:['#f7ffff','#b8ebff'],valley:['#ebff81','#ffcf5d']
};
// One low-density canvas. The same emitter responds to touch, gravity and the chosen ending.
export function weather(root,w,r,paused,still){
 const {id}=w,sea=id==='ocean',space=id==='ship',mars=id==='mars',stage=shot(r);
 root.querySelector('.plate').style.objectPosition=scripts[id].focus[place(r)]+'% center';
 if(still)return;
 const canvas=root.querySelector('.airborne'),pen=canvas.getContext('2d');
 if(!pen)return;
 let frame,last=0,clock=0,W=0,H=0;
 const ending=stage==='end'||stage==='won';
 const reduced=stage==='task',dust=[],spark=[];
 const palette=sceneryColors[id]||(sea?['#f8ffff','#98f7ff']:space?['#fffbd2','#7befff']:mars?['#ffd8a2','#ffe7be']:['#ffe6a6','#ffbd58']);
 const snow=id==='ice'&&place(r)!==1,wind=id==='sky'||id==='train',glowing=id==='valley';
 function resize(){
  W=canvas.clientWidth;H=canvas.clientHeight;
  const d=Math.min(1.35,devicePixelRatio||1);
  canvas.width=W*d;canvas.height=H*d;pen.setTransform(d,0,0,d,0,0);
  dust.length=0;
  for(let i=0;i<(reduced?12:38);i++)dust.push({x:Math.random()*W,y:Math.random()*H,z:Math.random(),i});
 }
 function release(x,y){
  for(let i=0;i<18;i++){
   const a=Math.random()*Math.PI*2,speed=40+Math.random()*120;
   spark.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed-84,t:.6+.35*Math.random(),z:2+Math.random()*3});
  }
  if(spark.length>100)spark.splice(0,spark.length-100);
 }
 function touch(e){
  if(!e.target.closest('button.cue,button.stop')||reduced)return;
  release(e.clientX,e.clientY);
 }
 function dot(x,y,r,color,opacity,hollow){
  pen.globalAlpha=opacity;pen.beginPath();pen.arc(x,y,r,0,Math.PI*2);
  if(hollow){
   pen.strokeStyle=color;pen.lineWidth=1;pen.stroke();
   pen.beginPath();pen.arc(x-r*.28,y-r*.38,r*.24,0,Math.PI*2);
  }
  pen.fillStyle=color;pen.fill();
 }
 const paths=[...root.querySelectorAll('.voyage .stop')],actor=root.querySelector('.voyage .lever');
 function drawRoute(){
  const step=Number(actor.parentElement.dataset.step);
  const spot=node=>{
   const rect=node.getBoundingClientRect();
   return [rect.x+rect.width*.5,rect.y+rect.height*.5];
  };
  let [x,y]=spot(actor);
  for(let i=step;i<paths.length;i++){
   const [u,v]=spot(paths[i]);
   pen.globalAlpha=i===step ? .78 : .38;pen.strokeStyle=sceneryColors[id]?.[0]||(space?'#79fffd':'#fff7be');
   pen.lineCap='round';pen.lineWidth=space?4:3;
   pen.setLineDash(space?[11,6]:[2,12]);pen.lineDashOffset=-clock*26;
   pen.beginPath();pen.moveTo(x,y);
   if(sea||actor.parentElement.classList.contains('fr-leap'))pen.quadraticCurveTo((x+u)*.5,Math.min(y,v)-H*.12,u,v);
   else if(space)pen.bezierCurveTo((x+u)*.5,y,(x+u)*.5,v,u,v);
   else pen.lineTo(u,v);
   pen.stroke();[x,y]=[u,v];
  }
  pen.setLineDash([]);pen.lineDashOffset=0;
 }
 function draw(now){
  frame=requestAnimationFrame(draw);
  if(paused()||now-last<31)return;
  const dt=Math.min(.055,(now-last)/1000);last=now;clock+=dt;
  pen.clearRect(0,0,W,H);
  if(actor)drawRoute();
  const glow=ending||root.classList.contains('reveal');
  for(const p of dust){
   const {i,z}=p,idx=i%2;
   p.y-=dt*(snow?-21-z*43:sea?25+z*41:12+18*z);
   p.x+=dt*(wind?-30-z*57:mars?30+z*50:8*Math.sin(clock+z*9));
   if(p.y< -12)p.y=H+12;
   if(p.y>H+12)p.y=-12;
   if(p.x>W+10)p.x=-6;
   if(p.x< -10)p.x=W+6;
   const a=(.6+.32*Math.sin(clock*1.8+i))*(reduced ? .44 : .89);
   if(space&&glow&&place(r)===5){
    pen.globalAlpha=a;
    const d=(clock*(.32+z*.45)+z*5)%1,angle=i*2.4;
    const dx=Math.cos(angle)*W*.77,dy=Math.sin(angle)*H*.77;
    pen.strokeStyle=palette[idx];pen.lineWidth=1+z*2;pen.beginPath();
    pen.moveTo(.5*W+dx*d,.47*H+dy*d);pen.lineTo(.5*W+dx*d*1.14,.47*H+dy*d*1.14);pen.stroke();
   }else{
    const x=p.x+(glowing?24:7)*Math.sin(clock*z+i);
    if(glowing&&!reduced)dot(x,p.y,4+6*z,palette[idx],a*.18,false);
    dot(x,p.y,(sea?2+7*z:.8+2.25*z),palette[idx],a,sea);
   }
  }
  if(glow&&id==='castle'&&place(r)===5){
   const rise=Math.min(225,H*.31);
   for(let i=0;i<64;i++){
    const t=(clock*.72+i*.03125)%1,side=i%2?1:-1;
    const x=W*.5+side*t*(.28*W+8*Math.sin(i)),y=H*.56-rise*4*t*(1-t)*(.75+i%7*.05);
    dot(x,y,1+i%4,r.branch?'#ffdd62':'#9affff',1-t*.62);
   }
  }
  for(let i=spark.length-1;i>=0;i--){
   const p=spark[i];p.t-=dt;
   if(p.t<=0){spark.splice(i,1);continue}
   p.vy+=(sea?-32:280)*dt;p.vx*=.955;p.x+=p.vx*dt;p.y+=p.vy*dt;
   dot(p.x,p.y,p.z,palette[i%2],p.t,sea);
  }
 }
 resize();
 if(ending)release(W*.5,H*.5);
 root.addEventListener('pointerdown',touch);
 window.addEventListener('resize',resize);frame=requestAnimationFrame(draw);
 return ()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',resize);root.removeEventListener('pointerdown',touch)};
}
