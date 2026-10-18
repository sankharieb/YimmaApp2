"use strict";

const {
  PRODUCTION_QUALITY_REQUIREMENTS,
  buildBrushHairScene3TeachingAction,
  buildBrushHairScene4TeachingAction,
} = require("../../lib/production-scene-renderer");

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const SHA_C = "c".repeat(64);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function buildReference(overrides = {}) {
  return {
    contractName: "StudioResolvedReference",
    schemaVersion: "1.0.0",
    producer: "yimma_studio",
    assetId: "pose_brush_hair_v1",
    category: "pose",
    semanticName: "brush_hair",
    semanticMeaning: "Yimma demonstrates brushing hair.",
    version: 1,
    repositoryRelativePath: "assets/mascot/poses/mascot_pose_brush_hair_v1.png",
    detectedMimeType: "image/png",
    detectedFormat: "png",
    width: 1024,
    height: 1024,
    hasAlpha: true,
    hasTransparentPixels: true,
    editoriallyApproved: true,
    technicallyUsable: true,
    productionEligible: true,
    preferred: true,
    canonical: false,
    sha256: SHA_A,
    tags: ["yimma", "brush_hair"],
    usage: ["lesson_scene", "reference"],
    referenceRole: "yimma_pose",
    ...overrides,
  };
}

function buildContinuityState(sceneIndex = 1) {
  const state = {
    continuityStateId: `continuity_brush_hair_scene_${sceneIndex}`,
    lessonProductionId: "lesson_production_brush_hair_1",
    sequenceRevision: 1,
    yimma: {
      continuityId: "yimma_continuity_brush_hair",
      canonicalIdentityId: "yimma_canonical_v1",
      referenceIds: ["yimma_identity_v1"],
      appearanceFingerprint: "yimma_identity_fingerprint_v1",
      proportionRules: ["preserve head-to-body ratio"],
      materialRules: ["preserve canonical colors and materials"],
      permittedPoseChanges: ["lesson-required pose changes"],
    },
    learner: {
      continuityId: "learner_continuity_generic_v1",
      canonicalReferenceIds: ["learner_generic_v1"],
      appearanceFingerprint: "learner_generic_fingerprint_v1",
      ageBand: "MIDDLE_CHILDHOOD",
      faceDefinition: "generic calm stylized face",
      hairDefinition: "medium-length dark hair",
      clothingDefinition: "blue shirt and neutral trousers",
      bodyProportionDefinition: "natural child-safe proportions",
      dominantHand: "RIGHT",
    },
    environment: {
      continuityId: "bathroom_continuity_v1",
      environmentAssetId: "environment_bathroom_production_v1",
      layoutFingerprint: "bathroom_layout_v1",
      spatialOrientation: "mirror_right_sink_center",
      fixedFeatures: ["mirror", "sink"],
      forbiddenDuplicateFeatures: ["mirror", "sink"],
    },
    objects: [
      {
        continuityId: "hairbrush_continuity_v1",
        assetId: "object_hairbrush_production_v1",
        appearanceFingerprint: "hairbrush_purple_v1",
        scaleClass: "child_hand_scale",
        handedness: "neutral",
        lastKnownState: sceneIndex === 1 ? "on_counter" : "held_by_learner",
      },
    ],
    visualLanguage: {
      lightingIntent: "soft morning lesson light",
      palette: ["soft pink", "light blue", "warm neutral"],
      realismStyle: "INTEGRATED_STYLIZED_EDUCATIONAL_ILLUSTRATION",
      cameraLanguage: "calm medium-wide child-safe",
      characterScaleRanges: {
        yimma: { min: 0.25, max: 0.45 },
        learner: { min: 0.35, max: 0.55 },
      },
      horizonRange: { min: 0.35, max: 0.65 },
      spatialOrientation: "mirror_right_sink_center",
    },
    previousScene: null,
    lockedRules: ["same Yimma", "same learner", "same bathroom", "same hairbrush"],
    permittedChanges: ["lesson-required pose changes", "teaching-object position"],
  };
  if (sceneIndex > 1) {
    state.previousScene = {
      sceneRenderResultId: `scene_render_result_${sceneIndex - 1}`,
      sceneRenderStatus: "COMPLETED",
      approvedForReview: true,
      approvedFrameReference: `data/production-scenes/scene_${sceneIndex - 1}.png`,
      continuityEvidence: {
        yimmaContinuityId: state.yimma.continuityId,
        learnerContinuityId: state.learner.continuityId,
        environmentContinuityId: state.environment.continuityId,
        environmentSpatialOrientation: state.environment.spatialOrientation,
        objectBindings: state.objects.map(({ continuityId, assetId }) => ({ continuityId, assetId })),
      },
    };
  }
  return state;
}

