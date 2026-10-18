"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createLearningEvidence } = require("../../lib/adaptive-learning/contracts");
const { orchestrateAdaptiveLearning } = require("../../lib/adaptive-learning/orchestrator/adaptiveLearningOrchestrator");
const { EXECUTION_ORDER, NEXT_STEP_CATEGORIES } = require("../../lib/adaptive-learning/orchestrator/orchestratorConstants");
const { buildOrchestratorScenarios } = require("../../lib/adaptive-learning/orchestrator/orchestratorFixtures");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const fixtures = buildOrchestratorScenarios();
const run = (name, patch = {}) => orchestrateAdaptiveLearning({ ...fixtures[name], ...patch });
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, forbidden) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 engine execution order", () => assert.deepEqual(run("brushFade").executionOrder, EXECUTION_ORDER));
test("2 no circular dependency", () => { ["derivation/learnerSkillStateDeriver.js", "scaffolding/scaffoldingRecommendationEngine.js", "strategy/strategyRecommendationEngine.js", "mastery/masteryReasoningEngine.js", "mastery/generalizationReasoningEngine.js"].forEach((file) => assert(!/require\([^)]*orchestrator/.test(fs.readFileSync(path.join(__dirname, "../../lib/adaptive-learning", file), "utf8")))); });
test("3 derivation output passed to scaffolding", () => { const r = run("brushFade"); assert(r.executionTrace[3].inputIds.includes(r.learnerSkillStateDerivationReport.derivationReportId)); });
test("4 scaffolding passed to strategy", () => { const r = run("brushFade"); assert(r.executionTrace[4].inputIds.includes(r.scaffoldingRecommendation.recommendationId)); });
test("5 generalization passed into synthesis", () => { const r = run("brushContextBound"); assert(r.executionTrace[7].inputIds.includes(r.generalizationRecommendation.recommendationId)); });
test("6 mastery passed into synthesis", () => { const r = run("brushContextBound"); assert(r.executionTrace[7].inputIds.includes(r.masteryRecommendation.recommendationId)); });
test("7 prerequisite blocker precedence", () => assert.equal(run("algebraPrerequisite").nextStepRecommendation.category, "PRACTICE_PREREQUISITE"));
test("8 regression precedence", () => assert.equal(run("brushRegression").nextStepRecommendation.category, "RESTORE_SUPPORT"));
test("9 human-review precedence", () => assert.equal(run("relationship").nextStepRecommendation.category, "HUMAN_REVIEW_REQUIRED"));
test("10 insufficient-evidence precedence", () => assert.equal(run("brushNew").nextStepRecommendation.category, "ASSESS_FOR_MORE_EVIDENCE"));
test("11 fade recommendation", () => assert.equal(run("brushFade").nextStepRecommendation.category, "TRY_REDUCED_SUPPORT"));
test("12 restore recommendation", () => assert.equal(run("brushRegression").scaffoldingRecommendation.action, "RESTORE"));
test("13 retention recommendation", () => assert.equal(run("additionRetention").nextStepRecommendation.category, "RETRIEVAL_PRACTICE"));
test("14 generalization recommendation", () => assert.equal(run("brushContextBound").nextStepRecommendation.category, "GENERALIZATION_PRACTICE"));
test("15 maintenance recommendation", () => assert.equal(run("maintenance").nextStepRecommendation.category, "MAINTENANCE_PRACTICE"));
test("16 accessibility support aggregation", () => { const r = run("brushFade"); assert(r.accessibilityConstraintsPreserved.some((x) => x.supportType === "AAC")); assert(r.accessibilityConstraintsPreserved.some((x) => x.supportType === "VISUAL_SCHEDULE")); });
test("17 uncertainty aggregation", () => assert(run("brushNew").uncertainties.length > 0));
test("18 review reason aggregation", () => { const r = run("relationship"); assert.equal(r.humanReview.requiresHumanReview, true); assert(r.humanReview.reviewReasons.length > 0); });
test("19 suppressed-alternative reporting", () => assert(run("brushFade").nextStepRecommendation.suppressedAlternatives.some((x) => x.category === "PRACTICE_TARGET_SKILL")));
test("20 evidence trace", () => { const r = run("additionRetention"); assert.deepEqual(r.executionTrace[1].inputIds, r.inputEvidenceIds); assert.equal(r.executionTrace.length, 8); });
test("21 cross-learner rejection", () => { const f = fixtures.brushFade; const bad = { ...f.evidence[0], learnerId: "another_learner", evidenceId: "orchestrator_cross_learner" }; assert.throws(() => run("brushFade", { evidence: [createLearningEvidence(bad), ...f.evidence.slice(1)] }), /CROSS_LEARNER_EVIDENCE/); });
test("22 cross-skill rejection", () => { const f = fixtures.brushFade; const bad = { ...f.evidence[0], skillId: "another_skill", evidenceId: "orchestrator_cross_skill" }; assert.throws(() => run("brushFade", { evidence: [createLearningEvidence(bad), ...f.evidence.slice(1)] }), /CROSS_SKILL_EVIDENCE/); });
test("23 provider contamination rejection", () => assert.throws(() => run("brushFade", { provider: "forbidden" }), /ORCHESTRATOR_INPUT_CONTAMINATION/));
test("24 no production command fields", () => assert.equal(hasKey(run("brushFade"), ["createMissionNow", "updateLearnerState", "setMastery", "changeDifficulty", "writeEvidence", "generateMedia", "callProvider", "scheduleLesson"]), false));
test("25 brush-new fixture", () => { const r = run("brushNew"); assert.equal(r.learnerSkillState.acquisitionState, "INTRODUCED"); assert.equal(r.nextStepRecommendation.category, "ASSESS_FOR_MORE_EVIDENCE"); });
test("26 brush-fade fixture", () => { const r = run("brushFade"); assert.equal(r.scaffoldingRecommendation.action, "FADE"); assert.equal(r.teachingStrategyRecommendation.primaryStrategy, "GUIDED_PRACTICE"); });
test("27 brush-context-bound fixture", () => { const r = run("brushContextBound"); assert.equal(r.nextStepRecommendation.category, "GENERALIZATION_PRACTICE"); assert.equal(r.generalizationRecommendation.successfulDimensions.filter((x) => x !== "time").length, 0); });
test("28 brush-regression fixture", () => { const r = run("brushRegression"); assert.equal(r.masteryRecommendation.status, "REGRESSION_REVIEW_REQUIRED"); assert.equal(r.nextStepRecommendation.category, "RESTORE_SUPPORT"); });
test("29 addition-beginner fixture", () => { const r = run("additionBeginner"); assert.equal(r.teachingStrategyRecommendation.primaryStrategy, "CONCRETE_EXAMPLE"); assert.equal(r.nextStepRecommendation.category, "PRACTICE_TARGET_SKILL"); });
test("30 addition-retention fixture", () => { const r = run("additionRetention"); assert.equal(r.learnerSkillStateDerivationReport.retentionSignal, "INSUFFICIENT_INTERVAL"); assert.equal(r.nextStepRecommendation.category, "RETRIEVAL_PRACTICE"); });
test("31 algebra-prerequisite fixture", () => { const r = run("algebraPrerequisite"); assert.equal(r.teachingStrategyRecommendation.status, "TARGET_STRATEGY_BLOCKED_BY_PREREQUISITE"); assert(r.blockingConditions.includes("MISSING_PREREQUISITE")); });
test("32 algebra-misconception fixture", () => { const r = run("algebraMisconception"); assert.equal(r.teachingStrategyRecommendation.primaryStrategy, "WORKED_EXAMPLE"); assert(r.teachingStrategyRecommendation.supportingStrategies.includes("ERROR_CORRECTION")); });
test("33 interview-later fixture", () => { const r = run("interviewLater"); assert.equal(r.teachingStrategyRecommendation.primaryStrategy, "ROLE_PLAY"); assert.equal(r.nextStepRecommendation.category, "GENERALIZATION_PRACTICE"); });
test("34 relationship fixture", () => { const r = run("relationship"); assert.equal(r.teachingStrategyRecommendation.primaryStrategy, "SCENARIO_REASONING"); assert.equal(r.nextStepRecommendation.category, "HUMAN_REVIEW_REQUIRED"); });
test("35 maintenance fixture", () => { const r = run("maintenance"); assert.equal(r.masteryRecommendation.status, "MAINTENANCE_CANDIDATE"); assert.equal(r.nextStepRecommendation.category, "MAINTENANCE_PRACTICE"); });
test("36 insufficient fixture", () => assert.equal(run("insufficient").nextStepRecommendation.category, "ASSESS_FOR_MORE_EVIDENCE"));
test("37 deterministic bundle", () => assert.deepStrictEqual(run("brushFade"), run("brushFade")));
test("38 recursively frozen output", () => assert.equal(allFrozen(run("brushFade")), true));
test("39 no persistence", () => { const before = JSON.stringify(fixtures.brushFade); const r = run("brushFade"); assert.equal(JSON.stringify(fixtures.brushFade), before); assert.equal(r.persistencePerformed, false); assert.equal(r.stateMutationPerformed, false); assert.equal(r.productionActive, false); });
test("40 no production imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /mission-runtime|lesson-brain|development-brain|lesson-player|server[\\/]yimma-os-api/i.test(file)), false); });
test("41 no provider calls or imports", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((file) => /openai|provider-adapter|provider-manager/i.test(file)), false); });
test("42 invalid learning goal rejected", () => assert.throws(() => run("brushFade", { learningGoal: { ...fixtures.brushFade.learningGoal, goalStatement: "" } }), /ADAPTIVE_LEARNING_VALIDATION_FAILED/));
test("43 invalid current scaffolding rejected", () => assert.throws(() => run("brushFade", { currentScaffoldingState: { ...fixtures.brushFade.currentScaffoldingState, currentLevel: "INVALID" } }), /ADAPTIVE_LEARNING_VALIDATION_FAILED/));
test("44 malformed prerequisite rejected", () => assert.throws(() => run("brushFade", { prerequisiteStates: [{ skillId: "x", status: "INFERRED" }] }), /INVALID_PREREQUISITE_STATE/));
test("45 production action input rejected", () => assert.throws(() => run("brushFade", { generateMedia: true }), /PRODUCTION_ACTION_FIELD_FORBIDDEN/));
test("46 character input rejected", () => assert.throws(() => run("brushFade", { character: { id: "forbidden" } }), /ORCHESTRATOR_INPUT_CONTAMINATION/));
test("47 unsafe legacy mapping rejected", () => { const f = fixtures.brushFade; const first = f.evidence[0]; const bad = createLearningEvidence({ ...first, evidenceId: "orchestrator_unsafe_legacy", provenance: { ...first.provenance, adapterName: "legacyApproximationAdapter", mappingConfidence: "APPROXIMATE", interpretationOccurred: true } }); assert.throws(() => run("brushFade", { evidence: [bad, ...f.evidence.slice(1)] }), /UNSAFE_LEGACY_MAPPING/); });
test("48 next-step vocabulary canonical", () => Object.keys(fixtures).forEach((name) => assert(NEXT_STEP_CATEGORIES.includes(run(name).nextStepRecommendation.category))));

process.stdout.write(`Adaptive learning orchestrator tests passed: ${passed}\n`);
