(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const strokes = {
    planet:'<circle cx="12" cy="12" r="7.5"/><path d="M4.7 9.1c-3 2.5-4.7 5-4 6.2 1.1 2 7.2 1 13.1-1.9S24.4 7.3 23.4 5.2c-.7-1.3-4.3-.9-7.5.2M3 1v4m-2-2h4m14 15v4m-2-2h4"/>',
    cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
    book:'<path d="M12 6.2C9.1 4 5.7 3.9 2 5v14c3.6-1.3 7-1.1 10 1 3-2.1 6.4-2.3 10-1V5c-3.7-1.1-7.1-1-10 1.2ZM12 6.2V20"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    time:'<path d="M3 5v5h5M3.5 9A9 9 0 1 1 4 17M12 7v5l3.5 2"/>',
    heart:'<path d="M12 21 4.5 13.6C-3.5 5.2 7.1-1.5 12 6.4 16.9-1.5 27.5 5.2 19.5 13.6Z"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.3"/><path d="m16 16 5 5"/>',
    split:'<rect x="2" y="4" width="8" height="16" rx="1.5"/><rect x="14" y="4" width="8" height="16" rx="1.5"/>',
    order:'<path d="M3 6h12M3 12h9M3 18h6M19 5v14m-3-3 3 3 3-3"/>',
    close:'<path d="m6 6 12 12m0-12L6 18"/>',left:'<path d="m15 5-7 7 7 7"/>',
    right:'<path d="m9 5 7 7-7 7"/>',up:'<path d="m5 15 7-7 7 7"/>',down:'<path d="m5 9 7 7 7-7"/>',
    download:'<path d="M12 3v12l-5-5m5 5 5-5M3 16v5h18v-5"/>',
    zoom:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',photo:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 4-4 3 3 4-6 6 7"/><circle cx="8" cy="9" r="1"/>',
    rewind:'<path d="M3 5v5h5M3.5 9A9 9 0 1 1 4 17"/>'
  };
  const icon = name => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" fill="none">'+strokes[name]+'</svg>';
  const btn = (cmd,name,label,attr='') => '<button class="icon" type="button" data-cmd="'+cmd+'" aria-label="'+esc(label)+'" title="'+esc(label)+'" '+attr+'>'+icon(name)+'</button>';
  const sample = ExhibitArt.examples, sheet=$('#sheet'), tour=$('#tour');
  let works=[], visible=[], stars=new Set(), mode='grid', author='', reverse=false;
  let selected=0, page=0, pair=[0,1], pairPages=[0,0], tourControl=null, locked=false, toastTimer;
  const urls=new Set(), files=new Map();
  let pendingItems=null;
  let fileQueue=Promise.resolve();
  const star = id => stars.has(id);
  const toggleAttr = b => 'aria-pressed="'+Boolean(b)+'"';
  const number = n => String(n).padStart(2,'0');
  const notify = message => {
    $('#notice').textContent=message;
    clearTimeout(toastTimer); toastTimer=setTimeout(()=>$('#notice').textContent='',2800);
  };
  const authorKind = a => /全家|妈妈.*爸爸|爸爸.*妈妈|家庭|三人/.test(a)?'全家共创':/独创|个人|独立/.test(a)?'独创':/共创|双人|合作/.test(a)?'双人共创':'其他';
  function normalize(w,n){
    const example=sample.find(s=>s.id===w.id);
    const title=String(w.title||'无题').trim();
    const date=/^\d{4}-\d{2}-\d{2}/.test(w.date)?w.date.slice(0,10):'';
    const clean=title.replace(/^(独创|共创)?作品\s*\d+\s*[｜|·:：-]\s*/,'');
    const theme=String(clean.match(/月球|木星|太阳|土星|火星|机器人|恐龙|太空|宇宙|海洋|城堡|地堡/)?.[0]||w.theme||'');
    const by=String(w.author||'未标注');
    return {id:String(w.id),title:clean||title,author:by,kind:authorKind(by),date,
      theme, url:/^https:\/\/(?:app\.notion\.com\/p|www\.notion\.so)\/[a-f0-9-]{32,36}([?#][^\s]*)?$/i.test(w.url) ? w.url : '',quote:String(w.quote||''),story:String(w.story||''),example:example?.art,
      count:example?1:Math.max(0,Math.min(31,Number(w.images??1)||0)),unknown:!example&&w.images==null,n};
  }

  // Only serve authenticated blobs to the current document. Never persist their URLs.
  async function source(w,p=0,refresh=false){
    if(locked || !w) return null;
    if(w.example)return ExhibitArt.get(w.example);
    if(!w.count || !window.Studio || !/^[a-z0-9_-]+$/i.test(w.id))return null;
    // Wall order can change while a thumbnail request is in flight.
    const key=w.id+':'+p;
    if(refresh)files.delete(key);
    if(!files.has(key)){
      // A private file can require several Notion reads. Queue thumbnails
      // instead of firing a full wall of requests as soon as it is visible.
      const job=fileQueue.then(async()=>{
        if(locked || files.get(key)!==job)return null;
        try {
          const raw=await Studio.file(w.id,p);
          if(locked || files.get(key)!==job || !(raw instanceof Blob) || !/^image\/(png|webp|jpeg|gif|avif|bmp)$/i.test(raw.type))return null;
          const url=URL.createObjectURL(raw);
          urls.add(url);
          return url;
        }catch{return null;}
      });
      fileQueue=job.then(()=>new Promise(resolve=>setTimeout(resolve,185)));
      files.set(key,job);
      job.then(v=>{if(!v && files.get(key)===job)files.delete(key);});
    }
    return files.get(key);
  }
  const placeholder = w => '<span class="no-art">'+icon('photo')+(w.count?'原图暂时无法打开':'暂未收录原图')+'</span>';
  const photo = (w,p=0) => '<span class="picture loading" data-work="'+w.n+'" data-img="'+p+'"></span>';
  const observer=window.IntersectionObserver && new IntersectionObserver(entries=>{
    entries.forEach(e=>{if(e.isIntersecting){observer.unobserve(e.target);hydrate(e.target);}});
  },{rootMargin:'460px'});
  function loadPictures(root){
    root.querySelectorAll('.picture[data-work]').forEach(el=>observer && root!==sheet ? observer.observe(el) : hydrate(el));
  }
  async function hydrate(el){
    if(locked || !el.isConnected)return;
    const w=works[+el.dataset.work], p=+el.dataset.img;
    const uri=await source(w,p);
    if(locked || !el.isConnected)return;
    const fail=()=>{el.classList.remove('loading');el.innerHTML=placeholder(w);};
    if(!uri)return fail();
    const image=new Image();
    image.alt=w.title;image.decoding='async';image.onload=()=>el.classList.remove('loading');
    image.onerror=fail;image.src=uri;el.replaceChildren(image);
  }
  function cleanup(){
    locked=true;observer?.disconnect();
    pendingItems=null;deck=[];window.removeEventListener('studio-update',update);
    tourControl?.close();if(sheet.open)sheet.close();if(tour.open)tour.close();
    files.clear();urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();
    works=[];visible=[];stars.clear();sheet.replaceChildren();tour.replaceChildren();
    $('#find').value='';$('#works').replaceChildren();$('#tail').textContent='';$('#summary').textContent='已锁定';
    $('#authors').replaceChildren();
  }
  window.addEventListener('studio-lock',cleanup);
  window.addEventListener('pagehide',e=>{if(!e.persisted)cleanup();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  function meta(w) {
    const color = w.kind==='双人共创'?'pair':w.kind==='全家共创'?'family':'';
    return '<div class="meta"><i class="dot '+color+'"></i>'+esc(w.author)+'<span class="sep">·</span><time>'+esc(w.date.replaceAll('-','.'))+'</time></div>';
  }
  function card(w){
    return '<article class="artwork"><button class="view" data-view="'+w.n+'" aria-label="欣赏 '+esc(w.title)+'"><span class="poster">'+photo(w)+'</span><h3>'+esc(w.title)+'</h3>'+meta(w)+'</button><button class="fav" data-fav="'+w.n+'" '+toggleAttr(star(w.id))+' aria-label="收藏 '+esc(w.title)+'">'+icon('heart')+'</button></article>';
  }
  function render(){
    if(locked)return;
    const q=$('#find').value.toLocaleLowerCase().trim();
    const chosen=works.filter(w=>(mode!=='star'||star(w.id)) && (!q||[w.title,w.theme,w.author,w.quote,w.story].join(' ').toLocaleLowerCase().includes(q)));
    const groupNames=['','独创','双人共创','全家共创','其他'].filter(a=>!a||works.some(w=>w.kind===a));
    if(!groupNames.includes(author))author='';
    $('#authors').innerHTML=groupNames.map(a=>'<button data-author="'+a+'" '+toggleAttr(a===author)+'>'+(a||'全部')+'<small>'+chosen.filter(w=>!a||w.kind===a).length+'</small></button>').join('');
    const list=chosen.filter(w=>!author||w.kind===author).sort((a,b)=>(reverse?-1:1)*(b.date.localeCompare(a.date)||a.n-b.n));
    visible=list;
    $('#mode').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el.dataset.mode===mode));
    $('#sort span').textContent=reverse?'最早创作':'最新创作';
    $('#sort svg').style.transform=reverse?'scaleY(-1)':'';
    $('#visit').disabled=!list.length;$('#annual').disabled=!works.length;$('#compare').disabled=works.length<2;
    const artCount=list.length;
    const wall=items=>'<section class="wall">'+items.map(card).join('')+'</section>';
    let html='';
    if(!artCount){
      const noResults=q||author;
      html='<div class="nil">'+icon(noResults?'search':mode==='star'?'heart':'photo')+'<p>'+(noResults?'没有找到匹配的作品':mode==='star'?'点一下作品右上角的心形，就可以在这里回看。':'还没有收录作品。可在「数据与账号」里查看同步状态或载入私人目录。')+'</p>'+(!works.length&&window.Studio?'<button class="outline" data-account>数据与账号</button>':'')+(works.length?'<button class="outline" data-reset>查看全部作品</button>':'')+'</div>';
    }else if(mode==='time'){
      const groups=new Map();
      for(const w of list){
        const key=w.date?w.date.slice(0,4)+' 年 '+Number(w.date.slice(5,7))+' 月':'日期待补';
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push(w);
      }
      html=Array.from(groups,([month,items])=>'<h2 class="month">'+month+'</h2>'+wall(items)).join('');
    }else html=wall(list);
    observer?.disconnect();$('#works').innerHTML=html;loadPictures($('#works'));
    $('#tail').textContent=artCount?'共 '+artCount+' 件作品':'';
  }
  async function toggleStar(n){
    const w=works[n];if(!w || locked)return;
    if(star(w.id))stars.delete(w.id);else stars.add(w.id);
    const flag=star(w.id);
    document.querySelectorAll('[data-fav="'+n+'"]').forEach(b=>b.setAttribute('aria-pressed',flag));
    if(mode==='star')render();
    const b=sheet.querySelector('[data-cmd="favorite"]');
    if(b){b.setAttribute('aria-pressed',flag);b.innerHTML=icon('heart')+(flag?'已收藏':'收藏');}
    if(!window.Studio)return notify('当前预览的收藏仅本次有效');
    try{if(!await Studio.save('stars',[...stars]))notify('未能保存收藏，请检查本机存储空间。');}catch{notify('收藏待同步，请稍后重试');}
  }

  function show(title,style,html,cmd='close'){
    sheet.className=style;
    sheet.innerHTML='<div class="dtop"><h2 id="dialog-title">'+esc(title)+'</h2>'+btn(cmd,'close',cmd==='close'?'关闭':'返回上一步')+'</div>'+html;
    if(!sheet.open)sheet.showModal();
    loadPictures(sheet);sheet.scrollTop=0;
  }
  function artwork(w,idx=0,side=''){
    const attr='data-side="'+side+'"';
    const pages=w.count>1 ? '<span class="pages">'+btn('pagePrev','left','上一张图',attr)+'<span>'+(idx+1)+' / '+w.count+'</span>'+btn('pageNext','right','下一张图',attr)+'</span>':'';
    return '<div class="matte"><button aria-label="放大作品" class="large" data-cmd="zoom" '+attr+'>'+photo(w,idx)+'</button>'+(w.count?btn('zoom','zoom','放大查看',attr.replace('data-side','data-zoom="" data-side')).replace('class="icon"','class="icon zoom"'):'')+pages+'</div>';
  }
  function commentary(w,detail=false){
    return '<div class="info"><h3>'+esc(w.title)+'</h3>'+meta(w)+(w.quote?'<blockquote>'+esc(w.quote)+'</blockquote>':'')+(w.story?'<p>'+esc(w.story)+'</p>':'')+
      (w.url?'<a href="'+esc(w.url)+'" target="_blank" rel="noopener noreferrer">在 Notion 查看原作 ↗</a>':'')+(detail?'<div class="info-row"><button class="outline fav" data-cmd="favorite" '+toggleAttr(star(w.id))+'>'+icon('heart')+(star(w.id)?'已收藏':'收藏')+'</button>'+
      (works.length>1?'<button class="outline" data-cmd="match">'+icon('split')+'对比作品</button>':'')+
      (w.unknown?'<button class="outline" data-cmd="discover">'+icon('photo')+'查找同页图片</button>':'')+'</div>':'')+'</div>';
  }
  let deck=[];
  function detail(n,start=true){
    if(start){page=0;deck=visible.includes(works[n])?[...visible]:works;}
    selected=n;
    const w=works[n], index=deck.indexOf(w);
    const nav=deck.length>1?'<div class="dcontrols"><button data-cmd="prev">'+icon('left')+'上一件</button><span>'+number(index+1)+' / '+number(deck.length)+'</span><button data-cmd="next">下一件'+icon('right')+'</button></div>':'';
    show(w.theme?('作品故事 · '+w.theme):'作品故事','detail','<div class="dbody">'+artwork(w,page)+commentary(w,true)+'</div>'+nav);
  }
  async function discover(button){
    const w=works[selected];
    button.disabled=true;
    button.textContent='查找中…';
    if(!await source(w)){
      button.textContent='暂时无法加载原件';
      button.disabled=false;
      return;
    }
    const first=w.count;
    while(!locked&&button.isConnected&&w.count<31){
      const url=await source(w,w.count);
      if(!url)break;
      w.count++;
      button.textContent='已找到 '+w.count+' 张';
    }
    if(locked||!button.isConnected)return;
    if(w.count===first){
      button.disabled=false;
      button.textContent='未找到更多图片';
      return;
    }
    w.unknown=w.count<31;
    page=first;detail(w.n,false);
  }
  function step(by){
    page=0;
    detail(deck[(deck.indexOf(works[selected])+by+deck.length)%deck.length].n,false);
  }
  function compare(n){
    if(works.length<2)return;
    if(n!=null){
      const a=works[n];
      const b=[...visible,...works].find(w=>w!==a&&a.theme&&w.theme===a.theme) || visible.find(w=>w!==a) || works.find(w=>w!==a);
      pair=[a.n,b.n];pairPages=[0,0];
    }
    const cells=pair.map((pos,i)=>'<section><select data-pair="'+i+'" aria-label="选择'+(i?'右侧':'左侧')+'作品">'+works.map(w=>'<option value="'+w.n+'"'+(w.n===pos?' selected':'')+'>'+esc(w.title)+'</option>').join('')+'</select>'+artwork(works[pos],pairPages[i],String(i))+commentary(works[pos])+'</section>').join('');
    const a=works[pair[0]],b=works[pair[1]];
    show('作品对比'+(a.theme&&a.theme===b.theme?' · '+a.theme:''),'compare','<div class="paired">'+cells+'</div>');
  }
  let zoomSide='';
  function zoom(side){
    zoomSide=side;
    const w=works[side===''?selected:pair[+side]],pos=side===''?page:pairPages[+side];
    show(w.title,'wide','<div class="matte"><button class="large" data-cmd="unzoom" aria-label="还原">'+photo(w,pos)+'</button></div>','unzoom');
  }
  const unzoom=()=>zoomSide===''?detail(selected,false):compare();
  function flip(side,by){
    const w=works[side===''?selected:pair[+side]];
    if(!w.count)return;
    if(side===''){page=(page+by+w.count)%w.count;detail(selected,false);}
    else{pairPages[+side]=(pairPages[+side]+by+w.count)%w.count;compare();}
  }
  function annual(){
    const years=[...new Set(works.map(w=>w.date.slice(0,4)||'未标日期'))].sort().reverse();
    const options=years.map(y=>'<option value="'+y+'">'+y+' · '+yearWorks(y).length+' 件</option>').join('');
    show('年度画册','annual','<div class="edition"><select id="year" aria-label="画册年份">'+options+'</select><figure><img alt="" src="'+ExhibitArt.get('observatory')+'"><figcaption></figcaption></figure><p>按创作时间收录这一年的全部作品和故事，生成一份可离线翻阅或打印的 HTML 画册。多图作品可在详情里先查找同页图片。文件可能包含私人内容，请妥善保存。</p><button data-cmd="download" class="cta">'+icon('download')+'导出到本机</button><span role="status"></span></div>');
    updateYear();
  }
  function yearWorks(y){return works.filter(w=>(w.date.slice(0,4)||'未标日期')===y).sort((a,b)=>a.date.localeCompare(b.date));}
  function updateYear(){
    $('.edition figcaption').textContent=$('#year').value+' · 创作博物馆';
    $('.edition [role="status"]').textContent='';
  }
  async function dataURL(uri){
    if(!uri||uri.startsWith('data:'))return uri;
    const blob=await (await fetch(uri)).blob();
    return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob);});
  }
  async function exportYear(){
    const select=$('#year'),y=select.value, items=yearWorks(y),result=$('.edition [role="status"]'),button=$('.edition .cta');
    button.disabled=select.disabled=true;
    let lost=0;
    const parts=['<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive,noimageindex"><meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; img-src data:; style-src &apos;unsafe-inline&apos;"><title>'+y+' · 创作博物馆</title><style>body{margin:auto;padding:5%;max-width:970px;color:#152138;background:#f6f2e8;font-family:serif}article{margin:4em 0;break-before:page}img{display:block;max-height:65vh;max-width:100%;margin:1.2em auto;break-inside:avoid}blockquote{border-left:2px solid #bb8421;padding:10px 16px;margin:20px 0;font-size:1.2em}p{white-space:pre-wrap;line-height:1.8}header{padding:9vh 0;text-align:center}</style></head><body><header><h1>'+y+' · 创作博物馆</h1><p>'+items.length+' 件作品</p><img alt="封面插图" src="'+ExhibitArt.get('observatory')+'"></header>'];
    try {
      for(const [i,w] of items.entries()){
        result.textContent='整理中 '+(i+1)+' / '+items.length;
        parts.push('<article><h2>'+esc(w.title)+'</h2><p>'+esc(w.author)+'　'+esc(w.date)+'</p>');
        for(let p=0;p<w.count;p++){
          if(!result.isConnected||!sheet.open||locked)return;
          const img=await dataURL(await source(w,p)).catch(()=>null);
          if(img)parts.push('<img alt="作品图片" src="'+img+'">');
          else {lost++;parts.push('<p>原图暂时无法打开</p>');}
        }
        parts.push((w.quote?'<blockquote>'+esc(w.quote)+'</blockquote>':'')+'<p>'+esc(w.story)+'</p></article>');
      }
      if(!result.isConnected||!sheet.open||locked)return;
      parts.push('</body></html>');
      const target=document.createElement('a'),url=URL.createObjectURL(new Blob(parts,{type:'text/html;charset=utf-8'}));
      urls.add(url);
      target.href=url;target.download='创作画册-'+y+'.html';target.click();
      setTimeout(()=>{URL.revokeObjectURL(url);urls.delete(url);},60000);
      result.textContent=lost?'已生成，'+lost+' 张原图暂缺。':'画册已生成，请查看下载列表。';
    }catch{result.textContent='画册生成失败，请稍后重试。';}
    finally{button.disabled=select.disabled=false;}
  }

  sheet.addEventListener('change',e=>{
    if(e.target.id==='year')updateYear();
    else if(e.target.matches('[data-pair]')){
      const p=+e.target.dataset.pair,next=+e.target.value;
      if(pair[1-p]===next){pair.reverse();pairPages.reverse();}
      else{pair[p]=next;pairPages[p]=0;}
      compare();
    }
  });
  sheet.addEventListener('click',e=>{
    const button=e.target.closest('[data-cmd]');if(!button)return;
    const side=button.dataset.side||'';
    switch(button.dataset.cmd){
      case 'close': sheet.close();break;
      case 'zoom': zoom(side);break;
      case 'unzoom':unzoom();break;
      case 'favorite':toggleStar(selected);break;
      case 'discover':discover(button);break;
      case 'prev':step(-1);break;
      case 'next':step(1);break;
      case 'match':compare(selected);break;
      case 'pagePrev':flip(side,-1);break;
      case 'pageNext':flip(side,1);break;
      case 'download':exportYear();break;
    }
  });
  sheet.addEventListener('keydown',e=>{
    if(!sheet.classList.contains('detail'))return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();step(e.key==='ArrowLeft'?-1:1);
    }
  });
  sheet.addEventListener('cancel',e=>{if(sheet.classList.contains('wide')){e.preventDefault();unzoom();}});
  sheet.addEventListener('close',()=>{if(!sheet.open)sheet.replaceChildren();});
  $('#works').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-account'))Studio.account();else if(b.hasAttribute('data-reset')){mode='grid';author='';$('#find').value='';render();}
    else if(b.dataset.fav!=null)toggleStar(+b.dataset.fav);
    else if(b.dataset.view!=null)detail(+b.dataset.view);
  });
  $('#authors').addEventListener('click',e=>{const b=e.target.closest('button');if(b){author=b.dataset.author;render();}});
  $('#mode').addEventListener('click',e=>{const b=e.target.closest('button');if(b){mode=b.dataset.mode;render();}});
  $('#sort').onclick=()=>{reverse=!reverse;render();};
  $('#find').oninput=render;
  $('#compare').onclick=()=>compare((visible[0]||works[0]).n);
  $('#annual').onclick=annual;
  $('#visit').onclick=()=>{
    if(!visible.length || locked)return;
    tourControl=window.openExhibitTour({tour,list:[...visible],icon,btn,esc,source,detail,isBlocked:()=>sheet.open||locked});
  };
  document.querySelectorAll('i[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
  $('#space').style.backgroundImage='url("'+ExhibitArt.get('observatory')+'")';
  $('.stars').innerHTML=Array.from({length:105},()=>{const s=Math.random()*2.2+.5;return '<b style="width:'+s+'px;height:'+s+'px;opacity:'+(Math.random()*.68+.2)+';left:'+Math.random()*100+'%;top:'+Math.random()*100+'%"></b>';}).join('');
  async function start(){
    let data;
    try{
      data=window.Studio?await Studio.open('museum',{items:sample,stars:[]}):{items:sample,stars:[]};
    }catch{
      $('#summary').textContent='馆藏加载失败，请重新登录后刷新。';
      $('#works').innerHTML='<div class="nil"><button class="outline" id="retry">重试</button></div>';
      $('#retry').onclick=()=>location.reload();
      return;
    }
    if(locked)return;
    stars=new Set(Array.isArray(data.stars)?data.stars.map(String):[]);
    setCollection(Array.isArray(data.items)?data.items:[]);
    window.addEventListener('studio-update',update);
  }
  function setCollection(items){
    const previous=new Map(works.map(w=>[w.id,w]));
    const changed=new Set(previous.keys());
    works=items.map((item,n)=>{
      const old=previous.get(String(item.id));
      const stamp=JSON.stringify(item);
      if(old?.stamp!==stamp)return {...normalize(item,n),stamp};
      changed.delete(old.id);
      return {...old,n}; // Keep locally discovered image counts.
    });
    for(const [key,job] of files){
      if(!changed.has(key.split(':')[0]))continue;
      files.delete(key);
      job.then(uri=>{if(urls.delete(uri))URL.revokeObjectURL(uri)});
    }
    deck=[];
    const years=new Set(works.map(w=>w.date.slice(0,4)).filter(Boolean));
    const groups=new Set(works.map(w=>w.kind));
    const sep='<b>·</b>';
    $('#summary').innerHTML=(works.some(w=>w.example)?'示例展'+sep:'')+'<span>'+works.length+'</span> 件作品'+sep+'<span>'+groups.size+'</span> 种创作方式'+(years.size?sep+'<span>'+years.size+'</span> 个年份':'');
    render();
  }
  function applyPending(){
    if(locked||!pendingItems||sheet.open||tour.open)return;
    setCollection(pendingItems);
    pendingItems=null;
  }
  function update({detail}){
    if(locked||detail?.room!=='museum'||!detail.data)return;
    const data=detail.data;
    if(Array.isArray(data.items)){
      // Details, comparisons and the 3D camera refer to the current work indices.
      const same=data.items.length===works.length&&data.items.every((item,n)=>JSON.stringify(item)===works[n].stamp);
      pendingItems=same?null:data.items;
    }
    if(Array.isArray(data.stars)){
      const next=new Set(data.stars.map(String));
      if(next.size!==stars.size||[...next].some(id=>!star(id))){
        stars=next;
        if(pendingItems&&!sheet.open&&!tour.open)return applyPending();
        if(mode==='star')render();
        else document.querySelectorAll('[data-fav]').forEach(b=>b.setAttribute('aria-pressed',star(works[+b.dataset.fav].id)));
        const b=sheet.querySelector('[data-cmd="favorite"]');
        if(b){
          const flag=star(works[selected].id);
          b.setAttribute('aria-pressed',flag);b.innerHTML=icon('heart')+(flag?'已收藏':'收藏');
        }
      }
    }
    applyPending();
  }
  sheet.addEventListener('close',applyPending);
  tour.addEventListener('close',applyPending);
  start();
})();
