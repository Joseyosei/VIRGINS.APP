import {validToken,tokenHash} from '../identity/crypto.mjs';
import {IdentityError} from '../identity/service.mjs';
import {identityHandler} from '../identity/http.mjs';
const interests=new Set(['reading','music','fitness','travel','cooking','nature','art','volunteering','learning','family']);
const intentions=new Set(['long_term','marriage','getting_to_know']);
const targets=new Set(['like','block','unblock','unmatch']);
const bad=()=>{throw new IdentityError(400,'Invalid request');};
export function createMatchService({db}){
 if(typeof db!=='function')throw Error('Matching database required');
 return {async execute(action,input={},session){
  if(!validToken(session))throw new IdentityError(401,'Invalid session');
  if(!input||typeof input!=='object'||Array.isArray(input))bad();
  const payload={sessionHash:tokenHash(session)};
  if(action==='preferences'){
   if(!intentions.has(input.intention)||!Array.isArray(input.interests)||input.interests.length>8||input.interests.some(i=>!interests.has(i)))bad();
   payload.intention=input.intention;payload.interests=[...new Set(input.interests)];
  }else if(action==='visibility'){
   if(typeof input.enabled!=='boolean')bad();payload.enabled=input.enabled;
  }else if(targets.has(action)){
   if(typeof input.targetId!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.targetId))bad();
   payload.targetId=input.targetId;
  }else if(!['discover','matches','blocks'].includes(action))bad();
  const result=await db(action,payload);
  if(result===null)throw new IdentityError(401,'Invalid session');
  if(result.ok===false)throw new IdentityError(403,'Operation not permitted');
  return result;
 }};
}
export function matchingHandler(service){
 return identityHandler(service,new Map([
 ['POST /api/v1/match/preferences','preferences'],['POST /api/v1/match/visibility','visibility'],
 ['GET /api/v1/match/discover','discover'],['POST /api/v1/match/like','like'],
 ['GET /api/v1/match/matches','matches'],['POST /api/v1/match/block','block'],
 ['POST /api/v1/match/unblock','unblock'],['POST /api/v1/match/unmatch','unmatch'],
 ['GET /api/v1/match/blocks','blocks']
 ]));
}
