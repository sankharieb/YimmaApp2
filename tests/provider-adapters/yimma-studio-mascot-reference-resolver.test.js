"use strict";
/* global __dirname */

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  createYimmaMascotReferencePackageResolver,
} = require("../../lib/provider-adapters/openai/yimmaStudioMascotReferenceResolver");

const repositoryRoot = path.resolve(__dirname, "..", "..");

function sha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function createFixture() {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-studio-reference-resolver-"));
  const assets = [];

  function addAsset(relativePath, sourceRelativePath, fields) {
    const sourcePath = path.join(repositoryRoot, sourceRelativePath);
    const targetPath = path.join(projectRoot, relativePath);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(sourcePath, targetPath);
    const asset = {
      assetId: fields.assetId,
      category: fields.category,
      semanticName: fields.semanticName,
      version: fields.version || 1,
      path: relativePath.replace(/\\/g, "/"),
      characterId: "yimma",
      editoriallyApproved: true,
      technicallyUsable: true,
      productionEligible: true,
      preferred: fields.preferred === true,
      sha256: sha256(targetPath),
      referenceRole: fields.referenceRole || null,
      providerRole: fields.providerRole || null,
      identityArchitecture: fields.identityArchitecture || null,
      sourceManifest: fields.sourceManifest || null,
      sourceAssetIds: fields.sourceAssetIds || [],
      sourceAssetSha256s: fields.sourceAssetSha256s || [],
      aliases: [],
      tags: [],
    };
    assets.push(asset);
    return asset;
  }

  const primary = addAsset(
    "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png",
    "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png",
    {
      assetId: "canonical_yimma_canonical_identity_sheet_v1",
      category: "canonical",
      semanticName: "yimma_canonical_identity_sheet",
      providerRole: "CANONICAL_IDENTITY_SHEET",
      identityArchitecture: "canonical_identity_sheet_v1",
      sourceManifest: "data/yimma-studio/canonical-identity-sheets/yimma_canonical_identity_sheet_v1.manifest.json",
      sourceAssetIds: [
        "canonical_front_v1",
        "canonical_three_quarter_left_v1",
        "canonical_three_quarter_right_v1",
      ],
      sourceAssetSha256s: [
        "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382",
        "056dfdc22552e497eedc79c694d70880b9e60998be71cf082ae976fc936f553a",
        "6fe3e1fcbc0cf076ea5627dcefac6f7d68f19d9e2d0a53d1df20e8eba2ac00ed",
      ],
    }
  );
  addAsset(
    "assets/mascot/reference-pack/face.png",
    "assets/mascot/reference-pack/mascot_face_closeup.png",
    { assetId: "reference_face_v1", category: "reference", semanticName: "face", referenceRole: "IDENTITY_FACE" }
  );
  addAsset(
    "assets/mascot/poses/brush-v1.png",
    "assets/mascot/poses/mascot_pose_brush_hair_v1.png",
    { assetId: "pose_brush_hair_v1", category: "pose", semanticName: "brush_hair", version: 1, preferred: true }
  );
  addAsset(
    "assets/mascot/poses/brush-v2.png",
    "assets/mascot/poses/mascot_pose_brush_hair_v2.png",
    { assetId: "pose_brush_hair_v2", category: "pose", semanticName: "brush_hair", version: 2 }
  );
  addAsset(
    "assets/mascot/expressions/calm.png",
    "assets/mascot/expressions/mascot_expression_calm_v2.png",
    { assetId: "expression_calm_v2", category: "expression", semanticName: "calm", version: 2, preferred: true }
  );
  addAsset(
    "assets/mascot/expressions/neutral.png",
    "assets/mascot/expressions/mascot_expression_neutral_v1.png",
    { assetId: "expression_neutral_v1", category: "expression", semanticName: "neutral", preferred: true }
  );

  const assetRegistry = {
    loadRegistry: () => ({ registryVersion: "test", assets: assets.map((asset) => ({ ...asset })) }),
    getAssetById(assetId) {
      const asset = assets.find((entry) => entry.assetId === assetId);
      if (!asset) throw new Error(`missing ${assetId}`);
      return { ...asset };
    },
  };
  return { projectRoot, assets, primary, assetRegistry };
}

