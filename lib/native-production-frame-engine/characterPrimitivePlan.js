"use strict";

const crypto = require("crypto");
const { deriveExternalObjectInteractionBindings } = require("./externalObjectInteractionBinding");

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function hash(value) { return crypto.createHash("sha256").update(stableStringify(value)).digest("hex"); }

function buildCharacterPrimitivePlan(input) {
  const resolutions = input.requirements.map((requirement) => ({ participantId: requirement.participantId, missingCapabilityId: requirement.missingCapabilityId, ...input.resolver.resolve(requirement) }));
  const externalObjectBindings = deriveExternalObjectInteractionBindings(input.teachingAction, input.sceneRequest);
  const blocked = resolutions.filter((entry) => entry.status === "BLOCKED_PRIMITIVE_NOT_AVAILABLE");
  const participants = resolutions.map((entry) => ({
    participantId: entry.participantId,
    characterType: entry.requirement.characterType,
    role: entry.requirement.role,
    identityConstraints: entry.requirement.identityConstraints,
    primitiveId: entry.requirement.primitiveId,
    primitiveStatus: entry.status,
    selectedAsset: entry.selectedAsset,
    compositionRequirement: entry.requirement.requiredCompositionType,
    attentionTarget: entry.requirement.attentionTarget || null,
    expressionIntent: entry.requirement.expressionIntent || null,
    objectOwnership: entry.requirement.objectOwnership || (entry.requirement.externalObjectRequired ? "TEACHING_ACTION_ASSIGNED" : "NONE"),
  }));
  const result = {
    contractName: "CharacterPrimitivePlan",
    schemaVersion: "1.0.0",
    sceneId: input.sceneRequest.sceneId,
    status: blocked.length === 0 ? "READY" : "BLOCKED",
    participants,
    externalObjectBindings,
    environment: {
      assetId: input.sceneRequest.scene.environmentReference.assetId,
      continuityId: input.sceneRequest.continuity?.environment?.continuityId || null,
      unchanged: true,
    },
    objects: (input.sceneRequest.objects || []).map((object) => ({
      objectEntityId: object.objectInstanceId,
      semanticName: object.semanticName,
      assetId: object.reference.assetId,
      continuityId: object.continuityId,
      authority: "OBJECT_SYSTEM",
      duplicatePolicy: object.duplicatePolicy,
    })),
    blockerCodes: blocked.length > 0 ? ["REUSABLE_INTERACTION_PRIMITIVE_NOT_AVAILABLE"] : [],
    missingReusablePrimitives: blocked.map((entry) => entry.missingCapabilityId),
    resolutions,
    executionActivity: { pixelCompositionCount: 0, networkCalls: 0, providerCalls: 0, externalModelCalls: 0, imageGenerationCalls: 0, videoGenerationCalls: 0 },
  };
  return { ...result, planSha256: hash(result) };
}

module.exports = { buildCharacterPrimitivePlan };
