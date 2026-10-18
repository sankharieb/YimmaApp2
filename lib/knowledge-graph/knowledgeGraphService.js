"use strict";

const { loadKnowledgeGraph, DEFAULT_GRAPH_ROOT } = require("./knowledgeGraphLoader");
const { NODE_TYPES, RELATIONSHIP_TYPES } = require("./knowledgeGraphTypes");
const { validateKnowledgeGraph } = require("../../scripts/validate-knowledge-graph");

function cloneValue(value) {
  return JSON.parse(JSON.stringify(value));
}

function createKnowledgeGraphService(options = {}) {
  const graphRoot = options.graphRoot || DEFAULT_GRAPH_ROOT;
  let graphCache = loadKnowledgeGraph(graphRoot);

  function reload() {
    graphCache = loadKnowledgeGraph(graphRoot);
    return graphCache;
  }

  function resolveCanonicalId(alias) {
    if (!alias) {
      return null;
    }
    return graphCache.aliasToCanonicalId.get(alias) || null;
  }

  function requireCanonicalId(nodeId) {
    const canonicalId = resolveCanonicalId(nodeId);
    if (!canonicalId) {
      throw new Error(`Knowledge Graph node not found: ${nodeId}`);
    }
    return canonicalId;
  }

  function getNode(nodeId) {
    const canonicalId = requireCanonicalId(nodeId);
    return cloneValue(graphCache.nodeById.get(canonicalId));
  }

  function requireTypedNode(nodeId, expectedType) {
    const node = getNode(nodeId);
    if (node.nodeType !== expectedType) {
      throw new Error(`Knowledge Graph node ${node.id} is ${node.nodeType}, expected ${expectedType}`);
    }
    return node;
  }

  function getOutgoingRelatedNodes(nodeId, relationshipType) {
    const canonicalId = requireCanonicalId(nodeId);
    const edges = graphCache.outgoingByNodeId.get(canonicalId) || [];
    return edges
      .filter((edge) => edge.relationshipType === relationshipType)
      .map((edge) => graphCache.nodeById.get(edge.toNodeId))
      .filter(Boolean)
      .map(cloneValue);
  }

  function getGraphVersion() {
    return graphCache.manifest.graphVersion;
  }

  function getSkill(skillId) {
    return requireTypedNode(skillId, NODE_TYPES.SKILL);
  }

  function getPrerequisites(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.REQUIRES);
  }

  function getSubskills(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.BREAKS_DOWN_INTO);
  }

  function getTeachingStrategies(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.TAUGHT_BY);
  }

  function getSceneTemplates(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.RENDERED_WITH);
  }

  function getCharacterActions(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.PERFORMED_BY_YIMMA_AS);
  }

  function getAssessmentMethods(skillId) {
    requireTypedNode(skillId, NODE_TYPES.SKILL);
    return getOutgoingRelatedNodes(skillId, RELATIONSHIP_TYPES.ASSESSED_BY);
  }

  function listSkillsByDomain(domainId) {
    const rootDomain = requireTypedNode(domainId, NODE_TYPES.DOMAIN);
    const queue = [rootDomain.id];
    const visited = new Set();
    const discoveredSkillIds = new Set();

    while (queue.length > 0) {
      const currentId = queue.shift();
      if (visited.has(currentId)) {
        continue;
      }
      visited.add(currentId);

      const edges = graphCache.outgoingByNodeId.get(currentId) || [];
      for (const edge of edges) {
        if (edge.relationshipType !== RELATIONSHIP_TYPES.SUPPORTS) {
          continue;
        }

        const targetNode = graphCache.nodeById.get(edge.toNodeId);
        if (!targetNode) {
          continue;
        }

        if (targetNode.nodeType === NODE_TYPES.DOMAIN) {
          queue.push(targetNode.id);
        } else if (targetNode.nodeType === NODE_TYPES.SKILL) {
          discoveredSkillIds.add(targetNode.id);
        }
      }
    }

    return [...discoveredSkillIds].map((id) => cloneValue(graphCache.nodeById.get(id)));
  }

  function findRelatedConcepts(nodeId) {
    const canonicalId = requireCanonicalId(nodeId);
    const related = [];
    const seen = new Set();
    const outgoing = graphCache.outgoingByNodeId.get(canonicalId) || [];
    const incoming = graphCache.incomingByNodeId.get(canonicalId) || [];

    function addRelated(direction, edge, otherNodeId) {
      if (seen.has(`${direction}:${edge.id}:${otherNodeId}`)) {
        return;
      }
      const node = graphCache.nodeById.get(otherNodeId);
      if (!node) {
        return;
      }
      seen.add(`${direction}:${edge.id}:${otherNodeId}`);
      related.push({
        direction,
        relationshipType: edge.relationshipType,
        edgeId: edge.id,
        node: cloneValue(node),
      });
    }

    for (const edge of outgoing) {
      addRelated("outgoing", edge, edge.toNodeId);
    }
    for (const edge of incoming) {
      addRelated("incoming", edge, edge.fromNodeId);
    }

    return related;
  }

  function validateGraph() {
    return validateKnowledgeGraph(graphRoot);
  }

  return {
    getGraphVersion,
    getNode,
    getSkill,
    getPrerequisites,
    getSubskills,
    getTeachingStrategies,
    getSceneTemplates,
    getCharacterActions,
    getAssessmentMethods,
    resolveCanonicalId,
    listSkillsByDomain,
    findRelatedConcepts,
    validateGraph,
    reload,
  };
}

module.exports = {
  createKnowledgeGraphService,
};
