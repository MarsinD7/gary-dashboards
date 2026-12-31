/* Adventure Island • original art, recordings and family play */
const el = id => document.getElementById(id);
const openPanel = id => el(id).classList.add('open');
const hidePanel = id => el(id).classList.remove('open');
const chinese = () => store.prefs.lang === 'zh';
const isRescue = () => getGameType() === 'rescue';
const islandUrl = file => window.islandFiles?.[file] || new URL('./assets/island/' + file,document.baseURI).href;
const voiceCache = 'maoku-island-media-v1';
const voiceKey = file => islandUrl(file).replace(/\/flashcards\/assets\/island\//,'/game-for-sheeran-koo/assets/island/');

// 首次安装尚未接管页面，先读已核对过的分包。前台请求优先于后台离线下载。
async function voiceBytes(file, wanted) {
  const url=islandUrl(file);
  for(let attempt=0;attempt<2;attempt++){
    let local;
    try{
      if(!navigator.serviceWorker?.controller && window.caches){
        local=await caches.open(voiceCache);
        const saved=await local.match(voiceKey(file));
        if(saved?.ok)return await saved.arrayBuffer();
      }
    }catch{} // 无痕窗口或空间不足时仍可在线听
    const controller=typeof AbortController==='function'?new AbortController():null;
    const timeout=controller && setTimeout(()=>controller.abort(),12000);
    try{
      const res=await fetch(url,{priority:'high',signal:controller?.signal});
      if(!res.ok) {
        const err=new Error(file);
        err.permanent=!(res.status>=500 || res.status===408);
        throw err;
      }
      const bytes=await res.arrayBuffer();
      if(local){
        const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
        const tag=Array.from(hash.slice(0,5),n=>n.toString(16).padStart(2,'0')).join('');
        if(!file.endsWith('-'+tag+'.mp3'))throw new Error(file);
        local.put(voiceKey(file),new Response(bytes,{headers:{'Content-Type':'audio/mpeg'}})).catch(()=>{});
      }
      return bytes;
    }catch(err){
      if(attempt || err.permanent || window.navigator?.onLine===false)throw err;
    }finally{clearTimeout(timeout)}
    await new Promise(resolve=>setTimeout(resolve,550));
    if(!wanted())throw new Error('已切换录音');
  }
}
const artWords = [
  'snow train cloud island mango bridge knock door rocket star shark dino robot gear clock music lava pirate gold penguin forest cake candy magic apple cart spoon cow duck fire truck rain boot splash stone droplet car sprout summer autumn winter mountain windmill clap flower bird bricks diamond wave volcano leaves beach peak storm night starfish gloves umbrella horse coin',
  'fox scarf sled ticket tunnel panda box owl nest swing feather whale',
  'turtle coral ship pearl egg dig fossil camp fern screw drone switch',
  'oil guitar drum ball band toy bug crystal trophy rope ladder monkey',
  'slide basket stairs bed tank exit garden water bubble pour drop mix',
  'full driver helmet tire wheel engine cave map coal compass artist baker',
  'chef doctor teacher rover crater suit Earth Mars cat dog fish book',
  'sun moon frog lion kite dolphin airplane brick window torch chest ice'
].join(' ').split(' ');
const zhArt = Object.fromEntries('🪨stone 💎diamond 🍎apple 🌊wave 🔑knock 🚪door 🌋volcano 🚂train 🚗car 🚒truck 🍃leaves 🌱sprout 🍉summer 🏖️beach 🍁autumn 🍂leaves ⛄winter ❄️snow ⛰️mountain 🏔️peak 🎡windmill 💨leaves ☁️cloud ⛈️storm 🌌night 🌟starfish 🌉bridge 🪵bridge 👏clap 🧤gloves ☂️umbrella 🥾boot 🌸flower 🐦bird 🕊️bird 🧱bricks 🎠horse 💧droplet 🔥train 🌧️rain'.split(' ').map(s=>s.split(/(?=[a-z]+$)/u)).map(a=>[a[0],a.slice(1).join('')]));
function tileFrame(sheet, i) {
  const cols = /^(cars|gems)/.test(sheet) ? 3 : 4;
  const row=Math.floor(i/cols);
  let posX=i%cols*100/(cols-1), posY=row*50, clip='';
  // The illustrated rows have slightly different amounts of padding.
  if(sheet==='gems'){
    posX=[0,49.3,100][i%3];
    posY=[-2.5,45.9,94.6][row];
    clip=['clip-path:inset(0 0 5% 0)','clip-path:inset(0 0 2.5% 0)',''][row];
  }
  if(sheet==='foes'){
    if(i===1)clip='clip-path:inset(0 3% 0 0)';
    if(i===4){posX=-1.3;clip='clip-path:inset(0 3% 0 0)'}
    if(i===5){posX=31.2;clip='clip-path:inset(0 0 4% 0)'}
    if(i===6){posX=65.2;clip='clip-path:inset(0 0 4% 0)'}
    if(row===2){posY=98;clip='clip-path:inset(0 0.5% 0 0.5%)'}
  }
  if(sheet==='friends'&&i===5)clip='clip-path:inset(0 0 0 4%)';
  if(sheet==='cars2'){
    posY=[0,47.5,97][row];
    posX=[0,49.7,99][i%3];
    if(i===4)clip='clip-path:inset(0 1% 0 0)';
  }
  if(sheet==='gems2'){
    posY=[0,49.5,97.5][row];
    if(row===1)clip='clip-path:inset(0 0 3% 0)';
  }
  if(sheet==='build0'&&row===2)posY=98;
  if(sheet==='build0'&&i===6)clip='clip-path:inset(0 0 4% 0)';
  if(sheet==='build0'&&i===7)clip='clip-path:inset(0 0 6% 0)';
  if(sheet==='build0'&&i===5)clip='clip-path:inset(0 0 3% 0)';
  if(sheet==='build1'&&i===6)clip='clip-path:inset(0 0 6% 0)';
  if(sheet==='build1'&&i===7)clip='clip-path:inset(0 0 5% 0)';
  if(sheet==='build1'&&i===5)clip='clip-path:inset(0 0 3% 0)';
  if(sheet==='build2'&&i===4)clip='clip-path:inset(0 0 3% 0)';
  if(sheet==='build1'&&row===2)posY=97;
  if(sheet==='build2'&&row===1)posY=49.3;
  if(sheet==='build3'&&i===11)posX=98.4;
  if(sheet==='build3'&&i===10)clip='clip-path:inset(0 6% 0 0)';
  if(sheet==='words3'&&row===1)posY=51;
  return {cols,posX,posY,clip};
}
function tile(sheet,i,cls=''){
  const {cols,posX,posY,clip}=tileFrame(sheet,i);
  return `<span aria-hidden="true" class="tile-img ${cls}" style="background-image:var(--${sheet});background-size:${cols*100}% 300%;background-position:${posX}% ${posY}%;${clip}"></span>`;
}
/* Vol.12 · 方向保持正视图，远近共用狐狸和宝箱。 */
function directionArt(word){
  if(word==='near'||word==='far'){
    return `<span aria-hidden="true" class="tile-img distance-scene ${word}">${picture('fox')}${picture('chest')}</span>`;
  }
  const angle=['up','right','down','left'].indexOf(word)*90;
  return `<svg class="tile-img" aria-hidden="true" viewBox="0 0 100 100">
    <circle cx="50" cy="51" r="46" fill="#acc7fc"/><circle cx="50" cy="48" r="45" fill="#e0f3ff"/>
    <g transform="rotate(${angle} 50 49)" stroke-linejoin="round" stroke-linecap="round">
      <path d="M50 13 87 49H65V82H35V49H13Z" fill="#094db4" stroke="#094db4" stroke-width="6"/>
      <path d="M50 11 86 46H63V77H37V46H14Z" fill="#1a96fc" stroke="#177ae0" stroke-width="4"/>
      <path d="M50 14 82 44H18Z" fill="#3ecbff"/><path d="M29 38 50 19 58 26M42 50V70" fill="none" stroke="white" stroke-width="5"/>
    </g></svg>`;
}
function picture(word, fallback='') {
  if(['up','down','left','right','near','far'].includes(word))return directionArt(word);
  const index = artWords.indexOf(word);
  return index<0 ? fallback : tile('words'+(1+Math.floor(index/12)), index%12);
}
function questionPicture(q) {
  if(q.lang==='zh') {
    const word=q.fullWord||q.fullPhrase||q.text||q.speakText;
    if(word==='小火龙')return artForSprite('mon_dragon__lego');
    if(word==='矿车')return artForSprite('build_minecart__lego');
    if(word==='蓝宝石')return picture('diamond');
    if(['大火','火光','点火把'].includes(word))return picture('fire');
    if(['小雪花','冬天到','过冬','过冬天'].includes(word))return picture('snow');
    if(['北极星','行星','看流星','流星'].includes(word))return picture('star');
    if(['夏天到','盛夏','初夏','过夏天'].includes(word))return picture('summer');
    if(['木头','木板'].includes(word))return '🪵';
    if(word==='骑木马')return picture('horse');
    if(q.char==='火') return picture('fire');
    if(q.char==='星') return picture('star');
    if(q.char==='手') return picture('clap');
    if(q.char==='木') return picture('forest');
    if(q.char==='夏') return picture('summer');
    return picture(zhArt[q.emoji],q.emoji);
  }
  return picture(q.answerWord||q.word,q.emoji);
}
function artForSprite(key,draw=tile) {
  if (key.startsWith('build_')) {
    const b = getBuildById(key.slice(6));
    const i = Math.floor(VOXEL_BUILDS.indexOf(b)/2);
    return draw('build'+((i>=12?2:0)+(b.style==='mc'?1:0)),i%12);
  }
  if (key.startsWith('mon_')) {
    const m = getMonsterById(key.slice(4));
    const i = MONSTER_SPECIES.findIndex(s=>s.speciesId===m.speciesId);
    if(m.style==='mc') {
      if(i>=8 && i<=10) return draw('build3',i+1);
      return draw('foes', i>10?i-3:i);
    }
    return i<8 ? draw('heroes',i+4) : draw('friends',i-8);
  }
  if(key==='car_rival-blue')return draw('cars2',7);
  if(key==='gem_mystery-box')return draw('gems',8);
  if(key.startsWith('car_')||key.startsWith('gem_')){
    const car=key.startsWith('car_'), sheet=car?'cars':'gems';
    const i=(car?VOXEL_CARS:VOXEL_GEMS).findIndex(c=>c.id===key.slice(4));
    if(i>=0)return i<8?draw(sheet,i):draw(sheet+'2',i-8);
  }
}
function islandSprite(art,opts) {
  const pct = Math.round(100 * (opts.progress??1));
  return `<span class="figure ${opts.locked?'fog':''}"><span class="figure-inner">
    ${pct<100?`<span class="shade">${art}</span>`:''}
    <span class="reveal" style="clip-path:inset(${100-pct}% 0 0 0)">${art}</span>
    ${pct>0&&pct<100?`<span class="build-beam" style="bottom:${pct}%"></span>`:''}
  </span></span>`;
}

// Shared narration for lessons, rewards, collection cards and spoken navigation.
const guideLines={
  guide0:'毛裤，今天你来带路！',
  guide3:'小恐龙迷路啦！选一个伙伴，送它回家吧。',
  guide4:'前面有两条路。过小桥，还是钻山洞呢？',
  guide5:'看，桥下面漂来一朵小花！',
  guide6:'哇，山洞里有一颗发光的宝石！',
  guide7:'到家啦！恐龙宝宝破壳了！',
  guide9:'三科都完成啦，盖一枚印章！',
  guideRest:'休息一下吧！',
  guide10:'可以领一枚金币啦！',
  voyageStart:'毛裤，选一条路，我们去冒险吧！',
  chooseSkill:'能量满啦！选一个绝招吧！',
  finalStrike:'准备好了吗？点一下，放大招！',
  withPal:'好伙伴，一起出发吧！',
  rematch:'老朋友又来啦！这次我们一起试试看。',
  adopt:'它想和你做朋友，带它一起冒险吧！',
  forestKing:'岩石大傀儡，来守护森林啦！',
  lavaKing:'小火龙来了！当心它的火焰！',
  oceanKing:'看，大章鱼躲在泡泡里！',
  iceKing:'大雪怪，要刮暴风雪啦！',
  stormKing:'凋零风暴王，带着闪电来啦！',
  stormChange:'星核亮了！快和伙伴一起出招！',
  journeyEnd:'毛裤，你点亮了五个世界！我们回家庆祝吧！',
  baseTour:'欢迎回家！看看我们的小基地吧！',
  petDino:'恐龙宝宝，跟我们一起玩吧！',
  fireMove:'火焰冲击！',
  frostMove:'冰冻射线！',
  sparkMove:'闪电风暴！',
  glueGuide:'小耳朵听一听，点一点你听到的词！'
};
function cue(key,done,fallback){
  if(guideLines[key])return SpeechFX.speak(guideLines[key],'zh',done);
  return SpeechFX.speak(key,key.startsWith('fx-')?'fx':'en',done,fallback);
}
function speechLine(text,lang){
  const q=session.currentQ;
  if(q?.speakText===text){
    if(q.kind==='en_story')return q.storyTemplate.replace(/\s*____\s*/,' … ').replace(/\s+([!?.])/g,'$1');
    if(q.kind==='en_phonics')return q.word;
    if(q.kind==='zh_find')return '找一找，哪三个是“'+q.targetChar+'”？';
    if(q.kind==='zh_build'){
      const clue=q.clue.endsWith('的')?q.clue+'，是':q.clue;
      return clue+q.before+'什么'+q.after+'呢？';
    }
    if(q.kind==='zh_phrase3'){
      const phrase=q.parts.map((c,i)=>i===q.blankIdx?'……':c).join('');
      return q.clue+'，'+phrase+(q.blankIdx===2?'':'。')+['开头','中间','最后'][q.blankIdx]+'少了哪个字呢？';
    }
  }
  return lang==='zh'?text.replace(/^请拍一拍，/,''):text;
}
function voicePanel(){
  return `<div class="setting-row-col voice-panel">
    <div class="setting-label">朗读声音</div>
    <div class="voice-save">
      <div><div class="setting-hint" id="voiceOffline" role="status">正在检查离线录音…</div>
        <progress id="voiceProgress" max="100" value="0" aria-label="录音下载进度" hidden></progress>
      </div>
      <button type="button" class="parent-link-btn" id="retryVoice" hidden>继续下载</button>
    </div>
    ${[['zh','中文','普通话 · 男声 A'],['en','英文','美式英语 · 女声 2']].map(([lang,title,voice])=>`<div class="voice-row">
      <span>${title}</span><span class="voice-name">${voice}</span>
      <button type="button" class="parent-link-btn" data-preview="${lang}" aria-label="试听${title}">试听</button>
    </div>`).join('')}
    <div class="voice-row"><span>语速</span><div class="seg-toggle">
      ${Learning.speed(store.prefs)}
    </div></div>
    <div id="voiceNotice" class="setting-hint" role="status"></div>
  </div>`;
}
let voiceTimer, retryTimer, downloadTask, retryCount=0, downloadIssue=false;
const watchedInstallers=new WeakSet();

async function savedVoices(){
  const files=await caches.has(voiceCache)?await (await caches.open(voiceCache)).keys():[];
  const urls=new Set(files.map(req=>req.url));
  let total=0, left=0;
  NARRATION_FILES.forEach((file,i)=>{
    total+=NARRATION_BYTES[i];
    if(!urls.has(voiceKey(file)))left+=NARRATION_BYTES[i];
  });
  return {left,percent:Math.floor(100*(total-left)/total)};
}

async function showVoiceStatus(){
  const label=el('voiceOffline');
  if(!label?.isConnected)return;
  clearTimeout(voiceTimer);
  const bar=el('voiceProgress'), retry=el('retryVoice');
  try{
    if(!window.caches||!navigator.serviceWorker){
      label.textContent='当前浏览器无法离线保存录音，请联网使用。';
      return;
    }
    const [{left,percent},reg]=await Promise.all([savedVoices(),navigator.serviceWorker.getRegistration()]);
    if(!label.isConnected)return;
    const installing=reg?.installing||reg?.waiting||reg?.active?.state==='activating';
    const ready=!left && !installing && reg?.active?.state==='activated';
    const busy=navigator.onLine && (installing||downloadTask);
    const progress=percent+'% · 剩余 '+(left/1e6).toFixed(1)+' MB';
    bar.hidden=ready;
    bar.value=percent;
    retry.hidden=ready||!!busy;
    retry.disabled=!navigator.onLine;
    if(ready)label.textContent='中英文录音已保存，可以离线听。';
    else if(!navigator.onLine)label.textContent='等待联网 · '+progress+'，连网后自动继续。';
    else if(!busy)label.textContent='下载暂停 · '+progress+'。请检查网络或可用空间。';
    else if(!left)label.textContent='录音 100% · 正在准备离线游戏…';
    else label.textContent='录音 '+progress+'，可以边下边玩。';
    if(!ready && el('settingsOverlay').classList.contains('open')){
      clearTimeout(voiceTimer);
      voiceTimer=setTimeout(showVoiceStatus,1200);
    }
  }catch{
    label.textContent='无法检查离线录音，请联网使用。';
    bar.hidden=true;
    retry.hidden=false;
  }
}

// 首装失败要重新注册。已安装但缺少文件时，唤醒原来的工作线程即可。
function downloadPaused(){
  downloadIssue=true;
  clearTimeout(retryTimer);
  if(navigator.onLine && retryCount<2)retryTimer=setTimeout(resumeVoices,[3500,15000][retryCount++]);
  showVoiceStatus();
}
function watchInstall(sw){
  if(!sw||watchedInstallers.has(sw))return;
  watchedInstallers.add(sw);
  sw.addEventListener('statechange',()=>{
    if(sw.state==='redundant')downloadPaused();
    if(sw.state==='activated'){
      downloadIssue=false;
      clearTimeout(retryTimer);
      retryCount=0;
      showVoiceStatus();
    }
  });
}
async function prepareVoices(){
  const reg=await navigator.serviceWorker.register('./sw.js');
  watchInstall(reg.installing||reg.waiting);
  if(reg.installing||reg.waiting)return;
  if(!reg.active)throw Error('尚未安装');
  if(downloadIssue){
    await reg.update();
    if(reg.installing){watchInstall(reg.installing);return}
  }
  if(!window.caches||!(await savedVoices()).left)return;
  await new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>finish(false),90000);
    function finish(ok){
      clearTimeout(timer);
      channel.port1.close();
      if(ok)resolve();else reject(Error('下载中断'));
    }
    channel.port1.onmessage=e=>finish(e.data==='ready');
    reg.active.postMessage({type:'repair-voices'},[channel.port2]);
  });
}
function resumeVoices(){
  if(downloadTask||!navigator.onLine||!navigator.serviceWorker)return;
  clearTimeout(retryTimer);
  downloadTask=prepareVoices().then(()=>{downloadIssue=false},downloadPaused).finally(()=>{
    downloadTask=null;
    showVoiceStatus();
  });
  showVoiceStatus();
}
function bindVoicePanel(){
  const panel=el('settingsBody');
  panel.addEventListener('click',e=>{
    if(e.target.id==='retryVoice'){
      retryCount=0;
      resumeVoices();
      return;
    }
    const btn=e.target.closest('[data-preview],[data-pace]');
    if(!btn)return;
    if(btn.dataset.pace){
      SpeechFX.stop();
      el('voiceNotice').textContent='';
      store.prefs.readingPace=btn.dataset.pace;
      for(const item of panel.querySelectorAll('[data-pace]'))item.classList.toggle('active',item===btn);
      saveStore();
      return;
    }
    const lang=btn.dataset.preview,notice=el('voiceNotice');
    if(store.prefs.muted){notice.textContent='游戏已静音，请先打开声音。';return}
    SoundFX.unlock();
    notice.textContent=lang==='zh'?'正在试听普通话…':'正在试听美式英语…';
    const end=()=>{if(notice.textContent.startsWith('正在试听'))notice.textContent=''};
    if(lang==='zh')cue('guide0',end);
    else SpeechFX.speak('I feel so happy!','en',end);
  });
}

