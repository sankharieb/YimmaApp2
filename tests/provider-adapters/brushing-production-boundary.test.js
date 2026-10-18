"use strict";
const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),os=require('os');
const {createBrushingActionPlan}=require('../../lib/media-production/brushingActionPlan');
const {resolveLocalMedia,sha}=require('../../lib/media-production/localMedia');
const {prepareBoundedBrushingRequest}=require('../../lib/provider-adapters/runway/boundedBrushingPreparation');
const root=path.resolve(__dirname,'../..'),plan=createBrushingActionPlan();
assert(!/runway|gen4_turbo|taskId|creditBalance|apiVersion|promptImage/i.test(JSON.stringify(plan)));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'yimma-boundary-'));
try{
 fs.mkdirSync(path.join(tmp,path.dirname(plan.composition.startAsset.path)),{recursive:true});fs.copyFileSync(path.join(root,plan.composition.startAsset.path),path.join(tmp,plan.composition.startAsset.path));
 global.fetch=()=>{throw Error('NETWORK_FORBIDDEN_IN_BOUNDARY_TEST');};
 const result=prepareBoundedBrushingRequest(tmp,plan);assert.equal(result.submissionEnabled,false);assert.equal(result.requestSha256,'15e408683df97fb40b52a481e8db7a55ef3f26330be0e074ed828d796404647d');
 const changed=structuredClone(plan);changed.action.support.stationary=false;assert.throws(()=>prepareBoundedBrushingRequest(tmp,changed),/UNSUPPORTED/);
 const wrong=structuredClone(plan);wrong.composition.startAsset.sha256='bad';assert.throws(()=>prepareBoundedBrushingRequest(tmp,wrong),/UNSUPPORTED|HASH/);
 const missingContact=structuredClone(plan);missingContact.action.phases[0].contact='none';assert.throws(()=>prepareBoundedBrushingRequest(tmp,missingContact),/UNSUPPORTED/);
 const record=JSON.parse(fs.readFileSync(path.join(root,'data/media-production/media/brushing-study-1.json')));
 assert(!/runway|gen4_turbo|taskId|creditBalance|apiVersion/i.test(JSON.stringify(record)));
 assert.throws(()=>resolveLocalMedia(root,record),/NOT_APPROVED/);
 assert.throws(()=>resolveLocalMedia(root,{...record,status:'approved'}),/NOT_APPROVED/);
 const local=resolveLocalMedia(root,record,{motionStudyReview:true});assert.equal(sha(fs.readFileSync(local.uri)),record.sha256);
 assert.throws(()=>resolveLocalMedia(root,{...record,file:'missing.mp4'},{motionStudyReview:true}),/MISSING/);
 assert.throws(()=>resolveLocalMedia(root,{...record,sha256:'bad'},{motionStudyReview:true}),/HASH/);
 assert.throws(()=>resolveLocalMedia(root,{...record,file:'../outside.mp4'},{motionStudyReview:true}),/OUTSIDE/);
 console.log('PASS: neutral action/media contracts, identical one-image request, unsupported intent/hash guards, offline rejected-study review, release gating, missing/tampered media errors; zero network or paid calls.');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
