(async function () {

const $ = id => document.getElementById(id);
const key = 'arsenal-updates-v1';
const seed = window.ARSENAL_SEED || await fetch('seed.json').then(response => {
  if (!response.ok) throw new Error('无法读取赛程数据');
  return response.json();
});
const safe = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));
const sourceLink = (source, label = '来源') => '<a target="_blank" rel="noopener noreferrer" href="' + safe(source) + '">' + label + "</a>";
const matchMap = new Map(seed.matches.map(row => [row.id, row]));
const playerMap = new Map(seed.players.map(row => [row.id, row]));
const dateOK = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
const ukClock = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const wallTime = row => Date.parse(row.date+'T'+row.time+':00Z');
function london(row) {
  const wall = wallTime(row);
  if (!Number.isFinite(wall)) return NaN;
  // London is either UTC or UTC+1. Reject nonexistent times in the spring gap.
  return [wall,wall-3600000].find(t => ukClock.format(t) === row.time) ?? NaN;
}
const localMatch = row => /^local-[a-f0-9-]{36}$/.test(row.id) &&
  ['name','stadium'].every(field => typeof row[field]==='string' && row[field].trim() &&
    row[field].length<=80 && !/[\r\n]/.test(row[field])) &&
  ['主','客'].includes(row.venue) && ['英超','欧冠','杯赛'].includes(row.comp) &&
  /^\d{1,2}$/.test(row.week);
const valid = row => {
  if (!row || !dateOK(row.updated)) return false;
  try { if (new URL(row.source).protocol !== 'https:') return false; } catch { return false; }
  if (row.kind === 'match') return (String(row.id).startsWith('local-') ? localMatch(row) : matchMap.has(row.id)) &&
    dateOK(row.date) && row.date >= '2026-07-01' && Number.isFinite(london(row)) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time) &&
    typeof row.score === 'string' && /^(?:\d{1,2}-\d{1,2})?$/.test(row.score);
  return row.kind === 'player' && playerMap.has(row.id) &&
    ['injury','status','eta','note'].every(field => typeof row[field] === 'string' && row[field].trim() && row[field].length <= 400);
};
function normalize(row) {
  const {kind,id,updated,source} = row;
  if (kind === 'match') {
    const {date,time,score} = row;
    const sequence = Number.isSafeInteger(row.sequence) && row.sequence >= 0 ? row.sequence : 0;
    const {name,stadium,week,venue,comp} = row;
    return {kind,id,updated,source,date,time,score,sequence,...(localMatch(row) ? {name,stadium,week,venue,comp} : {})};
  }
  const {injury,status,eta,note} = row;
  return {kind,id,updated,source,injury,status,eta,note};
}
let changes = [];
try { changes = JSON.parse(localStorage.getItem(key) || '[]').filter(valid).map(normalize); }
catch { $('notice').textContent = '读取本地更新失败。'; }
const published = (seed.updates || []).filter(valid).map(normalize);
const base = [...seed.matches.map(row => ({...row, kind:'match'})), ...seed.players.map(row => ({...row, kind:'player'}))];
const current = (id, kind) => {
  const rows = [...base, ...published, ...changes].filter(row => row.id === id && row.kind === kind).reverse();
  return {...(kind === 'match' ? matchMap : playerMap).get(id), ...rows.sort((a,b) => b.updated.localeCompare(a.updated) || (b.sequence||0)-(a.sequence||0))[0]};
};

