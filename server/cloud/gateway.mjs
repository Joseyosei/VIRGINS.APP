import {createServer,request} from 'node:http';
import {pathToFileURL} from 'node:url';
const safePaths=new Set(['/','/app','/app.css','/app.js','/styles.css','/mark.svg','/privacy-preview','/privacy.js','/privacy.css','/health/live','/api/v1/status']);
const apiPaths=/^\/api\/v1\/(?:id|match|connect|secure|plus)\/[a-z-]+(?:\/[a-z-]+)?$/;
const reject=(res,status,message)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"});res.end(JSON.stringify({error:message}));};
export function parseGateway(env=process.env){
 if(env.NODE_ENV==='production'||env.VIRGINS_PRIVATE_STAGING!=='yes')throw Error('Explicit synthetic staging opt-in required');
 const hostname=env.VIRGINS_STAGING_HOST||'';
 if(!/^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(hostname))throw Error('Exact tailnet DNS hostname required');
 const users=(env.VIRGINS_STAGING_USERS||'').split(',').map(x=>x.trim()).filter(Boolean);
 if(!users.length||users.length>20||users.some(x=>! /^[a-zA-Z0-9._+@-]{3,254}$/.test(x)))throw Error('Explicit approved tester login list required');
 const port=Number(env.VIRGINS_GATEWAY_PORT||3443);
 if(!Number.isInteger(port)||port<1024||port>65535||port===3000)throw Error('Invalid gateway port');
 return {hostname,users,port};
}
export function createGateway({hostname,users,upstreamPort=3000}){
 if(!/^[a-z0-9][a-z0-9-]{0,62}\.[a-z0-9][a-z0-9-]{0,62}\.ts\.net$/.test(hostname)||!Array.isArray(users)||!users.length||users.some(x=>typeof x!=='string'||! /^[a-zA-Z0-9._+@-]{3,254}$/.test(x))||!Number.isInteger(upstreamPort)||upstreamPort<1||upstreamPort>65535)throw Error('Invalid gateway configuration');
 const allowed=new Set(users),origin='https://'+hostname,internal='127.0.0.1:'+upstreamPort;
 return createServer({maxHeaderSize:8192,requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
  // Serve strips client-supplied Tailscale identity headers. Local host is a trust boundary;
  // never bind this gateway to a non-loopback interface or run on an untrusted shared machine.
  if(req.socket.remoteAddress!=='127.0.0.1')return reject(res,403,'Private gateway only');
  if(!allowed.has(req.headers['tailscale-user-login']))return reject(res,403,'Tester not authorized');
  if(req.headers.host!==hostname&&req.headers.host!==hostname+':443'&&req.headers.host!=='127.0.0.1:'+req.socket.localPort)return reject(res,403,'Invalid host');
  if(req.headers['x-forwarded-host']&&![hostname,hostname+':443'].includes(req.headers['x-forwarded-host']))return reject(res,403,'Invalid forwarded host');
  if(req.headers['x-forwarded-proto']&&req.headers['x-forwarded-proto']!=='https')return reject(res,403,'HTTPS required');
  if(!['GET','HEAD','POST'].includes(req.method))return reject(res,405,'Method not allowed');
  const path=req.url||'';
  if(!safePaths.has(path)&&(!apiPaths.test(path)||path==='/api/v1/plus/test-event'))return reject(res,404,'Not found');
  if(req.method==='POST'&&!apiPaths.test(path))return reject(res,405,'Method not allowed');
  if((req.headers.origin&&req.headers.origin!==origin)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return reject(res,403,'Origin not permitted');
  // Browser mutations must have exact Origin, no credential forwarding from other sites.
  if(req.method==='POST'&&req.headers.origin!==origin)return reject(res,403,'Origin required');
  let body;
  try{
   if(req.method==='POST'){
    if(req.headers['content-type']?.split(';')[0].trim()!=='application/json')return reject(res,415,'JSON required');
    if(Number(req.headers['content-length']||0)>8192)return reject(res,413,'Request too large');
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8192)return reject(res,413,'Request too large');chunks.push(chunk);}body=Buffer.concat(chunks);
   }
   const headers={host:internal,accept:'application/json, text/html, */*'};
   if(req.headers.authorization)headers.authorization=req.headers.authorization;
   if(body){headers.origin='http://'+internal;headers['content-type']='application/json';headers['content-length']=body.length;}
   const upstream=request({hostname:'127.0.0.1',port:upstreamPort,path,method:req.method,headers,timeout:10000},response=>{
    const out={};
    for(const key of ['content-type','content-length','content-security-policy','x-content-type-options','x-frame-options','referrer-policy','permissions-policy','allow'])if(response.headers[key]!=null)out[key]=response.headers[key];
    out['cache-control']='no-store';out['strict-transport-security']='max-age=86400';
    res.writeHead(response.statusCode||502,out);response.pipe(res);
   });
   upstream.on('timeout',()=>upstream.destroy());
   upstream.on('error',()=>{if(!res.headersSent)reject(res,502,'Preview unavailable');else res.destroy();});
   upstream.end(body);
  }catch{if(!res.headersSent)reject(res,400,'Invalid request');else res.destroy();}
 });
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const config=parseGateway();const server=createGateway(config);
 server.listen(config.port,'127.0.0.1',()=>console.log('Private synthetic gateway ready on loopback port '+config.port));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
}
