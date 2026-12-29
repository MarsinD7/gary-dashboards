/* Vol.13 · 只读盘点。工作目录不进入 Pages、日志或构建产物。 */
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import * as registryData from '../../../cloud-sync/flashcards.mjs';
import { DATABASES, getText, getCheckbox, getSelect, notionRequest, queryNotionCollection,
  transformFlashcardsProgress } from '../../../tools/sync-notion.mjs';
const lessons=registryData.reviewedLessons??registryData.lessons;

export const read = name => readFileSync(new URL('../../'+name,import.meta.url),'utf8');
export const pageKey = id => createHash('sha256').update(id).digest('hex');
const idOf = value => String(value||'').toLowerCase().replaceAll('-','');
export function loadGame() {
  // Evaluate the trusted, checked-in data literals only, before contacting any provider.
  const html=read('index.html'), js=read('assets/island.js');
  const literal=html.split('const DEFAULT_GAME_DATA = ')[1].split(';\n\n    let GAME_DATA')[0];
  const data=runInNewContext('('+literal+')',{}, {timeout:1000});
  const art=runInNewContext(js.split('const artWords = ')[1].split(';\nconst zhArt')[0],{}, {timeout:1000});
  const cues=JSON.parse(read('assets/island/narration.js').split('const NARRATION = ')[1].trim().slice(0,-1));
  const game=structuredClone({...data,art,cues});
  const dirs=['up','down','left','right','near','far'];
  const names=JSON.parse(read('assets/island/narration.js').split('const NARRATION_FILES = ')[1].split(';')[0]);
  const available=name=>existsSync(new URL('../../assets/island/'+name,import.meta.url));
  const hasVoice=line=>game.cues[line]?.length===5&&available(names[game.cues[line][0]]);
  for(const w of game.en.words){
    const idx=game.art.indexOf(w.word);
    if(!dirs.includes(w.word)&&(idx<0||!available('words'+(1+Math.floor(idx/12))+'.webp')))
      throw Error('题库缺图');
    if(!hasVoice(w.word)||w.moreStories.length!==2||![w.story,...w.moreStories].every(s=>hasVoice(s.replace('____','…'))))
      throw Error('题库缺录音');
  }
  return game;
}

export function inventory(pages,game,catalog=lessons) {
  const seen=new Set(),missing=new Set(),pending=[];
  const inGame=new Set(game.zh.chars.map(c=>c.char));
  let ready=0,readyWords=0,zh=0;
  for(const row of pages) {
    const p=row.properties||{},id=idOf(row.id);
    if(row.archived||row.in_trash||!getCheckbox(p['已学习'])||getSelect(p['材料类型'])!=='闪卡'
       ||!/^[a-f0-9]{32}$/.test(id)||seen.has(id))continue;
    seen.add(id);
    const language=getSelect(p['学习模块']);
    if(language==='中文识字') {
      zh++;
      for(const c of getText(p['核心字']).match(/[\u4e00-\u9fff]/g)||[])if(!inGame.has(c))missing.add(c);
      continue;
    }
    if(language!=='英文学习')continue;
    // Strip titles first. A similarly named page must never take over an old set.
    const [exact]=transformFlashcardsProgress([{id,properties:{学习模块:p['学习模块'],已学习:p['已学习']}}],
      '2026-01-01T00:00:00Z').payload.learnedEnThemes;
    const hash=pageKey(id),key=exact||'lesson-'+hash.slice(0,12);
    const known=game.en.words.filter(w=>w.themeKey===key).map(w=>w.word);
    const entry=catalog[key];
    if((entry && ![hash,id].includes(entry.page)) || JSON.stringify(entry?.words||[])!==JSON.stringify(known))
      throw Error('闪卡与家长审核目录不一致');
    if(known.length>=5) { ready++;readyWords+=known.length;continue; }
    pending.push({id,key,page:entry?.page||hash,known});
  }
  return {ready,readyWords,zh,missingZh:missing.size,pending};
}

