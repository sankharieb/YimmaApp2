export interface LessonComposerInput {
  childId: string;
  skillId: string;
  caregiverContext?: Record<string, unknown>;
  sessionConstraints?: Record<string, unknown>;
  runtimeContext?: Record<string, unknown>;
  developmentSnapshot?: Record<string, unknown> | null;
  growthPlan?: Record<string, unknown> | null;
}

export interface ProductionLessonPackage {
  lessonPackageId: string;
  contractType: "ProductionLessonPackage";
  contractVersion: "1.0.0";
  childId: string;
  skillId: string;
  lessonTitle: string;
  lessonGoal: Record<string, unknown>;
  learningOutcome: Record<string, unknown>;
  difficultyLevel: string;
  estimatedDurationSeconds: number;
  sceneCount: number;
  teachingMethod: string;
  learnerProfileSummary: Record<string, unknown>;
  sensoryAdaptations: string[];
  sceneBlueprints: Array<Record<string, unknown>>;
  reinforcementSequence: Array<Record<string, unknown>>;
  assessmentSequence: Array<Record<string, unknown>>;
  productionRequirements: Record<string, unknown>;
  explanation: Record<string, unknown>;
  createdAt: string;
}
