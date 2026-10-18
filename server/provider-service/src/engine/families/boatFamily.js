const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const BOAT_ALIASES = new Set(["boat", "sailboat", "little boat"]);

const boatFamily = {
  label: "boat",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return BOAT_ALIASES.has(subjectGuess) || recognized.some((item) => BOAT_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "water_journey_world",
      worldVariant: "boat",
      setting: "calm_lake_harbor",
      emotionalGoal: "steady",
      communicationIntent: "imagine",
      completionTargets: ["shore", "dock", "breeze"],
      supports: ["shore", "dock", "water_light"],
      beats: [
        "Your boat appears on calm water.",
        "A shore and dock settle around the drawing.",
        "A small breeze helps the journey begin.",
        "The whole place feels calm, steady, and safe.",
      ],
      visualStyle: "boat_family_v1",
      anchorMode: "float",
      drawingMood: "calm",
    };
  },
  planMotion() {
    return {
      durationMs: 6400,
      loop: true,
      style: "boat_gentle_glide",
      motions: ["water_settle", "soft_bob", "shore_reveal"],
    };
  },
  planCommunication() {
    return {
      title: "Boat Journey",
      storyLine: "Your boat floats across calm water while a little harbor world appears around it.",
      promptLine: "The boat is moving on the water.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "boat",
      title: "Boat Journey",
      story:
        "Your boat floats across calm water, a small shore and dock appear nearby, and the whole place feels like a gentle journey.",
      beats: [
        "Your boat appears first.",
        "Calm water settles under the drawing.",
        "A little shore and dock arrive nearby.",
        "The whole journey feels steady, gentle, and safe."
      ],
      worldFamily: "water_journey_world",
      setting: "calm_lake_harbor",
      emotionalGoal: "steady",
      communicationIntent: "imagine",
      completionTargets: ["shore", "dock", "breeze"],
      visualStyle: "boat_family_v1",
      sceneElements: ["boat", "water", "shore", "dock", "breeze"],
      worldTag: "calm_lake_harbor",
      feelingLine: "The water feels calm, steady, and ready for a gentle trip.",
      storyLine: "Your boat floats across calm water while a little harbor world appears around it.",
      supportObjects: [
        { id: "support_shore", label: "shore", confidence: 0.8, role: "support" },
        { id: "support_dock", label: "dock", confidence: 0.74, role: "support" }
      ],
      scene: {
        familyLabel: "boat",
        clipVersion: "engine-boat-v1",
        worldVariant: "boat",
        width: 768,
        height: 768,
        totalFrames: 36,
        frameDurationMs: 185,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.1,
        skyBrightenEnd: 0.28,
        heroRegion: {
          left: 0.22,
          right: 0.78,
          top: 0.28,
          bottom: 0.62,
          scaleX: 0.86,
          scaleY: 0.82,
          verticalShift: 0.02,
          anchorMode: "float",
          anchorY: 0.56,
        },
        heroRisePx: 1.2,
        heroSwayPx: 1.8,
        heroStrokeScale: 1.32,
        heroBounceFactor: 0.0001,
        sunRevealStart: 0.9,
        sunRevealEnd: 0.96,
        hillRevealStart: 0.2,
        hillRevealEnd: 0.36,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.32,
        settleRevealEnd: 0.88,
        pathRevealStart: 0.9,
        pathRevealEnd: 0.96,
        showHill: false,
        showSeaFloor: true,
        showSeaPlants: false,
        showBubbles: false,
        showWindSwirls: true,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        sparkles: false,
        theme: {
          hideClouds: false,
          hideWarmGlow: true,
          skyTopStart: "#4b5563",
          skyTopEnd: "#93c5fd",
          skyMidStart: "#bfdbfe",
          skyMidEnd: "#dbeafe",
          skyBottomStart: "#dbeafe",
          skyBottomEnd: "#e0f2fe",
          seaFloorFill: "#93c5fd",
          seaFloorStroke: "#38bdf8",
          windStroke: "#f8fafc",
          bubbleFill: "#e0f2fe",
        },
      },
    });
  },
};

module.exports = boatFamily;
