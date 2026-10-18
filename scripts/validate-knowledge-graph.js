const fs = require("fs");
const path = require("path");
const Ajv2020 = require("ajv/dist/2020");

const KNOWLEDGE_GRAPH_ROOT = path.resolve(__dirname, "..", "data", "knowledge-graph");
const ALLOWED_EDGE_TYPES = new Set([
  "requires",
  "supports",
  "breaks_down_into",
  "generalizes_to",
  "assessed_by",
  "taught_by",
  "rendered_with",
  "performed_by_yimma_as",
  "reinforced_by",
  "contraindicated_by",
  "adapted_for",
]);
const EDGE_TARGET_TYPES = {
  assessed_by: new Set(["assessment"]),
  taught_by: new Set(["strategy"]),
  rendered_with: new Set(["scene_template"]),
  performed_by_yimma_as: new Set(["character_action"]),
  reinforced_by: new Set(["reinforcement"]),
};
const ID_PATTERN = /^[a-z0-9]+(?:_[a-z0-9]+)*$/;
const PROVIDER_TERMS = ["openai", "leonardo", "runway", "sora", "kling", "gpt", "prompt"];
const PROMPT_ALLOWLIST = new Set(["prompt_fading", "prompted_assessment", "prompted"]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadSchema(name) {
  return readJson(path.join(KNOWLEDGE_GRAPH_ROOT, "schemas", name));
}

function createAjv() {
  return new Ajv2020({ allErrors: true, strict: false });
}

function formatAjvErrors(errors, label) {
  return (errors || []).map((error) => {
    const instancePath = error.instancePath || "/";
    return `${label}${instancePath} ${error.message}`;
  });
}

function isPromptException(value) {
  const normalized = String(value || "").toLowerCase();
  return [...PROMPT_ALLOWLIST].some((allowed) => normalized.includes(allowed));
}

function containsForbiddenProviderTerm(value) {
  const normalized = String(value || "").toLowerCase();
  return PROVIDER_TERMS.find((term) => {
    if (term === "prompt" && isPromptException(normalized)) {
      return false;
    }
    return normalized.includes(term);
  }) || null;
}

function validateId(id, fieldLabel, errors) {
  if (!ID_PATTERN.test(id)) {
    errors.push(`${fieldLabel} must be lowercase snake_case: ${id}`);
  }
  const providerTerm = containsForbiddenProviderTerm(id);
  if (providerTerm) {
    errors.push(`${fieldLabel} contains provider-specific contamination "${providerTerm}": ${id}`);
  }
}

function scanForProviderContamination(value, label, errors) {
  if (typeof value === "string") {
    const providerTerm = containsForbiddenProviderTerm(value);
    if (providerTerm && providerTerm !== "prompt") {
      errors.push(`${label} contains provider-specific contamination "${providerTerm}": ${value}`);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanForProviderContamination(item, `${label}[${index}]`, errors));
    return;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, item]) => {
      scanForProviderContamination(item, `${label}.${key}`, errors);
    });
  }
}

function resolveGraphRoot(customRoot) {
  return path.resolve(customRoot || KNOWLEDGE_GRAPH_ROOT);
}

function loadManifest(graphRoot) {
  const manifestPath = path.join(graphRoot, "graph-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Manifest not found: ${manifestPath}`);
  }
  return { manifestPath, manifest: readJson(manifestPath) };
}