function audibleHint() {
  const q=session.currentQ;
  if(q?.kind==='en_glue' && !session.locked){
    el('promptContent').querySelector('.prompt-sub').textContent='看一看，点出句子里的词';
    return;
  }
  if(!q || !['zh_listen_char','zh_listen_word','en_listen','pair','order'].includes(q.kind))return;
  const sub=el('promptContent').querySelector('.prompt-sub');
  if(!sub||session.locked)return;
  // A written substitute for an audio-only instruction is practice, not proof.
  q.audioFallback=true;
  Study.record('hint');Study.save();
  recordMasteryResult(q,false);
  sub.classList.add('audio-fallback');
  sub.lang=q.lang==='en'?'en-US':'zh-CN';
  sub.textContent=q.answerWord||q.answerText||q.speakText.replace(/^请拍一拍，/,'');
}
const HEROES=[{name:'烈焰狮'},{name:'闪电企鹅'},{name:'翡翠角角'},{name:'星云猫'}];
const heroIndex=()=> HEROES[store.prefs.hero]?store.prefs.hero:0;
function chooseHero(){
  popup('选一位出战英雄',HEROES.map(({name},i)=>
    `<button class="toy-pick ${i===heroIndex()?'selected':''}" data-hero="${i}">${tile('heroes',i)}<b>${name}</b><small>${i===heroIndex()?'正在出战':'选我出战'}</small></button>`
  ).join(''),'答对第 3 题选绝招，第 6 题再释放。换英雄会保留进度和绝招。');
}
function chooseBuild(){
  if(session.roundIndex || session.locked)return;
  const unlocked=VOXEL_BUILDS.filter(b=>store.unlockedBuilds.includes(b.id));
  const choices=unlocked.map(b=>`<button class="toy-pick" data-plan="${b.id}"><span class="model-preview">${renderVoxelBuildSvg(b.id,5,5)}</span><b>${b.zhName}</b><small>${getStyleLabel(b.style)}</small></button>`);
  for(const style of ['mc','lego']){
    const left=VOXEL_BUILDS.filter(b=>b.style===style&&!store.unlockedBuilds.includes(b.id));
    if(left.length)choices.unshift(`<button class="toy-pick" data-plan="random" data-style="${style}">${tile(style==='mc'?'build1':'build0',1)}<b>${style==='mc'?'像素方块':'凸点拼装'}</b><small>随机新图纸 · 还差 ${left.length} 件</small></button>`);
  }
  popup('今天搭什么？',choices.join(''),'新图纸随机抽，搭好的作品可以自己选。');
}
function popup(title,html,note='',locked=false) {
  SpeechFX.stop();
  el('pickTitle').textContent=title;
  el('pickNote').textContent=note;
  el('pickList').innerHTML=html;
  el('pickClose').hidden=locked;
  openPanel('pickOverlay');
  el('pickList').parentNode.scrollTop=0;
}

