const { cleanSubjectLabel, uniqStrings } = require("./helpers");
const { renderSkySceneProviderResponse } = require("./engine/render/skySceneRenderer");

function looksLikeRainbow(payload) {
  const input = payload && typeof payload === "object" ? payload.input || payload : {};
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const subjectGuess = cleanSubjectLabel(drawing.subjectGuess);
  const recognized = uniqStrings(drawing.recognizedSubjects, 6);
  return subjectGuess === "rainbow" || recognized.includes("rainbow");
}

async function generateRainbowProviderResponse(payload, baseUrl) {
  return renderSkySceneProviderResponse(payload, baseUrl, {
    label: "rainbow",
    title: "Rainbow Day",
    story:
      "The rain grows soft, your rainbow becomes the center of the sky, the sun comes out, and a bright safe day settles with a little home and tree below.",
    beats: [
      "Rain is still falling, but it starts to soften.",
      "Your rainbow draws across the sky and becomes the center.",
      "The sun comes out and the sky turns bright.",
      "A little hill, house, and tree arrive in the happy day.",
      "Now your rainbow lives inside a safe bright world."
    ],
    worldFamily: "sky_world",
    setting: "after_rain_happy_day",
    emotionalGoal: "joy",
    communicationIntent: "notice",
    completionTargets: ["sun", "house", "tree"],
    visualStyle: "rainbow_family_v2",
    sceneElements: ["sun", "house", "tree", "ground", "happy_sky"],
    worldTag: "bright_day_after_rain",
    feelingLine: "The day feels bright, safe, and happy after the rain.",
    storyLine: "Your rainbow comes alive, the sun comes out, and a little world settles into a happy day.",
    supportObjects: [
      { id: "support_sun", label: "sun", confidence: 0.9, role: "support" },
      { id: "support_house", label: "house", confidence: 0.84, role: "support" },
      { id: "support_tree", label: "tree", confidence: 0.8, role: "support" }
    ],
    scene: {
      familyLabel: "rainbow",
      clipVersion: "engine-rainbow-v1",
      width: 768,
      height: 768,
      totalFrames: 40,
      frameDurationMs: 170,
      heroTrimMode: "arch",
      guideTrimMode: "arch",
      weather: "rain",
      skyBrightenStart: 0.12,
      skyBrightenEnd: 0.56,
      heroRegion: {
        left: 0.08,
        right: 0.92,
        top: 0.08,
        bottom: 0.44,
        scaleX: 0.98,
        scaleY: 1.02,
        verticalShift: 0.02,
      },
      heroRisePx: 6,
      heroSwayPx: 1.4,
      heroStrokeScale: 1.55,
      heroBounceFactor: 0.00035,
      sunRevealStart: 0.24,
      sunRevealEnd: 0.46,
      sunRadius: 58,
      sunSide: "left",
      rainFadeStart: 0.05,
      rainFadeEnd: 0.22,
      hillRevealStart: 0.18,
      hillRevealEnd: 0.34,
      houseRevealStart: 0.28,
      houseRevealEnd: 0.46,
      treeRevealStart: 0.32,
      treeRevealEnd: 0.52,
      settleRevealStart: 0.44,
      settleRevealEnd: 1,
      pathRevealStart: 0.46,
      pathRevealEnd: 0.7,
    },
  });
}

module.exports = {
  looksLikeRainbow,
  generateRainbowProviderResponse,
};
