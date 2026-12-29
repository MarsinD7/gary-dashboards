import { $, esc, icon, id, device, dateKey, localDate, shownDuration, safeLink, notify, returnNote } from './helpers.js';
import { demo } from './exercises.js';
import { newReader } from './reader.js';
import { newTools } from './tools.js';

const tabs=['全部','指弹','弹唱','练习中','保留曲','亲子','本机'];
const statuses=['收藏','待练习','练习中','已攻克','能弹唱'];
let tab='全部', search='', limit=10, filters={};
let catalog=[], logs=[], positions={}, progress={}, favorites={}, focusId='';
let selectedDay=dateKey(), month=localDate(selectedDay);
let ready=false, modalCleanup, reader, tools;
const sheet=$('#sheet');
// Consume same-tab handoffs immediately. Interpret them only after owner verification.
let incoming;
try{
  incoming=sessionStorage.getItem('studio.toGuitar');
  sessionStorage.removeItem('studio.toGuitar');
}catch{}
const titleBase=v=>String(v||'').split(/[（([【]/)[0].trim().slice(0,100);
function useHandoff(){
  if(!incoming||!Studio.isOwner()){incoming=null;return;}
  try{
    const {stamp,title,ids}=JSON.parse(incoming);
    if(!(stamp<=Date.now()&&Date.now()-stamp<60000)||typeof title!=='string')return;
    const targets=catalog.filter(s=>!s.local&&Array.isArray(ids)&&ids.includes(s.id));
    const term=titleBase(title);
    if(targets.length===1){focusId=targets[0].id;details(targets[0]);}
    else if(term){search=$('#search').value=term;$('.library').scrollIntoView({block:'start'});}
  }catch{}finally{incoming=null;}
}
function openMusic(s){
  if(!Studio.isOwner()||s.local||!s.title)return;
  try{sessionStorage.setItem('studio.toMusic',JSON.stringify({stamp:Date.now(),title:titleBase(s.title)}));}catch{}
  location.assign(new URL('music/',Studio.site));
}
function focus(s){
  focusId=s.id;
  try{localStorage.setItem(Studio.localKey('guitar.last'),s.id);}catch{}
}
const songById=k=>catalog.find(s=>s.id===k);
const fingerStages=statuses.filter(t=>t!=='能弹唱'),singStages=statuses.filter(t=>t!=='已攻克');
const stages=s=>s.kind==='指弹'?fingerStages:singStages;
const status=s=>stages(s).includes(progress[s.id])?progress[s.id]:s.progress||'收藏';
const family=s=>favorites[s.id]?.family??s.family;
const memory=s=>favorites[s.id]?.memory??(progress[s.id]==='已脱谱'||s.progress==='已脱谱');
const retained=s=>memory(s)||['已攻克','能弹唱'].includes(status(s));
const num=(s)=>Number(s)||0;
const hint=s=>[s.kind,s.bpm?s.bpm+' BPM':'',s.pages?s.pages+' 页':'',s.capo?'夹 '+s.capo+' 品':''].filter(Boolean).join('　·　');
const active=()=>songById(focusId)||songById(logs[0]?.songId)||catalog.find(s=>status(s)==='练习中')||catalog[0];
async function saveGroup(key,data,local){
  try{
    if(local)await device('local','put',{id:key,data});
    else if(!Studio.save(key,data))throw Error('save failed');
    return true;
  }catch{
    notify('未能保存，请检查本机储存空间后重试。');
    return false;
  }
}
function keep(key,data,s){
  const entries=Object.entries(data).filter(([k])=>k.startsWith('local-')===!!s.local);
  return saveGroup(key,Object.fromEntries(entries),s.local);
}
async function saveStage(s,value){
  if(!stages(s).includes(value))return false;
  // Older records sometimes kept this tag in the stage slot.
  if(memory(s)&&favorites[s.id]?.memory==null){
    favorites[s.id]={...favorites[s.id],memory:true};
    if(!await keep('favorites',favorites,s))return false;
  }
  progress[s.id]=value;
  return keep('progress',progress,s);
}
function normalize(s){
  return {...s,
    id:String(s.id),title:s.title||'未命名乐谱',artist:s.artist||s.arranger||'个人乐谱',
    techniques:Array.isArray(s.techniques)?s.techniques:[],pages:num(s.pages),bpm:num(s.bpm),capo:num(s.capo)
  };
}
const localKey=k=>String(k).startsWith('local-');
const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);
function withLocal(remote,current){
  // A snapshot replaces all cloud keys, including deleted ones. Device-only keys stay private.
  return Object.fromEntries([...Object.entries(remote||{}).filter(([k])=>!localKey(k)),
    ...Object.entries(current).filter(([k])=>localKey(k))]);
}
function syncRoom(data){
  const songs=(data.items||[]).filter(s=>!s.local&&!localKey(s.id)).map(normalize);
  const newItems=changed(songs,catalog.filter(s=>!s.local));
  if(newItems){
    // Newly imported scores sit before the catalogue, previously saved PDFs after it.
    const start=catalog.findIndex(s=>!s.local);
    const split=start<0?(ready?catalog.length:0):start;
    catalog=[...catalog.slice(0,split),...songs,...catalog.slice(split).filter(s=>s.local)];
  }
  const nextLogs=[...(data.logs||[]).filter(l=>!localKey(l.songId)),...logs.filter(l=>localKey(l.songId))]
    .sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt));
  const nextProgress=withLocal(data.progress,progress);
  const nextFavorites=withLocal(data.favorites,favorites);
  const nextPositions=withLocal(data.positions,positions);
  const newLogs=changed(logs,nextLogs),newProgress=changed(progress,nextProgress),
    newFavorites=changed(favorites,nextFavorites),newPositions=changed(positions,nextPositions);
  logs=nextLogs;progress=nextProgress;favorites=nextFavorites;positions=nextPositions;
  if(!ready)return;
  // Never replace an open reader, audio tool or draft form.
  if(newItems||newLogs||newProgress||newPositions)feature();
  if(newItems||newProgress||newFavorites)drawList();
  if(newLogs)journal();
  if(sheet.open&&$('#mode')&&(newItems||newProgress||newFavorites)){
    const s=songById($('[data-act="read"]',sheet).dataset.key);
    if(!s)return closeSheet();
    if($('#mode').dataset.kind!==s.kind){
      $('#mode').innerHTML=progressOptions(s);
      $('#mode').dataset.kind=s.kind;
    }
    $('#mode').value=status(s);
    $('#memory').checked=memory(s);
    $('#family').checked=!!family(s);
  }
}
async function openRoom(){
  let store=await Studio.open('guitar',{items:demo,logs:[],positions:{},favorites:{},progress:{}});
  const update=({detail})=>{
    if(detail?.room!=='guitar'||!detail.data)return;
    if(ready)syncRoom(detail.data);
    else store=detail.data;
  };
  window.addEventListener('studio-update',update);
  window.addEventListener('studio-lock',()=>window.removeEventListener('studio-update',update));
  const local=await device('scores').catch(()=>[]);
  const state=Object.fromEntries((await device('local').catch(()=>[])).map(k=>[k.id,k.data]));
  catalog=local.map(({blob,...s})=>normalize(s));
  logs=state.logs||[];progress=state.progress||{};favorites=state.favorites||{};positions=state.positions||{};
  syncRoom(store);
  store=null;
  try{focusId=localStorage.getItem(Studio.localKey('guitar.last'))||'';}catch{}
  useHandoff();
  ready=true;
  render();
}
function clearSheet() {
  returnNote();
  const fn=modalCleanup; modalCleanup=null;
  fn?.();
}
function closeSheet(){
  clearSheet();sheet.close();sheet.replaceChildren();
  if(sheet.parentElement!==document.body)document.body.append(sheet);
}
function show(title,html,onClose=null,cls=''){
  clearSheet();
  modalCleanup=onClose;
  sheet.className=cls;
  sheet.innerHTML='<header class="sheet-head"><h2 id="sheet-title">'+esc(title)+'</h2><button type="button" class="icon" data-act="dismiss" aria-label="关闭">'+icon('close',22)+'</button></header><div class="sheet-body">'+html+'</div>';
  if(!sheet.open)sheet.showModal();
  sheet.scrollTop=0;
}
sheet.addEventListener('cancel',event=>{event.preventDefault();closeSheet();});
sheet.addEventListener('click',event=>{
  if(event.target!==sheet)return;
  const rect=sheet.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeSheet();
});
function feature(){
  const s=active();
  if(!s){
    $('#feature').innerHTML='<div class="feature-copy"><span class="eyebrow">GUITAR ROOM</span><h2>翻开你的第一份谱</h2><button class="brass" data-act="import">导入 PDF</button></div>';return;
  }
  const log=logs.find(l=>l.songId===s.id),pos=positions[s.id]?.page;
  const note=log?.note||s.note||s.techniques.join(' · ')||'先弹一小段，记下下次从哪里继续。';
  $('#feature').innerHTML=`
    <div class="feature-copy">
      <div class="eyebrow"><span></span>${pos||log?'继续上次':'今天弹什么'}<em></em>${esc(s.kind)}</div>
      <h2 title="${esc(s.title)}">${esc(s.title)}</h2>
      <p class="meta">${esc([s.artist,s.bpm?s.bpm+' BPM':'',s.pages?s.pages+' 页':'',s.capo?'变调夹 '+s.capo+' 品':'无需变调夹'].filter(Boolean).join('　/　'))}</p>
      <div class="hint">${log?.note?'上次记录　':''}${esc(note)}</div>
      <div class="actions">
        <button class="brass" type="button" data-act="play" data-key="${esc(s.id)}">${icon('play',20)}${pos?'继续练习':'开始练习'}</button>
        <button class="soft" type="button" data-act="read" data-key="${esc(s.id)}">${icon('book',18)} ${pos?'第 '+num(pos)+' 页':'看谱'}</button>
      </div>
    </div>`;
}
function fits(s){
  if(tab==='指弹'||tab==='弹唱'){if(s.kind!==tab)return false;}
  if(tab==='练习中'&&status(s)!=='练习中'||tab==='保留曲'&&!retained(s)||tab==='亲子'&&!family(s)||tab==='本机'&&!s.local)return false;
  if(filters.mode&&(filters.mode==='已脱谱'?!memory(s):filters.mode!==status(s))||filters.tech&&!s.techniques.includes(filters.tech))return false;
  if(filters.time==='short'&&!(s.pages>0&&s.pages<=3)||filters.time==='long'&&!(s.pages>3))return false;
  if(filters.capo!==undefined&&filters.capo!==''&&num(filters.capo)!==s.capo)return false;
  return [s.title,s.artist,s.arranger,s.tuning,s.key,...s.techniques].join(' ').toLowerCase().includes(search.toLowerCase().trim());
}
function art(n) {
  // Four tiny original prints alternate on the score spines.
  const i=n%4;
  return `<svg class="sleeve art${i}" viewBox="0 0 60 66" aria-hidden="true"><rect width="60" height="66" rx="5" fill="var(--tone)"/>
  <path d="M0 50 23 19l37 30v17H0" fill="var(--tint)" opacity=".35"/><circle cx="${[40,20,30,42][i]}" cy="${[19,25,23,30][i]}" r="${[10,13,16,11][i]}" fill="var(--sun)"/>
  <path d="${['M0 47 17 37 36 46 60 34V66H0Z','M0 47 26 40 48 20 60 39V66H0Z','M0 34Q29 59 60 33V66H0Z','M0 49L33 14 52 52 60 37V66H0Z'][i]}" fill="var(--tint)"/>
  ${[0,1,2,3,4,5].map(j=>'<path d="M0 '+(41+j*4)+' q20 '+(i%2?-11:11)+' 32 2 T60 '+(45+j*3)+'" fill="none" stroke="var(--sun)" stroke-width=".85" opacity=".65"/>').join('')}
  <path d="M5 0v66" stroke="#250f09" opacity=".24"/><path d="M6 0v66" stroke="#fff" opacity=".45"/></svg>`;
}
function drawList(){
  $('#total').textContent=catalog.length+' 份';
  $('#tabs').innerHTML=tabs.filter(t=>t!=='本机'||catalog.some(s=>s.local)).map(t=>`<button type="button" aria-pressed="${tab===t}" data-act="tab" data-tab="${t}">${t==='亲子'?'和毛裤一起':t}</button>`).join('');
  const found=catalog.filter(fits),shown=found.slice(0,limit);
  const filtered=Object.values(filters).some(Boolean);
  $('#filters').classList.toggle('chosen',filtered);
  $('#filter-tags').innerHTML=(filtered||search)?`<button class="caption" type="button" data-act="clear">找到 ${found.length} 份　清除筛选 ${icon('close',14)}</button>`:'';
  $('#list').innerHTML=shown.map(s=>{
    const badge=status(s), index=catalog.indexOf(s);
    return `<article class="song-row">
      <button type="button" class="song" data-act="details" data-key="${esc(s.id)}">${art(index)}
        <span class="info"><strong>${esc(s.title)}</strong><small>${memory(s)&&badge!=='已脱谱'?'已脱谱 · ':''}${esc(s.artist)} · ${esc(s.kind)}<span class="long-meta">${s.pages?' · '+s.pages+' 页':''}</span></small></span>
        <span class="row-tempo">${s.bpm||'–'} <small>BPM</small></span>
        <span class="badge ${badge==='练习中'?'now':retained(s)?'done':''}">${esc(badge)}</span>
      </button>
      <button type="button" class="icon quick" aria-label="练习 ${esc(s.title)}" data-act="play" data-key="${esc(s.id)}">${icon('play',20)}</button>
    </article>`;
  }).join('')||`<div class="empty">${icon('book',26)}<p>${tab==='保留曲'?'标记「已攻克」「能弹唱」或「已脱谱」后，就能在这里回顾。':tab==='亲子'?'打开曲谱详情，挑一首加入「和毛裤一起」。':'这里暂时没有符合条件的乐谱。'}</p><button class="quiet" data-act="clear">查看所有乐谱</button></div>`;
  $('#more').hidden=found.length<=limit;
}
function dayLogs(d){return logs.filter(l=>l.date===d);}
function dayCell(d) {
  const key=dateKey(d),has=dayLogs(key).length>0;
  return '<button type="button" data-act="day" data-day="'+key+'" class="date-cell '+(has?'has ':'')+(key===dateKey()?'today ':'')+(key===selectedDay?'selected':'')+'" aria-label="'+key+(has?' 已练习':'')+'">'+d.getDate()+'</button>';
}
const days='<div class="weekdays"><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span></div>';
function journal(){
  const start=new Date();start.setDate(start.getDate()-(start.getDay()+6)%7);
  const week=Array.from({length:7},(_,i)=>new Date(start.getFullYear(),start.getMonth(),start.getDate()+i));
  const list=week.flatMap(d=>dayLogs(dateKey(d))),seconds=list.reduce((a,l)=>a+num(l.seconds),0);
  $('#practice').innerHTML=`
  <div class="flex"><h2>本周练习</h2><button type="button" class="icon" data-act="calendar" aria-label="练习日历">${icon('calendar',19)}</button></div>
  <div class="totals"><strong>${Math.floor(seconds/60)}</strong> 分钟 <span></span> <strong>${new Set(list.map(l=>l.date)).size}</strong> 天</div>
  ${days}<div class="dates">${week.map(dayCell).join('')}</div>
  <button type="button" class="add-log" data-act="newlog">${icon('plus',17)} 记一次练习</button>`;
}
function logRows(list){
  return list.map(l=>`<article class="entry"><strong>${esc(l.title)}</strong>
    <small>${esc(l.date)} · ${shownDuration(num(l.seconds))}${l.bpm?' · '+num(l.bpm)+' BPM':''}${l.segment?' · '+esc(l.segment):''}</small>
    ${l.note?'<p>'+esc(l.note)+'</p>':''}</article>`).join('')||'<p class="muted">这一天还没有练习记录。</p>';
}
function calendar(){
  const y=month.getFullYear(),m=month.getMonth(),offset=(new Date(y,m,1).getDay()+6)%7;
  show('练习日历',`
  <div class="month"><button type="button" data-act="prev" class="icon" aria-label="上月">${icon('left')}</button><strong>${y} 年 ${m+1} 月</strong><button type="button" data-act="next" class="icon" aria-label="下月">${icon('right')}</button></div>
  ${days}<div class="dates">${'<span></span>'.repeat(offset)+Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>dayCell(new Date(y,m,i+1))).join('')}</div>
  <div class="flex border-top"><h3>${esc(selectedDay)}</h3>${selectedDay<=dateKey()?'<button class="quiet" type="button" data-act="newlog" data-day="'+selectedDay+'">补记</button>':''}</div>
  ${logRows(dayLogs(selectedDay))}`);
}
function render(){feature();drawList();journal();}
function openFilters(){
  const options=(arr,val)=>arr.map(([k,n])=>'<option value="'+esc(k)+'" '+(k===val?'selected':'')+'>'+esc(n)+'</option>').join('');
  show('筛选曲谱',`<form id="g-filter">
    <label>练习阶段<select name="mode"><option value="">全部进度</option>${options([...statuses,'已脱谱'].map(k=>[k,k]),filters.mode)}</select></label>
    <label>想练的技巧<select name="tech"><option value="">全部技巧</option>${options([...new Set(catalog.flatMap(s=>s.techniques))].map(k=>[k,k]),filters.tech)}</select></label>
    <label>今天有多少时间<select name="time"><option value="">不限</option>${options([['short','只有 10 分钟 · 最多 3 页'],['long','慢慢练 · 4 页或更多']],filters.time)}</select></label>
    <label>变调夹<select name="capo"><option value="">不限</option>${options([...new Set(catalog.map(s=>s.capo))].sort((a,b)=>a-b).map(k=>[String(k),k?k+' 品':'不夹']),filters.capo)}</select></label>
    <div class="button-line"><button type="button" class="quiet" data-act="clear">重置</button><button class="solid">应用筛选</button></div>
  </form>`);
  $('#g-filter').onsubmit=e=>{e.preventDefault();filters=Object.fromEntries(new FormData(e.target));limit=10;closeSheet();drawList();};
}
function progressOptions(s){
  return stages(s).map(t=>'<option '+(status(s)===t?'selected':'')+'>'+t+'</option>').join('');
}
function details(s){
  const key=esc(s.id),related=logs.filter(l=>l.songId===s.id);
  const url=safeLink(s.url);
  show(s.title,`
    <div class="detail-meta">${art(catalog.indexOf(s))}<div><strong>${esc(s.artist)}</strong><small>${esc(hint(s))}</small></div></div>
    <p class="muted">${esc([s.tuning,s.key,s.arranger,...s.techniques].filter(Boolean).join(' · '))}</p>
    ${s.note?'<p class="tip">'+esc(s.note)+'</p>':''}
    <div class="button-line"><button class="quiet" type="button" data-act="read" data-key="${key}">${icon('book')} 看谱</button><button class="solid" type="button" data-act="play" data-key="${key}">${icon('play')} 开始练习</button></div>
    <label>当前进度<select id="mode">${progressOptions(s)}</select></label>
    <div class="flex checks"><label><input type="checkbox" id="memory" ${memory(s)?'checked':''}> 已脱谱</label><label><input type="checkbox" id="family" ${family(s)?'checked':''}> 和毛裤一起</label></div>
    <div class="linkline">${url?'<a href="'+url+'" target="_blank" rel="noopener noreferrer">Notion 原页 ↗</a>':''}
    ${Studio.isOwner()&&!s.local?'<button type="button" data-act="music" data-key="'+key+'">在音乐库查找</button>':''}
    <button type="button" data-act="newlog" data-key="${key}">记一次练习</button>
    ${s.local?'<button class="danger" data-act="remove" data-key="'+key+'">移除本机谱</button>':''}</div>
    ${related.length?'<h3 class="border-top">练习记录</h3>'+logRows(related):''}`);
  $('#mode').dataset.kind=s.kind;
  $('#mode').value=status(s);
  $('#mode').onchange=async e=>{
    const current=songById(s.id);
    if(current)await saveStage(current,e.target.value);
    render();
  };
  const toggle=()=>{favorites[s.id]={memory:$('#memory').checked,family:$('#family').checked};keep('favorites',favorites,s);render();};
  $('#memory').onchange=$('#family').onchange=toggle;
}
function logForm(s,day,seconds=0,bpm=0,onSave){
  if(!s){notify('先导入一份乐谱');return;}
  s=songById(s.id)||s;
  show('记一次练习',`<form id="g-log">
    <label>练习曲目<select name="song" ${onSave?'disabled':''}>${catalog.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===s.id?'selected':'')+'>'+esc(x.title)+' · '+esc(x.kind)+'</option>').join('')}</select></label>
    <div class="pair"><label>日期<input type="date" name="date" value="${esc(day||dateKey())}" max="${dateKey()}" required></label>
      <label>当前速度 BPM<input type="number" inputmode="numeric" name="bpm" min="20" max="300" value="${bpm||s.bpm||''}"></label></div>
    <div class="pair"><label>练习时长（分）<input type="number" inputmode="numeric" name="minutes" min="0" max="1440" value="${onSave?Math.floor(seconds/60):10}" required></label>
      <label>秒<input type="number" inputmode="numeric" name="seconds" min="0" max="59" value="${seconds%60}" required></label></div>
    <label>小节或段落<input name="segment" maxlength="70" placeholder="例如第 1 至 8 小节"></label>
    <label>难点与下次起点<textarea name="note" maxlength="1200" placeholder="下次想从哪里继续？"></textarea></label>
    <label>练习阶段<select name="mode">${progressOptions(s)}</select></label>
    <button class="solid full">保存这次练习</button>
  </form>`);
  const form=$('#g-log');
  let originalMode,modeEdited;
  function selectStage(){
    originalMode=status(s);modeEdited=false;
    form.elements.mode.value=!memory(s)&&['待练习','收藏'].includes(originalMode)?'练习中':originalMode;
  }
  selectStage();
  form.elements.mode.onchange=()=>{modeEdited=true;};
  form.elements.song.onchange=e=>{
    const next=songById(e.target.value);
    if(!next){e.target.value=s.id;notify('这份谱已从曲库移除');return;}
    s=next;form.elements.bpm.value=s.bpm||'';
    form.elements.mode.innerHTML=progressOptions(s);
    selectStage();
  };
  form.onsubmit=async e=>{
    e.preventDefault();const data=Object.fromEntries(new FormData(form));
    const t=num(data.minutes)*60+num(data.seconds);
    if(!t){notify('请填写练习时长');return;}
    const log={id:id(),songId:s.id,title:s.title,date:data.date,seconds:t,bpm:num(data.bpm),
      segment:data.segment.trim(),note:data.note.trim(),createdAt:new Date().toISOString()};
    const saveButton=$('button.solid',form);
    if(saveButton.disabled)return;
    saveButton.disabled=true;
    const saved=await saveGroup('logs',[log,...logs.filter(l=>!!l.songId?.startsWith('local-')===!!s.local)],s.local);
    if(!saved){saveButton.disabled=false;return;}
    logs.unshift(log);
    // Saving a note must not write a stale default over a newer or legacy stage.
    const current=songById(s.id);
    let progressSaved=true;
    if(current&&stages(current).includes(data.mode)&&data.mode!==status(current)&&
       (modeEdited||originalMode===status(current)&&!memory(current))){
      progressSaved=await saveStage(current,data.mode);
    }
    focus(s);
    if(form.isConnected){closeSheet();onSave?.();}
    render();notify(progressSaved?'已记下这次练习':'练习已保存，未能保存练习阶段');
  };
}
function importPDF(){
  show('导入本机乐谱',`<form id="g-import">
    <p class="tip">PDF 和这份谱的练习记录只留在当前浏览器。清理网站数据后无法恢复，请保留原文件。</p>
    <label>选择 PDF<input type="file" accept=".pdf,application/pdf" name="source" required></label>
    <label>曲名<input name="title" maxlength="80" required></label>
    <div class="pair"><label>谱种<select name="kind"><option>指弹</option><option>弹唱</option></select></label><label>艺人 / 编配<input name="artist" maxlength="60" placeholder="选填"></label></div>
    <div class="pair"><label>速度 BPM<input type="number" name="bpm" inputmode="numeric" min="20" max="300" placeholder="选填"></label><label>变调夹（品）<input type="number" name="capo" inputmode="numeric" min="0" max="15" value="0"></label></div>
    <label>技巧<input name="tech" maxlength="100" placeholder="多项用空格分开"></label>
    <button class="solid full">保存到本机谱架</button>
    <p id="err" class="danger" role="alert"></p>
  </form>`);
  const form=$('#g-import');
  form.elements.source.onchange=e=>{if(e.target.files[0])form.elements.title.value=e.target.files[0].name.replace(/\.pdf$/i,'').slice(0,80);};
  form.onsubmit=async e=>{
    e.preventDefault();
    const button=$('button',form),err=$('#err',form);
    button.disabled=true;button.textContent='正在检查 PDF…';err.textContent='';
    const data=Object.fromEntries(new FormData(form));
    try {
      if(!data.title.trim())throw Error('请填写曲名');
      if(data.source.size>100*1024*1024)throw Error('单个 PDF 最大为 100 MB');
      const pages=await reader.pageCount(data.source).catch(()=>0);
      if(!pages)throw Error('未能打开 PDF，请检查文件格式，或换用未加密的 PDF。');
      if(!form.isConnected)return;
      const song={id:'local-'+id(),title:data.title.trim(),artist:data.artist.trim()||'本机乐谱',kind:data.kind,
        bpm:num(data.bpm),capo:num(data.capo),pages,local:true,techniques:data.tech.split(/[\s,，、]+/).filter(Boolean),progress:'待练习'};
      await device('scores','put',{...song,blob:data.source});
      catalog.unshift(song);focus(song);closeSheet();reset();render();notify('已导入 '+song.title);
    } catch(error){err.textContent=error.name==='QuotaExceededError'?'本机空间不足':error.message;button.disabled=false;button.textContent='保存到本机谱架';}
  };
}
function reset(){tab='全部';filters={};search=$('#search').value='';limit=10;drawList();}
function removeSong(s){
  if(!s.local)return;
  show('移除本机乐谱','<p>从本机谱架移除《'+esc(s.title)+'》？已有练习历史和录音会保留。</p><div class="button-line"><button type="button" class="quiet" data-act="dismiss">取消</button><button id="confirm-remove" class="solid">移除</button></div>');
  $('#confirm-remove').onclick=async()=>{
    await device('scores','delete',s.id);
    catalog=catalog.filter(t=>t.id!==s.id);
    Object.entries({favorites,positions,progress}).forEach(([key,obj])=>{delete obj[s.id];keep(key,obj,s);});
    closeSheet();reset();render();
  };
}
function bind(){
  document.querySelectorAll('#room i[data-i]').forEach(n=>n.outerHTML=icon(n.dataset.i));
  $('#search').oninput=e=>{search=e.target.value;limit=10;drawList();};
  document.addEventListener('click',e=>{
    const btn=e.target.closest('#room [data-act], #sheet [data-act], #reader [data-act]');
    if(!btn||!ready)return;
    const {act,key,day}=btn.dataset,s=key?songById(key):active();
    if(key&&!s){closeSheet();notify('这份谱已从曲库移除');return;}
    switch(act){
      case 'dismiss':closeSheet();break;
      case 'tab':tab=btn.dataset.tab;limit=10;drawList();break;
      case 'clear':closeSheet();reset();break;
      case 'more':limit+=12;drawList();break;
      case 'filters':openFilters();break;
      case 'calendar':selectedDay=dateKey();month=localDate(selectedDay);calendar();break;
      case 'day':selectedDay=day;month=localDate(day);calendar();break;
      case 'prev':case 'next':month=new Date(month.getFullYear(),month.getMonth()+(act==='next'?1:-1),1);selectedDay=dateKey(month);calendar();break;
      case 'details':if(s)details(s);break;
      case 'music':openMusic(s);break;
      case 'newlog':logForm(s,day);break;
      case 'tools':tools.open(btn.dataset.tool,s);break;
      case 'import':importPDF();break;
      case 'remove':removeSong(s);break;
      case 'play':case 'read':
        if(s){closeSheet();focus(s);feature();tools.setSong(s);reader.open(s,act==='play',positions[s.id]);}break;
    }
  });
}
tools=newTools({show,closeSheet});
reader=newReader({show,closeSheet,tools,logForm,onPosition(s,pos){positions[s.id]=pos;keep('positions',positions,s);feature();}});
window.addEventListener('studio-lock',()=>{tools.stop();reader.dispose();});
bind();
openRoom().catch(err=>{
  $('#feature').innerHTML='<div class="feature-copy"><h2>乐谱暂未加载</h2><button type="button" class="brass" id="reload-room">重新加载</button></div>';
  $('#reload-room').onclick=()=>location.reload();
  console.error(err);
});
