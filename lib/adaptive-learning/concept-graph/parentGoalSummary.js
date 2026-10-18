"use strict";

const { deterministicId } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");

function summarizeParentGoal({ graph, learnerId, nodeStates }) {
  const stateById = new Map(nodeStates.map((state) => [state.nodeId, state]));
  const buckets = { establishedNodeIds: [], developingNodeIds: [], blockedNodeIds: [], unassessedNodeIds: [], supportRequiredNodeIds: [], independentlyDemonstratedNodeIds: [] };
  graph.nodes.forEach((node) => {
    const state = stateById.get(node.nodeId);
    const status = state?.status || "UNASSESSED";
    if (["ESTABLISHED", "INDEPENDENTLY_DEMONSTRATED"].includes(status)) buckets.establishedNodeIds.push(node.nodeId);
    if (status === "DEVELOPING") buckets.developingNodeIds.push(node.nodeId);
    if (status === "BLOCKED") buckets.blockedNodeIds.push(node.nodeId);
    if (status === "UNASSESSED") buckets.unassessedNodeIds.push(node.nodeId);
    if (state?.supportRequired) buckets.supportRequiredNodeIds.push(node.nodeId);
    if (status === "INDEPENDENTLY_DEMONSTRATED") buckets.independentlyDemonstratedNodeIds.push(node.nodeId);
  });
  const body = { contractName: "ParentGoalSummary", contractVersion: "1.0.0", learnerId, learningGoalId: graph.learningGoalId, ...buckets, nodeStates: nodeStates.map((x) => ({ nodeId: x.nodeId, status: x.status, supportRequired: x.supportRequired })), noNumericScore: true, childStateMutationPerformed: false, productionActive: false };
  return deepFreeze({ parentGoalSummaryId: deterministicId("parent_goal_summary", body), ...body });
}

module.exports = { summarizeParentGoal };
