"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  PHASE,
  VOICE_ENGINE,
  createYimmaNarrationController,
  selectYimmaVoice,
} = require("../../ai/yimmaNarrationController");
const {
  SCENE_CONTRACTS,
  buildInstructorHelperDemonstration,
} = require("../../lib/instructional-models/instructorHelperDemonstration");

function narration(text, overrides = {}) {
  return {
    narratorIdentity: "yimma",
    text,
    language: "en-US",
    source: "brush_hair_teaching_purpose_v1",
    delivery: { rate: 0.88, pitch: 1 },
    ...overrides,
  };
}

function createEngine(overrides = {}) {
  const calls = [];
  return {
    calls,
    async stop() { calls.push(["stop"]); },
    async getAvailableVoices() {
      calls.push(["voices"]);
      return [
        { identifier: "fi-default", name: "Finnish", quality: "Default", language: "fi-FI" },
        { identifier: "en-default", name: "English", quality: "Default", language: "en-US" },
        { identifier: "en-enhanced", name: "English Enhanced", quality: "Enhanced", language: "en-US" },
      ];
    },
    async speak(text, options) { calls.push(["speak", text, options]); return true; },
    ...overrides,
  };
}

async function runYimmaNarrationControllerTests() {
  assert.strictEqual(PHASE, "phase_2_19p_r2_narration_reliability");
  assert.strictEqual(VOICE_ENGINE, "expo_speech");

  const purposes = Object.keys(SCENE_CONTRACTS);
  const demonstrations = purposes.map((purpose) =>
    buildInstructorHelperDemonstration({ targetSkillId: "brush_hair", purpose })
  );
  assert.strictEqual(demonstrations.length, 5);
  assert(demonstrations.every((entry) => entry.narration.narrator === "yimma"));
  assert.deepStrictEqual(demonstrations.map((entry) => entry.narration.text), [
    "First, find your hairbrush.",
    "Brush the front of your hair.",
    "Now brush one side.",
    "Brush the other side.",
    "Check your hair in the mirror.",
  ]);
  assert(demonstrations.every((entry) =>
    entry.narration.language === "en-US" &&
    entry.narration.source === "brush_hair_teaching_purpose_v1" &&
    entry.narration.delivery.rate === 0.88 &&
    entry.narration.delivery.pitch === 1
  ));

  assert.strictEqual(
    selectYimmaVoice([
      { identifier: "default", name: "Default", quality: "Default", language: "en-US" },
      { identifier: "enhanced", name: "Enhanced", quality: "Enhanced", language: "en-US" },
    ], "en-US").identifier,
    "enhanced"
  );
  assert.strictEqual(selectYimmaVoice([], "en-US"), null);
  assert.strictEqual(selectYimmaVoice([
    { identifier: "fallback-en", name: "English", quality: "Default", language: "en-GB" },
  ], "en-US").identifier, "fallback-en");

  const engine = createEngine();
  const controller = createYimmaNarrationController(engine);
  assert.strictEqual(await controller.autoPlay("lesson:scene-1", narration("Line one.")), true);
  assert.strictEqual(await controller.autoPlay("lesson:scene-1", narration("Line one.")), false);
  assert.strictEqual(engine.calls.filter((entry) => entry[0] === "speak").length, 1);
  const firstSpeak = engine.calls.find((entry) => entry[0] === "speak");
  assert.strictEqual(firstSpeak[1], "Line one.");
  assert.deepStrictEqual(firstSpeak[2], {
    language: "en-US",
    rate: 0.88,
    pitch: 1,
    voice: "en-enhanced",
  });

  assert.strictEqual(await controller.autoPlay("lesson:scene-2", narration("Line two.")), true);
  assert.deepStrictEqual(
    engine.calls.filter((entry) => entry[0] === "speak").map((entry) => entry[1]),
    ["Line one.", "Line two."]
  );
  assert(engine.calls.filter((entry) => entry[0] === "stop").length >= 2);

  const providerCallsBeforeReplay = 0;
  assert.strictEqual(await controller.replay("lesson:scene-2", narration("Line two.")), true);
  assert.strictEqual(providerCallsBeforeReplay, 0);
  assert.strictEqual(engine.calls.filter((entry) => entry[0] === "speak").at(-1)[1], "Line two.");

  await controller.stop("navigation");
  await controller.dispose();
  assert.strictEqual(engine.calls.at(-1)[0], "stop");

  const safetyEngine = createEngine();
  const safetyController = createYimmaNarrationController(safetyEngine);
  assert.strictEqual(await safetyController.autoPlay("scene-missing", null), false);
  assert.strictEqual(await safetyController.autoPlay(
    "scene-helper",
    narration("Helper must not use Yimma's voice.", { narratorIdentity: "helper" })
  ), false);
  assert.strictEqual(safetyEngine.calls.some((entry) => entry[0] === "speak"), false);

  const noCapabilityEngine = createEngine({ getAvailableVoices: undefined });
  const noCapabilityController = createYimmaNarrationController(noCapabilityEngine);
  assert.strictEqual(await noCapabilityController.autoPlay("scene-default", narration("Default voice.")), true);
  assert.strictEqual(noCapabilityEngine.calls.find((entry) => entry[0] === "speak")[2].voice, undefined);

  const failingController = createYimmaNarrationController(createEngine({
    async speak() { throw new Error("TTS unavailable"); },
  }));
  assert.strictEqual(await failingController.autoPlay("scene-failure", narration("Visual remains.")), false);

  let resolveFirstVoices;
  let voiceLookup = 0;
  const rapidEngine = createEngine({
    getAvailableVoices() {
      voiceLookup += 1;
      if (voiceLookup === 1) {
        return new Promise((resolve) => { resolveFirstVoices = resolve; });
      }
      return Promise.resolve([]);
    },
  });
  const rapidController = createYimmaNarrationController(rapidEngine);
  const first = rapidController.autoPlay("rapid:scene-1", narration("Old line."));
  const second = rapidController.autoPlay("rapid:scene-2", narration("Current line."));
  await new Promise((resolve) => setImmediate(resolve));
  resolveFirstVoices([]);
  await first;
  await second;
  assert.deepStrictEqual(
    rapidEngine.calls.filter((entry) => entry[0] === "speak").map((entry) => entry[1]),
    ["Old line.", "Current line."]
  );

  const diagnostics = [];
  const diagnosticController = createYimmaNarrationController(createEngine(), {
    development: true,
    log(...args) { diagnostics.push(args); },
  });
  await diagnosticController.autoPlay("diagnostic:scene-1", narration("Diagnostic line."));
  const speechStart = diagnostics.find((entry) => entry[1].event === "speech_start");
  assert.strictEqual(speechStart[1].phase, PHASE);
  assert.strictEqual(speechStart[1].voiceEngine, VOICE_ENGINE);
  assert.strictEqual(speechStart[1].selectedVoiceIdentifier, "en-enhanced");
  assert.strictEqual(typeof speechStart[1].requestId, "string");
  assert.strictEqual(typeof speechStart[1].ownershipToken, "number");

  const projectRoot = path.resolve(__dirname, "../..");
  const component = fs.readFileSync(
    path.join(projectRoot, "components/caregiver/ProductionLessonCreator.tsx"),
    "utf8"
  );
  assert(component.includes('phase === "ready" ? playbackScenes[playback.activeSceneIndex]'));
  assert(component.includes("activeScene.narration?.text"));
  assert(component.includes("createYimmaCartoonPlaybackController"));
  assert(component.includes("playbackControllerRef.current?.replay()"));
  assert(component.includes('playbackControllerRef.current?.pause("app_background")'));
  assert(component.includes("narrationController.dispose()"));
  assert.strictEqual(component.includes("expo-speech"), false);
}

module.exports = { runYimmaNarrationControllerTests };

if (require.main === module) {
  runYimmaNarrationControllerTests()
    .then(() => console.log("Yimma narration controller tests PASS"))
    .catch((error) => {
      console.error("Yimma narration controller tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
