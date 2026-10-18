export type ValidationError = { path: string; code: string; message: string };
export type ValidationResult = { valid: boolean; errors: ValidationError[] };

export type ResolutionState = "DRAFT" | "RESOLVED";
export type ActionPhase = "ORIENT" | "IDENTIFY" | "START" | "MOVE" | "PRACTICE" | "REINFORCE";
export type CameraFraming = "CLOSE" | "MEDIUM" | "MEDIUM_WIDE" | "WIDE";
export type CameraAngle = "EYE_LEVEL" | "SLIGHT_HIGH" | "SLIGHT_LOW";
export type ClutterLimit = "MINIMAL" | "LOW" | "MODERATE";
export type AgeBand = "EARLY_CHILDHOOD" | "MIDDLE_CHILDHOOD";
export type DominantHand = "LEFT" | "RIGHT" | "UNSPECIFIED";
export type ParticipantType = "YIMMA" | "LEARNER" | "OBJECT" | "BODY_REGION" | "ENVIRONMENT_FEATURE";
export type Effector = "LEFT_HAND" | "RIGHT_HAND" | "BOTH_HANDS" | "FOOT" | "MOUTH" | "BODY";
export type ContactType = "HOLDS" | "TOUCHES" | "BRISTLES_CONTACT" | "RESTS_ON" | "INSERTS_INTO" | "WRAPS_AROUND" | "POURS_INTO";
export type VisibilityRequirement = "CLEAR" | "PARTIAL_ALLOWED" | "INFERRED_ALLOWED";

export interface StudioResolvedReference {
  contractName: "StudioResolvedReference";
  schemaVersion: "1.0.0";
  producer: "yimma_studio";
  assetId: string;
  category: string;
  semanticName: string;
  semanticMeaning: string;
  version: number;
  repositoryRelativePath: string;
  detectedMimeType: string;
  detectedFormat: string;
  width: number;
  height: number;
  hasAlpha: boolean;
  hasTransparentPixels: boolean;
  editoriallyApproved: boolean;
  technicallyUsable: boolean;
  productionEligible: boolean;
  preferred: boolean;
  canonical: boolean;
  sha256: string;
  tags: string[];
  usage: string[];
  referenceRole: string;
}

export interface ActionParticipant {
  participantId: string;
  participantType: ParticipantType;
  semanticRole: string;
}

export interface ActionContactRelationship {
  relationshipId: string;
  actorId: string;
  effector: Effector;
  objectId: string;
  targetId: string;
  contactType: ContactType;
  contactRequired: boolean;
  visibilityRequirement: VisibilityRequirement;
  targetBodyRegion: string;
  startPosition: string | null;
  endPosition: string | null;
  motionVector: { x: number; y: number } | null;
  orientation: string | null;
  occlusionPolicy: string;
}

export interface ActionState {
  actorPose: string | Record<string, unknown> | null;
  effectorState: string | Record<string, unknown> | null;
  objectPosition: string | Record<string, unknown> | null;
  objectOrientation: string | Record<string, unknown> | null;
  targetState: string | Record<string, unknown> | null;
  contactEstablished: boolean;
  motionComplete: boolean;
}

export interface TeachingAction {
  actionId: string;
  actionSemantic: string;
  phase: ActionPhase;
  participants: ActionParticipant[];
  relationships: ActionContactRelationship[];
  startState: ActionState;
  endState: ActionState;
  visibilityRequirements: string[];
  forbiddenStates: string[];
  successRequirement?: string;
}

