import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import { playlistPageResolver } from "./sync-apple-music.mjs";
import { buildCatalogMeta } from "./sync-notion.mjs";

const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
function excerpt(file, from, to) {
  const code = read(file);
  const start = code.indexOf(from);
  const end = code.indexOf(to, start);
  assert.ok(start >= 0 && end > start, file + " missing " + from);
  return code.slice(start, end);
}

test("visible dashboards load the navigation helper and have valid scripts", () => {
  for (const {id,hidden,url} of JSON.parse(read("dashboards.json")).dashboards) {
    if (hidden || id === "training") continue;
    if (id === "maoku" || id === "legobank") {
      assert.match(read(id + "/index.html"), /noindex/);
      continue;
    }
    if (url.startsWith("./shared/studio/")) {
      const page = read(url + "index.html");
      assert.match(page, /src="\.\.\/shared\/studio\.js(?:\?v=\d+)?"/);
      for (const [tag, src] of page.matchAll(/<script [^>]*src="([^"]+)"/g)) {
        const code = read(url + src.split("?")[0]);
        if (tag.includes('type="module"')) {
          execFileSync(process.execPath, ["--check", "--input-type=module"], {input:code});
        } else new vm.Script(code, {filename:src});
      }
      continue;
    }
    assert.match(read(id + "/index.html"), /shared\/navigation\.js/);
    if (id !== "python-handbook") new vm.Script(read(id + "/app.js"), {filename:id});
  }
  new vm.Script(read("shared/navigation.js"));
});

