import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const required=['identity-age','cloud','billing','moderation','privacy','mobile','security'];
export function assessReadiness(record){
 if(!record||record.schemaVersion!==1||record.scope!=='synthetic-only'||record.publicLaunchApproved!==false||!Array.isArray(record.blockers))throw Error('Unexpected release policy; independent review required');
 if(record.blockers.length!==required.length||new Set(record.blockers.map(b=>b.id)).size!==required.length||required.some(id=>!record.blockers.some(b=>b.id===id&&b.status==='open'&&typeof b.evidenceRequired==='string'&&b.evidenceRequired.length>0)))throw Error('Release blocker inventory changed; independent review required');
 // This preview codebase has no production release path. Editing a flag does not authorize deployment.
 return {publicLaunchAllowed:false,previewOnly:true,blockers:required};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{
 const record=JSON.parse(await readFile(new URL('../release/readiness.json',import.meta.url),'utf8'));
 const result=assessReadiness(record);
 console.log(JSON.stringify(result,null,2));
 if(process.argv.includes('--assert-blocked'))process.exitCode=0;
 else process.exitCode=1;
 }catch(e){console.error(e.message);process.exitCode=2;}
}
