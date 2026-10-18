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
const { validateProviderExecutionPlan } = require("../../lib/provider-manager/providerValidation");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-provider-manager-"));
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

function createRenderContext() {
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
  return {
    ...services,
    renderPlan,
    renderRequest,
  };
}

function runProviderManagerTests() {
  {
    const { providerManagerService } = createRenderContext();
    const profiles = providerManagerService.listProviderProfiles();
    assert.strictEqual(profiles.length >= 4, true);
    assert.strictEqual(profiles[0].profileId.startsWith("provider_profile_"), true);
  }

  {
    const { providerManagerService } = createRenderContext();
    const profile = providerManagerService.registerProviderProfile({
      profileId: "provider_profile_test_reference_v1",
      profileVersion: "1.0.0",
      createdAt: "2026-06-28T00:00:00.000Z",
      supportedMediaTypes: ["STATIC_IMAGE"],
      capabilities: [
        "image_generation",
        "reference_character",
        "consistent_character",
        "sensory_safe_output",
        "provenance_tracking",
      ],
      qualityReviewSupport: "manual_only",
      fallbackComplexity: 3,
      metadata: {
        profileRole: "test_profile",
      },
    });
    assert.strictEqual(profile.profileId, "provider_profile_test_reference_v1");
    assert.throws(() => providerManagerService.registerProviderProfile(profile), /already exists/);
  }

  {
    const { providerManagerService } = createRenderContext();
    assert.throws(
      () =>
        providerManagerService.registerProviderProfile({
          profileId: "provider_profile_bad_gpt_v1",
          profileVersion: "1.0.0",
          createdAt: "2026-06-28T00:00:00.000Z",
          supportedMediaTypes: ["STATIC_IMAGE"],
          capabilities: ["image_generation"],
          qualityReviewSupport: "none",
          fallbackComplexity: 1,
          metadata: {
            note: "gpt",
          },
        }),
      /forbidden contamination/
    );
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const resolution = providerManagerService.resolveRequiredCapabilities(renderPlan, renderRequest);
    assert.strictEqual(resolution.renderPlanId, renderPlan.renderPlanId);
    assert.strictEqual(resolution.requiredCapabilities.includes("animation"), true);
    assert.strictEqual(resolution.characterConsistencyRequired, true);
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "openai_image";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      const resolution = providerManagerService.resolveRequiredCapabilities(renderPlan, renderRequest);
      assert.strictEqual(resolution.selectedMediaType, "STATIC_IMAGE");
      assert.strictEqual(resolution.requiredCapabilities.includes("image_generation"), true);
      assert.strictEqual(resolution.requiredCapabilities.includes("camera_motion"), false);
      assert.strictEqual(resolution.requiredCapabilities.includes("scene_continuity"), false);
      assert.strictEqual(resolution.requiredCapabilities.includes("animation"), false);
      assert.strictEqual(resolution.requiredCapabilities.includes("video"), false);
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "openai_scene_image";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      const resolution = providerManagerService.resolveRequiredCapabilities(renderPlan, renderRequest);
      assert.strictEqual(resolution.selectedMediaType, "STATIC_IMAGE");
      assert.strictEqual(resolution.requiredCapabilities.includes("scene_generation"), true);
      assert.strictEqual(resolution.requiredCapabilities.includes("image_generation"), true);
      assert.strictEqual(resolution.requiredCapabilities.includes("camera_motion"), false);
      assert.strictEqual(resolution.requiredCapabilities.includes("scene_continuity"), false);
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const eligible = providerManagerService.findEligibleProviders(renderPlan, renderRequest);
    assert.strictEqual(eligible.length >= 4, true);
    const animationCandidate = eligible.find((entry) => entry.profile.profileId === "provider_profile_animation_v1");
    assert(animationCandidate);
    assert.strictEqual(animationCandidate.characterContext.validationReport.valid, true);
    assert.strictEqual(animationCandidate.characterContext.renderProfile.characterId, "yimma");
    assert.strictEqual(
      eligible.some(
        (entry) =>
          entry.profile.profileId === "provider_profile_animation_v1" &&
          entry.eligibilityResult.eligible === true
      ),
      true
    );
    assert.strictEqual(
      eligible.some(
        (entry) =>
          entry.profile.profileId === "provider_profile_local_mock_v1" &&
          entry.eligibilityResult.eligibilityStatus === "INELIGIBLE"
      ),
      true
    );
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const ranked = providerManagerService.rankEligibleProviders(renderPlan, renderRequest);
    assert.strictEqual(ranked[0].profile.profileId, "provider_profile_animation_v1");
    assert.strictEqual(typeof ranked[0].rankingReason, "string");
  }

  {
    const { providerManagerService, renderPlan, renderRequest, tempRoot } = createRenderContext();
    const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
    validateProviderExecutionPlan(executionPlan);
    assert.strictEqual(executionPlan.selectedProviderProfileId, "provider_profile_animation_v1");
    assert.strictEqual(executionPlan.executionStatus, "PLANNED");
    assert.strictEqual(
      fs.existsSync(
        path.join(tempRoot, "provider-manager", "execution-plans", `${executionPlan.providerExecutionPlanId}.json`)
      ),
      true
    );
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "openai_scene_image";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
      validateProviderExecutionPlan(executionPlan);
      assert.strictEqual(executionPlan.selectedProviderProfileId, "provider_profile_openai_scene_image_v1");
      assert.strictEqual(executionPlan.selectedAdapterId, "openai_provider_adapter_v1");
      assert.strictEqual(executionPlan.executionMode, "openai_scene_image_v1");
      assert.strictEqual(executionPlan.characterAssetDiagnostics.characterId, "yimma");
      assert.strictEqual(executionPlan.characterAssetDiagnostics.qualityTier, "production");
      assert.strictEqual(executionPlan.characterAssetDiagnostics.identityValidation, "passed");
      assert.strictEqual(executionPlan.characterRenderProfile.characterId, "yimma");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "openai_image";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
      validateProviderExecutionPlan(executionPlan);
      assert.strictEqual(executionPlan.selectedProviderProfileId, "provider_profile_openai_image_v1");
      assert.strictEqual(executionPlan.selectedAdapterId, "openai_provider_adapter_v1");
      assert.strictEqual(executionPlan.executionMode, "openai_image_v1");
      assert.strictEqual(executionPlan.characterAssetDiagnostics.characterId, "yimma");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
    const fallbackPlan = providerManagerService.generateProviderFallbackPlan(
      executionPlan,
      "quality_review_unavailable"
    );
    assert.strictEqual(fallbackPlan.primaryAction, "manual_review_required");
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
    executionPlan.explanation.summary = "raw_prompt leakage";
    assert.throws(
      () => providerManagerService.validateProviderExecutionPlan(executionPlan),
      /forbidden contamination/
    );
  }

  {
    const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
    const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest);
    const explanation = providerManagerService.explainProviderDecision(executionPlan.providerExecutionPlanId);
    assert.strictEqual(explanation.executionPlanId, executionPlan.providerExecutionPlanId);
    assert.strictEqual(typeof explanation.rankingReason, "string");
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      const executionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
        requestedProviderProfileId: "provider_profile_local_mock_v1",
      });
      assert.strictEqual(executionPlan.selectedProviderProfileId, "provider_profile_local_mock_v1");
      assert.strictEqual(executionPlan.selectedAdapterId, "local_mock_provider_adapter_v1");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      assert.throws(
        () =>
          providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
            requestedProviderProfileId: "provider_profile_missing_v1",
          }),
        /Requested provider profile was not found/
      );
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      providerManagerService.registerProviderProfile({
        profileId: "provider_profile_disabled_regen_v1",
        profileVersion: "1.0.0",
        createdAt: "2026-07-11T00:00:00.000Z",
        supportedMediaTypes: ["STATIC_IMAGE"],
        capabilities: ["image_generation", "sensory_safe_output", "provenance_tracking"],
        qualityReviewSupport: "manual_only",
        fallbackComplexity: 1,
        metadata: {
          adapterId: "local_mock_provider_adapter_v1",
          enabled: false,
        },
      });
      assert.throws(
        () =>
          providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
            requestedProviderProfileId: "provider_profile_disabled_regen_v1",
          }),
        /Requested provider profile is disabled/
      );
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      providerManagerService.registerProviderProfile({
        profileId: "provider_profile_incompatible_regen_v1",
        profileVersion: "1.0.0",
        createdAt: "2026-07-11T00:00:00.000Z",
        supportedMediaTypes: ["STATIC_IMAGE"],
        capabilities: [
          "image_generation",
          "reference_character",
          "consistent_character",
          "sensory_safe_output",
          "provenance_tracking",
        ],
        qualityReviewSupport: "manual_only",
        fallbackComplexity: 1,
        metadata: {
          adapterId: "local_mock_provider_adapter_v1",
          enabled: true,
        },
      });
      assert.throws(
        () =>
          providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
            requestedProviderProfileId: "provider_profile_incompatible_regen_v1",
          }),
        /character identity requirements/
      );
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const { providerManagerService, renderPlan, renderRequest } = createRenderContext();
      assert.deepStrictEqual(
        providerManagerService.listRegenerationProviderProfiles(renderPlan, renderRequest, {
          originalProviderProfileId: "provider_profile_local_mock_v1",
          requireHigherQualityThanProfileId: "provider_profile_local_mock_v1",
        }),
        []
      );
      assert.throws(
        () =>
          providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
            requestedProviderProfileId: "provider_profile_local_mock_v1",
            requireHigherQualityThanProfileId: "provider_profile_local_mock_v1",
          }),
        /does not exceed the rejected provider quality tier/
      );
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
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
  const root = path.resolve(__dirname, "..", "..", "lib", "provider-manager");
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
    runProviderManagerTests();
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
  runProviderManagerTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Provider Manager tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Provider Manager overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Provider Manager tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
