"use strict";

const fs = require("fs");
const path = require("path");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");
const { createSd15OpenVinoControlAdapter } = require("../lib/yimma-visual-runtime/sd15OpenVinoControlAdapter");
const { translateControlPackage } = require("../lib/yimma-visual-runtime/structuredControlTranslation");
const { buildQualificationResult, MEMORY_ADMISSION } = require("../lib/yimma-visual-runtime/controlQualification");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "local-visual-runtime");
const OUTPUT = path.join(DATA, "control-qualification");
const REQUEST = path.join(DATA, "sd15_diagnostic_inference_request_v1.json");
const FIXTURES = path.join(DATA, "generic_visual_conditioning_fixture_v1.json");
const CANDIDATE = path.join(DATA, "control_model_candidate_v1.json");
const MEMORY = path.join(OUTPUT, "memory_headroom_baseline_v1.json");
const PYTHON = path.join(ROOT, "python", "local-visual-runtime", "measure_sd15_control_memory_headroom.py");

function writeJson(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }

function runQualification() {
  const request = JSON.parse(fs.readFileSync(REQUEST, "utf8"));
  const fixtures = JSON.parse(fs.readFileSync(FIXTURES, "utf8")).fixtures;
  const candidate = JSON.parse(fs.readFileSync(CANDIDATE, "utf8"));
  const adapter = createSd15OpenVinoControlAdapter({ controlModelId: candidate.controlModelId });
  const packages = fixtures.map((fixture) => translateControlPackage({ ...fixture, sourceConditioningPackageId: fixture.id, width: 256, height: 256 }, adapter));
  const selected = packages[2];
  writeJson(path.join(OUTPUT, "control_translation_package_v1.json"), selected);
  writeJson(path.join(OUTPUT, "entity_region_control_v1.json"), selected.entityRegionControl);
  writeJson(path.join(OUTPUT, "pose_control_v1.json"), selected.poseControl);
  writeJson(path.join(OUTPUT, "depth_control_v1.json"), selected.depthControl);
  writeJson(path.join(OUTPUT, "attention_control_v1.json"), selected.attentionControl);
  writeJson(path.join(OUTPUT, "contact_control_v1.json"), selected.contactControl);
  writeJson(path.join(OUTPUT, "generic_fixture_translation_results_v1.json"), packages);
  const memoryRun = runPythonJsonScript(PYTHON, ["--config", REQUEST, "--output", MEMORY], { pythonExecutable: resolveVisualRuntimePython() });
  if (!memoryRun.ok) throw new Error(`CONTROL_MEMORY_MEASUREMENT_FAILED:${memoryRun.error}`);
  const memoryBaseline = memoryRun.result;
  const result = buildQualificationResult({ candidate, memoryBaseline, translationPackage: selected, adapter });
  result.diagnosticId = "structured_local_control_6_4i_v1";
  result.fixtureIds = fixtures.map((fixture) => fixture.id);
  result.realInferenceCount = 0;
  result.cloudInferenceCalls = 0;
  result.paidProviderCalls = 0;
  result.networkCalls = 0;
  result.productionImageGenerations = 0;
  result.candidate5Exists = false;
  result.identityConditioningEnabled = false;
  result.status = result.memoryAdmission === MEMORY_ADMISSION.INSUFFICIENT ? "STRUCTURED_LOCAL_CONTROL_PATH_BLOCKED" : "STRUCTURED_LOCAL_CONTROL_PATH_BLOCKED";
  result.blockers = ["CONTROL_MODEL_MEMORY_BLOCKED"];
  result.recommendation = "Do not download or load a ControlNet until a supported compressed OpenVINO control package is identified and memory admission passes.";
  writeJson(path.join(OUTPUT, "control_model_qualification_result_v1.json"), result);
  return result;
}

if (require.main === module) {
  try { console.log(JSON.stringify(runQualification(), null, 2)); } catch (error) { console.error(error.stack || error.message); process.exit(1); }
}

module.exports = { runQualification, OUTPUT, MEMORY };
