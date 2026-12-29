// Only the Studio router calls this verifier. Never grant a site signing key
// access to another dashboard, a Firebase identity or an arbitrary Notion URL.
import {createPublicKey, verify} from 'node:crypto';
const scope=/^\/api\/studio\/(guitar|museum|reading|running|hifi)(?:\/file\/[0-9a-f]{32}\/\d{1,2})?$/;
export function verifyStudioRequest(req,path,body,key=process.env.STUDIO_VERIFY_KEY) {
  const denied=()=>{throw Object.assign(new Error('Invalid Studio signature'),{status:401})};
  if(!key||!scope.test(path)||req.url!==path||!['GET','PUT'].includes(req.method)||
    (req.method==='PUT'&&path.includes('/file/')))denied();
  const ts=req.headers['x-studio-time'],signature=req.headers['x-studio-signature'];
  if(!/^\d{13}$/.test(ts)||Math.abs(Date.now()-Number(ts))>60000||!/^[A-Za-z0-9+/]{86}==$/.test(signature))denied();
  const payload=['Studio 2',ts,req.method,path,body===undefined?'':JSON.stringify(body)].join('\n');
  try {
    const pub=createPublicKey({key:Buffer.from(key,'base64url'),type:'spki',format:'der'});
    if(pub.asymmetricKeyType==='ed25519'&&verify(null,Buffer.from(payload),pub,Buffer.from(signature,'base64')))return true;
  } catch {}
  denied();
}
