import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { catalog, studioRoutes, studioService } from './studio.mjs';

// All page IDs, login IDs and attachments are synthetic; tests must run offline.
const owner = 'fixture-user';
const pageId = 'a'.repeat(32);
const secondId = 'b'.repeat(32);
const origin = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/';
const field = (type, value) => ({ type, [type]: value });
const str = value => field('rich_text', [{ plain_text: value }]);
const title = value => field('title', [{ plain_text: value }]);
const option = name => field('select', { name });
const list = (results, cursor = null) => ({ results, has_more: !!cursor, next_cursor: cursor });
const page = (properties, id = pageId) => ({ id, object: 'page', properties });
const attachment = (name, url = origin + 'test.pdf') => ({ type: 'file', name, file: { url } });
const readText = prop => prop.rich_text.map(v => v.text?.content ?? v.plain_text).join('');
const ids = ['reading', 'museum', 'notebook', 'fingers', 'songs', 'hifi', 'sets', 'running'];

function useFixtures(t, discover = []) {
  for (const id of ids) {
    const key = 'STUDIO_DS_' + id.toUpperCase();
    const orig = process.env[key];
    if (discover.includes(id)) delete process.env[key];
    else process.env[key] = id;
    t.after(() => {
      if (orig === undefined) delete process.env[key];
      else process.env[key] = orig;
    });
  }
}

// Implements only the Notion endpoints used by Studio, with the same module filter,
// read-after-write semantics and 25-value inline limit as the Notion API.
function backend(t, data = {}) {
  useFixtures(t);
  const notes = [], writes = [], locks = new Map(), calls = [];
  let serial = Promise.resolve();
  const firestore = {
    collection(name) { return { doc: id => name + '/' + id }; },
    runTransaction(work) {
      const job = serial.then(() => work({
        get: async key => ({ data: () => locks.get(key) }),
        set: (key, value) => locks.set(key, structuredClone(value)),
        delete: key => locks.delete(key)
      }));
      serial = job.catch(() => {});
      return job;
    }
  };
  async function request(method, path, version, body) {
    assert.equal(version, '2025-09-03');
    calls.push([method, path]);
    if (path === '/data_sources/notebook/query') {
      assert.equal(method, 'POST');
      assert.equal(body.filter.property, '模块');
      const selected = notes.filter(p => readText(p.properties.模块) === body.filter.rich_text.equals);
      return list(structuredClone(selected).map(p => {
        p.properties.内容.rich_text = p.properties.内容.rich_text.slice(0, 25);
        return p;
      }));
    }
    const source = path.match(/^\/data_sources\/(\w+)\/query$/)?.[1];
    if (source) {
      assert.equal(method, 'POST');
      assert.ok(ids.includes(source));
      return list(data[source] || []);
    }
    if (data.original && path==='/pages/'+pageId) {
      if (method==='PATCH') {
        data.patched.push(body.properties);
        for(const [k,v] of Object.entries(body.properties))Object.assign(data.original.properties[k],v);
      } else assert.equal(method,'GET');
      return structuredClone(data.original);
    }
    if (path.startsWith('/blocks/')) return list(data.blocks || []);
    if (path.includes('/properties/')) {
      const note = notes.find(n => path.startsWith('/pages/' + n.id + '/properties/'));
      const parts = note.properties.内容.rich_text;
      const start = Number(new URLSearchParams(path.split('?')[1]).get('start_cursor'));
      return list(parts.slice(start, start+20).map(rich_text => ({ rich_text })),
        parts.length > start+20 ? String(start+20) : null);
    }
    if (method === 'POST' && path === '/pages' || method === 'PATCH' && path.startsWith('/pages/')) {
      let note = notes.find(n => path === '/pages/' + n.id);
      if (method === 'POST') {
        assert.equal(body.parent.data_source_id, 'notebook');
        note = page({}, randomUUID());
        notes.push(note);
      }
      assert.ok(note, 'writes must stay inside the notebook');
      note.properties = structuredClone(body.properties);
      note.properties.内容.id = 'content';
      if (data.alter) data.alter(note);
      writes.push(method);
      return note;
    }
    assert.fail('unexpected operation ' + method + ' ' + path);
  }
  return { service: studioService(request, () => firestore), notes, writes, calls, locks };
}

