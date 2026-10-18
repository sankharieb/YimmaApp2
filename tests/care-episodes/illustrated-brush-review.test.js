const assert=require('node:assert/strict'),sharp=require('sharp');
const {createIllustratedBrushReview}=require('../../lib/care-episodes/illustratedBrushReview');
const {createSequencedNarrationController}=require('../../lib/care-episodes/sequencedNarration');
async function main(){
 for(const i of [0,1]){
  const {episode,illustrationFrames}=createIllustratedBrushReview(i);
  assert.equal(episode.status,'draft');assert.equal(episode.scenes.length,12);assert.equal(episode.profileSnapshot.synthetic,true);
  assert(episode.scenes[2].dialogue.includes('knot')&&episode.scenes[2].dialogue.includes('comfortable'));
  assert.equal(episode.scenes[8].optionalParticipation!==null,i===1);
  if(!i)assert(!episode.scenes[8].dialogue.includes('hold your brush'));
  for(const s of episode.scenes){
   assert.equal(s.requiredMediaComplete,false);assert(illustrationFrames[s.sceneId].length===s.dialogueTurns.length);
   for(const f of illustrationFrames[s.sceneId]){const bytes=Buffer.from(f.uri.split(',')[1],'base64');await sharp(bytes).raw().toBuffer();}
  }
 }
 let wake,cancelled=false;const events=[];
 const sequence=createSequencedNarrationController({autoPlay:async(_,n)=>{events.push(n.text);return true;},stop:async()=>{},dispose:async()=>{}},cb=>{wake=cb;return 1;},()=>{cancelled=true;},i=>events.push('frame'+i));
 const run=sequence.autoPlay('scene',{segments:[{text:'permission'},{text:'contact',quietBeforeMs:8000}]});
 await new Promise(r=>setImmediate(r));assert.deepEqual(events,['frame0','permission']);
 await sequence.stop();assert(cancelled);wake();assert.equal(await run,false);assert.deepEqual(events,['frame0','permission']);
 console.log('Illustrated review PASS: twelve decoded scene bindings for A/B, truthful incomplete status, name/mode isolation, concern-linked explanation, cancelled quiet cannot advance artwork.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
