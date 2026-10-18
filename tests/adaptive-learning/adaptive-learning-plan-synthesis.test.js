"use strict";

const assert = require("assert");
const { INSTRUCTIONAL_FUNCTIONS, EXPERIENCE_MODALITIES } = require("../../lib/adaptive-learning/constants");
const { synthesizeAdaptiveLearningPlan } = require("../../lib/adaptive-learning/planning/adaptiveLearningPlanSynthesizer");
const { buildPlanningScenarios } = require("../../lib/adaptive-learning/planning/planningFixtures");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const fixtures = buildPlanningScenarios();
const run = (name, patch = {}) => synthesizeAdaptiveLearningPlan({ ...fixtures[name], ...patch });
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, forbidden) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 assess-more-evidence plan", () => { const p = run("brushNew"); assert.equal(p.planPurpose, "ASSESSMENT_FOR_MORE_EVIDENCE"); assert.deepEqual(p.instructionalFunctions, ["PRACTICE", "CHECK"]); });
test("2 support-fade plan", () => { const p = run("brushFade"); assert.equal(p.planPurpose, "SUPPORT_FADE_TRIAL"); assert.equal(p.scaffoldingTrial.currentLevel, "VERBAL_PROMPT"); assert.equal(p.scaffoldingTrial.trialLevel, "MINIMAL_PROMPT"); });
test("3 restore-support plan", () => { const p = run("brushRegression"); assert.equal(p.planPurpose, "SUPPORT_RESTORE"); assert(p.instructionalFunctions.includes("MODEL")); assert(p.instructionalFunctions.includes("ADAPT")); });
test("4 prerequisite plan", () => { const p = run("algebraPrerequisite"); assert.equal(p.targetSkillId, "fraction_operations"); assert.equal(p.originalTargetSkillId, "orchestrator_algebra_prerequisite"); });
test("5 retrieval plan", () => { const p = run("additionRetrieval"); assert.equal(p.planPurpose, "RETRIEVAL_PRACTICE"); assert(p.instructionalFunctions.includes("INDEPENDENCE")); });
test("6 generalization plan", () => { const p = run("brushGeneralization"); assert.equal(p.generalizationPlan.included, true); assert.equal(p.generalizationPlan.plannedVariations.length, 1); });
test("7 maintenance plan", () => { const p = run("maintenance"); assert.equal(p.planPurpose, "MAINTENANCE_PRACTICE"); assert.deepEqual(p.instructionalFunctions, ["CHECK", "REINFORCE"]); });
test("8 human-review plan", () => { const p = run("humanReview"); assert.equal(p.planPurpose, "HUMAN_REVIEW"); assert.deepEqual(p.activitySequence, []); });
test("9 activity functions canonical", () => Object.keys(fixtures).forEach((name) => run(name).instructionalFunctions.forEach((item) => assert(INSTRUCTIONAL_FUNCTIONS.includes(item)))));
test("10 success evidence requirements", () => { const p = run("brushFade"); assert(p.successEvidenceNeeded.some((item) => item.promptLevel === "MINIMAL_PROMPT")); assert(!/lesson completed/i.test(JSON.stringify(p.successEvidenceNeeded))); });
test("11 failure evidence requirements", () => { const values = run("algebraMisconception").failureEvidenceNeeded.map((item) => item.signal); assert(values.includes("INCORRECT_RESPONSE")); assert(values.includes("UNCERTAINTY")); });
test("12 modality restriction", () => { Object.keys(fixtures).forEach((name) => { const p = run(name); assert.deepEqual(p.acceptableExperienceModalities, fixtures[name].recommendationBundle.teachingStrategyRecommendation.acceptableExperienceModalities); assert(p.acceptableExperienceModalities.every((item) => EXPERIENCE_MODALITIES.includes(item))); }); });
test("13 accessibility preservation", () => { const p = run("brushFade"); assert(p.accessibilityConstraints.some((x) => x.supportType === "AAC")); assert(p.accessibilityConstraints.some((x) => x.supportType === "VISUAL_SCHEDULE")); assert.equal(p.accessibilitySupportsPreserved, true); });
test("14 presentation maturity", () => { const p = run("relationship"); assert.equal(p.presentationConstraints.presentationMaturity, "MATURE_RELATIONSHIP_JUDGMENT"); assert.equal(p.presentationConstraints.audienceMaturityPreserved, true); });
test("15 no provider fields", () => assert.equal(hasKey(run("brushFade"), ["provider", "providerId", "providerRequest", "openai", "apiKey", "modelId"]), false));
test("16 no character selection", () => assert.equal(hasKey(run("brushFade"), ["character", "characterId", "mascot", "yimma"]), false));
test("17 no media generation", () => { const p = run("brushFade"); assert.equal(p.mediaGenerated, false); assert.equal(hasKey(p, ["generateMedia", "renderRequest", "sceneId"]), false); });
test("18 no mission creation", () => { const p = run("brushFade"); assert.equal(p.missionCreated, false); assert.equal(hasKey(p, ["createMissionNow", "missionId"]), false); });
test("19 no lesson creation", () => { const p = run("brushFade"); assert.equal(p.lessonCreated, false); assert.equal(hasKey(p, ["createLesson", "lessonBlueprint"]), false); });
test("20 prerequisite ambiguity fails closed", () => { const bundle = JSON.parse(JSON.stringify(fixtures.algebraPrerequisite.recommendationBundle)); bundle.learnerSkillState.prerequisiteState.suppliedStates.push({ skillId: "integer_operations", status: "MISSING" }); assert.throws(() => run("algebraPrerequisite", { recommendationBundle: bundle }), /AMBIGUOUS_PREREQUISITE_SELECTION/); });
test("21 brush new learner", () => { const p = run("brushNew"); assert.equal(p.activitySequence[0].instructionalFunction, "PRACTICE"); assert(!p.activitySequence.some((x) => x.instructionalFunction === "MODEL")); });
test("22 brush support fade", () => { const p = run("brushFade"); assert.equal(p.practicePlan.scaffoldingLevel, "MINIMAL_PROMPT"); assert(p.successEvidenceNeeded.some((x) => x.condition === "PERFORMANCE_AT_TRIAL_SUPPORT")); });
test("23 brush generalization", () => { const p = run("brushGeneralization"); assert.equal(p.generalizationPlan.plannedVariations[0].dimension, "materials"); assert.equal(p.generalizationPlan.changeCount, 1); });
test("24 brush regression", () => { const p = run("brushRegression"); assert.equal(p.planPurpose, "SUPPORT_RESTORE"); assert.equal(p.reinforcementPlan.masteryClaimForbidden, true); });
test("25 addition beginner", () => { const p = run("additionBeginner"); assert.equal(p.planPurpose, "GUIDED_PRACTICE"); assert.equal(p.primaryStrategy, "CONCRETE_EXAMPLE"); assert(p.acceptableExperienceModalities.includes("VISUAL_MANIPULATIVE")); });
test("26 addition retrieval", () => { const p = run("additionRetrieval"); assert.equal(p.assessmentPlan.objective, "Can the learner recall or respond without re-teaching?"); assert(p.successEvidenceNeeded.some((x) => x.condition === "RECALL_WITHOUT_RETEACHING")); });
test("27 algebra prerequisite", () => { const p = run("algebraPrerequisite"); assert.equal(p.planPurpose, "PREREQUISITE_REMEDIATION"); assert(p.activitySequence.every((x) => x.targetSkillId === "fraction_operations")); });
test("28 algebra misconception", () => { const p = run("algebraMisconception"); assert.equal(p.planPurpose, "GUIDED_PRACTICE"); assert.equal(p.primaryStrategy, "WORKED_EXAMPLE"); assert(p.supportingStrategies.includes("ERROR_CORRECTION")); assert(p.instructionalFunctions.includes("ADAPT")); assert(p.instructionalFunctions.includes("CHECK")); });
test("29 interview generalization", () => { const p = run("interviewGeneralization"); assert.equal(p.planPurpose, "GENERALIZATION_PRACTICE"); assert.equal(p.primaryStrategy, "ROLE_PLAY"); assert.equal(p.generalizationPlan.plannedVariations[0].dimension, "wording"); });
test("30 relationship scenario", () => { const p = run("relationship"); assert.equal(p.planPurpose, "HUMAN_REVIEW"); assert.equal(p.presentationConstraints.presentationMaturity, "MATURE_RELATIONSHIP_JUDGMENT"); assert(!p.acceptableExperienceModalities.includes("VISUAL_EPISODE")); });
test("31 maintenance", () => { const p = run("maintenance"); assert.equal(p.activitySequence.some((x) => x.instructionalFunction === "MODEL"), false); assert(p.successEvidenceNeeded.some((x) => x.typedTimeEvidenceRequired)); });
test("32 human review", () => { const p = run("humanReview"); assert.equal(p.requiresHumanReview, true); assert.equal(p.practicePlan.scaffoldingLevel, null); assert.equal(p.successEvidenceNeeded.length, 0); });
test("33 deterministic output", () => assert.deepStrictEqual(run("brushFade"), run("brushFade")));
test("34 recursive freeze", () => assert.equal(allFrozen(run("brushFade")), true));
test("35 traceability IDs", () => { const p = run("brushFade"); const b = fixtures.brushFade.recommendationBundle; assert.equal(p.traceability.recommendationBundleId, b.bundleId); assert.equal(p.traceability.learnerStateDerivationId, b.learnerSkillStateDerivationReport.derivationReportId); assert.equal(p.traceability.masteryRecommendationId, b.masteryRecommendation.recommendationId); });
test("36 no persistence", () => { const before = JSON.stringify(fixtures.brushFade); const p = run("brushFade"); assert.equal(JSON.stringify(fixtures.brushFade), before); assert.equal(p.persistencePerformed, false); assert.equal(p.productionActive, false); });
test("37 no production imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /mission-runtime|lesson-brain|development-brain|lesson-player|server[\\/]yimma-os-api/i.test(file)), false); });
test("38 no provider calls or imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /openai|provider-adapter|provider-manager/i.test(file)), false); });
test("39 source bundle remains authoritative", () => { const p = run("brushRegression"); assert.equal(p.nextStepCategory, fixtures.brushRegression.recommendationBundle.nextStepRecommendation.category); assert.equal(p.scaffoldingTrial.action, fixtures.brushRegression.recommendationBundle.scaffoldingRecommendation.action); });
test("40 explicit prerequisite selection", () => { const bundle = JSON.parse(JSON.stringify(fixtures.algebraPrerequisite.recommendationBundle)); bundle.learnerSkillState.prerequisiteState.suppliedStates.push({ skillId: "integer_operations", status: "MISSING" }); const p = run("algebraPrerequisite", { recommendationBundle: bundle, prerequisiteSelection: "integer_operations" }); assert.equal(p.targetSkillId, "integer_operations"); });
test("41 invalid prerequisite selection rejected", () => assert.throws(() => run("algebraPrerequisite", { prerequisiteSelection: "invented_prerequisite" }), /INVALID_PREREQUISITE_SELECTION/));
test("42 provider input contamination rejected", () => assert.throws(() => run("brushFade", { provider: "forbidden" }), /PLAN_INPUT_CONTAMINATION/));
test("43 production command input rejected", () => assert.throws(() => run("brushFade", { createLesson: true }), /PRODUCTION_ACTION_FIELD_FORBIDDEN/));
test("44 completion alone is never success", () => Object.keys(fixtures).forEach((name) => assert.equal(run(name).assessmentPlan.completionAloneIsSuccess, false)));

process.stdout.write(`Adaptive learning plan synthesis tests passed: ${passed}\n`);
