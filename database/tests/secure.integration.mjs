import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createPgSecure,createPgMatch,createPgConnect} from '../../server/identity/pg.mjs';
import {createSecureService,secureHandler} from '../../server/secure/service.mjs';
import {createApp} from '../../server/app.mjs';
import {newToken,tokenHash} from '../../server/identity/crypto.mjs';
test('PostgreSQL moderation permissions, reporting, suspension and audit',async()=>{
 assert.equal(process.env.PGDATABASE,'virgins_test');
 const run=(sql,user,password)=>spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:user,PGPASSWORD:password}});
 const owner=sql=>{const r=run(sql,'virgins_migrator',process.env.VIRGINS_MIGRATION_PASSWORD);assert.equal(r.status,0,'fixture SQL failed');return r.stdout.trim();};
 const ids=Array.from({length:4},(_,i)=>'00000000-0000-4000-8000-00000000030'+i),[a,b,reviewer,supervisor]=ids,tokens=ids.map(()=>newToken());
 const db=createPgSecure({...process.env,PGUSER:'virgins_secure',PGPASSWORD:process.env.VIRGINS_SECURE_PASSWORD});
 const match=createPgMatch({...process.env,PGUSER:'virgins_match',PGPASSWORD:process.env.VIRGINS_MATCH_PASSWORD});
 const connect=createPgConnect({...process.env,PGUSER:'virgins_connect',PGPASSWORD:process.env.VIRGINS_CONNECT_PASSWORD});
 const server=createApp({secure:secureHandler(createSecureService({db}))});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/v1/secure/';
 const req=async(path,i,body)=>{const r=await fetch(url+path,{method:body===undefined?'GET':'POST',headers:{...(i==null?{}:{authorization:'Bearer '+tokens[i]}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};};
 try{
 for(let i=0;i<ids.length;i++){
  const id=ids[i],gender=i===0?'man':'woman',pref=i===0?'woman':'man';
  owner("INSERT INTO identity.accounts(id,email,state,email_verified_at) VALUES('"+id+"','secure"+i+"@example.invalid','active',now());"+
  "INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES('"+tokenHash(tokens[i])+"','"+id+"',now()+interval '1 hour');"+
  "INSERT INTO dating.profiles(account_id,display_name,gender,intention,discoverable) VALUES('"+id+"','Synthetic "+i+"','"+gender+"','marriage',true);"+
  "INSERT INTO private.partner_preferences(account_id,preferred_gender) VALUES('"+id+"','"+pref+"');"+
  "INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+id+"',true,'secure-ci-"+i+"',now()+interval '1 day');"+
  "INSERT INTO private.eligibility(account_id) VALUES('"+id+"');"+
  "INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+id+"','eligibility_processing','preview-v1','granted'),('"+id+"','profile_discovery','preview-v1','granted');");
 }
 owner("INSERT INTO ops.staff(account_id,role) VALUES('"+reviewer+"','reviewer'),('"+supervisor+"','supervisor')");
 assert.equal((await match('like',{sessionHash:tokenHash(tokens[0]),targetId:b})).matched,false);
 assert.equal((await match('like',{sessionHash:tokenHash(tokens[1]),targetId:a})).matched,true);
 assert.equal((await req('admin/queue',null)).status,401);
 assert.equal((await req('admin/queue',0)).status,403);
 assert.equal((await req('report',0,{targetId:a,category:'scam'})).status,403);
 const r=await req('report',0,{targetId:b,category:'scam'});assert.equal(r.status,200);const rid=r.body.id;
 assert.deepEqual((await req('report',0,{targetId:b,category:'scam'})).body,r.body);
 assert.equal((await req('reports',1)).body.reports.length,0);
 assert.equal((await req('reports',0)).body.reports[0].id,rid);
 assert.equal((await req('admin/queue',2)).body.reports[0].id,rid);
 assert.equal((await req('admin/resolve',2,{reportId:rid,resolution:'suspended'})).status,403);
 assert.equal((await req('admin/resolve',0,{reportId:rid,resolution:'dismissed'})).status,403);
 assert.equal((await req('admin/resolve',3,{reportId:rid,resolution:'suspended'})).status,200);
 assert.equal((await req('admin/resolve',3,{reportId:rid,resolution:'dismissed'})).status,403);
 assert.equal(owner("SELECT state FROM identity.accounts WHERE id='"+b+"'"),'suspended');
 assert.equal(owner("SELECT count(*) FROM identity.sessions WHERE account_id='"+b+"'"),'0');
 assert.equal(owner("SELECT count(*) FROM dating.matches WHERE member_low='"+a+"' AND member_high='"+b+"' AND ended_at IS NOT NULL"),'1');
 assert.equal((await req('reports',1)).status,401);
 assert.equal((await connect('history',{sessionHash:tokenHash(tokens[0]),targetId:b})).ok,false);
 assert.equal((await req('reports',0)).body.reports[0].state,'resolved');
 assert.equal(owner("SELECT count(*) FROM ops.audit_events WHERE report_id='"+rid+"'"),'2');
 assert.equal((await req('admin/queue',3)).body.reports.length,0);
 owner("UPDATE ops.staff SET revoked_at=now() WHERE account_id='"+reviewer+"'");
 assert.equal((await req('admin/queue',2)).status,403);
 for(const sql of ['SELECT * FROM ops.reports','SELECT * FROM identity.credentials','SELECT * FROM dating.messages','SET ROLE virgins_migrator']){
 const result=run(sql,'virgins_secure',process.env.VIRGINS_SECURE_PASSWORD);assert.notEqual(result.status,0);assert.match(result.stderr,/42501/);
 }
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));owner("DELETE FROM ops.audit_events WHERE actor_id IN ('"+ids.join("','")+"'); DELETE FROM ops.reports WHERE reporter_id IN ('"+ids.join("','")+"'); DELETE FROM identity.accounts WHERE id IN ('"+ids.join("','")+"')");}
});
