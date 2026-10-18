"use strict";

const { createVisualSceneSpecification } = require("./visualSceneSpecification");
const { createVisualEntitySpecification, ENTITY_TYPES } = require("./visualEntitySpecification");
const { createVisualRelationshipSpecification } = require("./visualRelationshipSpecification");
const { createVisualIdentityConstraint } = require("./visualIdentityConstraint");
const { createVisualContinuityConstraint } = require("./visualContinuityConstraint");
const { createVisualTeachingConstraint } = require("./visualTeachingConstraint");
const { validateVisualSceneSpecification } = require("./visualSynthesisValidator");

const COMPLEXITY_CLASSES = Object.freeze({
  STATIC_COMPOSITION: "STATIC_COMPOSITION",
  SPATIAL_RELATIONSHIP: "SPATIAL_RELATIONSHIP",
  PHYSICAL_INTERACTION: "PHYSICAL_INTERACTION",
  DEFORMABLE_INTERACTION: "DEFORMABLE_INTERACTION",
  MULTI_ACTOR_INTERACTION: "MULTI_ACTOR_INTERACTION",
});

const RENDER_STRATEGIES = Object.freeze({
  DETERMINISTIC_COMPOSITION: "DETERMINISTIC_COMPOSITION",
  COHERENT_VISUAL_SYNTHESIS: "COHERENT_VISUAL_SYNTHESIS",
  BLOCKED_UNSUPPORTED: "BLOCKED_UNSUPPORTED",
});

const COHERENCE_REQUIREMENTS = Object.freeze([
  "ANATOMICAL_COHERENCE",
  "OBJECT_INTERACTION_COHERENCE",
  "CONTACT_COHERENCE",
  "DEPTH_COHERENCE",
  "LIGHTING_COHERENCE",
  "STYLE_COHERENCE",
  "IDENTITY_COHERENCE",
  "TEACHING_ACTION_COHERENCE",
  "SENSORY_COHERENCE",
]);

function normalizeEntityType(entityType) {
  const normalized = String(entityType || "").trim().toUpperCase();
  if (normalized === "LEARNER" || normalized === "YIMMA") {
    return ENTITY_TYPES.CHARACTER;
  }
  if (normalized === "OBJECT") {
    return ENTITY_TYPES.OBJECT;
  }
  if (normalized === "ENVIRONMENT") {
    return ENTITY_TYPES.ENVIRONMENT;
  }
  return ENTITY_TYPES.ABSTRACT_TARGET;
}

function normalizeRelationshipType(value) {
  const normalized = String(value || "").trim().toUpperCase();
  const mapping = {
    ATTACHED_TO_ACTOR: "HOLDS",
    MANIPULATES: "HOLDS",
    MOTION_ATTACHMENT: "HOLDS",
    HOLDS: "HOLDS",
    SURFACE_CONTACT: "CONTACT",
    CONTACTS: "CONTACT",
    SUPPORTS_DEMONSTRATION: "SUPPORTS_ACTION",
    SUPPORTS_ACTION: "SUPPORTS_ACTION",
    POINTS_TO: "POINTS_TO",
    INSERTS_INTO: "INSERTS_INTO",
    WEARS: "WEARS",
    LOOKS_AT: "LOOKS_AT",
    NEAR: "NEAR",
    ABOVE: "ABOVE",
  };
  return mapping[normalized] || normalized;
}

function buildEvidenceForRelationship(relationshipType, source = {}) {
  switch (relationshipType) {
    case "HOLDS":
      return [
        "HAND_CONFORMS_TO_OBJECT",
        "OBJECT_PARTIALLY_OCCLUDED_BY_GRIP",
        "OBJECT_ORIENTATION_PHYSICALLY_PLAUSIBLE",
      ];
    case "CONTACT":
      return [
        "VISIBLE_CONTACT",
        "NO_VISIBLE_GAP",
        "PHYSICALLY_PLAUSIBLE_CONTACT",
      ];
    case "POINTS_TO":
      return [
        "CLEAR_POINTING_DIRECTION",
        "OBJECT_REMAINS_VISIBLE",
      ];
    case "INSERTS_INTO":
      return [
        "OPENING_AND_INSERTED_OBJECT_VISIBLY_ALIGNED",
        "PARTIAL_OCCLUSION_MATCHES_INSERTION",
      ];
    case "SUPPORTS_ACTION":
      return source.targetObject === "learner_action"
        ? ["SUPPORTING_CHARACTER_VISIBLE", "SUPPORT_DOES_NOT_COMPETE_WITH_ACTION"]
        : ["SUPPORTING_CHARACTER_VISIBLE"];
    default:
      return ["RELATIONSHIP_VISUALLY_OBSERVABLE"];
  }
}

