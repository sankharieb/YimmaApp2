"use strict";

const assert = require("assert");
const { recommendScaffolding } = require("../../lib/adaptive-learning/scaffolding/scaffoldingRecommendationEngine");
const { buildScaffoldingScenarios, buildScaffoldingState, buildScaffoldingRecommendationInput } = require("../../lib/adaptive-learning/scaffolding/scaffoldingFixtures");
const { buildDerivationEvidence } = require("../../lib/adaptive-learning/derivation/derivationFixtures");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const fixtures = buildScaffoldingScenarios();
const run = (name, patch = {}) => recommendScaffolding({ ...fixtures[name], ...patch });
const reportWith = (name, values) => ({ ...fixtures[name].derivationReport, ...values });

test("1 fade one level only", () => { const r = run("brushFade"); assert.equal(r.action, "FADE"); assert.equal(r.recommendedLevel, "MINIMAL_PROMPT"); });
test("2 no fade beyond INDEPENDENT", () => { const r = run("stableIndependent"); assert.equal(r.action, "HOLD"); assert.equal(r.recommendedLevel, "INDEPENDENT"); });
test("3 no restore beyond FULL_MODEL", () => { const state = buildScaffoldingState(fixtures.brushRestore.learnerSkillState.learnerId, fixtures.brushRestore.learnerSkillState.skillId, "FULL_MODEL"); const r = run("brushRestore", { currentScaffoldingState: state }); assert.equal(r.action, "PAUSE_ADVANCEMENT"); assert.equal(r.recommendedLevel, "FULL_MODEL"); });
test("4 successful performance can HOLD", () => assert.equal(run("brushHold").action, "HOLD"));
test("5 one independent success does not force permanent independence", () => { const r = run("brushHold"); assert.equal(r.currentLevel, "MINIMAL_PROMPT"); assert.equal(r.recommendedLevel, "MINIMAL_PROMPT"); });
test("6 repeated independent success supports one-step fade", () => { const state = buildScaffoldingState(fixtures.stableIndependent.learnerSkillState.learnerId, fixtures.stableIndependent.learnerSkillState.skillId, "MINIMAL_PROMPT"); const r = run("stableIndependent", { currentScaffoldingState: state }); assert.equal(r.action, "FADE"); assert.equal(r.recommendedLevel, "INDEPENDENT"); });
test("7 regression supports restore", () => assert.equal(run("brushRestore").action, "RESTORE"));
test("8 worsening prompt trend is explained", () => assert(run("brushRestore").reasonCodes.includes("PROMPT_DEPENDENCE_INCREASING")));
test("9 improving prompt trend is explained", () => assert(run("brushFade").reasonCodes.includes("IMPROVING_PROMPT_TREND")));
test("10 inconsistent evidence holds", () => assert.equal(run("relationship").action, "HOLD"));
test("11 insufficient evidence remains at current level", () => { const r = run("insufficientData"); assert.equal(r.action, "INSUFFICIENT_EVIDENCE"); assert.equal(r.recommendedLevel, "VERBAL_PROMPT"); });
test("12 missing prerequisite blocks advancement", () => { const r = run("brushFade", { derivationReport: reportWith("brushFade", { prerequisiteStatus: "MISSING" }) }); assert.equal(r.action, "PAUSE_ADVANCEMENT"); assert.equal(r.blockedByPrerequisite, true); });
test("13 unstable prerequisite holds", () => { const r = run("brushFade", { derivationReport: reportWith("brushFade", { prerequisiteStatus: "UNSTABLE" }) }); assert.equal(r.action, "HOLD"); assert(r.reasonCodes.includes("PREREQUISITE_UNSTABLE")); });
test("14 retention influences independent trial", () => { const state = buildScaffoldingState(fixtures.stableIndependent.learnerSkillState.learnerId, fixtures.stableIndependent.learnerSkillState.skillId, "MINIMAL_PROMPT"); const r = run("stableIndependent", { currentScaffoldingState: state }); assert(r.reasonCodes.includes("RETENTION_OBSERVED")); });
test("15 context-specific support is typed", () => { const r = run("addition", { context: { dimension: "environment", value: "COMMUNITY" } }); assert.deepEqual(r.contextScope, { type: "TYPED_CONTEXT", dimension: "environment", value: "COMMUNITY" }); });
test("16 untyped context is rejected", () => assert.throws(() => run("addition", { context: { dimension: "randomTag", value: "x" } }), (error) => error.code === "UNTYPED_SCAFFOLDING_CONTEXT"));
test("17 typed generalization is retained in reasons", () => assert(run("addition").reasonCodes.includes("GENERALIZATION_LIMITED")));
test("18 accessibility support preserved during fade", () => { const r = run("brushFade", { learnerPreferences: { accessibilitySupports: [{ supportId: "visual_schedule", supportType: "VISUAL_SCHEDULE", purpose: "ACCESSIBILITY", required: true }] } }); assert.equal(r.action, "FADE"); assert.equal(r.accessibilitySupportsPreserved[0].supportId, "visual_schedule"); });
test("19 AAC accessibility is never faded as task prompt", () => { const r = run("brushFade", { learnerPreferences: { accessibilitySupports: [{ supportId: "aac", supportType: "AAC", purpose: "ACCESSIBILITY", nonFadable: true }] } }); assert(r.reasonCodes.includes("ACCESSIBILITY_SUPPORT_PROTECTED")); assert.equal(r.accessibilitySupportsPreserved[0].supportType, "AAC"); });
test("20 instructional prompt is not misclassified as accessibility", () => { const r = run("brushFade", { learnerPreferences: { accessibilitySupports: [{ supportId: "task_prompt", supportType: "VERBAL_PROMPT", purpose: "INSTRUCTIONAL_PROMPT" }] } }); assert.equal(r.accessibilitySupportsPreserved.length, 0); });
test("21 safety-critical fade requires review and holds", () => { const r = run("brushFade", { learningGoal: { safetyCritical: true } }); assert.equal(r.action, "HOLD"); assert.equal(r.requiresHumanReview, true); });
test("22 explicit human-review metadata is honored", () => assert.equal(run("relationship").requiresHumanReview, true));
test("23 brush fade fixture", () => assert.deepEqual([run("brushFade").action, run("brushFade").recommendedLevel], ["FADE", "MINIMAL_PROMPT"]));
test("24 brush hold fixture", () => assert.deepEqual([run("brushHold").action, run("brushHold").recommendedLevel], ["HOLD", "MINIMAL_PROMPT"]));
test("25 brush restore fixture", () => assert.deepEqual([run("brushRestore").action, run("brushRestore").recommendedLevel], ["RESTORE", "VERBAL_PROMPT"]));
test("26 addition fixture", () => assert.deepEqual([run("addition").action, run("addition").recommendedLevel], ["FADE", "VERBAL_PROMPT"]));
test("27 algebra fixture", () => assert.deepEqual([run("algebra").action, run("algebra").recommendedLevel], ["RESTORE", "VERBAL_PROMPT"]));
test("28 interview fixture", () => assert.deepEqual([run("interview").action, run("interview").recommendedLevel], ["FADE", "MINIMAL_PROMPT"]));
test("29 relationship fixture", () => assert.deepEqual([run("relationship").action, run("relationship").recommendedLevel], ["HOLD", "MINIMAL_PROMPT"]));
test("30 stable independent fixture", () => assert.deepEqual([run("stableIndependent").action, run("stableIndependent").recommendedLevel], ["HOLD", "INDEPENDENT"]));
test("31 independent regression fixture", () => assert.deepEqual([run("independentRegression").action, run("independentRegression").recommendedLevel], ["RESTORE", "MINIMAL_PROMPT"]));
test("32 insufficient-data fixture", () => assert.deepEqual([run("insufficientData").action, run("insufficientData").recommendedLevel], ["INSUFFICIENT_EVIDENCE", "VERBAL_PROMPT"]));
test("33 deterministic frozen output", () => { const a = run("brushFade"); const b = run("brushFade"); assert.deepStrictEqual(a, b); assert(Object.isFrozen(a)); });
test("34 no state mutation or persistence", () => { const before = JSON.stringify(fixtures.brushFade.currentScaffoldingState); const r = run("brushFade"); assert.equal(JSON.stringify(fixtures.brushFade.currentScaffoldingState), before); assert.equal(r.stateChangeCommitted, false); assert.equal(r.persistencePerformed, false); });
test("35 next trial is distinguished from commit", () => assert.equal(run("brushFade").recommendationMode, "RECOMMEND_NEXT_TRIAL_LEVEL"));
test("36 no provider modules loaded", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((path) => /provider|openai/i.test(path)), false); });
test("37 no production modules loaded", () => { run("brushFade"); assert.equal(Object.keys(require.cache).some((path) => /mission-runtime|lesson-player|development-brain|lesson-brain/i.test(path)), false); });
test("38 regulation overload pauses advancement", () => { const evidence = [buildDerivationEvidence("overload_skill", 1, { regulationSignals: ["SENSORY_OVERLOAD"] })]; const input = buildScaffoldingRecommendationInput({ learnerId: "derivation_learner", skillId: "overload_skill", evidence }, "VERBAL_PROMPT"); const r = recommendScaffolding(input); assert.equal(r.action, "PAUSE_ADVANCEMENT"); assert(r.reasonCodes.includes("REGULATION_OVERLOAD")); });
test("39 physical-assistance history blocks automatic fade", () => { const r = run("brushFade", { supportConstraints: { physicalAssistanceHistory: true } }); assert.equal(r.action, "HOLD"); assert.equal(r.requiresHumanReview, true); });

process.stdout.write(`Scaffolding recommendation tests passed: ${passed}\n`);
