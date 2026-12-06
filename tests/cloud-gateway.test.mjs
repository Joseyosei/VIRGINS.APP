import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {createGateway,parseGateway} from '../server/cloud/gateway.mjs';
const host='test-host.test-tailnet.ts.net',origin='https://'+host,login='tester@example.invalid';
test('gateway fails closed without explicit synthetic configuration',()=>{
 assert.throws(()=>parseGateway({}));
 assert.throws(()=>parseGateway({NODE_ENV:'production',VIRGINS_PRIVATE_STAGING:'yes',VIRGINS_STAGING_HOST:host,VIRGINS_STAGING_USERS:login}));
 assert.throws(()=>parseGateway({VIRGINS_PRIVATE_STAGING:'yes',VIRGINS_STAGING_HOST:'https://'+host,VIRGINS_STAGING_USERS:login}));
 assert.throws(()=>parseGateway({VIRGINS_PRIVATE_STAGING:'yes',VIRGINS_STAGING_HOST:host}));
 assert.equal(parseGateway({VIRGINS_PRIVATE_STAGING:'yes',VIRGINS_STAGING_HOST:host,VIRGINS_STAGING_USERS:login}).port,3443);
});
test('gateway enforces tester, host, origin and route allowlist; strips identity headers',async()=>{
 let calls=0;
 const upstream=createServer(async(req,res)=>{calls++;const chunks=[];for await(const chunk of req)chunks.push(chunk);
 res.writeHead(200,{'content-type':'application/json','cache-control':'public','set-cookie':'bad=1'});
 res.end(JSON.stringify({headers:req.headers,path:req.url,body:Buffer.concat(chunks).toString()}));});
 const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r));
 await listen(upstream);const gateway=createGateway({hostname:host,users:[login],upstreamPort:upstream.address().port});await listen(gateway);
 const send=(path,headers={},body)=>new Promise((resolve,reject)=>{
 const req=request({hostname:'127.0.0.1',port:gateway.address().port,path,method:body===undefined?'GET':'POST',headers:{host,'tailscale-user-login':login,...headers}},res=>{
 const parts=[];res.on('data',x=>parts.push(x));res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,data:JSON.parse(Buffer.concat(parts))}));});
 req.on('error',reject);req.end(body);});
 try{
 assert.equal((await send('/app',{'tailscale-user-login':'unknown@example.invalid'})).status,403);
 assert.equal((await send('/app',{'tailscale-user-login':''})).status,403);
 assert.equal((await send('/app',{host:'evil.invalid'})).status,403);
 assert.equal((await send('/app',{'x-forwarded-host':'evil.invalid'})).status,403);
 assert.equal((await send('/app',{'x-forwarded-proto':'http'})).status,403);
 assert.equal((await send('/api/v1/plus/test-event')).status,404);
 assert.equal((await send('/api/v1/id/login?x=1')).status,404);
 assert.equal((await send('/api/v1/id/login',{'content-type':'application/json'},'{}')).status,403);
 assert.equal((await send('/api/v1/id/login',{origin:'https://evil.invalid','content-type':'application/json'},'{}')).status,403);
 assert.equal((await send('/api/v1/id/login',{origin,'content-type':'application/json','sec-fetch-site':'cross-site'},'{}')).status,403);
 assert.equal(calls,0);
 const r=await send('/api/v1/id/login',{origin,'content-type':'application/json',authorization:'Bearer synthetic','tailscale-user-name':'private name'},'{}');
 assert.equal(r.status,200);assert.equal(r.data.headers.origin,'http://127.0.0.1:'+upstream.address().port);assert.equal(r.data.headers.authorization,'Bearer synthetic');
 assert.equal(r.data.headers['tailscale-user-login'],undefined);assert.equal(r.data.headers['tailscale-user-name'],undefined);assert.equal(r.headers['set-cookie'],undefined);assert.equal(r.headers['cache-control'],'no-store');
 assert.equal((await send('/app')).status,200);
 }finally{gateway.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(r=>gateway.close(r)),new Promise(r=>upstream.close(r))]);}
});
