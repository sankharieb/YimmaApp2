const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const treeFamily = {
  label: "tree",
  matches(analysis) {
    return analysis.subjectGuess === "tree" || analysis.recognizedSubjects.includes("tree");
  },
  planScene() {
    return {
      worldFamily: "nature_world",
      setting: "gentle_tree_day",
      emotionalGoal: "grounded",
      communicationIntent: "notice",
      completionTargets: ["sun", "hill", "path"],
      supports: ["sun", "hill", "path", "butterfly"],
      beats: [
        "Your tree stands in the middle of the day.",
        "The hill rises underneath it.",
        "Sunlight arrives and a path curves nearby.",
        "The tree feels strong and steady in the calm day.",
      ],
      visualStyle: "tree_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "tree_world_build",
      motions: ["hill_reveal", "sunrise", "path_draw", "gentle_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Tree Day",
      storyLine: "Your tree stands strong while the hill and sunlight appear around it.",
      promptLine: "The tree is standing tall.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "tree",
      title: "Tree Day",
      story:
        "Your tree stands strong on a green hill, sunlight arrives, and a calm little path appears nearby.",
      beats: [
        "Your tree stands in the scene first.",
        "A green hill rises under the tree.",
        "The sun brightens the day.",
        "A path appears and the whole place feels calm."
      ],
      worldFamily: "nature_world",
      setting: "gentle_tree_day",
      emotionalGoal: "grounded",
      communicationIntent: "notice",
      completionTargets: ["sun", "hill", "path"],
      visualStyle: "tree_family_v1",
      sceneElements: ["tree", "hill", "sun", "path", "calm_sky"],
      worldTag: "gentle_tree_day",
      feelingLine: "The day feels steady, calm, and safe.",
      storyLine: "Your tree stands strong while the hill and sunlight appear around it.",
      supportObjects: [
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" },
        { id: "support_hill", label: "hill", confidence: 0.84, role: "support" }
      ],
      scene: {
        familyLabel: "tree",
        clipVersion: "engine-tree-v1",
        worldVariant: "tree",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.36,
        heroRegion: {
          left: 0.34,
          right: 0.7,
          top: 0.18,
          bottom: 0.76,
          scaleX: 0.82,
          scaleY: 0.9,
          verticalShift: 0,
          anchorMode: "ground",
          anchorY: 0.72,
        },
        heroRisePx: 2,
        heroSwayPx: 0.8,
        heroStrokeScale: 1.42,
        heroBounceFactor: 0.00008,
        sunRevealStart: 0.16,
        sunRevealEnd: 0.32,
        sunRadius: 52,
        sunSide: "left",
        hillRevealStart: 0.18,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.9,
        houseRevealEnd: 0.95,
        treeRevealStart: 0.08,
        treeRevealEnd: 0.14,
        settleRevealStart: 0.36,
        settleRevealEnd: 0.84,
        pathRevealStart: 0.34,
        pathRevealEnd: 0.58,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: true,
        showButterfly: false,
        showFlowers: true,
        theme: {
          skyTopStart: "#6b7280",
          skyTopEnd: "#7dd3fc",
          skyMidStart: "#d9f99d",
          skyMidEnd: "#d1fae5",
          skyBottomStart: "#f0fdf4",
          skyBottomEnd: "#ecfccb",
          hillFill: "#bbf7d0",
          hillStroke: "#16a34a",
          meadowGlow: "#86efac",
          pathGlow: "#fef3c7",
          pathStroke: "#facc15",
          flowerA: "#f472b6",
          flowerB: "#fde68a",
        },
      },
    });
  },
};

module.exports = treeFamily;
