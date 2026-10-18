export type InteractionPurpose = "TEACH_CONCEPT" | "CHECK_UNDERSTANDING" | "MODEL_SKILL" | "GUIDED_PRACTICE" | "INDEPENDENT_TRIAL" | "DISCRIMINATION_CHECK" | "SEQUENCE_PRACTICE" | "RETRIEVAL_CHECK" | "GENERALIZATION_PROBE" | "MAINTENANCE_CHECK" | "ERROR_CORRECTION" | "HUMAN_REVIEW";
export type InteractionPattern = "OBSERVE_MODEL" | "SELECT_FROM_CHOICES" | "MATCH" | "SORT" | "POINT_OR_IDENTIFY" | "IMITATE" | "PERFORM_ACTION" | "COMPLETE_SEQUENCE" | "ORDER_SEQUENCE" | "ANSWER_PROMPT" | "ROLE_PLAY" | "CONVERSATION_TURN" | "SCENARIO_RESPONSE" | "WORKED_EXAMPLE" | "SOLVE_PROBLEM" | "ERROR_IDENTIFICATION" | "RETRIEVAL_RESPONSE" | "REAL_WORLD_TRIAL";
export declare function validateLearningInteractionIntent(value: unknown): { valid: boolean; errors: Array<Record<string, unknown>>; value: unknown };
export declare function recommendLearningInteractionDesign(input: Record<string, unknown>): Readonly<Record<string, unknown>>;
export declare function buildBrushHairInteractionBlueprint(): Readonly<Record<string, unknown>>;
export declare function mapCurrentBrushHairEpisodeToInteractionSemantics(): Readonly<Record<string, unknown>>;
export declare function buildCrossDomainInteractionFixtures(): Readonly<Record<string, unknown>>;
export declare function createInteractionDesignReview(): Readonly<Record<string, unknown>>;
