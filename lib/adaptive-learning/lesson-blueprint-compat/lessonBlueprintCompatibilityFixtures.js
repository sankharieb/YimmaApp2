"use strict";

const { createAdaptiveLessonIntent, buildLessonIntentScenarios } = require("../lesson-bridge");

function buildLessonBlueprintCompatibilityScenarios() {
  const sources = buildLessonIntentScenarios();
  return Object.freeze(Object.fromEntries(Object.entries(sources).map(([name, input]) => [name, Object.freeze({ lessonIntent: createAdaptiveLessonIntent(input) })])));
}

module.exports = { buildLessonBlueprintCompatibilityScenarios };
