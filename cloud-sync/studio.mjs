// Owner verification happens in server.mjs before this module can be reached.
// Resolve only known collections. Never accept a database ID, URL or Notion query from the client.
import {syncOriginals} from "./studio-originals.mjs";
import {randomUUID} from "node:crypto";
const sources={
  fingers:["指弹吉他谱｜Fingerstyle Scores","曲目","技巧标签"], songs:["弹唱谱｜Guitar Scores","曲目","指法调"],
  reading:["Learning Resources｜学习资源","材料","已学习"], museum:["成长档案｜成长与好奇心","片段","创作方式"],
  hifi:["HiFi 器材清单","器材","类别"], sets:["音频档案｜随身听与耳塞","搭配","耳塞"],
  running:["跑鞋与训练鞋｜装备轮换","鞋款","场景"], notebook:["生活看板同步记录｜Studio","索引","版本"]
};
const rooms={guitar:["fingers","songs"],reading:["reading"],museum:["museum"],hifi:["hifi","sets"],running:["running"]};
const fields={guitar:["logs","progress","favorites","positions"],reading:["progress"],museum:["stars"],hifi:["sessions","gear","chains","tracks"],running:["runs","shoes","preferences"]};
const labels={guitar:"练琴",reading:"共读",museum:"画册",hifi:"试听",running:"跑步",logs:"练习记录",progress:"进度",favorites:"曲目标签",positions:"阅读位置",stars:"收藏",sessions:"试听记录",gear:"设备",chains:"组合",tracks:"曲目",runs:"跑步日志",shoes:"装备",preferences:"偏好"};
const text=x=>(x||[]).map(y=>y.plain_text??y.text?.content??"").join("");
const simple=x=>x?.type==="date"?x.date?.start:x?.type==="multi_select"?x.multi_select.map(v=>v.name):x?.type==="select"?x.select?.name:
  x?.type==="checkbox"?x.checkbox:x?.type==="number"?x.number:text(x?.title||x?.rich_text);
const flatten=p=>Object.fromEntries(Object.entries(p.properties).map(([k,v])=>[k,simple(v)]));
const ident=s=>s.replaceAll("-","");
const note=p=>({id:ident(p.id),url:"https://app.notion.com/p/"+ident(p.id)});
const fail=(status,msg)=>{throw Object.assign(new Error(msg),{status})};
const files=(p,field)=>(p.properties[field]?.files||[]).filter(x=>x.type==="file"&&/\.pdf$/i.test(x.name));
const rich=s=>({rich_text:Array.from(String(s).matchAll(/[\s\S]{1,900}/gu),m=>({type:"text",text:{content:m[0]}}))});
const safeName=x=>String(x||"").replace(/\s/g,"").toLowerCase();

export function catalog(room,rows) {
  const data={items:[]};
  if(room==="reading")data.progress={};
  if(room==="hifi")data.pairs=[];
  for(const [src,list] of Object.entries(rows))for(const p of list){
    const r=flatten(p),b=note(p);
    if(room==="reading"){
      const pages=r.页数||0;
      data.items.push({...b,title:r.材料,lang:r.学习模块==="中文识字"?"zh":"en",pages,prompt:r.下一步,theme:r.主题,word:r.核心字,hasPdf:!!files(p,"原文件").length});
      data.progress[b.id]={page:Number(r.共读进度?.match(/\d+/)?.[0])||1,learned:!!r.已学习,mastered:!!(r.已掌握??r.已精通),favorite:!!r.毛裤喜欢,updatedAt:Date.parse(r.上次共读)||0};
    }else if(room==="guitar"){
      data.items.push({...b,title:r.曲目,artist:r.艺人||r["原唱/出处"],kind:src==="songs"?"弹唱":"指弹",bpm:r["速度（BPM）"]||0,capo:r["变调夹（品）"]||0,pages:r.页数||Number(r.版本?.match(/(\d+)\s*页/)?.[1])||0,techniques:r.技巧标签||[],tuning:r.调弦||"",key:r.指法调||"",arranger:r.编配||r.版本||"",progress:r.练习进度,hasFile:!!files(p,"曲谱").length});
    }else if(room==="museum"){
      if(r.片段类型==="创作")data.items.push({...b,title:r.片段,date:r.日期||"",author:r.创作方式||"",theme:r.主题,story:r.原话或观察||"",quote:""});
    }else if(room==="running"){
      data.items.push({...b,title:r.鞋款,kind:r.场景,state:r.使用状态,km:r["累计里程（km）"]||0,feedback:r.实测反馈||"",purpose:r.推荐使用场景||"",todo:r.调整与复测||""});
    }else if(src==="sets")data.pairs.push({...b,name:r.搭配,source:r.前端,ear:r.耳塞,cable:r.线材,note:r.听感记录,track:r.试听曲目});
    else data.items.push({...b,title:r.器材,kind:r.类别,state:r.状态,note:r.说明});
  }
  return data;
}

