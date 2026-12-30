(() => {
'use strict';
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const iconPath = {
  rows:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  plus:'M5 12h14M12 5v14', minus:'M5 12h14', search:'M20 20l-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0Z',
  book:'M3 5q4-2 9 1q5-3 9-1v14q-5-2-9 1q-4-3-9-1ZM12 6v14',
  cards:'M9 4h11v15H9ZM6 6 2 7l4 14 7-1M12 9h5M12 13h3',
  audio:'M4 9h4l5-5v16l-5-5H4ZM16 8q4 4 0 8M19 5q6 7 0 14',
  down:'M6 9l6 6 6-6', right:'M9 5l7 7-7 7', left:'M15 5l-7 7 7 7',
  back:'M11 5l-7 7 7 7M4 12h16', next:'M13 5l7 7-7 7M4 12h16', expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  tv:'M3 4h18v13H3ZM8 21h8M12 17v4', close:'M6 6l12 12M6 18L18 6',
  shuffle:'M3 6h2c6 0 7 12 12 12h4M3 18h2q3 0 5-4m4-5q2-3 4-3h3M18 3l3 3-3 3M18 15l3 3-3 3',
  heart:'M12 21 4 13C-2 6 7-1 12 6C17-1 26 6 20 13Z',
  note:'M3 5h18v13H11l-6 4v-4H3ZM7 10h10M7 14h6',
};
const icon = k => `<i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath[k]}"/></svg></i>`;
all('[data-icon]').forEach(e=>{e.outerHTML=icon(e.dataset.icon)});
const flash = new URL('game-for-sheeran-koo/', Studio.site).href;
$('[data-flash]').href=flash;
let books=[], progress={}, lang='all', current=null, page=1, count=1, zoom=1, panel='', task=null, pdf=null;
let activeRender=null, pageSource='', loading=false, generation=0, drawToken=0, locked=false, ready=false;
let listMode=false, pendingSnapshot;
const marks=[['mastered','已精通'],['learned','已学习'],['favorite','喜欢这本']];
let castTimer, toastTimer, resizeTimer, voiceSeq=0;
const reader=$('#reader'), sheet=$('#sheet'), pageBox=$('.reader-space'), drawer=$('#drawer');
const importer=$('#importer'), feature=$('#feature'), shelf=$('#shelf');
const pdfBase = new URL('../shared/pdf/',location.href);
const live = (id) => books.find(b=>b.id===id);
const data = book => book.local ? book.state || {} : progress[book.id] || {};
const pageOf = book => Math.max(1,Math.floor(Number(data(book).page) || 1));
const stamp = book => Number(data(book).updatedAt) || 0;
const art = book => book.art ?? [...String(book.id)].reduce((i,c)=>(i*5+c.charCodeAt(0))%6,0);
const colors = book => {
  const [p,b,t,l,q]=pigments[art(book)];
  return `--p:${p};--b:${b};--t:${t};--l:${l};--q:${q}`;
};
const language = book => book.lang==='en'?'英文学习':'中文识字';
const isReview = book => data(book).learned && !data(book).mastered;
const title = book => (book.title||'未命名').split(/[｜|]/)[0].trim();
const subtitle = book => book.subtitle || (book.title||'').split(/[｜|]/)[1]?.trim() || book.word || language(book);
function notify(msg){
  const box=reader.open?$('#reader .toast'):$('body > .toast');
  clearTimeout(toastTimer);all('.toast').forEach(e=>e.hidden=true);
  box.textContent=msg; box.hidden=false;
  toastTimer=setTimeout(()=>box.hidden=true,3300);
}
// Local PDF persistence is opt-in, namespaced per login, and never written to Notion.
let files;
function db() {
  return files??=new Promise((resolve,reject)=>{
    const req=indexedDB.open(Studio.localKey('reading.local-pdfs.v1'),1);
    req.onupgradeneeded=()=>req.result.createObjectStore('books',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function local(method, value){
  const conn=await db();
  return new Promise((resolve,reject)=>{
    const tx=conn.transaction('books',method==='getAll'?'readonly':'readwrite');
    const store=tx.objectStore('books');
    const req=value===undefined?store[method]():store[method](value);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=tx.onerror=()=>reject(tx.error);
  });
}
function patch(book,values){
  if(locked||!book||!live(book.id))return;
  const state={...data(book),...values};
  if(book.local){
    book.state=state;
    if(book.persist) local('put',book).catch(()=>notify('浏览器无法保存，请保留原文件。'));
  } else {
    progress={...progress,[book.id]:state};
    if(!Studio.save('progress',progress)) notify('进度未保存，请检查本机剩余空间。');
  }
}
function notion(book) {
  // Only Notion page links are allowed. File URLs always go through the authenticated API.
  const url=String(book?.url || '');
  return /^https:\/\/(?:app\.notion\.com|www\.notion\.so|notion\.so)\/[\w\-/]+(?:\?[a-zA-Z0-9=&_-]+)?$/.test(url)
    ? `<a class="text-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">在 Notion 查看原页 ↗</a>` : '';
}
function drawHero() {
  feature.setAttribute('aria-busy','false');
  if(!books.length){
    feature.innerHTML='<div class="empty">私人书架暂时没有可用的绘本。<br>可以从账号菜单重新连接，或先导入本机 PDF。<button class="btn primary" data-action="import">导入 PDF</button></div>';
    return;
  }
  const b=books.slice().sort((a,b)=>stamp(b)-stamp(a))[0], last=stamp(b)>0;
  const pos=pageOf(b), done=last && b.pages && pos>=b.pages;
  const badge=last?(done?'再读一次':'接着上次'):'今天一起读';
  feature.innerHTML=`<div class="hero palette" style="${colors(b)}">
    <svg class="dotline" aria-hidden="true" viewBox="0 0 320 170"><path d="M12 150C127 175 181 74 135 83C90 93 176 173 278 39" stroke="currentColor" opacity=".43" stroke-width="2" stroke-dasharray="4 7" stroke-linecap="round" fill="none"/><g transform="translate(266 17) rotate(-15)"><path d="M0 11L35 0L20 26L12 17Z" fill="#fffde6" stroke="#a26541" stroke-width="1.4"/><path d="M12 17L35 0L17 19L11 25Z" fill="#d68054"/></g></svg>
    ${scene(art(b),pos,true)}
    <div class="hero-copy">
      <div class="kicker"><span>${icon('book')}${badge}</span>${language(b)}</div>
      <h2 class="${title(b).length>9?'long':''}">${esc(title(b))}</h2>
      <p class="sub">${subtitle(b)!==language(b)?esc(subtitle(b)):''}</p>
      <div class="feature-meta">${last?'第 '+pos+' 页　·　':''}${b.pages?'共 '+b.pages+' 页':''}${b.sample?'　·　原创样书':b.local?'　·　本机 PDF':''}</div>
      <div class="begin"><button class="btn primary" data-action="read" data-id="${esc(b.id)}" data-first="${done?'yes':'no'}">${done?'从头再读':last?'继续共读':'打开绘本'} ${icon('next')}</button></div>
    </div>
  </div>`;
}
function filtered(){
  const q=$('#query').value.trim().toLowerCase(), scope=$('#scope').value;
  const list=books.filter(b=>{
    const st=data(b);
    if(lang!=='all'&&b.lang!==lang)return false;
    if(q&&![b.title,subtitle(b),b.theme,b.word,b.lines?.flat().join(' ')].some(t=>String(t||'').toLowerCase().includes(q)))return false;
    return scope==='all'||({recent:!!stamp(b),favorite:st.favorite,fresh:!st.learned,learned:st.learned,review:isReview(b),mastered:st.mastered,local:b.local,sample:b.sample})[scope];
  });
  return scope==='recent'?list.sort((a,b)=>stamp(b)-stamp(a)):list;
}
function markControls(book,compact=false){
  const st=data(book);
  return marks.map(([field,label])=>`<label class="check"><input type="checkbox" ${compact?'data-mark':'data-field'}="${field}" data-id="${esc(book.id)}" ${st[field]?'checked':''} ${!compact&&!live(book.id)?'disabled':''}>${label}</label>`).join('');
}
function drawShelf(){
  $('#view').innerHTML=listMode?icon('grid')+'封面书架':icon('rows')+'列表标记';
  $('#view').setAttribute('aria-pressed',String(listMode));
  $('#mark-note').hidden=!listMode;
  shelf.classList.toggle('list',listMode);
  const active=document.activeElement;
  const restore=active?.dataset.mark;
  const list=filtered();
  $('#count').textContent=list.length+' 本';
  all('[data-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lang===lang)));
  shelf.innerHTML=list.map(b=>{
    const s=data(b), id=esc(b.id), status=s.mastered?'已精通':s.learned?'待巩固':stamp(b)?'第 '+pageOf(b)+' 页':'';
    if(listMode){
      const meta=[language(b),b.local?'本机 PDF':b.theme,stamp(b)?'第 '+pageOf(b)+' 页':b.pages?'共 '+b.pages+' 页':''].filter(Boolean).join(' · ');
      return `<article class="book">
        <button class="read-row" data-action="read" data-id="${id}" aria-label="阅读 ${esc(b.title)}">
          <span class="cover palette" style="${colors(b)}">${scene(art(b))}<span>${b.lang==='en'?'EN':'中'}</span></span>
          <span class="row-name">${esc(b.title)}<small>${esc(meta)}</small></span>${icon('right')}
        </button>
        <div class="marks" role="group" aria-label="${esc(b.title)}">${markControls(b,true)}</div>
      </article>`;
    }
    return `<article class="book">
      <button class="jacket" data-action="read" data-id="${id}" aria-label="阅读 ${esc(b.title)}" title="${esc(b.title)}">
        <span class="cover palette" style="${colors(b)}">
          ${scene(art(b))}
          <span class="book-text"><span class="book-title ${title(b).length>7?'long':''}">${esc(title(b))}</span><span class="book-sub">${esc(subtitle(b))}</span></span>
          ${status?`<span class="remembered">${status}</span>`:''}
        </span>
      </button>
      <div class="book-info"><span><b>${b.lang==='en'?'EN':'中'}</b>${b.local?'本机 PDF':b.pages?esc(b.pages)+' 页':language(b)}</span>
        <button data-action="favorite" aria-label="${marks[2][1]} · ${esc(title(b))}" aria-pressed="${!!s.favorite}" data-id="${id}">${icon('heart')}</button>
      </div>
    </article>`;
  }).join('')||'<div class="empty">没有符合条件的书。<button class="btn ghost" data-action="reset">查看全部绘本</button></div>';
  if(restore)all('#shelf [data-mark]').find(el=>el.dataset.mark===restore&&el.dataset.id===active.dataset.id)?.focus({preventScroll:true});
}
function drawHome(){
  drawShelf(); drawHero();
  $('#source').textContent=(books.some(b=>b.sample)?'当前为原创样书，个人书架请在上方登录。':'书架中的插画为主题封面。')+' 翻页会记住位置。可在列表或家长提示中单独勾选各项。';
}
function reset(){lang='all';$('#query').value='';$('#scope').value='all';drawShelf()}
function shuffle(){
  const list=filtered();
  if(!list.length)return notify('当前没有可复习的书，请先换个筛选条件。');
  const review=list.filter(isReview), read=list.filter(b=>stamp(b)>0&&!data(b).mastered);
  const pool=review.length?review:read.length?read:list;
  openBook(pool[Math.floor(Math.random()*pool.length)]);
}
function applySnapshot(result){
  const incoming=(result.items||[]).filter(b=>typeof b?.id==='string'&&typeof b.title==='string')
    .map(b=>({...b,pages:Math.max(0,parseInt(b.pages,10)||0)}));
  books=books.filter(b=>b.local).concat(incoming);
  // Use the complete Studio snapshot for future edits, including changes on other books.
  progress=result.progress||{};
  if(current&&!current.local){
    const next=live(current.id);
    if(next){
      current=next;
      if(pdf)current.pages=count;
      $('#name').textContent=current.title;
      $('[data-action="speak"]').hidden=current.lang!=='en';
    }
    // Keep the open document, scroll position, typed phrases, zoom and visible page intact.
    if(panel==='tips'){
      const scroll=drawer.scrollTop;
      if($('#tip'))$('#tip').textContent=next?tipText(current):'这本书已从书架移除。仍可阅读，进度将不会保存。';
      all('#drawer [data-field]').forEach(el=>{
        el.disabled=!next;
        el.checked=!!data(current)[el.dataset.field];
      });
      drawer.scrollTop=scroll;
    }
  }
  drawHome();
}
window.addEventListener('studio-update',e=>{
  if(locked||e.detail?.room!=='reading'||!Array.isArray(e.detail.data?.items))return;
  if(!ready)pendingSnapshot=e.detail.data;
  else applySnapshot(e.detail.data);
});
async function init(){
  const result=await Studio.open('reading',{items:stories,progress:{}});
  listMode=!!Studio.isOwner?.();
  if(listMode)marks[2][1]=$('#favorite-filter').textContent='毛裤喜欢';
  try{books=await local('getAll')}catch{}
  if(locked)return;
  ready=true;applySnapshot(pendingSnapshot||result);pendingSnapshot=null;
}
// Reading a file or navigating must never certify that a child learned or mastered it.
function updatePage(){
  if(!current||locked||loading)return;
  const value={page,updatedAt:Date.now()};
  patch(current,value);
}
function nav(){
  const blocked=loading||(!current?.sample&&!pdf);
  $('#seek').max=$('#go').max=String(Math.max(1,count));
  $('#seek').value=$('#go').value=String(page);
  $('#seek').disabled=$('#go').disabled=!!blocked;
  $('#pages').textContent='/ '+count;
  all('[data-action="prev"]').forEach(b=>b.disabled=blocked||page<=1);
  all('[data-action="next"]').forEach(b=>b.disabled=blocked||page>=count);
  $('#zoom-tools').hidden=!pdf;
  $('#zoom').textContent=Math.round(zoom*100)+'%';
  $('[data-action="smaller"]').disabled=zoom<=1;
  $('[data-action="bigger"]').disabled=zoom>=3;
  $('[data-action="speak"]').hidden=current?.lang!=='en';
  for(const k of ['tips','speak'])$('[data-action="'+k+'"]').setAttribute('aria-pressed',String(panel===k));
}
let library;
async function loadPdf(file){
  if(!file||!file.size)throw Error('empty');
  const mod=library??=await import(new URL('pdf.mjs',pdfBase).href);
  mod.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.mjs',pdfBase).href;
  const data=await file.arrayBuffer();
  return mod.getDocument({data,cMapUrl:new URL('cmaps/',pdfBase).href,cMapPacked:true,standardFontDataUrl:new URL('standard_fonts/',pdfBase).href,wasmUrl:new URL('wasm/',pdfBase).href,isEvalSupported:false,enableXfa:false,maxImageSize:50000000});
}
async function openBook(b,fromStart=false,preloaded=null){
  if(!ready||!b||locked)return;
  const token=++generation;
  current=b;count=Math.max(1,b.pages||0);page=fromStart?1:pageOf(b);zoom=1;panel='';pageSource='';loading=!b.sample;
  $('#name').textContent=b.title;
  $('#reader .toast').hidden=true;
  sheet.innerHTML='<p>正在打开绘本…</p>';
  drawer.hidden=true;
  nav();
  reader.showModal();
  if(!b.sample){
    try{
      if(!preloaded){
        // A PDF may be a page block even when the attachment property is empty.
        const blob=b.local?b.file:await Studio.file(b.id);
        if(token!==generation)return;
        preloaded=await loadPdf(blob);
      }
      if(token!==generation){preloaded.destroy();return}
      task=preloaded;
      const doc=await task.promise;
      if(token!==generation)return;
      pdf=doc;count=pdf.numPages; b.pages=count;
    }catch(error){
      if(token!==generation)return;
      loading=false;page=1;nav();
      sheet.innerHTML=`<div class="empty">${b.local?'PDF 无法读取，请检查文件是否加密或损坏。':error.status===404?'暂未找到 PDF。可在 Notion 原页查看，或返回书架继续打标。':'暂时无法打开原件，请检查登录和网络。'}<br>${notion(b)}<button class="btn primary" data-action="close">返回书架</button></div>`;
      return;
    }
  }
  loading=false;turn(page,true);
}
function turn(n,force=false){
  if(!current||loading||(!pdf&&!current.sample))return;
  n=Math.max(1,Math.min(count,Math.floor(Number(n))||1));
  if(n===page&&!force){nav();return}
  silence();page=n;zoom=1;pageSource='';nav();sheet.scrollTo(0,0);
  if(current.sample){drawStory();updatePage()}
  else drawPdf(true);
  drawPanel();
}
function drawStory(){
  const [line,gloss,word]=current.lines[page-1], en=current.lang==='en';
  pageSource=en?line:'';
  const rich = en?line.split(/(\s+)/).map(t=>t.toLowerCase().replace(/[.,?!]/g,'')===word?`<button class="ruby" data-action="say" data-say="${esc(word)}">${esc(t)}</button>`:esc(t)).join(''):esc(line);
  sheet.innerHTML=`<article class="spread">
    <div class="paper-art palette" style="${colors(current)}">${scene(art(current),page)}</div>
    <section class="lines">
      <p lang="${en?'en':'zh-CN'}">${rich}</p>
      ${en?`<p class="translation">${esc(gloss)}</p>`:`<div class="hanzi">${esc(gloss)}</div><p class="translation">${esc(word)}</p>`}
      <div class="sample-actions">${en?`<button class="btn primary" data-action="say" data-say="${esc(line)}">${icon('audio')}听句子</button>`:''}</div>
    </section></article>`;
}
let lastSeen='';
async function drawPdf(fresh=false){
  if(!current||!pdf||loading||locked)return;
  const token=++drawToken;
  activeRender?.cancel();activeRender=null;
  if(fresh)sheet.innerHTML='<p>正在翻页…</p>';
  try{
    const num=page;
    const src=await pdf.getPage(num);
    if(token!==drawToken)return;
    const v=src.getViewport({scale:1});
    const w=sheet.clientWidth,h=sheet.clientHeight;
    if(w<1||h<1)return;
    const factor=Math.min(w/v.width,h/v.height)*zoom;
    const width=v.width*factor,height=v.height*factor;
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(9000000/(width*height)),6500/Math.max(width,height));
    const viewport=src.getViewport({scale:factor*dpr});
    const canvas=document.createElement('canvas');
    canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    canvas.style.width=width+'px';canvas.style.height=height+'px';
    canvas.setAttribute('aria-label',current.title+' 第 '+page+' 页');
    activeRender=src.render({canvasContext:canvas.getContext('2d'),viewport});
    await activeRender.promise;
    if(token!==drawToken)return;
    activeRender=null;
    sheet.replaceChildren(canvas);
    const seen=current.id+'/'+num;
    if(seen!==lastSeen){lastSeen=seen;updatePage()}
    if(current.lang==='en'&&!pageSource){
      const data=await src.getTextContent().catch(()=>null);
      if(token!==drawToken)return;
      pageSource=data?.items.map(x=>x.str).join(' ').replace(/[^A-Za-z\s.,!?'-]+/g,' ').replace(/\s+/g,' ').trim().slice(0,500)||'';
      if(panel==='speak'&&!$('#sentence')?.value)drawPanel();
    }
  }catch(err){
    if(token!==drawToken||err.name==='RenderingCancelledException')return;
    sheet.innerHTML='<div class="empty">本页暂时无法显示。<button class="btn primary" data-action="reload">再试一次</button>'+notion(current)+'</div>';
  }
}
function silence(){voiceSeq++;window.speechSynthesis?.cancel()}
function say(text){
  if(!text?.trim())return notify('输入英文，或点击下方单词。');
  if(!('speechSynthesis' in window)||!('SpeechSynthesisUtterance' in window))return notify('当前浏览器不支持朗读，请尝试系统浏览器。');
  silence();
  const id=voiceSeq;
  const speech=new SpeechSynthesisUtterance(text.trim().slice(0,500)), engine=window.speechSynthesis;
  const voices=engine.getVoices().filter(v=>/^en(-|_)/i.test(v.lang));
  const local=voices.find(v=>v.localService&&/^en[-_]US/i.test(v.lang))||voices.find(v=>v.localService);
  if(!local&&!current?.sample)return notify('请先在设备的语音设置中下载本地英语语音包，可保护私人内容。');
  if(local)speech.voice=local;
  speech.rate=.82;speech.lang='en-US';
  speech.onerror=()=>{if(id===voiceSeq)notify('暂时无法朗读，请检查设备上的英语语音包。')};
  engine.speak(speech);
}
function wordList(value){
  return [...new Set(value.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g)||[])].slice(0,60).map(t=>`<button data-action="say" data-say="${esc(t)}" lang="en">${esc(t)}</button>`).join('');
}
const tipText=b=>b.lines?.[page-1]?.[3]||b.prompt||'找找这一页最喜欢的细节。猜一猜，下一页会发生什么？';
function drawPanel(){
  nav();drawer.hidden=!panel;
  if(!panel){drawer.replaceChildren();return}
  const b=current;
  const title=panel==='tips'?'一起聊一聊':'听一听';
  const start=`<div class="mini-head"><h2>${title}</h2><button class="icon" data-action="hide" aria-label="关闭侧栏">${icon('close')}</button></div>`;
  if(panel==='speak'){
    drawer.innerHTML=start+`<p>点击单词听发音，也可以自己写一句。</p>
      <textarea id="sentence" lang="en" maxlength="500" spellcheck="false" autocomplete="off" aria-label="英文句子" placeholder="输入要朗读的英语…">${esc(pageSource)}</textarea>
      <div class="words">${wordList(pageSource)}</div>
      <button class="btn primary" data-action="sentence">${icon('audio')}听整句</button>
      <button class="btn" data-action="stop">停止</button>
      ${!b.sample?'<p class="subdued">仅用本机英语语音。图片版 PDF 请手动输入。</p>':''}`;
    $('#sentence').oninput=e=>$('.words').innerHTML=wordList(e.target.value);
  }else{
    drawer.innerHTML=start+`<p id="tip">${esc(tipText(b))}</p>
      ${markControls(b)}
      <p class="subdued">读完后可勾选「已学习」。换个场景也能认出或用出来，再勾选「已精通」。它对应 Notion 原库的「已掌握」。</p>
      <a class="text-link" href="${esc(flash)}" rel="noopener noreferrer" target="_blank">${icon('cards')}去闪卡游戏练习 ↗</a><br>
      ${notion(b)}
      ${b.local?'<button class="remove" data-action="remove">移除这本 PDF</button>':''}`;

  }
  drawer.scrollTop=0;
}
function closeReader(){
  ++generation;++drawToken;
  silence();
  if(document.fullscreenElement===pageBox)document.exitFullscreen().catch(()=>{});
  reader.classList.remove('cast','faded');
  clearTimeout(castTimer);
  activeRender?.cancel();activeRender=null;
  task?.destroy()?.catch(()=>{});task=null;pdf=null;lastSeen='';
  current=null;panel='';sheet.replaceChildren();drawer.replaceChildren();pageSource='';
  if(reader.open)reader.close();
  if(!locked)drawHome();
}
function reveal(){
  if(!reader.classList.contains('cast'))return;
  reader.classList.remove('faded');
  clearTimeout(castTimer);castTimer=setTimeout(()=>{
    if(document.activeElement?.closest('.cast-nav'))document.activeElement.blur();
    reader.classList.add('faded');
  },3500);
}
function fullscreen(){
  if(document.fullscreenElement===pageBox)document.exitFullscreen().catch(()=>{});
  else if(pageBox.requestFullscreen)pageBox.requestFullscreen().catch(()=>notify('当前浏览器不支持全屏，已使用最大阅读区域。'));
  else notify('当前设备使用沉浸式阅读。可添加到主屏幕以隐藏浏览器工具栏。');
}
function cast(){
  const entering=reader.classList.toggle('cast');
  panel='';drawPanel();reader.classList.remove('faded');clearTimeout(castTimer);
  if(entering){
    if(!document.fullscreenElement&&pageBox.requestFullscreen)pageBox.requestFullscreen().catch(()=>{});
    reveal();notify('请用设备的「屏幕镜像」连接电视。轻点画面显示翻页栏。');
  }else if(document.fullscreenElement===pageBox)document.exitFullscreen().catch(()=>{});
}
async function removeBook(b){
  if(!b.local||!window.confirm('从此浏览器移除这本 PDF 和它的阅读进度？原文件不受影响。'))return;
  if(b.persist)try{await local('delete',b.id)}catch{return notify('暂时无法移除，请稍后重试。')}
  books=books.filter(a=>a.id!==b.id);closeReader();notify('已移除本机 PDF。');
}
const actions={
  read:e=>openBook(live(e.dataset.id),e.dataset.first==='yes'),
  favorite:e=>{const b=live(e.dataset.id);patch(b,{favorite:!data(b).favorite});drawShelf()},
  import:()=>{if(!ready)return notify('正在读取书架，稍后即可导入。');$('#add').reset();$('#import-status').textContent='';importer.showModal()},
  cancel:()=>importer.close(),reset,shuffle,close:closeReader,
  next:()=>turn(page+1),prev:()=>turn(page-1),
  tips:()=>{panel=panel==='tips'?'':'tips';drawPanel()},
  speak:()=>{panel=panel==='speak'?'':'speak';drawPanel()},
  hide:()=>{panel='';drawPanel()},
  say:e=>say(e.dataset.say),sentence:()=>say($('#sentence').value),stop:silence,
  remove:()=>removeBook(current),fullscreen,cast,
  bigger:()=>{zoom=Math.min(3,zoom+.5);nav();drawPdf()},
  smaller:()=>{zoom=Math.max(1,zoom-.5);nav();drawPdf()},
  resetzoom:()=>{zoom=1;nav();drawPdf()},reload:()=>drawPdf(true),
};
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-action]');
  if(!locked&&button&&Object.hasOwn(actions,button.dataset.action))actions[button.dataset.action](button);
});
all('[data-lang]').forEach(b=>b.onclick=()=>{lang=b.dataset.lang;drawShelf()});
$('#view').onclick=()=>{listMode=!listMode;drawShelf()};
shelf.onchange=e=>{
  const el=e.target;
  if(!el.dataset.mark)return;
  patch(live(el.dataset.id),{[el.dataset.mark]:el.checked});
  if(['favorite','fresh','learned','review','mastered'].includes($('#scope').value))drawShelf();
};
drawer.onchange=e=>{
  const el=e.target;
  if(el.dataset.field)patch(live(el.dataset.id),{[el.dataset.field]:el.checked});
};
$('#scope').onchange=drawShelf;
$('#query').oninput=drawShelf;
$('#seek').onchange=$('#go').onchange=e=>turn(e.target.value);
$('#go').onkeydown=e=>{if(e.key==='Enter')e.currentTarget.blur()};
reader.oncancel=e=>{e.preventDefault();if(reader.classList.contains('cast'))cast();else if(panel)actions.hide();else closeReader()};
reader.onkeydown=e=>{
  if(e.target.closest('input,select,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();turn(page+1)}
  if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();turn(page-1)}
};
reader.addEventListener('pointermove',reveal);
reader.addEventListener('pointerdown',reveal);
let touch;
sheet.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
sheet.addEventListener('touchend',e=>{
  if(!touch||zoom!==1||e.changedTouches.length!==1||e.touches.length)return;
  const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
  if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.8)turn(page+(dx<0?1:-1));
  touch=null;
},{passive:true});
new ResizeObserver(()=>{clearTimeout(resizeTimer);if(pdf)resizeTimer=setTimeout(()=>drawPdf(),120)}).observe(sheet);
$('#pdf').onchange=e=>{$('#label').value=(e.target.files[0]?.name||'').replace(/\.pdf$/i,'').slice(0,90)};
let importSeq=0;
importer.onclose=()=>{++importSeq;$('#add').reset();$('#confirm').disabled=false};
$('#add').onsubmit=async e=>{
  e.preventDefault();const id=++importSeq;
  const file=$('#pdf').files[0], label=$('#label').value.trim();
  if(!label||!file){$('#import-status').textContent='请先选择 PDF 并填写书名。';return}
  if(file.size>130*1024*1024){$('#import-status').textContent='请选择小于 130 MB 的 PDF。';return}
  $('#confirm').disabled=true;$('#import-status').textContent='正在检查文件…';
  let importTask;
  try{
    importTask=await loadPdf(file);
    const doc=await importTask.promise;
    if(id!==importSeq||locked){importTask.destroy();return}
    const b={id:'local-'+Date.now()+'-'+Math.floor(Math.random()*100000),title:label,lang:$('#pdf-lang').value,
        pages:doc.numPages,local:true,persist:$('#remember').checked,file,state:{}};
    if(b.persist){
      try{await local('put',b)}catch{
        importTask.destroy();$('#import-status').textContent='浏览器无法保存文件，请关闭保留选项后重试。';return;
      }
    }
    if(id!==importSeq||locked){importTask.destroy();return}
    books.unshift(b);reset();importer.close();openBook(b,false,importTask);
  }catch(err){
    importTask?.destroy()?.catch(()=>{});
    if(id===importSeq)$('#import-status').textContent=err.name==='PasswordException'?'请先在本机解锁 PDF。':'无法打开此 PDF，请确认文件有效并检查网络。';
  }finally{if(id===importSeq)$('#confirm').disabled=false}
};
window.addEventListener('studio-lock',()=>{
  locked=true;closeReader();books=[];progress={};pendingSnapshot=null;
  shelf.replaceChildren();feature.replaceChildren();$('#name').textContent='';
});
window.speechSynthesis?.getVoices();
init().catch(()=>{feature.innerHTML='<div class="empty">书架暂时打不开，请检查网络后刷新。</div>'});
})();
