import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHmac,randomUUID} from 'node:crypto';
import {createPgPlus,createPgMatch,createPgConnect} from '../../server/identity/pg.mjs';
import {createPlusService,createTestProvider,plusHandler} from '../../server/plus/service.mjs';
import {createApp} from '../../server/app.mjs';
import {newToken,tokenHash} from '../../server/identity/crypto.mjs';
test('billing lifecycle, signature, replay, cancellation, isolation and free dating',async()=>{
 assert.equal(process.env.PGDATABASE,'virgins_test');
 const run=(sql,user,password)=>spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:user,PGPASSWORD:password}});
 const owner=sql=>{const r=run(sql,'virgins_migrator',process.env.VIRGINS_MIGRATION_PASSWORD);assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
 const ids=Array.from({length:2},(_,i)=>'00000000-0000-4000-8000-00000000040'+i),[a,b]=ids,tokens=ids.map(()=>newToken());
 const db=createPgPlus({...process.env,PGUSER:'virgins_plus',PGPASSWORD:process.env.VIRGINS_PLUS_PASSWORD});
 const match=createPgMatch({...process.env,PGUSER:'virgins_match',PGPASSWORD:process.env.VIRGINS_MATCH_PASSWORD});
 const connect=createPgConnect({...process.env,PGUSER:'virgins_connect',PGPASSWORD:process.env.VIRGINS_CONNECT_PASSWORD});
 const secret='synthetic-integration-payment-secret-'+randomUUID();
 const server=createApp({plus:plusHandler(createPlusService({db}),createTestProvider({db,secret}))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/v1/plus/';
 const req=async(path,i,body)=>{const r=await fetch(url+path,{method:body===undefined?'GET':'POST',headers:{...(i==null?{}:{authorization:'Bearer '+tokens[i]}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};};
 const event=async(e,valid=true)=>{const raw=JSON.stringify(e),ts=String(Math.floor(Date.now()/1000)),sig=valid?createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex'):'0'.repeat(64);const r=await fetch(url+'test-event',{method:'POST',headers:{'content-type':'application/json','x-virgins-test-signature':sig,'x-virgins-test-timestamp':ts},body:raw});return {status:r.status,body:await r.json()};};
 const checkout=(i,clientId=randomUUID())=>req('checkout',i,{plan:'plus_monthly',termsVersion:'preview-v1',accepted:true,clientId,amountMinor:1});
 const payload=(checkoutId,outcome='paid')=>({eventId:randomUUID(),checkoutId,outcome,amountMinor:999,currency:'GBP',testOnly:true});
 try{
 for(let i=0;i<ids.length;i++){
  const id=ids[i],gender=i===0?'man':'woman',pref=i===0?'woman':'man';
  owner("INSERT INTO identity.accounts(id,email,state,email_verified_at) VALUES('"+id+"','plus"+i+"@example.invalid','active',now());"+
  "INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES('"+tokenHash(tokens[i])+"','"+id+"',now()+interval '1 hour');"+
  "INSERT INTO dating.profiles(account_id,display_name,gender,intention,discoverable) VALUES('"+id+"','Synthetic Plus "+i+"','"+gender+"','marriage',true);"+
  "INSERT INTO private.partner_preferences(account_id,preferred_gender) VALUES('"+id+"','"+pref+"');"+
  "INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+id+"',true,'plus-ci-"+i+"',now()+interval '1 day');"+
  "INSERT INTO private.eligibility(account_id) VALUES('"+id+"');"+
  "INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+id+"','eligibility_processing','preview-v1','granted'),('"+id+"','profile_discovery','preview-v1','granted');");
 }
 assert.equal((await req('catalog',null)).status,401);
 const catalog=(await req('catalog',0)).body;assert.equal(catalog.plus.amountMinor,999);assert.ok(catalog.free.includes('messaging'));assert.equal(catalog.plus.automaticRenewal,false);
 assert.equal((await req('theme',0,{theme:'forest'})).status,403);
 const key=randomUUID(),first=await checkout(0,key);assert.equal(first.status,200);assert.equal(first.body.amountMinor,999);assert.deepEqual(await checkout(0,key),first);
 assert.equal((await checkout(0)).status,403);
 assert.equal((await req('status',0)).body.premium,false);
 const e=payload(first.body.checkoutId);
 assert.equal((await event(e,false)).status,401);
 assert.equal((await event({...e,amountMinor:1})).status,409);
 assert.equal((await event(e)).status,200);
 assert.equal((await event(e)).body.duplicate,true);
 assert.equal((await event({...e,outcome:'failed'})).status,409);
 assert.equal((await event({...e,eventId:randomUUID()})).status,409);
 assert.equal((await req('status',0)).body.premium,true);
 assert.equal((await req('status',1)).body.premium,false);
 assert.deepEqual((await req('history',1)).body.history,[]);
 assert.equal((await req('theme',0,{theme:'forest'})).status,200);
 assert.equal((await req('status',0)).body.theme,'forest');
 const cancel=await req('cancel',0,{});assert.equal(cancel.status,200);assert.ok(cancel.body.accessUntil);
 assert.equal((await req('status',0)).body.premium,true);assert.ok((await req('status',0)).body.cancelledAt);
 assert.equal((await checkout(0)).status,403);
 const fail=await checkout(1);assert.equal((await event(payload(fail.body.checkoutId,'failed'))).status,200);
 assert.equal((await req('status',1)).body.premium,false);
 assert.equal((await req('history',1)).body.history[0].state,'failed');
 const pending=await checkout(1);assert.equal(pending.status,200);
 assert.equal((await req('cancel',1,{})).status,200);
 assert.equal((await event(payload(pending.body.checkoutId))).status,409);
 owner("UPDATE billing.subscriptions SET started_at=now()-interval '2 months',period_end=now()-interval '1 month' WHERE account_id='"+a+"'");
 assert.equal((await req('status',0)).body.premium,false);assert.equal((await req('theme',0,{theme:'midnight'})).status,403);
 assert.equal((await match('like',{sessionHash:tokenHash(tokens[0]),targetId:b})).matched,false);
 assert.equal((await match('like',{sessionHash:tokenHash(tokens[1]),targetId:a})).matched,true);
 assert.equal((await connect('send',{sessionHash:tokenHash(tokens[0]),targetId:b,clientId:randomUUID(),body:'Free conversation'})).ok,true);
 for(const sql of ['SELECT * FROM billing.events','SELECT * FROM billing.subscriptions','SELECT * FROM identity.credentials','SELECT * FROM dating.messages','SET ROLE virgins_migrator']){
  const r=run(sql,'virgins_plus',process.env.VIRGINS_PLUS_PASSWORD);assert.notEqual(r.status,0);assert.match(r.stderr,/42501/);
 }
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));owner("DELETE FROM identity.accounts WHERE id IN ('"+ids.join("','")+"')");}
});
