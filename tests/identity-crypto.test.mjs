import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword,checkPassword,validPassword,newToken,validToken,tokenHash } from '../server/identity/crypto.mjs';
import {createIdentityService} from '../server/identity/service.mjs';
test('scrypt hash salted; correct and incorrect passwords',async()=>{
 const p='a sufficiently long password';
 const a=await hashPassword(p),b=await hashPassword(p);
 assert.notEqual(a,b);assert.equal(await checkPassword(p,a),true);
 assert.equal(await checkPassword('wrong',a),false);assert.equal(await checkPassword(p,'bad'),false);
});
test('bounded passwords and high entropy opaque tokens',()=>{
 assert.equal(validPassword('short'),false);assert.equal(validPassword('x'.repeat(513)),false);
 const a=newToken(),b=newToken();assert.ok(validToken(a));assert.notEqual(a,b);assert.match(tokenHash(a),/^[a-f0-9]{64}$/);
});
test('non-synthetic email and unconfirmed adult cannot register',async()=>{
 const service=createIdentityService({db:async()=>{throw Error('must not call');},deliver:async()=>{}});
 for(const input of [{email:'real@example.com',adultDeclaration:true,password:'long enough password'},{email:'x@example.invalid',adultDeclaration:false,password:'long enough password'}]){
  await assert.rejects(service.execute('register',input),e=>e.status===400);
 }
 await assert.rejects(service.execute('status'),e=>e.status===401);
});
