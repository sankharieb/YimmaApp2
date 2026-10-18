"use strict";

const { createActionOntologyRepository } = require("../lib/motion-brain/actionOntologyRepository");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");
const { createShadowLessonPipeline } = require("../lib/shadow-pipeline");
const { createProductionLessonReadinessGate, persistReadinessReport } = require("../lib/production-readiness");

function runProductionReadiness(options = {}) {
  const projectRoot = options.projectRoot || process.cwd();
  const pipeline = createShadowLessonPipeline({ projectRoot });
  const ontologyRepository = createActionOntologyRepository({ projectRoot });
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const gate = createProductionLessonReadinessGate({ projectRoot, ontologyRepository, assetRegistry });
  return ["brush_hair", "put_on_shoes"].map((lessonKey) => {
    const lessonDefinition = pipeline.lessonRepository.loadLesson(lessonKey);
    const pipelineResult = pipeline.runLesson(lessonKey);
    const report = gate.evaluate({
      lessonDefinition,
      pipelineResult,
      artifactOrigin: "SHADOW",
      approvedProductionFrames: [],
      productionMediaArtifacts: [],
      evaluatedAt: options.evaluatedAt,
    });
    const reportPath = persistReadinessReport(report, { projectRoot, lessonKey });
    return { lessonKey, reportPath, report };
  });
}

if (require.main === module) {
  try {
    console.log(JSON.stringify({ evaluationVersion: "production_lesson_readiness_v1", results: runProductionReadiness(), runtimeIntegration: false }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = { runProductionReadiness };
