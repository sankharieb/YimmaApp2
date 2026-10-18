"use strict";
// Reusable teaching knowledge, separate from story grammar and media adapters.
// Imported synthetic routine is never silently prescribed to a real learner.
const {usableFact}=require('./friendNaming');
const scope=require('../../data/care-episodes/yimma-brush-approved-panels-v1/manifest.json').routineScope;
function resolveTeachingKnowledge(profile,request,skillContext={}){
 const books=require('./libraryBookKnowledge');
 if(books.matchesLibraryBookGoal(request))return books.libraryBookKnowledge(skillContext);
 const normalized=String(request).toLowerCase().replace(/[^a-z ]/g,' ');
 const brush=/\bbrush(?:ing)?\b/.test(normalized)&&/\bhair\b/.test(normalized);
 const exact=profile.synthetic&&Object.entries(scope.facts).every(([key,f])=>usableFact(profile,key)?.value===f.value);
 if(!brush||!exact)return {status:'needs_goal_specific_information',answers:{},knowledgeId:null,reason:brush?'The imported routine is synthetic-only or differs from this profile. Confirm this learner’s own routine.':'No verified routine knowledge is available for this unfamiliar goal. Ask the caregiver; do not copy grooming instructions.'};
 return {status:'proposal_requires_caregiver_confirmation',knowledgeId:'synthetic_supported_lower_brush_v1',source:'Imported package routineScope + source-storyboard; content approval still required',answers:{
  purpose:'Help our fictional friend with a small knot, without pulling or judging their appearance.',benefits:['Gentle brushing can help untangle the selected section and feel more comfortable.'],
  tools:[usableFact(profile,'hairTool').value],prerequisites:[usableFact(profile,'hairPreparation').value,usableFact(profile,'hairCondition').value],concern:'A small knot catches the lower part of the hair.',
  result:'The original lower section can become untangled, keeping its attachment and length.',assistance:usableFact(profile,'hairAssistance').value,
  usesHands:true,demonstrationHand:'right',routineConfirmed:false,
  steps:[{before:'Helper asks permission before touching the hair. Friend agrees before the helper supports the small section above its ends. Right hand grips the handle; rounded tips contact the lower section.',action:'Move gently through the lower supported section toward its original ends.',why:'Working near the ends helps untangle the small section without pulling through a higher knot.',after:'Clear the original tips and stop, keeping the hair length and helper support unchanged.'}],
  difficulties:[{condition:'The brush catches in the small section.',stop:'Stop immediately. No pulling. Clear the brush without forcing it through the knot.',help:'Ask for help. The helper asks permission before supporting or taking a turn.',break:'Set the brush down and rest. The spaceship can wait.'}]
 }};
}
module.exports={resolveTeachingKnowledge};
