"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  runShadowAdaptiveLessonPipeline,
  validateShadowSemanticPreservation,
  normalizeProductionLessonForShadowComparison,
  compareShadowToProduction,
  buildShadowAdaptiveLessonScenarios,
} = require("../../lib/adaptive-learning/shadow");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const scenarios = buildShadowAdaptiveLessonScenarios();
const run = (name, patch = {}) => runShadowAdaptiveLessonPipeline({ ...scenarios[name], ...patch });
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function dimension(result, name) { return result.comparisonReport.dimensions.find((item) => item.dimension === name); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }

test("1 full adaptive chain executes", () => { const r = run("brushFade"); assert(r.adaptiveRecommendationBundle.bundleId); assert(r.adaptiveLearningPlan.planId); assert(r.adaptiveLessonIntent.lessonIntentId); assert(r.adaptiveLessonBlueprintCandidate.candidateId); assert(r.comparisonReport.comparisonReportId); });
test("2 evidence to candidate end-to-end", () => { const r = run("brushFade"); assert.deepStrictEqual(r.adaptiveRecommendationBundle.inputEvidenceIds, scenarios.brushFade.evidence.map((x) => x.evidenceId)); assert.equal(r.adaptiveLessonBlueprintCandidate.sourceAdaptiveLearningPlanId, r.adaptiveLearningPlan.planId); });
test("3 execution order preserved", () => { const r = run("brushFade"); assert.deepStrictEqual(r.executionTrace.map((x) => x.order), [1,2,3,4,5,6,7,8,9,10,11,12]); assert.deepStrictEqual(r.executionTrace.slice(-4).map((x) => x.stage), ["ADAPTIVE_PLAN_SYNTHESIS", "LESSON_INTENT_BRIDGE", "BLUEPRINT_COMPATIBILITY", "SHADOW_COMPARISON"]); });
test("4 candidate identity trace preserved", () => { const r = run("brushFade"); assert.equal(r.executionTrace[10].outputArtifactId, r.adaptiveLessonBlueprintCandidate.candidateId); assert.equal(r.adaptiveLessonBlueprintCandidate.sourceLessonIntentId, r.adaptiveLessonIntent.lessonIntentId); });
test("5 optional production artifact", () => assert.equal(run("additionBeginner").comparisonReport.productionArtifactSupplied, true));
test("6 no-production-artifact result", () => { const r = run("additionBeginner", { comparisonProductionArtifact: undefined }); assert.equal(r.comparisonReport.overallClassification, "NO_PRODUCTION_ARTIFACT"); assert(r.warnings.includes("NO_PRODUCTION_ARTIFACT_SUPPLIED")); });
test("7 production normalizer", () => { const n = normalizeProductionLessonForShadowComparison({ contractName: "LessonBlueprint", childId: "ignored", targetSkillId: "skill", objective: { todaysGoal: "goal" }, teachingStrategy: { primaryStrategyId: "MODELING", secondaryStrategyIds: ["GUIDED_PRACTICE"] }, practicePlan: { scaffoldingLevel: "VERBAL_PROMPT" } }); assert.equal(n.targetSkillId, "skill"); assert.equal(n.targetOutcome, "goal"); assert.equal(n.primaryStrategy, "MODELING"); assert.deepStrictEqual(n.supportingStrategies, ["GUIDED_PRACTICE"]); });
test("8 equivalent fields equal MATCH", () => { const base = run("additionBeginner", { comparisonProductionArtifact: undefined }); const report = compareShadowToProduction(base.adaptiveLessonBlueprintCandidate, base.adaptiveLessonBlueprintCandidate); assert(report.dimensions.every((x) => x.classification === "MATCH")); assert.equal(report.overallClassification, "MATCH"); });
test("9 compatible difference", () => { const base = run("additionBeginner", { comparisonProductionArtifact: undefined }); const artifact = clone(base.adaptiveLessonBlueprintCandidate); artifact.supportingStrategies = artifact.supportingStrategies.slice(0, 1); const report = compareShadowToProduction(base.adaptiveLessonBlueprintCandidate, artifact); assert.equal(report.dimensions.find((x) => x.dimension === "teachingStrategy").classification, "COMPATIBLE_DIFFERENCE"); });
test("10 material difference", () => assert.equal(dimension(run("algebraPrerequisite"), "targetSkill").classification, "MATERIAL_DIFFERENCE"));
test("11 missing adaptive requirement", () => assert.equal(dimension(run("brushContext"), "generalizationRequirement").classification, "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT"));
test("12 adaptive blocked vs production executable", () => assert.equal(run("relationship").comparisonReport.overallClassification, "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE"));
test("13 support-level comparison", () => { const d = dimension(run("brushFade"), "scaffoldingSupportLevel"); assert.equal(d.adaptiveValue, "MINIMAL_PROMPT"); assert.equal(d.productionValue, "VERBAL_PROMPT"); assert.equal(d.classification, "MATERIAL_DIFFERENCE"); });
test("14 strategy comparison", () => assert.equal(dimension(run("algebraMisconception"), "teachingStrategy").classification, "MATERIAL_DIFFERENCE"));
test("15 prerequisite target comparison", () => { const d = dimension(run("algebraPrerequisite"), "targetSkill"); assert.equal(d.adaptiveValue, "fraction_operations"); assert.equal(d.productionValue, "orchestrator_algebra_prerequisite"); });
test("16 generalization comparison", () => { const d = dimension(run("brushContext"), "generalizationRequirement"); assert.equal(d.adaptiveValue.variations.length, 1); assert.equal(d.productionValue.included, false); });
test("17 accessibility comparison", () => assert.equal(dimension(run("brushNew"), "accessibilityConstraints").classification, "MATCH"));
test("18 maturity comparison", () => assert.equal(dimension(run("relationship"), "presentationMaturity").classification, "MATERIAL_DIFFERENCE"));
test("19 modality comparison", () => assert.equal(dimension(run("interview"), "acceptableModalities").classification, "MATERIAL_DIFFERENCE"));
test("20 human-review comparison", () => assert.equal(dimension(run("relationship"), "humanReviewRequirement").classification, "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE"));
test("21 cross-learner failure", () => assert.throws(() => run("brushFade", { learnerId: "wrong_learner" }), /CROSS_LEARNER_ORCHESTRATOR_INPUT/));
test("22 cross-skill failure", () => assert.throws(() => run("brushFade", { skillId: "wrong_skill" }), /CROSS_SKILL_ORCHESTRATOR_INPUT/));
test("23 accessibility-loss failure", () => { const r = run("brushFade"); const candidate = clone(r.adaptiveLessonBlueprintCandidate); candidate.accessibilityConstraints = []; assert.throws(() => validateShadowSemanticPreservation(r.adaptiveRecommendationBundle, r.adaptiveLearningPlan, r.adaptiveLessonIntent, candidate), /SHADOW_ACCESSIBILITY_LOSS/); });
test("24 generalization-loss failure", () => { const r = run("brushContext"); const candidate = clone(r.adaptiveLessonBlueprintCandidate); candidate.generalizationPlan.plannedVariations = []; assert.throws(() => validateShadowSemanticPreservation(r.adaptiveRecommendationBundle, r.adaptiveLearningPlan, r.adaptiveLessonIntent, candidate), /SHADOW_GENERALIZATION_LOSS/); });
test("25 review-gate-loss failure", () => { const r = run("relationship"); const candidate = clone(r.adaptiveLessonBlueprintCandidate); candidate.requiresHumanReview = false; candidate.candidateExecutionAllowed = true; assert.throws(() => validateShadowSemanticPreservation(r.adaptiveRecommendationBundle, r.adaptiveLearningPlan, r.adaptiveLessonIntent, candidate), /SHADOW_REVIEW_GATE_LOSS/); });
test("26 brush-new fixture", () => { const r = run("brushNew"); assert.equal(r.adaptiveLearningPlan.planPurpose, "ASSESSMENT_FOR_MORE_EVIDENCE"); assert.equal(dimension(r, "practiceRequirement").classification, "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT"); assert.equal(r.productionInfluence, false); });
test("27 brush-fade fixture", () => { const r = run("brushFade"); assert.equal(r.adaptiveLessonIntent.trialScaffoldingLevel.trialLevel, "MINIMAL_PROMPT"); assert.equal(dimension(r, "scaffoldingSupportLevel").classification, "MATERIAL_DIFFERENCE"); });
test("28 brush-context fixture", () => { const r = run("brushContext"); assert.equal(r.adaptiveLearningPlan.generalizationPlan.plannedVariations.length, 1); assert.equal(dimension(r, "generalizationRequirement").classification, "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT"); });
test("29 brush-regression fixture", () => { const r = run("brushRegression"); assert.equal(r.adaptiveLearningPlan.planPurpose, "SUPPORT_RESTORE"); assert.equal(r.adaptiveLessonBlueprintCandidate.candidateExecutionAllowed, false); assert.equal(r.comparisonReport.overallClassification, "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE"); });
test("30 addition-beginner fixture", () => { const r = run("additionBeginner"); assert.equal(r.adaptiveLessonBlueprintCandidate.primaryStrategy, "CONCRETE_EXAMPLE"); assert.equal(r.comparisonReport.overallClassification, "COMPATIBLE_DIFFERENCE"); });
test("31 addition-retrieval fixture", () => { const r = run("additionRetrieval"); assert.equal(r.adaptiveLearningPlan.planPurpose, "RETRIEVAL_PRACTICE"); assert.equal(dimension(r, "lessonPurpose").classification, "MATERIAL_DIFFERENCE"); });
test("32 algebra-prerequisite fixture", () => { const r = run("algebraPrerequisite"); assert.equal(r.adaptiveLessonBlueprintCandidate.targetSkillId, "fraction_operations"); assert.equal(dimension(r, "targetSkill").classification, "MATERIAL_DIFFERENCE"); });
test("33 algebra-misconception fixture", () => { const r = run("algebraMisconception"); assert.equal(r.adaptiveLessonBlueprintCandidate.primaryStrategy, "WORKED_EXAMPLE"); assert.equal(dimension(r, "teachingStrategy").classification, "MATERIAL_DIFFERENCE"); });
test("34 interview fixture", () => { const r = run("interview"); assert.equal(r.adaptiveLessonBlueprintCandidate.primaryStrategy, "ROLE_PLAY"); assert.equal(dimension(r, "acceptableModalities").classification, "MATERIAL_DIFFERENCE"); });
test("35 relationship fixture", () => { const r = run("relationship"); assert.equal(r.requiresHumanReview, true); assert.equal(r.comparisonReport.overallClassification, "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE"); });
test("36 maintenance fixture", () => { const r = run("maintenance"); assert.equal(r.adaptiveLearningPlan.planPurpose, "MAINTENANCE_PRACTICE"); assert.equal(dimension(r, "lessonPurpose").classification, "MATERIAL_DIFFERENCE"); });
test("37 deterministic shadow output", () => assert.deepStrictEqual(run("brushFade"), run("brushFade")));
test("38 recursive freeze", () => assert.equal(allFrozen(run("brushFade")), true));
test("39 productionInfluence false", () => assert.equal(run("brushFade").productionInfluence, false));
test("40 productionMutation false", () => assert.equal(run("brushFade").productionMutation, false));
test("41 no persistence", () => assert.equal(run("brushFade").persistencePerformed, false));
test("42 no provider call", () => assert.equal(run("brushFade").providerCallPerformed, false));
test("43 no production imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /lesson-brain|mission-runtime|lesson-player|pipelineOrchestrator|server[\\/]yimma-os-api|provider-adapter|provider-manager/i.test(file)), false); });
test("44 require executable fails closed", () => assert.throws(() => run("relationship", { requireExecutableCandidate: true }), /NON_EXECUTABLE_SHADOW_CANDIDATE/));
test("45 human-readable report is neutral", () => { const text = run("brushFade").comparisonReport.humanReadableSummary; assert(text.includes("Adaptive next step")); assert(!/better|worse|wins/i.test(text)); });
test("46 shadow source has no production dependency", () => { const dir = path.resolve(__dirname, "../../lib/adaptive-learning/shadow"); const source = fs.readdirSync(dir).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(dir, name), "utf8")).join("\n"); assert(!/require\(["'][^"']*(lesson-brain|mission-runtime|lesson-player|provider|openai|pipelineOrchestrator|server)[^"']*["']\)/i.test(source)); });

process.stdout.write(`Shadow adaptive lesson pipeline tests passed: ${passed}\n`);
