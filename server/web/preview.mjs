import {createApp} from '../app.mjs';
import {createPgIdentity,createPgMatch,createPgConnect,createPgSecure,createPgPlus} from '../identity/pg.mjs';
import {createIdentityService} from '../identity/service.mjs';
import {identityHandler} from '../identity/http.mjs';
import {createMatchService,matchingHandler} from '../match/service.mjs';
import {createConnectService,connectHandler} from '../connect/service.mjs';
import {createSecureService,secureHandler} from '../secure/service.mjs';
import {createPlusService,plusHandler} from '../plus/service.mjs';
import {pathToFileURL} from 'node:url';
export function createWebPreview(env=process.env,{deliver}={}){
 if(env.NODE_ENV==='production'||!['virgins_dev','virgins_test'].includes(env.PGDATABASE)||env.PGHOST!=='127.0.0.1'||typeof deliver!=='function')throw Error('Disposable loopback development database required');
 const db=(factory,name)=>factory({...env,PGUSER:'virgins_'+name.toLowerCase(),PGPASSWORD:env['VIRGINS_'+name+'_PASSWORD']});
 return createApp({web:true,identity:identityHandler(createIdentityService({db:db(createPgIdentity,'IDENTITY'),deliver})),
 matching:matchingHandler(createMatchService({db:db(createPgMatch,'MATCH')})),
 connect:connectHandler(createConnectService({db:db(createPgConnect,'CONNECT')})),
 secure:secureHandler(createSecureService({db:db(createPgSecure,'SECURE')})),
 plus:plusHandler(createPlusService({db:db(createPgPlus,'PLUS')}))});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 if(process.env.PGDATABASE!=='virgins_dev'||process.env.VIRGINS_SYNTHETIC_PREVIEW!=='yes')throw Error('Explicit disposable preview opt-in required');
 const port=Number(process.env.PORT||3000);if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid preview port');
 const server=createWebPreview(process.env,{deliver:async ({email,kind,token})=>{
  // Local synthetic development terminal only. Never use this delivery adapter in production.
  process.stdout.write('SYNTHETIC ONLY '+kind+' '+email+' '+token+'\n');
 }});
 server.listen(port,'127.0.0.1',()=>console.log('Synthetic VIRGINS web preview: http://127.0.0.1:'+port+'/app'));
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>process.exit(0)));
}
