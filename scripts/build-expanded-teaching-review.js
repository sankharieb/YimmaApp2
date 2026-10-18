"use strict";
// Isolated production review export. Never updates an approval, archive or device bundle.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const { resolveFriendName } = require('../lib/care-episodes/friendNaming');
const { expandedProfiles } = require('../lib/care-episodes/expandedBrushHair');
const args=process.argv.slice(2);
function option(key){const i=args.indexOf(key);if(i<0)return null;if(!args[i+1]||args[i+1].startsWith('--'))throw Error('Missing '+key);return args[i+1];}
// A real profile file is used alone; no synthetic facts are merged into it.
const profileFile=option('--profile');
if(!profileFile && !args.includes('--synthetic-b'))throw Error('Select --profile <CareProfile.json> or explicitly --synthetic-b; there is no automatic synthetic name fallback');
if(profileFile && args.includes('--synthetic-b'))throw Error('Choose one profile source');
const profile=profileFile?JSON.parse(fs.readFileSync(path.resolve(profileFile),'utf8')):expandedProfiles()[1];
if(!profile.id || !profile.facts || typeof profile.synthetic!=='boolean')throw Error('Expected a selected CareProfile with id, facts and synthetic flag');
const friend=resolveFriendName(profile);
const out = path.resolve(root, option('--out') || 'data/care-episodes/expanded-teaching-review-v3');
const relativeOut=path.relative(root,out);
if(relativeOut.startsWith('..')||path.isAbsolute(relativeOut))throw Error('Review output must stay inside the repository');
if(fs.existsSync(path.join(out,'manifest.json')))throw Error('Use a new output directory; existing reviews are preserved');
const htmlEscape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scriptJson=value=>JSON.stringify(value).replace(/</g,'\\u003c');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const protectedPaths = ['data/care-episodes/brush-hair-expanded-source.json', 'docs/moon-garden-approved-source.json', 'data/care-episodes/moon-garden-media.json', '.tmp/motorola-qa/current.bundle', '.tmp/pre-expanded-device.bundle'].filter(p => fs.existsSync(path.join(root,p)));
const before = Object.fromEntries(protectedPaths.map(p => [p,sha(fs.readFileSync(path.join(root,p)))]));
const original = JSON.parse(fs.readFileSync(path.join(root, protectedPaths[0]), 'utf8'));
const content = structuredClone(original);
content.contentId = 'brush_hair_moon_garden_expanded_review_v3';
content.contentVersion = 3;
content.status = 'unapproved_production_review';
content.parentContentId = original.contentId;
content.parentSourceSha256 = before[protectedPaths[0]];
content.parentCanonicalSourceSha256 = original.sourceSha256;
content.approvals = [];
content.fictionalFriend = friend;
content.selectedProfileId = profile.id;
content.synthetic = profile.synthetic;
content.personalizedTitle = content.title.replaceAll('[Name]',friend.name);
content.source = 'New authored explanation revision; no prior approval transfers';
function revise(order, lines, direction) {
 const s=content.scenes.find(x=>x.order===order);
 s.dialogue=lines.map(([speaker,text])=>({speaker,text,variant:'both'}));
 s.authoring=direction+'\n\n'+lines.map(([speaker,text])=>`${speaker}: “${text}”`).join('\n\n');
}
revise(2,[['Yimma','Our seed is ready. Let’s get comfortable, too.'],['Friend','My hair catches here. I would like it to feel comfortable.'],['Yimma','A knot can happen. We can take our time. The spaceship can wait.']],
 'Visual: In the same ship, [Name] looks in the mirror and gently touches one loose section with a small tangle near its ends. Neutral face, no exaggerated mess or pain. Yimma stays beside [Name] without touching their hair. The seed remains safely in its box.');
revise(3,[['Yimma','That little knot makes these hairs catch together. Gentle brushing can help separate them, so the brush can move through more easily.'],['Yimma','We start near the ends of a small section. We stop if the brush catches. There is no need to pull.']],
 'Visual: Keep the SAME section and small knot visible. Show the real brush nearby; do not pretend an explanation is a completed stroke. [Name] can watch. Preserve the mirror, resting helmet, seed box and moon-garden destination.');
revise(8,[['Yimma','The ends of this section are untangled now. We can start a little higher, gently toward the ends.'],['Yimma','Then another small section.'],['Friend','The brush moves through that part now. That feels more comfortable.'],['Yimma','We helped those hairs separate, without pulling. Our seed can wait while we take our time.']],
 'Visual: Continuous same-side contact. Lower hair becomes less crossed only as the brush passes through it. Move the start higher ONLY after the lower section clears. Finish another small section. [Name] lowers the brush, gently feels the SAME section, relaxes their shoulders and looks in the mirror. No instant whole-head makeover. Seed stays secure; the adventure continues regardless of viewer participation.');
