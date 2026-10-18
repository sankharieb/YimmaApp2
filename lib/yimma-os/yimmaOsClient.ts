import { getYimmaOsApiDiagnostics, resolveYimmaOsApiUrl } from "../config/yimmaOsConfig";

export type YimmaOsError = {
  code: string;
  message: string;
  details?: unknown;
};

export type YimmaOsEnvelope<T> = {
  ok: boolean;
  data: T | null;
  error: YimmaOsError | null;
};

export type YimmaOsMissionCreateInput = {
  childId: string;
  requestedSkill: string;
  requestedBy: string;
  learnerVisualIdentity?: LearnerVisualIdentityContract;
  priority?: number;
  metadata?: Record<string, unknown>;
};

export type YimmaOsMissionRunSummary = {
  missionId: string;
  status: string;
  pipelineRunId: string | null;
  artifactCount: number;
  executionMode: string;
  executionModeSource?: string;
};

export type YimmaOsMissionSummary = {
  missionId: string;
  childId: string;
  requestedSkill: string;
  requestedBy: string;
  status: string;
  pipelineRunId: string | null;
  artifacts?: Array<Record<string, unknown>>;
  timeline?: Array<Record<string, unknown>>;
  qualityStatus?: string;
  telemetry?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

export type YimmaOsMissionTimeline = {
  missionId: string;
  timeline: Array<Record<string, unknown>>;
};

export type YimmaOsMissionList = {
  missions: YimmaOsMissionSummary[];
};

export type YimmaOsGeneratedImage =
  | {
      available: true;
      format: string;
      encoding: "base64";
      data: string;
      sourceArtifact: string;
      kind?: string | null;
      containsMascotReference?: boolean;
      providerExecutionMode?: string | null;
    }
  | {
      available: false;
      reason: string;
    };

export type YimmaOsSceneOutput = {
  sceneId: string | null;
  sceneOrder: number;
  sceneIndex: number;
  mediaType: string | null;
  uri: string | null;
  format: string | null;
  encoding: "base64" | null;
  data: string | null;
  kind: string | null;
  containsMascotReference: boolean;
  providerExecutionResultId: string;
  status: string | null;
  provenance: Record<string, unknown> | null;
  narration: {
    narratorIdentity: string | null;
    text: string;
    language: string;
    source: string | null;
    delivery: {
      rate: number;
      pitch: number;
    };
  } | null;
};

export type YimmaOsProviderExecutionDiagnostics = {
  providerExecutionResultId: string;
  executionMode: string | null;
  kind: string | null;
  containsMascotReference: boolean;
} | null;

export type YimmaOsQualityAssessment = {
  qualityStatus: string;
  providerQualityTier: string;
  identityConfidence: number;
  educationalConfidence: number;
  sceneCompleteness: number;
  providerConfidence: number;
  requiresHumanReview: boolean;
  recommendedAction: string;
  flags: string[];
} | null;

export type YimmaOsHumanReview = {
  reviewed: boolean;
  reviewId?: string;
  decision?: string;
  reasons?: string[];
  officialAssetEligible: boolean;
  publicationStatus: string;
} | null;

export type YimmaOsMissionReviewInput = {
  providerExecutionResultId: string;
  reviewerId: string;
  reviewerRole: string;
  decision: string;
  reasons: string[];
  notes?: string;
};

export type YimmaOsMissionReviewSummary = {
  reviewId: string;
  decision: string;
  officialAssetEligible: boolean;
  publicationStatus: string;
};

export type YimmaOsReviewRecord = {
  reviewId: string;
  missionId: string;
  providerExecutionResultId: string;
  reviewerId: string;
  reviewerRole: string;
  decision: string;
  reasons: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  qualityAssessmentSnapshot: Record<string, unknown> | null;
  assetSnapshot: Record<string, unknown> | null;
  decisionHistory: Array<Record<string, unknown>>;
  officialAssetEligible: boolean;
  publicationStatus: string;
} | null;

export type YimmaOsMissionInspector = {
  missionId: string;
  status: string;
  requestedSkill: string;
  executionMode: string;
  executionModeSource?: string;
  artifactCount: number;
  timeline: Array<Record<string, unknown>>;
  learningEpisodeTimeline: {
    contractName: "LearningEpisodeTimeline";
    contractVersion: string;
    timelineId: string;
    episode: { skillId: string; actorModel?: string; sceneCount: number; estimatedDurationMs: number };
    scenes: Array<{ sceneId: string; beatId?: string | null; order: number; startMs: number; durationMs: number; narration: Record<string, unknown> }>;
  } | null;
  artifacts: Array<Record<string, unknown>>;
  explainability: Record<string, unknown>;
  telemetry: Record<string, unknown>;
  pipelineSummary: Record<string, unknown>;
  generatedImage: YimmaOsGeneratedImage;
  sceneOutputs: YimmaOsSceneOutput[];
  qualityAssessment: YimmaOsQualityAssessment;
  humanReview: YimmaOsHumanReview;
  lineage?: {
    rootMissionId: string;
    parentMissionId: string | null;
    regenerationAttempt: number;
    children: Array<{
      missionId: string;
      regenerationAttempt: number;
      status: string;
    }>;
  };
  regeneration?: {
    actionable: boolean;
    decision: string | null;
    reviewId: string | null;
    providerUpgradeRequired: boolean;
    availableProviderProfiles: Array<{
      profileId: string;
      adapterId: string | null;
      executionMode: string;
      highestSupportedQualityTier: string | null;
      supportedMediaTypes: string[];
      capabilityCount: number;
    }>;
    noHigherQualityProviderConfigured: boolean;
  };
  lessonVisualSequence?: {
    lessonProductionId: string;
    lessonPackageId: string;
    missionId: string | null;
    childId: string;
    skillId: string;
    sceneCount: number;
    status: string;
    continuityContext: Record<string, unknown>;
    sequenceManifest: Record<string, unknown>;
    qualitySummary: Record<string, unknown>;
    humanReviewSummary: Record<string, unknown>;
    createdAt: string;
    completedAt: string | null;
    error?: {
      code: string;
      missingOrInvalidPoses: Array<Record<string, unknown>>;
      message: string;
    };
    sceneDiagnostics?: Array<{
      sceneIndex: number;
      semanticPose?: string | null;
      resolvedAssetId?: string | null;
      relativePath?: string | null;
      detectedFormat?: string | null;
      hasTransparentPixels?: boolean;
      productionEligible?: boolean;
    }>;
    sceneAssets: Array<{
      sceneAssetId: string;
      sceneId: string;
      sceneIndex: number;
      title: string;
      purpose: string;
      educationalObjective: string;
      poseId?: string;
      poseDiagnostics?: {
        semanticPose?: string | null;
        resolvedAssetId?: string | null;
        relativePath?: string | null;
        detectedFormat?: string | null;
        hasTransparentPixels?: boolean;
        productionEligible?: boolean;
      };
      status: string;
      previewImage?: {
        available: boolean;
        format: string;
        encoding: "base64";
        data: string;
      };
    }>;
  } | null;
  providerExecutionDiagnostics?: YimmaOsProviderExecutionDiagnostics;
};

export type YimmaOsMissionRegenerationInput = {
  reviewId?: string | null;
  providerProfileId?: string | null;
  requestedBy?: string | null;
  priority?: number | null;
};

export type YimmaOsMissionRegenerationResult = {
  originalMissionId: string;
  newMissionId: string;
  rootMissionId: string;
  regenerationAttempt: number;
  status: string;
  requestedProviderProfileId: string | null;
  selectedProviderProfileId: string | null;
};

export type YimmaOsHealth = {
  status: string;
  apiVersion: string;
  missionRuntimeAvailable: boolean;
};

export type YimmaOsExplainability = Record<string, unknown>;

export class YimmaOsClientError extends Error {
  code: string;
  details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "YimmaOsClientError";
    this.code = code;
    this.details = details;
  }
}

