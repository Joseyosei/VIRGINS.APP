import {createHmac,createHash,timingSafeEqual} from 'node:crypto';
import {validToken,tokenHash} from '../identity/crypto.mjs';
import {IdentityError} from '../identity/service.mjs';
import {identityHandler} from '../identity/http.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const bad=()=>{throw new IdentityError(400,'Invalid request');};
export function createPlusService({db}){
 if(typeof db!=='function')throw Error('Billing database required');
 return {async execute(action,input={},session){
  if(!validToken(session))throw new IdentityError(401,'Invalid session');
  if(!input||typeof input!=='object'||Array.isArray(input))bad();
  const p={sessionHash:tokenHash(session)};
  if(action==='checkout'){
   if(input.plan!=='plus_monthly'||input.termsVersion!=='preview-v1'||input.accepted!==true||!uuid(input.clientId))bad();
   p.plan=input.plan;p.termsVersion=input.termsVersion;p.accepted=true;p.clientId=input.clientId;
  }else if(action==='theme'){
   if(!['classic','lavender','forest','midnight'].includes(input.theme))bad();p.theme=input.theme;
  }else if(!['catalog','status','history','cancel'].includes(action))bad();
  const result=await db(action,p);
  if(result===null)throw new IdentityError(401,'Invalid session');
  if(result.rateLimited)throw new IdentityError(429,'Try again later');
  if(result.ok===false)throw new IdentityError(403,'Operation not permitted');
  return result;
 }};
}
// Private synthetic provider protocol, deliberately not a Stripe webhook implementation.
// Verify timestamp and raw-body HMAC before parsing or calling the database.
export function createTestProvider({db,secret,clock=()=>Date.now()}){
 if(typeof db!=='function'||typeof secret!=='string'||Buffer.byteLength(secret)<32||process.env.NODE_ENV==='production')throw Error('Synthetic payment adapter requires isolated configuration');
 return async(raw,signature,timestamp)=>{
  if(!Buffer.isBuffer(raw)||raw.length>8192||typeof signature!=='string'||! /^[a-f0-9]{64}$/.test(signature)||typeof timestamp!=='string'||! /^\d{10}$/.test(timestamp))throw new IdentityError(401,'Invalid signature');
  if(Math.abs(Math.floor(clock()/1000)-Number(timestamp))>300)throw new IdentityError(401,'Expired signature');
  const expected=createHmac('sha256',secret).update(timestamp+'.').update(raw).digest();
  if(!timingSafeEqual(expected,Buffer.from(signature,'hex')))throw new IdentityError(401,'Invalid signature');
  let event;try{event=JSON.parse(raw.toString('utf8'));}catch{bad();}
  if(!event||!uuid(event.eventId)||!uuid(event.checkoutId)||!['paid','failed'].includes(event.outcome)||!Number.isSafeInteger(event.amountMinor)||event.amountMinor<=0||event.currency!=='GBP'||event.testOnly!==true)bad();
  const p={eventId:event.eventId,checkoutId:event.checkoutId,outcome:event.outcome,amountMinor:event.amountMinor,currency:event.currency,digest:createHash('sha256').update(raw).digest('hex')};
  const result=await db('provider_event',p);
  if(!result?.ok)throw new IdentityError(409,'Event rejected');
  return result;
 };
}
export function plusHandler(service,provider){
 const member=identityHandler(service,new Map([
 ['GET /api/v1/plus/catalog','catalog'],['GET /api/v1/plus/status','status'],
 ['GET /api/v1/plus/history','history'],['POST /api/v1/plus/checkout','checkout'],
 ['POST /api/v1/plus/cancel','cancel'],['POST /api/v1/plus/theme','theme']
 ]));
 let active=0;
 return async(req,path)=>{
  if(path!=='/api/v1/plus/test-event')return member(req,path);
  if(req.method!=='POST'||typeof provider!=='function')return {status:404,body:{error:'Not found'}};
  if(req.headers.origin||req.headers['sec-fetch-site']==='cross-site')return {status:403,body:{error:'Origin not permitted'}};
  if(active>=2)return {status:429,body:{error:'Try again later'}};
  active++;
  try{
   if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')throw new IdentityError(415,'JSON required');
   if(Number(req.headers['content-length']||0)>8192)throw new IdentityError(413,'Request too large');
   const chunks=[];let size=0;
   for await(const chunk of req){size+=chunk.length;if(size>8192)throw new IdentityError(413,'Request too large');chunks.push(chunk);}
   return {status:200,body:await provider(Buffer.concat(chunks),req.headers['x-virgins-test-signature'],req.headers['x-virgins-test-timestamp'])};
  }catch(e){return e instanceof IdentityError?{status:e.status,body:{error:e.message}}:{status:503,body:{error:'Billing unavailable'}};}
  finally{active--;}
 };
}
