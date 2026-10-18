const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const CAR_ALIASES = new Set(["car", "vehicle", "truck", "automobile", "bus"]);

const carFamily = {
  label: "car",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return (
      CAR_ALIASES.has(subjectGuess) ||
      recognized.some((item) => CAR_ALIASES.has(item)) ||
      analysis.carLike === true
    );
  },
  planScene() {
    return {
      worldFamily: "transport_world",
      setting: "sunny_road_trip",
      emotionalGoal: "safe_travel",
      communicationIntent: "journey",
      completionTargets: ["road", "sun", "open_day", "destination"],
      supports: ["sun", "road", "open_day"],
      beats: [
        "Your car settles safely onto the road first.",
        "A bright open day grows around it.",
        "The road stretches forward like a little journey.",
        "The whole scene feels calm, safe, and ready to travel.",
      ],
      visualStyle: "car_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "safe_road_journey",
      motions: ["road_reveal", "open_day", "gentle_forward_roll", "journey_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Road Trip",
      storyLine: "Your car rolls into a bright open day and begins a calm little journey.",
      promptLine: "The car travels safely on the road.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "car",
      title: "Road Trip",
      story:
        "Your car settles onto a sunny road, the day opens up ahead, and the whole scene feels safe and ready for a calm little journey.",
      beats: [
        "Your car appears first.",
        "A safe road grows underneath it.",
        "The sky brightens and the road opens ahead.",
        "Now the whole scene feels ready for a calm little trip."
      ],
      worldFamily: "transport_world",
      setting: "sunny_road_trip",
      emotionalGoal: "adventure",
      communicationIntent: "notice",
      completionTargets: ["road", "sun", "open_day"],
      visualStyle: "car_family_v1",
      sceneElements: ["car", "road", "sun", "open_sky"],
      worldTag: "sunny_road_trip",
      feelingLine: "The road feels open, safe, and ready to go somewhere gentle.",
      storyLine: "Your car rolls into a bright open day and begins a calm little journey.",
      supportObjects: [
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" },
        { id: "support_road", label: "road", confidence: 0.88, role: "support" }
      ],
      scene: {
        familyLabel: "car",
        clipVersion: "engine-car-v3",
        worldVariant: "car",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.3,
        heroRegion: {
          left: 0.18,
          right: 0.82,
          top: 0.48,
          bottom: 0.84,
          scaleX: 0.78,
          scaleY: 0.56,
          verticalShift: -0.01,
          anchorMode: "road",
          anchorY: 0.84,
        },
        heroRisePx: 0.45,
        heroSwayPx: 0.24,
        heroTravelPx: 12,
        heroStrokeScale: 1.2,
        heroBounceFactor: 0.00004,
        sunRevealStart: 0.12,
        sunRevealEnd: 0.28,
        sunRadius: 54,
        sunSide: "left",
        hillRevealStart: 0.18,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.9,
        houseRevealEnd: 0.96,
        treeRevealStart: 0.9,
        treeRevealEnd: 0.96,
        settleRevealStart: 0.32,
        settleRevealEnd: 0.82,
        roadStripeDriftPx: 26,
        pathRevealStart: 0.9,
        pathRevealEnd: 0.96,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        theme: {
          skyTopStart: "#64748b",
          skyTopEnd: "#7dd3fc",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#e0f2fe",
          skyBottomStart: "#f8fafc",
          skyBottomEnd: "#fef9c3",
          roadFill: "#334155",
          roadEdge: "#a8b4c7",
          roadStripe: "#fde68a",
        },
      },
    });
  },
};

module.exports = carFamily;
