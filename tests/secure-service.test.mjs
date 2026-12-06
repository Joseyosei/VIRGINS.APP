import test from 'node:test';
import assert from 'node:assert/strict';
import {newToken,tokenHash} from '../server/identity/crypto.mjs';
import {createSecureService,scamWarning} from '../server/secure/service.mjs';
import {createApp} from '../server/app.mjs';
test('moderation rejects unauthenticated and invalid requests',async()=>{
 const svc=createSecureService({db:async()=>{throw Error('must not query');}});
 await assert.rejects(svc.execute('queue'),e=>e.status===401);
 await assert.rejects(svc.execute('report',{targetId:'bad',category:'scam'},newToken()),e=>e.status===400);
});
test('moderation derives identity from session and ignores claimed staff role',async()=>{
 const t=newToken(),svc=createSecureService({db:async(op,p)=>{assert.equal(op,'queue');assert.deepEqual(p,{sessionHash:tokenHash(t)});return {ok:false};}});
 await assert.rejects(svc.execute('queue',{role:'supervisor'},t),e=>e.status===403);
});
test('scam warning heuristic flags common requests but does not establish fraud',()=>{
 assert.deepEqual(scamWarning('Please send money and your verification code'),['money_request','credential_request']);
 assert.deepEqual(scamWarning('Would you like to meet for coffee?'),[]);
});
test('privacy preview is hidden by default and has restricted capture permissions',async()=>{
 const s=createApp();await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));
 try{
  const base='http://127.0.0.1:'+s.address().port;
  const r=await fetch(base+'/privacy-preview');assert.equal(r.status,200);assert.match(r.headers.get('permissions-policy'),/display-capture=\(\)/);
  const html=await r.text();assert.match(html,/id="sensitive" hidden/);assert.match(html,/cannot prevent operating-system screenshots/);
  const css=await(await fetch(base+'/privacy.css')).text();assert.match(css,/@media print/);
  const js=await(await fetch(base+'/privacy.js')).text();assert.match(js,/visibilitychange/);assert.match(js,/beforeprint/);
 }finally{s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
});
