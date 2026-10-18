export type AdaptiveLearningPlanPurpose = "INITIAL_INSTRUCTION" | "GUIDED_PRACTICE" | "SUPPORT_FADE_TRIAL" | "SUPPORT_RESTORE" | "PREREQUISITE_REMEDIATION" | "RETRIEVAL_PRACTICE" | "GENERALIZATION_PRACTICE" | "MAINTENANCE_PRACTICE" | "ASSESSMENT_FOR_MORE_EVIDENCE" | "HUMAN_REVIEW";
export declare function synthesizeAdaptiveLearningPlan(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function buildPlanningScenarios(): Readonly<Record<string, unknown>>;
