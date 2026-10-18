const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const MAGIC_ALIASES = new Set(["abstract_magic", "magic", "abstract", "creative", "shape", "shapes"]);

const abstractMagicFamily = {
  label: "abstract_magic",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return MAGIC_ALIASES.has(subjectGuess) || recognized.some((item) => MAGIC_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "magic_world",
      worldVariant: "abstract_magic",
      setting: "sparkle_shape_garden",
      emotionalGoal: "magical",
      communicationIntent: "notice",
      completionTargets: ["sparkles", "soft_ribbons", "glow_shapes"],
      supports: ["sparkles", "soft_ribbons", "glow_shapes"],
      beats: [
        "Your shape becomes the center of a magic world.",
        "Soft sparkles gather around the child drawing.",
        "Glowing ribbons and little lights appear nearby.",
        "The whole scene feels dreamy and magical.",
      ],
      visualStyle: "abstract_magic_family_v1",
      anchorMode: "float",
      drawingMood: "magical",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "shape_magic_glow",
      motions: ["soft_float", "sparkle_reveal", "glow_ribbon"],
    };
  },
  planCommunication() {
    return {
      title: "Magic Shapes",
      storyLine: "Your shapes float in a sparkle world that keeps the child drawing front and center.",
      promptLine: "The shapes are moving in a magic world.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "abstract_magic",
      title: "Magic Shapes",
      story:
        "Your shapes stay front and center while a soft sparkle world grows around them, adding light motion and gentle magic without replacing the drawing.",
      beats: [
        "Your drawing appears first.",
        "Soft sparkles and ribbons gather around it.",
        "Glowing shapes add motion without covering the child lines.",
        "The whole world feels dreamy and magical."
      ],
      worldFamily: "magic_world",
      setting: "sparkle_shape_garden",
      emotionalGoal: "magical",
      communicationIntent: "notice",
      completionTargets: ["sparkles", "soft_ribbons", "glow_shapes"],
      visualStyle: "abstract_magic_family_v1",
      sceneElements: ["magic_shapes", "sparkles", "glow_ribbons", "soft_light"],
      worldTag: "sparkle_shape_garden",
      feelingLine: "The world feels dreamy, soft, and magical.",
      storyLine: "Your shapes float in a sparkle world that keeps the child drawing front and center.",
      supportObjects: [
        { id: "support_sparkles", label: "sparkles", confidence: 0.88, role: "support" },
        { id: "support_glow", label: "glow shapes", confidence: 0.76, role: "support" }
      ],
      scene: {
        familyLabel: "abstract_magic",
        clipVersion: "engine-abstract-magic-v2",
        worldVariant: "abstract_magic",
        width: 768,
        height: 768,
        totalFrames: 38,
        frameDurationMs: 170,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.26,
        heroRegion: {
          left: 0.18,
          right: 0.82,
          top: 0.2,
          bottom: 0.66,
          scaleX: 0.88,
          scaleY: 0.9,
          verticalShift: 0.005,
          anchorMode: "float",
          anchorY: 0.5,
        },
        heroRisePx: 2.4,
        heroSwayPx: 1.8,
        heroStrokeScale: 1.3,
        heroBounceFactor: 0.00006,
        sunRevealStart: 0.92,
        sunRevealEnd: 0.98,
        hillRevealStart: 0.16,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.24,
        settleRevealEnd: 0.88,
        pathRevealStart: 0.92,
        pathRevealEnd: 0.98,
        showHill: false,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        theme: {
          hideClouds: true,
          hideWarmGlow: true,
          skyTopStart: "#22143a",
          skyTopEnd: "#5b21b6",
          skyMidStart: "#312e81",
          skyMidEnd: "#8b5cf6",
          skyBottomStart: "#581c87",
          skyBottomEnd: "#d8b4fe",
          cloudColor: "#f3e8ff",
          magicRibbonStroke: "#f0abfc",
          glowShapeFill: "#f5d0fe",
        },
      },
    });
  },
};

module.exports = abstractMagicFamily;
