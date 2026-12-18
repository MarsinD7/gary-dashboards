import {roles,kinds,types,rarities,main,sources,patches,evaluations} from './strategy.js';

const root=document.querySelector('#app');
const dialog=document.querySelector('#dialog');
const storageKey='spire-fieldbook-v1';
const defaults=()=>({decks:{},runs:[],edits:{},logs:[]});
let state=defaults(), cards=[], byId={}, notionCards={}, notionSyncedAt='', toastTimer;
let role='defect', page=1, section='', currentCard='', upgraded=false, editingCard=false, runEdit='', lastHand=[], focusCard='';
const freshFilters=()=>({query:'',path:'',type:'',rarity:'',cost:'',kind:'',order:'priority'});
let filters=freshFilters();
const maxPage=12;
const routeOptions=['普通战斗','精英','商店','火堆','事件','宝箱','先古之民','首领','其他'];
const e=(value='')=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const opt=(value,label,selected)=>`<option value="${e(value)}"${String(value)===String(selected)?' selected':''}>${e(label)}</option>`;
const options=(values,selected)=>values.map(([value,label])=>opt(value,label,selected)).join('');
const datestamp=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
const toList=(o)=>Object.entries(o);
const validString=(v,max=1600)=>typeof v==='string'&&v.length<=max;
const own=(o,k)=>Object.hasOwn(o,k);
const recordId=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");

