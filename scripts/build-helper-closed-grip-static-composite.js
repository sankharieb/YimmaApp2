"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const PATHS = Object.freeze({
  source: "assets/learners/generic_stylized_child_v1/poses/learner_pose_brush_hair_downward_v1.png",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  forearm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm.png",
  brush: "assets/environments/hygiene/object_hair_brush_v2.png",
  handBack: "assets/learners/generic_stylized_child_v1/interaction-layers/closed_grip_brush_hair_downward_v1/closed_grip_hand_back.png",
  handFront: "assets/learners/generic_stylized_child_v1/interaction-layers/closed_grip_brush_hair_downward_v1/closed_grip_hand_front.png",
  report: "data/motion-assets/helper_closed_grip_brush_v1.static-composite.json",
  candidate: "data/human-review/reviews/helper_closed_grip_brush_v1.candidate.json",
  fullBody: "data/motion-assets/previews/helper_closed_grip_brush_v1/closed_grip_static_full_body.png",
  closeup: "data/motion-assets/previews/helper_closed_grip_brush_v1/closed_grip_static_closeup.png",
  comparison: "data/motion-assets/previews/helper_closed_grip_brush_v1/source_vs_reconstructed_grip.png",
  occlusion: "data/motion-assets/previews/helper_closed_grip_brush_v1/closed_grip_occlusion_map.png",
  previousMotion: "data/motion-assets/previews/helper_brush_hair_option_a_v1/brush_stroke_motion_proof.mp4",
});
const EXPECTED = Object.freeze({
  source: "cc9d581d73a5243cfac5fdc3c8a0d485a1dbbefc111e32ff4b5f09c19b757de8",
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  forearm: "295ee6fe09b783d7e3957d5816a21ffcdb7db3864bf94024bbf4997ae51a803e",
  brush: "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819",
  previousMotion: "5f67cd055779fe20d0f1ebf54a70e60486d6168b6cb7ce96c4c3605230bb2db8",
});
const SOURCE_WRIST = Object.freeze({ x: 308, y: 348 });
const TARGET_WRIST = Object.freeze({ x: 258, y: 381 });
const HAND_TRANSFORM = Object.freeze({ scale: 0.72, rotationDegrees: 0, translation: { x: -50, y: 33 } });
const BRUSH = Object.freeze({ scale: 0.19, rotationDegrees: 30, sourceHandleAnchor: { x: 513, y: 850 }, targetHandleAnchor: { x: 272, y: 357 }, handleCenterline: { start: { x: 272, y: 357 }, end: { x: 223, y: 272 } } });
const DRAW_ORDER = Object.freeze(["right_upper_arm_static", "body_base", "right_forearm", "closed_grip_hand_back", "object_hair_brush_v2", "closed_grip_hand_front"]);
const GRIP_POLYGON = Object.freeze([[278,372],[272,345],[278,316],[289,283],[302,251],[320,226],[343,207],[367,197],[389,202],[405,218],[413,239],[412,259],[402,278],[408,296],[407,315],[397,333],[382,347],[361,360],[337,368],[315,365],[298,356]]);
const FRONT_POLYGON = Object.freeze([[287,322],[291,285],[302,251],[320,226],[343,207],[367,197],[389,202],[405,218],[413,239],[412,259],[402,278],[408,296],[407,315],[397,333],[382,347],[360,360],[337,363],[318,354],[304,340]]);
const BAKED_BRUSH_POLYGONS = Object.freeze([
  [[338,164],[405,154],[440,184],[445,226],[422,260],[397,283],[377,267],[384,236],[361,218],[340,213]],
  [[282,315],[300,288],[326,287],[350,306],[357,330],[347,354],[320,366],[293,353],[280,333]],
]);
const EAR_EXCLUSION_POLYGON = Object.freeze([[356,276],[426,276],[438,370],[350,378],[345,340],[354,315]]);

