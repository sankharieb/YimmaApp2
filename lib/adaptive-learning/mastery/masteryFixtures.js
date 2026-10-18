"use strict";

const { createLearningGoal, createLearningEvidence, createScaffoldingState } = require("../contracts");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { deriveLearnerSkillState } = require("../derivation/learnerSkillStateDeriver");
const { recommendScaffolding } = require("../scaffolding/scaffoldingRecommendationEngine");
const { recommendTeachingStrategy } = require("../strategy/strategyRecommendationEngine");

const LEARNER_ID = "mastery_fixture_learner";

function goal(name, domain, metadata = {}) {
  return createLearningGoal({ learnerId: LEARNER_ID, goalStatement: `Build observable capability for ${name}.`, domain, targetSkillIds: [name], targetConceptIds: [], desiredFunctionalOutcome: `Perform ${name} with appropriate independence.`, priority: "NORMAL", status: "ACTIVE", provenance: { source: "deterministic_phase_2_19g_fixture" }, requester: "caregiver", prerequisiteGoalIds: [], prerequisiteSkillIds: [], subgoalIds: [], successDefinition: "Converging canonical performance evidence supports a candidate conclusion.", generalizationRequirements: { dimensions: [] }, presentationConstraints: { accessibilitySupportsPreserved: true }, createdAt: "2026-01-01T00:00:00.000Z", reviewAt: null, associatedMissionIds: [], ...metadata });
}

function evidence(learningGoal, n, patch = {}) {
  const slug = `${learningGoal.targetSkillIds[0]}_${n}`;
  return assertValidEvidenceForRepository(createLearningEvidence({ evidenceId: `mastery_evidence_${slug}`, evidenceType: "PROMPTED_PERFORMANCE", learnerId: LEARNER_ID, learningGoalId: learningGoal.learningGoalId, skillId: learningGoal.targetSkillIds[0], subskillId: null, missionId: null, episodeId: null, attemptId: `mastery_attempt_${slug}`, sessionId: `mastery_session_${slug}`, observer: { type: "caregiver", observerId: "mastery_fixture_observer" }, timestamp: `2026-01-${String(n).padStart(2, "0")}T12:00:00.000Z`, environment: "STRUCTURED_PRACTICE", context: "MASTERY_FIXTURE", taskVariant: `variant_${n}`, response: "OBSERVED", correctness: "OBSERVED_SUCCESS", completionQuality: "SUCCESSFUL", independenceLevel: "WITH_SUPPORT", promptLevel: "VERBAL_PROMPT", sequenceDetails: { observedSteps: [], orderAccurate: null }, errorDetails: { observedSignals: [], interpretationStatus: "NOT_DIAGNOSED" }, engagementSignals: [], regulationSignals: [], confidence: 0.8, sourceArtifact: { type: "DETERMINISTIC_FIXTURE", id: `mastery_source_${slug}` }, caregiverConfirmed: true, provenance: { factType: "OBSERVED_FACT", sourceType: "DETERMINISTIC_FIXTURE", sourceId: `mastery_source_${slug}`, adapterName: "masteryFixtureBuilder", adapterVersion: "1.0.0", mappingConfidence: "EXACT", fieldsMappedExactly: ["fixture"], fieldsMappedApproximately: [], fieldsUnavailable: [], interpretationOccurred: false, systemGenerated: true, originalValues: {} }, privacyMetadata: { containsPersonalMedia: false, retentionClass: "TEST_FIXTURE", sourcePrivacyPreserved: true }, generalizationDimensions: [], ...patch }));
}

const independent = { evidenceType: "INDEPENDENT_PERFORMANCE", independenceLevel: "INDEPENDENT", promptLevel: "INDEPENDENT" };
function dim(dimension, value) { return { dimension, value, isNovel: true }; }

