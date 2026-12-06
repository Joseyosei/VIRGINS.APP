import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createPgMatch} from '../../server/identity/pg.mjs';
import {createMatchService,matchingHandler} from '../../server/match/service.mjs';
import {createApp} from '../../server/app.mjs';
import {newToken,tokenHash} from '../../server/identity/crypto.mjs';
test('real PostgreSQL discovery, mutual matching, privacy and blocking',async()=>{
 assert.equal(process.env.PGDATABASE,'virgins_test');
 const owner=sql=>{const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:'virgins_migrator',PGPASSWORD:process.env.VIRGINS_MIGRATION_PASSWORD}});assert.equal(r.status,0,r.stderr);return r.stdout.trim();};
 const ids=Array.from({length:5},(_,i)=>'00000000-0000-4000-8000-00000000010'+i);
 const [a,b,c,d,e]=ids,tokens=ids.map(()=>newToken());
 const db=createPgMatch({...process.env,PGUSER:'virgins_match',PGPASSWORD:process.env.VIRGINS_MATCH_PASSWORD});
 const server=createApp({matching:matchingHandler(createMatchService({db}))});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/api/v1/match/';
 const req=async(path,i,body)=>{const r=await fetch(url+path,{method:body===undefined?'GET':'POST',headers:{...(i==null?{}:{authorization:'Bearer '+tokens[i]}),...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,body:await r.json()};};
 try{
 for(let i=0;i<ids.length;i++){
  const id=ids[i],gender=i===0?'man':'woman',pref=i===2?'woman':i===0?'woman':'man';
  owner("INSERT INTO identity.accounts(id,email,state,email_verified_at) VALUES('"+id+"','match"+i+"@example.invalid','"+(i===3?'pending':'active')+"',now());"+
    "INSERT INTO identity.sessions(token_hash,account_id,expires_at) VALUES('"+tokenHash(tokens[i])+"','"+id+"',now()+interval '1 hour');"+
    "INSERT INTO dating.profiles(account_id,display_name,gender,city) VALUES('"+id+"','Synthetic "+i+"','"+gender+"','London');"+
    "INSERT INTO private.partner_preferences(account_id,preferred_gender) VALUES('"+id+"','"+pref+"');"+
    "INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+id+"',true,'match-ci-"+i+"',now()+interval '1 day');"+
    "INSERT INTO private.eligibility(account_id) VALUES('"+id+"');"+
    "INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+id+"','eligibility_processing','preview-v1','granted'),('"+id+"','profile_discovery','preview-v1','granted');");
  assert.equal((await req('preferences',i,{intention:'marriage',interests:['reading','music']})).status,200);
  assert.equal((await req('visibility',i,{enabled:true})).status,i===3?403:200);
 }
 owner("UPDATE private.age_assurance SET confirmed_at=now()-interval '2 days',expires_at=now()-interval '1 day' WHERE account_id='"+e+"'");
 assert.equal((await req('discover',null)).status,401);
 assert.equal((await req('discover',3)).status,403);
 const discovery=await req('discover',0);assert.equal(discovery.status,200);
 assert.deepEqual(discovery.body.profiles.map(p=>p.id),[b]);
 assert.equal(discovery.body.profiles[0].score,100);
 for(const key of ['email','eligibility','provider_reference','passwordHash','preferredPartners'])assert.equal(Object.hasOwn(discovery.body.profiles[0],key),false);
 assert.equal((await req('like',0,{targetId:c})).status,403);
 assert.equal((await req('like',0,{targetId:a})).status,403);
 assert.deepEqual((await req('like',0,{targetId:b})).body,{ok:true,matched:false});
 assert.deepEqual((await req('matches',0)).body.matches,[]);
 assert.equal((await req('like',1,{targetId:a})).body.matched,true);
 assert.equal((await req('like',0,{targetId:b})).body.matched,true);
 assert.equal(owner("SELECT count(*) FROM dating.matches WHERE member_low='"+a+"' AND member_high='"+b+"'"),'1');
 assert.deepEqual((await req('matches',0)).body.matches.map(p=>p.id),[b]);
 assert.equal((await req('visibility',1,{enabled:false})).status,200);
 assert.deepEqual((await req('matches',0)).body.matches,[]);
 assert.equal((await req('visibility',1,{enabled:true})).status,200);
 assert.equal((await req('block',0,{targetId:b})).status,200);
 assert.deepEqual((await req('matches',1)).body.matches,[]);
 assert.equal((await req('like',1,{targetId:a})).status,403);
 assert.deepEqual((await req('blocks',0)).body.blockedIds,[b]);
 assert.equal((await req('unblock',0,{targetId:b})).status,200);
 assert.deepEqual((await req('matches',0)).body.matches,[]);
 assert.equal((await req('like',0,{targetId:b})).status,403);
 owner("INSERT INTO private.consent_events(account_id,purpose,policy_version,action) VALUES('"+a+"','profile_discovery','preview-v1','withdrawn')");
 assert.equal((await req('discover',0)).status,403);
 for(const sql of ['SELECT * FROM private.eligibility','SELECT * FROM dating.likes','SELECT * FROM identity.credentials','SET ROLE virgins_migrator']){
  const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:'virgins_match',PGPASSWORD:process.env.VIRGINS_MATCH_PASSWORD}});assert.notEqual(r.status,0);
 }
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));owner("DELETE FROM identity.accounts WHERE email LIKE 'match%@example.invalid'");}
});
