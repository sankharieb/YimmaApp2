"use strict";

const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createChildProfileRepository } = require("./childProfileRepository");
const { createObservationRepository } = require("./observationRepository");
const evidenceEngine = require("./evidenceEngine");
const confidenceEngine = require("./confidenceEngine");
const { createSkillProgressRepository } = require("./skillProgressRepository");
const { createDevelopmentSnapshotGenerator } = require("./developmentSnapshotGenerator");
const {
  clone,
  validateObservationInput,
  validateSessionOutcome,
  normalizeCanonicalSkillId,
  validateGraphVersion,
} = require("./validation");
const { EVIDENCE_TYPES } = require("./types");

function nowIso() {
  return new Date().toISOString();
}

function createDevelopmentBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "development-brain"));
  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const childProfileRepository = createChildProfileRepository({
    childrenRoot: path.join(dataRoot, "children"),
  });
  const observationRepository = createObservationRepository({
    observationsRoot: path.join(dataRoot, "observations"),
  });
  const skillProgressRepository = createSkillProgressRepository({
    childProfileRepository,
    observationRepository,
    knowledgeGraphService,
    evidenceEngine,
    confidenceEngine,
  });
  const snapshotGenerator = createDevelopmentSnapshotGenerator({
    snapshotsRoot: path.join(dataRoot, "snapshots"),
    knowledgeGraphService,
  });

  function expandAffectedSkillIds(skillIds) {
    const queue = [...skillIds];
    const visited = new Set();

    while (queue.length > 0) {
      const currentSkillId = queue.shift();
      if (visited.has(currentSkillId)) {
        continue;
      }
      visited.add(currentSkillId);

      const related = knowledgeGraphService.findRelatedConcepts(currentSkillId);
      for (const relation of related) {
        if (
          relation.direction === "incoming" &&
          relation.node.nodeType === "skill" &&
          ["requires", "breaks_down_into"].includes(relation.relationshipType)
        ) {
          queue.push(relation.node.id);
        }
      }
    }

    return [...visited];
  }

  function sortByDependencyDepth(skillIds) {
    return skillIds.slice().sort((left, right) => {
      const leftDepth = knowledgeGraphService.getPrerequisites(left).length + knowledgeGraphService.getSubskills(left).length;
      const rightDepth = knowledgeGraphService.getPrerequisites(right).length + knowledgeGraphService.getSubskills(right).length;
      return leftDepth - rightDepth;
    });
  }

  function recalculateAffectedSkillProgress(childId, skillIds) {
    const canonicalSkillIds = [...new Set(skillIds.map((skillId) => normalizeCanonicalSkillId(skillId, knowledgeGraphService)))];
    const expandedSkillIds = sortByDependencyDepth(expandAffectedSkillIds(canonicalSkillIds));
    return expandedSkillIds.map((skillId) => skillProgressRepository.recalculateSkillProgress(childId, skillId));
  }

  function createChildProfile(input) {
    return childProfileRepository.createChildProfile(input);
  }

  function updateChildProfile(childId, patch) {
    return childProfileRepository.updateChildProfile(childId, patch);
  }

  function recordObservation(childId, observation) {
    childProfileRepository.getChildProfile(childId);
    const validatedObservation = validateObservationInput(
      {
        ...clone(observation),
        childId,
      },
      knowledgeGraphService
    );

    const storedObservation = observationRepository.recordObservation({
      id: validatedObservation.id || `${childId}_obs_${Date.now()}`,
      childId,
      observerType: validatedObservation.observerType,
      observerId: validatedObservation.observerId || null,
      observedAt: validatedObservation.observedAt,
      domain: validatedObservation.domain || null,
      relatedSkillIds: validatedObservation.relatedSkillIds,
      observationType: validatedObservation.observationType || "strength",
      severity: validatedObservation.severity || "unknown",
      confidence: typeof validatedObservation.confidence === "number" ? validatedObservation.confidence : 0.7,
      summary: validatedObservation.summary || "",
      structuredTags: validatedObservation.structuredTags || [],
      recommendedFollowUp: validatedObservation.recommendedFollowUp || null,
      evidenceType: validatedObservation.evidenceType,
      independenceLevel: validatedObservation.independenceLevel || "unknown",
      completionQuality: validatedObservation.completionQuality || "unknown",
      contextTags: validatedObservation.contextTags || [],
      notes: validatedObservation.notes || [],
      engagementLevel: validatedObservation.engagementLevel || "unknown",
    });

    const affectedSkillIds = storedObservation.relatedSkillIds || [];
    const updatedProgress = affectedSkillIds.length > 0 ? recalculateAffectedSkillProgress(childId, affectedSkillIds) : [];

    return {
      recorded: true,
      observationId: storedObservation.id,
      affectedSkillIds,
      updatedProgress,
    };
  }

  function recordSessionOutcome(childId, sessionOutcome) {
    childProfileRepository.getChildProfile(childId);
    const validated = validateSessionOutcome(sessionOutcome, knowledgeGraphService);
    if (validated.childId !== childId) {
      throw new Error(`SessionOutcome childId mismatch: expected ${childId}, received ${validated.childId}`);
    }

    const createdObservationIds = [];
    const affectedSkillIds = [];
    const timestamp = nowIso();

    for (const assessment of validated.assessmentEvidence) {
      const result = recordObservation(childId, {
        id: `${childId}_session_${validated.sessionId}_${assessment.skillId}_${createdObservationIds.length}`,
        observerType: "yimma",
        observerId: validated.sessionId,
        observedAt: validated.producedAt,
        domain: knowledgeGraphService.getSkill(assessment.skillId).metadata?.developmentalDomain || null,
        relatedSkillIds: [assessment.skillId],
        observationType: "session_outcome",
        severity: "unknown",
        confidence: 0.8,
        summary: `Session outcome ${assessment.normalizedEvidenceType} for ${assessment.skillId}`,
        structuredTags: ["session_outcome", validated.completionStatus],
        recommendedFollowUp: null,
        evidenceType: assessment.normalizedEvidenceType,
        independenceLevel:
          assessment.normalizedEvidenceType === EVIDENCE_TYPES.INDEPENDENT_SUCCESS
            ? "independent"
            : assessment.normalizedEvidenceType === EVIDENCE_TYPES.PROMPTED_SUCCESS
              ? "verbal_prompt"
              : "unknown",
        completionQuality:
          assessment.normalizedEvidenceType === EVIDENCE_TYPES.PARTIAL_SUCCESS
            ? "partial"
            : assessment.normalizedEvidenceType === EVIDENCE_TYPES.INDEPENDENT_SUCCESS
              ? "successful"
              : "unknown",
        contextTags: ["session", validated.sessionId, validated.lessonId || "no_lesson"],
        notes: [`assessmentType:${assessment.assessmentType || "unknown"}`],
      });
      createdObservationIds.push(result.observationId);
      affectedSkillIds.push(...result.affectedSkillIds);
    }

    if (validated.engagement && Object.keys(validated.engagement).length > 0) {
      const engagementLevel = String(validated.engagement.level || validated.engagement.engagementLevel || "unknown").toLowerCase();
      const engagementObservation = recordObservation(childId, {
        id: `${childId}_engagement_${validated.sessionId}`,
        observerType: "yimma",
        observerId: validated.sessionId,
        observedAt: validated.producedAt,
        relatedSkillIds: validated.assessmentEvidence.map((entry) => entry.skillId),
        observationType: "engagement",
        severity: "unknown",
        confidence: 0.7,
        summary: `Session engagement ${engagementLevel}`,
        structuredTags: ["session_engagement"],
        evidenceType: EVIDENCE_TYPES.ENGAGEMENT_SIGNAL,
        engagementLevel,
        contextTags: ["session", validated.sessionId],
        notes: validated.notes || [],
      });
      createdObservationIds.push(engagementObservation.observationId);
      affectedSkillIds.push(...engagementObservation.affectedSkillIds);
    }

    return {
      recorded: true,
      sessionId: validated.sessionId,
      affectedSkillIds: [...new Set(affectedSkillIds)],
      recordedAt: timestamp,
      createdObservationIds,
    };
  }

  function getSkillProgress(childId, skillId) {
    return skillProgressRepository.getSkillProgress(childId, skillId);
  }

  function generateDevelopmentSnapshot(childId) {
    const childProfile = childProfileRepository.getChildProfile(childId);
    const skillProgressList = skillProgressRepository.listSkillProgress(childId);
    const observations = observationRepository.listObservationsForChild(childId);
    return snapshotGenerator.generateDevelopmentSnapshot({
      childProfile,
      skillProgressList,
      observations,
      graphVersion: validateGraphVersion(null, knowledgeGraphService),
    });
  }

  function getDevelopmentSnapshot(childId) {
    try {
      return snapshotGenerator.getLatestSnapshot(childId);
    } catch (error) {
      return generateDevelopmentSnapshot(childId);
    }
  }

  function listObservationHistory(childId, filters = {}) {
    childProfileRepository.getChildProfile(childId);
    const normalizedFilters = { ...filters };
    if (normalizedFilters.skillId) {
      normalizedFilters.skillId = normalizeCanonicalSkillId(normalizedFilters.skillId, knowledgeGraphService);
    }
    return observationRepository.listObservationsForChild(childId, normalizedFilters);
  }

  function explainSkillConfidence(childId, skillId) {
    const canonicalSkillId = normalizeCanonicalSkillId(skillId, knowledgeGraphService);
    const progress = skillProgressRepository.getSkillProgress(childId, canonicalSkillId);
    const observations = observationRepository.listObservationsForChild(childId, {
      skillId: canonicalSkillId,
    });
    const weightedEvidence = evidenceEngine.buildWeightedEvidence(observations, {
      skillId: canonicalSkillId,
    });

    const strongestEvidence = weightedEvidence
      .filter((entry) => entry.direction > 0)
      .sort((left, right) => right.positiveContribution - left.positiveContribution)
      .slice(0, 3)
      .map((entry) => entry.summary || `${entry.evidenceType} on ${entry.recordedAt}`);

    const conflictingEvidence = weightedEvidence
      .filter((entry) => entry.direction < 0)
      .sort((left, right) => right.negativeContribution - left.negativeContribution)
      .slice(0, 3)
      .map((entry) => entry.summary || `${entry.evidenceType} on ${entry.recordedAt}`);

    return {
      childId,
      skillId: canonicalSkillId,
      mastery: progress.mastery,
      confidence: progress.confidence,
      status: progress.status,
      strongestEvidence,
      conflictingEvidence,
      regressionSignals: progress.regressionSignals || [],
      explanation: [
        `Status ${progress.status} is based on mastery ${progress.mastery.toFixed(2)} and confidence ${progress.confidence.toFixed(2)}.`,
        ...(progress.evidenceSummary || []),
      ],
    };
  }

  return {
    createChildProfile,
    updateChildProfile,
    recordObservation,
    recordSessionOutcome,
    getSkillProgress,
    generateDevelopmentSnapshot,
    getDevelopmentSnapshot,
    listObservationHistory,
    explainSkillConfidence,
    _internal: {
      childProfileRepository,
      observationRepository,
      skillProgressRepository,
      snapshotGenerator,
      knowledgeGraphService,
      dataRoot,
    },
  };
}

module.exports = {
  createDevelopmentBrainService,
};
