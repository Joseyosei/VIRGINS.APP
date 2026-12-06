import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatchService} from '../server/match/service.mjs';
import {newToken,tokenHash} from '../server/identity/crypto.mjs';
test('matching requires session and validates input before querying',async()=>{
 const service=createMatchService({db:async()=>{throw Error('must not query');}});
 await assert.rejects(service.execute('discover'),e=>e.status===401);
 const t=newToken();
 for(const [action,input] of [['like',{targetId:'invalid'}],['visibility',{enabled:'yes'}],['preferences',{intention:'unknown',interests:[]}],['preferences',{intention:'marriage',interests:['invalid']}]])await assert.rejects(service.execute(action,input,t),e=>e.status===400);
});
test('actor identity comes only from hashed session; caller id ignored',async()=>{
 const t=newToken();const service=createMatchService({db:async(op,p)=>{assert.equal(op,'like');assert.deepEqual(p,{sessionHash:tokenHash(t),targetId:'00000000-0000-4000-8000-000000000001'});return {ok:true,matched:false};}});
 assert.deepEqual(await service.execute('like',{targetId:'00000000-0000-4000-8000-000000000001',accountId:'spoof'},t),{ok:true,matched:false});
});
