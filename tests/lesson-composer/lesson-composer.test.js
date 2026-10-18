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
const { createDirectorBrainService } = require("../../lib/director-brain/directorBrainService");
const { createCharacterBrainService } = require("../../lib/character-brain/characterBrainService");
const { createLessonComposerService } = require("../../lib/lesson-composer/lessonComposerService");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-lesson-composer-"));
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
  const directorBrainService = createDirectorBrainService({
    dataRoot: path.join(tempRoot, "director-brain"),
    knowledgeGraphService,
  });
  const characterBrainService = createCharacterBrainService({
    dataRoot: path.join(tempRoot, "character-brain"),
    knowledgeGraphService,
  });
  const lessonComposerService = createLessonComposerService({
    dataRoot: path.join(tempRoot, "lesson-composer"),
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    directorBrainService,
    characterBrainService,
  });

  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    directorBrainService,
    characterBrainService,
    lessonComposerService,
  };
}

function seedChild(developmentBrainService, overrides = {}) {
  developmentBrainService.createChildProfile({
    childId: "marcus_demo",
    displayName: "Marcus",
    birthDate: "2019-03-11T00:00:00.000Z",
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
      preferredLessonLengthMinutes: 5,
      transitionTolerance: "medium",
      effectiveEncouragementStyles: ["calm_praise"],
      frustrationIndicators: ["looks_away"],
      recoveryPatterns: ["brief_pause"],
      attentionCharacteristics: ["responds_to_visual_models"],
    },
    reinforcementProfile: {
      effectiveReinforcers: [
        {
          reinforcerId: "celebration_reinforcement",
          category: "social",
          effectivenessScore: 0.87,
          confidenceScore: 0.82,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
    ...overrides,
  });
}

function seedBrushHairProgress(developmentBrainService, childId = "marcus_demo") {
  const observations = [
    {
      observerType: "therapist",
      observedAt: "2026-07-01T10:00:00.000Z",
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
      observedAt: "2026-07-01T10:05:00.000Z",
      relatedSkillIds: ["pick_up_hairbrush"],
      observationType: "strength",
      summary: "Picked up the hairbrush after a short visual cue.",
      confidence: 0.84,
      evidenceType: "prompted_success",
      independenceLevel: "gestural_prompt",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "home"],
    },
    {
      observerType: "therapist",
      observedAt: "2026-07-01T10:10:00.000Z",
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
      observedAt: "2026-07-01T10:15:00.000Z",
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
  const root = path.resolve(__dirname, "..", "..", "lib", "lesson-composer");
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

function runLessonComposerTests() {
  {
    const { lessonComposerService, developmentBrainService, tempRoot } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);

    const lessonPackage = lessonComposerService.composeLessonPackage({
      childId: "marcus_demo",
      skillId: "brush_hair",
      caregiverContext: {
        caregiverGoal: "Keep the lesson calm and easy to repeat.",
      },
    });

    assert.strictEqual(lessonPackage.contractType, "ProductionLessonPackage");
    assert.strictEqual(lessonPackage.contractVersion, "1.0.0");
    assert.strictEqual(lessonPackage.skillId, "brush_hair");
    assert.strictEqual(lessonPackage.sceneCount, 6);
    assert.strictEqual(lessonPackage.sceneBlueprints.length, 6);
    assert(
      lessonPackage.sceneBlueprints.some((scene) =>
        JSON.stringify(scene.teachingAction).toLowerCase().includes("brush moves down slowly")
      )
    );
    assert(
      lessonPackage.sceneBlueprints.every((scene) =>
        scene.characters.some((character) => character.characterId === "yimma" && character.identityLockRequired === true)
      )
    );

    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "lesson-composer", "packages", "marcus_demo.json"), "utf8")
    );
    assert.strictEqual(stored.packages.length, 1);
    assert.strictEqual(stored.packages[0].lessonPackageId, lessonPackage.lessonPackageId);
  }

  {
    const { lessonComposerService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const sceneBlueprints = lessonComposerService.generateSceneBlueprints({
      childId: "marcus_demo",
      skillId: "brush_hair",
    });
    assert.strictEqual(sceneBlueprints.length, 6);
    assert.strictEqual(sceneBlueprints[4].title, "Child Practice");
  }

  {
    const { lessonComposerService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const lessonPackage = lessonComposerService.composeLessonPackage({
      childId: "marcus_demo",
      skillId: "brush_hair",
    });
    const loaded = lessonComposerService.getLessonPackage(lessonPackage.lessonPackageId);
    const explanation = lessonComposerService.explainLessonComposition(lessonPackage.lessonPackageId);
    assert.strictEqual(loaded.lessonPackageId, lessonPackage.lessonPackageId);
    assert.strictEqual(explanation.buildVersion, "lesson_composer_v1");
  }

  {
    const { lessonComposerService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const lessonPackage = lessonComposerService.composeLessonPackage({
      childId: "marcus_demo",
      skillId: "brush_hair",
    });
    lessonPackage.sceneBlueprints[0].productionNotes = ["Poster layout"];
    assert.throws(() => lessonComposerService.validateLessonPackage(lessonPackage), /forbidden visual term/i);
  }

  {
    const { lessonComposerService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    const lessonPackage = lessonComposerService.composeLessonPackage({
      childId: "marcus_demo",
      skillId: "brush_hair",
    });
    lessonPackage.sceneBlueprints = lessonPackage.sceneBlueprints.slice(0, 5);
    lessonPackage.sceneCount = 5;
    assert.throws(() => lessonComposerService.validateLessonPackage(lessonPackage), /at least 6/);
  }

  {
    const { lessonComposerService, developmentBrainService } = createServices();
    seedChild(developmentBrainService);
    seedBrushHairProgress(developmentBrainService);
    assert.throws(
      () =>
        lessonComposerService.composeLessonPackage({
          childId: "marcus_demo",
          skillId: "missing_skill",
        }),
      /Unknown canonical skill ID/
    );
  }
}

async function runWithCoverage() {
  const session = new inspector.Session();
  session.connect();
  const post = (method, params = {}) =>
    new Promise((resolve, reject) => {
      session.post(method, params, (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(result);
      });
    });

  await post("Profiler.enable");
  await post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  runLessonComposerTests();
  const coverage = await post("Profiler.takePreciseCoverage");
  await post("Profiler.stopPreciseCoverage");
  await post("Profiler.disable");
  session.disconnect();
  return calculateCoverage(coverage.result || []);
}

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Lesson Composer tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Lesson Composer overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Lesson Composer tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}

module.exports = {
  runWithCoverage,
};
