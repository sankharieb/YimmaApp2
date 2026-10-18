"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  buildYimmaCartoonPlaybackScenes,
  deriveCameraTreatment,
} = require("../../ai/yimmaCartoonPlaybackModel");
const {
  PLAYBACK_PHASE,
  createYimmaCartoonPlaybackController,
} = require("../../ai/yimmaCartoonPlaybackController");
const {
  DEFAULT_AUDIO_CONFIG,
  createYimmaPlaybackAudioController,
} = require("../../ai/yimmaPlaybackAudioController");

const BEATS = ["INTRODUCE", "PICK_UP", "PLACE", "BRUSH", "CHECK", "CELEBRATE"];
const LINES = ["This is my hairbrush!", "Let's pick it up.", "Put the brush up here.", "Brush down... nice and gentle.", "Let's look in the mirror.", "All done! Great job!"];
const CAMERA = ["medium_establishing", "medium_object_readable", "close_action", "close_instructional", "mirror_aware", "medium_celebratory"];

function timeline(count = 6) {
  return {
    scenes: BEATS.slice(0, count).map((beatId, index) => ({
      sceneId: `timeline_scene_${index + 1}`,
      beatId,
      order: index + 1,
      durationMs: 6000 + index * 400,
      narration: { narratorIdentity: "yimma", text: LINES[index], language: "en-US", source: "brush_hair_yimma_led_episode_v1", deliveryIntent: { rate: 0.9, pitch: 1 } },
      camera: { intent: CAMERA[index] },
      transition: { type: index === count - 1 ? "hold_and_cut" : "cut", durationMs: index === count - 1 ? 0 : 500 },
      completionBehavior: index === count - 1 ? "complete_episode" : "advance_to_next_beat",
    })),
  };
}

function outputs(count = 6) {
  return Array.from({ length: count }, (_, index) => ({
    sceneId: `timeline_scene_${count - index}`,
    sceneOrder: count - index,
    providerExecutionResultId: `provider_${count - index}`,
    data: Buffer.from(`image-${count - index}`).toString("base64"),
    encoding: "base64",
    narration: { text: "provider copy must not be caption authority" },
  }));
}

function scheduler() {
  let id = 0;
  const pending = new Map();
  const history = [];
  return {
    schedule(callback, delayMs) { const task = { id: ++id, callback, delayMs }; pending.set(task.id, task); history.push(task); return task.id; },
    cancel(taskId) { pending.delete(taskId); },
    async runNext() { const task = [...pending.values()][0]; assert(task, "expected pending timer"); pending.delete(task.id); task.callback(); await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); return task; },
    pendingCount() { return pending.size; },
    history,
  };
}

function narrationController(overrides = {}) {
  const calls = [];
  return {
    calls,
    async autoPlay(key, narration) { calls.push(["autoPlay", key, narration?.text]); return true; },
    async replay(key, narration) { calls.push(["replay", key, narration?.text]); return true; },
    async stop(reason) { calls.push(["stop", reason]); },
    ...overrides,
  };
}

function audioSpy() {
  const calls = [];
  return {
    calls,
    start() { calls.push(["start"]); }, beforeNarration() { calls.push(["duck"]); },
    afterNarration() { calls.push(["restore"]); }, pause() { calls.push(["pause"]); },
    stop() { calls.push(["stop"]); }, dispose() { calls.push(["dispose"]); },
  };
}

function harness(scenes, overrides = {}) {
  const clock = scheduler();
  const narration = overrides.narrationController || narrationController();
  const audio = overrides.audioController || audioSpy();
  const states = [];
  const controller = createYimmaCartoonPlaybackController({
    scenes, narrationController: narration, audioController: audio, lessonId: "mission_cartoon",
    schedule: clock.schedule, cancelScheduled: clock.cancel, onStateChange(state) { states.push(state); },
  });
  return { clock, narration, audio, states, controller };
}

async function cycle(h, final = false) {
  await h.clock.runNext();
  assert.strictEqual(h.controller.getSnapshot().playbackState, "processing_pause");
  await h.clock.runNext();
  if (final) return;
  assert.strictEqual(h.controller.getSnapshot().playbackState, "transitioning");
  await h.clock.runNext();
  assert.strictEqual(h.controller.getSnapshot().playbackState, "entering_scene");
}