export interface SceneContinuityState {
  continuityStateId: string;
  lessonProductionId: string;
  sequenceRevision: number;
  yimma: {
    continuityId: string;
    canonicalIdentityId: string;
    referenceIds: string[];
    appearanceFingerprint: string;
    proportionRules: string[];
    materialRules: string[];
    permittedPoseChanges: string[];
  };
  learner: {
    continuityId: string;
    canonicalReferenceIds: string[];
    appearanceFingerprint: string;
    ageBand: AgeBand;
    faceDefinition: string;
    hairDefinition: string;
    clothingDefinition: string;
    bodyProportionDefinition: string;
    dominantHand: DominantHand;
  };
  environment: {
    continuityId: string;
    environmentAssetId: string;
    layoutFingerprint: string;
    spatialOrientation: string;
    fixedFeatures: string[];
    forbiddenDuplicateFeatures: string[];
  };
  objects: Array<{
    continuityId: string;
    assetId: string;
    appearanceFingerprint: string;
    scaleClass: string;
    handedness: string;
    lastKnownState: string;
  }>;
  visualLanguage: {
    lightingIntent: string;
    palette: string[];
    realismStyle: string;
    cameraLanguage: string;
    characterScaleRanges: { yimma: { min: number; max: number }; learner: { min: number; max: number } };
    horizonRange: { min: number; max: number };
    spatialOrientation: string;
  };
  previousScene: null | {
    sceneRenderResultId: string;
    sceneRenderStatus: string;
    approvedForReview: boolean;
    approvedFrameReference: string;
    continuityEvidence: {
      yimmaContinuityId: string;
      learnerContinuityId: string;
      environmentContinuityId: string;
      environmentSpatialOrientation: string;
      objectBindings: Array<{ continuityId: string; assetId: string }>;
    };
  };
  lockedRules: string[];
  permittedChanges: string[];
}

export interface ProductionSceneRenderRequest {
  contractName: "ProductionSceneRenderRequest";
  schemaVersion: "1.0.0";
  producer: "lesson_production";
  resolutionState: ResolutionState;
  sceneRenderRequestId: string;
  missionId: string;
  lessonProductionId: string;
  lessonPackageId: string;
  sceneId: string;
  sceneIndex: number;
  createdAt: string;
  requestRevision: number;
  regeneration?: ProductionSceneRegenerationLineage & { specification: ProductionSceneRegenerationSpecification };
  educationalIntent: {
    scenePurpose: string;
    teachingGoal: string;
    learnerAction: string;
    yimmaAction: string;
    successCondition: string;
    reinforcementIntent: string | null;
    narrationIntent: string | null;
    imitationPrompt: string | null;
    actionPhase: ActionPhase;
  };
  scene: {
    environmentSemanticName: string;
    environmentAssetId: string | null;
    environmentReference: StudioResolvedReference | null;
    cameraFraming: CameraFraming;
    cameraAngle: CameraAngle;
    compositionIntent: string;
    lightingIntent: string;
    paletteIntent: string[];
    sensoryConstraints: string[];
    clutterLimit: ClutterLimit;
    environmentObjectPolicy: { integratedObjects: string[]; separatelyRenderedObjects: string[]; forbiddenDuplicates: string[] };
  };
  yimma: {
    characterId: "yimma";
    canonicalIdentityId: string;
    requiredPoseSemantic: string;
    poseAssetId: string | null;
    poseReference: StudioResolvedReference | null;
    expressionSemantic: string | null;
    expressionAssetId: string | null;
    expressionReference: StudioResolvedReference | null;
    identityLockRequired: true;
    canonicalReferenceIds: string[];
    canonicalReferences: StudioResolvedReference[];
    materialReferenceIds: string[];
    materialReferences: StudioResolvedReference[];
    proportionRules: string[];
    forbiddenIdentityDriftRules: string[];
  };
  learner: {
    learnerRepresentationId: string;
    learnerContinuityId: string;
    ageBand: AgeBand;
    representationStyle: "GENERIC_STYLIZED_CHILD";
    canonicalReferenceIds: string[];
    canonicalReferences: StudioResolvedReference[];
    bodyPoseSemantic: string;
    bodyPoseReferences: StudioResolvedReference[];
    expressionSemantic: string;
    handAction: string;
    dominantHand: DominantHand;
    headDirection: string;
    bodyDirection: string;
    clothingLock: { clothingContinuityId: string; description: string; lockedColors: string[]; lockedGarments: string[] };
    childSafeRepresentationRules: string[];
    forbiddenTraits: string[];
  };
  objects: Array<{
    objectInstanceId: string;
    semanticName: string;
    assetId: string | null;
    reference: StudioResolvedReference | null;
    role: "TEACHING_OBJECT" | "CONTEXT_OBJECT" | "SAFETY_OBJECT";
    required: boolean;
    interactionType: string;
    handContactRequired: boolean;
    headContactRequired: boolean;
    targetBodyRegion: string | null;
    relativePlacementIntent: string;
    scaleIntent: string;
    continuityId: string;
    duplicatePolicy: "FORBID" | "ALLOW";
  }>;
  companion?: null | {
    semanticName: string;
    companionId: string;
    required: boolean;
    assetId: string | null;
    reference: StudioResolvedReference | null;
  };
  teachingAction: TeachingAction;
  continuity: SceneContinuityState;
  quality: Record<string, string | boolean>;
  renderHints: {
    aspectRatio: string;
    width: number;
    height: number;
    safeArea: { top: number; right: number; bottom: number; left: number };
    reservedCaptionArea: { x: number; y: number; width: number; height: number } | null;
    motionDirection: { x: number; y: number } | null;
    visualFocusRegion: { x: number; y: number; width: number; height: number };
    primarySubjectScaleRange: { min: number; max: number };
    learnerScaleRange: { min: number; max: number };
  };
}

