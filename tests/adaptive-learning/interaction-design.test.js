"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { buildBrushHairConceptGraph } = require("../../lib/adaptive-learning/concept-graph");
const {
  INTERACTION_PATTERNS, PATTERN_FAMILIES, validateLearningInteractionIntent, recommendLearningInteractionDesign,
  buildBrushHairInteractionBlueprint, mapCurrentBrushHairEpisodeToInteractionSemantics,
  buildCrossDomainInteractionFixtures, createInteractionDesignReview,
} = require("../../lib/adaptive-learning/interaction-design");

let passed = 0;
function test(name, fn) { fn(); passed += 1; process.stdout.write(`PASS ${name}\n`); }
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function allFrozen(value) { return !value || typeof value !== "object" || Object.isFrozen(value) && Object.values(value).every(allFrozen); }
function hasKey(value, names) { return Boolean(value) && typeof value === "object" && Object.entries(value).some(([key, child]) => names.includes(key) || hasKey(child, names)); }
const graph = buildBrushHairConceptGraph();
const blueprint = buildBrushHairInteractionBlueprint();
const intents = blueprint.interactions;
const intent = (suffix) => intents.find((item) => item.targetNodeId.endsWith(suffix));
const mapping = mapCurrentBrushHairEpisodeToInteractionSemantics();
const cross = buildCrossDomainInteractionFixtures();
const review = createInteractionDesignReview();
function variant(base, patch = {}) {
  const node = graph.nodes.find((x) => x.nodeId === base.targetNodeId);
  return recommendLearningInteractionDesign({ learnerId: base.learnerId, learningGoalId: base.learningGoalId, targetNode: node, nodeState: { nodeLearnerStateId: "variant_state", nodeId: node.nodeId, status: patch.status || "DEVELOPING", evidenceIds: [] }, conceptRecommendation: { recommendationId: "variant_recommendation", requiresHumanReview: false }, scaffoldingRecommendation: { currentLevel: "VERBAL_PROMPT", recommendedTrialLevel: "MINIMAL_PROMPT", action: "FADE", stateChangeCommitted: false }, accessibilityRequirements: ["AAC", "ADDITIONAL_PROCESSING_TIME"], presentationConstraints: ["MATURITY_APPROPRIATE"], preferredPatterns: patch.preferredPatterns || [], generalizationDimension: patch.generalizationDimension || null, generalizationVariation: patch.generalizationVariation || null, retentionCheck: Boolean(patch.retentionCheck), languageUncertainty: Boolean(patch.languageUncertainty), caregiverParticipation: patch.caregiverParticipation || "NOT_REQUIRED" });
}

