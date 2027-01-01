import {frontierSeals,frontierWindows} from './frontiers-art.mjs';
import {unlock} from './sound.mjs';
import {cargo} from './engine.mjs';
// Scene props only. The voyage owns the question, grading, narration and save.
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const svg=(body,view='0 0 100 100')=>'<svg aria-hidden="true" viewBox="'+view+'">'+body+'</svg>';
const stroke=(path,color='currentColor',size=7)=>'<path d="'+path+'" fill="none" stroke="'+color+'" stroke-width="'+size+'" stroke-linecap="round" stroke-linejoin="round"/>';
const icon=path=>svg(stroke(path,'currentColor',10));
const button=(act,name,html,cls,attrs='')=>'<button type="button" data-act="'+act+'" class="'+cls+'" aria-label="'+esc(name)+'" '+attrs+'>'+html+'</button>';
const pos=(x,y)=>'style="--x:'+x+'%;--y:'+y+'%"';
const center=r=>[r.left+r.width/2,r.top+r.height/2];
const check=icon('M18 52 41 74 82 28');
const wave=svg([13,34,57,27,44,16].map((h,i)=>stroke('M'+(15+i*14)+' '+(50-h/2)+'v'+h,'currentColor',8)).join(''));
const gradients=svg('<defs>'+Object.entries({
  chrome:['#788fbc','#fcffff','#bce5fb','#6682af','#f1fbff'],
  blue:['#063591','#249adb','#7df8ff','#00a1e6','#183e83'],
  gold:['#b64f16','#ffd65a','#fff1a2','#f09419','#ad3f12'],
  pearl:['#d9ff9a','#c5e649','#fea52c','#b16e1d'],
  copper:['#572329','#ef8533','#ffdda1','#c24c2b','#6a291c'],
  nacre:['#8364bd','#a3e8fb','#fff7d7','#fda9d9','#936fc3'],
  ice:['#6b72fe','#29beff','#bdfdfb','#218ee2','#4223ac']
}).map(([id,colors])=>'<linearGradient id="st-'+id+'">'+colors.map((c,i)=>'<stop offset="'+(i/(colors.length-1))+'" stop-color="'+c+'"/>').join('')+'</linearGradient>').join('')+'</defs>');
const tank=svg('<g stroke="#133d6c" stroke-width="3"><rect x="38" y="6" width="24" height="14" rx="4" fill="url(#st-gold)"/><rect x="25" y="17" width="50" height="77" rx="18" fill="url(#st-chrome)"/><path fill="url(#st-blue)" d="M25 35h50v42H25z"/><rect x="27" y="85" width="46" height="10" rx="4" fill="url(#st-gold)"/></g><path d="M33 42v11" stroke="#fff9" stroke-width="4" stroke-linecap="round"/><circle cx="51" cy="55" r="10" fill="none" stroke="#fcffff" stroke-width="5"/><circle cx="60" cy="69" r="3" fill="white"/>');
const accents={
 开门:'<i class="st-beacon"></i>',
 开花:'<i class="st-sprout">'+svg('<path d="M50 95Q43 71 60 41" fill="none" stroke="#66be3d" stroke-width="7"/><path d="M50 69Q8 80 4 35Q41 29 50 69Z" fill="#94ed42" stroke="#318942" stroke-width="3"/><path d="M50 55Q43 14 93 8Q98 49 50 55Z" fill="#aceae0" stroke="#24854d" stroke-width="3"/>'+stroke('M49 70L20 49M51 51 76 25','#368f41',4))+'</i>',
 星空:'<i class="st-stars">'+svg('<path d="M44 0 54 31 87 42 55 54 44 85 32 54 1 42 32 31Z" fill="url(#st-gold)" stroke="#fffeaf" stroke-width="4"/><circle cx="77" cy="79" r="9" fill="#fff8ab"/>')+'</i>',
 海水:'<i class="st-floatie"></i>',
 小手:'<i class="st-pad">'+svg('<g fill="url(#st-gold)" stroke="#ab5518" stroke-width="3"><ellipse cx="20" cy="40" rx="11" ry="15"/><ellipse cx="40" cy="25" rx="11" ry="16"/><ellipse cx="65" cy="25" rx="11" ry="16"/><ellipse cx="83" cy="43" rx="10" ry="15"/><path d="M19 81Q12 69 33 53Q46 30 65 52Q89 69 82 81Q75 91 61 84Q51 76 38 84Q24 91 19 81"/></g>')+'</i>',
 水桶:'<i class="st-handle"></i>'
};

