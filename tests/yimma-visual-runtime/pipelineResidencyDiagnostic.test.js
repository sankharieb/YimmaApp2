"use strict";

const assert = require("assert");
const {
  MEMORY_HEADROOM,
  PROCESS_SURVIVAL,
  classifyResidencyMemory,
  classifyProcessSurvival,
  createPipelineResidencyDiagnosticResult,
  classifyPipelineDiagnostic,
} = require("../../lib/yimma-visual-runtime");

function run() {
  assert.strictEqual(classifyResidencyMemory(3 * 1024 ** 3), MEMORY_HEADROOM.NORMAL);
  assert.strictEqual(classifyResidencyMemory(1536 * 1024 ** 2), MEMORY_HEADROOM.LOW);
  assert.strictEqual(classifyResidencyMemory(512 * 1024 ** 2), MEMORY_HEADROOM.CRITICAL);
  assert.strictEqual(classifyResidencyMemory("unknown"), MEMORY_HEADROOM.NOT_AVAILABLE);

  assert.strictEqual(classifyProcessSurvival({ exitCode: 0, finalJsonWritten: true }), PROCESS_SURVIVAL.NORMAL_EXIT);
  assert.strictEqual(classifyProcessSurvival({ exitCode: 1, finalJsonWritten: true, pythonException: true }), PROCESS_SURVIVAL.PYTHON_EXCEPTION);
  assert.strictEqual(classifyProcessSurvival({ exitCode: null, finalJsonWritten: false }), PROCESS_SURVIVAL.NATIVE_PROCESS_TERMINATION);
  assert.strictEqual(classifyProcessSurvival({ exitCode: null, finalJsonWritten: false, timedOut: true }), PROCESS_SURVIVAL.TIMEOUT);

  const result = createPipelineResidencyDiagnosticResult({ backend: "test", device: "GPU" });
  assert.strictEqual(result.diagnosticInferenceEnabled, false);
  assert.strictEqual(result.productionExecutionEnabled, false);
  assert.strictEqual(result.allComponentsResident, false);

  const constructionFailure = classifyPipelineDiagnostic({ processSurvival: PROCESS_SURVIVAL.NATIVE_PROCESS_TERMINATION, firstFailedStage: "PIPELINE_CONSTRUCTION_STARTED" });
  assert.strictEqual(constructionFailure.classification, "PIPELINE_CONSTRUCTION_NATIVE_TERMINATION");
  const ready = classifyPipelineDiagnostic({ allComponentsResident: true, pipelineConstructed: true, pipelineCompileReady: true });
  assert.strictEqual(ready.classification, "NO_FAILURE_REPRODUCED");
  console.log("Pipeline residency diagnostic tests PASS");
}

if (require.main === module) {
  run();
}

module.exports = { run };
