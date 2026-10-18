"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { canonicalizeCaregiverLessonRequest, createProductionLesson } = require("../../lib/yimma-os/createLessonFlow");
const {
  buildDefaultLearnerVisualIdentityContract,
  resolveLearnerVisualIdentityContract,
  validateLearnerVisualIdentityContract,
} = require("../../lib/learner-identity/learnerVisualIdentityContract");

function buildSceneOutputs() {
  return [6, 2, 1, 5, 4, 3].map((sceneOrder) => ({
    sceneId: `brush_hair_scene_${sceneOrder}`,
    sceneOrder,
    data: Buffer.from(`scene-${sceneOrder}`).toString("base64"),
    narration: {
      narratorIdentity: "yimma",
      text: `authoritative-scene-${sceneOrder}`,
      language: "en-US",
      source: "brush_hair_teaching_purpose_v1",
      delivery: { rate: 0.88, pitch: 1 },
    },
  }));
}

function buildTimeline() {
  return {
    scenes: Array.from({ length: 6 }, (_, index) => ({
      sceneId: `brush_hair_scene_${index + 1}`,
      order: index + 1,
      narration: { text: `timeline-authoritative-${index + 1}` },
    })),
  };
}

async function runCreateLessonFlowTests() {
  assert.strictEqual(canonicalizeCaregiverLessonRequest("Teach my child how to brush hair."), "brush_hair");
  assert.strictEqual(canonicalizeCaregiverLessonRequest("Make a bedtime video."), null);

  let createCalls = 0;
  const calls = [];
  const client = {
    async createMission(input) {
      createCalls += 1;
      calls.push(["create", input]);
      return { missionId: "mission_phase_2_7", status: "QUEUED" };
    },
    async runMission(missionId) {
      calls.push(["run", missionId]);
      return { missionId, status: "COMPLETED" };
    },
    async inspectMission(missionId) {
      calls.push(["inspect", missionId]);
      return { missionId, sceneOutputs: buildSceneOutputs(), learningEpisodeTimeline: buildTimeline() };
    },
  };
  const result = await createProductionLesson(
    { childId: "selected_child_42", requestText: "Teach my child how to brush hair.", requestedBy: "caregiver" },
    client
  );
  assert.strictEqual(result.requestedSkill, "brush_hair");
  assert.deepStrictEqual(result.sceneOutputs.map((entry) => entry.sceneOrder), [1, 2, 3, 4, 5, 6]);
  assert.deepStrictEqual(
    result.sceneOutputs.map((entry) => entry.narration.text),
    [1, 2, 3, 4, 5, 6].map((sceneOrder) => `authoritative-scene-${sceneOrder}`)
  );
  assert.deepStrictEqual(calls.map((entry) => entry[0]), ["create", "run", "inspect"]);
  assert.deepStrictEqual(calls[0][1], {
    childId: "selected_child_42",
    requestedSkill: "brush_hair",
    requestedBy: "caregiver",
    learnerVisualIdentity: buildDefaultLearnerVisualIdentityContract("selected_child_42"),
    metadata: { source: "caregiver_create_lesson" },
  });
  assert.strictEqual(
    result.learnerVisualIdentity.canonicalLearnerAssetId,
    "learner_generic_stylized_child_v1"
  );
  const roundTrippedIdentity = JSON.parse(JSON.stringify(result.learnerVisualIdentity));
  assert.deepStrictEqual(
    validateLearnerVisualIdentityContract(roundTrippedIdentity, "selected_child_42"),
    result.learnerVisualIdentity
  );
  assert.deepStrictEqual(
    resolveLearnerVisualIdentityContract({
      childId: "selected_child_42",
      learnerVisualIdentity: null,
    }),
    buildDefaultLearnerVisualIdentityContract("selected_child_42")
  );
  assert.strictEqual(
    result.learnerVisualIdentity.canonicalLearnerSha256,
    "5a03a5666a333499ff9adb8d99ea0733356e3d824526030a7276bff62baa55cc"
  );
  assert.throws(
    () => validateLearnerVisualIdentityContract("invalid", "selected_child_42", "test-string"),
    (error) =>
      error.message === "learnerVisualIdentity must be a plain object" &&
      error.details?.boundary === "test-string" &&
      error.details?.valueType === "string" &&
      error.details?.isArray === false
  );
  assert.throws(
    () => validateLearnerVisualIdentityContract([], "selected_child_42", "test-array"),
    (error) =>
      error.message === "learnerVisualIdentity must be a plain object" &&
      error.details?.boundary === "test-array" &&
      error.details?.isArray === true
  );
  assert.throws(
    () => validateLearnerVisualIdentityContract(
      buildDefaultLearnerVisualIdentityContract("different_child"),
      "selected_child_42"
    ),
    /learnerVisualIdentity\.childId must match mission\.childId/
  );
  const profileFacts = {
    childId: "selected_child_42",
    displayName: "A name that must not influence appearance",
    diagnoses: ["clinical data must not influence appearance"],
  };
  assert.deepStrictEqual(
    buildDefaultLearnerVisualIdentityContract(profileFacts.childId),
    buildDefaultLearnerVisualIdentityContract("selected_child_42"),
    "default visual identity must depend only on childId, never name or clinical data"
  );

  await assert.rejects(
    () => createProductionLesson({ childId: "", requestText: "brush hair" }, client),
    /Select or create a child profile/
  );
  await assert.rejects(
    () => createProductionLesson({ childId: "selected_child_42", requestText: "teach swimming" }, client),
    /supports brush-hair requests only/
  );
  assert.strictEqual(createCalls, 1, "invalid requests must fail before mission creation");

  await assert.rejects(
    () => createProductionLesson(
      { childId: "selected_child_42", requestText: "brush hair" },
      { ...client, createMission: async () => { throw new Error("Cannot reach YIMMA OS API."); } }
    ),
    /Cannot reach YIMMA OS API/
  );
  await assert.rejects(
    () => createProductionLesson(
      { childId: "selected_child_42", requestText: "brush hair" },
      { ...client, runMission: async () => ({ status: "FAILED" }) }
    ),
    /did not complete \(FAILED\)/
  );

  const projectRoot = path.resolve(__dirname, "../..");
  const activeComponent = fs.readFileSync(path.join(projectRoot, "components/caregiver/ProductionLessonCreator.tsx"), "utf8");
  const boundary = fs.readFileSync(path.join(projectRoot, "lib/yimma-os/createLessonFlow.js"), "utf8");
  const activeSources = `${activeComponent}\n${boundary}`;
  for (const forbidden of [
    "generationJobOrchestrator",
    "generationServiceClient",
    "sceneGenerationQueue",
    "openaiImageExecutionClient",
    "missionBrainTemplates",
    "3001",
    "Scene 2",
  ]) {
    assert.strictEqual(activeSources.includes(forbidden), false, `${forbidden} reached active Create Lesson source`);
  }
  assert(activeComponent.includes("createMission"));
  assert(activeComponent.includes("runMission"));
  assert(activeComponent.includes("inspectMission"));
  assert(activeComponent.includes("activeScene.narration?.text"));
  assert(activeComponent.includes("createYimmaCartoonPlaybackController"));
  assert(activeComponent.includes("playbackControllerRef.current?.replay"));
  assert(activeComponent.includes('phase === "ready"'));
  for (const duplicateNarration of [
    "First, find your hairbrush.",
    "Brush the front of your hair.",
    "Now brush one side.",
    "Brush the other side.",
    "Check your hair in the mirror.",
  ]) {
    assert.strictEqual(activeComponent.includes(duplicateNarration), false);
  }
}

module.exports = { runCreateLessonFlowTests };

if (require.main === module) {
  runCreateLessonFlowTests()
    .then(() => console.log("Create Lesson production flow tests PASS"))
    .catch((error) => {
      console.error("Create Lesson production flow tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
