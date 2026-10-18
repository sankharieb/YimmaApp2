"use strict";

const CANDIDATE_CONTRACT_VERSION = "1.0.0";
const CANDIDATE_STATUS = "CANDIDATE_INACTIVE";
const COMPATIBILITY_MODES = Object.freeze(["NATIVE", "EXTENSION_REQUIRED", "UPSTREAM_ONLY", "UNSUPPORTED"]);
const REQUIRED_EXECUTION_FIELDS = Object.freeze([
  "learnerId", "targetSkillId", "objective", "lessonPurpose", "teachingStrategies",
  "lessonStructureIntent", "practicePlan", "assessmentPlan", "trialScaffolding",
  "accessibilityConstraints", "prerequisiteMode", "lessonExecutionAllowed",
]);

module.exports = { CANDIDATE_CONTRACT_VERSION, CANDIDATE_STATUS, COMPATIBILITY_MODES, REQUIRED_EXECUTION_FIELDS };
