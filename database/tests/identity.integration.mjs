import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createPgIdentity} from '../../server/identity/pg.mjs';
import {createIdentityService} from '../../server/identity/service.mjs';
import {identityHandler} from '../../server/identity/http.mjs';
import {createApp} from '../../server/app.mjs';
import {tokenHash} from '../../server/identity/crypto.mjs';
test('real PostgreSQL identity lifecycle and privilege boundaries',async()=>{
 const db=createPgIdentity({...process.env,PGUSER:'virgins_identity',PGPASSWORD:process.env.VIRGINS_IDENTITY_PASSWORD});
 const mail=[];
 const service=createIdentityService({db,deliver:async msg=>mail.push(msg)});
 const server=createApp({identity:identityHandler(service)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port+'/api/v1/id/';
 const request=async(path,body,token,headers={})=>{
   const res=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
   return {status:res.status,body:await res.json()};
 };
 const owner=(sql)=>{
   const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:'virgins_migrator',PGPASSWORD:process.env.VIRGINS_MIGRATION_PASSWORD}});
   assert.equal(r.status,0,'owner fixture SQL failed');return r.stdout.trim();
 };
 const email='stage3@example.invalid',password='a strong synthetic password',next='another synthetic password';
 try{
  assert.equal((await request('register',{email,password,adultDeclaration:false})).status,400);
  assert.equal((await request('register',{email,password,adultDeclaration:true},null,{origin:'https://evil.invalid'})).status,403);
  const first=await request('register',{email,password,adultDeclaration:true});assert.equal(first.status,200);assert.equal(mail.length,1);
  assert.deepEqual(await request('register',{email,password,adultDeclaration:true}),first);assert.equal(mail.length,1);
  assert.equal((await request('login',{email,password})).status,401);
  const verify=mail[0].token;assert.equal((await request('verify-email',{token:verify})).status,200);
  assert.equal((await request('verify-email',{token:verify})).status,400);
  assert.equal((await request('login',{email,password:'incorrect'})).status,401);
  const login=await request('login',{email,password});assert.equal(login.status,200);const token=login.body.token;
  const me=await request('me',undefined,token);assert.equal(me.body.ageAssured,false);assert.equal(me.body.state,'pending');
  assert.equal(owner("SELECT token_hash FROM identity.sessions WHERE account_id='"+me.body.id+"'"),tokenHash(token));
  assert.equal((await request('attest',{attestation:true,explicitConsent:true,policyVersion:'preview-v1'},token)).status,403);
  // Synthetic administrator assertion only, not a real age-verification provider.
  owner("INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+me.body.id+"',true,'ci-only',now()+interval '1 day')");
  assert.equal((await request('attest',{attestation:true,explicitConsent:true,policyVersion:'preview-v1'},token)).status,200);
  assert.equal((await request('onboarding',{displayName:'Synthetic',gender:'man',preferredPartners:['woman'],bio:"O'Reilly"},token)).status,200);
  assert.equal((await request('discovery-consent',{granted:true,policyVersion:'preview-v1'},token)).status,200);
  const ready=await request('me',undefined,token);assert.equal(ready.body.profileComplete,true);assert.equal(ready.body.discoverable,false);assert.equal(ready.body.discoveryConsent,true);
  assert.equal((await request('withdraw',{},token)).status,200);
  const withdrawn=await request('me',undefined,token);assert.equal(withdrawn.body.eligibilityAttested,false);assert.equal(withdrawn.body.discoveryConsent,false);
  const absent=await request('recover',{email:'absent@example.invalid'});const reset=await request('recover',{email});assert.deepEqual(reset,absent);
  const resetToken=mail.at(-1).token;
  assert.equal((await request('reset-password',{token:resetToken,password:next})).status,200);
  assert.equal((await request('reset-password',{token:resetToken,password:next})).status,400);
  assert.equal((await request('me',undefined,token)).status,401);
  assert.equal((await request('login',{email,password})).status,401);
  const second=(await request('login',{email,password:next})).body.token;
  assert.equal((await request('delete',{password:'wrong'},second)).status,401);
  assert.equal((await request('logout',{},second)).status,200);
  assert.equal((await request('me',undefined,second)).status,401);
  const third=(await request('login',{email,password:next})).body.token;
  assert.equal((await request('delete',{password:next},third)).status,200);
  assert.equal((await request('me',undefined,third)).status,401);
  assert.equal(owner("SELECT count(*) FROM identity.accounts WHERE email='stage3@example.invalid'"),'0');
  for(const sql of ['SELECT * FROM identity.credentials','SELECT * FROM private.age_assurance','SELECT * FROM dating.profiles','SET ROLE virgins_migrator']){
   const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:'virgins_identity',PGPASSWORD:process.env.VIRGINS_IDENTITY_PASSWORD}});
   assert.notEqual(r.status,0);
  }
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