content.reviewNotes = ['Scenes 2, 3 and 8 revised to connect concern, purpose, action and visible result.','Other nine scenes retain their authored dialogue and variants.','The fictional friend models actions in both modes. Watching-only contains no request for viewer physical participation.','Native 2D review artwork is new and unapproved; no claim of matching a real learner or accepted production style.','This export is not registered in the device care player. No approval or production eligibility is granted.'];
content.title=content.personalizedTitle;
for(const scene of content.scenes){
 scene.authoring=scene.authoring.replaceAll('[Name]',friend.name);
 for(const line of scene.dialogue)line.text=line.text.replaceAll('[Name]',friend.name);
}
content.sourceSha256 = sha(Buffer.from(JSON.stringify(content.scenes)));
content.sourceDigestScope = 'JSON.stringify of the twelve revised scene objects, not the parent canonical text';
// Timed caption/visual cues. Quiet demonstrations have no subtitle instruction.
const scene = (order,title,duration,cues) => ({order,sceneId:`expanded_${String(order).padStart(2,'0')}`,title,duration,cues});
const sequence = [
 scene(2,'A knot can happen',18,[[0,4,'Yimma','Our seed is ready. Let’s get comfortable, too.'],[4,10,'Friend','My hair catches here. I would like it to feel comfortable.'],[10,18,'Yimma','A knot can happen. We can take our time. The spaceship can wait.']]),
 scene(3,'Why gentle brushing helps',20,[[0,12,'Yimma',content.scenes[2].dialogue[0].text],[12,20,'Yimma',content.scenes[2].dialogue[1].text]]),
 scene(4,'Handle and bristles',26,[[0,4,'Yimma','Here’s our hairbrush.'],[4,10,'Yimma','This is the handle. It’s the part we hold.'],[10,17,'Yimma','These are the bristles. They help untangle the hair.'],[17,21,'Yimma','If your brush is nearby, you can look at its handle.','Here is the handle again.']]),
 scene(5,'Offer, agree, take, release',28,[[0,5,'Yimma','Would you like to hold it?'],[5,8,'Friend','Yes.'],[12,20,'Yimma','Wrap your fingers around the handle. Let your thumb rest around it, too.'],[20,24,'Yimma','A steady hold. Your hand can stay comfortable.']]),
 scene(6,'Permission, support, gentle stroke',40,[[0,5,'Yimma','Would you like some help with the knot?'],[5,8,'Friend','Help, please.'],[11,17,'Yimma','We’ll begin near the ends of this little section.'],[27,33,'Yimma','Bristles into the hair. Gently toward the ends.']]),
 scene(7,'Catch, stop, clear, ask, help',44,[[4,7,'Friend','It’s stuck.'],[7,10,'Yimma','Pause. No pulling.'],[11,17,'Yimma','You can ask for help. You can take a break.'],[17,21,'Friend','Help, please.'],[29,34,'Yimma','Little movements. We can stop whenever we need.']]),
 scene(8,'Easier movement, more comfortable',40,[[0,7,'Yimma',content.scenes[7].dialogue[0].text],[17,21,'Yimma','Then another small section.'],[29,35,'Friend',content.scenes[7].dialogue[2].text],[35,40,'Yimma',content.scenes[7].dialogue[3].text]])
];
for(const scene of sequence)for(const cue of scene.cues)if(cue[2]==='Friend')cue[2]=friend.name;
let offset=0; for(const s of sequence){s.start=offset;offset+=s.duration;} 
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'reviewable-script-v3.json'),JSON.stringify(content,null,2)+'\n');
const reviewText=[`# Yimma and ${friend.name}: Moon Garden — review script v3`,'',
 'UNAPPROVED. New content version; no v1/v6 approval transfers. Only scenes 2, 3 and 8 revise explanation/context. Scenes 1 and 9–12 retain the adventure; participation variants remain explicit.','',
 'The visual scenes 2–8 review runs 3:36 and is silent/captioned. Full twelve-scene narration and temporal synchronization remain unverified. The named character is a fictional illustrated friend, not a claimed learner likeness.','',
 ...content.scenes.map(s=>({...s,authoring:s.authoring.replaceAll('[Name]',friend.name)})).flatMap(s=>[`## Scene ${s.order}: ${s.title}${[2,3,8].includes(s.order)?' — revised':''}`,'',s.authoring,''])];
fs.writeFileSync(path.join(out,'reviewable-script-v3.md'),reviewText.join('\n'));
fs.writeFileSync(path.join(out,'sequence.json'),JSON.stringify({version:3,fictionalFriend:friend,selectedProfileId:profile.id,synthetic:profile.synthetic,approval:false,productionEligible:false,duration:offset,scenes:sequence},null,2)+'\n');
let html=fs.readFileSync(path.join(root,'scripts/expanded-teaching-review-template.html'),'utf8');
const yimma=fs.readFileSync(path.join(root,'assets/mascot/canonical/front.png'));
html=html.replaceAll('__FRIEND_LABEL__',htmlEscape(friend.name)).replace('__FRIEND__',scriptJson(friend)).replace('__SEQUENCE__',scriptJson(sequence)).replace('__YIMMA__',`data:image/png;base64,${yimma.toString('base64')}`);
fs.writeFileSync(path.join(out,'inspect-sequence.html'),html);
const manifest={kind:'AuthoredContinuous2DTeachingReview',version:3,fictionalFriend:friend,selectedProfileId:profile.id,synthetic:profile.synthetic,approval:false,productionEligible:false,deviceIntegrated:false,providerCalls:0,audio:'Silent visual review with timed dialogue captions; existing device voice settings untouched',durationSeconds:offset,scenes:sequence.map(s=>s.sceneId),lineage:{yimma:'Canonical front image, unchanged embedded pixels; new unapproved vector demonstration arm',friendAndHelper:'New locally authored vector figures, not learner likenesses',brush:'New native side view; anatomy/style requires review',hair:'Continuous native strand geometry; crossing diminishes during actual passes, not a still swap'},preservedInputs:before,sourceYimmaSha256:sha(yimma),outputs:{}};
for(const f of ['inspect-sequence.html','reviewable-script-v3.json','reviewable-script-v3.md','sequence.json'])manifest.outputs[f]=sha(fs.readFileSync(path.join(out,f)));
for(const [p,h] of Object.entries(before))if(sha(fs.readFileSync(path.join(root,p)))!==h)throw Error('Preserved input changed: '+p);
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Wrote isolated scenes 2–8 review, ${offset}s; protected inputs unchanged.`);
