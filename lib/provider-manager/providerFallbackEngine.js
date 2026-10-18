"use strict";

const { validateFallbackPlan } = require("./providerValidation");

function createProviderFallbackEngine() {
  function generateProviderFallbackPlan(context, reason) {
    const createdAt = new Date().toISOString();
    const fallbackPlanId = `${context.renderPlanId || context.providerExecutionPlanId || "fallback"}_fallback_${Date.now()}`;
    let primaryAction = "fail_fast";
    const explanation = [];
    const actions = [];

    if (reason === "no_eligible_providers") {
      primaryAction = context.selectedMediaType === "STATIC_IMAGE" ? "defer_generation" : "downgrade_media_type";
      explanation.push("No provider profile satisfied the required capability set for the selected media type.");
      actions.push(primaryAction === "downgrade_media_type" ? "downgrade media type to the nearest supported lower-complexity output" : "defer generation until a compatible profile is available");
    } else if (reason === "missing_non_critical_capability") {
      primaryAction = "retry_with_alternate_profile";
      explanation.push("A non-critical capability is missing, so an alternate profile may reduce risk without blocking execution.");
      actions.push("retry with the next ranked eligible profile");
    } else if (reason === "quality_review_unavailable") {
      primaryAction = "manual_review_required";
      explanation.push("Quality review support is unavailable inside the selected profile.");
      actions.push("require manual review before any downstream execution");
    } else if (reason === "media_type_unsupported") {
      primaryAction = "downgrade_media_type";
      explanation.push("The selected media type is unsupported by available profiles.");
      actions.push("downgrade to a supported media type while preserving contract traceability");
    } else if (reason === "future_provider_execution_failure") {
      primaryAction = "retry_with_alternate_profile";
      explanation.push("A future execution failure should retry against an alternate capability-equivalent profile.");
      actions.push("retry with alternate profile");
    } else {
      primaryAction = "fail_fast";
      explanation.push("Fallback reason was not recognized, so the safest deterministic outcome is to fail fast.");
      actions.push("stop planning and escalate for manual intervention");
    }

    return validateFallbackPlan({
      fallbackPlanId,
      reason,
      primaryAction,
      actions,
      explanation,
      createdAt,
    });
  }

  return {
    generateProviderFallbackPlan,
  };
}

module.exports = {
  createProviderFallbackEngine,
};
