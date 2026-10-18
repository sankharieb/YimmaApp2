export type SceneGenerationJobStatus =
  | "queued"
  | "submitted"
  | "processing"
  | "generated"
  | "approved"
  | "failed";

export type SceneGenerationJobProvider = "manual" | "leonardo" | "internal";

export type SceneGenerationJobResultAsset = {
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
  assetId: string;
  assetUri: string;
  targetFilename: string;
  targetFolder: string;
  targetFullPath: string;
  status: "placeholder" | "attached";
  previewLabel: string;
  qualityNotes: string[];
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
  generatedAt: string;
};

export type SceneGenerationJob = {
  id: string;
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
  status: SceneGenerationJobStatus;
  provider: SceneGenerationJobProvider;
  qualityChecklist: string[];
  mascotConsistencyRules: string[];
  autismFriendlyTeachingPurpose: string;
  requiredVisualAction: string;
  serviceJobId?: string;
  assetAttached?: boolean;
  resultAsset?: SceneGenerationJobResultAsset;
  submittedAt?: string;
  startedAt?: string;
  completedAt?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
};
