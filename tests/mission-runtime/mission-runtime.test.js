"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");
const { createHumanReviewService } = require("../../lib/human-review/humanReviewService");
const { MISSION_STATES, APPROVAL_STATUS } = require("../../lib/mission-runtime/types");
const {
  buildDefaultLearnerVisualIdentityContract,
} = require("../../lib/learner-identity/learnerVisualIdentityContract");

function createTempRuntime() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-mission-runtime-"));
  return {
    tempRoot,
    runtime: createMissionRuntimeService({
      dataRoot: path.join(tempRoot, "mission-runtime"),
      providerManagerService: createProviderManagerService({
        dataRoot: path.join(tempRoot, "provider-manager"),
      }),
      providerAdapterInterface: createProviderAdapterInterface({
        dataRoot: path.join(tempRoot, "provider-adapters"),
      }),
    }),
  };
}

function createMission(runtime, overrides = {}) {
  return runtime.createMission({
    childId: "marcus_child",
    requestedSkill: "brush_hair",
    requestedBy: "caregiver_1",
    metadata: {
      source: "test",
    },
    ...overrides,
  });
}

async function runMissionRuntimeTests() {
  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    assert.strictEqual(mission.status, MISSION_STATES.CREATED);
    assert.strictEqual(mission.learnerVisualIdentity.childId, mission.childId);
    assert.strictEqual(
      mission.learnerVisualIdentity.canonicalLearnerAssetId,
      "learner_generic_stylized_child_v1"
    );
    assert.deepStrictEqual(runtime.getMission(mission.missionId).learnerVisualIdentity, mission.learnerVisualIdentity);
    const timeline = runtime.getMissionTimeline(mission.missionId);
    assert.strictEqual(timeline.length, 1);
    assert.strictEqual(timeline[0].eventType, "MissionCreated");
  }

  {
    const { runtime } = createTempRuntime();
    const missionsRoot = runtime._internal.missionRepository._internal.missionsRoot;
    const legacyMission = {
      missionId: "legacy_pre_phase_2_10",
      childId: "legacy_child",
      requestedSkill: "brush_hair",
      requestedBy: "caregiver",
      status: MISSION_STATES.COMPLETED,
      createdAt: "2026-08-29T00:00:00.000Z",
      updatedAt: "2026-08-29T00:01:00.000Z",
      pipelineRunId: null,
      artifacts: [],
      timeline: [],
      qualityStatus: APPROVAL_STATUS.PENDING,
      retryCount: 0,
      metadata: {},
    };
    fs.writeFileSync(
      path.join(missionsRoot, `${legacyMission.missionId}.json`),
      `${JSON.stringify(legacyMission, null, 2)}\n`
    );

    const mission = createMission(runtime, { childId: "selected_child_live" });
    assert.strictEqual(mission.learnerVisualIdentity.childId, "selected_child_live");
    const legacyRead = runtime.getMission(legacyMission.missionId);
    assert.strictEqual(legacyRead.learnerVisualIdentity.childId, "legacy_child");
    assert.strictEqual(
      legacyRead.learnerVisualIdentity.canonicalLearnerAssetId,
      "learner_generic_stylized_child_v1"
    );
    const legacyOnDisk = JSON.parse(
      fs.readFileSync(path.join(missionsRoot, `${legacyMission.missionId}.json`), "utf8")
    );
    assert.strictEqual(
      Object.prototype.hasOwnProperty.call(legacyOnDisk, "learnerVisualIdentity"),
      false,
      "read compatibility must not rewrite historical mission files"
    );
  }

  {
    const { runtime } = createTempRuntime();
    assert.throws(
      () => createMission(runtime, {
        learnerVisualIdentity: buildDefaultLearnerVisualIdentityContract("different_child"),
      }),
      /learnerVisualIdentity\.childId must match mission\.childId/
    );
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    const queued = runtime.queueMission(mission.missionId, { priority: 2 });
    assert.strictEqual(queued.status, MISSION_STATES.QUEUED);
    assert.strictEqual(runtime._internal.missionQueue.listQueueItems().length, 1);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const started = runtime.startMission(mission.missionId);
    assert.strictEqual(started.status, MISSION_STATES.APPROVED);
    assert.strictEqual(started.qualityStatus, APPROVAL_STATUS.AUTO_APPROVED);
    const missionArtifacts = runtime.getMission(started.missionId).artifacts;
    assert.strictEqual(missionArtifacts.length, 11);
    const explained = runtime.explainMission(started.missionId);
    assert(explained.explainability.pipeline.development);
    assert(explained.explainability.pipeline.render);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const started = runtime.startMission(mission.missionId);
    const completed = runtime.completeMission(started.missionId);
    assert.strictEqual(completed.status, MISSION_STATES.COMPLETED);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    assert.throws(() => runtime.queueMission(mission.missionId), /cannot be queued from state QUEUED/);
  }

  {
    const { runtime } = createTempRuntime();
    const first = createMission(runtime);
    assert.throws(
      () =>
        createMission(runtime, {
          childId: first.childId,
          requestedSkill: first.requestedSkill,
        }),
      /Active mission already exists/
    );
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const result = runtime.runPipeline(mission.missionId, { runId: "explicit_pipeline_run" });
    assert.strictEqual(result.mission.status, MISSION_STATES.PIPELINE_COMPLETE);
    assert.strictEqual(result.pipelineResult.runId, "explicit_pipeline_run");
    assert.strictEqual(result.pipelineResult.summary.missionId, mission.missionId);
    assert.strictEqual(result.pipelineResult.summary.childId, mission.childId);
    assert.strictEqual(result.pipelineResult.summary.requestedSkill, mission.requestedSkill);
    assert.strictEqual(result.pipelineResult.summary.requestedBy, mission.requestedBy);
    assert.deepStrictEqual(
      result.pipelineResult.summary.learnerVisualIdentity,
      mission.learnerVisualIdentity
    );
    assert.deepStrictEqual(
      result.pipelineResult.artifacts.renderRequest.learnerVisualIdentity,
      mission.learnerVisualIdentity
    );
    assert.strictEqual(result.pipelineResult.artifacts.developmentSnapshot.childId, mission.childId);
    assert.strictEqual(result.pipelineResult.artifacts.lessonBlueprint.targetSkillId, mission.requestedSkill);
    assert.deepStrictEqual(result.pipelineResult.artifacts.developmentSnapshot.observationHighlights, []);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const result = runtime.runPipeline(mission.missionId, { runId: "manual_approve_run" });
    const reviewMission = runtime._internal.missionRepository.updateMission(mission.missionId, (current) => {
      current.status = MISSION_STATES.QUALITY_REVIEW;
      current.qualityStatus = APPROVAL_STATUS.REQUIRES_REVIEW;
      return current;
    });
    const approved = runtime.approveMission(reviewMission.missionId, { reason: "manual reviewer approved" });
    assert.strictEqual(approved.status, MISSION_STATES.APPROVED);
    assert.strictEqual(result.artifacts.length, 11);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    runtime.runPipeline(mission.missionId, { runId: "reject_run" });
    const rejected = runtime.rejectMission(mission.missionId, { reason: "quality issue" });
    assert.strictEqual(rejected.status, MISSION_STATES.REJECTED);
    const retried = runtime.retryMission(mission.missionId, { reason: "quality_rejection" });
    assert.strictEqual(retried.status, MISSION_STATES.RETRY_PENDING);
    assert.strictEqual(retried.retryCount, 1);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const cancelled = runtime.cancelMission(mission.missionId, { reason: "caregiver cancelled" });
    assert.strictEqual(cancelled.status, MISSION_STATES.CANCELLED);
    assert.strictEqual(runtime._internal.missionQueue.listQueueItems().length, 0);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime, { metadata: { priority: 1 } });
    runtime.queueMission(mission.missionId, { priority: 1 });
    const polled = runtime._internal.missionScheduler.pollQueue();
    assert.strictEqual(polled.missionId, mission.missionId);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    const started = runtime.startMission(mission.missionId);
    const telemetry = runtime._internal.telemetryEngine.getTelemetry(started.missionId);
    assert(telemetry.current.pipelineDurationMs >= 0);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    runtime.startMission(mission.missionId);
    const timeline = runtime.getMissionTimeline(mission.missionId);
    assert(timeline.some((entry) => entry.eventType === "PipelineStarted"));
    assert(timeline.some((entry) => entry.eventType === "ArtifactsRegistered"));
    assert(timeline.some((entry) => entry.eventType === "Approved"));
  }

  {
    const { runtime } = createTempRuntime();
    const result = await runtime.runMissionToCompletion({
      childId: "marcus_child",
      requestedSkill: "brush_hair",
      requestedBy: "caregiver_1",
      metadata: {
        source: "integration_test",
      },
    });
    assert.strictEqual(result.mission.status, MISSION_STATES.COMPLETED);
    assert.strictEqual(result.mission.telemetry.executionMode, "local_mock");
    assert(result.providerExecutionPlan.providerExecutionPlanId);
    assert(result.providerExecutionResult.providerExecutionResultId);
    const artifacts = runtime.getMission(result.mission.missionId).artifacts;
    assert(artifacts.some((entry) => entry.contractType === "ProviderExecutionPlan"));
    assert(artifacts.some((entry) => entry.contractType === "ProviderExecutionResult"));
    const timeline = runtime.getMissionTimeline(result.mission.missionId);
    assert(timeline.some((entry) => entry.eventType === "ProviderPlanningStarted"));
    assert(timeline.some((entry) => entry.eventType === "ProviderPlanningCompleted"));
    assert(timeline.some((entry) => entry.eventType === "ProviderExecutionStarted"));
    assert(timeline.some((entry) => entry.eventType === "ProviderExecutionCompleted"));
    assert(timeline.some((entry) => entry.eventType === "ProviderResultRegistered"));
    const telemetry = runtime._internal.telemetryEngine.getTelemetry(result.mission.missionId).current;
    assert(telemetry.providerPlanningDuration >= 0);
    assert(telemetry.providerExecutionDuration >= 0);
    assert(telemetry.totalMissionDuration >= 0);
    assert.strictEqual(telemetry.approvalStatus, APPROVAL_STATUS.AUTO_APPROVED);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    runtime.startMission(mission.missionId, { deferApprovalUntilProvider: true });
    const afterPipeline = runtime.getMission(mission.missionId);
    assert.strictEqual(afterPipeline.status, MISSION_STATES.PIPELINE_COMPLETE);
    const pipelineResult = runtime._internal.pipelineOrchestrator.getPipelineRun(afterPipeline.pipelineRunId);
    const planningResult = runtime.runProviderPlanning(
      mission.missionId,
      pipelineResult.artifacts.renderPlan,
      pipelineResult.artifacts.renderRequest
    );
    assert.strictEqual(planningResult.mission.status, MISSION_STATES.WAITING_FOR_PROVIDER);
    const executionResult = await runtime.executeProviderPlan(
      mission.missionId,
      planningResult.providerExecutionPlan,
      pipelineResult.artifacts.renderRequest
    );
    assert.strictEqual(executionResult.mission.status, MISSION_STATES.QUALITY_REVIEW);
  }

  {
    const { runtime } = createTempRuntime();
    const mission = createMission(runtime);
    runtime.queueMission(mission.missionId);
    runtime.startMission(mission.missionId, { deferApprovalUntilProvider: true });
    const cancelled = runtime.cancelMission(mission.missionId, { reason: "cancel before provider execution" });
    assert.strictEqual(cancelled.status, MISSION_STATES.CANCELLED);
  }

  {
    const { tempRoot, runtime } = createTempRuntime();
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const completed = await runtime.runMissionToCompletion({
        childId: "marcus_child",
        requestedSkill: "brush_hair",
        requestedBy: "caregiver_1",
        metadata: { source: "regen_test" },
      });
      const originalMission = runtime.getMission(completed.mission.missionId);
      const originalProviderExecutionResultId = originalMission.metadata.providerExecutionResultId;
      const humanReviewService = createHumanReviewService({
        missionRuntimeService: runtime,
        dataRoot: path.join(tempRoot, "human-review", "reviews"),
      });
      const review = humanReviewService.requestRegeneration({
        missionId: originalMission.missionId,
        providerExecutionResultId: originalProviderExecutionResultId,
        reviewerId: "michel_local",
        reviewerRole: "developer",
        reasons: ["quality_below_target"],
      });
      const regenerated = await runtime.regenerateMission(originalMission.missionId, {
        actionableReview: humanReviewService.getActionableReviewForMission(originalMission.missionId),
        reviewId: review.reviewId,
        requestedBy: "michel_local",
      });
      assert.notStrictEqual(regenerated.newMissionId, originalMission.missionId);
      assert.strictEqual(regenerated.originalMissionId, originalMission.missionId);
      assert.strictEqual(regenerated.rootMissionId, originalMission.missionId);
      assert.strictEqual(regenerated.regenerationAttempt, 1);
      const originalAfter = runtime.getMission(originalMission.missionId);
      const regeneratedMission = runtime.getMission(regenerated.newMissionId);
      assert.strictEqual(originalAfter.metadata.providerExecutionResultId, originalProviderExecutionResultId);
      assert.strictEqual(regeneratedMission.metadata.parentMissionId, originalMission.missionId);
      assert.strictEqual(regeneratedMission.metadata.rootMissionId, originalMission.missionId);
      assert.strictEqual(regeneratedMission.metadata.parentReviewId, review.reviewId);
      assert.strictEqual(regeneratedMission.metadata.parentReviewDecision, "REGENERATE");
      assert.deepStrictEqual(regeneratedMission.metadata.parentReviewReasons, ["quality_below_target"]);
      assert.strictEqual(regeneratedMission.metadata.regeneration, true);
      assert.strictEqual(regeneratedMission.metadata.regenerationAttempt, 1);
      assert.notStrictEqual(
        regeneratedMission.metadata.providerExecutionResultId,
        originalProviderExecutionResultId
      );
      assert.strictEqual(
        humanReviewService.getLatestReviewForMission(regenerated.newMissionId),
        null
      );
      const lineage = runtime.getMissionLineage(regenerated.newMissionId);
      assert.strictEqual(lineage.parentMissionId, originalMission.missionId);
      assert.strictEqual(lineage.rootMissionId, originalMission.missionId);
      assert.strictEqual(lineage.regenerationAttempt, 1);
      const originalLineage = runtime.getMissionLineage(originalMission.missionId);
      assert.strictEqual(originalLineage.children.length, 1);
      assert.strictEqual(originalLineage.children[0].missionId, regenerated.newMissionId);
      assert(
        runtime.getMissionTimeline(originalMission.missionId).some((entry) => entry.eventType === "RegenerationRequested")
      );
      assert(
        runtime.getMissionTimeline(regenerated.newMissionId).some((entry) => entry.eventType === "RegenerationCompleted")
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
    const { tempRoot, runtime } = createTempRuntime();
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    process.env.ADAPTER_OVERRIDE = "local_mock";
    try {
      const completed = await runtime.runMissionToCompletion({
        childId: "marcus_child",
        requestedSkill: "brush_hair",
        requestedBy: "caregiver_1",
        metadata: { source: "regen_upgrade_test" },
      });
      const originalMission = runtime.getMission(completed.mission.missionId);
      const humanReviewService = createHumanReviewService({
        missionRuntimeService: runtime,
        dataRoot: path.join(tempRoot, "human-review", "reviews"),
      });
      const review = humanReviewService.requireProviderUpgrade({
        missionId: originalMission.missionId,
        providerExecutionResultId: originalMission.metadata.providerExecutionResultId,
        reviewerId: "michel_local",
        reviewerRole: "developer",
        reasons: ["provider_quality_insufficient"],
      });
      await assert.rejects(
        () =>
          runtime.regenerateMission(originalMission.missionId, {
            actionableReview: humanReviewService.getActionableReviewForMission(originalMission.missionId),
            reviewId: review.reviewId,
            requestedBy: "michel_local",
          }),
        (error) => error && error.code === "UPGRADED_PROVIDER_NOT_AVAILABLE"
      );
      await assert.rejects(
        () =>
          runtime.regenerateMission(originalMission.missionId, {
            actionableReview: humanReviewService.getActionableReviewForMission(originalMission.missionId),
            reviewId: review.reviewId,
            requestedBy: "michel_local",
            providerProfileId: "provider_profile_local_mock_v1",
          }),
        (error) => error && error.code === "UPGRADED_PROVIDER_NOT_AVAILABLE"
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
  const root = path.resolve(__dirname, "..", "..", "lib", "mission-runtime");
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
    await runMissionRuntimeTests();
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
  runMissionRuntimeTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Mission Runtime tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Mission Runtime overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Mission Runtime tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
