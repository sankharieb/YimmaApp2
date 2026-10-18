"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

function artifactContent(value) { return `${JSON.stringify(value, null, 2)}\n`; }
function sha256(content) { return crypto.createHash("sha256").update(content).digest("hex"); }

function writeArtifact(projectRoot, relativePath, value) {
  const filePath = path.resolve(projectRoot, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const content = artifactContent(value);
  fs.writeFileSync(filePath, content, "utf8");
  return { path: relativePath.replace(/\\/g, "/"), sha256: sha256(content), bytes: Buffer.byteLength(content) };
}

function persistShadowLessonArtifacts(result, options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const lessonKey = options.lessonKey;
  const root = path.posix.join("data/shadow-pipeline", lessonKey);
  const artifacts = [];
  const manifest = {
    contractName: result.contractName,
    schemaVersion: result.schemaVersion,
    lessonId: result.lessonId,
    skillId: result.skillId,
    pipelineVersion: result.pipelineVersion,
    lessonBrainEvidence: result.lessonBrainEvidence,
    validation: result.validation,
    lessonContinuitySummary: result.lessonContinuitySummary,
    characterContinuitySummary: result.characterContinuitySummary,
    learnerContinuitySummary: result.learnerContinuitySummary,
    objectContinuitySummary: result.objectContinuitySummary,
    environmentContinuitySummary: result.environmentContinuitySummary,
    teachingProgressionSummary: result.teachingProgressionSummary,
    executionCounts: result.executionCounts,
    artifactLineage: result.artifactLineage,
  };
  artifacts.push(writeArtifact(projectRoot, path.posix.join(root, "lesson_manifest.json"), manifest));
  for (const scene of result.scenes) {
    const sceneRoot = path.posix.join(root, `scene_${String(scene.sceneIndex).padStart(2, "0")}`);
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "lesson_step.json"), scene.lessonStep));
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "teaching_action.json"), scene.teachingAction));
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "motion_plan.json"), scene.motionPlan));
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "character_layer.json"), scene.characterLayer));
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "visual_direction.json"), scene.visualDirection));
    artifacts.push(writeArtifact(projectRoot, path.posix.join(sceneRoot, "production_blueprint.json"), scene.productionBlueprint));
  }
  return artifacts;
}

function hashArtifactSet(artifacts) {
  const canonical = artifacts.map(({ path: artifactPath, sha256: digest }) => `${artifactPath}:${digest}`).sort().join("\n");
  return sha256(canonical);
}

module.exports = { artifactContent, sha256, writeArtifact, persistShadowLessonArtifacts, hashArtifactSet };
