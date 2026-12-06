import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assessReadiness} from '../scripts/release-gate.mjs';
const record=JSON.parse(await readFile(new URL('../release/readiness.json',import.meta.url),'utf8'));
test('release policy denies public launch and preserves synthetic scope',()=>{
 assert.equal(assessReadiness(record).publicLaunchAllowed,false);
 assert.equal(assessReadiness(record).blockers.length,7);
});
test('changing approval, missing blockers or claimed completion cannot unlock public launch',()=>{
 assert.throws(()=>assessReadiness({...record,publicLaunchApproved:true}));
 assert.throws(()=>assessReadiness({...record,blockers:record.blockers.slice(1)}));
 assert.throws(()=>assessReadiness({...record,blockers:record.blockers.map(b=>({...b,status:'closed'}))}));
 assert.throws(()=>assessReadiness({...record,scope:'production'}));
});
