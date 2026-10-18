"use strict";

const { spawnSync } = require("child_process");
const path = require("path");

const root = path.resolve(__dirname, "..");

const commands = [
  ["node", ["scripts/test-knowledge-graph.js"]],
  ["node", ["scripts/test-knowledge-graph-service.js"]],
  ["node", ["scripts/test-adaptive-learning.js"]],
  ["node", ["scripts/test-adaptive-learning-evidence.js"]],
  ["node", ["scripts/test-adaptive-learning-derivation.js"]],
  ["node", ["scripts/test-adaptive-learning-scaffolding.js"]],
  ["node", ["scripts/test-adaptive-learning-strategy.js"]],
  ["node", ["scripts/test-adaptive-learning-mastery.js"]],
  ["node", ["scripts/test-adaptive-learning-orchestrator.js"]],
  ["node", ["scripts/test-adaptive-learning-planning.js"]],
  ["node", ["scripts/test-adaptive-learning-lesson-bridge.js"]],
  ["node", ["scripts/test-adaptive-learning-lesson-blueprint-compat.js"]],
  ["node", ["scripts/test-adaptive-learning-shadow.js"]],
  ["node", ["scripts/test-adaptive-learning-product-evaluation.js"]],
  ["node", ["scripts/test-adaptive-learning-concept-graph.js"]],
  ["node", ["scripts/test-adaptive-learning-interaction-design.js"]],
  ["node", ["scripts/test-brush-hair-interactive-pilot.js"]],
  ["node", ["scripts/test-yimma-narration-reliability.js"]],
  ["node", ["scripts/test-development-brain.js"]],
  ["node", ["scripts/test-growth-brain.js"]],
  ["node", ["scripts/test-lesson-brain.js"]],
  ["node", ["scripts/test-lesson-composer.js"]],
  ["node", ["scripts/test-performance-blueprint.js"]],
  ["node", ["scripts/test-learning-episode-timeline.js"]],
  ["node", ["tests/instructional-models/yimma-led-teaching-episode.test.js"]],
  ["node", ["scripts/test-motion-assets.js"]],
  ["node", ["scripts/test-experience-brain.js"]],
  ["node", ["scripts/test-director-brain.js"]],
  ["node", ["scripts/test-character-brain.js"]],
  ["node", ["scripts/test-character-library.js"]],
  ["node", ["scripts/test-yimma-character-engine.js"]],
  ["node", ["scripts/test-motion-brain.js"]],
  ["node", ["scripts/test-shadow-pipeline.js"]],
  ["node", ["scripts/test-production-readiness.js"]],
  ["node", ["scripts/test-native-production-frame-engine.js"]],
  ["node", ["scripts/test-production-scene-renderer.js"]],
  ["node", ["scripts/test-lesson-production.js"]],
  ["node", ["scripts/test-quality-gate.js"]],
  ["node", ["scripts/test-human-review.js"]],
  ["node", ["scripts/test-render-brain.js"]],
  ["node", ["scripts/test-visual-synthesis.js"]],
  ["node", ["scripts/test-visual-synthesis-conditioning.js"]],
  ["node", ["scripts/test-yimma-visual-runtime.js"]],
  ["node", ["scripts/test-pipeline-residency.js"]],
  ["node", ["scripts/test-launch-reproduction.js"]],
  ["node", ["scripts/test-local-diagnostic-inference.js"]],
  ["node", ["scripts/test-structured-local-control.js"]],
  ["node", ["scripts/test-compressed-structural-control.js"]],
  ["node", ["scripts/test-structural-control-execution-path.js"]],
  ["node", ["scripts/test-control-runtime-probe.js"]],
  ["node", ["scripts/test-structural-pose-ab.js"]],
  ["node", ["scripts/test-fresh-process-structural-pose-ab.js"]],
  ["node", ["scripts/test-identity-conditioning.js"]],
  ["node", ["scripts/test-identity-fidelity-calibration.js"]],
  ["node", ["scripts/test-lora-identity-conditioning.js"]],
  ["node", ["scripts/test-lora-training-feasibility.js"]],
  ["node", ["scripts/test-lora-training-graph.js"]],
  ["node", ["scripts/test-direct-reference-identity.js"]],
  ["node", ["scripts/test-yimma-identity-training-package.js"]],
  ["node", ["scripts/test-yimma-identity-dataset-review.js"]],
  ["node", ["scripts/test-yimma-identity-human-review-packet.js"]],
  ["node", ["tests/yimma-os/pipeline.test.js"]],
  ["node", ["scripts/test-mission-runtime.js"]],
  ["node", ["scripts/test-provider-manager.js"]],
  ["node", ["scripts/test-provider-adapters.js"]],
  ["node", ["scripts/test-yimma-os-api.js"]],
  ["node", ["tests/lesson-player/create-lesson-flow.test.js"]],
  ["node", ["tests/lesson-player/yimma-narration-controller.test.js"]],
  ["node", ["tests/lesson-player/yimma-lesson-playback-controller.test.js"]],
  ["node", ["tests/lesson-player/yimma-cartoon-playback.test.js"]],
  ["node", ["scripts/test-yimma-certification.js"]],
];

for (const [command, args] of commands) {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: false,
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}
