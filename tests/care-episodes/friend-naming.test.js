"use strict";
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {resolveFriendName}=require('../../lib/care-episodes/friendNaming');
const {createCareEpisodeStore}=require('../../lib/care-episodes/careEpisodeLoop');
const root=path.resolve(__dirname,'../..');
const fact=value=>({value,status:value?'caregiver_confirmed':'unknown',source:'caregiver_confirmation',date:'2026-10-03'});
const profile=(id,name,choice='learner_preferred',fictional=null)=>({id,name:'Display label must never supply a friend name',synthetic:false,revision:0,updatedAt:'2026-10-03',facts:{
 preferredName:fact(name),friendNameChoice:fact(choice),fictionalFriendName:fact(fictional),
 language:fact('en-US'),communication:fact('conversational'),participation:fact('watch_or_gesture')
}});
async function run(){
 const memory=new Map(),store=createCareEpisodeStore({getItem:async k=>memory.get(k)||null,setItem:async(k,v)=>memory.set(k,v)},'local');
 const cases=[profile('selected-maya','Maya'),profile('selected-leo','Leo'),profile('selected-no-name',null)];
 const expected=['Maya','Leo','our friend'];
 const protectedFiles=['docs/moon-garden-approved-source.json','.tmp/motorola-qa/current.bundle','.tmp/pre-expanded-device.bundle','data/care-episodes/expanded-teaching-review-v2/manifest.json','data/care-episodes/expanded-teaching-review-v2/scenes-02-08-review-v2.mp4'].filter(f=>fs.existsSync(path.join(root,f)));
 const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
 const before=protectedFiles.map(hash);
 const exports=fs.mkdtempSync(path.join(root,'.tmp/friend-naming-'));
 for(let i=0;i<cases.length;i++){
  const p=cases[i],name=expected[i];await store.saveProfile(p);const episode=await store.assignAuthored(p.id);
  assert.equal(episode.learnerId,p.id);assert.equal(episode.fictionalFriend.name,name);
  assert.equal(episode.fictionalFriend.fictional,true);assert.equal(episode.fictionalFriend.learnerPerformanceClaim,false);
  assert(episode.title.includes(name));assert(episode.scenes[0].narration.text.includes(`Hello, ${name}`));
  assert(episode.scenes[0].demonstrationDirection.includes(name));
  assert(!/\bSam\b|\bAlex\b/.test(JSON.stringify(episode)));
  for(const other of expected.filter(n=>n!==name&&n!=='our friend'))assert(!JSON.stringify(episode).includes(other));
  assert(episode.scenes[6].dialogueTurns.some(t=>t.speaker==='Friend'&&t.text.includes('Help, please')));
  assert(!episode.unknowns.some(s=>/^(preferredName|friendNameChoice|fictionalFriendName|pronunciation):/.test(s)));
  const saved=await store.approve(episode.id);p.facts.preferredName= fact('Changed later');await store.saveProfile(p);
  assert.deepEqual(await store.approvedVersion(episode.id),saved);
  // Generate exactly this selected profile, with no fixture merge.
  p.facts.preferredName=fact(i<2?name:null);
  const input=path.join(exports,`${i}.json`),out=path.join(exports,`${i}`);fs.writeFileSync(input,JSON.stringify(p));
  const argv=process.argv;process.argv=[process.execPath,'build','--profile',input,'--out',out];
  try{delete require.cache[require.resolve('../../scripts/build-expanded-teaching-review')];require('../../scripts/build-expanded-teaching-review');}finally{process.argv=argv;}
  const sequence=JSON.parse(fs.readFileSync(path.join(out,'sequence.json')));
  assert.equal(sequence.fictionalFriend.name,name);assert.equal(sequence.selectedProfileId,p.id);assert.equal(sequence.synthetic,false);
  assert(sequence.scenes.some(s=>s.cues.some(c=>c[2]===name)));
  const html=fs.readFileSync(path.join(out,'inspect-sequence.html'),'utf8');
  assert(html.includes(`${name} and Yimma`));assert(!/\bSam\b|\bAlex\b|__FRIEND|__SEQUENCE__/.test(html));
 }
 const p=profile('choice','Maya',null);assert.equal(resolveFriendName(p).name,'our friend','preferred name requires opt-in');
 p.facts.fictionalFriendName=fact('River');assert.equal(resolveFriendName(p).name,'River');
 p.facts.friendNameChoice=fact('fictional_name');p.facts.pronunciation=fact('MY-ah');assert.equal(resolveFriendName(p).speechName,'River');
 p.facts.friendNameChoice=fact('our_friend');assert.equal(resolveFriendName(p).name,'our friend');
 p.facts.friendNameChoice=fact('learner_preferred');p.facts.preferredName=fact(null);assert.equal(resolveFriendName(p).name,'River');
 p.facts.fictionalFriendName=fact(null);p.facts.preferredName={...fact('Sam'),source:'synthetic_caregiver_fixture'};
 assert.equal(resolveFriendName(p).name,'our friend');await store.saveProfile(p);
 assert(!/\bSam\b/.test(JSON.stringify(await store.assignAuthored(p.id))),'synthetic name excluded from real episode metadata');
 p.facts.preferredName={...fact('Maya'),status:'tentative_import'};assert.equal(resolveFriendName(p).name,'our friend');
 assert.equal((await store.read()).observations.length,0);assert.equal((await store.read()).experiences.length,0);
 assert.deepEqual(protectedFiles.map(hash),before);
 fs.writeFileSync(path.join(exports,'verification.json'),JSON.stringify({names:expected,protectedFiles,hashes:before,providerCalls:0},null,2));
 if(process.argv.includes('--browser')){
  const {chromium}=require('C:/Users/michb/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  try{for(let i=0;i<cases.length;i++){
   const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('file:///'+path.join(exports,`${i}`,'inspect-sequence.html').replaceAll('\\','/'));
   await page.evaluate(()=>window.renderReview(8));
   assert((await page.locator('#actors').textContent()).includes(expected[i]));
   assert((await page.locator('#dialogue').textContent()).includes(expected[i]));
   await page.selectOption('#mode','watch');await page.evaluate(()=>window.renderReview(8));
   assert((await page.locator('#actors').textContent()).includes(expected[i]));assert.deepEqual(errors,[]);
   await page.close();
  }}finally{await browser.close();}
 }
 console.log('Friend naming PASS: Maya, Leo, no name; explicit opt-in, fictional choice, provenance, pronunciation, isolation, unchanged approval snapshots and protected files; review exports'+(process.argv.includes('--browser')?' and actual browser labels/captions':'')+'. Evidence: '+exports);
}
run().catch(e=>{console.error(e);process.exitCode=1;});
