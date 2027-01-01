import {packingCard,savedClips} from './packing.mjs';
// A stop names a situation, never an independent vocabulary list.
export const blank=()=>({v:1,revision:0,runs:{},prizes:{},memories:{},prefs:{muted:false,readingPace:'normal',enShowZh:false,redHint:true,difficulty:'normal',mathDifficulty:'normal'}});
export const journey=(round=0)=>({round,branch:null,n:0,stage:'look',q:null});
export const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'}).format();
export const order=r=>r.branch===1?[0,1,3,2,4,5]:[0,1,2,3,4,5];
export const place=r=>order(r)[Math.min(5,Math.floor(r.n/3))];
export const room=(w,r)=>w.chapters[place(r)];
export const activity=(w,r)=>room(w,r)[4][r.n%3];
export const scene=(w,r)=>w.title+' · '+room(w,r)[0];
export function taskCue([kind,...args]){
 const text=args[{sign:2,join:2,hear:1,pair:1,pack:3,count:3,shape:3,code:3,compare:3}[kind]];
 // The original lesson text identifies existing attempts. The clip skips “装满”.
 return text==='装满四瓶氧气，已经有两瓶。'?'四瓶氧气，已经有两瓶。':text;
}
export function taskLines(w,r){
 const task=activity(w,r);
 // A question already in progress can predate rotation. Never reroll on replay.
 if(task[0]==='pack'&&r.q){
  const clips=savedClips(task,r.q.speakText);
  if(clips)return clips;
 }
 return [taskCue(task)];
}
export const intro=(w,r)=>taskLines(w,r).join('');

