"use strict";

const { createLearningGoal, createLearnerSkillState, createScaffoldingState, deepFreeze } = require("../contracts");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deriveLearnerSkillState } = require("../derivation/learnerSkillStateDeriver");
const { buildDerivationScenarios } = require("../derivation/derivationFixtures");
const { recommendScaffolding } = require("../scaffolding/scaffoldingRecommendationEngine");

function goal(slug, learnerId, skillId, domain, extra = {}) {
  return createLearningGoal({ learnerId, goalStatement: `Teach ${skillId} using evidence-driven pedagogy.`, domain, targetSkillIds: [skillId], targetConceptIds: [], desiredFunctionalOutcome: `Use ${skillId} functionally.`, priority: "NORMAL", status: "ACTIVE", provenance: { source: "deterministic_phase_2_19f_fixture" }, requester: "caregiver", prerequisiteGoalIds: [], prerequisiteSkillIds: [], subgoalIds: [], successDefinition: "Structured performance evidence supports the learning objective.", generalizationRequirements: { dimensions: [] }, presentationConstraints: { accessibilitySupportsPreserved: true }, createdAt: "2026-01-01T00:00:00.000Z", reviewAt: null, associatedMissionIds: [], ...extra });
}
function stateWith(state, acquisitionState, cognitiveComplexityDemonstrated) {
  const { contractName, contractVersion, learnerSkillStateId, ...body } = state;
  return createLearnerSkillState({ ...body, acquisitionState, cognitiveComplexityDemonstrated });
}
function reportWith(report, patch) {
  const { derivationReportId, ...body } = report;
  const next = { ...body, ...patch };
  return deepFreeze({ ...next, derivationReportId: `derivation_${canonicalSha256(next).slice(0, 24)}` });
}
function scaffoldingFor(scenario, report, level) {
  const state = createScaffoldingState({ learnerId: scenario.learnerId, skillId: scenario.skillId, currentLevel: level, previousLevel: null, contextSpecificity: "GLOBAL", supportingEvidenceIds: [], fadeRecommendation: "NOT_APPLIED", restoreRecommendation: "NOT_APPLIED", lastChangedAt: "2026-01-01T00:00:00.000Z", decisionProvenance: "DETERMINISTIC_PHASE_2_19F_FIXTURE", version: 1 });
  const derived = deriveLearnerSkillState({ ...scenario, currentScaffoldingState: state });
  return recommendScaffolding({ learnerSkillState: derived.candidateState, derivationReport: report || derived.derivationReport, currentScaffoldingState: state, recentEvidence: scenario.evidence });
}
function bundle(slug, scenario, domain, acquisition, complexity, level, options = {}) {
  const derived = deriveLearnerSkillState(scenario);
  const derivationReport = reportWith(derived.derivationReport, options.report || {});
  const learnerSkillState = stateWith(derived.candidateState, acquisition, complexity);
  const scaffoldingRecommendation = scaffoldingFor(scenario, derivationReport, level);
  return { learningGoal: goal(slug, scenario.learnerId, scenario.skillId, domain, options.goal || {}), learnerSkillState, derivationReport, scaffoldingRecommendation, recentEvidence: scenario.evidence, ...(options.extra || {}) };
}

function buildStrategyScenarios() {
  const d = buildDerivationScenarios();
  const prerequisiteReport = { prerequisiteStatus: "MISSING" };
  return Object.freeze({
    brushEarly: bundle("brush_early", d.brushHairExposure, "daily_living", "INTRODUCED", "SEQUENCING", "FULL_MODEL"),
    brushFunctional: bundle("brush_functional", d.brushHairPromptFading, "daily_living", "FUNCTIONAL_WITH_SUPPORT", "SEQUENCING", "VERBAL_PROMPT"),
    additionBeginner: bundle("addition_beginner", d.basicAddition, "academic", "EMERGING", "ASSOCIATION", "VISUAL_PROMPT"),
    additionRetrieval: bundle("addition_retrieval", d.basicAddition, "academic", "INDEPENDENT", "RECALL", "INDEPENDENT", { report: { retentionSignal: "NOT_TESTED" } }),
    algebraMisconception: bundle("algebra_misconception", d.algebra, "academic", "DEVELOPING", "REASONING", "MINIMAL_PROMPT"),
    interviewEarly: bundle("interview_early", d.jobInterview, "vocational_communication_social", "FUNCTIONAL_WITH_SUPPORT", "APPLICATION", "VERBAL_PROMPT"),
    interviewLater: bundle("interview_later", d.jobInterview, "vocational_communication_social", "INDEPENDENT", "APPLICATION", "INDEPENDENT", { report: { retentionSignal: "EMERGING_RETENTION" } }),
    relationship: bundle("relationship", d.relationship, "social_relationship_judgment", "DEVELOPING", "JUDGMENT", "MINIMAL_PROMPT", { goal: { requiresHumanReview: true } }),
    regression: bundle("regression", d.brushHairRegression, "daily_living", "REGRESSION_SIGNAL", "SEQUENCING", "MINIMAL_PROMPT"),
    prerequisiteMissing: bundle("prerequisite_missing", d.brushHairPromptFading, "daily_living", "DEVELOPING", "SEQUENCING", "VERBAL_PROMPT", { report: prerequisiteReport }),
  });
}

module.exports = { buildStrategyScenarios, buildStrategyGoal: goal, buildStrategyState: stateWith, buildStrategyReport: reportWith };
