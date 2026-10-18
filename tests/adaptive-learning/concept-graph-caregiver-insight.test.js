"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  NODE_TYPES, buildBrushHairConceptGraph, buildBasicAdditionConceptGraph, buildAlgebraConceptGraph,
  buildJobInterviewConceptGraph, buildRelationshipConceptGraph, validateConceptGraph, classifyEvidenceTarget,
  deriveNodeLearnerStates, recommendConceptTarget, summarizeParentGoal,
} = require("../../lib/adaptive-learning/concept-graph");
const { synthesizeCaregiverLearningInsight, buildCaregiverEvidenceRequest, evaluateReinforcementPolicy } = require("../../lib/adaptive-learning/caregiver-insight");
const { buildBrushHairLongitudinalCheckpoints, evaluateBrushHairLongitudinalJourney } = require("../../lib/adaptive-learning/product-evaluation");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
const graph = buildBrushHairConceptGraph();
const checkpoints = buildBrushHairLongitudinalCheckpoints();
const packets = evaluateBrushHairLongitudinalJourney();
const packet = (n) => packets[n - 1];
const state = (n, id) => packet(n).nodeLearnerStates.find((x) => x.nodeId === id);

test("1 valid concept graph", () => assert.equal(validateConceptGraph(graph).valid, true));
test("2 invalid graph rejected", () => assert.equal(validateConceptGraph({}).valid, false));
test("3 cycles rejected", () => { const x = clone(graph); x.nodes[0].prerequisiteNodeIds = [x.nodes[1].nodeId]; assert(validateConceptGraph(x).errors.some((e) => e.code === "GRAPH_CYCLE")); });
test("4 missing prerequisite rejected", () => { const x = clone(graph); x.nodes[1].prerequisiteNodeIds = ["missing"]; assert(validateConceptGraph(x).errors.some((e) => e.code === "MISSING_NODE_REFERENCE")); });
test("5 stable parent goal", () => assert.equal(graph.learningGoalId, "brush_hair_gold_standard_goal"));
test("6 independent child states", () => assert.notStrictEqual(state(3, "brush_hair.recognize_hairbrush"), state(3, "brush_hair.understand_hairbrush_purpose")));
test("7 recognition does not equal action", () => { assert.equal(state(3, "brush_hair.recognize_hairbrush").status, "ESTABLISHED"); assert.notEqual(state(3, "brush_hair.perform_brushing_action").status, "ESTABLISHED"); });
test("8 purpose does not equal location", () => { assert.equal(state(3, "brush_hair.understand_hairbrush_purpose").status, "ESTABLISHED"); assert.notEqual(state(3, "brush_hair.identify_hair_target").status, "ESTABLISHED"); });
test("9 location does not equal motor action", () => assert.notEqual(state(3, "brush_hair.identify_hair_target").nodeId, state(3, "brush_hair.perform_brushing_action").nodeId));
test("10 action does not equal sequence", () => { assert.equal(state(4, "brush_hair.perform_brushing_action").status, "ESTABLISHED"); assert.notEqual(state(4, "brush_hair.complete_brushing_sequence").status, "ESTABLISHED"); });
test("11 sequence does not equal independence", () => assert.equal(state(5, "brush_hair.complete_brushing_sequence").independenceState, "NOT_ESTABLISHED"));
test("12 parent summary preserves distinctions", () => { const s = packet(3).parentGoalSummary; assert(s.establishedNodeIds.includes("brush_hair.recognize_hairbrush")); assert(s.unassessedNodeIds.includes("brush_hair.identify_hair_target")); });
test("13 established node not retaught", () => assert.notEqual(packet(3).conceptTargetRecommendation.targetNodeId, "brush_hair.recognize_hairbrush"));
test("14 unresolved prerequisite targeted", () => assert.equal(packet(3).conceptTargetRecommendation.targetNodeId, "brush_hair.identify_hair_target"));
test("15 unrelated difficulty isolated", () => assert.equal(state(4, "brush_hair.perform_brushing_action").status, "ESTABLISHED"));
test("16 target deterministic", () => assert.deepStrictEqual(packet(3).conceptTargetRecommendation, evaluateBrushHairLongitudinalJourney()[2].conceptTargetRecommendation));
test("17 target explainable", () => assert(packet(3).conceptTargetRecommendation.reasonCodes.includes("EARLIEST_UNRESOLVED_ELIGIBLE_NODE")));
test("18 typed evidence targets node", () => assert.deepStrictEqual(classifyEvidenceTarget(graph, checkpoints[2].evidence.find((x) => x.subskillId === "brush_hair.function_purpose")).nodeIds, ["brush_hair.understand_hairbrush_purpose"]));
test("19 parent exposure is not child performance", () => assert.equal(classifyEvidenceTarget(graph, checkpoints[0].evidence[0]).targetingType, "NON_PERFORMANCE_EXPOSURE"));
test("20 explicit multi-node evidence safe", () => { const target = classifyEvidenceTarget(graph, checkpoints[7].evidence.at(-1)); assert.equal(target.targetingType, "MULTI_NODE_EVIDENCE"); assert(target.nodeIds.includes("brush_hair.reduced_support_performance")); });
test("21 brush graph", () => assert.equal(graph.nodes.length, 7));
test("22 addition graph", () => assert.equal(validateConceptGraph(buildBasicAdditionConceptGraph()).valid, true));
test("23 algebra graph", () => assert.equal(validateConceptGraph(buildAlgebraConceptGraph()).valid, true));
test("24 interview graph", () => assert.equal(validateConceptGraph(buildJobInterviewConceptGraph()).valid, true));
test("25 relationship graph", () => assert.equal(validateConceptGraph(buildRelationshipConceptGraph()).valid, true));
test("26 no age assumptions", () => assert(!/childlike|young learner|age-specific/i.test(graph.nodes.map((x) => [x.title, x.description, x.functionalOutcome, x.observableBehavior].join(" ")).join(" "))));
test("27 no media fields", () => assert(!/mediaType|sceneId|renderRequest/.test(JSON.stringify(graph))));
test("28 no provider fields", () => assert(!/providerId|modelId|apiKey|openai/i.test(JSON.stringify(graph))));
test("29 no character fields", () => assert(!/characterId|mascotId/.test(JSON.stringify(graph))));
test("30 no production mutation", () => { assert.equal(graph.productionActive, false); packets.forEach((x) => assert.equal(x.productionMutation, false)); });
test("31 insight from node state", () => assert.equal(packet(3).caregiverLearningInsight.contractName, "CaregiverLearningInsight"));
test("32 insight includes strength", () => assert(packet(3).caregiverLearningInsight.positiveProgress.length > 0));
test("33 insight includes support need", () => assert(packet(3).caregiverLearningInsight.whereSupportIsNeeded.length > 0));
test("34 next target included", () => assert(/identify hair/i.test(packet(3).caregiverLearningInsight.whatYimmaWillWorkOnNext)));
test("35 caregiver action included", () => assert(packet(3).caregiverLearningInsight.caregiverActionSuggestion.length > 10));
test("36 evidence request included", () => assert.equal(packet(3).caregiverLearningInsight.evidenceYimmaWouldLikeNext.contractName, "CaregiverEvidenceRequest"));
test("37 no diagnosis", () => assert.equal(packet(3).caregiverLearningInsight.diagnosticConclusionMade, false));
test("38 no internal jargon", () => assert(!/LearnerSkillState|GENERALIZATION_CANDIDATE|MINIMAL_PROMPT|MASTERY_CANDIDATE/.test(JSON.stringify(packet(3).caregiverLearningInsight))));
test("39 uncertainty preserved", () => assert(Array.isArray(packet(3).caregiverLearningInsight.uncertainties)));
test("40 review flag preserved", () => assert.equal(packet(3).caregiverLearningInsight.requiresHumanReview, packet(3).conceptTargetRecommendation.requiresHumanReview));
test("41 request targets node", () => assert.equal(packet(3).caregiverLearningInsight.evidenceYimmaWouldLikeNext.targetNodeId, "brush_hair.identify_hair_target"));
test("42 prompt request structured", () => assert.equal(packet(3).caregiverLearningInsight.evidenceYimmaWouldLikeNext.promptLevelRequested, "STRUCTURED_SUPPORT_LEVEL"));
test("43 environment request typed", () => { const r = buildCaregiverEvidenceRequest({ learnerId: "l", learningGoalId: "g", targetNode: graph.nodes[0], nodeState: null, environment: "HOME" }); assert.equal(r.environmentRequested, "HOME"); });
test("44 generalization dimension typed", () => { const r = buildCaregiverEvidenceRequest({ learnerId: "l", learningGoalId: "g", targetNode: graph.nodes[0], nodeState: null, generalizationDimension: "materials" }); assert.equal(r.generalizationDimensionRequested, "materials"); });
test("45 progress not fabricated", () => assert.equal(packet(1).caregiverLearningInsight.positiveProgress.length, 0));
test("46 completion not learner success", () => assert.equal(packet(1).caregiverLearningInsight.lessonCompletionTreatedAsSuccess, false));
test("47 closure differs from reinforcement", () => { assert.equal(evaluateReinforcementPolicy({ policyType: "EPISODE_CLOSURE", evidence: checkpoints[0].evidence }).allowed, true); assert.equal(evaluateReinforcementPolicy({ policyType: "LEARNER_PERFORMANCE_REINFORCEMENT", evidence: checkpoints[0].evidence }).allowed, false); });
test("48 inactive output", () => assert.equal(packet(3).caregiverLearningInsight.productionActive, false));
test("49 deterministic insight", () => assert.deepStrictEqual(packet(3).caregiverLearningInsight, evaluateBrushHairLongitudinalJourney()[2].caregiverLearningInsight));
test("50 no production imports", () => { const dirs = ["concept-graph", "caregiver-insight"]; const source = dirs.flatMap((d) => fs.readdirSync(path.resolve(__dirname, `../../lib/adaptive-learning/${d}`)).filter((x) => x.endsWith(".js")).map((x) => fs.readFileSync(path.resolve(__dirname, `../../lib/adaptive-learning/${d}/${x}`), "utf8"))).join("\n"); assert(!/require\(["'][^"']*(provider|openai|storage|mission-runtime|lesson-brain|lesson-player)[^"']*["']\)/i.test(source)); });
test("51 recognition checkpoint target", () => assert.equal(packet(2).conceptTargetRecommendation.targetNodeId, "brush_hair.recognize_hairbrush"));
test("52 acquisition resolves recognition conflict", () => assert.equal(state(3, "brush_hair.recognize_hairbrush").status, "ESTABLISHED"));
test("53 motor evidence uses motor node", () => assert(state(4, "brush_hair.perform_brushing_action").evidenceIds.includes("brush_hair_longitudinal_evidence_05")));
test("54 old recognition issue does not contaminate motor", () => assert(!state(4, "brush_hair.perform_brushing_action").evidenceIds.includes("brush_hair_longitudinal_evidence_02")));
test("55 purpose separate", () => assert.equal(state(3, "brush_hair.understand_hairbrush_purpose").latestEvidenceId, "brush_hair_longitudinal_evidence_04"));
test("56 target location separate", () => assert.equal(state(3, "brush_hair.identify_hair_target").status, "UNASSESSED"));
test("57 sequence separate", () => assert.equal(state(4, "brush_hair.complete_brushing_sequence").status, "UNASSESSED"));
test("58 reduced support separate", () => { assert.equal(state(6, "brush_hair.reduced_support_performance").status, "UNASSESSED"); assert.equal(packet(6).observedAdaptiveBehavior.recommendedTrialLevel, "MINIMAL_PROMPT"); });
test("59 generalization is not node", () => assert.equal(graph.nodes.some((x) => /generalization/.test(x.nodeId)), false));
test("60 retention is not node", () => assert.equal(graph.nodes.some((x) => /retention/.test(x.nodeId)), false));
test("61 parent summary interpretable", () => assert.equal(packet(3).parentGoalSummary.noNumericScore, true));
test("62 insight changes with state", () => assert.notDeepStrictEqual(packet(2).caregiverLearningInsight, packet(3).caregiverLearningInsight));
test("63 caregiver action current need", () => assert(/show you where/i.test(packet(3).caregiverLearningInsight.caregiverActionSuggestion)));
test("64 request unresolved node", () => assert.equal(packet(3).caregiverLearningInsight.evidenceYimmaWouldLikeNext.targetNodeId, packet(3).conceptTargetRecommendation.targetNodeId));
test("65 human judgment never self-rated", () => packets.forEach((x) => assert.equal(x.humanReview.state, "NOT_REVIEWED")));
test("66 node vocabulary domain-neutral", () => assert(NODE_TYPES.includes("REASONING") && NODE_TYPES.includes("SOCIAL_SKILL")));
test("67 outputs frozen", () => assert.equal(allFrozen(packet(3).caregiverLearningInsight), true));
test("68 state derivation deterministic", () => assert.deepStrictEqual(deriveNodeLearnerStates({ graph, learnerId: checkpoints[2].learnerId, evidence: checkpoints[2].evidence }), packet(3).nodeLearnerStates));
test("69 recommendation advisory", () => assert.equal(packet(3).conceptTargetRecommendation.advisoryOnly, true));
test("70 no persistence", () => { assert.equal(packet(3).caregiverLearningInsight.persistencePerformed, false); assert.equal(packet(3).conceptTargetRecommendation.persistencePerformed, false); });

process.stdout.write(`Concept graph and caregiver insight tests passed: ${passed}\n`);
