import * as FileSystem from "expo-file-system/legacy";
import { Asset } from "expo-asset";

import type {
  GenerationAssetResult,
  GenerationExecutionResult,
  GenerationRequest,
} from "../../types/generation-service";

const RUNTIME_FOLDER = `${FileSystem.documentDirectory}yimma-generated-scenes/brush-hair/`;

async function ensureRuntimeFolder() {
  const info = await FileSystem.getInfoAsync(RUNTIME_FOLDER);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(RUNTIME_FOLDER, { intermediates: true });
  }
}

function buildRuntimeOutputPath(targetFilename: string) {
  const extensionIndex = targetFilename.lastIndexOf(".");
  const baseName =
    extensionIndex >= 0 ? targetFilename.slice(0, extensionIndex) : targetFilename;
  const extension = extensionIndex >= 0 ? targetFilename.slice(extensionIndex) : ".png";
  const versionToken = Date.now();

  return {
    outputFileName: `${baseName}--${versionToken}${extension}`,
    versionToken: String(versionToken),
  };
}

export async function writeGeneratedSceneAsset(
  request: GenerationRequest,
  executionResult: GenerationExecutionResult
): Promise<GenerationAssetResult> {
  await ensureRuntimeFolder();

  const { outputFileName, versionToken } = buildRuntimeOutputPath(request.targetFilename);
  const outputUri = `${RUNTIME_FOLDER}${outputFileName}`;
  const displayUri = `${outputUri}?bust=${versionToken}`;
  await FileSystem.deleteAsync(outputUri, { idempotent: true });

  if (executionResult.sourceType === "remote_url" && executionResult.remoteImageUrl) {
    await FileSystem.downloadAsync(executionResult.remoteImageUrl, outputUri);
  } else if (executionResult.sourceType === "base64_image" && executionResult.imageBase64) {
    await FileSystem.writeAsStringAsync(outputUri, executionResult.imageBase64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } else if (
    executionResult.sourceType === "bundled_asset" &&
    executionResult.bundledAssetModule
  ) {
    const [asset] = await Asset.loadAsync(executionResult.bundledAssetModule);
    if (!asset.localUri) {
      throw new Error("Bundled source asset could not be resolved to a local URI.");
    }
    await FileSystem.copyAsync({
      from: asset.localUri,
      to: outputUri,
    });
  } else {
    throw new Error("No supported execution source was available for asset writing.");
  }

  return {
    generationId: executionResult.generationId,
    provenance: executionResult.provenance,
    assetId: `runtime_generated_${request.sceneNumber}_${Date.now()}`,
    assetUri: displayUri,
    targetFilename: request.targetFilename,
    targetFolder: "yimma-generated-scenes/brush-hair",
    targetFullPath: outputUri,
    status: "attached",
    previewLabel: executionResult.previewLabel,
    renderingStrategy: executionResult.renderingStrategy,
    generationMode: executionResult.generationMode,
    compositorVersion: executionResult.compositorVersion,
    mascotReferenceApplied: executionResult.mascotReferenceApplied,
    mascotIdentityPreserved: executionResult.mascotIdentityPreserved,
    mascotReferenceFailureReason: executionResult.mascotReferenceFailureReason,
    characterIdentityScore: executionResult.characterIdentityScore,
    sceneIntegrationScore: executionResult.sceneIntegrationScore,
    sceneIntegrationStatus: executionResult.sceneIntegrationStatus,
    sceneIntegrationFlags: executionResult.sceneIntegrationFlags,
    referenceThumbnailVisible: executionResult.referenceThumbnailVisible,
    contactShadowApplied: executionResult.contactShadowApplied,
    floorAlignmentDelta: executionResult.floorAlignmentDelta,
    finalCharacterScale: executionResult.finalCharacterScale,
    identityVerificationStatus: executionResult.identityVerificationStatus,
    identityScore: executionResult.identityScore,
    identityFlags: executionResult.identityFlags,
    featureScores: executionResult.featureScores,
    qualityNotes: [
      ...executionResult.qualityNotes,
      `Runtime asset URI: ${displayUri}`,
      `Generation mode: ${executionResult.mode}`,
      `Provider: ${executionResult.provider || "unknown"}`,
      `Provider model: ${executionResult.providerModel || "unknown"}`,
      `Response source: ${executionResult.responseSource || "runtime_generated_image"}`,
      `Quality profile: ${executionResult.qualityProfileId || "unknown"}`,
      `Rendering strategy: ${executionResult.renderingStrategy || "unknown"}`,
      `Generation mode: ${executionResult.generationMode || "unknown"}`,
      `Compositor version: ${executionResult.compositorVersion || "unknown"}`,
      `Cache bust token: ${versionToken}`,
    ],
    generatedAt: new Date().toISOString(),
  };
}
