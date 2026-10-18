"use strict";

const API_URL = process.env.YIMMA_OS_API_URL || "http://127.0.0.1:3002";

async function requestJson(pathname, options = {}) {
  const response = await fetch(`${API_URL}${pathname}`, {
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  let body;
  try {
    body = await response.json();
  } catch (error) {
    throw new Error(`Failed to parse JSON for ${pathname}: ${error.message}`);
  }

  if (!response.ok) {
    throw new Error(`${pathname} failed with HTTP ${response.status}: ${JSON.stringify(body)}`);
  }
  if (body.ok !== true) {
    throw new Error(`${pathname} returned ok !== true: ${JSON.stringify(body)}`);
  }
  return body.data;
}

async function runSmokeTest() {
  const adapterOverride = String(process.env.ADAPTER_OVERRIDE || "").trim().toLowerCase();
  const expectedExecutionMode =
    adapterOverride === "openai_scene_image"
      ? "openai_scene_image_v1"
      : adapterOverride === "openai_image"
        ? "openai_image_v1"
        : "local_contract_validation";
  const health = await requestJson("/health");
  if (health.status !== "ok") {
    throw new Error(`Health check returned unexpected status: ${health.status}`);
  }

  const created = await requestJson("/missions", {
    method: "POST",
    body: JSON.stringify({
      childId: "marcus_demo",
      requestedSkill: "brush_hair",
      requestedBy: "caregiver",
      priority: 1,
      metadata: {
        source: "smoke_test",
      },
    }),
  });

  if (created.status !== "QUEUED") {
    throw new Error(`Expected created mission to be QUEUED, received ${created.status}`);
  }

  const runResult = await requestJson(`/missions/${created.missionId}/run`, {
    method: "POST",
    body: JSON.stringify({}),
  });

  if (runResult.status !== "COMPLETED") {
    throw new Error(`Expected run mission to be COMPLETED, received ${runResult.status}`);
  }
  if (typeof runResult.artifactCount !== "number" || runResult.artifactCount < 12) {
    throw new Error(`Expected artifactCount >= 12, received ${runResult.artifactCount}`);
  }
  if (runResult.executionMode !== expectedExecutionMode) {
    throw new Error(`Expected executionMode ${expectedExecutionMode}, received ${runResult.executionMode}`);
  }

  const mission = await requestJson(`/missions/${created.missionId}`);
  if (mission.status !== "COMPLETED") {
    throw new Error(`Mission retrieval returned unexpected status: ${mission.status}`);
  }

  const timeline = await requestJson(`/missions/${created.missionId}/timeline`);
  if (!Array.isArray(timeline.timeline) || timeline.timeline.length === 0) {
    throw new Error("Mission timeline was missing or empty");
  }

  const explain = await requestJson(`/missions/${created.missionId}/explain`);
  if (!explain.explainability) {
    throw new Error("Mission explainability payload missing");
  }

  const list = await requestJson("/missions");
  if (!Array.isArray(list.missions) || !list.missions.some((entry) => entry.missionId === created.missionId)) {
    throw new Error("Mission list did not include the created mission");
  }

  const inspect = await requestJson(`/missions/${created.missionId}/inspect`);
  if (!inspect.qualityAssessment) {
    throw new Error("Expected inspect endpoint to include qualityAssessment");
  }
  if (adapterOverride === "local_mock") {
    if (inspect.generatedImage?.available !== false) {
      throw new Error("Expected local mock inspect to report no generated image");
    }
    if (inspect.qualityAssessment.qualityStatus !== "prototype") {
      throw new Error(`Expected local mock qualityStatus prototype, received ${inspect.qualityAssessment.qualityStatus}`);
    }
  } else {
    if (inspect.generatedImage?.available !== true) {
      throw new Error("Expected generated image to be available on inspect endpoint");
    }
    if (adapterOverride === "openai_scene_image") {
      if (inspect.generatedImage?.kind !== "scene_image") {
        throw new Error(`Expected scene generated image kind scene_image, received ${inspect.generatedImage?.kind}`);
      }
      if (inspect.generatedImage?.containsMascotReference !== true) {
        throw new Error("Expected scene generated image to include mascot reference");
      }
      if (inspect.providerExecutionDiagnostics?.executionMode !== "openai_scene_image_v1") {
        throw new Error(
          `Expected providerExecutionDiagnostics.executionMode openai_scene_image_v1, received ${inspect.providerExecutionDiagnostics?.executionMode}`
        );
      }
    }
  }

  console.log("YIMMA OS API SMOKE TEST PASS");
  console.log(`Mission ID: ${created.missionId}`);
  console.log(`Status: ${runResult.status}`);
  console.log(`Artifact Count: ${runResult.artifactCount}`);
  console.log(`Execution Mode: ${runResult.executionMode}`);
  console.log(`Quality Status: ${inspect.qualityAssessment.qualityStatus}`);
  console.log(`Provider Quality Tier: ${inspect.qualityAssessment.providerQualityTier}`);
  console.log(`Requires Human Review: ${String(inspect.qualityAssessment.requiresHumanReview)}`);
  console.log(`Recommended Action: ${inspect.qualityAssessment.recommendedAction}`);
  if (inspect.generatedImage?.available === true) {
    console.log(`Generated Image Kind: ${inspect.generatedImage.kind || "unknown"}`);
    console.log(`Contains Mascot Reference: ${String(inspect.generatedImage.containsMascotReference === true)}`);
    console.log(`Provider Execution Mode: ${inspect.generatedImage.providerExecutionMode || "unknown"}`);
  }
}

runSmokeTest().catch((error) => {
  console.error("YIMMA OS API SMOKE TEST FAIL");
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