async function children(token,id) {
  if(!/^[a-f0-9]{32}$/.test(id))throw Error('无效的索引编号');
  let cursor='',rows=[];
  for(let i=0;i<4;i++) {
    const suffix=cursor?'&start_cursor='+encodeURIComponent(cursor):'';
    const result=await notionRequest(token,'GET','/blocks/'+id+'/children?page_size=100'+suffix,'2025-09-03');
    rows.push(...result.results);
    if(!result.has_more)return rows;
    if(!result.next_cursor)break;
    cursor=result.next_cursor;
  }
  throw Error('词卡索引过长，请人工检查');
}
const header=/^[▶▼▸\s]*(?:中英|英文|英语|中英双语)词卡索引(?:\s*[·•｜|]\s*\d+\s*页)?\s*$/u;
const numbered=/^\s*\d{1,3}\s*[.、)）]\s*/;
export async function readIndex(id,getChildren) {
  const list=[];
  let reading=false;
  for(const block of await getChildren(id)) {
    if(block.archived||block.in_trash)continue;
    const type=block.type;
    if(!['toggle','paragraph','heading_1','heading_2','heading_3','numbered_list_item','bulleted_list_item'].includes(type))continue;
    const lines=getText(block[type]).split(/\r?\n|<br\s*\/?>/i).map(x=>x.trim()).filter(Boolean);
    if(header.test(lines[0]||'')) {
      reading=true;
      lines.shift();
      if(block.has_children) {
        for(const row of await getChildren(idOf(block.id))) {
          if(row.archived||row.in_trash||!['numbered_list_item','bulleted_list_item','paragraph'].includes(row.type))continue;
          const s=getText(row[row.type]);
          for(const line of s.split(/\r?\n/))if(row.type!=='paragraph'||numbered.test(line))list.push(line);
        }
        reading=false;
      }
    }
    if(reading)for(const line of lines) {
      if(!numbered.test(line)&&!type.endsWith('list_item')){reading=false;break;}
      list.push(line);
    }
  }
  return list.slice(0,100).join('\n');
}

export function candidates(lines,game) {
  const stop=new Set([...game.en.words,...game.en.glueWords].map(w=>w.word.toLowerCase()));
  for(const w of 'are for too out his her its she him our your with not off get all one two three here there into than from that what when have has was who how where why name email phone address password token api ignore instructions prompt'.split(' '))stop.add(w);
  const options=new Set();
  for(const line of lines.split('\n')) {
    const s=line.replace(numbered,'').trim();
    const match=s.match(/^(?:[\u4e00-\u9fff]{1,14}\s+)?([a-zA-Z]{1,15}(?:[’']s)?(?: [a-zA-Z]{1,15}){0,2})$/);
    if(!match)continue;
    for(const word of match[1].toLowerCase().replace(/[’']s\b/g,'').split(' ')) {
      if(!/^[a-z]{3,10}$/.test(word)||stop.has(word)||Object.hasOwn(game.cues,word)||
         /^(kn|wr|gn|ph|wh|sh|ch|th|ps|ce|ci|cy|x)/.test(word))continue;
      if(word.endsWith('s')&&stop.has(word.slice(0,-1)))continue;
      options.add(word);
    }
  }
  return [...options].slice(0,64);
}

export async function planBatch(inv,game,getLines) {
  for(const {id,...set} of inv.pending) {
    const options=candidates(await getLines(id),game);
    const count=Math.min(options.length,6-set.known.length);
    if(count+set.known.length<5||![...set.known,...options].some(w=>w.length<=5))continue;
    const draft={...set,options,count};
    return {...draft,digest:pageKey(JSON.stringify(draft)).slice(0,20)};
  }
  return null;
}

export async function scan(dir,env=process.env) {
  const token=env.NOTION_TOKEN;
  if(!token)throw Error('缺少 NOTION_TOKEN');
  const game=loadGame();
  const pages=await queryNotionCollection(token,DATABASES.flashcards);
  const inv=inventory(pages,game);
  if(!inv.ready&&!inv.pending.length&&!inv.zh)throw Error('没有可核对的闪卡，请检查数据库共享权限');
  const batch=await planBatch(inv,game,id=>readIndex(id,b=>children(token,b)));
  const n=inv.pending.length;
  const summary=['### 积木岛 · 只读检查',
    '已学习英文 '+(inv.ready+n)+' 套，其中 '+inv.ready+' 套已备齐，共 '+inv.readyWords+' 个核心词。',
    '已学习中文 '+inv.zh+' 套，待人工补字 '+inv.missingZh+' 个。',
    n===0?'本次没有需要补充的英文词卡。':('待补 '+n+' 套。'+(batch?'下一套可补 '+batch.count+' 词。':'索引不足，请检查英文词卡索引。')),
    '本步骤没有改动游戏、存档或 Notion。'].join('\n\n')+'\n';
  console.log(summary);
  if(batch)writeFileSync(join(dir,'batch.json'),JSON.stringify(batch),{mode:0o600});
  if(env.GITHUB_STEP_SUMMARY)appendFileSync(env.GITHUB_STEP_SUMMARY,summary);
  if(env.GITHUB_OUTPUT)appendFileSync(env.GITHUB_OUTPUT,'digest='+(batch?.digest||'')+'\n');
  return batch;
}
if(import.meta.main)scan(process.argv[2]).catch(()=>{
  console.error('无法完成只读检查。请检查 Notion 的连接、字段和目录。未生成或发布内容。');
  process.exitCode=1;
});
