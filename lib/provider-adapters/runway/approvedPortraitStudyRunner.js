"use strict";
// Isolated single approved request. No retries of paid POSTs, no purchases.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),sharp=require('sharp');
const {validateMp4,assertFfmpegAvailable}=require('./brushHairVideoProbe');
const base=path.resolve(__dirname,'../../../data/care-episodes/brushing-shot-portrait-review-v2');
const run=path.join(base,'authorized-run-1');
const hash='3d87ec5ea8244701e056ac40503a9cea26c3c35079cad1de738320af5fd7cb39';
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const key=process.env.RUNWAYML_API_SECRET;
async function api(endpoint,method='GET',body){
 let r;try{r=await fetch('https://api.dev.runwayml.com/v1'+endpoint,{method,redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${key}`,'X-Runway-Version':'2024-11-06','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});}catch{throw Error('TRANSPORT_ERROR_NO_PAID_RETRY');}
 if(!r.ok)throw Error('RUNWAY_HTTP_'+r.status+'_NO_PAID_RETRY');
 return r.json();
}
async function main(){
 if(!key)throw Error('RUNWAYML_API_SECRET_REQUIRED');
 const mode=process.argv[2];if(!['preflight','submit','retrieve'].includes(mode))throw Error('EXPLICIT_MODE_REQUIRED');
 const bytes=fs.readFileSync(path.join(base,'starting-contact-frame.png'));
 if(sha(bytes)!==hash)throw Error('SOURCE_HASH_MISMATCH');
 const metadata=await sharp(bytes).metadata();if(metadata.width!==941||metadata.height!==1672||!(await sharp(bytes).stats()).isOpaque)throw Error('SOURCE_CONTRACT_MISMATCH');
 const checks=JSON.parse(fs.readFileSync(path.join(base,'preparation-checks.json')));
 if(!checks.passed||checks.frameSha256!==hash)throw Error('LAYOUT_NOT_VERIFIED');
 for(const [p,h] of Object.entries(checks.outputs))if(sha(fs.readFileSync(path.join(base,p)))!==h)throw Error('LAYOUT_ARTIFACT_CHANGED');
 const org=await api('/organization');
 const balance=Number(org.creditBalance);
 if(!Number.isFinite(balance))throw Error('BALANCE_FIELD_UNVERIFIED');
 console.log(JSON.stringify({credentialAuthenticated:true,creditBalance:balance,sourceHashMatches:true,portraitLayoutVerified:true}));
 if(mode==='preflight')return;
 if(mode==='submit'){
  if(balance<50)throw Error('INSUFFICIENT_FUNDED_BALANCE');assertFfmpegAvailable();
  const template=JSON.parse(fs.readFileSync(path.join(base,'request.template.json')));
  const {submissionEnabled,promptImage,...body}=template;
  if(body.model!=='gen4_turbo'||body.duration!==10||body.ratio!=='720:1280'||body.promptText!==fs.readFileSync(path.join(base,'final-motion-prompt.txt'),'utf8').trim())throw Error('APPROVED_REQUEST_MISMATCH');
  fs.mkdirSync(run); // Existing intent blocks all repeat submissions.
  fs.writeFileSync(path.join(run,'submission-intent.json'),JSON.stringify({sourceSha256:hash,body,creditBalanceBefore:balance,maximumCredits:50,maximumPaidCalls:1,createdAt:new Date().toISOString(),motionApproved:false,childReleaseApproved:false},null,2),{flag:'wx'});
  const task=await api('/image_to_video','POST',{...body,promptImage:`data:image/png;base64,${bytes.toString('base64')}`});
  if(!/^[a-zA-Z0-9_-]+$/.test(task.id||''))throw Error('INVALID_TASK_ID_NO_RETRY');
  fs.writeFileSync(path.join(run,'task.json'),JSON.stringify({id:task.id}),{flag:'wx'});console.log('ONE_POST_SUBMITTED_TASK_SAVED');
 }
 const {id}=JSON.parse(fs.readFileSync(path.join(run,'task.json')));
 if(!/^[a-zA-Z0-9_-]+$/.test(id))throw Error('INVALID_TASK_ID');
 const task=await api('/tasks/'+id);console.log(JSON.stringify({taskId:id,status:task.status}));
 if(task.status!=='SUCCEEDED'){if(['FAILED','CANCELLED','CANCELED'].includes(task.status)){fs.writeFileSync(path.join(run,'failure.json'),JSON.stringify({status:task.status,failureCode:task.failureCode||null},null,2));}return;}
 if(!Array.isArray(task.output)||task.output.length!==1)throw Error('EXPECTED_ONE_OUTPUT');
 const file=path.join(run,'clip.mp4');
 if(!fs.existsSync(file)){
  const url=new URL(task.output[0]);if(url.protocol!=='https:'||url.username||url.password)throw Error('INVALID_OUTPUT_URL');
  let r;try{r=await fetch(url,{redirect:'follow',signal:AbortSignal.timeout(120000)});}catch{throw Error('DOWNLOAD_TRANSPORT_ERROR_RETRIEVE_EXISTING_TASK_ONLY');}if(!r.ok)throw Error('DOWNLOAD_FAILED');
  const b=Buffer.from(await r.arrayBuffer());if(b.length>100*1024*1024||b.toString('ascii',4,8)!=='ftyp')throw Error('INVALID_MP4');fs.writeFileSync(file,b,{flag:'wx'});
 }
 const validation=validateMp4(file,{duration:10,width:720,height:1280});
 const after=await api('/organization');
 fs.writeFileSync(path.join(run,'validation.json'),JSON.stringify({...validation,creditBalanceAfter:after.creditBalance},null,2));
 console.log(JSON.stringify({...validation,creditBalanceAfter:after.creditBalance,file}));
}
main().catch(e=>{const m=String(e.message||'');console.error(/^[A-Z0-9_]+$/.test(m)?m:'LOCAL_OR_API_ERROR_SECRET_REDACTED');process.exitCode=1;});
