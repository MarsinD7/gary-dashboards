import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import * as catalog from "./flashcards.mjs";
const {mergeAlbum, albums, syncMastery, syncAlbum}=catalog;
const lessons=catalog.reviewedLessons??catalog.lessons;

test("catalog and all 100 portable IDs agree with the game",async()=>{
  assert.equal(new Set(Object.values(albums).flat()).size,100);
  const client=await readFile(new URL("../flashcards/assets/family.js", import.meta.url),"utf8");
  assert.deepEqual(JSON.parse(client.match(/const portable = (.+);/)[1]),albums);
  const game=await readFile(new URL("../flashcards/index.html",import.meta.url),"utf8");
  const groups={};
  for(const [,word,key] of game.matchAll(/id: 'en_\d+', word: '([^']+)',[^\n]+\n\s*learned: \w+, themeKey: '([^']+)'/g)){
    (groups[key]??=[]).push(word);
  }
  assert.deepEqual(groups,Object.fromEntries(Object.entries(lessons).map(([k,l])=>[k,l.words])));
});

test("album sync keeps both devices, resists empty writes and ignores unrelated data",async()=>{
  const car={"dino-buggy":"06-01"};
  let doc, writes=0;
  const db={collection(name){
    assert.equal(name,"flashcardAlbums");
    return {doc(uid){assert.equal(uid,"owner");return uid}};
  },runTransaction:fn=>fn({get:async()=>({data:()=>doc}),set:(ref,next)=>{doc=next;writes++}})};
  await syncAlbum(db,"owner",{cars:car});
  const b=await syncAlbum(db,"owner",{cars:{"dino-buggy":"07-01"},gems:{"ruby-heart":""},coins:100});
  assert.deepEqual(b.album.cars,car);
  assert.equal(b.album.gems["ruby-heart"],"");
  assert.deepEqual((await syncAlbum(db,"owner",{})).album,b.album);
  assert.equal(writes,2);
  assert.equal("coins" in b.album,false);
  assert.throws(()=>mergeAlbum({}, {cars:{unknown:""}}),{status:400});
  assert.throws(()=>mergeAlbum({}, {cars:{"f1-red":"<bad>"}}),{status:400});
});

function page(id,core,learned=true,mastered=false){
  return {id,properties:{
    "学习模块":{select:{name:core?"中文识字":"英文学习"}},
    "核心字":{rich_text:[{plain_text:core}]},
    "已学习":{checkbox:learned},"已掌握":{checkbox:mastered}
  }};
}
const progress=(...words)=>({profile:"kid",policy:2,results:words.map(value=>({value,rounds:5}))});
test("only learned, exact groups are checked. Never uncheck, create or overwrite anything else",async()=>{
  const id=lessons["robot-workshop"].page;
  const query=async()=>[page(id),page("unmatched"),page("single","石"),page("already","水",true,true),
    page("unlearned","火",false),page("multiple","春、车"),{...page("archived","车"),archived:true}];
  const touched=[];
  const patch=async(k,update)=>{touched.push(k);assert.deepEqual(update,{"已掌握":{checkbox:true}})};
  const first=await syncMastery(progress("robot","车","水","火","石"),query,patch);
  assert.deepEqual(touched,["single"]);
  assert.deepEqual(first.done,["石","水"]);
  await syncMastery(progress(...lessons["robot-workshop"].words,"春","车"),query,patch);
  assert.deepEqual(touched,["single",id,"multiple"]);
});
test("reject short progress and test profiles before Notion access", async()=>{
  for(const p of [{...progress("水"),profile:"test"}, {...progress("水"),policy:1},
    {...progress("水"),results:[{value:"水",rounds:4}]},progress("unknown")]){
    await assert.rejects(syncMastery(p,assert.fail,assert.fail),{status:400});
  }
});

test('expanded themes require all five to eight words, including in large parent selections', async()=>{
  const allWords=Object.values(lessons).flatMap(l=>l.words);
  assert.ok(allWords.length>=127);
  assert.equal(new Set(allWords).size,allWords.length);
  const expanded=Object.values(lessons).filter(l=>l.words.length>=5);
  assert.ok(expanded.length>=19);
  assert.ok(expanded.every(l=>l.words.length<=8));
  const pages=expanded.map(l=>page(l.page));
  const touched=[];
  const patch=async id=>touched.push(id);
  await syncMastery(progress(...expanded.flatMap(l=>l.words.slice(0,-1))),async()=>pages,patch);
  assert.equal(touched.length,0);
  const result=await syncMastery(progress(...allWords),async()=>pages,patch);
  assert.deepEqual(touched,pages.map(p=>p.id));
  assert.deepEqual(result.done,expanded.flatMap(l=>l.words));
  await assert.rejects(syncMastery(progress(...Array(allWords.length+19+1).fill('robot')),assert.fail,assert.fail),{status:400});
});