// Echo the room's seal on the listening receiver without revealing the word.
const receiver={boot:'开门',duck:'水桶',water:'开花',cat:'小手',down:'星空',slide:'海水'};
// The island's "cart" is a shopping trolley. Draw the castle's mine cars here.
const oreCart=svg('<g stroke="#331d36" stroke-width="4" stroke-linejoin="round">'+
 '<path d="M11 29 27 10 45 15 59 7 74 14 88 34Z" fill="url(#st-gold)"/>'+
 '<path d="M10 29H90L78 71H22Z" fill="url(#st-copper)"/>'+
 '<path d="M4 23H96V35H4ZM18 64H82V74H18Z" fill="url(#st-chrome)"/>'+
 '<path d="M25 37 31 64M75 37 69 64" stroke="#764531"/>'+
 [30,70].map(x=>'<circle cx="'+x+'" cy="82" r="13" fill="url(#st-chrome)"/><circle cx="'+x+'" cy="82" r="4" fill="#56332e"/>').join('')+
 '<path d="M50 39 62 50 50 61 38 50Z" fill="#50f5ff" stroke="#592c3b" stroke-width="2"/></g>');
// These crests mark the world, never the correct choice in the listening task.
const crest={...frontierSeals,
 castle:svg('<path fill="url(#st-gold)" stroke="#8f3624" stroke-width="4" d="M7 12H29V29H40V12H60V29H71V12H93V49L81 89H19L7 49Z"/><path d="M31 89V75Q50 40 69 75V89" fill="#743142"/><path fill="#81faff" d="M50 32 64 48 50 63 36 48Z"/>'),
 mars:svg('<circle cx="50" cy="50" r="40" fill="url(#st-copper)" stroke="#ffce8a" stroke-width="4"/><path d="M17 29Q36 3 70 21Q41 20 17 29" fill="#ffedb0"/>'+stroke('M17 58Q-13 80 18 76Q79 61 96 30Q98 24 86 26','#fff3c6',6)),
 ship:svg('<path d="M8 33 45 46V72L15 56Z M92 33 55 46V72L85 56Z" stroke="#33588f" stroke-width="3" fill="url(#st-gold)"/><path d="M50 12 69 49 50 89 31 49Z" fill="url(#st-ice)" stroke="#e2fdff" stroke-width="5"/>'),
 ocean:svg('<path d="M42 84Q-2 60 6 41Q7 29 20 27Q23 11 39 14Q51 -1 62 14Q81 13 81 29Q96 33 94 48Q85 70 58 84" fill="url(#st-nacre)" stroke="#ffd7d2" stroke-width="3"/>'+stroke('M25 32 46 77M50 18V76M78 32 56 77','#b16c9d',4)+'<circle cx="50" cy="76" r="15" fill="#fff5d2" stroke="#feb4c3" stroke-width="3"/>')
};
const seal=world=>crest[world]?'<i class="st-crest">'+crest[world]+'</i>':'';
const bowl=svg('<path d="M19 45Q8 57 5 78C10 95 90 95 95 78Q90 57 81 45Z" fill="url(#st-gold)" stroke="#873812" stroke-width="3"/><ellipse cx="50" cy="45" rx="33" ry="14" fill="#fff7cd" stroke="#873812" stroke-width="3"/><ellipse cx="50" cy="46" rx="26" ry="9" fill="#8f4419"/><path d="M10 73C22 84 78 84 90 73" fill="none" stroke="#fef1bd" stroke-width="4"/><circle cx="50" cy="70" r="6" fill="#b64b1c"/>');
const pear=svg('<path fill="url(#st-pearl)" stroke="#66782b" stroke-width="2.5" d="M49 19Q63 16 68 37C71 48 87 56 87 71C87 103 14 103 14 71C14 53 30 49 33 37Q36 21 49 19Z"/><path d="M51 22Q51 12 46 4" fill="none" stroke="#863916" stroke-width="5" stroke-linecap="round"/><path fill="#3ca64a" d="M51 19Q59 -1 78 8Q67 21 51 19"/><ellipse cx="31" cy="62" rx="6" ry="12" transform="rotate(26 31 62)" fill="#ffffffa8"/>');

