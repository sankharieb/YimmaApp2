const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const BIRD_ALIASES = new Set(["bird", "sky creature", "wing", "wings"]);

const birdFamily = {
  label: "bird",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return BIRD_ALIASES.has(subjectGuess) || recognized.some((item) => BIRD_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "sky_world",
      worldVariant: "bird",
      setting: "gentle_sky_glide",
      emotionalGoal: "playful",
      communicationIntent: "notice",
      completionTargets: ["cloud", "wind", "open_sky"],
      supports: ["cloud", "sparkles", "wind"],
      beats: [
        "Your bird lifts into the open sky.",
        "Soft clouds gather around the flapping shape.",
        "Wind trails and sky motion make it feel alive.",
        "The whole world stays light, open, and playful.",
      ],
      visualStyle: "bird_family_v1",
      anchorMode: "air",
      drawingMood: "playful",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "gentle_bird_glide",
      motions: ["wing_lift", "sky_drift", "cloud_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Bird Sky",
      storyLine: "Your bird glides through a soft sky with gentle flap motion.",
      promptLine: "The bird is flying in the sky.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "bird",
      title: "Bird Sky",
      story:
        "Your bird glides into a gentle sky, soft clouds drift nearby, and the whole scene moves with light wing energy.",
      beats: [
        "Your bird rises into the sky.",
        "Soft clouds drift around the drawing.",
        "Light wind trails help the flying motion show up.",
        "The whole sky feels playful and calm."
      ],
      worldFamily: "sky_world",
      setting: "gentle_sky_glide",
      emotionalGoal: "playful",
      communicationIntent: "notice",
      completionTargets: ["cloud", "wind", "open_sky"],
      visualStyle: "bird_family_v1",
      sceneElements: ["bird", "clouds", "wind", "open_sky"],
      worldTag: "gentle_sky_glide",
      feelingLine: "The sky feels light, playful, and open.",
      storyLine: "Your bird glides through a soft sky with gentle flap motion.",
      supportObjects: [
        { id: "support_cloud", label: "cloud", confidence: 0.82, role: "support" },
        { id: "support_wind", label: "wind", confidence: 0.76, role: "support" }
      ],
      scene: {
        familyLabel: "bird",
        clipVersion: "engine-bird-v2",
        worldVariant: "bird",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 170,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.32,
        heroRegion: {
          left: 0.16,
          right: 0.84,
          top: 0.11,
          bottom: 0.39,
          scaleX: 0.86,
          scaleY: 0.84,
          verticalShift: -0.015,
          anchorMode: "air",
          anchorY: 0.23,
        },
        heroRisePx: 5,
        heroSwayPx: 4.6,
        heroStrokeScale: 1.36,
        heroBounceFactor: 0.00018,
        sunRevealStart: 0.16,
        sunRevealEnd: 0.32,
        sunRadius: 44,
        sunSide: "right",
        hillRevealStart: 0.24,
        hillRevealEnd: 0.42,
        houseRevealStart: 0.9,
        houseRevealEnd: 0.96,
        treeRevealStart: 0.9,
        treeRevealEnd: 0.96,
        settleRevealStart: 0.3,
        settleRevealEnd: 0.84,
        pathRevealStart: 0.92,
        pathRevealEnd: 0.98,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        sparkles: false,
        theme: {
          skyTopStart: "#526174",
          skyTopEnd: "#7dd3fc",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#ecfeff",
          skyBottomStart: "#f8fafc",
          skyBottomEnd: "#e0f2fe",
          cloudColor: "#e5edf5",
          hillFill: "#dbeafe",
          hillStroke: "#7dd3fc",
          meadowGlow: "#dbeafe",
          windStroke: "#e0f2fe",
        },
      },
    });
  },
};

module.exports = birdFamily;
