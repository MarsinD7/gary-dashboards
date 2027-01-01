// Build exclusively from the public game and the reviewed story assets. No external services.
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {loadGame} from '../flashcards/tools/lessons/scan.mjs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {runInThisContext} from 'node:vm';
import {worlds} from './app/worlds.mjs';
import {create,journey,blank,room} from './app/engine.mjs';
import {spoken,replayLines} from './app/cues.mjs';

const here=fileURLToPath(new URL('./',import.meta.url));
const assets=join(here,'../flashcards/assets'), media=join(here,'media');
const out=resolve(process.argv[2]||'site'), target=join(out,'play');
const digest=data=>createHash('sha256').update(data).digest('hex');
const hash=data=>digest(data).slice(0,14);
const read=f=>fs.readFileSync(f,'utf8');
const put=(f,s)=>{fs.mkdirSync(resolve(f,'..'),{recursive:true});fs.writeFileSync(f,s)};
const cp=(f,t)=>fs.cpSync(f,t,{recursive:true});
const g=loadGame(),from=f=>read(join(assets,f));
const library=from('learning.js');
runInThisContext(library);
const items=g.zh.chars.map(c=>({name:c.char,id:c.id,words:c.words.map(w=>w.text),theme:c.group}));
const vocab=g.en.words.map(w=>({name:w.word,id:w.id,zh:w.zh,theme:w.themeKey}));
const math=runInThisContext('('+from('math.js').split('const MATH_NAMES=')[1].split(';')[0]+')');
const bank={v:1,math,zh:items,en:vocab,audio:{},images:{},backgrounds:{}};

const upgraded=JSON.parse(read(join(here,'narration.json')));
const approved=JSON.parse(read(join(here,'media.json')));
for(const [name,checksum] of Object.entries(approved)){
 if(!/^(?:[a-f0-9]{18}\.mp3|[a-z0-9-]+\.webp)$/.test(name)||
    digest(fs.readFileSync(join(media,name)))!==checksum)throw Error('Unverified asset '+name);
}
const narration=from('island/narration.js');
const packs=JSON.parse(narration.split('const NARRATION_FILES = ')[1].split(';')[0]);
const packSizes=JSON.parse(narration.split('const NARRATION_BYTES = ')[1].split(';')[0]);
const res=new Map();
function cue(key,entry,path){
 if(!entry||entry.length!==5||entry.slice(1).some(x=>!Number.isFinite(x)||x<=0))throw Error('Missing sound');
 const [i,...t]=entry, name=typeof i==='number'?packs[i]:i;
 if(!/^[\w-]+\.mp3$/.test(name))throw Error('Unknown pack');
 if(t[0]+t[1]>t[2])throw Error('Overlapping takes');
 if(typeof i==='number'&&!res.has(name)&&fs.statSync(join(path,name)).size!==packSizes[i])throw Error('Incomplete voice pack');
 bank.audio[key]=[name,...t];res.set(name,join(path,name));
}
for(const text of spoken(worlds)){
 const entry=upgraded[text];
 if(!entry||!approved[entry[0]])throw Error('Narration missing from manifest');
 cue(text,entry,media);
}
// Resolve every spoken link from the same index. Never ship packs for unrelated lessons.
const targets=new Set();
for(const w of worlds)for(const [,,,,activities] of w.chapters)for(const [action,ref,word] of activities){
 if(['sign','join'].includes(action)){targets.add(ref);targets.add(word)}
 if(['hear','pair'].includes(action))targets.add(ref);
}
for(const text of targets)cue(text,g.cues[text],join(assets,'island'));
const helpers=from('island.js').split('function tileFrame')[1].split('function questionPicture')[0];
const picture=runInThisContext('(()=>{const artWords='+JSON.stringify(g.art)+';function tileFrame'+helpers+';return picture})()');
const sheets=new Set();
for(const {name} of vocab){
 if(name==='near'||name==='far')continue;
 bank.images[name]=picture(name).replace(/var\(--(words\d+)\)/g,(_,id)=>{
  sheets.add(id);return 'url(media/'+id+'.webp)';
 });
 if(!bank.images[name])throw Error('Missing art');
}
for(const id of sheets)res.set(id+'.webp',join(assets,'island',id+'.webp'));

bank.cinema=bank.worlds=true;
for(const file of Object.keys(approved))if(file.endsWith('.webp'))res.set(file,join(media,file));
const rows=[];
for(const w of worlds){
 bank.backgrounds[w.id]=w.id==='station'?'pilot.webp':w.id+'-0.webp';
 if(!res.has(bank.backgrounds[w.id]))throw Error('Missing scene');
 const counts={zh:0,en:0,math:0};
 for(let n=0;n<18;n++){
  const r={...journey(),n,branch:0},q=create(w,r,bank,blank().prefs,[],'example'),meta=Learning.describe(q);
  const src=q.topic?null:bank[q.lang].find(x=>x.id===meta.knowledge_id);
  counts[meta.subject]++;
  rows.push([w.title,room(w,r)[0],n+1,q.action,meta.knowledge_id,src?.theme||q.topic||'基础识字',meta.question_id,meta.prompt,meta.answer].join(' | '));
 }
 if(!Object.values(counts).every(c=>c===6))throw Error('Lesson budget');
}