function glyphDock(q,world){
 const join=q.action==='join';
 const letters=[...q.fullWord].map((char,i)=>{
  const slot=join?i>=q.progress:char===q.targetChar;
  const focus=slot&&(!join||i===q.progress);
  return '<span class="'+(slot?'st-hole ':'')+(focus?'st-receive':'')+'">'+(slot?'':esc(char))+'</span>';
 }).join('');
 return '<div class="st-dock st-airlock">'+letters+(seal(world)||accents[q.fullWord]||'')+'</div>';
}

// Place the objects on an arc, with extra height between neighbours in portrait.
function objects(q,prefs,art,world){
 const en=q.lang==='en',n=q.choices.length;
 const dock=en?ear(q,world,art):q.lang==='zh'?glyphDock(q,world):instruments(q,world);
 const help=q.hinted?Learning.hintIndex(q):-1;
 const props=q.choices.map((c,i)=>{
  if(c.used)return '';
  let drawing;
  if(en){
   const label=q.hard&&!q.hinted?'':'<b lang="en">'+esc(c.word)+'</b>';
   const meaning=prefs.enShowZh&&!q.hard?'<small>'+esc(bank.en.find(t=>t.name===c.word)?.zh||'')+'</small>':'';
   drawing=art(c.word)+label+meaning;
  }else drawing='<span class="st-key">'+esc(c.char??c.value)+'</span>';
  const x=50+(i-(n-1)/2)*({2:40,3:33,4:24}[n]);
  return button('pick-'+i,en?'图片 '+(i+1):c.char??c.value,'<span class="st-float">'+drawing+'</span>',
   'st-object st-move'+(i===help?' st-help':''),pos(x,({2:[68,68],3:[63,76,63],4:[61,75,75,61]})[n][i])+' data-slot="'+i+'"');
 }).join('');
 return dock+props;
}

function ear(q,world,art){
 const destination={gold:'cart',map:'box',drop:'fern',water:'tank',diamond:'crystal',bridge:'island'}[q.answerWord];
 // Pairing has a destination (e.g. gold goes in the cart). Hide it if one of
 // the distractors has the same image. The waveform still replays the cue.
 const show=q.action==='pair'&&world!=='station'&&!q.hard&&destination&&!q.choices.some(c=>c.word===destination);
 const detail=show?'<span class="st-recipient">'+(destination==='cart'?oreCart:art(destination))+'</span>':seal(world)||(q.hard?'':accents[receiver[q.answerWord]]||'');
 return button('repeat','重听',wave+detail,'st-dock st-ear');
}

function confirm(name){
 return button('submit',name,check+'<b>'+name+'</b>','st-confirm');
}

function receivingArea(layer){
 return layer.querySelector('.st-receive,.st-recipient')||layer.querySelector('.st-dock');
}