/* Vol.11 · 每天三科合盖一章。只保留本轮整日印章和最近一天通关的科目。 */
const STAMP_GOAL=3;
const SUBJECT_NAMES={zh:'中文',en:'英语',math:'数学'};
const SUBJECTS=Object.keys(SUBJECT_NAMES);
const validDay=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x);
function stampState(raw={},voyage={},math={}){
  const days=Array.isArray(raw?.days)?[...new Set(raw.days.filter(validDay))].slice(-STAMP_GOAL):[];
  const s={goal:STAMP_GOAL,days,date:validDay(raw?.date)?raw.date:'',subjects:{},
    pending:Number.isSafeInteger(raw?.pending)&&raw.pending>0?raw.pending:0,finished:validDay(raw?.finished)?raw.finished:''};
  if(Array.isArray(raw?.days)){
    for(const id of SUBJECTS){
      const level=raw.subjects?.[id];
      if(level==='normal'||level==='hard')s.subjects[id]=level;
    }
    return s;
  }
  // 旧版按两行存印章。保留此前已集齐的天数，今天的进度按实际通关恢复。
  const day=getTodayKey(),oldRows=[];
  for(const id of ['zh','en']){
    const row=Array.isArray(raw?.[id])?raw[id].filter(validDay):[];
    if(row.includes(day)||s.finished===day||(voyage?.date===day&&voyage[id])){
      s.subjects[id]=row.filter(d=>d===day).length>1?'hard':'normal';
    }
    const past=row.filter(d=>d<day);
    if(raw?.goal==null&&past.length===2)past.push(past[1]);
    oldRows.push(past);
  }
  const [zh,en]=oldRows;
  for(let i=0;i<Math.min(zh.length,en.length,STAMP_GOAL-1);i++){
    // 旧版进阶通关会在同一行重复填同一日期，保留另一行独立完成的天数。
    const date=zh[i]>en[i]?zh[i]:en[i];
    const credit=[date,zh[i],en[i]].find(d=>!days.includes(d));
    if(credit)days.push(credit);
  }
  if(math?.played===day)s.subjects.math='normal';
  if(Object.keys(s.subjects).length)s.date=day;
  completeDay(s,day);
  return s;
}
function dailyProgress(day=getTodayKey()){
  const s=store.stamps,subjects=s.date===day?s.subjects:{};
  const left=SUBJECTS.filter(id=>!subjects[id]);
  return {subjects,left,complete:!left.length,count:s.finished===day?s.goal:s.days.length};
}
function completeDay(s,day){
  if(!SUBJECTS.every(id=>s.subjects[id]))return false;
  if(s.finished===day)return false;
  const fresh=!s.days.includes(day);
  if(fresh)s.days.push(day);
  if(s.days.length>=s.goal||SUBJECTS.every(id=>s.subjects[id]==='hard')){
    s.days=[];s.pending++;s.finished=day;
  }
  return fresh;
}
/* Vol.15 · 一科一天只有一次首胜。旧关和已完成的科目随时可以再练。 */
function practiceOnly(day=getTodayKey(),id=store.prefs.lang,visit=session.visit){
  if(isTestProfile())return false;
  const v=store.voyage;
  return !!(store.stamps.date===day&&store.stamps.subjects[id])||
    !!(visit&&visit<=v.cleared&&visit<FINAL_GATE);
}
function keepCard(target,card){
  if(!card)return false;
  const shelf=albums(target)[card.wing];
  if(!shelf||!shelf[0].some(item=>item.id===card.id)||shelf[1].includes(card.id))return false;
  shelf[1].push(card.id);
  shelf[2][card.id]=card.date;
  return true;
}
function winPrize(day,stars){
  const b=session.battle,r=session.race,game=getGameType(),award={game,stars};
  if(game==='build')award.card={wing:'builds',id:session.buildId};
  if(game==='mine')award.card={wing:'gems',id:session.mine.gemId};
  if(game==='race'){
    award.card={wing:'cars',id:r.rewardCarId||r.carId};
    if(session.cup?.finished)award.cup={index:session.cup.index,car:getActiveRaceCarId()};
  }
  if(game==='battle'){
    if(!b.elite&&!b.storm)award.card={wing:'monsters',id:b.monsterId};
    else award.guard=opponentId();
    award.move=b.skill;award.pal=currentBuddy();
    if(b.premiere)award.reel=store.story.reel;
  }
  if(game==='rescue')award.pet=session.rescue.buddy;
  if(isMath())award.badge=session.mathBadge;
  if(award.card)award.card.date=day.slice(5);
  return award;
}
function stampWin(stars=0){
  const s=store.stamps,id=store.prefs.lang,day=getTodayKey();
  session.newMasters=[];
  session.newStamp=session.newCoin=session.advanced=false;
  session.growth='';session.mathBadge=null;session.prize=null;session.newCard=false;
  session.practiceWin=practiceOnly(day,id);
  if(session.practiceWin)return false;
  if(typeof Study!=='undefined')Study.clear(true);
  if(isMath())mathWin(day);
  else finishMasteryRound();
  if(s.date!==day){s.date=day;s.subjects={}}
  const first=!s.subjects[id];
  if(first)s.subjects[id]=isHardMode()?'hard':'normal';
  const finished=s.finished;
  session.newStamp=completeDay(s,day);
  session.newCoin=s.finished!==finished;
  recordAdventure(first);
  growTeam(day,first);
  voyageWon(day);
  // 星星、收藏和科目一起落盘。家庭设备等云端确认首胜后才将卡片收入本机。
  if(stars){
    const award=winPrize(day,stars);
    session.prize=award.card;
    store.stars+=stars;
    if(typeof cloudGame!=='undefined'&&cloudGame.linked())cloudGame.win(day,id,s.subjects[id],award);
    else session.newCard=keepCard(store,award.card);
  }
  saveStore();
  return true;
}
function stampLabel(){
  const {subjects,count}=dailyProgress();
  const labels=SUBJECTS.map(id=>SUBJECT_NAMES[id]+(subjects[id]?'已通关':'未完成'));
  return labels.join('，')+'，印章 '+count+' / '+store.stamps.goal;
}
function stampRow(){
  const {subjects,count}=dailyProgress(),goal=store.stamps.goal;
  const tasks=SUBJECTS.map(id=>`<b class="${id} ${subjects[id]?'got':''}">${SUBJECT_NAMES[id][0]}</b>`);
  const seals=Array.from({length:goal},(_,i)=>`<i class="${i<count?'earned':''}">★</i>`);
  return `<div class="stamps" role="img" aria-label="${stampLabel()}">
    <span class="daily-tasks">${tasks.join('')}</span><span class="daily-seals">${seals.join('')}</span>
    <span class="coin-art">${picture('coin')}</span></div>`;
}
function stampNote(){
  const {left,complete,count}=dailyProgress(),s=store.stamps;
  if(complete&&s.finished===getTodayKey())return s.pending?'印章集齐啦！可以领金币了。':'金币已领取，今天收工啦！';
  const task=complete?'三科通关':left.length===SUBJECTS.length?'今天三科各一局':'还差'+left.map(id=>SUBJECT_NAMES[id]).join('、');
  return `${task} · 印章 ${count} / ${s.goal}`;
}
function paintStamps(){
  paintVoyage();
  const {subjects}=dailyProgress();
  el('testHome').hidden=!isTestProfile();
  el('homeStamps').innerHTML=stampRow();
  el('homeStamps').setAttribute('aria-label',stampLabel()+'，查看宝箱');
  el('homeNote').textContent=stampNote()+(store.stamps.pending&&store.stamps.finished!==getTodayKey()?' · 有金币待领':'');
  for(const id of SUBJECTS){
    const btn=el({zh:'btnModeZh',en:'btnModeEn',math:'btnModeMath'}[id]);
    btn.classList.toggle('stamped',!!subjects[id]);
    const resume=!subjects[id]&&!isTestProfile()&&Study.find(id);
    document.querySelector('[data-begin="'+id+'"] small').textContent=subjects[id]?'已点亮 · 再练':resume?'继续 '+(resume.step+1)+'/6':'出发 ›';
  }
}
function endRound(){
  family.sync();
  const math=isMath(),next=dailyProgress().left[0];
  el('celebrateOverlay').classList.toggle('math-finish',math);
  el('winStamps').innerHTML=stampRow();
  el('stampMsg').textContent=stampNote();
  el('btnNextRound').textContent=next?'玩一局'+SUBJECT_NAMES[next]+' ›':'今天收工 ✓';
  el('btnCelebrateChest').textContent=store.stamps.pending?'领金币':math&&next?'回小岛':'看宝箱';
  el('winFlip').hidden=isRescue()||isGuard();
  showQuestWin();
  if(session.practiceWin){
    el('celebrateStarsRow').textContent='再练成功 ✓';
    el('celebrateSub').textContent='这局是练习，星星和收藏保持不变。';
    el('btnCelebrateMuseum').textContent='看我的收藏';
    el('questMsg').textContent='自由练习 · 不存档';
    el('winFlip').hidden=el('btnRecruit').hidden=true;
    openPanel('celebrateOverlay');
    return;
  }
  if(math)showMathWin();
  if(session.prize){
    const ready=albums()[session.prize.wing][1].includes(session.prize.id);
    el('winFlip').hidden=!ready;
    el('winFlip').textContent=session.newCard?'★ 新收藏已点亮':'看看收藏卡 ↻';
    if(!ready)el('celebrateSub').textContent='回首页同步后，首胜收藏就能点亮。';
  }
  if(session.newCoin)cue('guide10');
  else if(session.newStamp)cue('guide9');
  else if(math)SpeechFX.speak(session.mathBadge?mathLines.newBadge:mathLines.win,'zh');
  else if(isRescue())cue('guide7');
  else if(isBattleGame())cue('adopt');
  openPanel('celebrateOverlay');
  adventureWin();
}
const languageRounds={};
const roundKeys=['roundIndex','lives','buildId','battle','mine','race','rescue','usedIds','budgets'];
function resetLanguageRounds(){
  leaveCup();
  session.practiceDraws=[];
  session.visit=null;
  session.budgets={};
  delete languageRounds.zh;delete languageRounds.en;delete languageRounds.math;
  session.rescue={step:0,buddy:null,route:null};
}
function changeLanguage(lang) {
  if(lang===store.prefs.lang)return;
  languageRounds[store.prefs.lang]=Object.fromEntries(roundKeys.map(k=>[k,session[k]]));
  store.prefs.lang=lang;
  if(languageRounds[lang])Object.assign(session,languageRounds[lang]);
  else {
    session.budgets={};
    session.usedIds=new Set();
    session.roundIndex=0;
    session.lives=getMaxMistakes();
    session.buildId=pickNextBuildId(session.buildId);
    session.battle={...session.battle};
    session.race={...session.race};
    session.mine={...session.mine};
    session.rescue={step:0,buddy:null,route:null};
    resetBattleWithNewMonster();resetRaceWithNewCar();resetMineWithNewGem();
  }
  saveStore();
}
function goHome(){
  if(session.started&&!session.locked)Study.save();
  if(session.nextTimer)clearTimeout(session.nextTimer);
  session.finishRead=null;
  leaveCup();
  session.visit=null;
  SpeechFX.stop();
  session.started=false;
  paintStamps();
  openPanel('startOverlay');
  if(typeof cloudGame!=='undefined')cloudGame.flush();
}
function begin(lang){
  if(session.cup&&session.cup.lang!==lang)leaveCup();
  SoundFX.unlock();
  SpeechFX.stop();
  hidePanel('startOverlay');
  const home=!session.started;
  changeLanguage(lang);
  Study.resume(lang,home);
  alignDuel();
  session.started=true;
  renderShellChrome();
  nextQuestion(true);
}
function rescueSetup(){
  if(!isRescue()||!session.started)return false;
  const r=session.rescue;
  if(r.buddy===null){
    popup('谁来送宝宝回家？',`<button class="toy-pick" data-buddy="0">${tile('rescue',0)}大牙</button><button class="toy-pick" data-buddy="1">${tile('rescue',1)}角角</button>`,'答对一题铺一块路，走六步就到家。');
    cue('guide3');
    return true;
  }
  if(r.step===2 && !r.route){
    popup('前面有两条路',`<button class="toy-pick" data-route="bridge">${tile('rescue',5)}过小桥</button><button class="toy-pick" data-route="cave">${tile('rescue',4)}钻山洞</button>`,'毛裤来带路，两边都能到家。',true);
    cue('guide4');
    return true;
  }
  return false;
}
function paintRescue(){
  if(!isRescue())return;
  const {step,buddy,route}=session.rescue;
  const bridge=route==='bridge';
  const field=el('rescueField');
  field.querySelector('.walker').innerHTML=tile('rescue',buddy??0);
  field.querySelector('.walker').style.left=(10+step*11.7)+'%';
  field.querySelector('.path').innerHTML=Array.from({length:6},(_,i)=>`<i class="${i<step?'laid':''}"></i>`).join('');
  el('routeArt').innerHTML=route?tile('rescue',bridge?5:4):tile('rescue',9);
  el('nest').innerHTML=tile('rescue',step===6?3:2);
  el('rescueTitle').textContent=`${buddy===1?'角角':'大牙'} · ${!route?'送宝宝回家':bridge?'穿过小桥':'钻过山洞'}  ${step}/6`;
  el('routeGift').innerHTML=step>=3?tile('rescue',bridge?7:6):'';
}
function advanceRescue(btn,speech){
  const r=session.rescue;
  r.step++;
  if(r.step===6&&stampWin(6))animateStarToChest(btn);
  SoundFX.brickSnap();
  renderShellChrome();
  afterAnswer(speech,1300,()=>{
    if(r.step!==6){nextQuestion(true);return;}
    el('celebrateBuildBox').innerHTML=tile('rescue',3);
    el('celebrateTitle').textContent='到家啦！恐龙宝宝破壳了';
    el('celebrateStarsRow').textContent='★★★★★★';
    el('celebrateSub').textContent=r.route==='bridge'?'你带回了一朵小花，送给恐龙宝宝。':'你带回了一颗发光的宝石，照亮了小窝。';
    el('btnCelebrateMuseum').textContent='去看我的收藏';
    renderCelebrateMasteryBox();
    Confetti.launch(false,85);
    endRound();
  });
}


