"use strict";

const PHASE = "phase_2_19p_r2_narration_reliability";
const VOICE_ENGINE = "expo_speech";
const MAX_SAFE_RETRIES = 1;

function normalizeLanguage(value) {
  const language = String(value || "en-US").trim();
  return language || "en-US";
}

function selectYimmaVoice(voices, language) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const requested = normalizeLanguage(language).toLowerCase();
  const base = requested.split("-")[0];
  const ranked = voices
    .filter((voice) => String(voice?.language || "").toLowerCase().split("-")[0] === base)
    .map((voice, index) => ({
      voice,
      index,
      score:
        (String(voice.language || "").toLowerCase() === requested ? 2 : 0) +
        (String(voice.quality || "").toLowerCase() === "enhanced" ? 1 : 0),
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index);
  return ranked[0]?.voice || null;
}

function createYimmaNarrationController(engine, options = {}) {
  if (!engine || typeof engine.speak !== "function" || typeof engine.stop !== "function") {
    throw new Error("Yimma narration controller requires speak() and stop().");
  }

  let lastAutoPlayKey = null;
  let requestSequence = 0;
  let ownershipGeneration = 0;
  let replayCount = 0;
  let disposed = false;
  let activeRequest = null;
  let speechQueue = Promise.resolve();
  let stopQueue = Promise.resolve();
  const development = options.development === true;
  const log = typeof options.log === "function" ? options.log : console.debug;

  function emit(request, event, fields = {}) {
    if (!development) return;
    log("[YIMMA narration]", {
      phase: PHASE,
      voiceEngine: VOICE_ENGINE,
      event,
      sceneId: request?.sceneKey || fields.sceneId || null,
      requestId: request?.requestId || null,
      ownershipToken: request?.generation ?? ownershipGeneration,
      speechState: fields.speechState || null,
      retryCount: fields.retryCount ?? request?.retryCount ?? 0,
      staleCallbackIgnored: fields.staleCallbackIgnored === true,
      currentStage: request?.context?.stageId || null,
      currentPauseState: request?.context?.paused ?? null,
      replayCount,
      ...fields,
    });
  }

  function serializedEngineStop(request, reason) {
    const work = stopQueue.catch(() => {}).then(async () => {
      emit(request, "cancel_start", { speechState: "STOPPING", stopReason: reason });
      try { await engine.stop(); } catch {}
      emit(request, "cancel_complete", { speechState: "STOPPED", stopReason: reason });
    });
    stopQueue = work.catch(() => {});
    return work;
  }

  function enqueue(work) {
    const result = speechQueue.catch(() => {}).then(work);
    speechQueue = result.then(() => undefined, () => undefined);
    return result;
  }

  function isCurrent(request) {
    return !disposed && request.generation === ownershipGeneration;
  }

  function createRequest(sceneKey, narration, mode, generation) {
    return {
      requestId: `yimma_narration_${++requestSequence}`,
      sceneKey,
      narration,
      mode,
      generation,
      retryCount: 0,
      context: narration?.context || null,
    };
  }

  async function executeRequest(request) {
    if (!isCurrent(request)) {
      emit(request, "stale_request_ignored", { speechState: "CANCELLED", staleCallbackIgnored: true });
      return false;
    }

    await serializedEngineStop(request, "ownership_acquired");
    if (!isCurrent(request)) {
      emit(request, "stale_cleanup_ignored", { speechState: "CANCELLED", staleCallbackIgnored: true });
      return false;
    }

    let voices = [];
    try {
      voices = typeof engine.getAvailableVoices === "function" ? await engine.getAvailableVoices() : [];
    } catch {}
    if (!isCurrent(request)) {
      emit(request, "stale_voice_callback_ignored", { speechState: "CANCELLED", staleCallbackIgnored: true });
      return false;
    }

    const narration = request.narration;
    const language = normalizeLanguage(narration?.language);
    const rate = Number.isFinite(narration?.delivery?.rate) ? narration.delivery.rate : 0.88;
    const pitch = Number.isFinite(narration?.delivery?.pitch) ? narration.delivery.pitch : 1;
    const selectedVoice = selectYimmaVoice(voices, language);

    for (let attempt = 0; attempt <= MAX_SAFE_RETRIES; attempt += 1) {
      if (!isCurrent(request)) {
        emit(request, "stale_start_ignored", { speechState: "CANCELLED", retryCount: attempt, staleCallbackIgnored: true });
        return false;
      }
      request.retryCount = attempt;
      activeRequest = request;
      emit(request, "speech_start", {
        speechState: "SPEAKING",
        retryCount: attempt,
        narrationSource: narration?.source || null,
        selectedVoiceIdentifier: selectedVoice?.identifier || null,
        selectedVoiceLanguage: selectedVoice?.language || language,
        speechRate: rate,
        speechPitch: pitch,
      });

      let succeeded = false;
      try {
        succeeded = (await engine.speak(String(narration.text).trim(), {
          language,
          rate,
          pitch,
          voice: selectedVoice?.identifier,
        })) !== false;
      } catch {}
      if (activeRequest?.requestId === request.requestId) activeRequest = null;

      if (!isCurrent(request)) {
        emit(request, "stale_completion_ignored", { speechState: "CANCELLED", retryCount: attempt, staleCallbackIgnored: true });
        return false;
      }
      if (succeeded) {
        emit(request, "speech_complete", { speechState: "COMPLETED", retryCount: attempt });
        return true;
      }

      emit(request, "speech_failure", { speechState: "FAILED", retryCount: attempt, stopReason: "speech_unavailable_or_failed" });
      if (attempt < MAX_SAFE_RETRIES) {
        emit(request, "speech_retry", { speechState: "RETRYING", retryCount: attempt + 1 });
        await serializedEngineStop(request, "retry_cleanup");
      }
    }
    return false;
  }

  function validateRequest(sceneKey, narration, mode) {
    const key = String(sceneKey || "").trim();
    const text = String(narration?.text || "").trim();
    const narratorIdentity = String(narration?.narratorIdentity || "").trim().toLowerCase();
    if (!key || !text || narratorIdentity !== "yimma") {
      emit(null, "request_rejected", {
        sceneId: key || null,
        speechState: "REJECTED",
        narratorIdentity: narratorIdentity || null,
        narrationSource: narration?.source || null,
        narrationLanguage: normalizeLanguage(narration?.language),
        narrationTextPresent: Boolean(text),
        autoPlayAttempted: mode === "auto",
        stopReason: !text ? "narration_unavailable" : "narrator_not_yimma",
      });
      return null;
    }
    return key;
  }

  function autoPlay(sceneKey, narration) {
    if (disposed) return Promise.resolve(false);
    const key = validateRequest(sceneKey, narration, "auto");
    if (!key || lastAutoPlayKey === key) return Promise.resolve(false);
    lastAutoPlayKey = key;
    const request = createRequest(key, narration, "auto", ownershipGeneration);
    emit(request, "request_queued", { speechState: "QUEUED", autoPlayAttempted: true });
    return enqueue(() => executeRequest(request));
  }

  function replay(sceneKey, narration) {
    if (disposed) return Promise.resolve(false);
    const key = validateRequest(sceneKey, narration, "replay");
    if (!key) return Promise.resolve(false);
    replayCount += 1;
    ownershipGeneration += 1;
    const generation = ownershipGeneration;
    const request = createRequest(key, narration, "replay", generation);
    emit(request, "replay_requested", { speechState: "QUEUED" });
    const cancellation = serializedEngineStop(activeRequest || request, "replay_superseded");
    return enqueue(async () => {
      await cancellation;
      return executeRequest(request);
    });
  }

  async function stop(reason = "explicit_stop") {
    ownershipGeneration += 1;
    const request = activeRequest;
    emit(request, "stop_requested", { speechState: "STOPPING", stopReason: reason });
    await serializedEngineStop(request, reason);
  }

  async function dispose() {
    if (disposed) return;
    disposed = true;
    ownershipGeneration += 1;
    const request = activeRequest;
    emit(request, "dispose_requested", { speechState: "STOPPING" });
    await serializedEngineStop(request, "unmount");
  }

  return { autoPlay, replay, stop, dispose };
}

module.exports = { MAX_SAFE_RETRIES, PHASE, VOICE_ENGINE, selectYimmaVoice, createYimmaNarrationController };
