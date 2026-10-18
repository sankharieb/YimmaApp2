"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { buildYimmaLedTeachingEpisode, validateYimmaLedTeachingEpisode, NARRATION_SOURCE, NARRATION_VERSION } = require("../../lib/instructional-models/yimmaLedTeachingEpisode");
const { createPipelineOrchestrator } = require("../../lib/yimma-os/pipelineOrchestrator");
const { buildSceneImagePrompt } = require("../../lib/provider-adapters/openai/openaiRequestTranslator");

function run() {
  const episode = validateYimmaLedTeachingEpisode(buildYimmaLedTeachingEpisode({ targetSkillId: "brush_hair" }));
  assert.deepStrictEqual(episode.beats.map((beat) => beat.beatId), ["INTRODUCE", "PICK_UP", "PLACE", "BRUSH", "CHECK", "CELEBRATE"]);
  assert.deepStrictEqual(episode.beats.map((beat) => beat.narration), ["This is my hairbrush!", "Let's pick it up.", "Put the brush up here.", "Brush down... nice and gentle.", "Let's look in the mirror.", "All done! Great job!"]);
  assert.strictEqual(episode.narrationSource, NARRATION_SOURCE);
  assert.strictEqual(episode.narrationVersion, NARRATION_VERSION);
  assert.strictEqual(episode.helperRequired, false);
  assert.strictEqual(episode.learnerOnScreenRequired, false);
  assert.strictEqual(buildYimmaLedTeachingEpisode({ targetSkillId: "recognize_hairbrush" }), null);

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-led-episode-"));
  const orchestrator = createPipelineOrchestrator({ dataRoot: path.join(tempRoot, "pipeline-runs"), pipelineContext: { childId: "assigned_child", requestedSkill: "brush_hair" } });
  const result = orchestrator.runPipeline({ runId: "yimma_led_contract" });
  assert.strictEqual(result.artifacts.lessonBlueprint.lessonStructure.scenePlans.length, 5, "Knowledge Graph learning subskills remain independent");
  assert.strictEqual(result.artifacts.renderRequest.childId, "assigned_child");
  assert.strictEqual(result.artifacts.renderRequest.sceneRequests.length, 6);
  assert(result.artifacts.renderRequest.sceneRequests.every((scene) => scene.learnerVisualIdentity == null && scene.learnerOnScreenRequired === false));
  assert.strictEqual(result.artifacts.learningEpisodeTimeline.scenes.length, 6);
  assert(result.artifacts.learningEpisodeTimeline.scenes.every((scene) => scene.participants.length === 1 && scene.participants[0].participantId === "yimma"));

  const scene = result.artifacts.renderRequest.sceneRequests[3];
  const prompt = buildSceneImagePrompt({ ...result.artifacts.renderRequest, sceneRequests: [scene] }, { reference: { selectedReferences: [{ id: "canonical_yimma_canonical_identity_sheet_v1", role: "CANONICAL_IDENTITY" }] } });
  assert(prompt.includes("Yimma is the only teaching character"));
  assert(prompt.includes("Do not add a child, learner avatar, helper"));
  assert(prompt.includes("do not embed text"));
  assert(!prompt.includes("LEARNER CANONICAL CONTINUITY"));
  console.log("YIMMA-led teaching episode tests PASS");
}

if (require.main === module) run();
module.exports = { run };
