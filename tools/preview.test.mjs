import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp, copyFile, mkdir, rm, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import path from "node:path";
import vm from "node:vm";
import { entries, entryHTML, buildPreviews } from "./build-previews.mjs";

const repo = new URL("../", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("dashboards.json", repo)));
const list = entries(manifest);

test("all dashboard routes and the Notion-only reading link get exactly five safe guest rows", () => {
  assert.equal(list.length,17);
  for (const row of manifest.dashboards.filter(row => !row.hidden)) {
    assert.ok(list.some(x => x.config.id === row.id));
  }
  assert.ok(list.some(x => x.config.id === "studio-reading"));
  assert.ok(!list.some(x => x.config.id === "flashcards"));
  for (const {config} of list) {
    const html = entryHTML(config);
    assert.match(html,/noindex/);
    assert.doesNotMatch(html,/notion\.com|data\.js|app\.js|notion-learned|<iframe|<img\b/);
    assert.equal(config.rows.length,5);
    assert.equal(new Set(config.rows.map(row => row[0])).size,5);
    assert.ok(!('privateUrl' in config));
    assert.doesNotMatch(html, /chatgpt[.]site/i);
  }
  for(const file of ["access","preview","notion-sync","private-catalog"]) {
    new vm.Script(readFileSync(new URL("shared/"+file+".js",repo),"utf8"));
  }
});

test("public output separates original static layouts, pins their hashes and excludes private journal data",async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),"dashboard-preview-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await copyFile(new URL("dashboards.json",repo),path.join(dir,"dashboards.json"));
  for (const {url} of list){
    await mkdir(path.join(dir,url),{recursive:true});
    await copyFile(new URL(url+"index.html",repo),path.join(dir,url,"index.html"));
  }
  await buildPreviews(dir);
  for (const {url,config} of list) {
    const base=path.join(dir,url);
    const html=readFileSync(path.join(base,"index.html"),"utf8");
    const layout=readFileSync(path.join(base,"layout.json"));
    const integrity="sha256-"+createHash("sha256").update(layout).digest("base64");
    assert.equal(html,entryHTML(config,integrity));
    assert.equal(JSON.parse(layout).html,readFileSync(new URL(url+'index.html',repo),'utf8'));
  }
});

test("no private content is mounted for a guest, a denied account or a revoked session during load",async()=>{
  let handler, mounted=false, active=false, release;
  const calls=[], catalogCalls=[];
  const login={}, status={};
  const ctx={
    document:{
      documentElement:{style:{}},
      getElementById:()=>({textContent:JSON.stringify({id:'books'})}),
      open:()=>{mounted=true},write(){},close(){}
    },
    location:{reload(){}},
    renderDashboardPreview:()=>({login,status}),
    GaryNotionSync:{
      connectAccess: async cb=>{handler=cb;return {}},
      isSignedIn:()=>active,
      fetchPrivateCatalog: async board=>{catalogCalls.push(board); return {books:[]};},
    },
    fetch:async url=>{
      calls.push(url);
      await new Promise(resolve=>{release=resolve});
      return {ok:true,json:async()=>({id:'books',html:'<html>shell</html>'})};
    },
    setTimeout:()=>1,clearTimeout(){},AbortSignal,addEventListener(){}
  };
  ctx.window=ctx;
  vm.runInNewContext(readFileSync(new URL("shared/access.js",repo),"utf8"),ctx);
  for(const state of [{ready:true},{ready:true,signedIn:true,denied:true},{ready:true,error:"unavailable"},{authorized:true}])handler(state);
  assert.deepEqual(calls,[]);
  assert.deepEqual(catalogCalls,[]);
  active=true;
  handler({ready:true,authorized:true});
  assert.deepEqual(calls,['./layout.json']);
  assert.deepEqual(catalogCalls,['books']);
  handler({ready:true,signedIn:false});
  release();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(mounted,false);
  assert.equal(ctx.__GARY_PRIVATE_CATALOG__,undefined);
  assert.equal(login.disabled,false);
});

test("no journal or Studio navigation hands a visitor off to a hosted site",()=>{
  for (const name of [
    'shared/preview.js','shared/access.js','shared/studio/shared/studio.js',
    'shared/studio/reading/room.js','maoku/journal.js','maoku/index.html'
  ]) {
    const js=readFileSync(new URL(name,repo),'utf8');
    assert.doesNotMatch(js,/chatgpt[.]site|privateUrl|location\.replace\(/i,name);
  }
});

test("public journal stage rejects extra files, including private packages",async t=>{
  const dir=await mkdtemp(path.join(tmpdir(),"journal-build-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  await copyFile(new URL("dashboards.json",repo),path.join(dir,"dashboards.json"));
  for (const {url} of list) {
    await mkdir(path.join(dir,url),{recursive:true});
    await copyFile(new URL(url+"index.html",repo),path.join(dir,url,"index.html"));
  }
  await copyFile(new URL('maoku/index.html',repo),path.join(dir,'maoku','archive.zip'));
  await assert.rejects(buildPreviews(dir),/Private journal in public build/);
});
