"use strict";
const {composeEpisode,SHARED_GOAL}=require('./careEpisodeLoop');
const {canonical,expandedProfiles,composeExpanded}=require('./expandedBrushHair');
const packet=require('../../data/care-episodes/illustrated-brush-review-v3/illustrations.json');
function createIllustratedBrushReview(index=1){
 const profile=expandedProfiles()[index];if(!profile)throw Error('Select synthetic review A or B.');
 const goal={id:'illustrated-review-goal-'+index,learnerId:profile.id,original:SHARED_GOAL,intent:'brush_hair'};
 const revision={authoredContentId:canonical.contentId};
 const episode=composeExpanded(composeEpisode(profile,goal,[],revision),profile,revision);
 episode.id='illustrated-brush-review-'+(index?'b':'a')+'-v3';episode.version=3;
 episode.reviewPresentation='illustrated_stills_only';episode.status='draft';
 const watch=episode.participationMode==='watch_only';
 const replace=(sceneIndex,turnIndex,text)=>{
  const scene=episode.scenes[sceneIndex];scene.dialogueTurns[turnIndex].text=text;
  scene.narration.segments[turnIndex].text=text;
 };
 replace(2,0,watch?'A knot is hair caught together. Gentle brushing can help it untangle and feel more comfortable.':'A knot is hair caught together. Brushing small sections gently can help them untangle, so our hair feels more comfortable and is arranged how we like.');
 replace(7,0,watch?'When the lower part is untangled, we can start a little higher.':'Once the lower part is untangled, we can start a little higher. We still move gently toward the ends.');
 replace(9,4,watch?'Hold the handle. Move gently. Stop if it catches. Ask for help or a break.':'We can hold the handle, move gently toward the ends, and stop if the brush catches. We can ask for help or take a break.');
 // A deliberate quiet break before the help request; no viewer response required.
 episode.scenes[6].narration.segments[3].quietBeforeMs=watch?14000:8000;
 episode.scenes.forEach((s,i)=>{
  s.dialogue=s.dialogueTurns.map(t=>t.text).join(' ');s.narration.text=s.narration.segments.map(t=>t.text).join(' ');
  s.dialogueScope='illustrated_revision_v3_requires_Michel_review';s.mediaCoverage=packet.gaps[i];s.requiredMediaComplete=false;
  s.durationMs=Math.ceil(s.dialogue.split(/\s+/).length/2.5*1000)+s.processingPauseMs+s.narration.segments.reduce((n,t)=>n+(t.quietBeforeMs||0),0)+700;
 });
 episode.estimatedDurationMs=episode.scenes.reduce((n,s)=>n+s.durationMs,0);
 episode.mediaLimitations=packet.gaps;episode.releaseBlockers=['Illustrated review is incomplete and unapproved. No real learner release.',...packet.gaps.filter((_,i)=>i!==3)];
 const illustrationFrames=Object.fromEntries(episode.scenes.map((s,i)=>[s.sceneId,s.dialogueTurns.map((_,n)=>({uri:packet.assets[watch&&i===3&&n===3?'handle':packet.frames[i][Math.min(n,packet.frames[i].length-1)]]}))]));
 return {episode,illustrationFrames,gaps:packet.gaps};
}
module.exports={createIllustratedBrushReview};
