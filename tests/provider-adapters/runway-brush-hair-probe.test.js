"use strict";
const { test }=require("node:test"), assert=require("node:assert/strict"), path=require("path");
const {createRunwayBrushHairClient,inspectInput,validateMp4,SETTINGS}=require("../../lib/provider-adapters/runway/brushHairVideoProbe");
const input={opaque:true,mime:"image/png",bytes:Buffer.from("fixture")};
const ok=body=>({ok:true,json:async()=>body});
const base={apiKey:"MOCK_ONLY_SECRET",allowNetwork:true,allowBillableGeneration:true,sleep:async()=>{}};
test("network and paid gates prevent all fetches",async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;return ok({id:"t"})};
  await assert.rejects(createRunwayBrushHairClient({fetchImpl}).submit(input),/NETWORK_DISABLED/);
  await assert.rejects(createRunwayBrushHairClient({...base,allowBillableGeneration:false,fetchImpl}).submit(input),/NOT_AUTHORIZED/);
  assert.equal(calls,0);
});
test("one POST uses fixed documented contract; second submission refused",async()=>{
  const calls=[];const c=createRunwayBrushHairClient({...base,fetchImpl:async(url,init)=>{calls.push({url,init});return ok({id:"task-1"})}});
  assert.equal(await c.submit(input),"task-1");
  await assert.rejects(c.submit(input),/ONLY_ONE/);
  assert.equal(calls.length,1);assert.equal(calls[0].url,"https://api.dev.runwayml.com/v1/image_to_video");
  const b=JSON.parse(calls[0].init.body);for(const [k,v] of Object.entries(SETTINGS))assert.equal(b[k],v);
  assert.match(b.promptImage,/^data:image\/png;base64,/);
  assert.equal(calls[0].init.headers["X-Runway-Version"],"2024-11-06");
});
test("ambiguous submit is never retried and exception cannot expose key",async()=>{
  let calls=0;const c=createRunwayBrushHairClient({...base,fetchImpl:async()=>{calls++;throw Error("MOCK_ONLY_SECRET")}});
  await assert.rejects(c.submit(input),e=>e.message==="RUNWAY_TRANSPORT_ERROR_NO_AUTOMATIC_RETRY");
  await assert.rejects(c.submit(input),/ONLY_ONE/);assert.equal(calls,1);
});
test("transparent source blocked before submission",async()=>{
  const c=createRunwayBrushHairClient({...base,fetchImpl:()=>assert.fail("no fetch")});
  await assert.rejects(c.submit({...input,opaque:false}),/TRANSPARENCY/);
});
test("poll pending/throttled/running then exactly one output",async()=>{
  const states=["PENDING","THROTTLED","RUNNING","SUCCEEDED"];let sleeps=0;
  const c=createRunwayBrushHairClient({...base,allowBillableGeneration:false,sleep:async ms=>{assert.equal(ms,10000);sleeps++},fetchImpl:async(url,init)=>{assert.equal(init.method,"GET");return ok({status:states.shift(),output:["https://cdn.example/clip.mp4"]})}});
  assert.equal(await c.wait("task-1"),"https://cdn.example/clip.mp4");assert.equal(sleeps,3);
});
test("failed/canceled/unknown/multiple outputs stop",async()=>{
  for(const status of ["FAILED","CANCELED","BOGUS","SUCCEEDED"]){
    const c=createRunwayBrushHairClient({...base,fetchImpl:async()=>ok({status,output:["a","b"]})});
    await assert.rejects(c.wait("t"));
  }
});
test("bounded polling times out without POST",async()=>{
  let calls=0;const c=createRunwayBrushHairClient({...base,fetchImpl:async(_,i)=>{assert.equal(i.method,"GET");calls++;return ok({status:"RUNNING"})}});
  await assert.rejects(c.wait("t"),/POLL_TIMEOUT/);assert.equal(calls,120);
});
test("HTTP errors do not echo provider error body",async()=>{
  const c=createRunwayBrushHairClient({...base,fetchImpl:async()=>({ok:false,status:401,json:async()=>({secret:"MOCK_ONLY_SECRET"})})});
  await assert.rejects(c.wait("t"),e=>e.message==="RUNWAY_HTTP_401_NO_AUTOMATIC_RETRY");
});
test("download carries no authorization; MP4 bytes required",async()=>{
  const bytes=Buffer.from([0,0,0,16,...Buffer.from("ftypisom0000")]);
  const c=createRunwayBrushHairClient({...base,fetchImpl:async(_,init)=>{assert.equal(init.headers,undefined);return new Response(bytes)}});
  assert.deepEqual(await c.download("https://cdn.example/clip.mp4"),bytes);
  await assert.rejects(c.download("http://cdn.example/file"),/INVALID_OUTPUT/);
  const bad=createRunwayBrushHairClient({...base,fetchImpl:async()=>new Response("not video")});
  await assert.rejects(bad.download("https://cdn.example/f"),/NOT_MP4/);
});
test("local input inspection leaves original untouched and identifies alpha",async()=>{
  const p=path.resolve(__dirname,"../../data/motion-assets/previews/yimma_brush_contact_candidate_v2.png");
  const r=await inspectInput(p);assert.equal(r.sha256,"5d7e207255571977f75d395d1abf7f4db4223234f41b69884d4a5d793c0a4580");
  assert.equal(r.opaque,false);assert.equal(r.width,1254);
});
test("MP4 contract rejects wrong duration, no frames, audio and decode error",()=>{
  const existing=path.resolve(__dirname,"../../data/motion-assets/previews/helper_closed_grip_forearm_motion_v1/closed_grip_downward_brush_stroke_motion_proof.mp4");
  const log="Duration: 00:00:05.00\n Stream #0:0: Video: h264 (High), yuv420p, 960x960\nframe=120";
  const result=validateMp4(existing,undefined,()=>({status:0,stderr:log}));assert.equal(result.visualApproval,false);
  for(const stderr of [log.replace("05.00","01.00"),log.replace("frame=120","frame=1"),log+"\n Stream #0:1: Audio: aac"]){assert.throws(()=>validateMp4(existing,undefined,()=>({status:0,stderr})),/CONTRACT/)}
  assert.throws(()=>validateMp4(existing,undefined,()=>({status:1,stderr:""})),/DECODE/);
});
