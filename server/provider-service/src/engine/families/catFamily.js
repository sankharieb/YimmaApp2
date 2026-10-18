const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const CAT_ALIASES = new Set(["cat", "kitty", "kitten", "pet cat"]);

const catFamily = {
  label: "cat",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return CAT_ALIASES.has(subjectGuess) || recognized.some((item) => CAT_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "cozy_home_world",
      worldVariant: "cat",
      setting: "cozy_window_corner",
      emotionalGoal: "comfort",
      communicationIntent: "notice",
      completionTargets: ["window_light", "cushion", "cozy_corner"],
      supports: ["window_light", "cushion", "soft_home"],
      beats: [
        "Your cat appears in a cozy home corner.",
        "Warm window light settles around the drawing.",
        "A soft resting place appears nearby.",
        "The whole scene feels quiet, warm, and safe.",
      ],
      visualStyle: "cat_family_v1",
      anchorMode: "ground",
      drawingMood: "cozy",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "cat_window_rest",
      motions: ["soft_glow", "tiny_stretch", "settle_pause"],
    };
  },
  planCommunication() {
    return {
      title: "Cozy Cat",
      storyLine: "Your cat rests in a cozy window place with warm light and a calm little home feeling.",
      promptLine: "The cat is resting at home.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "cat",
      title: "Cozy Cat",
      story:
        "Your cat comes to life in a cozy home place, warm window light settles nearby, and the whole scene feels quiet, soft, and safe.",
      beats: [
        "Your cat appears first.",
        "Warm home light fills the scene.",
        "A cushion and home corner settle around the drawing.",
        "The whole place feels calm, cozy, and safe."
      ],
      worldFamily: "cozy_home_world",
      setting: "cozy_window_corner",
      emotionalGoal: "comfort",
      communicationIntent: "notice",
      completionTargets: ["window_light", "cushion", "cozy_corner"],
      visualStyle: "cat_family_v1",
      sceneElements: ["cat", "window_light", "house", "cozy_corner", "soft_home"],
      worldTag: "cozy_window_corner",
      feelingLine: "The home feels warm, cozy, and quiet.",
      storyLine: "Your cat rests in a cozy window place with warm light and a calm little home feeling.",
      supportObjects: [
        { id: "support_window", label: "window_light", confidence: 0.82, role: "support" },
        { id: "support_cushion", label: "cushion", confidence: 0.75, role: "support" }
      ],
      scene: {
        familyLabel: "cat",
        clipVersion: "engine-cat-v1",
        worldVariant: "cat",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 190,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.22,
        heroRegion: {
          left: 0.24,
          right: 0.62,
          top: 0.28,
          bottom: 0.66,
          scaleX: 0.82,
          scaleY: 0.84,
          verticalShift: 0.01,
          anchorMode: "ground",
          anchorY: 0.64,
        },
        heroRisePx: 0.8,
        heroSwayPx: 1.1,
        heroStrokeScale: 1.34,
        heroBounceFactor: 0.00006,
        sunRevealStart: 0.9,
        sunRevealEnd: 0.96,
        hillRevealStart: 0.2,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.12,
        houseRevealEnd: 0.34,
        treeRevealStart: 0.9,
        treeRevealEnd: 0.96,
        settleRevealStart: 0.3,
        settleRevealEnd: 0.86,
        pathRevealStart: 0.92,
        pathRevealEnd: 0.98,
        showHill: false,
        showHomeyardGround: true,
        showHouseSupport: true,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        showFlowers: false,
        showFence: false,
        showMailbox: false,
        theme: {
          hideClouds: true,
          skyTopStart: "#6b5b95",
          skyTopEnd: "#fbcfe8",
          skyMidStart: "#f5e1ff",
          skyMidEnd: "#fef3c7",
          skyBottomStart: "#fff7ed",
          skyBottomEnd: "#fde68a",
          gardenFill: "#fef3c7",
          gardenStroke: "#f59e0b",
          houseRoof: "#9a3412",
          houseWall: "#92400e",
          houseGlow: "#fde68a",
          door: "#fb923c",
        },
      },
    });
  },
};

module.exports = catFamily;
