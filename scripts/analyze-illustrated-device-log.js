"use strict";
const fs=require('fs'),path=require('path');
const {createIllustratedBrushReview}=require('../lib/care-episodes/illustratedBrushReview');
const root=path.resolve(__dirname,'..');
function parse(file){
 const events=[];let current=null;
 for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  const m=line.match(/^(\d\d-\d\d) (\d\d):(\d\d):(\d\d)\.(\d{3}).*ReactNativeJS: (.*)$/);if(!m)continue;
  const text=m[6];if(text.includes('[YIMMA narration]')||text.includes('[YIMMA cartoon playback]')){
   if(current)events.push(current);current={kind:text.includes('[YIMMA narration]')?'narration':'playback',time:`${m[2]}:${m[3]}:${m[4]}.${m[5]}`,ms:(+m[2]*3600 + +m[3]*60 + +m[4])*1000 + +m[5],body:text};
  }else if(current)current.body+='\n'+text;
 }
 if(current)events.push(current);
 for(const e of events){for(const key of ['event','sceneId','lessonId','activeSceneId','playbackState','selectedVoiceIdentifier','stopReason'])e[key]=e.body.match(new RegExp(key+": '([^']*)'"))?.[1]||null;for(const key of ['speechRate','speechPitch','postNarrationPauseMs','retryCount'])e[key]=Number(e.body.match(new RegExp(key+': ([0-9.]+)'))?.[1]||0);delete e.body;}
 return events;
}
const source=process.argv[2];if(!source)throw Error('Provide native log path.');const events=parse(path.resolve(source));
const summaries=['a','b'].map((letter,index)=>{
 const id=`illustrated-brush-review-${letter}-v3`,ep=createIllustratedBrushReview(index).episode;
 const speech=events.filter(e=>e.kind==='narration'&&e.sceneId?.startsWith(id+':'));
 const playback=events.filter(e=>e.kind==='playback'&&e.lessonId===id);
 const holds=[],inside=[];
 for(const s of ep.scenes){
  const pauseEvents=playback.filter(e=>e.activeSceneId===s.sceneId&&e.playbackState==='processing_pause').filter((e,n,list)=>n===0||e.ms-list[n-1].ms>100);
  for(const p of pauseEvents){
   const next=playback.find(e=>e.ms>p.ms&&((e.activeSceneId===s.sceneId&&['transitioning','completed'].includes(e.playbackState))||(e.activeSceneId!==s.sceneId&&e.playbackState==='entering_scene')||e.playbackState==='paused'));
   if(next&&next.playbackState!=='paused')holds.push({sceneId:s.sceneId,configuredMs:s.processingPauseMs,observedMs:next.ms-p.ms,measurement:next.playbackState==='entering_scene'?'through_next_scene_entry_includes_200ms_transition':'quiet_until_transition_or_completion'});
  }
  s.narration.segments.forEach((segment,n)=>{if(!segment.quietBeforeMs)return;const key=`${id}:${s.sceneId}:turn:${n}`;const start=speech.filter(e=>e.sceneId===key&&e.event==='speech_start').at(-1);const prev=speech.filter(e=>e.sceneId===`${id}:${s.sceneId}:turn:${n-1}`&&e.event==='speech_complete'&&(!start||e.ms<start.ms)).at(-1);if(start&&prev)inside.push({sceneId:s.sceneId,turn:n,configuredMs:segment.quietBeforeMs,observedMs:start.ms-prev.ms});});
 }
 return {profile:letter.toUpperCase(),completed:playback.some(e=>e.playbackState==='completed'),spokenScenes:[...new Set(speech.filter(e=>e.event==='speech_complete').map(e=>e.sceneId.match(/expanded_\d+/)?.[0]))],completedTurnKeys:[...new Set(speech.filter(e=>e.event==='speech_complete').map(e=>e.sceneId))],speechFailures:speech.filter(e=>/fail|error/.test(e.event||'')),voices:[...new Set(speech.filter(e=>e.event==='speech_start').map(e=>e.selectedVoiceIdentifier))],rates:[...new Set(speech.filter(e=>e.event==='speech_start').map(e=>e.speechRate))],postNarrationHolds:holds,internalQuietIntervals:inside};
});
const out=path.join(root,'.tmp/illustrated-brush-review/device-log-analysis.json');fs.writeFileSync(out,JSON.stringify({source,verificationScope:'Native speech completion callbacks and measured silence; not a subjective listening assessment.',profiles:summaries},null,2));console.log(JSON.stringify(summaries.map(s=>({profile:s.profile,completed:s.completed,spokenScenes:s.spokenScenes.length,turns:s.completedTurnKeys.length,failures:s.speechFailures.length,voices:s.voices,rates:s.rates,internalQuiet:s.internalQuietIntervals})),null,2));
