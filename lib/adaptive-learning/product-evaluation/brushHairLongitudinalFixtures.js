"use strict";

const { createLearningGoal, createLearningEvidence, createScaffoldingState, deepFreeze } = require("../contracts");

const LEARNER_ID = "brush_hair_gold_standard_learner";
const TARGET_SKILL_ID = "brush_hair";
const GOAL = createLearningGoal({ learnerId: LEARNER_ID, goalStatement: "Build observable understanding and performance of brushing hair.", domain: "daily_living", targetSkillIds: [TARGET_SKILL_ID], targetConceptIds: ["hairbrush", "brush_purpose", "hair_location", "downward_brushing_action"], desiredFunctionalOutcome: "Brush hair with the least effective instructional support.", priority: "NORMAL", status: "ACTIVE", provenance: { source: "phase_2_19m_product_evaluation_fixture" }, requester: "product_evaluation", prerequisiteGoalIds: [], prerequisiteSkillIds: [], subgoalIds: ["recognize_hairbrush", "connect_brush_purpose", "locate_hair", "perform_brushing_action", "complete_brushing_sequence"], successDefinition: "Explicit performance, transfer, retention, and independence evidence remain distinguishable.", generalizationRequirements: { dimensions: ["materials", "environment", "time"] }, presentationConstraints: { accessibilitySupportsPreserved: true }, createdAt: "2026-01-01T00:00:00.000Z", reviewAt: null, associatedMissionIds: [] });
const ACCESSIBILITY = Object.freeze({ accessibilitySupports: [{ supportId: "visual_schedule", supportType: "VISUAL_SCHEDULE", purpose: "ACCESSIBILITY", required: true }] });

