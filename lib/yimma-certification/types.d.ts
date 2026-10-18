export type CertificationStatus = "PASS" | "FAIL" | "WARN";

export type CertificationCheck = {
  checkId: string;
  name: string;
  status: CertificationStatus;
  durationMs: number;
  details: Record<string, unknown>;
  error: string | null;
};

export type CertificationReport = {
  certificationRunId: string;
  startedAt: string;
  completedAt: string;
  status: CertificationStatus;
  scenario: Record<string, unknown>;
  checks: CertificationCheck[];
  missionId: string | null;
  pipelineRunId: string | null;
  artifactCount: number;
  timelineEventCount: number;
  executionMode: string | null;
  qualityAssessment: Record<string, unknown> | null;
  humanReviewStatus: Record<string, unknown> | null;
  publicationStatus: string;
  officialAssetEligible: boolean;
  latestReviewDecision: string | null;
  contractSummary: Record<string, unknown>;
  telemetrySummary: Record<string, unknown>;
  warnings: string[];
  errors: string[];
  recommendations: string[];
};