function classifySynthesisComplexity(input) {
  const relationships = Array.isArray(input.relationships) ? input.relationships : [];
  const actorEntities = new Set(
    (Array.isArray(input.entities) ? input.entities : [])
      .filter((entity) => entity.entityType === ENTITY_TYPES.CHARACTER)
      .map((entity) => entity.entityId)
  );

  const hasDeformable = relationships.some(
    (relationship) =>
      relationship.deformableInteraction === true ||
      relationship.relationshipType === "INSERTS_INTO" ||
      relationship.relationshipType === "WEARS"
  );
  if (hasDeformable) {
    return COMPLEXITY_CLASSES.DEFORMABLE_INTERACTION;
  }

  const hasPhysical = relationships.some((relationship) =>
    ["HOLDS", "CONTACT"].includes(relationship.relationshipType)
  );
  if (hasPhysical) {
    return COMPLEXITY_CLASSES.PHYSICAL_INTERACTION;
  }

  const activeCharacters = new Set();
  relationships.forEach((relationship) => {
    if (actorEntities.has(relationship.subject.entityId)) {
      activeCharacters.add(relationship.subject.entityId);
    }
    if (actorEntities.has(relationship.object.entityId)) {
      activeCharacters.add(relationship.object.entityId);
    }
  });
  if (activeCharacters.size > 1) {
    return COMPLEXITY_CLASSES.MULTI_ACTOR_INTERACTION;
  }

  const hasSpatial = relationships.some((relationship) =>
    ["POINTS_TO", "LOOKS_AT", "NEAR", "ABOVE"].includes(relationship.relationshipType)
  );
  if (hasSpatial) {
    return COMPLEXITY_CLASSES.SPATIAL_RELATIONSHIP;
  }

  return COMPLEXITY_CLASSES.STATIC_COMPOSITION;
}

function decideRenderStrategy({
  complexityClassification,
  unresolvedBlockers,
  synthesisRequirements,
}) {
  if (Array.isArray(unresolvedBlockers) && unresolvedBlockers.length > 0) {
    return RENDER_STRATEGIES.BLOCKED_UNSUPPORTED;
  }

  if (
    complexityClassification === COMPLEXITY_CLASSES.PHYSICAL_INTERACTION ||
    complexityClassification === COMPLEXITY_CLASSES.DEFORMABLE_INTERACTION ||
    complexityClassification === COMPLEXITY_CLASSES.MULTI_ACTOR_INTERACTION
  ) {
    return synthesisRequirements.integratedInteractionAssetAvailable === true
      ? RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION
      : RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS;
  }

  if (complexityClassification === COMPLEXITY_CLASSES.SPATIAL_RELATIONSHIP) {
    return synthesisRequirements.deterministicCompositionEligible === true
      ? RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION
      : RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS;
  }

  return RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION;
}

