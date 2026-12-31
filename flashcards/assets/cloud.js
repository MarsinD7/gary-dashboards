/* Vol.15 · 家庭设备只能读写儿童进度，不能审批收藏、兑换金币或管理其他设备。 */
const cloudGame=(()=>{
  const api='https://garykoo-sync.cloud.run/api/island/';
  let parent,owner=false,known=false,enabled=false,ready=false,started=false,busy=false,syncing;
  let message='',status='',screen='home',info=null,invite='',timer,lastCheck=0,serial=0,loginNote='';
  const linked=()=>!isTestProfile()&&store.cloudLink;
  const copy=x=>JSON.parse(JSON.stringify(x));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const safe=()=>!isTestProfile()&&lastSave.has(STORAGE_KEY)&&el('saveWarning').hidden;
  const open=()=>el('cloudOverlay').classList.contains('open');
  const home=()=>el('startOverlay').classList.contains('open');
  const badge=()=>linked()?(status||'云存档'):'云存档';
  const asError=(status)=>Object.assign(Error('存档请求失败'),{status});
  function readLink(link){
    if(!link)return null;
    if(!/^[\w-]{43}$/.test(link.secret)||!link.base||!link.wins||!Number.isInteger(link.epoch))throw Error('云存档信息不完整');
    return link;
  }
  function progress(data){
    const {stamps:s,voyage:v}=data;
    return '已点亮 '+v.cleared+' / 40　印章 '+(s.finished===getTodayKey()?3:s.days.length)+' / 3';
  }
  // Only game data. Never include the device key, family album, parent approvals, preferences or cached lessons.
  function project(data=store){
    const {voyage:v,math:m}=data;
    const stats=Object.fromEntries(Object.entries(data.masteryStats).filter(([,x])=>x?.policy===2).map(([k,x])=>{
      const {glueApproved,...item}=x;
      return [k,item];
    }));
    return copy({stars:data.stars,hero:data.prefs.hero||0,car:data.equippedCarId,gem:data.equippedGemId,
      voyage:{buddy:v.buddy,build:v.build,storm:v.storm,pets:v.pets,pet:v.pet},
      math:{day:m.day,played:m.played,badges:m.badges,worn:m.worn,skills:m.skills},
      masteryStats:stats,mistakes:data.mistakes,weakItems:data.weakItems,story:data.story,awake:data.awake});
  }
  function initial(){
    const data=project();
    Object.assign(data.voyage,{cleared:store.voyage.cleared,clearedOn:store.voyage.clearedOn});
    return {...data,coins:store.coins,stamps:copy(store.stamps)};
  }
  function commit(draft){
    if(!safe()||!saveStore(draft))throw asError(507);
    Object.assign(store,draft);
  }
  function credit(draft,result,packet){
    let show;
    for(const key of result.accepted||[]){
      const [day,lang]=key.split('/');
      const card=packet?.prizes[day]?.[lang]?.card;
      if(!keepCard(draft,card))continue;
      if(session.prize?.id===card.id&&session.prize.date===card.date)show=card;
    }
    return show;
  }
  function reveal(card){
    if(!card)return;
    session.newCard=true;
    if(!el('celebrateOverlay').classList.contains('open'))return;
    el('winFlip').hidden=false;
    el('winFlip').textContent='★ 新收藏已点亮';
    el('celebrateSub').textContent='收藏点亮啦，翻过来看看吧！';
    if(card.wing==='monsters')el('btnRecruit').hidden=false;
  }
  function syncProtectedProgress(result){
    if(result?.notionProgress && typeof applyProtectedNotionProgress==='function'){
      applyProtectedNotionProgress(result.notionProgress,'家庭云同步');
    }
  }
  function apply(result,link){
    const state=result.state,draft=copy(store);
    if(!state?.voyage||!Number.isSafeInteger(state.voyage.cleared)||!state.stamps?.subjects||
       !Array.isArray(state.stamps.days)||!Number.isSafeInteger(state.coins)||!Number.isSafeInteger(state.stars)||
       !Number.isSafeInteger(result.epoch)||!Number.isSafeInteger(result.rev))throw asError(409);
    const previous=store.cloudLink;
    if(!previous||previous.epoch!==result.epoch||previous.device!==link.device)draft.continueAt={};
    else if(result.rev<previous.rev||result.epoch<previous.epoch||
      (state.voyage.cleared===0&&store.voyage.cleared>0&&state.stamps.days.length===0&&state.stars===0))throw asError(409);
    const {stamps,coins,stars,weakItems,mistakes,masteryStats}=state;
    // Local parent confirmation of glue words stays local.
    for(const [key,item] of Object.entries(masteryStats)){
      if(item.streak===5&&store.masteryStats[key]?.glueApproved)item.glueApproved=true;
    }
    Object.assign(draft,{coins,stars,weakItems,mistakes,masteryStats,stamps:stampState(stamps),
      voyage:voyageState(state.voyage),math:mathState({...store.math,...state.math}),
      awake:awakeState(state.awake),story:storyState(state.story),dayOneApplied:true});
    draft.prefs.hero=state.hero;
    // Only the existing parent-approved album can add regular collectibles.
    const card=credit(draft,result,link.packet);
    family.includeApproved(draft,result.album);
    if(!state.car||draft.unlockedCars.includes(state.car))draft.equippedCarId=state.car;
    if(!state.gem||draft.unlockedGems.includes(state.gem))draft.equippedGemId=state.gem;
    draft.cloudLink={secret:link.secret,device:link.device,own:link.own,epoch:result.epoch,
      rev:result.rev,seq:result.seq||0,base:project(draft),wins:{},prizes:{}};
    commit(draft);
    syncProtectedProgress(result);
    reveal(card);
    if(home()){
      paintStamps();
      if(el('voyageOverlay').classList.contains('open') && el('voyageSheet').dataset.room==='map'){
        selectedGate=todaysQuest().stage;drawMap();
      }
    }
    if(el('chestOverlay').classList.contains('open'))renderChestModal(false);
  }
  async function request(path,body,key){
    const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),14000);
    try{
      const r=await fetch(api+path,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:ctrl.signal,
        headers:{'Content-Type':'application/json',...(key?{Authorization:'Island '+key}:{})},
        body:JSON.stringify(body)});
      if(!r.ok)throw asError(r.status);
      const result=await r.json();
      if(!result.ok)throw asError(503);
      return result;
    }finally{clearTimeout(timeout)}
  }
  function win(day,id,level,award){
    const l=linked();
    if(!l)return;
    const row=l.wins[day]??={};
    if(row[id])return;
    row[id]=level;
    (l.prizes[day]??={})[id]=copy(award);
  }
  function dirty(l,data){
    return !!l.packet||Object.keys(l.wins).length>0||!same(data,l.base);
  }
  function flash(label,text){
    status=label;
    const btn=el('homeCloud');
    btn.hidden=isTestProfile();
    btn.textContent=badge();
    if(text!==undefined)message=text;
    if(open()&&el('cloudStatus'))el('cloudStatus').textContent=message;
    if(open()&&el('cloudProgress'))el('cloudProgress').textContent=progress(store);
  }
  function queue(delay=1400){
    clearTimeout(timer);
    if(!started||!linked()||busy)return;
    timer=setTimeout(()=>flush(),delay);
  }
  function saved(){
    if(!started||!linked()||busy||syncing)return;
    if(dirty(linked(),project())){
      flash('待同步');
      queue();
    }
  }
  async function exchange(force){
    const l=linked(),version=serial;
    if(!l||!safe())return false;
    if(!navigator.onLine)throw asError(0);
    const local=project();
    if(!l.packet&&dirty(l,local)){
      // Durable outbox and sequence are saved together. Retries reuse the original request.
      const packet={after:local,wins:l.wins,prizes:l.prizes,request:crypto.randomUUID()};
      const draft={...store,cloudLink:{...l,packet,wins:{},prizes:{}}};
      commit(draft);
    }
    const link=linked(),packet=link.packet;
    if(!packet && !force && !home())return true;
    const data=packet?{op:'sync',seq:link.seq+1,before:link.base,...packet}:
      {op:'get',rev:link.rev,album:force};
    flash('同步中');
    const result=await request('play',{...data,epoch:link.epoch},link.secret);
    if(version!==serial||!safe()||linked()!==link)return false;
    lastCheck=Date.now();
    const changed=!same(project(),packet?.after||local)||Object.keys(link.wins).length>0;
    if(result.restored){
      if(!home()) {flash('回首页同步','家长已恢复备份，回首页后读取。');return false}
      backupLocal('island_before_restore_v1');
      apply(result,link);
      flash('已同步','家长已恢复云存档。本机旧进度已保留在备份里。');
      return true;
    }
    if(changed||!home()){
      if(packet){
        const draft=copy(store);
        const card=credit(draft,result,packet);
        draft.cloudLink={...link,seq:result.seq,rev:0,base:packet.after,packet:null};
        commit(draft);
        reveal(card);
      }
      syncProtectedProgress(result);
      if(changed){queue(250);flash('待同步');return false}
    }else if(!result.unchanged)apply(result,link);
    else syncProtectedProgress(result);
    const count=packet&&Object.values(packet.wins).reduce((n,row)=>n+Object.keys(row).length,0);
    flash('已同步',count>result.accepted?.length?'重复通关按练习处理，每科只保留一次首胜。':'已同步 · 关卡和印章都保存好了');
    return true;
  }
  function flush(force=false){
    if(syncing)return syncing;
    if(!linked()||!safe())return Promise.resolve(false);
    clearTimeout(timer);
    // Defer execution so a write of the outbox itself cannot schedule another upload.
    syncing=Promise.resolve().then(()=>exchange(force)).catch(err=>{
      if(!linked())return false;
      if(err.status===401){
        flash('授权失效','本机授权已解除，进度留在本机。请先断开，再向爸爸要新邀请码。');
      }else if(err.status===409)flash('请刷新','其他页面正在保存。请关闭多余的游戏页面，重新打开。');
      else if(err.status===400)flash('待同步','请核对手机日期和时间，进度仍在本机。');
      else if(err.status===507)flash('待同步','本机暂时无法保存。请查看下方提示。');
      else flash('待同步','暂时连不上，进度已留在本机。联网后会自动重试。');
      return false;
    }).finally(()=>{syncing=null});
    return syncing;
  }
  function backupLocal(name='island_before_link_v1'){
    const {cloudLink,...local}=store;
    try{localStorage.setItem(name,JSON.stringify(local))}
    catch{throw asError(507)}
  }
  function profile(){
    ++serial;
    clearTimeout(timer);
    if(open())close();
    flash('', '');
    if(linked())queue(100);
  }
  function auth(api,state,available){
    parent=api;owner=state.authorized===true;ready=state.ready;
    known=true;enabled=available&&typeof api?.islandParent==='function';
    loginNote=state.denied?'请用爸爸的账号登录。':state.error?'登录未完成，请检查网络或重试。':state.signedIn&&!owner?'正在核对家长账号…':'';
    if(!owner){info=null;invite=''}
    if(open()&&!busy&&screen!=='home')render();
  }


  const button=(k,t,c='')=>`<button type="button" data-cloud="${k}" class="${c}">${t}</button>`;
  function render(){
    const l=linked(),parts=[];
    if(screen==='home'){
      if(l){
        parts.push(`<b class="cloud-kind">${l.own?'爸爸的手机':'家庭设备'} · ${l.device.slice(-4)}</b>`,
          button('sync','立即同步','blue'),button('map','继续冒险 ›','green'));
        if(l.own)parts.push(button('parent','爸爸管理设备与备份'));
        parts.push(button('leave','断开本机','quiet'));
      }else{
        parts.push('<label for="islandCode">第一次用这台手机</label>',
          '<input id="islandCode" type="text" autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="24" placeholder="输入爸爸发的邀请码">',
          button('join','接着玩','green'),'<small>只想自己玩可直接关闭。加入后可在同一浏览器接力积木岛和已开通的探险记。</small>',
          button('parent','爸爸登录 · 设置云存档','quiet'));
      }
    }else{
      if(known&&!enabled){
        parts.push('<p>暂时无法开启云存档，现有进度保留在本机。请稍后联网重试。</p>');
      }else if(!owner){
        parts.push('<p>请爸爸在原来的手机登录。公公婆婆、爷爷奶奶只用邀请码。</p>',
          loginNote?'<small>'+loginNote+'</small>':'',
          button('login',ready?'用 Google 登录':'正在准备家长登录…','blue'));
      }else if(!info)parts.push(button('status','查看云存档','blue'));
      else if(!l){
        if(!info.exists)parts.push('<p>请核对上方进度。开启后，关卡、印章、星星、学习记录和基地会存到爸爸的账号。收藏仍要单独审批。</p>',
          ...(!store.voyage.cleared?['<small>这里还没点亮第一关。若已通关，请回原手机和原浏览器建档。</small>']:[]),
          button('bind','用这台手机的进度建档','blue'));
        else parts.push(`<p>云端已点亮 ${info.cleared} / 40。连接后使用云端进度，本机原档会单独备份。</p>`,
          button('bind','取回云存档','blue'));
      }else if(info.exists){
        parts.push(button('invite','生成家庭邀请码','blue'));
        if(invite)parts.push(`<strong class="invite-text">${invite}</strong>`,button('copy','复制邀请码'),
          '<small>一台手机一个码，10 分钟内限用一次。家人用完再生成下一个。</small>');
        parts.push('<h3>已授权设备</h3>');
        for(const d of info.devices){
          const label=d.id===l.device?'这台手机':d.own?'爸爸的手机':'家庭设备';
          const time=new Date(d.created+28800000).toISOString().slice(5,16).replace('T',' ');
          parts.push(`<div class="cloud-row"><span>${label}<small>${time} · ${d.id.slice(-4)}</small></span>${d.id===l.device?'':button('revoke-'+d.id,'解除')}</div>`);
        }
        const a=info.story;
        if(a){
          parts.push('<h3>小小探险记 · 家庭接力</h3>',
            '<small>共用上方已授权设备。探险进度和备份独立保存，不影响积木岛的关卡和奖励。</small>');
          if(a.enabled){
            parts.push('<b>已开启 · 探索 '+a.started+' 个世界 · '+a.prizes+' 件纪念品</b>',
              '<small>请先在原手机打开探险记，点「家庭存档」。其他手机再接着玩。</small>',
              button('expedition','打开探险记','blue'),
              button('storyPause','暂停探险接力','quiet'));
            if(a.days.length)parts.push('<details><summary>探险记备份 · 最近 '+a.days.length+' 个存档日</summary>'+
              [...a.days].reverse().map(day=>'<div class="cloud-row">'+day+button('storyRestore-'+day,'恢复')+'</div>').join('')+'</details>');
          }else parts.push(button('storyOpen','开启探险接力','green'));
        }else parts.push('<small>探险记暂用本机档，家庭接力服务尚未就绪。</small>');
        if(info.pending)parts.push(button('claim','确认已发 1 枚实体金币','gold'));
        parts.push(`<details><summary>每日备份 · 最近 ${info.days.length} 个存档日</summary>${[...info.days].reverse().map(d=>
          `<div class="cloud-row">${d}${button('restore-'+d,'恢复')}</div>`).join('')}</details>`);
      }
      if(owner)parts.push(button('logout','退出家长登录','quiet'));
      parts.push(button('back','返回'));
    }
    el('cloudActions').innerHTML=parts.join('');
    el('cloudTitle').textContent=screen==='home'?'毛裤的云存档':'家长管理';
    flash(status);
    disable(busy);
  }
  function disable(state){
    for(const btn of el('cloudOverlay').querySelectorAll('button,input'))
      btn.disabled=state||btn.dataset.cloud==='login'&&!ready;
    el('cloudClose').disabled=false;
  }
  function close(){
    hidePanel('cloudOverlay');
    el('cloudActions').replaceChildren();
    info=null;invite='';screen='home';
  }
  function show(page='home'){
    if(isTestProfile())return;
    screen=page;
    openPanel('cloudOverlay');
    if(!linked())message='只在本机保存';
    render();
    if(page==='parent'&&owner&&enabled)action('status');
    else if(linked())flush(true);
  }
  async function manage(body){
    if(!owner||!parent?.islandParent)throw asError(403);
    const result=await parent.islandParent(body);
    if(!owner||isTestProfile()||!result.ok)throw asError(403);
    return result;
  }
  function problem(err,key){
    if(err.status===507)return '请先检查本机存储空间，保留原来的进度。';
    if(key==='join'&&err.status===401)return '邀请码已使用或过期，请爸爸重新生成。';
    if(err.status===409)return '云端已有新进度，请刷新云存档后再试。';
    if(err.status===403||err.status===401)return '请退出家长登录，再用爸爸的账号登录。';
    return '暂时连不上云存档，请检查网络后再试。';
  }
  async function action(key){
    if(isTestProfile()||busy)return;
    const l=linked(),version=serial;
    if(key==='close')return close();
    if(key==='map'){close();openVoyage();return}
    if(key==='back')return show();
    if(key==='parent')return show('parent');
    if(key==='login')return parent?.signIn();
    if(key==='logout')return parent?.signOut();
    if(key==='copy'){
      try{await navigator.clipboard.writeText(invite);flash(status,'邀请码已复制，只发给家人。')}
      catch{window.prompt('长按复制邀请码',invite)}
      return;
    }
    if(key==='expedition')return window.open('../play/explore/','_blank','noopener');
    if(key==='sync')return flush(true);
    if(key==='join'||key==='bind'){
      if(!safe()||l||!home())return flash(status,'请从首页打开云存档。');
    }
    busy=true;disable(true);
    try{
      if(syncing)await syncing;
      if(version!==serial||!open()||isTestProfile())return;
      if(key==='join'||key==='bind'){
        const code=el('islandCode')?.value.toUpperCase().replace(/[\s-]/g,'');
        if(key==='join'&&!/^[A-HJ-NP-Z2-9]{12}$/.test(code))return flash(status,'请输入爸爸发的 12 位邀请码。');
        if(key==='join'&&(store.voyage.cleared||store.stars||store.coins||store.stamps.date)&&
            !window.confirm('本机已有进度，将先备份本机，再取回爸爸的云存档。继续吗？'))return;
        if(key==='bind'&&!info)return;
        if(key==='bind'&&!info.exists&&!store.voyage.cleared&&!window.confirm('这台手机的地图是 0 / 40。确定要用这份进度建档吗？'))return;
        backupLocal();
        const before=initial();
        const result=key==='join'?await request('join',{code}):
          await manage({op:'bind',...(!info.exists?{seed:before}:{})});
        if(version!==serial||!home()||!same(initial(),before))throw asError(409);
        apply(result,result);
        lastCheck=Date.now();
        flash('已同步','已同步 · 可以接着玩了');
        resetLanguageRounds();
        resetCurrentGameProgress();
        if(key==='join'){close();openVoyage();return}
        info=await manage({op:'status'});
      }else if(key==='leave'){
        if(!l||!window.confirm(l.own?'断开后停止同步，进度会保留在本机。确定断开吗？':'断开后，本机回到加入前的存档。请先同步进度。确定断开吗？'))return;
        if(dirty(l,project())&&status!=='授权失效'&&!await flush(true))return;
        const original=!l.own&&JSON.parse(localStorage.getItem('island_before_link_v1')||'null');
        if(!l.own&&!original)throw asError(507);
        try{await request('play',{op:'leave'},l.secret)}catch(err){if(err.status!==401)throw err}
        if(version!==serial)return;
        if(original){
          if(!saveStore(original))throw asError(507);
          location.reload();
          return;
        }
        commit({...store,cloudLink:null});flash('','已断开，进度保留在本机。');
      }else if(key==='status')info=await manage({op:'status'});
      else if(key==='invite'){
        if(!await flush(true))return;
        const r=await manage({op:'invite'});
        invite=r.code.match(/.{4}/g).join('-');
      }else if(key==='storyOpen'||key==='storyPause'||key.startsWith('storyRestore-')){
        if(!owner||!l?.own||!info?.story)return;
        const [op,...date]=key.split('-'),day=date.join('-');
        const warning=op==='storyOpen'?'允许已授权的家庭设备接力小小探险记？只同步故事位置、选择和纪念品。':
          op==='storyPause'?'暂停所有设备的探险接力？已有云档保留，各手机可以继续本机游玩。':
          '只恢复探险记 '+day+' 的进度？其他手机之前的离线进度将不会自动上传。积木岛存档保持原样。';
        if(!window.confirm(warning))return;
        info=await manage({op,day,storyRev:info.story.rev});
        flash(status,op==='storyOpen'?'已开启探险接力。':op==='storyPause'?'已暂停探险接力。':'已恢复探险记备份。');
      }else if(key.startsWith('revoke-')){
        if(!window.confirm('解除这台手机的授权？它将无法再读写两款游戏的云存档。已下载的离线副本不会被远程擦除。'))return;
        await manage({op:'revoke',device:key.slice(7)});
        info=await manage({op:'status'});
        flash(status,'已解除设备授权。');
      }else if(key.startsWith('restore-')){
        const day=key.slice(8);
        if(!window.confirm('恢复 '+day+' 的云存档？所有已授权手机将使用这份进度，旧的离线进度不再合并。已经兑换的金币保留。'))return;
        if(!await flush(true))return;
        await manage({op:'restore',rev:info.rev,day});
        info=await manage({op:'status'});
        invite='';await flush(true);
      }else if(key==='claim'){
        if(!window.confirm('毛裤已经拿到 1 枚实体金币了吗？'))return;
        await claim();
        info=await manage({op:'status'});
      }
      if(open())render();
    }catch(err){
      flash(status,problem(err,key));
      if(err.status===409&&owner){info=null;if(open())render()}
    }finally{
      busy=false;disable(false);
      if(linked()&&dirty(linked(),project()))queue(2500);
    }
  }
  async function claim(){
    if(!home()||!owner||!linked()?.own)throw asError(403);
    if(!await flush(true))throw asError(409);
    if(!store.stamps.pending)throw asError(409);
    await manage({op:'claim',coins:store.coins,rev:linked().rev});
    if(!await flush(true))throw asError(409);
  }
  async function redeem(){
    el('btnDoRedeem').disabled=true;
    try{
      await claim();
      renderChestModal(true);renderShellChrome();SoundFX.coin();Confetti.launch(true,100);
    }catch(err){window.alert(problem(err,'claim'))}
    finally{el('btnDoRedeem').disabled=false}
  }
  function bind(){
    started=true;
    el('homeCloud').onclick=()=>show();
    el('cloudClose').onclick=()=>{if(!busy)close()};
    el('cloudActions').onclick=e=>{
      const btn=e.target.closest('[data-cloud]');
      if(btn)action(btn.dataset.cloud);
    };
    const wake=()=>{if(!document.hidden&&linked()&&home()&&!busy)flush(true)};
    window.addEventListener('online',()=>{if(linked()&&!busy)flush(home())});
    window.addEventListener('pageshow',wake);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){if(linked()&&!busy)flush()}
      else wake();
    });
    setInterval(()=>{
      if(document.hidden||!linked()||busy||!navigator.onLine)return;
      if(dirty(linked(),project())||(home()&&Date.now()-lastCheck>45000))flush();
    },30000);
    profile();
    if(location.hash==='#family'){
      if(isTestProfile())flash('','请先退出家长测试模式。');
      else show();
    }
  }
  return {bind,auth,win,readLink,profile,linked,saved,flush,show,redeem,active:()=>started&&!!linked(),canClaim:()=>home()&&owner&&linked()?.own};
})();
