"use strict";
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {createCareEpisodeStore,toPlaybackScenes}=require('../lib/care-episodes/careEpisodeLoop');
const {expandedProfiles}=require('../lib/care-episodes/expandedBrushHair');
const {runIllustrationJobs}=require('../lib/care-episodes/generalEpisodeProduction');
const {getAuthorizedIllustrationAdapters,getIllustrationBackendStatus}=require('../lib/care-episodes/illustrationBackends');
const root=path.resolve(__dirname,'..'),out=path.join(root,'data/care-episodes/general-production-proof-v2');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const html=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const write=(name,value)=>fs.writeFileSync(path.join(out,name),JSON.stringify(value,null,2)+'\n');
function brushing(hand){return {purpose:'Help our fictional friend with a knot, without pulling or judging their appearance.',benefits:['Gentle brushing can help untangle the selected hair section so it feels more comfortable and can be arranged as the friend likes.'],tools:['Caregiver-selected soft-bristle hairbrush with the established handle and bristles'],prerequisites:['Loose hair with small knots near ends; no additional preparation in this synthetic example.'],concern:'A small knot catches the lower part of the hair.',result:'The same supported lower section is untangled; its attachment and length are unchanged, and the friend chooses a comfortable arrangement.',assistance:'A familiar mature helper asks and waits for agreement before supporting the small section above its ends. The supporting hand stays steady.',usesHands:true,demonstrationHand:hand,routineConfirmed:true,
 steps:[{before:`Friend's connected ${hand} hand and wrist grip the brush handle. Helper supports the section above its ends after permission; rounded bristle tips contact its lower part.`,action:`The friend moves the brush gently through this supported lower section toward its original ends.`,why:'A short pass through the lower section helps untangle it without pulling through a higher knot.',after:'Brush clears the original tips and stops outside the hair. Same hair length, attachment and helper support.'},
 {before:'The lower part is already untangled. Same section, unchanged original tips and stationary support.',action:'Start a little higher only after the lower part untangles, then make another gentle pass toward the ends.',why:'Work through the small section gradually, rather than dragging the brush through an unresolved knot.',after:'Brush is clear and at rest. The same section is arranged comfortably, without a makeover.'}],
 difficulties:[{condition:'The brush meets resistance in this section.',stop:'Stop immediately; do not pull. Clear the brush gently.',help:'Our friend asks for help. Helper waits for permission, supports the section and offers the agreed gentle assistance.',break:'Our friend can rest with the brush set safely down. The adventure waits; watching remains welcome.'}]};}
