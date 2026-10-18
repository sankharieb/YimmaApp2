"use strict";

const assert = require("assert");
const { validateLearnerSkillState } = require("../../lib/adaptive-learning/validators");
const { deriveLearnerSkillState } = require("../../lib/adaptive-learning/derivation/learnerSkillStateDeriver");
const { buildDerivationScenarios, buildDerivationEvidence } = require("../../lib/adaptive-learning/derivation/derivationFixtures");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
function derive(scenario, extra = {}) { return deriveLearnerSkillState({ ...scenario, ...extra }); }
const scenarios = buildDerivationScenarios();

test("1 cross-learner evidence rejected", () => assert.throws(() => deriveLearnerSkillState({ learnerId: "wrong", skillId: scenarios.insufficient.skillId, evidence: scenarios.insufficient.evidence }), (error) => error.code === "CROSS_LEARNER_EVIDENCE"));
test("2 cross-skill evidence rejected", () => assert.throws(() => deriveLearnerSkillState({ learnerId: "derivation_learner", skillId: "wrong", evidence: scenarios.insufficient.evidence }), (error) => error.code === "CROSS_SKILL_EVIDENCE"));
test("3 exposure cannot create performance", () => { const r = derive(scenarios.brushHairExposure); assert.equal(r.candidateState.acquisitionState, "INTRODUCED"); assert.equal(r.derivationReport.evidenceSufficiency, "NONE"); });
test("4 completion cannot create independence", () => assert.equal(derive(scenarios.brushHairExposure).derivationReport.independence.independenceSignal, "NOT_OBSERVED"));
test("5 missing prompt cannot imply independent", () => assert.equal(derive(scenarios.insufficient).derivationReport.independence.independentSuccessCount, 0));
test("6 explicit independent performance recognized", () => assert.equal(derive(scenarios.brushHairPromptFading).derivationReport.independence.independentSuccessCount, 1));
test("7 prompt trend improving", () => assert.equal(derive(scenarios.brushHairPromptFading).derivationReport.promptDependence.promptTrend, "IMPROVING"));
test("8 prompt trend worsening", () => assert.equal(derive(scenarios.brushHairRegression).derivationReport.promptDependence.promptTrend, "WORSENING"));
test("9 consistency states are categorical", () => assert.equal(derive(scenarios.brushHairPromptFading).derivationReport.consistency, "CONSISTENT"));
test("10 same-session repetition is not retention", () => { const a = buildDerivationEvidence("same_session", 1, { evidenceType: "INDEPENDENT_PERFORMANCE", independenceLevel: "INDEPENDENT", promptLevel: "INDEPENDENT", sessionId: "same_session" }); const b = buildDerivationEvidence("same_session", 2, { evidenceType: "INDEPENDENT_PERFORMANCE", independenceLevel: "INDEPENDENT", promptLevel: "INDEPENDENT", sessionId: "same_session" }); assert.equal(deriveLearnerSkillState({ learnerId: a.learnerId, skillId: a.skillId, evidence: [a, b] }).derivationReport.retentionSignal, "INSUFFICIENT_INTERVAL"); });
test("11 prerequisite satisfied", () => assert.equal(derive(scenarios.insufficient, { prerequisiteStates: [{ skillId: "prior", status: "SATISFIED" }] }).derivationReport.prerequisiteStatus, "SATISFIED"));
test("12 prerequisite unstable", () => assert.equal(derive(scenarios.insufficient, { prerequisiteStates: [{ skillId: "prior", status: "UNSTABLE" }] }).derivationReport.prerequisiteStatus, "UNSTABLE"));
test("13 prerequisite missing", () => assert.equal(derive(scenarios.insufficient, { prerequisiteStates: [{ skillId: "prior", status: "MISSING" }] }).derivationReport.prerequisiteStatus, "MISSING"));
test("14 prerequisite unknown without explicit input", () => assert.equal(derive(scenarios.insufficient).derivationReport.prerequisiteStatus, "UNKNOWN"));
test("15 typed generalization summarized", () => assert.deepEqual(derive(scenarios.basicAddition).derivationReport.generalizationSummary.successfulDimensions, ["representation"]));
test("16 untyped context excluded", () => assert.equal(derive(scenarios.relationship).derivationReport.generalizationSummary.generalizationEvidenceSignal, "NOT_TESTED"));
test("17 regression signal requires temporal weakening", () => assert.equal(derive(scenarios.brushHairRegression).derivationReport.regressionSignal, "PRESENT"));
test("18 maintenance requires prior capability", () => assert.equal(derive(scenarios.maintenance).derivationReport.maintenanceSignal, "OBSERVED"));
test("19 source provenance preserved", () => { const source = derive(scenarios.insufficient).derivationReport.sourceQualitySummary[0]; assert.equal(source.sourceType, "DETERMINISTIC_FIXTURE"); assert.equal(source.sourceQualityClass, "DIRECT_SYSTEM_OBSERVATION"); });
test("20 explanations deterministic", () => assert.deepStrictEqual(derive(scenarios.basicAddition), derive(scenarios.basicAddition)));
test("21 brush hair exposure fixture", () => assert.equal(derive(scenarios.brushHairExposure).derivationReport.masteryCandidateSignal, "NOT_EVALUATED_NO_PERFORMANCE"));
test("22 brush hair prompt-fading fixture", () => assert.equal(derive(scenarios.brushHairPromptFading).candidateState.acquisitionState, "FUNCTIONAL_WITH_SUPPORT"));
test("23 brush hair regression fixture", () => assert.equal(derive(scenarios.brushHairRegression).candidateState.acquisitionState, "REGRESSION_SIGNAL"));
test("24 basic addition fixture", () => assert.equal(derive(scenarios.basicAddition).derivationReport.recommendedScaffoldingDirection, "FADE"));
test("25 algebra fixture preserves error pattern without mastery", () => { const r = derive(scenarios.algebra); assert.equal(r.candidateState.acquisitionState, "DEVELOPING"); assert.equal(r.derivationReport.masteryCandidateSignal, "NOT_READY"); assert.equal(r.derivationReport.consistency, "INCONSISTENT"); assert.equal(r.derivationReport.errorPatternSummary.length, 3); });
test("26 interview fixture is supported, not independent", () => { const r = derive(scenarios.jobInterview); assert.equal(r.derivationReport.independence.independenceSignal, "NOT_OBSERVED"); assert.equal(r.derivationReport.generalizationSummary.generalizationEvidenceSignal, "LIMITED_SUCCESSFUL_TYPED_TRANSFER"); });
test("27 relationship fixture preserves uncertainty", () => { const r = derive(scenarios.relationship); assert.notEqual(r.derivationReport.masteryCandidateSignal, "STRONG_CANDIDATE_REQUIRES_LATER_MASTERY_ENGINE"); assert.equal(r.derivationReport.generalizationSummary.generalizationEvidenceSignal, "NOT_TESTED"); });
test("28 retention fixture", () => assert.equal(derive(scenarios.retention).derivationReport.retentionSignal, "EMERGING_RETENTION"));
test("29 maintenance fixture", () => assert.equal(derive(scenarios.maintenance).candidateState.acquisitionState, "MAINTENANCE"));
test("30 insufficient fixture", () => { const r = derive(scenarios.insufficient); assert.equal(r.derivationReport.evidenceSufficiency, "LOW"); assert.equal(r.candidateState.acquisitionState, "UNKNOWN"); });
test("31 candidate validates against existing contract", () => assert.equal(validateLearnerSkillState(derive(scenarios.basicAddition).candidateState).valid, true));
test("32 no persistence is performed", () => assert.equal(derive(scenarios.basicAddition).derivationReport.persistencePerformed, false));
test("33 engine is inactive", () => assert.equal(derive(scenarios.basicAddition).derivationReport.productionActive, false));
test("34 no provider modules loaded", () => { derive(scenarios.basicAddition); assert.equal(Object.keys(require.cache).some((path) => /provider|openai/i.test(path)), false); });
test("35 no production runtime modules loaded", () => { derive(scenarios.basicAddition); assert.equal(Object.keys(require.cache).some((path) => /mission-runtime|lesson-player|development-brain/i.test(path)), false); });

process.stdout.write(`Learner state derivation tests passed: ${passed}\n`);