function notify(message){
 const el=dialog.open?dialog.querySelector('#dialog-status'):document.querySelector('#toast');
 clearTimeout(toastTimer);
 if(!el)return;
 el.textContent=message;
 toastTimer=setTimeout(()=>{el.textContent='';},3600);
}
function persist(){
 try {localStorage.setItem(storageKey,JSON.stringify(state));return true;}
 catch {notify('当前浏览器无法保存。可以从版本与维护页导出本次记录。');return false;}
}
function starter(r){
 const base=r==='defect'?['strike-defect','defend-defect','zap','dualcast']:['strike-necrobinder','defend-necrobinder','bodyguard','unleash'];
 return Object.fromEntries(base.map((id,i)=>[id,[i<2?4:1,0]]));
}
function deck(){return state.decks[role]??=starter(role);}
function cv(card){
 const history=state.edits[card.id]??[];
 return {...card,...evaluations[card.id],...notionCards[card.id],...history.at(-1),history};
}
const sectionHead=(number,en,title,description,side='')=>`<div class="section-top"><div><div class="kicker">${number} / ${en}</div><h2>${title}</h2><p>${description}</p></div>${side}</div>`;
const rolePicker=()=>`<div class="role-switch" aria-label="角色">${toList(roles).map(([id,r])=>`<button class="role-btn tone-${id} ${role===id?'selected':''}" data-role="${id}" aria-pressed="${role===id}"><span class="role-icon" aria-hidden="true">${r.symbol}</span><span><strong>${r.name}</strong><small>${r.en}</small></span><span class="role-count">${cards.filter(c=>c.role===id).length} 张</span></button>`).join('')}</div>`;
const field=(name,title,list,selected)=>`<label>${title}<select name="${name}">${options(list,selected)}</select></label>`;
function diagrams(card){
 const path=card.paths[0]??0;
 const symbols={
  defect:[
   '<circle r="24"/><circle r="37" stroke-dasharray="2 5"/><ellipse rx="62" ry="18" transform="rotate(-21)"/><circle cx="49" cy="-18" r="5" fill="currentColor"/><circle cx="-49" cy="18" r="5" fill="currentColor"/>',
   '<path d="M-45-23h24v46h-24zm33 0h24v46h-24zm33 0h24v46H21zM-39-12h12m-12 8h12m21 6H6m-9 9H6"/><path d="m34-15-7 16h8l-4 13 12-20h-9z" fill="currentColor"/>',
   '<path d="M-28 16a32 32 0 0 1 45-45l10 8m2-16v18H11m17 3a32 32 0 0 1-45 45l-10-8m-2 16V19h18"/><path d="m0-14 14 14L0 14-14 0z"/>'
  ],necrobinder:[
   '<path d="M-37 10V-9l17-19h40L37-9v19L20 25v9h-40v-9zM-20 34h40M-7 23v11m14-11v11m-17-20 10-8 10 8"/><circle cx="-15" cy="-4" r="6" fill="currentColor"/><circle cx="15" cy="-4" r="6" fill="currentColor"/>',
   '<path d="M-23-29h46M-23 29h46M-18-28c0 15 4 20 18 28-14 8-18 13-18 28m36-56c0 15-4 20-18 28 14 8 18 13 18 28M-14 23h28L0 9Z"/><circle r="39" stroke-dasharray="2 5"/>',
   '<path d="M0-39c4 18 23 21 23 40 0 14-11 24-23 24S-23 15-23 1C-23-16-6-21 0-39zM-6 36H6M-30 32l-8 6m68-6 8 6"/><path d="M0-11c1 7 9 10 9 17a9 9 0 1 1-18 0c0-7 8-10 9-17z" fill="currentColor"/>',
   '<path d="m0-39 32 39L0 39-32 0zm0 14L19 0 0 25-19 0zM-53 0h12m82 0h12M0-49v7m0 84v7"/><circle r="9" fill="currentColor"/>'
  ]
 };
 return `<svg viewBox="0 0 300 115" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="color:var(--tone)"><g fill="none" stroke="currentColor" opacity=".16"><path d="M0 15h300M0 40h300M0 65h300M0 90h300M25 0v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115m25-115v115"/><circle cx="150" cy="57" r="52"/></g><g transform="translate(150 56)" fill="none" stroke="currentColor" stroke-width="1.55">${symbols[card.role][path]}</g></svg>`;
}
function art(card,up=false){
 return `<div class="artwork">${diagrams(card)}${card.art?`<img src="${e(card.art)}" alt="${e(card.name)}卡牌插画" loading="lazy">`:''}<span class="art-label">${e(roles[card.role].paths[card.paths[0]]??'机制图示')}</span><span class="energy" title="费用">${e(up?card.costUp:card.cost)}</span><span class="rank rank-${e(card.rank)}" title="抓取优先级">${e(card.rank)}</span></div>`;
}
function badges(card){
 return `<div class="chips"><span class="chip">${types[card.type]}</span><span class="chip">${rarities[card.rarity]}</span><span class="chip kind">${kinds[card.kind]}</span></div>`;
}
function tile(card){
 return `<article class="tile tone-${card.role}"><button class="tile-open" data-card="${card.id}" aria-label="查看${e(card.name)}">${art(card)}<div class="tile-content"><h3>${e(card.name)}</h3><span class="en">${e(card.en)}</span>${badges(card)}<p class="effect">${e(card.effect)}</p></div></button><div class="tile-bottom"><span>${e(card.version)}</span><button class="button small" data-add="${card.id}" aria-label="将${e(card.name)}加入牌组">＋ 加入牌组</button></div></article>`;
}
function renderCatalog(){
 root.innerHTML=sectionHead('01','CARD ARCHIVE','抓牌图鉴','先补当前战斗的缺口，再为后续流派选牌。','<span class="badge">单人卡池 · 172 张</span>')+rolePicker()+`
 <div class="catalog tone-${role}">
 <form id="filters" class="panel filters"><div class="filter-head"><strong>筛选卡牌</strong><button type="button" class="plain" data-action="reset">重置</button></div>
 <label class="search">关键词<input type="search" name="query" value="${e(filters.query)}" placeholder="卡名、效果、流派…"></label>
 ${field('path','流派',[['','全部流派'],...roles[role].paths.map((v,i)=>[i,v])],filters.path)}
 ${field('type','卡牌类型',[['','全部类型'],...toList(types)],filters.type)}
 ${field('rarity','稀有度',[['','全部稀有度'],...toList(rarities)],filters.rarity)}
 ${field('cost','费用',[['','全部费用'],[0,'0 费'],[1,'1 费'],[2,'2 费'],[3,'3 费'],['4+','4 费以上'],['X','X 费']],filters.cost)}
 ${field('kind','抓牌分类',[['','全部分类'],...kinds.map((v,i)=>[i,v])],filters.kind)}
 <div class="legend"><b>S</b> 优先考虑　<b>A</b> 稳定或高收益<br><b>B</b> 看缺口　<b>C</b> 依赖具体条件<br>稀缺卡指值得单独看条件的稀有或特殊来源卡。基础牌只用于模拟。</div></form>
 <div><p class="path-note">${roles[role].intro}</p><div class="overview"><p id="results-count" role="status"></p><select aria-label="结果排序" id="order">${options([['priority','按抓取优先级'],['cost','按费用'],['name','按中文名']],filters.order)}</select></div><div id="catalog-results"></div></div></div>`;
 renderResults();
}
const rankOrder=['S','A','B','C','—'];
function renderResults(){
 const q=filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const results=cards.filter(c=>c.role===role).map(cv).filter(c=>{
  const corpus=[c.name,c.en,c.effect,c.upgraded,c.when,c.skip,c.version,types[c.type],kinds[c.kind],...c.paths.map(i=>roles[role].paths[i])].join(' ').toLowerCase();
  return q.every(word=>corpus.includes(word))&&(!filters.path||c.paths.includes(+filters.path))&&(!filters.type||c.type===filters.type)&&(!filters.rarity||c.rarity===filters.rarity)&&(!filters.cost||(filters.cost==='4+'?Number(c.cost)>=4:String(c.cost)===filters.cost))&&(!filters.kind||c.kind===+filters.kind);
 }).sort((a,b)=>{
  const diff=filters.order==='priority'?rankOrder.indexOf(a.rank)-rankOrder.indexOf(b.rank):filters.order==='cost'?(a.cost==='X'?99:a.cost)-(b.cost==='X'?99:b.cost):0;
  return diff||a.name.localeCompare(b.name,'zh-CN');
 });
 const pages=Math.max(1,Math.ceil(results.length/maxPage));
 page=Math.min(page,pages);
 document.querySelector('#results-count').innerHTML=`显示 <strong>${results.length}</strong> 张 · ${roles[role].name}`;
 document.querySelector('#catalog-results').innerHTML=results.length?`<div class="grid">${results.slice((page-1)*maxPage,page*maxPage).map(tile).join('')}</div><div class="pagination"><button class="button small" data-action="prev" ${page<=1?'disabled':''}>上一页</button><span>${page} / ${pages}</span><button class="button small" data-action="next" ${page>=pages?'disabled':''}>下一页</button></div>`:'<p class="panel empty">没有符合条件的卡牌。试着减少筛选条件。</p>';
}
function openCard(id,reset=true){
 if(!byId[id])return;
 if(reset){upgraded=false;editingCard=false;}
 currentCard=id;
 const c=cv(byId[id]);
 const relation=(id)=>byId[id]?`<button type="button" class="plain" data-card="${e(id)}">${e(byId[id].name)}</button>`:'—';
 dialog.innerHTML=`<div class="modal-head spread"><div><div class="kicker">${e(c.en)} · ${e(c.version)}</div><h2>${e(c.name)}${upgraded?'+':''}</h2></div><button class="button small" data-action="close-dialog" aria-label="关闭卡牌详情">✕ 关闭</button></div>
 <div class="modal-inner stack tone-${c.role}">${art(c,upgraded)}
 <div class="spread">${badges(c)}<div class="actions"><button class="button small" data-action="upgrade" aria-pressed="${upgraded}">${upgraded?'查看未升级':'查看升级版'}</button><button class="button small" data-add="${id}" data-up="${Number(upgraded)}">＋ 加入牌组</button></div></div>
 <p class="effect">${e(upgraded?c.upgraded:c.effect)}</p>
 <div class="chips">${c.paths.map(i=>`<span class="chip kind">${roles[c.role].paths[i]}</span>`).join('')}</div>
 <div class="detail-grid"><div><small>适用场景</small>${e(c.when)}</div><div><small>不推荐抓取</small>${e(c.skip)}</div><div><small>常见搭配</small>${relation(c.pair)}</div><div><small>替代方案</small>${relation(c.alt)}</div></div>
 <div class="spread"><span class="note tiny">分级依据为 A10 单人实战判断</span><button class="button small" data-action="edit-card">${editingCard?'收起编辑':'编辑评价与版本'}</button></div>
 ${editingCard?cardForm(c):''}
 ${c.history.length?`<details><summary>查看 ${c.history.length} 条本地修订</summary><ol class="history">${c.history.slice().reverse().map(h=>`<li>${e(h.date)} · ${e(h.version)} · ${e(h.rank)} · ${e(h.when)}${h.change?`<br>${e(h.change)}`:''}</li>`).join('')}</ol></details>`:''}<p id="dialog-status" role="status" class="note"></p></div>`;
 if(!dialog.open)dialog.showModal();
}
function cardForm(c){
 const choices=[['','无'],...cards.filter(a=>a.role===c.role&&a.id!==c.id).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')).map(a=>[a.id,a.name])];
 return `<form id="card-edit" class="panel controls"><label>版本<input name="version" required maxlength="40" value="${e(c.version)}"></label>
 ${field('rank','优先级',rankOrder.map(r=>[r,r]),c.rank)}
 ${field('kind','抓牌分类',kinds.map((r,i)=>[i,r]),c.kind)}
 <label>费用<input name="cost" pattern="[0-9]{1,2}|X" maxlength="2" required value="${e(c.cost)}"></label>
 <label>升级费用<input name="costUp" pattern="[0-9]{1,2}|X" maxlength="2" required value="${e(c.costUp)}"></label>
 <label class="full">卡牌效果<textarea name="effect" maxlength="1600" required>${e(c.effect)}</textarea></label>
 <label class="full">升级效果<textarea name="upgraded" maxlength="1600" required>${e(c.upgraded)}</textarea></label>
 <label class="full">适用场景<textarea name="when" maxlength="1600" required>${e(c.when)}</textarea></label>
 <label class="full">不推荐抓取<textarea name="skip" maxlength="1600" required>${e(c.skip)}</textarea></label>
 ${field('pair','常见搭配',choices,c.pair)}${field('alt','替代方案',choices,c.alt)}
 <label class="full">本次修订说明<textarea name="change" maxlength="1600" placeholder="例如：测试分支移除消耗，调整长战评价"></textarea></label>
 <div class="actions full"><button class="button primary" type="submit">保存并保留修订</button></div></form>`;
}
function addToDeck(id,up){
 const c=byId[id]; if(!c)return;
 const d=state.decks[c.role]??=starter(c.role);
 const item=d[id]??=[0,0];
 if(item[0]+item[1]>=30){notify('同名卡最多模拟 30 张。');return;}
 item[up]++;
 lastHand=[];
 const saved=persist();
 if(section==='deck')renderDeck();
 if(saved)notify(`已加入${roles[c.role].name}牌组：${c.name}${up?'+':''}`);
}
function deckItems(){
 return toList(deck()).flatMap(([id,[base,up]])=>[...Array.from({length:base},()=>({id,up:false})),...Array.from({length:up},()=>({id,up:true}))]);
}
function chance(n,k,draws){
 if(!n||!k)return 0;
 let miss=1;
 for(let i=0;i<Math.min(draws,n);i++)miss*=Math.max(0,(n-k-i)/(n-i));
 return Math.round((1-miss)*1000)/10;
}
function openingPool(items){
 const innate=items.filter(item=>/^(?:\s*)固有[。！]/.test(cv(byId[item.id])[item.up?'upgraded':'effect']));
 return {innate,remaining:items.filter(item=>!innate.includes(item))};
}
function drawHand(items){
 const {innate,remaining}=openingPool(items);
 for(let i=remaining.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[remaining[i],remaining[j]]=[remaining[j],remaining[i]];}
 return [...innate,...remaining.slice(0,Math.max(0,5-innate.length))];
}
function renderDeck(){
 const items=deckItems();
 const {innate,remaining}=openingPool(items);
 const attack=items.filter(x=>byId[x.id].type==='attack').length;
 const cost=item=>cv(byId[item.id])[item.up?'costUp':'cost'];
 const fixed=items.map(cost).filter(x=>x!=='X');
 const mean=fixed.length?(fixed.reduce((a,b)=>a+Number(b),0)/fixed.length).toFixed(2):'—';
 const high=items.filter(x=>Number(cost(x))>=2).length;
 const focusProbability=focusCard?(innate.some(x=>x.id===focusCard)?100:chance(remaining.length,remaining.filter(x=>x.id===focusCard).length,Math.max(0,5-innate.length))):0;
 const picks=cards.filter(c=>c.role===role).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')).map(c=>[c.id,`${c.name} · ${cv(c).cost}费 · ${types[c.type]}`]);
 const comments=[];
 if(items.length<10)comments.push('牌组少于 10 张。确认这是计划中的删牌结果。');
 if(items.length&&attack<Math.ceil(items.length*.2))comments.push('攻击牌占比较低。核对首幕即时伤害，或确认已具备可靠的球伤／灾厄引擎。');
 if(items.length&&high/items.length>=.35)comments.push('至少 35% 的牌需要 2 费以上。试抽时检查能量与关键牌能否同轮到手。');
 if(items.length&&comments.length===0)comments.push('检查试抽结果，分别找出首轮防守、短战斩杀与长战成长手段。');
 root.innerHTML=sectionHead('02','DECK LAB','构筑试验','从初始牌组开始，加牌、移除与升级后观察费用曲线和起手。')+rolePicker()+`
 <div class="columns tone-${role}"><div class="panel stack"><div class="spread"><h3>当前牌组</h3><button class="button small" data-action="starter">恢复初始牌组</button></div>
 <form id="deck-add" class="actions"><select name="card" aria-label="选择要加入的卡牌" required>${options([['','选择一张卡牌'],...picks],'')}</select><button class="button primary small">加入未升级牌</button></form>
 <div class="deckcards">${toList(deck()).filter(([,q])=>q[0]+q[1]).map(([id,[base,up]])=>{const c=cv(byId[id]);return `<div class="row"><div><button class="plain" data-card="${id}">${e(c.name)}</button><br><small>${e(c.cost)} 费 · ${base} 张基础 / ${up} 张升级</small></div><div class="actions"><button class="button small" data-add="${id}" aria-label="增加${e(c.name)}">＋</button><button class="button small" data-deck-change="upgrade" data-id="${id}" ${base?'':'disabled'} aria-label="升级${e(c.name)}">升级</button><button class="button small" data-deck-change="remove" data-id="${id}" aria-label="移除${e(c.name)}">移除</button></div></div>`;}).join('')||'<p class="note">牌组为空。</p>'}</div></div>
 <div class="stack"><div class="panel stack"><h3>牌组体检</h3><div class="stat-grid"><div class="stat"><b>${items.length}</b>牌组张数</div><div class="stat"><b>${mean}</b>平均费用（除 X）</div><div class="stat"><b>${high}</b>2 费以上</div></div>
 <div class="hands">${['0','1','2','3','4+','X'].map(key=>`<span class="chip">${key}费 × ${items.filter(it=>key==='4+'?Number(cost(it))>=4:String(cost(it))===key).length}</span>`).join('')}${toList(types).map(([key,label])=>`<span class="chip">${label} × ${items.filter(it=>byId[it.id].type===key).length}</span>`).join('')}</div>${comments.map(c=>`<p class="note">${e(c)}</p>`).join('')}</div>
 <div class="panel stack"><div class="spread"><h3>模拟起手</h3><button class="button primary small" data-action="draw" ${items.length?'':'disabled'}>试抽一次</button></div>
 <div class="hands">${lastHand.map(it=>`<button class="chip" data-card="${it.id}">${e(byId[it.id].name)}${it.up?'+':''} · ${e(cost(it))}费</button>`).join('')||'<span class="note">点击试抽，查看五张起手牌。</span>'}</div>
 ${field('focus','计算某张牌进起手的概率',[['','选择一张目标牌'],...picks.filter(([id])=>items.some(it=>it.id===id))],focusCard)}
 ${focusCard?`<p>首手至少一张 <b>${e(byId[focusCard].name)} · ${focusProbability}%</b></p>`:''}
 <p class="note tiny">按不放回抽样估算，固有牌优先。固定五张起手（固有超过五张时全部进入），不计遗物、先古之民或额外抽牌。各角色牌组独立保存。</p></div></div></div>`;
}
function renderRuns(){
 const r=state.runs.find(entry=>entry.id===runEdit);
 const runList=state.runs.filter(entry=>entry.role===role).slice().reverse();
 const suggestions=role==='defect'?[
  ['第一幕 · 路线','先用普通战斗补前置伤害，预留一条可跳精英的分岔。高费能力还未能安全启动时，商店补药水或廉价格挡。'],
  ['第二幕 · 遗物','优先看开局资源能否安全部署。若冰霜成形，提高集中或稳定首轮的遗物更贴合；若已走状态转化，先看副作用能否被利用。'],
  ['第三幕 · 复盘','按连续两场首领战检查首轮格挡、能量和长战伤害。记录失败发生在启动、输出上限还是错误球序。']
 ]:[
  ['第一幕 · 路线','护卫配出击做前置击杀。精英前至少检查当前血量、群体处理与奥斯提倒地后的复召。'],
  ['第二幕 · 遗物','看遗物能否让关键牌提前一轮启动。灵魂多时检查费用，灾厄多时检查群体和兑现时点，别只算纸面层数。'],
  ['第三幕 · 复盘','记录奥斯提能否跨过首轮、灾厄是否来得及处决、过牌回合是否有能量把手牌兑现。']
 ];
 root.innerHTML=sectionHead('03','RUN JOURNAL','路线与遗物','按种子记录路口选择、备选遗物和实际结果。')+rolePicker()+`
 <div class="columns"><div class="stack"><form id="run-form" class="panel controls"><h3 class="full">${r?'编辑选择记录':'记一次选择'}</h3>
 <label>种子 / 局名<input name="seed" required maxlength="80" placeholder="例如：第 1 次机堡 A10" value="${e(r?.seed??'')}"></label>
 <label>游戏版本<input name="version" required maxlength="40" value="${e(r?.version??main)}"></label>
 ${field('act','幕',[['1','第一幕'],['2','第二幕'],['3','第三幕']],r?.act??'1')}
 ${field('node','节点类型',routeOptions.map(n=>[n,n]),r?.node??routeOptions[0])}
 <label>楼层<input type="number" min="0" max="99" name="floor" placeholder="可选" value="${e(r?.floor??'')}"></label>
 ${field('result','进度',[['进行中','进行中'],['已通关','已通关'],['失败','失败']],r?.result??'进行中')}
 <label>遗物 / 选择<input name="relic" maxlength="140" placeholder="实际拿了什么" value="${e(r?.relic??'')}"></label>
 <label>备选项<input name="alternative" maxlength="140" placeholder="例如：另一路有火堆" value="${e(r?.alternative??'')}"></label>
 <label class="full">理由与结果<textarea name="note" required maxlength="1600" placeholder="当时的血量、牌组缺口、为什么这样选，结果如何？">${e(r?.note??'')}</textarea></label>
 <div class="actions full"><button class="button primary">保存选择</button>${r?'<button class="button" type="button" data-action="cancel-run">取消编辑</button>':''}</div></form>
 <div class="panel stack"><h3>A10 路线检查</h3>${suggestions.map(([title,note])=>`<div><b>${title}</b><p class="note">${note}</p></div>`).join('')}</div></div>
 <div class="stack"><div class="spread"><h3>已记录的选择</h3><span class="badge">${runList.length} 条</span></div>${runList.map(x=>`<article class="panel route-record stack"><div class="spread"><b>${e(x.seed)}</b><span class="badge">${e(x.result)}</span></div><small class="note">${e(x.date)} · ${e(x.version)} · 第 ${e(x.act)} 幕${x.floor?' / '+e(x.floor)+' 层':''} · ${e(x.node)}</small>${x.relic?`<p>选择 <b>${e(x.relic)}</b></p>`:''}${x.alternative?`<p class="note">备选 ${e(x.alternative)}</p>`:''}<p>${e(x.note)}</p><div class="actions"><button class="button small" data-run="edit" data-id="${e(x.id)}">编辑</button><button class="button small" data-run="delete" data-id="${e(x.id)}">删除</button></div></article>`).join('')||'<p class="panel empty">还没有记录。可先记下第一幕的路线分岔。</p>'}</div></div>`;
}
function renderUpdates(){
 const edited=Object.keys(state.edits).filter(id=>state.edits[id].length);
 root.innerHTML=sectionHead('04','PATCH LOG','版本与维护','主线数值、测试分支改动和你的本地修订分开记录。')+`
 <div class="columns"><div class="stack"><div class="panel stack"><div class="spread"><h3>游戏版本时间线</h3><span class="badge">核对于 2026.11.08</span></div>
 ${patches.map(([date,title,note])=>`<article class="panel patch"><time>${date}</time><h3>${title}</h3><p class="note">${note}</p></article>`).join('')}
 <p class="links"><a href="${sources.steam}" target="_blank" rel="noopener">Mega Crit 官方公告</a> · <a href="${sources.wiki}" target="_blank" rel="noopener">简中卡牌与插画资料</a> · <a href="${sources.data}" target="_blank" rel="noopener">主线数据版本参考</a> · <a href="https://spire-codex.com/developers" target="_blank" rel="noopener">Spire Codex</a></p></div>
 <div class="panel stack"><h3>已修订的卡牌</h3>${edited.map(id=>{const c=cv(byId[id]);return `<div class="row"><button class="plain" data-card="${id}">${e(c.name)}</button><small>${e(c.version)} · ${c.history.length} 次修订</small></div>`;}).join('')||'<p class="note">在任意卡牌详情点击「编辑评价与版本」开始。</p>'}</div></div>
 <div class="stack"><div class="panel stack"><h3>个人备份</h3><p class="note">自定义评价、版本记录、牌组和路线保存在当前浏览器。导出 JSON 可备份，也可在另一台设备导入；导入会替换当前个人记录。</p><div class="actions"><button class="button small" data-action="export">导出 JSON</button><button class="button small" data-action="import">导入 JSON</button><input type="file" id="backup-file" accept=".json,application/json" hidden></div></div>
 <form id="log-form" class="panel controls"><h3 class="full">补记版本变动</h3><label>版本 / 分支<input name="version" maxlength="80" required placeholder="例如 v0.111.0 主线"></label><label>日期<input name="date" type="date" required value="${datestamp()}"></label><label class="full">变动摘要<textarea name="note" required maxlength="1600" placeholder="改了什么？影响哪张牌或哪条路线？"></textarea></label><label class="full">来源链接（可选）<input name="source" type="url" maxlength="300" placeholder="https://…"></label><div class="full"><button class="button primary small">新增日志</button></div></form>
 ${state.logs.slice().reverse().map(x=>`<article class="panel patch"><time>${e(x.date)}</time><h3>${e(x.version)}</h3><p class="note">${e(x.note)}</p><div class="spread">${x.source?`<a class="text-link" href="${e(x.source)}" target="_blank" rel="noopener">来源</a>`:''}<button class="button small" data-log-delete="${e(x.id)}">删除</button></div></article>`).join('')}</div></div>`;
}
function render(){
 document.querySelectorAll('.mast nav a').forEach(a=>{a.classList.toggle('active',a.hash==='#'+section);if(a.hash==='#'+section)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});
 ({cards:renderCatalog,deck:renderDeck,runs:renderRuns,updates:renderUpdates})[section]();
}
function route(){
 const next=location.hash.slice(1);
 section=['cards','deck','runs','updates'].includes(next)?next:'cards';
 render();
 if(next)root.scrollIntoView({block:'start'});
}
function validate(input){
 const isObject=o=>o&&typeof o==='object'&&!Array.isArray(o);
 if(!isObject(input)||!isObject(input.decks)||!isObject(input.edits)||!Array.isArray(input.runs)||!Array.isArray(input.logs))throw Error('备份格式不正确');
 if(input.runs.length>3000||input.logs.length>3000)throw Error('记录数量超过上限');
 const tidy=defaults();
 const cost=v=>/^(\d{1,2}|X)$/.test(v);
 for(const [key,d] of toList(input.decks)){
  if(!own(roles,key)||!isObject(d))throw Error('角色或牌组格式不正确');
  tidy.decks[key]={};
  for(const [id,q] of toList(d)){
   if(!own(byId,id)||byId[id].role!==key||!Array.isArray(q)||q.length!==2||q.some(n=>!Number.isInteger(n)||n<0)||q[0]+q[1]>30)throw Error('牌组含无效卡牌或数量');
   tidy.decks[key][id]=q;
  }
 }
 for(const [id,list] of toList(input.edits)){
  if(!own(byId,id)||!Array.isArray(list)||list.length>200)throw Error('卡牌修订格式不正确');
  tidy.edits[id]=list.map(h=>{
   const keys=['date','version','rank','when','skip','effect','upgraded','pair','alt','change'];
   if(!isObject(h)||!keys.every(k=>validString(h[k]))||!rankOrder.includes(h.rank)||!Number.isInteger(h.kind)||!kinds[h.kind]||!cost(h.cost)||!cost(h.costUp)||[h.pair,h.alt].some(v=>v&&(!own(byId,v)||byId[v].role!==byId[id].role)))throw Error('备份含无效卡牌修订');
   return Object.fromEntries([...keys,'cost','costUp','kind'].map(k=>[k,h[k]]));
  });
 }
 const subset=(item,keys)=>Object.fromEntries(keys.map(k=>[k,item[k]]));
 const runKeys=['id','role','seed','version','act','node','floor','result','relic','alternative','note','date'];
 for(const r of input.runs){
  if(!isObject(r)||!runKeys.every(k=>validString(r[k]))||!own(roles,r.role)||!['1','2','3'].includes(r.act)||!routeOptions.includes(r.node)||tidy.runs.some(item=>item.id===r.id))throw Error('备份含无效路线记录');
  tidy.runs.push(subset(r,runKeys));
 }
 const logKeys=['id','date','version','note','source'];
 for(const l of input.logs){
  if(!isObject(l)||!logKeys.every(k=>validString(l[k]))||(l.source&&!/^https?:\/\//i.test(l.source))||tidy.logs.some(item=>item.id===l.id))throw Error('备份含无效版本日志');
  tidy.logs.push(subset(l,logKeys));
 }
 return tidy;
}
document.addEventListener('error',event=>{if(event.target.matches?.('.artwork img'))event.target.remove();},true);
document.addEventListener('input',event=>{
 if(event.target.matches('#filters input[name="query"]')){filters.query=event.target.value;page=1;renderResults();}
});
document.addEventListener('change',async event=>{
 const t=event.target;
 if(t.matches('#filters select')){filters[t.name]=t.value;page=1;renderResults();}
 if(t.matches('#order')){filters.order=t.value;page=1;renderResults();}
 if(t.matches('select[name="focus"]')){focusCard=t.value;renderDeck();}
 if(t.id==='backup-file'&&t.files[0]){
  try {
   if(t.files[0].size>3000000)throw Error('备份超过 3 MB');
   const next=validate(JSON.parse(await t.files[0].text()));
   if(confirm('用这份备份替换当前浏览器内的个人记录？')){
    state=next;runEdit='';lastHand=[];focusCard='';
    const saved=persist();renderUpdates();if(saved)notify('个人备份已恢复');
   }
  } catch(err){notify(`导入失败：${err.message}`);}
  finally{t.value='';}
 }
});
document.addEventListener('click',event=>{
 const b=event.target.closest('button');
 if(!b)return;
 if(b.dataset.role){role=b.dataset.role;filters=freshFilters();page=1;lastHand=[];focusCard='';runEdit='';render();return;}
 if(b.dataset.card){openCard(b.dataset.card);return;}
 if(b.dataset.add){addToDeck(b.dataset.add,Number(b.dataset.up||0));return;}
 if(b.dataset.deckChange){
  const q=deck()[b.dataset.id];
  if(b.dataset.deckChange==='upgrade'&&q[0]){q[0]--;q[1]++;}
  if(b.dataset.deckChange==='remove'){if(q[0])q[0]--;else if(q[1])q[1]--;}
  if(!q[0]&&!q[1]){delete deck()[b.dataset.id];if(focusCard===b.dataset.id)focusCard='';}
  lastHand=[];persist();renderDeck();return;
 }
 if(b.dataset.run==='edit'){runEdit=b.dataset.id;renderRuns();root.scrollIntoView({block:'start'});return;}
 if(b.dataset.run==='delete'&&confirm('删除这条路线与遗物记录？')){state.runs=state.runs.filter(x=>x.id!==b.dataset.id);if(runEdit===b.dataset.id)runEdit='';persist();renderRuns();return;}
 if(b.dataset.logDelete&&confirm('删除这条个人版本日志？')){state.logs=state.logs.filter(x=>x.id!==b.dataset.logDelete);persist();renderUpdates();return;}
 switch(b.dataset.action){
  case 'reset':filters=freshFilters();page=1;renderCatalog();break;
  case 'prev':case 'next':page+=b.dataset.action==='next'?1:-1;renderResults();document.querySelector('.overview').scrollIntoView({block:'center'});break;
  case 'close-dialog':dialog.close();break;
  case 'upgrade':upgraded=!upgraded;openCard(currentCard,false);break;
  case 'edit-card':editingCard=!editingCard;openCard(currentCard,false);if(editingCard)dialog.querySelector('input').focus();break;
  case 'starter':if(confirm('将该角色当前牌组替换为初始牌组？')){state.decks[role]=starter(role);focusCard='';lastHand=[];persist();renderDeck();}break;
  case 'draw':lastHand=drawHand(deckItems());renderDeck();break;
  case 'cancel-run':runEdit='';renderRuns();break;
  case 'import':document.querySelector('#backup-file').click();break;
  case 'export':{
   const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download=`spire-a10-${datestamp()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);break;
  }
 }
});
document.addEventListener('submit',event=>{
 event.preventDefault();
 const form=event.target;
 const input=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
 if(form.id==='deck-add'){addToDeck(input.card,0);return;}
 if(form.id==='card-edit'){
  if(['version','effect','upgraded','when','skip'].some(k=>!input[k])){notify('请填写版本、牌面和评价。');return;}
  const list=state.edits[currentCard]??=[];
  if(list.length>=200){notify('该卡已达到 200 次修订上限。');return;}
  const nextEdit={...input,kind:Number(input.kind),cost:input.cost==='X'?'X':Number(input.cost),costUp:input.costUp==='X'?'X':Number(input.costUp),date:datestamp()};
  list.push(nextEdit);
  lastHand=[];editingCard=false;
  const saved=persist();render();openCard(currentCard,false);if(saved)notify('评价与版本已保存');
  const card=byId[currentCard];
  window.GaryNotionSync?.push('spire',{
   id:currentCard,
   pageId:notionCards[currentCard]?.pageId||'',
   role:card?.role||'',
   name:card?.name||'',
   en:card?.en||'',
   patch:{rank:nextEdit.rank,kind:nextEdit.kind,cost:nextEdit.cost,costUp:nextEdit.costUp,effect:nextEdit.effect,upgraded:nextEdit.upgraded,version:nextEdit.version}
  });
  return;
 }
 if(form.id==='run-form'){
  if(!input.seed||!input.version||!input.note){notify('请填写种子或局名、版本以及复盘。');return;}
  if(!runEdit&&state.runs.length>=3000){notify('路线记录已达到 3000 条。');return;}
  const entry={...input,id:runEdit||recordId(),role,date:datestamp()};
  if(runEdit)state.runs=state.runs.map(x=>x.id===runEdit?entry:x);else state.runs.push(entry);
  runEdit='';const saved=persist();renderRuns();if(saved)notify('路线与遗物记录已保存');return;
 }
 if(form.id==='log-form'){
  if(!input.version||!input.note||!input.date){notify('请填写版本、日期与变动摘要。');return;}
  if(input.source&&!/^https?:\/\//i.test(input.source)){notify('来源链接需以 http:// 或 https:// 开头。');return;}
  if(state.logs.length>=3000){notify('版本日志已达到 3000 条。');return;}
  state.logs.push({...input,id:recordId()});
  const saved=persist();renderUpdates();if(saved)notify('版本日志已保存');
 }
});
document.querySelectorAll('a[href="#cards"]').forEach(link=>link.addEventListener('click',()=>{if(location.hash==='#cards')root.scrollIntoView({block:'start'});}));
function applyNotionCards(data){
 if(!data||typeof data.cards!=='object'||Array.isArray(data.cards))return;
 const parsed={};
 const validCost=v=>v==='X'||(Number.isInteger(v)&&v>=0&&v<=99);
 for(const [id,patch] of Object.entries(data.cards)){
  if(!own(byId,id)||!patch||typeof patch!=='object')continue;
  const next={};
  if(typeof patch.pageId==='string'&&patch.pageId)next.pageId=patch.pageId;
  if(rankOrder.includes(patch.rank))next.rank=patch.rank;
  if(Number.isInteger(patch.kind)&&kinds[patch.kind])next.kind=patch.kind;
  if(validCost(patch.cost))next.cost=patch.cost;
  if(validCost(patch.costUp))next.costUp=patch.costUp;
  if(validString(patch.effect)&&patch.effect)next.effect=patch.effect;
  if(validString(patch.upgraded)&&patch.upgraded)next.upgraded=patch.upgraded;
  if(validString(patch.version,80)&&patch.version)next.version=patch.version;
  if(Array.isArray(patch.paths)&&patch.paths.length&&patch.paths.every(n=>Number.isInteger(n)&&n>=0&&n<roles[byId[id].role].paths.length))next.paths=patch.paths;
  if(Object.keys(next).length)parsed[id]=next;
 }
 notionCards=parsed;
 notionSyncedAt=typeof data.syncedAt==='string'?data.syncedAt:'';
 const el=document.querySelector('#sync-status');
 if(el&&notionSyncedAt){
  const d=new Date(notionSyncedAt);
  if(!Number.isNaN(d.getTime())){
   const stamp=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d).replace('T',' ');
   el.textContent=`同人资料 · 已同步 Notion（${stamp}）`;
  }
 }
 render();
 if(dialog.open&&currentCard&&!editingCard)openCard(currentCard,false);
}
async function loadNotionCards(){
 try {
  const res=await fetch('notion-cards.json',{cache:'no-store'});
  if(!res.ok)return;
  applyNotionCards(await res.json());
 } catch {
  // Offline or Notion snapshot not yet generated
 }
}
try {
 const response=await fetch('cards.json');
 if(!response.ok)throw Error('卡牌数据请求失败');
 cards=await response.json();
 byId=Object.fromEntries(cards.map(c=>[c.id,c]));
 let invalid=false;
 try {const data=localStorage.getItem(storageKey);if(data)state=validate(JSON.parse(data));}catch{invalid=true;}
 route();
 loadNotionCards();
 window.GaryNotionSync?.register('spire',{onLiveState:applyNotionCards});
 if(invalid)notify('原有个人记录无法读取。请在版本与维护页导入有效备份。');
 window.addEventListener('hashchange',route);
} catch(err){
 root.innerHTML='<p class="panel">卡牌数据暂时无法载入，请刷新页面重试。</p>';
 console.error(err);
}
