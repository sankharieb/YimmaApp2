"use strict";

const PLAYBACK_PHASE = "phase_2_18b_timeline_cartoon_player_v1";
const DEFAULT_PLAYBACK_CONFIG = Object.freeze({ sceneEntryDelayMs: 500, postNarrationPauseMs: 1500, transitionDurationMs: 500, autoplayEnabled: true });

function createYimmaCartoonPlaybackController(options = {}) {
  const scenes = Array.isArray(options.scenes)
    ? options.scenes.slice().sort((left, right) => Number(left?.sceneOrder ?? left?.order ?? 0) - Number(right?.sceneOrder ?? right?.order ?? 0))
    : [];
  const narrationController = options.narrationController;
  const audioController = options.audioController || null;
  if (!narrationController || typeof narrationController.autoPlay !== "function") throw new Error("Yimma lesson playback requires a narration controller.");
  const config = { ...DEFAULT_PLAYBACK_CONFIG, ...(options.config || {}) };
  const schedule = options.schedule || ((callback, delayMs) => setTimeout(callback, delayMs));
  const cancelScheduled = options.cancelScheduled || ((timer) => clearTimeout(timer));
  const onStateChange = typeof options.onStateChange === "function" ? options.onStateChange : () => {};
  const development = options.development === true;
  const log = typeof options.log === "function" ? options.log : console.debug;
  let reducedMotion = false;
  let timer = null;
  let operationId = 0;
  let disposed = false;
  let snapshot = {
    activeSceneIndex: 0, activeSceneId: scenes[0]?.sceneId || null, playbackState: "idle",
    autoplayEnabled: config.autoplayEnabled !== false, isPaused: false, isComplete: false,
    narrationStarted: false, narrationCompleted: false, advanceReason: null,
  };

  const activeScene = () => scenes[snapshot.activeSceneIndex] || null;
  const sceneKey = (scene) => scene ? `${scene.providerExecutionResultId || options.lessonId || "lesson"}:${scene.sceneId}` : "";
  const scenePauseMs = (scene) => Number.isFinite(Number(scene?.processingPauseMs)) ? Math.max(0, Number(scene.processingPauseMs)) : config.postNarrationPauseMs;
  const sceneTransitionMs = (scene) => {
    if (reducedMotion) return 0;
    const value = Number(scene?.transitionDurationMs ?? scene?.transition?.durationMs);
    return Number.isFinite(value) && value >= 0 ? Math.min(600, value) : config.transitionDurationMs;
  };
  function callAudio(method, ...args) {
    try {
      if (typeof audioController?.[method] !== "function") return;
      const result = audioController[method](...args);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {}
  }
  function diagnostics(extra = {}) {
    if (!development) return;
    const scene = activeScene();
    log("[YIMMA cartoon playback]", {
      phase: PLAYBACK_PHASE, lessonId: options.lessonId || null, activeSceneId: scene?.sceneId || null,
      activeBeatId: scene?.beatId || null, activeSceneIndex: snapshot.activeSceneIndex,
      sceneCount: scenes.length, playbackState: snapshot.playbackState, autoplayEnabled: snapshot.autoplayEnabled,
      isPaused: snapshot.isPaused, narrationStarted: snapshot.narrationStarted,
      narrationCompleted: snapshot.narrationCompleted, sceneEntryDelayMs: config.sceneEntryDelayMs,
      postNarrationPauseMs: scenePauseMs(scene), transitionDurationMs: sceneTransitionMs(scene), reducedMotion,
      pendingTimerCount: timer ? 1 : 0, advanceReason: snapshot.advanceReason, ...extra,
    });
  }
  function publish(patch, extra) { snapshot = { ...snapshot, ...patch }; onStateChange({ ...snapshot }); diagnostics(extra); }
  function clearTimer() { if (timer !== null) { cancelScheduled(timer); timer = null; } }
  function later(delayMs, callback, expectedOperation) {
    clearTimer();
    timer = schedule(() => {
      timer = null;
      if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
      callback();
    }, Math.max(0, delayMs));
    diagnostics({ timerScheduledMs: Math.max(0, delayMs) });
  }
  function cancelCurrentWork(reason) { operationId += 1; clearTimer(); void narrationController.stop(reason); diagnostics({ stopReason: reason }); return operationId; }
  function finishNarration(expectedOperation) {
    if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
    callAudio("afterNarration");
    publish({ playbackState: "processing_pause", narrationCompleted: true });
    const scene = activeScene();
    later(scenePauseMs(scene), () => {
      if (snapshot.activeSceneIndex >= scenes.length - 1) {
        callAudio("stop");
        publish({ playbackState: "completed", isComplete: true, advanceReason: "auto" });
        return;
      }
      publish({ playbackState: "transitioning", advanceReason: "auto" });
      later(sceneTransitionMs(scene), () => enterScene(snapshot.activeSceneIndex + 1, "auto", false), expectedOperation);
    }, expectedOperation);
  }
  async function speakCurrent(expectedOperation, replayNarration) {
    if (disposed || expectedOperation !== operationId || snapshot.isPaused) return;
    const scene = activeScene();
    callAudio("beforeNarration");
    publish({ playbackState: "speaking", narrationStarted: true, narrationCompleted: false });
    try {
      if (replayNarration) await narrationController.replay(sceneKey(scene), scene?.narration);
      else await narrationController.autoPlay(sceneKey(scene), scene?.narration);
    } catch {}
    finishNarration(expectedOperation);
  }
  function enterScene(index, reason, replayNarration) {
    if (disposed || scenes.length === 0) return;
    const nextIndex = Math.max(0, Math.min(scenes.length - 1, index));
    const expectedOperation = cancelCurrentWork(`scene_${reason}`);
    publish({ activeSceneIndex: nextIndex, activeSceneId: scenes[nextIndex]?.sceneId || null, playbackState: "entering_scene", isPaused: false, isComplete: false, narrationStarted: false, narrationCompleted: false, advanceReason: reason });
    later(config.sceneEntryDelayMs, () => void speakCurrent(expectedOperation, replayNarration), expectedOperation);
  }
  function start() { if (snapshot.autoplayEnabled && scenes.length > 0) { callAudio("start"); enterScene(0, "auto", false); } }
  function pause(reason = "pause") { if (!disposed && snapshot.playbackState !== "completed") { cancelCurrentWork(reason); callAudio("pause"); publish({ playbackState: "paused", isPaused: true }, { stopReason: reason }); } }
  function resume() { if (!disposed && snapshot.isPaused) { callAudio("start"); enterScene(snapshot.activeSceneIndex, "resume", true); } }
  function replay() {
    if (disposed || scenes.length === 0) return;
    const remainPaused = snapshot.isPaused;
    const expectedOperation = cancelCurrentWork("replay");
    callAudio("beforeNarration");
    publish({ playbackState: "speaking", isPaused: false, narrationStarted: true, narrationCompleted: false, advanceReason: "replay" });
    const scene = activeScene();
    void (async () => {
      try { await narrationController.replay(sceneKey(scene), scene?.narration); } catch {}
      if (disposed || expectedOperation !== operationId) return;
      if (remainPaused) { callAudio("pause"); publish({ playbackState: "paused", isPaused: true, narrationCompleted: true }); }
      else finishNarration(expectedOperation);
    })();
  }
  function previous() { enterScene(snapshot.activeSceneIndex - 1, "previous", false); }
  function next() { enterScene(snapshot.activeSceneIndex + 1, "next", false); }
  function playAgain() { callAudio("start"); enterScene(0, "play_again", true); }
  function setReducedMotion(enabled) { reducedMotion = Boolean(enabled); diagnostics({ reducedMotionEnabled: reducedMotion }); }
  function stop(reason = "stop") { if (!disposed) { cancelCurrentWork(reason); callAudio("stop"); publish({ playbackState: "idle", isPaused: false, narrationStarted: false }, { stopReason: reason }); } }
  function dispose() { if (!disposed) { cancelCurrentWork("unmount"); callAudio("dispose"); disposed = true; } }
  onStateChange({ ...snapshot });
  return { start, pause, resume, replay, previous, next, playAgain, setReducedMotion, stop, dispose, getSnapshot() { return { ...snapshot }; } };
}

module.exports = { PLAYBACK_PHASE, DEFAULT_PLAYBACK_CONFIG, createYimmaCartoonPlaybackController };
