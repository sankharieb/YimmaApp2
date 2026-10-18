const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const DOG_ALIASES = new Set(["dog", "puppy", "pet dog", "doggy"]);

const dogFamily = {
  label: "dog",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return DOG_ALIASES.has(subjectGuess) || recognized.some((item) => DOG_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "companion_world",
      worldVariant: "dog",
      setting: "friendly_dog_park",
      emotionalGoal: "friendship",
      communicationIntent: "connect",
      completionTargets: ["path", "tree", "pet_companion"],
      supports: ["path", "tree", "dog_toy", "soft_grass"],
      beats: [
        "Your dog wakes up in a friendly park.",
        "A little path and tree grow around it.",
        "The dog pauses, notices the world, and gets ready to play.",
        "The whole place feels kind, safe, and companion-like.",
      ],
      visualStyle: "dog_family_v1",
      anchorMode: "ground",
      drawingMood: "playful",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "dog_companion_notice",
      motions: ["ground_reveal", "gentle_step", "sniff_pause", "toy_notice", "park_settle"],
    };
  },
  planCommunication() {
    return {
      title: "Dog Park",
      storyLine: "Your dog comes to life in a friendly park, notices the space, and gets ready for a little play.",
      promptLine: "The dog explores the park and gets ready to play.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "dog",
      title: "Dog Park",
      story:
        "Your dog comes to life in a friendly park, notices the space around it, and the whole place feels ready for a gentle hello and a little play.",
      beats: [
        "Your dog appears first.",
        "A path and soft park ground grow around it.",
        "A tree and toy appear nearby as the dog pauses to notice them.",
        "The whole scene feels friendly, playful, and safe."
      ],
      worldFamily: "companion_world",
      setting: "friendly_dog_park",
      emotionalGoal: "friendship",
      communicationIntent: "connect",
      completionTargets: ["path", "tree", "pet_companion"],
      visualStyle: "dog_family_v1",
      sceneElements: ["dog", "path", "tree", "soft_grass", "park_day"],
      worldTag: "friendly_dog_park",
      feelingLine: "The park feels friendly, safe, and ready for a little play together.",
      storyLine: "Your dog comes to life in a friendly park, notices the space, and gets ready for a little play.",
      supportObjects: [
        { id: "support_path", label: "path", confidence: 0.83, role: "support" },
        { id: "support_tree", label: "tree", confidence: 0.77, role: "support" }
      ],
      scene: {
        familyLabel: "dog",
        clipVersion: "engine-dog-v1",
        worldVariant: "dog",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 185,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.1,
        skyBrightenEnd: 0.3,
        heroRegion: {
          left: 0.22,
          right: 0.72,
          top: 0.3,
          bottom: 0.72,
          scaleX: 0.86,
          scaleY: 0.84,
          verticalShift: 0.02,
          anchorMode: "ground",
          anchorY: 0.72,
        },
        heroRisePx: 1.4,
        heroSwayPx: 2.2,
        heroTravelPx: 4,
        heroStrokeScale: 1.36,
        heroBounceFactor: 0.00016,
        sunRevealStart: 0.88,
        sunRevealEnd: 0.94,
        hillRevealStart: 0.16,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.9,
        houseRevealEnd: 0.96,
        treeRevealStart: 0.22,
        treeRevealEnd: 0.42,
        settleRevealStart: 0.34,
        settleRevealEnd: 0.86,
        dogToyRevealStart: 0.52,
        dogToyRevealEnd: 0.76,
        dogToyBouncePx: 6,
        pathRevealStart: 0.28,
        pathRevealEnd: 0.52,
        showHill: false,
        showHouseSupport: false,
        showTreeSupport: true,
        showPathSupport: true,
        showButterfly: false,
        showFlowers: false,
        theme: {
          hideClouds: false,
          skyTopStart: "#4b5563",
          skyTopEnd: "#8dd3ff",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#dcfce7",
          skyBottomStart: "#f0fdf4",
          skyBottomEnd: "#dcfce7",
          socialFill: "#dcfce7",
          socialStroke: "#65a30d",
          treeStroke: "#7c2d12",
          treeLeaf: "#16a34a",
          treeLeafGlow: "#bbf7d0",
          pathGlow: "#fef3c7",
          pathStroke: "#f59e0b",
          friendStroke: "#2563eb",
        },
      },
    });
  },
};

module.exports = dogFamily;
