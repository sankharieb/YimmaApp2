"use strict";

const { RENDER_STRATEGIES } = require("../visual-synthesis");
const {
  buildDeterministicHash,
  createSemanticSnapshot,
} = require("./conditioningDiagnostics");
const {
  collectRestrictedFieldHits,
  validateConditioningPackage,
  validateConditioningSourceSpecification,
} = require("./conditioningValidator");
const { createVisualSynthesisConditioningPackage } = require("./visualSynthesisConditioningPackage");
const { compileIdentityConditioning } = require("./identityConditioningCompiler");
const { compileEntityRegions } = require("./entityRegionCompiler");
const { compilePoseGuidance } = require("./poseGuidanceCompiler");
const { compileRelationshipGraph } = require("./relationshipGraphCompiler");
const { CONTACT_RELATIONSHIP_TYPES, compileContactMap } = require("./contactMapCompiler");

const CONDITIONING_READINESS_STATUSES = Object.freeze({
  READY: "READY",
  BLOCKED: "BLOCKED",
});

const CHANNEL_NAMES = Object.freeze({
  IDENTITY: "IDENTITY",
  ENTITY_REGION: "ENTITY_REGION",
  POSE: "POSE",
  RELATIONSHIP_GRAPH: "RELATIONSHIP_GRAPH",
  CONTACT_MAP: "CONTACT_MAP",
  DEPTH: "DEPTH",
  ATTENTION: "ATTENTION",
  STYLE: "STYLE",
  CONTINUITY: "CONTINUITY",
  SENSORY: "SENSORY",
  NEGATIVE_CONSTRAINTS: "NEGATIVE_CONSTRAINTS",
  OUTPUT_REQUIREMENTS: "OUTPUT_REQUIREMENTS",
});

function buildSourceSpecificationId(specification) {
  return [
    specification.sceneId,
    specification.lessonId,
    specification.specificationVersion,
  ].join(":");
}

function compileDepthIntent(specification) {
  const primaryFocusId = specification.compositionIntent?.compositionPlan?.primaryFocus || null;
  const contactEntityIds = new Set();
  const holdEntityIds = new Set();

  specification.relationships.forEach((relationship) => {
    if (relationship.relationshipType === "CONTACT") {
      contactEntityIds.add(relationship.subject.entityId);
      contactEntityIds.add(relationship.object.entityId);
    }
    if (relationship.relationshipType === "HOLDS") {
      holdEntityIds.add(relationship.subject.entityId);
      holdEntityIds.add(relationship.object.entityId);
    }
  });

  return {
    layers: specification.entities.map((entity) => ({
      entityId: entity.entityId,
      depthPriority:
        entity.entityId === primaryFocusId
          ? "PRIMARY_DEPTH_FOCUS"
          : entity.entityType === "ENVIRONMENT"
            ? "BACKGROUND_CONTEXT"
            : entity.entityId === "yimma"
              ? "SECONDARY_CHARACTER_LAYER"
              : "PRIMARY_CHARACTER_LAYER",
      overlapIntent:
        entity.entityType === "ENVIRONMENT"
          ? "NO_FOREGROUND_OCCLUSION"
          : contactEntityIds.has(entity.entityId)
            ? "CONTACT_SURFACE_OVERLAP_REQUIRED"
            : holdEntityIds.has(entity.entityId)
              ? "GRIP_OCCLUSION_ALLOWED"
              : "VISIBLE_WITH_CLEAR_SEPARATION",
    })),
    interactionRequirements: specification.relationships
      .filter((relationship) => CONTACT_RELATIONSHIP_TYPES.includes(relationship.relationshipType))
      .map((relationship) => ({
        relationshipId: relationship.relationshipId,
        relationshipType: relationship.relationshipType,
        depthRule:
          relationship.relationshipType === "HOLDS"
            ? "OBJECT_PARTIALLY_OCCLUDED_BY_GRIP"
            : relationship.relationshipType === "CONTACT"
              ? "CONTACT_SURFACES_OVERLAP_WITHOUT_GAP"
              : relationship.relationshipType === "INSERTS_INTO"
                ? "INSERTED_ENTITY_PARTIALLY_OCCLUDED_BY_CONTAINER"
                : "ENCLOSED_ENTITY_VISUALLY_SEATED",
      })),
    forbiddenStates: [
      "NO_FLOATING_OBJECT",
      "NO_CONTACT_GAP",
      "NO_BACKGROUND_DOMINANCE",
    ],
  };
}

