"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  buildEntityOwnershipGraph,
  createNativeProductionFrame,
  detectEntityCompositionConflicts,
  runNativeFrameCompositionPreflight,
} = require("../../lib/native-production-frame-engine");
const {
  evaluateCompositionConstraint,
  unknownComposition,
  validateAssetEntityComposition,
} = require("../../lib/yimma-studio/asset-entity-composition");
const { createYimmaCharacterAssetResolver } = require("../../lib/yimma-character-engine/yimmaCharacterAssetResolver");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function composition(overrides = {}) {
  return {
    contractName: "AssetEntityComposition",
    schemaVersion: "1.0.0",
    assetId: "asset_test",
    primaryEntity: { entityType: "CHARACTER", entityId: "character_test", semanticName: "character_test", visualAuthority: "AUTHORITATIVE" },
    compositionType: "CHARACTER_ONLY",
    embeddedEntities: [],
    ...overrides,
  };
}

function embeddedObject(overrides = {}) {
  return {
    entityType: "OBJECT",
    semanticName: "object_test",
    relationship: "HELD_BY_PRIMARY_ENTITY",
    visualAuthority: "REFERENCE_ONLY",
    separability: "INSEPARABLE",
    independentCompositionPolicy: "PROHIBIT_SEPARATE_COMPOSITION",
    continuityCompatibility: "INCOMPATIBLE_WITH_INDEPENDENT_CONTINUITY",
    embeddedAssetId: null,
    evidence: "CONTROLLED_TEST_FIXTURE",
    ...overrides,
  };
}

