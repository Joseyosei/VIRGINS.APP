import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { parseConfig } from '../server/index.mjs';
let server, base;
before(async () => {
  server = createApp();
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  base = 'http://127.0.0.1:'+server.address().port;
});
after(async () => { server?.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); });
test('public homepage is honest and does not collect data',async()=>{
  const r=await fetch(base);
  assert.equal(r.status,200);
  const html=await r.text();
  assert.match(html,/Membership is not yet open/);
  assert.doesNotMatch(html,/<form\b|<script\b/i);
});
test('static assets served with correct types',async()=>{
  for (const [path,type] of [['/styles.css','text/css'],['/mark.svg','image/svg+xml']]){
    const r=await fetch(base+path);
    assert.equal(r.status,200);assert.ok(r.headers.get('content-type').startsWith(type));await r.text();
  }
});
test('security headers and CSP are set',async()=>{
  const r=await fetch(base);
  assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'),'nosniff');
  assert.equal(r.headers.get('cache-control'),'no-store');await r.text();
});
test('health explicitly reports member services unavailable',async()=>{
  const r=await fetch(base+'/health/ready');assert.equal(r.status,200);
  assert.equal((await r.json()).memberServicesReady,false);
});
test('API status reports no member collection or payment',async()=>{
  const r=await fetch(base+'/api/v1/status');const data=await r.json();
  assert.equal(data.collectsMemberData,false);assert.equal(data.payments,'unavailable');
});
test('private files and unknown routes are inaccessible',async()=>{
  for(const path of ['/.env','/package.json','/server/app.mjs','/%2e%2e%2f.env','/api/v1/members']){
    const r=await fetch(base+path);assert.equal(r.status,404);await r.text();
  }
});
test('mutations rejected rather than simulating signup',async()=>{
  const r=await fetch(base+'/api/v1/signup',{method:'POST',body:'{}'});assert.equal(r.status,405);await r.text();
});
test('HEAD returns no body',async()=>{
  const r=await fetch(base,{method:'HEAD'});assert.equal(r.status,200);assert.equal(await r.text(),'');
});
test('local-only server configuration is fail closed',()=>{
  assert.deepEqual(parseConfig({}),{host:'127.0.0.1',port:3000});
  for(const env of [{PORT:'-1'},{PORT:'abc'},{HOST:'0.0.0.0'}])assert.throws(()=>parseConfig(env));
});
