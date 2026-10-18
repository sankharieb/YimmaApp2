"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  COMPATIBILITY_MODES,
  createAdaptiveLessonBlueprintCandidate,
  buildLessonBlueprintCompatibilityScenarios,
} = require("../../lib/adaptive-learning/lesson-blueprint-compat");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const scenarios = buildLessonBlueprintCompatibilityScenarios();
const run = (name, extra = {}) => createAdaptiveLessonBlueprintCandidate({ ...scenarios[name], ...extra });
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, forbidden) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 direct-field mapping", () => { const c = run("brushFade"); const i = scenarios.brushFade.lessonIntent; assert.equal(c.learnerId, i.learnerId); assert.equal(c.targetSkillId, i.targetSkillId); assert.equal(c.objective.targetOutcome, i.targetOutcome); });
test("2 extension-field mapping", () => { const c = run("brushFade"); const extensions = c.compatibilityReport.fields.filter((x) => x.mode === "EXTENSION_REQUIRED").map((x) => x.candidateField); assert(extensions.includes("trialScaffolding")); assert(extensions.includes("accessibilityConstraints")); });
test("3 upstream-only handling", () => { const c = run("brushFade"); const upstream = c.compatibilityReport.fields.filter((x) => x.mode === "UPSTREAM_ONLY").map((x) => x.candidateField); assert(upstream.includes("sourceLessonIntentId")); assert.equal(c.upstreamMetadataRef.fullAdaptiveReasoningEmbedded, false); });
test("4 unsupported required field blocking", () => { const c = run("brushFade", { currentLessonBlueprintContractMetadata: { unsupportedRequiredFields: ["assessmentPlan"] } }); assert.equal(c.candidateExecutionAllowed, false); assert.deepStrictEqual(c.compatibilityReport.unsupportedRequiredFields, ["assessmentPlan"]); });
test("5 trial scaffolding preserved", () => { const c = run("brushFade"); const i = scenarios.brushFade.lessonIntent; assert.equal(c.trialScaffolding.currentLevel, i.trialScaffoldingLevel.currentLevel); assert.equal(c.trialScaffolding.trialLevel, i.trialScaffoldingLevel.trialLevel); assert.equal(c.trialScaffolding.isTrial, true); });
test("6 no committed scaffolding mutation", () => { const c = run("brushFade"); assert.equal(c.trialScaffolding.stateChangeCommitted, false); assert.equal(c.trialScaffolding.commitOnLessonCreation, false); });
test("7 typed generalization preserved", () => { const c = run("brushGeneralization"); assert.deepStrictEqual(c.generalizationPlan, scenarios.brushGeneralization.lessonIntent.generalizationIntent); assert.equal(c.generalizationPlan.variationCount, 1); });
test("8 accessibility preserved", () => assert.deepStrictEqual(run("brushFade").accessibilityConstraints, scenarios.brushFade.lessonIntent.accessibilityConstraints));
test("9 presentation maturity preserved", () => assert.deepStrictEqual(run("interview").presentationConstraints, scenarios.interview.lessonIntent.presentationConstraints));
test("10 modality preservation", () => assert.deepStrictEqual(run("additionBeginner").acceptableExperienceModalities, scenarios.additionBeginner.lessonIntent.acceptableExperienceModalities));
test("11 practice mapping", () => { const c = run("brushFade"); assert.deepStrictEqual(c.practicePlan, scenarios.brushFade.lessonIntent.practiceIntent); assert.equal(c.lessonStructureIntent.meaningfulLearnerResponseRequired, true); });
test("12 assessment mapping", () => { const c = run("brushNew"); assert.deepStrictEqual(c.assessmentPlan, scenarios.brushNew.lessonIntent.assessmentIntent); assert.equal(c.assessmentPlan.completionAloneIsSuccess, false); });
test("13 reinforcement mapping", () => assert.deepStrictEqual(run("maintenance").reinforcementPlan, scenarios.maintenance.lessonIntent.reinforcementIntent));
test("14 adaptation-signal mapping", () => { const signals = run("brushFade").adaptationSignalsToObserve; assert.equal(signals.find((x) => x.signal === "NO_RESPONSE").nativeTriggerType, "no_response"); assert.equal(signals.find((x) => x.signal === "INCORRECT_RESPONSE").compatibilityMode, "EXTENSION_REQUIRED"); });
test("15 caregiver-role mapping", () => { const role = run("brushFade").caregiverRoleIntent; assert.equal(role.required, false); assert.deepStrictEqual(role.responsibilities, []); });
test("16 prerequisite mapping", () => { const c = run("algebraPrerequisite"); assert.equal(c.targetSkillId, "fraction_operations"); assert.equal(c.originalTargetSkillId, "orchestrator_algebra_prerequisite"); assert.equal(c.prerequisiteMode.originalTargetBlockedForThisIntent, true); });
test("17 non-executable intent remains non-executable", () => { const c = run("brushRegression"); assert.equal(scenarios.brushRegression.lessonIntent.lessonExecutionAllowed, false); assert.equal(c.candidateExecutionAllowed, false); });
test("18 human-review block", () => { const c = run("humanReview"); assert.equal(c.requiresHumanReview, true); assert.equal(c.candidateExecutionAllowed, false); assert(c.reviewReasons.length > 0); });
test("19 provider contamination rejection", () => assert.throws(() => createAdaptiveLessonBlueprintCandidate({ ...scenarios.brushFade, provider: "forbidden" }), /BLUEPRINT_COMPAT_INPUT_CONTAMINATION/));
test("20 character contamination rejection", () => assert.throws(() => createAdaptiveLessonBlueprintCandidate({ ...scenarios.brushFade, character: "forbidden" }), /BLUEPRINT_COMPAT_INPUT_CONTAMINATION/));
test("21 scene contamination rejection", () => assert.throws(() => createAdaptiveLessonBlueprintCandidate({ ...scenarios.brushFade, scene: {} }), /BLUEPRINT_COMPAT_INPUT_CONTAMINATION/));
test("22 no production lesson creation", () => { const c = run("brushFade"); assert.equal(c.lessonBlueprintCreated, false); assert.equal(c.contractName, "AdaptiveLessonBlueprintCandidate"); assert.equal(hasKey(c, ["lessonBlueprintId", "lessonId", "sceneRequirements", "episodeBeatPlan"]), false); });
test("23 brush fade fixture", () => { const c = run("brushFade"); assert.equal(c.lessonPurpose, "LOWER_SUPPORT_TRIAL"); assert.equal(c.trialScaffolding.trialLevel, "MINIMAL_PROMPT"); assert.equal(c.candidateExecutionAllowed, true); });
test("24 brush new learner fixture", () => { const c = run("brushNew"); assert.equal(c.lessonPurpose, "OBSERVABLE_PERFORMANCE_ASSESSMENT"); assert.equal(c.practicePlan.learnerResponseRequired, true); assert.equal(c.lessonStructureIntent.passiveExposureOnlyForbidden, true); });
test("25 brush generalization fixture", () => { const c = run("brushGeneralization"); assert.equal(c.generalizationPlan.plannedVariations[0].dimension, "materials"); assert.equal(c.generalizationPlan.addDownstreamVariationsAllowed, false); });
test("26 brush regression fixture", () => { const c = run("brushRegression"); assert.equal(c.lessonPurpose, "RESTORED_SUPPORT_PRACTICE"); assert.equal(c.candidateExecutionAllowed, false); assert(c.instructionalFunctions.includes("MODEL")); });
test("27 addition beginner fixture", () => { const c = run("additionBeginner"); assert.equal(c.primaryStrategy, "CONCRETE_EXAMPLE"); assert(c.supportingStrategies.includes("GUIDED_PRACTICE")); assert(c.acceptableExperienceModalities.includes("VISUAL_MANIPULATIVE")); });
test("28 addition retrieval fixture", () => { const c = run("additionRetrieval"); assert.equal(c.lessonPurpose, "RETRIEVAL_CHECK"); assert.equal(c.assessmentPlan.independentResponseRequired, true); assert.equal(c.practicePlan.fullReteachingRequired, false); });
test("29 algebra prerequisite fixture", () => { const c = run("algebraPrerequisite"); assert.equal(c.targetSkillId, "fraction_operations"); assert.equal(c.candidateExecutionAllowed, false); });
test("30 algebra misconception fixture", () => { const c = run("algebraMisconception"); assert.equal(c.primaryStrategy, "WORKED_EXAMPLE"); assert(c.supportingStrategies.includes("ERROR_CORRECTION")); assert(c.instructionalFunctions.includes("CHECK")); });
test("31 interview fixture", () => { const c = run("interview"); assert.equal(c.primaryStrategy, "ROLE_PLAY"); assert.equal(c.presentationConstraints.presentationMaturity, "VOCATIONAL_ADULT_APPROPRIATE"); assert.equal(c.generalizationPlan.variationCount, 1); });
test("32 relationship fixture", () => { const c = run("relationship"); assert.equal(c.candidateExecutionAllowed, false); assert.equal(c.presentationConstraints.presentationMaturity, "MATURE_RELATIONSHIP_JUDGMENT"); assert.equal(hasKey(c, ["scene", "sceneId", "rolePlayExecution"]), false); });
test("33 maintenance fixture", () => { const c = run("maintenance"); assert.equal(c.lessonPurpose, "MAINTENANCE_CHECK"); assert.equal(c.instructionalFunctions.includes("MODEL"), false); });
test("34 human-review fixture", () => { const c = run("humanReview"); assert.equal(c.candidateStatus, "CANDIDATE_INACTIVE"); assert.equal(c.lessonBlueprintCreated, false); assert.equal(c.candidateExecutionAllowed, false); });
test("35 deterministic candidate", () => assert.deepStrictEqual(run("brushFade"), run("brushFade")));
test("36 recursive freeze", () => assert.equal(allFrozen(run("brushFade")), true));
test("37 no persistence", () => { const before = JSON.stringify(scenarios.brushFade); const c = run("brushFade"); assert.equal(JSON.stringify(scenarios.brushFade), before); assert.equal(c.persistencePerformed, false); assert.equal(c.productionActive, false); });
test("38 no production imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /lesson-brain|mission-runtime|lesson-player|pipelineOrchestrator|server[\\/]yimma-os-api/i.test(file)), false); });
test("39 no provider calls or imports", () => { const c = run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /openai|provider-adapter|provider-manager/i.test(file)), false); assert.equal(c.providerCallPerformed, false); });
test("40 compatibility modes complete", () => { const modes = new Set(run("brushFade").compatibilityReport.fields.map((x) => x.mode)); assert(["NATIVE", "EXTENSION_REQUIRED", "UPSTREAM_ONLY"].every((mode) => modes.has(mode))); assert(COMPATIBILITY_MODES.includes("UNSUPPORTED")); });
test("41 all candidate fields classified", () => { const c = run("brushFade"); const mapped = new Set(c.compatibilityReport.fields.map((x) => x.candidateField)); assert(Object.keys(c).every((field) => mapped.has(field))); });
test("42 source execution gate cannot widen", () => ["brushRegression", "algebraPrerequisite", "relationship", "humanReview"].forEach((name) => assert.equal(run(name).candidateExecutionAllowed, false)));
test("43 production command rejected", () => assert.throws(() => createAdaptiveLessonBlueprintCandidate({ ...scenarios.brushFade, createLessonBlueprint: true }), /PRODUCTION_COMMAND_FORBIDDEN/));
test("44 unknown unsupported field rejected", () => assert.throws(() => run("brushFade", { currentLessonBlueprintContractMetadata: { unsupportedRequiredFields: ["inventedField"] } }), /INVALID_UNSUPPORTED_REQUIRED_FIELD/));
test("45 adapter source has no production dependency", () => { const dir = path.resolve(__dirname, "../../lib/adaptive-learning/lesson-blueprint-compat"); const source = fs.readdirSync(dir).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(dir, name), "utf8")).join("\n"); assert(!/require\(["'][^"']*(lesson-brain|mission-runtime|lesson-player|provider|openai|pipeline|server)[^"']*["']\)/i.test(source)); });
test("46 no provider media or casting fields", () => assert.equal(hasKey(run("brushFade"), ["provider", "model", "prompt", "image", "video", "camera", "asset", "character", "mascot", "helper"]), false));
test("47 compatibility can only narrow eligibility", () => { assert.equal(run("brushFade").candidateExecutionAllowed, true); assert.equal(run("brushFade", { currentLessonBlueprintContractMetadata: { unsupportedRequiredFields: ["trialScaffolding"] } }).candidateExecutionAllowed, false); });

process.stdout.write(`Adaptive lesson blueprint compatibility tests passed: ${passed}\n`);
