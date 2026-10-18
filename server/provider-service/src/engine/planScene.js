function planScene(analysis, family) {
  const familyPlan = typeof family.planScene === "function" ? family.planScene(analysis) : {};
  const brain = analysis && analysis.brain && typeof analysis.brain === "object" ? analysis.brain : {};
  return {
    id: familyPlan.id || `scene_${family.label}_${analysis.signature || "draft"}`,
    family: family.label,
    heroLabel: familyPlan.heroLabel || family.label,
    worldFamily: familyPlan.worldFamily || "imaginative_world",
    worldVariant: familyPlan.worldVariant || family.label || brain.worldVariant,
    setting: familyPlan.setting || "gentle_story_world",
    emotionalGoal: familyPlan.emotionalGoal || "joy",
    communicationIntent: familyPlan.communicationIntent || "notice",
    completionTargets: Array.isArray(familyPlan.completionTargets) ? familyPlan.completionTargets : [],
    supports: Array.isArray(familyPlan.supports) ? familyPlan.supports : [],
    beats: Array.isArray(familyPlan.beats) ? familyPlan.beats : [],
    visualStyle: familyPlan.visualStyle || `${family.label}_family_v1`,
    anchorMode: familyPlan.anchorMode || brain.anchorMode || "center",
    drawingMood: familyPlan.drawingMood || brain.mood || "calm",
  };
}

module.exports = {
  planScene,
};
