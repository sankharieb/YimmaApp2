"use strict";

const fs = require("fs");
const path = require("path");
const { validateKnowledgeGraph } = require("../../scripts/validate-knowledge-graph");
const { CERTIFICATION_STATUSES } = require("./types");
const { findProviderContamination } = require("./certificationValidation");

function safeErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function createCheck(checkId, name, executor) {
  return async function runCheck(context) {
    const started = Date.now();
    try {
      const result = await executor(context);
      return {
        checkId,
        name,
        status: result.status,
        durationMs: Date.now() - started,
        details: result.details || {},
        error: result.error || null,
      };
    } catch (error) {
      return {
        checkId,
        name,
        status: CERTIFICATION_STATUSES.FAIL,
        durationMs: Date.now() - started,
        details: {},
        error: safeErrorMessage(error),
      };
    }
  };
}

function fileExists(projectRoot, relativePath) {
  return fs.existsSync(path.join(projectRoot, relativePath));
}

function createCertificationChecks(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());

  return [
    createCheck("knowledge_graph_validation", "Knowledge Graph validation", async () => {
      const result = validateKnowledgeGraph(path.join(projectRoot, "data", "knowledge-graph"));
      return {
        status: result.valid ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          graphVersion: result.graphVersion,
          graphRoot: result.graphRoot,
          errorCount: result.errors.length,
        },
        error: result.valid ? null : result.errors.join("; "),
      };
    }),
    createCheck("brain_unit_tests_available", "Brain unit test scripts available", async () => {
      const requiredScripts = [
        "scripts/test-development-brain.js",
        "scripts/test-growth-brain.js",
        "scripts/test-lesson-brain.js",
        "scripts/test-performance-blueprint.js",
        "scripts/test-experience-brain.js",
        "scripts/test-director-brain.js",
        "scripts/test-character-brain.js",
        "scripts/test-render-brain.js",
      ];
      const missing = requiredScripts.filter((relativePath) => !fileExists(projectRoot, relativePath));
      return {
        status: missing.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          requiredScripts,
          missing,
        },
        error: missing.length === 0 ? null : `Missing test scripts: ${missing.join(", ")}`,
      };
    }),
    createCheck("mission_runtime_available", "Mission Runtime available", async (context) => {
      const methods = ["createMission", "runMissionToCompletion", "getMission", "getMissionTimeline", "explainMission"];
      const missing = methods.filter((name) => typeof context.missionRuntimeService?.[name] !== "function");
      return {
        status: missing.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: { methods, missing },
        error: missing.length === 0 ? null : `Mission Runtime missing methods: ${missing.join(", ")}`,
      };
    }),
    createCheck("provider_manager_available", "Provider Manager available", async (context) => {
      const methods = ["generateProviderExecutionPlan", "explainProviderDecision", "listProviderProfiles"];
      const missing = methods.filter((name) => typeof context.providerManagerService?.[name] !== "function");
      return {
        status: missing.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: { methods, missing },
        error: missing.length === 0 ? null : `Provider Manager missing methods: ${missing.join(", ")}`,
      };
    }),
    createCheck("provider_adapter_interface_available", "Provider Adapter Interface available", async (context) => {
      const methods = ["executeWithAdapter", "explainProviderExecution", "listProviderAdapters"];
      const missing = methods.filter((name) => typeof context.providerAdapterInterface?.[name] !== "function");
      return {
        status: missing.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: { methods, missing },
        error: missing.length === 0 ? null : `Provider Adapter Interface missing methods: ${missing.join(", ")}`,
      };
    }),
    createCheck("yimma_os_api_health_available", "YIMMA OS API health available if server is running", async (context) => {
      const url = `${context.apiBaseUrl.replace(/\/+$/, "")}/health`;
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
        const payload = await response.json();
        return {
          status: response.ok && payload?.ok ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.WARN,
          details: {
            apiBaseUrl: context.apiBaseUrl,
            httpStatus: response.status,
            payload,
          },
          error: response.ok && payload?.ok ? null : "API health endpoint returned a non-success response.",
        };
      } catch (error) {
        return {
          status: CERTIFICATION_STATUSES.WARN,
          details: {
            apiBaseUrl: context.apiBaseUrl,
          },
          error: `API health check skipped: ${safeErrorMessage(error)}`,
        };
      }
    }),
    createCheck("end_to_end_mission_run", "End-to-end mission run through Mission Runtime", async (context) => {
      const mission = context.executionResult?.mission;
      return {
        status: mission ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          missionId: mission?.missionId || null,
          status: mission?.status || null,
          pipelineRunId: mission?.pipelineRunId || null,
        },
        error: mission ? null : "Mission Runtime did not return a mission result.",
      };
    }),
    createCheck("provider_execution_plan_produced", "Provider Manager execution plan produced", async (context) => {
      const plan = context.executionResult?.providerExecutionPlan;
      return {
        status: plan?.providerExecutionPlanId ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          providerExecutionPlanId: plan?.providerExecutionPlanId || null,
          selectedProviderProfileId: plan?.selectedProviderProfileId || null,
        },
        error: plan?.providerExecutionPlanId ? null : "ProviderExecutionPlan was not produced.",
      };
    }),
    createCheck("local_mock_adapter_execution_result_produced", "Local mock adapter execution result produced", async (context) => {
      const result = context.executionResult?.providerExecutionResult;
      const isLocalMock =
        result?.adapterId === "local_mock_provider_adapter_v1" &&
        result?.providerMetadata?.mock === true;
      return {
        status: isLocalMock ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          providerExecutionResultId: result?.providerExecutionResultId || null,
          adapterId: result?.adapterId || null,
          executionMode: result?.providerMetadata?.executionMode || null,
        },
        error: isLocalMock ? null : "ProviderExecutionResult was not produced by the local mock adapter.",
      };
    }),
    createCheck("mission_completed", "Mission completed", async (context) => {
      const mission = context.executionResult?.mission;
      const completed = mission?.status === "COMPLETED";
      return {
        status: completed ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          missionId: mission?.missionId || null,
          status: mission?.status || null,
        },
        error: completed ? null : `Mission did not reach COMPLETED. Current state: ${mission?.status || "unknown"}`,
      };
    }),
    createCheck("artifacts_registered", "Artifacts registered", async (context) => {
      const artifacts = context.missionArtifacts || [];
      const hasProviderPlan = artifacts.some((entry) => entry.contractType === "ProviderExecutionPlan");
      const hasProviderResult = artifacts.some((entry) => entry.contractType === "ProviderExecutionResult");
      const pass = artifacts.length >= 12 && hasProviderPlan && hasProviderResult;
      return {
        status: pass ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          artifactCount: artifacts.length,
          hasProviderPlan,
          hasProviderResult,
        },
        error: pass ? null : "Artifacts are incomplete for a certified mission run.",
      };
    }),
    createCheck("timeline_stored", "Timeline stored", async (context) => {
      const timeline = context.timeline || [];
      const requiredEvents = [
        "MissionCreated",
        "PipelineStarted",
        "ProviderPlanningCompleted",
        "ProviderExecutionCompleted",
        "Approved",
        "MissionCompleted",
      ];
      const missing = requiredEvents.filter(
        (eventType) => !timeline.some((entry) => entry.eventType === eventType)
      );
      return {
        status: missing.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          timelineEventCount: timeline.length,
          requiredEvents,
          missing,
        },
        error: missing.length === 0 ? null : `Timeline is missing required events: ${missing.join(", ")}`,
      };
    }),
    createCheck("explainability_stored", "Explainability stored", async (context) => {
      const explainability = context.explainability?.explainability || {};
      const pass =
        Boolean(explainability.pipeline) &&
        Boolean(explainability.providerPlanning) &&
        Boolean(explainability.providerExecution);
      return {
        status: pass ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          hasPipeline: Boolean(explainability.pipeline),
          hasProviderPlanning: Boolean(explainability.providerPlanning),
          hasProviderExecution: Boolean(explainability.providerExecution),
        },
        error: pass ? null : "Explainability output is incomplete.",
      };
    }),
    createCheck("telemetry_stored", "Telemetry stored", async (context) => {
      const telemetry = context.telemetry || {};
      const pass =
        typeof telemetry.totalMissionDuration === "number" &&
        typeof telemetry.providerPlanningDuration === "number" &&
        typeof telemetry.providerExecutionDuration === "number";
      return {
        status: pass ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          telemetryKeys: Object.keys(telemetry),
        },
        error: pass ? null : "Telemetry is missing required duration fields.",
      };
    }),
    createCheck("provider_contamination_scan", "Provider contamination scan", async (context) => {
      const findings = findProviderContamination({
        mission: {
          missionId: context.executionResult?.mission?.missionId,
          requestedSkill: context.executionResult?.mission?.requestedSkill,
          qualityStatus: context.executionResult?.mission?.qualityStatus,
        },
        coreArtifacts: context.pipelineArtifacts || {},
        explainability: context.explainability?.explainability?.pipeline || {},
      }).filter((finding) => finding.term !== "prompt");
      return {
        status: findings.length === 0 ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          findingCount: findings.length,
          findings,
        },
        error: findings.length === 0 ? null : "Provider contamination detected in certified artifacts.",
      };
    }),
    createCheck("network_provider_call_safety_scan", "Network/provider-call safety scan", async (context) => {
      const providerResult = context.executionResult?.providerExecutionResult;
      const adapter = context.providerAdapterInterface.getProviderAdapter("local_mock_provider_adapter_v1");
      const nonMockUriFound =
        (providerResult?.mediaOutputs || []).some((entry) => entry.uri) ||
        (providerResult?.normalizedAssets || []).some((entry) => entry.uri);
      const pass =
        context.executionResult?.mission?.telemetry?.executionMode === "local_contract_validation" &&
        providerResult?.providerMetadata?.mock === true &&
        providerResult?.provenance?.mock === true &&
        adapter?.networkExecutionEnabled === false &&
        !nonMockUriFound;
      return {
        status: pass ? CERTIFICATION_STATUSES.PASS : CERTIFICATION_STATUSES.FAIL,
        details: {
          executionMode: context.executionResult?.mission?.telemetry?.executionMode || null,
          adapterId: providerResult?.adapterId || null,
          networkExecutionEnabled: adapter?.networkExecutionEnabled,
          nonMockUriFound,
        },
        error: pass ? null : "Detected a non-local-mock provider execution signal.",
      };
    }),
  ];
}

module.exports = {
  createCertificationChecks,
};
