// One scope for the explorer. No auth, progress, credentials or other games here.
const link=navigator.serviceWorker;
const fallback='暂时需要联网';
const unit=n=>n===0?'已保存':n>1048576?(n/1048576).toFixed(1)+' MB':Math.ceil(n/1024)+' KB';
const $=s=>document.querySelector(s);
let sizes={},msg='',ready,worker,active='',nextMap='',busy=false;
export function label(){
 if(msg)return msg;
 return !link?fallback:sizes.all===0?'已离线保存':sizes.all?'离线地图':'离线准备中';
}
export const saved=id=>sizes.core===0&&sizes[id]===0;
function paint(){
 if($('#cache'))$('#cache').textContent=label();
 for(const b of document.querySelectorAll('[data-pack]')){
  const id=b.dataset.pack,ok=saved(id);
  b.dataset.ready=ok?'yes':'no';
  b.disabled=ok||!!active||!worker;
  b.lastElementChild.textContent=ok?'已保存':active===id?'正在保存':sizes[id]===undefined?'待连接':unit(sizes[id]);
 }
 for(const el of document.querySelectorAll('[data-offline]'))el.hidden=!saved(el.dataset.offline);
 if($('#packNotice'))$('#packNotice').textContent=active?'保持页面打开，下载完成就能离线玩。':msg||'可单独保存。共用的图片和配音只下载一次。';
}
export function packMenu(panel,worlds,tool){
 panel.innerHTML='<header><h2>离线地图</h2>'+tool('close','关闭')+'</header><p id="packNotice" role="status"></p><div class="pack-list">'+
 [{id:'all',title:'保存全部地图'},...worlds].map(w=>'<button data-act="download-'+w.id+'" data-pack="'+w.id+'">'+(w.id==='all'?'':'<img alt="" src="media/'+bank.backgrounds[w.id]+'">')+'<b>'+w.title+'</b><span></span></button>').join('')+'</div>';
 paint();if(!panel.open)panel.showModal();prepareOffline();
}
function ask(id){
 return new Promise((resolve,reject)=>{
  const channel=new MessageChannel();
  let timer;
  function end(result){clearTimeout(timer);channel.port1.close();result?resolve(result):reject(Error('Worker unavailable'))}
  function wait(){clearTimeout(timer);timer=setTimeout(()=>end(),id==='status'?12000:90000)}
  channel.port1.onmessage=({data})=>{
   if(data.total){wait();msg='正在保存 '+Math.floor(data.loaded/data.total*100)+'%';paint()}
   else end(data);
  };
  wait();worker.postMessage({type:'offline',id},[channel.port2]);
 });
}
export async function download(id,auto=false){
 if(!link||saved(id))return;
 if(auto&&(!navigator.onLine||navigator.connection?.saveData||/2g/.test(navigator.connection?.effectiveType)))return;
 if(!worker)await prepareOffline();
 if(!worker||saved(id))return;
 // If the child changes worlds during a download, keep only the latest request.
 if(active){
  if(auto&&active!=='all')nextMap=id===active?'':id;
  return;
 }
 active=id;
 try{
  msg='正在保存地图';paint();
  const data=await ask(id);
  if(data.sizes)sizes=data.sizes;
  if(data.error||!saved(id))throw Error('Download incomplete');
  msg='';
 }catch{msg='地图未存完，联网后可续传'}
 finally{
  const next=nextMap;
  active=nextMap='';paint();
  if(next)download(next,true);
 }
}
async function mapWorker(){
 // A repeat registration may hang offline. Ask the worker serving this
 // chapter directly, never another app's controller on the same origin.
 const current=link.controller;
 if(current?.scriptURL===new URL('./sw.js',location.href).href){
  if(navigator.onLine)link.register('./sw.js').catch(()=>{});
  return current;
 }
 const reg=await link.register('./sw.js');
 const sw=reg.installing;
 if(!reg.active&&sw)await new Promise((resolve,reject)=>{
  const update=()=>{
   if(sw.state==='activated')resolve();
   else if(sw.state==='redundant')reject();
   else return;
   sw.removeEventListener('statechange',update);
  };
  sw.addEventListener('statechange',update);update();
 });
 return reg.active;
}
export async function prepareOffline(){
 if(!link){paint();return}
 if(busy)return ready;
 busy=true;
 ready=(async()=>{
  try{
   worker=await mapWorker();
   if(!worker)throw Error('Offline package unavailable');
   if(!active){
    const data=await ask('status');
    if(!data.sizes)throw Error('No inventory');
    sizes=data.sizes;if(!active)msg='';
   }
  }catch{msg=navigator.onLine?'离线包未就绪，稍后再试':'联网后可继续保存'}
  finally{busy=false;paint()}
 })();
 return ready;
}
