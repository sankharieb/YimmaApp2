"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createLearningEvidence } = require("../../lib/adaptive-learning/contracts");
const { runShadowAdaptiveLessonPipeline } = require("../../lib/adaptive-learning/shadow");
const {
  BRUSH_HAIR_GOLD_STANDARD,
  CURRENT_BRUSH_HAIR_EPISODE,
  buildBrushHairLongitudinalCheckpoints,
  evaluateBrushHairLongitudinalJourney,
  createBrushHairGoldStandardEvaluationReport,
} = require("../../lib/adaptive-learning/product-evaluation");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
const checkpoints = buildBrushHairLongitudinalCheckpoints();
const packets = evaluateBrushHairLongitudinalJourney();
const report = createBrushHairGoldStandardEvaluationReport();
const packet = (n) => packets[n - 1];
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, forbidden) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => forbidden.includes(key) || hasKey(child, forbidden)); }

test("1 evaluation layer inactive", () => assert.equal(report.status, "INACTIVE_PRODUCT_EVALUATION"));
test("2 no production influence", () => assert.equal(report.productionInfluence, false));
test("3 no production mutation", () => assert.equal(report.productionMutation, false));
test("4 no persistence", () => assert.equal(report.persistencePerformed, false));
test("5 no provider calls", () => assert.equal(report.providerCallPerformed, false));
test("6 no lesson execution", () => assert.equal(report.lessonExecutionPerformed, false));
test("7 deterministic output", () => assert.deepStrictEqual(report, createBrushHairGoldStandardEvaluationReport()));
test("8 recursively frozen output", () => assert.equal(allFrozen(report), true));
test("9 stable learner identity", () => assert.equal(new Set(packets.map((x) => x.learnerId)).size, 1));
test("10 stable target identity", () => assert.deepStrictEqual([...new Set(packets.map((x) => x.targetSkillId))], ["brush_hair"]));
test("11 chronological evidence accumulation", () => { for (let i = 1; i < checkpoints.length; i += 1) assert(checkpoints[i].evidence.length >= checkpoints[i - 1].evidence.length); checkpoints.forEach((x) => assert.deepStrictEqual(x.evidence.map((e) => e.timestamp), [...x.evidence.map((e) => e.timestamp)].sort())); });
test("12 evidence never leaks backward", () => { for (let i = 1; i < checkpoints.length; i += 1) assert.deepStrictEqual(checkpoints[i].evidence.slice(0, checkpoints[i - 1].evidence.length).map((x) => x.evidenceId), checkpoints[i - 1].evidence.map((x) => x.evidenceId)); });
test("13 unknown learner handled conservatively", () => { assert.equal(packet(1).observedAdaptiveBehavior.nextStepRecommendation, "ASSESS_FOR_MORE_EVIDENCE"); assert.equal(packet(1).observedAdaptiveBehavior.independenceSignal, "NOT_OBSERVED"); });
test("14 recognition difficulty represented", () => { assert(checkpoints[1].evidence.some((x) => x.subskillId === "brush_hair.object_recognition" && x.correctness === "INCORRECT")); assert.equal(packet(2).conceptTargetRecommendation.targetNodeId, "brush_hair.recognize_hairbrush"); assert.equal(packet(2).alignmentClassification, "ALIGNED"); });
test("15 recognition acquisition does not imply task independence", () => { assert.equal(packet(3).observedAdaptiveBehavior.independenceSignal, "NOT_OBSERVED"); assert.equal(packet(3).nodeLearnerStates.find((x) => x.nodeId === "brush_hair.perform_brushing_action").status, "BLOCKED"); });
test("16 full-model need handled", () => { assert.equal(packet(4).observedAdaptiveBehavior.currentScaffoldingLevel, "FULL_MODEL"); assert.equal(packet(4).observedAdaptiveBehavior.recommendedTrialLevel, "FULL_MODEL"); });
test("17 prompted success does not imply independence", () => assert.equal(packet(5).observedAdaptiveBehavior.independenceSignal, "NOT_OBSERVED"));
test("18 fade trial is one level only", () => { assert.equal(packet(6).observedAdaptiveBehavior.currentScaffoldingLevel, "VERBAL_PROMPT"); assert.equal(packet(6).observedAdaptiveBehavior.recommendedTrialLevel, "MINIMAL_PROMPT"); });
test("19 fade trial does not commit learner state", () => { assert.equal(packet(6).scaffoldingDecision.stateChangeCommitted, false); assert.equal(packet(6).adaptiveLessonIntent.trialScaffoldingLevel.stateChangeCommitted, false); });
test("20 accessibility survives fading", () => assert(packet(6).adaptiveLearningPlan.accessibilityConstraints.some((x) => x.supportType === "VISUAL_SCHEDULE")));
test("21 prompt dependence avoids endless modeling", () => { assert.equal(packet(7).observedAdaptiveBehavior.scaffoldingAction, "FADE"); assert.notEqual(packet(7).observedAdaptiveBehavior.recommendedTrialLevel, "FULL_MODEL"); });
test("22 one independent success remains conservative", () => { assert.equal(packet(8).observedAdaptiveBehavior.independenceSignal, "SINGLE_SUCCESS"); assert.notEqual(packet(8).masteryState.status, "MASTERY_CANDIDATE"); });
test("23 repeated independent performance separate", () => { assert.equal(packet(9).observedAdaptiveBehavior.independenceSignal, "REPEATED_SUCCESS"); assert.equal(packet(9).observedAdaptiveBehavior.retentionSignal, "INSUFFICIENT_INTERVAL"); });
test("24 materials generalization failure represented", () => { const summary = packet(10).derivedLearnerState; assert(summary.evidenceIds.includes("brush_hair_longitudinal_evidence_13")); assert(packet(10).generalizationState.failedDimensions.includes("materials")); });
test("25 materials generalization success represented", () => { const materials = packet(11).generalizationState.dimensionResults.find((x) => x.dimension === "materials"); assert(materials.successfulEvidenceIds.includes("brush_hair_longitudinal_evidence_14")); assert(materials.failedEvidenceIds.includes("brush_hair_longitudinal_evidence_13")); assert.equal(materials.result, "ATTEMPTED_PARTIAL"); });
test("26 environment tested separately", () => { const e = checkpoints[11].evidence.find((x) => x.evidenceId === "brush_hair_longitudinal_evidence_15"); assert.deepStrictEqual(e.generalizationDimensions.map((x) => x.dimension), ["environment"]); });
test("27 no multidimension generalization invented", () => checkpoints.forEach((x) => x.evidence.forEach((e) => assert(e.generalizationDimensions.length <= 1))));
test("28 retention requires time-separated evidence", () => { assert.equal(packet(9).observedAdaptiveBehavior.retentionSignal, "INSUFFICIENT_INTERVAL"); assert.equal(packet(13).observedAdaptiveBehavior.retentionSignal, "EMERGING_RETENTION"); });
test("29 maintenance avoids unnecessary reteaching", () => { assert.equal(packet(14).observedAdaptiveBehavior.currentScaffoldingLevel, "INDEPENDENT"); assert.equal(packet(14).adaptiveLearningPlan.instructionalFunctions.includes("MODEL"), false); });
test("30 regression restores support", () => { assert.equal(packet(15).observedAdaptiveBehavior.regressionSignal, "PRESENT"); assert.equal(packet(15).observedAdaptiveBehavior.scaffoldingAction, "RESTORE"); assert.equal(packet(15).observedAdaptiveBehavior.recommendedTrialLevel, "MINIMAL_PROMPT"); });
test("31 regression does not diagnose", () => checkpoints[14].evidence.slice(-2).forEach((e) => assert(/NOT_DIAGNOSIS/.test(e.errorDetails.interpretationStatus))));
test("32 exposure does not equal performance", () => { assert(packet(1).masteryState.evidenceExcluded.some((x) => x.evidenceId === "brush_hair_longitudinal_evidence_01")); assert.equal(packet(1).derivedLearnerState.acquisitionState, "INTRODUCED"); });
test("33 session completion does not equal performance", () => assert(packet(1).masteryState.evidenceExcluded.some((x) => x.evidenceId === "brush_hair_longitudinal_evidence_20")));
test("34 caregiver progression does not equal success", () => { const completion = checkpoints[0].evidence.find((x) => x.evidenceType === "SESSION_COMPLETION"); assert.equal(completion.response, "CAREGIVER_ADVANCED_TO_END"); assert.equal(completion.correctness, "NOT_ASSESSED"); });
test("35 missing prompt does not equal independence", () => { const source = JSON.parse(JSON.stringify(checkpoints[1].evidence.find((x) => x.evidenceType === "ATTEMPT"))); source.evidenceId = "missing_prompt_evaluation_fixture"; source.attemptId = "missing_prompt_attempt"; source.sessionId = "missing_prompt_session"; source.provenance.sourceId = "missing_prompt_source"; source.sourceArtifact.id = "missing_prompt_source"; source.correctness = "OBSERVED_SUCCESS"; source.completionQuality = "SUCCESSFUL"; source.independenceLevel = "NOT_OBSERVED"; source.promptLevel = "NOT_APPLICABLE"; const missing = createLearningEvidence(source); const result = runShadowAdaptiveLessonPipeline({ ...checkpoints[0], skillId: "brush_hair", evidence: [missing] }); assert.equal(result.adaptiveRecommendationBundle.learnerSkillStateDerivationReport.independence.independenceSignal, "NOT_OBSERVED"); });
test("36 generalization does not imply mastery", () => { const materials = packet(11).generalizationState.dimensionResults.find((x) => x.dimension === "materials"); assert(materials.successfulEvidenceIds.length > 0); assert.notEqual(packet(11).masteryState.status, "MASTERED"); });
test("37 current production episode normalizes", () => { assert.equal(packet(1).productionComparison.normalizedProductionArtifact.targetSkillId, "brush_hair"); assert.equal(packet(1).productionComparison.normalizedProductionArtifact.primaryStrategy, "DEMONSTRATION"); });
test("38 production limitations reported", () => { assert(report.currentProductionEpisodeEvaluation.whatItCannotEstablish.includes("independence")); assert(report.currentProductionEpisodeEvaluation.semanticLimitations.includes("observable assessment")); });
test("39 object versus motor distinction audited", () => { assert.equal(packet(3).nodeLearnerStates.find((x) => x.nodeId === "brush_hair.recognize_hairbrush").status, "ESTABLISHED"); assert.notEqual(packet(3).nodeLearnerStates.find((x) => x.nodeId === "brush_hair.perform_brushing_action").status, "ESTABLISHED"); });
test("40 deterministic gap classification", () => assert.deepStrictEqual(report.architectureGaps, createBrushHairGoldStandardEvaluationReport().architectureGaps));
test("41 architecture gap resolved in inactive layer", () => { assert.equal(report.architectureGaps.length, 0); assert.equal(report.productionMutation, false); });
test("42 content graph added without state commit", () => { assert.equal(report.contentModelGaps.length, 0); assert.equal(report.adaptiveStateCommitted, false); });
test("43 evidence gaps reported not fixed", () => { assert(report.evidenceGaps.length > 0); assert.equal(report.persistencePerformed, false); });
test("44 production integration gaps reported not fixed", () => { assert(report.productionIntegrationGaps.length > 0); assert.equal(report.productionInfluence, false); });
test("45 human review defaults NOT_REVIEWED", () => { assert.equal(report.humanReview.state, "NOT_REVIEWED"); packets.forEach((x) => assert.equal(x.humanReview.state, "NOT_REVIEWED")); });
test("46 engine never self-rates SENSIBLE", () => assert.equal(JSON.stringify(report).includes('"state":"SENSIBLE"'), false));
test("47 no numeric pedagogical score", () => assert.equal(hasKey(report, ["qualityScore", "pedagogyScore", "autismScore", "teachingScore", "confidenceScore", "readinessPercentage", "weightedScore", "passPercentage"]), false));
test("48 no production modules import evaluation", () => { const root = path.resolve(__dirname, "../../"); const targets = ["lib/lesson-brain", "lib/mission-runtime", "lib/yimma-os", "server", "app", "ai"].map((x) => path.join(root, x)).filter(fs.existsSync); const source = targets.flatMap((dir) => fs.statSync(dir).isDirectory() ? fs.readdirSync(dir, { recursive: true }).flatMap((entry) => { const full = path.join(dir, entry); return fs.statSync(full).isFile() && /\.(js|ts|tsx)$/.test(entry) ? [fs.readFileSync(full, "utf8")] : []; }) : []).join("\n"); assert(!/adaptive-learning[\\/]product-evaluation/.test(source)); });
test("49 package imports no providers or storage", () => { const dir = path.resolve(__dirname, "../../lib/adaptive-learning/product-evaluation"); const source = fs.readdirSync(dir).filter((x) => x.endsWith(".js")).map((x) => fs.readFileSync(path.join(dir, x), "utf8")).join("\n"); assert(!/require\(["'][^"']*(provider|openai|supabase|storage|mission-runtime|lesson-brain|lesson-player)[^"']*["']\)/i.test(source)); });
test("50 no production modules loaded", () => assert.equal(Object.keys(require.cache).some((file) => /lesson-brain|mission-runtime|lesson-player|provider-adapter|provider-manager|supabase/i.test(file)), false));
test("51 stable checkpoint packet IDs", () => assert.deepStrictEqual(packets.map((x) => x.evaluationPacketId), evaluateBrushHairLongitudinalJourney().map((x) => x.evaluationPacketId)));
test("52 production episode remains reference-only", () => { assert.equal(CURRENT_BRUSH_HAIR_EPISODE.beats.length, 6); assert(Object.isFrozen(CURRENT_BRUSH_HAIR_EPISODE)); });
test("53 hard isolation flags on every checkpoint", () => packets.forEach((x) => { assert.equal(x.productionInfluence, false); assert.equal(x.productionMutation, false); assert.equal(x.persistencePerformed, false); assert.equal(x.providerCallPerformed, false); assert.equal(x.adaptiveStateCommitted, false); assert.equal(x.lessonExecutionPerformed, false); }));
test("54 fifteen ordered checkpoints", () => assert.deepStrictEqual(packets.map((x) => x.sequence), Array.from({ length: 15 }, (_, i) => i + 1)));
test("55 legacy conflict isolated as integration gap", () => assert(report.productionIntegrationGaps.some((x) => /legacy parent-skill shadow path/i.test(x))));
test("56 gold standard is evaluation-only", () => { assert.equal(BRUSH_HAIR_GOLD_STANDARD.status, "PRODUCT_EVALUATION_REFERENCE_ONLY"); assert.equal(BRUSH_HAIR_GOLD_STANDARD.capabilities.length, 14); });

process.stdout.write(`Adaptive product evaluation tests passed: ${passed}\n`);
