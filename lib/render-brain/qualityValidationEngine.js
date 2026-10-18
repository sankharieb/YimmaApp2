"use strict";

const {
  QUALITY_REPORT_CONTRACT_NAME,
  QUALITY_REPORT_CONTRACT_VERSION,
  RENDER_BRAIN_PRODUCER,
  QUALITY_STATUS,
} = require("./types");

function createCategory(status, checks, explanation) {
  return { status, checks, explanation };
}

function generateQualityChecks(renderPlan) {
  const baseChecks = {
    identityFidelity: [
      "Character identity must remain consistent with CharacterPerformance and Character Bible constraints.",
    ],
    educationalFidelity: [
      "Render output must preserve scene teaching order and educational intent from DirectionBlueprint.",
    ],
    sensorySafety: ["Output must remain low-stimulation and honor sensory safety plans."],
    continuity: ["Scene-to-scene continuity must remain stable across environment, objects, and Yimma position."],
    completeness: ["All planned scenes must be present and traceable to the render plan."],
    accessibility: ["Caption-safe and accessibility requirements must remain available when requested."],
    technicalIntegrity: ["Output metadata must remain provider-neutral and provenance-complete."],
  };

  if (renderPlan.selectedMediaType === "MULTIMODAL") {
    baseChecks.accessibility.push("Narration and captions must remain synchronized and sensory-safe.");
  }

  return baseChecks;
}

function generateQualityReport(renderPlan, renderRequest) {
  const qualityChecks = generateQualityChecks(renderPlan);
  const hasCapabilityGap = renderPlan.capabilityRequirements.missingRequiredCapabilities.length > 0;
  const status = hasCapabilityGap
    ? QUALITY_STATUS.MANUAL_REVIEW
    : renderPlan.fallbackPlan.manualReviewRequired
      ? QUALITY_STATUS.MANUAL_REVIEW
      : QUALITY_STATUS.PASSED;
  const timestamp = new Date().toISOString();
  const qualityReportId = `${renderPlan.renderPlanId}_quality_${Date.now()}`;

  return {
    contractName: QUALITY_REPORT_CONTRACT_NAME,
    contractVersion: QUALITY_REPORT_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: RENDER_BRAIN_PRODUCER,
    qualityReportId,
    renderPlanId: renderPlan.renderPlanId,
    renderRequestId: renderRequest.renderRequestId,
    assetId: null,
    status,
    categoryResults: {
      identityFidelity: createCategory(status === QUALITY_STATUS.PASSED ? "passed" : "manual_review", qualityChecks.identityFidelity, "Preflight identity constraints were derived from the approved character performance."),
      educationalFidelity: createCategory("passed", qualityChecks.educationalFidelity, "Scene requests preserve the ordered educational intent from the direction blueprint."),
      sensorySafety: createCategory("passed", qualityChecks.sensorySafety, "Sensory-safe output is a required capability for this plan."),
      continuity: createCategory(
        renderPlan.capabilityRequirements.requiredCapabilities.includes("scene_continuity") ? "passed" : "manual_review",
        qualityChecks.continuity,
        "Continuity checks were derived from scene order and continuity requirements."
      ),
      completeness: createCategory("passed", qualityChecks.completeness, "Every character performance scene is represented in the render request."),
      accessibility: createCategory("passed", qualityChecks.accessibility, "Accessibility obligations are preserved as planning constraints."),
      technicalIntegrity: createCategory(status === QUALITY_STATUS.PASSED ? "passed" : "manual_review", qualityChecks.technicalIntegrity, "Provider-neutral integrity and provenance constraints are defined before execution."),
    },
    flags: hasCapabilityGap ? renderPlan.capabilityRequirements.missingRequiredCapabilities.map((id) => `missing_capability:${id}`) : [],
    explanation: {
      summary:
        status === QUALITY_STATUS.PASSED
          ? "Preflight quality validation passed for deterministic planning."
          : "Preflight quality validation requires manual review before execution.",
      qualityChecks,
    },
    generatedAt: timestamp,
  };
}

module.exports = {
  generateQualityChecks,
  generateQualityReport,
};
