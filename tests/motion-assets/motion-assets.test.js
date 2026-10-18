"use strict";
/* global __dirname */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { buildMotionAssetPackage, buildMotionActionClip, validateMotionActionClip, validateMotionAssetPackage, buildCurrentMotionAssetCandidates, deriveBrushHairCapabilityGap, ERROR_CODES, CLIP_ERROR_CODES, PHASE_MARKER, YIMMA_IDENTITY, HELPER_IDENTITY } = require("../../lib/motion-assets");
const { buildBrushHairGoldenTimeline } = require("../learning-episode-timeline/brushHairGoldenFixture");
const { TEST_SHA_A, TEST_SHA_B, buildValidTestInput, buildValidTestPackage } = require("./motionAssetFixtures");

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function reverseKeys(value) { if (Array.isArray(value)) return value.map(reverseKeys); if (value && typeof value === "object") return Object.keys(value).reverse().reduce((out, key) => { out[key] = reverseKeys(value[key]); return out; }, {}); return value; }
function expectCode(value, code, options) { assert(validateMotionAssetPackage(value, options).errors.some((error) => error.code === code), `Expected ${code}`); }

function runMotionAssetTests() {
  const valid = buildValidTestPackage();
  assert.strictEqual(validateMotionAssetPackage(valid, { assetCatalog: { test_only_body: TEST_SHA_A, test_only_head: TEST_SHA_B } }).valid, true);
  assert.strictEqual(valid.phaseMarker, PHASE_MARKER);
  assert.strictEqual(valid.coordinateSpace.system, "NORMALIZED_CARTESIAN_2D");
  assert.strictEqual(valid.coordinateSpace.bounds.min, 0); assert.strictEqual(valid.coordinateSpace.bounds.max, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(valid)), valid);
  assert.strictEqual(buildValidTestPackage().packageId, valid.packageId);
  assert.strictEqual(buildMotionAssetPackage(reverseKeys(buildValidTestInput())).packageId, valid.packageId);

  const invalidIdentity = clone(valid); invalidIdentity.identityAuthority.assetId = "unknown"; expectCode(invalidIdentity, ERROR_CODES.IDENTITY_UNKNOWN);
  const schema = clone(valid); schema.schemaVersion = "2.0.0"; expectCode(schema, ERROR_CODES.CONTRACT_INVALID);
  const wrongIdentitySha = clone(valid); wrongIdentitySha.identityAuthority.sha256 = "f".repeat(64); expectCode(wrongIdentitySha, ERROR_CODES.IDENTITY_SHA_MISMATCH);
  const duplicate = clone(valid); duplicate.layers.push({ ...duplicate.layers[0], drawOrder: 3 }); expectCode(duplicate, ERROR_CODES.DUPLICATE_LAYER);
  const wrongLayerSha = clone(valid); wrongLayerSha.layers[0].assetSha256 = "c".repeat(64); expectCode(wrongLayerSha, ERROR_CODES.LAYER_SHA_INVALID, { assetCatalog: { test_only_body: TEST_SHA_A } });
  const badCoordinates = clone(valid); badCoordinates.pivots[0].position.x = 1.1; expectCode(badCoordinates, ERROR_CODES.COORDINATE_INVALID);
  const cycle = clone(valid); cycle.joints.push({ ...cycle.joints[0], jointId: "neck_parent", parentJointId: "neck" }); cycle.joints[0].parentJointId = "neck_parent"; expectCode(cycle, ERROR_CODES.JOINT_CYCLE);
  const socket = clone(valid); socket.sockets = []; expectCode(socket, ERROR_CODES.SOCKET_MISSING);
  const contact = clone(valid); contact.contactPoints = []; expectCode(contact, ERROR_CODES.CONTACT_POINT_MISSING);
  const missingLayer = clone(valid); missingLayer.supportedActions[0].requirements.push({ kind: "layer", id: "missing" }); expectCode(missingLayer, ERROR_CODES.MISSING_LAYER);
  const missingAnchor = clone(valid); missingAnchor.supportedActions[0].requirements.push({ kind: "anchor", id: "missing" }); expectCode(missingAnchor, ERROR_CODES.PROP_ANCHOR_MISSING);
  const unsupported = clone(valid); unsupported.supportedActions[0].status = "UNKNOWN"; expectCode(unsupported, ERROR_CODES.ACTION_UNSUPPORTED);
  const pivot = clone(valid); pivot.pivots[0].status = "UNRESOLVED"; pivot.pivots[0].position = null; expectCode(pivot, ERROR_CODES.REQUIRED_PIVOT_UNRESOLVED);
  const sensory = clone(valid); sensory.supportedActions[0].sensory.flashing = true; expectCode(sensory, ERROR_CODES.SENSORY_INVALID);
  const contamination = clone(valid); contamination.layers[0].sourceIdentityAssetId = HELPER_IDENTITY.assetId; expectCode(contamination, ERROR_CODES.CROSS_CHARACTER_CONTAMINATION);
  const unauthorized = clone(valid); unauthorized.approval.state = "APPROVED_FOR_MOTION"; expectCode(unauthorized, ERROR_CODES.PRODUCTION_ELIGIBILITY_UNAUTHORIZED);
  const tampered = clone(valid); tampered.layers[0].semanticPart = "tampered"; expectCode(tampered, ERROR_CODES.INTEGRITY_MISMATCH);
  const provider = clone(valid); provider.provenance.provider = "external"; expectCode(provider, ERROR_CODES.PROVIDER_CONTAMINATION);

  const clip = buildMotionActionClip({ semanticAction: "nod", actorPackageId: valid.packageId, durationMs: 1000, keyframes: [{ timeMs: 0, jointStates: [{ jointId: "neck", rotationNormalized: 0, translation: { x: 0, y: 0 } }], layerStates: [], socketStates: [], contactStates: [] }, { timeMs: 1000, jointStates: [{ jointId: "neck", rotationNormalized: 0.2, translation: { x: 0, y: 0 } }], layerStates: [], socketStates: [], contactStates: [] }], contacts: [], propAttachments: [], constraints: ["TEST_ONLY"], sensory: { motionIntensity: "low", reducedMotionAlternative: "static_hold", rapidMotion: false, flashing: false, repetitionCount: 1 } });
  assert.strictEqual(validateMotionActionClip(clip).valid, true);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(clip)), clip);
  const clipTamper = clone(clip); clipTamper.durationMs = 1001; assert(validateMotionActionClip(clipTamper).errors.some((error) => error.code === CLIP_ERROR_CODES.INTEGRITY_MISMATCH));

  const packages = buildCurrentMotionAssetCandidates();
  assert.strictEqual(packages.yimma.approval.state, "UNRESOLVED");
  assert.strictEqual(packages.helper.approval.state, "AWAITING_HUMAN_VISUAL_APPROVAL");
  assert.strictEqual(packages.hairbrush.approval.state, "UNRESOLVED");
  assert(packages.helper.layers.every((layer) => layer.productionEligibility.motionApproved === false));
  assert(packages.helper.supportedActions.every((action) => action.status === "BLOCKED"));
  assert(packages.yimma.supportedActions.every((action) => action.status === "BLOCKED"));
  assert(packages.hairbrush.supportedActions.every((action) => action.status === "BLOCKED"));
  assert.strictEqual(JSON.stringify(packages).toLowerCase().includes("openai"), false);
  assert.strictEqual(/[a-z]:\\/i.test(JSON.stringify(packages)), false);

  const report = deriveBrushHairCapabilityGap(buildBrushHairGoldenTimeline(), packages);
  assert.strictEqual(report.result, "NOT_YET_LOCALLY_EXECUTABLE");
  assert.strictEqual(report.locallyExecutable, false);
  assert.strictEqual(report.ownershipSafety.valid, true);
  assert.strictEqual(report.sceneRequirements.length, 5);
  assert.deepStrictEqual(report.sceneRequirements.map((scene) => scene.brushOwner), [null, "helper", "helper", "helper", null]);
  assert.deepStrictEqual(report.sceneRequirements.map((scene) => scene.hairRegion), [null, "front", "left_side", "right_side", null]);
  assert(Object.values(report.subjects).every((subject) => subject.motionReady === false));
  const persistedGap = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/motion-assets/brush_hair_motion_capability_gap_v1.json"), "utf8"));
  assert.strictEqual(persistedGap.sourceTimelineId, report.sourceTimelineId);
  assert.strictEqual(persistedGap.result, report.result);
  assert.strictEqual(persistedGap.subjects.yimma.packageId, report.subjects.yimma.packageId);
  assert.strictEqual(persistedGap.subjects.helper.packageId, report.subjects.helper.packageId);
  assert.strictEqual(persistedGap.subjects.hairbrush.packageId, report.subjects.hairbrush.packageId);

  const projectRoot = path.resolve(__dirname, "../..");
  const registry = JSON.parse(fs.readFileSync(path.join(projectRoot, "assets/yimma-studio/asset-registry.json"), "utf8"));
  const assets = registry.assets || registry;
  const identity = assets.find((asset) => asset.assetId === YIMMA_IDENTITY.assetId);
  const helper = assets.find((asset) => asset.assetId === HELPER_IDENTITY.assetId);
  assert.strictEqual(identity.sha256, YIMMA_IDENTITY.sha256); assert.strictEqual(identity.preferred, true); assert.strictEqual(identity.productionEligible, true);
  assert.strictEqual(helper.sha256, HELPER_IDENTITY.sha256); assert.strictEqual(helper.preferred, true); assert.strictEqual(helper.productionEligible, true);
  for (const inventedId of packages.helper.layers.map((layer) => layer.assetId)) assert.strictEqual(assets.some((asset) => asset.assetId === inventedId), false, "candidate layers must not be registered as production assets");
}

module.exports = { runMotionAssetTests };
if (require.main === module) { try { runMotionAssetTests(); console.log("Motion asset contract tests PASS"); } catch (error) { console.error("Motion asset contract tests FAIL"); console.error(error.stack || error); process.exit(1); } }
