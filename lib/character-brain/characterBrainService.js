"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createCharacterBibleLoader } = require("./characterBibleLoader");
const { generateExpressionPlan: generateExpressionPlanEngine } = require("./expressionEngine");
const { generateGesturePlan: generateGesturePlanEngine } = require("./gestureEngine");
const { generatePosePlan: generatePosePlanEngine } = require("./poseEngine");
const { generateGazePlan: generateGazePlanEngine } = require("./gazeEngine");
const { generateSpeechBehavior: generateSpeechBehaviorEngine } = require("./speechBehaviorEngine");
const { generateEmotionalPerformance: generateEmotionalPerformanceEngine } = require("./emotionalPerformanceEngine");
const { generateAccessibilityAdjustments: generateAccessibilityAdjustmentsEngine } = require("./accessibilityAdaptationEngine");
const { buildCharacterPerformance } = require("./characterPerformanceGenerator");
const {
  clone,
  validateCharacterBrainOptions,
  validateCharacterDependencies,
  validateCharacterConsistency,
  validateCharacterPerformance,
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

function inferTargetSkillId(directionBlueprint, knowledgeGraphService) {
  const candidate = directionBlueprint.explanation?.sourceReferences?.knowledgeGraphNodeIds?.[0] || null;
  return knowledgeGraphService.resolveCanonicalId(candidate) || "brush_hair";
}

function createCharacterBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "character-brain"));
  const performancesRoot = path.join(dataRoot, "performances");
  ensureDir(performancesRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const characterBibleLoader = options.characterBibleLoader || createCharacterBibleLoader(options.characterBibleOptions || {});

  function getPerformanceHistoryPath(childId) {
    return path.join(performancesRoot, `${childId}.json`);
  }

  function loadPerformanceHistory(childId) {
    return readJson(getPerformanceHistoryPath(childId), {
      childId,
      performances: [],
    });
  }

  function savePerformanceHistory(childId, history) {
    writeJson(getPerformanceHistoryPath(childId), history);
  }

  function createCharacterContext(directionBlueprint, developmentSnapshot, options = {}) {
    const normalizedOptions = validateCharacterBrainOptions(options);
    const validated = validateCharacterDependencies({
      directionBlueprint,
      developmentSnapshot,
      knowledgeGraphService,
      runtimeContext: normalizedOptions.runtimeContext || null,
    });
    const characterBible = characterBibleLoader.getCharacterBible();
    const targetSkillId = inferTargetSkillId(validated.directionBlueprint, knowledgeGraphService);
    return {
      ...validated,
      characterBible,
      targetSkillId,
      runtimeContext: normalizedOptions.runtimeContext || null,
    };
  }

  function buildSceneContext(sceneDirection, characterContext) {
    const cameraPlan = characterContext.directionBlueprint.cameraPlans.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const compositionPlan = characterContext.directionBlueprint.compositionPlans.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const attentionPlan = characterContext.directionBlueprint.attentionGuidance.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const pacingPlan = characterContext.directionBlueprint.pacingPlans.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const sensorySafetyPlan = characterContext.directionBlueprint.sensorySafetyPlans.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const sceneTiming = {
      durationMs: Math.max(1500, Math.round((pacingPlan.emphasisDuration + pacingPlan.pauseDuration) * 1000)),
      pauseMs: Math.round(pacingPlan.pauseDuration * 1000),
    };
    return {
      ...characterContext,
      sceneDirection,
      cameraPlan,
      compositionPlan,
      attentionPlan,
      pacingPlan,
      sensorySafetyPlan,
      sceneTiming,
      characterBibleLoader,
    };
  }

  function selectExpression(context) {
    return generateExpressionPlanEngine(context);
  }

  function selectGesture(context) {
    return generateGesturePlanEngine(context);
  }

  function selectPose(context) {
    return generatePosePlanEngine(context);
  }

  function generateGazePlan(context) {
    return generateGazePlanEngine(context);
  }

  function generateSpeechBehavior(context) {
    return generateSpeechBehaviorEngine(context);
  }

  function generateEmotionalPerformance(context) {
    return generateEmotionalPerformanceEngine(context);
  }

  function generateAccessibilityAdjustments(context) {
    return generateAccessibilityAdjustmentsEngine(context);
  }

  function buildExplanation(characterContext, generatedPlans) {
    return {
      summary: `Character Brain translated direction ${characterContext.directionBlueprint.directionBlueprintId} into canonical Yimma performance behavior.`,
      sceneReasons: characterContext.directionBlueprint.sceneDirections.map((sceneDirection) => ({
        sceneId: sceneDirection.sceneId,
        expressionReason: generatedPlans.expressionPlan.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        gestureReason: generatedPlans.gesturePlan.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        poseReason: generatedPlans.posePlan.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        gazeReason: generatedPlans.gazePlan.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        speechReason: generatedPlans.speechBehavior.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        emotionalReason:
          generatedPlans.emotionalPerformance.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
        accessibilityReason:
          generatedPlans.accessibilityAdjustments.find((entry) => entry.sceneId === sceneDirection.sceneId)?.reason || [],
      })),
      sourceReferences: {
        directionBlueprintFields: ["sceneDirections", "cameraPlans", "compositionPlans", "attentionGuidance", "pacingPlans", "sensorySafetyPlans"],
        developmentSnapshotFields: ["communicationProfile", "sensoryProfile", "engagementProfile", "attentionEstimate"],
        knowledgeGraphNodeIds: characterContext.directionBlueprint.explanation?.sourceReferences?.knowledgeGraphNodeIds || [],
        characterBibleVersion: characterContext.characterBible.characterBibleVersion,
        runtimeContextFields: characterContext.runtimeContext ? Object.keys(characterContext.runtimeContext) : [],
      },
    };
  }

  function generateCharacterPerformance(directionBlueprint, developmentSnapshot, options = {}) {
    const characterContext = createCharacterContext(directionBlueprint, developmentSnapshot, options);

    const expressionPlan = [];
    const gesturePlan = [];
    const posePlan = [];
    const gazePlan = [];
    const speechBehavior = [];
    const emotionalPerformance = [];
    const accessibilityAdjustments = [];

    for (const sceneDirection of characterContext.directionBlueprint.sceneDirections) {
      const sceneContext = buildSceneContext(sceneDirection, characterContext);
      const expression = selectExpression(sceneContext);
      const gesture = selectGesture({
        ...sceneContext,
        expressionPlan: expression,
      });
      const pose = selectPose({
        ...sceneContext,
        gesturePlan: gesture,
      });
      const gaze = generateGazePlan({
        ...sceneContext,
        expressionPlan: expression,
        gesturePlan: gesture,
        posePlan: pose,
      });
      const speech = generateSpeechBehavior({
        ...sceneContext,
        expressionPlan: expression,
        gesturePlan: gesture,
        posePlan: pose,
        gazePlan: gaze,
      });
      const emotional = generateEmotionalPerformance({
        ...sceneContext,
        expressionPlan: expression,
        gesturePlan: gesture,
        posePlan: pose,
        gazePlan: gaze,
        speechBehavior: speech,
      });
      const accessibility = generateAccessibilityAdjustments({
        ...sceneContext,
        expressionPlan: expression,
        gesturePlan: gesture,
        posePlan: pose,
        gazePlan: gaze,
        speechBehavior: speech,
        emotionalPerformance: emotional,
      });

      expressionPlan.push(expression);
      gesturePlan.push(gesture);
      posePlan.push(pose);
      gazePlan.push(gaze);
      speechBehavior.push(speech);
      emotionalPerformance.push(emotional);
      accessibilityAdjustments.push(accessibility);
    }

    const draftPerformance = buildCharacterPerformance({
      ...characterContext,
      expressionPlan,
      gesturePlan,
      posePlan,
      gazePlan,
      speechBehavior,
      emotionalPerformance,
      accessibilityAdjustments,
      consistencyValidation: {
        valid: true,
        flags: [],
        characterBibleVersion: characterContext.characterBible.characterBibleVersion,
        canonicalIdentifier: characterContext.characterBible.characterIdentity.canonicalIdentifier,
      },
      explanation: {
        summary: "",
        sceneReasons: [],
        sourceReferences: {},
      },
    });
    const consistencyValidation = validateCharacterConsistency(draftPerformance, characterBibleLoader);
    const explanation = buildExplanation(characterContext, {
      expressionPlan,
      gesturePlan,
      posePlan,
      gazePlan,
      speechBehavior,
      emotionalPerformance,
      accessibilityAdjustments,
    });

    const characterPerformance = buildCharacterPerformance({
      ...characterContext,
      expressionPlan,
      gesturePlan,
      posePlan,
      gazePlan,
      speechBehavior,
      emotionalPerformance,
      accessibilityAdjustments,
      consistencyValidation,
      explanation,
    });

    validateCharacterPerformance(characterPerformance, knowledgeGraphService, characterBibleLoader);
    const history = loadPerformanceHistory(characterPerformance.childId);
    history.performances.push(characterPerformance);
    savePerformanceHistory(characterPerformance.childId, history);
    return clone(characterPerformance);
  }

  function explainCharacterDecision(characterPerformanceId) {
    const performanceFiles = fs.readdirSync(performancesRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of performanceFiles) {
      const history = readJson(path.join(performancesRoot, fileName), { performances: [] });
      const found = (history.performances || []).find(
        (entry) => entry.characterPerformanceId === characterPerformanceId
      );
      if (found) {
        return clone(found.explanation);
      }
    }
    throw new Error(`Character performance not found: ${characterPerformanceId}`);
  }

  return {
    generateCharacterPerformance,
    selectExpression,
    selectGesture,
    selectPose,
    generateGazePlan,
    generateSpeechBehavior,
    generateEmotionalPerformance,
    generateAccessibilityAdjustments,
    validateCharacterConsistency(characterPerformance) {
      return validateCharacterConsistency(characterPerformance, characterBibleLoader);
    },
    explainCharacterDecision,
    _internal: {
      knowledgeGraphService,
      characterBibleLoader,
      dataRoot,
      performancesRoot,
      createCharacterContext,
      loadPerformanceHistory,
    },
  };
}

module.exports = {
  createCharacterBrainService,
};
