"use strict";

function normalizePlacement(value) {
  const normalized = String(value || "").trim().toUpperCase();
  if (normalized.includes("LEFT")) {
    return "LEFT_SUPPORT_ZONE";
  }
  if (normalized.includes("RIGHT")) {
    return "RIGHT_SUPPORT_ZONE";
  }
  return "CENTER_ACTION_ZONE";
}

function inferRelativeSize(entity, relationshipIndex) {
  if (entity.entityType === "ENVIRONMENT") {
    return "FULL_SCENE_CONTEXT";
  }
  if (entity.entityType === "OBJECT") {
    return relationshipIndex.has(entity.entityId) ? "READABLE_INTERACTION_SCALE" : "SUPPORTING_OBJECT_SCALE";
  }
  return entity.entityId === "yimma" ? "SECONDARY_CHARACTER_SCALE" : "PRIMARY_CHARACTER_SCALE";
}

function inferRegionIntent(entity, primaryFocusId, relationshipIndex) {
  if (entity.entityType === "ENVIRONMENT") {
    return "BACKGROUND_CONTEXT_REGION";
  }
  if (entity.entityId === primaryFocusId) {
    return "PRIMARY_ATTENTION_REGION";
  }
  if (entity.entityType === "OBJECT" && relationshipIndex.has(entity.entityId)) {
    return "INTERACTION_TARGET_REGION";
  }
  if (entity.entityType === "CHARACTER" && entity.entityId === "yimma") {
    return "SUPPORT_GUIDE_REGION";
  }
  if (entity.entityType === "CHARACTER") {
    return "ACTION_SUBJECT_REGION";
  }
  return "SUPPORT_REGION";
}

function inferOcclusionPolicy(entity, relationshipIndex) {
  if (entity.entityType === "ENVIRONMENT") {
    return "BACKGROUND_ONLY";
  }
  if (relationshipIndex.has(entity.entityId)) {
    return "ALLOW_INTERACTION_OCCLUSION_IF_EVIDENCE_REMAINS_VISIBLE";
  }
  return "KEEP_FULLY_READABLE";
}

function compileEntityRegions(specification) {
  const compositionPlan = specification.compositionIntent?.compositionPlan || {};
  const primaryFocusId = compositionPlan.primaryFocus || null;
  const yimmaPlacement = normalizePlacement(compositionPlan.yimmaPlacement);
  const relationshipIndex = new Map();

  for (const relationship of specification.relationships) {
    relationshipIndex.set(relationship.subject.entityId, true);
    relationshipIndex.set(relationship.object.entityId, true);
  }

  return {
    entities: specification.entities.map((entity) => ({
      entityId: entity.entityId,
      entityType: entity.entityType,
      regionIntent: inferRegionIntent(entity, primaryFocusId, relationshipIndex),
      relativePosition:
        entity.entityId === "yimma"
          ? yimmaPlacement
          : entity.entityType === "ENVIRONMENT"
            ? "FULL_BACKGROUND"
            : entity.entityType === "OBJECT" && entity.entityId === primaryFocusId
              ? "PRIMARY_ACTION_ALIGNMENT"
              : "PRIMARY_SUBJECT_ALIGNMENT",
      relativeSize: inferRelativeSize(entity, relationshipIndex),
      visibilityPriority:
        entity.requiredState?.visibilityPriority ||
        (entity.entityId === primaryFocusId ? "VERY_HIGH" : entity.entityType === "ENVIRONMENT" ? "LOW" : "HIGH"),
      occlusionPolicy: inferOcclusionPolicy(entity, relationshipIndex),
      interactionRole: entity.teachingRole || entity.displayRole || "SUPPORTING_ENTITY",
    })),
  };
}

module.exports = {
  compileEntityRegions,
};
