import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectService} from '../server/connect/service.mjs';
import {newToken,tokenHash} from '../server/identity/crypto.mjs';
const id='00000000-0000-4000-8000-000000000001';
test('messaging validates session, IDs, and bounded text before DB access',async()=>{
 const svc=createConnectService({db:async()=>{throw Error('must not call DB');}});
 await assert.rejects(svc.execute('inbox'),e=>e.status===401);
 for(const body of ['', ' ', 'a'.repeat(4001), '😀'.repeat(1600), '\u0000'])await assert.rejects(svc.execute('send',{targetId:id,clientId:id,body},newToken()),e=>e.status===400);
 await assert.rejects(svc.execute('history',{targetId:id,beforeId:'bad'},newToken()),e=>e.status===400);
});
test('sender identity comes only from hashed session and spoofed fields are ignored',async()=>{
 const t=newToken();const svc=createConnectService({db:async(op,p)=>{assert.equal(op,'send');assert.deepEqual(p,{sessionHash:tokenHash(t),targetId:id,clientId:id,body:'hello'});return {ok:true,id};}});
 assert.deepEqual(await svc.execute('send',{targetId:id,clientId:id,body:'hello',senderId:'spoof'},t),{ok:true,id});
});
test('database denials and rate limits map to safe HTTP errors',async()=>{
 for(const [result,status] of [[null,401],[{ok:false},403],[{ok:false,rateLimited:true},429]]){
  const svc=createConnectService({db:async()=>result});await assert.rejects(svc.execute('inbox',{},newToken()),e=>e.status===status);
 }
});
