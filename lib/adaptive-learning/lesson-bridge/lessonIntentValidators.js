"use strict";

const { validateLearningGoal, assertValidContract } = require("../validators");
const { PLAN_PURPOSE_TO_LESSON_PURPOSE } = require("./lessonIntentConstants");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; Object.entries(value).forEach(([key, child]) => { const next = `${path}.${key}`; visit(key, child, next); if (child && typeof child === "object") walk(child, visit, next); }); }
function validateLessonIntentInput(input) {
  const plan = input?.adaptiveLearningPlan;
  if (!plan || plan.contractName !== "AdaptiveLearningPlan" || typeof plan.planId !== "string" || !input.learningGoal) reject("INVALID_LESSON_INTENT_INPUT");
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (plan.productionActive !== false || plan.missionCreated !== false || plan.lessonCreated !== false || plan.mediaGenerated !== false || plan.persistencePerformed !== false) reject("ACTIVE_ADAPTIVE_PLAN_FORBIDDEN");
  if (plan.learnerId !== input.learningGoal.learnerId || plan.learningGoalId !== input.learningGoal.learningGoalId) reject("CROSS_IDENTITY_LESSON_INTENT_INPUT");
  if (!PLAN_PURPOSE_TO_LESSON_PURPOSE[plan.planPurpose]) reject("INVALID_ADAPTIVE_PLAN_PURPOSE");
  if (typeof plan.targetSkillId !== "string" || !plan.targetSkillId) reject("MISSING_LESSON_TARGET");
  walk(input, (key, value, path) => {
    if (/^(provider|providerId|providerRequest|openai|apiKey|model|modelId|prompt|image|video|scene|sceneId|camera|asset|referenceImage|renderRequest|character|characterId|mascot|yimma|helper)$/i.test(key)) reject("LESSON_INTENT_INPUT_CONTAMINATION", path);
    if (/^(createMission|runMission|generateLesson|savePlan|scheduleLesson|updateLearner|updateMastery|callProvider)$/i.test(key) && value != null) reject("PRODUCTION_COMMAND_FORBIDDEN", path);
  });
  return plan;
}

module.exports = { validateLessonIntentInput };
