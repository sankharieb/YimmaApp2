"use strict";

const { SCAFFOLDING_LEVELS, GENERALIZATION_DIMENSIONS } = require("../constants");
const { isPerformance, isSuccess, isFailure } = require("../derivation/derivationRules");

function adjacentLevel(currentLevel, direction) {
  const index = SCAFFOLDING_LEVELS.indexOf(currentLevel);
  if (index < 0) return null;
  return SCAFFOLDING_LEVELS[Math.max(0, Math.min(SCAFFOLDING_LEVELS.length - 1, index + direction))];
}
function meaningfulEvidence(evidence) { return evidence.filter(isPerformance); }
function recentFailureCount(evidence) { return meaningfulEvidence(evidence).slice(-3).filter(isFailure).length; }
function recentSuccessCount(evidence) { return meaningfulEvidence(evidence).slice(-3).filter(isSuccess).length; }
function regulationOverloadObserved(evidence) {
  const overloadSignals = new Set(["OVERLOAD", "DYSREGULATED", "DISTRESS", "SENSORY_OVERLOAD", "REGULATION_OVERLOAD"]);
  return meaningfulEvidence(evidence).slice(-3).some((item) => (item.regulationSignals || []).some((signal) => overloadSignals.has(signal)));
}
function contextScope(currentScaffoldingState, context) {
  if (context && GENERALIZATION_DIMENSIONS.includes(context.dimension) && typeof context.value === "string" && context.value) return { type: "TYPED_CONTEXT", dimension: context.dimension, value: context.value };
  if (context) return { type: "INVALID" };
  if (currentScaffoldingState.contextSpecificity && currentScaffoldingState.contextSpecificity !== "GLOBAL") {
    const match = /^([^=]+)=(.+)$/.exec(currentScaffoldingState.contextSpecificity);
    if (!match || !GENERALIZATION_DIMENSIONS.includes(match[1])) return { type: "INVALID" };
    return { type: "TYPED_CONTEXT", dimension: match[1], value: match[2] };
  }
  return { type: "GLOBAL" };
}
function protectedAccessibilitySupports(preferences, constraints) {
  const supports = [...(Array.isArray(preferences?.accessibilitySupports) ? preferences.accessibilitySupports : []), ...(Array.isArray(constraints?.accessibilitySupports) ? constraints.accessibilitySupports : [])];
  const protectedSupports = supports.filter((support) => support && (support.purpose === "ACCESSIBILITY" || support.nonFadable === true || support.required === true)).map((support) => ({ supportId: support.supportId, supportType: support.supportType, purpose: "ACCESSIBILITY" }));
  return protectedSupports.filter((support, index) => protectedSupports.findIndex((candidate) => candidate.supportId === support.supportId && candidate.supportType === support.supportType) === index).sort((a, b) => `${a.supportId}:${a.supportType}`.localeCompare(`${b.supportId}:${b.supportType}`));
}

module.exports = { adjacentLevel, meaningfulEvidence, recentFailureCount, recentSuccessCount, regulationOverloadObserved, contextScope, protectedAccessibilitySupports };
