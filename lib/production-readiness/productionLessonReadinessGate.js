"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { MOTION_PRIMITIVES } = require("../motion-brain/types");
const { stableStringify } = require("../motion-brain/motionPlanGenerator");
const { validateMotionPlan } = require("../motion-brain/motionPlanValidator");
const { validateProductionSceneMotionBlueprint } = require("../production-motion/productionSceneMotionBlueprint");
const { deriveReadinessState } = require("./readinessState");

const EVALUATION_VERSION = "production_lesson_readiness_v1";
const CAMERA_PATTERN = /\b(?:camera|zoom|pan|shot|lens|reframe)\b/i;
const PROVIDER_PATTERN = /\bprovider(?:Id)?\b|\bmodel(?:Id)?\b|https?:\/\/|fetch\s*\(|apiKey|endpoint|credentials/i;

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function unique(values) { return [...new Set(values)]; }

function collectAssetIds(value, output = []) {
  if (Array.isArray(value)) value.forEach((entry) => collectAssetIds(entry, output));
  else if (value && typeof value === "object") {
    if (typeof value.assetId === "string" && value.assetId) output.push(value.assetId);
    Object.values(value).forEach((entry) => collectAssetIds(entry, output));
  }
  return unique(output);
}

function motionPlanDigestValid(plan) {
  if (!plan || typeof plan.specificationSha256 !== "string") return false;
  const body = clone(plan);
  delete body.planId;
  delete body.specificationSha256;
  return crypto.createHash("sha256").update(stableStringify(body)).digest("hex") === plan.specificationSha256;
}

function sourceFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory).filter((name) => name.endsWith(".js")).sort().map((name) => fs.readFileSync(path.join(directory, name), "utf8"));
}

