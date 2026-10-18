"use strict";
const fs=require('fs'),path=require('path');
const {sha}=require('../../media-production/localMedia');
const {createBrushingActionPlan}=require('../../media-production/brushingActionPlan');
// Provider-private translation and request serialization. No network capability here.
function prepareBoundedBrushingRequest(root,plan){
 const supported=createBrushingActionPlan();
 for(const field of ['action','composition','actors','tools'])if(JSON.stringify(plan[field])!==JSON.stringify(supported[field]))throw Error('UNSUPPORTED_ACTION_PLAN');
 const a=plan.action;if(a.type!=='supported_hair_stroke'||a.durationSeconds!==5||a.phases[0].passes!==1||!a.support.stationary||!a.section.preserveOriginalLength||!a.section.preserveIdentity)throw Error('UNSUPPORTED_ACTION_PLAN');
 const input=fs.readFileSync(path.join(root,plan.composition.startAsset.path));
 if(sha(input)!==plan.composition.startAsset.sha256)throw Error('APPROVED_SOURCE_HASH_MISMATCH');
 const prompt='Locked close portrait shot. The child’s right hand moves the same brush in ONE slow, uninterrupted downward pass through the supported lower hair section toward its ORIGINAL free tips, then moves the brush just clear of those original tips and stops. The adult’s left supporting hand stays stationary above the ends; it does not lift or pull the hair toward the brush. Keep the original hair length and the SAME section throughout: no shortening, growth or reshaping to create clearance. Pins stay engaged in that section until its tips clear. The grip stays closed on the handle; the connected wrist and elbow move naturally. Preserve the same 3D characters, brush and room. Silent, fixed camera.';
 const body={model:'gen4_turbo',duration:a.durationSeconds,ratio:'720:1280',seed:27419,promptText:prompt,promptImage:`data:image/png;base64,${input.toString('base64')}`};
 const bytes=Buffer.from(JSON.stringify(body,null,2)+'\n');
 const out=path.join(root,'data/media-production/adapter-private/runway/bounded-test-2');fs.mkdirSync(out,{recursive:true});
 if(fs.existsSync(path.join(out,'submission-intent.json')))throw Error('PREPARATION_LOCKED_AFTER_SUBMISSION_INTENT');
 fs.writeFileSync(path.join(out,'request.json'),bytes);fs.writeFileSync(path.join(out,'motion-prompt.txt'),prompt+'\n');
 fs.writeFileSync(path.join(out,'adapter-metadata.json'),JSON.stringify({productionId:plan.id,provider:'runway',endpoint:'/v1/image_to_video',apiVersion:'2024-11-06',model:body.model,requestSha256:sha(bytes),maximumCredits:25,maximumPaidCalls:1,automaticPaidRetries:0,submissionEnabled:false,paidAuthorization:false,providerTaskId:null},null,2)+'\n');
 return {requestSha256:sha(bytes),paidCalls:0,submissionEnabled:false};
}
module.exports={prepareBoundedBrushingRequest};
