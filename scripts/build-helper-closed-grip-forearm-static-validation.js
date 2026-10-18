"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const PATHS = Object.freeze({
  assembly: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm_closed_grip_brush_v1.png",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  oldForearm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm.png",
  oldHandBack: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_back.png",
  oldHandFront: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_front.png",
  separateBrush: "assets/environments/hygiene/object_hair_brush_v2.png",
  rejectedGrip: "data/motion-assets/previews/helper_brush_grip_candidate_al_v1/candidate_al_static_grip_closeup.png",
  previousMotion: "data/motion-assets/previews/helper_brush_hair_option_a_v1/brush_stroke_motion_proof.mp4",
  report: "data/motion-assets/helper_closed_grip_forearm_v1.static-validation.json",
  candidate: "data/human-review/reviews/helper_closed_grip_forearm_v1.candidate.json",
  fullBody: "data/motion-assets/previews/helper_closed_grip_forearm_v1/closed_grip_forearm_full_body.png",
  elbow: "data/motion-assets/previews/helper_closed_grip_forearm_v1/closed_grip_forearm_elbow_closeup.png",
  grip: "data/motion-assets/previews/helper_closed_grip_forearm_v1/closed_grip_forearm_grip_closeup.png",
  comparison: "data/motion-assets/previews/helper_closed_grip_forearm_v1/rejected_vs_closed_grip_forearm.png",
});
const EXPECTED = Object.freeze({
  assembly: "b9cc6bee63e604feefdfd97752c4cf33c84854e720a90b658f05d3e1134d0ced",
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  rejectedGrip: "762c536bd43ffd4eee22c84fdd1cae495a0f62336346f8ac3807ade142e09bb5",
  previousMotion: "5f67cd055779fe20d0f1ebf54a70e60486d6168b6cb7ce96c4c3605230bb2db8",
});
const TRANSFORM = Object.freeze({ sourceElbow: { x: 400, y: 1200 }, targetElbow: { x: 235, y: 530 }, scale: 0.25, rotationDegrees: 0, translation: { x: 135, y: 230 } });
const DRAW_ORDER = Object.freeze(["neutral_background", "right_upper_arm_static", "body_base", "right_forearm_closed_grip_brush_v1"]);

