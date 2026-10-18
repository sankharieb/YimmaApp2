"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { startServer } = require("../../server/yimma-os-api/index");
const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");
const { createCertificationService } = require("../../lib/yimma-certification/certificationService");
const { createCertificationRunner } = require("../../lib/yimma-certification/certificationRunner");
const { CERTIFICATION_STATUSES } = require("../../lib/yimma-certification/types");

async function createHarness() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-certification-"));
  const missionRuntimeService = createMissionRuntimeService({
    dataRoot: path.join(tempRoot, "mission-runtime"),
    providerManagerService: createProviderManagerService({
      dataRoot: path.join(tempRoot, "provider-manager"),
    }),
    providerAdapterInterface: createProviderAdapterInterface({
      dataRoot: path.join(tempRoot, "provider-adapters"),
    }),
  });
  const apiServer = startServer({
    host: "127.0.0.1",
    port: 0,
    missionRuntimeService,
  });
  if (!apiServer.server.listening) {
    await new Promise((resolve, reject) => {
      apiServer.server.once("listening", resolve);
      apiServer.server.once("error", reject);
    });
  }
  const address = apiServer.server.address();
  const apiBaseUrl = `http://${address.address}:${address.port}`;
  return {
    tempRoot,
    apiBaseUrl,
    service: createCertificationService({
      projectRoot: path.resolve(__dirname, "..", ".."),
      dataRoot: path.join(tempRoot, "certification-runs"),
      certificationRunner: createCertificationRunner({
        projectRoot: path.resolve(__dirname, "..", ".."),
        missionRuntimeService,
      }),
    }),
    close: () =>
      new Promise((resolve, reject) => {
        apiServer.server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function withLocalMockOverride(executor) {
  const previousOverride = process.env.ADAPTER_OVERRIDE;
  process.env.ADAPTER_OVERRIDE = "local_mock";
  return Promise.resolve()
    .then(executor)
    .finally(() => {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    });
}

async function runYimmaCertificationTests() {
  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
      });
      assert.strictEqual(result.report.status, CERTIFICATION_STATUSES.PASS);
      assert(result.report.missionId);
      assert.strictEqual(result.report.executionMode, "local_contract_validation");
      assert.strictEqual(result.report.qualityAssessment.qualityStatus, "prototype");
      assert.deepStrictEqual(result.report.humanReviewStatus, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });
      assert.strictEqual(result.report.publicationStatus, "NOT_REVIEWED");
      assert.strictEqual(result.report.officialAssetEligible, false);
      assert.strictEqual(result.report.latestReviewDecision, null);
      assert(result.report.artifactCount >= 12);
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
        mutateContext(context) {
          context.executionResult.mission.status = "FAILED";
        },
      });
      assert.strictEqual(result.report.status, CERTIFICATION_STATUSES.FAIL);
      assert(result.report.errors.some((entry) => entry.includes("Mission completed")));
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
        mutateContext(context) {
          context.missionArtifacts = context.missionArtifacts.filter(
            (entry) => entry.contractType !== "ProviderExecutionResult"
          );
        },
      });
      assert.strictEqual(result.report.status, CERTIFICATION_STATUSES.FAIL);
      assert(result.report.errors.some((entry) => entry.includes("Artifacts registered")));
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
        mutateContext(context) {
          context.pipelineArtifacts.lessonBlueprint.title = "openai contaminated lesson";
        },
      });
      assert.strictEqual(result.report.status, CERTIFICATION_STATUSES.FAIL);
      assert(result.report.errors.some((entry) => entry.includes("Provider contamination scan")));
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
        mutateContext(context) {
          context.telemetry = {};
          context.executionResult.mission.telemetry = {};
        },
      });
      assert.strictEqual(result.report.status, CERTIFICATION_STATUSES.FAIL);
      assert(result.report.errors.some((entry) => entry.includes("Telemetry stored")));
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
      });
      assert(fs.existsSync(result.paths.reportPath));
      assert(fs.existsSync(result.paths.summaryPath));
      const stored = JSON.parse(fs.readFileSync(result.paths.reportPath, "utf8"));
      assert.strictEqual(stored.certificationRunId, result.report.certificationRunId);
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createHarness();
    try {
      const result = await harness.service.certify({
        apiBaseUrl: harness.apiBaseUrl,
      });
      assert(result.summaryText.includes("YIMMA OS CERTIFICATION PASS"));
      assert(result.summaryText.includes("Execution Mode: local_contract_validation"));
      assert(result.summaryText.includes("Quality Status: prototype"));
      assert(result.summaryText.includes("Publication Status: NOT_REVIEWED"));
      assert(result.summaryText.includes("Latest Review Decision: n/a"));
    } finally {
      await harness.close();
    }
  });
}

module.exports = {
  runYimmaCertificationTests,
};

if (require.main === module) {
  runYimmaCertificationTests()
    .then(() => {
      console.log("Yimma certification tests PASS");
    })
    .catch((error) => {
      console.error("Yimma certification tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