// Refuse a content change without its corresponding mapping review.
const map='# 场景映射 · 顺序 A · 初级\n\n世界 | 地点 | 顺序 | 动作 | 知识点 | 原分组或主题 | 题目 | 情境 | 答案\n---|---|---|---|---|---|---|---|---\n'+rows.join('\n')+'\n';
if(map!==read(join(here,'docs/map.md')))throw Error('Story map changed. Review the mapping before release.');
const shell=[
 'afterwords.mjs','frontiers.mjs','frontiers-art.mjs','frontiers.css','roam.mjs','roam-scenes.mjs','roam-art.mjs',
 'roam.css','postlude.mjs','odyssey.css','travel.mjs','foley.mjs','feedback.mjs','feedback.css',
 'index.html','manifest.webmanifest','icon.svg','cinema.css','realms.css','station-tasks.css','style.css',
 'game.mjs','device.mjs','relay.mjs','actions.mjs','actors.mjs','cinema.mjs','cues.mjs','engine.mjs','film.mjs','play.mjs',
 'packing.mjs','realms.mjs','sound.mjs','station-story.mjs','station-tasks.mjs','station.mjs','worlds.mjs'
];
fs.mkdirSync(out,{recursive:true});
const stage=fs.mkdtempSync(join(out,'.games-')), app=join(stage,'explore');
bank.source=hash(JSON.stringify([items,vocab,g.art,library]));
put(join(app,'learning.js'),library);
put(join(app,'bank.js'),'const bank='+JSON.stringify(bank)+';');

for(const file of shell)cp(join(here,'app',file),join(app,file));
for(const [name,src] of res)cp(src,join(app,'media',name));
const files=[...shell,'learning.js','bank.js',...[...res.keys()].map(f=>'media/'+f)].sort();
const digests=files.map(f=>digest(fs.readFileSync(join(app,f))));
// A world is a set of content-addressed entries, not another copy of the bank.
// Images for distractors can come from any English lesson, even when offline.
const sizes=files.map(f=>fs.statSync(join(app,f)).size);
const core=[],bundles={core},covers=new Set(Object.values(bank.backgrounds));
const thumbnails=/^(ducky|prop-(cart|rover|robot|turtle))\.webp$/;
for(const [i,f] of files.entries()){
 if(!f.startsWith('media/')||covers.has(f.slice(6))||thumbnails.test(f.slice(6)))core.push(i);
}
const shared=files.flatMap((f,i)=>!core.includes(i)&&/^media\/(?:words\d+|prop-[a-z-]+)\.webp$/.test(f)?[i]:[]);
for(const w of worlds){
 const ids=new Set(shared);
 function requireMedia(name){
  const i=files.indexOf('media/'+name);
  if(i<0)throw Error('Pack missing '+name);
  if(!core.includes(i))ids.add(i);
 }
 for(const line of spoken([w]))requireMedia(bank.audio[line][0]);
 for(const [,,,,tasks] of w.chapters)for(const [action,ref,word] of tasks){
  if(['sign','join','hear','pair'].includes(action))requireMedia(bank.audio[ref][0]);
  if(['sign','join'].includes(action))requireMedia(bank.audio[word][0]);
 }
 if(w.id==='station'){
  for(const item of ['deck','lab','garden','habitat','ring','pool','airlock','grain','kitten','spaceboot','tall'])requireMedia(item+'.webp');
 }else for(let i=1;i<6;i++)requireMedia(w.id+'-'+i+'.webp');
 bundles[w.id]=[...ids].sort((a,b)=>a-b);
}
if(new Set(Object.values(bundles).flat()).size!==files.length)throw Error('Orphan media file');
const replay=[...new Set(worlds.flatMap(replayLines).map(line=>files.indexOf('media/'+bank.audio[line][0])))];
const worker=read(join(here,'app/sw.js')),version=hash(JSON.stringify({files,digests,bundles,replay})+worker);
put(join(app,'sw.js'),'const build='+JSON.stringify({version,files,digests,bundles,replay,sizes})+';\n'+worker);

for(const file of ['index.html','covers/duck.webp','covers/icon.svg','covers/story.webp','covers/island.webp']){
 cp(join(here,'hub',file),join(stage,file));
}
// Never replace arbitrary paths supplied as an output directory.
if(fs.existsSync(target)){
 const previous=join(target,'explore/sw.js');
 if(!fs.existsSync(previous)||!read(previous).startsWith('const build={')||
    !read(previous).includes('expedition-v2-'))throw Error('Use a fresh output directory');
 const prior=fs.mkdtempSync(join(out,'.previous-'));
 fs.renameSync(target,join(prior,'play'));
 try{fs.renameSync(stage,target)}catch(error){
  fs.renameSync(join(prior,'play'),target);throw error;
 }
 fs.rmSync(prior,{recursive:true});
}else fs.renameSync(stage,target);
console.log('Checked',rows.length,'activities,',res.size,'assets,',spoken(worlds).length,'story clips, build',version);