test("the home page groups all visible dashboards by topic using the same cards", () => {
  const home = read("index.html");
  const sections = [...home.matchAll(/<section class="group" aria-labelledby="cat-([^"]+)">([\s\S]*?)<\/section>/g)];
  assert.deepEqual(sections.slice(-2).map(m => m[1]), ["markets", "family"]);
  const groups = {};
  for (const [, category, section] of sections) {
    assert.match(section, /class="group-desc"/);
    assert.match(section, /class="grid"/);
    const cards = [...section.matchAll(/<a class="card" href="([^"]+)" data-dash-id="([^"]+)">([\s\S]*?)<\/a>/g)];
    groups[category] = cards.map(m => m[1]);
    for (const [, , , body] of cards) {
      assert.match(body, /class="card-head"[\s\S]*<h3>.+<\/h3>[\s\S]*class="badge"[\s\S]*<p>.+<\/p>[\s\S]*class="card-go".*打开 →/);
    }
  }
  assert.deepEqual(groups.reading, ["./books/", "./cosmic/"]);
  assert.deepEqual(groups.entertainment, ["./series/", "./steam/"]);
  assert.deepEqual(groups.music, ["./music/", "./shared/studio/guitar/", "./shared/studio/hifi/"]);
  assert.deepEqual(groups.fitness, ["./training/", "./shared/studio/running/", "./arsenal/"]);
  assert.deepEqual(groups.family, ["./shared/studio/museum/", "./maoku/", "./legobank/"]);
  assert.doesNotMatch(home, /studio-reading|亲子共读室|shared\/studio\/reading\//);
  assert.doesNotMatch(read("shared/studio/index.html"), /href="\.\/reading\/"/);
  assert.match(read("shared/studio/reading/index.html"), /亲子共读室/);
  const visible = JSON.parse(read("dashboards.json")).dashboards.filter(d => !d.hidden);
  assert.deepEqual(Object.values(groups).flat(), visible.map(d => d.url));
  assert.equal(new Set(visible.map(d => d.id)).size, visible.length);
  assert.match(home, /<footer>[\s\S]*href="\.\/shared\/studio\/"/);
  assert.doesNotMatch(home, /studio-group/);
});

test("a failed catalog source keeps its own last successful timestamp", () => {
  const data = buildCatalogMeta({syncedAt:"new", succeeded:["a"], failed:["b"],
    previousMeta:{sources:{b:{updatedAt:"old"}}}});
  assert.equal(data.sources.a.updatedAt, "new");
  assert.equal(data.sources.b.updatedAt, "old");
  assert.equal(data.sources.b.status, "fallback");
});

// Run the browser's real queue, request and auth handlers without accessing Firebase.
function client(storage = new Map(), dashboard = "books", handlers = {}) {
  const listeners = {};
  const context = {
    crypto, console, Response, setTimeout:()=>1, clearTimeout:()=>{}, listeners, navigator:{onLine:true},
    addEventListener:(name,fn)=>{listeners[name]=fn;},
    location:{protocol:"https:", reload(){}}, document:{readyState:"complete", addEventListener(){}},
    localStorage:{
      getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k),
    },
    auth:{getAuth:()=>({}), onAuthStateChanged:(_,fn)=>{ context.login=fn; }},
    app:{getApps:()=>[], initializeApp:()=>({})},
    fetch:async (url,options) => {
      if (url.includes("/api/sync/")) return context.send(JSON.parse(options.body));
      return Response.json({ok:true,records:{}});
    },
    send:async ()=>Response.json({ok:true}),
  };
  context.window = context;
  const js = read("shared/notion-sync.js").replace(/import\(\x60https:\/\/www\.gstatic\.com\/firebasejs\/.*?\/firebase-(app|auth)\.js\x60\)/g,"window.$1");
  vm.runInNewContext(js, context);
  context.api = context.GaryNotionSync;
  context.api.register(dashboard, {hideWidget:true,...handlers});
  return context;
}
async function signedIn(storage) {
  const ctx = client(storage);
  await new Promise(resolve => setImmediate(resolve));
  await ctx.login({uid:"owner", getIdToken:async()=>"fake-token"});
  assert.equal(ctx.api.isSignedIn(), true);
  return ctx;
}
test("guest, legacy and verified queues stay isolated across reloads",async () => {
  const store = new Map([["personal","private"],["gary.notion-sync.queue.v1.books",'[{"id":"old","patch":{"progress":11}}]']]);
  const guest = client(store).api;
  assert.equal(guest.readStored("personal"), null);
  guest.push("books",{id:"guest",patch:{progress:20}});
  const {api} = await signedIn(store);
  assert.equal(api.readStored("personal"),"private");
  assert.equal(api.pendingCount(),0);
  assert.ok(store.has("gary.notion-sync.queue.v1.books"));
  assert.equal(guest.pendingCount(),1);
  api.push("books",{id:"owner",patch:{progress:30}});
  const fresh = client(store).api;
  assert.equal(fresh.readStored("personal"),null);
  assert.equal(fresh.getQueue()[0].id,"guest");
});
test("acknowledging an edit preserves newer edits, updates their baseline and keeps new items", async () => {
  const ctx = await signedIn();
  const {api} = ctx;
  api.push("books",{id:"a",patch:{progress:20},before:{progress:0}});
  ctx.send = async () => {
    api.push("books",{id:"a",patch:{progress:45}});
    api.push("books",{id:"b",patch:{rating:8}});
    return Response.json({ok:true});
  };
  await api.flushQueue();
  const queue = api.getQueue();
  assert.equal(queue.length,2);
  assert.equal(queue[0].patch.progress,45);
  assert.equal(queue[0].before.progress,20);
  ctx.send = async () => Response.json({ok:true});
  await api.flushQueue();
  assert.equal(api.pendingCount(),0);
});
test("403 stops the batch without dropping later items",async () => {
  const ctx = await signedIn();
  for (const id of ["a","b","c"]) ctx.api.push("books",{id,patch:{progress:10}});
  ctx.send = async () => Response.json({}, {status:403});
  await ctx.api.flushQueue();
  assert.equal(ctx.api.pendingCount(),3);
  assert.equal(ctx.api.getQueue()[1].status,"pending");
});
test("a skipped write is retryable and a field conflict stays in the queue",async () => {
  const ctx = await signedIn();
  for (const id of ["a","b"]) ctx.api.push("books",{id,patch:{progress:10}});
  ctx.send = async op => op.id === "a" ? Response.json({skipped:true}) : Response.json({code:"FIELD_CONFLICT"}, {status:409});
  await ctx.api.flushQueue();
  assert.equal(ctx.api.getQueue()[0].status, "failed");
  assert.equal(ctx.api.getQueue()[1].status, "conflict");
  ctx.send = async () => Response.json({ok:true});
  await ctx.api.flushQueue();
  assert.equal(ctx.api.getQueue()[0].id,"b");
});
test("storage denial is visible and in-memory state survives", () => {
  const ctx = client();
  ctx.localStorage.setItem = () => { throw Error("quota"); };
  assert.equal(ctx.api.saveStored("records","draft"),false);
  assert.equal(ctx.api.readStored("records"),"draft");
  assert.equal(ctx.api.hasStorageError(),true);
});