export interface ProductionSceneReferencePackage {
  contractName: "ProductionSceneReferencePackage";
  schemaVersion: "1.0.0";
  referencePackageId: string;
  sceneRenderRequestId: string;
  registryVersion: string;
  registryGeneratedAt: string;
  resolvedAt: string;
  environment: StudioResolvedReference;
  yimma: {
    canonicalIdentity: StudioResolvedReference;
    pose: StudioResolvedReference;
    expression: StudioResolvedReference | null;
    canonicalReferences: StudioResolvedReference[];
    materialReferences: StudioResolvedReference[];
  };
  learner: { canonicalReferences: StudioResolvedReference[]; poseReferences: StudioResolvedReference[] };
  objects: StudioResolvedReference[];
  companion: StudioResolvedReference | null;
  resolutionDiagnostics: Array<Record<string, unknown>>;
  allRequiredReferencesResolved: boolean;
  allRequiredReferencesProductionEligible: boolean;
  packageSha256: string;
}

export type ProductionSceneRenderResultStatus = "PENDING" | "RENDERING" | "COMPLETED" | "FAILED" | "REJECTED_BY_RENDERER" | "REJECTED_BY_QUALITY_GATE";

export interface ProductionSceneRenderResult {
  contractName: "ProductionSceneRenderResult";
  schemaVersion: "1.0.0";
  sceneRenderResultId: string;
  requestId: string;
  missionId: string;
  lessonProductionId: string;
  sceneId: string;
  sceneIndex: number;
  status: ProductionSceneRenderResultStatus;
  providerId: string;
  providerProfileId: string;
  rendererMode: string;
  generatedAssetPath: string | null;
  generatedAssetMimeType: string | null;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  sha256: string | null;
  containsYimma: boolean;
  containsLearner: boolean;
  containsRequiredObjects: boolean;
  detectedRequiredObjectIds: string[];
  identityConfidence: number | null;
  actionClarityConfidence: number | null;
  sceneIntegrationConfidence: number | null;
  sensorySafetyConfidence: number | null;
  technicalQualityConfidence: number | null;
  finalFrameApprovedForReview: boolean;
  humanReviewRequired: true;
  publishApproved: false;
  productionQuality?: ProductionSceneQualityEvaluation;
  identityDiagnosticId?: string;
  referencePackageId: string;
  continuityStateId: string;
  previousSceneRenderId: string | null;
  diagnostics: Record<string, unknown>;
  rawProviderMetadataReference: string | null;
  createdAt: string;
  completedAt: string | null;
  executionTrace?: { executionRequestId: string; specificationSha256: string; providerExecutionId: string | null };
  providerCapabilityUsed?: "productionIntegratedSceneV1";
  videoReadyMetadata?: ProductionSceneVideoReadyMetadata;
  outputLineage?: Record<string, string | null>;
  qualityHandoff?: Record<string, unknown>;
}

