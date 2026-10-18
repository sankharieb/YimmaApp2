"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");

const { createHumanReviewService } = require("../../lib/human-review/humanReviewService");
const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");

async function createHarness() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-human-review-"));
  const missionRuntimeService = createMissionRuntimeService({
    dataRoot: path.join(tempRoot, "mission-runtime"),
    providerManagerService: createProviderManagerService({
      dataRoot: path.join(tempRoot, "provider-manager"),
    }),
    providerAdapterInterface: createProviderAdapterInterface({
      dataRoot: path.join(tempRoot, "provider-adapters"),
    }),
  });
  process.env.ADAPTER_OVERRIDE = "local_mock";
  const created = missionRuntimeService.createMission({
    childId: "marcus_demo",
    requestedSkill: "brush_hair",
    requestedBy: "caregiver",
    metadata: { source: "human_review_test" },
  });
  missionRuntimeService.queueMission(created.missionId, { priority: 1 });
  const pipelineRun = missionRuntimeService.runPipeline(created.missionId, {});
  const planning = missionRuntimeService.runProviderPlanning(
    created.missionId,
    pipelineRun.pipelineResult.artifacts.renderPlan,
    pipelineRun.pipelineResult.artifacts.renderRequest,
    {}
  );
  await missionRuntimeService.executeProviderPlan(
    created.missionId,
    planning.providerExecutionPlan,
    pipelineRun.pipelineResult.artifacts.renderRequest,
    {}
  );
  const mission = missionRuntimeService.getMission(created.missionId);
  const service = createHumanReviewService({
    missionRuntimeService,
    dataRoot: path.join(tempRoot, "human-review", "reviews"),
  });
  return {
    tempRoot,
    missionRuntimeService,
    humanReviewService: service,
    mission,
    providerExecutionResultId: mission.metadata.providerExecutionResultId,
  };
}

async function runHumanReviewTests() {
  const harness = await createHarness();
  const service = harness.humanReviewService;

  const prototypeApproval = service.approveAsset({
    missionId: harness.mission.missionId,
    providerExecutionResultId: harness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["approved_for_prototype"],
    notes: "Prototype looks usable for internal review.",
  });
  assert.strictEqual(prototypeApproval.decision, "APPROVED");
  assert.strictEqual(prototypeApproval.officialAssetEligible, false);
  assert.strictEqual(prototypeApproval.publicationStatus, "PROTOTYPE_ONLY");

  const productionApproval = service.approveAsset({
    missionId: harness.mission.missionId,
    providerExecutionResultId: harness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["approved_for_production"],
    notes: "Approving for production.",
  });
  assert.strictEqual(productionApproval.reviewId, prototypeApproval.reviewId);
  assert.strictEqual(productionApproval.officialAssetEligible, true);
  assert.strictEqual(productionApproval.publicationStatus, "PRODUCTION_APPROVED");
  assert.strictEqual(productionApproval.decisionHistory.length, 1);

  const latest = service.getLatestReviewForMission(harness.mission.missionId);
  assert.strictEqual(latest.reviewId, productionApproval.reviewId);

  const rejected = service.rejectAsset({
    missionId: harness.mission.missionId,
    providerExecutionResultId: harness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["mascot_identity_drift", "quality_below_target"],
  });
  assert.strictEqual(rejected.officialAssetEligible, false);
  assert.strictEqual(rejected.publicationStatus, "REJECTED");

  const regen = service.requestRegeneration({
    missionId: harness.mission.missionId,
    providerExecutionResultId: harness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["teaching_action_unclear"],
  });
  assert.strictEqual(regen.publicationStatus, "REGENERATION_REQUESTED");

  const upgrade = service.requireProviderUpgrade({
    missionId: harness.mission.missionId,
    providerExecutionResultId: harness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["provider_quality_insufficient"],
  });
  assert.strictEqual(upgrade.publicationStatus, "PROVIDER_UPGRADE_REQUIRED");

  assert.throws(
    () =>
      service.rejectAsset({
        missionId: harness.mission.missionId,
        providerExecutionResultId: harness.providerExecutionResultId,
        reviewerId: "michel_local",
        reviewerRole: "developer",
        reasons: [],
      }),
    /requires at least one review reason/
  );

  assert.throws(
    () =>
      service.approveAsset({
        missionId: harness.mission.missionId,
        providerExecutionResultId: harness.providerExecutionResultId,
        reviewerId: "michel_local",
        reviewerRole: "developer",
        reasons: [],
      }),
    /APPROVED requires approved_for_prototype or approved_for_production/
  );

  const list = service.listReviews({ missionId: harness.mission.missionId });
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].reviewId, upgrade.reviewId);

  const explanation = service.explainReview(upgrade.reviewId);
  assert.strictEqual(explanation.reviewId, upgrade.reviewId);
  assert.strictEqual(explanation.publicationStatus, "PROVIDER_UPGRADE_REQUIRED");
  assert.strictEqual(
    service.getActionableReviewForMission(harness.mission.missionId).reviewId,
    upgrade.reviewId
  );

  const summary = service.buildHumanReviewSummary(upgrade);
  assert.deepStrictEqual(summary, {
    reviewed: true,
    reviewId: upgrade.reviewId,
    decision: "PROVIDER_UPGRADE_REQUIRED",
    reasons: ["provider_quality_insufficient"],
    officialAssetEligible: false,
    publicationStatus: "PROVIDER_UPGRADE_REQUIRED",
  });

  const unreviewed = service.buildHumanReviewSummary(null);
  assert.deepStrictEqual(unreviewed, {
    reviewed: false,
    officialAssetEligible: false,
    publicationStatus: "NOT_REVIEWED",
  });

  const secondHarness = await createHarness();
  secondHarness.humanReviewService.approveAsset({
    missionId: secondHarness.mission.missionId,
    providerExecutionResultId: secondHarness.providerExecutionResultId,
    reviewerId: "michel_local",
    reviewerRole: "developer",
    reasons: ["approved_for_prototype"],
  });
  assert.strictEqual(
    secondHarness.humanReviewService.getActionableReviewForMission(secondHarness.mission.missionId),
    null
  );
}

module.exports = {
  runHumanReviewTests,
};

if (require.main === module) {
  runHumanReviewTests()
    .then(() => {
      console.log("Human Review tests PASS");
    })
    .catch((error) => {
      console.error("Human Review tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
