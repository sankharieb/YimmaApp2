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
const { createRenderBrainService } = require("../../lib/render-brain/renderBrainService");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");
const { createLocalMockProviderAdapter } = require("../../lib/provider-adapters/localMockProviderAdapter");
const { validateProviderExecutionResult } = require("../../lib/provider-adapters/providerExecutionValidator");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-provider-adapters-"));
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
  const renderBrainService = createRenderBrainService({
    dataRoot: path.join(tempRoot, "render-brain"),
    knowledgeGraphService,
  });
  const providerManagerService = createProviderManagerService({
    dataRoot: path.join(tempRoot, "provider-manager"),
  });
  const providerAdapterInterface = createProviderAdapterInterface({
    dataRoot: path.join(tempRoot, "provider-adapters"),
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
    renderBrainService,
    providerManagerService,
    providerAdapterInterface,
  };
}

function seedChild(developmentBrainService) {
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
      observerType: "teacher",
      observedAt: "2026-06-27T10:20:00.000Z",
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

function createExecutionContext() {
  const services = createServices();
  seedChild(services.developmentBrainService);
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
    developmentSnapshot
  );
  const characterPerformance = services.characterBrainService.generateCharacterPerformance(
    directionBlueprint,
    developmentSnapshot
  );
  const renderPlan = services.renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
  const renderRequest = services.renderBrainService.generateRenderRequest(directionBlueprint, characterPerformance, {
    renderPlan,
  });
  const providerExecutionPlan = services.providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
  return {
    ...services,
    renderPlan,
    renderRequest,
    providerExecutionPlan,
  };
}

async function runProviderAdapterTests() {
  {
    const { providerAdapterInterface } = createExecutionContext();
    const adapters = providerAdapterInterface.listProviderAdapters();
    assert.strictEqual(adapters.some((adapter) => adapter.adapterId === "local_mock_provider_adapter_v1"), true);
  }

  {
    const { providerAdapterInterface } = createExecutionContext();
    const adapter = createLocalMockProviderAdapter({
      mockResultsRoot: path.join(os.tmpdir(), "yimma-provider-adapters-manual"),
    });
    assert.throws(() => providerAdapterInterface.registerProviderAdapter(adapter), /already exists/);
  }

  {
    const { providerAdapterInterface } = createExecutionContext();
    assert.throws(
      () =>
        providerAdapterInterface.registerProviderAdapter({
          adapterId: "bad_adapter",
          adapterVersion: "1.0.0",
          supportedCapabilities: [],
          networkExecutionEnabled: true,
        }),
      /network execution/
    );
  }

  {
    const { providerAdapterInterface, providerExecutionPlan, renderRequest, tempRoot } = createExecutionContext();
    const result = await providerAdapterInterface.executeWithAdapter(providerExecutionPlan, renderRequest);
    validateProviderExecutionResult(result);
    assert.strictEqual(result.adapterId, "local_mock_provider_adapter_v1");
    assert.strictEqual(result.status, "MOCKED");
    assert.strictEqual(result.mediaOutputs[0].mock, true);
    assert.strictEqual(
      fs.existsSync(
        path.join(tempRoot, "provider-adapters", "executions", `${result.providerExecutionResultId}.json`)
      ),
      true
    );
    assert.strictEqual(
      fs.existsSync(
        path.join(tempRoot, "provider-adapters", "mock-results", `${providerExecutionPlan.providerExecutionPlanId}.json`)
      ),
      true
    );
  }

  {
    const { providerAdapterInterface, providerExecutionPlan, renderRequest } = createExecutionContext();
    providerExecutionPlan.requiredCapabilities.push("quality_review");
    const badAdapter = {
      adapterId: "local_mock_missing_capability_v1",
      adapterVersion: "1.0.0",
      supportedCapabilities: ["image_generation"],
      networkExecutionEnabled: false,
      validateExecutionPlan() {},
      prepareExecution() {},
      execute() {},
      normalizeResult() {},
      validateResult() {},
      explainExecution() {},
    };
    providerAdapterInterface.registerProviderAdapter(badAdapter);
    await assert.rejects(
      () =>
        providerAdapterInterface.executeWithAdapter(providerExecutionPlan, renderRequest, {
          adapterId: "local_mock_missing_capability_v1",
        }),
      /does not satisfy required capabilities/
    );
  }

  {
    const { providerAdapterInterface, providerExecutionPlan, renderRequest } = createExecutionContext();
    const result = await providerAdapterInterface.executeWithAdapter(providerExecutionPlan, renderRequest);
    result.providerMetadata.api_key = "secret";
    assert.throws(
      () => providerAdapterInterface.validateProviderExecutionResult(result),
      /secret-bearing fields|forbidden/
    );
  }

  {
    const { providerAdapterInterface, providerExecutionPlan, renderRequest } = createExecutionContext();
    const result = await providerAdapterInterface.executeWithAdapter(providerExecutionPlan, renderRequest);
    const explanation = providerAdapterInterface.explainProviderExecution(result.providerExecutionResultId);
    assert.strictEqual(explanation.providerExecutionResultId, result.providerExecutionResultId);
    assert.strictEqual(explanation.adapterId, result.adapterId);
  }

  {
    const { providerAdapterInterface, providerExecutionPlan, renderRequest } = createExecutionContext();
    const adapter = providerAdapterInterface.getProviderAdapter("local_mock_provider_adapter_v1");
    assert.strictEqual(adapter.networkExecutionEnabled, false);
    const result = await providerAdapterInterface.executeWithAdapter(providerExecutionPlan, renderRequest);
    assert.strictEqual(result.providerMetadata.mock, true);
    assert.strictEqual(result.errors.length, 0);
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
  const root = path.resolve(__dirname, "..", "..", "lib", "provider-adapters");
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
    await runProviderAdapterTests();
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
  runProviderAdapterTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Provider Adapter tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Provider Adapter overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Provider Adapter tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
