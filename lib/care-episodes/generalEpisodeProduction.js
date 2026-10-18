"use strict";
// Offline grammar composition from caregiver-confirmed teaching facts, not an LLM.
// No skill-specific script, goal classifier, provider IDs or generation calls here.
const {usableFact,resolveFriendName}=require('./friendNaming');
const clone=v=>JSON.parse(JSON.stringify(v));
const text=v=>typeof v==='string'?v.trim():'';
const list=v=>Array.isArray(v)?v.map(text).filter(Boolean):[];
const GENERAL_PROFILE_KEYS=['handedness'];
const QUESTIONS={
 purpose:'What practical problem should this goal help with?',
 benefits:'What everyday benefits should we explain?',
 tools:'Which tools are needed? Enter “none” if no tools are needed.',
 prerequisites:'What needs to be ready before starting? Enter “none” if nothing is needed.',
 concern:'What concern or difficulty does the fictional friend have?',
 result:'What visible result would show why the routine helps?',
 assistance:'What help is permitted, and when must the helper ask permission?',
 steps:'Confirm the routine: each visible action, why it helps, and its before/after positions.',
 difficulties:'Confirm a common difficulty, the immediate stop action, and how to ask for help or a break.',
 usesHands:'Does the routine use hands?',
 demonstrationHand:'Which hand should the fictional demonstration use? This does not determine the learner’s handedness.',
 routineConfirmed:'Confirm that these instructions are appropriate for this selected learner and goal.'
};
function normalizeAnswers(input={}){
 return {purpose:text(input.purpose),benefits:list(input.benefits),tools:list(input.tools),prerequisites:list(input.prerequisites),
  concern:text(input.concern),result:text(input.result),assistance:text(input.assistance),
  usesHands:typeof input.usesHands==='boolean'?input.usesHands:null,
  demonstrationHand:['right','left','either'].includes(input.demonstrationHand)?input.demonstrationHand:null,
  routineConfirmed:input.routineConfirmed===true,
  skillContext:Object.fromEntries(['bookDescription','storagePlace','holdPlan','helpPermission'].map(key=>[key,text(input.skillContext?.[key])])),
  steps:(Array.isArray(input.steps)?input.steps:[]).slice(0,20).map(s=>({action:text(s.action),why:text(s.why),before:text(s.before),after:text(s.after)})),
  difficulties:(Array.isArray(input.difficulties)?input.difficulties:[]).slice(0,10).map(d=>({condition:text(d.condition),stop:text(d.stop),help:text(d.help),break:text(d.break)}))};
}
function buildTeachingPlan(profile,goal,input={}){
 if(!profile?.id||!text(goal.original))throw Error('Select a learner and enter a free-text goal.');
 const suggestion=require('./teachingKnowledge').resolveTeachingKnowledge(profile,goal.original,input.skillContext);
 const answers=normalizeAnswers({...suggestion.answers,...input});
 const keys=['communication','language','sensory','support','participation','breakSignal','handedness','interests'];
 const facts=Object.fromEntries(keys.map(key=>[key,usableFact(profile,key)]));
 const handedness=['right','left','either','unknown'].includes(facts.handedness?.value)?facts.handedness.value:'unknown';
 const missing=[];
 for(const q of suggestion.personalConfirmations||[])if(!q.confirmed)missing.push({key:'skillContext.'+q.key,question:q.question});
 for(const key of ['purpose','benefits','tools','prerequisites','concern','result','assistance'])if(!answers[key]?.length)missing.push({key,question:QUESTIONS[key]});
 if(!answers.steps.length||answers.steps.some(s=>!s.action||!s.why||!s.before||!s.after))missing.push({key:'steps',question:QUESTIONS.steps});
 if(!answers.difficulties.length||answers.difficulties.some(d=>!d.condition||!d.stop||!d.help||!d.break))missing.push({key:'difficulties',question:QUESTIONS.difficulties});
 if(answers.usesHands===null)missing.push({key:'usesHands',question:QUESTIONS.usesHands});
 if(answers.usesHands&&!answers.demonstrationHand)missing.push({key:'demonstrationHand',question:QUESTIONS.demonstrationHand});
 for(const key of ['communication','language','sensory','support','participation'])if(!facts[key])missing.push({key:'profile.'+key,question:`Confirm ${key} for this learner in care preferences. Current value is unknown.`});
 if(facts.language&&facts.language.value!=='en-US')missing.push({key:'language_output',question:'Only English narration is implemented in this local composer. Preserve the selected language; a matching language composer is needed.'});
 if(!answers.routineConfirmed)missing.push({key:'routineConfirmed',question:QUESTIONS.routineConfirmed});
 // Only an explicit goal-specific confirmation permits an invitation. Sensitive,
 // watch-only and unknown profiles remain watching without any demanded response.
 const watch=!facts.participation||['watch_only','watch_or_gesture'].includes(facts.participation.value)||/sensitive/i.test(facts.sensory?.value||'');
 return {schemaVersion:1,goal:text(goal.original),purpose:answers.purpose,practicalBenefits:answers.benefits,
  requiredTools:answers.tools,prerequisites:answers.prerequisites,visibleDemonstrations:answers.steps,
  commonDifficulties:answers.difficulties,assistance:answers.assistance,concern:answers.concern,result:answers.result,
  answers,profileFacts:facts,handedness,demonstrationHand:answers.demonstrationHand,
  participationMode:watch?'watch_only':'optional',watchingAlternative:'Watch the whole story. No action or answer is required.',
  unknowns:keys.filter(k=>!facts[k]).map(k=>`${k}: unknown`).concat(handedness==='unknown'?['Learner handedness is unknown; no right-hand default.']:[]),
  personalConfirmations:suggestion.personalConfirmations||[],knowledgeReview:suggestion.review||null,
  questions:missing,status:missing.length?'needs_caregiver_information':'confirmed_teaching_facts',
  provenance:{source:suggestion.review?'reviewed_skill_knowledge_reused_by_engine':answers.routineConfirmed?'caregiver_goal_specific_confirmation':'proposed_teaching_knowledge_requires_confirmation',knowledgeId:suggestion.knowledgeId,knowledgeReview:suggestion.review||null,routineConfirmed:answers.routineConfirmed,personalFactsSource:'selected_learner_goal_specific_caregiver_confirmation_required',profileRevision:profile.revision},
  ending:'Unconditional story ending and My stories; completion is playback telemetry only.'};
}
const REFERENCES=[
 {role:'canonical Yimma and ocean spaceship style',path:'data/care-episodes/moon-garden/images/01_departure.png',sha256:'cd6489a59170691df7fcdd80a6deb634a87d99db4bd98ce8055e74394138b369'},
 {role:'established fictional friend, not learner likeness',path:'data/care-episodes/moon-garden/images/04_helper_grip.png',sha256:'e1a7ce3c48b45ef68dfdbb6a9260b57ed69fbfe403ab43a33dab2cb8d3e7bc77'},
 {role:'mature helper appearance reference; scene anatomy still requires review',path:'data/care-episodes/brushing-shot-close-review-v3/start-storyboard.png',sha256:'edda250445a0fd7fa1952e65b541772f56e4287c845a04815f1546737605b6b0'},
 {role:'rounded materials and moon-garden environment',path:'data/care-episodes/moon-garden/images/11_rest.png',sha256:'856f8032b12a55d501ab58aa0031d1489f0389461891a9dc90b23f9b75d9da84'}
];
function makeJob(scene,plan){
 const approvedReferences=clone(REFERENCES);
 if(plan.provenance.knowledgeId==='library_book_put_away_v1'){
  const panels=require('../../data/care-episodes/brush-panel-library-v1/catalog.json');
  approvedReferences.splice(1,2,...['K1','P3'].map(id=>({role:id==='K1'?'Current approved fictional friend, Yimma and ocean style; appearance reference only':'Current mature helper and connected anatomy reference; brushing action is not book instruction',path:'data/care-episodes/brush-panel-library-v1/'+panels.assets[id].file,sha256:panels.assets[id].sha256})));
 }
 return {jobId:scene.sceneId,stage:'illustration',status:'blocked_no_usable_backend',requiresNewArtwork:true,
  description:scene.demonstrationDirection,approvedReferences,
  continuity:{fictionalFriendAppearance:'Use established illustrated friend; name changes dialogue only.',
   helper:'Same mature familiar helper; connected anatomy; permission before assistance.',
   handedness:plan.handedness,demonstrationHand:plan.demonstrationHand,
   tools:plan.requiredTools,personalContext:clone(plan.answers.skillContext),space:'Same ocean-overlooking spaceship work area adapted to this task, fixed camera side.',
   style:'Match approved polished rounded character rendering. Static illustrations only; no flat redesigns.',
   contact:'Connected hands/wrists, stable tool identity; exact before/action/after geometry from confirmed plan.'},
  framing:{orientation:'portrait',targetWidth:720,targetHeight:1280,captionSafeArea:'bottom 18%',controlSafeArea:'top 20%',instructionalContactVisible:true},
  prompt:`Create one illustrated teaching panel. ${scene.demonstrationDirection} Match the attached canonical references, identities, proportions and materials. Demonstration hand: ${plan.demonstrationHand||'unspecified: do not invent'}. Learner handedness: ${plan.handedness}. Confirmed personal context: ${(plan.personalConfirmations||[]).map(q=>q.key+': '+q.value).join('; ')||'No additional goal context supplied'}. Show only the confirmed routine. Keep relevant anatomy, tool and contact visible outside caption/control safe areas. No embedded text. Stills explain stages; do not claim motion.`,
  blocker:'No approved-style, reference-conditioned offline illustration backend is qualified; external paid generation is unauthorized.'};
}
function composeGeneralEpisode(profile,goal,input={},revision={},observations=[]){
 const plan=buildTeachingPlan(profile,goal,input);const friend=resolveFriendName(profile);
 const brief=plan.profileFacts.communication?.value==='short_phrases';
 const relevant=observations.filter(o=>o.learnerId===profile.id&&o.skillId===goal.intent);
 const lastConcern=relevant.filter(o=>o.observationSchemaVersion===2&&typeof o.discomfort==='boolean').at(-1);
 const watch=plan.participationMode==='watch_only'||revision.watchOnly===true||lastConcern?.discomfort===true;
 const suppliedQuiet=Number(usableFact(profile,'quietTimeMs')?.value);
 const quiet=(suppliedQuiet>=3000&&suppliedQuiet<=60000?suppliedQuiet:watch?10000:8000)+(revision.moreQuiet?4000:0);
 const scenes=[];const jobs=[];
 const add=(id,title,dialogue,direction,reuseAssetId=null,optional=null)=>{
  const scene={sceneId:id,order:scenes.length+1,title,beatId:id.toUpperCase(),dialogue,yimmaAction:direction,demonstrationDirection:direction,
   optionalParticipation:optional,media:'production_scene',mediaAssetId:reuseAssetId,mediaStatus:reuseAssetId?'approved_relevant_reuse':'missing_required_illustration',
   requiredMediaComplete:!!reuseAssetId,processingPauseMs:quiet,durationMs:Math.ceil(dialogue.split(/\s+/).length/2*1000)+quiet+700,
   narration:{narratorIdentity:'yimma',text:dialogue,language:plan.profileFacts.language?.value||'en-US',source:'general_caregiver_confirmed_grammar_v1',delivery:{rate:brief?.86:.96,pitch:1}},camera:{intent:'hold'},transition:{durationMs:200}};
  scenes.push(scene);if(!reuseAssetId)jobs.push(makeJob(scene,plan));return scene;
 };
 // Reusable entertainment grammar; instructional content comes only from the plan.
 add('welcome','A little passenger',`Hello. Yimma has a seed for the pretend moon garden. ${friend.name} is here, too. We can watch together.`,
  'Yimma beside the ocean spaceship with seed pot, matching approved departure still. Friend presence is spoken, not a claim that this still shows the friend.','moon_garden.departure.v1');
 add('seed_safe','A snug seat','Our little passenger has a snug place to ride. The seed can wait while our friend gets ready.',
  'Seed secured in its established blue box inside spaceship. Static placement, no tipping/catching motion claim.','moon_garden.secure_seed.v1');
 if(!plan.questions.length){
  add('concern','Why this matters',`${friend.name} has a concern. ${plan.concern} ${plan.purpose} ${plan.practicalBenefits.join(' ')}`,
   `Respectful concern with no shame: ${plan.concern}. Visibly connect concern to benefit: ${plan.practicalBenefits.join('; ')}. No improved result yet.`);
  add('tools','Tools and getting ready',`Here is what our friend needs: ${plan.requiredTools.join(', ')}. Before starting: ${plan.prerequisites.join(' ')}.`,
   `Show exactly these tools: ${plan.requiredTools.join(', ')}. Distinguish relevant functional parts. Show prerequisites: ${plan.prerequisites.join('; ')}. ${plan.personalConfirmations.map(q=>q.key+': '+q.value).join('; ')}`);
  add('permission','Help with permission',`Help is here. ${plan.assistance} We can stop or take a break.`,
   `Show permitted helper assistance only: ${plan.assistance}. Permission before contact. Profile support: ${plan.profileFacts.support?.value}; sensory needs: ${plan.profileFacts.sensory?.value}.`);
  plan.visibleDemonstrations.forEach((step,i)=>{
   add(`step_${i+1}_before`,`Step ${i+1}: starting position`,`Let’s look before our friend starts.`,step.before);
   add(`step_${i+1}_action`,`Step ${i+1}: action`,brief?`${step.action} ${step.why}`:`Our friend shows us. ${step.action} Here is why: ${step.why}`,step.action+' Functional explanation: '+step.why);
   add(`step_${i+1}_after`,`Step ${i+1}: ending position`,'Now our friend stops here. There is time to look.',step.after);
  });
  plan.commonDifficulties.forEach((difficulty,i)=>{
   add(`difficulty_${i+1}`,'Difficulty and stopping',`${difficulty.condition} ${difficulty.stop}`,`Show difficulty without force: ${difficulty.condition}. Immediate stop position: ${difficulty.stop}.`);
   add(`help_${i+1}`,'Help or a break',`${difficulty.help} ${difficulty.break}`,
    `Show asking for help and permitted assistance: ${difficulty.help}. Show a break: ${difficulty.break}. Profile communication: ${plan.profileFacts.communication?.value}; break signal: ${plan.profileFacts.breakSignal?.value||'unknown; do not invent learner signal'}.`);
  });
  add('result','The useful result',`${plan.result} That connects to our earlier reason: ${plan.practicalBenefits.join(' ')}`,
   `Match concern panel and same tools/objects. Visible result: ${plan.result}. Do not portray the learner performing; this is the fictional friend.`);
  add('invitation','Watching is enough',watch?'You can keep watching. There is no need to try. Our adventure continues.':'If you and your caregiver want, you may try the confirmed routine with the agreed help. Or keep watching. Our adventure continues either way.',
   'Yimma with seed and secured blue box at rest, no physical viewer response depicted.','moon_garden.secure_seed.v1',watch?'Watching only; no response required.':'Optional only; watching is equally welcome.');
  add('arrival','A place in the garden','Our little passenger has arrived at the pretend moon garden. A quiet place for a seed.',
   'Yimma, seed and moon garden, exact approved arrival composition. Arrival is unconditional.','moon_garden.delivery.v1');
 }
 add('ending','A rest together','Yimma rests in the garden. The adventure ends whether we watched, tried, asked for help or took a break. We can rest or watch another story.',
  'Approved Yimma resting in moon garden. Do not imply the learner completed the routine.','moon_garden.rest.v1');
 const missing=jobs.map(j=>`${j.jobId}: required illustration missing`);
 const result={schemaVersion:1,productionKind:'general_illustrated_v1',compositionMode:'offline_grammar_from_confirmed_teaching_facts',
  learnerId:profile.id,goalId:goal.id,originalGoal:goal.original,skillId:goal.intent,profileRevision:profile.revision,profileSnapshot:clone(profile),
  title:`Yimma’s little passenger: ${goal.original}`,fictionalFriend:friend,teachingPlan:plan,illustrationJobs:jobs,
  mediaBindings:Object.fromEntries(scenes.filter(s=>s.mediaAssetId).map(s=>[s.sceneId,clone(require('./careEpisodeMedia').moonGarden.assets[s.mediaAssetId])])),
  participationMode:watch?'watch_only':'optional',status:'draft',unavailableReason:null,scenes,
  releaseBlockers:[...plan.questions.map(q=>q.question),...missing],unknowns:[...plan.unknowns,'Physical performance, retention and mastery are not established by playback.'],
  mediaLimitations:['Illustrated stills; stages are not continuous motion.',...missing],
  observationIds:relevant.map(o=>o.id),adaptations:[{change:`Use only confirmed selected-profile facts. ${watch?'Watching only.':'Optional participation.'} Handedness: ${plan.handedness}. Quiet: ${quiet}ms.${lastConcern?.discomfort===true?' Latest caregiver-reported discomfort restores watching; no mastery inferred.':''}`,profileFacts:Object.entries(plan.profileFacts).filter(([,f])=>f).map(([key,f])=>({key,...f})),observationIds:lastConcern?[lastConcern.id]:[]}],
  revisionRequest:clone(revision),estimatedDurationMs:scenes.reduce((n,s)=>n+s.durationMs,0)};
 return require('./brushPanelReuse').reuseApprovedBrushPanels(result);
}
function canApproveGeneral(episode){return episode.productionKind==='general_illustrated_v1'&&!episode.releaseBlockers.length&&episode.scenes.every(s=>s.requiredMediaComplete);}
function bindIllustration(episode,sceneId,asset,review){
 if(!episode.scenes.some(s=>s.sceneId===sceneId))throw Error('Unknown scene.');
 if(asset?.encoding!=='base64'||asset?.format!=='png'||!/^iVBORw0KGgo/.test(asset.data||''))throw Error('A locally retained PNG is required, not a prompt, URI or task ID.');
 if(!review?.confirmed||!text(review.reviewedBy)||!text(review.reviewedAt)||!text(review.coverage))throw Error('Review the exact illustration against this scene brief before binding.');
 const next=clone(episode);next.mediaBindings[sceneId]={...clone(asset),review:clone(review)};
 next.scenes.find(s=>s.sceneId===sceneId).requiredMediaComplete=true;
 next.illustrationJobs=next.illustrationJobs.map(j=>j.jobId===sceneId?{...j,status:'reviewed_local_media',requiresNewArtwork:false,blocker:null}:j);
 next.releaseBlockers=next.releaseBlockers.filter(b=>b!==`${sceneId}: required illustration missing`);
 next.mediaLimitations=next.mediaLimitations.filter(b=>b!==`${sceneId}: required illustration missing`);
 return next;
}
// Adapter capability checks are explicit. A local diagnostic that emits pixels but
// cannot preserve the approved characters is not a usable production backend.
async function runIllustrationJobs(episode,adapters=[]){
 const adapter=adapters.find(a=>a.offline===true&&a.costPerCall===0&&a.productionStyleQualified===true&&typeof a.generate==='function');
 const results=[];
 for(const job of episode.illustrationJobs.filter(j=>j.requiresNewArtwork)){
  if(!adapter){results.push({jobId:job.jobId,status:'blocked',code:'NO_QUALIFIED_OFFLINE_ILLUSTRATION_ADAPTER',reason:job.blocker});continue;}
  try{const media=await adapter.generate(clone(job));
   if(media?.encoding!=='base64'||media.format!=='png'||!/^iVBORw0KGgo/.test(media.data||''))throw Error('Adapter returned no local PNG bytes.');
   results.push({jobId:job.jobId,status:'produced_needs_visual_review',media});
  }catch(e){results.push({jobId:job.jobId,status:'failed_no_retry',reason:String(e.message||e)});}
 }
 return results;
}
module.exports={GENERAL_PROFILE_KEYS,QUESTIONS,normalizeAnswers,buildTeachingPlan,composeGeneralEpisode,canApproveGeneral,bindIllustration,runIllustrationJobs};
