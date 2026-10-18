"use strict";

const {
  resolveLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

function canonicalizeCaregiverLessonRequest(requestText) {
  const normalized = String(requestText || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (/\bbrush(?:ing)? (?:my |your |the |their |child s )?hair\b/.test(normalized)) {
    return "brush_hair";
  }

  return null;
}

function requireClientFunction(client, name) {
  if (!client || typeof client[name] !== "function") {
    throw new Error(`Create Lesson production client is missing ${name}().`);
  }
  return client[name];
}

async function createProductionLesson(input, client, callbacks = {}) {
  const childId = String(input?.childId || "").trim();
  if (!childId) {
    throw new Error("Select or create a child profile before generating a lesson.");
  }

  const requestedSkill = canonicalizeCaregiverLessonRequest(input?.requestText);
  if (!requestedSkill) {
    throw new Error("Create Lesson currently supports brush-hair requests only.");
  }

  const createMission = requireClientFunction(client, "createMission");
  const runMission = requireClientFunction(client, "runMission");
  const inspectMission = requireClientFunction(client, "inspectMission");
  const onPhase = typeof callbacks.onPhase === "function" ? callbacks.onPhase : () => {};
  const learnerVisualIdentity = resolveLearnerVisualIdentityContract({
    childId,
    learnerVisualIdentity: input?.learnerVisualIdentity,
  });

  onPhase("preparing");
  const created = await createMission({
    childId,
    requestedSkill,
    requestedBy: String(input?.requestedBy || "caregiver").trim() || "caregiver",
    learnerVisualIdentity,
    metadata: {
      source: "caregiver_create_lesson",
    },
  });

  if (!created?.missionId) {
    throw new Error("The lesson mission could not be created.");
  }

  onPhase("generating");
  const runResult = await runMission(created.missionId);
  if (runResult?.status !== "COMPLETED") {
    throw new Error(`Lesson generation did not complete${runResult?.status ? ` (${runResult.status})` : ""}.`);
  }

  const inspector = await inspectMission(created.missionId);
  const unorderedSceneOutputs = Array.isArray(inspector?.sceneOutputs)
    ? inspector.sceneOutputs.slice().sort((left, right) => left.sceneOrder - right.sceneOrder)
    : [];
  const timelineScenes = Array.isArray(inspector?.learningEpisodeTimeline?.scenes)
    ? inspector.learningEpisodeTimeline.scenes
    : [];
  const outputsBySceneId = new Map(unorderedSceneOutputs.map((scene) => [scene.sceneId, scene]));
  const sceneOutputs = timelineScenes.length > 0
    ? timelineScenes.map((scene) => outputsBySceneId.get(scene.sceneId)).filter(Boolean)
    : unorderedSceneOutputs;

  if (sceneOutputs.length === 0) {
    throw new Error("The production lesson completed without scene images.");
  }

  return {
    missionId: created.missionId,
    requestedSkill,
    learnerVisualIdentity,
    runResult,
    inspector,
    learningEpisodeTimeline: inspector.learningEpisodeTimeline || null,
    sceneOutputs,
  };
}

module.exports = {
  canonicalizeCaregiverLessonRequest,
  createProductionLesson,
};
