const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const FLOWER_ALIASES = new Set(["flower", "plant", "bloom", "petal"]);

const flowerFamily = {
  label: "flower",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return (
      FLOWER_ALIASES.has(subjectGuess) ||
      recognized.some((item) => FLOWER_ALIASES.has(item)) ||
      analysis.flowerLike === true
    );
  },
  planScene() {
    return {
      worldFamily: "garden_world",
      setting: "blooming_garden_day",
      emotionalGoal: "growth",
      communicationIntent: "notice",
      completionTargets: ["sun", "garden", "butterfly"],
      supports: ["sun", "butterfly", "garden"],
      beats: [
        "Your flower appears in the garden first.",
        "The garden grows around it.",
        "The sun brightens and a butterfly comes near.",
        "The whole place feels lively and ready to bloom.",
      ],
      visualStyle: "flower_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "garden_bloom_build",
      motions: ["garden_reveal", "sunrise", "butterfly_arrive", "gentle_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Garden Bloom",
      storyLine: "Your flower blooms in a bright garden while the day wakes up around it.",
      promptLine: "The flower is blooming in the garden.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "flower",
      title: "Garden Bloom",
      story:
        "Your flower grows in a bright little garden, the sun warms the sky, and a butterfly drifts nearby.",
      beats: [
        "Your flower appears first.",
        "A little garden grows underneath it.",
        "The sun brightens the day.",
        "A butterfly drifts near and the whole place feels alive."
      ],
      worldFamily: "garden_world",
      setting: "blooming_garden_day",
      emotionalGoal: "growth",
      communicationIntent: "notice",
      completionTargets: ["sun", "garden", "butterfly"],
      visualStyle: "flower_family_v1",
      sceneElements: ["flower", "sun", "garden", "butterfly"],
      worldTag: "garden_bloom_day",
      feelingLine: "The day feels bright, alive, and full of growth.",
      storyLine: "Your flower blooms in a bright garden while the day wakes up around it.",
      supportObjects: [
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" },
        { id: "support_butterfly", label: "butterfly", confidence: 0.78, role: "support" }
      ],
      scene: {
        familyLabel: "flower",
        clipVersion: "engine-flower-v3",
        worldVariant: "flower",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.32,
        heroRegion: {
          left: 0.24,
          right: 0.76,
          top: 0.35,
          bottom: 0.85,
          scaleX: 0.68,
          scaleY: 0.8,
          verticalShift: 0.01,
          anchorMode: "ground",
          anchorY: 0.82,
        },
        heroRisePx: 1.5,
        heroSwayPx: 0.9,
        heroStrokeScale: 1.34,
        heroBounceFactor: 0.00006,
        sunRevealStart: 0.14,
        sunRevealEnd: 0.3,
        sunRadius: 52,
        sunSide: "left",
        hillRevealStart: 0.18,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.96,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.96,
        settleRevealStart: 0.34,
        settleRevealEnd: 0.82,
        pathRevealStart: 0.9,
        pathRevealEnd: 0.96,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: true,
        showFlowers: true,
        theme: {
          skyTopStart: "#718096",
          skyTopEnd: "#93c5fd",
          skyMidStart: "#e0f2fe",
          skyMidEnd: "#ecfeff",
          skyBottomStart: "#fefce8",
          skyBottomEnd: "#d9f99d",
          flowerA: "#f472b6",
          flowerB: "#f9e2af",
          gardenFill: "#dcfce7",
          gardenStroke: "#4ade80",
          meadowGlow: "#d9f99d",
        },
      },
    });
  },
};

module.exports = flowerFamily;
