"use strict";
const fs=require('fs'),path=require('path');
const {spawnSync}=require('child_process');
const {sha}=require('../../media-production/localMedia');
const {validateMp4,assertFfmpegAvailable}=require('./brushHairVideoProbe');
const root=path.resolve(__dirname,'../../..'),dir=path.join(root,'data/media-production/adapter-private/runway/bounded-test-2');
const requestHash='15e408683df97fb40b52a481e8db7a55ef3f26330be0e074ed828d796404647d';
const sourceHash='edda250445a0fd7fa1952e65b541772f56e4287c845a04815f1546737605b6b0';
async function main(mode){
 if(!['preflight','submit','retrieve'].includes(mode))throw Error('EXPLICIT_MODE_REQUIRED');
 const key=process.env.RUNWAYML_API_SECRET;if(!key)throw Error('RUNWAYML_API_SECRET_REQUIRED');
 async function api(endpoint,method='GET',body){let r;try{r=await fetch('https://api.dev.runwayml.com/v1'+endpoint,{method,redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${key}`,'X-Runway-Version':'2024-11-06','Content-Type':'application/json'},body});}catch{throw Error('TRANSPORT_ERROR_NO_PAID_RETRY');}if(!r.ok)throw Error('RUNWAY_HTTP_'+r.status+'_NO_PAID_RETRY');return r.json();}
 const request=fs.readFileSync(path.join(dir,'request.json'));if(sha(request)!==requestHash)throw Error('PREPARED_REQUEST_HASH_MISMATCH');
 const body=JSON.parse(request),plan=JSON.parse(fs.readFileSync(path.join(root,'data/media-production/plans/brushing-test-2.json')));
 const bytes=fs.readFileSync(path.join(root,plan.composition.startAsset.path));
 if(sha(bytes)!==sourceHash||sha(Buffer.from(body.promptImage.split(',')[1],'base64'))!==sourceHash)throw Error('APPROVED_SOURCE_HASH_MISMATCH');
 if(body.model!=='gen4_turbo'||body.duration!==5||body.ratio!=='720:1280'||typeof body.promptImage!=='string'||Object.keys(body).some(k=>!['model','duration','ratio','seed','promptText','promptImage'].includes(k)))throw Error('APPROVED_REQUEST_CONTRACT_MISMATCH');
 const org=await api('/organization');const balance=Number(org.creditBalance);if(!Number.isFinite(balance))throw Error('BALANCE_UNVERIFIED');
 console.log(JSON.stringify({credentialAuthenticated:true,creditBalance:balance,sourceHashMatches:true,requestHashMatches:true,imageCount:1}));
 if(mode==='preflight')return;
 if(mode==='submit'){
  if(process.argv[3]!=='--authorized-one-call')throw Error('EXPLICIT_PAID_AUTHORIZATION_REQUIRED');
  if(balance<25)throw Error('INSUFFICIENT_EXISTING_BALANCE');assertFfmpegAvailable();
  fs.writeFileSync(path.join(dir,'submission-intent.json'),JSON.stringify({requestSha256:requestHash,sourceSha256:sourceHash,maximumPaidCalls:1,maximumCredits:25,creditBalanceBefore:balance,authorizedBy:'Michel explicit authorization in current conversation',createdAt:new Date().toISOString(),automaticPaidRetries:0},null,2)+'\n',{flag:'wx'});
  const task=await api('/image_to_video','POST',request.toString('utf8'));
  if(!/^[a-zA-Z0-9_-]+$/.test(task.id||''))throw Error('INVALID_TASK_ID_NO_PAID_RETRY');
  fs.writeFileSync(path.join(dir,'task.json'),JSON.stringify({id:task.id}),{flag:'wx'});console.log('ONE_AUTHORIZED_POST_SUBMITTED');
 }
 const {id}=JSON.parse(fs.readFileSync(path.join(dir,'task.json')));if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('INVALID_TASK_ID');
 const task=await api('/tasks/'+id);console.log(JSON.stringify({status:task.status}));
 if(task.status!=='SUCCEEDED'){if(['FAILED','CANCELLED','CANCELED'].includes(task.status))fs.writeFileSync(path.join(dir,'failure.json'),JSON.stringify({status:task.status,failureCode:task.failureCode||null}));return;}
 if(!Array.isArray(task.output)||task.output.length!==1)throw Error('EXPECTED_ONE_OUTPUT');
 const mediaDir=path.join(root,'data/media-production/media');fs.mkdirSync(mediaDir,{recursive:true});const file=path.join(mediaDir,'brushing-test-2.mp4');
 if(!fs.existsSync(file)){
  const url=new URL(task.output[0]);if(url.protocol!=='https:'||url.username||url.password)throw Error('INVALID_OUTPUT_URL');
  let r;try{r=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(120000)});}catch(e){
   if(e.cause?.code!=='ECONNRESET')throw Error('DOWNLOAD_TRANSPORT_FAILED_RETRIEVE_EXISTING_TASK_ONLY');
   // Download-only fallback. Signed URL is passed through stdin, never shell args/logs.
   const partial=file+'.download';if(/["\r\n]/.test(url.href))throw Error('INVALID_OUTPUT_URL');
   const config=`url = "${url.href}"\noutput = "${partial.replaceAll('\\','/')}"\nlocation\nfail\nsilent\nmax-time = 120\n`;
   const curl=spawnSync('curl.exe',['--config','-'],{input:config,encoding:'utf8',windowsHide:true,timeout:130000,maxBuffer:1024});
   if(curl.error||curl.status!==0)throw Error('DOWNLOAD_CURL_FAILED_RETRIEVE_EXISTING_TASK_ONLY');
   validateMp4(partial,{duration:5,width:720,height:1280});fs.renameSync(partial,file);
  }
  if(r){if(!r.ok)throw Error('DOWNLOAD_HTTP_ERROR');const b=Buffer.from(await r.arrayBuffer());if(b.length>100*1024*1024||b.toString('ascii',4,8)!=='ftyp')throw Error('INVALID_MP4');fs.writeFileSync(file,b,{flag:'wx'});}
 }
 const valid=validateMp4(file,{duration:5,width:720,height:1280});const after=await api('/organization');
 const intent=JSON.parse(fs.readFileSync(path.join(dir,'submission-intent.json')));
 fs.writeFileSync(path.join(dir,'validation.json'),JSON.stringify({...valid,creditBalanceBefore:intent.creditBalanceBefore,creditBalanceAfter:after.creditBalance,observedBalanceReduction:intent.creditBalanceBefore-Number(after.creditBalance)},null,2));
 const record={schemaVersion:1,id:'brushing-test-2',productionId:plan.id,scope:plan.scope,status:'awaiting_motion_review',file:path.relative(root,file).replaceAll('\\','/'),sha256:valid.sha256,mediaType:'video',width:valid.width,height:valid.height,durationSeconds:valid.durationSeconds,silent:true,technicalValidation:'PASS',motionApproved:false,childReleaseApproved:false,narrationAdded:false};
 const recordPath=path.join(mediaDir,'brushing-test-2.json');if(!fs.existsSync(recordPath))fs.writeFileSync(recordPath,JSON.stringify(record,null,2)+'\n');
 console.log(JSON.stringify({file,sha256:valid.sha256,durationSeconds:valid.durationSeconds,decodedFrames:valid.decodedFrames,creditBalanceAfter:after.creditBalance,observedBalanceReduction:intent.creditBalanceBefore-Number(after.creditBalance),technicalValidation:'PASS'}));
}
if(require.main===module)main(process.argv[2]).catch(e=>{const m=String(e.message||'');console.error(/^[A-Z0-9_]+$/.test(m)?m:'LOCAL_OR_TRANSPORT_ERROR_SECRET_REDACTED');process.exitCode=1;});
module.exports={main};