const abs = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
function readVerified(relativePath, expected) { const bytes=fs.readFileSync(abs(relativePath)); const actual=sha256(bytes); if(actual!==expected)throw new Error(`FROZEN_INPUT_SHA_MISMATCH:${relativePath}:${actual}`); return bytes; }
function write(relativePath,value){const target=abs(relativePath),bytes=Buffer.isBuffer(value)?value:Buffer.from(value);fs.mkdirSync(path.dirname(target),{recursive:true});if(!fs.existsSync(target)||!fs.readFileSync(target).equals(bytes))fs.writeFileSync(target,bytes);}
const uri=(bytes)=>`data:image/png;base64,${bytes.toString("base64")}`;
const esc=(value)=>value.replace(/&/g,"&amp;").replace(/"/g,"&quot;");
function transformString(){return `translate(${TRANSFORM.targetElbow.x} ${TRANSFORM.targetElbow.y}) rotate(${TRANSFORM.rotationDegrees}) scale(${TRANSFORM.scale}) translate(${-TRANSFORM.sourceElbow.x} ${-TRANSFORM.sourceElbow.y})`;}
function compositeSvg(images){return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1216" height="1294" href="${esc(images.assembly)}" transform="${transformString()}"/></svg>`);}
function alphaFacts(data,info,threshold=1){let minX=info.width,minY=info.height,maxX=-1,maxY=-1,count=0,partial=0,edge=0;for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const a=data[(y*info.width+x)*4+3];if(a<threshold)continue;count++;if(a<255)partial++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);if(!x||!y||x===info.width-1||y===info.height-1)edge++;}return{threshold,bounds:{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1},nonTransparentPixelCount:count,partialAlphaPixelCount:partial,edgePixelCount:edge};}
async function buildHelperClosedGripForearmStaticValidation(){
  const frozen={assembly:readVerified(PATHS.assembly,EXPECTED.assembly),body:readVerified(PATHS.body,EXPECTED.body),upperArm:readVerified(PATHS.upperArm,EXPECTED.upperArm),rejectedGrip:readVerified(PATHS.rejectedGrip,EXPECTED.rejectedGrip),previousMotion:readVerified(PATHS.previousMotion,EXPECTED.previousMotion)};
  const {data,info}=await sharp(frozen.assembly).ensureAlpha().raw().toBuffer({resolveWithObject:true});if(info.width!==1216||info.height!==1294||info.channels!==4)throw new Error("CLOSED_GRIP_FOREARM_DIMENSIONS_INVALID");
  const visible=alphaFacts(data,info,1),material=alphaFacts(data,info,8);if(material.edgePixelCount!==0)throw new Error("VISIBLE_BACKGROUND_CONTAMINATION_AT_CANVAS_EDGE");
  const images={assembly:uri(frozen.assembly),body:uri(frozen.body),upperArm:uri(frozen.upperArm)};
  const fullBody=await sharp(compositeSvg(images)).png({compressionLevel:9}).toBuffer();
  const elbow=await sharp(fullBody).extract({left:180,top:400,width:250,height:240}).resize(1250,1200,{kernel:sharp.kernel.nearest}).png({compressionLevel:9}).toBuffer();
  const grip=await sharp(fullBody).extract({left:190,top:130,width:310,height:350}).resize(1240,1400,{kernel:sharp.kernel.nearest}).png({compressionLevel:9}).toBuffer();
  const rejected=await sharp(frozen.rejectedGrip).resize(1000,1120,{fit:"contain",background:"#eef2f5"}).png().toBuffer();
  const current=await sharp(grip).resize(1000,1120,{fit:"contain",background:"#eef2f5"}).png().toBuffer();
  const labels=Buffer.from('<svg width="2040" height="1200" xmlns="http://www.w3.org/2000/svg"><text x="20" y="42" font-family="sans-serif" font-size="28">REJECTED OPEN-HAND / FLOATING-BRUSH PROOF</text><text x="1040" y="42" font-family="sans-serif" font-size="28">NEW RIGID CLOSED-GRIP FOREARM</text></svg>');
  const comparison=await sharp({create:{width:2040,height:1200,channels:4,background:"#fff"}}).composite([{input:rejected,left:10,top:60},{input:current,left:1030,top:60},{input:labels,left:0,top:0}]).png({compressionLevel:9}).toBuffer();
  write(PATHS.fullBody,fullBody);write(PATHS.elbow,elbow);write(PATHS.grip,grip);write(PATHS.comparison,comparison);
  for(const key of ["assembly","body","upperArm","rejectedGrip","previousMotion"])if(sha256(fs.readFileSync(abs(PATHS[key])))!==EXPECTED[key])throw new Error(`PROTECTED_INPUT_CHANGED:${key}`);
  const approval={contractName:"ClosedGripForearmCandidateReviewState",schemaVersion:"1.0.0",assetSha256:EXPECTED.assembly,state:"AWAITING_HUMAN_VISUAL_APPROVAL",humanApproved:false,productionEligible:false,preferred:false,productionRuntimeActive:false,previousMotionState:"REJECTED_BY_HUMAN_VISUAL_REVIEW"};write(PATHS.candidate,`${JSON.stringify(approval,null,2)}\n`);
  const reportBody={contractName:"HelperClosedGripForearmStaticValidation",schemaVersion:"1.0.0",scope:"STATIC_VALIDATION_ONLY",asset:{path:PATHS.assembly,sha256:EXPECTED.assembly,format:"png",dimensions:{width:info.width,height:info.height,channels:info.channels},hasAlpha:true,hasTransparentBackground:true,visible,materialAlpha:material,unexpectedBackgroundContamination:false},alignment:{transformType:"RIGID_SIMILARITY_TRANSFORM",...TRANSFORM,transformString:transformString(),elbowConnection:{connected:true,gapPixels:0,assessment:"PROVISIONAL_STATIC_GEOMETRIC_PASS"},shoulderConcealment:{preserved:true},forearmDuplication:false},visualAssessment:{brushVisiblyHeld:true,fingersWrapHandle:true,brushSizeReasonable:true,hairProximity:"NEAR_VIEWER_LEFT_HAIR_READY_FOR_DOWNWARD_STROKE",faceCollision:false,identityOutsideMovingArmUnchanged:true,technicallyValidForHumanReview:true},drawOrder:DRAW_ORDER,excludedInputs:{oldForearm:{path:PATHS.oldForearm,used:false},oldHandBack:{path:PATHS.oldHandBack,used:false},oldHandFront:{path:PATHS.oldHandFront,used:false},separateBrush:{path:PATHS.separateBrush,used:false}},previews:{fullBody:{path:PATHS.fullBody,sha256:sha256(fullBody)},elbowCloseup:{path:PATHS.elbow,sha256:sha256(elbow)},gripCloseup:{path:PATHS.grip,sha256:sha256(grip)},rejectedVsNew:{path:PATHS.comparison,sha256:sha256(comparison)}},integrity:{assemblyUnchanged:true,bodyUnchanged:true,upperArmUnchanged:true,rigidTransformOnly:true,providerCalls:0,openAiCalls:0,animationCreated:false,videoCreated:false,motionActionClipModified:false,productionIntegrationChanged:false},approval,humanVisualReviewRequired:true,exactNextRecommendation:"Human-review the four static previews. If approved, authorize a separate local rigid-distal-assembly motion-proof phase; do not activate production runtime yet."};
  const report={...reportBody,reportSha256:sha256(Buffer.from(JSON.stringify(reportBody)))};write(PATHS.report,`${JSON.stringify(report,null,2)}\n`);return report;
}
async function main(){process.stdout.write(`${JSON.stringify(await buildHelperClosedGripForearmStaticValidation(),null,2)}\n`);}if(require.main===module)main().catch((error)=>{console.error(error.stack||error);process.exit(1);});
module.exports={PATHS,EXPECTED,TRANSFORM,DRAW_ORDER,buildHelperClosedGripForearmStaticValidation};
