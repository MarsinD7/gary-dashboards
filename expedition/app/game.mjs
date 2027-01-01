import {frontierArt} from './frontiers-art.mjs';
import {roamView,equipment} from './roam.mjs';
import {prop} from './roam-art.mjs';
import {memory,markPath,postlude,unlocked} from './postlude.mjs';
import {prepareOffline,packMenu,download,saved,label as offline} from './travel.mjs';
import {device,request,identityKey} from './device.mjs';
import {familyRelay,activeKey} from './relay.mjs';
import {isCinema,cinemaView,cinemaPrompt} from './cinema.mjs';
import {worlds} from './worlds.mjs';
import {resumePath} from './film.mjs';
import {intro,taskLines,create,advance,check,journey,day,room,place,order,read,write,cargo} from './engine.mjs';
import {say,stop,unlock,effect} from './sound.mjs';
import {lines} from './cues.mjs';
import {play,dock,renderBoard} from './play.mjs';
import {coach,demos} from './actions.mjs';
const $=s=>document.querySelector(s),main=$('#main'),panel=$('#panel'),status=$('#status');
const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
let motion;
const img=(key,cls='')=>'<span class="sprite '+cls+'">'+bank.images[key]+'</span>';
const drawings={home:'M3 11 12 3 21 11M5 10V21H10V14H14V21H19V10',sound:'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q25 12 19 19',hint:'M9 21H15M9 17C9 14 5 13 5 9A7 7 0 0 1 19 9C19 13 15 14 15 17ZM9 17H15',arrow:'M4 12H20M13 5 20 12 13 19',ok:'M4 12 10 18 21 6',back:'M20 12H4M11 5 4 12 11 19',pause:'M8 5V19M16 5V19',close:'M5 5 19 19M5 19 19 5',prefs:'M4 7H9M14 7H20M4 17H13M18 17H20M14 7A2.5 2.5 0 1 1 9 7A2.5 2.5 0 1 1 14 7M18 17A2.5 2.5 0 1 1 13 17A2.5 2.5 0 1 1 18 17',plus:'M4 12H20M12 4V20',minus:'M5 12H19',star:'M12 2 15 9 22 10 17 15 18 22 12 18 6 22 7 15 2 10 9 9Z'};
const icon=k=>'<svg class="ico" aria-hidden="true" viewBox="0 0 24 24"><path d="'+drawings[k]+'"/></svg>';
const button=(key,label,inside,cls='')=>'<button type="button" data-act="'+key+'" aria-label="'+esc(label)+'" class="'+cls+'">'+inside+'</button>';
const tool=(key,label,pic=key)=>button(key,label,icon(pic),'tool');
const primary=text=>button('next',text,text+icon('arrow'),'gold');
const hero=w=>'media/'+bank.backgrounds[w.id];
let save,w,r,halt=false,message='',drag=null;
let extra='',backY=0;
const prefs=()=>save.prefs;
const relay=familyRelay({
 disk:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)},
 device,request,online:()=>navigator.onLine,atHome:()=>!w&&!halt,notify:renderFamily,
 onReload(switched,next,atHome){
   if(switched){
     history.replaceState({},'','#worlds');
     restore();
   }else if(!atHome&&next&&save?.revision===next.revision-1){
     // An upload finished during a scene. Never destroy a live animation or pending tap.
     save.relay=next.relay;
     save.revision=next.revision;
   }else if(!w){
     save=read(localStorage,worlds,relay.key());
     gallery();
   }else restore();
 }
});
function renderFamily(){
 const {active,linked,label,detail,working,conflict}=relay.status();
 for(const el of document.querySelectorAll('[data-relay-badge]')){
   el.textContent=active?'家庭档 · '+label:linked?'家庭存档':'本机存档';
   el.classList.toggle('is-live',active);
 }
 const host=$('#familySettings');
 if(!host)return;
 let note=active?'服务器升级后可接力新地图和伙伴记忆。换手机从当前互动开始，回地图等「已同步」再换设备。':
   '本机档只保存在本机浏览器。清除网站数据会丢失进度。';
 if(linked&&!active)note+=' 这台设备已获授权，接力时本机档会单独保留。';
 if(!linked)note+=' 换手机时，请先用同一浏览器打开积木岛加入家庭。只想自己玩，直接关闭即可。';
 const controls=active?
   button('familySync',conflict?'备份本机并取回家庭档':'立即同步',conflict?'备份本机并取回家庭档':'立即同步','gold')+
   button('familyLocal','回到本机档','回到本机档','secondary'):
   linked?button('familyJoin','接着玩家庭档','接着玩家庭档','gold'):'';
 host.innerHTML='<b>'+(active?'家庭档 · ':'')+esc(label)+'</b><p>'+esc(note)+'</p>'+
   (detail?'<p role="status" class="family-note">'+esc(detail)+'</p>':'')+
   (w&&linked?button('familyHome','回到故事地图','保存并回到地图','secondary'):controls)+
   '<a class="secondary" href="../../flashcards/#family" target="_blank" rel="noopener">积木岛 · 家庭授权</a>';
 for(const el of host.querySelectorAll('button'))el.disabled=working;
}

