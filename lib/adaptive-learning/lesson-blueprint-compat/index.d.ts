export type LessonBlueprintCompatibilityMode = "NATIVE" | "EXTENSION_REQUIRED" | "UPSTREAM_ONLY" | "UNSUPPORTED";
export declare function createAdaptiveLessonBlueprintCandidate(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function createCompatibilityReport(unsupportedRequiredFields?: string[]): Readonly<Record<string, unknown>>;
export declare function buildLessonBlueprintCompatibilityScenarios(): Readonly<Record<string, unknown>>;