function buildEntitySpecifications(input) {
  const nodes = Array.isArray(input.ownershipGraph?.nodes) ? input.ownershipGraph.nodes : [];
  const assetBindingsByEntity = new Map();
  for (const binding of Array.isArray(input.ownershipGraph?.assetBindings) ? input.ownershipGraph.assetBindings : []) {
    const entityId =
      binding.ownerParticipantId ||
      binding.objectInstanceId ||
      binding.assetSemanticName ||
      binding.bindingRole;
    if (entityId && !assetBindingsByEntity.has(entityId)) {
      assetBindingsByEntity.set(entityId, binding);
    }
  }

  const primaryFocus = input.visualDirection?.compositionPlan?.primaryFocus || null;
  const attentionTarget =
    input.visualDirection?.motionAttentionIntent?.targets?.[0]?.targetSemantic ||
    primaryFocus ||
    null;

  return nodes
    .map((node) => {
      const binding = assetBindingsByEntity.get(node.entityId) || null;
      const identityAuthority = {
        continuityId: node.continuityId || null,
        assetId: binding?.assetId || node.authoritativeAssetId || null,
        characterId:
          node.entityId === "yimma"
            ? "yimma"
            : node.entityType === "LEARNER"
              ? "generic_stylized_child_v1"
              : null,
        semanticId: binding?.entityComposition?.primaryEntity?.entityId || node.semanticName || node.entityId,
      };

      const requiredState = {};
      if (node.entityType === "LEARNER") {
        requiredState.bodyState = "STANDING";
        requiredState.attentionTarget = attentionTarget;
      }
      if (node.entityId === "yimma") {
        requiredState.role = "SUPPORTIVE_GUIDE";
        requiredState.attentionTarget = "learner_action";
      }
      if (node.entityType === "OBJECT") {
        requiredState.visibilityPriority = node.entityId === primaryFocus ? "PRIMARY" : "SUPPORTING";
      }
      if (node.entityType === "ENVIRONMENT") {
        requiredState.environmentRole = "TEACHING_CONTEXT";
      }

      return createVisualEntitySpecification({
        entityId: node.entityId,
        entityType: normalizeEntityType(node.entityType),
        displayRole: node.role || binding?.bindingRole || null,
        identityAuthority,
        requiredState,
        teachingRole:
          node.entityId === primaryFocus ? "PRIMARY_TEACHING_TARGET" : node.entityId === "yimma" ? "SUPPORTIVE_GUIDE" : null,
        continuityId: node.continuityId || null,
        observableFeatures:
          node.entityId === "yimma"
            ? ["canonical_identity", "supportive_presence"]
            : node.entityId === primaryFocus
              ? ["required_object_visibility"]
              : ["scene_presence"],
        sourceAuthorities: binding ? [binding.bindingRole || "OWNERSHIP_GRAPH"] : ["OWNERSHIP_GRAPH"],
      });
    })
    .sort((left, right) => left.entityId.localeCompare(right.entityId));
}

function buildRelationshipSpecifications(input) {
  const sourceEdges = Array.isArray(input.ownershipGraph?.edges) ? input.ownershipGraph.edges : [];
  const relationshipMap = new Map();

  for (const edge of sourceEdges) {
    const relationshipType = normalizeRelationshipType(edge.relationshipType);
    if (!["HOLDS", "CONTACT", "SUPPORTS_ACTION", "POINTS_TO", "INSERTS_INTO", "WEARS", "LOOKS_AT", "NEAR", "ABOVE"].includes(relationshipType)) {
      continue;
    }
    relationshipMap.set(edge.edgeId, {
      relationshipId: edge.edgeId,
      relationshipType,
      subject: {
        entityId: edge.sourceEntityId,
        region: edge.sourceRegion || null,
      },
      object: {
        entityId: edge.targetEntityId,
        region: edge.targetRegion || null,
      },
      authority: edge.authority || null,
      requiredVisualEvidence: buildEvidenceForRelationship(relationshipType, {
        targetObject: edge.targetEntityId,
      }),
      deformableInteraction: relationshipType === "INSERTS_INTO" || relationshipType === "WEARS",
      observablePriority: relationshipType === "CONTACT" ? "VERY_HIGH" : "HIGH",
    });
  }

  for (const relationship of Array.isArray(input.teachingAction?.objectRelationships) ? input.teachingAction.objectRelationships : []) {
    const relationshipId = relationship.relationshipId;
    if (!relationshipMap.has(relationshipId)) {
      relationshipMap.set(relationshipId, {
        relationshipId,
        relationshipType: normalizeRelationshipType(relationship.relationshipType),
        subject: {
          entityId: relationship.actorParticipantId,
          region: relationship.actorBodyPart || null,
        },
        object: {
          entityId: relationship.objectId,
          region: "handle",
        },
        authority: "TEACHING_ACTION",
        requiredVisualEvidence: buildEvidenceForRelationship("HOLDS"),
        observablePriority: "VERY_HIGH",
      });
    }
  }

  for (const relationship of Array.isArray(input.teachingAction?.contactRelationships) ? input.teachingAction.contactRelationships : []) {
    const relationshipId = relationship.contactId;
    if (!relationshipMap.has(relationshipId)) {
      relationshipMap.set(relationshipId, {
        relationshipId,
        relationshipType: normalizeRelationshipType(relationship.contactType),
        subject: {
          entityId: relationship.sourceObjectId || relationship.sourceParticipantId,
          region: relationship.sourceRegion || null,
        },
        object: {
          entityId: relationship.targetParticipantId || relationship.targetObjectId,
          region: relationship.startSpatialIntent || relationship.targetRegion || null,
        },
        authority: "TEACHING_ACTION",
        requiredVisualEvidence: buildEvidenceForRelationship("CONTACT"),
        observablePriority: relationship.visibilityPriority || "VERY_HIGH",
      });
    }
  }

  return [...relationshipMap.values()]
    .map((relationship) => createVisualRelationshipSpecification(relationship))
    .sort((left, right) => left.relationshipId.localeCompare(right.relationshipId));
}

