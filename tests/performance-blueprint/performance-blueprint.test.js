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

function requirePerformanceBlueprintService() {
  return require("../../lib/performance-blueprint/performanceBlueprintService").createPerformanceBlueprintService;
}

function requirePerformanceValidation() {
  return require("../../lib/performance-blueprint/validation");
}

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-performance-blueprint-"));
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
  const createPerformanceBlueprintService = requirePerformanceBlueprintService();
  const performanceBlueprintService = createPerformanceBlueprintService({
    dataRoot: path.join(tempRoot, "performance-blueprint"),
    knowledgeGraphService,
  });
  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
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
    },
  ];

  for (const observation of observations) {
    developmentBrainService.recordObservation(childId, observation);
  }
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
  const root = path.resolve(__dirname, "..", "..", "lib", "performance-blueprint");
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

function runPerformanceBlueprintTests() {
  {
    const {
      performanceBlueprintService,
      lessonBrainService,
      developmentBrainService,
      growthBrainService,
      knowledgeGraphService,
      tempRoot,
    } = createServices();
    const { validatePerformanceBlueprint } = requirePerformanceValidation();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
      caregiverContext: {
        caregiverParticipationTolerance: "medium",
      },
    });

    const performanceBlueprint = performanceBlueprintService.generatePerformanceBlueprint(
      lessonBlueprint,
      developmentSnapshot,
      {
        caregiverContext: {
          preferredLessonStyle: ["step_by_step_guidance"],
        },
      }
    );

    validatePerformanceBlueprint(performanceBlueprint, knowledgeGraphService);
    assert.strictEqual(performanceBlueprint.contractName, "PerformanceBlueprint");
    assert.strictEqual(performanceBlueprint.contractVersion, "1.0.0");
    assert.strictEqual(performanceBlueprint.producer, "performance_blueprint_layer");
    assert.strictEqual(performanceBlueprint.childId, "maya_child");
    assert.strictEqual(performanceBlueprint.lessonBlueprintId, lessonBlueprint.lessonBlueprintId);
    assert.strictEqual(performanceBlueprint.graphVersion, "1.0.0");
    assert(Array.isArray(performanceBlueprint.scenePerformances));
    assert(performanceBlueprint.scenePerformances.length >= 1);
    assert(Array.isArray(performanceBlueprint.sceneOrder));
    assert.strictEqual(performanceBlueprint.sceneOrder.length, performanceBlueprint.scenePerformances.length);
    const checkMirrorScene = performanceBlueprint.scenePerformances.find((entry) => entry.purpose === "Check Mirror");
    assert(checkMirrorScene);
    assert.strictEqual(checkMirrorScene.yimmaIntent.actionIntent, "Direct Attention To Mirror");
    assert.deepStrictEqual(checkMirrorScene.yimmaIntent.yimmaBehaviorIds, ["point_to_hairbrush"]);
    assert.deepStrictEqual(checkMirrorScene.learnerExpectation.expectedAction, [
      "Look toward the mirror and check the finished result without holding or using a hairbrush.",
    ]);
    assert.strictEqual(checkMirrorScene.yimmaIntent.actionIntent.includes("Brushing"), false);
    const demonstrationScenes = performanceBlueprint.scenePerformances.filter((entry) =>
      ["Brush Front", "Brush Left Side", "Brush Right Side"].includes(entry.purpose)
    );
    assert.strictEqual(demonstrationScenes.length, 3);
    assert(demonstrationScenes.every((entry) =>
      entry.learnerExpectation.expectedAction.length === 1 &&
      entry.learnerExpectation.expectedAction[0].includes("holding the hairbrush") &&
      entry.learnerExpectation.expectedAction[0].includes("brushing your own hair") &&
      entry.learnerExpectation.expectedAction[0].includes("Yimma's instruction")
    ));
    assert(performanceBlueprint.scenePerformances.every(
      (entry) => entry.instructionalDemonstration.instructionalRoles.yimma === "instructor" &&
        entry.instructionalDemonstration.instructionalRoles.helper === "demonstrator" &&
        entry.instructionalDemonstration.visualIdentityBindings.helper === "learner" &&
        entry.instructionalDemonstration.narration.narrator === "yimma"
    ));
    assert.deepStrictEqual(
      demonstrationScenes.map((entry) => entry.instructionalDemonstration.demonstrationRegion),
      ["front", "left_side", "right_side"]
    );
    assert(demonstrationScenes.every(
      (entry) => entry.instructionalDemonstration.actionOwner === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.owner === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.usedBy === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.target === "helper_hair"
    ));

    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "performance-blueprint", "blueprints", "maya_child.json"), "utf8")
    );
    assert.strictEqual(stored.blueprints.length, 1);
    assert.strictEqual(
      stored.blueprints[0].performanceBlueprintId,
      performanceBlueprint.performanceBlueprintId
    );
  }

  {
    const { performanceBlueprintService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    assert.throws(
      () => performanceBlueprintService.generatePerformanceBlueprint({ contractName: "BadBlueprint" }, developmentSnapshot),
      /LessonBlueprint\.contractName must be LessonBlueprint/
    );
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    lessonBlueprint.graphVersion = "0.9.0";
    assert.throws(
      () => performanceBlueprintService.generatePerformanceBlueprint(lessonBlueprint, developmentSnapshot),
      /LessonBlueprint graphVersion mismatch/
    );
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(
      lessonBlueprint,
      developmentSnapshot,
      {}
    );
    const timingPlan = performanceBlueprintService.defineTimingPlan(context);
    const transitionPlan = performanceBlueprintService.defineTransitionPlan(context);
    const assessmentMoments = performanceBlueprintService.defineAssessmentMoments(context);
    const scenePerformances = performanceBlueprintService.generateScenePerformances({
      ...context,
      timingPlan,
      transitionPlan,
      assessmentMoments,
      defineYimmaIntent: performanceBlueprintService.defineYimmaIntent,
      defineCaregiverRole: performanceBlueprintService.defineCaregiverRole,
      defineLearnerExpectation: performanceBlueprintService.defineLearnerExpectation,
    });

    assert.strictEqual(scenePerformances.length, lessonBlueprint.sceneRequirements.length);
    assert(scenePerformances.every((entry) => entry.yimmaIntent));
    assert(scenePerformances.every((entry) => entry.learnerExpectation));
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const scenePlan = lessonBlueprint.sceneRequirements[0];
    const intent = performanceBlueprintService.defineYimmaIntent(scenePlan, context);
    assert(intent.actionIntent);
    assert(Array.isArray(intent.yimmaBehaviorIds));
    assert(typeof intent.reason === "string");
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService, {
      communicationProfile: {
        expressiveStyle: ["single_words"],
        receptiveSupportNeeds: ["visual_modeling", "prompt_fading"],
        preferredPromptStyles: ["step_by_step_guidance"],
      },
    });
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
      caregiverContext: {
        caregiverParticipationTolerance: "high",
      },
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const role = performanceBlueprintService.defineCaregiverRole(lessonBlueprint.sceneRequirements[0], context);
    assert(["observe", "wait", "verbal_prompt", "model", "physical_support", "reinforce"].includes(role.role));
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const expectation = performanceBlueprintService.defineLearnerExpectation(
      lessonBlueprint.sceneRequirements[0],
      context
    );
    assert(Array.isArray(expectation.expectedAction));
    assert(Array.isArray(expectation.successCriteria));
    assert(Array.isArray(expectation.partialSuccessCriteria));
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService, {
      engagementProfile: {
        preferredLessonLengthMinutes: 4,
        transitionTolerance: "low",
        effectiveEncouragementStyles: ["calm_praise"],
        frustrationIndicators: ["turns_away"],
        recoveryPatterns: ["brief_pause"],
        attentionCharacteristics: ["short_but_engaged"],
      },
    });
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
      requestedDurationMinutes: 4,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const timingPlan = performanceBlueprintService.defineTimingPlan(context);
    assert.strictEqual(timingPlan.pacingProfile.tempo, "slow");
    assert(timingPlan.waitTime >= 4);
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const fallbackPaths = performanceBlueprintService.defineFallbackPaths({
      ...context,
      currentSceneId: lessonBlueprint.sceneRequirements[0].sceneId,
    });
    assert(fallbackPaths.some((entry) => entry.trigger === "no_response"));
    assert(fallbackPaths.some((entry) => entry.trigger === "frustration"));
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const context = performanceBlueprintService._internal.createPerformanceContext(lessonBlueprint, developmentSnapshot, {});
    const moments = performanceBlueprintService.defineAssessmentMoments(context);
    assert(moments.length >= 1);
    assert(moments.every((moment) => lessonBlueprint.sceneRequirements.some((scene) => scene.sceneId === moment.sceneId)));
  }

  {
    const {
      performanceBlueprintService,
      lessonBrainService,
      developmentBrainService,
      growthBrainService,
      knowledgeGraphService,
    } = createServices();
    const { validatePerformanceBlueprint } = requirePerformanceValidation();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const performanceBlueprint = performanceBlueprintService.generatePerformanceBlueprint(
      lessonBlueprint,
      developmentSnapshot
    );
    performanceBlueprint.explanation.summary = "This mentions openai and should fail";
    assert.throws(
      () => validatePerformanceBlueprint(performanceBlueprint, knowledgeGraphService),
      /provider-specific contamination/
    );
  }

  {
    const { performanceBlueprintService, lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const developmentSnapshot = developmentBrainService.generateDevelopmentSnapshot("maya_child");
    const growthPlan = growthBrainService.generateGrowthPlan("maya_child", {
      developmentSnapshot,
      requestedSkill: "brush_hair",
    });
    const lessonBlueprint = lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
      developmentSnapshot,
      growthPlan,
    });
    const performanceBlueprint = performanceBlueprintService.generatePerformanceBlueprint(
      lessonBlueprint,
      developmentSnapshot
    );
    const explanation = performanceBlueprintService.explainPerformanceDecision(
      performanceBlueprint.performanceBlueprintId
    );
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.sceneReasons));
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
    runPerformanceBlueprintTests();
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
  runPerformanceBlueprintTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Performance Blueprint tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Performance Blueprint overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Performance Blueprint tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
