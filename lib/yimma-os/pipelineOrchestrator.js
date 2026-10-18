"use strict";

const fs = require("fs");
const path = require("path");
const { createPipelineContext } = require("./pipelineContext");
const { buildPipelineValidator } = require("./pipelineValidator");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createCharacterBibleLoader } = require("../character-brain/characterBibleLoader");
const {
  startPipelineTrace,
  beginStage,
  endStage,
  addValidationResult,
  addError,
  completeTrace,
} = require("./pipelineTracer");
const { PIPELINE_FAILURE_REASONS } = require("./types");
const { createLearningEpisodeTimeline } = require("../learning-episode-timeline");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeForDeterminism(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeForDeterminism(entry));
  }
  if (value && typeof value === "object") {
    const normalized = {};
    for (const [key, entry] of Object.entries(value)) {
      if (
        [
          "producedAt",
          "generatedAt",
          "createdAt",
          "startedAt",
          "completedAt",
          "lastUpdatedAt",
          "timestamp",
          "sessionId",
          "snapshotId",
          "growthPlanId",
          "planId",
          "lessonBlueprintId",
          "lessonId",
          "performanceBlueprintId",
          "performanceId",
          "directionBlueprintId",
          "characterPerformanceId",
          "renderPlanId",
          "renderRequestId",
          "requestId",
          "qualityReportId",
          "assetId",
          "eventId",
          "decisionId",
          "sessionOutcomeId",
        ].includes(key)
      ) {
        continue;
      }
      normalized[key] = normalizeForDeterminism(entry);
    }
    return normalized;
  }
  return value;
}