test("1 interaction validates", () => assert.equal(validateLearningInteractionIntent(intents[0]).valid, true));
test("2 invalid intent fails closed", () => assert.equal(validateLearningInteractionIntent({}).valid, false));
test("3 target required", () => { const x = clone(intents[0]); delete x.targetNodeId; assert(validateLearningInteractionIntent(x).errors.some((e) => e.path === "$.targetNodeId")); });
test("4 objective required", () => { const x = clone(intents[0]); delete x.teachingObjective; assert(validateLearningInteractionIntent(x).errors.some((e) => e.path === "$.teachingObjective")); });
test("5 learner action required", () => { const x = clone(intents[0]); delete x.learnerAction; assert(validateLearningInteractionIntent(x).errors.some((e) => e.path === "$.learnerAction")); });
test("6 evidence created required", () => { const x = clone(intents[0]); x.evidenceCreated = []; assert(validateLearningInteractionIntent(x).errors.some((e) => e.path === "$.evidenceCreated")); });
test("7 evidence not created required", () => { const x = clone(intents[0]); x.evidenceNotCreated = []; assert(validateLearningInteractionIntent(x).errors.some((e) => e.path === "$.evidenceNotCreated")); });
test("8 observation creates exposure only", () => { const x = variant(intent("perform_brushing_action"), { status: "UNASSESSED" }); assert.equal(x.interactionPattern, "OBSERVE_MODEL"); assert.deepStrictEqual(x.evidenceCreated, ["NON_PERFORMANCE_EXPOSURE"]); });
test("9 selection not motor performance", () => assert(intent("recognize_hairbrush").evidenceNotCreated.includes("MOTOR_PERFORMANCE")));
test("10 sequence ordering not physical performance", () => assert(intent("complete_brushing_sequence").evidenceNotCreated.includes("REAL_WORLD_PERFORMANCE_FROM_SCREEN_ORDERING")));
test("11 physical performance not generalization", () => assert(intent("perform_brushing_action").evidenceNotCreated.includes("GENERALIZATION")));
test("12 one response not mastery", () => assert(intent("recognize_hairbrush").evidenceNotCreated.includes("MASTERY_FROM_ONE_RESPONSE")));
test("13 no response distinct", () => { const outcomes = intents[0].learnerAction.possibleOutcomes; assert(outcomes.includes("NO_RESPONSE") && outcomes.includes("INCORRECT_RESPONSE")); });
test("14 did not attempt distinct", () => { const outcomes = intents[0].learnerAction.possibleOutcomes; assert(outcomes.includes("DID_NOT_ATTEMPT") && outcomes.includes("UNABLE_TO_COMPLETE")); });
test("15 caregiver ended distinct", () => assert(intents[0].learnerAction.possibleOutcomes.includes("CAREGIVER_ENDED_ATTEMPT")));
test("16 processing time preserved", () => assert.equal(intents[0].learnerAction.processingTime, "ALLOW_MEANINGFUL_WAIT"));
test("17 accessibility preserved", () => intents.forEach((x) => assert(x.accessibilityRequirements.includes("PRESERVE_LEARNER_SPECIFIC_ACCESSIBILITY"))));
test("18 accessibility not prompt", () => assert(!intents[0].accessibilityRequirements.includes(intents[0].trialScaffoldingLevel)));
test("19 alternative modality semantic", () => { assert.equal(intents[0].learnerAction.alternativeResponseModalitiesAllowed, true); assert(intents[0].allowedModalities.includes("AAC")); });
test("20 motor difficulty does not erase concept", () => assert(!intent("perform_brushing_action").evidenceNotCreated.includes("ERASE_CONCEPT_STATE")));
test("21 wording uncertainty preserved", () => assert(cross.relationship.difficultyEvidenceRequirements.includes("PRESERVE_WORDING_UNCERTAINTY")));
test("22 current scaffold preserved", () => assert.equal(variant(intents[0]).currentScaffoldingLevel, "VERBAL_PROMPT"));
test("23 trial scaffold preserved", () => assert.equal(variant(intents[0]).trialScaffoldingLevel, "MINIMAL_PROMPT"));
test("24 trial does not commit", () => assert.equal(variant(intents[0]).stateChangeCommitted, false));
test("25 reinforcement requires evidence", () => assert.equal(intents[0].reinforcementEligibility, "PERFORMANCE_REINFORCEMENT_IF_SUCCESS_EVIDENCE"));
test("26 closure not success", () => { const close = mapping.beats.find((x) => x.beat === "CELEBRATE"); assert.equal(close.semanticRole, "EPISODE_CLOSURE"); assert(close.evidenceNotCreated.includes("LEARNER_PERFORMANCE")); });
test("27 generalization only when requested", () => assert.equal(intents[0].generalizationDimension, null));
test("28 dimension preserved", () => assert.equal(variant(intents[0], { generalizationDimension: "representation", generalizationVariation: "NOVEL_BRUSH_IMAGE" }).generalizationDimension, "representation"));
test("29 one dimension not expanded", () => { const x = variant(intents[0], { generalizationDimension: "materials", generalizationVariation: "SECOND_BRUSH" }); assert.equal(typeof x.generalizationDimension, "string"); assert.equal(x.generalizationDimension, "materials"); });
test("30 retention avoids reteaching", () => { const x = variant(intents[0], { retentionCheck: true, preferredPatterns: ["RETRIEVAL_RESPONSE"] }); assert.equal(x.interactionPurpose, "RETRIEVAL_CHECK"); assert(!x.instructionalFunctions.includes("MODEL")); });
test("31 caregiver not required default", () => assert.equal(intents[0].caregiverParticipation, "NOT_REQUIRED"));
test("32 caregiver requested only when useful", () => assert.equal(intent("perform_brushing_action").caregiverParticipation, "OPTIONAL_WHEN_REAL_WORLD_EVIDENCE_IS_UNAVAILABLE"));
test("33 deterministic recommendation", () => assert.deepStrictEqual(variant(intents[0]), variant(intents[0])));
test("34 recursively frozen", () => assert.equal(allFrozen(review), true));
test("35 no provider calls", () => assert.equal(review.providerCalls, 0));
test("36 no persistence", () => intents.forEach((x) => assert.equal(x.persistencePerformed, false)));
test("37 no production influence", () => intents.forEach((x) => assert.equal(x.productionInfluence, false)));
test("38 no lesson execution", () => intents.forEach((x) => assert.equal(x.lessonExecutionPerformed, false)));
test("39 no UI implementation", () => assert(!/screenLayout|buttonStyle|cameraImplementation/.test(JSON.stringify(review))));
test("40 no active Knowledge Graph mutation", () => assert.equal(blueprint.productionMutation, false));
test("41 recognition interaction", () => assert.equal(intent("recognize_hairbrush").interactionPattern, "SELECT_FROM_CHOICES"));
test("42 purpose interaction", () => assert.equal(intent("understand_hairbrush_purpose").interactionPattern, "MATCH"));
test("43 target interaction", () => assert.equal(intent("identify_hair_target").interactionPattern, "POINT_OR_IDENTIFY"));
test("44 positioning interaction", () => assert.equal(intent("position_brush_on_hair").interactionPattern, "IMITATE"));
test("45 action interaction", () => assert.equal(intent("perform_brushing_action").interactionPattern, "PERFORM_ACTION"));
test("46 sequence interaction", () => assert.equal(intent("complete_brushing_sequence").interactionPattern, "ORDER_SEQUENCE"));
test("47 evidence boundaries differ", () => assert.equal(new Set(intents.map((x) => x.evidenceCreated.join("|"))).size, 6));
test("48 six beats modeling exposure", () => mapping.beats.forEach((x) => assert(/EXPOSURE|CLOSURE/.test(x.semanticRole))));
test("49 six beats no learner performance", () => assert.equal(mapping.learnerPerformanceEstablished, false));
test("50 six beats reusable", () => assert.equal(mapping.assetsReusable, true));
test("51 node type does not force pattern", () => { const base = intent("perform_brushing_action"); assert.notEqual(variant(base, { status: "UNASSESSED" }).interactionPattern, variant(base, { status: "DEVELOPING" }).interactionPattern); });
test("52 same node multiple patterns", () => { const base = intent("recognize_hairbrush"); assert.equal(variant(base, { preferredPatterns: ["MATCH"] }).interactionPattern, "MATCH"); assert.equal(variant(base, { preferredPatterns: ["SELECT_FROM_CHOICES"] }).interactionPattern, "SELECT_FROM_CHOICES"); });
test("53 same pattern multiple node types", () => { assert.equal(cross.basicAddition.interactionPattern, "SOLVE_PROBLEM"); assert(PATTERN_FAMILIES.PROCEDURE.includes("SOLVE_PROBLEM")); });
test("54 reduced support audited", () => assert.equal(blueprint.reducedSupportNodeAudit.implemented, false));
test("55 independence outside graph", () => assert(/NOT_CONCEPT_NODE/.test(blueprint.independenceRepresentation)));
test("56 generalization outside graph", () => assert(/NOT_CONCEPT_NODE/.test(blueprint.generalizationRepresentation)));
test("57 retention outside graph", () => assert(/NOT_CONCEPT_NODE/.test(blueprint.retentionRepresentation)));
test("58 addition fixture", () => assert.equal(cross.basicAddition.targetNodeId, "addition.combine_quantities"));
test("59 algebra fixture", () => assert.equal(cross.algebra.targetNodeId, "algebra.solve_one_step_equation"));
test("60 interview fixture", () => assert.equal(cross.jobInterview.targetNodeId, "interview.answer_question"));
test("61 relationship fixture", () => assert.equal(cross.relationship.targetNodeId, "relationship.personal_boundaries"));
test("62 mature presentation", () => { assert(cross.algebra.presentationConstraints.includes("ADVANCED_ACADEMIC")); assert(cross.jobInterview.presentationConstraints.includes("ADULT_PROFESSIONAL")); });
test("63 ambiguity can require review", () => assert.equal(cross.relationship.requiresHumanReview, true));
test("64 no childlike assumptions", () => assert(!/childlike interaction|young child/i.test(JSON.stringify(cross))));
test("65 returnability qualitative", () => intents.forEach((x) => assert(x.returnabilityDescriptors.every((item) => typeof item === "string"))));
test("66 no engagement score", () => assert.equal(hasKey(review, ["engagementScore", "returnabilityScore"]), false));
test("67 caregiver insight potential", () => intents.forEach((x) => assert(x.caregiverInsightPotential)));
test("68 caregiver evidence potential", () => intents.forEach((x) => assert(x.caregiverEvidencePotential)));
test("69 caregiver burden risk", () => assert(review.riskAudit.some((x) => x.risk === "CAREGIVER_BURDEN")));
test("70 human review default", () => assert.equal(review.humanReview.state, "NOT_REVIEWED"));
test("71 engine never self approves", () => assert.equal(JSON.stringify(review).includes('"state":"APPROVED"'), false));
test("72 no numeric pedagogy score", () => assert.equal(hasKey(review, ["qualityScore", "pedagogyScore", "engagementScore", "weightedScore", "passPercentage"]), false));
test("73 all patterns canonical", () => intents.forEach((x) => assert(INTERACTION_PATTERNS.includes(x.interactionPattern))));
test("74 risk audit complete", () => assert.equal(review.riskAudit.length, 20));
test("75 no production provider/storage imports", () => { const dir = path.resolve(__dirname, "../../lib/adaptive-learning/interaction-design"); const source = fs.readdirSync(dir).filter((x) => x.endsWith(".js")).map((x) => fs.readFileSync(path.join(dir, x), "utf8")).join("\n"); assert(!/require\(["'][^"']*(provider|openai|storage|supabase|mission-runtime|lesson-brain|lesson-player)[^"']*["']\)/i.test(source)); });
test("76 blueprint has six content interactions", () => assert.equal(blueprint.interactionCount, 6));

process.stdout.write(`Interaction design tests passed: ${passed}\n`);
