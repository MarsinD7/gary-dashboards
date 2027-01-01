import {actor} from './actors.mjs';
import {place,room} from './engine.mjs';
import {demos} from './actions.mjs';
import {effect,unlock} from './sound.mjs';
const palettes={castle:['#63f7ed','#ffd042','#fc73a8'],ship:['#ffd357','#6af4fc','#ff91bc']};
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const at=([x,y])=>'left:'+x+'%;top:'+y+'%';
const path=pts=>'M'+pts.map(([x,y])=>[x*8,y*4.8].join(' ')).join(' L');
const names={station:'小黄鸭',mars:'火星车',ocean:'小海龟',ship:'小飞船',castle:'矿车'};
export function route(w,r){
 const [,x,y]=room(w,r),n=place(r);
 // Reach within a finger width of the original destination. Approach from the opposite edge.
 const reverse=x<50,base=reverse?90:10,end=reverse?Math.min(35,clamp(x,14,86)):Math.max(65,clamp(x,14,86));
 const points=[0,.31,.64,1].map((t,i)=>{
  const bend=(n+(r.branch||0))%2===i%2;
  const h=w.id==='castle'?58+6*Math.sin(n):w.id==='mars'?62+(bend?9:-8):i===3?clamp(y,24,74):(bend?36:72);
  return [base+(end-base)*t,h];
 });
 return {points,reverse};
}
const colors=['#65fff1','#ffe27a','#ff9da2','#8de872','#ffae65'];
function stars(id){
 return Array.from({length:15},(_,i)=>'<i class="spark" style="left:'+(i*71%96)+'%;top:'+(7+(i*47)%83)+'%;--lag:-'+(i*.38)+'s;--size:'+(4+i%4*2)+'px"></i>').join('');
}
const port=(i,klass,x,y,color,label)=>'<button type="button" class="jack '+klass+'" style="'+at([x,y])+';--ink:'+color+'" data-'+klass+'="'+i+'" aria-label="'+label+' '+(i+1)+'">'+['●','▲','◆'][i]+'</button>';
function wiring(p){
 const sources=[28,52,76],order=p%2?[1,2,0]:[2,0,1];
 const sockets=palettes.ship.map((c,i)=>port(i,'plug',19,sources[i],c,'插头')+port(i,'socket',81,sources[order[i]],c,'匹配的插孔')).join('');
 const wires=palettes.ship.map((c,i)=>{
  const a=sources[i]*4.8,b=sources[order[i]]*4.8;
  return '<path class="wire" style="--wire:'+c+'" data-line="'+i+'" d="M152 '+a+'C360 '+a+' 430 '+b+' 648 '+b+'" stroke="'+c+'"/>';
 }).join('');
 return '<svg class="path" viewBox="0 0 800 480" preserveAspectRatio="none">'+wires+'<path id="cable" fill="none" stroke-linecap="round" stroke-width="14"/></svg>'+sockets;
}
function tracks(id,points,n){
 const d=path(points);
 if(id==='ship')return wiring(n);
 let track='';
 if(id==='station')track='<path stroke="#7b5011" stroke-width="15" d="'+d+'"/><path stroke="#ffcf40" stroke-width="8" d="'+d+'"/><path stroke="#fff4a1" stroke-dasharray="4 12" stroke-width="7" d="'+d+'"/>';
 if(id==='ocean')track='<path stroke="#7fedff" stroke-opacity=".8" stroke-dasharray="1 28" stroke-width="9" d="'+d+'"/>';
 if(id==='mars')track='<path d="'+d+' L800 600H0V480Z" stroke="none" fill="#a54328" opacity=".72"/><path stroke="#552c29" stroke-width="48" d="'+d+'"/><path stroke="#ed9962" stroke-width="31" d="'+d+'"/><path stroke="#ffdcbc" stroke-dasharray="10 22" stroke-width="6" d="'+d+'"/>';
 if(id==='castle')track='<path stroke="#62304b" stroke-width="36" d="'+d+'"/><path stroke="#fae7a8" stroke-width="7" stroke-dasharray="11 17" d="'+d+'"/>';
 return '<svg class="path" viewBox="0 0 800 480" preserveAspectRatio="none"><g transform="translate(0 '+(['mars','castle'].includes(id)?44:0)+')" fill="none" stroke-linejoin="round" stroke-linecap="round">'+track+'</g></svg>'+points.slice(1).map(([x,y],i)=>{
  const bridge=id==='castle',label=bridge?'放入玻璃':id==='ocean'?'泡泡':id==='station'?'光环':'星星';
  const target=bridge?[(x+points[i][0])/2,y+11]:[x,y];
  return '<button aria-label="'+label+(i+1)+'" data-way="'+i+'" class="way" style="'+at(target)+';--ink:'+colors[(i+n)%5]+'"><span>'+(id==='mars'?'★':bridge?'＋':'')+'</span></button>';
 }).join('');
}
function character(id,x,y,reverse){
 return '<div class="pilot '+(reverse?'reverse':'')+'" style="'+at([x,y])+'"><div class="pivot"><div class="doll">'+actor(id)+'</div></div></div>';
}
export const active=r=>r.stage==='look'&&r.motion?.at===r.n;
export const hint=w=>demos[w.id][0];
export function renderBoard(w,r){
 const {points,reverse}=route(w,r),id=w.id;
 const k=active(r)?Math.min(3,r.motion.count):0;
 const [x,y]=id==='ship'?[50,54]:points[k];
 return '<div class="motion '+id+'" data-world="'+id+'" role="group" aria-label="'+names[id]+'互动场景">'+
  '<div class="sky">'+stars(id)+'</div>'+tracks(id,points,place(r))+
  character(id,x,y,reverse)+'<div class="fx"></div></div>';
}
// The mission persists during word, picture and quantity interactions. Each answer moves the actor.
export function dock(w,r){
 const done=r.stage==='won',n=r.n%3+Number(done);
 const [,,y]=room(w,r);
 const row=w.id==='ship'?32:clamp(y,27,74);
 return '<div class="landed '+w.id+(done?' cheering':'')+'">'+
  character(w.id,15+n*22,row,false)+'<div class="power">'+[1,2,3].map(i=>'<i class="'+(i<=n?'ready':'')+'"></i>').join('')+'</div></div>';
}
export function play(root,w,r,{save,done,paused,muted}){
 const id=w.id,{points,reverse}=route(w,r),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const select=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
 const pilot=select('.pilot'),progress=document.querySelector('.action-progress');
 const wire=id==='ship',drive=id==='mars',glass=id==='castle';
 const swim=!drive&&!wire&&!glass;
 const state=active(r)?r.motion:(r.motion={at:r.n,count:0,links:[],x:points[0][0],y:points[0][1]});
 let x=state.x,y=state.y,vx=0,vy=0,dest=null,held=false,plug=null,lead=null,moved=false;
 let stop=false,now=0,frame,last=0,finish=0,auto=false,routeIndex=state.position??state.count;
 const ways=all('[data-way]'),links=all('.jack');
 const next=()=>points[Math.min(3,state.count+1)];
 const tone=k=>{if(!muted())effect(k,w.id)};
 function move(){
  const a=wire?50:x,b=wire?54:y;
  pilot.style.left=a+'%';pilot.style.top=b+'%';
  pilot.style.setProperty('--tilt',clamp(vy*.45,-14,14)+'deg');
 }
 function persist(){
  state.x=x;state.y=y;state.position=routeIndex;
  if(!save())stop=true;
 }
 function paint(){
  if(progress)progress.innerHTML=[0,1,2].map(i=>'<i class="'+(i<state.count?'lit':'')+'"></i>').join('');
  ways.forEach((el,j)=>{
   el.classList.toggle('next',j===state.count);
   el.classList.toggle('reached',j<state.count);
   if(glass&&j<state.count)el.firstElementChild.textContent='✓';
  });
  for(const el of links){
   const i=Number(el.dataset.plug??el.dataset.socket);
   el.classList.toggle('reached',state.links.includes(i));
   el.classList.toggle('next',!state.links.includes(i)&&(plug===i||plug==null&&el.dataset.plug!=null));
  }
  if(wire)state.links.forEach(i=>select('[data-line="'+i+'"]').classList.add('joined'));
  root.classList.toggle('complete',state.count===3);
  move();
 }
 function burst(point){
  if(reduced)return;
  const [px,py]=point,layer=select('.fx');
  for(let i=0;i<13;i++){
   const mote=document.createElement('i'),a=i*Math.PI*2/13;
   mote.style.cssText=at([px,py])+';background:'+colors[i%5];layer.append(mote);
   mote.animate([{transform:'scale(0.6)'},{opacity:0,transform:'translate('+Math.cos(a)*69+'px,'+(Math.sin(a)*62+22)+'px) scale(.1) rotate(180deg)'}],{duration:690,easing:'ease-out'}).onfinish=()=>mote.remove();
  }
 }
 function tickPoint(point){
  if(state.count>=3)return;
  state.count++;tone(state.count===3?'land':'pop');burst(point);
  if(id==='station'||id==='ocean'){vx*=.48;vy*=.48;dest=null}
  if(state.count===3){held=false;finish=1;dest=null}
  paint();persist();
 }
 function connect(i){
  if(state.links.includes(i))return;
  if(plug!==i){plug=i;paint();tone('pop');return}
  state.links.push(i);plug=null;
  const el=select('[data-socket="'+i+'"]');
  tickPoint([81,parseFloat(el.style.top)]);
 }
 function repair(i){
  if(i!==state.count)return;
  tickPoint(points[i+1]);
 }
 function tap(){
  if(state.count>=3)return;
  if(wire){const i=palettes.ship.findIndex((_,j)=>!state.links.includes(j));plug=i;connect(i)}
  else if(glass)repair(state.count);
  else dest=next();
 }
 function position(e){
  const box=root.getBoundingClientRect();
  return [clamp((e.clientX-box.left)*100/box.width,6,94),clamp((e.clientY-box.top)*100/box.height,9,91)];
 }
 function socket(e){
  return document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-socket]');
 }
 root.onpointerdown=e=>{
  if(!e.isPrimary||paused()||state.count===3)return;
  unlock();auto=false;moved=false;
  const t=e.target.closest('button');
  if(glass)return;
  if(wire){
   if(t?.dataset.socket!=null){if(plug===+t.dataset.socket)connect(plug);return}
   if(t?.dataset.plug==null)return;
   const i=+t.dataset.plug;if(state.links.includes(i))return;
   plug=i;lead=parseFloat(t.style.top)*4.8;paint();tone('pop');
  }else{
   if(t&&swim)return;
   held=true;pilot.classList.add('held');
   if(swim)dest=position(e);
  }
  root.setPointerCapture(e.pointerId);
 };
 root.onpointermove=e=>{
  if(!root.hasPointerCapture(e.pointerId))return;
  const [u,v]=position(e);
  moved=true;
  if(wire&&plug!=null){
   const c=select('#cable');c.setAttribute('stroke',palettes.ship[plug]);
   c.setAttribute('d','M152 '+lead+' Q400 '+(Math.max(lead,v*4.8)+100)+' '+u*8+' '+v*4.8);
  }else if(swim)dest=[u,v];
 };
 root.onpointerup=e=>{
  if(!root.hasPointerCapture(e.pointerId))return;
  held=false;pilot.classList.remove('held');
  if(wire){
   select('#cable').removeAttribute('d');
   const b=socket(e);
   if(b&&+b.dataset.socket===plug)connect(plug);
   return;
  }
  if(swim&&moved){dest=null;vx*=.44;vy*=.44}
  else if(!moved&&drive)dest=next();
  persist();
 };
 root.onpointercancel=()=>{held=false;dest=null;pilot.classList.remove('held');select('#cable')?.removeAttribute('d')};
 root.onclick=e=>{
  const t=e.target.closest('button');
  if(!t||paused()||state.count>=3)return;
  unlock();
  if(t.dataset.plug!=null){if(!state.links.includes(+t.dataset.plug)){plug=+t.dataset.plug;paint()}return}
  if(t.dataset.socket!=null){if(plug===+t.dataset.socket)connect(plug);return}
  if(t.dataset.way!=null&&+t.dataset.way===state.count)tap();
 };
 function onFrame(ms){
  if(stop||!root.isConnected)return;
  const dt=Math.min(.04,(ms-(last||ms))/1000);last=ms;
  if(!paused()){
   now+=dt;
   if(finish||state.count===3){
    finish+=dt;
    if(finish>=(reduced?1.5:2.2)){stop=true;done();return}
   }
   if(auto&&state.count<3&&now>auto){auto=now+.72;tap()}
   if(swim){
    if(dest){
     const speed=reduced?18:11;
     vx+=(dest[0]-x)*speed*speed*dt-1.9*speed*vx*dt;
     vy+=(dest[1]-y)*speed*speed*dt-1.9*speed*vy*dt;
    }else{
     vx*=Math.exp(-3.3*dt);vy*=Math.exp(-3.3*dt);
    }
    // Soft walls and a gently magnetic target. No lost lives and no reset for drifting away.
    x=clamp(x+vx*dt,8,92);y=clamp(y+vy*dt,14,86);
    if(state.count<3){
     const [u,v]=next();
     if(Math.hypot(x-u,(y-v)*.62)<6){tickPoint([u,v])}
    }
   }
   if(drive||glass){
    const end=glass?state.count:held||dest?Math.min(state.count+1,3):state.count;
    const moving=routeIndex<end;
    pilot.classList.toggle('moving',moving);
    if(moving){
     routeIndex=Math.min(end,routeIndex+dt*(glass?2.8:1.12));
     const j=Math.min(2,Math.floor(routeIndex)),f=routeIndex-j;
     const [a,b]=points[j],[u,v]=points[j+1];
     x=a+(u-a)*f;y=b+(v-b)*f;vy=(v-b)*(reverse?-1:1);
     if(!glass&&routeIndex>=end){dest=null;tickPoint(points[end])}
    }
   }
   if(wire&&state.count===3){x=50;y=54;pilot.style.transform='translate(-50%,-50%) translateY(-'+Math.min(110,(finish-1)*120)+'px) rotate(-35deg)'}
   if(!reduced||dest||held||state.count===3||drive||glass)move();
  }
  frame=requestAnimationFrame(onFrame);
 }
 function help(){
  if(state.count<3){auto=now+.01;held=false;dest=null}
 }
 paint();if(state.count===3)finish=1;
 frame=requestAnimationFrame(onFrame);
 return {help,dispose(){stop=true;cancelAnimationFrame(frame)}};
}
