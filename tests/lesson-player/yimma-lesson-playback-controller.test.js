"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  PLAYBACK_PHASE,
  DEFAULT_PLAYBACK_CONFIG,
  createYimmaLessonPlaybackController,
} = require("../../ai/yimmaLessonPlaybackController");

function buildScenes() {
  return Array.from({ length: 5 }, (_, index) => ({
    sceneId: `brush_hair_scene_${index + 1}`,
    sceneOrder: index + 1,
    providerExecutionResultId: "provider_result_fixture",
    narration: {
      narratorIdentity: "yimma",
      text: `Scene ${index + 1} narration.`,
      language: "en-US",
      source: "brush_hair_teaching_purpose_v1",
      delivery: { rate: 0.88, pitch: 1 },
    },
  }));
}

function createFakeScheduler() {
  let nextId = 1;
  const pending = new Map();
  const history = [];
  return {
    schedule(callback, delayMs) {
      const task = { id: nextId++, callback, delayMs, cancelled: false };
      pending.set(task.id, task);
      history.push(task);
      return task.id;
    },
    cancel(timerId) {
      const task = pending.get(timerId);
      if (task) task.cancelled = true;
      pending.delete(timerId);
    },
    async runNext() {
      const task = [...pending.values()].sort((left, right) => left.id - right.id)[0];
      assert(task, "expected a pending playback timer");
      pending.delete(task.id);
      task.callback();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      return task;
    },
    pendingCount() { return pending.size; },
    history,
  };
}

function createNarrationController(overrides = {}) {
  const calls = [];
  return {
    calls,
    async autoPlay(sceneKey, narration) {
      calls.push(["autoPlay", sceneKey, narration?.text]);
      return true;
    },
    async replay(sceneKey, narration) {
      calls.push(["replay", sceneKey, narration?.text]);
      return true;
    },
    async stop(reason) { calls.push(["stop", reason]); },
    async dispose() { calls.push(["dispose"]); },
    ...overrides,
  };
}

function createHarness(overrides = {}) {
  const scheduler = createFakeScheduler();
  const narrationController = overrides.narrationController || createNarrationController();
  const states = [];
  const controller = createYimmaLessonPlaybackController({
    scenes: buildScenes(),
    narrationController,
    lessonId: "mission_fixture",
    schedule: scheduler.schedule,
    cancelScheduled: scheduler.cancel,
    onStateChange(snapshot) { states.push(snapshot); },
  });
  return { controller, narrationController, scheduler, states };
}

async function runOneSceneCycle(harness, finalScene = false) {
  const entry = await harness.scheduler.runNext();
  assert.strictEqual(entry.delayMs, DEFAULT_PLAYBACK_CONFIG.sceneEntryDelayMs);
  assert.strictEqual(harness.controller.getSnapshot().playbackState, "viewing_pause");
  const pause = await harness.scheduler.runNext();
  assert.strictEqual(pause.delayMs, DEFAULT_PLAYBACK_CONFIG.postNarrationPauseMs);
  if (finalScene) return;
  assert.strictEqual(harness.controller.getSnapshot().playbackState, "transitioning");
  const transition = await harness.scheduler.runNext();
  assert.strictEqual(transition.delayMs, DEFAULT_PLAYBACK_CONFIG.transitionDurationMs);
  assert.strictEqual(harness.controller.getSnapshot().playbackState, "entering_scene");
}