export interface ProductionSceneExecutionRequest {
  contractName: "ProductionSceneExecutionRequest";
  schemaVersion: "1.0.0";
  executionRequestId: string;
  requestId: string;
  referencePackageId: string;
  missionId: string;
  lessonProductionId: string;
  sceneId: string;
  sceneIndex: number;
  sceneDescription: string;
  educationalIntent: ProductionSceneRenderRequest["educationalIntent"];
  visualDirection: ProductionVisualDirection;
  teachingAction: TeachingAction;
  continuity: Record<string, unknown>;
  references: Array<Record<string, unknown>>;
  requiredEntities: Array<Record<string, unknown>>;
  requiredRelationships: ActionContactRelationship[];
  identityLock: CanonicalCharacterLock;
  learnerContinuity: Record<string, unknown>;
  forbiddenVisualOutcomes: string[];
  outputRequirements: Record<string, unknown>;
  capabilityRequirements: { capabilityId: "productionIntegratedSceneV1"; requiredCapabilities: string[]; qualityTier: "PRODUCTION" };
  regeneration: (ProductionSceneRegenerationLineage & { specification: ProductionSceneRegenerationSpecification }) | null;
  preparedAt: string;
  specificationSha256: string;
}

export interface CanonicalCharacterLock {
  contractName: "CanonicalCharacterLock";
  schemaVersion: "1.0.0";
  characterLockVersion: string;
  protectedTraitSetVersion: string;
  characterId: "yimma";
  canonicalIdentityAssetId: string;
  canonicalIdentityReference: { assetId: string; contentSha256: string; semanticName: string; role: "YIMMA_CANONICAL_IDENTITY" };
  identityAuthority: "PRIMARY";
  identityLockRequired: true;
  poseGuidanceReference: { assetId: string; contentSha256: string; semanticName: string; role: "YIMMA_POSE_GUIDANCE" };
  poseAuthority: "POSE_GUIDANCE_ONLY";
  protectedTraits: string[];
  forbiddenIdentityChanges: string[];
  authorityRules: string[];
  continuityMetadata: {
    canonicalIdentityFingerprint: string;
    characterLockVersion: string;
    protectedTraitSetVersion: string;
    referenceAssetId: string;
    referenceSha256: string;
    identityAuthority: "PRIMARY";
    previousApprovedYimmaFrameReference: string | null;
    continuityConfidenceState: "NOT_EVALUATED" | "REVIEW_REQUIRED" | "CONFIRMED";
    humanIdentityApprovalState: "REVIEW_REQUIRED" | "APPROVED" | "REJECTED";
  };
}

export type ProductionQualityDimensionStatus = "PASS" | "FAIL" | "NOT_EVALUATED" | "REVIEW_REQUIRED";
export interface ProductionQualityDimension { status: ProductionQualityDimensionStatus; confidence: number | null }
export interface ProductionVisualDirection {
  contractName: "ProductionSceneVisualDirection";
  schemaVersion: "1.0.0";
  visualHierarchy: Array<{ priority: number; role: string }>;
  teachingFocus: Record<string, unknown>;
  subjectFraming: Record<string, unknown>;
  cameraIntent: Record<string, unknown>;
  actionVisibility: Record<string, unknown>;
  environmentComplexity: "MINIMAL";
  sensoryLoad: "LOW";
  identityPriority: Record<string, unknown>;
  objectPriority: Record<string, unknown>;
  compositionConstraints: string[];
  negativeVisualConstraints: Array<{ category: string; policy: "DISCOURAGE" }>;
  educationalReadability: Record<string, unknown>;
  continuityRequirements: Record<string, unknown>;
  regenerationAdjustments?: Array<Record<string, unknown>>;
}
export interface ProductionSceneHumanReview {
  humanReviewId: string;
  sceneRenderResultId: string;
  decision: "APPROVE" | "REGENERATE" | "REJECT";
  reasons: string[];
  dimensionAssessments: Record<string, ProductionQualityDimension>;
  publicationEligible: boolean;
}
export interface ProductionSceneQualityEvaluation {
  state: "FAILED_TECHNICAL_INSPECTION" | "REQUIRES_HUMAN_REVIEW" | "FAILED_HUMAN_REVIEW" | "PASSED";
  dimensions: Record<string, ProductionQualityDimension>;
  humanReviewDecision: string | null;
  humanReviewReasons: string[];
  publicationEligible: boolean;
}
export interface ProductionSceneRegenerationSpecification {
  regenerationSpecificationId: string;
  sourceHumanReviewId: string;
  sourceSceneRenderResultId: string;
  reasons: string[];
  adjustments: Array<Record<string, unknown>>;
}
export interface ProductionSceneRegenerationLineage {
  rootSceneRenderRequestId: string;
  parentSceneRenderResultId: string;
  regenerationAttempt: number;
  humanReviewDecision: string;
  humanReviewReasons: string[];
  regenerationSpecificationId: string;
}

