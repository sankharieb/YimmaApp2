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
const { validateDirectionBlueprint } = require("../../lib/director-brain/validation");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-director-brain-"));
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

  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    experienceBrainService,
    directorBrainService,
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

function createDirectorContext(overrides = {}) {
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
  return {
    ...services,
    developmentSnapshot,
    growthPlan,
    lessonBlueprint,
    performanceBlueprint,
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
  const root = path.resolve(__dirname, "..", "..", "lib", "director-brain");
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

function runDirectorBrainTests() {
  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot, tempRoot, knowledgeGraphService } =
      createDirectorContext();
    const directionBlueprint = directorBrainService.generateDirectionBlueprint(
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

    validateDirectionBlueprint(directionBlueprint, knowledgeGraphService);
    assert.strictEqual(directionBlueprint.contractName, "DirectionBlueprint");
    assert.strictEqual(directionBlueprint.contractVersion, "1.0.0");
    assert.strictEqual(directionBlueprint.producer, "director_brain");
    assert.strictEqual(directionBlueprint.childId, "maya_child");
    assert.strictEqual(directionBlueprint.performanceBlueprintId, performanceBlueprint.performanceBlueprintId);
    assert.strictEqual(directionBlueprint.cameraPlans.length, performanceBlueprint.scenePerformances.length);
    assert.strictEqual(directionBlueprint.compositionPlans.length, performanceBlueprint.scenePerformances.length);
    assert.strictEqual(directionBlueprint.attentionGuidance.length, performanceBlueprint.scenePerformances.length);
    assert.strictEqual(directionBlueprint.pacingPlans.length, performanceBlueprint.scenePerformances.length);
    assert.strictEqual(directionBlueprint.sensorySafetyPlans.length, performanceBlueprint.scenePerformances.length);
    const checkMirrorDirection = directionBlueprint.sceneDirections.find((entry) => entry.teachingPurpose === "Check Mirror");
    assert(checkMirrorDirection);
    assert.strictEqual(checkMirrorDirection.yimmaIntent.action, "Direct Attention To Mirror");
    assert.deepStrictEqual(checkMirrorDirection.learnerIntent.expectedActions, [
      "Look toward the mirror and check the finished result without holding or using a hairbrush.",
    ]);
    assert.strictEqual(checkMirrorDirection.emphasisTarget, "mirror");
    assert.strictEqual(
      directionBlueprint.compositionPlans.find((entry) => entry.sceneId === checkMirrorDirection.sceneId).primaryFocus,
      "mirror"
    );
    const brushScenes = ["Brush Front", "Brush Left Side", "Brush Right Side"].map((purpose) => {
      const direction = directionBlueprint.sceneDirections.find((entry) => entry.teachingPurpose === purpose);
      return directionBlueprint.compositionPlans.find((entry) => entry.sceneId === direction.sceneId);
    });
    assert.deepStrictEqual(
      brushScenes.map((entry) => entry.instructionalDemonstration.demonstrationRegion),
      ["front", "left_side", "right_side"]
    );
    assert(brushScenes.every(
      (entry) => entry.instructionalDemonstration.demonstrationTarget === "helper_hair"
    ));
    assert(brushScenes.every(
      (entry) => entry.instructionalDemonstration.objectRelationships.hairbrush.owner === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.usedBy === "helper"
    ));
    assert(brushScenes.every(
      (entry) => entry.instructionalDemonstration.instructionalRoles.yimma === "instructor" &&
        entry.instructionalDemonstration.instructionalRoles.helper === "demonstrator"
    ));
    assert(directionBlueprint.compositionPlans.every(
      (entry) => entry.instructionalDemonstration.implementationVersion ===
        "phase_2_15_yimma_instructor_helper_v1"
    ));
    assert.strictEqual(
      directionBlueprint.compositionPlans.find((entry) => entry.sceneId === checkMirrorDirection.sceneId)
        .instructionalDemonstration.demonstrationTarget,
      "mirror"
    );
    assert.strictEqual(JSON.stringify(directionBlueprint).includes("hair_practice_model"), false);

    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "director-brain", "blueprints", "maya_child.json"), "utf8")
    );
    assert.strictEqual(stored.blueprints.length, 1);
  }

  {
    const { directorBrainService, developmentSnapshot } = createDirectorContext();
    assert.throws(
      () => directorBrainService.generateDirectionBlueprint({ contractName: "BadBlueprint" }, developmentSnapshot),
      /PerformanceBlueprint\.contractName must be PerformanceBlueprint/
    );
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot } = createDirectorContext();
    const mismatched = { ...performanceBlueprint, graphVersion: "0.9.0" };
    assert.throws(
      () => directorBrainService.generateDirectionBlueprint(mismatched, developmentSnapshot),
      /PerformanceBlueprint graphVersion mismatch/
    );
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot } = createDirectorContext();
    const directionContext = directorBrainService._internal.createDirectionContext(
      performanceBlueprint,
      developmentSnapshot,
      {}
    );
    const scenePerformance = performanceBlueprint.scenePerformances[0];
    const sceneContext = {
      ...directionContext,
      scenePerformance,
      sceneTiming: {
        estimatedDuration: Number(scenePerformance.timing.estimatedDuration),
        waitTime: Number(scenePerformance.timing.waitTime),
      },
    };
    const cameraPlan = directorBrainService.generateCameraPlan(scenePerformance, sceneContext);
    assert.strictEqual(cameraPlan.cameraAngle, "eye_level");
    assert(["medium", "wide", "detail"].includes(cameraPlan.framing));
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot } = createDirectorContext({
      childProfileOverrides: {
        sensoryProfile: {
          sensoryLoadTolerance: "low",
          commonTriggers: ["fast_transitions"],
          effectiveSupports: ["predictable_order"],
        },
      },
    });
    const directionContext = directorBrainService._internal.createDirectionContext(
      performanceBlueprint,
      developmentSnapshot,
      {}
    );
    const scenePerformance = performanceBlueprint.scenePerformances[0];
    const sceneContext = {
      ...directionContext,
      scenePerformance,
      sceneTiming: {
        estimatedDuration: Number(scenePerformance.timing.estimatedDuration),
        waitTime: Number(scenePerformance.timing.waitTime),
      },
    };
    const compositionPlan = directorBrainService.generateCompositionPlan(scenePerformance, sceneContext);
    assert.strictEqual(compositionPlan.backgroundComplexity, "low");
    const attentionPlan = directorBrainService.generateAttentionGuidance(scenePerformance, {
      ...sceneContext,
      compositionPlan,
    });
    assert(attentionPlan.guidanceMethod.includes("pause") || attentionPlan.guidanceMethod.includes("object_placement"));
    const sensoryPlan = directorBrainService.generateSensorySafetyPlan(developmentSnapshot, {
      ...sceneContext,
      compositionPlan,
    });
    assert.strictEqual(sensoryPlan.backgroundComplexity, "low");
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot } = createDirectorContext();
    const scenePerformance = performanceBlueprint.scenePerformances[0];
    const pacingPlan = directorBrainService.generatePacingPlan(scenePerformance, developmentSnapshot, {
      engagementEstimate: "low",
      frustrationEstimate: "high",
    });
    assert.strictEqual(pacingPlan.tempo, "slow");
    assert.strictEqual(pacingPlan.motionIntensity, "low");
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot } = createDirectorContext();
    const directionBlueprint = directorBrainService.generateDirectionBlueprint(
      performanceBlueprint,
      developmentSnapshot
    );
    assert(Array.isArray(directionBlueprint.continuityPlan.environmentContinuity));
    assert(Array.isArray(directionBlueprint.continuityPlan.lessonFlowContinuity));
    const explanation = directorBrainService.explainDirectionDecision(directionBlueprint.directionBlueprintId);
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.sceneReasons));
  }

  {
    const { directorBrainService, performanceBlueprint, developmentSnapshot, knowledgeGraphService } =
      createDirectorContext();
    const directionBlueprint = directorBrainService.generateDirectionBlueprint(
      performanceBlueprint,
      developmentSnapshot
    );
    directionBlueprint.explanation.summary = "This mentions openai and should fail validation.";
    assert.throws(
      () => validateDirectionBlueprint(directionBlueprint, knowledgeGraphService),
      /provider-specific contamination/
    );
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
    runDirectorBrainTests();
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
  runDirectorBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Director Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Director Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Director Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
