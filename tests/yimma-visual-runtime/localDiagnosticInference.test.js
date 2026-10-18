"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  assertSingleInferenceAllowed,
  executionSpecificationHash,
  isDiagnosticPathExcludedFromProduction,
  validateDiagnosticRequest,
} = require("../../lib/yimma-visual-runtime/localDiagnosticInference");

const root = path.resolve(__dirname, "..", "..");
const request = JSON.parse(fs.readFileSync(path.join(root, "data", "local-visual-runtime", "sd15_diagnostic_inference_request_v1.json"), "utf8"));

function run() {
  assert.deepStrictEqual(validateDiagnosticRequest(request), { valid: true, errors: [] });
  assert.strictEqual(isDiagnosticPathExcludedFromProduction("data/local-visual-runtime/diagnostics/sd15_openvino_6_4h/diagnostic_output.png"), true);
  assert.strictEqual(isDiagnosticPathExcludedFromProduction("assets/lesson-scenes/example.png"), false);
  assert.ok(fs.readFileSync(path.join(root, ".gitignore"), "utf8").includes("data/local-visual-runtime/diagnostics/"));

  const registryBuilder = fs.readFileSync(path.join(root, "scripts", "build-yimma-asset-registry.js"), "utf8");
  assert.ok(registryBuilder.includes('"assets/mascot"'));
  assert.ok(!registryBuilder.includes("data/local-visual-runtime/diagnostics"));
  assert.strictEqual(request.productionEligible, false);
  assert.strictEqual(request.yimmaAsset, false);
  assert.strictEqual(request.candidateFrame, false);
  assert.ok(Object.values(request.productionLocks).every((value) => value === false));
  assert.ok(!JSON.stringify(request).toLowerCase().includes("brush_hair"));
  assert.ok(!JSON.stringify(request).toLowerCase().includes("visualscenespecification"));
  const harness = fs.readFileSync(path.join(root, "python", "local-visual-runtime", "run_sd15_diagnostic_inference.py"), "utf8");
  assert.ok(harness.includes("local_files_only=True"));
  assert.ok(!harness.toLowerCase().includes("openai"));
  assert.ok(!harness.includes("VisualSceneSpecification"));
  assert.ok(!harness.includes("VisualSynthesisConditioningPackage"));

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-local-diagnostic-"));
  const executionPath = path.join(dir, "execution.json");
  const outputPath = path.join(dir, "output.png");
  assert.doesNotThrow(() => assertSingleInferenceAllowed(executionPath, outputPath, request));
  fs.writeFileSync(executionPath, JSON.stringify({ executionSpecificationHash: executionSpecificationHash(request), diagnosticLocalGenerationCount: 1 }));
  assert.throws(() => assertSingleInferenceAllowed(executionPath, outputPath, request), /ALREADY_EXECUTED/);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("Local diagnostic inference tests PASS");
}

if (require.main === module) run();

module.exports = { run };
