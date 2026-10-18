"use strict";

const assert = require("assert");
const { TEACHING_STRATEGIES, EXPERIENCE_MODALITIES } = require("../../lib/adaptive-learning/constants");
const { recommendTeachingStrategy } = require("../../lib/adaptive-learning/strategy/strategyRecommendationEngine");
const { buildStrategyScenarios, buildStrategyReport } = require("../../lib/adaptive-learning/strategy/strategyFixtures");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const fixtures = buildStrategyScenarios();
const run = (name, patch = {}) => recommendTeachingStrategy({ ...fixtures[name], ...patch });
const reportWith = (name, patch) => buildStrategyReport(fixtures[name].derivationReport, patch);
function hasKey(value, forbidden) { if (!value || typeof value !== "object") return false; return Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 new skill favors modeling or explanation", () => assert.equal(run("brushEarly").primaryStrategy, "DEMONSTRATION"));
test("2 sequencing error adds sequencing strategy", () => { const report = reportWith("brushEarly", { errorPatternSummary: [{ evidenceId: "sequence", observedSignals: ["SEQUENCE_ERROR"] }] }); assert(run("brushEarly", { derivationReport: report }).supportingStrategies.includes("SEQUENCING")); });
test("3 misconception strategy", () => { const r = run("algebraMisconception"); assert.equal(r.primaryStrategy, "WORKED_EXAMPLE"); assert(r.supportingStrategies.includes("ERROR_CORRECTION")); });
test("4 prompt fade changes strategy mix", () => { const r = run("brushFunctional"); assert.equal(r.primaryStrategy, "GUIDED_PRACTICE"); assert(!r.supportingStrategies.includes("MODELING")); });
test("5 prompt restore changes strategy mix", () => { const r = run("regression"); assert.equal(r.primaryStrategy, "MODELING"); assert(r.supportingStrategies.includes("ERROR_CORRECTION")); });
test("6 insufficient evidence favors observable practice", () => { const r = run("brushEarly"); assert(r.reasonCodes.includes("OBSERVABLE_PERFORMANCE_NEEDED")); assert.equal(r.assessmentStrategy, "GUIDED_PRACTICE"); });
test("7 missing prerequisite blocks target strategy", () => { const r = run("prerequisiteMissing"); assert.equal(r.status, "TARGET_STRATEGY_BLOCKED_BY_PREREQUISITE"); assert.equal(r.primaryStrategy, null); assert.deepEqual(r.supportingStrategies, []); });
test("8 unstable prerequisite adds caution", () => { const r = run("brushFunctional", { derivationReport: reportWith("brushFunctional", { prerequisiteStatus: "UNSTABLE" }) }); assert.equal(r.prerequisiteAction, "CAUTION_AND_STABILIZE"); assert(r.reasonCodes.includes("PREREQUISITE_UNSTABLE")); });
test("9 independent retention untested uses retrieval", () => { const r = run("additionRetrieval"); assert.equal(r.primaryStrategy, "RETRIEVAL_PRACTICE"); assert(r.reasonCodes.includes("RETENTION_UNTESTED")); });
test("10 limited generalization adds probe", () => assert.equal(run("interviewLater").generalizationStrategy, "GENERALIZATION_PROBE"));
test("11 failed generalization adds guided remodelling before probe", () => { const generalizationSummary = { ...fixtures.brushFunctional.derivationReport.generalizationSummary, generalizationEvidenceSignal: "FAILED_TYPED_TRANSFER" }; const r = run("brushFunctional", { derivationReport: reportWith("brushFunctional", { generalizationSummary }) }); assert.equal(r.generalizationStrategy, "GENERALIZATION_PROBE"); assert(r.supportingStrategies.includes("MODELING")); });
test("12 repeated prior strategy no-change changes family", () => { const r = run("brushEarly", { priorStrategyOutcome: { strategy: "DEMONSTRATION", outcome: "NO_CHANGE", observationCount: 2 } }); assert.equal(r.primaryStrategy, "MODELING"); assert(r.reasonCodes.includes("STRATEGY_NO_CHANGE")); });
test("13 prior strategy improvement is preserved", () => { const r = run("brushFunctional", { priorStrategyOutcome: { strategy: "SEQUENCING", outcome: "IMPROVEMENT", observationCount: 2 } }); assert(r.supportingStrategies.includes("SEQUENCING")); assert(r.reasonCodes.includes("STRATEGY_PRIOR_SUCCESS")); });
test("14 accessibility constraints preserved", () => { const r = run("interviewEarly", { accessibilityConstraints: { accessibilitySupports: [{ supportId: "aac", supportType: "AAC", purpose: "ACCESSIBILITY", required: true }] } }); assert.equal(r.accessibilityConstraintsPreserved[0].supportType, "AAC"); assert(r.reasonCodes.includes("ACCESSIBILITY_CONSTRAINT_PRESERVED")); });
test("15 strategy is not modality", () => { const r = run("additionBeginner"); assert(TEACHING_STRATEGIES.includes(r.primaryStrategy)); assert(r.acceptableExperienceModalities.every((item) => EXPERIENCE_MODALITIES.includes(item))); assert(!r.acceptableExperienceModalities.includes(r.primaryStrategy)); });
test("16 no provider selection", () => assert(!/provider|openai/i.test(JSON.stringify(run("brushEarly")))));
test("17 no character selection", () => assert(!/character|mascot|yimma/i.test(JSON.stringify(run("brushEarly")))));
test("18 no scene or episode generation fields", () => assert.equal(hasKey(run("brushEarly"), ["scenes", "scenePlan", "episode", "narration"]), false));
test("19 safety-critical strategy is conservative", () => { const r = run("additionRetrieval", { learningGoal: { ...fixtures.additionRetrieval.learningGoal, safetyCritical: true } }); assert.equal(r.primaryStrategy, "MODELING"); assert.equal(r.assessmentStrategy, "GUIDED_PRACTICE"); assert.equal(r.generalizationStrategy, null); });
test("20 safety-critical strategy requires human review", () => { const r = run("additionRetrieval", { learningGoal: { ...fixtures.additionRetrieval.learningGoal, safetyCritical: true } }); assert.equal(r.requiresHumanReview, true); });
test("21 explicit relationship review honored", () => assert.equal(run("relationship").requiresHumanReview, true));
test("22 brush early fixture", () => { const r = run("brushEarly"); assert.equal(r.primaryStrategy, "DEMONSTRATION"); assert(r.supportingStrategies.includes("SEQUENCING")); assert(r.acceptableExperienceModalities.includes("VISUAL_EPISODE")); });
test("23 brush functional fixture", () => { const r = run("brushFunctional"); assert.equal(r.primaryStrategy, "GUIDED_PRACTICE"); assert(r.acceptableExperienceModalities.includes("REAL_WORLD_ACTIVITY")); });
test("24 addition beginner fixture", () => { const r = run("additionBeginner"); assert.equal(r.primaryStrategy, "CONCRETE_EXAMPLE"); assert.deepEqual(r.supportingStrategies, ["VISUAL_EXPLANATION", "GUIDED_PRACTICE"]); });
test("25 addition retrieval fixture", () => assert.equal(run("additionRetrieval").primaryStrategy, "RETRIEVAL_PRACTICE"));
test("26 algebra fixture", () => assert.deepEqual(run("algebraMisconception").supportingStrategies, ["ERROR_CORRECTION", "GUIDED_PRACTICE"]));
test("27 interview early fixture", () => assert.deepEqual([run("interviewEarly").primaryStrategy, ...run("interviewEarly").supportingStrategies], ["MODELING", "ROLE_PLAY", "CONVERSATION_PRACTICE"]));
test("28 interview later fixture", () => { const r = run("interviewLater"); assert.equal(r.primaryStrategy, "ROLE_PLAY"); assert.equal(r.generalizationStrategy, "GENERALIZATION_PROBE"); });
test("29 relationship fixture", () => { const r = run("relationship"); assert.equal(r.primaryStrategy, "SCENARIO_REASONING"); assert(r.supportingStrategies.includes("CONVERSATION_PRACTICE")); });
test("30 regression fixture", () => assert.deepEqual([run("regression").primaryStrategy, ...run("regression").supportingStrategies], ["MODELING", "ERROR_CORRECTION", "GUIDED_PRACTICE"]));
test("31 prerequisite missing fixture", () => assert.equal(run("prerequisiteMissing").prerequisiteAction, "REVIEW_OR_TEACH_PREREQUISITE"));
test("32 deterministic frozen outputs", () => { const a = run("algebraMisconception"); const b = run("algebraMisconception"); assert.deepStrictEqual(a, b); assert(Object.isFrozen(a)); });
test("33 no active plan mutation or persistence", () => { const before = JSON.stringify(fixtures.brushFunctional); const r = run("brushFunctional"); assert.equal(JSON.stringify(fixtures.brushFunctional), before); assert.equal(r.planChangeCommitted, false); assert.equal(r.persistencePerformed, false); assert.equal(r.productionActive, false); });
test("34 only canonical strategy outputs", () => { Object.keys(fixtures).forEach((name) => { const r = run(name); [r.primaryStrategy, r.assessmentStrategy, r.generalizationStrategy, ...r.supportingStrategies].filter(Boolean).forEach((item) => assert(TEACHING_STRATEGIES.includes(item))); }); });
test("35 no provider modules loaded", () => { run("brushEarly"); assert.equal(Object.keys(require.cache).some((path) => /provider|openai/i.test(path)), false); });
test("36 no production modules loaded", () => { run("brushEarly"); assert.equal(Object.keys(require.cache).some((path) => /mission-runtime|lesson-brain|lesson-player|director-brain|render-brain|character-brain/i.test(path)), false); });
test("37 explicit prior worsening changes strategy and requires review", () => { const r = run("brushEarly", { priorStrategyOutcome: { strategy: "DEMONSTRATION", outcome: "WORSENING", observationCount: 1 } }); assert.equal(r.primaryStrategy, "MODELING"); assert.equal(r.requiresHumanReview, true); });
test("38 insufficient prior outcome is not overinterpreted", () => { const r = run("brushEarly", { priorStrategyOutcome: { strategy: "DEMONSTRATION", outcome: "INSUFFICIENT_EVIDENCE", observationCount: 1 } }); assert.equal(r.primaryStrategy, "DEMONSTRATION"); assert(r.reasonCodes.includes("STRATEGY_OUTCOME_INSUFFICIENT")); });

process.stdout.write(`Teaching strategy recommendation tests passed: ${passed}\n`);
