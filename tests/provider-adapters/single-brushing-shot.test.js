"use strict";
const assert=require('node:assert/strict');
const {createSingleBrushingShotClient,PROMPT,SETTINGS}=require('../../lib/provider-adapters/runway/singleBrushingShot');
async function run(){
 let calls=0,body;const input={sha256:'reviewed-hash',opaque:true,mime:'image/png',bytes:Buffer.from('mock frame')};
 const opts={apiKey:'mock-only',allowNetwork:true,allowBillableGeneration:true,reviewedInputSha256:input.sha256,fetchImpl:async(url,o)=>{calls++;body=JSON.parse(o.body);return {ok:true,json:async()=>({id:'test-task'})};}};
 for(const change of [{allowNetwork:false},{allowBillableGeneration:false},{reviewedInputSha256:'other'}])await assert.rejects(createSingleBrushingShotClient({...opts,...change}).submit(input));
 assert.equal(calls,0);const client=createSingleBrushingShotClient(opts);assert.equal(await client.submit(input),'test-task');assert.equal(calls,1);assert.equal(body.duration,10);assert.equal(body.model,'gen4_turbo');assert.equal(body.promptText,PROMPT);assert(!/frill|Sam|Alex/.test(PROMPT));assert(PROMPT.length<=1000);assert.deepEqual(SETTINGS,{model:'gen4_turbo',duration:10,ratio:'960:960',seed:27419});
 await assert.rejects(client.submit(input),/ONLY_ONE/);assert.equal(calls,1);
 const ambiguous=createSingleBrushingShotClient({...opts,fetchImpl:async()=>{throw Error('transport');}});await assert.rejects(ambiguous.submit(input),/NO_AUTOMATIC_RETRY/);await assert.rejects(ambiguous.submit(input),/ONLY_ONE/);
 console.log('Single 3D shot provider guards PASS with mock fetch: no network without authorization, exact frame hash, one 10s request, no name/frill prompt, no ambiguous retry; zero real provider calls.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