function bundle(name, domain, buildEvidence, options = {}) {
  const learningGoal = goal(name, domain, options.goalMetadata || {});
  const items = buildEvidence(learningGoal);
  const currentScaffoldingState = createScaffoldingState({ learnerId: LEARNER_ID, skillId: name, currentLevel: options.level || "MINIMAL_PROMPT", previousLevel: null, contextSpecificity: "GLOBAL", supportingEvidenceIds: [], fadeRecommendation: "NOT_APPLIED", restoreRecommendation: "NOT_APPLIED", lastChangedAt: "2026-01-01T00:00:00.000Z", decisionProvenance: "DETERMINISTIC_PHASE_2_19G_FIXTURE", version: 1 });
  const derived = deriveLearnerSkillState({ learnerId: LEARNER_ID, skillId: name, evidence: items, currentScaffoldingState, priorState: options.priorState, prerequisiteStates: options.prerequisiteStates });
  const scaffoldingRecommendation = recommendScaffolding({ learnerSkillState: derived.candidateState, currentScaffoldingState, derivationReport: derived.derivationReport, recentEvidence: items, learningGoal });
  const strategyRecommendation = recommendTeachingStrategy({ learningGoal, learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, scaffoldingRecommendation, recentEvidence: items });
  return Object.freeze({ learningGoal, learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, scaffoldingRecommendation, strategyRecommendation, evidence: items, prerequisiteStates: options.prerequisiteStates || [], goalMetadata: options.goalMetadata || {} });
}

function independentSeries(goalValue, dimensionsByAttempt = {}, count = 4, base = {}) {
  return Array.from({ length: count }, (_, index) => evidence(goalValue, index + 1, { ...independent, ...base, generalizationDimensions: dimensionsByAttempt[index + 1] || [] }));
}