// Sound detective is an optional three-clue interlude. It never changes scores or mastery.
const clues=['knock','train','splash','cow','clock','duck'];
let caseList,caseNumber,solvedCase;
function playClue(){
  const word=caseList[caseNumber];
  if(!word)return;
  if(solvedCase)cue(word);
  else cue('fx-'+word,null,()=>{el('earTitle').textContent='声音没加载好，点一下再试';});
}
function showClue(){
  const word=caseList[caseNumber];
  solvedCase=false;
  el('earTitle').textContent='这是什么声音？';
  el('earStep').textContent=`声音侦探   ${caseNumber+1} / 3`;
  el('earNext').hidden=true;
  el('earPlay').textContent='再听一次';
  el('earOptions').innerHTML=shuffle([word,...shuffle(clues.filter(w=>w!==word)).slice(0,2)]).map(w=>
    `<button class="toy-pick" data-ear="${w}" aria-label="${w}">${picture(w)}<b></b></button>`).join('');
  playClue();
}
function openEar(){
  SoundFX.unlock();
  openPanel('earOverlay');
  caseList=shuffle(clues).slice(0,3);
  caseNumber=0;
  el('earEnable').hidden=!store.prefs.muted;
  el('earArea').hidden=store.prefs.muted;
  if(!store.prefs.muted)showClue();
}
function closeEar(){
  SpeechFX.stop();
  hidePanel('earOverlay');
}
const albumNotes={
 builds:[
 '倒数三声，火箭要飞往哪颗星球？','它的脚印比你的手掌大多少？','塔顶的旗子朝哪边飘？','呜呜！下一站要接谁上车？','给它装一只可以变形的手吧。','长梯伸出去，能救到谁？','你会怎样向外星朋友打招呼？','从圆窗里，你能看见什么？','滚烫的岩浆冷下来会变成什么？','船长，藏宝图上的小岛在哪儿？','树屋的秘密入口藏在哪里？','切第一块蛋糕，你会分给谁？','学它摇摇摆摆走三步吧。','它的牙齿有几排？','今天要给它准备几根竹子？','矿车咔哒咔哒，宝石运往哪里？','头顶的旋翼转起来啦！','天黑了，谁在海上等它指路？','你想给它换一条什么颜色的围巾？','它浮出水面的时候，要先做什么？','从篮子里往下看，家有多大？'
 ],
 monsters:[
 '嘘，谁点亮了它的小火星？','它一跳，能跳过几个积木？','小火龙打了个喷嚏，发生了什么？','大帽子下面藏着什么？','咔哒咔哒，它正在跳什么舞？','八条腕足，能同时抱几件玩具？','它的铠甲是用哪种矿石打造的？','它给谁织了一张小吊床？','雪山上，谁留下了巨大的脚印？','它躲进了哪一朵白云？','胸口的蓝宝石亮了，谁在呼叫它？','它张开大嘴，是要唱歌吗？','天黑了，跟它一起倒着数星星吧。','摘下王冠，魔王会变成谁？'
 ],
 cars:[
 '火焰尾翼亮起来，准备冲线！','这么大的轮胎，能翻过哪座山？','红蓝警灯一闪，快去开道！','尾翼像闪电，车门也能展开吗？','夜色里，紫色车身划出一道蓝光。','谁把夕阳的颜色涂在了车身上？','恐龙的牙齿藏在车头，数数看！','六个轮子一起出发，月球第一站去哪儿？','鲨鱼露出尖牙，海底也能赛车吗？','凤凰展开双翼，尾灯像两团火。','列车离开铁轨也能跑，猜猜它要开去哪？','黑豹藏在夜色里，蓝色的爪印亮了。','前面有落石，大铲子来帮忙！','咔嚓！雪地里开出了一条新路。','青龙的金角像两道闪电，准备出发！'
 ],
 gems:[
 '长出金翅膀的钻石，能飞多高？','翡翠上的金色藤蔓通向哪里？','这颗红宝石里，藏着一团小火苗。','戴上它，今天你就是矿洞之王。','紫水晶一根根长在一起，像什么？','琥珀里睡着的是谁？给它起个名字吧。','打开宝箱，你最想把哪颗宝石带回家？','转动金色星环，下一站是哪颗星星？','听听贝壳里有没有海浪的声音。','月亮弯弯，藏着几颗小星星？','这根火红的羽毛是谁掉的？','贴近一点，龙蛋里面有声音吗？','指针转呀转，带我们去找下一个宝箱。','蓝色的沙子漏完了，把它翻过来吧。','举起紫晶星杖，你会念什么咒语？'
 ]
};
function albums(data=store){
  return {
    builds:[VOXEL_BUILDS,data.unlockedBuilds,data.unlockedDates,'积木工坊'],
    monsters:[VOXEL_MONSTERS,data.defeatedMonsters,data.defeatedDates,'怪兽图鉴'],
    cars:[VOXEL_CARS,data.unlockedCars,data.carDates,'冠军车库'],
    gems:[VOXEL_GEMS,data.unlockedGems,data.gemDates,'矿洞珍宝']
  };
}
let pickedCard,angle=0,drag=null;
function spin(deg,tilt=0){
  el('foil').style.transform=`rotateX(${tilt}deg) rotateY(${deg}deg)`;
  el('foil').style.setProperty('--glint',`${50+44*Math.sin(deg*Math.PI/90)}%`);
}
function flip(by=180){
  angle+=by;spin(angle);SoundFX.brickSnap();
}
function collectionArt(wing,id){
  return wing==='builds'?renderVoxelBuildSvg(id,5,5):wing==='monsters'?renderMonsterSvg(id):wing==='cars'?renderCarSvg(id):renderGemSvg(id);
}
// Keep both faces independent of nested size containers, filters and 3D clipping.
// A local vector stays visible until the actual picture has loaded and decoded.
function cardPicture(wing,id){
  const prefix={builds:'build',monsters:'mon',cars:'car',gems:'gem'}[wing];
  const frame=artForSprite(prefix+'_'+id,(sheet,i)=>({sheet,...tileFrame(sheet,i)}));
  const vector=wing==='builds'?renderVoxelBuildSvg(id,5,5,true):
    wing==='monsters'?renderMonsterSvg(id,true,true):
    wing==='cars'?renderCarSvg(id,true,true):renderGemSvg(id,true,true);
  const faces=el('foil').querySelectorAll('.prize-art,.medal');
  for(const face of faces)face.innerHTML=vector;
  if(!frame)return;
  const {cols,posX,posY,clip,sheet}=frame;
  for(const face of faces){
    const img=new Image();
    img.alt='';
    img.draggable=false;
    img.style.cssText=`width:${cols*100}%;height:300%;left:${-posX*(cols-1)}%;top:${-posY*2}%`;
    img.onload=async()=>{
      if(img.decode)try{await img.decode()}catch{return}
      if(!img.naturalWidth||!face.isConnected)return;
      const crop=document.createElement('span');
      crop.className='card-crop';
      crop.style.cssText=clip;
      crop.append(img);
      face.replaceChildren(crop);
    };
    img.src=islandUrl(sheet+'.webp');
  }
}
function openCard(wing,id){
  const [items,owned,dates,group]=albums()[wing];
  if(!owned.includes(id))return;
  const index=items.findIndex(c=>c.id===id),item=items[index];
  if(!item)return;
  const name=item.zhName.replace(/^[^一-龥]+/,'');
  SpeechFX.stop();
  const number=String(index+1).padStart(2,'0')+' / '+items.length;
  const style=item.style?(item.style==='mc'?'像素方块':'凸点拼装'):'';
  const note=albumNotes[wing][item.style?Math.floor(index/2):index];
  pickedCard={wing,id};
  angle=0; drag=null;
  const card=el('foil');
  card.dataset.wing=wing;
  card.style.transition='none';
  spin(0);
  card.innerHTML=`<span class="foil-side"><span class="foil-top"><b>${group}</b> ${number}</span>
    <span class="prize-art" aria-hidden="true"></span><b class="prize-name">${name}</b><small>✦　${style||group}　✦</small></span>
    <span class="foil-side back"><span class="foil-top"><b>毛裤的收藏</b> ${number}</span>
    <span class="medal" aria-hidden="true"></span><b>${name}</b><span class="lore">${note}</span>
    ${wing==='monsters'?'<small>'+palTale(id)[1]+' · 合击「'+palTale(id)[2]+'」</small>':''}
    <small>${dates[id]?'获得于 '+dates[id]:'已收录'}　·　已集齐 ${owned.length}/${items.length}</small></span>`;
  cardPicture(wing,id);
  el('cardNext').hidden=owned.length<2;
  el('cardPrev').hidden=owned.length<2;
  openPanel('cardOverlay');
  void card.offsetWidth;
  card.style.transition='';
}
function prize(){
  if(isGuard()||session.practiceWin)return;
  if(isBattleGame()&&(session.battle.storm||session.battle.elite)){openPalBook(opponentId());return}
  if(isRescue())return;
  if(isBuildGame())return openCard('builds',session.buildId);
  if(isBattleGame())return openCard('monsters',session.battle.monsterId);
  if(isMineGame())return openCard('gems',session.mine.gemId);
  openCard('cars',session.race.rewardCarId);
}
function browseCard(by){
  const {wing,id}=pickedCard;
  const owned=albums()[wing][1];
  openCard(wing,owned[(owned.indexOf(id)+by+owned.length)%owned.length]);
}
function bindIsland(){
  bindVoyage();
  bindStory();
  const sheets=Array.from({length:Math.ceil(artWords.length/12)},(_,i)=>'words'+(i+1));
  for(const sheet of [...sheets,'welcome','valley','heroes','friends','rescue','foes','build0','build1','build2','build3','cars','gems','cars2','gems2','speedway','cavern','battleground']){
    document.documentElement.style.setProperty('--'+sheet,'url("'+islandUrl(sheet+'.webp')+'")');
  }
  el('homeDetect').innerHTML=tile('friends',11)+'声音侦探';
  document.querySelector('.poster').onclick=e=>{if(!e.target.closest('button')){SoundFX.unlock();cue('guide0')}};
  el('homeMuseum').innerHTML=tile('rescue',10)+'我的收藏';
  el('homeMuseum').onclick=()=>{SoundFX.unlock();openMuseumModal(null,'builds')};
  el('testHome').onclick=()=>switchProfile('kid');
  el('homeDetect').onclick=openEar;
  el('btnHome').onclick=goHome;
  el('hintBtn').onclick=useHint;
  el('endFail').onclick=()=>{resetCurrentGameProgress();hidePanel('failOverlay');session.locked=false;goHome()};
  el('homeNote').onclick=()=>el('btnChest').click();
  el('homeStamps').onclick=()=>el('btnChest').click();
  document.querySelectorAll('[data-begin]').forEach(b=>b.onclick=()=>begin(b.dataset.begin));
  el('btnPlan').onclick=chooseBuild;
  el('btnHero').onclick=chooseHero;
  el('heroSvgWrap').onclick=chooseHero;
  el('pickClose').onclick=()=>{
    SpeechFX.stop();hidePanel('pickOverlay');
    if(isRescue()&&session.rescue.buddy===null){store.prefs[isMath()?'mathGame':'gameType']='build';saveStore();renderShellChrome();nextQuestion(true);}
    else if(session.currentQ)SpeechFX.speak(session.currentQ.speakText,store.prefs.lang);
  };
  el('pickList').onclick=e=>{
    const b=e.target.closest('button'); if(!b)return;
    const {plan,hero,buddy,route}=b.dataset;
    SpeechFX.stop();hidePanel('pickOverlay');SoundFX.brickSnap();
    if(plan){
      if(session.roundIndex||session.locked)return;
      if(plan==='random')session.buildId=pickNextBuildId(session.buildId,b.dataset.style);
      else if(store.unlockedBuilds.includes(plan))session.buildId=plan;
      renderProgressAndTower();Study.save();
    }
    if(hero!==undefined && HEROES[+hero]){
      store.prefs.hero=+hero;saveStore();renderBattleArena();
    }
    if(buddy!==undefined){session.rescue.buddy=+buddy;paintRescue();Study.save()}
    if(route){
      session.rescue.route=route;
      paintRescue();
      Study.save();
      cue(route==='bridge'?'guide5':'guide6',()=>{if(!session.locked)speakQuestion(session.currentQ)});
      return;
    }
    if(session.currentQ)speakQuestion(session.currentQ);
  };
  el('earClose').onclick=closeEar;
  el('earPlay').onclick=playClue;
  el('earEnable').onclick=()=>{
    store.prefs.muted=false;saveStore();renderShellChrome();openEar();
  };
  el('earNext').onclick=()=>{if(++caseNumber===3)closeEar();else showClue()};
  el('earOptions').onclick=e=>{
    const opt=e.target.closest('[data-ear]'); if(!opt||solvedCase)return;
    const word=caseList[caseNumber];
    if(opt.dataset.ear!==word){
      opt.classList.add('soften');el('earTitle').textContent='再听听看';playClue();return;
    }
    solvedCase=true;opt.classList.add('selected');
    const q=DEFAULT_GAME_DATA.en.words.find(w=>w.word===word);
    opt.querySelector('b').textContent=word;
    el('earTitle').textContent=word+' · '+q.zh;
    el('earPlay').textContent='听单词';
    el('earNext').textContent=caseNumber===2?'破案啦，回小岛':'下一题 ›';
    el('earNext').hidden=false;
    playClue();
  };
  el('winFlip').onclick=prize;
  el('celebrateBuildBox').onclick=prize;
  el('cardClose').onclick=()=>{SpeechFX.stop();hidePanel('cardOverlay')};
  el('cardNext').onclick=()=>browseCard(1);
  el('cardPrev').onclick=()=>browseCard(-1);
  el('cardTurn').onclick=()=>flip();
  el('cardRead').onclick=()=>SpeechFX.speak(el('foil').querySelector('.lore').textContent,'zh');
  const stage=el('cardStage');
  stage.onpointerdown=e=>{
    if(!e.isPrimary)return;
    stage.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY};
    el('foil').style.transition='none';
  };
  stage.onpointermove=e=>{
    if(!drag||!e.isPrimary)return;
    spin(angle+180*(e.clientX-drag.x)/stage.clientWidth,Math.min(14,Math.max(-14,(drag.y-e.clientY)/5)));
  };
  stage.onpointerup=e=>{
    if(!drag||!e.isPrimary)return;
    const dx=e.clientX-drag.x;
    drag=null;el('foil').style.transition='';
    if(Math.abs(dx)>stage.clientWidth*.19||Math.abs(dx)<7)flip(dx<-7?-180:180);
    else spin(angle);
  };
  stage.onpointercancel=()=>{drag=null;el('foil').style.transition='';spin(angle)};
  document.querySelector('.app-shell').addEventListener('click',e=>{
    if(session.locked){e.stopPropagation();e.preventDefault()}
  },true);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){SpeechFX.stop();session.finishRead?.()}
    else{paintStamps();if(el('chestOverlay').classList.contains('open'))renderChestModal(false)}
  });
}


