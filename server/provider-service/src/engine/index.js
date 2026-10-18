const { analyzeDrawing } = require("./analyzeDrawing");
const { listSupportedFamilies, resolveObjectFamily } = require("./objectFamilies");
const { planScene } = require("./planScene");
const { planMotion } = require("./planMotion");
const { planCommunication } = require("./planCommunication");
const { renderScene } = require("./renderScene");

function normalizeProviderOutput(rendered, context) {
  const { family, analysis, scenePlan, communicationPlan } = context;
  const output = rendered && typeof rendered === "object" ? { ...rendered } : {};
  const brain = analysis && analysis.brain && typeof analysis.brain === "object" ? analysis.brain : {};

  if (!output.title) {
    output.title = communicationPlan.title;
  }
  if (!output.story) {
    output.story = communicationPlan.storyLine;
  }
  if (!Array.isArray(output.beats) || !output.beats.length) {
    output.beats = scenePlan.beats;
  }
  if (!Array.isArray(output.recognizedObjects) || !output.recognizedObjects.length) {
    output.recognizedObjects = [
      {
        id: `hero_${analysis.signature || family.label}`,
        label: family.label,
        confidence: 0.9,
        role: "hero",
      },
    ];
  }
  output.storyWorld = {
    worldFamily: scenePlan.worldFamily,
    worldVariant: scenePlan.worldVariant,
    setting: scenePlan.setting,
    emotionalGoal: scenePlan.emotionalGoal,
    communicationIntent: scenePlan.communicationIntent,
    completionTargets: scenePlan.completionTargets,
    visualStyle: scenePlan.visualStyle,
    mood: scenePlan.drawingMood,
    anchorMode: scenePlan.anchorMode,
    ...(output.storyWorld || {}),
  };
  output.sceneCompletion = {
    elements: scenePlan.completionTargets,
    worldTag: scenePlan.setting,
    feelingLine: communicationPlan.storyLine,
    storyLine: communicationPlan.storyLine,
    ...(output.sceneCompletion || {}),
  };
  output.provider_meta = {
    engine: "yimma_scene_engine_v1",
    family: family.label,
    sceneId: scenePlan.id,
    strokeCount: analysis.strokeCount,
    totalPoints: analysis.totalPoints,
    drawingBrain: {
      primary: brain.primary || "",
      confidence: brain.confidence || 0,
      mood: brain.mood || "",
      family: brain.family || "",
      renderFamily: brain.renderFamily || "",
      worldFamily: brain.worldFamily || "",
      worldVariant: brain.worldVariant || scenePlan.worldVariant || "",
      anchorMode: brain.anchorMode || scenePlan.anchorMode || "",
      fallbackReason: brain.ambiguity && brain.ambiguity.reason ? brain.ambiguity.reason : "",
      candidates: Array.isArray(brain.candidates)
        ? brain.candidates.slice(0, 4).map((item) => ({
            type: item.type,
            score: item.score,
            family: item.family,
          }))
        : [],
    },
  };
  return output;
}

function getUnsupportedReason(payload) {
  const analysis = analyzeDrawing(payload);
  return {
    analysis,
    supportedFamilies: listSupportedFamilies(),
  };
}

function isSupportedPayload(payload) {
  const analysis = analyzeDrawing(payload);
  return !!resolveObjectFamily(analysis);
}

async function generateProviderResponse(payload, baseUrl) {
  const analysis = analyzeDrawing(payload);
  const family = resolveObjectFamily(analysis);
  if (String(process.env.YIMMA_DRAWING_PROVIDER_DEBUG || "").trim() !== "0") {
    console.log("[YimmaProviderRoute]", {
      requestedSubject: String(analysis?.subjectGuess || ""),
      recognizedSubjects: Array.isArray(analysis?.recognizedSubjects)
        ? analysis.recognizedSubjects
        : [],
      resolvedProviderFamily: family ? String(family.label || "") : "",
      reachedDogFamily: family?.label === "dog",
      reachedCarFamily: family?.label === "car",
      reachedPersonFamily: family?.label === "person",
      mediaJobRouteUsed: family ? "provider_family" : "unsupported_provider_family",
    });
  }
  if (!family) return null;

  const scenePlan = planScene(analysis, family);
  const motionPlan = planMotion(analysis, family, scenePlan);
  const communicationPlan = planCommunication(analysis, family, scenePlan, motionPlan);
  if (family.label === "person") {
    console.log("[YimmaPersonProviderDebug]", {
      stage: "before_render",
      requestedSubject: String(analysis?.subjectGuess || ""),
      recognizedSubjects: Array.isArray(analysis?.recognizedSubjects)
        ? analysis.recognizedSubjects
        : [],
      sceneId: scenePlan.id,
      worldFamily: scenePlan.worldFamily,
      worldVariant: scenePlan.worldVariant,
      anchorMode: scenePlan.anchorMode,
      strokeCount: analysis?.strokeCount || 0,
      totalPoints: analysis?.totalPoints || 0,
      clipStyle: motionPlan?.style || "",
    });
  }

  let rendered;
  try {
    rendered = await renderScene({
      payload,
      baseUrl,
      analysis,
      family,
      scenePlan,
      motionPlan,
      communicationPlan,
    });
  } catch (error) {
    if (family.label === "person") {
      console.error("[YimmaPersonProviderError]", {
        stage: "renderScene",
        requestedSubject: String(analysis?.subjectGuess || ""),
        recognizedSubjects: Array.isArray(analysis?.recognizedSubjects)
          ? analysis.recognizedSubjects
          : [],
        sceneId: scenePlan.id,
        worldFamily: scenePlan.worldFamily,
        worldVariant: scenePlan.worldVariant,
        anchorMode: scenePlan.anchorMode,
        strokeCount: analysis?.strokeCount || 0,
        totalPoints: analysis?.totalPoints || 0,
        message: String(error?.message || error),
        stack: String(error?.stack || "").split("\n").slice(0, 8).join("\n"),
      });
    }
    throw error;
  }

  return normalizeProviderOutput(rendered, {
    analysis,
    family,
    scenePlan,
    communicationPlan,
  });
}

module.exports = {
  analyzeDrawing,
  generateProviderResponse,
  getUnsupportedReason,
  isSupportedPayload,
  listSupportedFamilies,
};
