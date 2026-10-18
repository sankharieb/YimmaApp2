"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  COMPATIBILITY_CLASSES,
  createAdaptiveLessonIntent,
  getLessonBlueprintCompatibilityMapping,
  buildLessonIntentScenarios,
} = require("../../lib/adaptive-learning/lesson-bridge");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const scenarios = buildLessonIntentScenarios();
const run = (name, extra = {}) => createAdaptiveLessonIntent({ ...scenarios[name], ...extra });
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, forbidden) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 plan-to-intent mapping", () => { const i = run("additionBeginner"); assert.equal(i.contractName, "AdaptiveLessonIntent"); assert.equal(i.sourceAdaptiveLearningPlanId, scenarios.additionBeginner.adaptiveLearningPlan.planId); });
test("2 support-fade mapping", () => { const i = run("brushFade"); assert.equal(i.lessonPurpose, "LOWER_SUPPORT_TRIAL"); assert.equal(i.practiceIntent.fullReteachingRequired, false); });
test("3 restore mapping", () => { const i = run("brushRegression"); assert.equal(i.lessonPurpose, "RESTORED_SUPPORT_PRACTICE"); assert(i.instructionalFunctions.includes("MODEL")); assert(i.instructionalFunctions.includes("PRACTICE")); });
test("4 prerequisite mapping", () => { const i = run("algebraPrerequisite"); assert.equal(i.targetSkillId, "fraction_operations"); assert.equal(i.originalTargetSkillId, "orchestrator_algebra_prerequisite"); assert.equal(i.prerequisiteMode.originalTargetBlockedForThisIntent, true); });
test("5 retrieval mapping", () => { const i = run("additionRetrieval"); assert.equal(i.lessonPurpose, "RETRIEVAL_CHECK"); assert.equal(i.assessmentIntent.independentResponseRequired, true); });
test("6 generalization mapping", () => { const i = run("brushGeneralization"); assert.equal(i.generalizationIntent.variationCount, 1); assert.equal(i.generalizationIntent.plannedVariations[0].dimension, "materials"); assert.equal(i.generalizationIntent.addDownstreamVariationsAllowed, false); });
test("7 maintenance mapping", () => { const i = run("maintenance"); assert.equal(i.lessonPurpose, "MAINTENANCE_CHECK"); assert.equal(i.practiceIntent.fullReteachingRequired, false); });
test("8 assess-more-evidence mapping", () => { const i = run("brushNew"); assert.equal(i.lessonPurpose, "OBSERVABLE_PERFORMANCE_ASSESSMENT"); assert.equal(i.practiceIntent.passiveExposureOnlyForbidden, true); });
test("9 human-review blocking", () => { const i = run("humanReview"); assert.equal(i.requiresHumanReview, true); assert.equal(i.lessonExecutionAllowed, false); });
test("10 lessonExecutionAllowed", () => { assert.equal(run("brushFade").lessonExecutionAllowed, true); assert.equal(run("relationship").lessonExecutionAllowed, false); });
test("11 accessibility preservation", () => assert.deepStrictEqual(run("brushFade").accessibilityConstraints, scenarios.brushFade.adaptiveLearningPlan.accessibilityConstraints));
test("12 presentation maturity preservation", () => assert.deepStrictEqual(run("interview").presentationConstraints, scenarios.interview.adaptiveLearningPlan.presentationConstraints));
test("13 exact scaffolding-trial preservation", () => { const p = scenarios.brushFade.adaptiveLearningPlan; const i = run("brushFade"); assert.equal(i.trialScaffoldingLevel.currentLevel, p.scaffoldingTrial.currentLevel); assert.equal(i.trialScaffoldingLevel.trialLevel, p.scaffoldingTrial.trialLevel); assert.equal(i.trialScaffoldingLevel.isTrial, true); assert.equal(i.trialScaffoldingLevel.stateChangeCommitted, false); });
test("14 evidence requirements preserved", () => assert.deepStrictEqual(run("brushFade").evidenceToCollect, scenarios.brushFade.adaptiveLearningPlan.successEvidenceNeeded));
test("15 difficulty signals preserved", () => assert.deepStrictEqual(run("algebraMisconception").difficultySignalsToObserve, scenarios.algebraMisconception.adaptiveLearningPlan.failureEvidenceNeeded));
test("16 modality constraints preserved", () => assert.deepStrictEqual(run("additionBeginner").acceptableExperienceModalities, scenarios.additionBeginner.adaptiveLearningPlan.acceptableExperienceModalities));
test("17 no provider fields", () => assert.equal(hasKey(run("brushFade"), ["provider", "providerId", "providerRequest", "openai", "apiKey", "model", "modelId"]), false));
test("18 no character fields", () => assert.equal(hasKey(run("brushFade"), ["character", "characterId", "mascot", "yimma", "helper"]), false));
test("19 no scene fields", () => assert.equal(hasKey(run("brushFade"), ["scene", "sceneId", "camera", "asset", "referenceImage", "renderRequest"]), false));
test("20 no mission creation", () => assert.equal(run("brushFade").missionCreated, false));
test("21 no lesson creation", () => assert.equal(run("brushFade").lessonBlueprintCreated, false));
test("22 current LessonBlueprint compatibility report", () => { const map = getLessonBlueprintCompatibilityMapping(); const fields = Object.keys(run("brushFade")); assert(fields.every((field) => map.some((row) => row.intentField === field))); assert(map.every((row) => COMPATIBILITY_CLASSES.includes(row.classification))); });
test("23 brush fade fixture", () => { const i = run("brushFade"); assert.equal(i.trialScaffoldingLevel.trialLevel, "MINIMAL_PROMPT"); assert.equal(i.practiceIntent.learnerResponseRequired, true); });
test("24 brush new learner fixture", () => { const i = run("brushNew"); assert.equal(i.lessonExecutionAllowed, true); assert.equal(i.assessmentIntent.completionAloneIsSuccess, false); });
test("25 brush context-bound fixture", () => { const i = run("brushGeneralization"); assert.equal(i.targetSkillId, scenarios.brushGeneralization.adaptiveLearningPlan.targetSkillId); assert.equal(i.generalizationIntent.holdOtherVariablesStable, true); });
test("26 brush regression fixture", () => { const i = run("brushRegression"); assert.equal(i.trialScaffoldingLevel.action, "RESTORE"); assert.equal(i.lessonExecutionAllowed, false); assert(i.reviewReasons.includes("REGRESSION_PRESENT")); });
test("27 addition beginner fixture", () => { const i = run("additionBeginner"); assert.equal(i.primaryStrategy, "CONCRETE_EXAMPLE"); assert(i.supportingStrategies.includes("VISUAL_EXPLANATION")); assert.equal(i.practiceIntent.learnerResponseRequired, true); });
test("28 addition retrieval fixture", () => { const i = run("additionRetrieval"); assert.equal(i.practiceIntent.fullReteachingRequired, false); assert.equal(i.assessmentIntent.independentResponseRequired, true); });
test("29 algebra prerequisite fixture", () => { const i = run("algebraPrerequisite"); assert.equal(i.prerequisiteMode.selectedPrerequisiteSkillId, "fraction_operations"); assert.equal(i.lessonExecutionAllowed, false); });
test("30 algebra misconception fixture", () => { const i = run("algebraMisconception"); assert.equal(i.primaryStrategy, "WORKED_EXAMPLE"); assert(i.supportingStrategies.includes("ERROR_CORRECTION")); assert(i.instructionalFunctions.includes("CHECK")); });
test("31 interview fixture", () => { const i = run("interview"); assert.equal(i.primaryStrategy, "ROLE_PLAY"); assert.equal(i.generalizationIntent.variationCount, 1); assert.equal(i.presentationConstraints.presentationMaturity, "VOCATIONAL_ADULT_APPROPRIATE"); });
test("32 relationship fixture", () => { const i = run("relationship"); assert.equal(i.lessonExecutionAllowed, false); assert.equal(i.lessonPurpose, "HUMAN_REVIEW_GATE"); });
test("33 maintenance fixture", () => { const i = run("maintenance"); assert.deepStrictEqual(i.instructionalFunctions, ["CHECK", "REINFORCE"]); assert.equal(i.practiceIntent.fullReteachingRequired, false); });
test("34 human-review fixture", () => { const i = run("humanReview"); assert.equal(i.practiceIntent.learnerResponseRequired, false); assert.equal(i.practiceIntent.activityRequirements.length, 0); assert(i.reviewReasons.length > 0); });
test("35 deterministic output", () => assert.deepStrictEqual(run("brushFade"), run("brushFade")));
test("36 recursive freeze", () => assert.equal(allFrozen(run("brushFade")), true));
test("37 no persistence", () => { const before = JSON.stringify(scenarios.brushFade); const i = run("brushFade"); assert.equal(JSON.stringify(scenarios.brushFade), before); assert.equal(i.persistencePerformed, false); });
test("38 no production imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /mission-runtime|lesson-brain|lesson-player|pipelineOrchestrator|server[\\/]yimma-os-api/i.test(file)), false); });
test("39 no provider calls or imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /openai|provider-adapter|provider-manager/i.test(file)), false); assert.equal(run("brushFade").providerCallPerformed, false); });
test("40 unsafe legacy mapping fails closed", () => { const i = run("brushFade", { compatibilityContext: { unsafeLegacyMapping: true } }); assert.equal(i.lessonExecutionAllowed, false); assert(i.blockingConditions.includes("UNSAFE_LEGACY_MAPPING")); });
test("41 unresolved learner state fails closed", () => assert.equal(run("brushFade", { compatibilityContext: { requiredLearnerStateResolved: false } }).lessonExecutionAllowed, false));
test("42 unresolved accessibility classification fails closed", () => assert.equal(run("brushFade", { compatibilityContext: { accessibilityClassificationUnresolved: true } }).lessonExecutionAllowed, false));
test("43 provider contamination rejected", () => assert.throws(() => createAdaptiveLessonIntent({ ...scenarios.brushFade, provider: "forbidden" }), /LESSON_INTENT_INPUT_CONTAMINATION/));
test("44 prompt contamination rejected", () => assert.throws(() => createAdaptiveLessonIntent({ ...scenarios.brushFade, prompt: "forbidden" }), /LESSON_INTENT_INPUT_CONTAMINATION/));
test("45 production command rejected", () => assert.throws(() => createAdaptiveLessonIntent({ ...scenarios.brushFade, generateLesson: true }), /PRODUCTION_COMMAND_FORBIDDEN/));
test("46 compatibility classifications all represented", () => { const values = new Set(getLessonBlueprintCompatibilityMapping().map((row) => row.classification)); assert.deepStrictEqual([...values].sort(), [...COMPATIBILITY_CLASSES].sort()); });
test("47 bridge source has no production dependency", () => { const dir = path.resolve(__dirname, "../../lib/adaptive-learning/lesson-bridge"); const source = fs.readdirSync(dir).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(dir, name), "utf8")).join("\n"); assert(!/require\(["'][^"']*(mission-runtime|lesson-brain|lesson-player|provider|openai|pipeline)[^"']*["']\)/i.test(source)); });

process.stdout.write(`Adaptive plan-to-lesson intent bridge tests passed: ${passed}\n`);