function runYimmaStudioMascotReferenceResolverTests() {
  {
    const fixture = createFixture();
    const resolver = createYimmaMascotReferencePackageResolver(fixture);
    const result = resolver.resolve({
      sceneRequests: [{ actionSemantic: "brush_hair", expressionSemantic: "calm" }],
    }, { maxReferenceImages: 4 });
    assert.strictEqual(result.identity[0].assetId, "canonical_yimma_canonical_identity_sheet_v1");
    assert.strictEqual(result.actionCandidate.assetId, "pose_brush_hair_v1", "preferred version must win");
    assert.deepStrictEqual(result.action, []);
    assert.deepStrictEqual(result.expression, []);
    assert.strictEqual(result.expressionMode, "text_only");
    assert.deepStrictEqual(result.selectedReferences.map((entry) => entry.role), ["CANONICAL_IDENTITY"]);
    assert.strictEqual(result.actionGuideEligibility.status, "rejected");
    assert.strictEqual(
      result.actionGuideEligibility.reason,
      "ACTION_CANDIDATE_NOT_EXPLICITLY_IDENTITY_SAFE"
    );
    assert.strictEqual(result.providerRoleEnforcement, "prompt_only");
    assert.strictEqual(result.implementationVersion, "yimma_canonical_identity_sheet_v1");
    assert.strictEqual(result.identityArchitecture, "canonical_identity_sheet_v1");
    assert.strictEqual(result.identitySheet.sha256, fixture.primary.sha256);
    assert.deepStrictEqual(result.identitySheet.sourceAssetIds, fixture.primary.sourceAssetIds);
    assert.deepStrictEqual(result.identitySheet.sourceAssetSha256s, fixture.primary.sourceAssetSha256s);
    assert.strictEqual(
      result.selectedReferences.some((entry) => entry.assetId === "reference_face_v1"),
      false
    );
  }

  {
    const fixture = createFixture();
    const resolver = createYimmaMascotReferencePackageResolver({
      ...fixture,
      identitySafeActionGuidePolicy: {
        brush_hair: ["pose_brush_hair_v1"],
      },
    });
    const result = resolver.resolve({
      sceneRequests: [{ actionSemantic: "brush_hair", expressionSemantic: "calm" }],
    });
    assert.strictEqual(result.actionGuideEligibility.status, "eligible");
    assert.strictEqual(result.action[0].assetId, "pose_brush_hair_v1");
    assert.strictEqual(result.action[0].role, "ACTION_GUIDANCE_ONLY");
    assert.deepStrictEqual(
      result.selectedReferences.map((entry) => entry.role),
      ["CANONICAL_IDENTITY", "ACTION_GUIDANCE_ONLY"]
    );
  }

  {
    const fixture = createFixture();
    fixture.assets.filter((asset) => asset.category === "pose").forEach((asset) => { asset.preferred = false; });
    const resolver = createYimmaMascotReferencePackageResolver(fixture);
    assert.strictEqual(
      resolver.resolveAction({ sceneRequests: [{ poseSemantic: "brush_hair" }] }).assetId,
      "pose_brush_hair_v2",
      "highest deterministic version must win when no version is preferred"
    );
    assert.strictEqual(
      resolver.resolveAction({ sceneRequests: [{ poseSemantic: "wave_goodbye" }] }),
      null,
      "an unrelated pose must never be selected"
    );
  }

  {
    const fixture = createFixture();
    const resolver = createYimmaMascotReferencePackageResolver(fixture);
    assert.strictEqual(
      resolver.resolveExpression({ sceneRequests: [{ expressionSemantic: "not_registered" }] }).assetId,
      "expression_neutral_v1",
      "missing expression semantics must fall back only to exact neutral"
    );
  }

  {
    const fixture = createFixture();
    fs.unlinkSync(path.join(fixture.projectRoot, fixture.primary.path));
    const resolver = createYimmaMascotReferencePackageResolver(fixture);
    assert.throws(() => resolver.resolve({}), (error) => error.code === "OPENAI_MASCOT_REFERENCE_MISSING");
  }

  {
    const fixture = createFixture();
    fs.appendFileSync(path.join(fixture.projectRoot, fixture.primary.path), "hash drift");
    const resolver = createYimmaMascotReferencePackageResolver(fixture);
    assert.throws(() => resolver.resolve({}), (error) => error.code === "OPENAI_MASCOT_REFERENCE_HASH_MISMATCH");
  }
}

module.exports = { runYimmaStudioMascotReferenceResolverTests };

if (require.main === module) {
  try {
    runYimmaStudioMascotReferenceResolverTests();
    console.log("YIMMA Studio Mascot Reference Resolver tests PASS");
  } catch (error) {
    console.error("YIMMA Studio Mascot Reference Resolver tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
