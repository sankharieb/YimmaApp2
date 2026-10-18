"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../growth-brain/growthBrainService");
const { selectObjective: selectObjectiveEngine } = require("./objectiveEngine");
const { selectTeachingStrategy: selectTeachingStrategyEngine } = require("./teachingStrategyEngine");
const { generateLessonStructure: generateLessonStructureEngine } = require("./lessonStructureEngine");
const { generateReinforcementPlan: generateReinforcementPlanEngine } = require("./reinforcementEngine");
const { generateAssessmentPlan: generateAssessmentPlanEngine } = require("./assessmentEngine");
const { generateAdaptationRules: generateAdaptationRulesEngine } = require("./adaptationRuleEngine");
const { buildLessonBlueprint } = require("./lessonBlueprintGenerator");
const {
  clone,
  validateLessonBrainOptions,
  validateLessonDependencies,
  validateLessonBlueprint,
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

function createLessonBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "lesson-brain"));
  const blueprintsRoot = path.join(dataRoot, "blueprints");
  ensureDir(blueprintsRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const developmentBrainService =
    options.developmentBrainService ||
    createDevelopmentBrainService({
      knowledgeGraphService,
    });
  const growthBrainService =
    options.growthBrainService ||
    createGrowthBrainService({
      knowledgeGraphService,
      developmentBrainService,
    });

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

  function getDevelopmentSnapshotForChild(childId, options = {}) {
    if (options.developmentSnapshot) {
      return options.developmentSnapshot;
    }

    if (developmentBrainService && typeof developmentBrainService.getDevelopmentSnapshot === "function") {
      return developmentBrainService.getDevelopmentSnapshot(childId);
    }

    throw new Error("A DevelopmentSnapshot v1 or developmentBrainService dependency is required");
  }

  function getGrowthPlanForChild(childId, targetSkillId, options = {}) {
    if (options.growthPlan) {
      return options.growthPlan;
    }

    if (growthBrainService && typeof growthBrainService.generateGrowthPlan === "function") {
      return growthBrainService.generateGrowthPlan(childId, {
        developmentSnapshot: options.developmentSnapshot,
        requestedSkill: targetSkillId,
      });
    }

    throw new Error("A GrowthPlan v1 or growthBrainService dependency is required");
  }

  function resolveReadinessAssessment(growthPlan, skillId) {
    return (
      (growthPlan.readinessAssessments || []).find((entry) => entry.skillId === skillId) ||
      (growthPlan.readinessAssessments || []).find((entry) => entry.skillId === entry.selectedSkillId) ||
      null
    );
  }

  function resolveGrowthPriorityBoost(growthPlan, targetSkillId) {
    const currentFocus = (growthPlan.currentFocus || []).find((entry) => entry.skillId === targetSkillId);
    if (currentFocus) {
      return currentFocus.urgency === "high" ? 0.95 : currentFocus.urgency === "medium" ? 0.8 : 0.7;
    }

    const recommendation = (growthPlan.nextRecommendedSkills || []).find((entry) => entry.skillId === targetSkillId);
    if (recommendation) {
      return recommendation.priority === "high" ? 0.9 : recommendation.priority === "medium" ? 0.75 : 0.6;
    }

    return 0.55;
  }

  function buildCaregiverRole(context) {
    const participationTolerance = context.caregiverContext?.caregiverParticipationTolerance || "medium";
    const responsibilities = [
      "Prepare the target object before the lesson begins.",
      "Use calm, short coaching language that matches the learner's current support level.",
    ];
    const supportPrompts = [
      "Pause after each step so the learner can process before the next prompt.",
      "Reinforce meaningful success without rushing the learner to the next demand.",
    ];

    if (context.prerequisiteStatus.overallStatus !== "clear") {
      responsibilities.push("Model the prerequisite step again if the learner hesitates or becomes unsure.");
      supportPrompts.push("If the learner stalls, return to the easiest successful step before moving on.");
    }

    return {
      expectedParticipation: participationTolerance,
      responsibilities,
      supportPrompts,
    };
  }

  function buildCompletionCriteria(context) {
    return {
      fullSuccess: [
        `Learner completes the core ${context.objective.skillId} objective with supports aligned to current readiness.`,
        "Learner remains regulated enough to finish the lesson structure safely.",
      ],
      partialSuccess: context.assessmentPlan.partialSuccessCriteria,
      stopConditions: [
        "Stop if distress rises and regulation does not recover after a pause.",
        "Stop if caregiver interruption makes the remaining lesson unsafe or unclear.",
      ],
      masteryEvidenceThreshold: [
        "Record whether success was independent, prompted, or partial.",
        "Capture at least one end-of-lesson performance sample for Development Brain.",
      ],
    };
  }

  function buildExplanation(context) {
    return {
      summary: `Lesson Brain selected ${context.objective.skillId} as today's lesson target for ${context.childId}.`,
      objectiveReason: [context.objective.reason, ...context.prerequisiteStatus.rationale],
      strategyReason: context.teachingStrategy.reasons,
      pacingReason: [
        context.lessonStructure.cognitiveLoadProfile.rationale,
        `Estimated duration set to ${context.lessonStructure.estimatedDurationMinutes} minutes.`,
      ],
      reinforcementReason: context.reinforcementPlan.rationale,
      assessmentReason: context.assessmentPlan.rationale,
      sourceReferences: {
        developmentSnapshotFields: [
          "communicationProfile",
          "sensoryProfile",
          "engagementProfile",
          "reinforcementProfile",
          "skillProgressSummary",
        ],
        growthPlanFields: [
          "currentFocus",
          "nextRecommendedSkills",
          "readinessAssessments",
          "adaptiveDifficulty",
        ],
        knowledgeGraphNodeIds: [
          context.targetSkill.id,
          ...context.prerequisiteStatus.satisfied,
          ...context.prerequisiteStatus.unstable,
          ...context.prerequisiteStatus.missing,
          context.teachingStrategy.primaryStrategyId,
          ...context.teachingStrategy.secondaryStrategyIds,
          ...context.assessmentPlan.assessmentMethodIds,
        ],
        caregiverContextFields: Object.keys(context.caregiverContext || {}),
      },
    };
  }

  function createLessonContext(childId, targetSkillId, options = {}) {
    const normalizedOptions = validateLessonBrainOptions(options);
    const developmentSnapshot = getDevelopmentSnapshotForChild(childId, normalizedOptions);
    const growthPlan = getGrowthPlanForChild(childId, targetSkillId, {
      ...normalizedOptions,
      developmentSnapshot,
    });
    const validated = validateLessonDependencies({
      childId,
      targetSkillId,
      developmentSnapshot,
      growthPlan,
      knowledgeGraphService,
    });
    const targetSkill = knowledgeGraphService.getSkill(validated.targetSkillId);
    const readinessAssessment = resolveReadinessAssessment(validated.growthPlan, validated.targetSkillId);
    return {
      ...validated,
      targetSkill,
      knowledgeGraphService,
      caregiverContext: normalizedOptions.caregiverContext || {},
      requestedDurationMinutes: normalizedOptions.requestedDurationMinutes || null,
      environmentContext: normalizedOptions.environmentContext || {},
      sessionConstraints: normalizedOptions.sessionConstraints || {},
      readinessAssessment,
      growthPriorityBoost: resolveGrowthPriorityBoost(validated.growthPlan, validated.targetSkillId),
    };
  }

  function selectObjective(context) {
    return selectObjectiveEngine(context);
  }

  function selectTeachingStrategy(context) {
    return selectTeachingStrategyEngine(context);
  }

  function generateLessonStructure(context) {
    return generateLessonStructureEngine(context);
  }

  function generateReinforcementPlan(context) {
    return generateReinforcementPlanEngine(context);
  }

  function generateAssessmentPlan(context) {
    return generateAssessmentPlanEngine(context);
  }

  function generateAdaptationRules(context) {
    return generateAdaptationRulesEngine(context);
  }

  function generateLessonBlueprint(childId, targetSkillId, options = {}) {
    const context = createLessonContext(childId, targetSkillId, options);
    const objectiveSelection = selectObjective(context);
    const enrichedContext = {
      ...context,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    };
    const teachingStrategy = selectTeachingStrategy(enrichedContext);
    const lessonStructure = generateLessonStructure(enrichedContext);
    const reinforcementPlan = generateReinforcementPlan(enrichedContext);
    const assessmentPlan = generateAssessmentPlan(enrichedContext);
    const adaptationRules = generateAdaptationRules(enrichedContext);
    const caregiverRole = buildCaregiverRole(enrichedContext);
    const completionCriteria = buildCompletionCriteria({
      ...enrichedContext,
      assessmentPlan,
    });
    const explanation = buildExplanation({
      ...enrichedContext,
      teachingStrategy,
      lessonStructure,
      reinforcementPlan,
      assessmentPlan,
    });

    const blueprint = buildLessonBlueprint({
      ...enrichedContext,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
      teachingStrategy,
      lessonStructure,
      reinforcementPlan,
      assessmentPlan,
      adaptationRules,
      caregiverRole,
      completionCriteria,
      explanation,
    });

    validateLessonBlueprint(blueprint, knowledgeGraphService);
    const history = loadBlueprintHistory(childId);
    history.blueprints.push(blueprint);
    saveBlueprintHistory(childId, history);
    return clone(blueprint);
  }

  function explainLessonDecision(lessonBlueprintId) {
    const blueprintFiles = fs.readdirSync(blueprintsRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of blueprintFiles) {
      const history = readJson(path.join(blueprintsRoot, fileName), { blueprints: [] });
      const found = (history.blueprints || []).find(
        (entry) => entry.lessonBlueprintId === lessonBlueprintId || entry.lessonId === lessonBlueprintId
      );
      if (found) {
        return clone(found.explanation);
      }
    }

    throw new Error(`Lesson blueprint not found: ${lessonBlueprintId}`);
  }

  return {
    generateLessonBlueprint,
    selectObjective,
    selectTeachingStrategy,
    generateLessonStructure,
    generateReinforcementPlan,
    generateAssessmentPlan,
    generateAdaptationRules,
    explainLessonDecision,
    _internal: {
      knowledgeGraphService,
      developmentBrainService,
      growthBrainService,
      dataRoot,
      blueprintsRoot,
      createLessonContext,
    },
  };
}

module.exports = {
  createLessonBrainService,
};
