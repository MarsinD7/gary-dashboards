const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const link=o=>/^https:\/\/(app\.notion\.com\/p|www\.notion\.so)\/[0-9a-f-]+$/i.test(o?.url)?'<a target="_blank" rel="noopener noreferrer" class="link" href="'+esc(o.url)+'">原页 ↗</a>':'';
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
function today(d=new Date()){return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const modal=$('dialog'),frame=$('#content');
const opts=(arr,v)=>arr.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===v?'selected':'')+'>'+esc(x.title)+'</option>').join('');
const options=(arr,v)=>opts(arr.map(x=>({id:x,title:x})),v);
const choose=(name,label,choices)=>'<label>'+label+'<select name="'+name+'">'+choices+'</select></label>';
const field=(name,label,def='',attrs='')=>'<label>'+label+'<input name="'+name+'" value="'+esc(def)+'" '+attrs+'></label>';
const memo=(label,value='')=>'<label>'+label+'<textarea rows="3" name="note" maxlength="1200">'+esc(value)+'</textarea></label>';
let timeout;
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(timeout);timeout=setTimeout(()=>$('#toast').hidden=true,3300)}
function form(title,html,submit,button='保存'){
  modal.innerHTML='<header class="line"><h2>'+esc(title)+'</h2><button aria-label="关闭" type="button">×</button></header><form class="formstack">'+html+'<small id="error" role="alert"></small>'+(submit?'<button class="primary">'+button+'</button>':'')+'</form>';
  modal.querySelector('header button').onclick=()=>modal.close();
  modal.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(!submit)return;
    const fd=Object.fromEntries(new FormData(e.target));
    try{if(await submit(fd)!==false)modal.close()}catch(err){$('#error').textContent=err.message||'请检查填写的内容'}
  };
  if(!modal.open)modal.showModal();
}
function tabs(labels,onTab){
  $('.tabs').innerHTML=labels.map((s,i)=>'<button role="tab" data-index="'+i+'">'+s+'</button>').join('');
  $('.tabs').onclick=e=>{if(e.target.matches('button'))onTab(+e.target.dataset.index)};
}
function selectTab(i){
  document.querySelectorAll('.tabs button').forEach((b,n)=>b.setAttribute('aria-selected',String(i===n)));
}
function commit(k,v){if(!Studio.save(k,v))throw Error('本机空间不足，记录尚未保存')}
function exportData(value,filename,type){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([value],{type}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
