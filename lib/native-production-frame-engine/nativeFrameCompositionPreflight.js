"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { evaluateCompositionConstraint } = require("../yimma-studio/asset-entity-composition");
const { buildEntityOwnershipGraph } = require("./entityOwnershipGraph");
const { detectEntityCompositionConflicts } = require("./entityCompositionConflictDetector");

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function stableHash(value) {
  return crypto.createHash("sha256").update(stableStringify(value)).digest("hex");
}

function readJson(root, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function resolveAssets(sceneRequest, teachingAction, characterLayer, studioRegistry) {
  const bindings = [
    {
      bindingRole: "ENVIRONMENT",
      ownerParticipantId: "environment",
      reference: sceneRequest.scene.environmentReference,
    },
    {
      bindingRole: "LEARNER",
      ownerParticipantId: teachingAction.actor.participantId,
      reference: sceneRequest.learner.bodyPoseReferences[0],
    },
    {
      bindingRole: "YIMMA",
      ownerParticipantId: characterLayer.characterId,
      reference: sceneRequest.yimma.poseReference,
    },
    ...(sceneRequest.objects || []).map((object) => ({
      bindingRole: object.required ? "REQUIRED_OBJECT" : "OPTIONAL_OBJECT",
      ownerParticipantId: null,
      objectInstanceId: object.objectInstanceId,
      continuityId: object.continuityId,
      reference: object.reference,
    })),
  ];
  return bindings.map((binding) => ({
    ...binding,
    entityComposition: studioRegistry.getAssetEntityComposition(binding.reference.assetId),
  }));
}

function deriveCharacterCompositionConstraint(ownershipGraph, characterId) {
  const ownedObjectIds = new Set(ownershipGraph.edges
    .filter((edge) => edge.relationshipType === "MANIPULATES" && edge.sourceEntityId === characterId)
    .map((edge) => edge.targetEntityId));
  const disallowedEmbeddedEntitySemantics = ownershipGraph.nodes
    .filter((node) => node.entityType === "OBJECT" && node.required && !ownedObjectIds.has(node.entityId))
    .map((node) => node.semanticName);
  return { characterRole: ownershipGraph.nodes.find((node) => node.entityId === characterId)?.role || null, disallowedEmbeddedEntitySemantics };
}

function buildNativeFrameCompositionPreflight(input) {
  const resolvedAssets = input.resolvedAssets;
  const ownershipGraph = buildEntityOwnershipGraph({ ...input, resolvedAssets });
  const conflicts = detectEntityCompositionConflicts(ownershipGraph);
  const characterBinding = resolvedAssets.find((item) => item.bindingRole === "YIMMA");
  const characterConstraint = deriveCharacterCompositionConstraint(ownershipGraph, input.characterLayer.characterId);
  const characterAssetCompatibility = evaluateCompositionConstraint(characterBinding.entityComposition, characterConstraint);
  if (!characterAssetCompatibility.compatible && characterAssetCompatibility.code === "EMBEDDED_ENTITY_ROLE_CONFLICT") {
    conflicts.push({
      code: "CHARACTER_ASSET_ROLE_COMPOSITION_CONFLICT",
      assetId: characterBinding.reference.assetId,
      characterId: input.characterLayer.characterId,
      constraint: characterConstraint,
      message: "Selected character asset contains an inseparable object the character role does not own or manipulate.",
    });
  }
  const blockerCodes = [...new Set(conflicts.map((item) => item.code))].sort();
  const blocked = blockerCodes.length > 0;
  const result = {
    contractName: "NativeFrameCompositionPreflightResult",
    schemaVersion: "1.0.0",
    status: blocked ? "BLOCKED" : "READY",
    sceneId: input.sceneRequest.sceneId,
    requiredEntities: ownershipGraph.nodes.filter((node) => node.required).map((node) => ({
      entityId: node.entityId,
      entityType: node.entityType,
      semanticName: node.semanticName || null,
      continuityId: node.continuityId || null,
      authoritativeAssetId: node.authoritativeAssetId || null,
    })),
    ownershipGraph,
    resolvedAssets: resolvedAssets.map((item) => ({
      bindingRole: item.bindingRole,
      ownerParticipantId: item.ownerParticipantId,
      objectInstanceId: item.objectInstanceId || null,
      continuityId: item.continuityId || null,
      assetId: item.reference.assetId,
      semanticName: item.reference.semanticName,
      sha256: item.reference.sha256,
      compositionType: item.entityComposition.compositionType,
    })),
    embeddedEntities: ownershipGraph.assetBindings.flatMap((binding) => (binding.entityComposition.embeddedEntities || []).map((embedded) => ({ hostAssetId: binding.assetId, hostOwnerParticipantId: binding.ownerParticipantId, ...embedded }))),
    conflicts,
    blockerCodes,
    warnings: [],
    characterAssetCompatibility,
    compositionEligible: !blocked,
    nextAction: blocked ? "REQUIRE_OBJECT_FREE_POSE" : "COMPOSE_FRAME",
    recommendations: blocked ? [
      "Provide approved object-free character sources for actors that do not own the independently controlled teaching object.",
      "Provide an approved object-free learner pose when the teaching object must be independently animated and continuity-bound.",
      "Do not decompose, erase, hide, or replace embedded pixels without an explicitly approved asset-decomposition capability.",
    ] : [],
    executionActivity: {
      pixelCompositionCount: 0,
      networkCalls: 0,
      providerCalls: 0,
      externalModelCalls: 0,
      imageGenerationCalls: 0,
      videoGenerationCalls: 0,
    },
  };
  return { ...result, preflightSha256: stableHash(result) };
}

function runNativeFrameCompositionPreflight(options) {
  const root = path.resolve(options.root);
  const frameRequest = readJson(root, options.requestPath);
  const contracts = Object.fromEntries(Object.entries(frameRequest.contracts)
    .filter(([, value]) => value.endsWith(".json"))
    .map(([key, value]) => [key, readJson(root, value)]));
  const studioRegistry = options.studioRegistry || createStudioAssetRegistry({ projectRoot: root });
  const resolvedAssets = resolveAssets(contracts.sceneRequest, contracts.teachingAction, contracts.yimmaCharacterLayer, studioRegistry);
  return buildNativeFrameCompositionPreflight({
    frameRequest,
    sceneRequest: contracts.sceneRequest,
    teachingAction: contracts.teachingAction,
    motionPlan: contracts.motionPlan,
    characterLayer: contracts.yimmaCharacterLayer,
    resolvedAssets,
  });
}

module.exports = {
  stableStringify,
  stableHash,
  resolveAssets,
  deriveCharacterCompositionConstraint,
  buildNativeFrameCompositionPreflight,
  runNativeFrameCompositionPreflight,
};