function normalizeBaseUrl(value: string) {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  return raw.replace(/\/+$/, "");
}

async function parseEnvelope<T>(response: Response): Promise<YimmaOsEnvelope<T>> {
  try {
    const payload = (await response.json()) as YimmaOsEnvelope<T>;
    return payload;
  } catch (error) {
    throw new YimmaOsClientError(
      "INVALID_RESPONSE",
      "Unexpected response from YIMMA OS API.",
      error
    );
  }
}

async function request<T>(
  pathname: string,
  options?: RequestInit
): Promise<T> {
  const diagnostics = getYimmaOsApiDiagnostics();
  const baseUrl = normalizeBaseUrl(resolveYimmaOsApiUrl());

  if (!baseUrl) {
    throw new YimmaOsClientError(
      "API_UNCONFIGURED",
      "YIMMA OS API URL is not configured."
    );
  }

  const url = `${baseUrl}${pathname}`;
  console.log("[YIMMA OS] Configured API URL:", diagnostics.configuredApiUrl || null);
  console.log("[YIMMA OS] Resolved API URL:", diagnostics.resolvedApiUrl);
  console.log("[YIMMA OS] Request URL:", url);

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        "content-type": "application/json",
        ...(options?.headers || {}),
      },
      ...options,
    });
  } catch (error) {
    const detailText =
      error instanceof Error ? error.message.toLowerCase() : "";
    const offlineMessage =
      detailText.includes("network request failed") ||
      detailText.includes("failed to fetch") ||
      detailText.includes("networkerror") ||
      detailText.includes("timed out")
        ? `Cannot reach YIMMA OS API. Check the configured API URL: ${baseUrl}`
        : "YIMMA OS API is not running. Start it with npm run start:yimma-os-api.";
    throw new YimmaOsClientError(
      "API_OFFLINE",
      offlineMessage,
      error
    );
  }

  const envelope = await parseEnvelope<T>(response);

  if (!response.ok || !envelope.ok || !envelope.data) {
    if (response.status >= 500) {
      throw new YimmaOsClientError(
        "API_UNAVAILABLE",
        "YIMMA OS API is not running. Start it with npm run start:yimma-os-api.",
        envelope.error?.details
      );
    }
    const error = envelope.error || {
      code: "API_ERROR",
      message: `Request failed with HTTP ${response.status}.`,
    };
    throw new YimmaOsClientError(error.code, error.message, error.details);
  }

  return envelope.data;
}

