"use strict";
const assert=require('assert');const {expandedProfiles}=require('../../lib/care-episodes/expandedBrushHair');
const {createApprovedBrushPanelsReview}=require('../../lib/care-episodes/approvedBrushPanelsReview');
const {composeGeneralEpisode}=require('../../lib/care-episodes/generalEpisodeProduction');
const {createCareEpisodeStore}=require('../../lib/care-episodes/careEpisodeLoop');
async function run(){
 const lib=require('../../data/care-episodes/brush-panel-library-v1/catalog.json');assert.equal(Object.values(lib.assets).filter(a=>a.reviewStatus==='user_approved_illustration').length,17);
 for(const i of [0,1]){const r=createApprovedBrushPanelsReview(i);assert.equal(r.episode.scenes.length,12);assert.equal(r.episode.learnerHandedness,'unknown');assert.equal(r.episode.demonstrationHand,'right');assert(r.episode.releaseBlockers.length);
 const ids=r.episode.scenes.flatMap(s=>s.panelIds||[]);for(const bad of ['T2-left','P4','R1','R2','T5'])assert(!ids.includes(bad));
 assert.deepEqual(r.episode.scenes[6].panelIds,['S1','S2','S3','S4','S6','S6','S5']);assert(r.episode.scenes[7].dialogue.includes('leave the knot'));assert(r.episode.scenes[5].narration.segments[3].quietAfterMs===(i?8000:14000));
 }
 const profile=expandedProfiles()[1],goal={id:'g',intent:'brush',original:'Help with brushing hair'};
 const proposal=composeGeneralEpisode(profile,goal);assert(proposal.teachingPlan.provenance.knowledgeId);assert(proposal.teachingPlan.questions.some(q=>q.key==='routineConfirmed'));
 const answers={...proposal.teachingPlan.answers,routineConfirmed:true};const right=composeGeneralEpisode(profile,goal,answers);assert(right.scenes.find(s=>s.sceneId==='step_1_action').requiredMediaComplete);assert(!right.scenes.find(s=>s.sceneId==='step_1_after').requiredMediaComplete);
 const left=composeGeneralEpisode(profile,goal,{...answers,demonstrationHand:'left'});assert(!left.scenes.find(s=>s.sceneId==='step_1_action').requiredMediaComplete);assert(!Object.values(left.mediaBindings).some(a=>a.id==='T2-left'));
 const unknown=composeGeneralEpisode(profile,{...goal,original:'Return a library book'});assert(!unknown.teachingPlan.provenance.knowledgeId);assert(!unknown.teachingPlan.answers.steps.length);
 const real=composeGeneralEpisode({...profile,synthetic:false},goal);assert(!real.teachingPlan.provenance.knowledgeId);
 const map=new Map(),store=createCareEpisodeStore({getItem:async k=>map.get(k)||null,setItem:async(k,v)=>map.set(k,v)},'synthetic');await store.saveProfile(profile);const first=await store.assignProduction(profile.id,'Return a library book');const book=require('./general-episode-production.test').answer;await store.confirmTeachingPlan(first.goalId,book);const again=await store.assignProduction(profile.id,'Return a library book');assert(again.revisionRequest.reusedTeachingFacts);assert.equal(again.teachingPlan.answers.routineConfirmed,false);assert.equal(again.teachingPlan.answers.tools[0],'one book');
 console.log('Approved panels PASS: scoped knowledge proposal, reconfirmation, semantic reuse, left/no-name isolation, withheld mismatch/results, continuous unapproved v4, quiet holds, no episode approval.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
