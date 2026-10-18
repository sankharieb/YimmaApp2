"use strict";
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { CONTROL_STATUS, translateControlPackage } = require("../../lib/yimma-visual-runtime/structuredControlTranslation");
const { createSd15OpenVinoControlAdapter } = require("../../lib/yimma-visual-runtime/sd15OpenVinoControlAdapter");
const { MEMORY_ADMISSION, classifyMemoryAdmission, compareDecodedPixels, createAbExecutionSpecification, assertAtMostTwoDiagnosticGenerations } = require("../../lib/yimma-visual-runtime/controlQualification");
const { isDiagnosticPathExcludedFromProduction } = require("../../lib/yimma-visual-runtime/localDiagnosticInference");

const root = path.resolve(__dirname, "..", "..");
const fixtureData = JSON.parse(fs.readFileSync(path.join(root, "data", "local-visual-runtime", "generic_visual_conditioning_fixture_v1.json"), "utf8"));
const request = JSON.parse(fs.readFileSync(path.join(root, "data", "local-visual-runtime", "sd15_diagnostic_inference_request_v1.json"), "utf8"));

function run() {
  assert.strictEqual(classifyMemoryAdmission(1024, 1024, 512), MEMORY_ADMISSION.INSUFFICIENT);
  assert.strictEqual(classifyMemoryAdmission(4000, 1024, 512), MEMORY_ADMISSION.ACCEPTABLE);
  assert.strictEqual(classifyMemoryAdmission("unknown", 1024), MEMORY_ADMISSION.UNKNOWN);
  const adapter = createSd15OpenVinoControlAdapter();
  const packages = fixtureData.fixtures.map((fixture) => translateControlPackage({ ...fixture, width: 256, height: 256 }, adapter));
  assert.strictEqual(packages.length, 3);
  assert.strictEqual(packages[0].deterministicHash, translateControlPackage({ ...fixtureData.fixtures[0], width: 256, height: 256 }, adapter).deterministicHash);
  for (const item of packages) {
    assert.ok(item.entityRegionControl.deterministicHash);
    assert.ok(item.poseControl.deterministicHash);
    assert.ok(item.depthControl.deterministicHash);
    assert.ok(item.attentionControl.deterministicHash);
    assert.ok(item.contactControl.deterministicHash);
    assert.strictEqual(item.identityStatus, CONTROL_STATUS.OUT_OF_SCOPE);
  }
  assert.deepStrictEqual(packages[2].contactControl.entries[0].provenance, ["generic_contact_source"]);
  const base = createAbExecutionSpecification(request, null);
  const controlled = createAbExecutionSpecification(request, packages[0].deterministicHash);
  assert.strictEqual(base.seed, controlled.seed);
  assert.strictEqual(base.prompt, controlled.prompt);
  assert.notStrictEqual(base.deterministicHash, controlled.deterministicHash);
  const difference = compareDecodedPixels(Buffer.from([0, 0, 0, 0]), Buffer.from([0, 1, 0, 0]));
  assert.strictEqual(difference.controlPathActive, true);
  assert.strictEqual(difference.pixelwiseAbsoluteDifferenceCount, 1);
  assert.strictEqual(assertAtMostTwoDiagnosticGenerations([{ kind: "baseline" }, { kind: "controlled" }]), 2);
  assert.throws(() => assertAtMostTwoDiagnosticGenerations([{ kind: "baseline" }, { kind: "controlled" }, { kind: "baseline" }]), /LIMIT_EXCEEDED/);
  assert.ok(!fs.readFileSync(path.join(root, "lib", "yimma-visual-runtime", "structuredControlTranslation.js"), "utf8").match(/brush_hair|scene_03|hairbrush|put_on_shoes|shoe_right/i));
  assert.strictEqual(isDiagnosticPathExcludedFromProduction("data/local-visual-runtime/diagnostics/sd15_openvino_6_4i/baseline_output.png"), true);
  const qualificationScript = fs.readFileSync(path.join(root, "scripts", "qualify-structured-local-control.js"), "utf8");
  assert.ok(!qualificationScript.toLowerCase().includes("openai"));
  assert.ok(!qualificationScript.toLowerCase().includes("leonardo"));
  console.log("Structured local control tests PASS");
}
if (require.main === module) run();
module.exports = { run };