function compileAttentionMap(specification) {
  const attentionTarget =
    specification.teachingConstraints[0]?.primaryAttentionTarget ||
    specification.compositionIntent?.attentionGuidance?.attentionTarget ||
    specification.compositionIntent?.compositionPlan?.primaryFocus ||
    null;

  const focusTargets = [];
  if (attentionTarget) {
    focusTargets.push({
      target: attentionTarget,
      priority: "PRIMARY",
      timingRelevance: "IMMEDIATE",
      reasonCodes: [
        "TEACHING_VISIBILITY_PRIMARY_TARGET",
        "COMPOSITION_PRIMARY_FOCUS_ALIGNMENT",
      ],
    });
  }

  specification.entities
    .filter((entity) => entity.entityType === "CHARACTER")
    .forEach((entity) => {
      focusTargets.push({
        target: entity.entityId,
        priority: entity.entityId === "yimma" ? "TERTIARY" : "SECONDARY",
        timingRelevance: "PERSISTENT",
        reasonCodes: [
          entity.entityId === "yimma" ? "SUPPORT_GUIDE_PRESENT" : "ACTION_SUBJECT_VISIBLE",
        ],
      });
    });

  return {
    targets: focusTargets,
  };
}

function compileStyleConstraints(specification) {
  const compositionPlan = specification.compositionIntent?.compositionPlan || {};
  const sensoryLoad = [
    ...((specification.sensoryConstraints && specification.sensoryConstraints.scene) || []),
    ...((specification.sensoryConstraints && specification.sensoryConstraints.action) || []),
  ];

  return {
    constraints: [
      "YIMMA_VISUAL_LANGUAGE",
      "CHILD_FRIENDLY_EDUCATIONAL_READABILITY",
      "CONSISTENT_CHARACTER_PROPORTIONS",
      "COHERENT_SCENE_LIGHTING",
      compositionPlan.backgroundComplexity
        ? `BACKGROUND_COMPLEXITY_${String(compositionPlan.backgroundComplexity).toUpperCase()}`
        : "BACKGROUND_COMPLEXITY_UNSPECIFIED",
      sensoryLoad.includes("LOW_SENSORY_LOAD")
        ? "LOW_SENSORY_CLUTTER"
        : "SENSORY_PROFILE_DEFINED_BY_SCENE",
    ],
  };
}

function compileContinuityConditioning(specification) {
  return {
    entities: specification.continuityConstraints.map((constraint) => ({
      entityId: constraint.entityId,
      continuityId: constraint.continuityId,
      continuityScope: [...(constraint.continuityScope || [])].sort(),
      sourceAuthority: constraint.sourceAuthority || null,
    })),
  };
}

function compileSensoryConditioning(specification) {
  const constraints = [
    ...((specification.sensoryConstraints && specification.sensoryConstraints.scene) || []),
    ...((specification.sensoryConstraints && specification.sensoryConstraints.action) || []),
  ];

  return {
    constraints: [...new Set(constraints)].sort(),
  };
}

function compileNegativeConstraints(specification) {
  const constraints = new Set([
    "NO_TEXT_OVERLAYS",
    "NO_DECORATIVE_CLUTTER",
    "NO_CHARACTER_DUPLICATION",
    "NO_IDENTITY_DRIFT",
  ]);

  specification.relationships.forEach((relationship) => {
    if (relationship.relationshipType === "HOLDS") {
      constraints.add(`NO_FLOATING_${String(relationship.object.entityId).toUpperCase()}`);
      constraints.add(`NO_VISIBLE_GAP_${String(relationship.subject.entityId).toUpperCase()}_${String(relationship.object.entityId).toUpperCase()}`);
      constraints.add(`NO_SECONDARY_OWNER_${String(relationship.object.entityId).toUpperCase()}`);
    }
    if (relationship.relationshipType === "CONTACT") {
      constraints.add(
        `NO_VISIBLE_GAP_${String(relationship.subject.entityId).toUpperCase()}_${String(relationship.object.entityId).toUpperCase()}`
      );
      constraints.add(`NO_CONTACT_AMBIGUITY_${String(relationship.relationshipId).toUpperCase()}`);
    }
    if (relationship.relationshipType === "POINTS_TO") {
      constraints.add(`NO_OCCLUDED_TARGET_${String(relationship.object.entityId).toUpperCase()}`);
    }
    if (relationship.relationshipType === "INSERTS_INTO") {
      constraints.add(`NO_MISALIGNED_INSERTION_${String(relationship.relationshipId).toUpperCase()}`);
    }
  });

  return {
    constraints: [...constraints].sort(),
  };
}

