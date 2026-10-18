"use strict";

const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { BRUSH_HAIR_GOLD_STANDARD, CURRENT_BRUSH_HAIR_EPISODE } = require("./brushHairGoldStandard");
const { evaluateBrushHairLongitudinalJourney } = require("./adaptiveProductEvaluation");

function unique(values) { return [...new Set(values)]; }
function createBrushHairGoldStandardEvaluationReport() {
  const checkpoints = evaluateBrushHairLongitudinalJourney();
  const gaps = checkpoints.flatMap((item) => item.identifiedGaps);
  const byClass = (gapClass) => unique(gaps.filter((item) => item.gapClass === gapClass).map((item) => item.finding));
  const body = {
    contractName: "BrushHairGoldStandardEvaluationReport", contractVersion: "1.0.0", status: "INACTIVE_PRODUCT_EVALUATION",
    executiveSummary: "The inactive concept graph now preserves node-specific brush_hair states and prevents recognition history from contaminating motor-node reasoning. Existing production remains disconnected and cannot yet capture the evidence needed to drive it.",
    goldStandardLearningModel: BRUSH_HAIR_GOLD_STANDARD,
    longitudinalLearnerJourney: { learnerId: checkpoints[0].learnerId, targetSkillId: checkpoints[0].targetSkillId, checkpointCount: checkpoints.length, chronological: true, cumulativeEvidence: true },
    checkpointEvaluations: checkpoints,
    existingAdaptiveReasoningStrengths: ["Exposure and session completion are excluded from performance evidence.", "Explicit prompt metadata controls independence reasoning.", "Scaffolding changes are trial recommendations and do not commit state.", "Accessibility supports remain separate and preserved.", "Generalization dimensions and time-separated retention remain typed.", "Regression restores support without diagnosis."],
    incompleteRecommendations: ["Production still uses parent-skill reasoning and cannot consume the inactive concept-target recommendation."],
    insufficientArchitectureRepresentations: [],
    sufficientArchitectureMissingContentSemantics: [],
    evidenceCaptureFindings: ["All journey evidence is simulated and canonical.", "Production currently observes neither learner action nor prompt level.", "Caregiver progression and episode completion cannot establish learner success."],
    productionIntegrationFindings: ["Shadow recommendations have zero production authority.", "The six-beat episode is a modeling experience without active evidence capture or adaptive branching."],
    accessibilityFindings: ["The visual schedule remains preserved during fade recommendations.", "No accessibility support is treated as an instructional prompt or automatically faded."],
    promptFadingFindings: ["One-level trials are preserved.", "Trial recommendations do not commit learner state.", "One independent success remains conservative."],
    generalizationFindings: ["Materials, environment, and time remain separate typed dimensions.", "No unrequested multi-dimension probe is synthesized by the evaluation layer."],
    retentionMaintenanceFindings: ["Time-typed evidence is distinct from repetition.", "Maintenance and regression are represented separately."],
    independenceFindings: ["Explicit independent evidence is required.", "Exposure, completion, and missing prompt metadata do not imply independence."],
    humanReviewSafetyFindings: ["Every packet defaults to NOT_REVIEWED.", "The evaluation never self-rates a recommendation as sensible or unsafe."],
    architectureGaps: byClass("ARCHITECTURE_GAP"), contentModelGaps: byClass("CONTENT_MODEL_GAP"), evidenceGaps: byClass("EVIDENCE_GAP"), policyGaps: byClass("POLICY_GAP"), productionIntegrationGaps: byClass("PRODUCTION_INTEGRATION_GAP"),
    currentProductionEpisodeEvaluation: { episode: CURRENT_BRUSH_HAIR_EPISODE, whatItCanEstablish: ["The episode presents a labeled brush and a six-beat modeled sequence."], whatItCannotEstablish: CURRENT_BRUSH_HAIR_EPISODE.cannotEstablish, semanticLimitations: CURRENT_BRUSH_HAIR_EPISODE.missingSemantics },
    productOwnerReviewQuestions: ["Which brush_hair conceptual subskills should become authoritative content nodes?", "Which evidence sources are acceptable for observable learner performance?", "When should modeling transition to an explicit learner turn?", "What human approval is required before adaptive recommendations can influence production?", "Should celebration occur only after observable learner behavior or also as neutral episode closure?"],
    recommendedCorrectionsNotImplemented: ["Define an authoritative brush_hair concept/subskill model before production integration.", "Design trustworthy performance and prompt-level evidence capture.", "Add semantic learner-response and check-for-understanding experiences downstream.", "Define product policy for reinforcement versus neutral completion.", "Run human review of all checkpoint packets before proposing activation."],
    humanReview: { state: "NOT_REVIEWED", reviewer: null, reviewedAt: null, notes: null },
    productionInfluence: false, productionMutation: false, persistencePerformed: false, providerCallPerformed: false, adaptiveStateCommitted: false, lessonExecutionPerformed: false,
  };
  return deepFreeze({ evaluationReportId: `brush_hair_gold_standard_evaluation_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { createBrushHairGoldStandardEvaluationReport };