test("English flashcards use the displayed five-minute default and cap only that round", () => {
  const file = "business-english/app.js";
  const select = excerpt("business-english/index.html", '<select id="flashScope"', "</select>");
  const scope = { value: select.match(/<option value="([^"]+)"/)[1] };
  const entries = Array.from({length: 100}, (_, i) => ({
    term: String(i), collection: "MD&A", mastery: i < 3 ? "已掌握" : i === 99 ? "复习中" : "待学"
  }));
  const {state, rebuildFlashDeck} = vm.runInNewContext([
    excerpt(file, "const MASTERY_CYCLE =", "const COLLECTION_GROUPS"),
    excerpt(file, "const state = {", "function readLocalMastery"),
    excerpt(file, "function rebuildFlashDeck(", "function renderFlashcard("),
    "({state, rebuildFlashDeck})"
  ].join("\n"), {
    el: id => id === "flashScope" ? scope : null, allEntries: () => entries,
    effectiveMastery: entry => entry.mastery, localMastery: {}
  });
  rebuildFlashDeck();
  assert.equal(state.flashScope, scope.value);
  assert.equal(state.flashDeck.length, 10);
  assert.equal(state.flashDeck[0].mastery, "复习中");
  assert.ok(state.flashDeck.every(e => e.mastery !== "已掌握"));
  for (const [value, size] of [["已掌握",3], ["due",97], ["all",100], ["quick",10]]) {
    state.flashScope = value;
    rebuildFlashDeck();
    assert.equal(scope.value, value);
    assert.equal(state.flashDeck.length, size);
  }
  entries.length = 7;
  rebuildFlashDeck();
  assert.equal(state.flashDeck.length, 4);
  entries.length = 3;
  rebuildFlashDeck();
  assert.equal(state.flashDeck.length, 0);
});

test("series increments only recognized progress and preserves episode counts", () => {
  const bump = vm.runInNewContext(excerpt("series/app.js","function bumpProgress","  const drafts") + "bumpProgress");
  for (const [text,next] of [["","S1E1"],["S02E09","S02E10"],["3/10","4/10"],["第2季第3集","第2季第4集"],["10/10",""],["第二季",""],["第3季",""]]) assert.equal(bump(text), next);
});
test("cosmic JSON and Markdown recovery preserve valid reading dates", () => {
  const parse = vm.runInNewContext(excerpt("cosmic/app.js","function readBackup","function mergeBackups") + "readBackup", {
    catalog:{books:[{id:"x"}]}, statuses:{reading:"在读"}, blankState:()=>({books:[],records:{},notes:[]}),atob, TextDecoder
  });
  const raw = JSON.stringify({version:1,books:[],notes:[],records:{x:{
    status:"reading",startDate:"2026-10-20",endDate:"2026-02-30",lastExperienceDate:"2026-12-01"}}});
  for (const value of [raw,"<!-- cosmic-archive-backup "+Buffer.from(raw).toString("base64")+" -->"]) {
    const rec = parse(value).records.x;
    assert.equal(rec.startDate,"2026-10-20");
    assert.equal(rec.endDate,"");
    assert.equal(rec.lastExperienceDate,"2026-12-01");
  }
});
test("London fixtures honor BST, GMT and the spring gap", () => {
  const london = vm.runInNewContext(excerpt("arsenal/app.js","const ukClock", "const localMatch") + "london");
  assert.equal(london({date:"2027-05-01", time:"15:00"}),Date.parse("2027-05-01T14:00Z"));
  assert.equal(london({date:"2027-01-01", time:"15:00"}),Date.parse("2027-01-01T15:00Z"));
  assert.ok(Number.isNaN(london({date:"2027-03-28", time:"01:30"})));
});
test("NYSE holidays, early closes, DST and out-of-calendar dates", () => {
  const nodes = {};
  const update = vm.runInNewContext(excerpt("markets/app.js","const newYorkParts","const singaporeTime")
    + excerpt("markets/app.js","const nyseHolidays","function updateClocks") + "updateMarketSession",
    {document:{querySelector:id=>nodes[id] ||= {dataset:{}}}});
  for (const [date,word] of [["2026-12-25T16:00Z","假日休市"],["2026-12-24T18:01Z","盘后时段"],
    ["2027-07-05T15:00Z","假日休市"],["2027-07-06T13:30Z","正式交易"]]) {
    update(new Date(date));
    assert.equal(nodes["#pulse-session-value"].textContent,word);
  }
  update(new Date("2031-01-01T15:00Z"));
  assert.match(nodes["#pulse-session-sub"].textContent,/推算/);
});

