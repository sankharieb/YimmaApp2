export type AdaptiveLearningNextStep = "CONTINUE_CURRENT_TEACHING" | "TRY_REDUCED_SUPPORT" | "RESTORE_SUPPORT" | "PRACTICE_TARGET_SKILL" | "PRACTICE_PREREQUISITE" | "RETRIEVAL_PRACTICE" | "GENERALIZATION_PRACTICE" | "MAINTENANCE_PRACTICE" | "ASSESS_FOR_MORE_EVIDENCE" | "HUMAN_REVIEW_REQUIRED";
export declare function orchestrateAdaptiveLearning(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function buildOrchestratorScenarios(): Readonly<Record<string, unknown>>;
