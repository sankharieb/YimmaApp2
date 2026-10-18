"use strict";
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');const {once}=require('node:events');
const sharp=require('sharp');const ffmpeg=require('ffmpeg-static');
const deps=process.env.YIMMA_REVIEW_NODE_MODULES||'C:/Users/michb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(path.join(deps,'playwright'));
const root=path.resolve(__dirname,'..'),out=path.join(root,'data/care-episodes/expanded-teaching-review-v2');
async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.YIMMA_REVIEW_BROWSER||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 try{
  const page=await browser.newPage({viewport:{width:1320,height:1100}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('file:///'+path.join(out,'inspect-sequence.html').replaceAll('\\','/'));await page.waitForFunction(()=>typeof window.renderReview==='function');
  const checks=await page.evaluate(()=>{
   const s=window.sequenceState;const facts={};
   facts.noSupportBeforePermission=[0,4,7.99].every(t=>!s(6,t).touch);
   facts.supportBeforeStroke=s(6,17).touch;
   facts.stopAtResistance=[4,5,8,9.99].map(t=>s(7,t).b.y);
   facts.clearBeforeHelp=s(7,16).b.x>s(7,4).b.x+70;
   facts.stroke=[18,19,20,21,22,23,24].map(t=>({y:s(6,t).b.y,x:s(6,t).b.x,grip:s(6,t).sam.y-s(6,t).b.y}));
   facts.gripBeforeRelease=s(5,8).closed&&s(5,8).owner==='both'&&s(5,11).owner==='sam';
   facts.lowerClearBeforeHigher=s(8,0).clear===1&&s(8,0).b.y===490&&s(8,6).b.y===350;
   return facts;
  });
  assert(checks.noSupportBeforePermission&&checks.supportBeforeStroke&&checks.clearBeforeHelp&&checks.gripBeforeRelease&&checks.lowerClearBeforeHigher);
  assert(checks.stopAtResistance.every(y=>y===checks.stopAtResistance[0]));
  assert(checks.stroke.every((v,i,a)=>v.x===730&&Math.abs(v.grip-78)<1e-8&&(i===0||v.y>a[i-1].y)));
  assert.equal(errors.length,0);
  fs.writeFileSync(path.join(out,'motion-checks.json'),JSON.stringify({passed:true,scope:'Temporal geometry checks, not human contact/style/teaching approval',...checks},null,2));
  const moments=[0,8,23,43,49,71,77,84,100,115,124,134,139,146,155,161,170,188,202,212];
  const sheet=[];
  for(const t of moments){await page.evaluate(t=>window.renderReview(t),t);const png=await page.locator('#stage').screenshot();fs.writeFileSync(path.join(out,`review-${String(t).padStart(3,'0')}.png`),png);sheet.push({input:await sharp(png).resize(426,240).toBuffer(),left:(sheet.length%3)*426,top:Math.floor(sheet.length/3)*240});}
  await sharp({create:{width:1278,height:Math.ceil(sheet.length/3)*240,channels:4,background:'#fff'}}).composite(sheet).png().toFile(path.join(out,'contact-sheet.png'));
  await page.getByRole('button',{name:'Play sequence',exact:true}).click();await page.waitForTimeout(600);const after=await page.evaluate(()=>window.reviewState.time);assert(after>0);await page.getByRole('button',{name:'Pause sequence',exact:true}).click();
  await page.locator('#mode').selectOption('watch');await page.evaluate(()=>window.renderReview(55));assert((await page.locator('#dialogue').textContent()).includes('Here is the handle again.'));
  await page.locator('#mode').selectOption('optional');
  console.log('Temporal checks, browser controls, captions and 20 inspection frames rendered.');
  if(process.argv.includes('--video')){
   const meta=JSON.parse(fs.readFileSync(path.join(out,'sequence.json'),'utf8')),fps=12;
   // Resample the source once to above its rendered 270px size, rather than
   // decoding the full 1024px source repeatedly. Original input stays unchanged.
   const videoYimma='data:image/png;base64,'+(await sharp(path.join(root,'assets/mascot/canonical/front.png')).resize(320,320).png().toBuffer()).toString('base64');
   const child=spawn(ffmpeg,['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-i','pipe:0','-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',path.join(out,'scenes-02-08-review-v2.mp4')],{stdio:['pipe','inherit','inherit'],windowsHide:true});
   const done=once(child,'exit');
   for(let frame=0;frame<meta.duration*fps;frame++){
    const svg=await page.evaluate(t=>{window.renderReview(t);return document.getElementById('stage').outerHTML;},frame/fps);
    const renderSvg=svg.replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/,videoYimma);
    const bytes=await sharp(Buffer.from(renderSvg)).resize(1280,720).png().toBuffer();
    if(!child.stdin.write(bytes))await once(child.stdin,'drain');
    if(frame%360===0)console.log(`Rendered ${Math.floor(frame/fps)} / ${meta.duration}s`);
   }
   child.stdin.end();const [code]=await done;assert.equal(code,0);console.log('MP4 rendered: actual animated frames, silent captioned review.');
  }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
