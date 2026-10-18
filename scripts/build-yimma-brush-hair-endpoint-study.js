"use strict";

// Isolated visual study only. Does not write registries, approvals or runtime files.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
const ROOT = path.resolve(__dirname, "..");
const revision = process.argv.includes("--front-arm") ? "v1" : "v2";
const OUT = path.join(ROOT, `data/motion-assets/previews/yimma_brush_hair_endpoint_study_${revision}`);
const sources = {
  identity: ["assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png", "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"],
  body: ["assets/mascot/canonical/front.png", "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382"],
  arm: ["assets/mascot/poses/mascot_pose_brush_hair_v1.png", "86d99cb254ad4e4f886648c5fd5d27a67c5b99bc11b4b4124cba9ee826f3b60e"],
  brush: ["assets/environments/hygiene/object_hair_brush_v2.png", "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819"],
};
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const svg = content => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">${content}</svg>`);
const uri = bytes => `data:image/png;base64,${bytes.toString("base64")}`;
const img = bytes => `<image width="1024" height="1024" href="${uri(bytes)}"/>`;
async function mask(bytes, shape) {
  return sharp(bytes).composite([{input:svg(shape),blend:"dest-in"}]).png().toBuffer();
}
async function main() {
  if (fs.existsSync(OUT)) throw new Error("Study output already exists; do not overwrite review material");
  const input = {};
  for (const [key,[file,expected]] of Object.entries(sources)) {
    input[key] = fs.readFileSync(path.join(ROOT,file));
    if (hash(input[key]) !== expected) throw new Error(`Source hash mismatch: ${file}`);
  }
  // Remove only the hanging arm silhouette; retain canonical face/frill/body pixels.
  const body = await mask(input.body, '<path fill="white" fill-rule="evenodd" d="M0 0H1024V1024H0Z M280 635L380 635L394 671L390 722L383 816L280 816Z"/>');
  // Raised limb from the existing approved pose. No invented skin or anatomy.
  const arm = await mask(input.arm, '<path fill="white" d="M243 460 Q265 451 279 478 L302 533 Q335 581 393 617 L417 673 L377 699 Q342 654 310 626 Q271 584 251 535 L222 517 L215 491 Z"/>');
  // Preserve only visible fingers, not the old brush handle behind them.
  const fingers = await mask(input.arm, '<path fill="white" d="M244 462 Q255 458 260 468 Q259 477 246 477 L241 479 Q252 475 255 484 Q253 491 238 491 Q249 489 249 498 Q246 505 232 502 Q241 504 241 511 Q233 518 222 511 L218 500 L225 483 Z"/>');
  fs.mkdirSync(OUT,{recursive:true});
  for (const [name,bytes] of Object.entries({body_base:body,raised_arm:arm,fingers_front:fingers})) fs.writeFileSync(path.join(OUT,`${name}.png`),bytes);
  const poses = [{name:"start",angle:0},{name:"end",angle:-12}];
  for (const pose of poses) {
    const transform = `translate(390 650) rotate(${pose.angle}) translate(-390 -650)`;
    const rear = `<g transform="${transform}">${img(arm)}</g>`;
    const front = `<g transform="${transform}"><g transform="translate(247 491) rotate(18) scale(0.20) translate(-512 -780)">${img(input.brush)}</g>${img(fingers)}</g>`;
    // Arm behind fixed body; fingers and brush in front of the fixed head/frills.
    const frame = svg(`<rect width="1024" height="1024" fill="#edf5f4"/>${rear}${img(body)}${revision === "v1" ? rear : ""}${front}`);
    await sharp(frame).png().toFile(path.join(OUT,`${pose.name}.png`));
  }
  const panels = [];
  for (const [i,pose] of poses.entries()) {
    const bytes=fs.readFileSync(path.join(OUT,`${pose.name}.png`));
    panels.push({input:await sharp(bytes).resize(512,512).toBuffer(),left:i*512,top:64});
    panels.push({input:await sharp(bytes).extract({left:160,top:330,width:300,height:380}).resize(360,456).toBuffer(),left:i*512+76,top:616});
  }
  const labels=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1140"><rect width="1024" height="1140" fill="#ffffff"/><g font-family="sans-serif" fill="#233b43"><text x="24" y="28" font-size="20">YIMMA / LOCAL ENDPOINT STUDY — NOT VISUALLY APPROVED</text><text x="24" y="54" font-size="16">START</text><text x="536" y="54" font-size="16">END / 12-degree shoulder sweep</text><text x="24" y="604" font-size="17">Grip + frill detail</text><text x="536" y="604" font-size="17">Grip + frill detail</text><text x="24" y="1110" font-size="17">Source-derived cutouts only. No repainting. Static studies, not video.</text></g></svg>');
  await sharp(labels).composite(panels).png().toFile(path.join(OUT,"endpoint_review_sheet.png"));
  for(const [key,[file,expected]] of Object.entries(sources)) if(hash(fs.readFileSync(path.join(ROOT,file)))!==expected) throw new Error(`Source changed: ${key}`);
  fs.writeFileSync(path.join(OUT,"study_manifest.json"),JSON.stringify({kind:"YimmaBrushHairEndpointStudy",revision,productionEligible:false,visualApproval:false,sources,poses,method:"Source-derived masks; rigid shoulder rotation; separate approved brush scaled 0.20 and rotated 18 degrees; finger occlusion; no repainting",videoProduced:false},null,2)+"\n");
  console.log(OUT);
}
main().catch(error=>{console.error(error);process.exitCode=1;});
