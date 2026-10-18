"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createStudioAssetQueryService } = require("../../lib/yimma-studio/asset-query");
const {
  ACTION_SUPPORT,
  buildBrushHairYimmaCharacterPlan,
  buildYimmaCharacterDefinition,
  buildYimmaCharacterLibraryAudit,
  createYimmaCharacterAssetResolver,
  createYimmaCharacterEngine,
  createYimmaCharacterState,
  deriveYimmaCharacterTransition,
  validateYimmaAction,
  validateYimmaCharacterContinuity,
  validateYimmaCharacterDefinition,
  validateYimmaCharacterState,
} = require("../../lib/yimma-character-engine");
const { buildYimmaCharacterEngineArtifacts } = require("../../scripts/build-yimma-character-engine-artifacts");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function controlledRegistryService(assets) {
  return {
    loadRegistry: () => ({ registryVersion: "test", generatedAt: "2026-08-08T00:00:00.000Z", assets: clone(assets) }),
    loadUnresolvedAssets: () => ({ generatedAt: null, unresolvedAssets: [] }),
    getAssetById(assetId) {
      const asset = assets.find((entry) => entry.assetId === assetId);
      if (!asset) throw new Error("not found");
      return clone(asset);
    },
  };
}

function fixtureAsset(overrides = {}) {
  return {
    assetId: "pose_test_v1",
    category: "pose",
    semanticName: "test",
    version: 1,
    path: "assets/mascot/poses/test.png",
    format: "png",
    aliases: [],
    tags: [],
    editoriallyApproved: true,
    technicallyUsable: true,
    productionEligible: true,
    preferred: false,
    sha256: "a".repeat(64),
    characterId: "yimma",
    ...overrides,
  };
}

function runYimmaCharacterEngineTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const audit1 = buildYimmaCharacterLibraryAudit({ projectRoot });
  const audit2 = buildYimmaCharacterLibraryAudit({ projectRoot });
  assert.deepStrictEqual(audit1, audit2, "library audit must be deterministic");
  assert(audit1.canonical.total >= 20);
  assert(audit1.canonical.editoriallyApproved >= 10);
  assert(audit1.canonical.productionEligible >= 10);
  assert(audit1.poses.total >= 96);
  assert(audit1.poses.editoriallyApproved >= 10);
  assert(audit1.poses.productionEligible >= 10);
  assert(audit1.poses.preferred >= 6);
  assert(audit1.expressions.total >= 42);
  assert(audit1.expressions.editoriallyApproved >= 6);
  assert(audit1.expressions.productionEligible >= 5);
  assert(audit1.expressions.preferred >= 6);
  assert.strictEqual(audit1.animations.total, 3);
  assert.strictEqual(audit1.animations.productionEligible, 0);
  assert.strictEqual(audit1.explicitLegacyAssets.length, 0);
  assert(audit1.technicallyUnusableAssets.length <= 38);
  assert(audit1.unresolvedMascotAssets.length <= 29);
  const identitySheet = audit1.canonical.assets.find(
    (asset) => asset.assetId === "canonical_yimma_canonical_identity_sheet_v1"
  );
  assert(identitySheet);
  assert.strictEqual(identitySheet.sha256, "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7");
  assert.strictEqual(identitySheet.editoriallyApproved, true);
  assert.strictEqual(identitySheet.technicallyUsable, true);
  assert.strictEqual(identitySheet.productionEligible, true);
  assert.strictEqual(identitySheet.preferred, true);
  assert(audit1.duplicateSemanticDefinitions.some((entry) => entry.semanticName === "brush_hair"));
  assert(audit1.aliases.some((entry) => entry.aliases.includes("hair_brushing")));

  const definition1 = buildYimmaCharacterDefinition({ projectRoot });
  const definition2 = buildYimmaCharacterDefinition({ projectRoot });
  assert.strictEqual(validateYimmaCharacterDefinition(definition1).valid, true);
  assert.strictEqual(definition1.canonicalFingerprint, definition2.canonicalFingerprint);
  assert.strictEqual(definition1.canonicalEvidenceSetFingerprint, definition2.canonicalEvidenceSetFingerprint);
  assert.strictEqual(definition1.primaryCanonicalIdentityAssetId, "canonical_front_v1");
  assert(definition1.protectedTraits.includes("faceGeometry"));
  assert(definition1.protectedTraits.includes("gillCount"));
  assert(definition1.forbiddenVariation.includes("generic axolotl substitution"));
  assert(definition1.forbiddenVariation.includes("legacy asset substitution"));

  const engine = createYimmaCharacterEngine({ projectRoot });
  assert.strictEqual(engine.resolveAction("IDLE").support, ACTION_SUPPORT.SUPPORTED_BY_EXISTING_ASSET);
  assert.strictEqual(engine.resolveAction("WAVE").support, ACTION_SUPPORT.UNSUPPORTED);
  assert.strictEqual(validateYimmaAction("NOT_AN_ACTION").valid, false);
  const pose = engine.assetResolver.resolvePose("brush_hair");
  assert.strictEqual(pose.resolved, true);
  assert.strictEqual(pose.asset.assetId, "pose_brush_hair_v1");
  const expression = engine.assetResolver.resolveExpression("encouraging");
  assert.strictEqual(expression.resolved, true);
  assert.strictEqual(expression.asset.assetId, "expression_encouraging_v2");
  assert.strictEqual(engine.assetResolver.resolvePose("wave").resolved, false);

  const preferredV1 = fixtureAsset({ assetId: "pose_test_v1", version: 1, preferred: true });
  const newerV2 = fixtureAsset({ assetId: "pose_test_v2", version: 2, path: "assets/mascot/poses/test_v2.png" });
  const registryPreferred = controlledRegistryService([preferredV1, newerV2]);
  const preferredResolver = createYimmaCharacterAssetResolver({ registryService: registryPreferred, queryService: createStudioAssetQueryService({ assetRegistry: registryPreferred }) });
  assert.strictEqual(preferredResolver.resolvePose("test").asset.assetId, "pose_test_v1", "preferred must beat newer version");
  const noPreferredRegistry = controlledRegistryService([{ ...preferredV1, preferred: false }, newerV2]);
  const versionResolver = createYimmaCharacterAssetResolver({ registryService: noPreferredRegistry, queryService: createStudioAssetQueryService({ assetRegistry: noPreferredRegistry }) });
  assert.strictEqual(versionResolver.resolvePose("test").asset.assetId, "pose_test_v2", "newer version must win when no preferred asset exists");
  const legacyPreferred = fixtureAsset({ assetId: "pose_test_legacy", preferred: true, tags: ["legacy"] });
  const legacyRegistry = controlledRegistryService([legacyPreferred, newerV2]);
  const legacyResolver = createYimmaCharacterAssetResolver({ registryService: legacyRegistry, queryService: createStudioAssetQueryService({ assetRegistry: legacyRegistry }) });
  assert.strictEqual(legacyResolver.resolvePose("test").asset.assetId, "pose_test_v2", "explicit legacy asset must be rejected");
  const ineligibleRegistry = controlledRegistryService([fixtureAsset({ productionEligible: false })]);
  const ineligibleResolver = createYimmaCharacterAssetResolver({ registryService: ineligibleRegistry, queryService: createStudioAssetQueryService({ assetRegistry: ineligibleRegistry }) });
  assert.strictEqual(ineligibleResolver.resolvePose("test").resolved, false);

  const state = createYimmaCharacterState({
    stateId: "test_state",
    continuityId: "test_continuity",
    role: "GUIDE",
    action: "IDLE",
    actionPhase: "HOLD",
    pose: "idle",
    expression: "calm",
    orientation: "FRONT",
    attentionTarget: "learner",
    interactionTarget: "learner",
    screenPosition: { anchor: "RIGHT", x: 0.8, y: 0.7 },
    scale: 0.34,
  });
  assert.strictEqual(validateYimmaCharacterState(state).valid, true);
  const badState = clone(state);
  badState.action = "UNKNOWN";
  assert.strictEqual(validateYimmaCharacterState(badState).valid, false);
  const resolved = engine.resolveState(state);
  assert.strictEqual(resolved.resolved, true);
  assert.strictEqual(resolved.state.productionReadiness, "READY");
  assert.strictEqual(resolved.state.canonicalFingerprint, definition1.canonicalFingerprint);
  assert.strictEqual(engine.resolveState(state).state.selectedPose.assetId, resolved.state.selectedPose.assetId, "resolution must be deterministic");

  const continuityOk = validateYimmaCharacterContinuity(resolved.state, clone(resolved.state));
  assert.strictEqual(continuityOk.valid, true);
  const identityDrift = clone(resolved.state);
  identityDrift.canonicalFingerprint = "b".repeat(64);
  assert(validateYimmaCharacterContinuity(resolved.state, identityDrift).errors.includes("YIMMA_CANONICAL_IDENTITY_DRIFT"));
  const definitionDrift = clone(resolved.state);
  definitionDrift.characterDefinitionVersion = "2.0.0";
  assert(validateYimmaCharacterContinuity(resolved.state, definitionDrift).errors.includes("YIMMA_CHARACTER_DEFINITION_VERSION_DRIFT"));
  const unapprovedDrift = clone(resolved.state);
  unapprovedDrift.selectedPose.editoriallyApproved = false;
  assert(validateYimmaCharacterContinuity(resolved.state, unapprovedDrift).errors.includes("YIMMA_POSE_ASSET_UNAPPROVED"));

  const plan1 = buildBrushHairYimmaCharacterPlan({ projectRoot });
  const plan2 = buildBrushHairYimmaCharacterPlan({ projectRoot });
  assert.deepStrictEqual(plan1, plan2, "Brush Hair plan must be deterministic");
  assert.deepStrictEqual(plan1.readyStates, ["INTRO", "FIND_BRUSH", "BRUSH_START", "BRUSH_DOWNWARD", "CHECK_MIRROR", "CELEBRATE"]);
  assert.deepStrictEqual(plan1.blockedStates, []);
  assert.deepStrictEqual(plan1.motionSynthesisRequiredStates, ["FIND_BRUSH", "BRUSH_START", "BRUSH_DOWNWARD", "CHECK_MIRROR", "CELEBRATE"]);
  assert(plan1.states.every((entry) => entry.identityFingerprint === definition1.canonicalFingerprint));
  assert(plan1.states.every((entry) => entry.continuityId === "yimma_continuity_brush_hair_v1"));
  assert(plan1.states.every((entry) => entry.sceneLayer.educationalHierarchy[0] === "TEACHING_ACTION"));
  const brushStart = plan1.states.find((entry) => entry.sceneState === "BRUSH_START");
  const brushDownward = plan1.states.find((entry) => entry.sceneState === "BRUSH_DOWNWARD");
  assert.strictEqual(brushStart.resolvedPose.assetId, "pose_brush_hair_v1");
  assert.strictEqual(brushDownward.resolvedPose.assetId, "pose_brush_hair_v1");
  const strokeTransition = deriveYimmaCharacterTransition(brushStart.resolvedState, brushDownward.resolvedState);
  assert.strictEqual(strokeTransition.motionIntent, "BRUSH_HAIR_DOWNWARD_STROKE");
  assert.strictEqual(strokeTransition.motionSynthesisRequired, true);
  assert.strictEqual(strokeTransition.continuityValid, true);

  const artifacts1 = buildYimmaCharacterEngineArtifacts({ projectRoot, persist: false });
  const artifacts2 = buildYimmaCharacterEngineArtifacts({ projectRoot, persist: false });
  assert.deepStrictEqual(artifacts1, artifacts2);
  assert.strictEqual(artifacts1.plan.networkCalls, 0);
  assert.strictEqual(artifacts1.plan.imageGeneration, false);
  assert.strictEqual(artifacts1.plan.videoGeneration, false);

  const engineRoot = path.join(projectRoot, "lib", "yimma-character-engine");
  const source = fs.readdirSync(engineRoot).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(engineRoot, name), "utf8")).join("\n").toLowerCase();
  ["openai", "leonardo", "runway", "luma", "http://", "https://", "apikey", "modelid", "fetch(", "scenecompositor", "sharp", "generatevideo"].forEach((term) => assert.strictEqual(source.includes(term), false, term));
}

module.exports = { runYimmaCharacterEngineTests };
