import Constants from "expo-constants";

import { buildProviderPayload } from "../generationProviderAdapters/generationProviderRegistry";
import type {
  GenerationExecutionResult,
  GenerationRequest,
} from "../../types/generation-service";

const SCENE_01_BUNDLED_MODULE = require("../../assets/lesson-scenes/brush-hair/scene-01-walk-to-mirror.png");

function getGenerationProxyUrl() {
  const extraUrl =
    (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.[
      "yimmaGenerationProxyUrl"
    ];

  if (typeof extraUrl === "string" && extraUrl.trim()) {
    return extraUrl.trim();
  }

  const publicUrl = process.env.EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL;
  return publicUrl?.trim() || "";
}

export function resolveGenerationProxyUrl() {
  return normalizeProxySceneEndpoint(getGenerationProxyUrl());
}

function normalizeProxySceneEndpoint(proxyUrl: string) {
  const trimmed = proxyUrl.trim().replace(/\/+$/, "");
  if (!trimmed) {
    return "";
  }

  return trimmed.endsWith("/generate-scene-image")
    ? trimmed
    : `${trimmed}/generate-scene-image`;
}

export async function executeOpenAiImageGeneration(
  request: GenerationRequest
): Promise<GenerationExecutionResult> {
  const payloadEnvelope = buildProviderPayload(request, "openai");
  const proxyUrl = resolveGenerationProxyUrl();

  console.log("[openaiImageExecutionClient] proxyResolution", {
    sourceJobId: request.sourceJobId,
    sceneNumber: request.sceneNumber,
    proxyUrl,
    hasExpoExtraUrl: Boolean(
      (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.[
        "yimmaGenerationProxyUrl"
      ]
    ),
    hasProcessEnvUrl: Boolean(process.env.EXPO_PUBLIC_YIMMA_GENERATION_PROXY_URL),
  });

  if (!proxyUrl) {
    return {
      mode: "mock",
      sourceType: "bundled_asset",
      bundledAssetModule: SCENE_01_BUNDLED_MODULE,
      previewLabel: "Dev-safe mock result copied from bundled scene asset",
      qualityNotes: [
        "No generation proxy endpoint is configured.",
        "Returned a safe bundled mock source to prove runtime attachment flow.",
      ],
      provider: "openai",
      providerModel: "mock_bundled_scene_source",
      responseSource: "bundled_asset",
      qualityProfileId: request.qualityConfig?.profileId,
    };
  }

  const response = await fetch(proxyUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payloadEnvelope),
  });

  console.log("[openaiImageExecutionClient] proxyFetchComplete", {
    sourceJobId: request.sourceJobId,
    sceneNumber: request.sceneNumber,
    proxyUrl,
    ok: response.ok,
    status: response.status,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Generation proxy request failed with status ${response.status}: ${errorText}`
    );
  }

  const parsed = await response.json();
  const imageUrl =
    typeof parsed?.imageUrl === "string"
      ? parsed.imageUrl
      : typeof parsed?.assetUrl === "string"
        ? parsed.assetUrl
        : "";
  const imageBase64 =
    typeof parsed?.imageData === "string"
      ? parsed.imageData.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "")
      : typeof parsed?.imageBase64 === "string"
        ? parsed.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "")
      : "";
  const generationId =
    typeof parsed?.generationId === "string" ? parsed.generationId.trim() : undefined;
  const provenance =
    parsed?.provenance && typeof parsed.provenance === "object"
      ? {
          generationId:
            typeof parsed.provenance.generationId === "string"
              ? parsed.provenance.generationId.trim()
              : generationId || "",
          stage_1_requestReceived:
            typeof parsed.provenance.stage_1_requestReceived === "string"
              ? parsed.provenance.stage_1_requestReceived
              : null,
          stage_2_environmentGenerated:
            typeof parsed.provenance.stage_2_environmentGenerated === "string"
              ? parsed.provenance.stage_2_environmentGenerated
              : null,
          stage_3_compositorCalled:
            typeof parsed.provenance.stage_3_compositorCalled === "string"
              ? parsed.provenance.stage_3_compositorCalled
              : null,
          stage_4_compositorFinished:
            typeof parsed.provenance.stage_4_compositorFinished === "string"
              ? parsed.provenance.stage_4_compositorFinished
              : null,
          stage_5_imageStamped:
            typeof parsed.provenance.stage_5_imageStamped === "string"
              ? parsed.provenance.stage_5_imageStamped
              : null,
          stage_6_savedToFile:
            typeof parsed.provenance.stage_6_savedToFile === "string"
              ? parsed.provenance.stage_6_savedToFile
              : null,
          stage_7_responseReturned:
            typeof parsed.provenance.stage_7_responseReturned === "string"
              ? parsed.provenance.stage_7_responseReturned
              : null,
          savedFilePath:
            typeof parsed.provenance.savedFilePath === "string"
              ? parsed.provenance.savedFilePath
              : null,
          returnedImageBase64Length:
            Number.isFinite(Number(parsed.provenance.returnedImageBase64Length))
              ? Number(parsed.provenance.returnedImageBase64Length)
              : null,
          returnedImageUri:
            typeof parsed.provenance.returnedImageUri === "string"
              ? parsed.provenance.returnedImageUri
              : null,
        }
      : undefined;
  const providerModel =
    typeof parsed?.providerModel === "string" ? parsed.providerModel : undefined;
  const qualityProfileId =
    typeof parsed?.qualityProfileId === "string"
      ? parsed.qualityProfileId
      : request.qualityConfig?.profileId;
  const renderingStrategy =
    typeof parsed?.renderingStrategy === "string" ? parsed.renderingStrategy : undefined;
  const generationMode =
    typeof parsed?.generationMode === "string" ? parsed.generationMode : undefined;
  const compositorVersion =
    typeof parsed?.compositorVersion === "string" ? parsed.compositorVersion : undefined;
  const mascotReferenceApplied =
    typeof parsed?.mascotReferenceApplied === "boolean"
      ? parsed.mascotReferenceApplied
      : undefined;
  const mascotIdentityPreserved =
    typeof parsed?.mascotIdentityPreserved === "boolean"
      ? parsed.mascotIdentityPreserved
      : undefined;
  const mascotReferenceFailureReason =
    typeof parsed?.mascotReferenceFailureReason === "string"
      ? parsed.mascotReferenceFailureReason
      : undefined;
  const characterIdentityScore =
    Number.isFinite(Number(parsed?.characterIdentityScore))
      ? Number(parsed.characterIdentityScore)
      : undefined;
  const sceneIntegrationScore =
    Number.isFinite(Number(parsed?.sceneIntegrationScore))
      ? Number(parsed.sceneIntegrationScore)
      : undefined;
  const sceneIntegrationStatus =
    parsed?.sceneIntegrationStatus === "improved" ||
    parsed?.sceneIntegrationStatus === "needs_improvement"
      ? parsed.sceneIntegrationStatus
      : undefined;
  const sceneIntegrationFlags = Array.isArray(parsed?.sceneIntegrationFlags)
    ? parsed.sceneIntegrationFlags.map((item: unknown) => String(item || "").trim()).filter(Boolean)
    : [];
  const referenceThumbnailVisible =
    typeof parsed?.referenceThumbnailVisible === "boolean"
      ? parsed.referenceThumbnailVisible
      : undefined;
  const contactShadowApplied =
    typeof parsed?.contactShadowApplied === "boolean"
      ? parsed.contactShadowApplied
      : undefined;
  const floorAlignmentDelta =
    Number.isFinite(Number(parsed?.floorAlignmentDelta))
      ? Number(parsed.floorAlignmentDelta)
      : undefined;
  const finalCharacterScale =
    Number.isFinite(Number(parsed?.finalCharacterScale))
      ? Number(parsed.finalCharacterScale)
      : undefined;
  const identityVerificationStatus =
    parsed?.identityVerificationStatus === "passed" ||
    parsed?.identityVerificationStatus === "manual_review" ||
    parsed?.identityVerificationStatus === "failed" ||
    parsed?.identityVerificationStatus === "not_run"
      ? parsed.identityVerificationStatus
      : undefined;
  const identityScore =
    Number.isFinite(Number(parsed?.identityScore)) ? Number(parsed.identityScore) : undefined;
  const identityFlags = Array.isArray(parsed?.identityFlags)
    ? parsed.identityFlags.map((item: unknown) => String(item || "").trim()).filter(Boolean)
    : [];
  const featureScores =
    parsed?.featureScores && typeof parsed.featureScores === "object"
      ? {
          eyes: Math.max(0, Math.min(100, Number(parsed.featureScores.eyes) || 0)),
          gills: Math.max(0, Math.min(100, Number(parsed.featureScores.gills) || 0)),
          freckles: Math.max(0, Math.min(100, Number(parsed.featureScores.freckles) || 0)),
          mouth: Math.max(0, Math.min(100, Number(parsed.featureScores.mouth) || 0)),
          headShape: Math.max(0, Math.min(100, Number(parsed.featureScores.headShape) || 0)),
          bodyProportions: Math.max(0, Math.min(100, Number(parsed.featureScores.bodyProportions) || 0)),
          color: Math.max(0, Math.min(100, Number(parsed.featureScores.color) || 0)),
          expression: Math.max(0, Math.min(100, Number(parsed.featureScores.expression) || 0)),
        }
      : undefined;

  if (!imageUrl && !imageBase64) {
    throw new Error("Generation proxy did not return an image URL or base64 image.");
  }

  return {
    mode: "proxy",
    generationId,
    provenance,
    sourceType: imageBase64 ? "base64_image" : "remote_url",
    remoteImageUrl: imageUrl || undefined,
    imageBase64: imageBase64 || undefined,
    previewLabel: "Proxy-generated OpenAI scene image",
    qualityNotes: [
      "Generated through a server-side Yimma/OpenAI execution proxy.",
      `Proxy URL used: ${proxyUrl}`,
      `Provider model: ${providerModel || "unknown"}`,
      `Quality profile: ${qualityProfileId || "unknown"}`,
      `Rendering strategy: ${renderingStrategy || "unknown"}`,
      `Generation mode: ${generationMode || "unknown"}`,
      `Compositor version: ${compositorVersion || "unknown"}`,
      `Response source: ${imageBase64 ? "base64_image" : "remote_url"}`,
      `Generation ID: ${generationId || "unknown"}`,
      `Mascot reference applied: ${
        mascotReferenceApplied === undefined ? "pending" : mascotReferenceApplied ? "yes" : "no"
      }`,
      `Mascot identity preserved: ${
        mascotIdentityPreserved === undefined
          ? "pending"
          : mascotIdentityPreserved
            ? "yes"
            : "no"
      }`,
      `Identity verification status: ${identityVerificationStatus || "not_run"}`,
      `Identity score: ${identityScore ?? "n/a"}`,
      `Character identity score: ${characterIdentityScore ?? "n/a"}`,
      `Scene integration score: ${sceneIntegrationScore ?? "n/a"}`,
      `Scene integration status: ${sceneIntegrationStatus || "unknown"}`,
      `Reference thumbnail visible: ${
        referenceThumbnailVisible === undefined ? "pending" : referenceThumbnailVisible ? "yes" : "no"
      }`,
      `Contact shadow applied: ${
        contactShadowApplied === undefined ? "pending" : contactShadowApplied ? "yes" : "no"
      }`,
      `Floor alignment delta: ${floorAlignmentDelta ?? "n/a"}`,
      `Final character scale: ${finalCharacterScale ?? "n/a"}`,
      ...(identityFlags.length ? [`Identity flags: ${identityFlags.join(", ")}`] : []),
      ...(sceneIntegrationFlags.length
        ? [`Scene integration flags: ${sceneIntegrationFlags.join(", ")}`]
        : []),
      ...(mascotReferenceFailureReason
        ? [`Mascot reference failure reason: ${mascotReferenceFailureReason}`]
        : []),
    ],
    provider: "openai",
    providerModel,
    responseSource: "runtime_generated_image",
    qualityProfileId,
    renderingStrategy,
    generationMode,
    compositorVersion,
    mascotReferenceApplied,
    mascotIdentityPreserved,
    mascotReferenceFailureReason,
    characterIdentityScore,
    sceneIntegrationScore,
    sceneIntegrationStatus,
    sceneIntegrationFlags,
    referenceThumbnailVisible,
    contactShadowApplied,
    floorAlignmentDelta,
    finalCharacterScale,
    identityVerificationStatus,
    identityScore,
    identityFlags,
    featureScores,
  };
}
