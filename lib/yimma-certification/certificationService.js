"use strict";

const path = require("path");
const { createMissionRuntimeService } = require("../mission-runtime/missionRuntimeService");
const { createHumanReviewService } = require("../human-review/humanReviewService");
const { createProviderManagerService } = require("../provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../provider-adapters/providerAdapterInterface");
const { createCertificationRunner } = require("./certificationRunner");
const { createCertificationArtifacts } = require("./certificationArtifacts");
const { buildCertificationReport, buildSummaryText } = require("./certificationReport");
const { getCertificationRunRoot } = require("./certificationValidation");

function createCertificationService(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const certificationRunner =
    options.certificationRunner || createCertificationRunner({ projectRoot });
  const certificationArtifacts =
    options.certificationArtifacts ||
    createCertificationArtifacts({
      dataRoot: options.dataRoot || path.join(projectRoot, "data", "certification-runs"),
    });

  async function certify(runOptions = {}) {
    const certificationRunId = runOptions.certificationRunId || `certification_${Date.now()}`;
    const startedAt = new Date().toISOString();
    const runRoot = getCertificationRunRoot(
      certificationArtifacts._internal.dataRoot,
      certificationRunId
    );
    const missionRuntimeService = createMissionRuntimeService({
      dataRoot: path.join(runRoot, "mission-runtime"),
      providerManagerService: createProviderManagerService({
        dataRoot: path.join(runRoot, "provider-manager"),
      }),
      providerAdapterInterface: createProviderAdapterInterface({
        dataRoot: path.join(runRoot, "provider-adapters"),
      }),
    });
    const humanReviewService = createHumanReviewService({
      missionRuntimeService,
      dataRoot: path.join(runRoot, "human-review", "reviews"),
    });
    const effectiveRunner =
      runOptions.certificationRunner ||
      certificationRunner ||
      createCertificationRunner({
        projectRoot,
        missionRuntimeService,
      });
    const { context, checks } = await effectiveRunner.runCertification(runOptions);
    const completedAt = new Date().toISOString();

    const latestReview = context.executionResult?.mission?.missionId
      ? humanReviewService._internal.reviewRepository.getLatestReviewForMission(
          context.executionResult.mission.missionId
        )
      : null;
    const humanReviewStatus = humanReviewService.buildHumanReviewSummary(latestReview);

    const report = buildCertificationReport({
      certificationRunId,
      startedAt,
      completedAt,
      scenario: context.scenario,
      checks,
      missionId: context.executionResult?.mission?.missionId || null,
      pipelineRunId: context.executionResult?.mission?.pipelineRunId || null,
      artifactCount: context.missionArtifacts.length,
      timelineEventCount: context.timeline.length,
      executionMode: context.executionResult?.mission?.telemetry?.executionMode || null,
      contractSummary: {
        missionStatus: context.executionResult?.mission?.status || null,
        qualityStatus: context.executionResult?.mission?.qualityStatus || null,
        artifactContractTypes: context.missionArtifacts.map((entry) => entry.contractType),
      },
      telemetrySummary: {
        totalDurationMs: new Date(completedAt).getTime() - new Date(startedAt).getTime(),
        missionDurationMs: context.telemetry.totalMissionDuration || null,
        providerPlanningDurationMs: context.telemetry.providerPlanningDuration || null,
        providerExecutionDurationMs: context.telemetry.providerExecutionDuration || null,
      },
      qualityAssessment: context.executionResult?.providerExecutionResult?.qualityAssessment || null,
      humanReviewStatus,
      publicationStatus: humanReviewStatus.publicationStatus,
      officialAssetEligible: humanReviewStatus.officialAssetEligible,
      latestReviewDecision: humanReviewStatus.reviewed ? humanReviewStatus.decision || null : null,
    });

    const summaryText = buildSummaryText(report);
    const persisted = certificationArtifacts.persistReport(report, summaryText);

    return {
      report,
      summaryText,
      paths: persisted,
    };
  }

  function getCertificationRun(certificationRunId) {
    return certificationArtifacts.getReport(certificationRunId);
  }

  function listCertificationRuns() {
    return certificationArtifacts.listReports();
  }

  return {
    certify,
    getCertificationRun,
    listCertificationRuns,
    _internal: {
      projectRoot,
      certificationRunner,
      certificationArtifacts,
    },
  };
}

module.exports = {
  createCertificationService,
};
