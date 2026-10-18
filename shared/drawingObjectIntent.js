"use strict";

const {
  getDrawingObjectRegistryEntry,
  isProtectedDrawingSubject,
  normalizeRegistrySubject,
} = require("./drawingObjectRegistry");

function normalizeAlternateSubjects(alternates, primary) {
  const out = [];
  const seen = new Set([primary]);
  for (const item of Array.isArray(alternates) ? alternates : []) {
    const subject = normalizeRegistrySubject(item && item.label);
    const confidence = Number(item && item.confidence);
    if (!subject || subject === "unknown" || seen.has(subject)) continue;
    seen.add(subject);
    out.push({
      subject,
      confidence: Number.isFinite(confidence) ? confidence : 0,
    });
    if (out.length >= 5) break;
  }
  return out;
}

function toIntentFallbackMode(subject, registryEntry) {
  if (registryEntry && (registryEntry.providerFamily || registryEntry.fallbackFamily)) {
    return registryEntry.providerFamily ? "provider_family" : "category_fallback";
  }
  if (subject === "unknown") return "local_safe";
  return "semantic_scene";
}

function buildDrawingObjectIntent(args) {
  const subject = normalizeRegistrySubject(args && args.subject);
  const registryEntry = getDrawingObjectRegistryEntry(subject);
  const recognition = args && args.recognition ? args.recognition : {};
  const primaryConfidence = Number(recognition.confidence);
  const route = args && args.route ? args.route : null;

  return {
    subject,
    category: registryEntry.category,
    confidence: Number.isFinite(primaryConfidence) ? primaryConfidence : 0,
    alternateSubjects: normalizeAlternateSubjects(recognition.alternateLabels, subject),
    intent: registryEntry.intent,
    environment: registryEntry.worldProfile || registryEntry.environment,
    worldProfile: registryEntry.worldProfile || registryEntry.environment,
    supportingObjects: Array.isArray(registryEntry.supportingObjects)
      ? registryEntry.supportingObjects.slice(0, 6)
      : [],
    childFriendlyName: registryEntry.childLabel,
    childStory: {
      title: registryEntry.childStory.title,
      openingLine: registryEntry.childStory.openingLine,
      beats: Array.isArray(registryEntry.childStory.beats)
        ? registryEntry.childStory.beats.slice(0, 4)
        : [],
      emotionHint: registryEntry.childStory.emotionHint,
      communicationGoal: registryEntry.childStory.communicationGoal,
    },
    animationBehavior: {
      profile: registryEntry.animationBehavior.profile,
      motionProfile: registryEntry.heroMotionProfile || registryEntry.animationBehavior.motionProfile,
      heroMotionProfile:
        registryEntry.heroMotionProfile || registryEntry.animationBehavior.motionProfile,
      revealProfile: registryEntry.animationBehavior.revealProfile,
      anchorMode:
        String(recognition.anchorMode || "").trim() ||
        registryEntry.animationBehavior.anchorMode,
      pacing: registryEntry.animationBehavior.pacing,
      heroCompositionProfile:
        registryEntry.heroCompositionProfile ||
        registryEntry.animationBehavior.heroCompositionProfile ||
        "hero_balanced",
    },
    sensoryLevel: registryEntry.sensoryLevel,
    fallbackMode: toIntentFallbackMode(subject, registryEntry),
    preferredFamily: registryEntry.preferredFamily || undefined,
    fallbackFamily: registryEntry.fallbackFamily || undefined,
    renderFamily:
      String(recognition.renderFamily || "").trim() ||
      registryEntry.providerFamily ||
      registryEntry.fallbackFamily ||
      undefined,
    worldFamily: String(recognition.worldFamily || "").trim() || undefined,
    worldVariant: String(recognition.worldVariant || "").trim() || undefined,
    protectedSubject: isProtectedDrawingSubject(subject),
    recognitionSource: recognition.source || "local_heuristic",
    routeHint: route
      ? {
          mode: route.mode,
          sceneId: route.sceneId,
          vibe: route.vibe,
          theme: route.theme,
        }
      : null,
  };
}

module.exports = {
  buildDrawingObjectIntent,
};
