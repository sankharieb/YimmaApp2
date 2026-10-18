const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const sunFamily = {
  label: "sun",
  matches(analysis) {
    return (
      analysis.subjectGuess === "sun" ||
      analysis.recognizedSubjects.includes("sun")
    );
  },
  planScene() {
    return {
      worldFamily: "sky_world",
      setting: "sunrise_bright_day",
      emotionalGoal: "confidence",
      communicationIntent: "notice",
      completionTargets: ["cloud", "hill", "tree"],
      supports: ["cloud", "tree", "hill", "sparkles"],
      beats: [
        "Your sun appears in the sky.",
        "The clouds drift and the sky brightens.",
        "A green hill and tree arrive below.",
        "The whole day feels bright and confident.",
      ],
      visualStyle: "sun_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "sunrise_scene_build",
      motions: ["sun_glow", "cloud_drift", "world_reveal"],
    };
  },
  planCommunication() {
    return {
      title: "Sunrise Day",
      storyLine: "Your sun rises into a bright day and lights up the world below.",
      promptLine: "The sun made the day bright.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "sun",
      title: "Sunrise Day",
      story:
        "Your sun rises into the sky, the clouds drift softly, and a bright day grows over the hill and tree below.",
      beats: [
        "Your sun wakes up in the sky.",
        "The clouds drift gently while the sky grows brighter.",
        "A hill and tree appear underneath the sun.",
        "Now the whole day feels bright and ready."
      ],
      worldFamily: "sky_world",
      setting: "sunrise_bright_day",
      emotionalGoal: "confidence",
      communicationIntent: "notice",
      completionTargets: ["hill", "tree", "cloud"],
      visualStyle: "sun_family_v1",
      sceneElements: ["sun", "cloud", "hill", "tree", "bright_sky"],
      worldTag: "sunrise_bright_day",
      feelingLine: "The day feels bright, calm, and ready to begin.",
      storyLine: "Your sun rises and a bright day grows around it.",
      supportObjects: [
        { id: "support_cloud", label: "cloud", confidence: 0.88, role: "support" },
        { id: "support_tree", label: "tree", confidence: 0.8, role: "support" },
      ],
      scene: {
        familyLabel: "sun",
        clipVersion: "engine-sun-v4",
        worldVariant: "sun",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.42,
        heroRegion: {
          left: 0.12,
          right: 0.88,
          top: 0.08,
          bottom: 0.34,
          scaleX: 0.88,
          scaleY: 0.88,
          verticalShift: 0,
          anchorMode: "sky",
        },
        heroRisePx: 4,
        heroSwayPx: 0.9,
        sunRevealStart: 0.02,
        sunRevealEnd: 0.22,
        sunRadius: 72,
        sunSide: "left",
        hideSunSupport: true,
        hillRevealStart: 0.2,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.3,
        houseRevealEnd: 0.42,
        treeRevealStart: 0.28,
        treeRevealEnd: 0.42,
        settleRevealStart: 0.42,
        settleRevealEnd: 0.82,
        pathRevealStart: 0.38,
        pathRevealEnd: 0.58,
        showHouseSupport: false,
        showTreeSupport: true,
        showPathSupport: false,
        showButterfly: false,
        showFlowers: true,
        theme: {
          skyTopStart: "#64748b",
          skyTopEnd: "#38bdf8",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#fef3c7",
          skyBottomStart: "#f8fafc",
          skyBottomEnd: "#fff7cc",
          cloudColor: "#e2e8f0",
          hillFill: "#dcfce7",
          hillStroke: "#22c55e",
          meadowGlow: "#bbf7d0",
          treeLeaf: "#15803d",
          treeLeafGlow: "#bbf7d0",
          flowerA: "#f59e0b",
          flowerB: "#fde047",
        },
        timelineGraph: {
          sky: {
            brighten: { keyframes: [{ at: 0, value: 0.18 }, { at: 0.08, value: 0.18 }, { at: 0.42, value: 1 }] },
            cloudDrift: { keyframes: [{ at: 0, value: 0 }, { at: 0.5, value: 44 }, { at: 1, value: 82 }] },
            cloudOpacity: { keyframes: [{ at: 0, value: 0.32 }, { at: 0.42, value: 0.24 }, { at: 1, value: 0.18 }] },
            warmGlow: { keyframes: [{ at: 0, value: 0.16 }, { at: 0.42, value: 0.4 }, { at: 1, value: 0.46 }] }
          },
          weather: {
            rainOpacity: 0,
            dropOffset: 0
          },
          sun: {
            reveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.02, value: 0 }, { at: 0.22, value: 1 }] },
            radius: { keyframes: [{ at: 0, value: 0 }, { at: 0.22, value: 28 }, { at: 1, value: 34 }] },
            pulse: { keyframes: [{ at: 0, value: 1 }, { at: 0.5, value: 1.025 }, { at: 1, value: 1.03 }] }
          },
          world: {
            hillReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.2, value: 0 }, { at: 0.34, value: 1 }] },
            houseReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.3, value: 0 }, { at: 0.42, value: 0.5 }, { at: 1, value: 0.7 }] },
            treeReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.28, value: 0 }, { at: 0.42, value: 1 }] },
            settleReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.42, value: 0 }, { at: 0.82, value: 1 }] },
            pathReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.38, value: 0 }, { at: 0.58, value: 1 }] },
            hillLift: { keyframes: [{ at: 0, value: 90 }, { at: 0.2, value: 90 }, { at: 0.34, value: 0 }] }
          },
          hero: {
            reveal: { keyframes: [{ at: 0, value: 0.2 }, { at: 0.18, value: 0.7 }, { at: 0.34, value: 1 }] },
            rise: { keyframes: [{ at: 0, value: 0 }, { at: 0.18, value: 2 }, { at: 0.46, value: 4 }] },
            sway: { keyframes: [{ at: 0, value: 0 }, { at: 0.5, value: 0.6 }, { at: 1, value: 1.1 }] },
            glow: { keyframes: [{ at: 0, value: 0.18 }, { at: 0.22, value: 0.3 }, { at: 0.52, value: 0.52 }, { at: 1, value: 0.58 }] },
            bounce: { keyframes: [{ at: 0, value: 1 }, { at: 0.42, value: 1 }, { at: 1, value: 1.02 }] },
            sparkleReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.42, value: 0 }, { at: 0.82, value: 1 }] },
            sheenReveal: { keyframes: [{ at: 0, value: 0 }, { at: 0.22, value: 0.4 }, { at: 0.58, value: 1 }] },
            sparkleDrift: { keyframes: [{ at: 0, value: 0 }, { at: 0.42, value: 0 }, { at: 1, value: 56 }] }
          }
        }
      },
    });
  },
};

module.exports = sunFamily;
