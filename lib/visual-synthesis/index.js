"use strict";

const { ENTITY_TYPES, createVisualEntitySpecification, validateVisualEntitySpecification } = require("./visualEntitySpecification");
const {
  RELATIONSHIP_TYPES,
  createVisualRelationshipSpecification,
  validateVisualRelationshipSpecification,
} = require("./visualRelationshipSpecification");
const { createVisualIdentityConstraint, validateVisualIdentityConstraint } = require("./visualIdentityConstraint");
const {
  createVisualContinuityConstraint,
  validateVisualContinuityConstraint,
} = require("./visualContinuityConstraint");
const { createVisualTeachingConstraint, validateVisualTeachingConstraint } = require("./visualTeachingConstraint");
const { createVisualSceneSpecification } = require("./visualSceneSpecification");
const {
  COHERENCE_REQUIREMENTS,
  COMPLEXITY_CLASSES,
  RENDER_STRATEGIES,
  classifySynthesisComplexity,
  decideRenderStrategy,
  createVisualSynthesisPlanner,
} = require("./visualSynthesisPlanner");
const {
  RESTRICTED_FIELD_NAMES,
  validateVisualSceneSpecification,
  collectRestrictedFieldHits,
  detectOwnershipConflicts,
} = require("./visualSynthesisValidator");
const { READINESS_STATUSES, evaluateVisualSynthesisReadiness } = require("./visualSynthesisReadiness");

module.exports = {
  ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  COHERENCE_REQUIREMENTS,
  COMPLEXITY_CLASSES,
  RENDER_STRATEGIES,
  READINESS_STATUSES,
  RESTRICTED_FIELD_NAMES,
  createVisualEntitySpecification,
  validateVisualEntitySpecification,
  createVisualRelationshipSpecification,
  validateVisualRelationshipSpecification,
  createVisualIdentityConstraint,
  validateVisualIdentityConstraint,
  createVisualContinuityConstraint,
  validateVisualContinuityConstraint,
  createVisualTeachingConstraint,
  validateVisualTeachingConstraint,
  createVisualSceneSpecification,
  classifySynthesisComplexity,
  decideRenderStrategy,
  createVisualSynthesisPlanner,
  validateVisualSceneSpecification,
  collectRestrictedFieldHits,
  detectOwnershipConflicts,
  evaluateVisualSynthesisReadiness,
};
