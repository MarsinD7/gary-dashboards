const icons = {
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sliders: '<path d="M5 3v4m0 4v10M12 3v10m0 4v4M19 3v5m0 4v9"/><circle cx="5" cy="9" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="19" cy="10" r="2"/>',
  filter: '<path d="M3 6h5m4 0h9M3 18h9m4 0h5M3 12h10m4 0h4"/><circle cx="10" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>',
  play: '<path d="M6 5a1 1 0 0 1 1.5-1l12 7a1.2 1.2 0 0 1 0 2l-12 7A1 1 0 0 1 6 19Z" fill="currentColor" stroke="none"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>',
  metro: '<path d="M4 21 9 3h6l1.2 4.5M18.1 14l2 7H4M7 17h10M12 17l8-13m-4 3 4 2"/>',
  tune: '<path d="M12 17v5M7 2v10a5 5 0 0 0 10 0V2M5 2h4m6 0h4"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-13 4h1m5 0h1"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  heart: '<path d="M12 21C3 15 2 11 2 8c0-5 6.4-7.4 10-2 3.6-5.4 10-3 10 2 0 3-1 7-10 13Z"/>',
  more: '<path d="M5 12h.01m7 0h.01m7 0h.01" stroke-width="3.5"/>',
  star: '<path d="m12 2 3 6.5 7 .9-5 5 1 7L12 18l-6 3.4 1-7-5-5 7-.9Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l5 2"/>',
  book: '<path d="M2 5c4-1 7-1 10 1 3-2 6-2 10-1v14c-4-1-7-1-10 1-3-2-6-2-10-1Zm10 1v14"/>',
  document: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6m-6 4h6m-6 4h3"/>',
  fit: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  collapse: '<path d="M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5"/>',
  minus: '<path d="M5 12h14"/>',
  checked: '<path d="m4 12 5 5 11-11"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  edit: '<path d="M4 16 17 3l4 4-13 13-5 1Z M14 6l4 4"/>',
  sound: '<path d="M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  scroll: '<path d="M12 3v13m-5-5 5 5 5-5M7 17l5 5 5-5"/>',
  swap: '<path d="M4 7h15l-4-4m5 14H5l4 4"/>',
  headphones:'<path d="M3 17v-5a9 9 0 1 1 18 0v5M3 14q4-3 4 1v4q0 3-4 1Zm18 0q-4-3-4 1v4q0 3 4 1Z"/>',
};
export const icon = (key,size=18) => '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[key]+'</svg>';
export const $ = (s, parent=document) => parent.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pad = n => String(n).padStart(2,'0');
export const clock = s => (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(Math.floor(s)%60);
export const dateKey = (d=new Date()) => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
export const id = () => crypto.randomUUID?.() || Date.now()+'-'+Math.random().toString(36).slice(2);
export const clamp = (v,lo,hi) => Math.max(lo,Math.min(v,hi));
export const localDate = (v) => new Date(v+'T12:00:00');
export const shownDuration = s => s<60 ? s+' 秒' : Math.floor(s/60)+' 分钟'+(s%60 ? ' '+s%60+' 秒':'');
export const safeLink = str => {
  try {
    const u = new URL(str);
    return u.protocol==='https:'?esc(u.href):'';
  } catch { return ''; }
};

// Device-only scores and recordings are never passed to the online writer.
let dbPromise;
async function openDB(){
  return dbPromise ||= new Promise((resolve,reject)=>{
    const q=indexedDB.open(Studio.localKey('guitar.device-v1'),1);
    q.onupgradeneeded=()=>['scores','clips','local'].forEach(k=>q.result.createObjectStore(k,{keyPath:'id'}));
    q.onsuccess=()=>resolve(q.result);
    q.onerror=()=>reject(q.error);
  });
}
export async function device(kind, method='getAll', data) {
  const db=await openDB();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(kind,['put','delete'].includes(method)?'readwrite':'readonly');
    const req=tx.objectStore(kind)[method](data);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}

let flashTimer;
export function notify(s) {
  const box=$('#g-note');
  const parent=document.querySelector('#sheet[open]')||document.querySelector('#reader[open]')||document.body;
  parent.append(box);
  box.textContent=s;
  box.hidden=false;
  clearTimeout(flashTimer);
  flashTimer=setTimeout(()=>{box.hidden=true;document.body.append(box)},2800);
}
export function returnNote() {
  const n=$('#g-note'); if(n)document.body.append(n);
}
