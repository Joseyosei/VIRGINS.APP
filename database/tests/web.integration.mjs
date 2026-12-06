import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {createWebPreview} from '../../server/web/preview.mjs';
test('integrated web preview: actual APIs, same-origin protection and private workflows',async()=>{
 assert.equal(process.env.PGDATABASE,'virgins_test');
 const mail=[];
 const server=createWebPreview(process.env,{deliver:async message=>mail.push(message)});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 const emails=['web-a@example.invalid','web-b@example.invalid'];
 const password='synthetic web password only';
 const owner=sql=>{
  const r=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input:sql,encoding:'utf8',env:{...process.env,PGUSER:'virgins_migrator',PGPASSWORD:process.env.VIRGINS_MIGRATION_PASSWORD}});
  assert.equal(r.status,0,'fixture SQL failed');return r.stdout.trim();
 };
 const req=async(path,body,token,headers={})=>{
  const response=await fetch(base+'/api/v1/'+path,{method:body===undefined?'GET':'POST',headers:{origin:base,'sec-fetch-site':'same-origin',...(body===undefined?{}:{'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:response.status,body:await response.json()};
 };
 try{
  const page=await fetch(base+'/app');assert.equal(page.status,200);
  assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
  assert.match(page.headers.get('permissions-policy'),/display-capture=\(\)/);
  assert.equal(page.headers.get('cache-control'),'no-store');
  assert.match(await page.text(),/id="workspace" hidden/);
  assert.equal((await fetch(base+'/app.js')).status,200);
  assert.equal((await req('id/register',{email:emails[0],password,adultDeclaration:true},null,{origin:'https://evil.invalid'})).status,403);
  assert.equal((await req('id/register',{email:emails[0],password,adultDeclaration:true},null,{'sec-fetch-site':'cross-site'})).status,403);
  const ids=[],tokens=[];
  for(let i=0;i<2;i++){
   const email=emails[i];
   assert.equal((await req('id/register',{email,password,adultDeclaration:true})).status,200);
   const message=mail.find(m=>m.email===email);assert.ok(message);
   assert.equal((await req('id/verify-email',{token:message.token})).status,200);
   const login=await req('id/login',{email,password});assert.equal(login.status,200);
   const token=login.body.token;tokens.push(token);
   const me=await req('id/me',undefined,token);assert.equal(me.status,200);
   assert.match(me.body.id,/^[0-9a-f-]{36}$/);
   const id=me.body.id;ids.push(id);
   assert.equal((await req('id/attest',{attestation:true,explicitConsent:true,policyVersion:'preview-v1'},token)).status,403);
   owner("INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at) VALUES('"+id+"',true,'web-ci-"+i+"',now()+interval '1 day'); UPDATE identity.accounts SET state='active' WHERE id='"+id+"';");
   assert.equal((await req('id/attest',{attestation:true,explicitConsent:true,policyVersion:'preview-v1'},token)).status,200);
   assert.equal((await req('id/onboarding',{displayName:'Synthetic '+i,gender:i?'woman':'man',preferredPartners:[i?'man':'woman'],bio:'Test only',city:'London'},token)).status,200);
   assert.equal((await req('match/preferences',{intention:'marriage',interests:['reading']},token)).status,200);
   assert.equal((await req('id/discovery-consent',{granted:true,policyVersion:'preview-v1'},token)).status,200);
   assert.equal((await req('match/visibility',{enabled:true},token)).status,200);
   assert.equal((await req('id/me',undefined,token)).body.discoverable,true);
   assert.equal((await req('match/visibility',{enabled:false},token)).status,200);
   assert.equal((await req('id/me',undefined,token)).body.discoverable,false);
   assert.equal((await req('match/visibility',{enabled:true},token)).status,200);
  }
  assert.equal((await req('match/discover',undefined,tokens[0])).body.profiles[0].id,ids[1]);
  assert.equal((await req('match/like',{targetId:ids[1]},tokens[0])).body.matched,false);
  assert.equal((await req('match/like',{targetId:ids[0]},tokens[1])).body.matched,true);
  assert.equal((await req('connect/send',{targetId:ids[1],body:'Synthetic hello — café 🌿',clientId:randomUUID()},tokens[0])).status,200);
  const history=await req('connect/history',{targetId:ids[0]},tokens[1]);assert.equal(history.status,200);assert.equal(history.body.messages[0].body,'Synthetic hello — café 🌿');
  assert.equal((await req('secure/admin/queue',undefined,tokens[0])).status,403);
  assert.equal((await req('secure/report',{targetId:ids[1],category:'other'},tokens[0])).status,200);
  assert.equal((await req('plus/status',undefined,tokens[0])).body.premium,false);
  assert.equal((await req('plus/checkout',{plan:'plus_monthly',termsVersion:'preview-v1',accepted:true,clientId:randomUUID()},tokens[0])).status,200);
  assert.equal((await req('plus/test-event',{},tokens[0])).status,404);
  assert.equal((await req('plus/cancel',{},tokens[0])).status,200);
  assert.equal((await req('id/logout',{},tokens[0])).status,200);
  assert.equal((await req('id/me',undefined,tokens[0])).status,401);
 }finally{
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  owner("DELETE FROM identity.accounts WHERE email IN ('web-a@example.invalid','web-b@example.invalid')");
 }
});