function protect(){
 halt=true;motion?.dispose();stop();panel.close();
 main.innerHTML='<section class="shelf"><h1>先把进度留好</h1><p>本机存档有变化或空间不足。已停止写入，请关闭其他窗口，检查存储后再打开。</p>'+button('refresh','重新查看','重新查看','gold')+'</section>';
}
function persist(){
 if(halt)return false;
 try{
  if(!relay.canWrite()){relay.refreshIdentity();return false}
  write(localStorage,save,worlds,relay.key());
  relay.saved(save);return true;
 }catch{protect();return false}
}
function voice(texts){
 return say(texts,prefs(),()=>{
  status.textContent='录音暂时没有准备好，可以再点一次重听。';
  if(!extra&&r?.stage==='task'&&!r.q.topic&&!r.q.hinted)showHint(false);
 });
}
function prompt(){
 if(isCinema(w))return cinemaPrompt(w,r);
 switch(r.stage){
  case 'look':return [r.n===0?w.opening:null,room(w,r)[3],demos[w.id][0]];
  case 'task':return [...taskLines(w,r),lines[r.q.action],r.q.topic?null:r.q.speakText];
  case 'choice':return [w.choice[4]];
  case 'won':return [lines.ok,r.q.topic?null:r.q.fullWord||r.q.speakText];
  case 'end':return [w.results[r.branch],w.closing];
 }
}
function coverCast(world){
 if(!isCinema(world))return '';
 if(world.id==='station')return '<img class="cover-duck" src="media/ducky.webp" alt="">';
 const key={castle:'cart',mars:'rover',ship:'robot',ocean:'turtle'}[world.id];
 if(!key)return '<span class="cover-companion">'+frontierArt(world.id)+'</span>';
 return '<img class="cover-companion" decoding="async" alt="" src="media/prop-'+key+'.webp">';
}
const worldArt=(world,index)=>'media/'+(world.id==='station'?['deck','lab','garden','habitat','ring','pool'][index]:world.id+'-'+index)+'.webp';
const packIcon='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';
function gallery(){
 const count=worlds.filter(x=>save.prizes[x.id]).length;
 const cards=worlds.map((world,i)=>{
  const {id}=world,run=save.runs[id],earned=save.prizes[id],m=save.memories[id];
  const done=run?.stage==='end',state=done?'看结局':run?'继续 · 第 '+(Math.floor(run.n/3)+1)+' 站':'去探索';
  const paths=earned?'<div class="stops">'+button('roam-'+i,'自由探索',equipment(id).art+'自由探索')+button('tree-'+i,'故事树',prop('tree')+'故事树')+'</div>':'';
  return '<article class="poster'+(earned?' earned':'')+'">'+button('world-'+i,world.title+' '+state,
   '<img src="'+hero(world)+'" alt="">'+coverCast(world)+
   '<div class="caption"><b>'+world.title+'</b><span>'+state+icon('arrow')+'</span></div>'+
   '<span class="stored" data-offline="'+id+'" '+(saved(id)?'':'hidden')+'>'+packIcon+'</span>'+
   (earned?'<span class="stamp">'+icon('star')+(m?.endings?m.endings.toString(2).replaceAll('0','').length+' / 4':'')+'</span>':''),'cover')+paths+'</article>';
 }).join('');
 const stars=worlds.map(v=>'<i class="'+(save.prizes[v.id]?'bright':'')+'">'+icon('star')+'</i>').join('');
 main.innerHTML='<div class="shelf atlas"><header><a href="../" class="tool" aria-label="回游戏大厅">'+icon('home')+'</a><h1>'+esc(document.title)+'</h1>'+tool('prefs','设置')+'</header><div class="family-strip"><button class="family-pill" data-act="family" aria-label="家庭存档"><svg viewBox="0 0 24 24" class="ico" aria-hidden="true"><path d="M7 19H6a5 5 0 0 1 0-10 7 7 0 0 1 13 1 4.5 4.5 0 0 1 0 9h-2M12 20v-9m-4 4 4-4 4 4"/></svg><span data-relay-badge></span></button>'+button('packs','离线地图',packIcon+'<span id="cache">'+offline()+'</span>','family-pill')+'</div>'+
 '<div class="trek">'+(unlocked(worlds,save)?button('sky','星空来信',prop('star')+'收到了星空来信'+icon('arrow'),'gold'):('<div class="trek-stars" aria-label="已点亮 '+count+' 个世界">'+stars+'</div>'))+'</div>'+
 '<div class="worlds">'+cards+'</div><footer>探索纪念品　'+count+' / '+worlds.length+'</footer></div>';
 renderFamily();
}
function openExtra(screen,world){
 if(screen==='sky'&&!unlocked(worlds,save)||!world||!save.prizes[world.id])return;
 if(!w)backY=window.scrollY;
 if(screen!=='sky')download(world.id,true);
 stop();extra=screen;w=world;r=save.runs[w.id];
 history[location.hash==='#worlds'||!location.hash?'pushState':'replaceState']({},'','#'+screen+'-'+world.id);
 render();
}
function extras(){
 if(!memory(save,w.id))return;
 const ctx={w,worlds,save,icon,button,tool,img,voice,stop,persist,worldArt,screen:extra,
  leave:()=>choose('shelf'),tree:()=>openExtra('tree',w),roam:()=>openExtra('roam',w),muted:extra==='roam'?()=>prefs().muted:prefs().muted,menu:choose};
 motion=extra==='roam'?roamView(main,ctx):postlude(main,ctx);
}
function checkOffline(world){
 if(navigator.onLine||saved(world.id))return true;
 panel.innerHTML='<header><h2>先保存这张地图</h2>'+tool('close','关闭')+'</header><p>这张地图还没有下载完整。联网后可以接着下载，其他已保存的世界现在就能玩。</p>'+button('packs','离线地图','离线地图','gold');
 panel.showModal();return false;
}
function marker(i){
 const [name,x,y]=w.chapters[i];
 const attr='style="left:'+x+'%;top:'+y+'%"';
 if(r.stage==='choice')return '<div class="marker" '+attr+'>'+button('route-'+(i-2),name,String(i-1),'hot')+'</div>';
 return '';
}
function vista(){
 const [name,x,y]=room(w,r),zoom=['task','won'].includes(r.stage);
 const items=order(r).slice(0,Math.floor(r.n/3)).map((k,i)=>{
  const [,left,top,,,]=w.chapters[k];
  const item=w.chapters[k][4].find(([mode])=>mode==='hear'||mode==='pair');
  return '<span class="discovery" style="left:'+left+'%;top:'+top+'%">'+img(item[1])+'</span>';
 }).join('');
 const lead=(w.clues||['garden','cat'])[r.branch];
 const finish=r.stage==='end'?'<div class="finish">'+img(lead)+img(w.token)+'</div>':'';
 const photo='<img alt="'+w.title+'，'+name+'" src="'+hero(w)+'" style="transform-origin:'+x+'% '+y+'%" class="'+(zoom?'zoom':'')+'">';
 const marks=r.stage==='choice'?marker(2)+marker(3):r.stage==='look'?renderBoard(w,r):zoom?dock(w,r):'';
 const cargo=r.branch==null?'':'<span class="pickup">'+icon('star')+w.choice[r.branch+2]+'</span>';
 return '<section class="vista"><div class="photo">'+photo+(r.stage==='end'?items:'')+marks+finish+'</div><div class="track">'+order(r).map((k,i)=>'<span class="'+(i===Math.floor(r.n/3)?'on':i<r.n/3?'done':'')+'">'+(i+1)+'</span>').join('')+cargo+'</div></section>';
}
function choices(q){
 const join=q.action==='join',en=q.lang==='en',hint=q.hinted;
 let title='';
 if(join)title='<div class="slots dock">'+q.parts.map((p,j)=>'<span>'+(j<q.progress?esc(p):'')+'</span>').join('')+'</div>';
 if(q.action==='pair')title='<div class="dock tray">'+icon('plus')+' 把图片拖到这里，也可以点一下</div>';
 if(q.action==='sign')title='<div class="sign">'+esc(q.fullWord.replace(q.targetChar,'□'))+'</div>';
 if(en&&hint)title+='<b class="answer">'+esc(q.speakText)+'</b>';
 const options=q.choices.map((c,i)=>{
  if(c.used)return '<span class="tile used"></span>';
  const glow=hint&&Learning.hintIndex(q)===i;
  const art=en?img(c.word):esc(c.char??c.value);
  const label=en?(q.hard&&!hint?'':esc(c.word)):null;
  const zh=en&&prefs().enShowZh&&!q.hard?'<small>'+esc(bank.en.find(t=>t.name===c.word).zh)+'</small>':'';
  return button('pick-'+i,en?'图片 '+(i+1):c.char??c.value,art+(en?'<b>'+label+'</b>'+zh:''),'tile '+(en?'english ':'')+(glow?'glow ':'')+(join||q.action==='pair'?'lift':''));
 }).join('');
 return title+'<div class="options">'+options+'</div>';
}
function math(q){
 const hint=q.hinted,ans=q.answer;
 const thumb=(w.objects||{})[q.object]||({氧气瓶:'tank',水滴:'drop',小碗:'cat',灯泡:'star'})[q.object]||w.token;
 if(q.action==='count')return '<div class="fruits">'+q.d.fruits.map((t,i)=>button('fruit-'+i,t==='apple'?'苹果':'梨',t==='apple'?img('apple'):'<svg viewBox="0 0 64 72" width="52" height="58"><path fill="#b3d653" stroke="#78a849" stroke-width="3" d="M32 12Q43 12 45 28C50 37 59 43 56 55C51 73 12 73 8 55C4 40 17 36 19 28Q21 12 32 12"/><path d="M32 15Q29 7 35 2" stroke="#703f15" fill="none" stroke-width="4"/><path fill="#308f4e" d="M32 10Q37 -3 52 6Q46 13 32 10"/></svg>','fruit '+(q.selected.includes(i)?'gathered':hint&&t==='apple'?'glow':''))).join('')+'</div>'+button('submit','收好','收好 '+q.selected.length+' 个 '+icon('ok'),'gold');
 if(q.action==='pack'){
  const {count,slots,canAdd}=cargo(q);
  const tray='<div class="rack dock">'+Array.from({length:slots},(_,i)=>'<span class="'+(i<q.given?'given':'')+'">'+(i<count?img(thumb):'')+'</span>').join('')+'</div>';
  const add=button('add','放入一个'+q.object,img(thumb)+icon('plus'),'lift add');
  return tray+'<div class="controls">'+button('remove','拿回一个',icon('minus'),'tool')+(canAdd?add:'')+(hint?'<b>'+count+'</b>':'')+button('submit','放好了','放好了'+icon('ok'),'gold')+'</div>';
 }
 if(q.action==='shape'){
  const pts=Array.from({length:ans},(_,i)=>[70+55*Math.cos((i*2+1)*Math.PI/ans),68+55*Math.sin((i*2+1)*Math.PI/ans)]);
  return '<svg class="shape" viewBox="0 0 140 140"><polygon fill="#2098ac" stroke="#84ffef" stroke-width="6" stroke-linejoin="round" points="'+pts.join(' ')+'"/>'+pts.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="6" fill="#ffda79"/>'+(hint?'<text fill="white" x="'+((x+70)*.5)+'" y="'+((y+68)*.5+5)+'" text-anchor="middle">'+(i+1)+'</text>':'')).join('')+'</svg>'+choices(q);
 }
 return '<div class="rack">'+Array.from({length:q.d.total},(_,i)=>'<span>'+(i<q.d.a?img(thumb):'')+'</span>').join('')+'</div>'+choices(q);
}
function controls(){
 const [name,,,text]=room(w,r);
 const q=r.q;
 switch(r.stage){
 case 'look':return '<div class="instruction"><small>第 '+(r.n/3+1)+' 站 · '+name+'</small><span class="action-progress" aria-label="本段探索"></span></div><h2>'+(r.n===0?w.opening:text)+'</h2><p class="guide">'+demos[w.id][0]+'</p><div class="controls">'+button('help','帮帮我',icon('hint')+'帮帮我','secondary')+button('discover','直接进入房间','直接进房间'+icon('arrow'),'secondary')+'</div>';
 case 'choice':return '<h2>'+w.choice[4]+'</h2><div class="routes">'+[0,1].map(i=>button('route-'+i,w.choice[i],(i+1)+'　'+w.choice[i],'gold')).join('')+'</div>';
 case 'task':return '<h2>'+intro(w,r)+'</h2><div class="instruction"><span>'+(message||lines[q.action])+'</span>'+button('hint','提示',icon('hint')+'提示','hint')+'</div>'+(q.topic?math(q):choices(q));
 case 'won':return '<div class="answer">'+(q.lang==='en'?img(q.speakText):img(w.token))+'<b>'+esc(q.fullWord||Learning.describe(q).answer)+'</b></div><h2>'+lines.ok+'</h2>'+primary(r.n===17?'去看看':'继续');
 case 'end':return '<div class="memento">'+img(w.icon)+'<div><small>探索纪念品</small><h2>'+w.prize+'</h2></div></div><p>'+w.results[r.branch]+'</p><details><summary>一起发现 · 真的和想象的</summary><p>'+w.fact+'</p></details><div class="controls">'+button('again','再探索','再探索','secondary')+button('shelf','挑个新故事','挑个新故事'+icon('arrow'),'gold')+'</div>';
 }
}
function render(speak=false){
 motion?.dispose();motion=null;
 if(halt)return;
 document.body.classList.toggle('in-cinema',!!isCinema(w));
 if(!w)return gallery();
 if(extra)return extras();
 if(isCinema(w)){
  const original=r.q;
  const pick=i=>{if(!halt&&r?.stage==='task'&&r.q===original&&!panel.open)answer(i)};
  motion=cinemaView(main,{w,r,prefs:prefs(),img,icon,button,tool,pick,message,
   save:persist,enter,choose,voice,paused:()=>halt||document.hidden||panel.open});
  if(speak)motion.narrate();
  return;
 }
 const [name]=room(w,r),label=r.stage==='choice'?'岔路口':r.stage==='end'?'纪念品':name;
 main.innerHTML='<div class="journey"><header>'+tool('shelf','故事地图','back')+'<div class="heading"><small>'+w.title+'</small><h1>'+label+'</h1></div>'+tool('sound','重听')+tool('pause','暂停')+tool('prefs','设置')+'</header><div class="stage">'+vista()+'<section class="desk" data-step="'+r.n+'" data-stage="'+r.stage+'">'+controls()+'</section></div></div>';
 if(r.stage==='look'){
  motion=play($('.motion'),w,r,{save:persist,paused:()=>document.hidden||panel.open,muted:()=>prefs().muted,done(){
   r.stage='task';message='';
   r.q=create(w,r,bank,prefs());
   if(persist()){render();voice([demos[w.id][1],...prompt()])}
  }});
 }
 if(speak)voice(prompt());
}
function enter(){
 message='';
 if(isCinema(w))resumePath(w,r);
 if(r.stage==='task'&&!r.q)r.q=create(w,r,bank,prefs());
 if(persist())render(true);
}
function record(action,value){
 const q=r.q;
 Learning.record(q,'explore',day(),q.hard,action,value);
 persist();
}
function showHint(audio=true){
 const q=r.q;
 q.hinted=true;message=q.action==='pack'?lines.count:lines.help;
 record('hint');render();
 if(audio)voice([message,...(q.topic?taskLines(w,r):[q.speakText])]);
}
function answer(i){
 const q=r.q,result=check(q,i);
 if(result==='partial'){if(persist()){render();if(!prefs().muted)effect('pop',w.id)}return}
 if(result){
  r.stage='won';record('done');
  render(true);return;
 }
 const c=q.choices[i];
 const wrong=c?.word??c?.char??c?.value??(q.action==='count'?q.selected.length+' 个'+(q.selected.some(n=>q.d.fruits[n]!=='apple')?'（含梨）':''):q.progress);
 record('miss',wrong);
 if(q.observation.errors>=2)showHint();
 else {message=lines.again;render();voice([message,...(q.topic?taskLines(w,r):[q.speakText])])}
 if(!halt&&!prefs().muted)effect('retry',w.id);
}
function settings(){
 function toggle(key,text,values){
  return '<div class="pref"><b>'+text+'</b>'+(values?'<div class="seg-toggle">'+Object.entries(values).map(([k,v])=>'<button class="seg-opt '+(String(prefs()[key])===k?'active':'')+'" data-pref="'+key+'" data-val="'+k+'">'+v+'</button>').join('')+'</div>':Learning.difficulty(key,prefs()[key]==='hard'))+'</div>';
 }
 panel.innerHTML='<header><h2>设置</h2>'+tool('close','关闭')+'</header><h3>学习内容</h3><p>三科穿插探索，共用积木岛通用题库。更改难度从下一项生效。</p>'+toggle('difficulty','中英难度')+toggle('mathDifficulty','数学难度')+toggle('enShowZh','中文释义',{false:'关闭',true:'开启'})+'<h3>声音</h3>'+toggle('muted','语音和音效',{false:'开启',true:'静音'})+'<div class="pref"><b>语速</b><div class="seg-toggle">'+Learning.speed(prefs(),'data-pref="readingPace" data-val')+'</div></div>'+'<h3>家庭与备份</h3><section id="familySettings"></section><a class="secondary" href="../../flashcards/#settings" target="_blank" rel="noopener">打开积木岛设置</a>';
 renderFamily();
 if(!panel.open)panel.showModal();
}
function familyPanel(){
 stop();
 panel.innerHTML='<header><h2>家庭存档</h2>'+tool('close','关闭')+'</header><section id="familySettings"></section>';
 renderFamily();
 if(!panel.open)panel.showModal();
}
function choose(act){
 if(act==='refresh')return location.reload();
 if(halt)return;
 unlock();status.textContent='';
 const [name,v]=act.split('-'),i=Number(v);
 if(name==='family'){familyPanel();return}
 if(name==='familyHome'){choose('shelf');familyPanel();return}
 if(name==='familyJoin'){relay.connect(text=>window.confirm(text));return}
 if(name==='familyLocal'){
   if(window.confirm('切回原来的本机档？这个浏览器的家庭档会单独保留，积木岛授权不变。'))relay.local('已回到本机档。');
   return;
 }
 if(name==='familySync'){
   const replace=relay.status().conflict;
   if(!replace||window.confirm('先保留这份本机副本，再取回最新家庭档？'))relay.sync(replace);
   return;
 }
 if(name==='packs'){packMenu(panel,worlds,tool);return}
 if(name==='download'){download(v==='all'?'all':act.slice(9));return}
 if(name==='sky'){openExtra('sky',worlds[0]);return}
 if(name==='roam'||name==='tree'||name==='gift'){
  const world=worlds[i]||w;
  if(world&&checkOffline(world))openExtra(name,world);return;
 }
 if(name==='world'){
  if(!checkOffline(worlds[i]))return;
  backY=window.scrollY;extra='';download(worlds[i].id,true);
  w=worlds[i];r=save.runs[w.id]??=journey();
  history.pushState({id:w.id},'','#'+w.id);
  enter();return;
 }
 if(name==='close'){panel.close();if(w)motion?.narrate?motion.narrate():voice(prompt());return}
 if(name==='prefs'){stop();if(!extra&&isCinema(w)&&r.stage==='task')render();settings();return}
 if(!w)return;
 if(name==='pause'){
  if(!extra&&isCinema(w)&&r.stage==='task')render();
  stop();panel.innerHTML='<img class="mini" src="'+hero(w)+'" alt=""><h2>先歇一会儿</h2><p>'+(extra==='roam'?'点「接着玩」继续刚才的动作。':'已经记住刚才玩到的地方。')+'</p><div class="controls">'+button('shelf','故事地图','故事地图','secondary')+button('close','接着玩','接着玩','gold')+'</div>';
  panel.showModal();return;
 }
 if(name==='shelf'){
  panel.close();stop();w=r=null;extra='';history.replaceState({},'','#worlds');render();window.scrollTo(0,backY);relay.later(50);return;
 }
 if(name==='sound'){
  if(prefs().muted){status.textContent='已静音，在设置中开启声音';return}
  stop();
  if(motion?.narrate)motion.narrate();else voice(prompt());return;
 }
 if(extra){motion?.act?.(name,i);return}
 if(name==='again'&&r.stage==='end'){r=save.runs[w.id]=journey(r.round+1);enter();return}
 if(motion?.act?.(name,i))return;
 if(name==='help'&&motion){voice([coach]);motion.help();return}
 if(name==='discover'&&r.stage==='look'){r.stage='task';enter();return}
 if(name==='route'&&r.stage==='choice'){r.branch=i;r.stage='look';enter();return}
 if(name==='next'&&r.stage==='won'){advance(save,w);markPath(save,w);enter();return}
 if(r.stage!=='task')return;
 const q=r.q;
 if(name==='hint')return showHint();
 if(name==='pick'||name==='submit')return answer(i);
 if(name==='fruit')q.selected=q.selected.includes(i)?q.selected.filter(n=>n!==i):[...q.selected,i];
 if(name==='add'&&cargo(q).canAdd)q.progress++;
 if(name==='remove')q.progress=Math.max(0,q.progress-1);
 if(persist())render();
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!b.isConnected)return;
 if(b.dataset.pref){
  const {pref,val}=b.dataset;
  prefs()[pref]=['true','false'].includes(val)?val==='true':val;
  if(persist()){settings();if(extra!=='roam')render()}return;
 }
 if(b.dataset.act)choose(b.dataset.act);
});
document.addEventListener('pointerdown',e=>{
 const b=e.target.closest('.lift');
 if(!b||!e.isPrimary)return;
 b.setPointerCapture(e.pointerId);
 drag={b,x:e.clientX,y:e.clientY};
});
document.addEventListener('pointermove',e=>{
 if(!drag||!e.isPrimary)return;
 drag.b.style.transform='translate('+(e.clientX-drag.x)+'px,'+(e.clientY-drag.y)+'px)';
 drag.b.style.zIndex=4;
});
function release(e){
 if(!drag||!e.isPrimary)return;
 const {b,x,y}=drag;drag=null;b.removeAttribute('style');
 if(e.type==='pointercancel'||Math.hypot(e.clientX-x,e.clientY-y)<12)return;
 const dock=$('.dock')?.getBoundingClientRect();
 // Replace the dragged node before its synthetic click can be dispatched.
 if(dock&&e.clientY>=dock.top-18&&e.clientY<dock.bottom+18&&e.clientX>=dock.left-10&&e.clientX<=dock.right+10)choose(b.dataset.act);
 else render();
}
document.addEventListener('pointerup',release);
document.addEventListener('pointercancel',release);
function restore(){
 stop();panel.close();
 try{
  save=read(localStorage,worlds,relay.key());
  const [mode,id]=location.hash.slice(1).split('-');
  extra=['roam','tree','gift','sky'].includes(mode)&&save.prizes[id]&&worlds.some(x=>x.id===id)&&
    (mode!=='sky'||unlocked(worlds,save))?mode:'';
  w=extra?worlds.find(x=>x.id===id):worlds.find(x=>location.hash==='#'+x.id&&(save.runs[x.id]||isCinema(x)));
  if(extra){r=save.runs[w.id];render();return}
  r=w&&(save.runs[w.id]??=journey());
  if(isCinema(w))resumePath(w,r);
  if(r?.stage==='task'&&!r.q)r.q=create(w,r,bank,prefs());
  render();
 }catch{protect()}
}
addEventListener('popstate',()=>{restore();if(!w)relay.later(80)});
addEventListener('storage',e=>{
 if(e.key===null||e.key===activeKey||identityKey(e.key))relay.refreshIdentity();
 else if(e.key===relay.key())restore();
});
function wake(){relay.refreshIdentity();if(!w||relay.active())relay.later(100)}
addEventListener('pageshow',wake);
addEventListener('online',wake);
addEventListener('pagehide',()=>{if(relay.active())relay.sync()});
setInterval(()=>{if(!document.hidden&&navigator.onLine&&relay.active())relay.sync()},45000);
addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){stop();if(relay.active())relay.sync()}
 else wake();
});
try{relay.start();restore()}catch{protect()}
// This is a separate install. Never start the island worker from here.
async function prepareMaps(){
 await prepareOffline();
 if(w&&extra!=='sky')download(w.id,true);
}
prepareMaps();
addEventListener('online',prepareMaps);
