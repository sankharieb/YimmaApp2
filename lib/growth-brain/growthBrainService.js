"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { calculateReadiness } = require("./readinessEngine");
const { calculateRegressionRisk: calculateRegressionRiskEngineImpl } = require("./regressionRiskEngine");
const { createReviewSchedule } = require("./reviewScheduleEngine");
const { determineAdaptiveDifficulty } = require("./adaptiveDifficultyEngine");
const { rankNextSkills } = require("./nextSkillEngine");
const { buildGrowthPlan } = require("./growthPlanGenerator");
const {
  clone,
  validateDevelopmentSnapshot,
  validateTargetDomain,
  normalizeSkillId,
  validateGrowthPlan,
} = require("./validation");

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

function createGrowthBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "growth-brain"));
  const plansRoot = path.join(dataRoot, "plans");
  ensureDir(plansRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const developmentBrainService = options.developmentBrainService || null;

  function getPlanHistoryPath(childId) {
    return path.join(plansRoot, `${childId}.json`);
  }

  function loadPlanHistory(childId) {
    return readJson(getPlanHistoryPath(childId), {
      childId,
      plans: [],
    });
  }

  function savePlanHistory(childId, history) {
    writeJson(getPlanHistoryPath(childId), history);
  }

  function getSnapshotForChild(childId, options = {}) {
    if (options.developmentSnapshot) {
      const validated = validateDevelopmentSnapshot(options.developmentSnapshot, knowledgeGraphService);
      if (validated.childId !== childId) {
        throw new Error(`DevelopmentSnapshot childId mismatch: expected ${childId}, received ${validated.childId}`);
      }
      return validated;
    }

    if (developmentBrainService && typeof developmentBrainService.getDevelopmentSnapshot === "function") {
      return validateDevelopmentSnapshot(developmentBrainService.getDevelopmentSnapshot(childId), knowledgeGraphService);
    }

    throw new Error("A DevelopmentSnapshot v1 or developmentBrainService dependency is required");
  }

  function buildSkillProgressIndex(snapshot) {
    const progressIndex = {};
    for (const entry of snapshot.skillProgressSummary || []) {
      const skillNode = knowledgeGraphService.getSkill(entry.skillId);
      progressIndex[entry.skillId] = {
        skillId: entry.skillId,
        canonicalSkillId: entry.skillId,
        status: entry.status,
        mastery: entry.masteryScore,
        confidence: entry.confidenceScore,
        masteryScore: entry.masteryScore,
        confidenceScore: entry.confidenceScore,
        domain: skillNode.metadata?.developmentalDomain || skillNode.metadata?.category || "unknown",
        lastObservedAt: null,
        lastPracticedAt: null,
        promptDependenceLevel: snapshot.supportSignals?.promptNeedEstimate === "high"
          ? "high"
          : snapshot.supportSignals?.promptNeedEstimate === "medium"
            ? "moderate"
            : "minimal",
        promptLevelTrend: "stable",
      };
    }
    return progressIndex;
  }

  function buildObservationSummaries(childId, snapshot) {
    if (developmentBrainService && typeof developmentBrainService.listObservationHistory === "function") {
      return developmentBrainService.listObservationHistory(childId).map((entry) => ({
        source: entry.observerType === "yimma" ? "system" : entry.observerType,
        observedAt: entry.observedAt,
        confidence: entry.confidence || null,
        relatedSkillIds: entry.relatedSkillIds || [],
        summary: entry.summary || "",
        signals: {
          engagement: entry.engagementLevel === "positive" ? "positive" : entry.engagementLevel === "negative" ? "negative" : "unknown",
          regulation: (entry.summary || "").toLowerCase().includes("distress") ? "distressed" : "stable",
          independence:
            entry.evidenceType === "independent_success"
              ? "improving"
              : entry.evidenceType === "regression_signal"
                ? "worsening"
                : "stable",
          prompting:
            entry.independenceLevel === "independent"
              ? "decreasing"
              : ["verbal_prompt", "physical_prompt", "gestural_prompt", "modeled"].includes(entry.independenceLevel)
                ? "increasing"
                : "stable",
        },
      }));
    }

    return (snapshot.observationHighlights || []).map((summary) => ({
      source: "system",
      observedAt: snapshot.producedAt,
      confidence: null,
      relatedSkillIds: [],
      summary,
      signals: {
        engagement: "unknown",
        regulation: "unknown",
        independence: "unknown",
        prompting: "unknown",
      },
    }));
  }

  function gatherCandidateSkillIds(snapshot, options) {
    const skillProgressIndex = buildSkillProgressIndex(snapshot);
    const candidateIds = new Set();
    const targetDomain = validateTargetDomain(options.targetDomain || null, knowledgeGraphService);

    if (targetDomain) {
      for (const node of knowledgeGraphService.listSkillsByDomain(targetDomain)) {
        candidateIds.add(node.id);
      }
    } else {
      Object.keys(skillProgressIndex).forEach((skillId) => candidateIds.add(skillId));
      for (const skillId of Object.keys(skillProgressIndex)) {
        for (const related of knowledgeGraphService.findRelatedConcepts(skillId)) {
          if (related.node.nodeType === "skill") {
            candidateIds.add(related.node.id);
          }
        }
      }
    }

    if (options.requestedSkill) {
      candidateIds.add(normalizeSkillId(options.requestedSkill, knowledgeGraphService));
    }

    return [...candidateIds];
  }

  function calculateRegressionRisk(childId, skillId, options = {}) {
    const snapshot = getSnapshotForChild(childId, options);
    const canonicalSkillId = normalizeSkillId(skillId, knowledgeGraphService);
    const skillProgressIndex = buildSkillProgressIndex(snapshot);
    const observationSummaries = buildObservationSummaries(childId, snapshot);
    const risk = calculateRegressionRiskEngine(childId, canonicalSkillId, skillProgressIndex, observationSummaries, options);
    return risk;
  }

  function calculateRegressionRiskEngine(childId, canonicalSkillId, skillProgressIndex, observationSummaries, options = {}) {
    const progress = skillProgressIndex[canonicalSkillId] || {
      skillId: canonicalSkillId,
      status: "unknown",
      masteryScore: 0,
      confidenceScore: 0,
      promptDependenceLevel: "unknown",
      promptLevelTrend: "unknown",
      lastObservedAt: null,
      lastPracticedAt: null,
    };

    return calculateRegressionRiskEngineImpl({
      childId,
      skillId: canonicalSkillId,
      skillProgress: progress,
      observationSummaries,
      now: options.now,
    });
  }

  function estimateReadiness(childId, skillId, options = {}) {
    const snapshot = getSnapshotForChild(childId, options);
    const canonicalSkillId = normalizeSkillId(skillId, knowledgeGraphService);
    const skillProgressIndex = buildSkillProgressIndex(snapshot);
    const observationSummaries = buildObservationSummaries(childId, snapshot);
    const prerequisites = knowledgeGraphService.getPrerequisites(canonicalSkillId).map((node) => {
      const progress = skillProgressIndex[node.id];
      return progress || {
        skillId: node.id,
        status: "unknown",
        masteryScore: 0,
        confidenceScore: 0,
      };
    });
    const regressionRisk = calculateRegressionRiskEngine(childId, canonicalSkillId, skillProgressIndex, observationSummaries, options);
    const currentSkillProgress = skillProgressIndex[canonicalSkillId] || null;

    return calculateReadiness({
      childId,
      skillId: canonicalSkillId,
      prerequisites,
      currentSkillProgress,
      engagementProfile: snapshot.engagementProfile,
      regressionRisk,
      observationSummaries,
    });
  }

  function recommendNextSkills(childId, options = {}) {
    const snapshot = getSnapshotForChild(childId, options);
    const skillProgressIndex = buildSkillProgressIndex(snapshot);
    const observationSummaries = buildObservationSummaries(childId, snapshot);
    const candidateSkillIds = gatherCandidateSkillIds(snapshot, options);

    const regressionRisks = candidateSkillIds.map((skillId) =>
      calculateRegressionRiskEngine(childId, skillId, skillProgressIndex, observationSummaries, options)
    );
    const regressionRiskIndex = Object.fromEntries(regressionRisks.map((entry) => [entry.skillId, entry]));

    const readinessAssessments = candidateSkillIds.map((skillId) => {
      const prerequisites = knowledgeGraphService.getPrerequisites(skillId).map((node) => {
        const progress = skillProgressIndex[node.id];
        return progress || {
          skillId: node.id,
          status: "unknown",
          masteryScore: 0,
          confidenceScore: 0,
        };
      });

      return calculateReadiness({
        childId,
        skillId,
        prerequisites,
        currentSkillProgress: skillProgressIndex[skillId] || null,
        engagementProfile: snapshot.engagementProfile,
        regressionRisk: regressionRiskIndex[skillId],
        observationSummaries,
      });
    });

    return rankNextSkills({
      requestedSkill: options.requestedSkill ? normalizeSkillId(options.requestedSkill, knowledgeGraphService) : null,
      targetDomain: options.targetDomain || null,
      maxResults: options.maxResults || 5,
      readinessAssessments,
      skillProgressIndex,
      regressionRiskIndex,
    });
  }

  function generateReviewSchedule(childId, options = {}) {
    const snapshot = getSnapshotForChild(childId, options);
    const skillProgressList = Object.values(buildSkillProgressIndex(snapshot));
    const observationSummaries = buildObservationSummaries(childId, snapshot);
    const regressionRisks = skillProgressList.map((progress) =>
      calculateRegressionRiskEngine(childId, progress.skillId, Object.fromEntries(skillProgressList.map((entry) => [entry.skillId, entry])), observationSummaries, options)
    );
    return createReviewSchedule({
      skillProgressList,
      regressionRisks,
    });
  }

  function generateGrowthPlan(childId, options = {}) {
    const snapshot = getSnapshotForChild(childId, options);
    const candidateRecommendations = recommendNextSkills(childId, options);
    const skillProgressIndex = buildSkillProgressIndex(snapshot);
    const observationSummaries = buildObservationSummaries(childId, snapshot);
    const consideredSkillIds = [...new Set(candidateRecommendations.map((entry) => entry.skillId))];
    const readinessAssessments = consideredSkillIds.map((skillId) => estimateReadiness(childId, skillId, { ...options, developmentSnapshot: snapshot }));
    const regressionRisks = consideredSkillIds.map((skillId) =>
      calculateRegressionRiskEngine(childId, skillId, skillProgressIndex, observationSummaries, options)
    );
    const regressionRiskIndex = Object.fromEntries(regressionRisks.map((entry) => [entry.skillId, entry]));
    const adaptiveDifficulty = consideredSkillIds.map((skillId) =>
      determineAdaptiveDifficulty({
        childId,
        skillId,
        readinessAssessment: readinessAssessments.find((entry) => entry.skillId === skillId),
        regressionRisk: regressionRiskIndex[skillId],
        skillProgress: skillProgressIndex[skillId] || {},
        engagementLevel: snapshot.supportSignals?.transitionSensitivity === "high" ? "mixed" : "positive",
      })
    );
    const reviewSchedule = options.includeReviewSchedule === false
      ? { generatedAt: new Date().toISOString(), items: [] }
      : generateReviewSchedule(childId, { ...options, developmentSnapshot: snapshot });

    const plan = buildGrowthPlan({
      childId,
      planId: `${childId}_growth_plan_${Date.now()}`,
      graphVersion: knowledgeGraphService.getGraphVersion(),
      snapshotId: snapshot.snapshotId,
      nextRecommendedSkills: candidateRecommendations,
      readinessAssessments,
      regressionRisks: options.includeRegressionRisks === false ? [] : regressionRisks,
      adaptiveDifficulty: options.includeAdaptiveDifficulty === false ? [] : adaptiveDifficulty,
      reviewSchedule,
    });

    validateGrowthPlan(plan, knowledgeGraphService);
    const history = loadPlanHistory(childId);
    history.plans.push(plan);
    savePlanHistory(childId, history);
    return clone(plan);
  }

  function explainGrowthDecision(growthPlanId) {
    const planFiles = fs.readdirSync(plansRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of planFiles) {
      const history = readJson(path.join(plansRoot, fileName), { plans: [] });
      const found = (history.plans || []).find((plan) => plan.growthPlanId === growthPlanId || plan.planId === growthPlanId);
      if (found) {
        return clone(found.explanation);
      }
    }
    throw new Error(`Growth plan not found: ${growthPlanId}`);
  }

  return {
    generateGrowthPlan,
    estimateReadiness,
    recommendNextSkills,
    calculateRegressionRisk,
    generateReviewSchedule,
    explainGrowthDecision,
    _internal: {
      knowledgeGraphService,
      developmentBrainService,
      dataRoot,
      plansRoot,
    },
  };
}

module.exports = {
  createGrowthBrainService,
};
