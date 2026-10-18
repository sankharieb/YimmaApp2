"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../../lib/development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../../lib/growth-brain/growthBrainService");
const { createLessonBrainService } = require("../../lib/lesson-brain/lessonBrainService");
const { createPerformanceBlueprintService } = require("../../lib/performance-blueprint/performanceBlueprintService");
const { createExperienceBrainService } = require("../../lib/experience-brain/experienceBrainService");
const { createDirectorBrainService } = require("../../lib/director-brain/directorBrainService");
const { createCharacterBrainService } = require("../../lib/character-brain/characterBrainService");
const { createCharacterBibleLoader } = require("../../lib/character-brain/characterBibleLoader");
const {
  validateCharacterPerformance,
  validateCharacterConsistency,
} = require("../../lib/character-brain/validation");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-character-brain-"));
  const knowledgeGraphService = createKnowledgeGraphService();
  const developmentBrainService = createDevelopmentBrainService({
    dataRoot: path.join(tempRoot, "development-brain"),
    knowledgeGraphService,
  });
  const growthBrainService = createGrowthBrainService({
    dataRoot: path.join(tempRoot, "growth-brain"),
    knowledgeGraphService,
    developmentBrainService,
  });
  const lessonBrainService = createLessonBrainService({
    dataRoot: path.join(tempRoot, "lesson-brain"),
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
  });
  const performanceBlueprintService = createPerformanceBlueprintService({
    dataRoot: path.join(tempRoot, "performance-blueprint"),
    knowledgeGraphService,
  });
  const experienceBrainService = createExperienceBrainService({
    dataRoot: path.join(tempRoot, "experience-brain"),
    knowledgeGraphService,
  });
  const directorBrainService = createDirectorBrainService({
    dataRoot: path.join(tempRoot, "director-brain"),
    knowledgeGraphService,
  });
  const characterBrainService = createCharacterBrainService({
    dataRoot: path.join(tempRoot, "character-brain"),
    knowledgeGraphService,
  });

  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    experienceBrainService,
    directorBrainService,
    characterBrainService,
  };
}

function seedChild(developmentBrainService, overrides = {}) {
  developmentBrainService.createChildProfile({
    childId: "maya_child",
    displayName: "Maya",
    birthDate: "2021-05-01T00:00:00.000Z",
    communicationProfile: {
      expressiveStyle: ["single_words"],
      receptiveSupportNeeds: ["visual_modeling", "step_by_step_guidance"],
      preferredPromptStyles: ["step_by_step_guidance"],
    },
    sensoryProfile: {
      sensoryLoadTolerance: "medium",
      commonTriggers: ["fast_transitions"],
      effectiveSupports: ["predictable_order"],
    },
    engagementProfile: {
      preferredLessonLengthMinutes: 6,
      transitionTolerance: "medium",
      effectiveEncouragementStyles: ["calm_praise"],
      frustrationIndicators: ["turns_away"],
      recoveryPatterns: ["brief_pause"],
      attentionCharacteristics: ["responds_to_visual_models"],
    },
    reinforcementProfile: {
      effectiveReinforcers: [
        {
          reinforcerId: "celebration_reinforcement",
          category: "social",
          effectivenessScore: 0.88,
          confidenceScore: 0.8,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
    ...overrides,
  });
}

function seedBrushHairProgress(developmentBrainService, childId = "maya_child") {
  const observations = [
    {
      observerType: "therapist",
      observedAt: "2026-06-27T10:00:00.000Z",
      relatedSkillIds: ["recognize_hairbrush"],
      observationType: "strength",
      summary: "Recognized the hairbrush independently.",
      confidence: 0.95,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "caregiver",
      observedAt: "2026-06-27T10:10:00.000Z",
      relatedSkillIds: ["pick_up_hairbrush"],
      observationType: "strength",
      summary: "Picked up the hairbrush after a short verbal cue.",
      confidence: 0.84,
      evidenceType: "prompted_success",
      independenceLevel: "verbal_prompt",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "home"],
    },
    {
      observerType: "therapist",
      observedAt: "2026-06-27T10:20:00.000Z",
      relatedSkillIds: ["tolerate_hair_touch"],
      observationType: "strength",
      summary: "Tolerated hair touch calmly.",
      confidence: 0.91,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "teacher",
      observedAt: "2026-06-27T10:30:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Completed most brushing steps with support.",
      confidence: 0.79,
      evidenceType: "teacher_observation",
      independenceLevel: "gestural_prompt",
      completionQuality: "partial",
      contextTags: ["bathroom_mirror_counter", "school"],
    }
  ];

  for (const observation of observations) {
    developmentBrainService.recordObservation(childId, observation);
  }
}

function createCharacterContext(overrides = {}) {
  const services = createServices();
  seedChild(services.developmentBrainService, overrides.childProfileOverrides || {});
  seedBrushHairProgress(services.developmentBrainService);
  const developmentSnapshot = services.developmentBrainService.generateDevelopmentSnapshot("maya_child");
  const growthPlan = services.growthBrainService.generateGrowthPlan("maya_child", {
    developmentSnapshot,
    requestedSkill: "brush_hair",
  });
  const lessonBlueprint = services.lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
    developmentSnapshot,
    growthPlan,
  });
  const performanceBlueprint = services.performanceBlueprintService.generatePerformanceBlueprint(
    lessonBlueprint,
    developmentSnapshot
  );
  const directionBlueprint = services.directorBrainService.generateDirectionBlueprint(
    performanceBlueprint,
    developmentSnapshot,
    {
      runtimeContext: {
        sessionState: "Teaching",
        engagementEstimate: "moderate",
        frustrationEstimate: "low",
        currentSceneId: performanceBlueprint.scenePerformances[0].sceneId,
        retryCount: 0,
        recentRuntimeEvents: ["learner_response"],
      },
    }
  );

  return {
    ...services,
    developmentSnapshot,
    growthPlan,
    lessonBlueprint,
    performanceBlueprint,
    directionBlueprint,
  };
}