const formats={
  zh:{mix:'混合',find:'找字',listen:'听音',build:'拼词',phrase3:'三字词',pair:'二选一',order:'组词'},
  math:MATH_NAMES,
  en:{mix:'混合',listen:'听音选词',story:'故事填空',letter:'补全单词',phonics:'听辨首音',glue:'胶水词',pair:'听音二选一',order:'拼写单词'}
};
function formatControls(lang){
  return `<div class="setting-row-col"><div class="setting-label">出题题型</div>
  <div class="setting-hint">${lang==='en'?'混合每局 6 题，含 1 题胶水词。听音二选一和拼写单词轮换。也可以选一项单独练。':'混合模式每种题型各出一题，也可单独练习。'}</div>
  <div class="seg-grid-5">${Object.entries(formats[lang]).map(([mode,name])=>`<button class="seg-opt ${mode===store.prefs[lang+'Mode']?'active':''}" data-pref="${lang}Mode" data-val="${mode}">${name}</button>`).join('')}</div></div>`;
}
function preferredOthers(pool,all,target,n){
  const others=gradedOthers(shuffle(pool.filter(x=>x.id!==target.id)),target);
  if(session.enDeck)others.sort((a,b)=>session.enDeck.heardRecently(a.word)-session.enDeck.heardRecently(b.word));
  if(others.length<n)others.push(...shuffle(all.filter(x=>x.id!==target.id&&!pool.includes(x))));
  return others.slice(0,n);
}
// 进阶没有图片。避开题干里念过的词，以及这个空格也说得通的近义选项。
const overlappingAnswers = [
  'shark whale turtle fish dolphin ship duck penguin', 'coral pearl crystal diamond gold',
  'lion dino fox cat dog panda monkey', 'dino turtle frog egg owl bug', 'fern forest garden',
  'ship pirate', 'music band guitar drum', 'ball toy box egg', 'box chest basket nest',
  'rope scarf ladder stairs', 'switch screw gear wheel', 'robot drone rover', 'slide swing sled',
  'tire wheel', 'cave tunnel', 'bed camp', 'oil water drop bubble', 'pour mix',
  'car truck train cart rover', 'airplane drone rocket', 'moon star sun',
  'baker chef', 'torch fire', 'coal stone brick fossil', 'door window chest', 'snow ice rain'
].map(line=>line.split(' '));
function storyOthers(pool,all,target,story){
  const skip = new Set(story.toLowerCase().match(/[a-z]+/g));
  for(const group of overlappingAnswers) {
    if(group.includes(target.word))for(const word of group)skip.add(word);
  }
  const fits = w => w.id!==target.id && !skip.has(w.word.toLowerCase());
  const selected = pool.filter(fits);
  if(selected.length>=2)return preferredOthers(selected,selected,target,2);
  const backup = all.filter(fits);
  const learned = backup.filter(w=>w.learned);
  return preferredOthers(selected,learned.length>=2?learned:backup,target,2);
}
const pairWords=['train rain','gear door','shark star','snow splash','robot rocket','clock knock','cow cloud','cake candy','gold gear','dino door','island forest','mango magic','boot bridge','lava island','duck truck','spoon splash','cart cake','penguin pirate','fire forest'];
/* Vol.16 · 补字母换一个位置。沿用原词图和整词配音，避开用静音字母考首音。 */
const otherBlanks={
  snow:'_now',train:'_rain',cloud:'c_oud',mango:'ma_go',knock:'k_ock',door:'doo_',star:'_tar',shark:'sha_k',dino:'di_o',robot:'ro_ot',
  gear:'gea_',clock:'c_ock',music:'mu_ic',lava:'la_a',gold:'gol_',cake:'_ake',candy:'ca_dy',magic:'_agic',apple:'app_e',cart:'car_',
  spoon:'spoo_',cow:'_ow',duck:'_uck',fire:'_ire',truck:'_ruck',rain:'rai_',boot:'boo_',fox:'_ox',scarf:'scar_',sled:'sle_',
  panda:'pan_a',box:'_ox',owl:'ow_',nest:'nes_',swing:'s_ing',whale:'wha_e',coral:'cora_',ship:'shi_',pearl:'pear_',egg:'e_g',
  dig:'_ig',camp:'ca_p',fern:'fer_',screw:'sc_ew',drone:'_rone',oil:'oi_',drum:'dru_',ball:'_all',band:'ban_',toy:'_oy',
  bug:'bu_',stone:'sto_e',rope:'_ope',slide:'s_ide',bed:'be_',tank:'_ank',exit:'exi_',water:'_ater',pour:'_our',drop:'dro_',
  mix:'_ix',full:'_ull',car:'_ar',tire:'_ire',wheel:'whee_',cave:'ca_e',map:'ma_',coal:'coa_',baker:'ba_er',chef:'che_',
  rover:'ro_er',suit:'sui_',cat:'ca_',dog:'do_',fish:'_ish',book:'boo_',sun:'su_',moon:'moo_',down:'dow_',left:'le_t',
  right:'righ_',near:'_ear',far:'_ar',frog:'f_og',lion:'lio_',kite:'ki_e',brick:'b_ick',torch:'_orch',chest:'ches_',ice:'i_e'
};
function letterVariants({word,letter}){
  const mask=otherBlanks[word];
  if(!Object.hasOwn(otherBlanks,word))return [letter];
  const missing=word[mask.indexOf('_')];
  // 避免 _ox 同时能填成 box 和 fox，也避开不适合儿童的拼法。
  const known=new Set(GAME_DATA.en.words.map(t=>t.word.toLowerCase()));
  const others=shuffle([...'bdlmnrstw'].filter(c=>c!==missing&&!known.has(mask.replace('_',c)))).slice(0,2);
  return [letter,{mask,missing,choices:[missing,...others]}];
}
function bonusQuestion(mode){
  const zh=chinese(),lang=store.prefs.lang;
  const pool=zh?getActiveZhPool():getActiveEnPool();
  const all=zh?GAME_DATA.zh.chars:GAME_DATA.en.words;
  let options=pool;
  if(!zh && mode==='order'){
    const short=pool.filter(w=>w.word.length<= (isHardMode()?6:5));
    if(short.length)options=short;
  }
  const t=pickWeightedItem(options);
  const q={lang,kind:mode,itemId:t.id,emoji:t.emoji,word:t.word,speakText:zh?t.char:t.word};
  if(mode==='pair'){
    const matches=pairWords.map(p=>p.split(' ')).filter(a=>a.includes(t.word)).flat();
    const others=preferredOthers(pool,all,t,Math.max(1,pool.length-1));
    const other=others.find(o=>zh?t.confusables?.includes(o.char):
      matches.includes(o.word)&&!session.enDeck?.heardRecently(o.word))||others[0];
    q.choices=shuffle([t,other].filter(Boolean)).map(x=>({...x,isAnswer:x.id===t.id}));
    q.answerText=q.speakText;
  }else{
    let text=t.word;
    if(zh){
      const candidate=freshContext(t.id,t.fill,fillText);
      text=candidate.before+candidate.answer+candidate.after;
      q.emoji=candidate.emoji;
    }
    q.speakText=text;
    q.parts=Array.from(text);q.progress=0;
    const mixed=shuffle(q.parts);
    if(mixed.join('')===text)mixed.push(mixed.shift());
    q.choices=mixed.map(char=>({char}));
  }
  return q;
}
function renderBonus(q){
  const pair=q.kind==='pair',zh=q.lang==='zh',pictures=!isHardMode()||q.hinted;
  const title=zh?(pair?'听音二选一':'按顺序组词'):formats.en[q.kind];
  const hint=pair?'听听是哪一个':(zh?'从第一个字开始点':'按顺序点出每个字母');
  el('promptContent').innerHTML=`<div class="prompt-text-wrap"><div class="prompt-main">${title}</div><div class="prompt-sub">${hint}</div></div>`;
  if(pair){
    el('boardStage').innerHTML=`<div class="pair-grid">${q.choices.map((v,i)=>`<button class="choice-card" data-idx="${i}">${pictures?`<div class="card-emoji">${questionPicture({...v,lang:q.lang})}</div>`:''}<div class="${zh?'card-zh-single':'card-en-word'}">${v.char||v.word}</div></button>`).join('')}</div>`;
  }else{
    el('boardStage').innerHTML=`<div class="puzzle-layout"><div class="scene-box">
      ${pictures?`<div class="scene-big-emoji">${questionPicture(q)}</div>`:''}
      <div class="order-slot">${q.parts.map((c,i)=>`<span>${i<q.progress?c:'·'}</span>`).join('')}</div></div>
      <div class="tray-3 order" style="grid-template-columns:repeat(${q.parts.length},minmax(0,1fr))">${q.choices.map((v,i)=>`<button class="brick-choice order-tap" data-idx="${i}" ${v.used?'disabled':''}>${v.char}</button>`).join('')}</div></div>`;
  }
}
function handleBonus(q,btn,idx){
  const v=q.choices[idx];
  if(v.used)return;
  const right=Learning.correct(q,idx);
  if(!right){applyWrongFeedback(btn);return}
  if(q.kind==='order'){
    el('boardStage').querySelectorAll('.order-slot span')[q.progress++].textContent=v.char;
    v.used=true;btn.disabled=true;
    if(q.progress<q.parts.length){SoundFX.brickSnap();return}
  }
  btn.classList.add('correct');
  completeCurrentRound(btn,{text:q.speakText,lang:q.lang});
}
function challenge(){
  const k=getGameType();
  return session.budgets[k]??={miss:0,hints:3};
}
function showChallenge(){
  document.body.classList.toggle('pro',isHardMode());
  el('hardHUD').hidden=!isHardMode();
  const practice=practiceOnly();
  el('btnQModeQuick').textContent=`${practice?'练习':isMath()?(isHardMode()?'进阶':'初级'):'题型'} ${Math.min(6,getCurrentRoundStepNum()+1)}/6`;
  el('btnQModeQuick').classList.toggle('practice',practice);
  if(!isHardMode())return;
  const b=challenge();
  el('hintBtn').textContent='提示 '+b.hints;
  el('hintBtn').disabled=!b.hints||session.currentQ?.hinted||session.locked;
  el('mistakes').textContent=`✕ ${b.miss}/3`;
}
function useHint(){
  const q=session.currentQ,b=challenge();
  if(!isHardMode()||!q||session.locked||q.hinted||!b.hints)return;
  Study.record('hint');
  notePractice(q,'hint');
  noteReview(q,true);
  if(isMath()){b.hints--;mathTip(q);showChallenge();Study.save();return}
  b.hints--;q.hinted=true;recordMasteryResult(q,false);renderQuestion();showChallenge();Study.save();
  if(['zh_find','zh_listen_char','zh_listen_word'].includes(q.kind))highlightHintTarget();
  if(q.kind==='order'){
    const sub=el('promptContent').querySelector('.prompt-sub');
    sub.classList.add('audio-fallback');
    sub.lang=q.lang==='en'?'en-US':'zh-CN';
    sub.textContent=q.speakText;
  }
  SpeechFX.speak(q.speakText,q.lang);
}
function challengeMiss(){
  const b=challenge();
  b.miss++;
  showChallenge();
  if(isGuard())paintGuard();
  if(isBattleGame()){
    session.battle.heroHp=3-b.miss;renderBattleArena();triggerBattleFx('hurt',false);
  }else if(isRaceGame()){
    session.race.streak=0;session.race.rivalPos=b.miss*2;renderRaceArena();triggerRaceFx('skid');
  }else if(isMineGame()){
    session.mine.pickaxe=3-b.miss;renderMineArena();triggerMineFx('crack',session.mine.depth);
  }else if(isBuildGame()){
    session.lives=3-b.miss;renderProgressAndTower();
  }
  if(b.miss===3){
    session.locked=true;SpeechFX.stop();SoundFX.tumble();
    el('failTitle').textContent='这局结束啦';
    el('failSub').textContent=isMath()?'答错 3 次啦，休息一下再试吧！徽章都还在。':'答错 3 次。休息一下，之前的印章都还在。';
    el('btnRetryChallenge').textContent='再试一次';
    openPanel('failOverlay');
  }else{
    SoundFX.wrong();SpeechFX.speak(session.currentQ.speakText,session.currentQ.lang);
  }
}
function resetDifficulty(){
  const mathRound=languageRounds.math;
  resetLanguageRounds();
  if(mathRound)languageRounds.math=mathRound;
  session.roundIndex=0;session.lives=getMaxMistakes();
  resetBattleWithNewMonster();resetRaceWithNewCar();resetMineWithNewGem();
  session.usedIds.clear();
  nextQuestion(false);
}
