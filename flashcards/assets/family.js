// Account sync is additive. A fresh install, offline play and the parent
// sandbox never replace an existing album. Nothing here contains a Notion key.
const family = (() => {
  const available = location.hostname==='marsind7.github.io' && !window.islandFiles;
  let client, busy=false, queued=false, loggedIn=false, active=false, loading=false;
  let status='本机收藏', writeStatus='', epoch=0, authReady=false;
  function snapshot(){
    const data={};
    for(const [wing,[items,owned,dates]] of Object.entries(albums())){
      data[wing]=Object.fromEntries(items.filter(x=>owned.includes(x.id)).map(x=>{
        const d=dates[x.id];
        return [x.id,/^\d\d-\d\d$/.test(d)?d:''];
      }));
    }
    return data;
  }
  function merge(data){
    if(isTestProfile())return 0;
    let added=0;
    for(const [wing,[items,owned,dates]] of Object.entries(albums())){
      for(const {id} of items){
        const date=data?.[wing]?.[id];
        if(typeof date!=='string'||(date&&!/^\d\d-\d\d$/.test(date)))continue;
        if(!owned.includes(id)){owned.push(id);added++}
        if(!dates[id]&&date)dates[id]=date;
      }
    }
    saveStore();
    if(added){
      renderShellChrome();
      if(el('museumOverlay').classList.contains('open'))renderMuseumModal();
    }
    return added;
  }

  // Portable, offline copy for relatives. The bit order is frozen across
  // future catalog additions. It carries only 100 unlocks and a typo check.
  const portable = {"builds":["rocket__lego","rocket__mc","dino__lego","dino__mc","castle__lego","castle__mc","steam-train__lego","steam-train__mc","robot__lego","robot__mc","fire-truck__lego","fire-truck__mc","ufo__lego","ufo__mc","submarine__lego","submarine__mc","volcano__lego","volcano__mc","pirate-ship__lego","pirate-ship__mc","treehouse__lego","treehouse__mc","cake__lego","cake__mc","penguin__lego","penguin__mc","shark__lego","shark__mc","panda__lego","panda__mc","minecart__lego","minecart__mc","helicopter__lego","helicopter__mc","lighthouse__lego","lighthouse__mc","snowman__lego","snowman__mc","whale__lego","whale__mc","balloon__lego","balloon__mc"],"monsters":["creeper__lego","creeper__mc","slime__lego","slime__mc","dragon__lego","dragon__mc","enderman__lego","enderman__mc","skeleton__lego","skeleton__mc","octopus__lego","octopus__mc","mech__lego","mech__mc","spider__lego","spider__mc","yeti__lego","yeti__mc","ghost__lego","ghost__mc","golem__lego","golem__mc","croc__lego","croc__mc","bat__lego","bat__mc","boss__lego","boss__mc"],"cars":["f1-red","monster-truck","police-interceptor","thunder-bolt","cyber-drift","golden-gt","dino-buggy","space-rover","shark-jet","phoenix","bullet-express","night-panther","excavator","ice-rally","jade-dragon"],"gems":["diamond-crystal","emerald-block","ruby-heart","gold-crown","amethyst-cluster","amber-fossil","treasure-chest","nether-star","sea-pearl","moon-sapphire","phoenix-plume","dragon-egg","compass","ice-hourglass","star-wand"]};
  const alphabet="0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  function check(str){
    let n=7;
    for(const c of str)n=(n*37+alphabet.indexOf(c))%997;
    return alphabet[n>>5]+alphabet[n%32];
  }
  function copyCode(){
    let i=0, bits=0, out='';
    const data=snapshot();
    for(const [wing,ids] of Object.entries(portable)){
      for(const id of ids){
        if(id in data[wing])bits|=1<<i;
        if(++i===5){out+=alphabet[bits];i=bits=0}
      }
    }
    if(i)out+=alphabet[bits];
    return 'MK2-'+(out+check(out)).match(/.{1,4}/g).join('-');
  }
  function restore(code){
    const input=String(code).toUpperCase().replace(/[\s-]/g,'');
    const raw=input.slice(3,-2);
    const legacy=input.startsWith('MK1');
    if((!legacy&&!input.startsWith('MK2'))||raw.length!==(legacy?18:20)||[...raw].some(c=>!alphabet.includes(c))||
       check(raw)!==input.slice(-2)||(legacy&&alphabet.indexOf(raw[17])>1))throw Error('收藏码有误，请检查后重试。');
    const data={};
    let bit=0;
    for(const [wing,ids] of Object.entries(portable)){
      data[wing]={};
      const list=legacy&&(wing==="cars"||wing==="gems")?ids.slice(0,8):ids;
      for(const id of list){
        if(alphabet.indexOf(raw[Math.floor(bit/5)]) & (1<<(bit%5)))data[wing][id]='';
        bit++;
      }
    }
    return merge(data);
  }
  function panel(){
    if(isTestProfile())return '';
    return `<div class="setting-row-col family"><div class="setting-label">家长 · 收藏搬家</div>
      <div class="setting-hint">在有收藏的手机复制收藏码，再到另一台手机导入。只合并藏品，保留两边已有的收藏。金币和答题记录留在原设备。</div>
      <div class="family-buttons"><button data-family="copy">复制收藏码</button><button data-family="paste">导入收藏码</button></div>
      <div role="status" id="portableNote"></div><div id="syncPanel"></div></div>`;
  }
  function paint(){
    const box=el('syncPanel');
    if(!box || isTestProfile())return;
    box.innerHTML=`<div class="setting-hint" id="syncStatus"></div>`;
    el('syncStatus').textContent=[status,writeStatus].filter(Boolean).join(' · ');
    if(!client)return;
    const actions=active?'<button data-family="refresh">合并收藏</button><button data-family="signout">退出登录</button>':
      loggedIn?'<button data-family="signout">退出登录</button>':
      '<button data-family="login">家长登录</button>';
    box.insertAdjacentHTML('beforeend',`<div class="family-buttons">${actions}</div>
      <div class="setting-hint">家长账号登录后合并收藏。开启写回后，只勾选已学习且达标的项目，英文须整组达标。不会取消 Notion 的勾选。</div>
      <div class="family-buttons"><button data-family="notion" ${!active&&!store.prefs.writeMastery?'disabled':''}>${store.prefs.writeMastery?'关闭':'开启'} Notion 自动写回</button></div>`);
  }
  function pending(){
    const result=[];
    for(const item of [...GAME_DATA.zh.chars,...GAME_DATA.en.words]){
      const st=store.masteryStats[item.id];
      if(!item.learned||item.mastered||st?.policy!==2||st.streak!==5||st.parentStatus!=='confirmed')continue;
      if(item.themeKey && !GAME_DATA.en.words.filter(x=>x.themeKey===item.themeKey).every(x=>{
        const entry=store.masteryStats[x.id];
        return entry?.policy===2&&entry.streak===5&&entry.parentStatus==='confirmed';
      }))continue;
      result.push({value:item.char||item.word,rounds:5});
    }
    return result;
  }
  async function sync(){
    if(!active||!client||isTestProfile())return;
    if(busy){queued=true;return}
    busy=true;
    const id=epoch;
    const valid=()=>id===epoch&&active&&!isTestProfile();
    try {
      status='正在合并收藏';paint();
      try{
        const data=await client.syncFlashcards('album',{profile:'kid',album:snapshot()});
        if(!valid())return;
        if(!data?.ok||!data.album)throw Error();
        merge(data.album);
        status=`收藏已同步 · ${getTotalMuseumUnlocked()} 件`;
      }catch(err){
        if(!valid())return;
        status=err.status===404?'云端接口待更新，可先用收藏码':'收藏已保留在本机，联网后重试';
        if(err.status===404)return;
      }
      if(!store.prefs.writeMastery)return;
      const results=pending();
      if(!results.length){writeStatus='没有待写回的项目';return}
      writeStatus='正在核对已掌握';paint();
      try{
        const res=await client.syncFlashcards('mastery',{policy:2,profile:'kid',results});
        if(!valid()||!store.prefs.writeMastery)return;
        if(!res?.ok||!Array.isArray(res.done))throw Error();
        for(const item of [...GAME_DATA.zh.chars,...GAME_DATA.en.words]){
          if(res.done.includes(item.char||item.word))item.mastered=true;
        }
        writeStatus=res.done.length===results.length?'已掌握已同步':'部分未匹配，请核对学习资源';
        if(el('settingsOverlay').classList.contains('open'))renderParentSettings();
      }catch{if(valid())writeStatus='已掌握仅保存在本机，待重试'}
    }finally{
      busy=false;paint();
      if(queued){queued=false;sync()}
    }
  }
  function connect(api){
    client=api;
    client.connectFlashcards(state=>{
      epoch++;
      active=state.authorized;
      loggedIn=state.signedIn;
      authReady=state.ready;
      status=active?'家长已登录':state.denied?'请使用家长账号':state.error|| (loggedIn?'正在核对账号':'尚未登录 · 本机收藏');
      writeStatus='';
      paint();
      if(active)sync();
    });
  }
  function load(){
    if(!available||client||loading)return;
    loading=true;
    const script=document.createElement('script');
    script.src='../shared/notion-sync.js?flashcards=1';
    script.onload=async()=>{
      const api=window.GaryNotionSync;
      try{
        const features=api && await fetchJsonQuiet(api.API_BASE+'/health',9000);
        if(features?.flashcardSync && api?.connectFlashcards)connect(api);
        else status=features?'云端接口待更新，可先用收藏码':'暂时连不上云端，可用收藏码';
      }finally{loading=false;paint()}
    };
    script.onerror=()=>{loading=false;status='离线模式 · 可用收藏码';paint()};
    document.head.appendChild(script);
  }
  async function act(action){
    if(isTestProfile())return;
    if(action==='copy'){
      const code=copyCode();
      try{await navigator.clipboard.writeText(code);el('portableNote').textContent='已复制 '+code}
      catch{window.prompt('复制收藏码',code)}
    }else if(action==='paste'){
      const code=window.prompt('粘贴另一个设备的收藏码。不会覆盖现有藏品。');
      if(!code)return;
      try{el('portableNote').textContent='已合并，新增 '+restore(code)+' 件。';sync()}
      catch{el('portableNote').textContent='收藏码有误，请检查后重试。'}
    }else if(action==='login'){
      if(!client||!authReady){status='正在载入登录组件，稍后再点';paint();load();return}
      await client.signIn();
    }else if(action==='signout'){
      await client.signOut();
    }else if(action==='refresh')sync();
    else if(action==='notion'){
      if(store.prefs.writeMastery){store.prefs.writeMastery=false;saveStore();writeStatus='';paint()}
      else if(active)openMathLockForAction('enableNotion');
    }
  }
  function reset(){
    epoch++;
    writeStatus='';
    if(!isTestProfile()&&active)sync();
  }
  function bind(){
    el('settingsBody').addEventListener('click',e=>{
      const button=e.target.closest('[data-family]');
      if(button)act(button.dataset.family);
    });
    window.addEventListener('online',()=>client?sync():load());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)(client?sync():load())});
    load();
  }
  return {bind,reset,paint,panel,sync};
})();
