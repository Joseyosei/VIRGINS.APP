import { mkdir, copyFile, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const files = ['server/app.mjs','server/index.mjs','domain/matching.mjs','scripts/build.mjs','server/identity/crypto.mjs','server/identity/pg.mjs','server/identity/service.mjs','server/identity/http.mjs','server/match/service.mjs','server/connect/service.mjs','server/secure/service.mjs','public/privacy.js','server/plus/service.mjs','server/web/preview.mjs','public/app.js','server/cloud/gateway.mjs','server/providers/sandbox.mjs','scripts/release-gate.mjs','scripts/package-preview.mjs'];
for (const file of files) {
  const result = spawnSync(process.execPath,['--check',file],{stdio:'inherit'});
  if (result.status !== 0) throw new Error('Syntax check failed: '+file);
}
const html = await readFile('public/index.html','utf8');
assert.match(html,/href="\/styles\.css"/);
assert.match(html,/href="\/mark\.svg"/);
assert.doesNotMatch(html,/<script\b|<form\b/i);
await mkdir('dist',{recursive:true});
for (const file of ['index.html','styles.css','mark.svg','privacy-preview.html','privacy.css','privacy.js','app.html','app.css','app.js']) await copyFile('public/'+file,'dist/'+file);
console.log('Public preview built successfully.');