async function runEntityOwnershipTests() {
  const root = path.resolve(__dirname, "../..");
  let assertions = 0;
  const check = (condition, message) => { assert.ok(condition, message); assertions += 1; };

  const characterOnly = composition();
  const characterWithObject = composition({ compositionType: "CHARACTER_WITH_EMBEDDED_OBJECT", embeddedEntities: [embeddedObject()] });
  const objectOnly = composition({ primaryEntity: { entityType: "OBJECT", entityId: "object_test", semanticName: "object_test", visualAuthority: "AUTHORITATIVE" }, compositionType: "OBJECT_ONLY" });
  check(validateAssetEntityComposition(characterOnly).valid, "character-only valid");
  check(validateAssetEntityComposition(characterWithObject).valid, "character-with-object valid");
  check(validateAssetEntityComposition(objectOnly).valid, "object-only valid");
  check(unknownComposition("unknown_test").compositionType === "UNKNOWN_COMPOSITION", "unknown composition exposed");
  const invalidEmbedded = composition({ compositionType: "CHARACTER_WITH_EMBEDDED_OBJECT", embeddedEntities: [embeddedObject({ independentCompositionPolicy: "ALLOW_SEPARATE_COMPOSITION" })] });
  check(!validateAssetEntityComposition(invalidEmbedded).valid, "inseparable metadata validation");
  check(evaluateCompositionConstraint(characterOnly, { disallowedEmbeddedEntitySemantics: ["object_test"] }).compatible, "character-only constraint compatible");
  check(!evaluateCompositionConstraint(characterWithObject, { disallowedEmbeddedEntitySemantics: ["object_test"] }).compatible, "embedded-object role constraint rejected");

  const requestPath = "data/native-production-frame-engine/brush_hair_scene_03.v1.json";
  const first = runNativeFrameCompositionPreflight({ root, requestPath });
  const second = runNativeFrameCompositionPreflight({ root, requestPath });
  check(first.preflightSha256 === second.preflightSha256, "preflight deterministic");
  check(first.status === "BLOCKED", "current Scene 3 blocked");
  check(first.compositionEligible === false, "blocked composition ineligible");
  check(first.ownershipGraph.contractName === "EntityOwnershipGraph", "ownership graph created");
  check(first.ownershipGraph.edges.some((edge) => edge.relationshipType === "MANIPULATES"), "TeachingAction ownership edge");
  check(first.ownershipGraph.edges.some((edge) => edge.relationshipType === "CONTACTS"), "TeachingAction contact edge");
  check(first.ownershipGraph.edges.some((edge) => edge.relationshipType === "MOTION_ATTACHMENT"), "Motion Brain attachment edge");
  check(first.ownershipGraph.edges.some((edge) => edge.relationshipType === "SUPPORTS_ACTION"), "Character Engine support edge");
  check(first.conflicts.some((item) => item.code === "EMBEDDED_OBJECT_CONFLICT"), "duplicate object conflict");
  check(first.conflicts.some((item) => item.code === "EMBEDDED_OBJECT_ACTOR_CONFLICT"), "actor conflict");
  check(first.conflicts.some((item) => item.code === "EMBEDDED_OBJECT_CONTINUITY_CONFLICT"), "continuity conflict");
  check(first.conflicts.some((item) => item.code === "CHARACTER_ASSET_ROLE_COMPOSITION_CONFLICT"), "character role conflict");
  check(!first.conflicts.some((item) => item.code === "OBJECT_AUTHORITY_CONFLICT"), "current inputs have one authoritative object");
  check(first.executionActivity.pixelCompositionCount === 0, "preflight pixel count zero");
  check(Object.entries(first.executionActivity).filter(([key]) => key !== "pixelCompositionCount").every(([, value]) => value === 0), "external activity zero");

  const readyGraph = clone(first.ownershipGraph);
  for (const binding of readyGraph.assetBindings) {
    if (["LEARNER", "YIMMA"].includes(binding.bindingRole)) {
      binding.entityComposition.compositionType = "CHARACTER_ONLY";
      binding.entityComposition.embeddedEntities = [];
    }
  }
  check(detectEntityCompositionConflicts(readyGraph).length === 0, "non-conflicting composition ready");

  const unknownGraph = clone(readyGraph);
  unknownGraph.assetBindings.find((item) => item.bindingRole === "LEARNER").entityComposition = unknownComposition("unknown_learner");
  check(detectEntityCompositionConflicts(unknownGraph).some((item) => item.code === "ASSET_ENTITY_COMPOSITION_UNKNOWN"), "unknown composition fails closed");

  const authorityGraph = clone(first.ownershipGraph);
  authorityGraph.assetBindings.find((item) => item.bindingRole === "LEARNER").entityComposition.embeddedEntities[0].visualAuthority = "AUTHORITATIVE";
  check(detectEntityCompositionConflicts(authorityGraph).some((item) => item.code === "OBJECT_AUTHORITY_CONFLICT"), "authority conflict detected");

  const output = path.join(root, "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.png");
  const before = fs.statSync(output);
  const beforeBytes = fs.readFileSync(output);
  const blockedAttempt = await createNativeProductionFrame({ root, requestPath });
  const after = fs.statSync(output);
  check(blockedAttempt.frameStatus === "BLOCKED_PRECOMPOSITION", "engine refuses blocked preflight");
  check(blockedAttempt.pixelCompositionCount === 0, "no pixel composition after failed preflight");
  check(blockedAttempt.outputPath === null, "no new candidate path");
  check(before.mtimeMs === after.mtimeMs && beforeBytes.equals(fs.readFileSync(output)), "historical candidate unchanged");

  const resolver = createYimmaCharacterAssetResolver({ projectRoot: root });
  const incompatiblePose = resolver.resolvePose("brush_hair", { disallowedEmbeddedEntitySemantics: ["hair_brush"] });
  check(incompatiblePose.resolved === false, "Character Engine rejects embedded-object pose");
  check(incompatiblePose.code === "YIMMA_POSE_ENTITY_COMPOSITION_INCOMPATIBLE", "Character Engine rejection code");

  const coreFiles = [
    "entityOwnershipGraph.js",
    "entityCompositionConflictDetector.js",
    "nativeFrameCompositionPreflight.js",
    "nativeProductionFrameEngine.js",
  ];
  const coreSource = coreFiles.map((name) => fs.readFileSync(path.join(root, "lib/native-production-frame-engine", name), "utf8")).join("\n").toLowerCase();
  for (const term of ["brush_hair", "scene_03", "hairbrush", "if (skillid", "if (sceneid", "if (object ===", "if (object===", "openai", "http://", "https://", "fetch(", "axios", "scenecompositor"]) {
    check(!coreSource.includes(term), `generic core excludes ${term}`);
  }

  return { assertionCount: assertions };
}

module.exports = { runEntityOwnershipTests };
