import test from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {createApp} from '../server/app.mjs';
import {createWebPreview} from '../server/web/preview.mjs';
test('default public preview does not expose integrated app',async()=>{
 const s=createApp();await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 try{assert.equal((await fetch('http://127.0.0.1:'+s.address().port+'/app')).status,404);}
 finally{s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
});
test('integrated preview rejects production and nonlocal databases',()=>{
 for(const env of [{NODE_ENV:'production',PGHOST:'127.0.0.1',PGDATABASE:'virgins_dev'},{PGHOST:'remote.example.invalid',PGDATABASE:'virgins_dev'},{PGHOST:'127.0.0.1',PGDATABASE:'production'}])assert.throws(()=>createWebPreview(env,{deliver:async()=>{}}));
});
test('private application uses restrictive host and CSP policy',async()=>{
 const s=createApp({web:true});await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+s.address().port;
  const r=await fetch(base+'/app');assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(await r.text(),/id="workspace" hidden/);
  const source=await (await fetch(base+'/app.js')).text();
  assert.doesNotMatch(source,/localStorage|sessionStorage|innerHTML/);assert.match(source,/textContent/);assert.match(source,/visibilitychange/);
  const invalidHost=await new Promise((resolve,reject)=>{
   const req=request(base+'/app',{headers:{Host:'evil.invalid'}},res=>{res.resume();resolve(res.statusCode);});
   req.on('error',reject);req.end();
  });
  assert.equal(invalidHost,403);
 }finally{s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
});
