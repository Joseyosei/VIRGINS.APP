import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createPgConnect,createPgMatch} from '../../server/identity/pg.mjs';
import {createConnectService,connectHandler} from '../../server/connect/service.mjs';
import {createApp} from '../../server/app.mjs';
import {newToken,tokenHash} from '../../server/identity/crypto.mjs';

test('PostgreSQL messaging lifecycle, access control, retries and receipts',async()=>{
 assert.equal(process.env.PGDATABASE,'virgins_test');
 const run=(sql,user,password)=>spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:user,PGPASSWORD:password}});
 const owner=sql=>{const r=run(sql,'virgins_migrator',process.env.VIRGINS_MIGRATION_PASSWORD);assert.equal(r.status,0,'fixture SQL failed');return r.stdout.trim();};
 const ids=Array.from({length:4},(_,i)=>'00000000-0000-4000-8000-00000000020'+i);
 const [a,b,c,d]=ids,tokens=ids.map(()=>newToken());
 const db=createPgConnect({...process.env,PGUSER:'virgins_connect',PGPASSWORD:process.env.VIRGINS_CONNECT_PASSWORD});
 const match=createPgMatch({...process.env,PGUSER:'virgins_match',PGPASSWORD:process.env.VIRGINS_MATCH_PASSWORD});
 const matchOp=(op,i,targetId)=>match(op,{sessionHash:tokenHash(tokens[i]),targetId});
 const server=createApp({connect:connectHandler(createConnectService({db}))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/v1/connect/';
 const req=async(path,i,body)=>{
  const response=await fetch(url+path,{method:body===undefined?'GET':'POST',headers:{...(i==null?{}:{authorization:'Bearer '+tokens[i]}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:response.status,body:await response.json()};
 };
 const send=(i,targetId,body,clientId=randomUUID())=>req('send',i,{targetId,body,clientId});
 try{
  for(let i=0;i<ids.length;i++){
   const id=ids[i],gender=i===0?'man':'woman',pref=i===0?'woman':'man';
   owner("INSERT INTO identity.accounts(id,email,state,email_verified_at) VALUES('"+id+"','connect"+i+"@example.invalid','active',now());"+
    "INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES('"+tokenHash(tokens[i])+"','"+id+"',now()+interval '1 hour');"+
    "INSERT INTO dating.profiles(account_id,display_name,gender,intention,discoverable) VALUES('"+id+"','Synthetic Connect "+i+"','"+gender+"','marriage',true);"+
    "INSERT INTO private.partner_preferences(account_id,preferred_gender) VALUES('"+id+"','"+pref+"');"+
    "INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+id+"',true,'connect-ci-"+i+"',now()+interval '1 day');"+
    "INSERT INTO private.eligibility(account_id) VALUES('"+id+"');"+
    "INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+id+"','eligibility_processing','preview-v1','granted'),('"+id+"','profile_discovery','preview-v1','granted');");
  }
  assert.equal((await req('inbox',null)).status,401);
  assert.equal((await send(0,b,'Before match')).status,403);
  assert.equal((await matchOp('like',0,b)).matched,false);
  assert.equal((await send(0,b,'One-sided like')).status,403);
  assert.equal((await matchOp('like',1,a)).matched,true);
  assert.equal((await matchOp('like',0,c)).matched,false);
  assert.equal((await matchOp('like',2,a)).matched,true);
  assert.equal((await req('history',3,{targetId:a})).status,403);
  const key=randomUUID();
  const first=await send(0,b,"Hello, how's your day?",key);assert.equal(first.status,200);
  const retry=await send(0,b,"Hello, how's your day?",key);assert.deepEqual(retry.body,first.body);
  assert.equal((await send(0,b,'Different body',key)).status,403);
  assert.equal((await send(0,c,"Hello, how's your day?",key)).status,403);
  const other=await send(0,c,'Different conversation');assert.equal(other.status,200);
  assert.equal((await req('history',1,{targetId:a,beforeId:other.body.id})).status,403);
  assert.equal((await req('read',1,{targetId:a,messageId:other.body.id})).status,403);
  assert.equal((await req('read',0,{targetId:b,messageId:first.body.id})).status,403);
  assert.equal((await req('notifications',1)).body.unreadCount,1);
  assert.equal((await req('notifications',0)).body.unreadCount,0);
  assert.equal((await req('inbox',1)).body.conversations[0].unreadCount,1);
  assert.equal((await req('read',1,{targetId:a,messageId:first.body.id})).status,200);
  const receipt=(await req('history',0,{targetId:b})).body.messages[0];assert.equal(receipt.isMine,true);assert.ok(receipt.readAt);
  assert.equal((await req('read',1,{targetId:a,messageId:first.body.id})).status,200);
  assert.equal((await req('history',0,{targetId:b})).body.messages[0].readAt,receipt.readAt);
  assert.equal((await req('notifications',1)).body.unreadCount,0);
  for(let i=0;i<10;i++)assert.equal((await send(0,b,'Test message '+i)).status,200);
  const page=await req('history',1,{targetId:a});assert.equal(page.status,200);assert.equal(page.body.messages.length,10);assert.ok(page.body.nextBeforeId);
  assert.ok(page.body.messages.every(m=>m.isMine===false));
  const older=await req('history',1,{targetId:a,beforeId:page.body.nextBeforeId});assert.equal(older.body.messages.length,1);assert.equal(older.body.messages[0].id,first.body.id);
  assert.equal(older.body.nextBeforeId,null);
  assert.equal((await req('notifications',1)).body.unreadCount,10);
  for(let i=0;i<8;i++)assert.equal((await send(0,c,'Rate test '+i)).status,200);
  assert.equal((await send(0,c,'Over the limit')).status,429);
  assert.equal((await matchOp('block',1,a)).ok,true);
  assert.equal((await req('history',0,{targetId:b})).status,403);
  assert.equal((await send(1,a,'Blocked')).status,403);
  assert.equal((await req('notifications',1)).body.unreadCount,0);
  assert.equal((await req('inbox',0)).body.conversations.some(x=>x.id===b),false);
  assert.equal((await matchOp('unblock',1,a)).ok,true);
  assert.equal((await req('history',0,{targetId:b})).status,403);
  owner("INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+c+"','profile_discovery','preview-v1','withdrawn')");
  assert.equal((await req('history',0,{targetId:c})).status,403);
  assert.equal((await req('notifications',2)).status,403);
  owner("INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+c+"','profile_discovery','preview-v1','granted')");
  assert.equal((await req('history',0,{targetId:c})).status,200);
  assert.equal((await matchOp('unmatch',0,c)).ok,true);
  assert.equal((await req('history',2,{targetId:a})).status,403);
  for(const sql of ['SELECT * FROM dating.messages','SELECT * FROM identity.credentials','SELECT * FROM private.eligibility','SET ROLE virgins_migrator']){
   const r=run(sql,'virgins_connect',process.env.VIRGINS_CONNECT_PASSWORD);assert.notEqual(r.status,0);assert.match(r.stderr,/42501/);
  }
 }finally{
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  owner("DELETE FROM identity.accounts WHERE id IN ('"+ids.join("','")+"')");
 }
});
