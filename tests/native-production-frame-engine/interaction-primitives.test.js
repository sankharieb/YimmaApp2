"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  validateCharacterInteractionPrimitive,
  validateCharacterInteractionPrimitiveCatalog,
  createCharacterInteractionPrimitiveResolver,
} = require("../../lib/yimma-character-engine");
const {
  validateExternalObjectInteractionBinding,
  deriveExternalObjectInteractionBindings,
  buildPrimitiveAwareCompositionPreflight,
  evaluateCandidateGenerationGate,
  stableHash,
} = require("../../lib/native-production-frame-engine");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { unknownComposition } = require("../../lib/yimma-studio/asset-entity-composition");
const { buildSprintArtifacts } = require("../../scripts/build-character-interaction-primitive-artifacts");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function characterOnly(assetId, entityType = "CHARACTER") {
  return {
    contractName: "AssetEntityComposition",
    schemaVersion: "1.0.0",
    assetId,
    primaryEntity: { entityType, entityId: "test_character", semanticName: "test_character", visualAuthority: "AUTHORITATIVE" },
    compositionType: "CHARACTER_ONLY",
    embeddedEntities: [],
  };
}

function fixturePrimitive(assetCandidates) {
  return {
    contractName: "CharacterInteractionPrimitive",
    schemaVersion: "1.0.0",
    primitiveId: "test_external_object_interaction_v1",
    characterType: "CHARACTER",
    semanticIntent: "HOLD_EXTERNAL_OBJECT_NEAR_TARGET",
    supportedIntents: ["HOLD_EXTERNAL_OBJECT_NEAR_TARGET"],
    supportedBodyState: ["STANDING"],
    availableHands: [{ side: "RIGHT", state: "AVAILABLE_FOR_OBJECT_ATTACHMENT" }],
    supportedTargetRegions: ["UPPER_BODY"],
    externalObjectCompatible: true,
    compositionRequirement: "CHARACTER_ONLY",
    supportedRoles: ["ACTOR", "OBSERVER"],
    motionCompatibility: ["HOLD_EXTERNAL_OBJECT"],
    assetCandidates,
    productionStatus: "READY",
    version: 1,
  };
}

function fixtureAsset(assetId, preferred, version) {
  return { assetId, category: "pose", semanticName: "generic_state", path: `fixtures/${assetId}.png`, sha256: assetId.padEnd(64, "0").slice(0, 64), preferred, version, editoriallyApproved: true, technicallyUsable: true, productionEligible: true };
}

function fakeRegistry(assets, compositions) {
  return {
    getAssetById(assetId) {
      const asset = assets[assetId];
      if (!asset) throw new Error("not found");
      return clone(asset);
    },
    getAssetEntityComposition(assetId) { return clone(compositions[assetId] || unknownComposition(assetId)); },
  };
}

