"use strict";

const fs = require("fs");
const path = require("path");
const { clone, normalizeCanonicalSkillId, validateGraphVersion } = require("./validation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function nowIso() {
  return new Date().toISOString();
}

function createSkillProgressRepository(options = {}) {
  const childProfileRepository = options.childProfileRepository;
  const observationRepository = options.observationRepository;
  const knowledgeGraphService = options.knowledgeGraphService;
  const evidenceEngine = options.evidenceEngine;
  const confidenceEngine = options.confidenceEngine;

  function getProgressPath(childId) {
    if (!childProfileRepository || typeof childProfileRepository.getSkillProgressPath !== "function") {
      throw new Error("childProfileRepository with getSkillProgressPath is required");
    }
    return childProfileRepository.getSkillProgressPath(childId);
  }

  function loadProgressState(childId) {
    return readJson(getProgressPath(childId), {
      childId,
      graphVersion: knowledgeGraphService.getGraphVersion(),
      updatedAt: null,
      items: {},
      history: [],
    });
  }

  function saveProgressState(childId, state) {
    writeJson(getProgressPath(childId), state);
  }

  function getSkillProgress(childId, skillId) {
    childProfileRepository.getChildProfile(childId);
    const canonicalSkillId = normalizeCanonicalSkillId(skillId, knowledgeGraphService);
    const state = loadProgressState(childId);
    const progress = state.items[canonicalSkillId];
    if (!progress) {
      throw new Error(`Skill progress not found for ${childId}:${canonicalSkillId}`);
    }
    return clone(progress);
  }

  function updateSkillProgress(childId, progress) {
    childProfileRepository.getChildProfile(childId);
    const canonicalSkillId = normalizeCanonicalSkillId(progress.skillId, knowledgeGraphService);
    const state = loadProgressState(childId);
    const timestamp = nowIso();
    const nextProgress = {
      ...clone(progress),
      skillId: canonicalSkillId,
      childId,
      graphVersion: validateGraphVersion(progress.graphVersion || state.graphVersion || null, knowledgeGraphService),
      updatedAt: timestamp,
    };

    state.graphVersion = nextProgress.graphVersion;
    state.updatedAt = timestamp;
    state.items[canonicalSkillId] = nextProgress;
    state.history.push({
      eventId: `${childId}_${canonicalSkillId}_${Date.now()}`,
      skillId: canonicalSkillId,
      at: timestamp,
      status: nextProgress.status,
      confidence: nextProgress.confidence,
      mastery: nextProgress.mastery,
    });
    saveProgressState(childId, state);
    return clone(nextProgress);
  }

  function listSkillProgress(childId) {
    childProfileRepository.getChildProfile(childId);
    const state = loadProgressState(childId);
    return Object.values(state.items)
      .map(clone)
      .sort((left, right) => String(left.skillId).localeCompare(String(right.skillId)));
  }

  function recalculateSkillProgress(childId, skillId) {
    childProfileRepository.getChildProfile(childId);
    const canonicalSkillId = normalizeCanonicalSkillId(skillId, knowledgeGraphService);
    const skillNode = knowledgeGraphService.getSkill(canonicalSkillId);
    const observations = observationRepository.listObservationsForChild(childId, { skillId: canonicalSkillId });
    const weightedEvidence = evidenceEngine.buildWeightedEvidence(observations, {
      skillId: canonicalSkillId,
    });

    const state = loadProgressState(childId);
    const prerequisiteNodes = knowledgeGraphService.getPrerequisites(canonicalSkillId);
    const subskillNodes = knowledgeGraphService.getSubskills(canonicalSkillId);
    const prerequisiteProgress = prerequisiteNodes
      .map((node) => state.items[node.id] || null)
      .filter(Boolean);
    const subskillProgress = subskillNodes
      .map((node) => state.items[node.id] || null)
      .filter(Boolean);
    const confidence = confidenceEngine.calculateSkillConfidence(weightedEvidence, {
      skillNode,
      prerequisiteProgress,
      subskillProgress,
    });

    const missingPrerequisiteSkillIds = prerequisiteNodes
      .filter((node) => {
        const progress = state.items[node.id];
        return !progress || !["functional", "mastered", "generalized", "maintenance"].includes(progress.status);
      })
      .map((node) => node.id);

    const nextProgress = {
      childId,
      skillId: canonicalSkillId,
      domain: skillNode.metadata?.developmentalDomain || skillNode.metadata?.category || "unknown",
      status: confidence.status,
      mastery: confidence.mastery,
      confidence: confidence.confidence,
      masteryScore: confidence.mastery,
      confidenceScore: confidence.confidence,
      developmentalAgeEstimateMonths: null,
      promptDependenceLevel: confidence.promptDependenceLevel,
      generalizationContexts: skillNode.metadata?.generalizationContexts || [],
      prerequisiteSkillIds: prerequisiteNodes.map((node) => node.id),
      missingPrerequisiteSkillIds,
      subskillIds: subskillNodes.map((node) => node.id),
      firstObservedAt: confidence.firstObservedAt,
      lastObservedAt: confidence.lastObservedAt,
      lastMeaningfulChangeAt: nowIso(),
      evidenceSummary: confidence.evidenceSummary,
      reviewIntervalDays: confidence.status === "maintenance" ? 21 : confidence.status === "generalized" ? 14 : confidence.status === "mastered" ? 10 : 7,
      graphVersion: knowledgeGraphService.getGraphVersion(),
      evidenceFactors: confidence.evidenceFactors,
      regressionSignals: confidence.regressionSignals,
    };

    return updateSkillProgress(childId, nextProgress);
  }

  return {
    getSkillProgress,
    updateSkillProgress,
    listSkillProgress,
    recalculateSkillProgress,
  };
}

module.exports = {
  createSkillProgressRepository,
};