const icons={globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',settings:'<path d="M10 3h4l.7 2.5 2.3 1.4 2.5-.6 2 3.4L19.6 12l1.9 2.3-2 3.4-2.5-.6-2.3 1.4L14 21h-4l-.7-2.5L7 17.1l-2.5.6-2-3.4L4.4 12 2.5 9.7l2-3.4 2.5.6 2.3-1.4z"/><circle cx="12" cy="12" r="3"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 15h3"/>',pin:'<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',more:'<path d="m9 6 6 6-6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="m6 6 12 12m0-12L6 18"/>',down:'<path d="m5 9 7 7 7-7"/>'};
const ico=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(x=>x.outerHTML=ico(x.dataset.icon));
let uk=false,expanded=false,tab='upcoming',next,shown=[],all=[],previous='',timerHandle;
try{uk=localStorage.getItem('guns-zone')==='uk'}catch{}
const two=n=>String(n).padStart(2,'0');
function when(r){
 const d=new Date(uk ? wallTime(r) : london(r)+8*3600000);
 return {md:two(d.getUTCMonth()+1)+'/'+two(d.getUTCDate()),cn:(d.getUTCMonth()+1)+' 月 '+d.getUTCDate()+' 日',dow:'周'+'日一二三四五六'[d.getUTCDay()],hm:two(d.getUTCHours())+':'+two(d.getUTCMinutes()),month:d.toISOString().slice(0,7)}
}
function result(r){if(!r.score)return '';const [a,b]=r.score.split('-').map(Number);return a>b?'win':a===b?'draw':'loss'}
const label={win:'胜',draw:'平',loss:'负'},mark={win:'W',draw:'D',loss:'L'};
const allLog=()=>[...base,...published,...changes].reverse().sort((a,b)=>b.updated.localeCompare(a.updated));
const matchRows=()=>[...matchMap.keys()].map(id=>current(id,'match')).sort((a,b)=>london(a)-london(b));
const badge=(k,name)=>k.startsWith("local-") ? '<span aria-hidden="true">⚽</span>' : `<img src="img/${k}.png" alt="${safe(name)}" width="48" height="48">`;
const cnZone=()=>uk?'英国时间':'北京时间';
const team=r=>[{id:'ars',name:'阿森纳'},{id:r.id,name:r.name}][r.venue==='主'?0:1];
function teams(r,mini=false){
 const a=team(r),b=a.id==='ars'?{id:r.id,name:r.name}:{id:'ars',name:'阿森纳'};
 const club=t=>`<div class="${mini?'':'club'}">${badge(t.id,'')}<span>${safe(t.name)}</span></div>`;
 let score=r.score?(r.venue==='客'?r.score.split('-').reverse().join(' : '):r.score.replace('-',' : ')):'VS';
 return `<div class="${mini?'miniTeams':'matchup'}">${club(a)}<strong class="${mini?'':'versus'}">${score}</strong>${club(b)}</div>`
}
function fixtureState(r) {
  if (r.score) return 'result';
  const since = Date.now() - london(r);
  return since < 0 ? 'future' : since < 135*60000 ? 'live' : 'pending';
}
function season(r) {
  const start = Number(r.date.slice(0,4)) - Number(r.date.slice(5,7) < '07');
  return start + '/' + String(start+1).slice(-2);
}
function countdown(){
 if(!next){$('timer').innerHTML='<small>已收录至 '+all.at(-1).date+' · 可在添加更新中补录比赛</small>';return}
 let s=Math.ceil((london(next)-Date.now())/1000);
 if(s<=0){render();return}
 const values=[Math.floor(s/86400),Math.floor(s%86400/3600),Math.floor(s%3600/60),s%60];
 $('timer').innerHTML='<small>距开球还有</small><div class="tick">'+values.map((n,i)=>`<span><b>${two(n)}</b>${['天','时','分','秒'][i]}</span>`).join('<i>:</i>')+'</div>'
}
function billboard(){
 const r=next||all.at(-1),d=when(r);
 $('bill').innerHTML=`<div class="league"><b>${next?'下一场':'最近一场'}</b><span>${r.comp} · 第 ${r.week} 轮</span><i></i><em>${season(r)}</em></div>
 ${teams(r)}<div class="heroMeta"><span>${ico('calendar')} ${d.cn} ${d.dow} <b>${d.hm}</b></span><span>${ico('pin')}${safe(r.stadium)}</span></div>
 <div class="actions"><button class="primary" data-detail="${r.id}">比赛详情</button>${next?`<button class="glass" data-save="${r.id}">${ico('calendar')}加入日历</button>`:''}</div>`;
 countdown()
}
function formCard(){
 const recent=all.filter(m=>m.score).slice(-5);
 const count=k=>recent.filter(m=>result(m)===k).length;
 $('formCard').innerHTML=`<div class="formTop"><h2>近期战绩</h2><span>各项赛事 · 近 ${recent.length} 场</span></div><div class="formIn"><div class="formTotals">
 ${['win','draw','loss'].map(k=>`<span><strong>${count(k)}</strong> ${label[k]}</span>`).join('')}<span><strong>${recent.reduce((t,r)=>t+Number(r.score.split('-')[0]),0)}</strong> 进球</span><span><strong>${recent.reduce((t,r)=>t+Number(r.score.split('-')[1]),0)}</strong> 失球</span></div>
 <div class="badges">${recent.map(r=>`<button class="${result(r)}" data-detail="${r.id}" title="${safe(r.name)} · ${r.score}" aria-label="${safe(r.name)} ${r.score} ${label[result(r)]}">${mark[result(r)]}</button>`).join('')}</div></div>`
}
function matchList(){
 const month=$('month').value,comp=$('comp').value;
 shown=all.filter(r=>(!month||month===when(r).month)&&(!comp||comp===r.comp));
 let list=shown.filter(r=>tab==='all'||(tab==='upcoming'?['future','live'].includes(fixtureState(r)):tab==='results'?fixtureState(r)==='result':fixtureState(r)==='pending'));
 if(tab==='results')list.reverse();
 $('tabs').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tab===tab)));
 $('matches').innerHTML=list.length?list.map(r=>{
 const t=when(r),cls=result(r);
 return `<button class="matchBtn ${next?.id===r.id?'now':''}" data-detail="${r.id}" aria-label="${t.cn} ${safe(r.name)} ${r.score||t.hm} 比赛详情">
 <span class="date"><b>${t.md}</b><small>${t.dow}</small></span>
 <span class="matchName">${badge(r.id,'')}<span>${safe(r.name)}<small class="${r.venue==='主'?'home':''}">${r.venue}</small></span></span>
 <span class="kick">${r.comp}</span>
 ${r.score?`<strong class="score">${r.score.replace('-',':')}<span class="${cls}">${label[cls]}</span></strong>`:fixtureState(r)==='live'?'<span class="score pending">已开球</span>':fixtureState(r)==='pending'?'<span class="score pending">待核实</span>':`<strong class="score">${t.hm}</strong>`}${ico('more')}</button>`
 }).join(''):`<p class="empty">${comp==='杯赛'?'本期没有杯赛安排。':'没有符合条件的场次。'} <button class="minor" id="clearList">查看全部</button></p>`;
 $('cups').innerHTML=(comp==='杯赛'||(!comp&&tab==='all'))?seed.cups.map(c=>`<div class="cup"><b>${safe(c.name)}</b><p>${safe(c.note)}</p><small>11 月 7 日存档 · ${sourceLink(c.source)}</small></div>`).join(''):'';
 $('fixtureNote').textContent=cnZone()+' · '+(tab==='upcoming'?'共 '+list.length+' 场':'比分为枪手在前');
 $('calendar').disabled=!list.some(r=>fixtureState(r)==='future');
 $('calendar').onclick=()=>downloadICS(list.filter(r=>fixtureState(r)==='future'));
}
const tone=r=>/养伤|恢复中|检查|伤缺|缺阵|受伤/.test(r.status)?'out':/待定|存疑|跟踪|训练|合练/.test(r.status)?'check':'ok';
const tag=r=>`<span class="status ${tone(r)}">${safe(r.status)}</span>`;
function showSquad(){
 const id=$('player').value;
 const players=[...playerMap.keys()].map(p=>current(p,'player')).filter(p=>!id||p.id===id).sort((a,b)=>['out','check','ok'].indexOf(tone(a))-['out','check','ok'].indexOf(tone(b))||b.updated.localeCompare(a.updated));
 $('players').innerHTML=players.slice(0,expanded?99:4).map(r=>`<button class="player" data-player="${r.id}"><img src="img/${r.id}.${['konsa','tzolis'].includes(r.id)?'jpg':'png'}" alt=""><span><b>${safe(r.name)}</b><span class="sub">${safe(r.injury)}</span></span>${tag(r)}${ico('more')}</button>`).join('');
 $('reveal').style.display=players.length>4?'flex':'none';
 $('reveal').innerHTML=(expanded?'收起球员':'查看全部 '+players.length+' 名球员')+ico('down')
}
function entry(r){
 return `<div class="entry"><small>${r.updated}</small><b>${safe((r.kind==='match'?matchMap:playerMap).get(r.id).name)}</b><p>${r.kind==='match'?safe(r.date+' '+r.time+' 英国时间 · '+(r.score?'枪手在前 '+r.score:'赛程核对')):safe(r.status+' · '+r.note)}</p>${sourceLink(r.source,'核对来源')}</div>`
}
function logs(){
 const log=allLog(),sel=$('player').value,ids=new Set(shown.map(r=>r.id));
 const groups=[['赛程与赛果',log.filter(r=>r.kind==='match'&&ids.has(r.id))],['球员动态',log.filter(r=>r.kind==='player'&&(!sel||r.id===sel))]];
 const open=[...$('log').querySelectorAll('details')].map(x=>x.open);
 $('log').innerHTML=groups.map(([l,rs],i)=>`<details ${open[i]?'open':''}><summary>${l}<span>${rs.length} 条</span></summary>${rs.map(entry).join('')||'<p class="empty">当前筛选暂无记录</p>'}</details>`).join('');
 $('stamp').textContent='最近更新 · '+log[0].updated;
}
function render(){
 for (const row of changes) if (localMatch(row)) matchMap.set(row.id,row);
 all=matchRows();
 const month = $('month').value;
 $('month').innerHTML = option('', '全部月份') + [...new Set(all.map(r=>when(r).month))].map(m=>option(m,m)).join('');
 $('month').value = [...$('month').options].some(o=>o.value===month) ? month : '';
 for (const match of all) {
   if (localMatch(match) && ![...$('target').options].some(o=>o.value==='match:'+match.id)) {
     $('target').add(new Option(match.comp+' · '+match.name, 'match:'+match.id));
   }
 }
 $('season').textContent = season(all.at(-1));
 next=all.find(r=>fixtureState(r)==='future');
 $('zone').querySelector('span').textContent=cnZone();
 billboard();matchList();formCard();showSquad();logs()
}
function popup(title,html){
 $('infoTitle').textContent=title;$('infoBody').innerHTML=html;$('info').showModal();$('info').scrollTop=0;
}
const line=(label,value)=>`<div class="line"><span>${label}</span><b>${safe(value)}</b></div>`;
function detail(id){
 window.GaryNav?.remember(id);
 const r=current(id,'match'),d=when(r);
 const impact=r.score?({win:'+3 分',draw:'+1 分',loss:'0 分'})[result(r)]:fixtureState(r)==='future'?'未开赛':'赛果待核实';
 popup(r.comp+' · 第 '+r.week+' 轮',teams(r,true)+line('比赛场地',r.stadium+' · '+r.venue+'场')+line(cnZone(),d.cn+' '+d.dow+' '+d.hm)+line(uk?'北京时间':'英国时间',new Date(uk ? london(r)+28800000 : wallTime(r)).toISOString().slice(0,16).replace('T',' '))+line('比赛状态',fixtureState(r)==='live'?'已开球 · 预计比赛中':r.score && r.comp!=='英超'?'已结束':impact)+line('日历版本',r.sequence||0)+line('核对日期',r.updated)+
 `<div class="actions">${fixtureState(r)==='future'?`<button class="primary" data-save="${r.id}">${ico('calendar')}加入日历</button>`:''}<button class="plain" data-edit="match:${id}">更新比赛</button>${sourceLink(r.source,'查看来源')}</div>`)
}
function playerInfo(id){
 const r=current(id,'player');popup(r.name,`<p>${safe(r.en)}　${tag(r)}</p>`+line('伤情',r.injury)+line('复出进展',r.eta)+`<p>${safe(r.note)}</p><div class="actions"><button class="primary" data-edit="player:${id}">更新状态</button>${sourceLink(r.source,'核对来源')}</div><h3>历次记录</h3>`+allLog().filter(x=>x.kind==='player'&&x.id===id).map(entry).join(''))
}
function toast(t){clearTimeout(timerHandle);$('toast').hidden=false;$('toast').textContent=t;timerHandle=setTimeout(()=>$('toast').hidden=true,3400)}
function downloadICS(rows){
 const utc=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 let lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Gunners Watch//Fixtures//ZH','CALSCALE:GREGORIAN'];
 const escapeICS = text => text.replace(/([\\,;])/g, '\\$1');
 rows.forEach(r=>lines.push('BEGIN:VEVENT','UID:arsenal-2627-'+r.id+'@gunners-watch','DTSTAMP:'+utc(Date.now()),'SEQUENCE:'+(r.sequence||0),'LAST-MODIFIED:'+r.updated.replaceAll('-','')+'T000000Z','DTSTART:'+utc(london(r)),'DTEND:'+utc(london(r)+7200000),'SUMMARY:'+r.comp+' · '+escapeICS(r.venue==='主'?'阿森纳 vs '+r.name:r.name+' vs 阿森纳'),'LOCATION:'+escapeICS(r.stadium),'END:VEVENT'));
 lines.push('END:VCALENDAR','');
 const uri=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/calendar;charset=utf-8'}));
 const a=document.createElement('a');a.href=uri;a.download='Arsenal-'+rows[0].date.slice(0,4)+'-'+(rows.length>1?'fixtures':rows[0].date)+'.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),5000);
}
$('zone').onclick=()=>{uk=!uk;try{localStorage.setItem('guns-zone',uk?'uk':'cn')}catch{}render()};
$('reveal').onclick=()=>{expanded=!expanded;showSquad()};
$('tabs').onclick=e=>{let t=e.target.closest('[data-tab]');if(t){tab=t.dataset.tab;matchList()}};
for (const id of ['month','comp','player'])$(id).onchange=()=>{if(['month','comp'].includes(id)&&$(id).value)tab='all';if(id==='player')expanded=false;render()};
$('tools').onclick=$('manage').onclick=()=>{$('maintenance').showModal()};
$('upload').onclick=()=>$('import').click();
$('addFromTools').onclick=()=>{$('maintenance').close();$('add').click()};
$('sources').onclick=()=>popup('数据与图片来源',`<p>本期收录 2026 年 11 月 7 日至 12 月 31 日的阿森纳男足比赛。赛程和伤停为人工核对的快照，倒计时按设备时钟计算。点击比赛或球员即可查看逐条来源。</p><p>赛程列表和更新记录均以阿森纳比分在前，比赛详情以主队在前。导出的日历为静态快照，赛程变化后请重新导出。</p><h3>比赛数据</h3><p>${sourceLink('https://www.premierleague.com/en/clubs/3/arsenal/overview','英超')}　${sourceLink('https://www.uefa.com/uefachampionsleague/','欧足联')}　${sourceLink('https://www.arsenal.com/fixtures','阿森纳官网')}</p><h3>影像与标识</h3><p class="small">看台照片 · ${sourceLink('https://www.arsenalinsider.com/news/mikel-arteta-may-have-made-another-statement-change-to-the-emirates-stadium-that-is-massive-for-arsenal/','Arsenal Insider / Getty Images')}<br>队徽与球员图片 · Premier League、ESPN、FootyTips、Bóng Đá 24h、Evening Standard。标识归各自俱乐部所有。</p>`);
document.addEventListener('click',e=>{
 const t=e.target.closest('button');if(!t)return;
 const d=t.dataset;if(t.classList.contains('close'))return t.closest('dialog').close();
 if(d.detail)detail(d.detail);if(d.player)playerInfo(d.player);if(d.save)downloadICS([current(d.save,'match')]);
 if(d.edit){$('info').close();$('add').click();$('target').value=d.edit;fields()}
 if(t.id==='clearList'){$('month').value='';$('comp').value='';tab='all';render()}
});
const nav=[...document.querySelectorAll('nav a')];
function focusNav(href){nav.forEach(l=>l.classList.toggle('current',l.hash===href))}
nav.forEach(l=>l.onclick=()=>focusNav(l.hash));
window.onhashchange=()=>focusNav(location.hash||'#top');
if(location.hash)focusNav(location.hash);
window.addEventListener('scroll',()=>{if(scrollY<60)focusNav('#top')},{passive:true});
setInterval(countdown,1000);
setInterval(render,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});

