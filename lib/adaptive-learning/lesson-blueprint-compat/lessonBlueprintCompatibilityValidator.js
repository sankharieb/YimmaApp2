"use strict";

const { COMPATIBILITY_RULES } = require("./lessonBlueprintCompatibilityRules");
const { REQUIRED_EXECUTION_FIELDS } = require("./lessonBlueprintCompatibilityConstants");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; Object.entries(value).forEach(([key, child]) => { const next = `${path}.${key}`; visit(key, child, next); if (child && typeof child === "object") walk(child, visit, next); }); }

function validateCandidateInput(input) {
  const intent = input?.lessonIntent;
  if (!intent || intent.contractName !== "AdaptiveLessonIntent" || typeof intent.lessonIntentId !== "string") reject("INVALID_ADAPTIVE_LESSON_INTENT");
  if (!intent.targetSkillId || !intent.learnerId || !intent.lessonPurpose) reject("MISSING_REQUIRED_LESSON_INTENT_FIELD");
  if (!intent.trialScaffoldingLevel || intent.trialScaffoldingLevel.isTrial !== true || intent.trialScaffoldingLevel.stateChangeCommitted !== false) reject("INVALID_SCAFFOLDING_TRIAL");
  if (intent.productionActive !== false || intent.lessonBlueprintCreated !== false || intent.missionCreated !== false || intent.providerCallPerformed !== false || intent.persistencePerformed !== false) reject("ACTIVE_LESSON_INTENT_FORBIDDEN");
  const metadata = input.currentLessonBlueprintContractMetadata || {};
  const unsupported = metadata.unsupportedRequiredFields || [];
  if (!Array.isArray(unsupported) || unsupported.some((field) => !REQUIRED_EXECUTION_FIELDS.includes(field))) reject("INVALID_UNSUPPORTED_REQUIRED_FIELD");
  walk(input, (key, value, path) => {
    if (/^(provider|providerId|providerRequest|openai|apiKey|model|modelId|prompt|image|video|scene|sceneId|camera|asset|referenceImage|renderRequest|character|characterId|mascot|yimma|helper)$/i.test(key)) reject("BLUEPRINT_COMPAT_INPUT_CONTAMINATION", path);
    if (/^(createMission|runMission|generateLesson|savePlan|scheduleLesson|updateLearner|updateMastery|callProvider|createLessonBlueprint)$/i.test(key) && value != null) reject("PRODUCTION_COMMAND_FORBIDDEN", path);
  });
  return { intent, unsupportedRequiredFields: unsupported };
}

function validateCandidatePreservation(candidate, intent) {
  if (candidate.targetSkillId !== intent.targetSkillId) reject("TARGET_SKILL_LOST");
  if (candidate.lessonExecutionAllowed !== intent.lessonExecutionAllowed) reject("SOURCE_EXECUTION_GATE_LOST");
  if (intent.lessonExecutionAllowed === false && candidate.candidateExecutionAllowed !== false) reject("NON_EXECUTABLE_INTENT_ESCALATED");
  if (JSON.stringify(candidate.trialScaffolding) !== JSON.stringify({ ...intent.trialScaffoldingLevel, commitOnLessonCreation: false })) reject("TRIAL_SCAFFOLDING_LOST");
  if (JSON.stringify(candidate.generalizationPlan) !== JSON.stringify(intent.generalizationIntent)) reject("GENERALIZATION_VARIATION_ALTERED");
  if (JSON.stringify(candidate.accessibilityConstraints) !== JSON.stringify(intent.accessibilityConstraints)) reject("ACCESSIBILITY_CONSTRAINTS_LOST");
  const mapped = new Set(COMPATIBILITY_RULES.map((row) => row.candidateField));
  if (Object.keys(candidate).some((field) => !mapped.has(field))) reject("UNCLASSIFIED_CANDIDATE_FIELD");
  return candidate;
}

module.exports = { validateCandidateInput, validateCandidatePreservation };
