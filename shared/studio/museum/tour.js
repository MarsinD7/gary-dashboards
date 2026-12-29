/* An actual, navigable 3-D room built from perspective-correct CSS planes.
   All distances are in model pixels. No CDN, GPU API, external texture or
   pointer-lock permission required. */
window.openExhibitTour = function({tour,list,icon,btn,esc,source,detail,isBlocked}){
  const pitch=1310, half=880, back=pitch*Math.max(2,Math.ceil((list.length-1)/2))+10;
  const world=[];
  const works=[];
  let switchedFull=false, closed=false, frame=0, focus=0, view, lens, drag=null, moved=false, destination=null, last=0, pointer=null;
  const held=new Set();
  const ctrl=new AbortController(), signal=ctrl.signal;
  const on=(el,type,fn,opts={})=>el.addEventListener(type,fn,{signal,...opts});
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const rad=a=>a*Math.PI/180;
  const short=a=>((a+180)%360+360)%360-180;
  const room=(type,content,x,y,z,width,height,turn=0,slope=0)=>{
    world.push('<div class="plane '+type+'" style="width:'+width+'px;height:'+height+'px;transform:var(--view) translate3d('+x+'px,'+y+'px,'+z+'px) rotateY('+turn+'deg) rotateX('+slope+'deg) translate(-50%,-50%)">'+content+'</div>');
  };
  const wall=(i,x,z,yaw,width)=>{
    const w=list[i],c=Math.cos(rad(yaw)),s=Math.sin(rad(yaw));
    const artWidth=i?775:914,artHeight=i?468:532;
    const label=w ? '<span class="wallno">'+String(i+1).padStart(2,'0')+'</span><div class="plate"><strong>'+esc(w.title)+'</strong><span>'+esc(w.date.replaceAll('-',' · '))+'</span></div>':icon('planet');
    room('wallboard'+(w?'':' endwall'),label,x,0,z,width+2,980,yaw);
    if(!w)return;
    const paper='<span data-src="'+i+'">'+icon('photo')+'</span>';
    room('mount','<div data-exhibit="'+i+'">'+paper+'</div>',x+s*18,-18,z+c*18,artWidth,artHeight,yaw);
    room('spot','',x+s*90,-462,z+c*90,96,42,yaw);
    room('spotlight','',x+s*75,-138,z+c*75,artWidth+124,624,yaw);
    works.push({i,x:x+s*18,z:z+c*18,yaw:short(-yaw)});
  };
  wall(0,0,0,0,half*2);
  let n=1;
  for(let j=0;j<(back-10)/pitch;j++){
    const z=j*pitch+pitch/2;
    wall(n++,-half,z,90,pitch);
    wall(n++,half,z,-90,pitch);
    room('ground','',0,490,z,half*2+2,pitch+2,0,90);
    room('skylight','<div></div>',0,-490,z,half*2+2,pitch+2,0,-90);
  }
  room('wallboard endwall',icon('planet')+'<strong>创作博物馆</strong>',0,0,back-10,half*2,980,180);
  tour.innerHTML='<div class="scene" aria-hidden="true"><div class="camera">'+world.join('')+'</div></div>'+
    '<div class="tourbar"><div class="tourname">'+icon('cube')+'<span>星空展厅</span></div><div class="tourbuttons">'+btn('reset','rewind','回到入口')+btn('fullscreen','zoom','全屏切换')+btn('close','close','退出展厅')+'</div></div>'+
    '<div class="tourinfo"><div class="tourhint">拖动画面环顾 · 方向键或屏幕按钮移动</div><div class="tomove">'+
    ['left','up','down','right'].map((dir,i)=>btn('walk',dir,['左转','前进','后退','右转'][i],'data-arrow="'+dir+'"')).join('')+
    '</div><div class="tourfocus">'+btn('prev','left','上一件')+'<button class="read" data-cmd="show"><small></small><strong></strong></button>'+btn('next','right','下一件')+'</div></div>';
  const stage=tour.querySelector('.scene'),camera=tour.querySelector('.camera');
  const preventMotion=window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  const showInfo=index=>{
    focus=index;
    tour.querySelector('.read small').textContent=(index+1)+' / '+list.length+'　·　查看故事';
    tour.querySelector('.read strong').textContent=list[index].title;
  };
  if(list.length<2)tour.querySelectorAll('[data-cmd="prev"],[data-cmd="next"]').forEach(b=>b.disabled=true);
  const paint=()=>{
    // Project planes independently. Preserving depth through nested CSS 3D
    // groups can clip parts of the left wall on software-rendered Chromium.
    camera.style.setProperty('--view','perspective('+lens+'px) translateZ('+lens+'px) rotateX('+view.tilt+'deg) rotateY('+view.yaw+'deg) translate3d('+(-view.x)+'px,0,'+(-view.z)+'px)');
  };
  let docked=true,entry=true;
  function resize(){
    lens=Math.min(stage.clientWidth*.92,stage.clientHeight*1.22);
    if(docked)goto(focus,true,entry);
    else paint();
  }
  function goto(index,direct=false,entering=false){
    entry=entering;
    held.clear();
    index=(index+list.length)%list.length;
    const w=works[index];
    const d=entry ? clamp(lens * 2340 / stage.clientWidth,1650,2200) : clamp(Math.max(lens*960/stage.clientHeight,lens*1210/stage.clientWidth),1000,1430);
    const target={x:w.x-Math.sin(rad(w.yaw))*d,z:w.z+Math.cos(rad(w.yaw))*d,tilt:0,yaw:w.yaw};
    showInfo(index);
    destination=null;docked=true;
    if(direct||preventMotion||!view){
      view=target;paint();return;
    }
    destination={start:{...view},end:target,t:performance.now()};
    request();
  }
  function faceWork(){
    let best=-Infinity,index=0;
    for(const obj of works){
      const x=obj.x-view.x,z=obj.z-view.z,d=Math.hypot(x,z);
      const score=(x*Math.sin(rad(view.yaw))-z*Math.cos(rad(view.yaw)))/Math.max(1,d)-d*.00024;
      if(score>best){best=score;index=obj.i;}
    }
    if(index!==focus)showInfo(index);
  }
  function walk(dir,dt){
    if(dir==='left'||dir==='right')view.yaw+=dt*81*(dir==='left'?-1:1);
    else{
      const dist=dt*530*(dir==='up'?1:-1);
      view.x=clamp(view.x+Math.sin(rad(view.yaw))*dist,-half+220,half-220);
      view.z=clamp(view.z-Math.cos(rad(view.yaw))*dist,230,back-245);
    }
    docked=false;
  }
  function request(){if(!frame&&!closed)frame=requestAnimationFrame(tick);}
  function tick(now){
    frame=0;
    if(closed)return;
    const delta=Math.min((now-last)/1000,1/24);last=now;
    if(destination){
      const {start,end,t}=destination;
      const p=clamp((now-t)/720,0,1),f=p*p*(3-2*p);
      for(const k of ['x','z','tilt','yaw']){
        const diff=k==='yaw'?short(end[k]-start[k]):end[k]-start[k];
        view[k]=start[k]+diff*f;
      }
      if(p>=1)destination=null;
    }else if(held.size && !isBlocked()){
      for(const key of held)walk(key,delta);
      faceWork();
    }
    paint();
    if(destination||held.size)request();
  }
  function free(){
    destination=null;docked=false;
    tour.querySelector('.tourhint').classList.add('away');
  }
  function close(){
    if(closed)return;
    closed=true;ctrl.abort();cancelAnimationFrame(frame);held.clear();
    if(switchedFull&&document.fullscreenElement===document.documentElement)document.exitFullscreen?.().catch(()=>{});
    if(tour.open)tour.close();
    tour.replaceChildren();
  }
  on(tour,'cancel',e=>{e.preventDefault();close();});
  on(tour,'close',close);
  on(window,'resize',resize);
  on(window,'blur',()=>{held.clear();drag=null;pointer=null;});
  const directions={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',s:'down',a:'left',d:'right'};
  on(window,'keydown',e=>{
    if(isBlocked()||e.altKey||e.ctrlKey||e.metaKey)return;
    const dir=directions[e.key];
    if(dir){e.preventDefault();free();if(!held.has(dir)){walk(dir,.07);faceWork();paint();}held.add(dir);request();}
  });
  on(window,'keyup',e=>held.delete(directions[e.key]));
  on(stage,'pointerdown',e=>{
    if(drag||e.button!==0)return;
    free();moved=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:view.yaw,tilt:view.tilt,work:e.target.closest('[data-exhibit]')?.dataset.exhibit};
    stage.setPointerCapture(e.pointerId);
  });
  on(stage,'pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(!moved&&Math.hypot(x,y)<4)return;
    moved=true;
    view.yaw=drag.yaw-x*130/stage.clientWidth;
    view.tilt=clamp(drag.tilt+y*75/stage.clientHeight,-33,36);
    faceWork();paint();
  });
  on(stage,'pointercancel',()=>drag=null);
  on(stage,'pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!moved&&drag.work!=null)detail(list[+drag.work].n);
    drag=null;
  });
  on(stage,'wheel',e=>{
    if(e.ctrlKey)return;
    e.preventDefault();free();
    walk(e.deltaY>0?'down':'up',Math.min(.37,Math.abs(e.deltaY)*.003));
    faceWork();paint();
  },{passive:false});
  on(tour,'pointerdown',e=>{
    const b=e.target.closest('[data-arrow]');
    if(!b)return;
    pointer=b.dataset.arrow;free();held.add(pointer);
    walk(pointer,.085);request();b.setPointerCapture(e.pointerId);
  });
  ['pointerup','pointercancel','lostpointercapture'].forEach(type=>on(tour,type,()=>{
    if(pointer)held.delete(pointer);
    pointer=null;
  }));
  on(tour,'click',e=>{
    const b=e.target.closest('[data-cmd]');if(!b)return;
    switch(b.dataset.cmd){
      case 'close':close();break;
      case 'walk':if(!e.detail){free();walk(b.dataset.arrow,.25);faceWork();paint();}break;
      case 'reset':goto(0,false,true);break;
      case 'prev':goto(focus-1);break;
      case 'next':goto(focus+1);break;
      case 'show':held.clear();detail(list[focus].n);break;
      case 'fullscreen':
        if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
        else document.documentElement.requestFullscreen?.().then(()=>switchedFull=true).catch(()=>{});
        break;
    }
  });
  if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)tour.querySelector('[data-cmd="fullscreen"]').remove();
  tour.showModal();stage.scrollTop=stage.scrollLeft=0;resize();
  (async()=>{
    // Only one gallery texture is decoded at a time, also on phones.
    for(const el of tour.querySelectorAll('[data-src]')){
      if(closed)return;
      const w=list[+el.dataset.src],url=await source(w);
      if(closed)return;
      if(!url){el.append('原图暂缺');continue;}
      const img=new Image();img.alt=w.title;img.src=url;
      try{
        await img.decode();
        if(closed)return;
        if(!w.example && Math.max(img.width,img.height)>1440){
          const plane=document.createElement('canvas');
          const r=1440/Math.max(img.width,img.height);
          plane.width=Math.round(img.width*r);plane.height=Math.round(img.height*r);
          plane.getContext('2d').drawImage(img,0,0,plane.width,plane.height);
          el.replaceChildren(plane);
        }else el.replaceChildren(img);
      }catch{el.append('原图暂缺');}
    }
  })();
  return {close};
};