test('catalog exposes only the five Studio rooms and intended fields, never temporary file URLs', () => {
  assert.deepEqual([...studioRoutes].sort(), ['guitar','hifi','museum','reading','running']);
  const reading = catalog('reading', { reading: [page({
    材料: title('Tiny Seed'), 学习模块: option('英文学习'), 页数: field('number', 3),
    已学习: field('checkbox', true), 已掌握: field('checkbox', false), 毛裤喜欢: field('checkbox', true),
    共读进度: str('第 2 页'), 上次共读: field('date',{ start: '2026-01-07' }),
    原文件: field('files',[attachment('Seed.PDF')]), 额外字段: str('do not export')
  })] });
  assert.equal(reading.items[0].hasPdf, true);
  assert.equal(reading.items[0].lang, 'en');
  assert.equal(reading.items[0].title, 'Tiny Seed');
  assert.deepEqual(reading.progress[pageId], {
    page: 2, learned: true, mastered: false, favorite: true, updatedAt: Date.parse('2026-01-07')
  });
  const scores = catalog('guitar', {
    fingers: [page({曲目:title('Exercise 1'), 技巧标签:field('multi_select',[{name:'基础'}]), 曲谱:field('files',[attachment('One.pdf')])})],
    songs: [page({曲目:title('Exercise 2'), 版本:str('3 页'), 曲谱:field('files',[attachment('Two.txt')])},secondId)]
  });
  assert.deepEqual(scores.items.map(s=>[s.kind,s.hasFile,s.pages]),[['指弹',true,0],['弹唱',false,3]]);
  assert.deepEqual(scores.items[0].techniques,['基础']);
  const museum = catalog('museum',{museum:[
    page({片段类型:option('创作'), 片段:title('Sketch')}),
    page({片段类型:option('提问'), 片段:title('do not export')},secondId)
  ]});
  assert.equal(museum.items.length,1);
  assert.equal(museum.items[0].title,'Sketch');
  const listening = catalog('hifi',{hifi:[page({器材:title('Device')})],sets:[page({搭配:title('Pair')})]});
  assert.equal(listening.items[0].title,'Device');
  assert.equal(listening.pairs[0].name,'Pair');
  const running = catalog('running',{running:[page({鞋款:title('Test'), '累计里程（km）':field('number',12.34)})]});
  assert.equal(running.items[0].km,12.34);
  assert.doesNotMatch(JSON.stringify([reading,scores,museum]), /amazonaws|do not export/);
});

test('source discovery requires exact name, schema and one live match, including later pages', async t => {
  useFixtures(t,['reading']);
  const source = {id:'books',title:[{plain_text:'Learning Resources｜学习资源'}],properties:{材料:{},已学习:{}}};
  const paths=[];
  const service = studioService(async (_method,path,_version,body) => {
    paths.push(path);
    if (path === '/search') {
      assert.equal(body.filter.value,'data_source');
      return body.start_cursor
        ? list([source])
        : list([{...source,archived:true},{...source,properties:{}},{...source,title:[{plain_text:'Learning Resources'}]}],'next');
    }
    if (path === '/data_sources/books/query') return list([page({材料:title('One')}),{...page({}),in_trash:true}]);
    if (path === '/data_sources/notebook/query') return list([]);
    assert.fail('unexpected data source');
  });
  assert.equal((await service.read('reading')).data.items.length,1);
  assert.deepEqual(paths.slice(0,3),['/search','/search','/data_sources/books/query']);
  for (const results of [[],[source,{...source,id:'other'}]]) {
    const bad=studioService(async (_method,path) => {assert.equal(path,'/search');return list(results)});
    await assert.rejects(bad.read('reading'),{status:503});
  }
});