function buildIdentityConstraints(input, entities) {
  const yimmaMotion = Array.isArray(input.motionPlan?.participantMotions)
    ? input.motionPlan.participantMotions.find((motion) => motion.participantId === "yimma")
    : null;

  return entities.map((entity) =>
    createVisualIdentityConstraint({
      constraintId: `${entity.entityId}_identity_constraint`,
      entityId: entity.entityId,
      continuityId: entity.continuityId,
      immutableTraits:
        entity.entityId === "yimma"
          ? [
              "canonical_fingerprint",
              "face_geometry",
              "eye_geometry",
              "gill_geometry",
              "silhouette",
              "proportions",
              "palette",
              "material_language",
            ]
          : entity.entityId === "learner"
            ? [
                "canonical_face_identity",
                "hairstyle",
                "skin_tone",
                "clothing",
                "body_proportions",
                "age_presentation",
                "dominant_hand",
              ]
            : entity.entityType === ENTITY_TYPES.OBJECT
              ? [
                  "object_identity",
                  "color_material_family",
                  "geometry",
                ]
              : [
                  "layout_identity",
                  "approved_environment_family",
                ],
      identityAuthority: {
        ...entity.identityAuthority,
        canonicalFingerprint: entity.entityId === "yimma" ? yimmaMotion?.canonicalFingerprint || null : null,
      },
      sourceAuthorities: entity.sourceAuthorities,
    })
  );
}

function buildContinuityConstraints(input, entities) {
  return entities
    .filter((entity) => entity.continuityId)
    .map((entity) =>
      createVisualContinuityConstraint({
        constraintId: `${entity.entityId}_continuity_constraint`,
        entityId: entity.entityId,
        continuityId: entity.continuityId,
        continuityScope:
          entity.entityId === "yimma"
            ? ["identity", "pose_family", "palette", "material_language"]
            : entity.entityId === "learner"
              ? ["identity", "clothing", "body_proportions", "hairstyle"]
              : entity.entityType === ENTITY_TYPES.OBJECT
                ? ["object_identity", "geometry", "material_family"]
                : ["layout", "prop_relationships", "camera_context"],
        sourceAuthority: "CONTINUITY_STATE",
      })
    )
    .sort((left, right) => left.constraintId.localeCompare(right.constraintId));
}

function buildTeachingConstraints(input) {
  const contactRelationships = Array.isArray(input.teachingAction?.contactRelationships)
    ? input.teachingAction.contactRelationships
    : [];
  const teachingIntent =
    input.teachingAction?.defaultMotionIntent ||
    input.teachingAction?.actionSemantic ||
    "RENDER_REQUIRED_TEACHING_ACTION";
  const requiredObservableFacts = [
    ...(Array.isArray(input.teachingAction?.observableSuccess) ? input.teachingAction.observableSuccess : []),
    ...(Array.isArray(input.teachingAction?.startStateRequirements) ? input.teachingAction.startStateRequirements : []),
    ...(Array.isArray(input.teachingAction?.endStateRequirements) ? input.teachingAction.endStateRequirements : []),
  ];
  const primaryAttentionTarget =
    input.visualDirection?.motionAttentionIntent?.targets?.[0]?.targetSemantic ||
    input.visualDirection?.attentionGuidance?.attentionTarget ||
    contactRelationships[0]?.startSpatialIntent ||
    input.teachingAction?.primaryObjectId ||
    "required_teaching_action";

  return [
    createVisualTeachingConstraint({
      constraintId: `${input.sceneId}_teaching_visibility`,
      teachingIntent,
      requiredObservableFacts,
      primaryAttentionTarget,
      ambiguityPolicy: "REJECT_IF_ACTION_NOT_IMMEDIATELY_READABLE",
      educationalAuthority: "TEACHING_ACTION",
    }),
  ];
}

