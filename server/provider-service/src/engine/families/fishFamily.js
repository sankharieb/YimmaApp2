const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const FISH_ALIASES = new Set(["fish", "sea creature", "underwater", "swimmer"]);

const fishFamily = {
  label: "fish",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return FISH_ALIASES.has(subjectGuess) || recognized.some((item) => FISH_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "underwater_world",
      worldVariant: "fish",
      setting: "bubble_sea_day",
      emotionalGoal: "calm",
      communicationIntent: "notice",
      completionTargets: ["bubbles", "waves", "sea_plants"],
      supports: ["bubbles", "waves", "sea_plants"],
      beats: [
        "Your fish appears in a quiet underwater world.",
        "Bubbles rise around the child drawing shape.",
        "Sea plants and gentle wave motion settle in.",
        "The whole scene feels calm and dreamy.",
      ],
      visualStyle: "fish_family_v1",
      anchorMode: "float",
      drawingMood: "dreamy",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "underwater_drift",
      motions: ["bubble_rise", "wave_motion", "gentle_float"],
    };
  },
  planCommunication() {
    return {
      title: "Fish Sea",
      storyLine: "Your fish floats through a bubbly underwater world with soft wave motion.",
      promptLine: "The fish is swimming underwater.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "fish",
      title: "Fish Sea",
      story:
        "Your fish swims through a calm underwater world, bubbles rise nearby, and gentle waves move around the child drawing shape.",
      beats: [
        "Your fish settles into the water.",
        "Bubbles float upward around the drawing.",
        "Sea plants and wave shapes appear below.",
        "The whole sea feels calm and dreamy."
      ],
      worldFamily: "underwater_world",
      setting: "bubble_sea_day",
      emotionalGoal: "calm",
      communicationIntent: "notice",
      completionTargets: ["bubbles", "waves", "sea_plants"],
      visualStyle: "fish_family_v1",
      sceneElements: ["fish", "bubbles", "waves", "sea_plants"],
      worldTag: "bubble_sea_day",
      feelingLine: "The water feels calm, soft, and dreamy.",
      storyLine: "Your fish floats through a bubbly underwater world with soft wave motion.",
      supportObjects: [
        { id: "support_bubbles", label: "bubbles", confidence: 0.86, role: "support" },
        { id: "support_waves", label: "waves", confidence: 0.8, role: "support" }
      ],
      scene: {
        familyLabel: "fish",
        clipVersion: "engine-fish-v2",
        worldVariant: "fish",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.1,
        skyBrightenEnd: 0.36,
        heroRegion: {
          left: 0.18,
          right: 0.82,
          top: 0.3,
          bottom: 0.6,
          scaleX: 0.84,
          scaleY: 0.8,
          verticalShift: 0.01,
          anchorMode: "float",
          anchorY: 0.5,
        },
        heroRisePx: 1.6,
        heroSwayPx: 3,
        heroStrokeScale: 1.34,
        heroBounceFactor: 0.00008,
        sunRevealStart: 0.9,
        sunRevealEnd: 0.96,
        hillRevealStart: 0.18,
        hillRevealEnd: 0.36,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.28,
        settleRevealEnd: 0.84,
        pathRevealStart: 0.92,
        pathRevealEnd: 0.98,
        showHill: false,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        sparkles: false,
        theme: {
          hideClouds: true,
          hideWarmGlow: true,
          skyTopStart: "#082f49",
          skyTopEnd: "#0f766e",
          skyMidStart: "#155e75",
          skyMidEnd: "#22d3ee",
          skyBottomStart: "#0f4c5c",
          skyBottomEnd: "#67e8f9",
          cloudColor: "#99f6e4",
          seaFloorFill: "#155e75",
          seaFloorStroke: "#2dd4bf",
          seaPlantStroke: "#5eead4",
          bubbleFill: "#cffafe",
        },
      },
    });
  },
};

module.exports = fishFamily;
