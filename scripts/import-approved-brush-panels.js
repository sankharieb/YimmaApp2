"use strict";
const fs=require('fs'),path=require('path'),crypto=require('crypto'),sharp=require('sharp');
const root=path.resolve(__dirname,'..');const source=path.join(root,'data/care-episodes/yimma-brush-approved-panels-v1');
const dest=path.join(root,'data/care-episodes/brush-panel-library-v1');
async function main(){
 const manifest=JSON.parse(fs.readFileSync(path.join(source,'manifest.json')));const assets={},parts=[];
 fs.mkdirSync(path.join(dest,'images'),{recursive:true});
 for(let i=0;i<manifest.assets.length;i++){
  const item=manifest.assets[i];const bytes=fs.readFileSync(path.join(source,item.file));
  const hash=crypto.createHash('sha256').update(bytes).digest('hex');if(hash!==item.sha256)throw Error(item.id+' SHA mismatch');
  const {info}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});if(info.width!==item.dimensions[0]||info.height!==item.dimensions[1])throw Error(item.id+' dimension mismatch');
  const target=path.join(dest,'images',item.id+'.png');if(fs.existsSync(target)&&!fs.readFileSync(target).equals(bytes))throw Error('Refusing to overwrite imported asset '+item.id);fs.writeFileSync(target,bytes);
  assets[item.id]={...item,file:'images/'+item.id+'.png',sourceFile:'data/care-episodes/yimma-brush-approved-panels-v1/'+item.file,data:bytes.toString('base64'),encoding:'base64',format:'png',review:{reviewedBy:item.reviewedBy||null,reviewedAt:item.approvalEvidence||null,scope:item.scope},continuityResolved:!['P4','S6'].includes(item.id)};
  parts.push({input:await sharp(bytes).resize(190,338,{fit:'contain',background:'#142c46'}).png().toBuffer(),left:(i%5)*210,top:Math.floor(i/5)*375});
  parts.push({input:Buffer.from(`<svg width="210" height="32"><text x="12" y="23" fill="white" font-size="19">${item.id}</text></svg>`),left:(i%5)*210,top:Math.floor(i/5)*375+340});
 }
 fs.writeFileSync(path.join(dest,'catalog.json'),JSON.stringify({schemaVersion:1,sourceManifest:'data/care-episodes/yimma-brush-approved-panels-v1/manifest.json',routineScope:manifest.routineScope,knownGaps:manifest.knownGaps,episodeApprovalGranted:false,childReleaseApproved:false,assets},null,2));
 await sharp({create:{width:1050,height:1500,channels:3,background:'#142c46'}}).composite(parts).png().toFile(path.join(dest,'contact-sheet.png'));
 fs.writeFileSync(path.join(dest,'import-verification.json'),JSON.stringify({verified:manifest.assets.length,approved:manifest.assets.filter(a=>a.reviewStatus==='user_approved_illustration').length,decodedFully:true,hashesMatch:true,originalFilesUnchanged:true,assets:manifest.assets.map(a=>({id:a.id,sha256:a.sha256,dimensions:a.dimensions,reviewStatus:a.reviewStatus}))},null,2));
 console.log('Imported and fully decoded '+manifest.assets.length+' exact PNGs. Artwork approval only; no episode approval.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
