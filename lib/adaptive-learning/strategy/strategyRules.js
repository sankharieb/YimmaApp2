"use strict";

const { TEACHING_STRATEGIES, EXPERIENCE_MODALITIES } = require("../constants");

const DOMAIN_MODALITIES = Object.freeze({
  DAILY_LIVING: ["VISUAL_EPISODE", "SHORT_ANIMATION", "REAL_WORLD_ACTIVITY"],
  ACADEMIC_FOUNDATIONAL: ["VISUAL_MANIPULATIVE", "INTERACTIVE_EXERCISE"],
  ACADEMIC_ADVANCED: ["WORKED_PROBLEM", "INTERACTIVE_EXERCISE", "DIAGRAM"],
  COMMUNICATION: ["CONVERSATION", "ROLE_PLAY"],
  SOCIAL_RELATIONSHIP: ["SCENARIO", "ROLE_PLAY", "CONVERSATION"],
  VOCATIONAL: ["ROLE_PLAY", "CONVERSATION", "SIMULATION"],
  GENERAL: ["INTERACTIVE_EXERCISE", "REAL_WORLD_ACTIVITY"],
});

function normalizeDomain(domain, complexity, metadata) {
  if (metadata?.category && Object.prototype.hasOwnProperty.call(DOMAIN_MODALITIES, metadata.category)) return metadata.category;
  const value = String(domain || "").toLowerCase();
  if (value.includes("daily") || value.includes("self_care")) return "DAILY_LIVING";
  if (value.includes("relationship") || value.includes("social")) return value.includes("vocational") ? "VOCATIONAL" : "SOCIAL_RELATIONSHIP";
  if (value.includes("vocational") || value.includes("interview")) return "VOCATIONAL";
  if (value.includes("communication")) return "COMMUNICATION";
  if (value.includes("academic")) return ["REASONING", "JUDGMENT", "GENERALIZATION"].includes(complexity) ? "ACADEMIC_ADVANCED" : "ACADEMIC_FOUNDATIONAL";
  return "GENERAL";
}
function modalitiesFor(domainCategory) { return DOMAIN_MODALITIES[domainCategory].filter((item) => EXPERIENCE_MODALITIES.includes(item)); }
function validStrategy(value) { return value == null || TEACHING_STRATEGIES.includes(value); }
function uniqueStrategies(values) { return [...new Set(values.filter((value) => value && TEACHING_STRATEGIES.includes(value)))]; }
function collectErrorSignals(report, evidence) {
  return [...new Set([...(report.errorPatternSummary || []).flatMap((entry) => entry.observedSignals || []), ...evidence.flatMap((item) => item.errorDetails?.observedSignals || [])])].sort();
}
function preserveAccessibilityConstraints(scaffoldingRecommendation, preferences, constraints) {
  const values = [...(scaffoldingRecommendation.accessibilitySupportsPreserved || []), ...(preferences?.accessibilitySupports || []), ...(constraints?.accessibilitySupports || [])];
  return values.filter((item) => item && (item.purpose === "ACCESSIBILITY" || item.required === true || item.nonFadable === true)).map((item) => ({ supportId: item.supportId, supportType: item.supportType, purpose: "ACCESSIBILITY" })).filter((item, index, all) => all.findIndex((candidate) => candidate.supportId === item.supportId && candidate.supportType === item.supportType) === index).sort((a, b) => `${a.supportId}:${a.supportType}`.localeCompare(`${b.supportId}:${b.supportType}`));
}

module.exports = { DOMAIN_MODALITIES, normalizeDomain, modalitiesFor, validStrategy, uniqueStrategies, collectErrorSignals, preserveAccessibilityConstraints };