function buildSynthesisRequirements(input, relationships, complexityClassification) {
  const sensoryConstraints = Array.isArray(input.sceneRequest?.sensoryConstraints)
    ? input.sceneRequest.sensoryConstraints
    : Array.isArray(input.teachingAction?.sensoryConsiderations)
      ? input.teachingAction.sensoryConsiderations
      : [];

  return {
    integratedInteractionAssetAvailable: false,
    deterministicCompositionEligible:
      complexityClassification === COMPLEXITY_CLASSES.STATIC_COMPOSITION ||
      complexityClassification === COMPLEXITY_CLASSES.SPATIAL_RELATIONSHIP,
    coherenceRequirements: [...COHERENCE_REQUIREMENTS],
    physicalRelationshipRequirements: relationships
      .filter((relationship) => ["HOLDS", "CONTACT", "INSERTS_INTO", "WEARS"].includes(relationship.relationshipType))
      .map((relationship) => ({
        relationshipId: relationship.relationshipId,
        relationshipType: relationship.relationshipType,
        requiredVisualEvidence: relationship.requiredVisualEvidence,
      })),
    sensoryLoad: sensoryConstraints,
    zeroProviderExecution: true,
    zeroNetworkExecution: true,
  };
}

function buildCompositionIntent(input) {
  return {
    cameraPlan: input.visualDirection?.cameraPlan || {},
    compositionPlan: input.visualDirection?.compositionPlan || {},
    attentionGuidance: input.visualDirection?.attentionGuidance || {},
    productionBridge: input.visualDirection?.productionBridge || {},
    projection: input.sceneRequest?.compositionIntentProjection || input.candidateRequest?.compositionIntentProjection || {},
  };
}

function createVisualSynthesisPlanner() {
  function planVisualSceneSpecification(input) {
    const entities = buildEntitySpecifications(input);
    const relationships = buildRelationshipSpecifications(input);
    const teachingConstraints = buildTeachingConstraints(input);
    const complexityClassification = classifySynthesisComplexity({
      entities,
      relationships,
    });
    const synthesisRequirements = buildSynthesisRequirements(input, relationships, complexityClassification);
    const renderStrategy = decideRenderStrategy({
      complexityClassification,
      unresolvedBlockers: [],
      synthesisRequirements,
    });
    const specification = createVisualSceneSpecification({
      sceneId: input.sceneId,
      lessonId: input.lessonId,
      skillId: input.skillId,
      entities,
      relationships,
      teachingConstraints,
      identityConstraints: buildIdentityConstraints(input, entities),
      continuityConstraints: buildContinuityConstraints(input, entities),
      compositionIntent: buildCompositionIntent(input),
      sensoryConstraints: {
        scene: Array.isArray(input.sceneRequest?.sensoryConstraints) ? input.sceneRequest.sensoryConstraints : [],
        action: Array.isArray(input.teachingAction?.sensoryConsiderations) ? input.teachingAction.sensoryConsiderations : [],
      },
      synthesisRequirements,
      complexityClassification,
      renderStrategyDecision: {
        strategy: renderStrategy,
        rationale:
          renderStrategy === RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS
            ? "Semantic relationships require coherent physical integration beyond flat asset proximity."
            : "Current semantic relationships remain satisfiable by deterministic composition.",
      },
      provenance: {
        sourceContracts: {
          lessonStep: input.sourceContracts.lessonStep,
          teachingAction: input.sourceContracts.teachingAction,
          motionPlan: input.sourceContracts.motionPlan,
          visualDirection: input.sourceContracts.visualDirection,
          ownershipGraph: input.sourceContracts.ownershipGraph,
          sceneRequest: input.sourceContracts.sceneRequest,
          candidateRequest: input.sourceContracts.candidateRequest,
        },
        authorities: [
          "LESSON_STEP",
          "TEACHING_ACTION",
          "MOTION_BRAIN",
          "VISUAL_DIRECTOR",
          "ENTITY_OWNERSHIP",
          "CONTINUITY",
        ],
      },
    });

    validateVisualSceneSpecification(specification);
    return specification;
  }

  return {
    planVisualSceneSpecification,
  };
}

module.exports = {
  COHERENCE_REQUIREMENTS,
  COMPLEXITY_CLASSES,
  RENDER_STRATEGIES,
  classifySynthesisComplexity,
  decideRenderStrategy,
  createVisualSynthesisPlanner,
};
