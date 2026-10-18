import type {
  GenerationQualityConfig,
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
} from "../../types/generation-service";

const SCENE_2_QUALITY_CONFIG: GenerationQualityConfig = {
  profileId: "scene2_premium_full_scene_v1",
  targetResolution: "1536x1024",
  qualityTier: "premium",
  styleTarget:
    "premium_3d_animated_film_frame with integrated environment, natural mascot placement, and no sticker or flashcard composition",
  integratedSceneOnly: true,
  forbidElements: [
    "floating cards",
    "stickers",
    "pasted mascot cutouts",
    "object labels",
    "white overlays",
    "ui panels",
    "split-screen compositions",
    "infographic layouts",
  ],
  futureProviderCandidates: ["replicate", "fal", "runpod", "yimma_gpu_worker"],
};

const IDENTITY_LOCK_VERSION = "v2-face-lock";
const STRONG_IDENTITY_LOCK_RULES = [
  "The attached reference image is the exact approved Yimma mascot.",
  "Do not redesign or reinterpret the character.",
  "Preserve EXACTLY facial proportions, head shape, eye size, eye spacing, eye color, iris shape, eyelids, freckles, cheek blush, mouth shape, gill count, gill curvature, body proportions, tail shape, skin tone, and render style.",
  "The only things that may change are pose, body position, arm position, camera angle, lighting, and environment.",
  "Treat the supplied references as the definitive character model.",
];

// Brush Hair premium lesson scenes are routed through the proxy whenever the
// generation submission selects the OpenAI provider. Every routed scene carries
// the official Yimma mascot metadata so the server can attempt true reference-
// image locking instead of relying on prompt text alone.
function buildOpenAiPayload(request: GenerationRequest): GenerationProviderPayloadEnvelope {
  const qualityConfig =
    request.qualityConfig ||
    (request.sceneNumber === 2 ? SCENE_2_QUALITY_CONFIG : undefined);

  return {
    provider: "openai",
    requestId: request.id,
    sourceJobId: request.sourceJobId,
    missionId: request.missionId,
    sceneAssetId: request.sceneAssetId,
    sceneNumber: request.sceneNumber,
    title: request.title,
    targetFilename: request.targetFilename,
    targetFolder: request.targetFolder,
    payload: {
      modelTarget: "openai_image_generation_premium_scene_v1",
      input: request.visualPrompt,
      output: {
        filename: request.targetFilename,
        folder: request.targetFolder,
        fullPath: request.targetFullPath,
      },
      generationQuality: qualityConfig,
      educationalContext: {
        teachingPurpose: request.autismFriendlyTeachingPurpose,
        requiredVisualAction: request.requiredVisualAction,
        qualityChecklist: request.qualityChecklist,
      },
      mascotConsistency: {
        rules: request.mascotConsistencyRules,
      },
      mascotReference: {
        identityLockVersion: request.identityLockVersion || IDENTITY_LOCK_VERSION,
        approvedMascotReferenceUri: request.approvedMascotReferenceUri || null,
        approvedMascotReferenceAssetPath: request.approvedMascotReferenceAssetPath || null,
        mascotReferenceRequired: Boolean(request.mascotReferenceRequired),
        mascotLockStrength: request.mascotLockStrength || "advisory",
        mascotIdentityDescription: request.mascotIdentityDescription || null,
        providerSupportStatus: request.approvedMascotReferenceUri
          ? "pending_reference_image_support"
          : "not_configured",
      },
      referenceConditioning: {
        inputFidelity: "high",
        identityLockVersion: request.identityLockVersion || IDENTITY_LOCK_VERSION,
        immutableIdentityRules: STRONG_IDENTITY_LOCK_RULES,
      },
      requestMetadata: {
        sceneNumber: request.sceneNumber,
        sceneTitle: request.title,
        canGeneratePremiumImage: request.canGeneratePremiumImage !== false,
        requiresMascotReference: request.requiresMascotReference !== false,
        generationPriority: request.generationPriority || request.sceneNumber,
        fallbackAllowed: request.fallbackAllowed !== false,
        identityLockVersion: request.identityLockVersion || IDENTITY_LOCK_VERSION,
      },
    },
  };
}

export const openaiGenerationAdapter: GenerationProviderAdapter = {
  provider: "openai",
  buildPayload: buildOpenAiPayload,
};