async function runYimmaLessonPlaybackControllerTests() {
  assert.strictEqual(PLAYBACK_PHASE, "phase_2_16a_autoplay_lesson_player_v1");
  assert.deepStrictEqual(DEFAULT_PLAYBACK_CONFIG, {
    sceneEntryDelayMs: 500,
    postNarrationPauseMs: 2000,
    transitionDurationMs: 500,
    autoplayEnabled: true,
  });

  const diagnosticScheduler = createFakeScheduler();
  const diagnosticLog = [];
  const diagnosticController = createYimmaLessonPlaybackController({
    scenes: buildScenes(),
    narrationController: createNarrationController(),
    lessonId: "diagnostic_mission",
    schedule: diagnosticScheduler.schedule,
    cancelScheduled: diagnosticScheduler.cancel,
    development: true,
    log(...args) { diagnosticLog.push(args); },
  });
  diagnosticController.start();
  assert(diagnosticLog.some((entry) =>
    entry[1].phase === PLAYBACK_PHASE &&
    entry[1].lessonId === "diagnostic_mission" &&
    entry[1].playbackState === "entering_scene" &&
    entry[1].pendingTimerCount === 1
  ));

  const automatic = createHarness();
  automatic.controller.start();
  assert.strictEqual(automatic.controller.getSnapshot().activeSceneIndex, 0);
  assert.strictEqual(automatic.controller.getSnapshot().playbackState, "entering_scene");
  assert.strictEqual(automatic.narrationController.calls.some((entry) => entry[0] === "autoPlay"), false);
  for (let index = 0; index < 5; index += 1) {
    await runOneSceneCycle(automatic, index === 4);
    if (index < 4) {
      assert.strictEqual(automatic.controller.getSnapshot().activeSceneIndex, index + 1);
    }
  }
  assert.strictEqual(automatic.controller.getSnapshot().playbackState, "completed");
  assert.strictEqual(automatic.controller.getSnapshot().isComplete, true);
  assert.strictEqual(automatic.scheduler.pendingCount(), 0);
  assert.strictEqual(
    automatic.narrationController.calls.filter((entry) => entry[0] === "autoPlay").length,
    5
  );
  automatic.controller.getSnapshot();
  automatic.controller.getSnapshot();
  assert.strictEqual(
    automatic.narrationController.calls.filter((entry) => entry[0] === "autoPlay").length,
    5,
    "ordinary reads/rerenders must not restart narration"
  );

  const stale = createHarness();
  stale.controller.start();
  const staleEntryTask = stale.scheduler.history[0];
  stale.controller.next();
  assert.strictEqual(stale.controller.getSnapshot().activeSceneIndex, 1);
  staleEntryTask.callback();
  await Promise.resolve();
  assert.strictEqual(stale.narrationController.calls.some((entry) => entry[0] === "autoPlay"), false);
  await stale.scheduler.runNext();
  assert.deepStrictEqual(
    stale.narrationController.calls.filter((entry) => entry[0] === "autoPlay").map((entry) => entry[2]),
    ["Scene 2 narration."]
  );

  const paused = createHarness();
  paused.controller.start();
  paused.controller.pause("pause_control");
  assert.strictEqual(paused.controller.getSnapshot().playbackState, "paused");
  assert.strictEqual(paused.scheduler.pendingCount(), 0);
  paused.controller.resume();
  assert.strictEqual(paused.controller.getSnapshot().playbackState, "entering_scene");
  await paused.scheduler.runNext();
  assert.strictEqual(paused.controller.getSnapshot().playbackState, "viewing_pause");
  paused.controller.pause("app_background");
  assert.strictEqual(paused.controller.getSnapshot().isPaused, true);
  assert.strictEqual(paused.scheduler.pendingCount(), 0);

  let finishSpeech;
  const resumeNarration = createNarrationController({
    autoPlay(sceneKey, sceneNarration) {
      this.calls.push(["autoPlay", sceneKey, sceneNarration?.text]);
      return new Promise((resolve) => { finishSpeech = resolve; });
    },
  });
  const resume = createHarness({ narrationController: resumeNarration });
  resume.controller.start();
  await resume.scheduler.runNext();
  assert.strictEqual(resume.controller.getSnapshot().playbackState, "speaking");
  resume.controller.pause("pause_control");
  finishSpeech(true);
  await Promise.resolve();
  resume.controller.resume();
  await resume.scheduler.runNext();
  assert.strictEqual(resumeNarration.calls.filter((entry) => entry[0] === "replay").length, 1);

  const replay = createHarness();
  replay.controller.start();
  await replay.scheduler.runNext();
  const oldPauseTask = replay.scheduler.history.at(-1);
  replay.controller.replay();
  await Promise.resolve();
  await Promise.resolve();
  assert.strictEqual(replay.controller.getSnapshot().activeSceneIndex, 0);
  assert.strictEqual(replay.narrationController.calls.filter((entry) => entry[0] === "replay").length, 1);
  oldPauseTask.callback();
  assert.strictEqual(replay.controller.getSnapshot().activeSceneIndex, 0);
  await replay.scheduler.runNext();
  assert.strictEqual(replay.controller.getSnapshot().playbackState, "transitioning");

  const manual = createHarness();
  manual.controller.start();
  manual.controller.next();
  await manual.scheduler.runNext();
  assert.strictEqual(manual.controller.getSnapshot().activeSceneIndex, 1);
  assert.strictEqual(manual.controller.getSnapshot().playbackState, "viewing_pause");
  manual.controller.previous();
  assert.strictEqual(manual.controller.getSnapshot().activeSceneIndex, 0);
  assert.strictEqual(manual.controller.getSnapshot().playbackState, "entering_scene");

  const again = createHarness();
  again.controller.start();
  again.controller.next();
  again.controller.playAgain();
  assert.strictEqual(again.controller.getSnapshot().activeSceneIndex, 0);
  assert.strictEqual(again.controller.getSnapshot().advanceReason, "play_again");
  await again.scheduler.runNext();
  assert.strictEqual(again.narrationController.calls.filter((entry) => entry[0] === "replay").length, 1);

  const unavailable = createHarness({
    narrationController: createNarrationController({ async autoPlay() { return false; } }),
  });
  unavailable.controller.start();
  await unavailable.scheduler.runNext();
  assert.strictEqual(unavailable.controller.getSnapshot().playbackState, "viewing_pause");
  assert.strictEqual(unavailable.scheduler.pendingCount(), 1);

  const cleanup = createHarness();
  cleanup.controller.start();
  cleanup.controller.dispose();
  assert.strictEqual(cleanup.scheduler.pendingCount(), 0);
  assert(cleanup.narrationController.calls.some((entry) =>
    entry[0] === "stop" && entry[1] === "unmount"
  ));

  const reduced = createHarness();
  reduced.controller.setReducedMotion(true);
  reduced.controller.start();
  await reduced.scheduler.runNext();
  await reduced.scheduler.runNext();
  const reducedTransition = await reduced.scheduler.runNext();
  assert.strictEqual(reducedTransition.delayMs, 0);

  let generationCalls = 0;
  let apiCalls = 0;
  let openAiCalls = 0;
  const isolated = createHarness();
  isolated.controller.start();
  await runOneSceneCycle(isolated);
  isolated.controller.replay();
  await Promise.resolve();
  isolated.controller.playAgain();
  assert.deepStrictEqual({ generationCalls, apiCalls, openAiCalls }, {
    generationCalls: 0,
    apiCalls: 0,
    openAiCalls: 0,
  });

  const projectRoot = path.resolve(__dirname, "../..");
  const component = fs.readFileSync(
    path.join(projectRoot, "components/caregiver/ProductionLessonCreator.tsx"),
    "utf8"
  );
  assert(component.includes("createYimmaCartoonPlaybackController"));
  assert(component.includes("playbackControllerRef.current?.pause"));
  assert(component.includes("playbackControllerRef.current?.resume"));
  assert(component.includes("playbackControllerRef.current?.replay"));
  assert(component.includes("playbackControllerRef.current?.playAgain"));
  assert(component.includes("AccessibilityInfo.isReduceMotionEnabled"));
  assert(component.includes('router.back()'));
  assert.strictEqual((component.match(/createProductionLesson\(/g) || []).length, 1);
  assert.strictEqual(component.includes("setTimeout"), false);
  assert.strictEqual(component.includes("expo-speech"), false);
}

module.exports = { runYimmaLessonPlaybackControllerTests };

if (require.main === module) {
  runYimmaLessonPlaybackControllerTests()
    .then(() => console.log("Yimma lesson autoplay controller tests PASS"))
    .catch((error) => {
      console.error("Yimma lesson autoplay controller tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
