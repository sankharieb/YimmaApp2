"use strict";

const { deterministicId } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { createNodeLearnerState } = require("./conceptGraphContracts");
const { assertValidConceptGraph } = require("./conceptGraphValidator");

const PERFORMANCE_TYPES = new Set(["ATTEMPT", "RESPONSE", "SEQUENCE_PERFORMANCE", "PROMPTED_PERFORMANCE", "INDEPENDENT_PERFORMANCE", "ASSESSMENT_RESULT", "GENERALIZATION_PROBE", "CAREGIVER_CONFIRMATION", "REGRESSION_SIGNAL", "MAINTENANCE_SIGNAL"]);
function successful(e) { return /SUCCESS|CORRECT/.test(`${e.correctness} ${e.completionQuality}`) && !/UNSUCCESS|INCORRECT/.test(`${e.correctness} ${e.completionQuality}`); }
function classifyEvidenceTarget(graph, evidence) {
  if (["EXPOSURE", "SESSION_COMPLETION"].includes(evidence.evidenceType)) return deepFreeze({ targetingType: "NON_PERFORMANCE_EXPOSURE", nodeIds: [], learningGoalId: graph.learningGoalId, evidenceId: evidence.evidenceId });
  const direct = graph.nodes.filter((node) => node.evidenceTargetIds.includes(evidence.subskillId)).map((node) => node.nodeId);
  let nodeIds = direct;
  if (evidence.subskillId === "brush_hair.complete_sequence" && ["MINIMAL_PROMPT", "INDEPENDENT"].includes(evidence.promptLevel)) nodeIds = [...new Set([...direct, "brush_hair.reduced_support_performance"])].filter((id) => graph.nodes.some((node) => node.nodeId === id));
  const targetingType = nodeIds.length > 1 ? "MULTI_NODE_EVIDENCE" : nodeIds.length === 1 ? "DIRECT_NODE_EVIDENCE" : "PARENT_GOAL_EVIDENCE";
  return deepFreeze({ targetingType, nodeIds, learningGoalId: graph.learningGoalId, evidenceId: evidence.evidenceId });
}
function deriveNodeLearnerStates({ graph, learnerId, evidence }) {
  assertValidConceptGraph(graph);
  const mappings = evidence.map((item) => ({ item, target: classifyEvidenceTarget(graph, item) }));
  const resolved = new Map();
  for (const node of graph.nodes) {
    const targeted = mappings.filter((x) => x.target.nodeIds.includes(node.nodeId) && PERFORMANCE_TYPES.has(x.item.evidenceType)).map((x) => x.item);
    const acquisitionEvidence = targeted.filter((item) => item.generalizationDimensions.length === 0 || item.evidenceType === "REGRESSION_SIGNAL");
    const prerequisiteStates = node.prerequisiteNodeIds.map((id) => resolved.get(id)?.status || "UNASSESSED");
    const blockedByNodeIds = node.prerequisiteNodeIds.filter((id, i) => !["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(prerequisiteStates[i]));
    let status = acquisitionEvidence.length ? "DEVELOPING" : "UNASSESSED";
    const latest = acquisitionEvidence[acquisitionEvidence.length - 1];
    if (latest && successful(latest)) status = latest.independenceLevel === "INDEPENDENT" && latest.promptLevel === "INDEPENDENT" ? "INDEPENDENTLY_DEMONSTRATED" : "ESTABLISHED";
    if (latest && !successful(latest)) status = "DEVELOPING";
    if (!targeted.length && blockedByNodeIds.length) status = "BLOCKED";
    const state = createNodeLearnerState({ learnerId, learningGoalId: graph.learningGoalId, nodeId: node.nodeId, status, evidenceIds: targeted.map((x) => x.evidenceId), latestEvidenceId: latest?.evidenceId || null, supportRequired: Boolean(latest && latest.promptLevel !== "INDEPENDENT"), currentPromptLevel: latest?.promptLevel || "NOT_OBSERVED", blockedByNodeIds, uncertainties: targeted.length ? [] : ["NO_DIRECT_NODE_EVIDENCE"], independenceState: status === "INDEPENDENTLY_DEMONSTRATED" ? "EXPLICITLY_DEMONSTRATED" : "NOT_ESTABLISHED", generalizationState: "SEPARATE_EXISTING_DIMENSION", retentionState: "SEPARATE_EXISTING_DIMENSION" });
    resolved.set(node.nodeId, state);
  }
  return deepFreeze([...resolved.values()]);
}
function recommendConceptTarget({ graph, learnerId, nodeStates, evidence = [], generalizationState = null }) {
  assertValidConceptGraph(graph);
  const byId = new Map(nodeStates.map((state) => [state.nodeId, state]));
  const eligibleNodes = graph.nodes.filter((node) => node.prerequisiteNodeIds.every((id) => ["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(byId.get(id)?.status)) && !["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(byId.get(node.nodeId)?.status));
  const blockedNodes = graph.nodes.filter((node) => !node.prerequisiteNodeIds.every((id) => ["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(byId.get(id)?.status)) && !["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(byId.get(node.nodeId)?.status));
  const target = eligibleNodes[0] || null;
  const establishedAll = graph.nodes.every((node) => ["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(byId.get(node.nodeId)?.status));
  const body = { contractName: "ConceptTargetRecommendation", contractVersion: "1.0.0", learnerId, learningGoalId: graph.learningGoalId, targetNodeId: target?.nodeId || null, recommendationType: establishedAll && generalizationState && generalizationState !== "GENERALIZED" ? "GENERALIZATION_PRACTICE" : target ? "TARGET_CONCEPT_NODE" : "NO_UNRESOLVED_ELIGIBLE_NODE", reasonCodes: target ? ["EARLIEST_UNRESOLVED_ELIGIBLE_NODE"] : establishedAll ? ["ALL_CONCEPT_NODES_ESTABLISHED"] : ["PREREQUISITES_BLOCK_TARGETS"], blockedNodes: blockedNodes.map((node) => ({ nodeId: node.nodeId, blockedByNodeIds: byId.get(node.nodeId)?.blockedByNodeIds || node.prerequisiteNodeIds })), eligibleNodeIds: eligibleNodes.map((node) => node.nodeId), evidenceIds: evidence.map((item) => item.evidenceId), requiresHumanReview: false, uncertainties: target ? byId.get(target.nodeId)?.uncertainties || [] : [], advisoryOnly: true, productionActive: false, stateMutationPerformed: false, persistencePerformed: false };
  return deepFreeze({ recommendationId: deterministicId("concept_target", body), ...body });
}

module.exports = { classifyEvidenceTarget, deriveNodeLearnerStates, recommendConceptTarget };