test("playlist update and removal use Apple ID and skip conflicting page hints", () => {
  const text = plain_text => ({rich_text:[{plain_text}]});
  const page = (id,aid) => ({id,properties:{"曲目":text("Same"),"艺人":text("Artist"),"Apple ID":text(aid)}});
  const find = playlistPageResolver([page("p1","123"),page("p2","456")]);
  const track = {title:"Same",artist:"Artist"};
  assert.equal(find({...track,appleId:"456"}),"p2");
  assert.equal(find({...track,appleId:"789"}),undefined);
  assert.throws(()=>find({...track,appleId:"456",notionId:"p1"}),/不符/);
  assert.throws(()=>find(track),/多个页面/);
});

test("undo import is scoped to unchanged records", () => {
  const ctx = client();
  ctx.confirm = () => true;
  ctx.alert = () => {};
  const button = {};
  let value = 5;
  const undo = () => {
    ctx.api.saveStored("before", "3");
    ctx.api.offerUndo("before",button,()=>value,before=>{value=before;});
  };
  undo();
  button.onclick();
  assert.equal(value,3);
  undo();
  value = 9;
  button.onclick();
  assert.equal(value,9);
});

test("a new edit cannot be removed by an earlier failed request", async () => {
  const ctx = await signedIn();
  ctx.api.push("books",{id:"a",patch:{progress:1}});
  ctx.send = async () => {
    ctx.api.push("books",{id:"a",patch:{progress:2}});
    return Response.json({code:"FIELD_CONFLICT"},{status:409});
  };
  await ctx.api.flushQueue();
  assert.equal(ctx.api.getQueue()[0].status, "pending");
  assert.equal(ctx.api.getQueue()[0].patch.progress, 2);
});

function englishDesk() {
  const folder = "business-english/";
  const context = vm.createContext({ window: {}, document: {querySelectorAll: () => []} });
  for (const name of ["financial", "filings", "glosses", "negotiation"]) {
    vm.runInContext(read(folder + name + ".js"), context);
  }
  const lessons = context.window.ENGLISH_FINANCIAL || [];
  context.window.BUSINESS_ENGLISH_SEED = [
    ...lessons.slice(0, 100).map((e) => ({
      term: e.term,
      meaning: e.meaning || ("示例释义：" + e.term),
      group: e.group || "收入与利润",
      collection: "MD&A",
      example: e.example || ("Example sentence for " + e.term),
      translation: e.translation || "示例中文翻译",
      mastery: "待学",
    })),
    { term: "synthetic show term 1", meaning: "示例会议词条1", group: "会议讨论", collection: "继承之战", example: "We need alignment.", translation: "我们需要达成一致。", mastery: "待学" },
    { term: "synthetic show term 2", meaning: "示例会议词条2", group: "会议讨论", collection: "继承之战", example: "Let's circle back.", translation: "我们回头再跟进。", mastery: "待学" },
    { term: "synthetic show term 3", meaning: "示例会议词条3", group: "会议讨论", collection: "继承之战", example: "Keep it tight.", translation: "保持紧凑。", mastery: "待学" },
  ];
  return vm.runInContext([
    excerpt(folder + "app.js", "const COLLECTION_GROUPS =", "let publicCatalog"),
    excerpt(folder + "app.js", "function entryKey(", "function readLocalMastery"),
    excerpt(folder + "app.js", "function issuerMatches(", "function language("),
    excerpt(folder + "app.js", "function highlight(", "const companyName"),
    "({seed, lessons, talks, reports, combine, content, frequency, highlight, corpusSize})",
  ].join("\n"), context);
}

