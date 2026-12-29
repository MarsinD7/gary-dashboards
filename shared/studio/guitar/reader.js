import { $, icon, esc, dateKey, safeLink, notify, returnNote, clock, clamp, device } from './helpers.js';
import { exerciseSheet } from './exercises.js';

const dir=new URL('../shared/pdf/',import.meta.url).href;
async function pdfDocument(blob) {
  if(!blob?.size)throw Error('无法读取谱面');
  const pdf=await import('../shared/pdf/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc=dir+'pdf.worker.mjs';
  return pdf.getDocument({
    data:new Uint8Array(await blob.arrayBuffer()),cMapUrl:dir+'cmaps/',cMapPacked:true,
    standardFontDataUrl:dir+'standard_fonts/',wasmUrl:dir+'wasm/',isEvalSupported:false,
    enableXfa:false, useWorkerFetch:true
  }).promise;
}

export function newReader({show,closeSheet,tools,logForm,onPosition}){
  const el=$('#reader');
  let song,pane,book,pdf,observer,page=1,spread=null,zoom=1,scrolling=false,speed=16;
  let since=0,elapsed=0,timer,saveTimer,raf,resizeTimer,serial=0,lock,lastPos;
  const sheets=()=>Array.from(book?.children||[]);
  const time=()=>Math.floor((elapsed+(since?Date.now()-since:0))/1000);
  const pair=()=>spread??(el.clientWidth>=950&&el.clientWidth/el.clientHeight>1.17);
  const pageWidth=()=>Math.floor(Math.min((pane.clientWidth-(pair()?40:26))/(pair()?2:1),920)*zoom);
  const paintTime=()=>{const n=$('#elapsed',el);if(n)n.textContent=clock(time());};
  function tick(run){
    if(since){elapsed+=Date.now()-since;since=0;}
    if(run)since=Date.now();
    paintTime();
    const btn=$('#time-button',el);
    btn.innerHTML=icon(run?'pause':'play',16)+'<span id="elapsed">'+clock(time())+'</span>';
    btn.title=run?'暂停计时':'开始计时';btn.setAttribute('aria-label',btn.title);btn.classList.toggle('counting',!!run);
  }
  function startScroll(){
    if(!pane)return;
    if(pane.scrollHeight<=pane.clientHeight+1){notify('请先放大谱面再滚动');return;}
    if(pane.scrollHeight-pane.scrollTop-pane.clientHeight<2)pane.scrollTop=0;
    const button=$('#auto',el);
    button.classList.add('on');button.innerHTML=icon('pause',16)+' 暂停';
    scrolling=true;
    let t=performance.now(),debt=0;
    const frame=now=>{
      if(!scrolling)return;
      const dt=Math.min((now-t)/1000,.1);t=now;debt+=speed*dt;
      if(debt>=1){const n=Math.floor(debt);pane.scrollTop+=n;debt-=n;}
      if(pane.scrollHeight-pane.scrollTop-pane.clientHeight<=1)stopScroll();
      else raf=requestAnimationFrame(frame);
    };
    raf=requestAnimationFrame(frame);
  }
  function stopScroll(){
    scrolling=false;
    cancelAnimationFrame(raf);
    const button=$('#auto',el);
    if(button){button.classList.remove('on');button.innerHTML=icon('scroll',16)+' 滚谱';}
  }
  function position(){
    if(!book?.firstElementChild?.dataset.p)return lastPos||{page:1,offset:0};
    const node=book.children[page-1];
    return {page,offset:Math.max(0,(pane.scrollTop-node.offsetTop)/node.offsetHeight)};
  }
  function persist(){
    clearTimeout(saveTimer);
    if(!song||!book?.firstElementChild?.dataset.p)return;
    lastPos=position();onPosition(song,lastPos);
  }
  function locate(){
    if(!book?.firstElementChild?.dataset.p)return;
    const list=sheets();
    const reference=pane.scrollTop+Math.min(110,pane.clientHeight*.27);
    const top=list.find(p=>p.offsetTop+p.offsetHeight>reference)||list.at(-1);
    // Preserve the selected right-hand page while a fold or rotation changes the layout.
    if(list[page-1]?.offsetTop!==top.offsetTop)page=Number(top.dataset.p);
    if(pane.scrollHeight-pane.scrollTop-pane.clientHeight<2 && pane.scrollTop>0 &&
       list[page-1]?.offsetTop!==list.at(-1).offsetTop)page=list.length;
    $('#g-page').value=page;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(persist,650);
  }
  function go(n,offset=0){
    if(!book?.firstElementChild?.dataset.p)return;
    page=clamp(Math.round(n)||1,1,book.children.length);
    const node=book.children[page-1];
    pane.scrollTop=node.offsetTop-12+(offset?offset*node.offsetHeight+12:0);
    $('#g-page').value=page;
    clearTimeout(saveTimer);saveTimer=setTimeout(persist,650);
  }
  function layout(pos=position()){
    if(!book?.firstElementChild?.dataset.p)return;
    book.style.gridTemplateColumns='repeat('+(pair()?2:1)+','+Math.max(132,pageWidth())+'px)';
    $('#pair',el).innerHTML=icon(pair()?'book':'document',16)+(pair()?' 双页':' 单页');
    $('#pair',el).title=pair()?'切至单页':'切至双页';
    $('#zoom',el).textContent=Math.round(zoom*100)+'%';
    go(pos.page,pos.offset);
  }
  async function drawPDF(document,el,n,ver){
    if(el.dataset.drawn||!document||ver!==serial)return;
    el.dataset.drawn='yes';
    try{
      const src=await document.getPage(n);
      if(ver!==serial||!el.isConnected)return;
      const view=src.getViewport({scale:1});
      const size=Math.min(1950,Math.max(1100,Math.ceil(el.clientWidth*Math.min(2,window.devicePixelRatio||1))));
      const vp=src.getViewport({scale:Math.min(size/view.width,2600/view.height)});
      const c=window.document.createElement('canvas');
      c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
      await src.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;
      if(ver!==serial||!el.isConnected||!el.dataset.drawn)return;
      el.replaceChildren(c);
      src.cleanup();
    }catch{if(ver===serial&&el.isConnected)el.textContent='第 '+n+' 页渲染失败，请打开原件';}
  }
  async function populate(s,at,ver){
    const isStudy=Number.isInteger(s.exercise);
    let count=s.pages,ratio=1/Math.sqrt(2);
    if(!isStudy){
      const file=s.local?(await device('scores','get',s.id))?.blob:await Studio.file(s.id);
      if(ver!==serial)return;
      const copy=await pdfDocument(file);
      if(ver!==serial){copy.destroy();return;}
      pdf=copy;count=pdf.numPages;
      const source=await pdf.getPage(1),view=source.getViewport({scale:1});
      if(ver!==serial)return;
      ratio=clamp(view.width/view.height,.25,3);
    }
    book.replaceChildren();
    for(let n=1;n<=count;n++){
      const node=document.createElement('section');
      node.dataset.p=n;node.className='paper';
      node.setAttribute('aria-label','第 '+n+' 页');
      if(isStudy)node.innerHTML=exerciseSheet(s,n);
      else{node.style.aspectRatio=ratio;node.textContent='第 '+n+' 页';}
      book.append(node);
    }
    $('#total-pages',el).textContent=count;$('#g-page',el).max=count;
    layout(at||{page:1});
    pane.onscroll=locate;
    if(!isStudy){
      observer=new IntersectionObserver(entries=>entries.forEach(({target,isIntersecting})=>{
        if(isIntersecting)drawPDF(pdf,target,Number(target.dataset.p),ver);
        else if(target.dataset.drawn){
          delete target.dataset.drawn;
          target.textContent='第 '+target.dataset.p+' 页';
        }
      }),{root:pane,rootMargin:'900px 0px'});
      sheets().forEach(n=>observer.observe(n));
    }
  }
  function finish(){
    stopScroll();
    tick(false);
    tools.stop();
    if(!time())return dispose();
    logForm(song,dateKey(),time(),tools.bpm,dispose);
    const f=$('#g-log');
    if(f){
      f.insertAdjacentHTML('beforeend','<button type="button" class="full quiet" id="discard">不记这次，退出看谱</button>');
      $('#discard').onclick=()=>{closeSheet();dispose();};
    }
  }
  function close(){
    if(!el.open)return;
    if(time()>0)return finish();
    dispose();
  }
  function dispose(){
    serial++;
    if(!el.open)return;
    persist();
    clearInterval(timer);clearTimeout(saveTimer);clearTimeout(resizeTimer);observer?.disconnect();observer=null;
    stopScroll();tools.stop();closeSheet();returnNote();
    pdf?.destroy()?.catch(()=>{});pdf=null;
    lock?.release().catch(()=>{});lock=null;
    if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});
    el.close();el.replaceChildren();song=pane=book=null;
  }
  function resize(){
    if(!el.open||!book?.firstElementChild?.dataset.p)return;
    const pos=position();clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>layout(pos),70);
  }
  async function toggleFull(){
    if(document.fullscreenElement===document.documentElement){await document.exitFullscreen();return;}
    if(document.documentElement.requestFullscreen){
      try{await document.documentElement.requestFullscreen();return;}catch{}
    }
    el.classList.toggle('focus-mode');resize();
  }
  function open(s,run,at){
    if(el.open)dispose();
    song=s;page=1;spread=null;zoom=1;scrolling=false;speed=16;since=elapsed=0;lastPos=at;
    const ver=++serial;
    el.className='';
    el.innerHTML=`
      <header class="reader-h">
        <button id="end-view" class="icon" aria-label="关闭看谱">${icon('left',23)}</button>
        <div><strong id="reader-title">${esc(song.title)}</strong><small>${esc(song.kind)} · ${s.bpm?s.bpm+' BPM · ':''}${s.capo?'夹 '+s.capo+' 品':'不夹'}</small></div>
        <button id="time-button" class="quiet"></button><button id="reader-tools" class="quiet">${icon('sliders',17)}<span>工具</span></button><button id="finish" class="solid">完成</button>
      </header>
      <div class="reader-scroll" tabindex="0" aria-label="乐谱阅读区">
        <div class="paper-book"><p class="load">正在翻开谱面…</p></div>
      </div>
      <footer class="reader-foot">
        <div class="group">
          <button id="prev-page" aria-label="上一页">${icon('left')}</button>
          <input id="g-page" aria-label="当前页" type="number" inputmode="numeric" min="1" value="1"> / <span id="total-pages">–</span>
          <button id="next-page" aria-label="下一页">${icon('right')}</button>
          <button id="pair">${icon('document')} 单页</button>
        </div>
        <div class="group">
          <button id="zoom-out" aria-label="缩小">${icon('minus')}</button>
          <button id="zoom" title="恢复原大小">100%</button>
          <button id="zoom-in" aria-label="放大">${icon('plus')}</button>
          <button id="fullscreen" aria-label="切换全屏">${icon('fit')}</button>
        </div>
        <div class="group">
          <button id="auto">${icon('scroll',16)} 滚谱</button>
          <input id="scroll-speed" type="range" min="3" max="80" value="16" aria-label="滚动速度">
        </div>
      </footer>`;
    el.showModal();pane=$('.reader-scroll',el);book=$('.paper-book',el);
    tick(run);timer=setInterval(paintTime,400);
    $('#time-button').onclick=()=>tick(!since);
    $('#end-view').onclick=close;$('#finish').onclick=finish;
    $('#reader-tools').onclick=()=>{stopScroll();tools.open('metro',s);};
    $('#fullscreen').onclick=toggleFull;
    $('#auto').onclick=()=>scrolling?stopScroll():startScroll();
    $('#scroll-speed').oninput=e=>{speed=Number(e.target.value);};
    $('#pair').onclick=()=>{spread=!pair();layout();};
    $('#zoom').onclick=()=>{zoom=1;layout();};
    $('#zoom-in').onclick=()=>{zoom=Math.min(2.5,zoom+.25);layout();};
    $('#zoom-out').onclick=()=>{zoom=Math.max(.75,zoom-.25);layout();};
    $('#prev-page').onclick=()=>go(page-(pair()?2:1));
    $('#next-page').onclick=()=>go(page+(pair()?2:1));
    $('#g-page').onchange=e=>go(Number(e.target.value));
    $('#g-page').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
    pane.onpointerdown=stopScroll;pane.onwheel=stopScroll;
    pane.onclick=()=>{if(el.classList.contains('focus-mode')){el.classList.remove('focus-mode');resize();}};
    navigator.wakeLock?.request('screen').then(l=>{if(ver===serial)lock=l;else l.release();}).catch(()=>{});
    populate(s,at,ver).catch(()=>{
      if(ver!==serial)return;stopScroll();tick(false);book.replaceChildren();
      const link=safeLink(s.url);
      book.innerHTML='<div class="load">无法加载这份谱。检查网络或改用本机 PDF。'+(link?'<p><a href="'+link+'" target="_blank" rel="noopener noreferrer">打开 Notion 原页 ↗</a></p>':'')+'</div>';
      book.style.display='block';
    });
  }
  window.addEventListener('resize',resize);
  el.addEventListener('cancel',e=>{e.preventDefault();close();});
  el.addEventListener('keydown',e=>{
    if(e.target.matches('input,textarea,select')||$('#sheet[open]'))return;
    if(e.key==='ArrowLeft')$('#prev-page').click();
    if(e.key==='ArrowRight')$('#next-page').click();
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&el.open){stopScroll();persist();}});
  document.addEventListener('fullscreenchange',()=>{if(el.open)$('#fullscreen').innerHTML=icon(document.fullscreenElement===document.documentElement?'collapse':'fit');});
  window.addEventListener('pagehide',()=>{if(el.open)persist();});
  return {open,dispose,async pageCount(blob){const doc=await pdfDocument(blob);const n=doc.numPages;await doc.destroy();return n;}};
}