// A rack has the same size across lessons, including after asking for help.
// An older save may already hold more. Keep it visible and allow undo.
export function cargo(q){
 const count=q.given+q.progress,capacity=q.hard?7:6;
 const limit=q.topic==='sub'?Math.min(capacity,q.d.a):capacity;
 return {count,slots:Math.max(capacity,count),canAdd:count<limit};
}
export function create(w,r,bank,prefs,records=[],date=day()){
 const [kind,ref,a,b,lesson,object,initial]=packingCard(activity(w,r),w.id,place(r),r.round).task;
 const sceneName=scene(w,r);
 const zh=kind==='sign'||kind==='join',en=kind==='pair'||kind==='hear';
 const lang=zh?'zh':en?'en':'math';
 const pick=Learning.seeded([date,w.id,r.round,r.n,r.branch].join(':'));
 function shuffle(xs){const list=xs.slice();for(let i=list.length-1;i>0;i--){const j=Math.floor(pick()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list}
 const q={lang,scene:sceneName,action:kind,hard:prefs[lang==='math'?'mathDifficulty':'difficulty']==='hard',selected:[],progress:0};
 const choices=(key,answer,others)=>shuffle([answer,...others]).map(v=>({[key]:v,isAnswer:v===answer}));
 if(zh||en){
  const vocab=bank[lang],item=vocab.find(x=>x.name===ref);
  if(!item||zh&&!item.words.includes(a))throw Error('Unmapped lesson '+w.id+' '+r.n);
  q.itemId=item.id;q.title=item.name;
  const others=shuffle(vocab.filter(x=>x.id!==item.id&&!['near','far'].includes(x.name)))
   .sort((x,y)=>Learning.weight(records,y.id)-Learning.weight(records,x.id)).slice(0,q.hard?3:2).map(x=>x.name);
  if(en){
    Object.assign(q,{kind:'en_listen',answerWord:ref,speakText:ref,choices:choices('word',ref,others)});
  }else{
    const parts=[...a];
    if(parts.length!==2||parts[0]===parts[1]||!parts.includes(ref))throw Error('Ambiguous sign');
    const sign={kind:'zh_listen_char',fullWord:a,speakText:ref,targetChar:ref,choices:choices('char',ref,others)};
    const join={kind:'order',parts,fullWord:a,speakText:a,choices:shuffle(parts).map(char=>({char,used:false}))};
    const options=kind==='join'?[join,sign]:[sign,join];
    // Only switch between the two approved interactions on a return visit.
    if(r.round&&Learning.rank({...q,...options[0]},records)>Learning.rank({...q,...options[1]},records))options.reverse();
    Object.assign(q,options[0]);q.action=q.kind==='order'?'join':'sign';
  }
 }else{
  q.title=bank.math[ref];
  const value=Learning.operation(ref,a,b),given=initial??(ref==='add'?a:0);
  const answer=value-given;
  if(!Number.isInteger(answer)||answer<1||value>10||given<0||ref==='shape'&&(a<3||a>6))throw Error('Outside the practice range');
  const d={a,b,op:ref==='add'?'+':'−'};
  if(ref==='split')Object.assign(d,{total:a,a:b});
  if(ref==='shape')d.n=a;
  if(ref==='count')d.fruits=shuffle([...Array(a).fill('apple'),'pear','pear']);
  const options=shuffle([answer-1,answer+1,answer+2,answer-2].filter(n=>n>0&&n<=10)).slice(0,q.hard?3:2);
  // Packing asks for the missing group; count the complete set when nothing is provided.
  Object.assign(q,{kind:'math',topic:ref,task:ref,d,object,given,total:value,answer,
   speakText:lesson,choices:choices('value',answer,options)});
 }
 if(!Learning.valid(q)||(lang!=='math'&&!bank.audio[q.speakText]))throw Error('Unplayable activity '+w.id+' '+r.n);
 const identity=Learning.describe(q);
 q.question_id=identity.question_id;q.knowledge_id=identity.knowledge_id;
 return q;
}
export function check(q,i){
 if(q.action==='pack')i=q.choices.findIndex(c=>c.value===q.progress);
 if(q.action==='count')return q.selected.length===q.answer&&q.selected.every(j=>q.d.fruits[j]==='apple');
 if(!Learning.correct(q,i))return false;
 if(q.kind==='order'){
  q.choices[i].used=true;
  if(++q.progress<q.parts.length)return 'partial';
 }
 return true;
}
export function advance(save,w){
 const r=save.runs[w.id];
 if(r.stage!=='won'||!r.q?.observation?.done)return;
 r.n++;r.q=null;
 r.stage=r.n===18?'end':r.n===6?'choice':r.n%3===0?'look':'task';
 if(r.stage==='end')save.prizes[w.id]??={branch:r.branch};
}
// Optimistic local writes, protecting the last good save and never using the island key.
export const storageKey='expedition:save:v1';
const memoryLimits={endings:15,seen:65535,visits:9999,finds:65535,tasks:65535,pairs:65535,tools:65535,room:5};
const record=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function validMemory(m){
 return record(m)&&Object.keys(m).length===Object.keys(memoryLimits).length&&
  Object.entries(memoryLimits).every(([k,limit])=>Object.hasOwn(m,k)&&Number.isSafeInteger(m[k])&&m[k]>=0&&m[k]<=limit);
}
export function validState(s,worlds){
 if(!s||s.v!==1||!Number.isSafeInteger(s.revision)||!s.runs||!s.prefs||!s.prizes)return false;
 if(s.memories!==undefined&&(!record(s.memories)||!Object.entries(s.memories).every(([id,m])=>
   worlds.some(w=>w.id===id)&&validMemory(m))))return false;
 return Object.entries(s.runs).every(([id,r])=>worlds.some(w=>id===w.id)&&Number.isInteger(r.n)&&r.n>=0&&r.n<=18&&
  [null,0,1].includes(r.branch)&&['look','task','choice','won','end'].includes(r.stage)&&
  (r.approach==null||[0,1].includes(r.approach))&&
  (!r.flight||r.flight.n===r.n&&Number.isInteger(r.flight.step)&&r.flight.step>=0&&r.flight.step<=3)&&
  (r.stage!=='won'||r.q?.observation?.done===true)&&
  (r.n<=6||r.branch!==null)&&
  (r.n===18)===(r.stage==='end')&&(!r.q||
   !/<[a-z!/?]/i.test(JSON.stringify(r.q))&&
   Learning.valid(r.q)&&r.q.question_id===Learning.describe(r.q).question_id));
}
export function read(disk,worlds,key=storageKey){
 const text=disk.getItem(key);
 const prev=disk.getItem(key+'.bak');
 if(!text&&!prev)return blank();
 for(const value of [text,prev]){
  try{const s=JSON.parse(value);if(validState(s,worlds)){
    if(value!==text)disk.setItem(key,value);
    s.memories??={};
    return s;
  }}catch{}
 }
 throw Error('unreadable');
}
export function write(disk,state,worlds,key=storageKey){
 const text=disk.getItem(key),prior=text?JSON.parse(text):null;
 if((prior?prior.revision:0)!==state.revision)throw Error('outdated');
 if(!validState(state,worlds))throw Error('invalid');
 // Keep the exact last five-world save, even after the rotating backup advances.
 if(prior&&!Object.hasOwn(prior,'memories')&&!disk.getItem(key+'.before-v2'))
   disk.setItem(key+'.before-v2',text);
 if(text)disk.setItem(key+'.bak',text);
 const copy=JSON.stringify({...state,revision:state.revision+1});
 disk.setItem(key,copy);
 state.revision++;
}
