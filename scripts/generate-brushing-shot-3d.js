"use strict";
const fs = require("fs"), path = require("path");
const { SETTINGS, PROMPT, inspectInput, createSingleBrushingShotClient, validateMp4, assertFfmpegAvailable } = require("../lib/provider-adapters/runway/singleBrushingShot");
const ROOT = path.resolve(__dirname,"..");
async function main() {
  const args = process.argv.slice(2);
  const allowed = new Set(["--input", "--input-sha256", "--allow-paid-generation", "--resume"]);
  const opts = {};
  for(let i=0;i<args.length;i++) {
    if(!allowed.has(args[i]) || opts[args[i]] !== undefined) throw new Error("UNKNOWN_OR_DUPLICATE_ARGUMENT");
    const k=args[i]; opts[k]=k==="--allow-paid-generation" ? true : args[++i];
    if(!opts[k] || String(opts[k]).startsWith("--")) throw new Error("ARGUMENT_VALUE_REQUIRED");
  }
  const client = () => createSingleBrushingShotClient({ allowNetwork:true, reviewedInputSha256:opts["--input-sha256"], allowBillableGeneration:opts["--allow-paid-generation"]===true });
  let dir,id;
  const runs = path.join(ROOT,"data/care-episodes/brushing-shot-3d-review-v1/runway-runs");
  if(opts["--resume"]) {
    if(opts["--allow-paid-generation"] || opts["--input"] || opts["--input-sha256"]) throw new Error("RESUME_CANNOT_SUBMIT");
    dir=path.resolve(opts["--resume"]);
    if(!dir.startsWith(runs+path.sep)) throw new Error("RESUME_MUST_BE_EXISTING_PROBE_DIRECTORY");
    id=JSON.parse(fs.readFileSync(path.join(dir,"task.json"))).id;
  } else {
    const inputPath=path.resolve(ROOT,opts["--input"] || "data/care-episodes/brushing-shot-3d-review-v1/start-before-assistance-v1.png");
    const input=await inspectInput(inputPath);
    console.log(JSON.stringify({settings:SETTINGS,input:inputPath,sha256:input.sha256,opaque:input.opaque,
      estimatedCredits:50,estimatedUSD:.50,paidSubmission:opts["--allow-paid-generation"]===true,
      inputWarning:"Review the exact 3D pre-assistance input and contact reference; helper/geometry unapproved. Hash acknowledgement is not canonical or child-facing approval."},null,2));
    if(!opts["--allow-paid-generation"]) return;
    if(opts["--input-sha256"]!==input.sha256) throw new Error("REVIEWED_INPUT_SHA256_REQUIRED");
    if(!input.opaque) throw new Error("INPUT_TRANSPARENCY_REQUIRES_REVIEWED_OPAQUE_COPY");
    if(!process.env.RUNWAYML_API_SECRET) throw new Error("RUNWAYML_API_SECRET_REQUIRED");
    assertFfmpegAvailable();
    // One durable intent per exact image: a restart cannot accidentally buy another clip.
    dir=path.join(runs,input.sha256);
    fs.mkdirSync(runs,{recursive:true});
    fs.mkdirSync(dir); // EEXIST deliberately blocks repeat submissions, including ambiguous failures.
    fs.writeFileSync(path.join(dir,"submission-intent.json"),JSON.stringify({input:inputPath,sha256:input.sha256,
      settings:SETTINGS,prompt:PROMPT,estimatedCredits:50,estimatedUSD:.50,createdAt:new Date().toISOString(),
      visualApproval:false,productionEligible:false},null,2),{flag:"wx"});
    console.log("Submission intent saved. One POST only; never automatically resubmitted.");
    id=await client().submit(input);
    fs.writeFileSync(path.join(dir,"task.json"),JSON.stringify({id}),{flag:"wx"});
    console.log(`Task saved. Resume without generation: node scripts/generate-brushing-shot-3d.js --resume "${dir}"`);
  }
  const final=path.join(dir,"clip.mp4"), partial=path.join(dir,"clip.download.mp4");
  if(fs.existsSync(final)) {
    console.log(JSON.stringify(validateMp4(final,{duration:10,width:960,height:960}))); return;
  }
  if(!fs.existsSync(partial)) {
    const c=client(); const url=await c.wait(id); const bytes=await c.download(url);
    fs.writeFileSync(partial,bytes,{flag:"wx"});
  }
  const validation=validateMp4(partial,{duration:10,width:960,height:960});
  fs.renameSync(partial,final);
  fs.writeFileSync(path.join(dir,"validation.json"),JSON.stringify(validation,null,2),{flag:"wx"});
  console.log(`Saved ${final}. Technical validation passed; VISUAL REVIEW REQUIRED.`);
}
if(require.main===module) main().catch(error=>{
  // Known errors are codes only. Never serialize fetch errors or credential-bearing objects.
  const msg=String(error.message||"");
  console.error(/^[A-Z0-9_]+$/.test(msg)?msg:"PROBE_STOPPED_LOCAL_OR_TRANSPORT_ERROR");process.exitCode=1;
});
module.exports={main};
