"use strict";
const assert=require('node:assert/strict');
const {createTeachingShotTimeline}=require('../../lib/care-episodes/teachingShotTimeline');
async function run(){
 const actions=[],states=[];let resolveSpeech,tick,cancelled=0;
 const driver=createTeachingShotTimeline({video:{pause:()=>actions.push('pause'),seek:t=>actions.push(`seek:${t}`),play:()=>actions.push('play')},speech:{replay:(key,n)=>{actions.push(key);assert(!/your hair|you did|good job/i.test(n.text));return new Promise(r=>{resolveSpeech=r;});},stop:()=>{},dispose:()=>{}},onState:s=>states.push(s.phase),schedule:cb=>{tick=cb;return 1;},cancel:()=>cancelled++});
 const intro=driver.play();assert(!actions.includes('play'));resolveSpeech(true);await intro;assert.equal(driver.getState().phase,'preparation');
 await driver.timeUpdate(2.9);assert.equal(driver.getState().phase,'preparation');
 const cue=driver.timeUpdate(3.05);assert.equal(driver.getState().phase,'cue');const plays=actions.filter(x=>x==='play').length;
 await driver.timeUpdate(3.1);resolveSpeech(true);await cue;assert.equal(actions.filter(x=>x==='play').length,plays+1);
 driver.ended();assert.equal(driver.getState().phase,'quiet');driver.pause();tick();assert.equal(driver.getState().phase,'paused');assert.equal(cancelled,1);
 const stopped=driver.replay();driver.pause();resolveSpeech(true);await stopped;assert.equal(driver.getState().phase,'paused');
 const again=driver.resume();resolveSpeech(true);await again;const againCue=driver.timeUpdate(3);resolveSpeech(true);await againCue;driver.ended();tick();assert.equal(driver.getState().phase,'complete');
 const premature=driver.replay();resolveSpeech(true);await premature;driver.ended();assert.equal(driver.getState().error,'VIDEO_ENDED_BEFORE_STROKE_CUE');
 const bad=driver.replay();resolveSpeech(false);await bad;assert.equal(driver.getState().error,'NARRATION_UNAVAILABLE');driver.dispose();
 assert(states.includes('stroke'));console.log('Shot timeline PASS: permission before motion, cue at media checkpoint, quiet only after actual end callback, pause/replay cancellation, narration failure; mocked media callbacks only, no produced-video claim.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
