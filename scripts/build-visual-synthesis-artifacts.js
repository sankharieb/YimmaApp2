"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const {
  createVisualSynthesisPlanner,
  evaluateVisualSynthesisReadiness,
} = require("../lib/visual-synthesis");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PRODUCTION_ROOT = path.join(PROJECT_ROOT, "data", "production-frames", "brush_hair", "scene_03");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(relativePath) {
  const absolutePath = path.join(PROJECT_ROOT, relativePath);
  return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
}

function writeJson(relativePath, value) {
  const absolutePath = path.join(PROJECT_ROOT, relativePath);
  ensureDir(path.dirname(absolutePath));
  fs.writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
}

function sha256ForFile(relativePath) {
  const absolutePath = path.join(PROJECT_ROOT, relativePath);
  return crypto.createHash("sha256").update(fs.readFileSync(absolutePath)).digest("hex");
}

function buildSceneThreeInput() {
  const candidateRequestPath = "data/native-production-frame-engine/brush_hair_scene_03.v4.json";
  const candidateRequest = readJson(candidateRequestPath);
  const sceneRequestPath = candidateRequest.contracts.sceneRequest;
  const sceneRequest = readJson(sceneRequestPath);
  const lessonStepPath = candidateRequest.contracts.lessonStep;
  const teachingActionPath = candidateRequest.contracts.teachingAction;
  const motionPlanPath = candidateRequest.contracts.motionPlan;
  const visualDirectionPath = candidateRequest.contracts.visualDirection;
  const ownershipGraphPath = "data/native-production-frame-engine/scene_03_entity_ownership_graph_v3.json";

  return {
    sceneId: sceneRequest.sceneId,
    lessonId: candidateRequest.lessonId,
    skillId: sceneRequest.skillId || "brush_hair",
    lessonStep: readJson(lessonStepPath),
    teachingAction: readJson(teachingActionPath),
    motionPlan: readJson(motionPlanPath),
    visualDirection: readJson(visualDirectionPath),
    ownershipGraph: readJson(ownershipGraphPath),
    sceneRequest,
    candidateRequest,
    sourceContracts: {
      lessonStep: lessonStepPath,
      teachingAction: teachingActionPath,
      motionPlan: motionPlanPath,
      visualDirection: visualDirectionPath,
      ownershipGraph: ownershipGraphPath,
      sceneRequest: sceneRequestPath,
      candidateRequest: candidateRequestPath,
    },
  };
}

function updateCandidateFourReviewState() {
  const manifestPath = path.join(PRODUCTION_ROOT, "brush_hair_scene_03_native_candidate_v4.manifest.json");
  const qualityPath = path.join(PRODUCTION_ROOT, "brush_hair_scene_03_native_candidate_v4.quality.json");
  const reviewPath = path.join(PRODUCTION_ROOT, "brush_hair_scene_03_native_candidate_v4.review.json");

  const rejectionReasons = [
    "PHYSICAL_INTERACTION_NOT_BELIEVABLE",
    "HAND_OBJECT_GRIP_NOT_BELIEVABLE",
    "REQUIRED_OBJECT_NOT_VISUALLY_HELD",
    "TEACHING_ACTION_UNCLEAR",
    "SCENE_INTEGRATION_FAILURE",
  ];

  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.humanReviewStatus = "COMPLETED";
  manifest.approvalState = "REJECTED";
  manifest.animationSourceEligible = false;
  manifest.qualityReport.humanReviewStatus = "COMPLETED";
  manifest.qualityReport.approvalState = "REJECTED";
  manifest.qualityReport.animationSourceEligible = false;
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const quality = JSON.parse(fs.readFileSync(qualityPath, "utf8"));
  quality.humanReviewStatus = "COMPLETED";
  quality.approvalState = "REJECTED";
  quality.animationSourceEligible = false;
  fs.writeFileSync(qualityPath, `${JSON.stringify(quality, null, 2)}\n`);

  const review = {
    contractName: "NativeProductionFrameHumanReview",
    schemaVersion: "1.0.0",
    candidateExecutionId: "brush_hair_scene_03_native_candidate_v4",
    candidatePath:
      "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v4.png",
    candidateSha256: manifest.outputSha256,
    decision: "REJECTED",
    reasons: rejectionReasons,
    machineGeometryAssessment: "PASS",
    visualPhysicalIntegrationAssessment: "FAIL",
    publicationEligible: false,
    reviewerAuthority: "MICHEL",
    reviewSource: "SPRINT_6_3_USER_DIRECTIVE",
    reviewRecordedDate: "2026-08-22",
  };
  fs.writeFileSync(reviewPath, `${JSON.stringify(review, null, 2)}\n`);
  return review;
}

function buildArtifacts() {
  const candidateFourReview = updateCandidateFourReviewState();

  const planner = createVisualSynthesisPlanner();
  const input = buildSceneThreeInput();
  const specification = planner.planVisualSceneSpecification(input);
  const readiness = evaluateVisualSynthesisReadiness(specification);

  const specificationPath = "data/visual-synthesis/brush_hair/scene_03/visual_scene_specification_v1.json";
  const readinessPath = "data/visual-synthesis/brush_hair/scene_03/visual_synthesis_readiness_v1.json";
  writeJson(specificationPath, specification);
  writeJson(readinessPath, readiness);

  return {
    candidateFourReview,
    specificationPath,
    readinessPath,
    specificationSha256: sha256ForFile(specificationPath),
    readinessSha256: sha256ForFile(readinessPath),
    readiness,
  };
}

if (require.main === module) {
  try {
    const result = buildArtifacts();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    console.error("build-visual-synthesis-artifacts FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = {
  buildArtifacts,
};
