import test from 'node:test';
import assert from 'node:assert/strict';
import { isEligible,canDiscover,isMutualMatch } from '../domain/matching.mjs';
const a={id:'test-a',age:25,ageAssured:true,membershipState:'active',eligibilityAttested:true,consentActive:true,gender:'man',preferredPartners:['woman']};
const b={...a,id:'test-b',gender:'woman',preferredPartners:['man']};
test('adult assured and active membership required',()=>{
  assert.equal(isEligible(a),true);
  for(const patch of [{age:17},{ageAssured:false},{eligibilityAttested:false},{consentActive:false},{membershipState:'pending'},{age:18.5}])assert.equal(isEligible({...a,...patch}),false);
});
test('discovery respects reciprocal personal preferences and blocks',()=>{
  assert.equal(canDiscover(a,b),true);
  assert.equal(canDiscover(a,b,true),false);
  assert.equal(canDiscover(a,{...b,preferredPartners:[]}),false);
  assert.equal(canDiscover(a,a),false);
});
test('match requires two affirmative real account interests',()=>{
  assert.equal(isMutualMatch(a,b,{aLikesB:true,bLikesA:true}),true);
  assert.equal(isMutualMatch(a,b,{aLikesB:true}),false);
  assert.equal(isMutualMatch(a,b,{aLikesB:true,bLikesA:true,blocked:true}),false);
  assert.equal(isMutualMatch(a,{...b,consentActive:false},{aLikesB:true,bLikesA:true}),false);
});
