/* Vol.13 · 只在一次性检出目录中生成待审差异。保留所有旧编号和词卡坐标。 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import * as registryData from '../../../cloud-sync/flashcards.mjs';
import { loadGame,read } from './scan.mjs';
import { compile } from './prepare.mjs';
const lessons=registryData.reviewedLessons??registryData.lessons;

function replaceOnce(s,from,to) {
  if(s.split(from).length!==2)throw Error('文件格式变化，已停止自动更新');
  return s.replace(from,()=>to);
}
function letter(w) {
  if(w.length>5)return null;
  const i=Math.max(0,w.search(/[aeiou]/)),missing=w[i];
  return {mask:w.slice(0,i)+'_'+w.slice(i+1),missing,choices:[missing,...[...'aeiou'].filter(x=>x!==missing).slice(0,2)]};
}
function entry(card,key,n,group) {
  const {word,zh,stories}=card;
  return [
    '          {',
    "            id: 'en_"+n+"', word: '"+word+"', zh: '"+zh+"', emoji: '', group: '"+group+"',",
    "            learned: true, themeKey: '"+key+"',",
    '            moreStories: '+JSON.stringify(stories.slice(1))+',',
    '            story: '+JSON.stringify(stories[0])+',',
    '            letter: '+JSON.stringify(letter(word)),
    '          }'
  ].join('\n');
}
export function sources(set,raw,game=loadGame()) {
  const plan=compile(raw,set,game),{key,page,known}=set;
  const old=lessons[key];
  if(!/^[a-z0-9-]{1,48}$/.test(key)||!isDeepStrictEqual(old?.words||[],known)||
     (old?old.page!==page:(!/^[0-9a-f]{64}$/.test(page)||!(key==='citywalk'||key==='lesson-'+page.slice(0,12)))))
    throw Error('目录已发生变化');
  if(!isDeepStrictEqual(game.en.words.filter(w=>w.themeKey===key).map(w=>w.word),known))
    throw Error('词卡已更新');
  const words=known.concat(plan.cards.map(c=>c.word));
  let html=read('index.html'),js=read('assets/island.js'),sw=read('sw.js');
  const group=game.en.words.find(w=>w.themeKey===key)?.group||'vol4';
  const entries=plan.cards.map((c,i)=>entry(c,key,game.en.words.length+i+1,group));
  const end='\n        ]\n      }\n    };\n\n    let GAME_DATA';
  html=replaceOnce(html,end,',\n          /* Vol.13 · '+(game.en.themeNames[key]||plan.title)+' */\n'+entries.join(',\n')+end);
  const learned="learned: false, themeKey: '"+key+"'";
  html=html.replaceAll(learned,"learned: true, themeKey: '"+key+"'");
  if(!Object.hasOwn(game.en.themeNames,key)){
    const tag='\n        },\n        /* 胶水词';
    html=replaceOnce(html,tag,",\n          '"+key+"':'"+plan.title+"'"+tag);
  }
  if(plan.art.length) {
    if(!Number.isInteger(plan.artIndex))throw Error('图集不是完整的十二格');
    const names=[...plan.art,...Array(12-plan.art.length).fill('_')];
    const tag="\n].join(' ').split(' ');\nconst zhArt";
    js=replaceOnce(js,tag,",\n  '"+names.join(' ')+"'"+tag);
    const v=Number(html.match(/island\.js\?v=(\d+)/)[1]);
    html=replaceOnce(html,'island.js?v='+v,'island.js?v='+(v+1));
    sw=replaceOnce(sw,'island.js?v='+v,'island.js?v='+(v+1));
  }
  const snapshot=JSON.parse(read('notion-learned.json'));
  if(!snapshot.learnedEnThemes.includes(key))snapshot.learnedEnThemes.push(key);
  const aliases='../tools/sync-notion.mjs',server='../cloud-sync/flashcards.mjs';
  let registry=read(server),sync=read(aliases);
  // Keep the legacy release catalog immutable. New entries override it only for active review.
  const marker='export const reviewedLessons = {\n  ...lessons,';
  if(!registry.includes(marker)){
    const tag='export const flashcardDb = {';
    registry=replaceOnce(registry,tag,marker+'\n};\n\n'+tag);
    registry=registry.replaceAll('Object.values(lessons)','Object.values(reviewedLessons)');
  }
  const literal=JSON.stringify(key);
  const pageSource=old?'lessons['+literal+'].page':JSON.stringify(page);
  const line='  '+literal+': {page: '+pageSource+', words: '+JSON.stringify(words)+'},';
  registry=replaceOnce(registry,marker,marker+'\n'+line);
  if(!old) {
    // Never add a new Notion URL or raw ID. Only hash a server-returned page ID.
    const hash="import { createHash } from 'node:crypto';\nconst lessonDigest = id => createHash('sha256').update(id).digest('hex');\n";
    if(!registry.includes('const lessonDigest =')){
      registry=hash+replaceOnce(registry,'find(l => l.page === id)','find(l => l.page === id || l.page === lessonDigest(id))');
    }
    if(!sync.includes('key: "'+key+'", pageId:')){
      if(!sync.includes('const lessonDigest =')) {
        sync=hash+replaceOnce(sync,'find(m => m.pageId === cleanId)',
          'find(m => m.pageId === cleanId || m.pageId === lessonDigest(cleanId))');
      }
      const tag='const FLASHCARD_EN_THEME_MATCHERS = [';
      sync=replaceOnce(sync,tag,tag+'\n  { key: "'+key+'", pageId: "'+page+'", pattern: /(?!)/ },');
    }
  }
  return {'index.html':html,'sw.js':sw,'assets/island.js':js,
    'notion-learned.json':JSON.stringify(snapshot,null,2)+'\n',[server]:registry,[aliases]:sync};
}

if(import.meta.main) {
  const dir=process.argv[2];
  const set=JSON.parse(readFileSync(join(dir,'batch.json')));
  const plan=JSON.parse(readFileSync(join(dir,'plan.json')));
  if(!isDeepStrictEqual(plan,compile(plan,set,loadGame())))throw Error('草稿和待制素材不一致');
  if(plan.art.length&&!existsSync(new URL('../../assets/island/words'+plan.artIndex+'.webp',import.meta.url)))
    throw Error('图片尚未完成');
  for(const [path,body] of Object.entries(sources(set,plan)))
    if(body!==read(path))writeFileSync(new URL('../../'+path,import.meta.url),body);
}
