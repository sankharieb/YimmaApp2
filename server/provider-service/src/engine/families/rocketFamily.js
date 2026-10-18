const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const ROCKET_ALIASES = new Set(["rocket", "spaceship", "ship", "space"]);

const rocketFamily = {
  label: "rocket",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return ROCKET_ALIASES.has(subjectGuess) || recognized.some((item) => ROCKET_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "space_world",
      worldVariant: "rocket",
      setting: "star_launch_night",
      emotionalGoal: "adventure",
      communicationIntent: "notice",
      completionTargets: ["stars", "launch_trail", "planet"],
      supports: ["stars", "planet", "launch_trail"],
      beats: [
        "Your rocket points into a starry sky.",
        "A soft launch trail glows behind the drawing.",
        "Stars and a nearby planet appear around it.",
        "The whole world feels adventurous and magical.",
      ],
      visualStyle: "rocket_family_v1",
      anchorMode: "air",
      drawingMood: "adventurous",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "space_launch_float",
      motions: ["launch_trail", "star_twinkle", "gentle_climb"],
    };
  },
  planCommunication() {
    return {
      title: "Rocket Space",
      storyLine: "Your rocket launches into a starry space world with a glowing trail.",
      promptLine: "The rocket is flying through space.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "rocket",
      title: "Rocket Space",
      story:
        "Your rocket lifts into a starry space world, a glowing trail follows behind it, and nearby stars make the whole scene feel ready for adventure.",
      beats: [
        "Your rocket appears first.",
        "A glowing launch trail follows behind it.",
        "Stars and a little planet appear nearby.",
        "The whole sky feels adventurous and magical."
      ],
      worldFamily: "space_world",
      setting: "star_launch_night",
      emotionalGoal: "adventure",
      communicationIntent: "notice",
      completionTargets: ["stars", "launch_trail", "planet"],
      visualStyle: "rocket_family_v1",
      sceneElements: ["rocket", "stars", "launch_trail", "planet"],
      worldTag: "star_launch_night",
      feelingLine: "Space feels bright, magical, and full of adventure.",
      storyLine: "Your rocket launches into a starry space world with a glowing trail.",
      supportObjects: [
        { id: "support_stars", label: "stars", confidence: 0.86, role: "support" },
        { id: "support_planet", label: "planet", confidence: 0.74, role: "support" }
      ],
      scene: {
        familyLabel: "rocket",
        clipVersion: "engine-rocket-v2",
        worldVariant: "rocket",
        width: 768,
        height: 768,
        totalFrames: 38,
        frameDurationMs: 170,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.06,
        skyBrightenEnd: 0.22,
        heroRegion: {
          left: 0.23,
          right: 0.77,
          top: 0.2,
          bottom: 0.58,
          scaleX: 0.78,
          scaleY: 0.84,
          verticalShift: -0.035,
          anchorMode: "air",
          anchorY: 0.32,
        },
        heroRisePx: 7,
        heroSwayPx: 0.8,
        heroStrokeScale: 1.32,
        heroBounceFactor: 0.00014,
        sunRevealStart: 0.92,
        sunRevealEnd: 0.98,
        hillRevealStart: 0.14,
        hillRevealEnd: 0.3,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.22,
        settleRevealEnd: 0.86,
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
          skyTopStart: "#020617",
          skyTopEnd: "#312e81",
          skyMidStart: "#111827",
          skyMidEnd: "#4338ca",
          skyBottomStart: "#172554",
          skyBottomEnd: "#2563eb",
          cloudColor: "#a5b4fc",
          starFill: "#fef3c7",
          planetFill: "#c4b5fd",
          launchTrailFill: "#f9a8d4",
        },
      },
    });
  },
};

module.exports = rocketFamily;
