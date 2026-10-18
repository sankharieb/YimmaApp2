"use strict";

const path = require("path");
const { createMissionRuntimeService } = require("../mission-runtime/missionRuntimeService");
const { createProviderManagerService } = require("../provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../provider-adapters/providerAdapterInterface");
const { CERTIFICATION_SCENARIO } = require("./types");
const { createCertificationChecks } = require("./certificationChecks");
const { clone } = require("./certificationValidation");

function createCertificationRunner(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const missionRuntimeService =
    options.missionRuntimeService ||
    createMissionRuntimeService({
      dataRoot: path.join(projectRoot, "data", "mission-runtime"),
    });

  const providerManagerService =
    options.providerManagerService ||
    missionRuntimeService._internal.providerManagerService ||
    createProviderManagerService({
      dataRoot: path.join(projectRoot, "data", "provider-manager"),
    });

  const providerAdapterInterface =
    options.providerAdapterInterface ||
    missionRuntimeService._internal.providerAdapterInterface ||
    createProviderAdapterInterface({
      dataRoot: path.join(projectRoot, "data", "provider-adapters"),
    });

  const checks = options.checks || createCertificationChecks({ projectRoot });

  async function runCertification(runOptions = {}) {
    const scenario = clone(runOptions.scenario || CERTIFICATION_SCENARIO);
    const context = {
      projectRoot,
      apiBaseUrl: runOptions.apiBaseUrl || process.env.YIMMA_OS_API_URL || "http://127.0.0.1:3002",
      missionRuntimeService,
      providerManagerService,
      providerAdapterInterface,
      scenario,
      executionResult: null,
      missionArtifacts: [],
      timeline: [],
      explainability: null,
      telemetry: {},
      pipelineArtifacts: {},
    };

    context.executionResult = await missionRuntimeService.runMissionToCompletion(scenario, runOptions.runtimeOptions || {});
    context.missionArtifacts = missionRuntimeService
      .getMission(context.executionResult.mission.missionId)
      .artifacts;
    context.timeline = missionRuntimeService.getMissionTimeline(context.executionResult.mission.missionId);
    context.explainability = missionRuntimeService.explainMission(context.executionResult.mission.missionId);
    context.telemetry = context.executionResult.mission.telemetry || {};
    context.pipelineArtifacts = context.executionResult.pipelineResult?.artifacts || {};

    if (typeof runOptions.mutateContext === "function") {
      runOptions.mutateContext(context);
    }

    const results = [];
    for (const check of checks) {
      results.push(await check(context));
    }

    return {
      context,
      checks: results,
    };
  }

  return {
    runCertification,
    _internal: {
      missionRuntimeService,
      providerManagerService,
      providerAdapterInterface,
      checks,
    },
  };
}

module.exports = {
  createCertificationRunner,
};
