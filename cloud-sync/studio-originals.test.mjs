import {test} from "node:test";
import assert from "node:assert/strict";
import {syncOriginals} from "./studio-originals.mjs";

const a = "a".repeat(32), b = "b".repeat(32);
const dashed = id => id.replace(/^(........)(....)(....)(....)(............)$/, "$1-$2-$3-$4-$5");
const ds = {reading:"1".repeat(32), fingers:"2".repeat(32), songs:"3".repeat(32)};
const options = {
  fingers:["收藏","待练习","练习中","已攻克"],
  songs:["收藏","待练习","练习中","能弹唱"]
};
const checkbox = checkbox => ({type:"checkbox", checkbox});
const reading = () => ({已学习:checkbox(false), 已掌握:checkbox(false), 毛裤喜欢:checkbox(true)});
const stage = name => ({练习进度:{type:"select", select:{name}}});
const page = (id, key, props) => ({object:"page", id:dashed(id), properties:props,
  parent:{type:"data_source_id", data_source_id:ds[key]}});
const change = (id=a, key="learned", before=false, value=true) => ({id,key,before,value});

function fixture(rows = [page(a,"reading",reading()),page(b,"reading",reading())]) {
  const pages = Object.fromEntries(rows.map(p=>[p.id.replaceAll("-",""),p]));
  const schemas = Object.fromEntries(Object.entries(options).map(([name,values])=>[
    ds[name], {id:ds[name],properties:{练习进度:{type:"select",select:{
      options:values.map((name,i)=>({name,id:"opt"+i}))
    }}}}
  ]));
  const calls = [], patches = [];
  const state = {pages, schemas, calls, patches};
  async function query(method,path,body,attempts) {
    calls.push([method,path]);
    if (path.startsWith("/data_sources/")) {
      assert.equal(method,"GET");
      const id=path.slice("/data_sources/".length).replaceAll("-","");
      assert.ok(schemas[id], "only a known data source may be fetched");
      return structuredClone(schemas[id]);
    }
    assert.match(path,/^\/pages\/[a-f0-9]{32}$/);
    const id=path.slice("/pages/".length), p=pages[id];
    if (!p) throw Object.assign(new Error("not found"),{status:404});
    if (method==="GET") {
      state.beforeRead?.(p);
      return structuredClone(p);
    }
    assert.equal(method,"PATCH");
    assert.deepEqual(Object.keys(body),["properties"]);
    assert.equal(attempts,1);
    patches.push({id,...body});
    for (const [name, prop] of Object.entries(body.properties)) {
      if (prop.select) {
        const choices=schemas[p.parent.data_source_id].properties.练习进度.select.options;
        const choice=choices.find(v=>v.id===prop.select.id);
        assert.ok(choice);
        p.properties[name]=stage(choice.name).练习进度;
      } else p.properties[name]=checkbox(prop.checkbox);
    }
    const response=structuredClone(p);
    state.afterWrite?.(p);
    return response;
  }
  state.sync=(changes,room="reading",field="progress")=>syncOriginals({
    room,field,changes,query,source:async key=>dashed(ds[key])
  });
  return state;
}

test("preflight rejects malformed fields without any requests",async()=>{
  const f=fixture();
  await f.sync([]);
  for (const input of [
    undefined, null, {}, [null], [{id:a,key:"learned",before:false}], [change("abc")],
    [change(dashed(a))], [change(a,"mastered",0)], [change(a,"learned",false,"true")],
    [change(a,"stage","收藏","练习中")], [change(a,"page")], [change(a,"constructor")],
    [change(a,"favorite",true,null)], [{...change(),url:"unused"}],
    [change(),change(a,"learned",true,false)]
  ]) await assert.rejects(f.sync(input),{status:400});
  await assert.rejects(f.sync([change()],"museum"),{status:400});
  await assert.rejects(f.sync([change()],"reading","logs"),{status:400});
  await assert.rejects(f.sync([change()],"guitar"),{status:400});
  await assert.rejects(f.sync([change(a,"stage","收藏","自定义")],"guitar"),{status:400});
  assert.deepEqual(f.calls,[]);
});