function createProductionLessonReadinessGate(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const ontologyRepository = options.ontologyRepository;
  const assetRegistry = options.assetRegistry;
  if (!ontologyRepository || typeof ontologyRepository.getActionDefinition !== "function") throw new Error("PRODUCTION_ONTOLOGY_REPOSITORY_REQUIRED");
  if (!assetRegistry || typeof assetRegistry.getAssetById !== "function") throw new Error("PRODUCTION_ASSET_REGISTRY_REQUIRED");

  function evaluate(input) {
    const lesson = input.lessonDefinition;
    const pipeline = input.pipelineResult;
    const scenes = Array.isArray(pipeline?.scenes) ? pipeline.scenes : [];
    const checks = [];
    const blockers = [];
    function record(id, passed, failureCodes, details = {}) {
      const codes = passed ? [] : (Array.isArray(failureCodes) ? failureCodes : [failureCodes]);
      checks.push({ id, passed, blockers: codes, details });
      blockers.push(...codes);
      return passed;
    }

    const expectedSceneCount = lesson?.scenes?.length || 0;
    const structureValid = expectedSceneCount > 0 && scenes.length === expectedSceneCount && scenes.every((scene, index) => scene.sceneIndex === index + 1 && scene.lessonStep?.stepId === lesson.scenes[index]?.lessonStep?.stepId);
    record("LESSON_STRUCTURE", structureValid, "LESSON_STRUCTURE_INVALID", { expectedSceneCount, actualSceneCount: scenes.length, orderedStepIds: scenes.map((scene) => scene.lessonStep?.stepId || null) });

    const actionDefinitionIds = unique((lesson?.scenes || []).map((scene) => scene.lessonStep?.actionDefinitionId).filter(Boolean));
    const ontologyResults = actionDefinitionIds.map((actionDefinitionId) => {
      try {
        const definition = ontologyRepository.getActionDefinition(actionDefinitionId);
        if (!definition) return { actionDefinitionId, exists: false, approvalStatus: null, productionEligible: false, ontologyVersion: null, versionSupported: false, skillCompatible: false, passed: false, blocker: "MOTION_ACTION_DEFINITION_NOT_FOUND" };
        const versionSupported = definition.ontologyVersion === "1.0.0";
        const skillCompatible = definition.applicableSkillIds.includes(lesson.skillId) || definition.applicableSkillIds.includes("*");
        const approved = definition.approvalStatus === "APPROVED";
        const productionEligible = definition.productionEligible === true;
        const blocker = !approved ? "MOTION_ACTION_NOT_APPROVED" : !productionEligible ? "MOTION_ACTION_NOT_PRODUCTION_ELIGIBLE" : !versionSupported ? "MOTION_ACTION_ONTOLOGY_VERSION_UNSUPPORTED" : !skillCompatible ? "MOTION_ACTION_SKILL_INCOMPATIBLE" : null;
        return { actionDefinitionId, exists: true, approvalStatus: definition.approvalStatus, productionEligible: definition.productionEligible, ontologyVersion: definition.ontologyVersion, versionSupported, skillCompatible, passed: blocker === null, blocker };
      } catch (error) {
        return { actionDefinitionId, exists: error.code !== "MOTION_ACTION_DEFINITION_NOT_FOUND", approvalStatus: null, productionEligible: false, ontologyVersion: null, versionSupported: false, passed: false, blocker: error.code || "MOTION_ACTION_DEFINITION_INVALID" };
      }
    });
    const ontologyBlockers = ontologyResults.filter((entry) => !entry.passed).map((entry) => entry.blocker || "MOTION_ACTION_ONTOLOGY_VERSION_UNSUPPORTED");
    record("ACTION_ONTOLOGY", ontologyBlockers.length === 0, ontologyBlockers, { actionDefinitions: ontologyResults });

    const teachingActionValid = scenes.length === expectedSceneCount && scenes.every((scene) => scene.teachingAction?.contractName === "TeachingAction" && Array.isArray(scene.teachingAction.motorComponents) && scene.teachingAction.motorComponents.length > 0 && Array.isArray(scene.teachingAction.contactRelationships));
    record("TEACHING_ACTIONS", teachingActionValid, "TEACHING_ACTION_INVALID", { generated: scenes.filter((scene) => scene.teachingAction).length, required: expectedSceneCount });

    const motionResults = scenes.map((scene) => {
      const validation = validateMotionPlan(scene.motionPlan);
      const supportedPrimitives = (scene.motionPlan?.participantMotions || []).filter((motion) => motion.stateAuthority !== "YIMMA_CHARACTER_ENGINE").every((motion) => MOTION_PRIMITIVES.includes(motion.motionIntent));
      return { sceneId: scene.sceneId, present: Boolean(scene.motionPlan), valid: validation.valid, deterministic: motionPlanDigestValid(scene.motionPlan), supportedPrimitives, errors: validation.errors };
    });
    const missingMotion = scenes.length !== expectedSceneCount || motionResults.some((entry) => !entry.present);
    const invalidMotion = motionResults.some((entry) => !entry.valid || !entry.deterministic || !entry.supportedPrimitives);
    record("MOTION_PLANS", !missingMotion && !invalidMotion, missingMotion ? "MOTION_PLAN_MISSING" : "MOTION_PLAN_INVALID", { scenes: motionResults });

    const characterValid = pipeline?.characterContinuitySummary?.valid === true && scenes.length === expectedSceneCount && new Set(scenes.map((scene) => scene.characterLayer?.canonicalFingerprint)).size === 1 && new Set(scenes.map((scene) => scene.characterLayer?.continuityId)).size === 1;
    record("CHARACTER_CONTINUITY", characterValid, "CHARACTER_CONTINUITY_FAILED", clone(pipeline?.characterContinuitySummary || {}));
    const learnerValid = pipeline?.learnerContinuitySummary?.valid === true;
    record("LEARNER_CONTINUITY", learnerValid, "LEARNER_CONTINUITY_FAILED", clone(pipeline?.learnerContinuitySummary || {}));
    const objectValid = pipeline?.objectContinuitySummary?.valid === true;
    record("OBJECT_CONTINUITY", objectValid, "OBJECT_CONTINUITY_FAILED", clone(pipeline?.objectContinuitySummary || {}));
    const contactRequired = lesson?.continuityRequirement?.type === "MAINTAIN_CONTACT_BETWEEN_SCENES";
    const contactValid = !contactRequired || pipeline?.teachingProgressionSummary?.contactContinuity?.valid === true;
    record("CONTACT_CONTINUITY", contactValid, "REQUIRED_CONTACT_CONTINUITY_FAILED", clone(pipeline?.teachingProgressionSummary?.contactContinuity || { applicable: false }));

    const visualValid = scenes.length === expectedSceneCount && scenes.every((scene) => scene.visualDirection?.contractName === "ShadowProductionVisualDirection" && !PROVIDER_PATTERN.test(JSON.stringify(scene.visualDirection)));
    record("VISUAL_DIRECTION", visualValid, "VISUAL_DIRECTION_INVALID", { present: scenes.filter((scene) => scene.visualDirection).length, providerNeutral: visualValid });

    const blueprintResults = scenes.map((scene) => ({ sceneId: scene.sceneId, present: Boolean(scene.productionBlueprint), ready: scene.productionBlueprint?.motionBlueprintReady === true, validation: validateProductionSceneMotionBlueprint(scene.productionBlueprint) }));
    const blueprintsValid = scenes.length === expectedSceneCount && blueprintResults.every((entry) => entry.present && entry.ready && entry.validation.valid);
    record("PRODUCTION_MOTION_BLUEPRINTS", blueprintsValid, "PRODUCTION_MOTION_BLUEPRINT_NOT_READY", { scenes: blueprintResults });

    const sensoryValid = scenes.length === expectedSceneCount && scenes.every((scene) => scene.motionPlan?.sensoryMotionPolicy?.requiredCoordinatedMotionAllowed === true && scene.motionPlan.sensoryMotionPolicy.unnecessaryRapidRepetitionForbidden === true && Array.isArray(scene.motionPlan.sensoryMotionPolicy.corrections));
    record("SENSORY_POLICY", sensoryValid, "SENSORY_POLICY_FAILED", { appliedScenes: scenes.filter((scene) => scene.motionPlan?.sensoryMotionPolicy).length, requiredScenes: expectedSceneCount });

    const serializedPlans = scenes.map((scene) => JSON.stringify(scene.motionPlan || {}));
    const motionBoundaryValid = serializedPlans.every((value) => !CAMERA_PATTERN.test(value) && !PROVIDER_PATTERN.test(value));
    const genericSource = [...sourceFiles(path.join(projectRoot, "lib/motion-brain")), ...sourceFiles(path.join(projectRoot, "lib/shadow-pipeline")), ...sourceFiles(path.join(projectRoot, "lib/production-readiness"))].join("\n");
    const skillBranchFree = !/if\s*\([^)]*skillId|switch\s*\([^)]*skillId/i.test(genericSource);
    record("ARCHITECTURE_BOUNDARIES", motionBoundaryValid && skillBranchFree, "ARCHITECTURE_BOUNDARY_FAILED", { motionPlanCameraImplementation: !motionBoundaryValid && serializedPlans.some((value) => CAMERA_PATTERN.test(value)), motionPlanProviderImplementation: !motionBoundaryValid && serializedPlans.some((value) => PROVIDER_PATTERN.test(value)), skillSpecificBranching: !skillBranchFree });

    const artifactOrigin = input.artifactOrigin || null;
    const shadowSeparationValid = ["SHADOW", "PRODUCTION"].includes(artifactOrigin) && !(artifactOrigin === "SHADOW" && (input.productionMediaArtifacts || []).length > 0);
    record("ARTIFACT_ORIGIN_SEPARATION", shadowSeparationValid, "SHADOW_ARTIFACT_CANNOT_MASQUERADE_AS_PRODUCTION_MEDIA", { artifactOrigin, productionMediaArtifactCount: (input.productionMediaArtifacts || []).length });

    const requiredAssetIds = unique([
      ...(lesson?.mediaRequirements || []).map((entry) => entry.assetId),
      ...scenes.flatMap((scene) => collectAssetIds({ pose: scene.characterLayer?.pose, expression: scene.characterLayer?.expression, identityEvidence: scene.characterLayer?.identityEvidence })),
    ].filter(Boolean));
    const assetResults = requiredAssetIds.map((assetId) => {
      try {
        const asset = assetRegistry.getAssetById(assetId);
        return { assetId, found: true, editoriallyApproved: asset.editoriallyApproved, technicallyUsable: asset.technicallyUsable, productionEligible: asset.productionEligible, passed: asset.editoriallyApproved === true && asset.technicallyUsable === true && asset.productionEligible === true, path: asset.path };
      } catch (error) {
        return { assetId, found: false, editoriallyApproved: false, technicallyUsable: false, productionEligible: false, passed: false, path: null };
      }
    });
    const mediaValid = requiredAssetIds.length > 0 && assetResults.every((entry) => entry.passed);
    record("MEDIA_INPUT_REFERENCES", mediaValid, "PRODUCTION_MEDIA_REFERENCE_REQUIRED", { artifactOrigin, assets: assetResults });

    const frames = input.approvedProductionFrames || [];
    const frameResults = scenes.map((scene) => {
      const frame = frames.find((entry) => entry.sceneId === scene.sceneId || entry.frameArtifactId === scene.sceneId);
      return { sceneId: scene.sceneId, approvedFrameId: frame?.approvedFrameId || frame?.frameArtifactId || null, approvalState: frame?.approvalState || null, animationSourceEligible: frame?.animationSourceEligible === true, passed: frame?.approvalState === "APPROVED" && frame?.animationSourceEligible === true };
    });
    const framesValid = scenes.length === expectedSceneCount && frameResults.every((entry) => entry.passed);
    record("APPROVED_PRODUCTION_FRAMES", framesValid, "APPROVED_PRODUCTION_FRAME_REQUIRED", { scenes: frameResults });

    const lessonLogicCheckIds = ["LESSON_STRUCTURE", "ACTION_ONTOLOGY", "TEACHING_ACTIONS", "MOTION_PLANS", "CHARACTER_CONTINUITY", "LEARNER_CONTINUITY", "OBJECT_CONTINUITY", "CONTACT_CONTINUITY", "VISUAL_DIRECTION", "PRODUCTION_MOTION_BLUEPRINTS", "SENSORY_POLICY", "ARCHITECTURE_BOUNDARIES", "ARTIFACT_ORIGIN_SEPARATION"];
    const lessonLogicReady = lessonLogicCheckIds.every((id) => checks.find((check) => check.id === id)?.passed === true);
    const mediaInputReady = lessonLogicReady && mediaValid;
    const animationExecutionEligible = mediaInputReady && framesValid;
    const state = deriveReadinessState({ lessonLogicReady, mediaInputReady, animationExecutionEligible });

    return {
      contractName: "ProductionLessonReadinessResult",
      schemaVersion: "1.0.0",
      lessonId: pipeline?.lessonId || lesson?.lessonId || null,
      skillId: pipeline?.skillId || lesson?.skillId || null,
      readinessStatus: state.readinessStatus,
      lessonLogicReady,
      mediaInputReady,
      animationExecutionEligible,
      checks,
      blockers: unique(blockers),
      nextStep: state.nextStep,
      artifactEvidence: { origin: artifactOrigin, productionMediaProduced: false },
      scope: { productionReadiness: true, clinicalCertification: false },
      executionCounts: { networkCalls: 0, providerCalls: 0, imageGenerations: 0, videoGenerations: 0, audioGenerations: 0 },
      evaluatedAt: input.evaluatedAt || new Date().toISOString(),
      evaluationVersion: EVALUATION_VERSION,
    };
  }

  return { evaluate };
}

module.exports = { EVALUATION_VERSION, CAMERA_PATTERN, PROVIDER_PATTERN, collectAssetIds, motionPlanDigestValid, createProductionLessonReadinessGate };