function buildMasteryScenarios() {
  return Object.freeze({
    brushExposure: bundle("brush_hair_exposure", "daily_living", (g) => [1, 2, 3].map((n) => evidence(g, n, { evidenceType: n === 1 ? "EXPOSURE" : "SESSION_COMPLETION", correctness: "NOT_ASSESSED", completionQuality: n === 1 ? "EXPOSURE_ONLY" : "SESSION_COMPLETED", independenceLevel: "NOT_OBSERVED", promptLevel: "NOT_APPLICABLE" }))),
    brushPrompted: bundle("brush_hair_prompted", "daily_living", (g) => [1, 2, 3].map((n) => evidence(g, n)), { level: "VERBAL_PROMPT" }),
    brushIndependentRetention: bundle("brush_hair_retained", "daily_living", (g) => independentSeries(g, { 3: [dim("time", "LATER_RETENTION_PROBE")], 4: [dim("time", "LATER_RETENTION_CONFIRMATION")] }, 4, { environment: "HOME", context: "REAL_WORLD_ROUTINE" }), { level: "INDEPENDENT" }),
    brushContextBound: bundle("brush_hair_context_bound", "daily_living", (g) => independentSeries(g, {}, 3, { environment: "HOME", context: "FAMILIAR_ROUTINE", taskVariant: "SAME_BRUSH_PRIMARY_CAREGIVER" }), { level: "INDEPENDENT" }),
    brushGeneralizing: bundle("brush_hair_generalizing", "daily_living", (g) => independentSeries(g, { 2: [dim("environment", "SCHOOL")], 3: [dim("person", "DIFFERENT_CAREGIVER"), dim("materials", "DIFFERENT_BRUSH"), dim("time", "LATER_PROBE")], 4: [dim("environment", "COMMUNITY"), dim("person", "EDUCATOR"), dim("materials", "TRAVEL_BRUSH"), dim("time", "LATER_CONFIRMATION")] }, 4, { environment: "HOME", context: "REAL_WORLD_ROUTINE" }), { level: "INDEPENDENT" }),
    addition: bundle("basic_addition_mastery", "academic", (g) => independentSeries(g, { 2: [dim("representation", "SYMBOLS")], 3: [dim("wording", "SPOKEN_WORDING"), dim("time", "LATER_PROBE")], 4: [dim("representation", "NOVEL_OBJECTS"), dim("wording", "NOVEL_NUMBERS"), dim("time", "LATER_CONFIRMATION")] }), { level: "INDEPENDENT" }),
    algebra: bundle("algebra_mastery", "academic", (g) => independentSeries(g, { 2: [dim("representation", "NOVEL_EQUATIONS")], 3: [dim("wording", "WORD_PROBLEMS"), dim("time", "LATER_PROBE")], 4: [dim("representation", "NOVEL_NOTATION"), dim("wording", "NOVEL_PROMPT"), dim("time", "LATER_CONFIRMATION")] }), { level: "INDEPENDENT" }),
    algebraPrerequisite: bundle("algebra_prerequisite", "academic", (g) => independentSeries(g, { 2: [dim("representation", "NOVEL_EQUATIONS")], 3: [dim("wording", "WORD_PROBLEMS"), dim("time", "LATER_PROBE")], 4: [dim("representation", "NOVEL_NOTATION"), dim("wording", "NOVEL_PROMPT"), dim("time", "LATER_CONFIRMATION")] }), { level: "INDEPENDENT", prerequisiteStates: [{ skillId: "fraction_operations", status: "UNSTABLE" }] }),
    interview: bundle("job_interview_mastery", "vocational_communication_social", (g) => [evidence(g, 1), evidence(g, 2, { promptLevel: "MINIMAL_PROMPT" }), ...independentSeries(g, { 3: [dim("person", "DIFFERENT_INTERVIEWER")], 4: [dim("wording", "DIFFERENT_QUESTIONS"), dim("time", "LATER_REHEARSAL")], 5: [dim("person", "EMPLOYER_REHEARSAL"), dim("wording", "NOVEL_QUESTIONS"), dim("time", "LATER_CONFIRMATION")] }, 5, { environment: "WORKPLACE_REHEARSAL", context: "REAL_WORLD_REHEARSAL" }).slice(2)], { level: "MINIMAL_PROMPT", goalMetadata: { realWorldEvidenceRequired: true } }),
    relationship: bundle("relationship_judgment", "social_relationship_judgment", (g) => [evidence(g, 1, { evidenceType: "ATTEMPT", correctness: "NOT_ASSESSED", completionQuality: "PARTIAL", response: "EXPRESSED_UNCERTAINTY", errorDetails: { observedSignals: ["UNCERTAINTY"], interpretationStatus: "UNCERTAINTY_PRESERVED" }, generalizationDimensions: [dim("wording", "FIRST_SCENARIO_WORDING")] }), ...independentSeries(g, { 2: [dim("wording", "SECOND_SCENARIO_WORDING")], 3: [dim("environment", "ONLINE_CONTEXT")], 4: [dim("wording", "THIRD_SCENARIO_WORDING"), dim("environment", "IN_PERSON_CONTEXT"), dim("time", "LATER_REVIEW")] }, 4).slice(1)], { level: "MINIMAL_PROMPT", goalMetadata: { requiresHumanReview: true } }),
    regression: bundle("brush_hair_regression", "daily_living", (g) => [evidence(g, 1, independent), evidence(g, 2, independent), evidence(g, 3, { promptLevel: "VERBAL_PROMPT" }), evidence(g, 4, { promptLevel: "GUIDED_MODEL" })], { level: "MINIMAL_PROMPT" }),
    maintenance: bundle("brush_hair_maintenance", "daily_living", (g) => [evidence(g, 1, independent), evidence(g, 2, { ...independent, evidenceType: "MAINTENANCE_SIGNAL", generalizationDimensions: [dim("time", "SCHEDULED_MAINTENANCE")] })], { level: "INDEPENDENT", priorState: { version: 3, cognitiveComplexityDemonstrated: "APPLICATION" } }),
  });
}

module.exports = { buildMasteryScenarios, buildMasteryEvidence: evidence, buildMasteryGoal: goal, independent, dim };
