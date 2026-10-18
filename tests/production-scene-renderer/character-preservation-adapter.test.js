"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { evaluateApprovedProductionFrame } = require("../../lib/production-scene-renderer/approvedProductionFrame");
const { createProductionCharacterPreservationAdapter } = require("../../lib/production-scene-renderer/productionCharacterPreservationAdapter");
const { createLeonardoClient } = require("../../lib/provider-adapters/leonardo/leonardoClient");
const { createLeonardoCharacterPreservationAdapter } = require("../../lib/provider-adapters/leonardo/leonardoCharacterPreservationAdapter");
const { REQUIRED_PROTECTED_ENTITIES, sanitize } = require("../../lib/provider-adapters/leonardo/leonardoCharacterPreservationTranslator");
const { buildScene3PreservationDryRun } = require("../../scripts/probe-brush-hair-scene3-character-preservation");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

async function runCharacterPreservationAdapterTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const first = buildScene3PreservationDryRun({ projectRoot, persist: false });
  const second = buildScene3PreservationDryRun({ projectRoot, persist: false });
  assert.strictEqual(JSON.stringify(first.artifact), JSON.stringify(second.artifact), "dry-run translation must be deterministic");
  assert.strictEqual(first.artifact.networkRequestOccurred, false);
  assert.strictEqual(first.artifact.imageGenerated, false);
  assert.strictEqual(first.artifact.videoGenerated, false);
  assert.strictEqual(first.artifact.providerCandidateStatus, "BLOCKED");
  assert.strictEqual(first.prepared.ok, false);
  assert(first.artifact.blockers.includes("LEONARDO_CHARACTER_REFERENCE_MASK_COMBINATION_UNSUPPORTED"));
  assert(first.artifact.blockers.includes("PRODUCTION_CHARACTER_PRESERVATION_MASK_NOT_AVAILABLE"));
  assert.strictEqual(first.prepared.capabilityProbe.combinations.maskedEditAndCharacterReference.status, "UNSUPPORTED");
  assert.strictEqual(first.prepared.capabilityProbe.combinations.requiredYimmaPreservationWorkflow.status, "UNSUPPORTED");
  assert(first.artifact.blockers.some((code) => code.endsWith("_PARTIALLY_SUPPORTED")));

  const translation = first.artifact.sanitizedTranslation;
  assert.strictEqual(translation.sourceScene.repositoryRelativePath, first.request.targetSceneArtifact.repositoryRelativePath);
  assert.strictEqual(translation.canonicalIdentity.authority, "PRIMARY");
  assert.strictEqual(translation.canonicalIdentity.assetId, "canonical_front_v1");
  assert.strictEqual(translation.poseGuidance.authority, "POSE_GUIDANCE_ONLY");
  assert.strictEqual(translation.poseGuidance.assetId, "pose_brush_hair_v1");
  REQUIRED_PROTECTED_ENTITIES.forEach((entityId) => assert(first.request.preservationRegion.protectedEntityIds.includes(entityId), entityId));
  assert.strictEqual(translation.protectedScene.missingProtections.length, 0);
  assert.strictEqual(translation.documentedProviderOperations.generationRequest, null);
  assert.strictEqual(translation.mustNotSubmit, true);

  const sanitized = sanitize({ apiKey: "secret", authorization: "Bearer secret", nested: { credentialToken: "secret", safe: true } });
  assert.deepStrictEqual(sanitized, { nested: { safe: true } });

  let networkCalls = 0;
  const client = createLeonardoClient({ fetchImpl: async () => { networkCalls += 1; throw new Error("unexpected"); }, apiKey: "test-key", allowNetwork: false, allowBillableGeneration: false });
  await assert.rejects(() => client.createGeneration({}), (error) => error.code === "LEONARDO_NETWORK_DISABLED");
  assert.strictEqual(networkCalls, 0);

  const adapter = createLeonardoCharacterPreservationAdapter({ client });
  const boundary = createProductionCharacterPreservationAdapter({ adapter, projectRoot });
  const missingSource = clone(first.request);
  missingSource.targetSceneArtifact.repositoryRelativePath = "data/production-scene-renderer/media/not-present.png";
  assert.strictEqual(boundary.prepare(missingSource, {}).code, "PRODUCTION_CHARACTER_PRESERVATION_SOURCE_FRAME_NOT_FOUND");
  const missingLock = clone(first.request);
  missingLock.canonicalCharacterLock = null;
  assert.strictEqual(boundary.prepare(missingLock, {}).code, "PRODUCTION_CHARACTER_PRESERVATION_REQUEST_INVALID");
  const genericRequest = clone(first.request);
  delete genericRequest.targetSceneArtifact;
  assert.strictEqual(boundary.prepare(genericRequest, {}).code, "PRODUCTION_CHARACTER_PRESERVATION_REQUEST_INVALID");
  const invalidAuthority = clone(first.request);
  invalidAuthority.canonicalCharacterLock.identityAuthority = "SECONDARY";
  const invalidAuthorityPrepared = boundary.prepare(invalidAuthority, { canonicalReference: first.prepared.translation.canonicalIdentity, poseGuidance: first.prepared.translation.poseGuidance });
  assert(invalidAuthorityPrepared.translation.blockers.includes("LEONARDO_CANONICAL_IDENTITY_AUTHORITY_INVALID"));
  const missingProtection = clone(first.request);
  missingProtection.preservationRegion.protectedEntityIds = missingProtection.preservationRegion.protectedEntityIds.filter((id) => id !== "learner_hand");
  const missingProtectionPrepared = boundary.prepare(missingProtection, { canonicalReference: first.prepared.translation.canonicalIdentity, poseGuidance: first.prepared.translation.poseGuidance });
  assert(missingProtectionPrepared.translation.blockers.includes("LEONARDO_PROTECTED_SCENE_ENTITIES_INCOMPLETE"));

  const allSupported = Object.fromEntries(boundary.requiredCapabilities.map((capabilityId) => [capabilityId, { status: "SUPPORTED" }]));
  allSupported.maskedImageEdit = { status: "UNKNOWN" };
  const unknownCapabilityBoundary = createProductionCharacterPreservationAdapter({
    projectRoot,
    adapter: {
      adapterId: "controlled_test_adapter_v1",
      probeCapabilities: () => ({ requiredCapabilities: allSupported, blockers: [] }),
      translate: () => ({ executionReady: true, blockers: [] }),
      executePreservation: async () => { throw new Error("must not execute"); },
    },
  });
  const unknownPrepared = unknownCapabilityBoundary.prepare(first.request, {});
  assert.strictEqual(unknownPrepared.ok, false);
  assert(unknownPrepared.diagnostics.some((entry) => entry.code === "PRODUCTION_CHARACTER_PRESERVATION_CAPABILITY_MASKEDIMAGEEDIT_UNKNOWN"));

  const blockedFrame = evaluateApprovedProductionFrame({ frameArtifactId: "future_preserved_scene3", approvals: { technicalInspection: "PASS" } });
  assert.strictEqual(blockedFrame.animationSourceEligible, false);
  assert(blockedFrame.blockers.includes("humanVisualReview"));
  assert(blockedFrame.blockers.includes("yimmaIdentity"));

  const neutralSource = fs.readFileSync(path.join(projectRoot, "lib", "production-scene-renderer", "productionCharacterPreservationAdapter.js"), "utf8").toLowerCase();
  ["leonardo", "openai", "scenecompositor", "sharp", "video", "runway", "luma"].forEach((term) => assert.strictEqual(neutralSource.includes(term), false, term));
  const providerSources = ["leonardoCharacterPreservationAdapter.js", "leonardoCharacterPreservationTranslator.js", "leonardoCapabilityProbe.js"]
    .map((name) => fs.readFileSync(path.join(projectRoot, "lib", "provider-adapters", "leonardo", name), "utf8")).join("\n").toLowerCase();
  assert.strictEqual(providerSources.includes("openai"), false, "no silent OpenAI fallback");
  assert.strictEqual(providerSources.includes("scenecompositor"), false, "no legacy compositor dependency");
  assert.strictEqual(providerSources.includes("generatevideo"), false, "no video dependency");
}

module.exports = { runCharacterPreservationAdapterTests };
