export type MasteryRecommendationStatus = "NOT_EVALUABLE" | "NOT_READY" | "EMERGING" | "CONSISTENT_WITH_SUPPORT" | "INDEPENDENT_CANDIDATE" | "MASTERY_CANDIDATE" | "MASTERY_CANDIDATE_BLOCKED_BY_PREREQUISITE_INTEGRITY" | "MAINTENANCE_CANDIDATE" | "REGRESSION_REVIEW_REQUIRED";
export type GeneralizationRecommendationStatus = "NOT_TESTED" | "CONTEXT_BOUND" | "EMERGING_TRANSFER" | "GENERALIZATION_CANDIDATE" | "MAINTENANCE_NEEDED";
export type GeneralizationDimensionResult = "NOT_TESTED" | "ATTEMPTED_UNSUCCESSFUL" | "ATTEMPTED_PARTIAL" | "SUCCESSFUL" | "REPEATED_SUCCESS";
export declare function reasonAboutMastery(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function reasonAboutGeneralization(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function buildMasteryScenarios(): Readonly<Record<string, unknown>>;
