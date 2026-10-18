const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const PLANE_ALIASES = new Set(["plane", "airplane", "jet", "flying object"]);

const planeFamily = {
  label: "plane",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return PLANE_ALIASES.has(subjectGuess) || recognized.some((item) => PLANE_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "sky_travel_world",
      worldVariant: "plane",
      setting: "cloud_travel_day",
      emotionalGoal: "adventure",
      communicationIntent: "notice",
      completionTargets: ["cloud_trail", "travel_sky", "open_path"],
      supports: ["cloud", "wind", "travel_path"],
      beats: [
        "Your plane slides into a travel sky.",
        "A soft trail follows the child drawing shape.",
        "Cloud bands and motion lines open the path ahead.",
        "The whole world feels smooth and adventurous.",
      ],
      visualStyle: "plane_family_v1",
      anchorMode: "air",
      drawingMood: "adventurous",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "smooth_plane_glide",
      motions: ["flight_path", "cloud_trail", "travel_drift"],
    };
  },
  planCommunication() {
    return {
      title: "Plane Trip",
      storyLine: "Your plane cruises through a bright travel sky and leaves a soft cloud trail.",
      promptLine: "The plane is flying across the sky.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "plane",
      title: "Plane Trip",
      story:
        "Your plane glides across a bright travel sky, a soft trail follows behind it, and the whole scene feels ready for a faraway trip.",
      beats: [
        "Your plane enters the open sky.",
        "A smooth cloud trail follows behind it.",
        "Travel lines and clouds stretch the journey forward.",
        "The sky feels bright, open, and adventurous."
      ],
      worldFamily: "sky_travel_world",
      setting: "cloud_travel_day",
      emotionalGoal: "adventure",
      communicationIntent: "notice",
      completionTargets: ["cloud_trail", "travel_sky", "open_path"],
      visualStyle: "plane_family_v1",
      sceneElements: ["plane", "cloud_trail", "travel_path", "bright_sky"],
      worldTag: "cloud_travel_day",
      feelingLine: "The day feels open, smooth, and ready to travel.",
      storyLine: "Your plane cruises through a bright travel sky and leaves a soft cloud trail.",
      supportObjects: [
        { id: "support_cloud_trail", label: "cloud trail", confidence: 0.84, role: "support" },
        { id: "support_path", label: "travel path", confidence: 0.78, role: "support" }
      ],
      scene: {
        familyLabel: "plane",
        clipVersion: "engine-plane-v2",
        worldVariant: "plane",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 170,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.06,
        skyBrightenEnd: 0.26,
        heroRegion: {
          left: 0.12,
          right: 0.86,
          top: 0.17,
          bottom: 0.43,
          scaleX: 0.9,
          scaleY: 0.82,
          verticalShift: -0.015,
          anchorMode: "air",
          anchorY: 0.27,
        },
        heroRisePx: 3.4,
        heroSwayPx: 1.2,
        heroStrokeScale: 1.34,
        heroBounceFactor: 0.0001,
        sunRevealStart: 0.12,
        sunRevealEnd: 0.28,
        sunRadius: 40,
        sunSide: "left",
        hillRevealStart: 0.2,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.28,
        settleRevealEnd: 0.76,
        pathRevealStart: 0.92,
        pathRevealEnd: 0.98,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        sparkles: false,
        theme: {
          skyTopStart: "#1e293b",
          skyTopEnd: "#60a5fa",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#e0f2fe",
          skyBottomStart: "#eff6ff",
          skyBottomEnd: "#fefce8",
          cloudColor: "#e0f2fe",
          hillFill: "#e0f2fe",
          hillStroke: "#93c5fd",
          meadowGlow: "#bfdbfe",
          windStroke: "#dbeafe",
          trailStroke: "#f8fafc",
        },
      },
    });
  },
};

module.exports = planeFamily;
