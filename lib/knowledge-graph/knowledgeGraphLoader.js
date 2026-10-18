"use strict";

const fs = require("fs");
const path = require("path");
const { NODE_TYPES } = require("./knowledgeGraphTypes");

const DEFAULT_GRAPH_ROOT = path.resolve(__dirname, "..", "..", "data", "knowledge-graph");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureFileExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`${label} not found: ${filePath}`);
  }
}

function addEdgeIndex(index, nodeId, entry) {
  if (!index.has(nodeId)) {
    index.set(nodeId, []);
  }
  index.get(nodeId).push(entry);
}

function uniqueRelativePaths(manifest) {
  return [...new Set([...(manifest.nodeFiles || []), ...(manifest.edgeFiles || [])])];
}

function buildAliasIndex(nodes) {
  const aliasToCanonicalId = new Map();

  for (const node of nodes) {
    aliasToCanonicalId.set(node.id, node.id);
    for (const alias of node.aliases || []) {
      if (!aliasToCanonicalId.has(alias)) {
        aliasToCanonicalId.set(alias, node.id);
      }
    }
  }

  return aliasToCanonicalId;
}

function loadKnowledgeGraph(graphRoot = DEFAULT_GRAPH_ROOT) {
  const resolvedRoot = path.resolve(graphRoot);
  const manifestPath = path.join(resolvedRoot, "graph-manifest.json");
  ensureFileExists(manifestPath, "Knowledge Graph manifest");

  const manifest = readJson(manifestPath);
  const bundles = uniqueRelativePaths(manifest).map((relativePath) => {
    const absolutePath = path.join(resolvedRoot, relativePath);
    ensureFileExists(absolutePath, "Knowledge Graph bundle");
    return {
      relativePath,
      absolutePath,
      data: readJson(absolutePath),
    };
  });

  const nodeById = new Map();
  const edgeById = new Map();
  const domainSkillIndex = new Map();
  const outgoingByNodeId = new Map();
  const incomingByNodeId = new Map();

  for (const bundle of bundles) {
    for (const node of bundle.data.nodes || []) {
      if (!nodeById.has(node.id)) {
        nodeById.set(node.id, node);
      }
    }

    for (const edge of bundle.data.edges || []) {
      if (edgeById.has(edge.id)) {
        continue;
      }

      edgeById.set(edge.id, edge);
      addEdgeIndex(outgoingByNodeId, edge.fromNodeId, edge);
      addEdgeIndex(incomingByNodeId, edge.toNodeId, edge);
    }
  }

  const nodes = [...nodeById.values()];
  const edges = [...edgeById.values()];
  const aliasToCanonicalId = buildAliasIndex(nodes);

  for (const edge of edges) {
    if (edge.relationshipType !== "supports") {
      continue;
    }

    const fromNode = nodeById.get(edge.fromNodeId);
    const toNode = nodeById.get(edge.toNodeId);

    if (!fromNode || !toNode) {
      continue;
    }

    if (fromNode.nodeType === NODE_TYPES.DOMAIN && toNode.nodeType === NODE_TYPES.SKILL) {
      if (!domainSkillIndex.has(fromNode.id)) {
        domainSkillIndex.set(fromNode.id, []);
      }
      domainSkillIndex.get(fromNode.id).push(toNode.id);
    }
  }

  return {
    graphRoot: resolvedRoot,
    manifestPath,
    manifest,
    bundles,
    nodes,
    edges,
    nodeById,
    edgeById,
    aliasToCanonicalId,
    outgoingByNodeId,
    incomingByNodeId,
    domainSkillIndex,
  };
}

module.exports = {
  DEFAULT_GRAPH_ROOT,
  loadKnowledgeGraph,
};
