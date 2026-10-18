"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../growth-brain/growthBrainService");
const { createLessonBrainService } = require("../lesson-brain/lessonBrainService");
const { createPerformanceBlueprintService } = require("../performance-blueprint/performanceBlueprintService");
const { createDirectorBrainService } = require("../director-brain/directorBrainService");
const { createCharacterBrainService } = require("../character-brain/characterBrainService");
const { createCharacterBibleLoader } = require("../character-brain/characterBibleLoader");
const { generateLessonGoal: generateLessonGoalEngine } = require("./lessonGoalEngine");
const { generateTeachingSequence: generateTeachingSequenceEngine } = require("./lessonSequenceEngine");
const { buildScenePurpose } = require("./scenePurposeEngine");
const { buildSceneTeachingData } = require("./teachingActionEngine");
const { generateLearnerParticipationPlan: generateLearnerParticipationPlanEngine } = require("./learnerParticipationEngine");
const { generateReinforcementSequence: generateReinforcementSequenceEngine } = require("./reinforcementSequenceEngine");
const { generateAssessmentSequence: generateAssessmentSequenceEngine } = require("./assessmentSequenceEngine");
const { generateSensoryAdaptations: generateSensoryAdaptationsEngine } = require("./sensoryAdaptationEngine");
const { buildProductionLessonPackage } = require("./lessonProductionPackageGenerator");
const {
  clone,
  normalizeLessonComposerInput,
  validateLessonPackage: validateLessonPackageEngine,
} = require("./lessonComposerValidation");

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

