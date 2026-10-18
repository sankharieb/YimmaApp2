const { renderSkySceneProviderResponse } = require("../render/skySceneRenderer");

const cloudFamily = {
  label: "cloud",
  matches(analysis) {
    return analysis.subjectGuess === "cloud" || analysis.recognizedSubjects.includes("cloud");
  },
  planScene() {
    return {
      worldFamily: "sky_world",
      setting: "gentle_cloud_day",
      emotionalGoal: "calm",
      communicationIntent: "notice",
      completionTargets: ["sun", "rain", "hill"],
      supports: ["sun", "rain", "hill", "sparkles"],
      beats: [
        "Your cloud floats into the sky.",
        "Soft rain appears and the sky changes around it.",
        "The sun peeks through and a hill settles below.",
        "The whole scene feels gentle and calm.",
      ],
      visualStyle: "cloud_family_v1",
    };
  },
  planMotion() {
    return {
      durationMs: 6200,
      loop: true,
      style: "cloud_drift_scene_build",
      motions: ["cloud_float", "rain_reveal", "sun_peek", "hill_reveal"],
    };
  },
  planCommunication() {
    return {
      title: "Cloud Day",
      storyLine: "Your cloud floats gently while the sky changes around it.",
      promptLine: "The cloud is floating.",
    };
  },
  async render({ payload, baseUrl }) {
    return renderSkySceneProviderResponse(payload, baseUrl, {
      label: "cloud",
      title: "Cloud Day",
      story:
        "Your cloud drifts gently in the sky, soft rain appears, then the sun peeks through above a calm green hill.",
      beats: [
        "Your cloud floats into the sky.",
        "Soft rain falls under the cloud.",
        "The sun peeks through and the sky grows warmer.",
        "A hill appears and the whole day feels calm."
      ],
      worldFamily: "sky_world",
      setting: "gentle_cloud_day",
      emotionalGoal: "calm",
      communicationIntent: "notice",
      completionTargets: ["sun", "hill", "rain"],
      visualStyle: "cloud_family_v1",
      sceneElements: ["cloud", "sun", "rain", "hill", "calm_sky"],
      worldTag: "gentle_cloud_day",
      feelingLine: "The day feels soft, calm, and gentle.",
      storyLine: "Your cloud floats gently while the sky changes around it.",
      supportObjects: [
        { id: "support_sun", label: "sun", confidence: 0.82, role: "support" },
        { id: "support_hill", label: "hill", confidence: 0.8, role: "support" }
      ],
      scene: {
        familyLabel: "cloud",
        clipVersion: "engine-cloud-v5",
        worldVariant: "cloud",
        width: 768,
        height: 768,
        totalFrames: 34,
        frameDurationMs: 180,
        heroTrimMode: "none",
        guideTrimMode: "none",
        weather: "rain",
        skyBrightenStart: 0.2,
        skyBrightenEnd: 0.68,
        heroRegion: {
          left: 0.18,
          right: 0.82,
          top: 0.13,
          bottom: 0.33,
          scaleX: 0.82,
          scaleY: 0.8,
          verticalShift: 0.005,
          anchorMode: "air",
          anchorY: 0.23,
        },
        heroRisePx: 2.4,
        heroSwayPx: 1.9,
        heroStrokeScale: 1.42,
        heroBounceFactor: 0.0001,
        sunRevealStart: 0.34,
        sunRevealEnd: 0.52,
        sunRadius: 38,
        sunSide: "right",
        rainFadeStart: 0.44,
        rainFadeEnd: 0.78,
        hillRevealStart: 0.3,
        hillRevealEnd: 0.46,
        houseRevealStart: 0.9,
        houseRevealEnd: 0.95,
        treeRevealStart: 0.84,
        treeRevealEnd: 0.95,
        settleRevealStart: 0.5,
        settleRevealEnd: 0.88,
        pathRevealStart: 0.94,
        pathRevealEnd: 0.98,
        showHouseSupport: false,
        showTreeSupport: false,
        showPathSupport: false,
        showButterfly: false,
        showPuddles: true,
        theme: {
          skyTopStart: "#4b5563",
          skyTopEnd: "#94a3b8",
          skyMidStart: "#cbd5e1",
          skyMidEnd: "#dbeafe",
          skyBottomStart: "#e2e8f0",
          skyBottomEnd: "#f0f9ff",
          cloudColor: "#f8fafc",
          rainColor: "#38bdf8",
          hillFill: "#dbeafe",
          hillStroke: "#93c5fd",
          meadowGlow: "#e0f2fe",
          puddleColor: "#93c5fd",
        },
      },
    });
  },
};

module.exports = cloudFamily;
