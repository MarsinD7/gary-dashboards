// Isolated Playwright fixture. No network listener, Firebase client or persisted identities.
import {createInterface} from 'node:readline';
import {manageIsland,joinIsland,playIsland,playExpedition} from '../../cloud-sync/island-save.mjs';

const docs=new Map();
const collection=path=>({doc:id=>({path:path+'/'+id,collection:child=>collection(path+'/'+id+'/'+child)})});
const db={collection,async runTransaction(fn){
  const writes=new Map();
  const reply=await fn({
    get:({path})=>({data:()=>structuredClone(docs.get(path))}),
    set:({path},value)=>writes.set(path,structuredClone(value)),delete:({path})=>writes.set(path,null)
  });
  for(const [key,value] of writes)value?docs.set(key,value):docs.delete(key);
  return reply;
}};
const owner={uid:'fixture-parent',provider:'google.com',authTime:Math.floor(Date.now()/1000)};
const actions={
  parent:(_,body)=>manageIsland(db,owner,{...body,profile:'kid'}),
  join:(_,body)=>joinIsland(db,body),
  play:(auth,body)=>playIsland(db,auth,body),
  expedition:(auth,body)=>playExpedition(db,auth,body)
};
// Replies only travel over the private pipe created by relay-flow.py.
if(process.stdin.isTTY||process.stdout.isTTY)throw Error('Test pipe required');
for await(const line of createInterface({input:process.stdin})){
  try{
    const {path,auth,body}=JSON.parse(line);
    const result=await actions[path](auth,body);
    process.stdout.write(JSON.stringify([200,result])+'\n');
  }catch(e){
    process.stdout.write(JSON.stringify([e.status||500,{ok:false}])+'\n');
  }
}
