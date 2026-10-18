"use strict";

const { buildMotionAssetPackage, YIMMA_IDENTITY } = require("../../lib/motion-assets");

const TEST_SHA_A = "a".repeat(64);
const TEST_SHA_B = "b".repeat(64);
function testLayer(layerId, assetId, sha, order) {
  return { layerId, semanticPart: layerId, assetId, assetSha256: sha, sourceIdentityAssetId: YIMMA_IDENTITY.assetId, sourceIdentitySha256: YIMMA_IDENTITY.sha256, drawOrder: order, bounds: { x: 0, y: 0, width: 1, height: 1 }, defaultTransform: { translation: { x: 0, y: 0 }, rotationNormalized: 0, scale: { x: 1, y: 1 } }, parentJoint: null, visibility: "VISIBLE", mirroringPolicy: "FORBIDDEN", productionEligibility: { studioEligible: false, motionApproved: false, humanApprovalRecordId: null } };
}

function buildValidTestInput() {
  return {
    packageKind: "CHARACTER", character: { characterId: "yimma", semanticRole: "test_only", motionAssetStatus: "TEST_ONLY_METADATA" }, identityAuthority: YIMMA_IDENTITY,
    layers: [testLayer("body", "test_only_body", TEST_SHA_A, 0), testLayer("head", "test_only_head", TEST_SHA_B, 1)],
    pivots: [{ pivotId: "neck_pivot", status: "RESOLVED", position: { x: 0.5, y: 0.25 }, evidence: "TEST_ONLY_NORMALIZED_GEOMETRY" }],
    joints: [{ jointId: "neck", parentJointId: null, parentLayerId: "body", childLayerId: "head", pivotId: "neck_pivot", rotationRange: { minNormalized: -0.25, maxNormalized: 0.25 }, translationRange: { x: { min: 0, max: 0 }, y: { min: 0, max: 0 } }, scaleAllowed: false, defaultState: { rotationNormalized: 0, translation: { x: 0, y: 0 } } }],
    anchors: [{ anchorId: "head_anchor", semanticPurpose: "TEST", ownerLayerId: "head", position: { x: 0.5, y: 0.5 }, status: "RESOLVED" }],
    sockets: [{ socketId: "test_socket", semanticPurpose: "TEST", ownerLayerId: "head", anchorId: "head_anchor", allowedPropIds: [], status: "RESOLVED" }],
    contactPoints: [{ contactPointId: "head_contact", semanticRegion: "head", ownerLayerId: "head", position: { x: 0.5, y: 0.2 }, status: "RESOLVED" }],
    supportedActions: [{ semanticAction: "nod", ontologyActionId: null, status: "EXECUTABLE", requirements: [{ kind: "joint", id: "neck" }, { kind: "pivot", id: "neck_pivot" }, { kind: "socket", id: "test_socket" }, { kind: "contactPoint", id: "head_contact" }], sensory: { motionIntensity: "low", reducedMotionAlternative: "static_hold", rapidMotion: false, flashing: false, repetitionCount: 1 }, blockingReasons: [] }],
    constraints: ["TEST_ONLY_NO_RUNTIME_USE"], provenance: { authorship: "CONTROLLED_TEST_FIXTURE", sources: [{ assetId: "test_only_metadata", sha256: TEST_SHA_A, use: "NON_VISUAL_CONTRACT_TEST" }], visualDerivation: "NONE", unauthorizedExternalVisuals: false },
    approval: { state: "TECHNICALLY_READY", humanApproved: false, approvedBy: null, approvedAt: null, notes: "Test-only metadata; not production-approved." },
  };
}
function buildValidTestPackage() { return buildMotionAssetPackage(buildValidTestInput(), { assetCatalog: { test_only_body: TEST_SHA_A, test_only_head: TEST_SHA_B } }); }

module.exports = { TEST_SHA_A, TEST_SHA_B, buildValidTestInput, buildValidTestPackage };
