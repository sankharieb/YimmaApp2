"use strict";

// Bounded asset study. All writes are new files inside OUT. No approvals or app imports.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "data/motion-assets/previews/yimma_brush_hair_authored_candidate_v1");
const SOURCES = {
  identity: ["assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png", "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"],
  front: ["assets/mascot/canonical/front.png", "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382"],
  brushDesign: ["assets/environments/hygiene/object_hair_brush_v2.png", "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819"],
};
const hash = b => crypto.createHash("sha256").update(b).digest("hex");
const svg = (content,w=1024,h=1024) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${content}</svg>`);
const image = b => `<image width="1024" height="1024" href="data:image/png;base64,${b.toString("base64")}"/>`;
const defs = `<defs>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffe3d2"/><stop offset=".38" stop-color="#f4bdac"/><stop offset=".72" stop-color="#d68c91"/><stop offset="1" stop-color="#9c607c"/></linearGradient>
  <linearGradient id="finger"><stop stop-color="#fff0da"/><stop offset=".48" stop-color="#eeb09d"/><stop offset="1" stop-color="#bd7d86"/></linearGradient>
  <linearGradient id="blue"><stop stop-color="#e2f5f2"/><stop offset=".42" stop-color="#accdd1"/><stop offset="1" stop-color="#6e999f"/></linearGradient>
  <linearGradient id="pink"><stop stop-color="#f3d0d9"/><stop offset="1" stop-color="#bc8baa"/></linearGradient>