export function studioService(request,firestore) {
  const known=new Map();
  const query=(method,path,body,tries)=>request(method,path,"2025-09-03",body,tries);
  async function pages(path,body){
    let next;const out=[];
    do{
      const r=await query("POST",path,{...body,page_size:100,...(next?{start_cursor:next}:{})});
      out.push(...r.results.filter(p=>!p.archived&&!p.in_trash));
      next=r.has_more?r.next_cursor:null;
    }while(next);
    return out;
  }
  async function source(key){
    if(known.has(key))return known.get(key);
    const [title,...props]=sources[key];
    const explicit=process.env["STUDIO_DS_"+key.toUpperCase()];
    if(explicit)return explicit;
    const found=await pages("/search",{filter:{property:"object",value:"data_source"},query:title.split("｜")[0]});
    const matches=found.filter(p=>safeName(text(p.title))===safeName(title)&&props.every(k=>p.properties?.[k]));
    if(matches.length!==1)fail(503,"需在 Notion 核对数据源授权："+title);
    known.set(key,matches[0].id);return matches[0].id;
  }
  const rows=async(k,body={})=>pages("/data_sources/"+await source(k)+"/query",body);
  async function entries(room){
    const pages=await rows("notebook",{filter:{property:"模块",rich_text:{equals:room}}});
    const values={},versions={},ids={};
    for(const p of pages){
      const v=flatten(p),f=v.索引;
      if(!fields[room].includes(f))continue;
      if(ids[f])fail(409,"发现重复条目，请先核对");
      ids[f]=p.id;versions[f]=v.版本;
      const raw=p.properties.内容.rich_text;
      if(raw.length>=25){
        const parts=await pageProperties(p);
        values[f]=JSON.parse(text(parts));
      }else values[f]=JSON.parse(v.内容);
    }
    return {values,versions,ids};
  }
  async function pageProperties(page){
    const prop=page.properties.内容.id;
    const parts=[];let next="";
    do{
      const r=await query("GET","/pages/"+page.id+"/properties/"+encodeURIComponent(decodeURIComponent(prop))+"?page_size=100"+(next?"&start_cursor="+encodeURIComponent(next):""));
      parts.push(...r.results.map(a=>a.rich_text));next=r.has_more?r.next_cursor:"";
    }while(next);
    return parts;
  }
  async function load(room){
    const data={};for(const k of rooms[room])data[k]=await rows(k);
    return catalog(room,data);
  }
  async function read(room){
    const data=await load(room);
    const {values,versions}=await entries(room);
    // Source checkboxes and guitar stage always win over stale copies in a journal.
    if(room==="reading"&&values.progress){
      for(const [id,active] of Object.entries(data.progress)){
        const saved=values.progress[id];
        if(saved?.updatedAt>=active.updatedAt&&Number.isSafeInteger(saved.page)&&saved.page>0){
          active.page=saved.page;active.updatedAt=saved.updatedAt;
        }
      }
      delete values.progress;
    }
    if(room==="guitar"){
      values.progress=Object.fromEntries(data.items.map(s=>[s.id,s.progress||"收藏"]));
    }
    return {ok:true,data:{...data,...values},versions};
  }
  async function save(room,body,uid){
    const {field,value,rev,requestId}=body||{};
    if(!fields[room].includes(field)||!value||typeof value!=="object"||
      typeof rev!=="string"||typeof requestId!=="string"||!/^[-a-f0-9]{36}$/i.test(requestId))fail(400,"记录格式无效");
    const changes=body.changes??[];
    if(!Array.isArray(changes)||changes.length>90||(changes.length&&(field!=="progress"||!["reading","guitar"].includes(room))))fail(400,"变更范围无效");
    for(const c of changes){
      const saved=room==="reading"?value[c?.id]?.[c?.key]:value[c?.id];
      if(saved!==c?.value)fail(400,"变更与提交数据不一致");
    }
    const encoded=JSON.stringify(value);
    if(encoded.length>84000)fail(413,"记录过长，请先导出");
    if(!firestore)fail(503,"同步锁未配置");
    const db=firestore(),ref=db.collection("studio-write-locks").doc(uid+"-"+room+"-"+field);
    const token=randomUUID();
    await db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(snap.data()?.until>Date.now())fail(429,"已有操作正在进行");
      tx.set(ref,{token,until:Date.now()+180000});
    });
    try{
      const {values,versions,ids}=await entries(room);
      if(versions[field]===requestId){
        if(JSON.stringify(values[field])!==encoded)fail(409,"已存在不同内容的记录");
        return {ok:true,rev:requestId,requestId};
      }
      if((versions[field]||"")!==rev)fail(409,"版本有变化");
      if(changes.length)await syncOriginals({room,field,changes,query,source});
      const properties={"记录":{title:[{text:{content:labels[room]+" · "+labels[field]}}]},"索引":rich(field),"模块":rich(room),"内容":rich(encoded),"版本":rich(requestId)};
      const id=ids[field];
      if(id)await query("PATCH","/pages/"+id,{properties});
      else await query("POST","/pages",{parent:{type:"data_source_id",data_source_id:await source("notebook")},properties},1);
      const live=await entries(room);
      if(live.versions[field]!==requestId||JSON.stringify(live.values[field])!==encoded)fail(409,"回读结果不一致");
      return {ok:true,rev:requestId,requestId};
    }finally{
      await db.runTransaction(async tx=>{if((await tx.get(ref)).data()?.token===token)tx.delete(ref)});
    }
  }
  async function file(room,id,index){
    let page;
    if(!["guitar","museum","reading"].includes(room)||!Number.isSafeInteger(index)||index<0||index>30)fail(404,"文件不存在");
    for(const key of rooms[room]){
      const all=await rows(key);
      page=all.find(p=>ident(p.id)===id);
      if(page)break;
    }
    if(!page)fail(404,"文件不存在");
    let asset;
    const attached = room==="museum" ? [] : files(page, room==="reading"?"原文件":"曲谱");
    if(room==="museum" || (room==="reading" && !attached.length)){
      if(room==="museum" && flatten(page).片段类型!=="创作")fail(404,"文件不存在");
      // The reading library also uses PDF blocks in the body. Only inspect
      // the already-authorized page and its layout blocks, never URL fields.
      const assets=[];
      async function scan(id,depth){
        let cursor="";
        do{
          const r=await query("GET","/blocks/"+id+"/children?page_size=100"+(cursor?"&start_cursor="+encodeURIComponent(cursor):""));
          for(const block of r.results){
            if(block.archived || block.in_trash) continue;
            const source=block[block.type];
            if(source?.type==="file" && (room==="museum" ? block.type==="image" :
                block.type==="pdf" || (block.type==="file" && /\.pdf$/i.test(source.name||""))))
              assets.push(source.file);
            if(assets.length>index)return;
            if(block.has_children&&depth<2&&["column_list","column","toggle","callout"].includes(block.type))await scan(block.id,depth+1);
            if(assets.length>index)return;
          }
          cursor=r.has_more?r.next_cursor:"";
        }while(cursor&&assets.length<=index)
      }
      await scan(page.id,0);asset=assets[index];
    }else asset=attached[index]?.file;
    if(!asset?.url)fail(404,"原件暂不可用");
    const url=new URL(asset.url);
    if(url.protocol!=="https:"||url.port||url.username||url.password||!(/(^|\.)s3([.-][a-z0-9-]+)?\.amazonaws\.com$/.test(url.hostname)||url.hostname==="prod-files-secure.s3.us-west-2.amazonaws.com"||url.hostname.endsWith(".notion-static.com")))fail(403,"未知的文件服务");
    const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(40000)});
    if(!res.ok||Number(res.headers.get("content-length"))>60e6)fail(422,"原件无法打开");
    const mime=res.headers.get("content-type")?.split(";")[0];
    if(room==="museum"?!/^image\/(jpeg|png|webp|avif|gif)$/.test(mime):!["application/pdf","application/octet-stream"].includes(mime))fail(415,"文件类型无效");
    let size=0;const chunks=[];
    for await(const chunk of res.body){size+=chunk.length;if(size>60e6)fail(413,"文件过大");chunks.push(chunk)}
    const buf=Buffer.concat(chunks);
    if(room!=="museum"&&buf.subarray(0,5).toString()!=="%PDF-")fail(415,"文件格式无效");
    return {buf,mime:room==="museum"?mime:"application/pdf"};
  }
  return {read,save,file};
}
export const studioRoutes=Object.keys(rooms);

