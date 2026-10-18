"use strict";
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('C:/Users/michb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'data/care-episodes/brushing-shot-portrait-review-v2');
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
async function main(){
 const plan=JSON.parse(fs.readFileSync(path.join(out,'review-package.json')));
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 const errors=[];
 try{
  const page=await browser.newPage({viewport:{width:1080,height:2640},deviceScaleFactor:1});page.on('pageerror',e=>errors.push(e.message));
  await page.goto('file:///'+path.join(out,'phone-framing.html').replaceAll('\\','/'));
  await page.waitForFunction(()=>document.getElementById('frame').complete&&document.getElementById('frame').naturalWidth>0);
  const actual=await page.evaluate(()=>{const r=document.getElementById('frame').getBoundingClientRect();return {width:r.width,height:r.height,x:r.x,y:r.y,natural:[document.getElementById('frame').naturalWidth,document.getElementById('frame').naturalHeight]};});
  assert.deepEqual(actual.natural,[941,1672]);assert.equal(actual.width,1080);assert(Math.abs(actual.height-plan.framing.imageRect.height)<.02);
  const scale=1080/941;const rect=r=>({x:r.x*scale,y:actual.y+r.y*scale,width:r.width*scale,height:r.height*scale});
  const intersects=(a,b)=>a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;
  const focus=Object.fromEntries(['brushAndGripSweep','connectedArmSweep','yimmaBounds','helperHead'].map(k=>[k,rect(plan.stroke.geometry[k])]));
  for(const r of Object.values(focus)){
   assert(r.x>=0&&r.y>=actual.y&&r.x+r.width<=1080&&r.y+r.height<=actual.y+actual.height);
   assert(!intersects(r,plan.framing.controls));assert(!intersects(r,plan.framing.captionSafeArea));
  }
  await page.screenshot({path:path.join(out,'portrait-phone-framing.png')});
  await page.evaluate(()=>window.showSafeAreas());
  await page.screenshot({path:path.join(out,'portrait-phone-safe-areas.png')});
  assert.deepEqual(errors,[]);assert.equal(sha(path.join(out,'starting-contact-frame.png')),plan.startingFrame.sha256);
  for(const [p,h] of Object.entries(plan.inputs.preserved))assert.equal(sha(path.join(root,p)),h,'Protected input '+p);
  const evidence={passed:true,scope:'Static layout/first-frame preparation only; no generated motion or native playback proof',frameSha256:plan.startingFrame.sha256,actualImageRect:actual,proposedFocusRegions:focus,controlsDoNotOccludeFocus:true,captionsDoNotOccludeFocus:true,sourceFrameUnmodified:true,preservedInputsMatch:true,motionApproval:false,paidCalls:0,outputs:{}};
  for(const f of ['portrait-phone-framing.png','portrait-phone-safe-areas.png','phone-framing.html','review.html','review-package.json','final-motion-prompt.txt','request.template.json','image-prompts.json'])evidence.outputs[f]=sha(path.join(out,f));
  fs.writeFileSync(path.join(out,'preparation-checks.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log('Portrait framing PASS: exact frame, Motorola 1080x2640 contain projection, control/caption separation for hand-reviewed focus bounds, full focus path within image; protected inputs unchanged, zero paid calls, no motion approval.');
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
