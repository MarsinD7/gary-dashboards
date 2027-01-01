// The island keeps the only device credential. Never copy it to a story save, link, cache or log.
const accountKey='voxel_flashcard_arcade_v1',profileKey='voxel_flashcard_arcade_profile_v1';
const endpoint='https://garykoo-sync.cloud.run/api/island/expedition';
export const identityKey=k=>k===accountKey||k===profileKey;
function binding(){
  try{
    if(location.origin!=='https://marsind7.github.io'||
        localStorage.getItem(profileKey)==='test')return null;
    const l=JSON.parse(localStorage.getItem(accountKey))?.cloudLink;
    if(/^[a-f0-9]{20}$/.test(l?.device)&&/^[\w-]{43}$/.test(l.secret))return l;
  }catch{}
  return null;
}
export function device(){
  const l=binding();
  return l?{id:l.device,own:l.own===true}:null;
}
export async function request(id,body){
  const l=binding();
  if(!l||l.device!==id)throw Object.assign(Error('Device changed'),{status:401});
  const schema=body.schema??2;
  if(![1,2].includes(schema))throw Error('Unexpected version');
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12500);
  try{
    const res=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',
      referrerPolicy:'no-referrer',signal:ctl.signal,headers:{'Content-Type':'application/json',Authorization:'Island '+l.secret},
      body:JSON.stringify({...body,schema})});
    if(!res.ok)throw Object.assign(Error('Family service unavailable'),{status:res.status});
    const data=await res.json();
    if(!data?.ok||data.schema!==schema||typeof data.enabled!=='boolean')throw Error('Unexpected version');
    return data;
  }finally{clearTimeout(timer)}
}
