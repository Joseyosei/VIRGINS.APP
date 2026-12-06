import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {assessReadiness} from './release-gate.mjs';
const record=JSON.parse(await readFile('release/readiness.json','utf8'));
assessReadiness(record);
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[0-9a-f]{40}$/.test(commit))throw Error('Invalid commit');
// Only static public landing assets, never the integrated member workspace or credentials.
const dir='release-output/public-preview';
await mkdir(dir,{recursive:true});
const names=['index.html','styles.css','mark.svg'];
const existing=await readdir(dir);
if(existing.some(n=>!names.includes(n)&&n!=='manifest.json'))throw Error('Unexpected release output; use a clean directory');
const manifest={schemaVersion:1,commit,scope:'public-landing-preview-only',publicLaunchApproved:false,files:[]};
for(const name of names){
 const bytes=await readFile('public/'+name);
 if(name==='index.html'&&/<(?:script|form)\b/i.test(bytes.toString('utf8')))throw Error('Public landing page must not contain scripts or forms');
 await writeFile(dir+'/'+name,bytes);
 manifest.files.push({name,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
await writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
console.log('Prepared public landing preview only; no deployment or launch approval.');
