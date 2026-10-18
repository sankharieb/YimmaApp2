"use strict";
// Existing relevant artwork only. Crops identify tool parts, never simulate motion.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),sharp=require('sharp');
const root=path.resolve(__dirname,'..'),out=path.join(root,'data/care-episodes/illustrated-brush-review-v3');
const original='data/care-episodes/moon-garden/images/';
const inputs={departure:original+'01_departure.png',tipping:original+'02_seed_tipping.png',secured:original+'03_seed_secured.png',mirror:original+'04_helper_grip.png',release:original+'06_brush_release.png',help:original+'07_help_request.png',arrival:original+'08_arrival.png',planting:original+'09_planting.png',leaf:original+'10_first_leaf.png',rest:original+'11_rest.png',tool:'assets/environments/hygiene/object_hair_brush_v2.png',permission:'data/care-episodes/brushing-shot-3d-review-v1/start-before-assistance-v1.png',contact:'data/care-episodes/brushing-shot-close-review-v3/start-storyboard.png'};
const crops={grip:{source:'mirror',rect:{left:220,top:300,width:310,height:550}},handle:{source:'tool',rect:{left:375,top:510,width:300,height:470}},pins:{source:'tool',rect:{left:280,top:60,width:480,height:530}}};
const frames=[['departure','tipping','secured'],['mirror','mirror','mirror'],['mirror','mirror'],['tool','handle','pins','tool'],['mirror','mirror','grip','grip'],['permission','permission','contact','contact'],['contact','release','release','help','contact'],['contact','contact','release'],['release','contact'],['release','release','release','release','grip'],['secured','arrival','planting','leaf'],['rest','rest']];
const gaps=[
 'Opening friend-at-ramp illustration is missing; existing three plates show Yimma and the seed sequence.',
 'Distinct illustration of the friend noticing/touching a knot is missing. The existing mirror portrait establishes the friend and grooming area only.',
 'Close-up explaining caught hairs and the connection to comfort is missing; mirror portrait supports the respectful conversation.',
 'Tool, handle and rounded pins are illustrated with the established brush. No movement is claimed.',
 'Handle-first offer, agreement and transfer require separate illustrations. Existing grip close-up shows the final connected hand/forearm hold only.',
 'Permission-before-support and a supported contact pose are illustrated. Lower-section start, pass toward original tips and clearance require a matched still sequence; current contact pose does not establish the complete stroke.',
 'Brush-clear and help-request poses exist. Resistance itself, a distinct break/rest pose and the helper-assisted pass remain missing.',
 'Matched illustrations showing the cleared lower section, higher starting point and visible untangling result are missing. Existing contact/rest poses do not establish those changes.',
 'Optional invitation or watching-only wording and quiet are present. Contact still supports observation; it is not a repeated movement.',
 'Calm mirror portrait exists. Brush put-down and a before/after result tied to the knot are missing; do not infer a makeover or learner performance.',
 'Seed security, arrival, planting and first leaf are illustrated. In-flight travel and the friend accompanying delivery remain missing.',
 'Peaceful garden ending exists. A matching friend-at-rest illustration is missing. Hold the still and offer replay/My stories.'
];
async function main(){
 fs.mkdirSync(path.join(out,'images'),{recursive:true});const assets={},manifest={};
 for(const [id,input] of Object.entries(inputs)){
  const source=path.join(root,input),bytes=fs.readFileSync(source);let pipeline=sharp(bytes);
  pipeline=pipeline.resize({width:1000,height:1500,fit:'inside',withoutEnlargement:true});
  const format=id==='tool'?'png':'jpeg';
  const rendered=await (format==='png'?pipeline.png():pipeline.jpeg({quality:92,chromaSubsampling:'4:4:4'})).toBuffer();
  fs.writeFileSync(path.join(out,'images',id+(format==='png'?'.png':'.jpg')),rendered);assets[id]=`data:image/${format};base64,`+rendered.toString('base64');
  manifest[id]={source:input,sourceSha256:crypto.createHash('sha256').update(bytes).digest('hex'),outputSha256:crypto.createHash('sha256').update(rendered).digest('hex'),operation:'fit-down only; no generated pixels or action animation'};
 }
 for(const [id,crop] of Object.entries(crops)){
  const source=path.join(root,inputs[crop.source]);const rendered=await sharp(source).extract(crop.rect).png().toBuffer();
  fs.writeFileSync(path.join(out,'images',id+'.png'),rendered);assets[id]='data:image/png;base64,'+rendered.toString('base64');manifest[id]={source:inputs[crop.source],crop:crop.rect,outputSha256:crypto.createHash('sha256').update(rendered).digest('hex'),operation:'static tool/grip identification crop, not motion'};
 }
 fs.writeFileSync(path.join(out,'illustrations.json'),JSON.stringify({version:3,status:'unapproved_synthetic_illustrated_review',assets,frames,gaps},null,2));
 fs.writeFileSync(path.join(out,'asset-manifest.json'),JSON.stringify(manifest,null,2));
 console.log('Prepared 12 illustrated review scenes; '+Object.keys(assets).length+' relevant static assets. No provider calls.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
