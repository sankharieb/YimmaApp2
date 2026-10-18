"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");

function requireDevelopmentBrainService() {
  return require("../../lib/development-brain/developmentBrainService").createDevelopmentBrainService;
}

function requireGrowthBrainService() {
  return require("../../lib/growth-brain/growthBrainService").createGrowthBrainService;
}

function requireGrowthValidation() {
  return require("../../lib/growth-brain/validation");
}

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-growth-brain-"));
  const knowledgeGraphService = createKnowledgeGraphService();
  const createDevelopmentBrainService = requireDevelopmentBrainService();
  const createGrowthBrainService = requireGrowthBrainService();
  const developmentBrainService = createDevelopmentBrainService({
    dataRoot: path.join(tempRoot, "development-brain"),
    knowledgeGraphService,
  });
  const growthBrainService = createGrowthBrainService({
    dataRoot: path.join(tempRoot, "growth-brain"),
    knowledgeGraphService,
    developmentBrainService,
  });
  return {
    tempRoot,
    developmentBrainService,
    growthBrainService,
    knowledgeGraphService,
  };
}

function seedChild(developmentBrainService) {
  developmentBrainService.createChildProfile({
    childId: "mia_child",
    displayName: "Mia",
    birthDate: "2021-03-10T00:00:00.000Z",
    communicationProfile: {
      expressiveStyle: ["single_words"],
      receptiveSupportNeeds: ["visual_modeling"],
      preferredPromptStyles: ["step_by_step_guidance"],
    },
    sensoryProfile: {
      sensoryLoadTolerance: "medium",
      commonTriggers: ["fast_transitions"],
      effectiveSupports: ["predictable_order"],
    },
    engagementProfile: {
      preferredLessonLengthMinutes: 7,
      transitionTolerance: "medium",
      effectiveEncouragementStyles: ["calm_praise"],
      frustrationIndicators: ["turns_head"],
      recoveryPatterns: ["brief_pause"],
      attentionCharacteristics: ["responds_to_visual_models"],
    },
    reinforcementProfile: {
      effectiveReinforcers: [
        {
          reinforcerId: "celebration_reinforcement",
          category: "social",
          effectivenessScore: 0.85,
          confidenceScore: 0.75,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
  });
}

function seedProgressingBrushHair(developmentBrainService) {
  const records = [
    {
      observerType: "therapist",
      observedAt: "2026-06-20T10:00:00.000Z",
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
      observedAt: "2026-06-21T10:00:00.000Z",
      relatedSkillIds: ["pick_up_hairbrush"],
      observationType: "strength",
      summary: "Picked up the hairbrush after a small gesture cue.",
      confidence: 0.8,
      evidenceType: "prompted_success",
      independenceLevel: "gestural_prompt",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "home"],
    },
    {
      observerType: "therapist",
      observedAt: "2026-06-22T10:00:00.000Z",
      relatedSkillIds: ["tolerate_hair_touch"],
      observationType: "strength",
      summary: "Tolerated brushing contact without distress.",
      confidence: 0.9,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "teacher",
      observedAt: "2026-06-23T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Started brushing sequence with visual modeling.",
      confidence: 0.75,
      evidenceType: "teacher_observation",
      independenceLevel: "gestural_prompt",
      completionQuality: "partial",
      contextTags: ["bathroom_mirror_counter", "school"],
    },
  ];

  for (const record of records) {
    developmentBrainService.recordObservation("mia_child", record);
  }
}

function seedRegression(developmentBrainService) {
  developmentBrainService.recordObservation("mia_child", {
    observerType: "caregiver",
    observedAt: "2026-06-24T10:00:00.000Z",
    relatedSkillIds: ["brush_hair"],
    observationType: "regression",
    summary: "Refused brush routine after previous success.",
    confidence: 0.95,
    evidenceType: "regression_signal",
    contextTags: ["bathroom_mirror_counter", "home"],
  });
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
  const root = path.resolve(__dirname, "..", "..", "lib", "growth-brain");
  const files = coverageResult
    .filter((entry) => entry.url && entry.url.startsWith("file://"))
    .map((entry) => ({
      path: path.resolve(decodeURIComponent(new URL(entry.url).pathname.replace(/^\//, process.platform === "win32" ? "" : "/"))),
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

function runGrowthBrainTests() {
  {
    const { developmentBrainService, growthBrainService, knowledgeGraphService } = createServices();
    const { validateGrowthPlan } = requireGrowthValidation();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);

    const snapshot = developmentBrainService.generateDevelopmentSnapshot("mia_child");
    const plan = growthBrainService.generateGrowthPlan("mia_child", {
      developmentSnapshot: snapshot,
      requestedSkill: "brush_hair",
      includeReviewSchedule: true,
      includeRegressionRisks: true,
      includeAdaptiveDifficulty: true,
    });

    validateGrowthPlan(plan, knowledgeGraphService);
    assert.strictEqual(plan.contractName, "GrowthPlan");
    assert.strictEqual(plan.contractVersion, "1.0.0");
    assert.strictEqual(plan.producer, "growth_brain");
    assert.strictEqual(plan.childId, "mia_child");
    assert.strictEqual(plan.graphVersion, "1.0.0");
    assert(Array.isArray(plan.currentFocus));
    assert(Array.isArray(plan.nextRecommendedSkills));
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    const readiness = growthBrainService.estimateReadiness("mia_child", "brush_hair");
    assert(["ready", "review_first", "needs_support"].includes(readiness.status));
    assert(readiness.score >= 0);
    assert(Array.isArray(readiness.rationale));
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    const recommendations = growthBrainService.recommendNextSkills("mia_child", {
      targetDomain: "personal_care",
      maxResults: 5,
    });
    assert(recommendations.length >= 1);
    assert(recommendations.some((entry) => entry.skillId === "brush_hair"));
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    seedRegression(developmentBrainService);
    const risk = growthBrainService.calculateRegressionRisk("mia_child", "brush_hair");
    assert(["moderate", "high", "critical", "unknown", "low", "none"].includes(risk.riskLevel));
    assert(risk.riskScore >= 0);
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    const schedule = growthBrainService.generateReviewSchedule("mia_child");
    assert(Array.isArray(schedule.items));
    assert(schedule.items.length >= 1);
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    const plan = growthBrainService.generateGrowthPlan("mia_child", {});
    const explanation = growthBrainService.explainGrowthDecision(plan.growthPlanId);
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.recommendationReasons));
  }

  {
    const { developmentBrainService, growthBrainService } = createServices();
    seedChild(developmentBrainService);
    assert.throws(
      () => growthBrainService.estimateReadiness("mia_child", "missing_skill"),
      /Unknown canonical skill ID/
    );
  }

  {
    const { developmentBrainService, growthBrainService, knowledgeGraphService } = createServices();
    const { validateGrowthPlan } = requireGrowthValidation();
    seedChild(developmentBrainService);
    seedProgressingBrushHair(developmentBrainService);
    const plan = growthBrainService.generateGrowthPlan("mia_child", {});
    plan.explanation.summary = "This mentions openai and should fail";
    assert.throws(() => validateGrowthPlan(plan, knowledgeGraphService), /provider-specific contamination/);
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
    runGrowthBrainTests();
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
  runGrowthBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Growth Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Growth Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Growth Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
