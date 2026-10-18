"use strict";
// Server/CLI only; separate from the old Yimma-frill probe.
const {createRunwayBrushHairClient,inspectInput,validateMp4,assertFfmpegAvailable}=require('./brushHairVideoProbe');
const SETTINGS=Object.freeze({model:'gen4_turbo',duration:10,ratio:'960:960',seed:27419});
const PROMPT='Locked camera, one continuous 3D shot. Keep the same pink axolotl, yellow-shirted short-haired child, teal-shirted adult, pastel blue/pink brush and ocean-view spaceship. Child gives a small agreement nod first. Adult then gently supports one small existing temple hair section above its ends. Child keeps the same right-hand handle grip and naturally connected shoulder, elbow and wrist. Child lifts the SAME brush into the LOWER part of that small section near its ends, bristles facing hair. Pause briefly ready to brush at about 3 seconds. Then ONE short slow gentle pass toward the free ends during seconds 4 to 7, visible bristle tips staying in the same section until they clear its ends. Adult support stays above the working area, no pulling. Brush stops clear; hold calmly to 10 seconds. Preserve short hair length, five fingers, tool identity and skin. Yimma watches. No cuts, zoom, camera motion, long crown stroke, floating limb, extra brush, hair makeover, text or audio.';
function createSingleBrushingShotClient(options={}) {
 const fetchImpl=options.fetchImpl||globalThis.fetch,key=options.apiKey||process.env.RUNWAYML_API_SECRET;
 const retrieval=createRunwayBrushHairClient({...options,allowBillableGeneration:false});let submitted=false;
 return {...retrieval,async submit(input){
  if(options.allowNetwork!==true)throw Error('RUNWAY_NETWORK_DISABLED');
  if(options.allowBillableGeneration!==true)throw Error('RUNWAY_PAID_GENERATION_NOT_AUTHORIZED');
  if(!key)throw Error('RUNWAYML_API_SECRET_REQUIRED');
  if(options.reviewedInputSha256!==input.sha256)throw Error('EXACT_INPUT_VISUAL_REVIEW_REQUIRED');
  if(!input.opaque)throw Error('OPAQUE_INPUT_REQUIRED');
  if(submitted)throw Error('ONLY_ONE_SUBMISSION_PER_CLIENT');submitted=true;
  let response;
  try{response=await fetchImpl('https://api.dev.runwayml.com/v1/image_to_video',{method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${key}`,'X-Runway-Version':'2024-11-06','Content-Type':'application/json'},body:JSON.stringify({...SETTINGS,promptText:PROMPT,promptImage:`data:${input.mime};base64,${input.bytes.toString('base64')}`})});}
  catch{throw Error('RUNWAY_TRANSPORT_ERROR_NO_AUTOMATIC_RETRY');}
  if(!response.ok)throw Error(`RUNWAY_HTTP_${response.status}_NO_AUTOMATIC_RETRY`);
  const task=await response.json().catch(()=>{throw Error('RUNWAY_INVALID_JSON_NO_RETRY');});
  if(!/^[a-zA-Z0-9_-]+$/.test(task.id||''))throw Error('RUNWAY_INVALID_TASK_ID_NO_RETRY');return task.id;
 }};
}
module.exports={SETTINGS,PROMPT,createSingleBrushingShotClient,inspectInput,validateMp4,assertFfmpegAvailable};
