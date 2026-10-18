"use strict";
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
// Offline resolution only. Never regenerates missing media or contacts an adapter.
function resolveLocalMedia(root,record,{motionStudyReview=false}={}){
 if(!motionStudyReview&&(record.status!=='approved'||record.motionApproved!==true||record.childReleaseApproved!==true))throw Error('MEDIA_NOT_APPROVED');
 const file=path.resolve(root,record.file),relative=path.relative(path.resolve(root),file);
 if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('MEDIA_OUTSIDE_LOCAL_STORE');
 if(!fs.existsSync(file))throw Error('LOCAL_MEDIA_MISSING');
 if(sha(fs.readFileSync(file))!==record.sha256)throw Error('LOCAL_MEDIA_HASH_MISMATCH');
 return {uri:file,mediaType:record.mediaType,width:record.width,height:record.height,durationSeconds:record.durationSeconds};
}
module.exports={resolveLocalMedia,sha};