test("English study cards preserve existing IDs and only a live catalog can confirm a missing row", () => {
  const {seed, lessons, talks, combine} = englishDesk();
  const catalog = seed.map((e, i) => ({...e, pageId: String(i), mastery:"复习中"}));
  const rows = combine(catalog);
  assert.equal(rows.length, lessons.length + talks.length + 3);
  assert.equal(combine(catalog,false).filter(e=>e.localOnly).length,0);
  assert.equal(rows.filter(e=>e.localOnly).length, lessons.length - 100 + talks.length);
  for (const old of catalog) {
    const now = rows.find(e=>e.pageId === old.pageId);
    assert.equal(now.term, old.term);
    assert.equal(now.mastery, "复习中");
    assert.equal(now.collection, old.collection);
    assert.ok(!now.localOnly);
  }
  assert.equal(talks.length, 48);
  assert.equal(new Set(talks.map(e=>e.group)).size, 6);
  assert.ok(talks.every(e=>e.cue && e.cueZh && e.example && e.translation && e.usage));
  const attached = combine([...catalog, {...talks[0], pageId:"new"}]);
  assert.equal(attached.length, rows.length);
  assert.ok(!attached.find(e=>e.pageId==="new").localOnly);
  const additions = rows.filter(e=>e.localOnly).map(({term,collection,examples,example},i)=>({
    term,collection,example:examples?.[0].en || example,pageId:"new"+i,mastery:"已掌握"
  }));
  const linked=combine([...catalog,...additions]);
  assert.equal(linked.length, lessons.length + talks.length + 3);
  assert.equal(linked.filter(e=>e.mastery==="已掌握").length, lessons.length - 100 + talks.length);
  assert.ok(linked.every(e=>e.pageId && !e.localOnly && !e.userExample));
});

function englishGrades(sync,localMastery) {
  const file="business-english/app.js";
  const {lessons,talks,seed}=englishDesk();
  const extensions=[...lessons,...talks].filter(e=>!seed.some(s=>s.term===e.term && s.collection===e.collection));
  return vm.runInNewContext([
    excerpt(file,"const MASTERY_CYCLE =", "const COLLECTION_GROUPS"),
    excerpt(file,"function entryKey(", "function combine("),
    excerpt(file,"function gradeQueue(", "function setMastery("),
    "let pendingGrades=gradeQueue();",
    "({extensions,entryKey,reconcileMastery,effectiveMastery,refresh(){pendingGrades=gradeQueue()}})"
  ].join("\n"), {sync,localMastery,extensions,dashboard:"business-english", saveLocalMastery(){}});
}

test("English import keeps guest grades separate, requires confirmation and runs once", async () => {
  const storage=new Map();
  const local={"商务谈判::payment terms":{mastery:"复习中",updated:"2026-12-01"}};
  const guest=client(storage,"business-english");
  const grades=englishGrades(guest.api,local);
  grades.reconcileMastery(grades.extensions,true);
  assert.equal(guest.api.pendingCount(),1);
  const owner=client(storage,"business-english");
  await new Promise(resolve=>setImmediate(resolve));
  await owner.login({uid:"owner",getIdToken:async()=>"test"});
  assert.equal(owner.api.pendingCount(),0);
  assert.equal(owner.api.pendingImports(),1);
  owner.confirm=()=>false;
  owner.api.importPending();
  assert.equal(owner.api.pendingCount(),0);
  owner.confirm=()=>true;
  owner.api.importPending();
  assert.equal(owner.api.getQueue()[0].patch.mastery,"复习中");
  assert.equal(owner.api.pendingImports(),0);
  grades.reconcileMastery(grades.extensions,true);
  assert.equal(guest.api.pendingCount(),0);
});

test("New Notion page timestamps cannot mask older local grades or replay them after a remote reset", () => {
  const sync=client(new Map(),"business-english").api;
  const local={
    "MD&A::attributable to":{mastery:"已掌握",updated:"2026-11-01"},
    "商务谈判::payment terms":{mastery:"复习中",updated:"2026-11-02"}
  };
  const grades=englishGrades(sync,local);
  const rows=grades.extensions.map(({term,collection},i)=>({
    term,collection,pageId:"page"+i,mastery:term==="payment terms"?"已掌握":"待学",updated:"2026-12-29"
  }));
  const financial=rows.find(e=>e.term==="attributable to");
  const negotiation=rows.find(e=>e.term==="payment terms");
  grades.reconcileMastery(rows);
  grades.refresh();
  assert.equal(sync.pendingCount(),1);
  assert.equal(sync.getQueue()[0].before.mastery,"待学");
  assert.equal(sync.getQueue()[0].pageId,financial.pageId);
  assert.equal(grades.effectiveMastery(financial),"已掌握");
  assert.equal(grades.effectiveMastery(negotiation),"已掌握");
  sync.removeQueueItems("business-english",()=>true);
  grades.refresh();
  grades.reconcileMastery(rows);
  assert.equal(grades.effectiveMastery(financial),"待学");
  assert.equal(sync.pendingCount(),0);
});