const abs = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
function readVerified(relativePath, expected) { const bytes = fs.readFileSync(abs(relativePath)); const actual = sha256(bytes); if (actual !== expected) throw new Error(`FROZEN_INPUT_SHA_MISMATCH:${relativePath}:${actual}`); return bytes; }
function write(relativePath, value) { const target = abs(relativePath); const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value); fs.mkdirSync(path.dirname(target), { recursive: true }); if (!fs.existsSync(target) || !fs.readFileSync(target).equals(bytes)) fs.writeFileSync(target, bytes); }
function inside(x, y, polygon) { let result = false; for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) { const [xi,yi] = polygon[i]; const [xj,yj] = polygon[j]; if (((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result; } return result; }
const skinSeed = (r, g, b, a) => a >= 8 && r >= 115 && g >= 42 && b <= 145 && r > g * 1.22 && g > b * 1.08 && r - b > 70;
function bounds(buffer, width, height) { let minX=width,minY=height,maxX=-1,maxY=-1,count=0; for(let y=0;y<height;y++)for(let x=0;x<width;x++){if(!buffer[(y*width+x)*4+3])continue;count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);} return count?{x:minX,y:minY,width:maxX-minX+1,height:maxY-minY+1,nonTransparentPixelCount:count}:{x:0,y:0,width:0,height:0,nonTransparentPixelCount:0}; }
function transformNearest(source, width, height) { const output=Buffer.alloc(source.length); for(let y=0;y<height;y++)for(let x=0;x<width;x++){const sx=Math.round(SOURCE_WRIST.x+(x-TARGET_WRIST.x)/HAND_TRANSFORM.scale);const sy=Math.round(SOURCE_WRIST.y+(y-TARGET_WRIST.y)/HAND_TRANSFORM.scale);if(sx<0||sy<0||sx>=width||sy>=height)continue;source.copy(output,(y*width+x)*4,(sy*width+sx)*4,(sy*width+sx)*4+4);} return output; }
function bakedBrushMask(source, width) {
  const mask=new Uint8Array(width*1536), upper=BAKED_BRUSH_POLYGONS[0], lower=BAKED_BRUSH_POLYGONS[1];
  for(let y=150;y<=370;y++)for(let x=275;x<=450;x++){const p=y*width+x,o=p*4;if(!source[o+3])continue;if(inside(x+.5,y+.5,upper)){mask[p]=1;continue;}if(inside(x+.5,y+.5,lower)){const r=source[o],g=source[o+1],b=source[o+2];if(r>45&&g/r>.555&&b/r>.225)mask[p]=1;}}
  for(let pass=0;pass<2;pass++){const next=new Uint8Array(mask);for(let y=285;y<=368;y++)for(let x=278;x<=360;x++){const p=y*width+x;if(mask[p]||!inside(x+.5,y+.5,lower)||!source[p*4+3])continue;if(mask[p-1]||mask[p+1]||mask[p-width]||mask[p+width])next[p]=1;}mask.set(next);}return mask;
}
function gripMask(source, width, brushMask) { const accepted=new Uint8Array(width*1536); for(let y=190;y<=375;y++)for(let x=265;x<=420;x++){const p=y*width+x,o=p*4;if(inside(x+.5,y+.5,GRIP_POLYGON)&&!inside(x+.5,y+.5,EAR_EXCLUSION_POLYGON)&&!brushMask[p]&&skinSeed(source[o],source[o+1],source[o+2],source[o+3]))accepted[p]=1;} for(let pass=0;pass<2;pass++){const next=new Uint8Array(accepted);for(let y=190;y<=375;y++)for(let x=265;x<=420;x++){const p=y*width+x,o=p*4;if(accepted[p]||!source[o+3]||!inside(x+.5,y+.5,GRIP_POLYGON)||inside(x+.5,y+.5,EAR_EXCLUSION_POLYGON)||brushMask[p])continue;if(accepted[p-1]||accepted[p+1]||accepted[p-width]||accepted[p+width])next[p]=1;}accepted.set(next);} return accepted; }
const dataUri = (bytes) => `data:image/png;base64,${bytes.toString("base64")}`;
const esc = (value) => value.replace(/&/g,"&amp;").replace(/"/g,"&quot;");
const brushTransform = () => `translate(${BRUSH.targetHandleAnchor.x} ${BRUSH.targetHandleAnchor.y}) rotate(${BRUSH.rotationDegrees}) scale(${BRUSH.scale}) translate(${-BRUSH.sourceHandleAnchor.x} ${-BRUSH.sourceHandleAnchor.y})`;
function compositeSvg(images) { return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1024" height="1536" href="${esc(images.forearm)}"/><image width="1024" height="1536" href="${esc(images.handBack)}"/><image width="1024" height="1024" href="${esc(images.brush)}" transform="${brushTransform()}"/><image width="1024" height="1536" href="${esc(images.handFront)}"/></svg>`); }
function sourceColors(source, mask) { const set=new Set(); for(let o=0;o<source.length;o+=4)if(mask[o+3])set.add(source.subarray(o,o+4).toString("hex")); return set; }
function onlySourceColors(layer, colors) { for(let o=0;o<layer.length;o+=4)if(layer[o+3]&&!colors.has(layer.subarray(o,o+4).toString("hex")))return false; return true; }
function overlap(left,right){let count=0;for(let o=0;o<left.length;o+=4)if(left[o+3]&&right[o+3])count++;return count;}

async function buildHelperClosedGripStaticComposite() {
  const keys=["source","body","upperArm","forearm","brush","previousMotion"];
  const frozen=Object.fromEntries(keys.map((key)=>[key,readVerified(PATHS[key],EXPECTED[key])]));
  const [{data:source,info},{data:forearm,info:forearmInfo}]=await Promise.all([sharp(frozen.source).ensureAlpha().raw().toBuffer({resolveWithObject:true}),sharp(frozen.forearm).ensureAlpha().raw().toBuffer({resolveWithObject:true})]);
  if(info.width!==1024||info.height!==1536||info.channels!==4||forearmInfo.width!==1024||forearmInfo.height!==1536)throw new Error("CLOSED_GRIP_SOURCE_DIMENSIONS_INVALID");
  const brushMask=bakedBrushMask(source,info.width),accepted=gripMask(source,info.width,brushMask), sourceBack=Buffer.alloc(source.length), sourceFront=Buffer.alloc(source.length), sourceMask=Buffer.alloc(source.length);
  let contamination=0, guidePixels=0;
  for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){const p=y*info.width+x,o=p*4;if(brushMask[p])guidePixels++;if(!accepted[p])continue;if(brushMask[p])contamination++;source.copy(sourceMask,o,o,o+4);source.copy(inside(x+.5,y+.5,FRONT_POLYGON)?sourceFront:sourceBack,o,o,o+4);}
  if(contamination)throw new Error(`BAKED_BRUSH_CONTAMINATION:${contamination}`);
  const handBack=transformNearest(sourceBack,info.width,info.height),handFront=transformNearest(sourceFront,info.width,info.height),colors=sourceColors(source,sourceMask);
  if(!onlySourceColors(handBack,colors)||!onlySourceColors(handFront,colors))throw new Error("NON_SOURCE_COLOR_IN_CLOSED_GRIP_LAYER");
  let wristOverlap=0;for(let y=363;y<399;y++)for(let x=240;x<276;x++){const o=(y*info.width+x)*4;if(forearm[o+3]&&(handBack[o+3]||handFront[o+3]))wristOverlap++;}if(wristOverlap<20)throw new Error(`WRIST_ALIGNMENT_INCOMPATIBLE:${wristOverlap}`);
  const handBackPng=await sharp(handBack,{raw:info}).png({compressionLevel:9}).toBuffer(),handFrontPng=await sharp(handFront,{raw:info}).png({compressionLevel:9}).toBuffer();write(PATHS.handBack,handBackPng);write(PATHS.handFront,handFrontPng);
  const images=Object.fromEntries(["body","upperArm","forearm","brush"].map((key)=>[key,dataUri(frozen[key])]));images.handBack=dataUri(handBackPng);images.handFront=dataUri(handFrontPng);
  const fullBody=await sharp(compositeSvg(images)).png({compressionLevel:9}).toBuffer();
  const closeup=await sharp(fullBody).extract({left:180,top:150,width:330,height:360}).resize(1320,1440,{kernel:sharp.kernel.nearest}).png({compressionLevel:9}).toBuffer();
  const sourceGrip=await sharp(frozen.source).extract({left:250,top:150,width:260,height:260}).flatten({background:"#eef2f5"}).resize(1040,1040,{kernel:sharp.kernel.nearest}).png().toBuffer();
  const reconstructed=await sharp(fullBody).extract({left:180,top:150,width:330,height:360}).resize(1040,1040,{fit:"contain",background:"#eef2f5",kernel:sharp.kernel.nearest}).png().toBuffer();
  const labels=Buffer.from('<svg width="2120" height="1120" xmlns="http://www.w3.org/2000/svg"><text x="30" y="42" font-family="sans-serif" font-size="28">SOURCE CLOSED GRIP (wooden guide)</text><text x="1070" y="42" font-family="sans-serif" font-size="28">RECONSTRUCTED GRIP (object_hair_brush_v2)</text></svg>');
  const comparison=await sharp({create:{width:2120,height:1120,channels:4,background:"#fff"}}).composite([{input:sourceGrip,left:20,top:60},{input:reconstructed,left:1060,top:60},{input:labels,left:0,top:0}]).png({compressionLevel:9}).toBuffer();
  const mapBack=Buffer.from(handBack),mapFront=Buffer.from(handFront);for(let o=0;o<mapBack.length;o+=4){if(mapBack[o+3]){mapBack[o]=40;mapBack[o+1]=110;mapBack[o+2]=255;mapBack[o+3]=210;}if(mapFront[o+3]){mapFront[o]=255;mapFront[o+1]=70;mapFront[o+2]=120;mapFront[o+3]=210;}}
  const mapImages={...images,handBack:dataUri(await sharp(mapBack,{raw:info}).png().toBuffer()),handFront:dataUri(await sharp(mapFront,{raw:info}).png().toBuffer())};
  const occlusion=await sharp(compositeSvg(mapImages)).extract({left:180,top:150,width:330,height:360}).resize(1320,1440,{kernel:sharp.kernel.nearest}).png({compressionLevel:9}).toBuffer();
  write(PATHS.fullBody,fullBody);write(PATHS.closeup,closeup);write(PATHS.comparison,comparison);write(PATHS.occlusion,occlusion);
  for(const key of keys)if(sha256(fs.readFileSync(abs(PATHS[key])))!==EXPECTED[key])throw new Error(`PROTECTED_INPUT_CHANGED:${key}`);
  const approval={contractName:"ClosedGripHandCandidateReviewState",schemaVersion:"1.0.0",candidateId:"helper_closed_grip_brush_v1",state:"CANDIDATE_FAILED_STATIC_RECOMPOSITION",failureCode:"SOURCE_OCCLUSION_VOID_REQUIRES_HUMAN_ART_EDIT",humanApproved:false,approvedForMotion:false,productionEligible:false,preferred:false,editoriallyApproved:false,existingBodyArmApprovalPreserved:true,rejectedOpenGripRemainsRejected:true,previousMotionState:"REJECTED_BY_HUMAN_VISUAL_REVIEW"};write(PATHS.candidate,`${JSON.stringify(approval,null,2)}\n`);
  const backBounds=bounds(handBack,info.width,info.height),frontBounds=bounds(handFront,info.width,info.height);
  const reportBody={contractName:"HelperClosedGripStaticCompositeReport",schemaVersion:"1.0.0",scope:"STATIC_HUMAN_REVIEW_ONLY",result:"EXTRACTION_REQUIRES_HUMAN_ART_EDIT",source:{path:PATHS.source,sha256:EXPECTED.source,dimensions:{width:1024,height:1536,channels:4},gripEnvelope:{x:286,y:197,width:140,height:159},sourceWrist:SOURCE_WRIST},extraction:{method:"DETERMINISTIC_SOURCE_PIXEL_MASK_AND_NEAREST_NEIGHBOR_RIGID_TRANSFORM",sourcePixelOnly:true,generatedPixels:false,inventedAnatomy:false,gripMaskPolygon:GRIP_POLYGON,frontMaskPolygon:FRONT_POLYGON,earExclusionPolygon:EAR_EXCLUSION_POLYGON,bakedBrushExclusionPolygons:BAKED_BRUSH_POLYGONS,bakedBrushMaskRule:"UPPER_BRUSH_GEOMETRY_PLUS_COLOR_QUALIFIED_LOWER_HANDLE_WITH_TWO_PIXEL_CONNECTED_EDGE_EXPANSION",bakedBrushGuideMaskPixelCount:guidePixels,bakedBrushContaminationPixels:contamination,handBack:{path:PATHS.handBack,sha256:sha256(handBackPng),bounds:backBounds,nonTransparentPixelCount:backBounds.nonTransparentPixelCount,maskProvenance:"GRIP_MASK_MINUS_FRONT_MASK_MINUS_BAKED_BRUSH_MASK_MINUS_EAR_MASK"},handFront:{path:PATHS.handFront,sha256:sha256(handFrontPng),bounds:frontBounds,nonTransparentPixelCount:frontBounds.nonTransparentPixelCount,maskProvenance:"GRIP_MASK_INTERSECT_FRONT_MASK_MINUS_BAKED_BRUSH_MASK_MINUS_EAR_MASK"}},handTransform:{...HAND_TRANSFORM,sourceWrist:SOURCE_WRIST,targetWrist:TARGET_WRIST,interpolation:"NEAREST_NEIGHBOR_SOURCE_PIXEL_REUSE"},wristAlignment:{target:TARGET_WRIST,checkRegion:{x:240,y:363,width:36,height:36},forearmOverlapPixels:wristOverlap,geometricOverlapCompatible:true,finalVisibleContinuityCompatible:false,forearmPath:PATHS.forearm,forearmSha256:EXPECTED.forearm,forearmModified:false},replacementBrush:{path:PATHS.brush,sha256:EXPECTED.brush,unchanged:true,...BRUSH},drawOrder:DRAW_ORDER,gripRelationship:{brushBetweenHandLayers:true,frontFingersOccludeHandle:true,rearPalmWristBehindHandle:true,brushHeadClearOfFingers:true,staticReadabilityPassed:false,failureCode:"SOURCE_OCCLUSION_VOID_REQUIRES_HUMAN_ART_EDIT",failureReason:"The baked wooden handle occludes palm and wrist pixels that do not exist in the source. Removing every baked-brush pixel and inserting the differently shaped v2 handle leaves visible voids; filling them deterministically would invent anatomy."},previews:{fullBody:{path:PATHS.fullBody,sha256:sha256(fullBody)},closeup:{path:PATHS.closeup,sha256:sha256(closeup)},sourceVsReconstructed:{path:PATHS.comparison,sha256:sha256(comparison)},occlusionMap:{path:PATHS.occlusion,sha256:sha256(occlusion),legend:{blue:"hand_back",pink:"hand_front"}}},integrity:{protectedInputs:Object.fromEntries(keys.map((key)=>[key,EXPECTED[key]])),sourceColorsOnly:onlySourceColors(handBack,colors)&&onlySourceColors(handFront,colors),layerOverlapPixels:overlap(handBack,handFront),providerCalls:0,openAiCalls:0,externalEditing:false,imageGeneration:false,videoGeneration:false,productionRuntimeChanged:false},approval,costUsd:0,humanVisualReviewRequired:true,exactNextRecommendation:"Human-edit a transparent closed-grip hand back/front pair from the authoritative downward-pose source, reconstructing only the pixels hidden by the wooden handle around the palm/wrist channel; then rerun this deterministic static composition before any motion work."};
  const report={...reportBody,reportSha256:sha256(Buffer.from(JSON.stringify(reportBody)))};write(PATHS.report,`${JSON.stringify(report,null,2)}\n`);return report;
}

async function main(){process.stdout.write(`${JSON.stringify(await buildHelperClosedGripStaticComposite(),null,2)}\n`);}if(require.main===module)main().catch((error)=>{console.error(error.stack||error);process.exit(1);});
module.exports={PATHS,EXPECTED,SOURCE_WRIST,TARGET_WRIST,HAND_TRANSFORM,BRUSH,DRAW_ORDER,buildHelperClosedGripStaticComposite};
