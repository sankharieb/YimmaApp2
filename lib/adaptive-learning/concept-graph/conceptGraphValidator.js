"use strict";

const { NODE_TYPES, NODE_STATUSES } = require("./conceptGraphConstants");

function validateConceptGraph(graph) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });
  if (!graph || graph.contractName !== "LearningConceptGraph") add("INVALID_GRAPH", "$", "LearningConceptGraph required");
  if (!graph?.learningGoalId) add("REQUIRED_FIELD", "$.learningGoalId", "learningGoalId required");
  if (!Array.isArray(graph?.nodes) || !graph.nodes.length) add("REQUIRED_FIELD", "$.nodes", "nodes required");
  const ids = new Set();
  for (const [index, node] of (graph?.nodes || []).entries()) {
    const path = `$.nodes[${index}]`;
    if (!node.nodeId || ids.has(node.nodeId)) add("INVALID_NODE_ID", `${path}.nodeId`, "nodeId must be unique");
    ids.add(node.nodeId);
    if (node.learningGoalId !== graph.learningGoalId) add("GOAL_MISMATCH", `${path}.learningGoalId`, "node must belong to graph goal");
    if (!NODE_TYPES.includes(node.nodeType)) add("INVALID_NODE_TYPE", `${path}.nodeType`, "unsupported node type");
    if (!NODE_STATUSES.includes(node.status)) add("INVALID_STATUS", `${path}.status`, "unsupported status");
    ["title", "description", "domain", "functionalOutcome", "observableBehavior", "cognitiveComplexity"].forEach((key) => { if (!node[key]) add("REQUIRED_FIELD", `${path}.${key}`, `${key} required`); });
    ["childNodeIds", "prerequisiteNodeIds", "supportsNodeIds", "evidenceRequirements", "presentationConstraints", "evidenceTargetIds"].forEach((key) => { if (!Array.isArray(node[key])) add("REQUIRED_FIELD", `${path}.${key}`, `${key} must be an array`); });
    if (node.providerNeutral !== true || node.mediaNeutral !== true || node.characterNeutral !== true) add("NEUTRALITY_REQUIRED", path, "node must be provider/media/character neutral");
    const semanticText = [node.title, node.description, node.functionalOutcome, node.observableBehavior, ...(node.presentationConstraints || [])].join(" ");
    if (/childlike|cartoon|mascot|openai|rendered scene/i.test(semanticText)) add("PRESENTATION_CONTAMINATION", path, "node contains downstream presentation/provider semantics");
  }
  const edges = new Map((graph?.nodes || []).map((node) => [node.nodeId, [...node.prerequisiteNodeIds, ...node.childNodeIds]]));
  for (const [id, targets] of edges) targets.forEach((target) => { if (!ids.has(target)) add("MISSING_NODE_REFERENCE", `$.nodes.${id}`, `Missing node ${target}`); });
  const visiting = new Set(); const visited = new Set();
  function visit(id) { if (visiting.has(id)) return true; if (visited.has(id)) return false; visiting.add(id); for (const next of edges.get(id) || []) if (visit(next)) return true; visiting.delete(id); visited.add(id); return false; }
  for (const id of ids) if (visit(id)) { add("GRAPH_CYCLE", "$.nodes", "cycle detected"); break; }
  return { valid: errors.length === 0, errors, value: graph };
}
function assertValidConceptGraph(graph) { const result = validateConceptGraph(graph); if (!result.valid) { const error = new Error(`CONCEPT_GRAPH_VALIDATION_FAILED:${result.errors.map((x) => x.code).join(",")}`); error.code = "CONCEPT_GRAPH_VALIDATION_FAILED"; error.errors = result.errors; throw error; } return graph; }

module.exports = { validateConceptGraph, assertValidConceptGraph };
