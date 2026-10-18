const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const PERSON_ALIASES = new Set([
  "person",
  "human",
  "child",
  "kid",
  "boy",
  "girl",
  "man",
  "woman",
]);

const personFamily = {
  label: "person",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return (
      PERSON_ALIASES.has(subjectGuess) ||
      recognized.some((item) => PERSON_ALIASES.has(item)) ||
      analysis.personLike === true
    );
  },
  planScene() {
    return {
      worldFamily: "playground_world",
      setting: "friend_park_day",
      emotionalGoal: "connection",
      communicationIntent: "notice",
      completionTargets: ["sun", "friend", "meadow"],
      supports: ["sun", "friend", "flowers"],
      beats: [
        "Your person stands in the park first.",
        "The sun brightens the sky above them.",
        "A friendly companion comes near and flowers appear around them.",
        "The whole scene feels warm, social, and ready to connect.",
      ],
      visualStyle: "person_family_v2",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "character_friend_arrival",
      motions: ["ground_reveal", "sunrise", "character_hold", "companion_arrive", "gentle_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Friend Park",
      storyLine: "Your person stands in a sunny park, and a friend comes near to share the moment.",
      promptLine: "The person meets a friend in the park.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "person",
      title: "Friend Park",
      story:
        "Your person stands in a sunny park, a friend comes near to share the moment, and the whole day feels warm and welcoming.",
      beats: [
        "Your person stands in the scene first.",
        "The sky brightens and the sun comes out.",
        "A friend arrives beside them and flowers appear around the scene.",
        "The whole park feels friendly and open."
      ],
      worldFamily: "playground_world",
      setting: "friend_park_day",
      emotionalGoal: "connection",
      communicationIntent: "notice",
      completionTargets: ["sun", "friend", "meadow"],
      visualStyle: "person_family_v2",
      sceneElements: ["person", "sun", "friend", "flowers", "bright_sky"],
      worldTag: "friend_park_day",
      feelingLine: "The day feels bright, friendly, and ready for connection.",
      storyLine: "Your person stands in a sunny park, and a friend comes near to share the moment.",
      supportObjects: [
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" },
        { id: "support_friend", label: "friend", confidence: 0.79, role: "support" }
      ],
      scene: {
        familyLabel: "person",
        clipVersion: "engine-person-v1",
        worldVariant: "person",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        skyBrightenStart: 0.1,
        skyBrightenEnd: 0.34,
        heroRegion: {
          left: 0.22,
          right: 0.52,
          top: 0.34,
          bottom: 0.8,
          scaleX: 0.72,
          scaleY: 0.78,
          verticalShift: 0,
          anchorMode: "social",
          anchorY: 0.74,
        },
        heroRisePx: 2,
        heroSwayPx: 0.8,
        heroStrokeScale: 1.48,
        heroBounceFactor: 0.00008,
        sunRevealStart: 0.14,
        sunRevealEnd: 0.32,
        sunRadius: 52,
        sunSide: "left",
        hillRevealStart: 0.18,
        hillRevealEnd: 0.32,
        houseRevealStart: 0.88,
        houseRevealEnd: 0.95,
        treeRevealStart: 0.78,
        treeRevealEnd: 0.9,
        settleRevealStart: 0.4,
        settleRevealEnd: 0.82,
        companionRevealStart: 0.52,
        companionRevealEnd: 0.76,
        companionSlidePx: 34,
        companionBobPx: 4,
        flowerRevealStart: 0.6,
        flowerRevealEnd: 0.84,
        pathRevealStart: 0.44,
        pathRevealEnd: 0.64,
        showHouseSupport: false,
        showTreeSupport: true,
        showPathSupport: true,
        showButterfly: false,
        showCompanion: true,
        showFlowers: true,
        hillTopOffset: 84,
        hillCurveLift: 2,
        theme: {
          skyTopStart: "#475569",
          skyTopEnd: "#a5f3fc",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#ecfccb",
          skyBottomStart: "#fefce8",
          skyBottomEnd: "#fde68a",
          hillFill: "#bbf7d0",
          hillStroke: "#22c55e",
          meadowGlow: "#86efac",
          friendStroke: "#2563eb",
          flowerA: "#fb7185",
          flowerB: "#facc15",
        },
      },
    });
  },
};

module.exports = personFamily;