function packing(q,art,w){
 const {count,slots,canAdd}=cargo(q);
 const kind=w.objects?.[q.object]||({氧气瓶:'oxygen',小碗:'bowl',水滴:'drop'})[q.object];
 const piece={oxygen:tank,bowl,cart:oreCart}[kind]||art(kind);
 const rack=Array.from({length:slots},(_,i)=>'<span class="st-well '+(i<q.given?'st-fixed':'')+'">'+(i<count?piece:'')+'</span>').join('');
 const counter=q.hinted?'<output aria-label="已经放了">'+count+'</output>':'';
 const hint=q.hinted&&count<q.total?' st-help':'';
 let supply=button('add','放入一个'+q.object,'<span class="st-float">'+piece+'<i>'+icon('M50 20v60M20 50h60')+'</i></span>','st-refill st-move'+hint,canAdd?'':'disabled');
 // In subtraction scenes the physical supply is finite. Only the retained
 // group counts. Legacy saves may exceed the supply and can always undo.
 if(w.id!=='station'&&q.topic==='sub'){
  const left=Math.max(0,q.d.a-count);
  supply='<div class="st-supply" style="--amount:'+q.d.a+'">'+Array.from({length:left},(_,i)=>
   button(i?'keep-'+i:'add','留下'+q.object+' '+(i+1),'<span class="st-float">'+piece+'</span>','st-one st-move'+(!i?hint:''),canAdd?'':'disabled')).join('')+'</div>';
 }
 return '<div class="st-dock st-cargo st-'+kind+'" style="--places:'+slots+'"><div class="st-wells" role="img" aria-label="'+esc(q.object)+'，已放入 '+count+'">'+rack+'</div>'+counter+'</div>'+supply+
   button('remove','拿回一个',icon('M18 49 42 25M18 49 42 71M21 49H59Q84 49 81 78'),'st-take'+(q.hinted&&count>q.total?' st-help':''),q.progress?'':'disabled')+
   confirm('放好了');
}

function fruit(q,art){
 const n=q.d.fruits.length;
 const fruit=q.d.fruits.map((name,i)=>{
  const apple=name==='apple',picked=q.selected.includes(i);
  const slot=q.selected.indexOf(i);
  const x=picked?50+((slot-(q.selected.length-1)/2)*Math.min(16,100/n)):(i+.5)*100/n;
  const y=n===5?[55,69,57,69,55][i]:i%2?69:52;
  const hint=q.hinted&&picked!==apple;
  return button('fruit-'+i,(picked?'拿回':'收起')+(apple?'苹果':'梨'),'<span class="st-float">'+(apple?art('apple'):pear)+'</span>',
   'st-fruit st-move'+(picked?' st-held':'')+(hint?' st-help':''),pos(x,picked?23:y)+' aria-pressed="'+picked+'"');
 }).join('');
 return '<div class="st-dock st-basket"><output aria-label="已收好">'+q.selected.length+'</output></div>'+fruit+confirm('收好了');
}

// Every visible edge has an identical hit path. Use a roof, a window or the
// original boot sole, and preserve the traced sides when reopening the scene.
function outline(q){
 return q.d.n===3?[[50,9],[94,87],[6,87]]:[[12,12],[88,12],[88,88],[12,88]];
}
function shape(q,world){
 const points=outline(q);
 const scenes={...frontierWindows,
  station:'<path fill="#fff3" d="M13 13H86L13 68Z"/>',
  castle:'<path d="M22 87 49 39 76 87" fill="#472351"/><path d="M31 87V76Q50 38 69 76V87" fill="url(#st-gold)"/><path d="M41 87V76Q50 60 59 76V87" fill="#a3322e"/>',
  mars:'<circle cx="64" cy="38" r="13" fill="#fff5bc"/><path d="M12 58 Q48 42 88 70V88H12" fill="#fd8f44"/><path d="M12 76 37 50 63 75 88 55V88H12" fill="#b84f3d"/>',
  ship:'<circle cx="50" cy="50" r="24" stroke="#d4fffb" stroke-width="1.5" fill="none"/><path d="M50 20V80M20 50H80" stroke="#bdfdff"/><path d="M50 50 59 26 74 42Z" fill="#23fff281"/><circle cx="63" cy="39" r="5" fill="#ffcb5f"/>',
  ocean:'<path d="M23 48 39 57Q60 35 75 55Q60 76 39 60L23 67Z" fill="url(#st-gold)"/><circle fill="#214873" cx="63" cy="55" r="2"/><g fill="none" stroke="#7afff3" stroke-width="2"><circle cx="64" cy="35" r="6"/><circle cx="72" cy="23" r="3"/></g>'
 };
 const segments=points.map(([x,y],i)=>{
  const [a,b]=points[(i+1)%points.length];
  const seen=(q.traced||[]).includes(i);
  return '<g data-edge="'+i+'" class="'+(q.hinted||seen?'st-lit':'')+'"'+(seen?' data-seen="1"':'')+'>'+stroke('M'+x+' '+y+'L'+a+' '+b,'currentColor',6)+'<circle cx="'+x+'" cy="'+y+'" r="5" fill="#fff4ab"/>'+
   (q.hinted?'<text x="'+(15+.7*(x+a)/2)+'" y="'+(19+.7*(y+b)/2)+'" text-anchor="middle" fill="white" stroke="#1b3256" stroke-width="3" paint-order="stroke" font-size="13">'+(i+1)+'</text>':'')+'</g>';
 }).join('');
 const glass='<polygon fill="var(--glass,#065582cc)" stroke="#143352" stroke-width="9" stroke-linejoin="round" points="'+points.map(p=>p.join(',')).join(' ')+'"/>';
 return button('trace','沿着'+q.object+'数一数',svg(glass+(scenes[world]||"")+segments),'st-dock st-sole');
}

