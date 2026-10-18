"use strict";

const VISUAL_HIERARCHY = Object.freeze([
  "TEACHING_ACTION",
  "LEARNER",
  "REQUIRED_TEACHING_OBJECT",
  "YIMMA",
  "ENVIRONMENT",
]);

const NEGATIVE_VISUAL_CONSTRAINTS = Object.freeze([
  "NON_ESSENTIAL_PROP",
  "DECORATIVE_CLUTTER",
  "REPEATED_ENVIRONMENT_ELEMENT",
  "DISTRACTING_BACKGROUND_DETAIL",
]);

function referenceIds(entries) {
  return (entries || []).filter(Boolean).map((entry) => entry.assetId);
}

function buildProductionVisualDirection(request, referencePackage, options = {}) {
  const brush = referencePackage.objects.find((entry) => entry.semanticName === "hair_brush") || referencePackage.objects[0];
  const direction = {
    contractName: "ProductionSceneVisualDirection",
    schemaVersion: "1.0.0",
    visualHierarchy: VISUAL_HIERARCHY.map((role, index) => ({ priority: index + 1, role })),
    teachingFocus: {
      concept: "BRUSH_STARTS_AT_TOP_OF_HAIR",
      focusRegion: "learner hand + hairbrush bristles + top of learner hair",
      communicationIntent: "START_HERE_WITHOUT_TEXT",
    },
    subjectFraming: {
      cameraFraming: "MEDIUM",
      cameraDistance: "MEDIUM_CLOSE_EDUCATIONAL",
      learnerRole: "DOMINANT_PRIMARY_SUBJECT",
      yimmaRole: "VISIBLE_SECONDARY_SUPPORTIVE_INSTRUCTOR",
      requiredVisibleRegions: ["learner face", "learner raised hand", "hairbrush", "top of learner hair", "Yimma"],
      forbiddenCrops: ["learner face", "learner hand", "hairbrush", "top of learner hair", "Yimma"],
    },
    cameraIntent: {
      shotPurpose: "EDUCATIONAL_DEMONSTRATION",
      actionContactZoneScale: "LARGE_AND_EASY_TO_INSPECT",
      environmentDominance: "SUBORDINATE",
      negativeSpace: "CALM_OPEN_SPACE_AROUND_ACTION",
    },
    subjectScale: {
      learner: "DOMINANT",
      requiredContactZone: "LARGE_AND_READABLE_AT_LESSON_PLAYER_SIZE",
      yimma: "SECONDARY_SUPPORTIVE",
      environment: "BACKGROUND_CONTEXT",
    },
    actionVisibility: {
      relationships: request.teachingAction.relationships.map((entry) => ({
        relationshipId: entry.relationshipId,
        contactType: entry.contactType,
        targetBodyRegion: entry.targetBodyRegion,
        startPosition: entry.startPosition,
        motionVector: entry.motionVector,
        visibilityRequirement: entry.visibilityRequirement,
      })),
      contactZone: "HAIRBRUSH_BRISTLES_TOUCH_TOP_OF_HAIR",
      requiredContactVisibility: "VERY_HIGH",
      requirements: ["UNOBSTRUCTED", "VISUALLY_READABLE", "ADEQUATELY_SIZED", "NOT_HIDDEN_BY_HAIR", "NOT_HIDDEN_BY_HAND", "UNAMBIGUOUS"],
      forbiddenActionInterpretations: ["DOWNWARD_STROKE", "BRUSH_AWAY_FROM_HAIR", "BRUSH_HANDLE_CONTACT_ONLY"],
    },
    environmentComplexity: "MINIMAL",
    sensoryLoad: "LOW",
    identityPriority: {
      yimma: {
        authorityOrder: ["CANONICAL_IDENTITY", "POSE_GUIDANCE", "SCENE_INTERPRETATION"],
        canonicalIdentity: { referenceIds: referenceIds(referencePackage.yimma.canonicalReferences), authority: "VERY_HIGH" },
        poseGuidance: { referenceId: referencePackage.yimma.pose?.assetId || null, authority: "HIGH_POSE_ONLY" },
        preserve: ["face", "eye shape", "eye placement", "mouth", "head proportions", "gill number", "gill shape", "gill placement", "body silhouette", "limb proportions", "tail characteristics", "canonical palette", "material and skin appearance"],
        prohibit: ["generic axolotl substitution", "redesign", "alternate mascot interpretation", "altered facial structure", "altered gill structure", "different proportions", "unauthorized clothing", "unauthorized accessories", "materially changed palette"],
      },
      learner: {
        authorityOrder: ["CANONICAL_IDENTITY", "ACTION_POSE_GUIDANCE", "SCENE_INTERPRETATION"],
        canonicalIdentity: { referenceIds: referenceIds(referencePackage.learner.canonicalReferences), authority: "VERY_HIGH" },
        actionPoseGuidance: { referenceIds: referenceIds(referencePackage.learner.poseReferences), authority: "HIGH_ACTION_GEOMETRY" },
      },
    },
    objectPriority: {
      authorityOrder: ["APPROVED_STUDIO_OBJECT_IDENTITY", "SCENE_INTERPRETATION"],
      referenceId: brush?.assetId || null,
      authority: "HIGH",
      requiredCount: 1,
    },
    environmentGuidance: {
      referenceId: referencePackage.environment.assetId,
      authority: "MEDIUM_CONTEXT_ONLY",
      principle: "Retain only enough visual information to establish a coherent bathroom grooming context.",
      preferredCues: ["one sink or mirror cue", "soft simple surfaces", "open negative space"],
      sourceObjectsRequired: false,
    },
    compositionConstraints: [
      "teaching action is the immediate visual focal point",
      "learner occupies the dominant portion of the composition",
      "Yimma is clearly visible but smaller and secondary",
      "all subjects belong to one coherent integrated scene",
      "no instructional text in the image",
    ],
    negativeVisualConstraints: NEGATIVE_VISUAL_CONSTRAINTS.map((category) => ({ category, policy: "DISCOURAGE" })),
    educationalReadability: {
      immediateConceptRecognitionRequired: true,
      textRequired: false,
      successCondition: request.educationalIntent.successCondition,
    },
    continuityRequirements: {
      continuityStateId: request.continuity.continuityStateId,
      preserveYimmaIdentity: true,
      preserveLearnerIdentity: true,
      preserveObjectIdentity: true,
    },
  };
  if (options.regenerationSpecification) direction.regenerationAdjustments = options.regenerationSpecification.adjustments;
  return direction;
}

module.exports = { VISUAL_HIERARCHY, NEGATIVE_VISUAL_CONSTRAINTS, buildProductionVisualDirection };