async function runInteractionPrimitiveTests() {
  const root = path.resolve(__dirname, "../..");
  let assertions = 0;
  const check = (condition, message) => { assert.ok(condition, message); assertions += 1; };
  const studioRegistry = createStudioAssetRegistry({ projectRoot: root });
  const resolver = createCharacterInteractionPrimitiveResolver({ projectRoot: root, studioRegistry });
  const catalogValidation = validateCharacterInteractionPrimitiveCatalog(resolver.catalog);
  check(catalogValidation.valid, "real primitive catalog valid");
  check(validateCharacterInteractionPrimitive(resolver.catalog.primitives[0]).valid, "learner primitive valid");
  check(resolver.catalog.primitives.every((primitive) => validateCharacterInteractionPrimitive(primitive).valid), "all real primitives valid");
  const invalid = clone(resolver.catalog.primitives[0]);
  invalid.compositionRequirement = "UNKNOWN_COMPOSITION";
  check(!validateCharacterInteractionPrimitive(invalid).valid, "unsafe composition requirement rejected");

  const first = buildSprintArtifacts(root);
  const second = buildSprintArtifacts(root);
  check(stableHash(first) === stableHash(second), "artifact rebuild deterministic");
  const learnerResolution = first.primitivePlan.resolutions.find((entry) => entry.participantId === "learner");
  const yimmaResolution = first.primitivePlan.resolutions.find((entry) => entry.participantId === "yimma");
  check(learnerResolution.status === "READY_EXISTING_ASSET", "learner primitive resolves from approved asset");
  check(learnerResolution.primitive.supportsExternalGrip === true, "primitive declares external grip support");
  check(learnerResolution.primitive.interactionLayeringSupported === true && learnerResolution.primitive.gripChannelAvailable === true, "primitive declares source-pixel layering and grip channel");
  check(learnerResolution.primitive.supportedRelationships.includes("HOLDS_EXTERNAL_OBJECT"), "primitive supports a generic external-object relationship");
  check(learnerResolution.code === null, "learner resolution has no blocker");
  check(learnerResolution.selectedAsset.assetId === "learner_pose_right_hand_grip_ready_near_head_v1", "generic grip-ready learner primitive selected");
  check(learnerResolution.selectedAsset.entityComposition.compositionType === "CHARACTER_ONLY", "learner primitive is object-free");
  check(learnerResolution.selectedAsset.entityComposition.embeddedEntities.length === 0, "learner primitive embeds no object");
  check(learnerResolution.candidates.some((entry) => entry.assetId === "learner_pose_right_hand_near_head_v1" && entry.rejectionCodes.includes("INTERACTION_LAYERING_NOT_AVAILABLE")), "open-hand learner rejected for missing grip layers");
  check(yimmaResolution.status === "READY_EXISTING_ASSET", "generic Yimma primitive resolved");
  check(yimmaResolution.selectedAsset.assetId === "pose_look_right_v1_var2", "deterministic object-free Yimma selected");
  check(yimmaResolution.selectedAsset.entityComposition.compositionType === "CHARACTER_ONLY", "selected Yimma composition safe");

  const sceneRequest = JSON.parse(fs.readFileSync(path.join(root, "data/production-scene-renderer/requests/production_scene_request_brush_hair_scene_3_v1.json"), "utf8"));
  const teachingAction = JSON.parse(fs.readFileSync(path.join(root, "data/shadow-pipeline/brush_hair/scene_03/teaching_action.json"), "utf8"));
  const bindings = deriveExternalObjectInteractionBindings(teachingAction, sceneRequest);
  check(bindings.length === 1, "one external object binding");
  check(validateExternalObjectInteractionBinding(bindings[0]).valid, "external object binding valid");
  check(bindings[0].actorEntityId === "learner", "TeachingAction owns actor binding");
  check(bindings[0].relationship === "HOLDS", "semantic hold relationship");
  check(bindings[0].objectContinuityId === "hairbrush_continuity_v1", "object continuity preserved");
  check(bindings[0].targetContact.objectPart === "bristles" && bindings[0].targetContact.targetRegion === "top_of_hair", "semantic contact preserved");
  check(!Object.prototype.hasOwnProperty.call(bindings[0], "pixels"), "binding has no pixel geometry");

  const registeredLearner = studioRegistry.getAssetById("learner_pose_right_hand_grip_ready_near_head_v1");
  check(registeredLearner.semanticName === "right_hand_grip_ready_near_head", "generic grip-ready semantic registered");
  check(registeredLearner.identityContinuityId === "learner_continuity_generic_stylized_child_v1", "learner identity continuity registered");
  check(registeredLearner.editoriallyApproved && registeredLearner.technicallyUsable && registeredLearner.productionEligible && registeredLearner.preferred, "learner production selection valid");
  check(registeredLearner.format === "png" && registeredLearner.hasAlpha && registeredLearner.hasTransparentPixels, "learner transparent PNG gate");
  check(registeredLearner.approvalBasis === "PRODUCT_OWNER_PRIMITIVE_REVIEW", "primitive uses product-owner approval authority only");
  check(first.preflight.status === "READY", "real primitive preflight ready truthfully");
  check(first.preflight.compositionEligible === true, "ready preflight eligible");
  check(first.preflight.authoritativeObjectCount === 1, "exactly one authoritative object");
  check(first.preflight.duplicateObjectIds.length === 0, "no duplicate object node");
  check(first.preflight.conflicts.length === 0, "embedded-object candidates do not reach composition");
  check(first.preflight.primitiveBlockers.length === 0, "no reusable primitive blocker");
  check(first.preflight.ownershipGraph.edges.some((edge) => edge.relationshipType === "HOLDS" && edge.sourceEntityId === "learner"), "ownership graph carries learner hold");
  check(!first.preflight.ownershipGraph.edges.some((edge) => edge.relationshipType === "HOLDS" && edge.sourceEntityId === "yimma"), "role does not imply object ownership");
  check(first.preflight.ownershipGraph.edges.some((edge) => edge.relationshipType === "CONTACTS" && edge.sourceRegion === "bristles"), "ownership graph carries target contact");
  check(evaluateCandidateGenerationGate(first.preflight).eligible, "candidate eligible only after ready preflight");
  check(Object.values(first.preflight.executionActivity).every((value) => value === 0), "no pixel or external execution");

  const controlledBlocked = clone(first.preflight);
  controlledBlocked.status = "BLOCKED";
  controlledBlocked.compositionEligible = false;
  check(!evaluateCandidateGenerationGate(controlledBlocked).eligible, "candidate gate remains closed before ready");

  for (const semanticIntent of ["HOLD_EXTERNAL_OBJECT_NEAR_HEAD", "GRIP_EXTERNAL_OBJECT_NEAR_HEAD", "REACH_AND_HOLD_EXTERNAL_OBJECT"]) {
    const genericResolution = resolver.resolve({ ...learnerResolution.requirement, semanticIntent });
    check(genericResolution.status === "READY_EXISTING_ASSET", `${semanticIntent} resolves generically`);
    check(genericResolution.selectedAsset.assetId === "learner_pose_right_hand_grip_ready_near_head_v1", `${semanticIntent} selects the reusable primitive`);
  }

  const assets = { asset_a: fixtureAsset("asset_a", false, 1), asset_b: fixtureAsset("asset_b", true, 2) };
  const compositions = { asset_a: characterOnly("asset_a"), asset_b: characterOnly("asset_b") };
  const equalCandidates = [
    { assetId: "asset_a", priority: 0, interactionCompatible: true, evidence: "fixture", rejectionCodes: [] },
    { assetId: "asset_b", priority: 0, interactionCompatible: true, evidence: "fixture", rejectionCodes: [] },
  ];
  const fixtureCatalog = { contractName: "CharacterInteractionPrimitiveCatalog", schemaVersion: "1.0.0", catalogVersion: "1.0.0", primitives: [fixturePrimitive(equalCandidates)] };
  const fixtureResolver = createCharacterInteractionPrimitiveResolver({ projectRoot: root, catalog: fixtureCatalog, studioRegistry: fakeRegistry(assets, compositions) });
  const fixtureRequirement = { primitiveId: "test_external_object_interaction_v1", characterType: "CHARACTER", semanticIntent: "HOLD_EXTERNAL_OBJECT_NEAR_TARGET", bodyState: "STANDING", targetRegion: "UPPER_BODY", hand: { side: "RIGHT", state: "AVAILABLE_FOR_OBJECT_ATTACHMENT" }, externalObjectRequired: true, requiredCompositionType: "CHARACTER_ONLY", prohibitedEmbeddedObjects: ["test_object"], role: "ACTOR" };
  check(fixtureResolver.resolve(fixtureRequirement).selectedAsset.assetId === "asset_b", "preferred/version ranking deterministic");
  check(fixtureResolver.resolve(fixtureRequirement).selectedAsset.assetId === fixtureResolver.resolve(fixtureRequirement).selectedAsset.assetId, "repeated ranking stable");
  const unknownResolver = createCharacterInteractionPrimitiveResolver({ projectRoot: root, catalog: { ...fixtureCatalog, primitives: [fixturePrimitive([equalCandidates[0]])] }, studioRegistry: fakeRegistry(assets, {}) });
  check(unknownResolver.resolve(fixtureRequirement).status === "BLOCKED_PRIMITIVE_NOT_AVAILABLE", "unknown composition rejected fail-closed");
  const embedded = characterOnly("asset_a");
  embedded.compositionType = "CHARACTER_WITH_EMBEDDED_OBJECT";
  embedded.embeddedEntities = [{ entityType: "OBJECT", semanticName: "test_object", relationship: "HELD_BY_PRIMARY_ENTITY", visualAuthority: "REFERENCE_ONLY", separability: "INSEPARABLE", independentCompositionPolicy: "PROHIBIT_SEPARATE_COMPOSITION", continuityCompatibility: "INCOMPATIBLE_WITH_INDEPENDENT_CONTINUITY", embeddedAssetId: null }];
  const embeddedResolver = createCharacterInteractionPrimitiveResolver({ projectRoot: root, catalog: { ...fixtureCatalog, primitives: [fixturePrimitive([equalCandidates[0]])] }, studioRegistry: fakeRegistry(assets, { asset_a: embedded }) });
  check(embeddedResolver.resolve(fixtureRequirement).status === "BLOCKED_PRIMITIVE_NOT_AVAILABLE", "embedded object candidate rejected fail-closed");

  const review = JSON.parse(fs.readFileSync(path.join(root, "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.review.json"), "utf8"));
  check(review.decision === "REJECTED", "Candidate 1 rejection preserved");
  const candidateOne = fs.readFileSync(path.join(root, "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.png"));
  check(crypto.createHash("sha256").update(candidateOne).digest("hex") === "3788348b1e8fdabe083b8c10c5533b62f46c57d33e9f5919df9a0eb50328c4de", "Candidate 1 hash preserved");
  const candidateTwoPath = path.join(root, "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v2.png");
  check(fs.existsSync(candidateTwoPath), "Candidate 2 generated after ready preflight");
  const candidateTwoManifest = JSON.parse(fs.readFileSync(candidateTwoPath.replace(/\.png$/, ".manifest.json"), "utf8"));
  check(candidateTwoManifest.frameStatus === "CANDIDATE_CREATED", "Candidate 2 status");
  check(candidateTwoManifest.humanReviewStatus === "COMPLETED" && candidateTwoManifest.approvalState === "REJECTED", "Candidate 2 rejection persists");
  const candidateTwoReview = JSON.parse(fs.readFileSync(candidateTwoPath.replace(/\.png$/, ".review.json"), "utf8"));
  check(candidateTwoReview.reasons.includes("REQUIRED_OBJECT_NOT_HELD") && candidateTwoReview.reasons.includes("REQUIRED_CONTACT_UNCLEAR"), "Candidate 2 semantic failure reasons persist");
  check(candidateTwoManifest.animationSourceEligible === false, "Candidate 2 animation disabled");
  check(candidateTwoManifest.pixelCompositionCount === 1, "Candidate 2 exactly one native composition");
  check(candidateTwoManifest.lineage.learnerSourceAssetId === "learner_pose_right_hand_near_head_v1", "Candidate 2 learner lineage");
  check(candidateTwoManifest.lineage.yimmaSourceAssetId === "pose_look_right_v1_var2", "Candidate 2 Yimma lineage");
  check(candidateTwoManifest.lineage.objectAssets.length === 1 && candidateTwoManifest.lineage.objectAssets[0].assetId === "object_hair_brush_v2", "Candidate 2 one authoritative object source");
  check(Object.values(candidateTwoManifest.qualityReport.externalActivity).every((value) => value === 0), "Candidate 2 provider and network activity zero");
  const coreFiles = [
    "lib/yimma-character-engine/characterInteractionPrimitive.js",
    "lib/yimma-character-engine/characterInteractionPrimitiveResolver.js",
    "lib/native-production-frame-engine/externalObjectInteractionBinding.js",
    "lib/native-production-frame-engine/characterPrimitivePlan.js",
    "lib/native-production-frame-engine/primitiveAwareCompositionPreflight.js",
  ];
  const coreSource = coreFiles.map((file) => fs.readFileSync(path.join(root, file), "utf8").toLowerCase()).join("\n");
  for (const term of ["brush_hair", "scene_03", "hairbrush", "put_on_shoes"]) check(!coreSource.includes(term), `generic primitive core excludes ${term}`);
  for (const term of ["sharp", "fetch(", "axios", "openai", "image_gen", "imagegen("]) check(!coreSource.includes(term), `primitive core performs no ${term}`);

  return { assertionCount: assertions };
}

module.exports = { runInteractionPrimitiveTests };
