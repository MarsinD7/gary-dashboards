import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lessons } from '../../../cloud-sync/flashcards.mjs';
import { inventory, candidates, readIndex, planBatch, loadGame, pageKey } from './scan.mjs';
import { validate, imageRequest, textRequest, refsFor, request, compile } from './prepare.mjs';

// Pin the pre-expansion fixture so approving the rainy-day draft cannot break the next scan.
const game=loadGame();
game.en.words=game.en.words.slice(0,127);
game.art=game.art.slice(0,144);
const original=new Set(game.en.words.flatMap(w=>[w.word,...[w.story,...w.moreStories].map(s=>s.replace('____','…'))]));
game.cues=Object.fromEntries(Object.entries(game.cues).filter(([k])=>original.has(k)));
const rainy=lessons['rainy-day'].page, fresh='a'.repeat(32);
const baseline={...lessons,'rainy-day':{page:rainy,words:['rain','boot','splash']}};
function card(id, learned=true, language='英文学习', type='闪卡') {
  return {id,properties:{
    已学习:{checkbox:learned},学习模块:{select:{name:language}},材料类型:{select:{name:type}},
    材料:{title:[{plain_text:'私人笔记'}]},核心字:{rich_text:[{plain_text:'石水犬'}]}
  }};
}
const lines='1. 小雨靴 Boots\n2. 黄雨伞 Umbrella\n3. 纸船 Boat\n4. 小蜗牛 Snail\n5. 水滴 Drop\n6. 彩虹 Rainbow\n7. 热汤 Soup';
const set={key:'rainy-day',page:rainy,known:['rain','boot','splash'],options:['boat','umbrella','snail','rainbow','soup'],count:3};
const draft={title:'小雨天',cards:[
  {word:'boat',zh:'小船',type:'object',stories:['The little ____ floats on water!','We row the ____ together!','A ____ sails on the lake!']},
  {word:'snail',zh:'蜗牛',type:'animal',stories:['The ____ leaves a shiny trail!','A slow ____ carries its shell!','Look at the ____ on that leaf!']},
  {word:'umbrella',zh:'雨伞',type:'object',stories:['Open your ____ in the rain!','My ____ keeps the rain away!','We stand under one big ____!']}
]};
test('only checked, active flashcards are eligible and complete sets cost no block reads',async()=>{
  const cards=[card(rainy),card(rainy),card(fresh,false),card(fresh,true,'英文学习','故事'),
    {...card(fresh),archived:true},card(lessons['snowy-treehouse'].page),card(fresh,true,'中文识字')];
  const result=inventory(cards,game,baseline);
  assert.equal(result.ready,1);
  assert.equal(result.readyWords,6);
  assert.equal(result.pending.length,1);
  assert.equal(result.missingZh,1);
  const reads=[];
  const batch=await planBatch(result,game,async id=>{reads.push(id);return lines});
  assert.deepEqual(reads,[rainy]);
  assert.equal(batch.count,3);
  assert.deepEqual(batch.known,set.known);
  assert.ok(!JSON.stringify(batch).includes('私人笔记'));
  assert.equal(await planBatch(inventory([cards[5]],game),game,assert.fail),null);
});
test('new pages are identified by a digest and duplicated titles never borrow an existing lesson',()=>{
  const row=inventory([card(fresh)],game,baseline).pending[0];
  assert.match(row.key,/^lesson-[a-f0-9]{12}$/);
  assert.ok(!row.page.includes(fresh));
  assert.equal(row.page,pageKey(fresh));
});
test('only vocabulary inside a marked index reaches the shortlist',async()=>{
  const block=(type,text,more=false)=>({id:fresh,type,has_children:more,[type]:{rich_text:[{plain_text:text}]}});
  const list=await readIndex(rainy,async id=>id===rainy?
    [block('pdf','Private',true),block('toggle','中英词卡索引 · 3 页',true),block('paragraph','Personal note')]:
    [block('numbered_list_item','小船 Boat'),block('numbered_list_item','古老城堡 Ancient castle'),block('numbered_list_item','猫 Cat')]);
  assert.deepEqual(candidates(list,game),['boat','ancient','castle']);
  const inline=await readIndex(rainy,async()=>[block('paragraph','▶ 中英词卡索引 · 7 页<br />'+lines+'\n请勿转发 Call me')]);
  assert.deepEqual(candidates(inline,game),['umbrella','boat','snail','rainbow','soup']);
  assert.deepEqual(candidates('1. https://example.com\n2. so\n3. ha@ha\n4. x<script>\n5. 123 Fire\n6. is',game),[]);
  assert.equal(await readIndex(fresh,async()=>[block('paragraph','1. house')]),'');
});
test('one incomplete set does not block another and a repeated batch has the same identity',async()=>{
  const inv=inventory([card(fresh),card(rainy)],game,baseline);
  const go=()=>planBatch(inv,game,async id=>id===rainy?lines:'');
  const job=await go();
  assert.equal(job.key,'rainy-day');
  assert.equal(job.digest,(await go()).digest);
  assert.equal(await planBatch(inv,game,async()=>''),null);
});
test('draft must be grounded, safe and answerable before any illustration or voice order',()=>{
  assert.equal(validate(draft,set,game).cards.length,3);
  for(const damage of [d=>d.cards.pop(),d=>d.cards[0].word='alien',d=>d.cards[0].word='snail',
    d=>d.title='</script>',d=>d.cards[0].stories[1]='The boat is a ____!',
    d=>d.cards[0].stories.fill('I have a ____!'),d=>d.cards[0].stories[0]='____ last!',
    d=>d.cards[1].type='../../',d=>d.cards[1].stories[0]='Run <script> ____!']){
    const bad=structuredClone(draft);damage(bad);
    assert.throws(()=>validate(bad,set,game));
  }
  const plan=compile(draft,set,game);
  assert.deepEqual(plan.art,['boat','snail']);
  assert.equal(Object.keys(plan.takes.en).length,3);
  assert.equal(Object.keys(plan.takes.stories).length,9);
  assert.ok(plan.takes.stories['A … sails on the lake!']);
});
test('fixed references by family, no titles, IDs, source pages or child details in either model request',async()=>{
  const payload=textRequest(set);
  assert.ok(JSON.stringify(payload).includes('snail'));
  assert.doesNotMatch(JSON.stringify(payload),new RegExp(rainy+'|私人|notion|毛裤','i'));
  assert.deepEqual(refsFor('animal'),['fox','whale','sled']);
  const images=Object.fromEntries(refsFor('animal').map(w=>[w,'data-for-'+w]));
  const parts=imageRequest(draft.cards[1],images).contents[0].parts;
  assert.deepEqual(parts.filter(p=>p.inlineData).map(p=>p.inlineData.data),Object.values(images));
  assert.match(JSON.stringify(parts),/snail/);
  assert.ok(!JSON.stringify(parts).includes('shiny trail'));
  let seen=0;
  await assert.rejects(request('bad/name','key',payload,async()=>{seen++}));
  await assert.rejects(request('gemini-test','',payload,async()=>{seen++}));
  assert.equal(seen,0);
  await assert.rejects(request('gemini-test','test-token',payload,async(url,init)=>{
    seen++;
    assert.equal(new URL(url).origin,'https://generativelanguage.googleapis.com');
    assert.equal(init.redirect,'error');
    assert.doesNotMatch(init.body,/test-token/);
    return new Response('do not print me',{status:429});
  }),/^Error: Gemini HTTP 429$/);
  assert.equal(seen,1);
});
test('workflow has no path to production, default scan has no model key or write scope',()=>{
  const yaml=readFileSync(new URL('../../../.github/workflows/island-lessons.yml',import.meta.url),'utf8');
  const scan=yaml.split('  prepare:\n')[0];
  assert.doesNotMatch(scan,/MINIMAX_API_KEY|GEMINI_API_KEY|: write/);
  assert.doesNotMatch(yaml,/gh pr merge|deploy-pages|git push[^\n]*:main|pull_request_target|secrets: inherit/);
  assert.match(yaml,/--draft/);
  assert.match(yaml,/ISLAND_LESSON_AUTOBUILD/);
});

test('the read-only importer and the active review catalog agree on every expanded theme',async()=>{
  const {transformFlashcardsProgress}=await import('../../../tools/sync-notion.mjs');
  const catalog=await import('../../../cloud-sync/flashcards.mjs');
  const entries=Object.entries(catalog.reviewedLessons??catalog.lessons).filter(([,v])=>v.words.length>=5);
  const pages=entries.map(([,v])=>card(v.page));
  const {payload}=transformFlashcardsProgress(pages,'2026-12-29T00:00:00Z');
  assert.deepEqual(payload.learnedEnThemes,entries.map(([key])=>key));
  assert.ok(pages.every(p=>!JSON.stringify(payload).includes(p.id)));
});
