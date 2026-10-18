"use strict";

const { detectOwnershipConflicts, collectRestrictedFieldHits } = require("./visualSynthesisValidator");

const READINESS_STATUSES = Object.freeze({
  READY_FOR_VISUAL_SYNTHESIS: "READY_FOR_VISUAL_SYNTHESIS",
  BLOCKED: "BLOCKED",
});

function evaluateVisualSynthesisReadiness(specification) {
  const blockers = [];

  if (!Array.isArray(specification.entities) || specification.entities.length === 0) {
    blockers.push("REQUIRED_ENTITIES_UNRESOLVED");
  }
  if (!Array.isArray(specification.relationships) || specification.relationships.length === 0) {
    blockers.push("REQUIRED_RELATIONSHIPS_UNRESOLVED");
  }
  if (!Array.isArray(specification.teachingConstraints) || specification.teachingConstraints.length === 0) {
    blockers.push("TEACHING_VISIBILITY_UNDEFINED");
  }
  if (!Array.isArray(specification.identityConstraints) || specification.identityConstraints.length === 0) {
    blockers.push("IDENTITY_AUTHORITIES_UNRESOLVED");
  }
  if (!Array.isArray(specification.continuityConstraints) || specification.continuityConstraints.length === 0) {
    blockers.push("CONTINUITY_UNRESOLVED");
  }
  if (!specification.compositionIntent || typeof specification.compositionIntent !== "object") {
    blockers.push("VISUAL_DIRECTOR_INTENT_MISSING");
  }
  if (!specification.sensoryConstraints || typeof specification.sensoryConstraints !== "object") {
    blockers.push("SENSORY_CONSTRAINTS_MISSING");
  }
  if (!specification.renderStrategyDecision?.strategy) {
    blockers.push("RENDER_STRATEGY_NOT_SELECTED");
  }
  if (!specification.synthesisRequirements || typeof specification.synthesisRequirements !== "object") {
    blockers.push("SYNTHESIS_REQUIREMENTS_INCOMPLETE");
  }

  const ownershipConflicts = detectOwnershipConflicts(specification.relationships || []);
  if (ownershipConflicts.length > 0) {
    blockers.push("CONFLICTING_ENTITY_OWNERSHIP");
  }

  const restrictedHits = collectRestrictedFieldHits(specification);
  if (restrictedHits.length > 0) {
    blockers.push("PROVIDER_OR_EXECUTION_FIELDS_PRESENT");
  }

  const status =
    blockers.length === 0 ? READINESS_STATUSES.READY_FOR_VISUAL_SYNTHESIS : READINESS_STATUSES.BLOCKED;

  return {
    status,
    renderStrategy: specification.renderStrategyDecision?.strategy || null,
    blockers: blockers.sort(),
    providerSelected: false,
    executionEnabled: false,
    ownershipConflicts,
    restrictedFieldHits: restrictedHits.sort(),
  };
}

module.exports = {
  READINESS_STATUSES,
  evaluateVisualSynthesisReadiness,
};
