"use strict";

/* global __dirname */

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
const {
  resolvePoseSemantic,
  resolveExpressionSemantic,
  translateCharacterStudioSemantics,
} = require("../../lib/render-brain/characterStudioSemanticTranslator");
const { createOpenAiProviderAdapter } = require("../../lib/provider-adapters/openai/openaiProviderAdapter");
const {
  validateRenderPlan,
  validateRenderRequest,
  validateQualityReport,
  validateMediaAssetRecord,
} = require("../../lib/render-brain/validation");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-render-brain-"));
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
  return {
    ...services,
    developmentSnapshot,
    growthPlan,
    lessonBlueprint,
    performanceBlueprint,
    directionBlueprint,
    characterPerformance,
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
  const root = path.resolve(__dirname, "..", "..", "lib", "render-brain");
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

function runRenderBrainTests() {
  {
    assert.strictEqual(
      resolvePoseSemantic({ targetSkillId: "brush_hair", poseId: "demonstration_focus" }),
      "brush_hair"
    );
    assert.strictEqual(
      resolvePoseSemantic({ targetSkillId: "recognize_hairbrush", poseId: "demonstration_focus" }),
      null
    );
    assert.strictEqual(resolvePoseSemantic({ poseId: "pointing_support", gestureIds: [] }), null);
    assert.strictEqual(
      resolvePoseSemantic({ poseId: "pointing_support", gestureIds: ["point_right"] }),
      "point_right"
    );
    assert.strictEqual(resolvePoseSemantic({ poseId: "unknown_pose", gestureIds: ["point_right"] }), null);
    assert.strictEqual(resolveExpressionSemantic({ expressionId: "encouraging_smile" }), "encouraging");
    assert.strictEqual(resolveExpressionSemantic({ expressionId: "unknown_expression" }), null);
    assert.deepStrictEqual(
      translateCharacterStudioSemantics({
        targetSkillId: "brush_hair",
        scenePerformance: {
          poseId: "unknown_pose",
          expressionId: "encouraging_smile",
          gestureIds: [],
          renderGoal: "brush_hair demonstration_focus point_right encouraging_smile",
        },
      }),
      {
        translationVersion: "character_studio_semantics_v1",
        sourcePoseId: "unknown_pose",
        sourceExpressionId: "encouraging_smile",
        poseSemantic: null,
        actionSemantic: null,
        expressionSemantic: "encouraging",
      }
    );
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const decision = renderBrainService.selectMediaType(directionBlueprint, characterPerformance, {
      runtimeConstraints: { requireNarration: false, requireCaptions: false },
    });
    assert.strictEqual(decision.mediaType, "SHORT_ANIMATION");
    assert(Array.isArray(decision.reason));
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const match = renderBrainService.matchCapabilities(directionBlueprint, characterPerformance);
    assert(match.requiredCapabilities.includes("consistent_character"));
    assert(match.requiredCapabilities.includes("animation"));
    assert(match.requiredCapabilities.includes("scene_continuity"));
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance, tempRoot } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    validateRenderPlan(renderPlan);
    assert.strictEqual(renderPlan.contractName, "RenderPlan");
    assert.strictEqual(renderPlan.producer, "render_brain");
    assert.strictEqual(renderPlan.selectedMediaType, "SHORT_ANIMATION");
    const stored = JSON.parse(
      fs.readFileSync(path.join(tempRoot, "render-brain", "render-plans", "maya_child.json"), "utf8")
    );
    assert.strictEqual(stored.renderPlans.length, 1);
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    const renderRequest = renderBrainService.generateRenderRequest(directionBlueprint, characterPerformance, {
      renderPlan,
    });
    validateRenderRequest(renderRequest);
    assert.strictEqual(renderRequest.contractName, "RenderRequest");
    assert.strictEqual(renderRequest.mediaType, "animation");
    assert.strictEqual(renderRequest.sceneRequests.length, characterPerformance.scenePerformances.length);
    assert.strictEqual(renderRequest.targetSkillId, "brush_hair");
    assert.strictEqual(
      renderRequest.learnerVisualIdentity.learnerContinuityId,
      "learner_continuity_generic_stylized_child_v1"
    );
    assert(renderRequest.sceneRequests.every(
      (scene) => scene.learnerVisualIdentity.learnerContinuityId ===
        renderRequest.learnerVisualIdentity.learnerContinuityId
    ));
    assert(renderRequest.sceneRequests.every(
      (scene) => scene.learnerVisualIdentity.canonicalLearnerAssetId ===
        renderRequest.learnerVisualIdentity.canonicalLearnerAssetId
    ));
    assert.strictEqual(renderRequest.sceneRequests[0].sourcePoseId, "pointing_support");
    assert.strictEqual(renderRequest.sceneRequests[0].sourceExpressionId, "encouraging_smile");
    assert.strictEqual(renderRequest.sceneRequests[0].poseSemantic, "point_right");
    assert.strictEqual(renderRequest.sceneRequests[0].expressionSemantic, "encouraging");
    assert.strictEqual(renderRequest.sceneRequests[1].sourcePoseId, "demonstration_focus");
    assert.strictEqual(renderRequest.sceneRequests[1].poseSemantic, "brush_hair");
    const demonstrationRequests = renderRequest.sceneRequests.slice(1, 4);
    assert.deepStrictEqual(
      demonstrationRequests.map((entry) => entry.instructionalDemonstration.demonstrationRegion),
      ["front", "left_side", "right_side"]
    );
    assert(demonstrationRequests.every(
      (entry) => entry.instructionalDemonstration.implementationVersion ===
        "phase_2_15_yimma_instructor_helper_v1"
    ));
    assert(demonstrationRequests.every(
      (entry) => entry.instructionalDemonstration.demonstrationTarget === "helper_hair"
    ));
    assert(demonstrationRequests.every((entry) => entry.objectIds.includes("helper_hair")));
    assert.strictEqual(JSON.stringify(renderRequest).includes("hair_practice_model"), false);
    assert(demonstrationRequests.every(
      (entry) => entry.instructionalDemonstration.objectRelationships.hairbrush.owner === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.usedBy === "helper" &&
        entry.instructionalDemonstration.objectRelationships.hairbrush.target === "helper_hair"
    ));
    assert(demonstrationRequests.every(
      (entry) => entry.instructionalDemonstration.objectRelationships.helper.holdsHairbrush === true &&
        entry.instructionalDemonstration.objectRelationships.helper.usesHairbrush === true &&
        entry.instructionalDemonstration.objectRelationships.helper.brushesOwnHair === true
    ));
    assert(demonstrationRequests.every(
      (entry) => entry.instructionalDemonstration.objectRelationships.yimma.brushesSelf === false &&
        entry.instructionalDemonstration.objectRelationships.yimma.brushesHelper === false &&
        entry.instructionalDemonstration.objectRelationships.yimma.holdsHairbrush === false
    ));
    assert(renderRequest.sceneRequests.every(
      (entry) => entry.instructionalDemonstration.instructionalRoles.yimma === "instructor" &&
        entry.instructionalDemonstration.instructionalRoles.helper === "demonstrator" &&
        entry.teachingIntent.narrator === "yimma"
    ));
    const checkMirrorRequest = renderRequest.sceneRequests.find((entry) => entry.teachingIntent?.purpose === "Check Mirror");
    assert(checkMirrorRequest);
    assert.strictEqual(checkMirrorRequest.actionSemantic, "point_right");
    assert.strictEqual(checkMirrorRequest.teachingIntent.yimmaAction, "Direct Attention To Mirror");
    assert.deepStrictEqual(checkMirrorRequest.teachingIntent.learnerActions, [
      "Look toward the mirror and check the finished result without holding or using a hairbrush.",
    ]);
    assert.strictEqual(checkMirrorRequest.direction.camera.angle, "eye_level");
    assert.strictEqual(checkMirrorRequest.direction.composition.primaryFocus, "mirror");
    assert.strictEqual(checkMirrorRequest.direction.attention.target, "mirror");
    assert.strictEqual(checkMirrorRequest.instructionalDemonstration.demonstrationTarget, "mirror");
    assert.strictEqual(checkMirrorRequest.instructionalDemonstration.objectRelationships.hairbrush.active, false);
    assert.strictEqual(checkMirrorRequest.direction.pacing.motionIntensity.length > 0, true);
    assert.strictEqual(checkMirrorRequest.direction.sensorySafety.cameraMotionLimit.length > 0, true);
    const invalidDemonstration = JSON.parse(JSON.stringify(renderRequest));
    invalidDemonstration.sceneRequests[1].instructionalDemonstration.objectRelationships.hairbrush.owner = "yimma";
    assert.throws(
      () => validateRenderRequest(invalidDemonstration),
      /hairbrush owner must be helper/
    );
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    const renderRequest = renderBrainService.generateRenderRequest(directionBlueprint, characterPerformance, {
      renderPlan,
    });
    const demonstrationSceneRequest = {
      ...renderRequest,
      sceneRequests: [renderRequest.sceneRequests[1]],
    };
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    try {
      process.env.ADAPTER_OVERRIDE = "openai_scene_image";
      const adapter = createOpenAiProviderAdapter({
        projectRoot: path.resolve(__dirname, "../.."),
        maxReferenceImages: 4,
        apiKey: "not-used",
      });
      const prepared = adapter.prepareExecution(
        {
          renderRequestId: demonstrationSceneRequest.renderRequestId,
          selectedProviderProfileId: "provider_profile_openai_lesson_integrated_scene_v1",
          referencePolicy: {
            maxReferenceImages: 16,
            multipleReferenceImages: true,
            referencePackageVersion: "yimma_learner_integrated_reference_package_v1",
            implementationVersion: "phase_2_10_learner_continuity_v1",
          },
        },
        demonstrationSceneRequest
      );
      assert.deepStrictEqual(prepared.reference.requestedSemantics, {
        action: "brush_hair",
        expression: "encouraging",
      });
      assert.deepStrictEqual(
        prepared.reference.selectedReferences.map((entry) => entry.assetId),
        [
          "canonical_yimma_canonical_identity_sheet_v1",
          "learner_generic_stylized_child_v1",
        ]
      );
      assert.strictEqual(prepared.requestPayload.referenceImages.length, 2);
      assert.strictEqual(prepared.reference.selectedReferences[1].role, "LEARNER_CANONICAL_IDENTITY");
      assert.strictEqual(prepared.reference.actionCandidate.assetId, "pose_brush_hair_v1");
      assert.strictEqual(prepared.reference.actionGuideEligibility.status, "rejected");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    const renderRequest = renderBrainService.generateRenderRequest(directionBlueprint, characterPerformance, {
      renderPlan,
    });
    const qualityReport = renderBrainService.generateQualityChecks(renderPlan, renderRequest);
    validateQualityReport(qualityReport);
    assert.strictEqual(qualityReport.status, "passed");
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const fallbackPlan = renderBrainService.generateFallbackPlan({
      mediaType: "SHORT_ANIMATION",
      capabilityMatch: {
        missingRequiredCapabilities: ["animation"],
      },
    });
    assert.strictEqual(fallbackPlan.primaryAction, "downgrade_media_type");
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance, {
      availableCapabilityIds: ["consistent_character", "reference_character", "sensory_safe_output", "provenance_tracking"],
    });
    assert.strictEqual(renderPlan.fallbackPlan.manualReviewRequired, true);
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    const renderRequest = renderBrainService.generateRenderRequest(directionBlueprint, characterPerformance, {
      renderPlan,
    });
    const qualityReport = renderBrainService.generateQualityChecks(renderPlan, renderRequest);
    const assetRecord = renderBrainService.createMediaAssetRecord(renderPlan, renderRequest, qualityReport);
    validateMediaAssetRecord(assetRecord);
    assert.strictEqual(assetRecord.uri, null);
    assert.strictEqual(assetRecord.status, "pending");
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    renderPlan.explanation.summary = "Use openai prompt payload";
    assert.throws(() => renderBrainService.validateRenderPlan(renderPlan), /forbidden contamination/);
  }

  {
    const { renderBrainService, directionBlueprint, characterPerformance } = createRenderContext();
    const renderPlan = renderBrainService.generateRenderPlan(directionBlueprint, characterPerformance);
    const explanation = renderBrainService.explainRenderDecision(renderPlan.renderPlanId);
    assert(typeof explanation.summary === "string");
    assert(Array.isArray(explanation.mediaTypeReason));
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
    runRenderBrainTests();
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
  runRenderBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Render Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Render Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Render Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
