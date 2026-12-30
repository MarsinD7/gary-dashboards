// Collection approvals are separate from the optional game save.
// An import code is a list of candidates, never proof of approval.
const family = (() => {
  const available = location.hostname==='marsind7.github.io' && !window.islandFiles;
  let client, loading=false, ready=false, signedIn=false, owner=false, cloud=false, saves=false;
  let approved=null, review=null, epoch=0, status='本机收藏';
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
  function includeApproved(target,data){
    if(isTestProfile())return 0;
    let added=0;
    for(const [wing,[items,owned,dates]] of Object.entries(albums(target))){
      for(const {id} of items){
        const date=data?.[wing]?.[id];
        if(typeof date!=='string'||(date&&!/^\d\d-\d\d$/.test(date)))continue;
        if(!owned.includes(id)){owned.push(id);added++}
        if(!dates[id]&&date)dates[id]=date;
      }
    }
    return added;
  }
  function merge(data){
    const added=includeApproved(store,data);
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
  function decode(code){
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
    return data;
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
  // Glue words have no Notion lesson IDs. Keep this review local to this profile.
  function pendingGlue(){
    return GAME_DATA.en.glueWords.filter(item=>{
      const st=store.masteryStats[item.id];
      return st?.policy===2 && st.streak===5 && st.parentStatus==='confirmed' && !st.glueApproved;
    });
  }
  function panel(){
    if(isTestProfile())return '';
    return `<div class="setting-row-col family">
      <div class="setting-label">家长 · 收藏审核</div>
      <div class="setting-hint">首页用邀请码接力。首胜收藏点亮后，可复制收藏码给家长审核。收藏码不含星星、印章、金币和学习记录。请只在家长自己的设备上登录。</div>
      <div class="family-buttons"><button data-family="copy">复制收藏码</button><button data-family="paste">预览收藏码</button></div>
      <div role="status" id="portableNote"></div><div id="syncPanel"></div></div>`;
  }
  function note(msg){
    if(el('portableNote'))el('portableNote').textContent=msg;
  }
  function candidates(data,known){
    const list=[];
    for(const [wing,[items,,,group]] of Object.entries(albums())){
      for(const item of items){
        if(!Object.hasOwn(data[wing],item.id)||Object.hasOwn(known?.[wing]||{},item.id))continue;
        const style=item.style?(item.style==='mc'?' · 像素方块':' · 凸点拼装'):'';
        list.push({wing,id:item.id,date:data[wing][item.id],name:item.zhName,group:group+style});
      }
    }
    return list;
  }
  function paint(){
    const box=el('syncPanel');
    if(!box || isTestProfile())return;
    box.innerHTML='<div id="syncStatus" role="status"></div>';
    el('syncStatus').textContent=status;
    if(!client)return;
    const actions=[];
    if(!signedIn)actions.push(['login','家长登录']);
    const glueCount=owner && pendingGlue().length;
    if(glueCount)actions.push(['glue','审核胶水词 · '+glueCount]);
    if(owner&&cloud){
      if(approved){
        actions.push(['localReview','审核本机收藏 · '+candidates(snapshot(),approved).length]);
        actions.push(['mastery','审核已掌握 · '+pending().length]);
      }
      actions.push(['refresh','取回主账号收藏']);
    }
    if(signedIn)actions.push(['signout','退出登录']);
    const tip=cloud?'批准的藏品同步到主账号和 Notion「毛裤的收藏册」。课内字词单独审批后写回「学习资源」。胶水词仅在本机确认。':
      '云端审核服务待更新。家长验证后只能导入本机，不会上传或写回 Notion。';
    box.insertAdjacentHTML('beforeend',`<div class="family-buttons">${actions.map(([key,title])=>
      `<button data-family="${key}" ${!ready?'disabled':''}>${title}</button>`).join('')}</div><div class="setting-hint">${tip}</div>`);
  }
  function closeReview(){
    review=null;
    el('reviewCancel').disabled=false;
    hidePanel('reviewOverlay');
    el('reviewItems').replaceChildren();
  }
  function markSelection(){
    if(!review)return;
    const n=el('reviewItems').querySelectorAll('input:checked').length;
    const btn=el('approveSelection');
    const waiting=review.kind!=='glue'&&cloud&&!approved;
    btn.disabled=!n||!owner||review.busy||waiting;
    const labels={glue:'本机确认掌握',local:'验证并导入本机',mastery:'批准写入 Notion',album:'批准收录'};
    btn.textContent=review.busy?'正在验证并保存…':!owner?'请先登录家长账号':waiting?'请先取回收藏':
      labels[review.kind]+` · ${n}`;
    el('reviewAll').textContent=n===review.items.length?'清空选择':'全选';
    el('reviewAll').disabled=review.busy;
    for(const input of el('reviewItems').querySelectorAll('input'))input.disabled=review.busy;
  }
  function openReview(action,data){
    const glue=action==='glue';
    const mastery=action==='mastery'||glue;
    const kind=glue?'glue':mastery?'mastery':cloud?'album':'local';
    const items=glue?pendingGlue():mastery?pending():candidates(data,cloud?approved:snapshot());
    if(!items.length){note(mastery?'没有需要写回的达标字词。':'没有新增藏品。');return}
    if(!glue)++epoch; // Ignore album reads that began before an album selection.
    review={kind,items,busy:false};
    el('reviewHeading').textContent=glue?'审核胶水词':mastery?'审核已掌握':action==='paste'?'审核收藏码':'审核本机收藏';
    el('reviewHint').textContent=glue?'这些词已连续 5 轮进阶独立答对。家长确认后只记在本机，不写入 Notion。':mastery?
      '只勾选同意写回的字词。每项需通过 5 轮进阶，英文主题和多字卡需整组勾选。':
      cloud?'选中的藏品会加入主账号和 Notion「毛裤的收藏册」。请核对后用家长账号验证。':'当前仅可导入本机。不会上传主账号或写入 Notion。';
    const list=el('reviewItems');
    list.replaceChildren();
    items.forEach((item,i)=>{
      const row=document.createElement('label');
      const toggle=document.createElement('input');
      toggle.type='checkbox';toggle.value=i;
      const title=document.createElement('span');
      title.textContent=glue?item.word+' · '+item.zh:mastery?item.value:item.name;
      if(!mastery){
        const icon=document.createElement('span');
        icon.className='review-icon';
        icon.innerHTML=collectionArt(item.wing,item.id);
        const small=document.createElement('small');
        small.textContent=item.group+(item.date?' · '+item.date:'');
        title.append(small);
        row.append(icon);
      }
      row.append(title,toggle);list.append(row);
    });
    markSelection();
    openPanel('reviewOverlay');
    list.scrollTop=0;
  }
  async function approve(){
    const r=review;
    if(!r||r.busy||!owner||isTestProfile()||(r.kind!=='glue'&&cloud&&!approved))return;
    const chosen=[...el('reviewItems').querySelectorAll('input:checked')].map(x=>r.items[Number(x.value)]);
    if(!chosen.length)return;
    const body={kind:r.kind,profile:'kid',review:1};
    if(r.kind==='glue'){
      // Reauthenticate the owner using the existing local-only action. No words leave the device.
      body.kind='local';
    }else if(r.kind==='mastery'){
      body.policy=2;
      body.results=chosen;
    }else{
      body.album={};
      for(const {wing,id,date} of chosen)(body.album[wing]??={})[id]=date;
    }
    const valid=()=>review===r&&owner&&!isTestProfile();
    r.busy=true;markSelection();
    el('reviewCancel').disabled=true;
    try{
      const result=await client.approveFlashcards(body,valid);
      if(!valid())return;
      if(!result?.ok)throw Error();
      let message;
      if(r.kind==='glue'){
        if(!result.local || !chosen.every(item=>pendingGlue().includes(item)))throw Error();
        for(const item of chosen)store.masteryStats[item.id].glueApproved=true;
        saveStore();
        message='已在本机确认 '+chosen.length+' 个胶水词。';
      }else if(r.kind==='mastery'){
        if(!Array.isArray(result.done))throw Error();
        for(const item of [...GAME_DATA.zh.chars,...GAME_DATA.en.words]){
          if(result.done.includes(item.char||item.word))item.mastered=true;
        }
        message=result.done.length===chosen.length?'已写回所选字词。':'已确认 '+result.done.length+' 项，剩余请核对整组字词和已学习状态。';
      }else if(r.kind==='local'){
        if(!result.local)throw Error();
        message='已导入本机 '+merge(body.album)+' 件。尚未上传。';
      }else{
        if(!result.album)throw Error();
        applyApproved(result.album);
        message='所选藏品已加入主账号和 Notion 收藏册。';
      }
      closeReview();
      if(r.kind==='mastery'||r.kind==='glue')renderParentSettings();
      note(message);
      paint();
    }catch{
      if(valid()){
        r.busy=false;
        el('reviewCancel').disabled=false;
        el('reviewHint').textContent='尚未确认成功，请检查网络和家长账号后重试。';
        markSelection();
      }
    }
  }
  function applyApproved(album){
    approved=album;
    merge(album);
    status='主账号已收录 '+Object.values(album).reduce((n,wing)=>n+Object.keys(wing).length,0)+' 件';
  }
  async function syncProgress(){
    if(!owner||isTestProfile()||!client?.fetchFlashcardsProgress)return;
    try{
      const prog=await client.fetchFlashcardsProgress();
      if(!owner||isTestProfile())return;
      if(prog?.ok && typeof applyProtectedNotionProgress==='function'){
        applyProtectedNotionProgress(prog,'家长云同步');
      }
    }catch{
      // Keep existing local cached progress on transient Notion/network errors.
    }
  }
  async function sync(){
    if(!owner||review||isTestProfile())return;
    const id=++epoch;
    syncProgress();
    if(!cloud)return;
    try{
      const res=await client.readFlashcardAlbum();
      if(id!==epoch||review||isTestProfile())return;
      if(!res?.ok||!res.album)throw Error();
      applyApproved(res.album);
    }catch{
      if(id===epoch)status='未能取回主账号收藏，请稍后重试';
    }finally{if(id===epoch)paint()}
  }
  function reset(){
    ++epoch;
    closeReview();
    approved=null;
    if(!isTestProfile()&&owner)sync();
  }
  function connect(api){
    client=api;
    client.connectFlashcards(state=>{
      if(state.me){
        cloud=state.me.flashcardReview===1;
        saves=state.me.islandSave===1;
      }
      cloudGame.auth(client,state,saves);
      owner=state.authorized===true;
      signedIn=state.signedIn;
      ready=state.ready;
      status=owner?'管理员已登录':state.denied?'该账号不是管理员':state.error||(signedIn?'正在核对账号':'尚未登录 · 本机收藏');
      reset();paint();
    });
  }
  async function load(){
    if(!available||client||loading)return;
    loading=true;
    try{
      if(!window.GaryNotionSync)await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src='../shared/notion-sync.js?v=access4';
        script.onload=resolve;script.onerror=reject;
        document.head.appendChild(script);
      });
      const api=window.GaryNotionSync;
      const features=api && await fetchJsonQuiet(api.API_BASE+'/health',9000);
      if(!features?.ok||!api.approveFlashcards)throw Error();
      cloud=features.flashcardReview===1;
      saves=features.islandSave===undefined ? true : features.islandSave===1;
      connect(api);
    }catch{
      status='云端暂不可用 · 仅本机游玩，可以复制收藏码';
      if(typeof cloudGame!=='undefined')cloudGame.auth(null,{},false);
    }
    finally{loading=false;paint()}
  }
  async function act(action){
    if(isTestProfile())return;
    if(action==='copy'){
      const code=copyCode();
      try{await navigator.clipboard.writeText(code);note('已复制 '+code)}
      catch{window.prompt('复制收藏码',code)}
    }else if(action==='paste'){
      const code=window.prompt('粘贴收藏码预览新增藏品。家长确认前不会合并。');
      if(!code)return;
      try{openReview(action,decode(code))}
      catch{note('收藏码有误，请检查后重试。')}
    }else if(action==='login'&&ready)await client.signIn();
    else if(action==='signout')await client.signOut();
    else if(action==='refresh')sync();
    else if(action==='glue'&&owner&&pendingGlue().length)openReview('glue');
    else if(cloud&&owner&&approved){
      if(action==='localReview')openReview(action,snapshot());
      if(action==='mastery')openReview(action);
    }
  }
  function bind(){
    el('settingsBody').addEventListener('click',e=>{
      const button=e.target.closest('[data-family]');
      if(button)act(button.dataset.family);
    });
    el('reviewCancel').onclick=closeReview;
    el('reviewItems').onchange=markSelection;
    el('reviewAll').onclick=()=>{
      const toggles=[...el('reviewItems').querySelectorAll('input')];
      const check=toggles.some(item=>!item.checked);
      for(const item of toggles)item.checked=check;
      markSelection();
    };
    el('approveSelection').onclick=approve;
    window.addEventListener('online',()=>client?sync():load());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!review)(client?sync():load())});
    load();
  }
  return {bind,reset,paint,panel,sync,includeApproved};
})();
