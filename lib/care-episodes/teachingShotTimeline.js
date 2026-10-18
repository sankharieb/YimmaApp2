"use strict";
// Isolated caregiver shot preview. Media callbacks, not a timer, prove video completion.
// No observations, approvals, archive writes or learner performance claims.
function createTeachingShotTimeline({video,speech,onState=()=>{},quietMs=8000,cueAt=3,schedule=setTimeout,cancel=clearTimeout}) {
 let epoch=0,timer=null,disposed=false,state={phase:'paused',caption:'',error:null};
 const publish=(phase,caption='',error=null)=>{state={phase,caption,error};if(!disposed)onState({...state});};
 const line=text=>({text,narratorIdentity:'yimma',language:'en-US',source:'brushing_single_shot_review',delivery:{rate:0.96,pitch:1}});
 function stop(){epoch++;if(timer!==null)cancel(timer);timer=null;video.pause();void speech.stop('shot_pause');}
 function fail(error){stop();publish('error','',error);}
 async function play(){
  if(disposed)return;stop();const op=epoch;video.seek(0);
  const intro='Would you like some help with this small section? Help, please.';
  publish('permission','Yimma: Would you like some help with this small section?\nFriend: Help, please.');
  try{const ok=await speech.replay('shot:permission',line(intro));if(disposed||op!==epoch)return;if(!ok)return fail('NARRATION_UNAVAILABLE');publish('preparation');video.play();}
  catch{if(op===epoch&&!disposed)fail('NARRATION_UNAVAILABLE');}
 }
 async function timeUpdate(seconds){
  if(disposed||state.phase!=='preparation'||seconds<cueAt)return;
  video.pause();const op=epoch,caption='Bristles into the hair. Gently toward the ends.';publish('cue',caption);
  try{const ok=await speech.replay('shot:stroke',line(caption));if(disposed||op!==epoch)return;if(!ok)return fail('NARRATION_UNAVAILABLE');publish('stroke');video.play();}
  catch{if(op===epoch&&!disposed)fail('NARRATION_UNAVAILABLE');}
 }
 function ended(){
  if(disposed)return;
  if(state.phase==='preparation'||state.phase==='cue')return fail('VIDEO_ENDED_BEFORE_STROKE_CUE');
  if(state.phase!=='stroke')return;video.pause();publish('quiet');const op=epoch;
  timer=schedule(()=>{timer=null;if(!disposed&&op===epoch)publish('complete');},quietMs);
 }
 return {play,replay:play,resume:play,timeUpdate,ended,fail,
  pause(){stop();if(!disposed)publish('paused');},
  dispose(){stop();disposed=true;void speech.dispose();},getState:()=>({...state})};
}
module.exports={createTeachingShotTimeline};
