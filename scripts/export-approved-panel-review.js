"use strict";
const fs=require('fs'),path=require('path');const {createApprovedBrushPanelsReview}=require('../lib/care-episodes/approvedBrushPanelsReview');
const out=path.resolve(__dirname,'../data/care-episodes/brush-panel-integration-review-v4');fs.mkdirSync(out,{recursive:true});
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const packet=require('../data/care-episodes/illustrated-brush-review-v3/illustrations.json');
const lib=require('../data/care-episodes/brush-panel-library-v1/catalog.json');
let body='';
for(const i of [0,1]){
 const review=createApprovedBrushPanelsReview(i);const e=review.episode;
 const old=e.scenes.map(s=>s.panelIds||[]);body+=`<section><h2>${i?'B — Sam, optional participation':'A — Alex, watching only'}</h2><p>Unapproved content v4. Fictional demonstration is right-handed; learner handedness remains unknown. No archive release.</p><pre>${escape(e.releaseBlockers.join('\n'))}</pre>`;
 for(let n=0;n<e.scenes.length;n++){
  const scene=e.scenes[n];body+=`<article><h3>${n+1}. ${escape(scene.title)}</h3><p>${escape(review.gaps[n])}</p>`;
  const ids=scene.panelIds||[];
  if(ids.length){scene.dialogueTurns.forEach((turn,t)=>{const id=ids[t],asset=lib.assets[id];body+=`<figure><img src="../brush-panel-library-v1/${asset.file}" alt="${id}"><figcaption>${id} · ${escape(turn.text)}<br>Quiet after: ${(scene.narration.segments[t].quietAfterMs||0)/1000}s</figcaption></figure>`;});}
  else body+=`<p>Existing adventure/tool illustrations retained.</p><p>${escape(scene.dialogue)}</p>`;
  body+=`<p>Scene quiet after actual narration: ${scene.processingPauseMs/1000}s.</p></article>`;
 }
 body+='</section>';fs.writeFileSync(path.join(out,i?'episode-B.json':'episode-A.json'),JSON.stringify(e,null,2));
 fs.writeFileSync(path.join(out,i?'panel-bindings-B.json':'panel-bindings-A.json'),JSON.stringify(Object.fromEntries(e.scenes.map((s,n)=>[s.sceneId,{panelIds:old[n],fallbackExistingIllustration:!old[n].length,turns:s.dialogueTurns,quietAfterMs:s.narration.segments?.map(t=>t.quietAfterMs||0),processingPauseMs:s.processingPauseMs}])),null,2));
}
body+='<h2>Withheld artwork — retained for caregiver review</h2><p>P4 has shorter hair. R1/R2 must not appear as an instant success after S6 permission. T2-left lacks matching left action plates. T5 is a different grip pose. No approval is removed.</p>';
for(const id of ['P4','R1','R2','T2-left','T5'])body+=`<figure><img src="../brush-panel-library-v1/${lib.assets[id].file}"><figcaption>${id}: not in the continuous v4 story</figcaption></figure>`;
fs.writeFileSync(path.join(out,'review.html'),`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>YIMMA imported panel integration v4</title><style>body{font:17px/1.5 system-ui;color:#eef5ff;background:#142c46;max-width:1050px;margin:auto;padding:24px}article{padding:18px;margin:20px 0;background:#203f62;border-radius:12px}figure{display:inline-block;width:290px;vertical-align:top;margin:12px}img{width:100%;height:440px;object-fit:contain}pre{white-space:pre-wrap}</style><h1>Continuous illustrated story — new unapproved v4</h1><p>Imported 17 approved PNGs and 3 reuse candidates; exact hashes preserved. Artwork approval is separate from dialogue, episode and child-release approval. These are static positions, not motion.</p><p>Motorola verification pending: ADB reports no connected devices. This HTML is an inspection package, not a device result.</p>${body}`);
console.log('Exported inspectable A/B v4 story, exact turn bindings, quiet intervals and withheld-panel gallery.');