async function main(){
 fs.mkdirSync(out,{recursive:true});
 const map=new Map(),storage={getItem:async k=>map.get(k)||null,setItem:async(k,v)=>map.set(k,v)};
 const store=createCareEpisodeStore(storage,'synthetic',()=> '2026-10-04T18:00:00.000Z','proof-only-not-device-storage');
 const profiles=expandedProfiles().map((p,i)=>({...p,id:`synthetic-general-${i?'b':'a'}`,name:`Generalization ${i?'B — Sam, left, optional':'A — Alex, right, watch-only'}`,facts:{...p.facts,handedness:{value:i?'left':'right',status:'caregiver_confirmed',source:'synthetic_caregiver_confirmation_for_generalization_only',date:'2026-10-04'}}}));
 const unnamed=JSON.parse(JSON.stringify(profiles[1]));unnamed.id='synthetic-general-unnamed';unnamed.name='Unnamed fictional book example';unnamed.facts.preferredName.value=null;unnamed.facts.preferredName.status='unknown';unnamed.facts.handedness.value='either';unnamed.facts.interests.value='books';
 const book=require('../tests/care-episodes/general-episode-production.test').answer;
 const cases=[{id:'brush-a',profile:profiles[0],goal:'Help our friend get comfortable with brushing hair',answers:brushing('right')},{id:'brush-b',profile:profiles[1],goal:'Help our friend get comfortable with brushing hair',answers:brushing('left')},{id:'library-book',profile:unnamed,goal:'Help put away a library book so we can find it next time',answers:book}];
 const results=[];let sections='';
 for(const test of cases){
  await store.saveProfile(test.profile);const requested=await store.assignProduction(test.profile.id,test.goal);
  const answers=test.id==='library-book'?test.answers:{...requested.teachingPlan.answers,routineConfirmed:true,demonstrationHand:test.id==='brush-a'?'right':'left'};
  const draft=await store.confirmTeachingPlan(requested.goalId,answers);const jobs=await runIllustrationJobs(draft,getAuthorizedIllustrationAdapters());
  let approvalResult='unexpected';try{await store.approve(draft.id);}catch(e){approvalResult=e.message;}
  const outputs=toPlaybackScenes(draft);const ready=outputs.filter(o=>o.status==='ready_storyboard').length;
  write(test.id+'-request-and-confirmations.json',{classification:'SYNTHETIC_TEST_INPUTS_NOT_REAL_CAREGIVER_APPROVAL',request:test.goal,profile:test.profile,questionsFromRequestAlone:requested.teachingPlan.questions,automaticKnowledgeProposal:requested.teachingPlan.provenance,syntheticCaregiverAnswers:answers});
  write(test.id+'-episode.json',draft);write(test.id+'-illustration-jobs.json',jobs.map(j=>({...draft.illustrationJobs.find(k=>k.jobId===j.jobId),execution:j})));
  const repeated=await store.assignProduction(test.profile.id,test.goal);
  const result={case:test.id,versionId:draft.id,composition:draft.compositionMode,name:draft.fictionalFriend.name,learnerHand:draft.teachingPlan.handedness,demonstrationHand:draft.teachingPlan.demonstrationHand,participation:draft.participationMode,scenes:draft.scenes.length,reusedBoundIllustrations:ready,missingIllustrations:jobs.length,approvalResult,archiveEntries:0,externalCalls:0,newArtProduced:0,repeatedRequestReusesOwnConfirmedFacts:!!repeated.revisionRequest.reusedTeachingFacts,repeatedRequestRequiresReconfirmation:repeated.teachingPlan.questions.some(q=>q.key==='routineConfirmed')};results.push(result);
  sections+=`<section><h2>${html(test.id)} · ${html(test.goal)}</h2><p>${html(JSON.stringify(result))}</p><p>Request alone → ${requested.teachingPlan.questions.length} explicit questions. Synthetic caregiver confirmations → teaching plan, script and jobs. These are unapproved drafts with incomplete media.</p><details><summary>Teaching plan and confirmed facts</summary><pre>${html(JSON.stringify(draft.teachingPlan,null,2))}</pre></details>`;
  for(let i=0;i<draft.scenes.length;i++){
   const scene=draft.scenes[i],media=outputs[i];let image='';
   if(media.status==='ready_storyboard'){const filename='art-'+hash(Buffer.from(media.data,'base64')).slice(0,12)+'.png';if(!fs.existsSync(path.join(out,filename)))fs.writeFileSync(path.join(out,filename),Buffer.from(media.data,'base64'));image=`<img src="${filename}" alt="Reviewed reused ${html(scene.sceneId)} illustration">`;}
   sections+=`<article><h3>${scene.order}. ${html(scene.title)}</h3>${image||'<p class="gap">MISSING REQUIRED ILLUSTRATION — no substitute image.</p>'}<p>${html(scene.dialogue)}</p><p>Quiet: ${scene.processingPauseMs/1000}s. Still-image stage; no motion claim.</p><details><summary>Exact illustration brief</summary><pre>${html(scene.demonstrationDirection)}</pre></details></article>`;
  }sections+='</section>';
 }
 const localEvidenceFiles=['data/local-visual-runtime/qualification_summary_v3.json','data/local-visual-runtime/control-probe/ip_adapter_fidelity_calibration_result_v1.json','data/local-visual-runtime/identity-lora/reference_identity_strategy_decision_v1.json'];
 const evidence=localEvidenceFiles.map(p=>({path:p,sha256:hash(fs.readFileSync(path.join(root,p)))}));
 const summary={executedAt:new Date().toISOString(),path:'assignProduction → confirmTeachingPlan → composeGeneralEpisode → runIllustrationJobs → toPlaybackScenes → approve (blocked)',cases:results,
  automaticOffline:['question collection','confirmed-fact teaching plan','goal-independent grammar story/script','scene-specific jobs and continuity references','relevant existing artwork bindings','local immutable versions and approval/archival gates'],
  notAutomatic:['Understanding arbitrary goal text into a trustworthy new routine','Producing missing approved-style instructional illustrations'],
  productionBackend:{...getIllustrationBackendStatus(),paidAuthorized:false,externalCalls:0,localGenerationCalls:0,diagnosticLocalPixelsExist:true,reason:'Retained local SD15 probes are explicitly non-production. Identity calibration generated identical decoded pixels across adapter scales; direct reference inference later stopped below memory reserve. No reference-conditioned approved-character production illustrator is qualified.',evidence},
  approvalOrRealLearnerWrites:0,deviceDeployment:'Not deployed; working Motorola bundle retained.'};write('results.json',summary);
 fs.writeFileSync(path.join(out,'review.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>YIMMA general illustrated production proof</title><style>body{background:#142c46;color:#edf4ff;font:17px/1.5 system-ui;max-width:1050px;margin:auto;padding:24px}section{border-top:2px solid #6485a6;margin:30px 0}article{background:#203f62;padding:18px;margin:16px 0;border-radius:12px}img{width:100%;height:400px;object-fit:contain}pre{white-space:pre-wrap;overflow-wrap:anywhere}.gap{border:2px solid #ffcc77;padding:20px;color:#ffdc9d}</style><h1>General illustrated episode production — actual local outputs</h1><p>Unapproved synthetic drafts, not finished teaching episodes. Same implementation for all three requests. No new art, no paid calls, no device or real learner writes.</p><pre>${html(JSON.stringify(summary,null,2))}</pre>${sections}`);
 console.log(JSON.stringify(results,null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
