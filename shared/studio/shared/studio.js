/* Shared account boundary and offline outbox for the five private dashboards. */
(() => {
  'use strict';
  const here=new URL('.',document.currentScript.src);
  const base=new URL('../',here);
  const site=new URL(base.pathname.endsWith('/shared/studio/')?'../../':'../',base);
  const section={guitar:'吉他练习室',reading:'亲子共读室',museum:'创作博物馆',hifi:'HiFi 试听室',running:'跑步与装备'};
  const host=document.getElementById('studio-nav');
  const ui=host.attachShadow({mode:'open'});
  const key='studio.v2.';
  const storeFor=name=>name==='personal.catalog'?sessionStorage:localStorage;
  const read=(name,defaultValue)=>{try{return JSON.parse(storeFor(name).getItem(key+name)??'null')??defaultValue}catch{return defaultValue}};
  function put(name,value) {
    try{if(value===null)storeFor(name).removeItem(key+name);else storeFor(name).setItem(key+name, JSON.stringify(value));return true}
    catch{status('本机存储已满，请先导出');return false}
  }
  const $=s=>ui.querySelector(s);
  const activePage=location.pathname.replace(/index\.html$/,'').split('/').filter(Boolean).at(-1);
  ui.innerHTML=`<style>
    :host{display:block;position:relative;z-index:450;color-scheme:dark;font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif;}
    *{box-sizing:border-box}nav,nav div,nav a,nav button{display:flex;align-items:center}
    a,button{color:inherit;text-decoration:none;font:inherit;cursor:pointer;background:none;border:none;padding:0}
    nav{height:48px;background:#14191d;color:#faf8ee;justify-content:space-between;padding:0 clamp(12px,3vw,52px);gap:8px}
    nav div{gap:clamp(10px,2vw,29px)} nav button,nav a{min-height:42px;gap:7px;white-space:nowrap}
    nav div a:not(.brand){opacity:.63;font-size:12px}nav div a.active,nav a:hover,nav div a:hover{opacity:1;color:#f2cf88}
    .brand{font:bold 17px Georgia,serif;letter-spacing:.03em}.brand svg{color:#ffdb91}
    #user{font-size:12px;overflow:hidden;white-space:nowrap;color:#eeefec}
    #user i{flex:none;background:#c3a477;width:7px;height:7px;border-radius:50%}#user.ok i{background:#94dab1} #badge{max-width:40vw;overflow:hidden;text-overflow:ellipsis}
    dialog{max-height:85dvh;width:min(380px,93vw);border:none;background:#fcfbf7;color:#191a1e;border-radius:20px;padding:22px;box-shadow:0 20px 100px #0004}
    dialog::backdrop{background:#06101899;backdrop-filter:blur(6px)}
    dialog header{display:flex;justify-content:space-between;align-items:center;font-size:18px}
    p{font-size:14px;color:#636665;line-height:1.75;overflow-wrap:anywhere}
    dialog button{border-radius:10px;min-height:44px;padding:9px 12px;margin:5px 0}
    header button{font-size:20px;line-height:1;margin:0}
    section button{width:100%;background:#ebeae4;text-align:left}
    section button.main{background:#1a3837;color:white}dialog a{display:block;padding:11px 8px;border-bottom:1px solid #ccc7}dialog a.active{font-weight:bold}
    @media(max-width:840px){nav div a:not(.brand){display:none}nav div{gap:14px}}
    @media(max-width:400px){nav{padding:0 10px}.brand{font-size:15px}nav div{gap:8px}#badge{max-width:36vw}}
    </style>
    <nav aria-label="看板导航"><div><a class="brand" href="${base.href}" aria-label="生活看板首页"><svg width="17" height="17" viewBox="0 0 20 20" fill="currentColor"><path d="M0 0h8v11H0zM11 0h9v7h-9zM0 14h8v6H0zM11 10h9v10h-9z"/></svg>Studio</a>
    <button id="all">切换 ⌄</button></div><button id="user"><i></i><span id="badge"></span><span>⌄</span></button></nav>
    <dialog aria-labelledby="studio-heading"><header><strong id="studio-heading"></strong><button aria-label="关闭">×</button></header><p></p><section></section></dialog>`;
  const dialog=$('dialog');
  function links(target) {
    for(const [slug,name] of Object.entries(section)){
      if(slug==='reading'&&activePage!==slug)continue;
      const a=document.createElement('a');a.href=new URL(slug+'/',base);a.textContent=name;
      if(activePage===slug)a.className='active';
      target.append(a);
    }
  }
  links($('nav div'));
  $('header button').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close()});
  function menu(title,message) {
    $('strong').textContent=title;$('p').textContent=message;$('section').replaceChildren();
    if(!dialog.open) dialog.showModal();
  }
  function btn(label,fn,primary=false) {
    const b=document.createElement('button');b.textContent=label;b.className=primary?'main':'';
    b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){$('p').textContent=e.message||'操作失败，请重试。'}finally{b.disabled=false}};
    $('section').append(b);
  }
  $('#all').onclick=()=>{
    menu('切换看板','');links($('section'));
    btn('返回全部看板 ↗',()=>location.assign(site),true);
  };
  let detail, api, room, scope='local', overlay={}, record={}, owner=false,online=false,locked=false, pending=false, timer, retry, syncBusy=false, conflict=false;
  const status=(badge,info=badge)=>{detail=info;$('#badge').textContent=badge;$('#user').classList.toggle('ok',owner&&online&&!conflict&&!pending)};
  const guest=()=>status('访客预览 · 登录','每个看板展示五项只读样例。使用本人 Google 账号登录后查看完整内容。');
  guest();
  const syncName=()=>scope+'.'+room;
  function lock() {
    if(locked)return;
    if(!read('login',false))put('personal.catalog',null);
    locked=true;clearTimeout(timer);clearTimeout(retry);
    dispatchEvent(new Event('studio-lock'));
    document.documentElement.style.visibility='hidden';
    location.reload();
  }
  const boot=()=>new Promise((resolve,reject)=>{
    if(window.GaryNotionSync)return resolve(window.GaryNotionSync);
    const script=document.createElement('script');
    script.src=new URL('shared/notion-sync.js?v=studio3',site);
    script.onload=()=>resolve(window.GaryNotionSync);
    script.onerror=()=>reject(Error('登录组件暂时不可用'));document.head.append(script);
  });
  let booting;
  async function authenticate(){
    api=await boot();
    let ready=false;
    return new Promise(resolve=>{
      let timeout=setTimeout(()=>{ready=true;resolve(false)},7000);
      api.connectStudio(state=>{
        if(locked)return;
        if(owner&&!state.authorized){put('login',false);lock();return}
        if(!state.ready || (state.signedIn&&!state.authorized&&!state.error&&!state.denied))return;
        if(state.authorized)put('login',true);
        if(ready&&state.authorized&&!owner){lock();return}
        const valid=state.authorized;
        if(state.denied)status('账号无权限','该账号无法访问私人资料。可退出后切换到本人账号。');
        else if(state.error)status('登录待重试',state.error);
        if(!ready){clearTimeout(timeout);ready=true;owner=valid;resolve(valid)}
      }).catch(()=>resolve(false));
    })
  }
  const init=()=>booting??=authenticate().catch(()=>false);
  function personalPack(){
    const pack=read('personal.catalog',{});return pack?.rooms?.[room]||{};
  }
  function account(){
    menu('数据与账号',detail+(owner?' 载入的目录仅保留在此标签页，退出或关闭后清除。本机导入的文件、录音和待传记录会留在此浏览器。':''));
    if(!owner&&!booting)init().then(ok=>{if(ok)lock()});
    if(!owner){
      btn('使用 Google 登录',async()=>{
        $('p').textContent='正在连接登录服务…';
        await init();
        if(!api)throw Error('无法载入登录服务。请检查网络后重试。');
        if(api.isSignedIn())return lock();
        await api.signIn();$('p').textContent=api.lastError()||'登录后会自动重新载入。若未弹出登录窗口，请允许本站弹窗后重试。';
      },true);
      if(api)btn('退出当前账号',async()=>{put('login',false);put('personal.catalog',null);await api.signOut();lock()});
    }else{
      btn('重新核对云端数据',()=>location.reload(),true);
      btn('载入私人目录文件',()=>{
        const f=document.createElement('input');f.type='file';f.accept='.json,application/json';
        f.onchange=async()=>{
          try{
            if(!f.files[0]||f.files[0].size>4e6)throw Error();
            const pack=JSON.parse(await f.files[0].text());
            if(locked||!owner||pack.format!=='studio-catalog-1'||!Object.keys(section).every(k=>Array.isArray(pack.rooms[k]?.items)))throw Error();
            if(put('personal.catalog',pack))location.reload();
          }catch{$('p').textContent='请选择本人的生活看板目录 JSON 文件。'}
        };f.click()
      });
      if(read('personal.catalog',null))btn('移除此标签页的私人目录',()=>{put('personal.catalog',null);location.reload()});
      if(conflict)btn('导出本机备份后改用云端',()=>{download();if(confirm('确认本机备份已保存？继续将放弃该模块的待传更改。')){put(syncName(),{});location.reload()}});
      btn('退出登录',async()=>{put('login',false);put('personal.catalog',null);await api.signOut();lock()});
    }
    if(room)btn('导出本模块本机记录',download);
  }
  function download(){
    const link=document.createElement('a');
    link.download=room+'-local-'+new Date().toISOString().slice(0,10)+'.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify({room,record,overlay},null,2)],{type:'application/json'}));
    link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  $('#user').onclick=account;
  const offlineInfo='新同步接口尚未连接。当前修改仅存本机，联网且后端就绪后会重试。可先载入私人目录文件，从条目回到 Notion 查看原件。';
  const stale='同一份记录已在别处更新，未覆盖任何版本。请先导出本机备份，再刷新并对照云端内容。';
  // Compare against a detached last-confirmed snapshot. Page turns are not tag edits.
  const copy=value=>JSON.parse(JSON.stringify(value));
  let confirmed={},initialShape={},generation=0,pulling=false,label='',lastStamp='',recheck;
  const cleanRecord=data=>({...copy(initialShape),...copy(data)});
  function sourceState(data) {
    if(room==='guitar')return {...Object.fromEntries((data.items||[]).map(x=>[x.id,x.progress||'收藏'])),...data.progress};
    return copy(data.progress||{});
  }
  function changesFor(value,baseline=confirmed){
    const changes=[];
    for(const [id,item] of Object.entries(value)){
      if(!/^[a-f0-9]{32}$/i.test(id)||!Object.hasOwn(baseline,id))continue;
      if(room==='guitar'){
        if(typeof item==='string'&&baseline[id]!==item)changes.push({id,key:'stage',before:baseline[id],value:item});
      }else if(room==='reading'){
        for(const key of ['learned','mastered','favorite']){
          const before=!!baseline[id]?.[key];
          if(typeof item?.[key]==='boolean'&&before!==item[key])changes.push({id,key,before,value:item[key]});
        }
      }
    }
    return changes;
  }
  function displaySync(mode,reason){
    if(locked||conflict)return;
    label=mode||'notion';
    if(mode==='site'){
      let why=reason===401?'Google Cloud 尚未接通。':reason===503?'请核对 Notion 的数据库连接及权限。':'Notion 暂时不可用。';
      status('私有站 · 待同步',why+' 正在使用私有站点记录。改动会先保存到私有站点，连通后打开对应看板即可补传。');
    }else status('Notion · 已连接','操作后自动提交并回读。当前看板在前台每 15 秒核对一次，切回页面也会刷新。');
  }
  function takeQueue(res){
    for(const [field,batch] of Object.entries(res.queued||{})){
      if(!overlay[field])overlay[field]=batch;
    }
    pending=!!Object.keys(overlay).length;
  }
  function allowRefresh(){
    if(!owner||locked||!room||document.hidden||conflict||syncBusy||pulling)return false;
    if(pending){flush();return false}
    return true;
  }
  async function refresh(){
    if(!allowRefresh())return;
    const token=generation;pulling=true;
    try{
      const res=await api.studioRequest(room);
      if(!res?.ok||!res.data)throw Error('sync');
      if(token!==generation||pending||locked||conflict)return;
      // Do not replace a known newer Notion catalogue with the initial offline import.
      if(label==='notion'&&res.mode==='site'){status('暂未连接','已保留最近读取的数据，恢复连接后自动核对。');return}
      const stamp=JSON.stringify(res.data);
      const changed=stamp!==lastStamp;
      versions=res.versions||{};online=true;
      confirmed=sourceState(res.data);displaySync(res.mode,res.reason);
      takeQueue(res);
      if(changed){
        record=cleanRecord(res.data);
        lastStamp=stamp;
        dispatchEvent(new CustomEvent('studio-update',{detail:{room,data:copy(record)}}));
      }
      if(pending)timer=setTimeout(flush,350);
    }catch(e){
      if(e.status===401||e.status===403){lock();return}
      if(!locked&&!pending)status('暂未连接','自动刷新失败。会保留当前内容，稍后重试。');
    }finally{pulling=false}
  }
  function watch(data) {
    confirmed=sourceState(data);lastStamp=JSON.stringify(data);
    clearInterval(recheck);
    recheck=setInterval(refresh,15000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
    addEventListener('online',refresh);
    addEventListener('focus',refresh);
  }

  async function flush(){
    if(!owner||locked||!room||conflict||syncBusy)return;
    syncBusy=true;
    try{
      for(const field of Object.keys(overlay)){
        if(locked)return;
        const batch=overlay[field];
        status('正在同步…');
        const out=await api.studioRequest(room,'',{field,...batch});
        if(locked)return;
        if(!out?.ok||out.requestId!==batch.requestId)throw Error();
        if(field==='progress')confirmed={...confirmed,...copy(batch.value)};
        if(overlay[field]===batch)delete overlay[field];
        else if(overlay[field]){
          overlay[field].rev=out.rev;
          if(field==='progress')overlay[field].changes=changesFor(overlay[field].value);
        }
        displaySync(out.mode,out.reason);lastStamp='';
        generation++;
        versions[field]=out.rev;
        if(!put(syncName(),overlay))return;
      }
      pending=!!Object.keys(overlay).length;
      if(pending)timer=setTimeout(flush,800);
      else if(online&&label==='notion')timer=setTimeout(refresh,700);
    }catch(e){
      if(e.status===409){conflict=true;status('待处理',stale);return}
      if([400,413,422].includes(e.status)){conflict=true;status('需核对','Notion 拒绝本次更改，请导出备份并核对字段与内容长度。');return}
      if(e.status===401||e.status===403){put('login',false);lock();return}
      status('本机 · 待同步',offlineInfo);
      clearTimeout(retry);retry=setTimeout(flush,30000);
    }finally{syncBusy=false}
  }
  let versions={};
  async function open(name,initial={}){
    if(!Object.hasOwn(section,name))throw Error('未知看板');
    room=name;
    status('正在验证账号…');
    await init();
    if(!owner){
      // A stale or expired session must never resurrect a local demo.
      status('登录待重试','请重新验证账号，或从看板入口打开私有版。');
      account();
      return new Promise(()=>{});
    }
    scope='personal';overlay=read(syncName(),{});pending=!!Object.keys(overlay).length;
    let data={...personalPack()};
    status('正在读取私人资料…');
    try{
      const res=await api.studioRequest(room);
      if(!res?.ok||!res.data)throw Error();
      // Notion URL properties do not expose a PDF via the attachments API.
      // The owner-only edition combines the same live fields with protected PDFs.
      if (room==='reading' && !pending && !data.items && res.data.items?.length &&
          res.data.items.every(item=>item.hasPdf===false)) {
        location.replace('https://studio-living-xm7k4.swiftshore3.chatgpt.site/reading/');
        return new Promise(()=>{});
      }
      data=res.data;versions=res.versions||{};online=true;
      displaySync(res.mode,res.reason);takeQueue(res);
    }catch(e){
      if(e.status===401||e.status===403){
        put('login',false);
        await api.signOut();
        lock();
        return new Promise(()=>{});
      }
      // Fall back to the same room on the owner-only Site. No token, local
      // record, query string or hand-off metadata may cross the origin.
      if(!pending && !Array.isArray(data.items) && !locked){
        status('打开私有版…');
        location.replace('https://studio-living-xm7k4.swiftshore3.chatgpt.site/'+room+'/');
        return new Promise(()=>{});
      }
      status('私人 · 仅本机',offlineInfo)
    }
    // Never mix public examples or guest input with owner records.
    record=Object.fromEntries(Object.entries(initial).map(([k,v])=>[k,Array.isArray(v)?[]:{}]));
    initialShape=copy(record);watch(data);
    Object.assign(record,data);
    for(const [k,v] of Object.entries(overlay))record[k]=v.value;
    if(pending)timer=setTimeout(flush,600);
    return record;
  }
  function save(field,value){
    if(locked||!room||field==='items'||!/^[a-z][a-zA-Z0-9]{0,30}$/.test(field))return false;
    if(!owner){record[field]=value;return put(syncName(),record)}
    const batch={requestId:crypto.randomUUID(),value:JSON.parse(JSON.stringify(value)),rev:overlay[field]?.rev??versions[field]??''};
    if(field==='progress')batch.changes=changesFor(batch.value);
    generation++;
    overlay[field]=batch;
    pending=true;
    if(!put(syncName(),overlay))return false;
    record[field]=value;
    if(conflict){status('待处理',stale);return true}
    status('本机 · 待同步',online?'网络恢复后自动重试。':offlineInfo);
    clearTimeout(timer);timer=setTimeout(flush,500);return true
  }
  async function file(id,index=0){
    if(!owner||locked||!online)throw Error('私人原件需登录且同步服务就绪。请从 Notion 打开或本机导入。');
    const blob=await api.studioRequest(room,'/file/'+id+'/'+index);
    if(locked)throw Error('已退出');return blob;
  }
  addEventListener('online',()=>{if(pending)flush()});
  addEventListener('pageshow',e=>{if(e.persisted&&owner)lock()});
  addEventListener('storage',e=>{if(e.key===key+'login'&&read('login',false)!==owner)lock()});
  window.Studio={open,save,file,site:site.href,base:base.href,isOwner:()=>owner,account,
    localKey:name=>'studio.'+(owner?'personal':'local')+'.'+name};
  if(!Object.hasOwn(section,activePage)){
    status('正在验证账号…');
    init().then(ok=>{
      if(locked)return;
      if(!ok){if(!api?.lastError())guest();return}
      const imported=!!read('personal.catalog',null);
      const note=imported?'此标签页已载入私人目录。进入看板后会优先读取云端。':'已通过本人账号验证。进入看板后会核对同步服务，也可以在此载入私人目录文件。';
      status(imported?'私人 · 已载入目录':'私人 · 已登录',note);
      const mode=document.getElementById('mode');if(mode)mode.textContent=note;
    });
  }
  if('serviceWorker' in navigator && isSecureContext)navigator.serviceWorker.register(new URL('sw.js',base)).catch(()=>{});
})();
