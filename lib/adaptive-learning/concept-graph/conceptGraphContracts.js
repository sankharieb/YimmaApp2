"use strict";

const { deterministicId } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { CONCEPT_GRAPH_VERSION } = require("./conceptGraphConstants");

function copy(value) { return JSON.parse(JSON.stringify(value)); }
function createLearningConceptNode(input) {
  const body = { contractName: "LearningConceptNode", contractVersion: CONCEPT_GRAPH_VERSION, providerNeutral: true, mediaNeutral: true, characterNeutral: true, ...copy(input) };
  body.nodeId ||= deterministicId("concept_node", body);
  return deepFreeze(body);
}
function createLearningConceptGraph(input) {
  const body = { contractName: "LearningConceptGraph", contractVersion: CONCEPT_GRAPH_VERSION, status: "INACTIVE_FOUNDATION", productionActive: false, persistencePerformed: false, ...copy(input) };
  body.graphId ||= deterministicId("concept_graph", body);
  body.nodes = body.nodes.map((node) => createLearningConceptNode(node));
  return deepFreeze(body);
}
function createNodeLearnerState(input) {
  const body = { contractName: "NodeLearnerState", contractVersion: CONCEPT_GRAPH_VERSION, productionActive: false, persistencePerformed: false, ...copy(input) };
  body.nodeLearnerStateId ||= deterministicId("node_state", body);
  return deepFreeze(body);
}

module.exports = { createLearningConceptNode, createLearningConceptGraph, createNodeLearnerState };
