export type LessonProductionStatus =
  | "PLANNED"
  | "GENERATING"
  | "PARTIALLY_GENERATED"
  | "GENERATED"
  | "AWAITING_REVIEW"
  | "APPROVED"
  | "FAILED";

export type LessonVisualSequence = {
  lessonProductionId: string;
  lessonPackageId: string;
  missionId: string | null;
  childId: string;
  skillId: string;
  sceneCount: number;
  status: LessonProductionStatus;
  continuityContext: Record<string, unknown>;
  sceneAssets: Array<Record<string, unknown>>;
  sequenceManifest: Record<string, unknown>;
  qualitySummary: Record<string, unknown>;
  humanReviewSummary: Record<string, unknown>;
  createdAt: string;
  completedAt: string | null;
};