function createPipelineOrchestrator(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "pipeline-runs"));
  const defaultPipelineContext = clone(options.pipelineContext || {});
  ensureDir(dataRoot);

  function getRunRoot(runId) {
    return path.join(dataRoot, runId);
  }

  function getArtifactsRoot(runId) {
    return path.join(getRunRoot(runId), "artifacts");
  }

  function getExplainabilityPath(runId) {
    return path.join(getRunRoot(runId), "explainability.json");
  }

  function getTracePath(runId) {
    return path.join(getRunRoot(runId), "trace.json");
  }

  function getSummaryPath(runId) {
    return path.join(getRunRoot(runId), "summary.json");
  }

  function getFailurePath(runId) {
    return path.join(getRunRoot(runId), "failure.json");
  }

  function storeArtifact(runId, key, artifact) {
    writeJson(path.join(getArtifactsRoot(runId), `${key}.json`), artifact);
  }

  function loadArtifact(runId, key) {
    return readJson(path.join(getArtifactsRoot(runId), `${key}.json`));
  }

  function applyStageMutator(optionsForRun, artifactKey, artifact) {
    const mutator = optionsForRun.stageMutators?.[artifactKey];
    if (typeof mutator === "function") {
      return mutator(clone(artifact));
    }
    return artifact;
  }

  function validateAndStore(trace, validator, runId, artifactKey, artifact, stageName, contractVersionKey) {
    const validatedArtifact = validator.validateArtifact(artifactKey, artifact);
    addValidationResult(trace, {
      stage: stageName,
      artifactKey,
      valid: true,
      contractVersion: validatedArtifact.contractVersion || null,
      validatedAt: new Date().toISOString(),
    });
    storeArtifact(runId, artifactKey, validatedArtifact);
    endStage(
      trace,
      stageName,
      contractVersionKey
        ? { [contractVersionKey]: validatedArtifact.contractVersion || "n/a" }
        : {},
      1
    );
    return validatedArtifact;
  }

  function buildExperienceExplainability(session) {
    return {
      summary: "Experience Brain initialized a runtime session only; no runtime decisions were executed in this harness.",
      sessionId: session.sessionId,
      state: session.sessionState.state,
      currentSceneId: session.sessionState.currentSceneId,
      sourceReferences: {
        performanceBlueprintId: session.performanceBlueprint.performanceBlueprintId,
        policyIds: Object.keys(session.policies || {}),
      },
    };
  }

  function buildDevelopmentExplainability(context, developmentSnapshot) {
    const progress = (developmentSnapshot.skillProgressSummary || []).find(
      (entry) => entry.skillId === context.requestedSkill
    );
    if (progress) {
      return context.developmentBrainService.explainSkillConfidence(
        context.childProfile.childId,
        context.requestedSkill
      );
    }
    return {
      childId: context.childProfile.childId,
      skillId: context.requestedSkill,
      mastery: null,
      confidence: null,
      status: "unknown",
      strongestEvidence: [],
      conflictingEvidence: [],
      regressionSignals: [],
      explanation: ["No child observation history was available for this requested skill."],
    };
  }

  function runPipeline(runOptions = {}) {
    const runId = runOptions.runId || `pipeline_run_${Date.now()}`;
    const runRoot = getRunRoot(runId);
    ensureDir(runRoot);
    ensureDir(getArtifactsRoot(runId));

    const trace = startPipelineTrace(runId);
    const context = createPipelineContext({
      ...defaultPipelineContext,
      ...runOptions,
      runRoot,
    });
    const validator = buildPipelineValidator({
      knowledgeGraphService: context.knowledgeGraphService,
      characterBibleLoader: context.characterBibleLoader,
    });
    const explainability = {};
    const artifacts = {};

    try {
      context.developmentBrainService.createChildProfile(context.childProfile);
      for (const observation of context.observations) {
        context.developmentBrainService.recordObservation(context.childProfile.childId, observation);
      }

      beginStage(trace, "development");
      artifacts.developmentSnapshot = context.developmentBrainService.generateDevelopmentSnapshot(
        context.childProfile.childId
      );
      artifacts.developmentSnapshot = applyStageMutator(runOptions, "developmentSnapshot", artifacts.developmentSnapshot);
      artifacts.developmentSnapshot = validateAndStore(
        trace,
        validator,
        runId,
        "developmentSnapshot",
        artifacts.developmentSnapshot,
        "development",
        "DevelopmentSnapshot"
      );
      explainability.development = buildDevelopmentExplainability(
        context,
        artifacts.developmentSnapshot
      );

      beginStage(trace, "growth");
      artifacts.growthPlan = context.growthBrainService.generateGrowthPlan(context.childProfile.childId, {
        developmentSnapshot: artifacts.developmentSnapshot,
        requestedSkill: context.requestedSkill,
        targetDomain: context.targetDomain,
      });
      artifacts.growthPlan = applyStageMutator(runOptions, "growthPlan", artifacts.growthPlan);
      artifacts.growthPlan = validateAndStore(
        trace,
        validator,
        runId,
        "growthPlan",
        artifacts.growthPlan,
        "growth",
        "GrowthPlan"
      );
      explainability.growth = context.growthBrainService.explainGrowthDecision(
        artifacts.growthPlan.growthPlanId || artifacts.growthPlan.planId
      );

      beginStage(trace, "lesson");
      artifacts.lessonBlueprint = context.lessonBrainService.generateLessonBlueprint(
        context.childProfile.childId,
        context.requestedSkill,
        {
          developmentSnapshot: artifacts.developmentSnapshot,
          growthPlan: artifacts.growthPlan,
          caregiverContext: context.caregiverContext,
          sessionConstraints: {
            requireRequestedSkill: true,
          },
        }
      );
      artifacts.lessonBlueprint = applyStageMutator(runOptions, "lessonBlueprint", artifacts.lessonBlueprint);
      artifacts.lessonBlueprint = validateAndStore(
        trace,
        validator,
        runId,
        "lessonBlueprint",
        artifacts.lessonBlueprint,
        "lesson",
        "LessonBlueprint"
      );
      explainability.lesson = context.lessonBrainService.explainLessonDecision(
        artifacts.lessonBlueprint.lessonBlueprintId
      );

      beginStage(trace, "performance");
      artifacts.performanceBlueprint = context.performanceBlueprintService.generatePerformanceBlueprint(
        artifacts.lessonBlueprint,
        artifacts.developmentSnapshot
      );
      artifacts.performanceBlueprint = applyStageMutator(
        runOptions,
        "performanceBlueprint",
        artifacts.performanceBlueprint
      );
      artifacts.performanceBlueprint = validateAndStore(
        trace,
        validator,
        runId,
        "performanceBlueprint",
        artifacts.performanceBlueprint,
        "performance",
        "PerformanceBlueprint"
      );
      explainability.performance = context.performanceBlueprintService.explainPerformanceDecision(
        artifacts.performanceBlueprint.performanceBlueprintId
      );

      beginStage(trace, "experience");
      artifacts.experienceSession = context.experienceBrainService.startSession(
        artifacts.performanceBlueprint,
        artifacts.developmentSnapshot,
        {
          sessionContext: {
            scenario: "pipeline_harness",
            childDisplayName: context.childProfile.displayName,
          },
        }
      );
      artifacts.experienceSession = applyStageMutator(
        runOptions,
        "experienceSession",
        artifacts.experienceSession
      );
      artifacts.experienceSession = validateAndStore(
        trace,
        validator,
        runId,
        "experienceSession",
        artifacts.experienceSession,
        "experience",
        null
      );
      explainability.experience = buildExperienceExplainability(artifacts.experienceSession);

      beginStage(trace, "director");
      artifacts.directionBlueprint = context.directorBrainService.generateDirectionBlueprint(
        artifacts.performanceBlueprint,
        artifacts.developmentSnapshot,
        {
          runtimeContext: {
            sessionState: artifacts.experienceSession.sessionState.state,
            currentSceneId: artifacts.experienceSession.sessionState.currentSceneId,
            retryCount: artifacts.experienceSession.sessionState.retryCount,
            engagementEstimate: "moderate",
            frustrationEstimate: "low",
          },
        }
      );
      artifacts.directionBlueprint = applyStageMutator(
        runOptions,
        "directionBlueprint",
        artifacts.directionBlueprint
      );
      artifacts.directionBlueprint = validateAndStore(
        trace,
        validator,
        runId,
        "directionBlueprint",
        artifacts.directionBlueprint,
        "director",
        "DirectionBlueprint"
      );
      explainability.director = context.directorBrainService.explainDirectionDecision(
        artifacts.directionBlueprint.directionBlueprintId
      );

      beginStage(trace, "character");
      artifacts.characterPerformance = context.characterBrainService.generateCharacterPerformance(
        artifacts.directionBlueprint,
        artifacts.developmentSnapshot,
        {
          runtimeContext: {
            sessionState: artifacts.experienceSession.sessionState.state,
            currentSceneId: artifacts.experienceSession.sessionState.currentSceneId,
            retryCount: artifacts.experienceSession.sessionState.retryCount,
            recentRuntimeEvents: [],
          },
        }
      );
      artifacts.characterPerformance = applyStageMutator(
        runOptions,
        "characterPerformance",
        artifacts.characterPerformance
      );
      artifacts.characterPerformance = validateAndStore(
        trace,
        validator,
        runId,
        "characterPerformance",
        artifacts.characterPerformance,
        "character",
        "CharacterPerformance"
      );
      explainability.character = context.characterBrainService.explainCharacterDecision(
        artifacts.characterPerformance.characterPerformanceId
      );

      beginStage(trace, "render");
      artifacts.renderPlan = context.renderBrainService.generateRenderPlan(
        artifacts.directionBlueprint,
        artifacts.characterPerformance
      );
      artifacts.renderPlan = applyStageMutator(runOptions, "renderPlan", artifacts.renderPlan);
      artifacts.renderPlan = validator.validateArtifact("renderPlan", artifacts.renderPlan);
      addValidationResult(trace, {
        stage: "render",
        artifactKey: "renderPlan",
        valid: true,
        contractVersion: artifacts.renderPlan.contractVersion || null,
        validatedAt: new Date().toISOString(),
      });
      storeArtifact(runId, "renderPlan", artifacts.renderPlan);

      artifacts.renderRequest = context.renderBrainService.generateRenderRequest(
        artifacts.directionBlueprint,
        artifacts.characterPerformance,
        {
          renderPlan: artifacts.renderPlan,
          learnerVisualIdentity: context.learnerVisualIdentity,
        }
      );
      artifacts.renderRequest = applyStageMutator(runOptions, "renderRequest", artifacts.renderRequest);
      artifacts.renderRequest = validator.validateArtifact("renderRequest", artifacts.renderRequest);
      addValidationResult(trace, {
        stage: "render",
        artifactKey: "renderRequest",
        valid: true,
        contractVersion: artifacts.renderRequest.contractVersion || null,
        validatedAt: new Date().toISOString(),
      });
      storeArtifact(runId, "renderRequest", artifacts.renderRequest);

      artifacts.learningEpisodeTimeline = createLearningEpisodeTimeline({
        renderRequest: artifacts.renderRequest,
        performanceBlueprint: artifacts.performanceBlueprint,
        missionId: context.missionId,
      });
      artifacts.learningEpisodeTimeline = applyStageMutator(runOptions, "learningEpisodeTimeline", artifacts.learningEpisodeTimeline);
      artifacts.learningEpisodeTimeline = validator.validateArtifact("learningEpisodeTimeline", artifacts.learningEpisodeTimeline);
      addValidationResult(trace, { stage: "render", artifactKey: "learningEpisodeTimeline", valid: true, contractVersion: artifacts.learningEpisodeTimeline.contractVersion, validatedAt: new Date().toISOString() });
      storeArtifact(runId, "learningEpisodeTimeline", artifacts.learningEpisodeTimeline);

      artifacts.qualityReport = context.renderBrainService.generateQualityChecks(
        artifacts.renderPlan,
        artifacts.renderRequest
      );
      artifacts.qualityReport = applyStageMutator(runOptions, "qualityReport", artifacts.qualityReport);
      artifacts.qualityReport = validator.validateArtifact("qualityReport", artifacts.qualityReport);
      addValidationResult(trace, {
        stage: "render",
        artifactKey: "qualityReport",
        valid: true,
        contractVersion: artifacts.qualityReport.contractVersion || null,
        validatedAt: new Date().toISOString(),
      });
      storeArtifact(runId, "qualityReport", artifacts.qualityReport);

      artifacts.mediaAssetRecord = context.renderBrainService.createMediaAssetRecord(
        artifacts.renderPlan,
        artifacts.renderRequest,
        artifacts.qualityReport
      );
      artifacts.mediaAssetRecord = applyStageMutator(
        runOptions,
        "mediaAssetRecord",
        artifacts.mediaAssetRecord
      );
      artifacts.mediaAssetRecord = validator.validateArtifact(
        "mediaAssetRecord",
        artifacts.mediaAssetRecord
      );
      addValidationResult(trace, {
        stage: "render",
        artifactKey: "mediaAssetRecord",
        valid: true,
        contractVersion: artifacts.mediaAssetRecord.contractVersion || null,
        validatedAt: new Date().toISOString(),
      });
      storeArtifact(runId, "mediaAssetRecord", artifacts.mediaAssetRecord);
      endStage(
        trace,
        "render",
        {
          RenderPlan: artifacts.renderPlan.contractVersion,
          RenderRequest: artifacts.renderRequest.contractVersion,
          QualityReport: artifacts.qualityReport.contractVersion,
          MediaAssetRecord: artifacts.mediaAssetRecord.contractVersion,
        },
        5
      );
      explainability.render = context.renderBrainService.explainRenderDecision(
        artifacts.renderPlan.renderPlanId
      );

      validator.validateArtifactCollection(artifacts);
      writeJson(getExplainabilityPath(runId), explainability);
      completeTrace(trace, true);
      writeJson(getTracePath(runId), trace);

      const summary = {
        runId,
        success: true,
        missionId: context.missionId,
        childId: context.childProfile.childId,
        requestedSkill: context.requestedSkill,
        requestedBy: context.requestedBy,
        learnerVisualIdentity: context.learnerVisualIdentity,
        storedArtifacts: Object.keys(artifacts),
        metrics: trace.metrics,
        normalizedArtifacts: normalizeForDeterminism(artifacts),
      };
      writeJson(getSummaryPath(runId), summary);
      return {
        runId,
        artifacts,
        explainability,
        trace,
        summary,
      };
    } catch (error) {
      const failure = {
        runId,
        success: false,
        reason:
          /mismatch|Missing pipeline artifact|contains|must be|Unknown|invalid/i.test(error.message)
            ? PIPELINE_FAILURE_REASONS.VALIDATION_FAILED
            : PIPELINE_FAILURE_REASONS.EXECUTION_FAILED,
        error: error.message,
        stack: error.stack || null,
      };
      addError(trace, failure);
      completeTrace(trace, false);
      writeJson(getTracePath(runId), trace);
      writeJson(getFailurePath(runId), failure);
      throw error;
    }
  }

  function validatePipeline(runIdOrArtifacts) {
    const validator = buildPipelineValidator({
      knowledgeGraphService: createKnowledgeGraphService(),
      characterBibleLoader: createCharacterBibleLoader(),
    });

    if (typeof runIdOrArtifacts === "string") {
      const artifacts = {
        developmentSnapshot: loadArtifact(runIdOrArtifacts, "developmentSnapshot"),
        growthPlan: loadArtifact(runIdOrArtifacts, "growthPlan"),
        lessonBlueprint: loadArtifact(runIdOrArtifacts, "lessonBlueprint"),
        performanceBlueprint: loadArtifact(runIdOrArtifacts, "performanceBlueprint"),
        experienceSession: loadArtifact(runIdOrArtifacts, "experienceSession"),
        directionBlueprint: loadArtifact(runIdOrArtifacts, "directionBlueprint"),
        characterPerformance: loadArtifact(runIdOrArtifacts, "characterPerformance"),
        renderPlan: loadArtifact(runIdOrArtifacts, "renderPlan"),
        renderRequest: loadArtifact(runIdOrArtifacts, "renderRequest"),
        learningEpisodeTimeline: loadArtifact(runIdOrArtifacts, "learningEpisodeTimeline"),
        qualityReport: loadArtifact(runIdOrArtifacts, "qualityReport"),
        mediaAssetRecord: loadArtifact(runIdOrArtifacts, "mediaAssetRecord"),
      };
      return validator.validateArtifactCollection(artifacts);
    }

    return validator.validateArtifactCollection(runIdOrArtifacts);
  }

  function explainPipeline(runId) {
    const explainability = readJson(getExplainabilityPath(runId));
    if (!explainability) {
      throw new Error(`Pipeline explainability not found: ${runId}`);
    }
    return explainability;
  }

  function getPipelineRun(runId) {
    const trace = readJson(getTracePath(runId));
    if (!trace) {
      throw new Error(`Pipeline run not found: ${runId}`);
    }
    return {
      runId,
      trace,
      explainability: readJson(getExplainabilityPath(runId), null),
      summary: readJson(getSummaryPath(runId), null),
      failure: readJson(getFailurePath(runId), null),
      artifacts: {
        developmentSnapshot: loadArtifact(runId, "developmentSnapshot"),
        growthPlan: loadArtifact(runId, "growthPlan"),
        lessonBlueprint: loadArtifact(runId, "lessonBlueprint"),
        performanceBlueprint: loadArtifact(runId, "performanceBlueprint"),
        experienceSession: loadArtifact(runId, "experienceSession"),
        directionBlueprint: loadArtifact(runId, "directionBlueprint"),
        characterPerformance: loadArtifact(runId, "characterPerformance"),
        renderPlan: loadArtifact(runId, "renderPlan"),
        renderRequest: loadArtifact(runId, "renderRequest"),
        learningEpisodeTimeline: loadArtifact(runId, "learningEpisodeTimeline"),
        qualityReport: loadArtifact(runId, "qualityReport"),
        mediaAssetRecord: loadArtifact(runId, "mediaAssetRecord"),
      },
    };
  }

  function listPipelineRuns() {
    return fs
      .readdirSync(dataRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const runId = entry.name;
        return {
          runId,
          trace: readJson(getTracePath(runId), null),
          summary: readJson(getSummaryPath(runId), null),
        };
      })
      .filter((entry) => entry.trace);
  }

  return {
    runPipeline,
    validatePipeline,
    explainPipeline,
    getPipelineRun,
    listPipelineRuns,
    _internal: {
      dataRoot,
      normalizeForDeterminism,
      createPipelineContext,
    },
  };
}

module.exports = {
  createPipelineOrchestrator,
};
