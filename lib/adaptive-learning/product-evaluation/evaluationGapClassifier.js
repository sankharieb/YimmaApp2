"use strict";

const { deepFreeze } = require("../contracts");

const GAP_CLASSES = Object.freeze(["ARCHITECTURE_GAP", "CONTENT_MODEL_GAP", "EVIDENCE_GAP", "POLICY_GAP", "PRODUCTION_INTEGRATION_GAP", "NO_GAP"]);
const ALIGNMENT_CLASSES = Object.freeze(["ALIGNED", "PARTIALLY_ALIGNED", "MISALIGNED", "BLOCKED_BY_MISSING_REPRESENTATION", "BLOCKED_BY_MISSING_EVIDENCE_CAPABILITY", "REQUIRES_HUMAN_REVIEW"]);

function classifyCheckpointAlignment(checkpoint, shadowResult, conceptResult) {
  const nextStep = shadowResult.adaptiveRecommendationBundle.nextStepRecommendation.category;
  if (!conceptResult?.conceptTargetRecommendation) return "BLOCKED_BY_MISSING_REPRESENTATION";
  if (checkpoint.sequence === 2 && conceptResult.conceptTargetRecommendation.targetNodeId === "brush_hair.recognize_hairbrush") return "ALIGNED";
  if (checkpoint.sequence >= 3 && conceptResult.conceptTargetRecommendation.targetNodeId !== "brush_hair.recognize_hairbrush") return "ALIGNED";
  if (shadowResult.requiresHumanReview) return "PARTIALLY_ALIGNED";
  if (checkpoint.acceptedNextSteps.includes(nextStep)) return "ALIGNED";
  return "PARTIALLY_ALIGNED";
}
function classifyCheckpointGaps(checkpoint, shadowResult, conceptResult) {
  const gaps = [];
  if (!conceptResult?.conceptTargetRecommendation) gaps.push({ gapClass: "ARCHITECTURE_GAP", finding: "No concept-target recommendation was available." });
  const crossSubskillConflict = shadowResult.blockingConditions.includes("CONFLICTING_EVIDENCE") && new Set(checkpoint.evidence.map((item) => item.subskillId)).size > 1;
  if (crossSubskillConflict) {
    gaps.push({ gapClass: "PRODUCTION_INTEGRATION_GAP", finding: "The legacy parent-skill shadow path still reports cross-subskill conflict; the inactive concept graph isolates it correctly but has no production authority." });
  }
  gaps.push({ gapClass: "EVIDENCE_GAP", finding: "This checkpoint uses canonical simulated evidence; no live learner-performance capture is implemented." });
  gaps.push({ gapClass: "PRODUCTION_INTEGRATION_GAP", finding: "The shadow recommendation has zero authority over the current six-beat production episode." });
  if (shadowResult.adaptiveRecommendationBundle.learnerSkillStateDerivationReport.errorPatternSummary.some((item) => item.interpretationStatus && !/DIAGNOS/.test(item.interpretationStatus) && !/OBSERVED_SIGNAL/.test(item.interpretationStatus))) gaps.push({ gapClass: "POLICY_GAP", finding: "A behavioral signal lacks an explicit non-diagnostic interpretation marker and needs human review." });
  if (!gaps.length) gaps.push({ gapClass: "NO_GAP", finding: "No concept-graph evaluation gap identified for this checkpoint." });
  return deepFreeze(gaps);
}

module.exports = { GAP_CLASSES, ALIGNMENT_CLASSES, classifyCheckpointAlignment, classifyCheckpointGaps };