test('files are limited to the selected room, eligible live entries, valid index and Notion-hosted attachments', async t => {
  const rows={reading:[page({原文件:field('files',[
    {name:'linked.pdf',type:'external',external:{url:'https://example.invalid/other'}},
    attachment('ignored.txt'),attachment('read.pdf'),attachment('other.pdf','https://example.invalid/other')
  ])}),{...page({原文件:field('files',[attachment('archived.pdf')])},secondId),archived:true}],
    museum:[page({片段类型:option('计划')})]};
  const {service}=backend(t,rows);
  const get=t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(String(url),origin+'test.pdf');
    assert.equal(opts.redirect,'error');
    return new Response('%PDF-1.4\n%%EOF',{headers:{'Content-Type':'application/pdf'}});
  });
  for (const args of [['reading',secondId,0],['guitar',pageId,0],['museum',pageId,0],['reading',pageId,-1],['reading',pageId,31],['running',pageId,0]]) {
    await assert.rejects(service.file(...args),{status:404});
  }
  await assert.rejects(service.file('reading',pageId,1),{status:403});
  assert.equal(get.mock.callCount(),0);
  const result=await service.file('reading',pageId,0);
  assert.equal(result.mime,'application/pdf');
  assert.equal(result.buf.toString(),'%PDF-1.4\n%%EOF');
  assert.equal(get.mock.callCount(),1);
});

test('PDF and museum downloads check content type, PDF signature and size before returning files',async t=>{
  const {service}=backend(t,{
    songs:[page({曲谱:field('files',[attachment('a.pdf')])})],
    museum:[page({片段类型:option('创作')})],
    blocks:[{type:'image',image:{type:'file',file:{url:origin+'art.png'}}}]
  });
  let mime='text/plain', content='not an attachment', size='17';
  t.mock.method(globalThis,'fetch',async()=>new Response(content,{headers:{'content-type':mime,'content-length':size}}));
  await assert.rejects(service.file('guitar',pageId,0),{status:415});
  mime='application/pdf';
  await assert.rejects(service.file('guitar',pageId,0),{status:415});
  await assert.rejects(service.file('museum',pageId,0),{status:415});
  size='75000000';
  await assert.rejects(service.file('museum',pageId,0),{status:422});
  content=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
  size=String(content.length);mime='image/png';
  assert.deepEqual(await service.file('museum',pageId,0),{mime,buf:content});
});

const batch=(rev='',value=[pageId])=>({requestId:randomUUID(),field:'stars',value,rev});
test('writes are allowlisted by module and reject missing revisions and oversized records before acquiring a lock', async t=>{
  const {service,calls,locks}=backend(t);
  for(const invalid of [{field:'items'},{field:'runs'},{rev:null},{requestId:''},{value:'not an array'}]){
    await assert.rejects(service.save('museum',{...batch(),...invalid},owner),{status:400});
  }
  await assert.rejects(service.save('guitar',{...batch('',[{note:'n'.repeat(85000)}]),field:'logs'},owner),{status:413});
  assert.equal(calls.length,0);
  assert.equal(locks.size,0);
});

test('owner writes verify Notion readback, retry idempotently and preserve a newer revision against stale writes',async t=>{
  const {service,notes,writes,locks}=backend(t);
  const first=batch();
  const ack=await service.save('museum',first,owner);
  assert.equal(ack.rev,first.requestId);
  assert.deepEqual(await service.save('museum',first,owner),ack);
  await assert.rejects(service.save('museum',{...first,value:[secondId]},owner),{status:409});
  assert.deepEqual(writes,['POST']);
  await assert.rejects(service.save('museum',batch('',[]),owner),{status:409});
  const live=await service.read('museum');
  assert.equal(live.versions.stars,first.requestId);
  assert.deepEqual(live.data.stars,[pageId]);
  const newer=batch(first.requestId,[secondId]);
  await service.save('museum',newer,owner);
  assert.deepEqual(writes,['POST','PATCH']);
  assert.deepEqual((await service.read('museum')).data.stars,[secondId]);
  assert.equal(locks.size,0);
  notes.push({...structuredClone(notes[0]),id:randomUUID()});
  await assert.rejects(service.read('museum'),{status:409});
});

