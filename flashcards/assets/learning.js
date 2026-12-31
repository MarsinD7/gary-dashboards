/* Vol.17 · 两个应用使用同一套内容编号、校验、选题与观察口径。无账号或存储依赖。 */
const Learning=(()=>{
  const subjects={zh:'中文',en:'英语',math:'数学'};
  const source={island:'积木岛',explore:'探险记'};
  const keyOf=q=>q.topic?'math_'+q.topic:q.itemId;
  const subjectOf=q=>q.topic?'math':q.lang;
  const uniq=xs=>[...new Set(xs)];
  function digest(s){
    let a=2166136261,b=5381;
    for(const c of s){a=Math.imul(a^c.codePointAt(0),16777619);b=Math.imul(b,33)^c.codePointAt(0)}
    return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }
  function seeded(key){
    let seed=parseInt(digest(key),36)>>>0;
    return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
  }
  const symbol=x=>({star:'星星',heart:'爱心',leaf:'叶子',drop:'水滴'})[x]??String(x);
  const face=i=>['无角无翅','有角无翅','无角有翅','有角有翅'][i];
  function label(q,x){
    if(x==null)return '';
    if(q.topic==='logic')return face(q.d.faces?q.d.faces[x]:x);
    if(q.task==='mirror')return '格子 '+[...String(x)].map(v=>Number(v)+1).join('、');
    return symbol(x);
  }
  function context(q){
    if(q.action&&q.topic)return q.speakText;
    if(!q.topic)return q.fullWord||q.fullPhrase||q.mask||q.sentence||q.storyTemplate||
      (q.kind==='en_phonics'?'_'+q.word.slice(1):q.answerText||q.targetChar||q.word||q.answerWord||q.speakText);
    const {task,d}=q;
    switch(task){
      case 'add':case 'sub':return d.a+' '+d.op+' '+d.b+' = ?';
      case 'compare':return d.left+' □ '+d.right;
      case 'shape':case 'corners':case 'sides':return d.n+' 边形 · '+(task==='corners'?'数角':'数边');
      case 'grid':case 'route':return '方格 ('+d.x+', '+d.y+')'+(task==='grid'?'':' 到 ('+d.u+', '+d.v+')');
      case 'series':case 'pattern':return d.row.map(symbol).join(' · ')+' · ?';
      case 'stats':return '两列相差多少格 '+d.a+' 和 '+d.b;
      case 'count':return d.fruits.map(i=>i==='apple'?'苹':'梨').join(' ');
      case 'space':case 'hidden':case 'tall':return '各列高度 '+d.heights.join('、');
      case 'split':case 'missing':case 'ten':return d.total+' 分成 '+d.a+' 和 ?';
      case 'mirror':return '镜像 · '+label(q,d.form.join(''));
      case 'measure':case 'ruler':return '从刻度 '+d.start+' 到 '+d.end;
      case 'estimate':return '估一估 · '+d.n+' 颗星';
      case 'heavy':return '天平 · '+(d.low?'右':'左')+'边低';
      default:return q.speakText+(d.faces?' '+d.faces.map(face).join(' / '):'');
    }
  }
  function describe(q){
    const knowledge_id=keyOf(q),subject=subjectOf(q);
    const form=q.task||q.kind;
    const prompt=context(q);
    // Ignore option order, decorative rotation, ordering of fruit and interchangeable addends.
    let identity=prompt;
    if(q.task==='count')identity=[q.answer,q.d.fruits.length].join('/');
    if(q.task==='add'&&!q.action)identity=[q.d.a,q.d.b].sort().join('+');
    if(q.kind==='order')identity=q.speakText;
    if(q.d?.faces)identity=q.d.faces.slice().sort().join('');
    const variant=digest(JSON.stringify([identity,q.scene||'']));
    const question_id=[knowledge_id,form,variant].join('.');
    const answer=q.topic?label(q,q.answer):q.kind==='order'?q.speakText:
      q.targetChar||q.missing||q.answer||q.answerWord||q.answerText||q.speakText;
    return {knowledge_id,question_id,subject,form,prompt,answer:String(answer),scene:q.scene||'',title:q.title||knowledge_id};
  }
  function correct(q,index){
    if(q.kind==='zh_find')return q.cells[index]?.isTarget===true;
    if(q.kind==='order')return !!q.choices[index]&&!q.choices[index].used&&q.choices[index].char===q.parts[q.progress];
    return q.choices[index]?.isAnswer===true;
  }
  function valid(q){
    if(!keyOf(q)||!subjects[subjectOf(q)]||!q.speakText)return false;
    if(q.kind==='zh_find')return q.cells.length===9&&q.cells.filter(x=>x.isTarget).length===3&&q.cells.every(c=>c.isTarget===(c.char===q.targetChar));
    if(q.kind==='order')return q.parts.join('')===q.speakText&&q.parts.slice().sort().join('')===q.choices.map(c=>c.char).sort().join('');
    if(!q.choices||q.choices.length<2||q.choices.filter(c=>c.isAnswer).length!==1)return false;
    const values=q.choices.map(c=>c.value??c.word??c.char??c.text??c.letter);
    if(uniq(values).length!==values.length||values.includes(undefined))return false;
    const i=q.choices.findIndex(c=>c.isAnswer);
    return q.topic?q.answer===values[i]:String(values[i])===describe(q).answer;
  }
  function clean(e){return e.done&&!e.hint&&!e.errors}
  // Each encounter has one id across hints, wrong taps and the final answer.
  function merge(list,entry){
    const prev=list.find(x=>x.event_id===entry.event_id);
    if(prev&&(prev.done||prev.question_id!==entry.question_id||prev.source!==entry.source||prev.time>entry.time))return list;
    const row=prev?{...entry,hint:entry.hint||prev.hint,errors:Math.max(prev.errors,entry.errors),first:prev.first||entry.first}:entry;
    return [...list.filter(e=>e!==prev),row].slice(-480);
  }
  function dedupe(rows){
    return rows.reduce(merge,[]).sort((a,b)=>a.time-b.time);
  }
  function evidence(rows){
    let streak=0;
    for(let i=rows.length-1;i>=0&&clean(rows[i]);i--)streak++;
    const tail=rows.slice(rows.length-streak),days=uniq(tail.map(r=>r.day)).length;
    const variants=uniq(tail.map(r=>r.question_id)).length;
    const stable=days>=3&&variants>=2;
    return {streak,days,variants,stable,state:stable?'较稳定掌握':rows.length>1||rows.some(r=>r.hint||r.errors)?'正在巩固':'接触过'};
  }
  function summary(rows,day,app='all'){
    const dayNo=s=>Date.parse(s+'T00:00:00Z')/86400000;
    const all=dedupe(rows.filter(e=>(app==='all'||app===e.source)&&dayNo(day)-dayNo(e.day)>=0&&dayNo(day)-dayNo(e.day)<30));
    const report={},suggestions=[];
    for(const subject in subjects){
      const series=all.filter(e=>e.subject===subject);
      const recent=series.filter(e=>dayNo(day)-dayNo(e.day)<7);
      const attempts=recent.filter(e=>e.first==='wrong'||e.first==='correct');
      const topics=uniq(series.map(e=>e.knowledge_id)).map(id=>{
        const events=series.filter(e=>e.knowledge_id===id);
        const state=evidence(events),last=events.at(-1);
        const errors=events.filter(r=>r.errors).map(e=>{
          const transfer=events.find(r=>r.time>e.time&&r.question_id!==e.question_id&&r.done&&
            (r.prompt!==e.prompt||r.scene!==e.scene||r.form!==e.form));
          return {e,transfer};
        });
        const need=!state.stable&&events.slice(-3).some(r=>!clean(r));
        const topic={id,events,last,...state,need,errors};
        if(need)suggestions.push(topic);
        return topic;
      }).sort((a,b)=>Number(b.need)-Number(a.need)||b.last.time-a.last.time);
      report[subject]={topics,recent,attempts:attempts.length,first:attempts.filter(r=>r.first==='correct').length,
        helped:recent.filter(r=>r.hint&&r.done).length,hints:recent.filter(r=>r.hint).length,done:recent.filter(r=>r.done).length};
    }
    return {report,suggestions:suggestions.sort((a,b)=>b.last.time-a.last.time).slice(0,3),updated:all.at(-1)?.time};
  }
  function weight(rows,id){
    const recent=rows.filter(r=>r.knowledge_id===id);
    const {streak,stable}=evidence(recent);
    return !recent.length?1.8:stable?.22:streak>=2?.5:streak?1:2.4;
  }
  // Rank only existing, validated variants. The caller retains the subject and curriculum boundaries.
  function rank(q,rows){
    const item=describe(q);
    const same=rows.filter(r=>r.knowledge_id===item.knowledge_id);
    const prev=same.at(-1);
    const idx=rows.findLastIndex(r=>r.question_id===item.question_id);
    return (idx<0?0:1+idx)+(prev?.question_id===item.question_id?600:0);
  }
  function id(){
    const a=new Uint32Array(4);
    if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(a);
    else for(let i=0;i<4;i++)a[i]=Math.floor(Math.random()*4294967296);
    return [...a].map(x=>x.toString(16).padStart(8,'0')).join('');
  }
  function record(q,source,day,hard,action,wrong='',time=Date.now()){
    if(q.observation?.done)return q.observation;
    const row=q.observation??={...describe(q),source,day,hard,event_id:id(),errors:0,first:'',hint:false,done:false,wrong:''};
    row.time=time;
    if(action==='hint'||q.hinted||q.audioFallback)row.hint=true;
    if(action==='miss'){row.errors++;row.wrong||=String(wrong).slice(0,42)}
    if(action==='done')row.done=true;
    if(action!=='hint'&&!row.first)row.first=row.hint?'assisted':action==='miss'?'wrong':'correct';
    return {...row};
  }
  const difficulty=(key,hard)=>'<div class="seg-toggle">'+['normal','hard'].map((v,i)=>
    '<button class="seg-opt '+(+!!hard===i?'active':'')+'" type="button" aria-pressed="'+(+!!hard===i)+'" data-pref="'+key+'" data-val="'+v+'">'+(i?'进阶':'初级')+'</button>').join('')+'</div>';
  function operation(topic,a,b){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0)throw Error('Invalid quantity');
    switch(topic){
      case 'add':return a+b;
      case 'sub':case 'split':return a-b;
      case 'compare':return a===b?'=':a>b?'>':'<';
      case 'shape':case 'count':return a;
      default:throw Error('Unknown operation');
    }
  }
  const speed=(prefs,attr='data-pace')=>[['normal','自然'],['slow','慢一点']].map(([v,text])=>
    '<button type="button" class="seg-opt '+((prefs.readingPace||'normal')===v?'active':'')+'" '+attr+'="'+v+'">'+text+'</button>').join('');
  const hintIndex=q=>(q.cells||q.choices).findIndex((c,i)=>!c.used&&!c.found&&correct(q,i));
  return {speed,hintIndex,operation,subjects,source,digest,seeded,describe,correct,valid,clean,merge,record,summary,weight,rank,label,difficulty,id};
})();