function compileOutputRequirements(specification, options) {
  const outputDefaults = options.outputDefaults || {};
  return {
    targetAspectRatio: outputDefaults.targetAspectRatio || "4:3",
    targetDimensions: outputDefaults.targetDimensions || {
      width: 1024,
      height: 768,
    },
    imageFormatIntent: outputDefaults.imageFormatIntent || "PNG",
    alphaRequirement: outputDefaults.alphaRequirement || "OPAQUE_SCENE_OUTPUT",
    qualityTier: outputDefaults.qualityTier || "PRODUCTION",
    humanReviewRequired: outputDefaults.humanReviewRequired !== false,
    productionLineageRequired: outputDefaults.productionLineageRequired !== false,
    renderStrategy: specification.renderStrategyDecision.strategy,
  };
}

function compileCapabilityManifest(specification, compiledChannels) {
  const requiredChannels = [
    CHANNEL_NAMES.IDENTITY,
    CHANNEL_NAMES.ENTITY_REGION,
    CHANNEL_NAMES.POSE,
    CHANNEL_NAMES.RELATIONSHIP_GRAPH,
    CHANNEL_NAMES.DEPTH,
    CHANNEL_NAMES.ATTENTION,
    CHANNEL_NAMES.STYLE,
    CHANNEL_NAMES.CONTINUITY,
    CHANNEL_NAMES.SENSORY,
    CHANNEL_NAMES.NEGATIVE_CONSTRAINTS,
    CHANNEL_NAMES.OUTPUT_REQUIREMENTS,
  ];

  if (compiledChannels.contactMap.required) {
    requiredChannels.splice(4, 0, CHANNEL_NAMES.CONTACT_MAP);
  }

  return {
    requiredChannels,
    executorPath:
      specification.renderStrategyDecision.strategy === RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS
        ? "COHERENT_VISUAL_SYNTHESIS"
        : "DETERMINISTIC_COMPOSITION",
    futureAdapterBoundary: {
      supports: "conditioning_package",
      prepareExecution: "adapter_specific",
      execute: "adapter_specific",
      normalizeResult: "adapter_specific",
    },
  };
}

