"use strict";
const assert=require('assert');const {createSpeechReadinessGuard}=require('../../ai/speechReadinessGuard');
async function run(){
 let calls=0,stopCalls=0,timer,cancelled=0;
 const engine={getAvailableVoices:async()=>[],speak:()=>{calls++;return new Promise(()=>{});},stop:async()=>{stopCalls++;}};
 const guard=createSpeechReadinessGuard(engine,{schedule:fn=>{timer=fn;return 1;},cancel:()=>cancelled++});
 assert.equal(await guard.speak('Hello',{rate:0.86}),false);assert.equal(calls,0);
 const hung=guard.speak('Hello',{voice:'local',rate:0.86});await Promise.resolve();await guard.stop();assert.equal(await hung,false);
 const stalled=guard.speak('Hello',{voice:'local'});await Promise.resolve();timer();assert.equal(await stalled,false);await Promise.resolve();
 const healthy=createSpeechReadinessGuard({...engine,speak:async()=>true},{schedule:()=>1,cancel:()=>{}});assert.equal(await healthy.speak('Hello',{voice:'local',rate:0.96}),true);
 assert(stopCalls>=1&&cancelled>=2);console.log('Speech readiness guard PASS: absent voice cannot enter native speak; missing callbacks time out; stop releases queue; healthy voice remains unchanged.');
}run().catch(e=>{console.error(e);process.exitCode=1;});
