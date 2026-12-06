import {validToken,tokenHash} from '../identity/crypto.mjs';
import {IdentityError} from '../identity/service.mjs';
import {identityHandler} from '../identity/http.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const categories=['scam','harassment','underage','impersonation','other'];
export function scamWarning(text){
 if(typeof text!=='string'||text.length>6000)return [];
 const flags=[];
 if(/\b(gift cards?|wire transfer|send (?:me )?money|crypto(?:currency)?|investment returns?)\b/i.test(text))flags.push('money_request');
 if(/\b(verification code|one.time password|bank details|password)\b/i.test(text))flags.push('credential_request');
 return flags;
}
export function createSecureService({db}){
 if(typeof db!=='function')throw Error('Moderation database required');
 return {async execute(action,input={},session){
  if(!validToken(session))throw new IdentityError(401,'Invalid session');
  const bad=()=>{throw new IdentityError(400,'Invalid request');};
  if(!input||typeof input!=='object'||Array.isArray(input))bad();
  const p={sessionHash:tokenHash(session)};
  if(action==='report'){
   if(!uuid(input.targetId)||!categories.includes(input.category))bad();
   p.targetId=input.targetId;p.category=input.category;
  }else if(action==='resolve'){
   if(!uuid(input.reportId)||!['dismissed','warning','suspended'].includes(input.resolution))bad();
   p.reportId=input.reportId;p.resolution=input.resolution;
  }else if(!['queue','own_reports'].includes(action))bad();
  const result=await db(action,p);
  if(result===null)throw new IdentityError(401,'Invalid session');
  if(result.rateLimited)throw new IdentityError(429,'Try again later');
  if(result.ok===false)throw new IdentityError(403,'Operation not permitted');
  return result;
 }};
}
export function secureHandler(service){
 return identityHandler(service,new Map([
 ['POST /api/v1/secure/report','report'],['GET /api/v1/secure/reports','own_reports'],
 ['GET /api/v1/secure/admin/queue','queue'],['POST /api/v1/secure/admin/resolve','resolve']
 ]));
}