test('unexpected Notion readback returns a conflict and releases the Firestore lease',async t=>{
  const {service,locks}=backend(t,{alter:p=>p.properties.内容=str('[]')});
  await assert.rejects(service.save('museum',batch(),owner),{status:409});
  assert.equal(locks.size,0);
});

test('concurrent writes to the same owner and field serialize, with only one accepted stale revision',async t=>{
  const {service,writes,locks}=backend(t);
  const result=await Promise.allSettled([batch(),batch('',[secondId])].map(body=>service.save('museum',body,owner)));
  assert.equal(result.filter(v=>v.status==='fulfilled').length,1);
  assert.ok([409,429].includes(result.find(v=>v.status==='rejected').reason.status));
  assert.deepEqual(writes,['POST']);
  assert.equal(locks.size,0);
});

test('large records are restored through the paginated Notion property endpoint',async t=>{
  const {service,calls}=backend(t);
  const value=Array.from({length:55},(_,i)=>({title:'Exercise '+i,note:'练习'.repeat(355)}));
  await service.save('guitar',{...batch('',value),field:'logs'},owner);
  assert.deepEqual((await service.read('guitar')).data.logs,value);
  assert.ok(calls.some(([,path])=>path.includes('/properties/content?')&&path.includes('start_cursor=')));
});

test('the three live reading checkboxes override journal snapshots; page changes never toggle them',async t=>{
  const original={...page({材料:title('test'),已掌握:field('checkbox',false),已学习:field('checkbox',true),毛裤喜欢:field('checkbox',false)}),parent:{data_source_id:'reading'}};
  const patched=[];
  const {service}=backend(t,{reading:[original],original,patched});
  const initial=await service.read('reading');
  const value=initial.data.progress;
  value[pageId].mastered=true;
  const c={id:pageId,key:'mastered',before:false,value:true};
  const req={field:'progress',requestId:randomUUID(),value,rev:'',changes:[c]};
  const ack=await service.save('reading',req,owner);
  await service.save('reading',req,owner);
  assert.deepEqual(patched,[{已掌握:{checkbox:true}}]);
  original.properties.毛裤喜欢.checkbox=true;
  original.properties.已掌握.checkbox=false;
  const after=await service.read('reading');
  assert.deepEqual(after.data.progress[pageId],{learned:true,mastered:false,favorite:true,page:1,updatedAt:0});
  value[pageId].page=4;value[pageId].updatedAt=Date.now();
  await service.save('reading',{...req,rev:ack.rev,requestId:randomUUID(),changes:[]},owner);
  assert.equal(patched.length,1);
  const check=(await service.read('reading')).data.progress[pageId];
  assert.equal(check.page,4);assert.equal(check.favorite,true);
  await assert.rejects(service.save('reading',{...req,changes:[{...c,value:false}]},owner),{status:400});
});

test('reading opens a private page-body PDF without following URL properties or arbitrary links', async t => {
  const rows = {
    reading:[page({原文件:field('url','https://example.invalid/untrusted.pdf')})],
    blocks:[
      {type:'pdf',pdf:{type:'external',external:{url:'https://example.invalid/a.pdf'}}},
      {type:'pdf',archived:true,pdf:attachment('archived.pdf')},
      {type:'image',image:attachment('a.png')},
      {type:'pdf',pdf:{type:'file',file:{url:origin+'read.pdf'}}}
    ]
  };
  const {service}=backend(t,rows);
  const call=t.mock.method(globalThis,'fetch',async (url,opts)=>{
    assert.equal(String(url),origin+'read.pdf');
    assert.equal(opts.redirect,'error');
    return new Response('%PDF-1.4\n%%EOF',{headers:{'Content-Type':'application/pdf'}});
  });
  assert.equal((await service.file('reading',pageId,0)).mime,'application/pdf');
  await assert.rejects(service.file('reading',pageId,1),{status:404});
  await assert.rejects(service.file('reading',secondId,0),{status:404});
  assert.equal(call.mock.callCount(),1);
});
