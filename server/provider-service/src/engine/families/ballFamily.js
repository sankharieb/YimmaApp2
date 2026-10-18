const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const BALL_ALIASES = new Set(["ball", "play ball", "toy ball"]);

const ballFamily = {
  label: "ball",
  matches(analysis) {
    const subjectGuess = String(analysis.subjectGuess || "").trim().toLowerCase();
    const recognized = Array.isArray(analysis.recognizedSubjects)
      ? analysis.recognizedSubjects.map((item) => String(item || "").trim().toLowerCase())
      : [];
    return BALL_ALIASES.has(subjectGuess) || recognized.some((item) => BALL_ALIASES.has(item));
  },
  planScene() {
    return {
      worldFamily: "playground_world",
      worldVariant: "ball",
      setting: "playground_bounce_space",
      emotionalGoal: "joy",
      communicationIntent: "join_play",
      completionTargets: ["play_path", "soft_grass", "friend_space"],
      supports: ["play_path", "soft_grass", "friend_space"],
      beats: [
        "Your ball appears in a play space.",
        "The ground and play path grow around it.",
        "The ball bounces gently and rolls a little.",
        "The whole place feels simple, playful, and easy to join.",
      ],
      visualStyle: "ball_family_v1",
      anchorMode: "ground",
      drawingMood: "playful",
    };
  },
  planMotion() {
    return {
      durationMs: 6000,
      loop: true,
      style: "ball_roll_bounce",
      motions: ["ground_reveal", "gentle_bounce", "small_roll"],
    };
  },
  planCommunication() {
    return {
      title: "Play Ball",
      storyLine: "Your ball rolls and bounces in a soft play space that feels easy to join.",
      promptLine: "The ball is bouncing to play.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "ball",
      title: "Play Ball",
      story:
        "Your ball comes to life in a play space, the ground settles below it, and it bounces and rolls in a calm playful way.",
      beats: [
        "Your ball appears first.",
        "A play space grows around the drawing.",
        "The ball rolls and bounces gently.",
        "The whole place feels playful, open, and easy to join."
      ],
      worldFamily: "playground_world",
      setting: "playground_bounce_space",
      emotionalGoal: "joy",
      communicationIntent: "join_play",
      completionTargets: ["play_path", "soft_grass", "friend_space"],
      visualStyle: "ball_family_v1",
      sceneElements: ["ball", "play_space", "soft_grass", "play_path"],
      worldTag: "playground_bounce_space",
      feelingLine: "The play space feels gentle, happy, and easy to join.",
      storyLine: "Your ball rolls and bounces in a soft play space that feels easy to join.",
      supportObjects: [
        { id: "support_play_path", label: "play path", confidence: 0.79, role: "support" },
        { id: "support_soft_grass", label: "soft grass", confidence: 0.74, role: "support" }
      ],
      scene: {
        familyLabel: "ball",
        clipVersion: "engine-ball-v1",
        worldVariant: "ball",
        width: 768,
        height: 768,
        totalFrames: 32,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "clear",
        hideSunSupport: true,
        skyBrightenStart: 0.08,
        skyBrightenEnd: 0.24,
        heroRegion: {
          left: 0.3,
          right: 0.7,
          top: 0.32,
          bottom: 0.68,
          scaleX: 0.82,
          scaleY: 0.82,
          verticalShift: 0.02,
          anchorMode: "ground",
          anchorY: 0.68,
        },
        heroRisePx: 0.8,
        heroSwayPx: 1.4,
        heroStrokeScale: 1.34,
        heroBounceFactor: 0.00028,
        sunRevealStart: 0.9,
        sunRevealEnd: 0.96,
        hillRevealStart: 0.16,
        hillRevealEnd: 0.34,
        houseRevealStart: 0.92,
        houseRevealEnd: 0.98,
        treeRevealStart: 0.92,
        treeRevealEnd: 0.98,
        settleRevealStart: 0.28,
        settleRevealEnd: 0.86,
        pathRevealStart: 0.22,
        pathRevealEnd: 0.48,
        showHill: false,
        showSocialGround: true,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: true,
        showButterfly: false,
        showFlowers: false,
        showCompanion: false,
        sparkles: false,
        theme: {
          hideClouds: true,
          skyTopStart: "#6b7280",
          skyTopEnd: "#a5f3fc",
          skyMidStart: "#dbeafe",
          skyMidEnd: "#d9f99d",
          skyBottomStart: "#ecfccb",
          skyBottomEnd: "#fef9c3",
          socialFill: "#dcfce7",
          socialStroke: "#84cc16",
          pathGlow: "#fef08a",
          pathStroke: "#f59e0b",
        },
      },
    });
  },
};

module.exports = ballFamily;
