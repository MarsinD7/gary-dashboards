import {test} from 'node:test';
import assert from 'node:assert/strict';
import {albums, approveFlashcards, readAlbum} from './flashcards.mjs';
import {cardProperties} from './flashcard-album.mjs';

const owner = {uid: 'owner', provider: 'google.com', authTime: Math.floor(Date.now()/1000)};
const choice = {review: 1, profile: 'kid', kind: 'album', album: {cars: {'jade-dragon': '02-05'}}};
const mastery = {review: 1, profile: 'kid', kind: 'mastery', policy: 2, results: [{value: '石', rounds: 5}]};

function services() {
  const records = new Map();
  const pages = [];
  const get = key => ({data: () => records.get(key)});
  const db = {
    collection: name => ({doc: uid => ({key: name+'/'+uid, get() {return get(this.key)}})}),
    runTransaction: action => action({
      get: ref => get(ref.key),
      set: (ref, value) => records.set(ref.key, value),
      delete: ref => records.delete(ref.key),
    }),
  };
  return {db, records, pages, albumSource: 'private',
    async query({dataSourceId}) {
      assert.equal(dataSourceId, 'private');
      return pages;
    },
    async create({dataSourceId}, props) {
      assert.equal(dataSourceId, 'private');
      const id = props['藏品编号'].rich_text[0].text.content;
      pages.push({id, properties: {...props, '藏品编号': {rich_text: [{plain_text:id}]}}});
    },
    patch: assert.fail,
  };
}

test('all 100 album titles come from the game catalog, with separate style variants', () => {
  for (const [wing, ids] of Object.entries(albums)) {
    for (const id of ids) {
      const props = cardProperties(wing, id, '', '2026-01-01');
      assert.ok(props['藏品'].title[0].text.content);
      assert.equal(props['藏品编号'].rich_text[0].text.content, id);
      assert.equal(Boolean(props['款式']), id.includes('__'));
      assert.deepEqual(props['获得月日'].rich_text, []);
    }
  }
});

test('no automatic imports, no stale logins, no combined, legacy or sandbox writes', async () => {
  const s = services();
  await assert.rejects(readAlbum(s.db,owner.uid,{profile:'kid',album:choice.album}), {status:400});
  for (const user of [{}, {...owner,authTime:owner.authTime-300}, {...owner,provider:'password'}]) {
    for (const body of [choice,mastery]) await assert.rejects(approveFlashcards(user,body,s),{status:403});
  }
  for (const change of [{review:undefined},{profile:'test'},{results:[]},{album:{stars:55}},
    {album:{cars:{unknown:''}}},{album:{cars:{'jade-dragon':'bad'}}}]) {
    await assert.rejects(approveFlashcards(owner,{...choice,...change},s),{status:400});
  }
  await assert.rejects(approveFlashcards(owner,choice,{...s,albumSource:''}),{status:503});
  assert.equal(s.records.size,0);
  assert.equal(s.pages.length,0);
});

test('only selected collectibles enter the main album and Notion, once per ID', async () => {
  const s = services();
  const approved = await approveFlashcards(owner,choice,s);
  assert.deepEqual(approved.album.cars,choice.album.cars);
  assert.deepEqual(approved.album.gems,{});
  await approveFlashcards(owner,choice,s);
  assert.equal(s.pages.length,1);
  assert.equal(s.pages[0].properties['展馆'].select.name,'冠军车库');
  assert.match(s.pages[0].properties['藏品'].title[0].text.content,/金角青龙/);
  assert.deepEqual(await readAlbum(s.db,owner.uid,{profile:'kid'}),approved);
  assert.deepEqual((await readAlbum(s.db,'another',{profile:'kid'})).album.cars,{});
});

test('uncertain Notion response: a retry restores the approved selection without duplicating rows',async()=>{
  const s = services();
  const uncertain = async (...args) => {await s.create(...args); throw Error('connection lost')};
  await assert.rejects(approveFlashcards(owner,choice,{...s,create:uncertain}),/connection lost/);
  assert.equal(s.records.size,0);
  const res=await approveFlashcards(owner,choice,s);
  assert.deepEqual(res.album.cars,choice.album.cars);
  assert.equal(s.pages.length,1);
});

test('two parent devices cannot concurrently create the same album row', async()=>{
  const s = services();
  const query = async source=>{
    await assert.rejects(approveFlashcards(owner,choice,s),{status:409});
    return s.query(source);
  };
  await approveFlashcards(owner,choice,{...s,query});
  assert.equal(s.pages.length,1);
});

test('word approval checks five rounds and only touches the learning database', async()=>{
  const s = services();
  let writes = 0;
  s.query=async source=>{
    assert.notEqual(source.dataSourceId,s.albumSource);
    return [{id:'lesson',properties:{
      '学习模块':{select:{name:'中文识字'}}, '已学习':{checkbox:true}, '已掌握':{checkbox:false},
      '核心字':{rich_text:[{plain_text:'石'}]}
    }}];
  };
  s.patch=async(id,props)=>{
    assert.equal(id,'lesson');
    assert.deepEqual(props,{'已掌握':{checkbox:true}});
    writes++;
  };
  await assert.rejects(approveFlashcards(owner,{...mastery,results:[{value:'石',rounds:4}]},s),{status:400});
  await assert.rejects(approveFlashcards(owner,{...mastery,album:choice.album},s),{status:400});
  assert.equal(writes,0);
  assert.deepEqual((await approveFlashcards(owner,mastery,s)).done,['石']);
  assert.equal(writes,1);
  assert.equal(s.records.size+s.pages.length,0);
});
