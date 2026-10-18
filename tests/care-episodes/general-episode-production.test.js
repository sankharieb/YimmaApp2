"use strict";
const assert=require('assert');
const {createCareEpisodeStore,toPlaybackScenes}=require('../../lib/care-episodes/careEpisodeLoop');
const {expandedProfiles}=require('../../lib/care-episodes/expandedBrushHair');
const {buildTeachingPlan,composeGeneralEpisode,runIllustrationJobs}=require('../../lib/care-episodes/generalEpisodeProduction');
const {createCareArchive}=require('../../lib/care-episodes/careEpisodeArchive');
const memory=()=>{const data=new Map();return {data,getItem:async k=>data.get(k)||null,setItem:async(k,v)=>data.set(k,v)};};
const answer={purpose:'Keep a library book ready to share.',benefits:['Putting it in its place makes it easy to find.'],tools:['one book','low shelf'],prerequisites:['Shelf clear and within reach.'],concern:'The book has no place to rest.',result:'The same book rests on its shelf, ready to find.',assistance:'Helper asks before helping and follows agreement.',usesHands:true,demonstrationHand:'left',routineConfirmed:true,skillContext:{bookDescription:'blue closed ordinary book',storagePlace:'clear stable low shelf within comfortable reach',holdPlan:'comfortable steady left hold confirmed for synthetic test',helpPermission:'ask verbally and wait for yes'},
 steps:[{before:'Book on table, connected left hand approaching.',action:'Lift the book with a steady hold and place it on the low shelf.',why:'A clear place helps us find it again.',after:'Book stable on shelf, hand released and at rest.'}],
 difficulties:[{condition:'The shelf is full.',stop:'Stop before pushing the book into the crowded shelf.',help:'Ask the helper to make a clear space.',break:'Set the book safely on the table and rest.'}]};
async function run(){
 const storage=memory(),store=createCareEpisodeStore(storage,'synthetic',undefined,'test.illustrated.synthetic');
 const profiles=expandedProfiles();profiles[1].facts.handedness={value:'left',status:'caregiver_confirmed',source:'synthetic_caregiver_fixture',date:'2026-10-04'};
 await store.saveProfile(profiles[1]);
 let draft=await store.assignProduction(profiles[1].id,'Help put away a library book');
 assert(draft.teachingPlan.questions.some(q=>q.key==='skillContext.holdPlan'));assert(draft.teachingPlan.answers.steps.length);await assert.rejects(store.approve(draft.id),/must be resolved/);
 draft=await store.confirmTeachingPlan(draft.goalId,answer);
 assert.equal(draft.teachingPlan.handedness,'left');assert.equal(draft.teachingPlan.questions.length,0);
 assert(draft.scenes.some(s=>s.dialogue.includes('library')));assert(!draft.scenes.some(s=>/brush|bristles|hair/i.test(s.dialogue)));
 const before=JSON.stringify(draft);const blocked=await runIllustrationJobs(draft);assert(blocked.length>0&&blocked.every(r=>r.status==='blocked'));assert.equal(JSON.stringify(draft),before);
 let remoteCalls=0;await runIllustrationJobs(draft,[{offline:false,costPerCall:0,productionStyleQualified:true,generate:()=>remoteCalls++}]);assert.equal(remoteCalls,0);
 const archive=createCareArchive(memory(),'synthetic');await assert.rejects(archive.release({episode:draft,approval:{versionId:draft.id,snapshot:draft},scenes:toPlaybackScenes(draft),learnerId:draft.learnerId,confirmed:true}),/Unresolved/);
 // TEST ONLY: approved existing PNG bytes exercise binding/version gates. They
 // are deliberately unsuitable for these teaching scenes and never exported.
 const testPng=require('../../data/care-episodes/moon-garden-media.json').assets['moon_garden.rest.v1'];
 const firstId=draft.id;
 for(const job of draft.illustrationJobs){draft=await store.bindProductionIllustration(draft.id,job.jobId,testPng,{confirmed:true,reviewedBy:'automated_gate_test_only',reviewedAt:'2026-10-04',coverage:'TEST ONLY — unsuitable semantic art; no production approval'});}
 assert.notEqual(draft.id,firstId);await assert.rejects(store.approve(firstId),/resolved|latest/);
 await store.approve(draft.id);const current=await store.read(),approval=current.approvals.find(a=>a.versionId===draft.id);
 const scenes=toPlaybackScenes(draft);const tampered=JSON.parse(JSON.stringify(scenes));tampered[0].data=testPng.data;
 await assert.rejects(archive.release({episode:draft,approval,scenes:tampered,learnerId:draft.learnerId,confirmed:true}),/does not match/);
 await archive.release({episode:draft,approval,scenes,learnerId:draft.learnerId,confirmed:true});
 const newer=await store.revise(draft.goalId);await assert.rejects(store.approvedVersion(newer.id),/needs caregiver approval/);
 const archived=await archive.get(draft.learnerId,draft.id);assert.equal(archived.episode.id,draft.id);assert.equal(archived.scenes[0].data,draft.mediaBindings.welcome.data);
 const exp=await store.startArchivedExperience(archived);await store.completeExperience(exp.id);
 assert.equal((await store.read()).observations.length,0);assert.equal((await store.read()).experiences[0].masteryEligible,false);
 await store.observe(exp.id,{context:'Synthetic library routine test',note:'Caregiver reported discomfort.',discomfort:true});
 const observed=await store.revise(draft.goalId);assert.equal(observed.participationMode,'watch_only');assert.equal(observed.observationIds.length,1);
 assert.equal((await archive.list('different-learner')).length,0);
 const real={...profiles[1],id:'real-test-only',synthetic:false};const realEpisode=composeGeneralEpisode(real,{id:'g',intent:'x',original:'Store a book'},answer);
 assert.equal(realEpisode.fictionalFriend.name,'our friend');
 const noName={...profiles[1],facts:{...profiles[1].facts,preferredName:{value:null,status:'unknown'}}};assert.equal(composeGeneralEpisode(noName,{id:'g',intent:'x',original:'Store a book'},answer).fictionalFriend.name,'our friend');
 const tentative={...profiles[1],facts:{...profiles[1].facts,handedness:{value:'right',status:'tentative_import'},support:{value:'independent',status:'tentative_import'}}};const plan=buildTeachingPlan(tentative,{original:'Store a book'},answer);assert.equal(plan.handedness,'unknown');assert(plan.questions.some(q=>q.key==='profile.support'));
 console.log('General episode production PASS: free-text book goal with reviewed knowledge; personal confirmations; name/hand isolation; missing routine/media gates; zero external calls; exact media approval; offline archived replay; explicit observations; no inferred mastery.');
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={answer};