export type PreservationEvaluationStatus = "NOT_EVALUATED" | "PASS" | "FAIL" | "REVIEW_REQUIRED";
export interface ProductionCharacterPreservationRequest {
  contractName: "ProductionCharacterPreservationRequest";
  schemaVersion: "1.0.0";
  preservationRequestId: string;
  characterId: string;
  canonicalCharacterLock: CanonicalCharacterLock;
  targetSceneArtifact: { artifactId: string; repositoryRelativePath: string; sha256?: string; width?: number; height?: number; mimeType?: string };
  preservationTarget: {
    entityId: string;
    semanticRole: string;
    operation: "IDENTITY_PRESERVING_RECONSTRUCTION";
  };
  preservationRegion: {
    mode: "EXPLICIT_BINARY_MASK";
    status: "AVAILABLE" | "REQUIRES_AUTHORING" | "MISSING";
    sourceFrameAligned: true;
    protectsOcclusionBoundaries: true;
    editableEntityIds: string[];
    protectedEntityIds: string[];
    maskArtifact: { artifactId: string; repositoryRelativePath: string; width: number; height: number } | null;
    authoringRequirement?: string;
  };
  characterRole: string;
  desiredPose: string;
  desiredExpression: string;
  desiredPlacement: string;
  desiredScale: string;
  desiredOrientation: string;
  interactionRelationships: Array<Record<string, unknown>>;
  occlusionRequirements: string[];
  environmentLightingRelationship: string;
  contactRelationships: Array<Record<string, unknown>>;
  continuityState: SceneContinuityState;
  protectedSceneRegions: Array<Record<string, unknown>>;
  editableCharacterRegion: { x: number; y: number; width: number; height: number };
  preserveTeachingAction: true;
  preserveLearner: true;
  preserveRequiredObjects: true;
  preserveEnvironment: true;
  preserveCamera: true;
  preserveComposition: true;
  outputRequirements: { width: number; height: number; mimeType: string };
}
export interface ProductionCharacterPreservationResult {
  contractName: "ProductionCharacterPreservationResult";
  schemaVersion: "1.0.0";
  preservationResultId: string;
  preservationRequestId: string;
  sourceSceneArtifactId: string;
  canonicalCharacterLockId: string;
  status: "PENDING" | "COMPLETED" | "BLOCKED" | "FAILED";
  outputArtifact?: { artifactId: string; repositoryRelativePath: string };
  characterIdentityStatus: PreservationEvaluationStatus;
  scenePreservationStatus: PreservationEvaluationStatus;
  teachingActionPreservationStatus: PreservationEvaluationStatus;
  continuityMetadata: Record<string, unknown>;
  technicalInspection: Record<string, unknown>;
  requiresHumanReview: boolean;
  publicationEligible: boolean;
}
export interface ApprovedProductionFrame {
  contractName: "ApprovedProductionFrame";
  schemaVersion: "1.0.0";
  frameArtifactId: string | null;
  approvalState: "APPROVED" | "BLOCKED";
  checks: Record<string, boolean>;
  animationSourceEligible: boolean;
  blockers: string[];
  publicationEligible: false;
}
export interface ProductionSceneAnimationRequest {
  contractName: "ProductionSceneAnimationRequest";
  schemaVersion: "1.0.0";
  animationRequestId: string;
  approvedFrameArtifact: ApprovedProductionFrame;
  sceneId: string;
  durationMs: number;
  firstFrameConditioning: true;
  optionalLastFrameTarget: Record<string, unknown> | null;
}