function buildRequest(resolutionState = "RESOLVED") {
  const resolved = resolutionState === "RESOLVED";
  const environment = buildReference({
    assetId: "environment_bathroom_production_v1",
    category: "environment",
    semanticName: "bathroom",
    semanticMeaning: "Integrated bathroom environment for hygiene lessons.",
    repositoryRelativePath: "assets/environments/bathroom/environment_bathroom_production_v1.png",
    canonical: true,
    sha256: SHA_B,
    referenceRole: "environment",
  });
  const pose = buildReference();
  const yimmaCanonical = buildReference({
    assetId: "yimma_identity_v1",
    category: "character_reference",
    semanticName: "yimma_identity",
    semanticMeaning: "Canonical Yimma identity reference.",
    repositoryRelativePath: "assets/mascot/references/yimma_identity_v1.png",
    canonical: true,
    sha256: SHA_B,
    referenceRole: "canonical_identity",
  });
  const learner = buildReference({
    assetId: "learner_generic_v1",
    category: "learner",
    semanticName: "generic_learner",
    semanticMeaning: "Approved generic stylized learner reference.",
    repositoryRelativePath: "assets/learners/generic/learner_generic_v1.png",
    canonical: true,
    sha256: SHA_C,
    referenceRole: "generic_learner_identity",
    tags: ["generic_learner", "child_safe"],
  });
  const learnerPose = buildReference({
    assetId: "learner_pose_brush_hair_start_v1",
    category: "learner_pose",
    semanticName: "brush_hair_start",
    semanticMeaning: "Learner starts brush at top of hair.",
    repositoryRelativePath: "assets/learners/poses/learner_pose_brush_hair_start_v1.png",
    sha256: SHA_B,
    referenceRole: "learner_pose",
    tags: ["generic_learner", "brush_hair"],
  });
  const brush = buildReference({
    assetId: "object_hairbrush_production_v1",
    category: "object",
    semanticName: "hairbrush",
    semanticMeaning: "Hairbrush teaching object.",
    repositoryRelativePath: "assets/objects/hygiene/object_hairbrush_production_v1.png",
    sha256: SHA_C,
    referenceRole: "teaching_object",
  });
  return {
    contractName: "ProductionSceneRenderRequest",
    schemaVersion: "1.0.0",
    producer: "lesson_production",
    resolutionState,
    sceneRenderRequestId: "scene_render_request_brush_hair_3",
    missionId: "mission_brush_hair_1",
    lessonProductionId: "lesson_production_brush_hair_1",
    lessonPackageId: "lesson_package_brush_hair_1",
    sceneId: "brush_hair_demonstrate_starting_position",
    sceneIndex: 3,
    createdAt: "2026-08-08T00:00:00.000Z",
    requestRevision: 1,
    educationalIntent: {
      scenePurpose: "Demonstrate the starting position.",
      teachingGoal: "Place the brush at the top of the hair.",
      learnerAction: "Hold the brush at the top of the hair.",
      yimmaAction: "Demonstrate and encourage.",
      successCondition: "Brush is held and bristles contact the top of hair.",
      reinforcementIntent: null,
      narrationIntent: "Start at the top.",
      imitationPrompt: "Put your brush at the top.",
      actionPhase: "START",
    },
    scene: {
      environmentSemanticName: "bathroom",
      environmentAssetId: resolved ? environment.assetId : null,
      environmentReference: resolved ? environment : null,
      cameraFraming: "MEDIUM_WIDE",
      cameraAngle: "EYE_LEVEL",
      compositionIntent: "Integrated learner and Yimma teaching scene.",
      lightingIntent: "Soft morning lesson light.",
      paletteIntent: ["soft pink", "light blue", "warm neutral"],
      sensoryConstraints: ["low clutter", "calm contrast"],
      clutterLimit: "LOW",
      environmentObjectPolicy: {
        integratedObjects: ["mirror", "sink"],
        separatelyRenderedObjects: ["hairbrush"],
        forbiddenDuplicates: ["mirror", "sink", "hairbrush"],
      },
    },
    yimma: {
      characterId: "yimma",
      canonicalIdentityId: "yimma_canonical_v1",
      requiredPoseSemantic: "brush_hair",
      poseAssetId: resolved ? pose.assetId : null,
      poseReference: resolved ? pose : null,
      expressionSemantic: null,
      expressionAssetId: null,
      expressionReference: null,
      identityLockRequired: true,
      canonicalReferenceIds: resolved ? [yimmaCanonical.assetId] : [],
      canonicalReferences: resolved ? [yimmaCanonical] : [],
      materialReferenceIds: [],
      materialReferences: [],
      proportionRules: ["preserve canonical proportions"],
      forbiddenIdentityDriftRules: ["no color drift", "no face drift"],
    },
    learner: {
      learnerRepresentationId: "learner_generic_v1",
      learnerContinuityId: "learner_continuity_generic_v1",
      ageBand: "MIDDLE_CHILDHOOD",
      representationStyle: "GENERIC_STYLIZED_CHILD",
      canonicalReferenceIds: resolved ? [learner.assetId] : [],
      canonicalReferences: resolved ? [learner] : [],
      bodyPoseSemantic: "brush_hair_start",
      bodyPoseReferences: resolved ? [learnerPose] : [],
      expressionSemantic: "calm_focused",
      handAction: "right_hand_holds_hairbrush",
      dominantHand: "RIGHT",
      headDirection: "slight_right",
      bodyDirection: "forward",
      clothingLock: {
        clothingContinuityId: "learner_clothing_v1",
        description: "blue shirt and neutral trousers",
        lockedColors: ["blue", "neutral"],
        lockedGarments: ["shirt", "trousers"],
      },
      childSafeRepresentationRules: ["generic identity", "complete natural anatomy"],
      forbiddenTraits: ["real child likeness", "diagnostic stereotype"],
    },
    objects: [
      {
        objectInstanceId: "hairbrush",
        semanticName: "hairbrush",
        assetId: resolved ? brush.assetId : null,
        reference: resolved ? brush : null,
        role: "TEACHING_OBJECT",
        required: true,
        interactionType: "held_against_hair",
        handContactRequired: true,
        headContactRequired: true,
        targetBodyRegion: "hair",
        relativePlacementIntent: "held in learner's right hand at top of hair",
        scaleIntent: "natural child hand scale",
        continuityId: "hairbrush_continuity_v1",
        duplicatePolicy: "FORBID",
      },
    ],
    teachingAction: buildBrushHairScene3TeachingAction(),
    continuity: buildContinuityState(1),
    quality: { ...PRODUCTION_QUALITY_REQUIREMENTS },
    renderHints: {
      aspectRatio: "4:3",
      width: 1024,
      height: 768,
      safeArea: { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 },
      reservedCaptionArea: null,
      motionDirection: null,
      visualFocusRegion: { x: 0.25, y: 0.15, width: 0.5, height: 0.7 },
      primarySubjectScaleRange: { min: 0.25, max: 0.45 },
      learnerScaleRange: { min: 0.35, max: 0.55 },
    },
  };
}

