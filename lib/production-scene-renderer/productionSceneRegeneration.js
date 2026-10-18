"use strict";

const crypto = require("crypto");
const { stableStringify } = require("./productionSceneReferenceResolver");

const REASON_ADJUSTMENTS = Object.freeze({
  MASCOT_IDENTITY_DRIFT: Object.freeze({ canonicalYimmaAuthority: "MAXIMIZE", yimmaInterpretiveFreedom: "MINIMIZE", preserveCanonicalIdentityExactly: true }),
  TEACHING_ACTION_NOT_DOMINANT: Object.freeze({ cameraFraming: "MEDIUM", cameraDistance: "MEDIUM_CLOSE_EDUCATIONAL", contactZoneProminence: "MAXIMIZE", learnerScale: "DOMINANT", environmentDominance: "MINIMIZE" }),
  TEACHING_ACTION_INSUFFICIENTLY_PROMINENT: Object.freeze({ cameraFraming: "MEDIUM", cameraDistance: "MEDIUM_CLOSE_EDUCATIONAL", contactZoneProminence: "MAXIMIZE", learnerScale: "DOMINANT", environmentDominance: "MINIMIZE" }),
  SENSORY_CLUTTER: Object.freeze({ sensoryLoad: "LOW", environmentComplexity: "MINIMAL", removeNonessentialProps: true }),
});

function buildProductionSceneRegenerationSpecification(humanReview) {
  if (humanReview.decision !== "REGENERATE") throw new Error("A regeneration specification requires a REGENERATE human decision.");
  const adjustments = humanReview.reasons.map((reason) => {
    if (!REASON_ADJUSTMENTS[reason]) throw new Error(`Unsupported regeneration reason: ${reason}`);
    return { reason, directives: { ...REASON_ADJUSTMENTS[reason] } };
  });
  const body = {
    contractName: "ProductionSceneRegenerationSpecification",
    schemaVersion: "1.0.0",
    sourceHumanReviewId: humanReview.humanReviewId,
    sourceSceneRenderResultId: humanReview.sceneRenderResultId,
    reasons: [...humanReview.reasons],
    adjustments,
  };
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  return { ...body, regenerationSpecificationId: `production_scene_regeneration_spec_${digest.slice(0, 20)}` };
}

module.exports = { REASON_ADJUSTMENTS, buildProductionSceneRegenerationSpecification };
