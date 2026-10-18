"use strict";
const {createIllustratedBrushReview}=require('./illustratedBrushReview');
const library=require('../../data/care-episodes/brush-panel-library-v1/catalog.json');
function createApprovedBrushPanelsReview(index=1){
 const previous=createIllustratedBrushReview(index);const episode=JSON.parse(JSON.stringify(previous.episode));
 const illustrationFrames={...previous.illustrationFrames};const watch=index===0;
 episode.id='illustrated-brush-panels-'+(watch?'a':'b')+'-v4';episode.version=4;
 episode.reviewPresentation='approved_panel_integration_unapproved_content_v4';
 episode.profileSnapshot.facts.handedness={value:null,status:'unknown',source:'not_inferred_from_demonstration',date:episode.profileSnapshot.updatedAt};
 episode.demonstrationHand='right';episode.learnerHandedness='unknown';
 episode.participationMode=watch?'watch_only':'optional_observation';
 const set=(i,turns)=>{
  const scene=episode.scenes[i];const delivery=scene.narration.delivery;
  scene.dialogueTurns=turns.map(([speaker,text])=>({speaker,text}));
  scene.dialogue=scene.dialogueTurns.map(t=>t.text).filter(Boolean).join(' ');
  scene.narration={...scene.narration,text:scene.dialogue,delivery,segments:turns.map(([,text,,hold])=>({text,quietAfterMs:hold||0}))};
  scene.dialogueScope='v4_dialogue_requires_Michel_approval';
  illustrationFrames[scene.sceneId]=turns.map(([,,id])=>id?{uri:'data:image/png;base64,'+library.assets[id].data}:previous.illustrationFrames[scene.sceneId][0]);
  scene.panelIds=turns.map(([,,id])=>id||'existing_story_art');
  scene.durationMs=Math.ceil(scene.dialogue.split(/\s+/).length/2*1000)+scene.processingPauseMs+turns.reduce((n,t)=>n+(t[3]||0),0)+700;
 };
 set(1,[['yimma',watch?'Our seed is ready. Let’s get comfortable.':'Our seed is ready. Let’s get comfortable, too.','K1'],['friend','My hair has a knot.','K1'],['yimma','We can take our time. The ship can wait.','K1']]);
 set(2,[['yimma',watch?'A knot is hair caught together. Gentle brushing can help it untangle and feel more comfortable.':'A knot is hair caught together. Brushing small sections gently can help them untangle, so our hair feels more comfortable and is arranged how we like.','K2'],['yimma','Gently. We don’t need to pull.','K2']]);
 // Existing exact tool cuts remain in the old packet; new T2–T4 show transfer.
 set(4,[['yimma','Would you like to hold it?','T2-right'],['friend','Yes.','T3'],['yimma','Fingers around the handle. Thumb around it, too.','T3'],['yimma','Now our friend holds the brush.','T4',watch?14000:8000]]);
 set(5,[['yimma','Would you like help with this little section?','P1'],['friend','Help, please.','P1'],['yimma','Start near the ends of this small section.','P2'],['yimma','Bristles into the hair. Gently toward the ends.','P3',watch?14000:8000]]);
 set(6,[['friend','It’s stuck.','S1'],['yimma','Pause. No pulling.','S2'],['yimma','We can clear the brush. We can ask for help or take a break.','S3'],['friend','Help, please.','S4'],['helper','Would you like me to help with this section?','S6'],['friend','Yes, please.','S6'],['yimma','We can rest first. The spaceship can wait.','S5',watch?14000:8000]]);
 // Missing assistance is not jumped over into an unexplained successful result.
 set(7,[['yimma','We can leave the knot for now. There is time to rest.','S5'],['yimma','Help and another gentle turn can wait until our friend is ready.','S5']]);
 set(8,[['yimma',watch?'You can keep watching. There is no need to try.':'If you want, you can look at your brush’s handle with your caregiver. Or keep watching.','S5'],['yimma','Our adventure continues either way.','S5']]);
 set(9,[['yimma','How does a break feel?','S5'],['friend','Good.','S5'],['yimma','Our friend held the handle, moved gently, stopped and asked for help. We can take our time.','S5']]);
 episode.scenes[5].title='Starting and gentle-pass positions';episode.scenes[6].title='Stop, ask and take a break';episode.scenes[7].title='A break is part of getting ready';episode.scenes[9].title='Rest and recap';
 episode.scenes[8].optionalParticipation=watch?null:'Optional handle observation with caregiver; no response required.';
 const gaps=[...previous.gaps];
 gaps[1]='K1 now depicts the friend’s concern. No learner-performance claim.';gaps[2]='K2 explains caught strands. Approved still, not a completed action.';
 gaps[4]='T2-right → T3 → T4 handoff/grip. T5 crop withheld because its pose differs. Left T2 is not mixed into right action panels.';
 gaps[5]='P1 → P2 reuse candidate → P3. Matching original-length clearance remains unresolved; P4 is withheld from the story because it shortens the section.';
 gaps[6]='S1 → S2 → S3 → S4 → S6 → S5: resistance, stop, clearance, request, permission and rest. S6 does not demonstrate an assisted stroke.';
 gaps[7]='Rest instead of an instant result. Assisted contact/pass/clearance still missing. R1 result artwork is retained in caregiver review, not spliced after permission.';
 gaps[8]='Watch-only A; optional handle observation B. Neither invitation blocks the adventure.';
 gaps[9]='Break and factual fictional-friend recap. R2 is retained for review; no unshown untangling or learner success asserted.';
 episode.scenes.forEach((s,i)=>{s.mediaCoverage=gaps[i];s.requiredMediaComplete=false;});
 episode.releaseBlockers=['New v4 dialogue/content needs exact-version caregiver approval.','No child release approval.',...library.knownGaps];
 episode.mediaLimitations=gaps;episode.estimatedDurationMs=episode.scenes.reduce((n,s)=>n+s.durationMs,0);
 const gallery=Object.values(library.assets).map(a=>({id:a.id,uri:'data:image/png;base64,'+a.data,status:a.reviewStatus,scope:a.scope}));
 return {episode,illustrationFrames,gaps,gallery};
}
module.exports={createApprovedBrushPanelsReview};
