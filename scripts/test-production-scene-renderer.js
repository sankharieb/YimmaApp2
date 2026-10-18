"use strict";

const { runRequestValidationTests } = require("../tests/production-scene-renderer/request-validation.test");
const { runResultValidationTests } = require("../tests/production-scene-renderer/result-validation.test");
const { runReferenceValidationTests } = require("../tests/production-scene-renderer/reference-validation.test");
const { runTeachingActionTests } = require("../tests/production-scene-renderer/teaching-action-model.test");
const { runSceneContinuityTests } = require("../tests/production-scene-renderer/scene-continuity.test");
const { runBrushHairRenderContractTests } = require("../tests/production-scene-renderer/brush-hair-render-contract.test");
const { runProductionSceneReferenceResolverTests } = require("../tests/production-scene-renderer/production-scene-reference-resolver.test");
const { runProductionSceneRendererServiceTests } = require("../tests/production-scene-renderer/production-scene-renderer-service.test");
const { runLearnerReferenceReadinessTests } = require("../tests/production-scene-renderer/learner-reference-readiness.test");
const { runProductionSceneOpenAiAdapterTests } = require("../tests/production-scene-renderer/production-scene-openai-adapter.test");
const { runProductionVisualQualityTests } = require("../tests/production-scene-renderer/production-visual-quality.test");
const { runCanonicalCharacterLockTests } = require("../tests/production-scene-renderer/canonical-character-lock.test");
const { runCharacterPreservationArchitectureTests } = require("../tests/production-scene-renderer/character-preservation-architecture.test");
const { runCharacterPreservationAdapterTests } = require("../tests/production-scene-renderer/character-preservation-adapter.test");
const { runProductionMotionBlueprintTests } = require("../tests/production-motion/motion-blueprint.test");

async function runProductionSceneRendererTests() {
  runRequestValidationTests();
  runResultValidationTests();
  runReferenceValidationTests();
  runTeachingActionTests();
  runSceneContinuityTests();
  runBrushHairRenderContractTests();
  runProductionSceneReferenceResolverTests();
  await runProductionSceneRendererServiceTests();
  runLearnerReferenceReadinessTests();
  await runProductionSceneOpenAiAdapterTests();
  runProductionVisualQualityTests();
  runCanonicalCharacterLockTests();
  runCharacterPreservationArchitectureTests();
  await runCharacterPreservationAdapterTests();
  runProductionMotionBlueprintTests();
}

runProductionSceneRendererTests()
  .then(() => console.log("Production scene renderer contract tests PASS"))
  .catch((error) => {
    console.error("Production scene renderer contract tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });

module.exports = { runProductionSceneRendererTests };
