const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const EXPLICIT_NON_RAINBOW_FAMILIES = new Set([
  "sun",
  "cloud",
  "tree",
  "house",
  "person",
  "car",
  "flower",
  "bird",
  "plane",
  "fish",
  "rocket",
  "abstract_magic",
]);

function looksLikeRainbow(analysis) {
  const explicitSubject = String(analysis.subjectGuess || "").trim().toLowerCase();
  const recognized = Array.isArray(analysis.recognizedSubjects) ? analysis.recognizedSubjects : [];
  if (EXPLICIT_NON_RAINBOW_FAMILIES.has(explicitSubject)) {
    return false;
  }
  if (recognized.some((label) => EXPLICIT_NON_RAINBOW_FAMILIES.has(String(label || "").trim().toLowerCase()))) {
    return false;
  }
  return (
    analysis.subjectGuess === "rainbow" ||
    analysis.recognizedSubjects.includes("rainbow") ||
    (Number(analysis.archLikeCount || 0) >= 1 &&
      Number(analysis.uniqueStrokeColorCount || 0) >= 3)
  );
}

const rainbowFamily = {
  label: "rainbow",
  matches(analysis) {
    return (
      looksLikeRainbow(analysis)
    );
  },
  planScene() {
    return {
      worldFamily: "sky_world",
      setting: "after_rain_happy_day",
      emotionalGoal: "joy",
      communicationIntent: "notice",
      completionTargets: ["sun", "house", "tree"],
      supports: ["sun", "sparkles", "house", "tree", "hill"],
      beats: [
        "Rain starts soft and the sky holds steady.",
        "Your rainbow becomes the center of the sky.",
        "The sun arrives and the day grows bright.",
        "A little hill, house, and tree settle into place.",
        "The whole scene feels safe, bright, and happy."
      ],
      visualStyle: "rainbow_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 7000,
      loop: true,
      style: "weather_to_bright_day",
      motions: ["rain_fade", "sun_rise", "world_reveal", "hero_glow"],
    };
  },
  planCommunication() {
    return {
      title: "Rainbow Day",
      storyLine:
        "Your rainbow comes alive after the rain and a bright happy day appears around it.",
      promptLine: "The rainbow came after the rain.",
    };
  },
  async render({ payload, baseUrl }) {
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
        clipVersion: "engine-rainbow-v4",
        worldVariant: "rainbow",
        width: 768,
        height: 768,
        totalFrames: 40,
        frameDurationMs: 170,
        heroTrimMode: "arch",
        guideTrimMode: "arch",
        weather: "rain",
        skyBrightenStart: 0.12,
        skyBrightenEnd: 0.5,
        heroRegion: {
          left: 0.08,
          right: 0.92,
          top: 0.08,
          bottom: 0.44,
          scaleX: 0.98,
          scaleY: 1.02,
          verticalShift: 0.02,
          anchorMode: "sky",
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
        hillRevealEnd: 0.3,
        houseRevealStart: 0.24,
        houseRevealEnd: 0.4,
        treeRevealStart: 0.28,
        treeRevealEnd: 0.46,
        settleRevealStart: 0.4,
        settleRevealEnd: 1,
        pathRevealStart: 0.42,
        pathRevealEnd: 0.62,
        showHouseSupport: true,
        showTreeSupport: true,
        showPathSupport: true,
        showButterfly: true,
        theme: {
          skyTopStart: "#475569",
          skyTopEnd: "#60a5fa",
          skyMidStart: "#c7d2fe",
          skyMidEnd: "#bfdbfe",
          skyBottomStart: "#e0f2fe",
          skyBottomEnd: "#fef9c3",
          hillFill: "#d9f99d",
          hillStroke: "#22c55e",
          meadowGlow: "#86efac",
          houseRoof: "#b45309",
          houseWall: "#7c2d12",
          houseGlow: "#fde68a",
          door: "#fb923c",
          treeStroke: "#7c2d12",
          treeLeaf: "#16a34a",
          treeLeafGlow: "#bbf7d0",
          pathGlow: "#fef3c7",
          pathStroke: "#f59e0b",
        },
        timelineGraph: {
          sky: {
            brighten: { keyframes: [{ at: 0, value: 0 }, { at: 0.12, value: 0 }, { at: 0.56, value: 1 }] },
            cloudDrift: { keyframes: [{ at: 0, value: 0 }, { at: 0.4, value: 52 }, { at: 1, value: 88 }] },
            cloudOpacity: { keyframes: [{ at: 0, value: 0.48 }, { at: 0.56, value: 0.28 }, { at: 1, value: 0.18 }] },
            warmGlow: { keyframes: [{ at: 0, value: 0.08 }, { at: 0.56, value: 0.4 }, { at: 1, value: 0.46 }] }
          },
          weather: {
            rainOpacity: { keyframes: [{ at: 0, value: 0.92 }, { at: 0.08, value: 0.92 }, { at: 0.22, value: 0.08 }, { at: 0.32, value: 0 }] },
            dropOffset: { keyframes: [{ at: 0, value: 0 }, { at: 0.5, value: 10 }, { at: 1, value: 20 }] }
          },
          sun: {
            reveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.24, value: 0 }, { at: 0.46, value: 1 }] },
            radius: { keyframes: [{ at: 0, value: 0 }, { at: 0.46, value: 28 }, { at: 1, value: 34 }] },
            pulse: { keyframes: [{ at: 0, value: 1 }, { at: 0.7, value: 1.02 }, { at: 1, value: 1.03 }] }
          },
          world: {
            hillReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.18, value: 0 }, { at: 0.34, value: 1 }] },
            houseReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.28, value: 0 }, { at: 0.46, value: 1 }] },
            treeReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.32, value: 0 }, { at: 0.52, value: 1 }] },
            settleReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.44, value: 0 }, { at: 1, value: 1 }] },
            pathReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.46, value: 0 }, { at: 0.7, value: 1 }] },
            hillLift: { keyframes: [{ at: 0, value: 90 }, { at: 0.18, value: 90 }, { at: 0.34, value: 0 }] }
          },
          hero: {
            reveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.08, value: 0 }, { at: 0.38, value: 1 }] },
            rise: { keyframes: [{ at: 0, value: 0 }, { at: 0.2, value: 0 }, { at: 0.5, value: 6 }] },
            sway: { keyframes: [{ at: 0, value: 0 }, { at: 0.55, value: 1.1 }, { at: 1, value: 1.6 }] },
            glow: { keyframes: [{ at: 0, value: 0.14 }, { at: 0.16, value: 0.14 }, { at: 0.48, value: 0.56 }, { at: 1, value: 0.62 }] },
            bounce: { keyframes: [{ at: 0, value: 1 }, { at: 0.48, value: 1 }, { at: 1, value: 1.03 }] },
            sparkleReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.62, value: 0 }, { at: 1, value: 1 }] },
            sheenReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.4, value: 0 }, { at: 0.76, value: 1 }] },
            sparkleDrift: { keyframes: [{ at: 0, value: 0 }, { at: 0.62, value: 0 }, { at: 1, value: 72 }] }
          }
        }
      },
    });
  },
};

module.exports = rainbowFamily;