function buildReferencePackage() {
  const request = buildRequest("RESOLVED");
  return {
    contractName: "ProductionSceneReferencePackage",
    schemaVersion: "1.0.0",
    referencePackageId: "reference_package_brush_hair_3",
    sceneRenderRequestId: request.sceneRenderRequestId,
    registryVersion: "1.0.0",
    registryGeneratedAt: "2026-08-08T00:00:00.000Z",
    resolvedAt: "2026-08-08T00:00:01.000Z",
    environment: clone(request.scene.environmentReference),
    yimma: {
      canonicalIdentity: clone(request.yimma.canonicalReferences[0]),
      pose: clone(request.yimma.poseReference),
      expression: null,
      canonicalReferences: clone(request.yimma.canonicalReferences),
      materialReferences: [],
    },
    learner: {
      canonicalReferences: clone(request.learner.canonicalReferences),
      poseReferences: clone(request.learner.bodyPoseReferences),
    },
    objects: request.objects.map((object) => clone(object.reference)),
    companion: null,
    resolutionDiagnostics: [],
    allRequiredReferencesResolved: true,
    allRequiredReferencesProductionEligible: true,
    packageSha256: SHA_C,
  };
}

function buildRenderResult(status = "COMPLETED") {
  const completed = status === "COMPLETED";
  return {
    contractName: "ProductionSceneRenderResult",
    schemaVersion: "1.0.0",
    sceneRenderResultId: "scene_render_result_brush_hair_3",
    requestId: "scene_render_request_brush_hair_3",
    missionId: "mission_brush_hair_1",
    lessonProductionId: "lesson_production_brush_hair_1",
    sceneId: "brush_hair_demonstrate_starting_position",
    sceneIndex: 3,
    status,
    providerId: "abstract_scene_provider",
    providerProfileId: "provider_profile_scene_generation_v1",
    rendererMode: "integrated_scene_image_v1",
    generatedAssetPath: completed ? "data/production-scenes/brush_hair_scene_03.png" : null,
    generatedAssetMimeType: completed ? "image/png" : null,
    width: completed ? 1024 : null,
    height: completed ? 768 : null,
    durationMs: completed ? 1200 : null,
    sha256: completed ? SHA_A : null,
    containsYimma: completed,
    containsLearner: completed,
    containsRequiredObjects: completed,
    detectedRequiredObjectIds: completed ? ["object_hairbrush_production_v1"] : [],
    identityConfidence: completed ? 0.95 : null,
    actionClarityConfidence: completed ? 0.94 : null,
    sceneIntegrationConfidence: completed ? 0.91 : null,
    sensorySafetyConfidence: completed ? 0.93 : null,
    technicalQualityConfidence: completed ? 0.98 : null,
    finalFrameApprovedForReview: completed,
    humanReviewRequired: true,
    publishApproved: false,
    referencePackageId: "reference_package_brush_hair_3",
    continuityStateId: "continuity_brush_hair_scene_3",
    previousSceneRenderId: null,
    diagnostics: { requestValidation: [], referenceValidation: [], rendererDiagnostics: [] },
    rawProviderMetadataReference: completed ? "provider_metadata_scene_3" : null,
    createdAt: "2026-08-08T00:00:00.000Z",
    completedAt: completed ? "2026-08-08T00:00:02.000Z" : null,
  };
}

module.exports = {
  SHA_A,
  clone,
  buildReference,
  buildContinuityState,
  buildRequest,
  buildReferencePackage,
  buildRenderResult,
  buildBrushHairScene3TeachingAction,
  buildBrushHairScene4TeachingAction,
};
