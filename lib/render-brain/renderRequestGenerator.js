"use strict";

const {
  RENDER_REQUEST_CONTRACT_NAME,
  RENDER_REQUEST_CONTRACT_VERSION,
  RENDER_BRAIN_PRODUCER,
  REQUEST_MEDIA_TYPES,
} = require("./types");
const {
  translateCharacterStudioSemantics,
} = require("./characterStudioSemanticTranslator");
const {
  resolveLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

function buildSceneRequests(renderPlan, directionBlueprint, characterPerformance, learnerVisualIdentity) {
  return characterPerformance.scenePerformances.map((scenePerformance, index) => {
    const sceneDirection = directionBlueprint.sceneDirections.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const cameraPlan = directionBlueprint.cameraPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const compositionPlan = directionBlueprint.compositionPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const attentionPlan = directionBlueprint.attentionGuidance.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const pacingPlan = directionBlueprint.pacingPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const sensoryPlan = directionBlueprint.sensorySafetyPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const semanticTranslation = translateCharacterStudioSemantics({
      targetSkillId: characterPerformance.targetSkillId,
      scenePerformance,
    });
    const instructionalDemonstration = scenePerformance.instructionalDemonstration || compositionPlan.instructionalDemonstration
      ? JSON.parse(JSON.stringify(scenePerformance.instructionalDemonstration || compositionPlan.instructionalDemonstration))
      : null;
    const yimmaLed = instructionalDemonstration?.episodeModel === "yimma_led";
    return {
      sceneId: scenePerformance.sceneId,
      sourcePoseId: semanticTranslation.sourcePoseId,
      sourceExpressionId: semanticTranslation.sourceExpressionId,
      poseSemantic: yimmaLed ? instructionalDemonstration.poseSemantic : semanticTranslation.poseSemantic,
      actionSemantic: yimmaLed ? instructionalDemonstration.actionSemantic : semanticTranslation.actionSemantic,
      expressionSemantic: yimmaLed ? instructionalDemonstration.expressionSemantic : semanticTranslation.expressionSemantic,
      semanticTranslationVersion: semanticTranslation.translationVersion,
      instructionalDemonstration,
      renderGoal: sceneDirection.educationalIntent,
      teachingIntent: {
        purpose: sceneDirection.teachingPurpose || sceneDirection.educationalIntent,
        yimmaAction: sceneDirection.yimmaIntent?.action || null,
        learnerActions: [...(sceneDirection.learnerIntent?.expectedActions || [])],
        caregiverRole: sceneDirection.caregiverRole || null,
        narrator: instructionalDemonstration?.narration?.narrator || null,
        narrationText: instructionalDemonstration?.narration?.text || null,
        narrationSource: instructionalDemonstration?.narration?.source || null,
      },
      direction: {
        camera: {
          framing: cameraPlan.framing,
          shotSize: cameraPlan.shotSize,
          angle: cameraPlan.cameraAngle,
          focusDistance: cameraPlan.focusDistance,
          movement: cameraPlan.movement,
        },
        composition: {
          primaryFocus: compositionPlan.primaryFocus,
          secondaryFocus: [...compositionPlan.secondaryFocus],
          visualHierarchy: [...compositionPlan.visualHierarchy],
          backgroundComplexity: compositionPlan.backgroundComplexity,
          yimmaPlacement: compositionPlan.yimmaPlacement,
          negativeSpace: compositionPlan.negativeSpace,
        },
        attention: {
          target: attentionPlan.attentionTarget,
          methods: [...attentionPlan.guidanceMethod],
          motionPriority: attentionPlan.motionPriority,
        },
        pacing: {
          tempo: pacingPlan.tempo,
          motionIntensity: pacingPlan.motionIntensity,
        },
        sensorySafety: {
          contrastLevel: sensoryPlan.contrastLevel,
          motionDensity: sensoryPlan.motionDensity,
          backgroundComplexity: sensoryPlan.backgroundComplexity,
          cameraMotionLimit: sensoryPlan.cameraMotionLimit,
          simultaneousStimuliLimit: sensoryPlan.simultaneousStimuliLimit,
        },
      },
      characterPerformanceRef: `${characterPerformance.characterPerformanceId}#${scenePerformance.sceneId}`,
      sceneTemplateId: scenePerformance.sceneId,
      visualIdentityBindings: instructionalDemonstration?.visualIdentityBindings || { yimma: "canonical_yimma", helper: "learner" },
      learnerOnScreenRequired: instructionalDemonstration?.learnerOnScreenRequired !== false,
      ...(instructionalDemonstration?.learnerOnScreenRequired === false ? {} : { learnerVisualIdentity: { ...learnerVisualIdentity } }),
      objectIds: [
        ...(instructionalDemonstration?.activeInstructionalObjects || []),
        compositionPlan.primaryFocus,
        ...(compositionPlan.secondaryFocus || []),
      ].filter((value, objectIndex, values) => Boolean(value) && values.indexOf(value) === objectIndex),
      constraints: [
        `camera:${sceneDirection.cameraPlanId}`,
        `composition:${sceneDirection.compositionPlanId}`,
        `attention:${sceneDirection.attentionGuidancePlanId}`,
        `pace:${sceneDirection.pacingPlanId}`,
        `sensory:${sceneDirection.sensorySafetyPlanId}`,
      ],
      order: index + 1,
    };
  });
}

function generateRenderRequest(renderPlan, directionBlueprint, characterPerformance, options = {}) {
  const timestamp = new Date().toISOString();
  const renderRequestId = `${renderPlan.renderPlanId}_request_${Date.now()}`;
  const learnerVisualIdentity = resolveLearnerVisualIdentityContract({
    childId: characterPerformance.childId,
    learnerVisualIdentity: options.learnerVisualIdentity,
  });
  return {
    contractName: RENDER_REQUEST_CONTRACT_NAME,
    contractVersion: RENDER_REQUEST_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: RENDER_BRAIN_PRODUCER,
    requestId: renderRequestId,
    renderRequestId,
    renderPlanId: renderPlan.renderPlanId,
    lessonId: characterPerformance.lessonId,
    performanceId: characterPerformance.performanceId,
    childId: characterPerformance.childId,
    learnerVisualIdentity,
    targetSkillId: characterPerformance.targetSkillId,
    mediaType: REQUEST_MEDIA_TYPES[renderPlan.selectedMediaType],
    sceneRequests: buildSceneRequests(
      renderPlan,
      directionBlueprint,
      characterPerformance,
      learnerVisualIdentity
    ),
    qualityRequirements: renderPlan.qualityRequirements,
    providerNeutralOutputRequirements: {
      mediaType: renderPlan.selectedMediaType,
      requiresAccessibility: renderPlan.capabilityRequirements.requiredCapabilities.includes("accessibility_captions"),
      requiresProvenance: true,
      requiresCharacterConsistency: true,
    },
    qualityVerificationHints: {
      expectedQualityStatus: renderPlan.fallbackPlan.manualReviewRequired ? "manual_review" : "passed",
      sceneCount: characterPerformance.scenePerformances.length,
    },
    fallbackRenderingMode: renderPlan.fallbackPlan.primaryAction,
  };
}

module.exports = {
  generateRenderRequest,
};