test("one checkbox PATCH per page, explicit fields only, no-op and retries skipped",async()=>{
  const f=fixture(), changes=[
    change(),change(a.toUpperCase()),change(a,"mastered",false,false),change(a,"favorite",true,false),
    change(b,"mastered")
  ];
  await f.sync(changes);
  assert.deepEqual(f.patches,[
    {id:a,properties:{已学习:{checkbox:true},毛裤喜欢:{checkbox:false}}},
    {id:b,properties:{已掌握:{checkbox:true}}}
  ]);
  assert.deepEqual(f.calls.at(-1),["GET","/pages/"+b]);
  await f.sync(changes);
  assert.equal(f.patches.length,2);
  assert.equal(f.pages[b].properties.已学习.checkbox,false);
});

test("renamed mastery checkbox is supported but ambiguous/missing/mistyped fields fail closed",async()=>{
  const f=fixture(), p=f.pages[b].properties;
  delete p.已掌握;
  await assert.rejects(f.sync([change(),change(b,"mastered")]),{status:409});
  p.已精通={type:"rich_text",rich_text:[]};
  await assert.rejects(f.sync([change(),change(b,"mastered")]),{status:409});
  p.已精通=checkbox(false); p.已掌握=checkbox(false);
  await assert.rejects(f.sync([change(),change(b,"mastered")]),{status:409});
  assert.equal(f.patches.length,0);
  delete p.已掌握;
  await f.sync([change(b,"mastered")]);
  assert.deepEqual(f.patches[0].properties,{已精通:{checkbox:true}});
});

test("a late disallowed page blocks the whole batch, even for no-op inputs",async()=>{
  for (const invalid of [
    {archived:true}, {in_trash:true}, {id:a}, {parent:null}, {parent:{database_id:ds.reading}},
    {parent:{data_source_id:ds.songs}},{parent:{type:"page_id",data_source_id:ds.reading}}
  ]) {
    const f=fixture();
    Object.assign(f.pages[b],invalid);
    await assert.rejects(f.sync([change(),change(b,"favorite",true,true)]),{status:404});
    assert.equal(f.patches.length,0);
  }
});

test("guitar selects only a current option ID specific to each source",async()=>{
  const f=fixture([page(a,"fingers",stage("练习中")), page(b,"songs",stage("收藏"))]);
  const changes=[change(a,"stage","练习中","已攻克"),change(b,"stage","收藏","能弹唱")];
  await f.sync(changes,"guitar");
  assert.deepEqual(f.patches.map(p=>p.properties),Array(2).fill({练习进度:{select:{id:"opt3"}}}));
  assert.equal(f.pages[a].properties.练习进度.select.name,"已攻克");
  assert.equal(f.pages[b].properties.练习进度.select.name,"能弹唱");
  await f.sync(changes,"guitar");
  assert.equal(f.patches.length,2);
  assert.equal(f.calls.filter(([,path])=>path.startsWith("/data_sources/")).length,2);
});

test("guitar conflict, invalid cross-source option, or removed schema option prevents all updates",async()=>{
  const f=fixture([page(a,"fingers",stage("练习中")),page(b,"songs",stage("待练习"))]);
  const first=change(a,"stage","练习中","已攻克");
  for (const [before,value,status] of [["收藏","能弹唱",409],["待练习","已攻克",400]]) {
    await assert.rejects(f.sync([first,change(b,"stage",before,value)],"guitar"),{status});
  }
  f.schemas[ds.songs].properties.练习进度.select.options.pop();
  await assert.rejects(f.sync([first,change(b,"stage","待练习","能弹唱")],"guitar"),{status:409});
  assert.equal(f.patches.length,0);
});

test("pre-patch read catches a concurrent change and post-patch GET catches divergence",async()=>{
  const f=fixture([page(a,"fingers",stage("收藏"))]);
  let reads=0;
  f.beforeRead=p=>{if(++reads===2)p.properties=stage("待练习")};
  await assert.rejects(f.sync([change(a,"stage","收藏","练习中")],"guitar"),{status:409});
  assert.equal(f.patches.length,0);
  const g=fixture();
  g.afterWrite=p=>{p.properties.已学习=checkbox(false)};
  await assert.rejects(g.sync([change()]),{status:409});
  assert.equal(g.patches.length,1);
});

test("acknowledgement lost after first write is retried without replaying that page",async()=>{
  const f=fixture(), batch=[change(a),change(b)];
  f.afterWrite=()=>{throw new Error("lost acknowledgement")};
  await assert.rejects(f.sync(batch),/lost acknowledgement/);
  delete f.afterWrite;
  await f.sync(batch);
  assert.deepEqual(f.patches.map(p=>p.id),[a,b]);
});