function loadGraphBundleFiles(graphRoot, manifest) {
  const fileSet = new Set([...(manifest.nodeFiles || []), ...(manifest.edgeFiles || [])]);
  return [...fileSet].map((relativePath) => {
    const absolutePath = path.join(graphRoot, relativePath);
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Graph file not found: ${absolutePath}`);
    }
    return {
      relativePath,
      absolutePath,
      data: readJson(absolutePath),
    };
  });
}

function validateBundleStructure(bundle, errors) {
  if (!Array.isArray(bundle.data.nodes)) {
    errors.push(`Graph file ${bundle.relativePath} must include a nodes array.`);
  }
  if (!Array.isArray(bundle.data.edges)) {
    errors.push(`Graph file ${bundle.relativePath} must include an edges array.`);
  }
}

function detectRequiresCycles(nodeMap, edges, errors) {
  const adjacency = new Map();
  Object.keys(nodeMap).forEach((nodeId) => adjacency.set(nodeId, []));
  edges
    .filter((edge) => edge.relationshipType === "requires")
    .forEach((edge) => {
      if (adjacency.has(edge.fromNodeId) && adjacency.has(edge.toNodeId)) {
        adjacency.get(edge.fromNodeId).push(edge.toNodeId);
      }
    });

  const visiting = new Set();
  const visited = new Set();

  function dfs(nodeId, trail) {
    if (visiting.has(nodeId)) {
      const cycleTrail = [...trail, nodeId].join(" -> ");
      errors.push(`Circular prerequisite loop detected: ${cycleTrail}`);
      return;
    }
    if (visited.has(nodeId)) {
      return;
    }
    visiting.add(nodeId);
    const neighbors = adjacency.get(nodeId) || [];
    neighbors.forEach((neighbor) => dfs(neighbor, [...trail, nodeId]));
    visiting.delete(nodeId);
    visited.add(nodeId);
  }

  Object.keys(nodeMap).forEach((nodeId) => dfs(nodeId, []));
}

function validateKnowledgeGraph(customRoot) {
  const graphRoot = resolveGraphRoot(customRoot);
  const errors = [];
  const warnings = [];
  const ajv = createAjv();
  const manifestSchema = loadSchema("graph-manifest.schema.json");
  const nodeSchema = loadSchema("graph-node.schema.json");
  const edgeSchema = loadSchema("graph-edge.schema.json");
  const validateManifest = ajv.compile(manifestSchema);
  const validateNode = ajv.compile(nodeSchema);
  const validateEdge = ajv.compile(edgeSchema);

  const { manifestPath, manifest } = loadManifest(graphRoot);
  if (!validateManifest(manifest)) {
    errors.push(...formatAjvErrors(validateManifest.errors, `Manifest ${manifestPath} `));
  }

  const bundles = loadGraphBundleFiles(graphRoot, manifest);
  bundles.forEach((bundle) => validateBundleStructure(bundle, errors));

  const nodeMap = {};
  const edgeIds = new Set();
  const nodeUsage = new Map();
  const allEdges = [];

  bundles.forEach((bundle) => {
    const nodes = Array.isArray(bundle.data.nodes) ? bundle.data.nodes : [];
    const edges = Array.isArray(bundle.data.edges) ? bundle.data.edges : [];

    nodes.forEach((node, index) => {
      if (!validateNode(node)) {
        errors.push(...formatAjvErrors(validateNode.errors, `Node ${bundle.relativePath}#nodes[${index}] `));
      }
      validateId(node.id, `Node id`, errors);
      (node.aliases || []).forEach((alias) => validateId(alias, `Node alias`, errors));
      scanForProviderContamination(node.displayName, `Node ${node.id}.displayName`, errors);
      scanForProviderContamination(node.description, `Node ${node.id}.description`, errors);
      scanForProviderContamination(node.metadata, `Node ${node.id}.metadata`, errors);

      if (nodeMap[node.id]) {
        errors.push(`Duplicate node ID detected: ${node.id}`);
      } else {
        nodeMap[node.id] = node;
        nodeUsage.set(node.id, 0);
      }

      if (node.status === "deprecated" && !node.deprecationNote && !node.replacementNodeId) {
        errors.push(`Deprecated node ${node.id} requires a deprecationNote or replacementNodeId.`);
      }
    });

    edges.forEach((edge, index) => {
      if (!validateEdge(edge)) {
        errors.push(...formatAjvErrors(validateEdge.errors, `Edge ${bundle.relativePath}#edges[${index}] `));
      }
      validateId(edge.id, `Edge id`, errors);
      validateId(edge.fromNodeId, `Edge fromNodeId`, errors);
      validateId(edge.toNodeId, `Edge toNodeId`, errors);
      scanForProviderContamination(edge.rationale, `Edge ${edge.id}.rationale`, errors);
      scanForProviderContamination(edge.metadata, `Edge ${edge.id}.metadata`, errors);

      if (edgeIds.has(edge.id)) {
        errors.push(`Duplicate edge ID detected: ${edge.id}`);
      } else {
        edgeIds.add(edge.id);
      }

      if (!ALLOWED_EDGE_TYPES.has(edge.relationshipType)) {
        errors.push(`Invalid edge type "${edge.relationshipType}" on edge ${edge.id}`);
      }

      allEdges.push(edge);
    });
  });

  manifest.rootDomainIds.forEach((domainId) => {
    if (!nodeMap[domainId]) {
      errors.push(`Root domain ID not found in graph nodes: ${domainId}`);
    }
  });

  allEdges.forEach((edge) => {
    const fromNode = nodeMap[edge.fromNodeId];
    const toNode = nodeMap[edge.toNodeId];

    if (!fromNode) {
      errors.push(`Edge ${edge.id} references missing fromNodeId ${edge.fromNodeId}`);
    } else {
      nodeUsage.set(edge.fromNodeId, (nodeUsage.get(edge.fromNodeId) || 0) + 1);
    }
    if (!toNode) {
      errors.push(`Edge ${edge.id} references missing toNodeId ${edge.toNodeId}`);
    } else {
      nodeUsage.set(edge.toNodeId, (nodeUsage.get(edge.toNodeId) || 0) + 1);
    }

    if (toNode && EDGE_TARGET_TYPES[edge.relationshipType]) {
      const allowed = EDGE_TARGET_TYPES[edge.relationshipType];
      if (!allowed.has(toNode.nodeType)) {
        errors.push(
          `Edge ${edge.id} has invalid target nodeType "${toNode.nodeType}" for relationship "${edge.relationshipType}"`
        );
      }
    }

    if ((fromNode && fromNode.status === "deprecated") || (toNode && toNode.status === "deprecated")) {
      if (!edge.migrationNote && manifest.migrationNotes.length === 0) {
        errors.push(`Deprecated node usage on edge ${edge.id} requires a migration note.`);
      }
    }
  });

  Object.entries(nodeMap).forEach(([nodeId, node]) => {
    if ((nodeUsage.get(nodeId) || 0) === 0) {
      errors.push(`Orphaned node detected with no relationships: ${nodeId}`);
    }
  });

  detectRequiresCycles(nodeMap, allEdges, errors);

  return {
    valid: errors.length === 0,
    graphVersion: manifest.graphVersion,
    errors,
    warnings,
    manifestPath,
    graphRoot,
  };
}

function printResult(result) {
  console.log(`Knowledge Graph validation ${result.valid ? "PASS" : "FAIL"}`);
  console.log(`Graph version: ${result.graphVersion}`);
  console.log(`Graph root: ${result.graphRoot}`);
  if (result.errors.length > 0) {
    console.log("Errors:");
    result.errors.forEach((error) => console.log(`- ${error}`));
  }
  if (result.warnings.length > 0) {
    console.log("Warnings:");
    result.warnings.forEach((warning) => console.log(`- ${warning}`));
  }
}

if (require.main === module) {
  try {
    const targetRoot = process.argv[2];
    const result = validateKnowledgeGraph(targetRoot);
    printResult(result);
    process.exit(result.valid ? 0 : 1);
  } catch (error) {
    console.error("Knowledge Graph validation error:");
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

module.exports = {
  ALLOWED_EDGE_TYPES,
  PROVIDER_TERMS,
  validateKnowledgeGraph,
};
