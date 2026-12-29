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
    if (config.privateUrl) {
      const url=new URL(config.privateUrl);
      assert.equal(url.origin,'https://studio-living-xm7k4.swiftshore3.chatgpt.site');
      assert.equal(url.pathname,'/'+config.id.replace('studio-','')+'/');
      assert.equal(url.search+url.hash,'');
    }
  }
  for(const file of ["access","preview","notion-sync"]) {
    new vm.Script(readFileSync(new URL("shared/"+file+".js",repo),"utf8"));
  }
});

test("public output separates original static layouts, pins their hashes and excludes the journal",async t=>{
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
    if(config.id==='maoku'){
      assert.deepEqual(await readdir(base),['index.html']);
      assert.equal(html,entryHTML(config));
      continue;
    }
    const layout=readFileSync(path.join(base,"layout.json"));
    const integrity="sha256-"+createHash("sha256").update(layout).digest("base64");
    assert.equal(html,entryHTML(config,integrity));
    assert.equal(JSON.parse(layout).html,readFileSync(new URL(url+'index.html',repo),'utf8'));
  }
});

test("no private content is mounted for a guest, a denied account or a revoked session during load",async()=>{
  let handler, mounted=false, active=false, release;
  const calls=[];
  const login={}, status={};
  const ctx={
    document:{
      getElementById:()=>({textContent:JSON.stringify({id:'books'})}),
      open:()=>{mounted=true},write(){},close(){}
    },
    renderDashboardPreview:()=>({login,status}),
    GaryNotionSync:{
      connectAccess: async cb=>{handler=cb;return {}},
      isSignedIn:()=>active,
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
  active=true;
  handler({ready:true,authorized:true});
  assert.deepEqual(calls,['./layout.json']);
  handler({ready:true,signedIn:false});
  release();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(mounted,false);
  assert.equal(login.disabled,false);
});