function evaluateConditioningReadiness(conditioningPackage, specification) {
  const blockers = [];

  if (conditioningPackage.identityConditioning.entities.length === 0) {
    blockers.push("IDENTITY_CONDITIONING_INCOMPLETE");
  }
  if (conditioningPackage.entityRegions.entities.length !== specification.entities.length) {
    blockers.push("ENTITY_REGION_INCOMPLETE");
  }
  if (conditioningPackage.poseGuidance.entities.length === 0) {
    blockers.push("POSE_GUIDANCE_INCOMPLETE");
  }
  if (conditioningPackage.relationshipGraph.relationships.length === 0) {
    blockers.push("RELATIONSHIP_GRAPH_INCOMPLETE");
  }
  const requiredContactCount = specification.relationships.filter((relationship) =>
    CONTACT_RELATIONSHIP_TYPES.includes(relationship.relationshipType)
  ).length;
  if (conditioningPackage.contactMap.required && conditioningPackage.contactMap.contacts.length < requiredContactCount) {
    blockers.push("CONTACT_MAP_INCOMPLETE");
  }
  const expectedPhysicalRelationships = new Set(
    ((specification.synthesisRequirements && specification.synthesisRequirements.physicalRelationshipRequirements) || [])
      .filter((relationship) => CONTACT_RELATIONSHIP_TYPES.includes(relationship.relationshipType))
      .map((relationship) => relationship.relationshipId)
  );
  const compiledContactRelationships = new Set(
    conditioningPackage.contactMap.contacts.map((contact) => contact.contactId)
  );
  if (
    [...expectedPhysicalRelationships].some(
      (relationshipId) => !compiledContactRelationships.has(relationshipId)
    )
  ) {
    blockers.push("CONTACT_MAP_INCOMPLETE");
  }
  if (!conditioningPackage.depthIntent.layers.length) {
    blockers.push("DEPTH_INTENT_MISSING");
  }
  if (!conditioningPackage.attentionMap.targets.length) {
    blockers.push("ATTENTION_MAP_MISSING");
  }
  if (!conditioningPackage.styleConstraints.constraints.length) {
    blockers.push("STYLE_CONSTRAINTS_MISSING");
  }
  if (!conditioningPackage.continuityConstraints.entities.length) {
    blockers.push("CONTINUITY_CONDITIONING_MISSING");
  }
  if (!conditioningPackage.sensoryConstraints.constraints.length) {
    blockers.push("SENSORY_CONDITIONING_MISSING");
  }
  if (!conditioningPackage.negativeConstraints.constraints.length) {
    blockers.push("NEGATIVE_CONSTRAINTS_MISSING");
  }
  if (!conditioningPackage.outputRequirements.targetDimensions) {
    blockers.push("OUTPUT_REQUIREMENTS_MISSING");
  }
  if (collectRestrictedFieldHits(conditioningPackage).length > 0) {
    blockers.push("VENDOR_FIELDS_PRESENT");
  }

  return {
    status: blockers.length === 0 ? CONDITIONING_READINESS_STATUSES.READY : CONDITIONING_READINESS_STATUSES.BLOCKED,
    blockers: blockers.sort(),
  };
}

function createCompiler(options = {}) {
  const compilerOptions = {
    outputDefaults: {
      targetAspectRatio: "4:3",
      targetDimensions: { width: 1024, height: 768 },
      imageFormatIntent: "PNG",
      alphaRequirement: "OPAQUE_SCENE_OUTPUT",
      qualityTier: "PRODUCTION",
      humanReviewRequired: true,
      productionLineageRequired: true,
      ...(options.outputDefaults || {}),
    },
  };

  function compile(specification) {
    validateConditioningSourceSpecification(specification);

    const compiledChannels = {
      identityConditioning: compileIdentityConditioning(specification),
      entityRegions: compileEntityRegions(specification),
      poseGuidance: compilePoseGuidance(specification),
      relationshipGraph: compileRelationshipGraph(specification),
      contactMap: compileContactMap(specification),
      depthIntent: compileDepthIntent(specification),
      attentionMap: compileAttentionMap(specification),
      styleConstraints: compileStyleConstraints(specification),
      continuityConstraints: compileContinuityConditioning(specification),
      sensoryConstraints: compileSensoryConditioning(specification),
      negativeConstraints: compileNegativeConstraints(specification),
      outputRequirements: compileOutputRequirements(specification, compilerOptions),
    };

    const packageSkeleton = {
      sourceVisualSceneSpecificationId: buildSourceSpecificationId(specification),
      sceneId: specification.sceneId,
      lessonId: specification.lessonId,
      ...compiledChannels,
      synthesisComplexity: specification.complexityClassification,
      renderStrategy: specification.renderStrategyDecision.strategy,
      capabilityManifest: compileCapabilityManifest(specification, compiledChannels),
      provenance: {
        sourceContracts: specification.provenance.sourceContracts,
        authorities: [...(specification.provenance.authorities || [])].sort(),
      },
    };

    const semanticHash = buildDeterministicHash(packageSkeleton);
    const readiness = evaluateConditioningReadiness(packageSkeleton, specification);
    const conditioningPackage = createVisualSynthesisConditioningPackage({
      packageId: `conditioning_${semanticHash.slice(0, 16)}`,
      deterministicHash: semanticHash,
      readiness,
      ...packageSkeleton,
    });

    validateConditioningPackage(conditioningPackage);

    return conditioningPackage;
  }

  return {
    compile,
    evaluateReadiness: (conditioningPackage, specification) =>
      evaluateConditioningReadiness(conditioningPackage, specification),
    createSemanticSnapshot,
  };
}

module.exports = {
  CONDITIONING_READINESS_STATUSES,
  CHANNEL_NAMES,
  createCompiler,
};
