"use strict";

const { createScaffoldingState } = require("../contracts");
const { deriveLearnerSkillState } = require("../derivation/learnerSkillStateDeriver");
const { buildDerivationScenarios, buildDerivationEvidence } = require("../derivation/derivationFixtures");

function scaffoldingState(learnerId, skillId, currentLevel, contextSpecificity = "GLOBAL") {
  return createScaffoldingState({ scaffoldingStateId: `scaffolding_${skillId}_${currentLevel.toLowerCase()}`, learnerId, skillId, currentLevel, previousLevel: null, contextSpecificity, supportingEvidenceIds: [], fadeRecommendation: "NOT_APPLIED", restoreRecommendation: "NOT_APPLIED", lastChangedAt: "2026-01-01T00:00:00.000Z", decisionProvenance: "DETERMINISTIC_PHASE_2_19E_FIXTURE", version: 1 });
}
function recommendationInput(scenario, currentLevel, extra = {}) {
  const currentScaffoldingState = scaffoldingState(scenario.learnerId, scenario.skillId, currentLevel, extra.contextSpecificity || "GLOBAL");
  const derived = deriveLearnerSkillState({ ...scenario, currentScaffoldingState });
  return { learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, currentScaffoldingState, recentEvidence: scenario.evidence, ...extra };
}
function independentEvidence(skillId, n, timed = false) { return buildDerivationEvidence(skillId, n, { evidenceType: "INDEPENDENT_PERFORMANCE", independenceLevel: "INDEPENDENT", promptLevel: "INDEPENDENT", generalizationDimensions: timed ? [{ dimension: "time", value: `SCHEDULED_INTERVAL_${n}`, isNovel: true }] : [] }); }

function buildScaffoldingScenarios() {
  const derivation = buildDerivationScenarios();
  const brushHoldEvidence = [buildDerivationEvidence("brush_hair_hold", 1, { promptLevel: "MINIMAL_PROMPT" }), buildDerivationEvidence("brush_hair_hold", 2, { evidenceType: "INDEPENDENT_PERFORMANCE", independenceLevel: "INDEPENDENT", promptLevel: "INDEPENDENT" })];
  const brushHold = { learnerId: "derivation_learner", skillId: "brush_hair_hold", evidence: brushHoldEvidence };
  const stable = { learnerId: "derivation_learner", skillId: "stable_independent", evidence: [independentEvidence("stable_independent", 1), independentEvidence("stable_independent", 10, true), independentEvidence("stable_independent", 20, true)] };
  return Object.freeze({
    brushFade: recommendationInput(derivation.brushHairPromptFading, "VERBAL_PROMPT"),
    brushHold: recommendationInput(brushHold, "MINIMAL_PROMPT"),
    brushRestore: recommendationInput(derivation.brushHairRegression, "MINIMAL_PROMPT"),
    addition: recommendationInput(derivation.basicAddition, "VISUAL_PROMPT"),
    algebra: recommendationInput(derivation.algebra, "MINIMAL_PROMPT"),
    interview: recommendationInput(derivation.jobInterview, "VERBAL_PROMPT"),
    relationship: recommendationInput(derivation.relationship, "MINIMAL_PROMPT", { strategyMetadata: { requiresHumanReview: true } }),
    stableIndependent: recommendationInput(stable, "INDEPENDENT"),
    independentRegression: recommendationInput(derivation.brushHairRegression, "INDEPENDENT"),
    insufficientData: recommendationInput(derivation.brushHairExposure, "VERBAL_PROMPT"),
  });
}

module.exports = { buildScaffoldingScenarios, buildScaffoldingState: scaffoldingState, buildScaffoldingRecommendationInput: recommendationInput };
