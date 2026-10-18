"use strict";
// Only the selected care profile is consulted. Never fall back to displayName,
// profile.name, another learner, or a synthetic fixture.
function usableFact(profile, key) {
 const fact=profile?.facts?.[key];
 if(fact?.status!=='caregiver_confirmed'||typeof fact.value!=='string'||!fact.value.trim())return null;
 if(!profile.synthetic && /^synthetic/i.test(fact.source || ''))return null;
 return {...fact,value:fact.value.trim()};
}
function resolveFriendName(profile) {
 const choice=usableFact(profile,'friendNameChoice')?.value;
 const preferred=choice==='learner_preferred'?usableFact(profile,'preferredName'):null;
 const fictional=choice==='our_friend'?null:usableFact(profile,'fictionalFriendName');
 const sourceFact=preferred||fictional;
 const mode=preferred?'learner_preferred':fictional?'fictional_name':'our_friend';
 const pronunciation=preferred?usableFact(profile,'pronunciation'):null;
 return {name:sourceFact?.value||'our friend',speechName:pronunciation?.value||sourceFact?.value||'our friend',
  mode,requestedChoice:choice||null,sourceFact:sourceFact||null,fictional:true,learnerPerformanceClaim:false};
}
module.exports={resolveFriendName, usableFact};
