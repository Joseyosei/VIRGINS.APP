import {validToken,tokenHash} from '../identity/crypto.mjs';
import {IdentityError} from '../identity/service.mjs';
import {identityHandler} from '../identity/http.mjs';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const bad=()=>{throw new IdentityError(400,'Invalid request');};
export function createConnectService({db}){
 if(typeof db!=='function')throw Error('Messaging database required');
 return {async execute(action,input={},session){
  if(!validToken(session))throw new IdentityError(401,'Invalid session');
  if(!input||typeof input!=='object'||Array.isArray(input))bad();
  const p={sessionHash:tokenHash(session)};
  if(['send','history','read'].includes(action)){
   if(!uuid(input.targetId))bad();p.targetId=input.targetId;
   if(action==='send'){
    if(!uuid(input.clientId)||typeof input.body!=='string'||!input.body.trim()||input.body.includes('\u0000')||[...input.body].length>4000||Buffer.byteLength(input.body)>6000)bad();
    p.clientId=input.clientId;p.body=input.body;
   }else if(action==='history'){
    if(input.beforeId!=null){if(!uuid(input.beforeId))bad();p.beforeId=input.beforeId;}
   }else{
    if(!uuid(input.messageId))bad();p.messageId=input.messageId;
   }
  }else if(!['inbox','notifications'].includes(action))bad();
  const result=await db(action,p);
  if(result===null)throw new IdentityError(401,'Invalid session');
  if(result.rateLimited)throw new IdentityError(429,'Try again later');
  if(result.ok===false)throw new IdentityError(403,'Conversation unavailable or operation not permitted');
  return result;
 }};
}
export function connectHandler(service){
 return identityHandler(service,new Map([
 ['GET /api/v1/connect/inbox','inbox'],['GET /api/v1/connect/notifications','notifications'],
 ['POST /api/v1/connect/send','send'],['POST /api/v1/connect/history','history'],
 ['POST /api/v1/connect/read','read']
 ]));
}
