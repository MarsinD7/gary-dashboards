/* Vol.17 · 当前题、局中断点和选题。逐题观察仅在隔离预览或经服务端明确许可的设备开启。 */
const Study=(()=>{
  const clone=x=>JSON.parse(JSON.stringify(x,(_,v)=>v instanceof Set?{setValues:[...v]}:v),
    (_,v)=>Array.isArray(v?.setValues)?new Set(v.setValues):v);
  const preview=()=>window.islandDemo?.sandbox===true;
  const rows=()=>!isTestProfile()&&preview()?window.islandDemo.read('island'):[];
  const active=()=>session.started&&!isTestProfile()&&!practiceOnly();
  function backup(key,raw){
    if(!raw)return;
    const copy=key+'_before_learning_v1';
    const disk=window.localStorage;
    if(disk.getItem(copy)!=null)return;
    // Keep the complete offline game. Never duplicate a device credential or unsent request.
    const {cloudLink,...local}=JSON.parse(raw);
    const body=JSON.stringify(local);
    disk.setItem(copy,body);
    if(disk.getItem(copy)!==body)throw Error('Backup unavailable');
  }
  function record(action,btn){
    const q=session.currentQ;
    if(!active()||!q||!q.question_id)return;
    const index=Number(btn?.dataset?.idx);
    const chosen=(q.cells||q.choices)?.[index];
    let wrong=chosen?.word??chosen?.char??chosen?.text??chosen?.letter??chosen?.value;
    if(q.topic&&wrong!=null)wrong=Learning.label(q,wrong);
    const row=Learning.record(q,'island',getTodayKey(),isHardMode(),action,wrong);
    if(preview())window.islandDemo.put(row);
    if(action==='miss'||action==='hint'){
      const b=challenge();
      b.support=row.errors>=2;
      if(b.support&&!q.topic&&action==='miss')b.revisit={id:q.itemId,step:getCurrentRoundStepNum(),question:q.question_id};
    }
  }
  function candidates(pool){
    if(!active())return pool;
    const b=challenge(),last=store.recentDraws.findLast(r=>r.mode.startsWith(store.prefs.lang+':'));
    const due=last&&store.weakItems[last.id]?.lastWrongDay<getTodayKey()&&!session.usedIds.size;
    const available=pool.filter(x=>x.id!==last?.id||due);
    const options=available.length?available:pool;
    if(b.revisit&&getCurrentRoundStepNum()>=b.revisit.step+2&&
       !session.enDeck&&['zh:words','zh:build','zh:phrase3','zh:order'].includes(session.drawMode)){
      const target=options.find(t=>t.id===b.revisit.id);
      if(target){delete b.revisit;session.reviewId=target.id;return [target]}
    }
    return options;
  }
  function allowance(item){
    if(!active())return 1;
    const r=store.awake.reviews[item.id];
    if(r?.step>=3&&daysSinceKey(r.date)<14)return .27;
    return Learning.weight(session.learningRows||[],item.id);
  }
  function seeded(lang,mode,draw){
    if(!session.started||isTestProfile()||practiceOnly())return draw();
    const b=challenge(),step=getCurrentRoundStepNum();
    const series=lang==='math'?store.math.seen:store.recentDraws.filter(t=>t.mode.startsWith(lang+':'));
    const seed=[getTodayKey(),lang,mode,isHardMode(),step,series.length,
      JSON.stringify(series.at(-1)),store.prefs[lang+'Group']].join('/');
    session.lessonRandom=Learning.seeded(seed);
    session.learningRows=rows();
    try{return draw()}finally{session.lessonRandom=null;session.learningRows=null;session.enDeck=null}
  }
  function decorate(q){
    q.title=q.topic?MATH_NAMES[q.topic]:q.lang==='zh'?GAME_DATA.zh.chars.find(t=>t.id===q.itemId)?.char:
      [...GAME_DATA.en.words,...GAME_DATA.en.glueWords].find(t=>t.id===q.itemId)?.word;
    const ids=Learning.describe(q);
    q.startStep=getCurrentRoundStepNum();
    q.question_id=ids.question_id;q.knowledge_id=ids.knowledge_id;
    return q;
  }
  const slot=()=>store.prefs.lang+':'+(session.visit?'visit'+session.visit:session.cup?'cup'+session.cup.index:getGameType());
  function signature(id){
    const p=store.prefs;
    return [getTodayKey(),id,p[id+'Mode'],p[id+'Group'],id==='math'?p.mathDifficulty:p.difficulty,
      id==='zh'&&p.zhWordMode,store.cloudLink?.epoch,store.cloudLink?.device].join('/');
  }
  const keys=['roundIndex','lives','buildId','battle','mine','race','rescue','cup','visit','usedIds','budgets'];
  function find(id,tag){
    const slots=store.continueAt||{};
    return Object.values(slots).filter(r=>r&&r.subject===id&&r.sig===signature(id)&&
      (!tag||tag===r.slot)&&r.step>=0&&r.step<6&&(!r.visit||canVisit(r.visit))&&
      !practiceOnly(getTodayKey(),id,r.visit)).sort((a,b)=>b.time-a.time)[0];
  }
  function save(phase='ask'){
    if(!active()||!session.currentQ?.question_id||session.dayAtDraw!==getTodayKey())return;
    const id=store.prefs.lang,step=getCurrentRoundStepNum(),tag=slot();
    const slots=store.continueAt??={};
    for(const [k,r] of Object.entries(slots))if(!r||r.day!==getTodayKey())delete slots[k];
    if(step>=6||phase==='fail'){delete slots[tag];saveStore();return}
    const state=Object.fromEntries(keys.map(k=>[k,session[k]]));
    const row={subject:id,slot:tag,day:getTodayKey(),step,phase,visit:session.visit,
      sig:signature(id),time:Date.now(),state,q:phase==='next'?null:session.currentQ,wrong:session.wrongStreak,
      drawMode:session.drawMode,reviewId:session.reviewId};
    slots[tag]=JSON.parse(JSON.stringify(row,(_,v)=>v instanceof Set?{setValues:[...v]}:v));
    saveStore();
  }
  function clear(all=false){
    if(!store.continueAt||!active())return;
    for(const [tag,r] of Object.entries(store.continueAt)){
      if(all?r.subject===store.prefs.lang:tag===slot())delete store.continueAt[tag];
    }
  }
  function resume(lang,home){
    if(isTestProfile())return;
    const r=find(lang,slot())||(home&&!session.visit&&!session.cup?find(lang):null);
    if(!r||!r.state||!r.state.usedIds?.setValues||r.state.budgets==null)return;
    try{
      if(!['ask','next','skill','tower'].includes(r.phase)||r.day!==getTodayKey()||
         /<[a-z!/?]|on\w+\s*=/i.test(JSON.stringify(r))||!Array.isArray(r.state.usedIds.setValues))return;
      if(r.q&&(!Learning.valid(r.q)||r.q.question_id!==Learning.describe(r.q).question_id||
         Learning.describe(r.q).subject!==lang))return;
    }catch{return}
    if(!r.state.cup&&!r.state.visit&&r.slot!==slot())return;
    const state=clone(r.state);
    // Never restore preferences, storage, HTML, rewards, profile or auth from a checkpoint.
    for(const k of keys)if(Object.hasOwn(state,k))session[k]=state[k];
    session.pendingResume=r;
  }
  function next(lang,mode){
    const r=session.pendingResume;
    session.pendingResume=null;
    session.dayAtDraw=getTodayKey();
    if(r?.q&&r.subject===lang&&r.step===getCurrentRoundStepNum()){
      session.wrongStreak=r.wrong;session.drawMode=r.drawMode;session.reviewId=r.reviewId;
      const q=clone(r.q);
      if(q.topic&&r.phase==='ask')challenge().problem=q;
      session.returnPhase=r.phase;
      return q;
    }
    return drawQuestion(lang,mode);
  }
  function rendered(){
    const phase=session.returnPhase;
    session.returnPhase='';
    if(phase==='skill'||phase==='tower'){
      session.locked=true;
      if(phase==='tower')guardTurn();
      else offerSkill(getCurrentRoundStepNum()+1,skill=>resolveBattleAttack(el('boardStage'),null,skill));
      return true;
    }
    save();
    return false;
  }
  function scaffold(btn){
    const q=session.currentQ,miss=session.wrongStreak;
    const banner=el('practiceTip');
    if(banner){
      banner.textContent=miss===1?'没关系，再听一次':isHardMode()?'慢慢来，可以点提示':'看一看，再试试';
      banner.hidden=false;clearTimeout(session.tipTimer);
      session.tipTimer=setTimeout(()=>banner.hidden=true,2200);
    }
    if(session.locked){save('fail');return}
    if(!isHardMode()&&miss>=2&&!q.topic){
      q.hinted=true;
      if(q.kind==='order'){
        const i=Learning.hintIndex(q);
        el('boardStage').querySelector('[data-idx="'+i+'"]')?.classList.add('is-hint');
      }else if(q.kind==='en_glue')showGlueHint();
      else highlightHintTarget();
      record('hint');
      if(!store.prefs.muted)speakQuestion(q);
    }else if(!isHardMode()&&isBuildGame()&&!q.topic)speakQuestion(q);
    save();
  }
  return {backup,record,rows,save,resume,next,rendered,clear,find,scaffold,candidates,allowance,seeded,decorate};
})();