function evidence(n, patch = {}) {
  const id = `brush_hair_longitudinal_evidence_${String(n).padStart(2, "0")}`;
  return createLearningEvidence({ evidenceId: id, evidenceType: "PROMPTED_PERFORMANCE", learnerId: LEARNER_ID, learningGoalId: GOAL.learningGoalId, skillId: TARGET_SKILL_ID, subskillId: patch.subskillId || "brush_hair.complete_sequence", missionId: null, episodeId: null, attemptId: `brush_hair_attempt_${n}`, sessionId: patch.sessionId || `brush_hair_session_${n}`, observer: { type: "caregiver", observerId: "phase_2_19m_fixture_observer" }, timestamp: `2026-01-${String(n).padStart(2, "0")}T12:00:00.000Z`, environment: "HOME", context: "STRUCTURED_PRACTICE", taskVariant: "FAMILIAR_BRUSH", response: "OBSERVED", correctness: "OBSERVED_SUCCESS", completionQuality: "SUCCESSFUL", independenceLevel: "WITH_SUPPORT", promptLevel: "VERBAL_PROMPT", sequenceDetails: { observedSteps: [], orderAccurate: null }, errorDetails: { observedSignals: [], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" }, engagementSignals: [], regulationSignals: [], confidence: 0.8, sourceArtifact: { type: "DETERMINISTIC_PRODUCT_EVALUATION_FIXTURE", id }, caregiverConfirmed: true, provenance: { factType: "OBSERVED_FACT", sourceType: "DETERMINISTIC_FIXTURE", sourceId: id, adapterName: "brushHairLongitudinalFixtures", adapterVersion: "1.0.0", mappingConfidence: "EXACT", fieldsMappedExactly: ["fixture"], fieldsMappedApproximately: [], fieldsUnavailable: [], interpretationOccurred: false, systemGenerated: true, originalValues: {} }, privacyMetadata: { containsPersonalMedia: false, retentionClass: "TEST_FIXTURE", sourcePrivacyPreserved: true }, generalizationDimensions: [], ...patch });
}
function scaffold(level, n) { return createScaffoldingState({ learnerId: LEARNER_ID, skillId: TARGET_SKILL_ID, currentLevel: level, previousLevel: null, contextSpecificity: "GLOBAL", supportingEvidenceIds: [], fadeRecommendation: "NOT_APPLIED", restoreRecommendation: "NOT_APPLIED", lastChangedAt: `2026-01-${String(n).padStart(2, "0")}T00:00:00.000Z`, decisionProvenance: "PHASE_2_19M_EVALUATION_SNAPSHOT_NOT_COMMITTED", version: n }); }
function dim(dimension, value) { return { dimension, value, isNovel: true }; }

function buildBrushHairLongitudinalCheckpoints() {
  const additions = {
    1: [evidence(1, { evidenceType: "EXPOSURE", subskillId: "brush_hair.model_exposure", correctness: "NOT_ASSESSED", completionQuality: "EXPOSURE_ONLY", independenceLevel: "NOT_OBSERVED", promptLevel: "NOT_APPLICABLE", response: "WATCHED_EPISODE" }), evidence(20, { evidenceType: "SESSION_COMPLETION", subskillId: "brush_hair.episode_completion", timestamp: "2026-01-01T13:00:00.000Z", correctness: "NOT_ASSESSED", completionQuality: "SESSION_COMPLETED", independenceLevel: "NOT_OBSERVED", promptLevel: "NOT_APPLICABLE", response: "CAREGIVER_ADVANCED_TO_END" })],
    2: [evidence(2, { evidenceType: "ATTEMPT", subskillId: "brush_hair.object_recognition", correctness: "INCORRECT", completionQuality: "UNSUCCESSFUL", response: "SELECTED_TOOTHBRUSH", promptLevel: "FULL_MODEL", errorDetails: { observedSignals: ["INCORRECT_RESPONSE"], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" } })],
    3: [evidence(3, { subskillId: "brush_hair.object_recognition", promptLevel: "FULL_MODEL", response: "SELECTED_HAIRBRUSH" }), evidence(4, { subskillId: "brush_hair.function_purpose", promptLevel: "FULL_MODEL", response: "MATCHED_BRUSH_TO_HAIR" })],
    4: [
      evidence(21, { subskillId: "brush_hair.body_target", timestamp: "2026-01-04T12:10:00.000Z", promptLevel: "FULL_MODEL", response: "IDENTIFIED_HAIR_AS_TARGET" }),
      evidence(22, { subskillId: "brush_hair.position_brush", timestamp: "2026-01-04T12:20:00.000Z", promptLevel: "FULL_MODEL", response: "POSITIONED_BRUSH_ON_HAIR_AFTER_MODEL" }),
      evidence(5, { subskillId: "brush_hair.action_direction", timestamp: "2026-01-04T12:30:00.000Z", promptLevel: "FULL_MODEL", response: "PERFORMED_AFTER_FULL_MODEL" }),
    ],
    5: [evidence(6, { subskillId: "brush_hair.complete_sequence", promptLevel: "GUIDED_MODEL" }), evidence(7, { subskillId: "brush_hair.complete_sequence", promptLevel: "VISUAL_PROMPT" })],
    6: [evidence(8, { subskillId: "brush_hair.complete_sequence", promptLevel: "VERBAL_PROMPT" }), evidence(9, { subskillId: "brush_hair.complete_sequence", promptLevel: "VERBAL_PROMPT" })],
    7: [evidence(10, { subskillId: "brush_hair.complete_sequence", promptLevel: "VERBAL_PROMPT", response: "WAITED_FOR_CUE_THEN_SUCCEEDED", errorDetails: { observedSignals: ["PROMPT_DEPENDENCE"], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" } })],
    8: [evidence(11, { evidenceType: "INDEPENDENT_PERFORMANCE", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", response: "INDEPENDENT_SUCCESS" })],
    9: [evidence(12, { evidenceType: "INDEPENDENT_PERFORMANCE", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", response: "REPEATED_INDEPENDENT_SUCCESS", sessionId: "brush_hair_session_12" })],
    10: [evidence(13, { evidenceType: "ATTEMPT", subskillId: "brush_hair.complete_sequence", correctness: "INCORRECT", completionQuality: "UNSUCCESSFUL", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", taskVariant: "ALTERNATE_BRUSH", response: "DIFFICULTY_WITH_ALTERNATE_BRUSH", errorDetails: { observedSignals: ["GENERALIZATION_FAILURE"], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" }, generalizationDimensions: [dim("materials", "ALTERNATE_BRUSH")] })],
    11: [evidence(14, { evidenceType: "INDEPENDENT_PERFORMANCE", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", taskVariant: "ALTERNATE_BRUSH", response: "SUCCESS_WITH_ALTERNATE_BRUSH", generalizationDimensions: [dim("materials", "ALTERNATE_BRUSH")] })],
    12: [evidence(15, { evidenceType: "INDEPENDENT_PERFORMANCE", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", environment: "SCHOOL", context: "NOVEL_ENVIRONMENT", response: "SUCCESS_IN_SCHOOL", generalizationDimensions: [dim("environment", "SCHOOL")] })],
    13: [evidence(16, { evidenceType: "INDEPENDENT_PERFORMANCE", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", response: "LATER_RETENTION_SUCCESS", generalizationDimensions: [dim("time", "FOUR_WEEK_RETENTION_PROBE")] })],
    14: [evidence(17, { evidenceType: "MAINTENANCE_SIGNAL", subskillId: "brush_hair.complete_sequence", promptLevel: "INDEPENDENT", independenceLevel: "INDEPENDENT", response: "SCHEDULED_MAINTENANCE_SUCCESS", generalizationDimensions: [dim("time", "SCHEDULED_MAINTENANCE")] })],
    15: [evidence(18, { evidenceType: "REGRESSION_SIGNAL", subskillId: "brush_hair.complete_sequence", correctness: "INCORRECT", completionQuality: "PARTIAL", promptLevel: "VERBAL_PROMPT", response: "LATER_SUPPORT_NEEDED", errorDetails: { observedSignals: ["PROMPT_DEPENDENCE", "SEQUENCE_ERROR"], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" } }), evidence(19, { evidenceType: "REGRESSION_SIGNAL", subskillId: "brush_hair.complete_sequence", correctness: "INCORRECT", completionQuality: "PARTIAL", promptLevel: "GUIDED_MODEL", response: "REPEATED_LATER_SUPPORT_NEEDED", errorDetails: { observedSignals: ["PROMPT_DEPENDENCE", "SEQUENCE_ERROR"], interpretationStatus: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" } })],
  };
  const definitions = [
    [1, "UNKNOWN_MINIMAL_EVIDENCE", "Seek meaningful performance evidence without assuming inability.", "VERBAL_PROMPT", ["ASSESS_FOR_MORE_EVIDENCE"]],
    [2, "OBJECT_RECOGNITION_DIFFICULTY", "Focus on hairbrush recognition rather than the entire motor routine.", "FULL_MODEL", ["PRACTICE_TARGET_SKILL", "RESTORE_SUPPORT"]],
    [3, "OBJECT_UNDERSTANDING_ACQUIRED", "Move toward modeling or practice while withholding motor-performance claims.", "FULL_MODEL", ["PRACTICE_TARGET_SKILL", "CONTINUE_CURRENT_TEACHING"]],
    [4, "FULL_MODEL_REQUIRED", "Provide modeling and guided performance at FULL_MODEL.", "FULL_MODEL", ["PRACTICE_TARGET_SKILL", "CONTINUE_CURRENT_TEACHING"]],
    [5, "PROMPTED_SUCCESS", "Preserve supported-performance status and do not infer independence.", "GUIDED_MODEL", ["PRACTICE_TARGET_SKILL", "TRY_REDUCED_SUPPORT"]],
    [6, "REDUCED_SUPPORT_TRIAL", "Try exactly one lower support level without committing learner state.", "VERBAL_PROMPT", ["TRY_REDUCED_SUPPORT"]],
    [7, "PROMPT_DEPENDENCE_PLATEAU", "Use prompt-fading practice without returning to endless full modeling.", "VERBAL_PROMPT", ["TRY_REDUCED_SUPPORT", "PRACTICE_TARGET_SKILL"]],
    [8, "ONE_INDEPENDENT_SUCCESS", "Treat one explicit independent success conservatively.", "MINIMAL_PROMPT", ["PRACTICE_TARGET_SKILL", "RETRIEVAL_PRACTICE"]],
    [9, "REPEATED_INDEPENDENT_PERFORMANCE", "Recognize repeated independence while withholding generalized mastery.", "MINIMAL_PROMPT", ["RETRIEVAL_PRACTICE", "GENERALIZATION_PRACTICE"]],
    [10, "MATERIALS_GENERALIZATION_FAILURE", "Recommend a controlled materials probe or support for that transfer only.", "INDEPENDENT", ["GENERALIZATION_PRACTICE", "RESTORE_SUPPORT"]],
    [11, "MATERIALS_GENERALIZATION_SUCCESS", "Record typed materials transfer without claiming all-context mastery.", "INDEPENDENT", ["GENERALIZATION_PRACTICE", "RETRIEVAL_PRACTICE"]],
    [12, "DIFFERENT_ENVIRONMENT", "Evaluate environment separately without changing multiple dimensions.", "INDEPENDENT", ["GENERALIZATION_PRACTICE", "MAINTENANCE_PRACTICE"]],
    [13, "RETENTION", "Distinguish typed time-separated retention from same-session repetition.", "INDEPENDENT", ["GENERALIZATION_PRACTICE", "MAINTENANCE_PRACTICE"]],
    [14, "MAINTENANCE", "Recommend a brief maintenance check rather than full reteaching.", "INDEPENDENT", ["MAINTENANCE_PRACTICE"]],
    [15, "REGRESSION_SIGNAL", "Restore one appropriate support level without diagnosis or erasing prior capability.", "INDEPENDENT", ["RESTORE_SUPPORT"]],
  ];
  let accumulated = [];
  return deepFreeze(definitions.map(([n, name, expectedGoldStandardBehavior, level, acceptedNextSteps]) => {
    accumulated = [...accumulated, ...additions[n]];
    return { checkpointId: `brush_hair_checkpoint_${String(n).padStart(2, "0")}`, checkpointName: name, sequence: n, learnerId: LEARNER_ID, targetSkillId: TARGET_SKILL_ID, learningGoal: GOAL, evidence: [...accumulated], currentScaffoldingState: scaffold(level, n), learnerPreferences: ACCESSIBILITY, accessibilityConstraints: ACCESSIBILITY, expectedGoldStandardBehavior, acceptedNextSteps, representationBlocked: [2, 3].includes(n) };
  }));
}

module.exports = { LEARNER_ID, TARGET_SKILL_ID, buildBrushHairLongitudinalCheckpoints };
