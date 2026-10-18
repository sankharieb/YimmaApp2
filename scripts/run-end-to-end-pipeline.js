"use strict";

const { createPipelineOrchestrator } = require("../lib/yimma-os/pipelineOrchestrator");

try {
  const orchestrator = createPipelineOrchestrator({
    pipelineContext: {
      childId: "pipeline_harness_child",
      requestedSkill: "brush_hair",
    },
  });
  const result = orchestrator.runPipeline();
  console.log("Yimma OS pipeline PASS");
  console.log(`Run ID: ${result.runId}`);
  console.log(`Artifacts stored: ${result.summary.storedArtifacts.join(", ")}`);
  console.log(`Validations: ${result.trace.metrics.validationCount}`);
  console.log(`Contracts produced: ${result.trace.metrics.contractsProduced}`);
  console.log(`Peak heap bytes: ${result.trace.metrics.peakHeapUsedBytes}`);
} catch (error) {
  console.error("Yimma OS pipeline FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}
