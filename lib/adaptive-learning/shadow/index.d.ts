export type ShadowComparisonState = "MATCH" | "COMPATIBLE_DIFFERENCE" | "MATERIAL_DIFFERENCE" | "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT" | "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE" | "NOT_COMPARABLE" | "NO_PRODUCTION_ARTIFACT";
export declare function runShadowAdaptiveLessonPipeline(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function normalizeProductionLessonForShadowComparison(artifact?: Record<string, unknown> | null): Readonly<Record<string, unknown>> | null;
export declare function compareShadowToProduction(candidate: Record<string, unknown>, artifact?: Record<string, unknown> | null): Readonly<Record<string, unknown>>;
export declare function buildShadowAdaptiveLessonScenarios(): Readonly<Record<string, unknown>>;
