"use strict";

const fs = require("fs");
const path = require("path");
const { createPipelineOrchestrator } = require("../yimma-os/pipelineOrchestrator");
const { createProviderManagerService } = require("../provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../provider-adapters/providerAdapterInterface");
const { createMissionRepository } = require("./missionRepository");
const { createMissionQueue } = require("./missionQueue");
const { createMissionScheduler } = require("./missionScheduler");
const { createArtifactRegistry } = require("./artifactRegistry");
const { createApprovalEngine } = require("./approvalEngine");
const { createRetryEngine } = require("./retryEngine");
const { createTelemetryEngine } = require("./telemetryEngine");
const { createRuntimeEventsStore } = require("./runtimeEvents");
const { createQualityGateService } = require("../quality-gate/qualityGateService");
const { transitionMissionState } = require("./missionStateMachine");
const {
  validateMissionInput,
  clone,
  assertMissionCanMutate,
  validatePipelineArtifacts,
} = require("./validation");
const {
  MISSION_STATES,
  APPROVAL_STATUS,
  RETRY_REASONS,
} = require("./types");

function createMissionRuntimeService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "mission-runtime"));
  const pipelineOrchestrator = options.pipelineOrchestrator || createPipelineOrchestrator(options.pipelineOptions || {});
  const providerManagerService =
    options.providerManagerService ||
    createProviderManagerService({
      dataRoot: path.join(process.cwd(), "data", "provider-manager"),
    });
  const providerAdapterInterface =
    options.providerAdapterInterface ||
    createProviderAdapterInterface({
      dataRoot: path.join(process.cwd(), "data", "provider-adapters"),
    });
  const missionRepository = createMissionRepository({
    missionsRoot: path.join(dataRoot, "missions"),
  });
  const missionQueue = createMissionQueue({
    queueRoot: path.join(dataRoot, "queue"),
  });
  const missionScheduler = createMissionScheduler({ missionQueue });
  const artifactRegistry = createArtifactRegistry({
    artifactsRoot: path.join(dataRoot, "artifacts"),
  });
  const approvalEngine = createApprovalEngine();
  const retryEngine = createRetryEngine(options.retryOptions || {});
  const telemetryEngine = createTelemetryEngine({
    telemetryRoot: path.join(dataRoot, "telemetry"),
  });
  const qualityGateService = options.qualityGateService || createQualityGateService();
  const runtimeEvents = createRuntimeEventsStore({
    eventsRoot: path.join(dataRoot, "events"),
  });

  function emitMissionEvent(mission, eventType, payload = {}) {
    const event = runtimeEvents.createEvent(mission.missionId, eventType, payload);
    runtimeEvents.appendEvent(event);
    missionRepository.appendTimelineEntry(mission.missionId, {
      eventType,
      timestamp: event.timestamp,
      status: mission.status,
      payload: clone(payload),
    });
    return event;
  }

  function saveMissionWithState(mission, nextState, eventType, payload = {}) {
    const updated = missionRepository.saveMission(transitionMissionState(mission, nextState));
    emitMissionEvent(updated, eventType, payload);
    return updated;
  }

  function buildMissionRunId(mission) {
    return `${mission.missionId}_pipeline`;
  }

  function createMissionError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function getPipelineRun(mission) {
    if (!mission.pipelineRunId) {
      throw createMissionError("PIPELINE_RUN_NOT_FOUND", `Pipeline run is not available for mission ${mission.missionId}`);
    }
    return pipelineOrchestrator.getPipelineRun(mission.pipelineRunId);
  }

  function getRenderArtifactsForMission(missionId) {
    const mission = missionRepository.getMission(missionId);
    const pipelineResult = getPipelineRun(mission);
    return {
      mission,
      pipelineResult,
      renderPlan: pipelineResult.artifacts.renderPlan,
      renderRequest: pipelineResult.artifacts.renderRequest,
    };
  }

  function getLearningEpisodeTimeline(missionId) {
    const mission = missionRepository.getMission(missionId);
    if (!mission.pipelineRunId) return null;
    return clone(getPipelineRun(mission).artifacts.learningEpisodeTimeline || null);
  }

  function getProviderPlanPath(providerExecutionPlanId) {
    return providerManagerService._internal.providerExecutionPlanGenerator.getExecutionPlanPath(providerExecutionPlanId);
  }

  function getProviderResultPath(providerExecutionResultId) {
    return providerAdapterInterface._internal.getExecutionPath(providerExecutionResultId);
  }

  function updateMissionArtifactList(missionId, artifactEntry) {
    return missionRepository.updateMission(missionId, (current) => {
      const filtered = (current.artifacts || []).filter(
        (existing) =>
          !(
            existing.artifactId === artifactEntry.artifactId &&
            existing.contractType === artifactEntry.contractType &&
            existing.sourcePipelineRun === artifactEntry.sourcePipelineRun
          )
      );
      filtered.push(clone(artifactEntry));
      current.artifacts = filtered;
      return current;
    });
  }

  function registerSingleArtifact(missionId, sourcePipelineRun, artifact, location, artifactKey = null) {
    const entry = artifactRegistry.registerArtifact(missionId, sourcePipelineRun, artifact, location, artifactKey);
    updateMissionArtifactList(missionId, entry);
    return entry;
  }

  function recordTelemetryPatch(missionId, metricsPatch) {
    return telemetryEngine.recordTelemetry(missionId, metricsPatch);
  }

  function createMission(input) {
    const validated = validateMissionInput(input);
    const duplicate = missionRepository.findActiveDuplicate(validated.childId, validated.requestedSkill);
    if (duplicate) {
      throw new Error(`Active mission already exists for ${validated.childId}:${validated.requestedSkill}: ${duplicate.missionId}`);
    }
    const mission = missionRepository.createMission(validated);
    emitMissionEvent(mission, "MissionCreated", {
      childId: mission.childId,
      requestedSkill: mission.requestedSkill,
      requestedBy: mission.requestedBy,
    });
    recordTelemetryPatch(mission.missionId, {
      executionOrder: ["createMission"],
      retryCount: 0,
    });
    return missionRepository.getMission(mission.missionId);
  }

  function queueMission(missionId, optionsForQueue = {}) {
    const mission = missionRepository.getMission(missionId);
    assertMissionCanMutate(mission);
    if (mission.status !== MISSION_STATES.CREATED && mission.status !== MISSION_STATES.RETRY_PENDING) {
      throw new Error(`Mission cannot be queued from state ${mission.status}`);
    }
    missionQueue.enqueueMission(missionId, {
      priority: Number.isInteger(optionsForQueue.priority) ? optionsForQueue.priority : mission.metadata.priority || 0,
      queueType: optionsForQueue.queueType,
      availableAt: optionsForQueue.availableAt,
      retryReason: optionsForQueue.retryReason,
    });
    const queuedMission = saveMissionWithState(mission, MISSION_STATES.QUEUED, "MissionQueued", {
      priority: Number.isInteger(optionsForQueue.priority) ? optionsForQueue.priority : mission.metadata.priority || 0,
      queueType: optionsForQueue.queueType || "primary",
    });
    return queuedMission;
  }

  function runPipeline(missionId, optionsForRun = {}) {
    let mission = missionRepository.getMission(missionId);
    if (mission.status !== MISSION_STATES.QUEUED && mission.status !== MISSION_STATES.PIPELINE_RUNNING) {
      throw new Error(`Mission cannot run pipeline from state ${mission.status}`);
    }
    if (mission.status !== MISSION_STATES.PIPELINE_RUNNING) {
      mission = saveMissionWithState(mission, MISSION_STATES.PIPELINE_RUNNING, "PipelineStarted", {});
    }

    const startedAt = Date.now();
    try {
      const pipelineResult = pipelineOrchestrator.runPipeline({
        runId: optionsForRun.runId || buildMissionRunId(mission),
        mission: {
          missionId: mission.missionId,
          childId: mission.childId,
          requestedSkill: mission.requestedSkill,
          requestedBy: mission.requestedBy,
          learnerVisualIdentity: clone(mission.learnerVisualIdentity),
          metadata: clone(mission.metadata || {}),
        },
        learnerVisualIdentity: clone(mission.learnerVisualIdentity),
        childProfile: optionsForRun.childProfile,
        observations: optionsForRun.observations,
        caregiverContext: optionsForRun.caregiverContext,
        targetDomain: optionsForRun.targetDomain,
      });
      mission = missionRepository.updateMission(missionId, (current) => {
        current.pipelineRunId = pipelineResult.runId;
        current.metadata.lastPipelineSummary = clone(pipelineResult.summary || {});
        return current;
      });
      const artifacts = registerArtifacts(missionId, pipelineResult);
      mission = missionRepository.getMission(missionId);
      mission = saveMissionWithState(mission, MISSION_STATES.PIPELINE_COMPLETE, "PipelineCompleted", {
        pipelineRunId: pipelineResult.runId,
        storedArtifacts: artifacts.map((entry) => entry.contractType),
      });
      recordTelemetryPatch(missionId, {
        pipelineDurationMs: Date.now() - startedAt,
        pipelineDuration: Date.now() - startedAt,
        executionOrder: ["pipeline"],
        validationCount: pipelineResult.trace?.validationResults?.length || 0,
        contractsProduced: pipelineResult.trace?.metrics?.contractsProduced || artifacts.length,
        artifactCount: artifacts.length,
      });
      return {
        mission: missionRepository.getMission(missionId),
        pipelineResult,
        artifacts,
      };
    } catch (error) {
      recordTelemetryPatch(missionId, {
        pipelineDurationMs: Date.now() - startedAt,
        pipelineDuration: Date.now() - startedAt,
        validationFailures: 1,
      });
      const current = missionRepository.getMission(missionId);
      const failedMission = missionRepository.saveMission(transitionMissionState(current, MISSION_STATES.FAILED));
      emitMissionEvent(failedMission, "MissionFailed", {
        reason: error.message,
      });
      throw error;
    }
  }

  function registerArtifacts(missionId, pipelineResult) {
    const mission = missionRepository.getMission(missionId);
    const artifacts = validatePipelineArtifacts(pipelineResult.artifacts);
    const runRoot = path.join(pipelineOrchestrator._internal.dataRoot, pipelineResult.runId);
    const registered = artifactRegistry.registerArtifacts(
      missionId,
      pipelineResult.runId,
      runRoot,
      artifacts
    );
    missionRepository.updateMission(missionId, (current) => {
      current.artifacts = registered;
      current.pipelineRunId = pipelineResult.runId;
      return current;
    });
    emitMissionEvent(mission, "ArtifactsRegistered", {
      count: registered.length,
      pipelineRunId: pipelineResult.runId,
    });
    recordTelemetryPatch(missionId, {
      artifactCount: registered.length,
    });
    return registered;
  }

  function runProviderPlanning(missionId, renderPlan, renderRequest, optionsForPlanning = {}) {
    let mission = missionRepository.getMission(missionId);
    if (mission.status !== MISSION_STATES.PIPELINE_COMPLETE && mission.status !== MISSION_STATES.WAITING_FOR_PROVIDER) {
      throw new Error(`Mission cannot run provider planning from state ${mission.status}`);
    }
    if (mission.status !== MISSION_STATES.WAITING_FOR_PROVIDER) {
      mission = saveMissionWithState(mission, MISSION_STATES.WAITING_FOR_PROVIDER, "ProviderPlanningStarted", {
        renderPlanId: renderPlan.renderPlanId,
        renderRequestId: renderRequest.renderRequestId,
      });
    } else {
      emitMissionEvent(mission, "ProviderPlanningStarted", {
        renderPlanId: renderPlan.renderPlanId,
        renderRequestId: renderRequest.renderRequestId,
      });
    }

    const startedAt = Date.now();
    const adapterOverride = String(process.env.ADAPTER_OVERRIDE || "").trim().toLowerCase();
    const learnerIntegratedProfileId =
      renderRequest.learnerVisualIdentity && adapterOverride === "openai_scene_image"
        ? "provider_profile_openai_lesson_integrated_scene_v1"
        : null;
    const providerExecutionPlan = providerManagerService.generateProviderExecutionPlan(renderPlan, renderRequest, {
      requestedProviderProfileId:
        optionsForPlanning.requestedProviderProfileId || learnerIntegratedProfileId,
      requireHigherQualityThanProfileId:
        optionsForPlanning.requireHigherQualityThanProfileId || null,
    });
    const artifactEntry = registerSingleArtifact(
      missionId,
      mission.pipelineRunId,
      providerExecutionPlan,
      getProviderPlanPath(providerExecutionPlan.providerExecutionPlanId),
      "providerExecutionPlan"
    );
    mission = missionRepository.updateMission(missionId, (current) => {
      current.metadata.providerExecutionPlanId = providerExecutionPlan.providerExecutionPlanId;
      current.metadata.selectedProviderProfileId = providerExecutionPlan.selectedProviderProfileId;
      return current;
    });
    emitMissionEvent(mission, "ProviderPlanningCompleted", {
      providerExecutionPlanId: providerExecutionPlan.providerExecutionPlanId,
      selectedProviderProfileId: providerExecutionPlan.selectedProviderProfileId,
      executionStatus: providerExecutionPlan.executionStatus,
    });
    recordTelemetryPatch(missionId, {
      providerPlanningDurationMs: Date.now() - startedAt,
      providerPlanningDuration: Date.now() - startedAt,
      artifactCount: missionRepository.getMission(missionId).artifacts.length,
    });
    return {
      mission: missionRepository.getMission(missionId),
      providerExecutionPlan,
      artifact: artifactEntry,
    };
  }

  async function executeProviderPlan(missionId, providerExecutionPlan, renderRequest, optionsForExecution = {}) {
    let mission = missionRepository.getMission(missionId);
    if (mission.status !== MISSION_STATES.WAITING_FOR_PROVIDER) {
      throw new Error(`Mission cannot execute provider plan from state ${mission.status}`);
    }
    mission = saveMissionWithState(mission, MISSION_STATES.GENERATING, "ProviderExecutionStarted", {
      providerExecutionPlanId: providerExecutionPlan.providerExecutionPlanId,
      executionMode: "local_mock",
    });

    const startedAt = Date.now();
    try {
      const providerExecutionResult = await providerAdapterInterface.executeWithAdapter(
        providerExecutionPlan,
        renderRequest,
        optionsForExecution
      );
      const qualityAssessedProviderResult = qualityGateService.assess(providerExecutionResult, providerExecutionPlan);
      const providerResultPath = getProviderResultPath(qualityAssessedProviderResult.providerExecutionResultId);
      fs.mkdirSync(path.dirname(providerResultPath), { recursive: true });
      fs.writeFileSync(providerResultPath, `${JSON.stringify(qualityAssessedProviderResult, null, 2)}\n`);
      const executionMode = qualityAssessedProviderResult.providerMetadata?.executionMode || "local_mock";
      const artifactEntry = registerSingleArtifact(
        missionId,
        mission.pipelineRunId,
        qualityAssessedProviderResult,
        providerResultPath,
        "providerExecutionResult"
      );
      mission = missionRepository.updateMission(missionId, (current) => {
        current.metadata.providerExecutionResultId = qualityAssessedProviderResult.providerExecutionResultId;
        current.metadata.providerExecutionAdapterId = qualityAssessedProviderResult.adapterId;
        current.metadata.executionMode = executionMode;
        return current;
      });
      mission = saveMissionWithState(mission, MISSION_STATES.QUALITY_REVIEW, "ProviderExecutionCompleted", {
        providerExecutionResultId: qualityAssessedProviderResult.providerExecutionResultId,
        adapterId: qualityAssessedProviderResult.adapterId,
        executionMode,
      });
      emitMissionEvent(mission, "ProviderResultRegistered", {
        providerExecutionResultId: qualityAssessedProviderResult.providerExecutionResultId,
        artifactId: artifactEntry.artifactId,
      });
      recordTelemetryPatch(missionId, {
        providerExecutionDurationMs: Date.now() - startedAt,
        providerExecutionDuration: Date.now() - startedAt,
        executionMode,
        artifactCount: missionRepository.getMission(missionId).artifacts.length,
      });
      return {
        mission: missionRepository.getMission(missionId),
        providerExecutionResult: qualityAssessedProviderResult,
        artifact: artifactEntry,
      };
    } catch (error) {
      emitMissionEvent(missionRepository.getMission(missionId), "ProviderExecutionFailed", {
        providerExecutionPlanId: providerExecutionPlan.providerExecutionPlanId,
        reason: error.message,
      });
      recordTelemetryPatch(missionId, {
        providerExecutionDurationMs: Date.now() - startedAt,
        providerExecutionDuration: Date.now() - startedAt,
        executionMode: missionRepository.getMission(missionId).metadata.executionMode || "local_mock",
      });
      const currentMission = missionRepository.getMission(missionId);
      if (optionsForExecution.retryOnFailure === true) {
        return {
          mission: retryMission(missionId, { reason: RETRY_REASONS.PROVIDER_UNAVAILABLE }),
          providerExecutionResult: null,
          artifact: null,
          error,
        };
      }
      const failedMission = missionRepository.saveMission(transitionMissionState(currentMission, MISSION_STATES.FAILED));
      emitMissionEvent(failedMission, "MissionFailed", {
        reason: error.message,
      });
      throw error;
    }
  }

  function evaluateApprovalFromPipelineResult(missionId, pipelineResult, optionsForApproval = {}) {
    const mission = missionRepository.getMission(missionId);
    const qualityDecision = approvalEngine.evaluateQuality(pipelineResult.artifacts.qualityReport);
    let updated = missionRepository.updateMission(missionId, (current) => {
      current.qualityStatus = qualityDecision.qualityStatus;
      return current;
    });
    if (qualityDecision.qualityStatus === APPROVAL_STATUS.AUTO_APPROVED && optionsForApproval.autoApprove !== false) {
      emitMissionEvent(updated, "QualityPassed", {
        qualityStatus: qualityDecision.qualityStatus,
        reason: qualityDecision.reason,
      });
      updated = approveMission(missionId, { autoApproved: true, reason: qualityDecision.reason });
    } else if (qualityDecision.qualityStatus === APPROVAL_STATUS.REQUIRES_REVIEW) {
      updated = saveMissionWithState(updated, MISSION_STATES.QUALITY_REVIEW, "QualityPassed", {
        qualityStatus: qualityDecision.qualityStatus,
        reason: qualityDecision.reason,
      });
    } else {
      updated = rejectMission(missionId, { reason: qualityDecision.reason, automatic: true });
    }
    return updated;
  }

  function startMission(missionId, optionsForStart = {}) {
    const mission = missionRepository.getMission(missionId);
    if (mission.status !== MISSION_STATES.QUEUED) {
      throw new Error(`Mission cannot start from state ${mission.status}`);
    }
    const result = runPipeline(missionId, optionsForStart);
    if (optionsForStart.deferApprovalUntilProvider === true) {
      return missionRepository.getMission(missionId);
    }
    const approvedMission = evaluateApprovalFromPipelineResult(missionId, result.pipelineResult, optionsForStart);
    if (optionsForStart.autoComplete === true && approvedMission.status === MISSION_STATES.APPROVED) {
      return completeMission(missionId, { reason: "auto_complete_after_approval" });
    }
    return missionRepository.getMission(missionId);
  }

  function approveMission(missionId, optionsForApproval = {}) {
    const mission = missionRepository.getMission(missionId);
    if (![MISSION_STATES.PIPELINE_COMPLETE, MISSION_STATES.QUALITY_REVIEW, MISSION_STATES.REJECTED].includes(mission.status)) {
      throw new Error(`Mission cannot be approved from state ${mission.status}`);
    }
    const updated = missionRepository.updateMission(missionId, (current) => {
      current.qualityStatus = optionsForApproval.autoApproved ? APPROVAL_STATUS.AUTO_APPROVED : APPROVAL_STATUS.APPROVED;
      current.metadata.approvalReason = optionsForApproval.reason || null;
      return current;
    });
    const approved = saveMissionWithState(updated, MISSION_STATES.APPROVED, "Approved", {
      qualityStatus: updated.qualityStatus,
      reason: optionsForApproval.reason || null,
    });
    recordTelemetryPatch(missionId, {
      approvalTimeMs: new Date(approved.updatedAt).getTime() - new Date(approved.createdAt).getTime(),
      approvalStatus: approved.qualityStatus,
    });
    return approved;
  }

  function rejectMission(missionId, optionsForReject = {}) {
    const mission = missionRepository.getMission(missionId);
    if (![MISSION_STATES.PIPELINE_COMPLETE, MISSION_STATES.QUALITY_REVIEW, MISSION_STATES.APPROVED].includes(mission.status)) {
      throw new Error(`Mission cannot be rejected from state ${mission.status}`);
    }
    const updated = missionRepository.updateMission(missionId, (current) => {
      current.qualityStatus = APPROVAL_STATUS.REJECTED;
      current.metadata.rejectionReason = optionsForReject.reason || null;
      return current;
    });
    const rejected = saveMissionWithState(updated, MISSION_STATES.REJECTED, "Rejected", {
      reason: optionsForReject.reason || null,
      automatic: Boolean(optionsForReject.automatic),
    });
    emitMissionEvent(rejected, "QualityFailed", {
      reason: optionsForReject.reason || null,
    });
    recordTelemetryPatch(missionId, {
      approvalStatus: APPROVAL_STATUS.REJECTED,
    });
    return rejected;
  }

  function retryMission(missionId, optionsForRetry = {}) {
    const mission = missionRepository.getMission(missionId);
    if (
      ![
        MISSION_STATES.REJECTED,
        MISSION_STATES.FAILED,
        MISSION_STATES.PIPELINE_COMPLETE,
        MISSION_STATES.WAITING_FOR_PROVIDER,
        MISSION_STATES.GENERATING,
      ].includes(mission.status)
    ) {
      throw new Error(`Mission cannot be retried from state ${mission.status}`);
    }
    const reason = optionsForRetry.reason || (mission.status === MISSION_STATES.REJECTED ? RETRY_REASONS.QUALITY_REJECTION : RETRY_REASONS.PIPELINE_FAILURE);
    const retryPlan = retryEngine.planRetry(mission, reason, {
      missionStatus: mission.status,
    });
    if (!retryPlan.allowed) {
      throw new Error(`Retry limit reached for ${missionId}`);
    }
    const retryPending = missionRepository.updateMission(missionId, (current) => {
      current.retryCount = retryPlan.retryCount;
      current.metadata.lastRetryReason = reason;
      current.metadata.nextRetryAt = retryPlan.retryAt;
      return current;
    });
    const scheduled = saveMissionWithState(retryPending, MISSION_STATES.RETRY_PENDING, "RetryScheduled", {
      reason,
      retryCount: retryPlan.retryCount,
      retryAt: retryPlan.retryAt,
    });
    missionScheduler.scheduleRetry(missionId, retryPlan.retryAt, mission.metadata.priority || 0, reason);
    recordTelemetryPatch(missionId, {
      retryCount: retryPlan.retryCount,
    });
    return scheduled;
  }

  function completeMission(missionId, optionsForComplete = {}) {
    const mission = missionRepository.getMission(missionId);
    if (![MISSION_STATES.APPROVED, MISSION_STATES.DELIVERED, MISSION_STATES.LESSON_COMPLETE, MISSION_STATES.OBSERVATIONS_RECORDED].includes(mission.status)) {
      throw new Error(`Mission cannot be completed from state ${mission.status}`);
    }
    const completed = saveMissionWithState(mission, MISSION_STATES.COMPLETED, "MissionCompleted", {
      reason: optionsForComplete.reason || null,
    });
    recordTelemetryPatch(missionId, {
      missionDurationMs: new Date(completed.updatedAt).getTime() - new Date(completed.createdAt).getTime(),
      totalMissionDuration: new Date(completed.updatedAt).getTime() - new Date(completed.createdAt).getTime(),
      storageSize: JSON.stringify(completed).length,
      artifactCount: completed.artifacts.length,
      retryCount: completed.retryCount,
      approvalStatus: completed.qualityStatus,
    });
    return completed;
  }

  async function runMissionToCompletion(missionInput, optionsForRun = {}) {
    const startedAt = Date.now();
    const mission = createMission(missionInput);
    return executeExistingMissionToCompletion(mission.missionId, {
      ...optionsForRun,
      startedAt,
    });
  }

  async function executeExistingMissionToCompletion(missionId, optionsForRun = {}) {
    const startedAt = optionsForRun.startedAt || Date.now();
    const existing = missionRepository.getMission(missionId);
    if (existing.status === MISSION_STATES.CREATED) {
      queueMission(existing.missionId, {
        priority: optionsForRun.priority,
        queueType: optionsForRun.queueType,
      });
    }
    const mission = missionRepository.getMission(missionId);
    if (mission.status !== MISSION_STATES.QUEUED) {
      throw new Error(`Mission cannot be run from state ${mission.status}`);
    }
    const pipelineMission = startMission(mission.missionId, {
      ...optionsForRun,
      deferApprovalUntilProvider: true,
    });
    const missionAfterPipeline = missionRepository.getMission(pipelineMission.missionId);
    const pipelineArtifacts = missionRepository.getMission(missionAfterPipeline.missionId).artifacts;
    const pipelineResult = pipelineOrchestrator.getPipelineRun(missionAfterPipeline.pipelineRunId);
    const renderPlan = pipelineResult.artifacts.renderPlan;
    const renderRequest = pipelineResult.artifacts.renderRequest;
    const planningResult = runProviderPlanning(missionAfterPipeline.missionId, renderPlan, renderRequest, optionsForRun);
    const executionResult = await executeProviderPlan(
      missionAfterPipeline.missionId,
      planningResult.providerExecutionPlan,
      renderRequest,
      optionsForRun
    );
    const approvedMission = evaluateApprovalFromPipelineResult(
      missionAfterPipeline.missionId,
      pipelineResult,
      {
        ...optionsForRun,
        autoApprove: optionsForRun.autoApprove !== false,
      }
    );
    const completedMission =
      approvedMission.status === MISSION_STATES.APPROVED
        ? completeMission(approvedMission.missionId, { reason: "mission_runtime_run_to_completion" })
        : approvedMission;
    recordTelemetryPatch(completedMission.missionId, {
      totalMissionDuration: Date.now() - startedAt,
      artifactCount: missionRepository.getMission(completedMission.missionId).artifacts.length,
      retryCount: missionRepository.getMission(completedMission.missionId).retryCount,
      approvalStatus: missionRepository.getMission(completedMission.missionId).qualityStatus,
      executionMode: missionRepository.getMission(completedMission.missionId).metadata.executionMode || "local_mock",
    });
    return {
      mission: getMission(completedMission.missionId),
      pipelineResult,
      pipelineArtifacts,
      providerExecutionPlan: planningResult.providerExecutionPlan,
      providerExecutionResult: executionResult.providerExecutionResult,
      explanation: explainMission(completedMission.missionId),
    };
  }

  function getMissionLineage(missionId) {
    const mission = missionRepository.getMission(missionId);
    const rootMissionId = mission.metadata?.rootMissionId || mission.missionId;
    const parentMissionId = mission.metadata?.parentMissionId || null;
    const regenerationAttempt = Number.isInteger(mission.metadata?.regenerationAttempt)
      ? mission.metadata.regenerationAttempt
      : 0;
    const children = missionRepository
      .listMissions()
      .filter((entry) => entry.metadata?.parentMissionId === mission.missionId)
      .map((entry) => ({
        missionId: entry.missionId,
        regenerationAttempt: Number.isInteger(entry.metadata?.regenerationAttempt)
          ? entry.metadata.regenerationAttempt
          : 0,
        status: entry.status,
      }));
    return {
      rootMissionId,
      parentMissionId,
      regenerationAttempt,
      children,
    };
  }

  function listAvailableRegenerationProviderProfiles(missionId, options = {}) {
    const { renderPlan, renderRequest } = getRenderArtifactsForMission(missionId);
    return providerManagerService.listRegenerationProviderProfiles(renderPlan, renderRequest, {
      originalProviderProfileId: options.originalProviderProfileId || null,
      requireHigherQualityThanProfileId: options.requireHigherQualityThanProfileId || null,
    });
  }

  async function regenerateMission(originalMissionId, optionsForRegeneration = {}) {
    const originalMission = missionRepository.getMission(originalMissionId);
    if (![MISSION_STATES.COMPLETED, MISSION_STATES.FAILED].includes(originalMission.status)) {
      throw createMissionError(
        "INVALID_STATE",
        `Mission cannot be regenerated from state ${originalMission.status}`
      );
    }
    const review = clone(optionsForRegeneration.actionableReview || null);
    if (!review) {
      throw createMissionError(
        "ACTIONABLE_REVIEW_REQUIRED",
        `Mission ${originalMissionId} requires a latest actionable human review before regeneration.`
      );
    }
    if (!["REGENERATE", "PROVIDER_UPGRADE_REQUIRED"].includes(review.decision)) {
      throw createMissionError(
        "ACTIONABLE_REVIEW_REQUIRED",
        `Latest review decision ${review.decision} does not allow regeneration.`
      );
    }
    if (
      optionsForRegeneration.reviewId &&
      review.reviewId !== optionsForRegeneration.reviewId
    ) {
      throw createMissionError(
        "REVIEW_MISMATCH",
        `reviewId ${optionsForRegeneration.reviewId} does not match the latest actionable review ${review.reviewId}.`
      );
    }

    const originalProviderProfileId = originalMission.metadata?.selectedProviderProfileId || null;
    const requestedProviderProfileId = optionsForRegeneration.providerProfileId || null;

    if (review.decision === "PROVIDER_UPGRADE_REQUIRED") {
      const availableProfiles = listAvailableRegenerationProviderProfiles(originalMissionId, {
        originalProviderProfileId,
        requireHigherQualityThanProfileId: originalProviderProfileId,
      });
      if (!requestedProviderProfileId) {
        if (availableProfiles.length === 0) {
          throw createMissionError(
            "UPGRADED_PROVIDER_NOT_AVAILABLE",
            "No configured provider satisfies the requested higher quality tier."
          );
        }
        throw createMissionError(
          "INVALID_REQUEST",
          "providerProfileId is required when the latest review decision is PROVIDER_UPGRADE_REQUIRED."
        );
      }
      if (!availableProfiles.some((profile) => profile.profileId === requestedProviderProfileId)) {
        emitMissionEvent(originalMission, "ProviderUpgradeUnavailable", {
          reviewId: review.reviewId,
          requestedProviderProfileId,
          originalProviderProfileId,
        });
        throw createMissionError(
          "UPGRADED_PROVIDER_NOT_AVAILABLE",
          "No configured provider satisfies the requested higher quality tier."
        );
      }
      emitMissionEvent(originalMission, "ProviderUpgradeRequested", {
        reviewId: review.reviewId,
        requestedProviderProfileId,
        originalProviderProfileId,
      });
    } else if (requestedProviderProfileId) {
      emitMissionEvent(originalMission, "ProviderUpgradeRequested", {
        reviewId: review.reviewId,
        requestedProviderProfileId,
        originalProviderProfileId,
      });
    }

    emitMissionEvent(originalMission, "RegenerationRequested", {
      reviewId: review.reviewId,
      reviewDecision: review.decision,
      requestedProviderProfileId,
    });

    const rootMissionId = originalMission.metadata?.rootMissionId || originalMission.missionId;
    const regenerationAttempt =
      (Number.isInteger(originalMission.metadata?.regenerationAttempt)
        ? originalMission.metadata.regenerationAttempt
        : 0) + 1;

    const inheritedMetadata = clone(originalMission.metadata || {});
    delete inheritedMetadata.providerExecutionPlanId;
    delete inheritedMetadata.providerExecutionResultId;
    delete inheritedMetadata.providerExecutionAdapterId;
    delete inheritedMetadata.selectedProviderProfileId;
    delete inheritedMetadata.executionMode;
    delete inheritedMetadata.approvalReason;
    delete inheritedMetadata.rejectionReason;
    delete inheritedMetadata.lastRetryReason;
    delete inheritedMetadata.nextRetryAt;
    delete inheritedMetadata.lastPipelineSummary;

    const childMission = createMission({
      childId: originalMission.childId,
      requestedSkill: originalMission.requestedSkill,
      learnerVisualIdentity: clone(originalMission.learnerVisualIdentity),
      requestedBy:
        optionsForRegeneration.requestedBy ||
        originalMission.requestedBy,
      priority:
        Number.isInteger(optionsForRegeneration.priority)
          ? optionsForRegeneration.priority
          : originalMission.metadata?.priority,
      metadata: {
        ...inheritedMetadata,
        priority:
          Number.isInteger(optionsForRegeneration.priority)
            ? optionsForRegeneration.priority
            : originalMission.metadata?.priority,
        regeneration: true,
        parentMissionId: originalMission.missionId,
        rootMissionId,
        regenerationAttempt,
        parentReviewId: review.reviewId,
        parentReviewDecision: review.decision,
        parentReviewReasons: clone(review.reasons || []),
        requestedProviderProfileId,
        regenerationCreatedAt: new Date().toISOString(),
      },
    });

    emitMissionEvent(originalMission, "RegenerationMissionCreated", {
      newMissionId: childMission.missionId,
      regenerationAttempt,
    });
    emitMissionEvent(childMission, "RegenerationMissionCreated", {
      originalMissionId: originalMission.missionId,
      rootMissionId,
      regenerationAttempt,
      parentReviewId: review.reviewId,
    });
    emitMissionEvent(childMission, "RegenerationStarted", {
      originalMissionId: originalMission.missionId,
      reviewId: review.reviewId,
      requestedProviderProfileId,
    });

    try {
      const result = await executeExistingMissionToCompletion(childMission.missionId, {
        priority:
          Number.isInteger(optionsForRegeneration.priority)
            ? optionsForRegeneration.priority
            : originalMission.metadata?.priority,
        requestedProviderProfileId,
        requireHigherQualityThanProfileId:
          review.decision === "PROVIDER_UPGRADE_REQUIRED"
            ? originalProviderProfileId
            : null,
      });
      const regeneratedMission = missionRepository.getMission(childMission.missionId);
      emitMissionEvent(regeneratedMission, "RegenerationCompleted", {
        originalMissionId: originalMission.missionId,
        reviewId: review.reviewId,
        selectedProviderProfileId:
          regeneratedMission.metadata?.selectedProviderProfileId || null,
      });
      emitMissionEvent(originalMission, "RegenerationCompleted", {
        newMissionId: regeneratedMission.missionId,
        regenerationAttempt,
        selectedProviderProfileId:
          regeneratedMission.metadata?.selectedProviderProfileId || null,
      });
      return {
        originalMissionId: originalMission.missionId,
        newMissionId: regeneratedMission.missionId,
        rootMissionId,
        regenerationAttempt,
        status: regeneratedMission.status,
        requestedProviderProfileId,
        selectedProviderProfileId:
          regeneratedMission.metadata?.selectedProviderProfileId || null,
        mission: getMission(regeneratedMission.missionId),
        providerExecutionPlan: result.providerExecutionPlan,
        providerExecutionResult: result.providerExecutionResult,
      };
    } catch (error) {
      const regeneratedMission = missionRepository.getMission(childMission.missionId);
      emitMissionEvent(regeneratedMission, "RegenerationFailed", {
        originalMissionId: originalMission.missionId,
        reviewId: review.reviewId,
        requestedProviderProfileId,
        reason: error.message,
      });
      emitMissionEvent(originalMission, "RegenerationFailed", {
        newMissionId: childMission.missionId,
        regenerationAttempt,
        requestedProviderProfileId,
        reason: error.message,
      });
      throw error;
    }
  }

  function cancelMission(missionId, optionsForCancel = {}) {
    const mission = missionRepository.getMission(missionId);
    assertMissionCanMutate(mission);
    missionQueue.removeMission(missionId);
    const cancelled = saveMissionWithState(mission, MISSION_STATES.CANCELLED, "MissionCancelled", {
      reason: optionsForCancel.reason || null,
    });
    return cancelled;
  }

  function getMission(missionId) {
    const mission = missionRepository.getMission(missionId);
    const telemetry = telemetryEngine.getTelemetry(missionId);
    return {
      ...mission,
      telemetry: telemetry.current,
    };
  }

  function listMissions(filters = {}) {
    return missionRepository.listMissions(filters).map((mission) => ({
      ...mission,
      telemetry: telemetryEngine.getTelemetry(mission.missionId).current,
    }));
  }

  function getMissionTimeline(missionId) {
    return runtimeEvents.listEvents(missionId);
  }

  function explainMission(missionId) {
    const mission = missionRepository.getMission(missionId);
    const pipelineExplainability = mission.pipelineRunId
      ? pipelineOrchestrator.explainPipeline(mission.pipelineRunId)
      : null;
    const providerPlanningExplainability = mission.metadata.providerExecutionPlanId
      ? providerManagerService.explainProviderDecision(mission.metadata.providerExecutionPlanId)
      : null;
    const providerExecutionExplainability = mission.metadata.providerExecutionResultId
      ? providerAdapterInterface.explainProviderExecution(mission.metadata.providerExecutionResultId)
      : null;
    return {
      missionId,
      status: mission.status,
      qualityStatus: mission.qualityStatus,
      pipelineRunId: mission.pipelineRunId,
      timeline: getMissionTimeline(missionId),
      explainability: {
        pipeline: pipelineExplainability,
        providerPlanning: providerPlanningExplainability,
        providerExecution: providerExecutionExplainability,
      },
      telemetry: telemetryEngine.getTelemetry(missionId).current,
    };
  }

  return {
    createMission,
    queueMission,
    startMission,
    runPipeline,
    runProviderPlanning,
    executeProviderPlan,
    runMissionToCompletion,
    regenerateMission,
    registerArtifacts,
    approveMission,
    rejectMission,
    retryMission,
    completeMission,
    cancelMission,
    getMission,
    listMissions,
    getMissionLineage,
    listAvailableRegenerationProviderProfiles,
    getMissionTimeline,
    getLearningEpisodeTimeline,
    explainMission,
    _internal: {
      dataRoot,
      missionRepository,
      missionQueue,
      missionScheduler,
      artifactRegistry,
      approvalEngine,
      retryEngine,
      telemetryEngine,
      runtimeEvents,
      pipelineOrchestrator,
      providerManagerService,
      providerAdapterInterface,
      qualityGateService,
      evaluateApprovalFromPipelineResult,
    },
  };
}

module.exports = {
  createMissionRuntimeService,
};
