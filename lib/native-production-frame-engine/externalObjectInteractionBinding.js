"use strict";

const SCHEMA_VERSION = "1.0.0";
const RELATIONSHIPS = Object.freeze(["HOLDS", "TOUCHES", "MOVES", "RELEASES"]);
const AUTHORITIES = Object.freeze(["TEACHING_ACTION"]);

function validateExternalObjectInteractionBinding(value) {
  const errors = [];
  if (value?.contractName !== "ExternalObjectInteractionBinding") errors.push("EXTERNAL_OBJECT_BINDING_CONTRACT_INVALID");
  if (value?.schemaVersion !== SCHEMA_VERSION) errors.push("EXTERNAL_OBJECT_BINDING_SCHEMA_INVALID");
  if (typeof value?.actorEntityId !== "string" || !value.actorEntityId) errors.push("EXTERNAL_OBJECT_BINDING_ACTOR_REQUIRED");
  if (typeof value?.bodyPart !== "string" || !value.bodyPart) errors.push("EXTERNAL_OBJECT_BINDING_BODY_PART_REQUIRED");
  if (typeof value?.objectEntityId !== "string" || !value.objectEntityId) errors.push("EXTERNAL_OBJECT_BINDING_OBJECT_REQUIRED");
  if (typeof value?.objectContinuityId !== "string" || !value.objectContinuityId) errors.push("EXTERNAL_OBJECT_BINDING_CONTINUITY_REQUIRED");
  if (!RELATIONSHIPS.includes(value?.relationship)) errors.push("EXTERNAL_OBJECT_BINDING_RELATIONSHIP_INVALID");
  if (typeof value?.attachmentIntent !== "string" || !value.attachmentIntent) errors.push("EXTERNAL_OBJECT_BINDING_ATTACHMENT_INTENT_REQUIRED");
  if (!AUTHORITIES.includes(value?.authority)) errors.push("EXTERNAL_OBJECT_BINDING_AUTHORITY_INVALID");
  if (value?.targetContact) {
    if (typeof value.targetContact.objectPart !== "string" || !value.targetContact.objectPart) errors.push("EXTERNAL_OBJECT_BINDING_OBJECT_PART_REQUIRED");
    if (typeof value.targetContact.targetEntityId !== "string" || !value.targetContact.targetEntityId) errors.push("EXTERNAL_OBJECT_BINDING_CONTACT_TARGET_REQUIRED");
    if (typeof value.targetContact.targetRegion !== "string" || !value.targetContact.targetRegion) errors.push("EXTERNAL_OBJECT_BINDING_CONTACT_REGION_REQUIRED");
  }
  if (value && Object.prototype.hasOwnProperty.call(value, "pixels")) errors.push("EXTERNAL_OBJECT_BINDING_PIXEL_GEOMETRY_FORBIDDEN");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function deriveExternalObjectInteractionBindings(teachingAction, sceneRequest) {
  const contacts = teachingAction.contactRelationships || [];
  return (teachingAction.objectRelationships || []).map((relationship) => {
    const object = (sceneRequest.objects || []).find((entry) => entry.objectInstanceId === relationship.objectId);
    const contact = contacts.find((entry) => entry.sourceObjectId === relationship.objectId);
    const binding = {
      contractName: "ExternalObjectInteractionBinding",
      schemaVersion: SCHEMA_VERSION,
      actorEntityId: relationship.actorParticipantId,
      bodyPart: relationship.actorBodyPart,
      objectEntityId: relationship.objectId,
      objectContinuityId: object?.continuityId || null,
      relationship: relationship.relationshipType === "ATTACHED_TO_ACTOR" ? "HOLDS" : "TOUCHES",
      attachmentIntent: relationship.relationshipType === "ATTACHED_TO_ACTOR" ? "HAND_GRIP" : "SURFACE_CONTACT",
      targetContact: contact ? {
        objectPart: contact.sourceRegion,
        targetEntityId: contact.targetParticipantId || contact.targetObjectId,
        targetRegion: contact.startSpatialIntent || contact.targetRegion,
      } : null,
      authority: "TEACHING_ACTION",
    };
    const validation = validateExternalObjectInteractionBinding(binding);
    if (!validation.valid) throw new Error(`EXTERNAL_OBJECT_INTERACTION_BINDING_INVALID:${validation.errors.join(",")}`);
    return binding;
  });
}

module.exports = { EXTERNAL_OBJECT_INTERACTION_BINDING_SCHEMA_VERSION: SCHEMA_VERSION, validateExternalObjectInteractionBinding, deriveExternalObjectInteractionBindings };