test("English fetches fresh progress on sign-in and return to the tab", async () => {
  const calls=[];
  const ctx=client(new Map(),"business-english",{refreshOnResume:true});
  ctx.fetch=async url=>{calls.push(url); return Response.json({ok:true,entries:[]});};
  await new Promise(resolve=>setImmediate(resolve));
  await ctx.login({uid:"owner",getIdToken:async()=>"test"});
  ctx.listeners.focus();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.filter(url=>url.endsWith("/api/state/business-english?fresh=1")).length,2);
});

test("Every MD&A lesson links to a verified issuer excerpt and works as a cloze card", () => {
  const {lessons, reports, content, frequency, highlight, corpusSize} = englishDesk();
  assert.equal(Object.keys(reports).length,18);
  assert.equal(lessons.length,157);
  assert.equal(corpusSize,1220);
  for (const r of Object.values(reports)) {
    assert.match(r.url, /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/\d+\/\d+\/.+\.htm$/);
    assert.match(r.anchor, /^#.+/);
  }
  for (const e of lessons) {
    assert.ok(e.meaning && e.group && e.translation && e.example, e.term);
    assert.ok(e.examples[0]?.zh, e.term + " needs a translated lead example");
    for (const q of e.examples) {
      assert.ok(e.hits[q.ticker][0] > 0);
      assert.ok(reports[q.ticker].quotes.includes(q.en));
      assert.match(highlight(q.en, e, true), /class="blank"/, e.term + " · " + q.ticker);
      assert.equal(content(e,q.ticker)[0].ticker, q.ticker);
    }
  }
  const driven = lessons.find(e=>e.term==="driven by");
  assert.equal(driven.count,169);
  assert.equal(frequency(driven),"高频");
  assert.equal(content(driven, "retail")[0].ticker,"WMT");
  assert.equal(content(driven, "watch")[0].ticker,"NVDA");
  assert.ok(driven.examples.every(q=>q.zh));
  assert.ok(lessons.flatMap(e=>e.examples).filter(q=>q.ticker==="WMT").every(q=>q.zh));
  const comps = lessons.find(e=>e.term==="comparable sales (comps)");
  assert.equal(comps.count,75);
  assert.equal(frequency(comps),"中频");
});

test("reference and downloadable practice bank match for all 200 stable keys", async () => {
  const {execFileSync} = await import("node:child_process");
  const {fileURLToPath} = await import("node:url");
  const {isPythonTopic} = await import("../cloud-sync/notion-codec.mjs");
  const path = fileURLToPath(new URL("../python-handbook/offline-training.zip",import.meta.url));
  const training = execFileSync("unzip",["-p",path,"offline-training.html"],{encoding:"utf8",maxBuffer:12_000_000});
  const reference = read("python-handbook/index.html").replace(/\r\n/g,"\n");
  const moduleCode = html=>html.split('<script type="module">')[1].split("</script>")[0];
  const data = code=>code.split("function workbench(")[0];
  assert.equal(data(moduleCode(reference)),data(moduleCode(training)));
  new vm.Script(moduleCode(training));
  new vm.Script(moduleCode(reference));
  // The shared navigation must not insert a third item into the two-column grid.
  assert.match(reference, /<a [^>]*href="\.\.\/"/);
  const {groups,slug} = vm.runInNewContext(data(moduleCode(reference))+"\n;({groups:P,slug:se})",{window:{}});
  const bank=JSON.parse(training.split('<script id="training-data" type="application/json">')[1].split("</script>")[0]);
  const keys=new Set(), ids=new Set();
  for (const group of groups) group.items.forEach((item,i)=>{
    const key=group.id+":"+(i+1);
    assert.ok(isPythonTopic(key),key);
    assert.equal(item.t,bank.topics[key].title);
    assert.equal(bank.topics[key].steps.length,3);
    keys.add(key);
    ids.add(group.id+"-"+(i+1)+"-"+slug(item.t));
  });
  assert.equal(keys.size,200);
  assert.equal(ids.size,200);
  assert.equal(Object.keys(bank.topics).length,200);
});