export declare function validateProductionCharacterPreservationRequest(request: unknown): ValidationResult;
export declare function validateProductionCharacterPreservationResult(result: unknown): ValidationResult;
export declare function propagatePreservationContinuity(
  request: ProductionCharacterPreservationRequest,
  result: ProductionCharacterPreservationResult
): SceneContinuityState & { preservationEvidence: Record<string, unknown> };
export declare function evaluateApprovedProductionFrame(candidate: unknown): ApprovedProductionFrame;
export declare function validateProductionSceneAnimationRequest(request: unknown): ValidationResult;
export declare const REQUIRED_PRESERVATION_CAPABILITIES: readonly string[];
export declare function createProductionCharacterPreservationAdapter(options?: {
  adapter?: Record<string, unknown>;
  projectRoot?: string;
}): {
  adapter: Record<string, unknown> | null;
  requiredCapabilities: string[];
  prepare(request: ProductionCharacterPreservationRequest, context?: Record<string, unknown>): Record<string, unknown>;
  execute(request: ProductionCharacterPreservationRequest, context?: Record<string, unknown>): Promise<Record<string, unknown>>;
};

export interface ProductionSceneVideoReadyMetadata {
  sceneId: string;
  sceneIndex: number;
  continuityFingerprint: string;
  characters: { yimmaContinuityId: string; learnerContinuityId: string };
  environmentContinuityId: string;
  objectContinuityIds: string[];
  cameraState: Record<string, unknown>;
  subjectPositions: Record<string, string>;
  actionStartState: ActionState;
  actionEndState: ActionState;
  motionIntent: "STATIC_ORIENTATION" | "POINT" | "LIFT_OBJECT" | "CONTACT_OBJECT" | "DOWNWARD_STROKE" | "PRACTICE_ACTION" | "CELEBRATE";
  motionVector: { x: number; y: number } | null;
  motionPath: Array<Record<string, unknown>>;
  startState: ActionState;
  endState: ActionState;
  holdDurationMs: number;
  previousFrameReference: string | null;
  nextSceneTransitionIntent: string;
  recommendedClipDurationMs: number;
  narrationWindowMs: { start: number; end: number };
  animationHints: Record<string, unknown>;
}

export declare function validateStudioResolvedReference(reference: unknown): ValidationResult;
export declare function validateProductionSceneReferencePackage(referencePackage: unknown): ValidationResult;
export declare function validateProductionSceneRenderRequest(request: unknown): ValidationResult;
export declare function validateProductionSceneRenderResult(result: unknown): ValidationResult;
export declare function validateTeachingAction(action: unknown): ValidationResult;
export declare function validateSceneContinuityState(state: unknown): ValidationResult;
export declare function deriveNextSceneContinuityFromResolvedScene(
  nextSceneRequest: ProductionSceneRenderRequest,
  previousResolution: ProductionSceneReferenceResolutionResult
): ProductionSceneRenderRequest;
export declare function buildBrushHairScene3TeachingAction(): TeachingAction;
export declare function buildBrushHairScene4TeachingAction(): TeachingAction;
export interface ProductionSceneReferenceResolutionResult {
  ok: boolean;
  requestId: string | null;
  referencePackage: ProductionSceneReferencePackage | null;
  resolvedRequest: ProductionSceneRenderRequest | null;
  diagnostics: Array<Record<string, unknown>>;
}
export declare function resolveProductionSceneReferences(
  request: ProductionSceneRenderRequest,
  options?: Record<string, unknown>
): ProductionSceneReferenceResolutionResult;
export declare function explainProductionSceneReferenceResolution(
  result: ProductionSceneReferenceResolutionResult
): Record<string, unknown>;
export declare const PRODUCTION_INTEGRATED_SCENE_CAPABILITY: "productionIntegratedSceneV1";
export declare function buildProductionSceneExecutionRequest(request: ProductionSceneRenderRequest, referencePackage: ProductionSceneReferencePackage, options?: Record<string, unknown>): ProductionSceneExecutionRequest;
export declare function buildProductionSceneVideoMetadata(request: ProductionSceneRenderRequest, referencePackage: ProductionSceneReferencePackage): ProductionSceneVideoReadyMetadata;
export declare function createProductionSceneRenderer(options?: Record<string, unknown>): Record<string, Function>;
export declare function prepareBrushHairShadowExecution(request: ProductionSceneRenderRequest, options?: Record<string, unknown> & { previousSceneResolution?: ProductionSceneReferenceResolutionResult }): Record<string, unknown>;
export declare function buildBrushHairScene3ProductionRequest(options?: Record<string, unknown>): ProductionSceneRenderRequest;
