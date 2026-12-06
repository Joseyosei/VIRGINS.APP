import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomUUID} from 'node:crypto';
import {createPlusService,createTestProvider} from '../server/plus/service.mjs';
import {newToken,tokenHash} from '../server/identity/crypto.mjs';
test('checkout validates plan and explicit terms, ignores price and spoofed account',async()=>{
 const t=newToken(),clientId=randomUUID(),svc=createPlusService({db:async(op,p)=>{
  assert.equal(op,'checkout');assert.deepEqual(p,{sessionHash:tokenHash(t),plan:'plus_monthly',termsVersion:'preview-v1',accepted:true,clientId});return {ok:true};
 }});
 await assert.rejects(svc.execute('status'),e=>e.status===401);
 await assert.rejects(svc.execute('checkout',{plan:'plus_monthly',clientId,accepted:false,termsVersion:'preview-v1'},t),e=>e.status===400);
 assert.deepEqual(await svc.execute('checkout',{plan:'plus_monthly',clientId,accepted:true,termsVersion:'preview-v1',amountMinor:1,accountId:'fake'},t),{ok:true});
 await assert.rejects(svc.execute('provider_event',{},t),e=>e.status===400);
});
test('synthetic provider verifies exact signed body, clock and test-only flag',async()=>{
 const secret='synthetic-test-secret-not-production-123456',now=1800000000000,ts=String(now/1000);
 let called=0;
 const provider=createTestProvider({secret,clock:()=>now,db:async(op,p)=>{called++;assert.equal(op,'provider_event');assert.equal(p.amountMinor,999);return {ok:true};}});
 const raw=Buffer.from(JSON.stringify({eventId:randomUUID(),checkoutId:randomUUID(),outcome:'paid',amountMinor:999,currency:'GBP',testOnly:true}));
 const sign=(b,t)=>createHmac('sha256',secret).update(t+'.').update(b).digest('hex');
 await assert.rejects(provider(raw,'0'.repeat(64),ts),e=>e.status===401);
 await assert.rejects(provider(raw,sign(raw,String(Number(ts)-301)),String(Number(ts)-301)),e=>e.status===401);
 await assert.rejects(provider(Buffer.concat([raw,Buffer.from(' ')]),sign(raw,ts),ts),e=>e.status===401);
 assert.equal(called,0);
 assert.deepEqual(await provider(raw,sign(raw,ts),ts),{ok:true});assert.equal(called,1);
});
