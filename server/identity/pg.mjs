import { spawn } from 'node:child_process';
// Local development / CI only. Fixed command, base64-encoded JSON sent via stdin,
// never arguments or logs. No production subprocess-based database driver.
export function createPgIdentity(env=process.env){return createPgService(env,'virgins_identity','identity_api');}
export function createPgMatch(env=process.env){return createPgService(env,'virgins_match','match_api');}
export function createPgConnect(env=process.env){return createPgService(env,'virgins_connect','connect_api');}
export function createPgSecure(env=process.env){return createPgService(env,'virgins_secure','secure_api');}
export function createPgPlus(env=process.env){return createPgService(env,'virgins_plus','plus_api');}
function createPgService(env,role,schema){
 if(!['virgins_dev','virgins_test'].includes(env.PGDATABASE)||env.PGUSER!==role||
 !['127.0.0.1','localhost','::1'].includes(env.PGHOST)||!env.PGPASSWORD||
 env.NODE_ENV==='production')throw Error('Isolated identity database configuration required');
 let active=0;
 const pgEnv={PATH:env.PATH||process.env.PATH,PGHOST:env.PGHOST,PGPORT:env.PGPORT||'5432',
 PGDATABASE:env.PGDATABASE,PGUSER:env.PGUSER,PGPASSWORD:env.PGPASSWORD,PGSSLMODE:'disable',PGCONNECT_TIMEOUT:'3'};
 return async(op,p={})=>{
  if(!/^[a-z_]+$/.test(op)||active>=4)throw Error('Identity database busy or invalid operation');
  const payload=Buffer.from(JSON.stringify(p)).toString('base64');
  if(payload.length>20000)throw Error('Payload too large');
  active++;
  try{return await new Promise((resolve,reject)=>{
   const child=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{env:pgEnv,stdio:['pipe','pipe','pipe']});
   const chunks=[];let size=0,done=false;
   const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);error?reject(error):resolve(value);};
   const timer=setTimeout(()=>{child.kill();finish(Error('Identity database timeout'));},8000);
   child.on('error',()=>finish(Error('Identity database unavailable')));
   child.stdin.on('error',()=>finish(Error('Identity database input failed')));
   child.stderr.resume();
   child.stdout.on('data',chunk=>{size+=chunk.length;if(size>262144){child.kill();finish(Error('Identity database response too large'));return;}chunks.push(chunk);});
   child.on('close',code=>{if(code!==0)return finish(Error('Identity database rejected request'));try{finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch{finish(Error('Invalid identity database response'));}});
   child.stdin.end("SELECT "+schema+".command('"+op+"',convert_from(decode('"+payload+"','base64'),'UTF8')::jsonb);\n");
  });}finally{active--;}
 };
}
