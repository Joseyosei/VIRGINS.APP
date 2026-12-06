// Pure specification helpers. Not exposed as live endpoints or a verification service.
// A verified age claim and consent are server-owned inputs in the future persistence layer.
function validId(value) { return typeof value === 'string' && value.trim().length > 0 && value.length <= 128; }
export function isEligible(member) {
  return !!member && validId(member.id) && member.ageAssured === true &&
    Number.isInteger(member.age) && member.age >= 18 && member.age <= 120 &&
    member.membershipState === 'active' && member.eligibilityAttested === true &&
    member.consentActive === true;
}
export function canDiscover(a, b, blocked = false) {
  if (!isEligible(a) || !isEligible(b) || a.id === b.id || blocked !== false) return false;
  return Array.isArray(a.preferredPartners) && Array.isArray(b.preferredPartners) &&
    typeof a.gender === 'string' && typeof b.gender === 'string' &&
    a.preferredPartners.includes(b.gender) && b.preferredPartners.includes(a.gender);
}
export function isMutualMatch(a,b,{aLikesB=false,bLikesA=false,blocked=false} = {}) {
  return canDiscover(a,b,blocked) && aLikesB === true && bLikesA === true;
}
