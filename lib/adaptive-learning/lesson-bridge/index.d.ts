export type AdaptiveLessonPurpose = "INTRODUCE_AND_MODEL_TARGET" | "SUPPORTED_PERFORMANCE_OPPORTUNITY" | "LOWER_SUPPORT_TRIAL" | "RESTORED_SUPPORT_PRACTICE" | "PREREQUISITE_REMEDIATION" | "RETRIEVAL_CHECK" | "TYPED_GENERALIZATION_PROBE" | "MAINTENANCE_CHECK" | "OBSERVABLE_PERFORMANCE_ASSESSMENT" | "HUMAN_REVIEW_GATE";
export declare function createAdaptiveLessonIntent(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function getLessonBlueprintCompatibilityMapping(): ReadonlyArray<Readonly<Record<string, unknown>>>;
export declare function buildLessonIntentScenarios(): Readonly<Record<string, unknown>>;
