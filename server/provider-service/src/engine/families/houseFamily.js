const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const HOUSE_ALIASES = new Set(["house", "home"]);

const houseFamily = {
  label: "house",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return (
      HOUSE_ALIASES.has(subjectGuess) ||
      recognized.some((item) => HOUSE_ALIASES.has(item)) ||
      analysis.houseLike === true
    );
  },
  planScene() {
    return {
      worldFamily: "cozy_world",
      setting: "safe_house_day",
      emotionalGoal: "safety",
      communicationIntent: "notice",
      completionTargets: ["sun", "hill", "tree"],
      supports: ["sun", "hill", "tree", "path"],
      beats: [
        "Your house appears first.",
        "A green hill grows around it.",
        "The sun and tree arrive nearby.",
        "The whole place feels safe and welcoming.",
      ],
      visualStyle: "house_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "home_world_build",
      motions: ["hill_reveal", "sunrise", "tree_reveal", "path_draw"],
    };
  },
  planCommunication() {
    return {
      title: "Home Day",
      storyLine: "Your house becomes a safe little place in a bright day.",
      promptLine: "The house feels safe.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "house",
      title: "Home Day",
      story:
        "Your house settles onto a green hill, the sun comes out, and a tree and path make the whole place feel safe.",
      beats: [
        "Your house appears first.",
        "A hill grows underneath the house.",
        "The sun comes out and a tree appears.",
        "A path settles in and the place feels safe."
      ],
      worldFamily: "cozy_world",
      setting: "safe_house_day",
      emotionalGoal: "safety",
      communicationIntent: "notice",
      completionTargets: ["sun", "hill", "tree"],
      visualStyle: "house_family_v1",
      sceneElements: ["house", "sun", "hill", "tree", "path"],
      worldTag: "safe_house_day",
      feelingLine: "The place feels safe, warm, and welcoming.",
      storyLine: "Your house becomes a safe little place in a bright day.",
      supportObjects: [
        { id: "support_tree", label: "tree", confidence: 0.82, role: "support" },
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" }
      ],
      scene: {
        familyLabel: "house",
        clipVersion: "engine-house-v1",
        worldVariant: "house",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.1,
        skyBrightenEnd: 0.34,
        heroRegion: {
          left: 0.18,
          right: 0.46,
          top: 0.38,
          bottom: 0.78,
          scaleX: 0.86,
          scaleY: 0.88,
          verticalShift: 0,
          anchorMode: "homeyard",
          anchorY: 0.72,
        },
        heroRisePx: 2,
        heroSwayPx: 0.4,
        heroStrokeScale: 1.38,
        heroBounceFactor: 0.00005,
        sunRevealStart: 0.14,
        sunRevealEnd: 0.32,
        sunRadius: 52,
        sunSide: "left",
        hillRevealStart: 0.16,
        hillRevealEnd: 0.3,
        houseRevealStart: 0.08,
        houseRevealEnd: 0.16,
        treeRevealStart: 0.28,
        treeRevealEnd: 0.42,
        settleRevealStart: 0.4,
        settleRevealEnd: 0.82,
        pathRevealStart: 0.32,
        pathRevealEnd: 0.56,
        showHouseSupport: false,
        showTreeSupport: true,
        showPathSupport: false,
        showButterfly: false,
        showFence: true,
        showMailbox: true,
        theme: {
          skyTopStart: "#64748b",
          skyTopEnd: "#7dd3fc",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#fef3c7",
          skyBottomStart: "#fff7ed",
          skyBottomEnd: "#fefce8",
          hillFill: "#dcfce7",
          hillStroke: "#22c55e",
          meadowGlow: "#bbf7d0",
          houseRoof: "#b45309",
          houseWall: "#7c2d12",
          houseGlow: "#fde68a",
          door: "#fb923c",
          treeLeaf: "#65a30d",
          treeLeafGlow: "#d9f99d",
        },
      },
    });
  },
};

module.exports = houseFamily;
