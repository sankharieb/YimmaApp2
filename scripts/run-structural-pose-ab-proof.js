"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const proof = require("../lib/yimma-visual-runtime/structuralPoseABProof");
const ROOT = path.resolve(__dirname, "..");
const CONTROL_DIR = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const REQUEST = path.join(CONTROL_DIR, "structural_pose_ab_request_v1.json");
const RESULT = path.join(CONTROL_DIR, "structural_pose_ab_result_v1.json");
const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "diagnostics", proof.DIAGNOSTIC_ID);
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
async function run() {
  if (fs.existsSync(RESULT)) {
    const prior = JSON.parse(fs.readFileSync(RESULT, "utf8"));
    if (prior.realLocalGenerationCount > 0) throw new Error("AB_PROOF_ALREADY_COMPLETED_REEXECUTION_REFUSED");
    fs.renameSync(RESULT, path.join(CONTROL_DIR, `structural_pose_ab_preexecution_failure_${Date.now()}.json`));
  }
  const request = proof.createRequest(); proof.writeJson(REQUEST, request); const equivalence = proof.validateSpecs(request);
  const artifact = await proof.createOpenPoseArtifact(ROOT);
  const script = path.join(ROOT, "python", "local-visual-runtime", "run_xpu_structural_pose_ab.py");
  const result = spawnSync(PYTHON, [script, "--request", REQUEST, "--control", artifact.pngPath, "--output-dir", OUTPUT, "--result", RESULT], { cwd: ROOT, encoding: "utf8", shell: false });
  if (result.status !== 0) throw new Error(`STRUCTURAL_POSE_AB_EXECUTION_FAILED:${result.stderr || result.error?.message || "unknown"}`);
  const output = JSON.parse(fs.readFileSync(RESULT, "utf8")); output.executionEquivalence = equivalence; output.controlArtifact = artifact.control; proof.writeJson(RESULT, output); return output;
}
if (require.main === module) run().then((result) => console.log(JSON.stringify(result, null, 2))).catch((error) => { console.error(error.stack || error.message); process.exit(1); });
module.exports = { run, REQUEST, RESULT, OUTPUT };
