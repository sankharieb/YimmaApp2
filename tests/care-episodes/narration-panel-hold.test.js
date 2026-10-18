const assert=require('assert');const {createSequencedNarrationController}=require('../../lib/care-episodes/sequencedNarration');
async function main(){
 let wake,ms;const events=[];const speech={autoPlay:async(_,n)=>{events.push(n.text);return true;},stop:async()=>{},dispose:async()=>{}};
 const seq=createSequencedNarrationController(speech,(cb,time)=>{wake=cb;ms=time;return 1;},()=>{},i=>events.push('panel'+i));
 const run=seq.autoPlay('scene',{segments:[{text:'toward the ends',quietAfterMs:8000},{text:'',quietAfterMs:14000},{text:'next line'}]});
 await new Promise(r=>setImmediate(r));assert.equal(ms,8000);assert.deepEqual(events,['panel0','toward the ends']);wake();
 await new Promise(r=>setImmediate(r));assert.equal(ms,14000);assert.deepEqual(events,['panel0','toward the ends','panel1']);
 await seq.stop();wake();assert.equal(await run,false);assert(!events.includes('next line'));
 console.log('Panel hold PASS: quiet follows actual speech completion; silent panel does not call TTS; cancellation prevents later frame/line.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
