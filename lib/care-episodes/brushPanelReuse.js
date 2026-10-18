"use strict";
const {usableFact}=require('./friendNaming');
const library=require('../../data/care-episodes/brush-panel-library-v1/catalog.json');
// Conservative semantic capability mapping. A right illustration is never
// mirrored or bound as a left demonstration; unavailable coverage remains a job.
function reuseApprovedBrushPanels(episode){
 const p=episode.teachingPlan,profile=episode.profileSnapshot;
 const matches=profile.synthetic&&/\bbrush(?:ing)?\b/i.test(episode.originalGoal)&&/\bhair\b/i.test(episode.originalGoal)&&Object.entries(library.routineScope.facts).every(([key,f])=>usableFact(profile,key)?.value===f.value);
 if(!matches)return episode;
 const e=JSON.parse(JSON.stringify(episode));const right=p.demonstrationHand==='right';
 const candidates={concern:'K1',permission:'P1',difficulty_1:'S2',help_1:'S6',result:'R1',step_1_before:'P2',step_1_action:'P3',step_1_after:'P4'};
 for(const job of e.illustrationJobs){
  const id=candidates[job.jobId];if(!id)continue;
  const asset=library.assets[id];const proposed=require('./teachingKnowledge').resolveTeachingKnowledge(profile,e.originalGoal).answers;
  const actionMatches=p.visibleDemonstrations[0]?.action===proposed.steps?.[0]?.action&&p.visibleDemonstrations[0]?.before===proposed.steps?.[0]?.before&&JSON.stringify(p.requiredTools)===JSON.stringify(proposed.tools)&&p.assistance===proposed.assistance;
  const concernMatches=p.concern===proposed.concern;
  const full=right&&((job.jobId==='concern'&&concernMatches)||(job.jobId==='step_1_action'&&actionMatches))&&asset.reviewStatus==='user_approved_illustration';
  job.reuseCandidates=[{panelId:id,sha256:asset.sha256,reviewStatus:asset.reviewStatus,completeCoverage:full,
   gap:full?null:!right?'Complete matching left sequence is missing.':id==='P4'?'Disclosed hair-length mismatch.':id==='S6'?'Permission only; assisted contact/pass/clearance missing.':'Partial coverage only; scene requirements still need review.'}];
  if(full){
   e.mediaBindings[job.jobId]={...asset,review:{...asset.review,coverage:job.description,scope:'Approved static panel reused for matching synthetic routine; whole episode unapproved.'}};
   e.scenes.find(s=>s.sceneId===job.jobId).requiredMediaComplete=true;
   job.status='approved_relevant_reuse';job.requiresNewArtwork=false;job.blocker=null;
   e.releaseBlockers=e.releaseBlockers.filter(b=>b!==`${job.jobId}: required illustration missing`);
   e.mediaLimitations=e.mediaLimitations.filter(b=>b!==`${job.jobId}: required illustration missing`);
  }
 }
 e.mediaLimitations.push('Reuse-candidate continuity review: P4 length mismatch, and S6 permission only. Required replacement/assistance illustrations remain jobs.');
 return e;
}
module.exports={reuseApprovedBrushPanels};