</defs>`;
function brush() {
  // NEW candidate side elevation inspired by the approved paddle's palette/design.
  // This is authored artwork, not recovered 3D geometry or an approved alternate view.
  const pins = Array.from({length:10},(_,i)=>{
    const y=-42+i*9, len=17-Math.abs(y)*.1;
    return `<path d="M8 ${y} L${8+len} ${y-2}" stroke="#aa93ba" stroke-width="3.2" stroke-linecap="round"/><circle cx="${8+len}" cy="${y-2}" r="2.3" fill="#c3b1d4"/>`;
  }).join("");
  return `<path d="M-5 42 Q-8 63 -8 100 Q-7 116 2 116 Q12 115 10 99 L6 43Z" fill="url(#blue)" stroke="#8bafb5" stroke-width=".8"/><path d="M-6 44L7 44L7 63L-7 63Z" fill="url(#pink)"/><ellipse cx="-2" cy="0" rx="12" ry="53" fill="url(#blue)" stroke="#8daeb6" stroke-width="1"/><ellipse cx="7" cy="0" rx="5" ry="49" fill="url(#pink)"/>${pins}`;
}
function arm(x,y) {
  // Continuous new silhouette from shoulder to wrist; no source-pose arm cutout.
  const wx=x+1, wy=y+87;
  return `<path d="M403 632 Q354 627 ${wx+55} ${wy+59} Q${wx+22} ${wy+32} ${wx+10} ${wy-4} Q${wx+4} ${wy-14} ${wx-7} ${wy-7} Q${wx-20} ${wy+1} ${wx-13} ${wy+22} Q${wx+1} ${wy+71} ${wx+39} ${wy+99} Q334 697 401 687Z" fill="url(#skin)"/><path d="M${wx-7} ${wy+21} Q${wx+2} ${wy+63} ${wx+40} ${wy+88}" fill="none" stroke="#ffe5cd" stroke-opacity=".45" stroke-width="5" stroke-linecap="round"/><ellipse cx="${wx+1}" cy="${wy}" rx="17" ry="23" fill="url(#skin)"/>`;
}
function fingers(x,y) {
  return `<g transform="translate(${x} ${y+78})"><path d="M8 -10 Q18 -16 20 -7 Q20 1 9 5" fill="url(#finger)"/>${[0,9,18].map((dy,i)=>`<path d="M-12 ${dy} Q-7 ${dy-6} 6 ${dy-2} Q13 ${dy+3} 6 ${dy+7} L-7 ${dy+6} Q-16 ${dy+5} -12 ${dy}Z" fill="url(#finger)" stroke="#bc8185" stroke-width=".5"/>`).join("")}</g>`;
}
async function main() {
  if(fs.existsSync(OUT)) throw new Error("Output exists; preserve previous candidates");
  const source={};
  for(const [key,[file,expected]] of Object.entries(SOURCES)) {
    source[key]=fs.readFileSync(path.join(ROOT,file));
    if(hash(source[key])!==expected) throw new Error(`Source mismatch: ${file}`);
  }
  // Snapshot approval/identity authority files; these are verified read-only after work.
  const authorityFiles=["assets/yimma-studio/asset-registry.json","lib/motion-assets/constants.js"];
  function collect(dir){if(!fs.existsSync(path.join(ROOT,dir)))return;for(const e of fs.readdirSync(path.join(ROOT,dir),{withFileTypes:true})){const p=`${dir}/${e.name}`;if(e.isDirectory())collect(p);else authorityFiles.push(p);}}
  collect("data/human-review");
  const authorityHashes=Object.fromEntries(authorityFiles.map(p=>[p,hash(fs.readFileSync(path.join(ROOT,p)))]));
  fs.mkdirSync(OUT,{recursive:true});
  const write=(name,bytes)=>fs.writeFileSync(path.join(OUT,name),bytes);
  const armRemoval=svg('<path fill="white" fill-rule="evenodd" d="M0 0H1024V1024H0Z M280 635L380 635L394 671L390 722L383 816L280 816Z"/>');
  const base=await sharp(source.front).composite([{input:armRemoval,blend:"dest-in"}]).png().toBuffer();
  write("candidate_body_base.png",base);
  write("candidate_brush_side.svg",svg(`${defs}<g transform="translate(480 420) scale(3)">${brush()}</g>`));
  const poses=[{name:"start",x:182,y:429},{name:"end",x:207,y:484}];
  for(const pose of poses){
    const limb=svg(`${defs}${arm(pose.x,pose.y)}`);
    const hand=svg(`${defs}${fingers(pose.x,pose.y)}`);
    write(`candidate_${pose.name}_arm.svg`,limb);
    write(`candidate_${pose.name}_fingers.svg`,hand);
    const frame=svg(`${defs}<rect width="1024" height="1024" fill="#edf5f4"/>${arm(pose.x,pose.y)}${image(base)}<g transform="translate(${pose.x} ${pose.y})">${brush()}</g>${fingers(pose.x,pose.y)}`);
    const bytes=await sharp(frame).png().toBuffer();
    write(`${pose.name}_full.png`,bytes);
    // A 360 logical-pixel width proxy, not a claim of inspection on the connected phone.
    write(`${pose.name}_phone_360.png`,await sharp(bytes).resize(360,360).png().toBuffer());
  }
  const panels=[];
  for(const [i,p] of poses.entries()){
    const b=fs.readFileSync(path.join(OUT,`${p.name}_full.png`));
    panels.push({input:await sharp(b).resize(512,512).toBuffer(),left:i*512,top:66});
    panels.push({input:await sharp(b).extract({left:140,top:340,width:300,height:380}).resize(360,456).toBuffer(),left:i*512+76,top:615});
  }
  const title=svg('<rect width="1024" height="1130" fill="white"/><g font-family="sans-serif" fill="#233b43"><text x="22" y="28" font-size="20">NEW AUTHORED CANDIDATE / NOT APPROVED / STATIC STUDIES</text><text x="22" y="54" font-size="16">START</text><text x="534" y="54" font-size="16">END / 55 px lower, 25 px inward</text><text x="22" y="600" font-size="16">Grip, contact and shoulder detail</text><text x="534" y="600" font-size="16">Grip, contact and shoulder detail</text><text x="22" y="1110" font-size="16">Canonical head/body pixels + NEW vector limb/grip/brush. No video.</text></g>',1024,1130);
  write("endpoint_review_sheet.png",await sharp(title).composite(panels).png().toBuffer());
  const files=fs.readdirSync(OUT).sort();
  const outputs=Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(path.join(OUT,f)))]));
  for(const [p,h] of Object.entries(authorityHashes))if(hash(fs.readFileSync(path.join(ROOT,p)))!==h)throw new Error(`Authority modified: ${p}`);
  for(const [key,[p,h]] of Object.entries(SOURCES))if(hash(fs.readFileSync(path.join(ROOT,p)))!==h)throw new Error(`Source modified: ${key}`);
  write("candidate_manifest.json",JSON.stringify({kind:"IsolatedAuthoredYimmaBrushHairCandidate",sources:SOURCES,sourceLineage:{body:"Alpha subtraction only from canonical front; no face/frill repaint",armAndFingers:"New locally authored SVG geometry and gradients; not approved Yimma anatomy",brush:"New locally authored side-elevation interpretation of approved paddle design; not a recovered source view"},poses,outputs,authorityHashes,approval:false,productionEligible:false,phoneSizing:"360 logical-pixel proxy only; actual device size not verified",videoProduced:false},null,2)+"\n");
  console.log(`Created ${OUT}; ${Object.keys(authorityHashes).length} authority files verified unchanged`);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