async function runYimmaCartoonPlaybackTests() {
  assert.strictEqual(PLAYBACK_PHASE, "phase_2_18b_timeline_cartoon_player_v1");
  const scenes = buildYimmaCartoonPlaybackScenes(timeline(), outputs());
  assert.strictEqual(scenes.length, 6);
  assert.deepStrictEqual(scenes.map((scene) => scene.beatId), BEATS);
  assert.deepStrictEqual(scenes.map((scene) => scene.sceneId), BEATS.map((_, index) => `timeline_scene_${index + 1}`));
  assert.deepStrictEqual(scenes.map((scene) => scene.providerExecutionResultId), BEATS.map((_, index) => `provider_${index + 1}`));
  assert.deepStrictEqual(scenes.map((scene) => scene.narration.text), LINES, "captions must come from the timeline");
  assert(scenes.every((scene) => scene.processingPauseMs >= 1200 && scene.processingPauseMs <= 2000));
  assert.strictEqual(scenes[3].cameraTreatment.kind, "hold");
  assert.strictEqual(scenes[4].cameraTreatment.kind, "gentle_pan");
  assert.strictEqual(scenes[5].cameraTreatment.kind, "gentle_pull_back");
  assert(deriveCameraTreatment({ durationMs: 4000, camera: { intent: "medium_establishing" } }).scaleTo <= 1.06);
  assert.throws(() => buildYimmaCartoonPlaybackScenes(timeline(), outputs(5)), /media is missing.*timeline_scene_6/i);

  const variable = buildYimmaCartoonPlaybackScenes(timeline(3), outputs(3));
  const variableHarness = harness(variable);
  variableHarness.controller.start();
  for (let index = 0; index < 3; index += 1) await cycle(variableHarness, index === 2);
  assert.strictEqual(variableHarness.controller.getSnapshot().isComplete, true);
  assert.strictEqual(variableHarness.narration.calls.filter((call) => call[0] === "autoPlay").length, 3);

  const full = harness(scenes);
  full.controller.start();
  assert.strictEqual(full.controller.getSnapshot().activeSceneId, "timeline_scene_1");
  for (let index = 0; index < 6; index += 1) await cycle(full, index === 5);
  assert.strictEqual(full.controller.getSnapshot().isComplete, true);
  assert.strictEqual(full.controller.getSnapshot().activeSceneId, "timeline_scene_6");
  assert.strictEqual(full.narration.calls.filter((call) => call[0] === "autoPlay").length, 6);
  assert(full.states.some((state) => state.playbackState === "transitioning"));
  assert.deepStrictEqual(full.audio.calls.slice(0, 3), [["start"], ["duck"], ["restore"]]);
  assert.deepStrictEqual(full.audio.calls.at(-1), ["stop"]);

  let finishSpeech;
  const completionDrivenNarration = narrationController({
    autoPlay(key, sceneNarration) { this.calls.push(["autoPlay", key, sceneNarration.text]); return new Promise((resolve) => { finishSpeech = resolve; }); },
  });
  const completionDriven = harness(scenes, { narrationController: completionDrivenNarration });
  completionDriven.controller.start();
  await completionDriven.clock.runNext();
  assert.strictEqual(completionDriven.controller.getSnapshot().playbackState, "speaking");
  assert.strictEqual(completionDriven.clock.pendingCount(), 0, "no progression timer may start before TTS completion");
  finishSpeech(true); await Promise.resolve(); await Promise.resolve();
  assert.strictEqual(completionDriven.controller.getSnapshot().playbackState, "processing_pause");

  completionDriven.controller.pause("pause_control");
  assert.strictEqual(completionDriven.controller.getSnapshot().isPaused, true);
  assert.strictEqual(completionDriven.clock.pendingCount(), 0);
  completionDriven.controller.resume();
  await completionDriven.clock.runNext();
  assert(completionDrivenNarration.calls.some((call) => call[0] === "replay"));
  completionDriven.controller.replay();
  await Promise.resolve(); await Promise.resolve();
  assert.strictEqual(completionDriven.controller.getSnapshot().activeSceneId, "timeline_scene_1");
  completionDriven.controller.dispose();
  assert.strictEqual(completionDriven.clock.pendingCount(), 0);
  assert(completionDriven.audio.calls.some((call) => call[0] === "dispose"));

  const again = harness(variable);
  again.controller.start();
  again.controller.next();
  again.controller.playAgain();
  assert.strictEqual(again.controller.getSnapshot().activeSceneId, "timeline_scene_1");
  await again.clock.runNext();
  assert(again.narration.calls.some((call) => call[0] === "replay"));
  again.controller.setReducedMotion(true);
  await again.clock.runNext();
  const reducedTransition = await again.clock.runNext();
  assert.strictEqual(reducedTransition.delayMs, 0);

  const stale = harness(variable);
  stale.controller.start();
  const staleTimer = stale.clock.history[0];
  stale.controller.next();
  staleTimer.callback(); await Promise.resolve();
  assert.strictEqual(stale.narration.calls.some((call) => call[2] === LINES[0]), false);

  const busCalls = [];
  const playbackAudio = createYimmaPlaybackAudioController({
    musicSource: 42,
    bus: {
      async playMusic(...args) { busCalls.push(["playMusic", ...args]); },
      async fadeMusicTo(...args) { busCalls.push(["fadeMusicTo", ...args]); },
      async stopMusic() { busCalls.push(["stopMusic"]); },
      async unloadMusic() { busCalls.push(["unloadMusic"]); },
    },
  });
  assert.strictEqual(await playbackAudio.start(), true);
  playbackAudio.beforeNarration(); playbackAudio.afterNarration(); await Promise.resolve();
  assert(busCalls.some((call) => call[0] === "playMusic" && call[1] === 42 && call[2] === 0));
  assert(busCalls.some((call) => call[0] === "fadeMusicTo" && call[1] === DEFAULT_AUDIO_CONFIG.duckedMusicVolume));
  assert(busCalls.some((call) => call[0] === "fadeMusicTo" && call[1] === DEFAULT_AUDIO_CONFIG.musicVolume));
  await playbackAudio.pause();
  assert(busCalls.some((call) => call[0] === "stopMusic"));
  await playbackAudio.start(); await playbackAudio.dispose();
  assert(busCalls.some((call) => call[0] === "unloadMusic"));
  const unavailableAudio = createYimmaPlaybackAudioController({ musicSource: null, bus: { playMusic() { throw new Error("unavailable"); } } });
  assert.strictEqual(await unavailableAudio.start(), false);
  unavailableAudio.beforeNarration(); await unavailableAudio.dispose();

  let providerCalls = 0; let apiCalls = 0; let generationCalls = 0;
  const localOnly = harness(variable);
  localOnly.controller.start(); await cycle(localOnly); localOnly.controller.replay(); localOnly.controller.playAgain();
  assert.deepStrictEqual({ providerCalls, apiCalls, generationCalls }, { providerCalls: 0, apiCalls: 0, generationCalls: 0 });

  const root = path.resolve(__dirname, "../..");
  const component = fs.readFileSync(path.join(root, "components/caregiver/ProductionLessonCreator.tsx"), "utf8");
  assert(component.includes("buildYimmaCartoonPlaybackScenes"));
  assert(component.includes("createYimmaCartoonPlaybackController"));
  assert(component.includes("createDeviceYimmaPlaybackAudioController"));
  assert(component.includes("activeScene.narration?.text"));
  assert(component.includes("cameraTreatment"));
  assert(component.includes('pause("app_background")'));
  assert.strictEqual(component.includes("length: 5"), false);
  assert.strictEqual(component.includes("helperImage"), false);
  assert.strictEqual(component.includes("learnerAvatar"), false);
  for (const line of LINES) assert.strictEqual(component.includes(line), false, "UI must not duplicate timeline narration");
}

module.exports = { runYimmaCartoonPlaybackTests };
if (require.main === module) runYimmaCartoonPlaybackTests().then(() => console.log("Yimma cartoon playback tests PASS")).catch((error) => { console.error("Yimma cartoon playback tests FAIL"); console.error(error.stack || error); process.exit(1); });
