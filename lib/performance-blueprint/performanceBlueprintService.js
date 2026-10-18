"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { generateScenePerformances: generateScenePerformancesEngine } = require("./scenePerformanceEngine");
const { defineYimmaIntent: defineYimmaIntentEngine } = require("./yimmaIntentEngine");
const { defineCaregiverRole: defineCaregiverRoleEngine } = require("./caregiverRoleEngine");
const { defineLearnerExpectation: defineLearnerExpectationEngine } = require("./learnerExpectationEngine");
const { defineTimingPlan: defineTimingPlanEngine } = require("./timingPlanEngine");
const { defineTransitionPlan: defineTransitionPlanEngine } = require("./transitionPlanEngine");
const { defineFallbackPaths: defineFallbackPathsEngine } = require("./fallbackPathEngine");
const { defineAssessmentMoments: defineAssessmentMomentsEngine } = require("./assessmentMomentEngine");
const { buildPerformanceBlueprint } = require("./performanceBlueprintGenerator");
const {
  clone,
  validatePerformanceBlueprintOptions,
  validatePerformanceDependencies,
  validatePerformanceBlueprint,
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

function createPerformanceBlueprintService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "performance-blueprint"));
  const blueprintsRoot = path.join(dataRoot, "blueprints");
  ensureDir(blueprintsRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();

  function getBlueprintHistoryPath(childId) {
    return path.join(blueprintsRoot, `${childId}.json`);
  }

  function loadBlueprintHistory(childId) {
    return readJson(getBlueprintHistoryPath(childId), {
      childId,
      blueprints: [],
    });
  }

  function saveBlueprintHistory(childId, history) {
    writeJson(getBlueprintHistoryPath(childId), history);
  }

  function createPerformanceContext(lessonBlueprint, developmentSnapshot, options = {}) {
    const normalizedOptions = validatePerformanceBlueprintOptions(options);
    const validated = validatePerformanceDependencies({
      lessonBlueprint,
      developmentSnapshot,
      knowledgeGraphService,
    });
    return {
      ...validated,
      knowledgeGraphService,
      caregiverContext: normalizedOptions.caregiverContext || {},
      sessionConstraints: normalizedOptions.sessionConstraints || {},
    };
  }

  function defineYimmaIntent(scenePlan, context) {
    return defineYimmaIntentEngine(scenePlan, context);
  }

  function defineCaregiverRole(scenePlan, context) {
    return defineCaregiverRoleEngine(scenePlan, context);
  }

  function defineLearnerExpectation(scenePlan, context) {
    return defineLearnerExpectationEngine(scenePlan, context);
  }

  function defineTimingPlan(context) {
    return defineTimingPlanEngine(context);
  }

  function defineTransitionPlan(context) {
    return defineTransitionPlanEngine(context);
  }

  function defineFallbackPaths(context) {
    return defineFallbackPathsEngine(context);
  }

  function defineAssessmentMoments(context) {
    return defineAssessmentMomentsEngine(context);
  }

  function generateScenePerformances(context) {
    return generateScenePerformancesEngine(context);
  }

  function buildExplanation(context) {
    return {
      summary: `Performance Blueprint translated lesson ${context.lessonBlueprint.lessonId} into scene-level teaching performance.`,
      sceneReasons: context.scenePerformances.map((scenePerformance) => ({
        sceneId: scenePerformance.sceneId,
        sequencingReason: [`${scenePerformance.sceneId} follows the Lesson Blueprint scene order.`],
        yimmaIntentReason: [scenePerformance.yimmaIntent.reason],
        caregiverRoleReason: [scenePerformance.caregiverIntent.reason],
        learnerExpectationReason: [scenePerformance.learnerExpectation.reason],
        timingReason: [
          `Scene timing uses ${scenePerformance.timing.estimatedDuration} seconds with ${scenePerformance.timing.waitTime} seconds of wait time.`,
        ],
        fallbackReason: context.fallbackPaths
          .filter((entry) => entry.sceneId === scenePerformance.sceneId)
          .map((entry) => entry.rationale),
      })),
      sourceReferences: {
        lessonBlueprintFields: [
          "sceneRequirements",
          "lessonStructure",
          "assessmentPlan",
          "reinforcementPlan",
          "teachingStrategy",
        ],
        developmentSnapshotFields: [
          "communicationProfile",
          "sensoryProfile",
          "engagementProfile",
        ],
        knowledgeGraphNodeIds: [
          context.lessonBlueprint.targetSkillId,
          ...context.scenePerformances.flatMap((entry) => entry.yimmaBehaviorIds),
        ],
      },
    };
  }

  function generatePerformanceBlueprint(lessonBlueprint, developmentSnapshot, options = {}) {
    const context = createPerformanceContext(lessonBlueprint, developmentSnapshot, options);
    const timingPlan = defineTimingPlan(context);
    const transitionPlan = defineTransitionPlan(context);
    const assessmentMoments = defineAssessmentMoments(context);

    const sceneContext = {
      ...context,
      timingPlan,
      transitionPlan,
      assessmentMoments,
      defineYimmaIntent,
      defineCaregiverRole,
      defineLearnerExpectation,
    };
    const scenePerformances = generateScenePerformances(sceneContext);
    const fallbackPaths = scenePerformances.flatMap((scenePerformance) =>
      defineFallbackPaths({
        ...context,
        currentSceneId: scenePerformance.sceneId,
      })
    );
    const explanation = buildExplanation({
      ...context,
      scenePerformances,
      fallbackPaths,
    });

    const blueprint = buildPerformanceBlueprint({
      ...context,
      scenePerformances,
      timingPlan,
      transitionPlan,
      assessmentMoments,
      fallbackPaths,
      explanation,
    });

    validatePerformanceBlueprint(blueprint, knowledgeGraphService);
    const history = loadBlueprintHistory(blueprint.childId);
    history.blueprints.push(blueprint);
    saveBlueprintHistory(blueprint.childId, history);
    return clone(blueprint);
  }

  function explainPerformanceDecision(performanceBlueprintId) {
    const blueprintFiles = fs.readdirSync(blueprintsRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of blueprintFiles) {
      const history = readJson(path.join(blueprintsRoot, fileName), { blueprints: [] });
      const found = (history.blueprints || []).find(
        (entry) => entry.performanceBlueprintId === performanceBlueprintId || entry.performanceId === performanceBlueprintId
      );
      if (found) {
        return clone(found.explanation);
      }
    }
    throw new Error(`Performance blueprint not found: ${performanceBlueprintId}`);
  }

  return {
    generatePerformanceBlueprint,
    generateScenePerformances,
    defineYimmaIntent,
    defineCaregiverRole,
    defineLearnerExpectation,
    defineTimingPlan,
    defineTransitionPlan,
    defineFallbackPaths,
    defineAssessmentMoments,
    explainPerformanceDecision,
    _internal: {
      knowledgeGraphService,
      dataRoot,
      blueprintsRoot,
      createPerformanceContext,
    },
  };
}

module.exports = {
  createPerformanceBlueprintService,
};
