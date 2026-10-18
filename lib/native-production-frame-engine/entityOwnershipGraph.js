"use strict";

function buildEntityOwnershipGraph(input) {
  const { sceneRequest, teachingAction, motionPlan, characterLayer, resolvedAssets } = input;
  const nodes = [
    { entityId: "environment", entityType: "ENVIRONMENT", continuityId: sceneRequest.continuity?.environment?.continuityId || null, required: true },
    { entityId: teachingAction.actor.participantId, entityType: teachingAction.actor.participantType, continuityId: sceneRequest.learner?.learnerContinuityId || null, required: true },
    { entityId: characterLayer.characterId, entityType: "YIMMA", continuityId: characterLayer.continuityId, required: true, role: characterLayer.role },
    ...(sceneRequest.objects || []).map((object) => ({
      entityId: object.objectInstanceId,
      entityType: "OBJECT",
      semanticName: object.semanticName,
      continuityId: object.continuityId,
      authoritativeAssetId: object.assetId,
      required: object.required === true,
    })),
  ];
  const edges = [];
  for (const relationship of teachingAction.objectRelationships || []) {
    edges.push({
      edgeId: relationship.relationshipId,
      sourceEntityId: relationship.actorParticipantId,
      sourceRegion: relationship.actorBodyPart,
      relationshipType: "MANIPULATES",
      targetEntityId: relationship.objectId,
      authority: "TEACHING_ACTION",
    });
  }
  for (const contact of teachingAction.contactRelationships || []) {
    edges.push({
      edgeId: contact.contactId,
      sourceEntityId: contact.sourceObjectId,
      sourceRegion: contact.sourceRegion,
      relationshipType: "CONTACTS",
      targetEntityId: contact.targetParticipantId || contact.targetObjectId,
      targetRegion: contact.targetRegion,
      spatialIntent: contact.startSpatialIntent,
      authority: "TEACHING_ACTION",
    });
  }
  for (const objectMotion of motionPlan.objectMotions || []) {
    for (const participant of objectMotion.attachedParticipants || []) {
      edges.push({
        edgeId: `motion_attachment:${objectMotion.objectInstanceId}:${participant}`,
        sourceEntityId: participant.split(":")[0],
        sourceRegion: participant.split(":")[1] || null,
        relationshipType: "MOTION_ATTACHMENT",
        targetEntityId: objectMotion.objectInstanceId,
        authority: "MOTION_BRAIN",
      });
    }
  }
  edges.push({
    edgeId: `character_support:${characterLayer.characterId}:${teachingAction.actionId}`,
    sourceEntityId: characterLayer.characterId,
    relationshipType: "SUPPORTS_ACTION",
    targetEntityId: teachingAction.actionId,
    characterRole: characterLayer.role,
    interactionTarget: characterLayer.interactionTarget,
    authority: "CHARACTER_ENGINE",
  });
  return {
    contractName: "EntityOwnershipGraph",
    schemaVersion: "1.0.0",
    sceneId: sceneRequest.sceneId,
    nodes,
    edges,
    assetBindings: resolvedAssets.map((item) => ({
      bindingRole: item.bindingRole,
      ownerParticipantId: item.ownerParticipantId,
      objectInstanceId: item.objectInstanceId || null,
      continuityId: item.continuityId || null,
      assetId: item.reference.assetId,
      assetSemanticName: item.reference.semanticName,
      entityComposition: item.entityComposition,
    })),
    authorityBoundaries: {
      characterIdentityAndState: "YIMMA_CHARACTER_ENGINE",
      teachingObjectIdentityAndContinuity: "OBJECT_SYSTEM",
      actorObjectRelationships: "TEACHING_ACTION",
      objectMovementAndContact: "MOTION_BRAIN",
      finalAssembly: "NATIVE_PRODUCTION_FRAME_ENGINE",
    },
  };
}

module.exports = { buildEntityOwnershipGraph };