export async function healthCheck() {
  return request<YimmaOsHealth>("/health");
}

export async function createMission(input: YimmaOsMissionCreateInput) {
  return request<{ missionId: string; status: string }>("/missions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function runMission(missionId: string) {
  return request<YimmaOsMissionRunSummary>(`/missions/${missionId}/run`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getMission(missionId: string) {
  return request<YimmaOsMissionSummary>(`/missions/${missionId}`);
}

export async function getMissionTimeline(missionId: string) {
  return request<YimmaOsMissionTimeline>(`/missions/${missionId}/timeline`);
}

export async function getMissionExplainability(missionId: string) {
  return request<YimmaOsExplainability>(`/missions/${missionId}/explain`);
}

export async function listMissions() {
  return request<YimmaOsMissionList>("/missions");
}

function hexImageDataToBase64(value: string) {
  if (value.length === 0 || value.length % 2 !== 0 || !/^[a-f0-9]+$/i.test(value)) {
    throw new YimmaOsClientError("INVALID_RESPONSE", "Provider image data was not valid hexadecimal PNG data.");
  }
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let encoded = "";
  for (let index = 0; index < value.length; index += 6) {
    const byte1 = Number.parseInt(value.slice(index, index + 2), 16);
    const hasByte2 = index + 2 < value.length;
    const hasByte3 = index + 4 < value.length;
    const byte2 = hasByte2 ? Number.parseInt(value.slice(index + 2, index + 4), 16) : 0;
    const byte3 = hasByte3 ? Number.parseInt(value.slice(index + 4, index + 6), 16) : 0;
    encoded += alphabet[byte1 >> 2];
    encoded += alphabet[((byte1 & 3) << 4) | (byte2 >> 4)];
    encoded += hasByte2 ? alphabet[((byte2 & 15) << 2) | (byte3 >> 6)] : "=";
    encoded += hasByte3 ? alphabet[byte3 & 63] : "=";
  }
  return encoded;
}

function normalizeInspectorImageEncoding(inspector: YimmaOsMissionInspector) {
  const normalizeEntry = <T extends { encoding?: unknown; data?: unknown }>(entry: T): T => {
    if (entry.encoding !== "hex" || typeof entry.data !== "string") return entry;
    return {
      ...entry,
      encoding: "base64",
      data: hexImageDataToBase64(entry.data),
    };
  };
  return {
    ...inspector,
    generatedImage:
      inspector.generatedImage.available
        ? normalizeEntry(inspector.generatedImage as typeof inspector.generatedImage & { encoding?: unknown })
        : inspector.generatedImage,
    sceneOutputs: inspector.sceneOutputs.map((entry) => normalizeEntry(entry)),
  } as YimmaOsMissionInspector;
}

export async function inspectMission(missionId: string) {
  const inspector = await request<YimmaOsMissionInspector>(`/missions/${missionId}/inspect`);
  return normalizeInspectorImageEncoding(inspector);
}

export async function createMissionReview(
  missionId: string,
  input: YimmaOsMissionReviewInput
) {
  return request<YimmaOsMissionReviewSummary>(`/missions/${missionId}/reviews`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getLatestMissionReview(missionId: string) {
  return request<YimmaOsReviewRecord>(`/missions/${missionId}/reviews/latest`);
}

export async function getReview(reviewId: string) {
  return request<YimmaOsReviewRecord>(`/reviews/${reviewId}`);
}

export async function listReviews() {
  return request<{ reviews: YimmaOsReviewRecord[] }>("/reviews");
}

export async function regenerateMission(
  missionId: string,
  input: YimmaOsMissionRegenerationInput
) {
  return request<YimmaOsMissionRegenerationResult>(`/missions/${missionId}/regenerate`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
import type { LearnerVisualIdentityContract } from "../learner-identity/types";
