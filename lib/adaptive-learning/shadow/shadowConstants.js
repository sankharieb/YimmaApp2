"use strict";

const SHADOW_CONTRACT_VERSION = "1.0.0";
const COMPARISON_STATES = Object.freeze(["MATCH", "COMPATIBLE_DIFFERENCE", "MATERIAL_DIFFERENCE", "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT", "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE", "NOT_COMPARABLE", "NO_PRODUCTION_ARTIFACT"]);
const COMPARISON_DIMENSIONS = Object.freeze(["targetSkill", "lessonObjective", "lessonPurpose", "teachingStrategy", "scaffoldingSupportLevel", "practiceRequirement", "assessmentRequirement", "generalizationRequirement", "accessibilityConstraints", "presentationMaturity", "acceptableModalities", "caregiverRole", "humanReviewRequirement", "executionEligibility"]);

module.exports = { SHADOW_CONTRACT_VERSION, COMPARISON_STATES, COMPARISON_DIMENSIONS };
