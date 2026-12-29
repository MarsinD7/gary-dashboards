import assert from "node:assert/strict";
import test from "node:test";
import {generateKeyPairSync,sign} from "node:crypto";
import {verifyStudioRequest} from "./studio-bridge.mjs";

test("a site signature binds one Studio operation and never authenticates another dashboard",()=>{
 const pair=generateKeyPairSync('ed25519');
 const key=pair.publicKey.export({format:'der',type:'spki'}).toString('base64url');
 const path='/api/studio/reading',body={value:{favorite:true},name:'共读'};
 function signed(url,method,ts=Date.now()){
  const payload=['Studio 2',ts,method,url,method==='GET'?'':JSON.stringify(body)].join('\n');
  return {url,method,headers:{'x-studio-time':String(ts),'x-studio-signature':sign(null,Buffer.from(payload),pair.privateKey).toString('base64')}};
 }
 const req=signed(path,'PUT');
 assert.ok(verifyStudioRequest(req,path,body,key));
 assert.ok(verifyStudioRequest(signed(path,'GET'),path,undefined,key));
 const denied=(r,p=path,b=body)=>assert.throws(()=>verifyStudioRequest(r,p,b,key),{status:401});
 denied(req,path,{});denied(req,'/api/studio/museum');
 denied(signed(path,'PUT',Date.now()-90000));
 denied({...req,method:'GET'});
 for(const outside of ['/api/me','/api/maoku/key','/api/studio/other','/api/studio/reading/../books','/api/state/music']){
  denied(signed(outside,'PUT'),outside);
 }
});
