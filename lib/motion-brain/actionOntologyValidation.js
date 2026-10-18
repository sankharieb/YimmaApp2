"use strict";

const { PARTICIPANT_TYPES, MOTION_PRIMITIVES, SEMANTIC_DIRECTIONS, CONTACT_TYPES, SPEED_POLICY } = require("./types");

const ACTION_APPROVAL_STATUSES = Object.freeze(["DRAFT", "APPROVED", "RETIRED"]);

function validateActionDefinition(definition) {
  const errors = [];
  if (definition?.contractName !== "ActionDefinition" || definition?.schemaVersion !== "1.0.0") errors.push("ACTION_DEFINITION_CONTRACT_INVALID");
  for (const field of ["actionDefinitionId", "actionSemantic", "defaultMotionIntent", "ontologyVersion"]) if (typeof definition?.[field] !== "string" || !definition[field]) errors.push(`ACTION_DEFINITION_FIELD_REQUIRED:${field}`);
  if (!ACTION_APPROVAL_STATUSES.includes(definition?.approvalStatus)) errors.push("ACTION_DEFINITION_APPROVAL_STATUS_INVALID");
  if (typeof definition?.productionEligible !== "boolean") errors.push("ACTION_DEFINITION_PRODUCTION_ELIGIBILITY_INVALID");
  if (!definition?.approvalProvenance || typeof definition.approvalProvenance.source !== "string" || !definition.approvalProvenance.source || !(definition.approvalProvenance.approvedBy === null || typeof definition.approvalProvenance.approvedBy === "string") || !(definition.approvalProvenance.approvedAt === null || typeof definition.approvalProvenance.approvedAt === "string")) errors.push("ACTION_DEFINITION_APPROVAL_PROVENANCE_INVALID");
  const controlledFixtureApproval = definition?.approvalProvenance?.source === "CONTROLLED_SHADOW_TEST_FIXTURE";
  if (definition?.approvalStatus === "APPROVED" && !controlledFixtureApproval) {
    if (!definition?.approval || typeof definition.approval.approvedAt !== "string" || !definition.approval.approvedAt || definition.approval.approvedByType !== "PRODUCT_OWNER" || typeof definition.approval.approvalBasis !== "string" || !definition.approval.approvalBasis || typeof definition.approval.notes !== "string" || !definition.approval.notes) errors.push("ACTION_DEFINITION_APPROVAL_RECORD_INVALID");
  }
  const applicableSkillsValid = Array.isArray(definition?.applicableSkillIds) && definition.applicableSkillIds.length > 0;
  if (!applicableSkillsValid) errors.push("ACTION_DEFINITION_SKILLS_REQUIRED");
  if (!definition?.actorRequirements || !PARTICIPANT_TYPES.includes(definition.actorRequirements.participantType) || !Array.isArray(definition.actorRequirements.requiredBodyParts)) errors.push("ACTION_DEFINITION_ACTOR_INVALID");
  if (!definition?.primaryObjectRequirement || typeof definition.primaryObjectRequirement.objectId !== "string") errors.push("ACTION_DEFINITION_PRIMARY_OBJECT_INVALID");
  if (!Array.isArray(definition?.motorComponents) || definition.motorComponents.length === 0) errors.push("ACTION_DEFINITION_MOTOR_COMPONENTS_REQUIRED");
  for (const [index, component] of (definition?.motorComponents || []).entries()) {
    if (!MOTION_PRIMITIVES.includes(component.primitive)) errors.push(`ACTION_DEFINITION_PRIMITIVE_INVALID:${index}`);
    if (!SEMANTIC_DIRECTIONS.includes(component.path?.direction)) errors.push(`ACTION_DEFINITION_DIRECTION_INVALID:${index}`);
    if (!(component.speed in SPEED_POLICY)) errors.push(`ACTION_DEFINITION_SPEED_INVALID:${index}`);
    if (!Number.isInteger(component.durationMs) || component.durationMs <= 0 || !Number.isInteger(component.offsetMs) || component.offsetMs < 0) errors.push(`ACTION_DEFINITION_DURATION_INVALID:${index}`);
    for (const field of ["componentId", "participantId", "participantType", "bodyPart", "targetObjectId", "synchronizationGroupId"]) if (typeof component[field] !== "string" || !component[field]) errors.push(`ACTION_DEFINITION_COMPONENT_FIELD_REQUIRED:${index}:${field}`);
  }
  if (!Array.isArray(definition?.contactRequirements)) errors.push("ACTION_DEFINITION_CONTACTS_INVALID");
  for (const [index, contact] of (definition?.contactRequirements || []).entries()) {
    if (!CONTACT_TYPES.includes(contact.contactType)) errors.push(`ACTION_DEFINITION_CONTACT_TYPE_INVALID:${index}`);
    if (typeof contact.contactId !== "string" || typeof contact.startSpatialIntent !== "string" || typeof contact.endSpatialIntent !== "string" || typeof contact.maintained !== "boolean" || typeof contact.terminal !== "boolean") errors.push(`ACTION_DEFINITION_CONTACT_INVALID:${index}`);
  }
  for (const field of ["objectRelationships", "startStateRequirements", "endStateRequirements", "observableSuccess", "commonErrors", "sensoryTags"]) if (!Array.isArray(definition?.[field])) errors.push(`ACTION_DEFINITION_ARRAY_REQUIRED:${field}`);
  if (Array.isArray(definition?.observableSuccess) && definition.observableSuccess.length === 0) errors.push("ACTION_DEFINITION_SUCCESS_REQUIRED");
  return { valid: errors.length === 0, errors };
}

module.exports = { ACTION_APPROVAL_STATUSES, validateActionDefinition };
