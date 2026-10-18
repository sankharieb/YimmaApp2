const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const MOON_ALIASES = new Set(["moon", "crescent moon", "night moon"]);

const moonFamily = {
  label: "moon",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return MOON_ALIASES.has(subjectGuess) || recognized.some((item) => MOON_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "bedtime_world",
      worldVariant: "moon",
      setting: "sleepy_night",
      emotionalGoal: "rest",
      communicationIntent: "soothe",
      completionTargets: ["stars", "soft_cloud", "night_glow"],
      supports: ["stars", "soft_cloud", "night_glow"],
      beats: [
        "Your moon glows in the bedtime sky.",
        "Little stars and soft clouds gather nearby.",
        "The night settles into a calm dreamy place.",
        "The whole scene feels sleepy, safe, and gentle.",
      ],
      visualStyle: "moon_family_v1",
      anchorMode: "sky",
      drawingMood: "dreamy",
    };
  },
  planMotion() {
    return {
      durationMs: 6600,
      loop: true,
      style: "moon_glow_drift",
      motions: ["night_glow", "slow_drift", "star_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Moon Night",
      storyLine: "Your moon shines over a sleepy sky that feels calm and ready for bedtime.",
      promptLine: "The moon is glowing at night.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "moon",
      title: "Moon Night",
      story:
        "Your moon shines in a sleepy night sky, tiny stars gather around it, and the whole place feels calm, dreamy, and safe.",
      beats: [
        "Your moon appears first.",
        "The night sky softens around the drawing.",
        "Tiny stars and clouds gather nearby.",
        "The whole scene feels calm, sleepy, and safe."
      ],
      worldFamily: "bedtime_world",
      setting: "sleepy_night",
      emotionalGoal: "rest",
      communicationIntent: "soothe",
      completionTargets: ["stars", "soft_cloud", "night_glow"],
      visualStyle: "moon_family_v1",
      sceneElements: ["moon", "stars", "soft_cloud", "night_sky"],
      worldTag: "sleepy_night",
      feelingLine: "The night feels sleepy, gentle, and safe.",
      storyLine: "Your moon shines over a sleepy sky that feels calm and ready for bedtime.",
      supportObjects: [
        { id: "support_stars", label: "stars", confidence: 0.84, role: "support" },
        { id: "support_cloud", label: "soft cloud", confidence: 0.73, role: "support" }
      ],
      scene: {
        familyLabel: "moon",
        clipVersion: "engine-moon-v1",
        worldVariant: "moon",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 190,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.02,
        skyBrightenEnd: 0.08,
        heroRegion: {
          left: 0.18,
          right: 0.82,
          top: 0.12,
          bottom: 0.34,
          scaleX: 0.84,
          scaleY: 0.84,
          verticalShift: -0.01,
          anchorMode: "sky",
          anchorY: 0.2,
        },
        heroRisePx: 0.6,
        heroSwayPx: 0.9,
        heroStrokeScale: 1.32,
        heroBounceFactor: 0.00004,
        sunRevealStart: 0.92,
        sunRevealEnd: 0.98,
        hillRevealStart: 0.9,
        hillRevealEnd: 0.96,
        houseRevealStart: 0.94,
        houseRevealEnd: 0.99,
        treeRevealStart: 0.94,
        treeRevealEnd: 0.99,
        settleRevealStart: 0.24,
        settleRevealEnd: 0.9,
        pathRevealStart: 0.94,
        pathRevealEnd: 0.99,
        showHill: false,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        showStars: true,
        sparkles: false,
        theme: {
          hideWarmGlow: true,
          skyTopStart: "#020617",
          skyTopEnd: "#0f172a",
          skyMidStart: "#0f172a",
          skyMidEnd: "#1e293b",
          skyBottomStart: "#111827",
          skyBottomEnd: "#1f2937",
          cloudColor: "#cbd5e1",
          starFill: "#fde68a",
        },
      },
    });
  },
};

module.exports = moonFamily;
