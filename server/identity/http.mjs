import { IdentityError } from './service.mjs';
const actions=new Map([
 ['POST /api/v1/id/register','register'],['POST /api/v1/id/verify-email','verify_email'],
 ['POST /api/v1/id/resend-verification','request_verify'],['POST /api/v1/id/login','login'],
 ['POST /api/v1/id/recover','request_reset'],['POST /api/v1/id/reset-password','reset_password'],
 ['GET /api/v1/id/me','status'],['POST /api/v1/id/logout','logout'],
 ['POST /api/v1/id/attest','attest'],['POST /api/v1/id/onboarding','onboard'],
 ['POST /api/v1/id/discovery-consent','discovery_consent'],['POST /api/v1/id/withdraw','withdraw'],
 ['POST /api/v1/id/delete','delete_account']
]);
export function identityHandler(service, routes=actions){
 if(!service||typeof service.execute!=='function')throw Error('Identity service required');
 const buckets=new Map();let inFlight=0;
 return async(req,path)=>{
  const action=routes.get(req.method+' '+path);
  if(!action)return {status:404,body:{error:'Not found'}};
  // No cross-origin browser requests; no cookies, no browser persistence, no CORS.
  const origin=req.headers.origin;
  const allowed=req.socket.localAddress==='127.0.0.1' && origin==='http://127.0.0.1:'+req.socket.localPort;
  if((origin&&!allowed)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return {status:403,body:{error:'Origin not permitted'}};
  const now=Date.now(),key=req.socket.remoteAddress||'unknown';
  for(const [k,v] of buckets)if(v.until<=now)buckets.delete(k);
  if(!buckets.has(key)&&buckets.size>=128)return {status:429,body:{error:'Try again later'}};
  const bucket=buckets.get(key)||{count:0,until:now+60000};
  bucket.count++;buckets.set(key,bucket);
  if(bucket.count>60||inFlight>=2)return {status:429,body:{error:'Try again later'}};
  inFlight++;
  try{
   let input={};
   if(req.method==='POST'){
    if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')throw new IdentityError(415,'JSON required');
    if(Number(req.headers['content-length']||0)>8192)throw new IdentityError(413,'Request too large');
    let size=0;const chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>8192)throw new IdentityError(413,'Request too large');chunks.push(chunk);}
    try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new IdentityError(400,'Invalid JSON');}
   }
   const auth=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization||'');
   return {status:200,body:await service.execute(action,input,auth?.[1])};
  }catch(e){return e instanceof IdentityError?{status:e.status,body:{error:e.message}}:{status:503,body:{error:'Identity service unavailable'}};}
  finally{inFlight--;}
 };
}
