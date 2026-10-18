import type {
  SceneGenerationJobResultAsset,
  SceneGenerationJobStatus,
} from "./scene-generation-job";

export type GenerationServiceStatus = SceneGenerationJobStatus;
export type GenerationServiceProvider =
  | "manual"
  | "openai"
  | "replicate"
  | "fal"
  | "runpod"
  | "yimma_gpu_worker";

export type GenerationQualityConfig = {
  profileId: string;
  targetResolution: string;
  qualityTier: "high" | "premium";
  styleTarget: string;
  integratedSceneOnly: boolean;
  forbidElements: string[];
  futureProviderCandidates: Exclude<
    GenerationServiceProvider,
    "manual" | "openai"
  >[];
};

export type GenerationJobSubmission = {
  jobId: string;
  missionId: string;
  sceneAssetId: string;
  sceneNumber: number;
  title: string;
  visualPrompt: string;
  identityLockVersion?: string;
  approvedMascotReferenceUri?: string;
  approvedMascotReferenceAssetPath?: string;
  mascotReferenceRequired?: boolean;
  mascotLockStrength?: "advisory" | "strong" | "reference_locked";
  mascotIdentityDescription?: string;
  canGeneratePremiumImage?: boolean;
  requiresMascotReference?: boolean;
  generationPriority?: number;
  fallbackAllowed?: boolean;
  targetFolder: string;
  targetFilename: string;
  targetFullPath: string;
  provider: GenerationServiceProvider;
  qualityChecklist: string[];
  mascotConsistencyRules: string[];
  autismFriendlyTeachingPurpose: string;
  requiredVisualAction: string;
  qualityConfig?: GenerationQualityConfig;
};

export type GenerationAssetResult = SceneGenerationJobResultAsset;
export type GenerationExecutionResult = {
  generationId?: string;
  provenance?: {
    generationId: string;
    stage_1_requestReceived: string | null;
    stage_2_environmentGenerated: string | null;
    stage_3_compositorCalled: string | null;
    stage_4_compositorFinished: string | null;
    stage_5_imageStamped: string | null;
    stage_6_savedToFile: string | null;
    stage_7_responseReturned: string | null;
    savedFilePath: string | null;
    returnedImageBase64Length: number | null;
    returnedImageUri: string | null;
  };
  mode: "proxy" | "mock";
  sourceType: "remote_url" | "bundled_asset" | "base64_image";
  remoteImageUrl?: string;
  imageBase64?: string;
  bundledAssetModule?: number;
  previewLabel: string;
  qualityNotes: string[];
  provider?: Exclude<GenerationServiceProvider, "manual">;
  providerModel?: string;
  responseSource?: "runtime_generated_image" | "bundled_asset" | "fallback_composition";
  qualityProfileId?: string;
  renderingStrategy?: string;
  generationMode?: string;
  compositorVersion?: string;
  mascotReferenceApplied?: boolean;
  mascotIdentityPreserved?: boolean;
  mascotReferenceFailureReason?: string;
  characterIdentityScore?: number;
  sceneIntegrationScore?: number;
  sceneIntegrationStatus?: "improved" | "needs_improvement";
  sceneIntegrationFlags?: string[];
  referenceThumbnailVisible?: boolean;
  contactShadowApplied?: boolean;
  floorAlignmentDelta?: number;
  finalCharacterScale?: number;
  identityVerificationStatus?: "passed" | "manual_review" | "failed" | "not_run";
  identityScore?: number;
  identityFlags?: string[];
  featureScores?: {
    eyes: number;
    gills: number;
    freckles: number;
    mouth: number;
    headShape: number;
    bodyProportions: number;
    color: number;
    expression: number;
  };
};
export type GenerationRequest = {
  id: string;
  sourceJobId: string;
  missionId: string;
  sceneAssetId: string;
  sceneNumber: number;
  title: string;
  prompt: string;
  visualPrompt: string;
  identityLockVersion?: string;
  approvedMascotReferenceUri?: string;
  approvedMascotReferenceAssetPath?: string;
  mascotReferenceRequired?: boolean;
  mascotLockStrength?: "advisory" | "strong" | "reference_locked";
  mascotIdentityDescription?: string;
  canGeneratePremiumImage?: boolean;
  requiresMascotReference?: boolean;
  generationPriority?: number;
  fallbackAllowed?: boolean;
  provider: GenerationServiceProvider;
  targetFolder: string;
  targetFilename: string;
  targetFullPath: string;
  qualityChecklist: string[];
  mascotConsistencyRules: string[];
  autismFriendlyTeachingPurpose: string;
  requiredVisualAction: string;
  qualityConfig?: GenerationQualityConfig;
  submittedAt: string;
  updatedAt: string;
};

export type GenerationJobRecord = {
  id: string;
  requestId: string;
  sourceJobId: string;
  missionId: string;
  sceneAssetId: string;
  sceneNumber: number;
  title: string;
  status: GenerationServiceStatus;
  provider: GenerationServiceProvider;
  submittedAt: string;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
  errorMessage?: string;
};

export type GenerationServiceClient = {
  submitGenerationJob(submission: GenerationJobSubmission): Promise<GenerationRequest>;
  getGenerationJobStatus(sourceJobId: string): Promise<GenerationJobRecord | null>;
  getGenerationAssetResult(sourceJobId: string): Promise<GenerationAssetResult | null>;
};

export type GenerationProviderPayloadEnvelope = {
  provider: Exclude<GenerationServiceProvider, "manual">;
  requestId: string;
  sourceJobId: string;
  missionId: string;
  sceneAssetId: string;
  sceneNumber: number;
  title: string;
  targetFilename: string;
  targetFolder: string;
  payload: Record<string, unknown>;
};

export type GenerationProviderAdapter = {
  provider: Exclude<GenerationServiceProvider, "manual">;
  buildPayload: (request: GenerationRequest) => GenerationProviderPayloadEnvelope;
};