const fixtures={
 bulb:svg('<rect x="33" y="6" width="34" height="29" rx="8" fill="url(#st-chrome)" stroke="#2a4165" stroke-width="4"/><path fill="currentColor" stroke="#f6fbff" stroke-width="4" d="M32 29H68Q68 35 77 43A35 35 0 1 1 23 43Q32 35 32 29Z"/>'+stroke('M31 61Q32 51 42 47','white',6)),
 star:svg('<path fill="currentColor" stroke="#fff5c3" stroke-linejoin="round" stroke-width="5" d="M50 8 65 35 95 40 74 60 79 92 50 77 22 92 26 60 6 40 37 35Z"/><path fill="#fff6" d="M50 15V53L19 42 40 39Z"/>'),
 gem:svg('<path d="M8 39 26 15H74L92 39 50 89Z" fill="currentColor" stroke="#ffdfaa" stroke-width="4"/><path d="M28 17 37 39H10ZM37 39 50 16 63 39 50 88Z" fill="#fff6"/><path d="M64 40H90L50 88ZM50 16H74L63 39Z" fill="#47057f61"/>'+stroke('M11 39H89M37 39 50 16 63 39','#fff8',2)),
 crystal:svg('<path d="M24 28 53 6 76 26V74L47 94 24 77Z" fill="currentColor" stroke="#fff9e6" stroke-width="4"/><path d="M24 28 44 38 54 6 76 26 56 40 55 80 49 92 44 73 44 38Z" fill="#fff7"/><path fill="#3b216057" d="M56 40 76 26V74L50 91Z"/>'),
 gear:svg('<g stroke="#ffd486" stroke-width="2" fill="currentColor">'+Array.from({length:8},(_,i)=>'<path d="M39 30 42 4H58L61 30" transform="rotate('+(i*45)+' 50 50)"/>').join('')+'<circle cx="50" cy="50" r="34"/><circle cx="50" cy="50" r="16" fill="#213457" stroke-width="5"/></g>'+stroke('M26 43Q29 31 41 27','#fff7',5)),
 pearl:svg('<path d="M10 56Q0 93 50 94Q99 93 90 56Z" fill="url(#st-nacre)" stroke="#673751" stroke-width="3"/><circle cx="50" cy="43" r="34" stroke="#ffebe5" stroke-width="4" fill="currentColor"/><ellipse cx="36" cy="29" rx="12" ry="7" transform="rotate(-32 36 29)" fill="#ffffffe5"/>'+stroke('M57 69Q71 64 75 53','#ffc9de85',5))
};
function instruments(q,world){
 if(q.action==='shape')return shape(q,world);
 const kind={宝石:'gem',晶石:'crystal',齿轮:'gear',珍珠:'pearl'}[q.object]||(world==='mars'?'star':'bulb');
 const bulbs=Array.from({length:q.d.total},(_,i)=>{
  const fixed=i<q.d.a,lit=fixed||(q.bulbs||[]).includes(i);
  return button('light-'+i,q.object+' '+(i+1),fixtures[kind],'st-bulb'+(lit?' st-lit':q.hinted?' st-help':''),(fixed?'disabled ':'')+'aria-pressed="'+lit+'"');
 }).join('');
 return '<div class="st-dock st-wire st-wire-'+kind+'" style="--lights:'+q.d.total+'">'+bulbs+'</div>';
}

