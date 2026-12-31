(()=>{
 const $=id=>document.getElementById(id);
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const time=t=>new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Singapore',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 const day=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore'}).format();
 const subjects=Learning.subjects,apps=Learning.source;
 const empty='<p class="empty">暂无足够记录</p>';
 const api=window.GaryNotionSync;
 const demo=window.islandDemo?.sandbox===true&&window.parentExamples;
 let key='zh',data=[],token=0,timer;
 const src=e=>esc(e.scene||apps[e.source]);
 function advice(t){
  const e=t.last,word=esc(e.title);
  if(e.subject==='zh')return '在绘本里找一找「'+word+'」，再和孩子说一个不一样的词。';
  if(e.subject==='en')return '一起听一次 '+word+'，换个地方指一指或演一演，再慢慢说。';
  const play={add:'把两组积木放在一起，请孩子说说一共有几个。',sub:'把几块积木藏在手里，一起看看还剩几个。',grid:'用地砖当小地图，轮流指路，先说横着再说竖着。',shape:'沿着盒盖边缘走一圈，每转个弯就数一条边。',count:'把两种颜色的积木分开，指着每一块慢慢数。',split:'把几块积木分到两个碗里，说一说还可以怎么分。'};
  return play[e.knowledge_id.slice(5)]||'试试用玩具摆出这道「'+word+'」，让孩子教你摆一次。';
 }
 function update(){
  if($('content').hidden)return;
  const {report,suggestions,updated}=Learning.summary(data,day(),$('app').value);
  $('updated').textContent=updated?'记录更新 '+time(updated):'暂无足够记录';
  $('overview').innerHTML=Object.entries(subjects).map(([id,name])=>{
   const s=report[id];
   const ratio=s.attempts?Math.round(100*s.first/s.attempts)+'%':'—';
   return '<article><h3>'+name+'</h3><b>'+s.done+' <small>题完成</small></b>'+(s.recent.length?
    '<div>首次正确 <strong>'+ratio+'</strong> <small>('+s.first+'/'+s.attempts+')</small></div><div>提示后完成 <strong>'+(s.hints?s.helped+' / '+s.hints:'—')+'</strong></div>':empty)+'</article>';
  }).join('');
  $('advice').innerHTML='<h2>下次一起试试</h2>'+(suggestions.length?'<ol>'+suggestions.map(t=>'<li>'+advice(t)+'</li>').join('')+'</ol>':updated?'<p>暂时没有需要单独讲解的内容，跟着兴趣玩就好。</p>':empty);
  $('tabs').innerHTML=Object.entries(subjects).map(([id,label])=>'<button data-subject="'+id+'" aria-pressed="'+(key===id)+'">'+label+'</button>').join('');
  const topics=report[key].topics;
  $('concepts').innerHTML=topics.map(t=>{
   const errors=t.errors.slice().reverse().map(({e,transfer:x})=>'<div class="mistake"><small>'+time(e.time)+' · '+src(e)+'</small><p>'+esc(e.prompt)+'</p>第一次选错「'+esc(e.wrong||'未记录选项')+'」，答案「'+esc(e.answer)+'」'+
    '<p class="transfer">'+(x?'换场景 · '+src(x)+' · '+time(x.time)+'<br>'+esc(x.prompt)+' · '+(Learning.clean(x)?'独立完成':x.hint?'提示后完成':'再试后完成'):'还没有换场景完成的记录')+'</p></div>').join('');
   const rows=t.events.slice().reverse().map(e=>'<li><small>'+time(e.time)+' · '+src(e)+'</small><br>'+esc(e.prompt)+' · '+(!e.done?'还在试':e.hint?'提示后完成':e.errors?'再试后完成':'首次独立完成')+'</li>').join('');
   return '<details><summary><b>'+esc(t.last.title)+'</b> <span class="pill '+(t.stable?'steady':'')+'">'+t.state+'</span><div class="meta">共 '+t.events.length+' 次 · '+t.errors.length+' 道错题 · '+time(t.last.time)+'</div></summary><p>最近连续独立完成 '+t.streak+' 次，覆盖 '+t.days+' 天、'+t.variants+' 种题面。</p>'+errors+'<h3>练习经过</h3><ul>'+rows+'</ul></details>';
  }).join('')||empty;
 }
 function show(rows){
  data=rows;$('gate').hidden=true;$('content').hidden=false;$('leave').hidden=!!demo;update();
 }
 function lock(message){
  token++;clearTimeout(timer);data=[];
  $('content').hidden=true;$('gate').hidden=false;$('leave').hidden=true;
  for(const id of ['overview','concepts','advice','updated'])$(id).replaceChildren();
  $('note').textContent=message||'请重新验证家长身份。';
 }
 $('tabs').onclick=e=>{if(e.target.dataset.subject){key=e.target.dataset.subject;update()}};
 $('app').onchange=update;
 if(demo){
  $('sample').hidden=false;
  const refresh=()=>show($('mode').value==='example'?demo():$('mode').value==='local'?window.islandDemo.read():[]);
  $('mode').onchange=refresh;addEventListener('storage',refresh);addEventListener('pageshow',refresh);refresh();return;
 }
 if(!api){lock('身份验证不可用，无法查看学习记录。');$('login').disabled=true;return}
 api.connectFlashcards(s=>{if(!s.authorized)lock()}).catch(()=>lock('请联网验证身份。'));
 $('leave').onclick=()=>{lock();api.signOut()};
 $('login').onclick=async()=>{
  try{
   await api.signIn();
   if(!api.isSignedIn())return lock('需要已授权的家长账号。');
   const id=++token,result=await api.islandParent({op:'observe'});
   if(id!==token||document.hidden||!api.isSignedIn())return;
   if(!result.ok||!result.enabled)return lock('家长身份已验证。尚未开启真实记录，暂无足够记录。');
   show(result.records);timer=setTimeout(lock,180000);
  }catch{lock('需要联网并重新验证家长账号。')}
 };
 addEventListener('pagehide',()=>lock());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)lock()});
})();
