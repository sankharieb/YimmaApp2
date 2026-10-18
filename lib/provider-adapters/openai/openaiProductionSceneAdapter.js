"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../yimma-studio/asset-registry");
const { normalizeAndInspectProductionSceneOutput } = require("../../production-scene-renderer/productionSceneOutputInspection");
const { createOpenAiClient } = require("./openaiClient");
const { translateOpenAiProductionSceneRequest } = require("./openaiProductionSceneTranslator");

const REFERENCE_ROLE_PRIORITY = Object.freeze([
  "YIMMA_CANONICAL_IDENTITY",
  "LEARNER_CANONICAL_IDENTITY",
  "LEARNER_POSE_GUIDANCE",
  "YIMMA_POSE_GUIDANCE",
  "OBJECT_APPEARANCE",
  "ENVIRONMENT_GUIDANCE",
]);

function withinRoot(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function getBase64Image(responseBody) {
  const first = responseBody?.data?.[0];
  const value = first?.b64_json || first?.base64 || null;
  if (!value) {
    const error = new Error("OpenAI production scene response did not contain base64 image data.");
    error.code = "OPENAI_PRODUCTION_SCENE_IMAGE_MISSING";
    throw error;
  }
  return value;
}

function createOpenAiProductionSceneAdapter(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry({ projectRoot });
  const client = options.client || createOpenAiClient({
    apiKey: options.apiKey,
    endpoint: options.endpoint,
    editsEndpoint: options.editsEndpoint,
    fetchImpl: options.fetchImpl,
  });
  const mediaRoot = path.resolve(options.mediaRoot || path.join(projectRoot, "data", "production-scene-renderer", "media"));
  if (!withinRoot(projectRoot, mediaRoot)) throw new Error("Production scene media root must remain inside the project root.");

  function resolveReferences(executionRequest) {
    const resolved = executionRequest.references.map((descriptor) => {
      const asset = assetRegistry.getAssetById(descriptor.referenceId);
      if (asset.productionEligible !== true || asset.technicallyUsable !== true || asset.editoriallyApproved !== true) {
        const error = new Error(`Studio reference is not production eligible: ${descriptor.referenceId}`);
        error.code = "OPENAI_PRODUCTION_SCENE_REFERENCE_NOT_ELIGIBLE";
        throw error;
      }
      if (asset.sha256 !== descriptor.contentSha256) {
        const error = new Error(`Studio reference hash changed: ${descriptor.referenceId}`);
        error.code = "OPENAI_PRODUCTION_SCENE_REFERENCE_HASH_MISMATCH";
        throw error;
      }
      const absolutePath = path.resolve(projectRoot, asset.path);
      if (!withinRoot(projectRoot, absolutePath) || !fs.existsSync(absolutePath)) {
        const error = new Error(`Studio reference path is unavailable: ${descriptor.referenceId}`);
        error.code = "OPENAI_PRODUCTION_SCENE_REFERENCE_PATH_INVALID";
        throw error;
      }
      const actualSha256 = crypto.createHash("sha256").update(fs.readFileSync(absolutePath)).digest("hex");
      if (actualSha256 !== asset.sha256) {
        const error = new Error(`Studio reference file hash changed: ${descriptor.referenceId}`);
        error.code = "OPENAI_PRODUCTION_SCENE_REFERENCE_FILE_HASH_MISMATCH";
        throw error;
      }
      return { ...descriptor, semanticName: asset.semanticName, absolutePath };
    });
    return resolved.sort((left, right) => {
      const leftIndex = REFERENCE_ROLE_PRIORITY.indexOf(left.referenceRole);
      const rightIndex = REFERENCE_ROLE_PRIORITY.indexOf(right.referenceRole);
      return (leftIndex < 0 ? 99 : leftIndex) - (rightIndex < 0 ? 99 : rightIndex);
    });
  }

  async function executeIntegratedScene({ executionRequest, generationSpec, providerProfile }) {
    const startedAt = Date.now();
    const references = resolveReferences(executionRequest);
    const requestPayload = translateOpenAiProductionSceneRequest(executionRequest, generationSpec, references);
    const response = await client.generateProductionSceneImage(requestPayload);
    const imageBuffer = Buffer.from(getBase64Image(response.body), "base64");
    const executionSeed = `${executionRequest.executionRequestId}:${startedAt}`;
    const executionId = `openai_production_scene_${crypto.createHash("sha256").update(executionSeed).digest("hex").slice(0, 20)}`;
    const fileName = `${executionRequest.requestId}_${executionId}.png`;
    const absoluteOutputPath = path.join(mediaRoot, fileName);
    const inspection = await normalizeAndInspectProductionSceneOutput(imageBuffer, {
      absoluteOutputPath,
      width: executionRequest.outputRequirements.width,
      height: executionRequest.outputRequirements.height,
    });
    const repositoryRelativePath = path.relative(projectRoot, absoluteOutputPath).replace(/\\/g, "/");
    return {
      executionStatus: inspection.passed ? "COMPLETED" : "FAILED",
      executionId,
      durationMs: Date.now() - startedAt,
      output: inspection.passed ? {
        repositoryRelativePath,
        mimeType: inspection.mimeType,
        width: inspection.width,
        height: inspection.height,
        sha256: inspection.sha256,
      } : null,
      deterministicQualityChecks: inspection,
      providerProfileId: providerProfile.profileId,
      referencePackageIntegrity: {
        referenceCount: references.length,
        referenceIds: references.map((entry) => entry.referenceId),
        specificationSha256: executionRequest.specificationSha256,
      },
    };
  }

  return {
    adapterId: "openai_production_scene_adapter_v1",
    adapterVersion: "1.0.0",
    supportedCapability: "productionIntegratedSceneV1",
    executeIntegratedScene,
    _internal: { resolveReferences, mediaRoot },
  };
}

module.exports = { createOpenAiProductionSceneAdapter };
