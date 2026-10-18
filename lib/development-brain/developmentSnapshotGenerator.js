"use strict";

const fs = require("fs");
const path = require("path");
const { clone, validateGraphVersion } = require("./validation");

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

function average(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function createDevelopmentSnapshotGenerator(options = {}) {
  const snapshotsRoot = path.resolve(options.snapshotsRoot || path.join(process.cwd(), "data", "development-brain", "snapshots"));
  const knowledgeGraphService = options.knowledgeGraphService;
  ensureDir(snapshotsRoot);

  function getSnapshotPath(childId) {
    return path.join(snapshotsRoot, `${childId}.json`);
  }

  function loadSnapshotState(childId) {
    return readJson(getSnapshotPath(childId), {
      childId,
      snapshots: [],
    });
  }

  function saveSnapshotState(childId, state) {
    writeJson(getSnapshotPath(childId), state);
  }

  function buildStrengths(skillProgressList) {
    return skillProgressList
      .filter((entry) => ["functional", "mastered", "generalized", "maintenance"].includes(entry.status))
      .map((entry) => entry.skillId);
  }

  function buildChallenges(skillProgressList) {
    return skillProgressList
      .filter((entry) => ["learning", "introduced", "regression", "unknown"].includes(entry.status))
      .map((entry) => entry.skillId);
  }

  function buildReadinessSummary(skillProgressList) {
    const groupedByDomain = new Map();
    for (const entry of skillProgressList) {
      if (!groupedByDomain.has(entry.domain)) {
        groupedByDomain.set(entry.domain, []);
      }
      groupedByDomain.get(entry.domain).push(entry);
    }

    const byDomain = {};
    for (const [domain, progressEntries] of groupedByDomain.entries()) {
      const domainMastery = average(progressEntries.map((entry) => entry.mastery || 0));
      byDomain[domain] = {
        readinessLevel: domainMastery >= 0.7 ? "high" : domainMastery >= 0.45 ? "medium" : domainMastery > 0 ? "mixed" : "low",
        confidence: Number(average(progressEntries.map((entry) => entry.confidence || 0)).toFixed(4)),
      };
    }

    const overallMastery = average(skillProgressList.map((entry) => entry.mastery || 0));
    return {
      overall: overallMastery >= 0.7 ? "high" : overallMastery >= 0.45 ? "medium" : overallMastery > 0 ? "mixed" : "low",
      byDomain,
    };
  }

  function buildConfidenceSummary(skillProgressList) {
    return {
      overallConfidence: Number(average(skillProgressList.map((entry) => entry.confidence || 0)).toFixed(4)),
      highConfidenceSkills: skillProgressList.filter((entry) => entry.confidence >= 0.75).map((entry) => entry.skillId),
      lowConfidenceSkills: skillProgressList.filter((entry) => entry.confidence > 0 && entry.confidence < 0.5).map((entry) => entry.skillId),
      unknownSkills: skillProgressList.filter((entry) => entry.status === "unknown").map((entry) => entry.skillId),
      conflictingEvidenceSkills: skillProgressList
        .filter((entry) => Array.isArray(entry.regressionSignals) && entry.regressionSignals.length > 0)
        .map((entry) => entry.skillId),
    };
  }

  function buildObservationHighlights(observations) {
    return observations
      .slice()
      .sort((left, right) => String(right.observedAt).localeCompare(String(left.observedAt)))
      .slice(0, 5)
      .map((entry) => entry.summary || `${entry.observerType} observation`);
  }

  function generateDevelopmentSnapshot(input) {
    const timestamp = nowIso();
    const graphVersion = validateGraphVersion(input.graphVersion || null, knowledgeGraphService);
    const skillProgressList = clone(input.skillProgressList || []);
    const observations = clone(input.observations || []);
    const childProfile = clone(input.childProfile);
    const strengths = buildStrengths(skillProgressList);
    const currentChallenges = buildChallenges(skillProgressList);
    const readinessSummary = buildReadinessSummary(skillProgressList);
    const confidenceSummary = buildConfidenceSummary(skillProgressList);

    const snapshot = {
      contractName: "DevelopmentSnapshot",
      contractVersion: "1.0.0",
      producedAt: timestamp,
      producer: "development_brain",
      childId: childProfile.childId,
      snapshotId: `${childProfile.childId}_snapshot_${Date.now()}`,
      developmentState: {
        readinessSummary,
        strengths,
        currentChallenges,
        confidenceSummary,
      },
      communicationProfile: childProfile.communicationProfile || {},
      sensoryProfile: childProfile.sensoryProfile || {},
      engagementProfile: childProfile.engagementProfile || {},
      skillProgressSummary: skillProgressList.map((entry) => ({
        skillId: entry.skillId,
        status: entry.status,
        masteryScore: entry.mastery,
        confidenceScore: entry.confidence,
      })),
      reinforcementProfile: childProfile.reinforcementProfile || {},
      attentionEstimate: {
        durationMinutes: childProfile.engagementProfile?.preferredLessonLengthMinutes ?? null,
        regulationReadiness:
          childProfile.engagementProfile?.transitionTolerance === "low"
            ? "low"
            : childProfile.engagementProfile?.transitionTolerance === "high"
              ? "high"
              : childProfile.engagementProfile?.transitionTolerance || "variable",
        notes: childProfile.engagementProfile?.attentionCharacteristics || [],
      },
      recommendedLessonLength: {
        minMinutes: childProfile.engagementProfile?.preferredLessonLengthMinutes
          ? Math.max(1, childProfile.engagementProfile.preferredLessonLengthMinutes - 2)
          : null,
        maxMinutes: childProfile.engagementProfile?.preferredLessonLengthMinutes
          ? childProfile.engagementProfile.preferredLessonLengthMinutes + 2
          : null,
      },
      observationHighlights: buildObservationHighlights(observations),
      developmentalAgeEstimates: childProfile.developmentalAgeEstimates || {},
      supportSignals: {
        transitionSensitivity: childProfile.engagementProfile?.transitionTolerance || "variable",
        sensoryLoadTolerance: childProfile.sensoryProfile?.sensoryLoadTolerance || "unknown",
        promptNeedEstimate: skillProgressList.some((entry) => entry.promptDependenceLevel === "high")
          ? "high"
          : skillProgressList.some((entry) => entry.promptDependenceLevel === "moderate")
            ? "medium"
            : "low",
      },
      graphVersion,
    };

    const state = loadSnapshotState(childProfile.childId);
    state.snapshots.push(snapshot);
    state.snapshots.sort((left, right) => String(left.producedAt).localeCompare(String(right.producedAt)));
    saveSnapshotState(childProfile.childId, state);

    return clone(snapshot);
  }

  function getLatestSnapshot(childId) {
    const state = loadSnapshotState(childId);
    if (!state.snapshots.length) {
      throw new Error(`No snapshots found for child ${childId}`);
    }
    return clone(state.snapshots[state.snapshots.length - 1]);
  }

  function listSnapshots(childId) {
    const state = loadSnapshotState(childId);
    return state.snapshots.map(clone);
  }

  return {
    generateDevelopmentSnapshot,
    getLatestSnapshot,
    listSnapshots,
  };
}

module.exports = {
  createDevelopmentSnapshotGenerator,
};
