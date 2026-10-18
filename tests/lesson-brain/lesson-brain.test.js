"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../../lib/development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../../lib/growth-brain/growthBrainService");

function requireLessonBrainService() {
  return require("../../lib/lesson-brain/lessonBrainService").createLessonBrainService;
}

function requireLessonBrainValidation() {
  return require("../../lib/lesson-brain/validation");
}

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-lesson-brain-"));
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
  const createLessonBrainService = requireLessonBrainService();
  const lessonBrainService = createLessonBrainService({
    dataRoot: path.join(tempRoot, "lesson-brain"),
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
  });
  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
  };
}

function seedChild(developmentBrainService, overrides = {}) {
  developmentBrainService.createChildProfile({
    childId: "leo_child",
    displayName: "Leo",
    birthDate: "2021-04-11T00:00:00.000Z",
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
          effectivenessScore: 0.86,
          confidenceScore: 0.79,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
    ...overrides,
  });
}

function seedBrushHairProgress(developmentBrainService, childId = "leo_child") {
  const observations = [
    {
      observerType: "therapist",
      observedAt: "2026-06-26T10:00:00.000Z",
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
      observedAt: "2026-06-26T10:10:00.000Z",
      relatedSkillIds: ["pick_up_hairbrush"],
      observationType: "strength",
      summary: "Picked up the hairbrush after a gesture cue.",
      confidence: 0.84,
      evidenceType: "prompted_success",
      independenceLevel: "gestural_prompt",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "home"],
    },
    {
      observerType: "therapist",
      observedAt: "2026-06-26T10:20:00.000Z",
      relatedSkillIds: ["tolerate_hair_touch"],
      observationType: "strength",
      summary: "Tolerated brief hair contact calmly.",
      confidence: 0.9,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "teacher",
      observedAt: "2026-06-26T10:30:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Completed most brushing steps with visual modeling.",
      confidence: 0.78,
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

function buildLowCapacitySnapshot(developmentBrainService) {
  const snapshot = developmentBrainService.generateDevelopmentSnapshot("leo_child");
  snapshot.engagementProfile.transitionTolerance = "low";
  snapshot.engagementProfile.preferredLessonLengthMinutes = 4;
  snapshot.communicationProfile.receptiveSupportNeeds = [
    "visual_modeling",
    "step_by_step_guidance",
    "prompt_fading",
  ];
  snapshot.supportSignals = {
    ...(snapshot.supportSignals || {}),
    promptNeedEstimate: "high",
  };
  return snapshot;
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
  const root = path.resolve(__dirname, "..", "..", "lib", "lesson-brain");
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

function runLessonBrainTests() {
  {
    const { lessonBrainService, developmentBrainService, growthBrainService, knowledgeGraphService, tempRoot } = createServices();
    const { validateLessonBlueprint } = requireLessonBrainValidation();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);

    const snapshot = developmentBrainService.generateDevelopmentSnapshot("leo_child");
    const growthPlan = growthBrainService.generateGrowthPlan("leo_child", {
      developmentSnapshot: snapshot,
      requestedSkill: "brush_hair",
    });
    const blueprint = lessonBrainService.generateLessonBlueprint("leo_child", "hair_brushing", {
      developmentSnapshot: snapshot,
      growthPlan,
      caregiverContext: {
        caregiverGoal: "Keep the lesson calm and predictable.",
        caregiverParticipationTolerance: "medium",
        preferredLessonStyle: ["step_by_step_guidance"],
        contextualNotes: ["Bathroom routine after breakfast."],
      },
      requestedDurationMinutes: 6,
      sessionConstraints: {
        maxDurationMinutes: 8,
      },
    });

    validateLessonBlueprint(blueprint, knowledgeGraphService);
    assert.strictEqual(blueprint.contractName, "LessonBlueprint");
    assert.strictEqual(blueprint.contractVersion, "1.0.0");
    assert.strictEqual(blueprint.producer, "lesson_brain");
    assert.strictEqual(blueprint.childId, "leo_child");
    assert.strictEqual(blueprint.targetSkillId, "brush_hair");
    assert.strictEqual(blueprint.objective.skillId, "brush_hair");
    assert(Array.isArray(blueprint.sceneRequirements));
    assert(blueprint.sceneRequirements.length >= 1);
    assert(Array.isArray(blueprint.adaptationRules));
    assert.strictEqual(blueprint.graphVersion, "1.0.0");

    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "lesson-brain", "blueprints", "leo_child.json"), "utf8")
    );
    assert.strictEqual(stored.blueprints.length, 1);
    assert.strictEqual(stored.blueprints[0].lessonBlueprintId, blueprint.lessonBlueprintId);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    assert.throws(
      () => lessonBrainService.generateLessonBlueprint("leo_child", "missing_skill"),
      /Unknown canonical skill ID/
    );
  }

  {
    const { lessonBrainService, developmentBrainService, knowledgeGraphService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "hair_brushing", {});
    assert.strictEqual(context.targetSkill.id, "brush_hair");
    assert.strictEqual(lessonBrainService._internal.knowledgeGraphService, knowledgeGraphService);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {});
    const objectiveSelection = lessonBrainService.selectObjective(context);
    assert.strictEqual(objectiveSelection.objective.skillId, "brush_hair");
    assert(["maintenance", "practicing", "emerging", "review"].includes(objectiveSelection.objective.learnerStateTarget));
    assert.strictEqual(objectiveSelection.prerequisiteStatus.missing.length, 0);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const baseContext = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {});
    const objectiveSelection = lessonBrainService.selectObjective(baseContext);
    const strategy = lessonBrainService.selectTeachingStrategy({
      ...baseContext,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    });
    assert.strictEqual(strategy.primaryStrategyId, "step_by_step_guidance");
    assert(strategy.secondaryStrategyIds.includes("visual_modeling"));
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService, {
      communicationProfile: {
        expressiveStyle: ["gestures_only"],
        receptiveSupportNeeds: ["visual_modeling", "step_by_step_guidance", "prompt_fading"],
        preferredPromptStyles: ["visual_modeling"],
      },
      engagementProfile: {
        preferredLessonLengthMinutes: 4,
        transitionTolerance: "low",
        effectiveEncouragementStyles: ["calm_praise"],
        frustrationIndicators: ["turns_away"],
        recoveryPatterns: ["pause_then_return"],
        attentionCharacteristics: ["short_but_engaged"],
      },
    });
    seedBrushHairProgress(developmentBrainService);
    const snapshot = buildLowCapacitySnapshot(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {
      developmentSnapshot: snapshot,
      requestedDurationMinutes: 4,
      sessionConstraints: {
        maxDurationMinutes: 5,
      },
    });
    const objectiveSelection = lessonBrainService.selectObjective(context);
    const structure = lessonBrainService.generateLessonStructure({
      ...context,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    });
    assert(structure.maxSteps <= 4);
    assert.strictEqual(structure.cognitiveLoadProfile.languageComplexity, "low");
    assert.strictEqual(structure.estimatedDurationMinutes, 4);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {});
    const objectiveSelection = lessonBrainService.selectObjective(context);
    const reinforcementPlan = lessonBrainService.generateReinforcementPlan({
      ...context,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    });
    assert.strictEqual(reinforcementPlan.reinforcementType, "social");
    assert(Array.isArray(reinforcementPlan.fadingPlan));
    assert(reinforcementPlan.fadingPlan.length >= 1);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {});
    const objectiveSelection = lessonBrainService.selectObjective(context);
    const assessmentPlan = lessonBrainService.generateAssessmentPlan({
      ...context,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    });
    assert(assessmentPlan.assessmentMethodIds.includes("independent_assessment"));
    assert(assessmentPlan.evidenceTypes.includes("independent_success"));
    assert(assessmentPlan.partialSuccessCriteria.length >= 1);
  }

  {
    const { lessonBrainService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const context = lessonBrainService._internal.createLessonContext("leo_child", "brush_hair", {});
    const objectiveSelection = lessonBrainService.selectObjective(context);
    const rules = lessonBrainService.generateAdaptationRules({
      ...context,
      objective: objectiveSelection.objective,
      prerequisiteStatus: objectiveSelection.prerequisiteStatus,
    });
    assert.strictEqual(rules.length, 6);
    assert(rules.some((rule) => rule.triggerType === "frustration"));
    assert(rules.some((rule) => rule.triggerType === "caregiver_interruption"));
  }

  {
    const { lessonBrainService, developmentBrainService, growthBrainService, knowledgeGraphService } = createServices();
    const { validateLessonBlueprint } = requireLessonBrainValidation();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const snapshot = developmentBrainService.generateDevelopmentSnapshot("leo_child");
    const growthPlan = growthBrainService.generateGrowthPlan("leo_child", {
      developmentSnapshot: snapshot,
      requestedSkill: "brush_hair",
    });
    const blueprint = lessonBrainService.generateLessonBlueprint("leo_child", "brush_hair", {
      developmentSnapshot: snapshot,
      growthPlan,
    });
    blueprint.explanation.summary = "This lesson uses openai and should fail validation";
    assert.throws(() => validateLessonBlueprint(blueprint, knowledgeGraphService), /provider-specific contamination/);
  }

  {
    const { lessonBrainService, developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const snapshot = developmentBrainService.generateDevelopmentSnapshot("leo_child");
    const growthPlan = growthBrainService.generateGrowthPlan("leo_child", {
      developmentSnapshot: snapshot,
      requestedSkill: "brush_hair",
    });
    const blueprint = lessonBrainService.generateLessonBlueprint("leo_child", "brush_hair", {
      developmentSnapshot: snapshot,
      growthPlan,
    });
    const explanation = lessonBrainService.explainLessonDecision(blueprint.lessonBlueprintId);
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.objectiveReason));
    assert(Array.isArray(explanation.strategyReason));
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
    runLessonBrainTests();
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
  runLessonBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Lesson Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Lesson Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Lesson Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
