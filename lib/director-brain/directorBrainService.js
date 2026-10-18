"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { generateCameraPlan: generateCameraPlanEngine } = require("./cameraPlanningEngine");
const { generateCompositionPlan: generateCompositionPlanEngine } = require("./compositionEngine");
const { generateAttentionGuidance: generateAttentionGuidanceEngine } = require("./attentionGuidanceEngine");
const { generatePacingPlan: generatePacingPlanEngine } = require("./pacingEngine");
const { generateSensorySafetyPlan: generateSensorySafetyPlanEngine } = require("./sensorySafetyEngine");
const { generateContinuityPlan: generateContinuityPlanEngine } = require("./continuityEngine");
const { buildDirectionBlueprint } = require("./directionBlueprintGenerator");
const {
  clone,
  validateDirectorBrainOptions,
  validateDirectorDependencies,
  validateDirectionBlueprint,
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

function inferTargetSkillId(performanceBlueprint, knowledgeGraphService) {
  const candidate = performanceBlueprint.explanation?.sourceReferences?.knowledgeGraphNodeIds?.[0] || null;
  return knowledgeGraphService.resolveCanonicalId(candidate) || "brush_hair";
}

function buildAttentionEstimate(developmentSnapshot, runtimeContext) {
  if (runtimeContext?.engagementEstimate) {
    return String(runtimeContext.engagementEstimate).toLowerCase();
  }
  return String(developmentSnapshot.attentionEstimate?.level || "moderate").toLowerCase();
}

function createDirectorBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "director-brain"));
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

  function createDirectionContext(performanceBlueprint, developmentSnapshot, options = {}) {
    const normalizedOptions = validateDirectorBrainOptions(options);
    const validated = validateDirectorDependencies({
      performanceBlueprint,
      developmentSnapshot,
      knowledgeGraphService,
      runtimeContext: normalizedOptions.runtimeContext || null,
    });
    const targetSkillId = inferTargetSkillId(validated.performanceBlueprint, knowledgeGraphService);
    const targetSkill = knowledgeGraphService.getSkill(targetSkillId);
    return {
      ...validated,
      targetSkillId,
      targetSkill,
      sceneTemplates: knowledgeGraphService.getSceneTemplates(targetSkillId),
      characterActions: knowledgeGraphService.getCharacterActions(targetSkillId),
      caregiverContext: normalizedOptions.caregiverContext || {},
      attentionEstimate: buildAttentionEstimate(validated.developmentSnapshot, validated.runtimeContext),
    };
  }

  function buildSceneContext(scenePerformance, directionContext) {
    const sceneTiming = {
      estimatedDuration: Number(scenePerformance.timing?.estimatedDuration || 6),
      waitTime: Number(scenePerformance.timing?.waitTime || 3),
      repeatLimit: Number(scenePerformance.timing?.repeatLimit || 1),
    };
    return {
      ...directionContext,
      scenePerformance,
      sceneTiming,
    };
  }

  function generateCameraPlan(scenePerformance, context) {
    return generateCameraPlanEngine(scenePerformance, context);
  }

  function generateCompositionPlan(scenePerformance, context) {
    return generateCompositionPlanEngine(scenePerformance, context);
  }

  function generateAttentionGuidance(scenePerformance, context) {
    return generateAttentionGuidanceEngine(scenePerformance, context);
  }

  function generatePacingPlan(scenePerformance, developmentSnapshot, runtimeContext) {
    return generatePacingPlanEngine(scenePerformance, developmentSnapshot, runtimeContext || null);
  }

  function generateSensorySafetyPlan(developmentSnapshot, context) {
    return generateSensorySafetyPlanEngine(developmentSnapshot, context);
  }

  function generateContinuityPlan(performanceBlueprint, context) {
    return generateContinuityPlanEngine(performanceBlueprint, context);
  }

  function buildExplanation(context, generatedPlans) {
    return {
      summary: `Director Brain staged performance ${context.performanceBlueprint.performanceBlueprintId} into sensory-safe visual teaching direction.`,
      sceneReasons: context.performanceBlueprint.scenePerformances.map((scenePerformance) => ({
        sceneId: scenePerformance.sceneId,
        cameraReason: generatedPlans.cameraPlans.find((entry) => entry.sceneId === scenePerformance.sceneId)?.reason || [],
        compositionReason:
          generatedPlans.compositionPlans.find((entry) => entry.sceneId === scenePerformance.sceneId)?.reason || [],
        pacingReason: generatedPlans.pacingPlans.find((entry) => entry.sceneId === scenePerformance.sceneId)?.reason || [],
        sensoryReason:
          generatedPlans.sensorySafetyPlans.find((entry) => entry.sceneId === scenePerformance.sceneId)?.reason || [],
        continuityReason: generatedPlans.continuityPlan.reason,
      })),
      sourceReferences: {
        performanceBlueprintFields: ["scenePerformances", "timingPlan", "transitionPlan", "fallbackPaths"],
        developmentSnapshotFields: ["sensoryProfile", "engagementProfile", "attentionEstimate"],
        knowledgeGraphNodeIds: [
          context.targetSkill.id,
          ...context.sceneTemplates.map((entry) => entry.id),
          ...context.characterActions.map((entry) => entry.id),
        ],
        runtimeContextFields: context.runtimeContext ? Object.keys(context.runtimeContext) : [],
      },
    };
  }

  function generateDirectionBlueprint(performanceBlueprint, developmentSnapshot, options = {}) {
    const directionContext = createDirectionContext(performanceBlueprint, developmentSnapshot, options);

    const cameraPlans = [];
    const compositionPlans = [];
    const attentionGuidance = [];
    const pacingPlans = [];
    const sensorySafetyPlans = [];

    for (const scenePerformance of directionContext.performanceBlueprint.scenePerformances) {
      const sceneContext = buildSceneContext(scenePerformance, directionContext);
      const cameraPlan = generateCameraPlan(scenePerformance, sceneContext);
      const compositionPlan = generateCompositionPlan(scenePerformance, sceneContext);
      const attentionPlan = generateAttentionGuidance(scenePerformance, {
        ...sceneContext,
        compositionPlan,
        cameraPlan,
      });
      const pacingPlan = generatePacingPlan(
        scenePerformance,
        directionContext.developmentSnapshot,
        directionContext.runtimeContext
      );
      const sensorySafetyPlan = generateSensorySafetyPlan(directionContext.developmentSnapshot, {
        ...sceneContext,
        cameraPlan,
        compositionPlan,
        attentionPlan,
        pacingPlan,
      });

      cameraPlans.push(cameraPlan);
      compositionPlans.push(compositionPlan);
      attentionGuidance.push(attentionPlan);
      pacingPlans.push(pacingPlan);
      sensorySafetyPlans.push(sensorySafetyPlan);
    }

    const continuityPlan = generateContinuityPlan(directionContext.performanceBlueprint, {
      ...directionContext,
      cameraPlans,
      compositionPlans,
      attentionGuidance,
      pacingPlans,
      sensorySafetyPlans,
    });
    const explanation = buildExplanation(directionContext, {
      cameraPlans,
      compositionPlans,
      attentionGuidance,
      pacingPlans,
      sensorySafetyPlans,
      continuityPlan,
    });

    const blueprint = buildDirectionBlueprint({
      ...directionContext,
      cameraPlans,
      compositionPlans,
      attentionGuidance,
      pacingPlans,
      sensorySafetyPlans,
      continuityPlan,
      explanation,
    });

    validateDirectionBlueprint(blueprint, knowledgeGraphService);
    const history = loadBlueprintHistory(blueprint.childId);
    history.blueprints.push(blueprint);
    saveBlueprintHistory(blueprint.childId, history);
    return clone(blueprint);
  }

  function explainDirectionDecision(directionBlueprintId) {
    const blueprintFiles = fs.readdirSync(blueprintsRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of blueprintFiles) {
      const history = readJson(path.join(blueprintsRoot, fileName), { blueprints: [] });
      const found = (history.blueprints || []).find((entry) => entry.directionBlueprintId === directionBlueprintId);
      if (found) {
        return clone(found.explanation);
      }
    }
    throw new Error(`Direction blueprint not found: ${directionBlueprintId}`);
  }

  return {
    generateDirectionBlueprint,
    generateCameraPlan,
    generateCompositionPlan,
    generateAttentionGuidance,
    generatePacingPlan,
    generateSensorySafetyPlan,
    generateContinuityPlan,
    explainDirectionDecision,
    _internal: {
      knowledgeGraphService,
      dataRoot,
      blueprintsRoot,
      createDirectionContext,
      loadBlueprintHistory,
    },
  };
}

module.exports = {
  createDirectorBrainService,
};