function createLessonComposerService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "lesson-composer"));
  const packagesRoot = path.join(dataRoot, "packages");
  ensureDir(packagesRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();
  const developmentBrainService =
    options.developmentBrainService || createDevelopmentBrainService({ knowledgeGraphService });
  const growthBrainService =
    options.growthBrainService ||
    createGrowthBrainService({
      knowledgeGraphService,
      developmentBrainService,
    });
  const lessonBrainService =
    options.lessonBrainService ||
    createLessonBrainService({
      knowledgeGraphService,
      developmentBrainService,
      growthBrainService,
    });
  const performanceBlueprintService =
    options.performanceBlueprintService ||
    createPerformanceBlueprintService({
      knowledgeGraphService,
    });
  const directorBrainService =
    options.directorBrainService ||
    createDirectorBrainService({
      knowledgeGraphService,
    });
  const characterBrainService =
    options.characterBrainService ||
    createCharacterBrainService({
      knowledgeGraphService,
    });
  const characterBibleLoader = options.characterBibleLoader || createCharacterBibleLoader();

  function getPackageHistoryPath(childId) {
    return path.join(packagesRoot, `${childId}.json`);
  }

  function loadPackageHistory(childId) {
    return readJson(getPackageHistoryPath(childId), {
      childId,
      packages: [],
    });
  }

  function savePackageHistory(childId, history) {
    writeJson(getPackageHistoryPath(childId), history);
  }

  function createComposerContext(input) {
    const normalized = normalizeLessonComposerInput(input, knowledgeGraphService);
    const developmentSnapshot =
      normalized.developmentSnapshot || developmentBrainService.getDevelopmentSnapshot(normalized.childId);
    const growthPlan =
      normalized.growthPlan ||
      growthBrainService.generateGrowthPlan(normalized.childId, {
        developmentSnapshot,
        requestedSkill: normalized.skillId,
      });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint(normalized.childId, normalized.skillId, {
      developmentSnapshot,
      growthPlan,
      caregiverContext: normalized.caregiverContext,
      sessionConstraints: normalized.sessionConstraints,
    });
    const performanceBlueprint = performanceBlueprintService.generatePerformanceBlueprint(
      lessonBlueprint,
      developmentSnapshot,
      {
        caregiverContext: normalized.caregiverContext,
        sessionConstraints: normalized.sessionConstraints,
      }
    );
    const directionBlueprint = directorBrainService.generateDirectionBlueprint(
      performanceBlueprint,
      developmentSnapshot,
      {
        caregiverContext: normalized.caregiverContext,
        runtimeContext: normalized.runtimeContext,
      }
    );
    const characterPerformance = characterBrainService.generateCharacterPerformance(
      directionBlueprint,
      developmentSnapshot,
      {
        runtimeContext: normalized.runtimeContext,
      }
    );
    const characterVersion = characterBibleLoader.getCharacterVersion();

    return {
      ...normalized,
      graphVersion: knowledgeGraphService.getGraphVersion(),
      developmentSnapshot,
      growthPlan,
      lessonBlueprint,
      performanceBlueprint,
      directionBlueprint,
      characterPerformance,
      characterVersion,
      skillNode: knowledgeGraphService.getSkill(normalized.skillId),
    };
  }

  function generateLessonGoal(input) {
    const context = createComposerContext(input);
    return clone(generateLessonGoalEngine(context));
  }

  function generateTeachingSequence(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    return clone(sequence);
  }

  function generateLearnerParticipationPlan(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    return clone(generateLearnerParticipationPlanEngine(sequence));
  }

  function generateReinforcementSequence(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    return clone(generateReinforcementSequenceEngine(sequence));
  }

  function generateAssessmentSequence(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    return clone(generateAssessmentSequenceEngine(sequence));
  }

  function generateSensoryAdaptations(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    return clone(generateSensoryAdaptationsEngine(context, sequence));
  }

  function generateSceneBlueprints(input) {
    const context = createComposerContext(input);
    const sequence = generateTeachingSequenceEngine(context);
    const learnerParticipation = generateLearnerParticipationPlanEngine(sequence);
    const reinforcementSequence = generateReinforcementSequenceEngine(sequence);
    const assessmentSequence = generateAssessmentSequenceEngine(sequence);
    const sensoryAdaptations = generateSensoryAdaptationsEngine(context, sequence);

    const sceneBlueprints = sequence.map((sceneSpec, index) => {
      const purpose = buildScenePurpose(sceneSpec);
      const teaching = buildSceneTeachingData(context, sceneSpec, index);
      return {
        sceneId: `${context.skillId}_${sceneSpec.stageId}`,
        sceneIndex: index + 1,
        title: sceneSpec.title,
        purpose: sceneSpec.purpose,
        educationalObjective: purpose.educationalObjective,
        estimatedDurationSeconds: sceneSpec.expectedDurationSeconds,
        environment: purpose.environment,
        characters: teaching.characters,
        characterBlocking: teaching.characterBlocking,
        teachingAction: teaching.teachingAction,
        learnerAction: {
          ...teaching.learnerAction,
          participationSupport: learnerParticipation.byScene[sceneSpec.stageId],
        },
        cameraPlan: teaching.cameraPlan,
        composition: teaching.composition,
        attentionTarget: teaching.attentionTarget,
        emotionalTone: purpose.emotionalTone,
        sensoryConstraints: sensoryAdaptations.byScene[sceneSpec.stageId],
        spokenIntent: teaching.spokenIntent,
        soundIntent: teaching.soundIntent,
        transitionIn: purpose.transitionIn,
        transitionOut: purpose.transitionOut,
        reinforcement: reinforcementSequence.byScene[sceneSpec.stageId],
        assessmentMoment: assessmentSequence.byScene[sceneSpec.stageId],
        successCriteria: assessmentSequence.byScene[sceneSpec.stageId].successCriteria,
        fallbackBehavior: {
          ifNoResponse: "pause_and_return_to_last_successful_step",
          ifDistress: "reduce_demands_and_move_to_regulation_support",
          ifQuickSuccess: "allow_one_more_slow_repetition_then_transition",
        },
        productionNotes: [
          "Teach through integrated scene action rather than flat instructional layouts.",
          "Keep Yimma fully canonical and identity locked.",
          "Avoid provider-specific prompt text and rendering instructions.",
        ],
      };
    });

    return clone(sceneBlueprints);
  }

  function composeLessonPackage(input) {
    const context = createComposerContext(input);
    const lessonGoal = generateLessonGoalEngine(context);
    const teachingSequence = generateTeachingSequenceEngine(context);
    const learnerParticipationPlan = generateLearnerParticipationPlanEngine(teachingSequence);
    const reinforcementSequence = generateReinforcementSequenceEngine(teachingSequence);
    const assessmentSequence = generateAssessmentSequenceEngine(teachingSequence);
    const sensoryAdaptations = generateSensoryAdaptationsEngine(context, teachingSequence);

    const sceneBlueprints = teachingSequence.map((sceneSpec, index) => {
      const purpose = buildScenePurpose(sceneSpec);
      const teaching = buildSceneTeachingData(context, sceneSpec, index);
      return {
        sceneId: `${context.skillId}_${sceneSpec.stageId}`,
        sceneIndex: index + 1,
        title: sceneSpec.title,
        purpose: sceneSpec.purpose,
        educationalObjective: purpose.educationalObjective,
        estimatedDurationSeconds: sceneSpec.expectedDurationSeconds,
        environment: purpose.environment,
        characters: teaching.characters,
        characterBlocking: teaching.characterBlocking,
        teachingAction: teaching.teachingAction,
        learnerAction: {
          ...teaching.learnerAction,
          participationSupport: learnerParticipationPlan.byScene[sceneSpec.stageId],
        },
        cameraPlan: teaching.cameraPlan,
        composition: teaching.composition,
        attentionTarget: teaching.attentionTarget,
        emotionalTone: purpose.emotionalTone,
        sensoryConstraints: sensoryAdaptations.byScene[sceneSpec.stageId],
        spokenIntent: teaching.spokenIntent,
        soundIntent: teaching.soundIntent,
        transitionIn: purpose.transitionIn,
        transitionOut: purpose.transitionOut,
        reinforcement: reinforcementSequence.byScene[sceneSpec.stageId],
        assessmentMoment: assessmentSequence.byScene[sceneSpec.stageId],
        successCriteria: assessmentSequence.byScene[sceneSpec.stageId].successCriteria,
        fallbackBehavior: {
          ifNoResponse: "pause_and_return_to_last_successful_step",
          ifDistress: "reduce_demands_and_move_to_regulation_support",
          ifQuickSuccess: "allow_one_more_slow_repetition_then_transition",
        },
        productionNotes: [
          "Teach through integrated scene action rather than flat instructional layouts.",
          "Keep Yimma fully canonical and identity locked.",
          "Avoid provider-specific prompt text and rendering instructions.",
        ],
      };
    });

    const lessonPackage = buildProductionLessonPackage({
      ...context,
      lessonGoal,
      learnerParticipationPlan,
      reinforcementSequence,
      assessmentSequence,
      sensoryAdaptations,
      sceneBlueprints,
    });

    validateLessonPackageEngine(lessonPackage);
    const history = loadPackageHistory(lessonPackage.childId);
    history.packages.push(lessonPackage);
    savePackageHistory(lessonPackage.childId, history);
    return clone(lessonPackage);
  }

  function validateLessonPackage(lessonPackage) {
    return validateLessonPackageEngine(lessonPackage);
  }

  function getLessonPackage(lessonPackageId) {
    const packageFiles = fs.readdirSync(packagesRoot).filter((entry) => entry.endsWith(".json"));
    for (const fileName of packageFiles) {
      const history = readJson(path.join(packagesRoot, fileName), { packages: [] });
      const found = (history.packages || []).find((entry) => entry.lessonPackageId === lessonPackageId);
      if (found) {
        return clone(found);
      }
    }
    throw new Error(`Lesson package not found: ${lessonPackageId}`);
  }

  function explainLessonComposition(lessonPackageId) {
    return clone(getLessonPackage(lessonPackageId).explanation);
  }

  return {
    composeLessonPackage,
    generateLessonGoal,
    generateTeachingSequence,
    generateSceneBlueprints,
    generateLearnerParticipationPlan,
    generateReinforcementSequence,
    generateAssessmentSequence,
    generateSensoryAdaptations,
    validateLessonPackage,
    explainLessonComposition,
    getLessonPackage,
    _internal: {
      dataRoot,
      packagesRoot,
      knowledgeGraphService,
      createComposerContext,
      loadPackageHistory,
    },
  };
}

module.exports = {
  createLessonComposerService,
};