const option = (value,label) => '<option value="' + safe(value) + '">' + safe(label) + '</option>';
$('player').insertAdjacentHTML('beforeend', [...playerMap].map(([id,row]) => option(id,row.name)).join(''));
const form = $('update');
const dialog = $('editor');
$('target').innerHTML = '<option value="match:new">＋ 新增比赛</option><optgroup label="比赛">'+[...matchMap].map(([id,row])=>option('match:'+id,row.comp+' · '+row.name)).join('')+'</optgroup><optgroup label="球员">'+[...playerMap].map(([id,row])=>option('player:'+id,row.name)).join('')+'</optgroup>';
function fields() {
  const [kind,id] = $('target').value.split(':');
  const row = id==='new'? {} : current(id,kind);
  const specs = kind==='match' ? [['date','比赛日期','date'],['time','开球时间（英国）','time'],['score','比分（阿森纳在前，例 2-1）','text']] : [['injury','伤情','text'],['status','当前状态','text'],['eta','预计或实际复出','text'],['note','最新进展','text']];
  if (id==='new' || id.startsWith('local-')) specs.unshift(
    ['name','对手','text'],['comp','赛事（英超、欧冠或杯赛）','text'],
    ['week','轮次','number'],['venue','场别（主或客）','text'],['stadium','球场','text']);
  $('fields').innerHTML = specs.map(([name,label,type])=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+safe(row[name])+'" maxlength="400" '+(name==='score'?'':'required')+'></label>').join('');
}
$('target').onchange=fields;
$('add').onclick=()=>{
  form.reset();
  if(next) $('target').value='match:'+next.id;
  fields();
  form.elements.updated.value = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  dialog.showModal();
};
$('cancel').onclick=()=>dialog.close();
function persist(rows) {
  localStorage.setItem(key, JSON.stringify(rows));
  changes = rows;
  render();
}
form.onsubmit=event=>{
  event.preventDefault();
  const {target,...row} = Object.fromEntries(new FormData(form));
  [row.kind,row.id]=target.split(':');
  if (row.id==='new') row.id='local-'+crypto.randomUUID();
  if (row.kind==='match') {
    row.sequence = Math.max(0, ...allLog().filter(r=>r.id===row.id).map(r=>r.sequence||0))+1;
    if (matchMap.has(row.id) && row.updated < current(row.id,'match').updated &&
      !confirm('核对日期早于当前记录，仅加入历史，继续吗？')) return;
  }
  if (!valid(row)) { alert('请核对场别、赛事、英国开球时间、比分及 HTTPS 来源。'); return; }
  try { persist([...changes,normalize(row)]); dialog.close(); toast('更新已保存到本机'); $('notice').textContent='更新已保存。'; }
  catch { alert('保存失败，请检查浏览器存储权限。'); }
};
$('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(changes,null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url;
  a.download='arsenal-updates.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import').onchange=async event=>{
  const file=event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw new Error();
    const rows=JSON.parse(await file.text());
    if (!Array.isArray(rows) || !rows.every(valid)) throw new Error();
    const fingerprints=new Set(changes.map(row=>JSON.stringify(row)));
    const merged=[...changes];
    for (const row of rows.map(normalize)) {
      const mark=JSON.stringify(row);
      if (!fingerprints.has(mark)) { fingerprints.add(mark); merged.push(row); }
    }
    persist(merged);
    $('notice').textContent='导入完成，历史已合并。';
  } catch { $('notice').textContent='导入失败，请使用本站导出的有效 JSON 文件。'; }
  event.target.value='';
};
window.GaryNav?.connect(id => { if (matchMap.has(id)) detail(id); });
render();



})().catch(error => { document.getElementById('matches').textContent = error.message; });
