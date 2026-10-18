"use strict";

const MIN_PROCESSING_PAUSE_MS = 1200;
const MAX_PROCESSING_PAUSE_MS = 2000;
const DEFAULT_TRANSITION_MS = 500;

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function deriveProcessingPauseMs(scene) {
  const explicit = Number(scene?.playback?.processingPauseMs ?? scene?.processingPauseMs);
  if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  const durationMs = Number(scene?.durationMs);
  const timelineShare = Number.isFinite(durationMs) ? Math.round(durationMs * 0.25) : 1500;
  return clamp(timelineShare, MIN_PROCESSING_PAUSE_MS, MAX_PROCESSING_PAUSE_MS);
}

function deriveTransitionDurationMs(scene) {
  const durationMs = Number(scene?.transition?.durationMs);
  if (!Number.isFinite(durationMs) || durationMs < 0) return DEFAULT_TRANSITION_MS;
  if (durationMs === 0 && scene?.completionBehavior !== "complete_episode") {
    return DEFAULT_TRANSITION_MS;
  }
  return clamp(durationMs, 0, 600);
}

function deriveCameraTreatment(scene) {
  const intent = String(scene?.camera?.intent || scene?.camera?.movementIntent || "hold").toLowerCase();
  const durationMs = clamp(Number(scene?.durationMs) || 4000, 2500, 6000);
  if (intent.includes("celebrat")) {
    return { kind: "gentle_pull_back", scaleFrom: 1.03, scaleTo: 1, translateXFrom: 0, translateXTo: 0, durationMs };
  }
  if (intent.includes("mirror")) {
    return { kind: "gentle_pan", scaleFrom: 1.01, scaleTo: 1.03, translateXFrom: 0, translateXTo: -4, durationMs };
  }
  if (intent.includes("close_instructional") || scene?.beatId === "BRUSH") {
    return { kind: "hold", scaleFrom: 1.02, scaleTo: 1.02, translateXFrom: 0, translateXTo: 0, durationMs };
  }
  if (intent.includes("close") || intent.includes("object") || intent.includes("establish")) {
    return { kind: "gentle_push_in", scaleFrom: 1, scaleTo: 1.04, translateXFrom: 0, translateXTo: 0, durationMs };
  }
  return { kind: "gentle_push_in", scaleFrom: 1, scaleTo: 1.03, translateXFrom: 0, translateXTo: 0, durationMs };
}

function buildYimmaCartoonPlaybackScenes(timeline, sceneOutputs) {
  if (!timeline || !Array.isArray(timeline.scenes) || timeline.scenes.length === 0) {
    throw new Error("The lesson is missing its authoritative playback timeline.");
  }
  const outputs = Array.isArray(sceneOutputs) ? sceneOutputs : [];
  const outputBySceneId = new Map();
  for (const output of outputs) {
    const sceneId = String(output?.sceneId || "").trim();
    if (sceneId) outputBySceneId.set(sceneId, output);
  }
  const orderedTimelineScenes = timeline.scenes.slice().sort((left, right) => left.order - right.order);
  return orderedTimelineScenes.map((scene) => {
    const media = outputBySceneId.get(scene.sceneId);
    if (!media) throw new Error(`Lesson media is missing for timeline scene ${scene.sceneId}.`);
    return {
      ...media,
      sceneId: scene.sceneId,
      sceneOrder: scene.order,
      beatId: scene.beatId || null,
      durationMs: scene.durationMs,
      narration: {
        ...(scene.narration?.segments ? { segments: scene.narration.segments } : {}),
        narratorIdentity: scene.narration?.narratorIdentity || null,
        text: String(scene.narration?.text || ""),
        language: String(scene.narration?.language || "en-US"),
        source: scene.narration?.source || null,
        delivery: scene.narration?.deliveryIntent || scene.narration?.delivery || { rate: 0.88, pitch: 1 },
      },
      camera: scene.camera || {},
      transition: scene.transition || {},
      processingPauseMs: deriveProcessingPauseMs(scene),
      transitionDurationMs: deriveTransitionDurationMs(scene),
      cameraTreatment: deriveCameraTreatment(scene),
    };
  });
}

module.exports = {
  MIN_PROCESSING_PAUSE_MS,
  MAX_PROCESSING_PAUSE_MS,
  DEFAULT_TRANSITION_MS,
  deriveProcessingPauseMs,
  deriveTransitionDurationMs,
  deriveCameraTreatment,
  buildYimmaCartoonPlaybackScenes,
};