function trace(button,event,notice,q,save,chime){
 const rect=button.getBoundingClientRect();
 const x=100*(event.clientX-rect.left)/rect.width,y=100*(event.clientY-rect.top)/rect.height;
 const edges=[...button.querySelectorAll('[data-edge]')],points=outline(q);
 const d=points.map(([a,b],i)=>{
  const [c,z]=points[(i+1)%points.length];
  const dx=c-a,dy=z-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-a-t*dx,y-b-t*dy);
 });
 const lowest=Math.min(...d);
 const centerTap=event.type==='click'&&(event.detail===0||lowest>17);
 const side=centerTap?edges.find(e=>!e.dataset.seen):lowest<=17&&edges[d.indexOf(lowest)];
 if(!side||side.dataset.seen)return;
 side.dataset.seen='1';
 side.classList.add('st-lit');
 q.traced=edges.filter(e=>e.dataset.seen).map(e=>Number(e.dataset.edge));
 if(save()!==false)chime();
 const n=q.traced.length;
 notice(n===points.length?(n===3?'三条边都亮啦！':'四条边都亮啦！'):'第 '+n+' 条边');
}

export function mountTask(root,{q,w={id:'station'},prefs,art,pick,submit,save,chime=()=>{},replay=()=>{},notice=()=>{}}){
 const layer=document.createElement('div');
 layer.className='st-tasks st-'+q.action+' st-'+q.lang;
 layer.dataset.items=q.choices.length;
 layer.dataset.region=w.id;
 if(q.action==='count')layer.dataset.fruits=q.d.fruits.length;
 if(q.action==='code')layer.dataset.lights=q.d.total;
 if(q.action==='pack'&&q.topic==='sub'&&w.id!=='station')layer.classList.add('st-distribute');
 root.replaceChildren(layer);
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let active=null,busy=false,dead=false,pending;
 function draw(){
  const content=q.action==='count'?fruit(q,art):q.action==='pack'?packing(q,art,w):objects(q,prefs,art,w.id);
  layer.innerHTML='<span class="st-palette">'+gradients+'</span>'+content;
 }
 draw();
 function choose(b,from=b.getBoundingClientRect()){
  if(dead||busy||b.disabled||!layer.contains(b))return;
  const [action,index]=b.dataset.act.split('-'),i=Number(index);
  if(action==='submit'){submit();return}
  if(action==='light'){
   const on=b.classList.toggle('st-lit');
   b.setAttribute('aria-pressed',String(on));
   q.bulbs=[...layer.querySelectorAll('.st-bulb.st-lit:not(:disabled)')].map(e=>Number(e.dataset.act.split('-')[1]));
   if(save()!==false)chime(on?'pop':'undo');
   const unit={宝石:'颗宝石',晶石:'颗晶石',珍珠:'颗珍珠',齿轮:'个齿轮'}[q.object];
   notice(unit?'装好了 '+q.bulbs.length+' '+unit:'又点亮了 '+q.bulbs.length+' 盏灯');
   return;
  }
  if(action==='pick'){
   busy=true;
   const dock=receivingArea(layer);
   const [a,z]=center(dock.getBoundingClientRect()),[x,y]=center(b.getBoundingClientRect());
   const end=()=>{
    if(dead||!layer.isConnected)return;
    busy=false;
    motion?.cancel();
    b.style.removeProperty('z-index');
    pick(i);
   };
   let motion;
   if(reduce||typeof b.animate!=='function'){end();return}
   const [u,v]=center(from);
   motion=b.animate([{translate:(u-x)+'px '+(v-y)+'px'},{translate:(a-x)+'px '+(z-y)+'px',scale:'.75'}],{duration:165,fill:'forwards',easing:'ease-in'});
   b.style.zIndex=8;
   pending=setTimeout(end,165);
   return;
  }
  const keyboard=document.activeElement===b;
  if(action==='fruit')q.selected=q.selected.includes(i)?q.selected.filter(n=>n!==i):[...q.selected,i];
  else if(action==='add'||action==='keep'){
   if(!cargo(q).canAdd)return;
   q.progress++;
  }
  else if(action==='remove')q.progress=Math.max(q.progress-1,0);
  else return;
  if(save()===false||dead||!layer.isConnected)return;
  draw();
  chime(action==='remove'||(action==='fruit'&&!q.selected.includes(i))?'undo':'pop');
  const next=layer.querySelector('[data-act="'+b.dataset.act+'"]')||layer.querySelector('[data-act="add"]')||layer.querySelector('[data-act="submit"]');
  if(keyboard&&next)next.focus({preventScroll:true});
  const moving=action==='add'||action==='keep'?layer.querySelector('.st-well:nth-child('+(q.progress+q.given)+')'):next;
  if(!reduce&&moving?.animate){
   if(moving.matches('.st-well'))moving.classList.add('locked-in');
   const [a,z]=center(from),[x,y]=center(moving.getBoundingClientRect());
   moving.animate([{translate:(a-x)+'px '+(z-y)+'px',scale:'1.18'},{translate:'0 0',scale:'1'}],{duration:225,easing:'ease-out'});
  }
 }
 function reset(){
  if(!active)return;
  const {b,id}=active;
  active=null;
  layer.classList.remove('st-dragging');
  b.classList.remove('st-moving');
  b.style.removeProperty('translate');
  if(b.hasPointerCapture(id))b.releasePointerCapture(id);
 }
 function down(e){
  const b=e.target.closest('button');
  if(!b||b.disabled||!e.isPrimary||e.button!==0||active||busy)return;
  if(!b.matches('.st-move,.st-sole'))return;
  e.stopPropagation();
  if(!prefs.muted)unlock();
  delete b.dataset.skip;
  b.setPointerCapture(e.pointerId);
  active={b,id:e.pointerId,x:e.clientX,y:e.clientY};
  if(b.matches('.st-sole'))trace(b,e,notice,q,save,chime);
 }
 function move(e){
  if(e.pointerId!==active?.id)return;
  const {b,x,y}=active;
  if(b.matches('.st-sole')){trace(b,e,notice,q,save,chime);return}
  const dx=e.clientX-x,dy=e.clientY-y;
  if(!active.drag&&Math.hypot(dx,dy)<10)return;
  active.drag=true;
  layer.classList.add('st-dragging');
  b.classList.add('st-moving');
  b.style.translate=dx+'px '+dy+'px';
 }
 function up(e){
  if(e.pointerId!==active?.id)return;
  const {b,drag}=active;
  if(!drag){reset();return}
  const inside=[...layer.querySelectorAll('.st-dock,.st-recipient')].some(node=>{
   const rect=node.getBoundingClientRect();
   return e.clientX>=rect.left-24&&e.clientX<=rect.right+24&&e.clientY>=rect.top-24&&e.clientY<=rect.bottom+24;
  });
  const valid=b.matches('.st-held')?!inside:inside;
  b.dataset.skip=String(performance.now());
  const from=b.getBoundingClientRect();
  reset();
  if(valid)choose(b,from);
  else notice(b.matches('.st-held')?'把它拖出篮子，或点一下。':'拖到发光的地方，也可以直接点一下。');
 }
 function click(e){
  e.stopPropagation();
  if(!prefs.muted)unlock();
  if(e.target.closest('.st-ear')){replay();return}
  const b=e.target.closest('button');
  if(!b||busy)return;
  const last=Number(b.dataset.skip);
  delete b.dataset.skip;
  if(e.detail&&performance.now()-last<600)return;
  if(b.matches('.st-sole')){trace(b,e,notice,q,save,chime);return}
  choose(b);
 }
 const listeners={click,pointerdown:down,pointermove:move,pointerup:up,pointercancel:reset,lostpointercapture:reset};
 for(const [name,fn] of Object.entries(listeners))layer.addEventListener(name,fn);
 return ()=>{
  dead=true;
  clearTimeout(pending);
  reset();
  for(const [name,fn] of Object.entries(listeners))layer.removeEventListener(name,fn);
  layer.remove();
 };
}
