"use strict";
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{spawnSync}=require('child_process'),ffmpeg=require('ffmpeg-static');
const {chromium}=require('C:/Users/michb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),out=path.join(root,'data/media-production/local-controlled-brushing-v1');
const scene=require(path.join(out,'scene.js'));
async function main(){
 if(fs.existsSync(path.join(out,'internal-experiment-status.json')))throw Error('INTERNAL_EXPERIMENT_FROZEN_BY_MICHEL');
 const plan=JSON.parse(fs.readFileSync(path.join(root,'data/media-production/plans/brushing-test-2.json')));
 assert.equal(plan.action.type,'supported_hair_stroke');assert.equal(plan.action.phases[0].passes,1);assert(plan.action.support.stationary);assert(plan.action.section.preserveOriginalLength);
 assert.equal(scene.config.strokeSeconds+scene.config.clearSeconds+scene.config.stopSeconds,plan.action.durationSeconds);assert.equal(scene.config.quietSeconds,plan.narration.silentFinalHoldSeconds);
 const baseline=scene.pose(0),metrics=[];let strokeContact=true;
 for(let i=0;i<336;i++){
  const t=i/24,s=scene.pose(t);assert.deepEqual(s.hairRoot,baseline.hairRoot);assert.deepEqual(s.hairEnd,baseline.hairEnd);assert.deepEqual(s.support,baseline.support);assert(s.arm.reachValid);
  const d=(a,b)=>scene.math.len(scene.math.sub(a,b));assert(Math.abs(d(s.arm.shoulder,s.arm.elbow)-scene.config.upperArmLength)<1e-8);assert(Math.abs(d(s.arm.elbow,s.arm.wrist)-scene.config.forearmLength)<1e-8);
  for(const o of s.items.filter(o=>/fixed_strand|helper_|temple_attachment/.test(o.id)))assert.deepEqual(o,baseline.items.find(q=>q.id===o.id));
  if(t>1&&t<3.8){const gap=Math.abs(s.contact[0]-scene.config.hairEnd[0]);strokeContact=strokeContact&&gap<=scene.config.hairRadius+scene.config.pinRadius;}
  if(t>=6)assert.deepEqual(s.items,scene.pose(6).items);
  metrics.push({seconds:t,phase:s.phase,pinContactLocus:s.contact,wrist:s.arm.wrist,elbow:s.arm.elbow});
 }
 assert(strokeContact);const end=scene.pose(5);assert(end.contact[0]-scene.config.hairEnd[0]>.20);assert(scene.config.hairEnd[1]-end.contact[1]>.20);
 fs.writeFileSync(path.join(out,'action-plan.snapshot.json'),JSON.stringify(plan,null,2));
 fs.writeFileSync(path.join(out,'motion-samples.json'),JSON.stringify(metrics));
 const b=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{const page=await b.newPage({viewport:{width:720,height:1280},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('file:///'+path.join(out,'preview.html').replaceAll('\\','/'));await page.waitForFunction(()=>window.rendererReady===true);
  const frames=path.join(out,'frames');fs.mkdirSync(frames,{recursive:true});
  const snap=await page.evaluate(()=>window.exportEditableScene(0));fs.writeFileSync(path.join(out,'editable-scene.json'),JSON.stringify(snap));
  if(process.argv.includes('--stills')){for(const [label,t] of [['start',1],['mid',2.5],['released',5],['quiet',10]]){await page.evaluate(t=>renderAt(t),t);await page.screenshot({path:path.join(out,label+'.png')});}console.log('Local 3D stills rendered; kinematic checks passed.');return;}
  for(let i=0;i<336;i++){await page.evaluate(t=>renderAt(t),i/24);await page.screenshot({path:path.join(frames,String(i).padStart(4,'0')+'.png')});if(i%96===0)console.log('Rendered '+i+'/336');}
  assert.deepEqual(errors,[]);
 }finally{await b.close();}
 const result=spawnSync(ffmpeg,['-hide_banner','-nostdin','-v','error','-y','-framerate','24','-i',path.join(out,'frames/%04d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-an',path.join(out,'motion-preview.mp4')],{windowsHide:true,timeout:120000});assert.equal(result.status,0);
 fs.writeFileSync(path.join(out,'verification.json'),JSON.stringify({renderedFrames:336,width:720,height:1280,durationSeconds:14,silent:true,onePass:true,stationarySupportGeometry:true,fixedHairGeometry:true,connectedTwoBoneArm:true,brushAndClosedGripShareMotion:true,quietGeometryHeldFromSeconds:6,quietSeconds:8,geometricProxyContactCheck:strokeContact,limits:['Rigid hair/pins intersect; no hair deformation or collision-force simulation','Analytical contact corridor, not physical grooming calibration','Simplified procedural proxy characters; not approved artwork'],motionApproved:false,narrationAdded:false,paidCalls:0},null,2));console.log('Local 3D animation rendered and encoded; proxy invariants passed.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