function buildLineStarts(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

function offsetToLine(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return Math.max(1, high + 1);
}

function mergeRanges(ranges) {
  if (ranges.length === 0) {
    return [];
  }
  const sorted = ranges.slice().sort((left, right) => left.startOffset - right.startOffset);
  const merged = [sorted[0]];
  for (const range of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (range.startOffset <= last.endOffset) {
      last.endOffset = Math.max(last.endOffset, range.endOffset);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

function rangesToLineSet(source, ranges) {
  const lineStarts = buildLineStarts(source);
  const lineSet = new Set();
  for (const range of mergeRanges(ranges)) {
    const startLine = offsetToLine(lineStarts, range.startOffset);
    const endLine = offsetToLine(lineStarts, Math.max(range.startOffset, range.endOffset - 1));
    for (let line = startLine; line <= endLine; line += 1) {
      lineSet.add(line);
    }
  }
  return lineSet;
}

function calculateCoverage(coverageResult) {
  const root = path.resolve(__dirname, "..", "..", "lib", "character-brain");
  const files = coverageResult
    .filter((entry) => entry.url && entry.url.startsWith("file://"))
    .map((entry) => ({
      path: path.resolve(
        decodeURIComponent(new URL(entry.url).pathname.replace(/^\//, process.platform === "win32" ? "" : "/"))
      ),
      functions: entry.functions || [],
    }))
    .filter((entry) => entry.path.startsWith(root));

  const summary = [];
  let totalExecutableLines = 0;
  let totalCoveredLines = 0;

  for (const entry of files) {
    const source = fs.readFileSync(entry.path, "utf8");
    const executableRanges = [];
    const coveredRanges = [];
    let totalFunctions = 0;
    let coveredFunctions = 0;

    for (const fn of entry.functions) {
      totalFunctions += 1;
      const fnCovered = (fn.ranges || []).some((range) => range.count > 0);
      if (fnCovered) {
        coveredFunctions += 1;
      }
      for (const range of fn.ranges || []) {
        executableRanges.push({ startOffset: range.startOffset, endOffset: range.endOffset });
        if (range.count > 0) {
          coveredRanges.push({ startOffset: range.startOffset, endOffset: range.endOffset });
        }
      }
    }

    const executableLines = rangesToLineSet(source, executableRanges);
    const coveredLines = rangesToLineSet(source, coveredRanges);
    totalExecutableLines += executableLines.size;
    totalCoveredLines += coveredLines.size;
    summary.push({
      path: entry.path,
      lineCoverage: executableLines.size === 0 ? 1 : coveredLines.size / executableLines.size,
      functionCoverage: totalFunctions === 0 ? 1 : coveredFunctions / totalFunctions,
    });
  }

  return {
    files: summary,
    lineCoverage: totalExecutableLines === 0 ? 1 : totalCoveredLines / totalExecutableLines,
  };
}

function runCharacterBrainTests() {
  {
    const loader = createCharacterBibleLoader();
    const integrity = loader.validateBibleIntegrity();
    assert.strictEqual(integrity.valid, true);
    assert.strictEqual(loader.getCharacterVersion().characterBibleVersion, "1.0.0");
    assert.strictEqual(loader.getCanonicalPalette().primaryBody.hex, "#F4C7D3");
    assert.strictEqual(loader.getGestureDefinition("point_right").gestureId, "point_right");
    assert.strictEqual(loader.getExpressionDefinition("encouraging_smile").expressionId, "encouraging_smile");
  }

  {
    const {
      characterBrainService,
      directionBlueprint,
      developmentSnapshot,
      tempRoot,
      knowledgeGraphService,
    } = createCharacterContext();
    const characterPerformance = characterBrainService.generateCharacterPerformance(
      directionBlueprint,
      developmentSnapshot,
      {
        runtimeContext: {
          engagementEstimate: "moderate",
          frustrationEstimate: "low",
          retryCount: 0,
        },
      }
    );

    validateCharacterPerformance(
      characterPerformance,
      knowledgeGraphService,
      characterBrainService._internal.characterBibleLoader
    );
    assert.strictEqual(characterPerformance.contractName, "CharacterPerformance");
    assert.strictEqual(characterPerformance.contractVersion, "1.0.0");
    assert.strictEqual(characterPerformance.producer, "character_brain");
    assert.strictEqual(characterPerformance.characterId, "yimma_v1");
    assert.strictEqual(characterPerformance.characterBibleVersion, "1.0.0");
    assert.strictEqual(characterPerformance.directionBlueprintId, directionBlueprint.directionBlueprintId);
    assert.strictEqual(characterPerformance.scenePerformances.length, directionBlueprint.sceneDirections.length);
    assert.strictEqual(characterPerformance.consistencyValidation.valid, true);

    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "character-brain", "performances", "maya_child.json"), "utf8")
    );
    assert.strictEqual(stored.performances.length, 1);
  }

  {
    const { characterBrainService, developmentSnapshot } = createCharacterContext();
    assert.throws(
      () => characterBrainService.generateCharacterPerformance({ contractName: "BadDirection" }, developmentSnapshot),
      /DirectionBlueprint\.contractName must be DirectionBlueprint/
    );
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot } = createCharacterContext();
    const mismatched = { ...directionBlueprint, graphVersion: "0.9.0" };
    assert.throws(
      () => characterBrainService.generateCharacterPerformance(mismatched, developmentSnapshot),
      /DirectionBlueprint graphVersion mismatch/
    );
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot } = createCharacterContext();
    const sceneDirection = directionBlueprint.sceneDirections[0];
    const context = characterBrainService._internal.createCharacterContext(
      directionBlueprint,
      developmentSnapshot,
      { runtimeContext: { engagementEstimate: "low", frustrationEstimate: "high" } }
    );
    const sceneContext = {
      ...context,
      sceneDirection,
      cameraPlan: directionBlueprint.cameraPlans[0],
      compositionPlan: directionBlueprint.compositionPlans[0],
      attentionPlan: directionBlueprint.attentionGuidance[0],
      pacingPlan: directionBlueprint.pacingPlans[0],
      sensorySafetyPlan: directionBlueprint.sensorySafetyPlans[0],
      sceneTiming: { durationMs: 2000, pauseMs: 1000 },
      characterBibleLoader: characterBrainService._internal.characterBibleLoader,
    };
    const expression = characterBrainService.selectExpression(sceneContext);
    assert(["encouraging_smile", "concerned_soft", "thinking_focus", "celebration_glow", "waiting_calm"].includes(expression.expressionId));
    const gesture = characterBrainService.selectGesture({ ...sceneContext, expressionPlan: expression });
    assert(gesture.gestureId);
    const pose = characterBrainService.selectPose({ ...sceneContext, gesturePlan: gesture });
    assert(pose.poseId);
    const gaze = characterBrainService.generateGazePlan({ ...sceneContext, gesturePlan: gesture, posePlan: pose });
    assert(gaze.gazeTarget);
    const speech = characterBrainService.generateSpeechBehavior({ ...sceneContext, gesturePlan: gesture, posePlan: pose, gazePlan: gaze });
    assert(speech.speechIntent);
    const emotional = characterBrainService.generateEmotionalPerformance({ ...sceneContext, gesturePlan: gesture, posePlan: pose, gazePlan: gaze, speechBehavior: speech });
    assert(emotional.targetEmotion);
    const accessibility = characterBrainService.generateAccessibilityAdjustments({ ...sceneContext, gesturePlan: gesture, posePlan: pose, gazePlan: gaze, speechBehavior: speech, emotionalPerformance: emotional });
    assert(accessibility.motionAdjustment);
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot } = createCharacterContext({
      childProfileOverrides: {
        sensoryProfile: {
          sensoryLoadTolerance: "low",
          commonTriggers: ["fast_transitions"],
          effectiveSupports: ["predictable_order"],
        },
      },
    });
    const performance = characterBrainService.generateCharacterPerformance(
      directionBlueprint,
      developmentSnapshot,
      {
        runtimeContext: {
          engagementEstimate: "low",
          frustrationEstimate: "high",
          retryCount: 2,
        },
      }
    );
    const firstAdjustment = performance.accessibilityAdjustments[0];
    assert(["reduce", "maintain"].includes(firstAdjustment.motionAdjustment));
    assert(["soften", "maintain"].includes(firstAdjustment.expressionIntensityAdjustment));
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot } = createCharacterContext();
    const performance = characterBrainService.generateCharacterPerformance(directionBlueprint, developmentSnapshot);
    const consistency = characterBrainService.validateCharacterConsistency(performance);
    assert.strictEqual(consistency.valid, true);
    const explanation = characterBrainService.explainCharacterDecision(performance.characterPerformanceId);
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.sceneReasons));
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot, knowledgeGraphService } = createCharacterContext();
    const performance = characterBrainService.generateCharacterPerformance(directionBlueprint, developmentSnapshot);
    performance.expressionPlan[0].expressionId = "bad_expression";
    assert.throws(
      () => validateCharacterPerformance(performance, knowledgeGraphService, characterBrainService._internal.characterBibleLoader),
      /CharacterPerformance violates Character Bible invariants/
    );
  }

  {
    const { characterBrainService, directionBlueprint, developmentSnapshot, knowledgeGraphService } = createCharacterContext();
    const performance = characterBrainService.generateCharacterPerformance(directionBlueprint, developmentSnapshot);
    performance.explanation.summary = "This mentions openai and should fail validation.";
    assert.throws(
      () => validateCharacterPerformance(performance, knowledgeGraphService, characterBrainService._internal.characterBibleLoader),
      /provider-specific contamination/
    );
  }

  {
    const loader = createCharacterBibleLoader();
    const fakePerformance = {
      characterPerformanceId: "fake",
      expressionPlan: [{ sceneId: "scene_1", expressionId: "neutral_soft", intensity: "low" }],
      gesturePlan: [{ sceneId: "scene_1", gestureId: "point_right", intensity: "low" }],
      posePlan: [{ sceneId: "scene_1", poseId: "idle_open" }],
      emotionalPerformance: [{ sceneId: "scene_1", startingEmotion: "neutral", targetEmotion: "encouraging", intensity: "low" }]
    };
    const result = validateCharacterConsistency(fakePerformance, loader);
    assert.strictEqual(result.valid, true);
  }
}

async function runWithCoverage() {
  const session = new inspector.Session();
  session.connect();
  await new Promise((resolve, reject) => session.post("Profiler.enable", (error) => (error ? reject(error) : resolve())));
  await new Promise((resolve, reject) =>
    session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true }, (error) =>
      error ? reject(error) : resolve()
    )
  );

  try {
    runCharacterBrainTests();
  } finally {
    const result = await new Promise((resolve, reject) =>
      session.post("Profiler.takePreciseCoverage", (error, payload) => (error ? reject(error) : resolve(payload.result)))
    );
    await new Promise((resolve, reject) =>
      session.post("Profiler.stopPreciseCoverage", (error) => (error ? reject(error) : resolve()))
    );
    session.disconnect();
    return calculateCoverage(result);
  }
}

module.exports = {
  runCharacterBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Character Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Character Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Character Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
