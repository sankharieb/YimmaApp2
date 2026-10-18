"use strict";

const PLAYBACK_PHASE = "phase_2_16a_autoplay_lesson_player_v1";
const DEFAULT_PLAYBACK_CONFIG = Object.freeze({
  sceneEntryDelayMs: 500,
  postNarrationPauseMs: 2000,
  transitionDurationMs: 500,
  autoplayEnabled: true,
});

function createYimmaLessonPlaybackController(options = {}) {
  const scenes = Array.isArray(options.scenes) ? options.scenes : [];
  const narrationController = options.narrationController;
  if (!narrationController || typeof narrationController.autoPlay !== "function") {
    throw new Error("Yimma lesson playback requires a narration controller.");
  }

  const baseConfig = { ...DEFAULT_PLAYBACK_CONFIG, ...(options.config || {}) };
  let transitionDurationMs = baseConfig.transitionDurationMs;
  const schedule = options.schedule || ((callback, delayMs) => setTimeout(callback, delayMs));
  const cancelScheduled = options.cancelScheduled || ((timer) => clearTimeout(timer));
  const onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : () => {};
  const development = options.development === true;
  const log = typeof options.log === "function" ? options.log : console.debug;
  let timer = null;
  let operationId = 0;
  let disposed = false;
  let snapshot = {
    activeSceneIndex: 0,
    playbackState: "idle",
    autoplayEnabled: baseConfig.autoplayEnabled !== false,
    isPaused: false,
    isComplete: false,
    narrationStarted: false,
    narrationCompleted: false,
    advanceReason: null,
  };

  function activeScene() {
    return scenes[snapshot.activeSceneIndex] || null;
  }

  function sceneKey(scene) {
    return scene
      ? `${scene.providerExecutionResultId || options.lessonId || "lesson"}:${scene.sceneId || scene.sceneOrder}`
      : "";
  }

  function diagnostics(extra = {}) {
    if (!development) return;
    const scene = activeScene();
    log("[YIMMA lesson playback]", {
      phase: PLAYBACK_PHASE,
      lessonId: options.lessonId || null,
      activeSceneId: scene?.sceneId || null,
      activeSceneIndex: snapshot.activeSceneIndex,
      sceneCount: scenes.length,
      playbackState: snapshot.playbackState,
      autoplayEnabled: snapshot.autoplayEnabled,
      isPaused: snapshot.isPaused,
      narrationStarted: snapshot.narrationStarted,
      narrationCompleted: snapshot.narrationCompleted,
      sceneEntryDelayMs: baseConfig.sceneEntryDelayMs,
      postNarrationPauseMs: baseConfig.postNarrationPauseMs,
      transitionDurationMs,
      pendingTimerCount: timer ? 1 : 0,
      advanceReason: snapshot.advanceReason,
      ...extra,
    });
  }

  function publish(patch, diagnosticFields) {
    snapshot = { ...snapshot, ...patch };
    onStateChange({ ...snapshot });
    diagnostics(diagnosticFields);
  }

  function clearTimer() {
    if (timer === null) return;
    cancelScheduled(timer);
    timer = null;
  }

  function later(delayMs, callback, expectedOperation) {
    clearTimer();
    timer = schedule(() => {
      timer = null;
      if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
      callback();
    }, Math.max(0, delayMs));
    diagnostics({ timerScheduledMs: Math.max(0, delayMs) });
  }

  function cancelCurrentWork(stopReason) {
    operationId += 1;
    clearTimer();
    void narrationController.stop(stopReason);
    diagnostics({ stopReason });
    return operationId;
  }

  function finishNarration(expectedOperation) {
    if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
    publish({ playbackState: "viewing_pause", narrationCompleted: true });
    later(baseConfig.postNarrationPauseMs, () => {
      if (snapshot.activeSceneIndex >= scenes.length - 1) {
        publish({ playbackState: "completed", isComplete: true, advanceReason: "auto" });
        return;
      }
      publish({ playbackState: "transitioning", advanceReason: "auto" });
      later(transitionDurationMs, () => {
        enterScene(snapshot.activeSceneIndex + 1, "auto", false);
      }, expectedOperation);
    }, expectedOperation);
  }

  async function speakCurrent(expectedOperation, replay) {
    if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
    const scene = activeScene();
    publish({ playbackState: "speaking", narrationStarted: true, narrationCompleted: false });
    try {
      if (replay) {
        await narrationController.replay(sceneKey(scene), scene?.narration);
      } else {
        await narrationController.autoPlay(sceneKey(scene), scene?.narration);
      }
    } catch {}
    finishNarration(expectedOperation);
  }

  function enterScene(index, reason, replayNarration) {
    if (disposed || scenes.length === 0) return;
    const nextIndex = Math.max(0, Math.min(scenes.length - 1, index));
    const expectedOperation = cancelCurrentWork(`scene_${reason}`);
    publish({
      activeSceneIndex: nextIndex,
      playbackState: "entering_scene",
      isPaused: false,
      isComplete: false,
      narrationStarted: false,
      narrationCompleted: false,
      advanceReason: reason,
    });
    later(baseConfig.sceneEntryDelayMs, () => {
      void speakCurrent(expectedOperation, replayNarration);
    }, expectedOperation);
  }

  function start() {
    if (!snapshot.autoplayEnabled || scenes.length === 0) return;
    enterScene(0, "auto", false);
  }

  function pause(reason = "pause") {
    if (disposed || snapshot.playbackState === "completed") return;
    cancelCurrentWork(reason);
    publish({ playbackState: "paused", isPaused: true }, { stopReason: reason });
  }

  function resume() {
    if (disposed || !snapshot.isPaused) return;
    enterScene(snapshot.activeSceneIndex, "resume", snapshot.narrationStarted);
  }

  function replay() {
    if (disposed || scenes.length === 0) return;
    const remainPaused = snapshot.isPaused;
    const expectedOperation = cancelCurrentWork("replay");
    publish({
      playbackState: "speaking",
      isPaused: false,
      narrationStarted: true,
      narrationCompleted: false,
      advanceReason: "replay",
    });
    const scene = activeScene();
    void (async () => {
      try {
        await narrationController.replay(sceneKey(scene), scene?.narration);
      } catch {}
      if (disposed || expectedOperation !== operationId) return;
      if (remainPaused) {
        publish({ playbackState: "paused", isPaused: true, narrationCompleted: true });
        return;
      }
      finishNarration(expectedOperation);
    })();
  }

  function previous() {
    enterScene(snapshot.activeSceneIndex - 1, "previous", false);
  }

  function next() {
    enterScene(snapshot.activeSceneIndex + 1, "next", false);
  }

  function playAgain() {
    enterScene(0, "play_again", true);
  }

  function setReducedMotion(enabled) {
    transitionDurationMs = enabled ? 0 : baseConfig.transitionDurationMs;
    diagnostics({ reducedMotionEnabled: Boolean(enabled) });
  }

  function stop(reason = "stop") {
    if (disposed) return;
    cancelCurrentWork(reason);
    publish({ playbackState: "idle", isPaused: false, narrationStarted: false }, { stopReason: reason });
  }

  function dispose() {
    if (disposed) return;
    cancelCurrentWork("unmount");
    disposed = true;
  }

  onStateChange({ ...snapshot });

  return {
    start,
    pause,
    resume,
    replay,
    previous,
    next,
    playAgain,
    setReducedMotion,
    stop,
    dispose,
    getSnapshot() {
      return { ...snapshot };
    },
  };
}

module.exports = {
  PLAYBACK_PHASE,
  DEFAULT_PLAYBACK_CONFIG,
  createYimmaLessonPlaybackController,
};
