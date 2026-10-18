const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const STAR_ALIASES = new Set(["star", "little star", "sparkle star"]);

const starFamily = {
  label: "star",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return STAR_ALIASES.has(subjectGuess) || recognized.some((item) => STAR_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "sparkle_world",
      worldVariant: "star",
      setting: "twinkle_night_sky",
      emotionalGoal: "wonder",
      communicationIntent: "notice",
      completionTargets: ["little_lights", "soft_cloud", "sparkle_sky"],
      supports: ["little_lights", "soft_cloud", "sparkle_sky"],
      beats: [
        "Your star lights up the night sky.",
        "Tiny lights begin to twinkle nearby.",
        "Soft clouds and sparkles make the sky feel alive.",
        "The whole scene feels dreamy, bright, and full of wonder.",
      ],
      visualStyle: "star_family_v1",
      anchorMode: "sky",
      drawingMood: "magical",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "star_twinkle_glow",
      motions: ["twinkle", "soft_glow", "sparkle_drift"],
    };
  },
  planCommunication() {
    return {
      title: "Twinkle Star",
      storyLine: "Your star twinkles in the night sky and fills the scene with gentle sparkle light.",
      promptLine: "The star is twinkling at night.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "star",
      title: "Twinkle Star",
      story:
        "Your star twinkles in the night sky, little lights gather around it, and the whole scene feels dreamy, bright, and gentle.",
      beats: [
        "Your star appears first.",
        "The night sky deepens around the drawing.",
        "Tiny lights and soft sparkles gather nearby.",
        "The whole sky feels bright, dreamy, and full of wonder."
      ],
      worldFamily: "sparkle_world",
      setting: "twinkle_night_sky",
      emotionalGoal: "wonder",
      communicationIntent: "notice",
      completionTargets: ["little_lights", "soft_cloud", "sparkle_sky"],
      visualStyle: "star_family_v1",
      sceneElements: ["star", "little_lights", "soft_cloud", "night_sparkle"],
      worldTag: "twinkle_night_sky",
      feelingLine: "The night feels sparkly, dreamy, and gently bright.",
      storyLine: "Your star twinkles in the night sky and fills the scene with gentle sparkle light.",
      supportObjects: [
        { id: "support_lights", label: "little lights", confidence: 0.82, role: "support" },
        { id: "support_cloud", label: "soft cloud", confidence: 0.7, role: "support" }
      ],
      scene: {
        familyLabel: "star",
        clipVersion: "engine-star-v1",
        worldVariant: "star",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.04,
        skyBrightenEnd: 0.14,
        heroRegion: {
          left: 0.22,
          right: 0.78,
          top: 0.14,
          bottom: 0.34,
          scaleX: 0.82,
          scaleY: 0.82,
          verticalShift: -0.005,
          anchorMode: "sky",
          anchorY: 0.22,
        },
        heroRisePx: 0.8,
        heroSwayPx: 1.2,
        heroStrokeScale: 1.3,
        heroBounceFactor: 0.00005,
        sunRevealStart: 0.94,
        sunRevealEnd: 0.99,
        hillRevealStart: 0.94,
        hillRevealEnd: 0.99,
        houseRevealStart: 0.94,
        houseRevealEnd: 0.99,
        treeRevealStart: 0.94,
        treeRevealEnd: 0.99,
        settleRevealStart: 0.22,
        settleRevealEnd: 0.88,
        pathRevealStart: 0.94,
        pathRevealEnd: 0.99,
        showHill: false,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        showStars: true,
        sparkles: true,
        theme: {
          hideWarmGlow: true,
          skyTopStart: "#111827",
          skyTopEnd: "#312e81",
          skyMidStart: "#1f2937",
          skyMidEnd: "#4338ca",
          skyBottomStart: "#0f172a",
          skyBottomEnd: "#1e1b4b",
          cloudColor: "#dbeafe",
          starFill: "#fde68a",
        },
      },
    });
  },
};

module.exports = starFamily;
