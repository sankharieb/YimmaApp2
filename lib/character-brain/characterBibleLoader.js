"use strict";

const fs = require("fs");
const path = require("path");
const { CHARACTER_BIBLE_DEFAULT_PATH } = require("./types");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function createCharacterBibleLoader(options = {}) {
  const biblePath = path.resolve(options.biblePath || path.join(process.cwd(), CHARACTER_BIBLE_DEFAULT_PATH));
  let cache = null;

  function loadRawBible() {
    assert(fs.existsSync(biblePath), `Character Bible file not found: ${biblePath}`);
    return JSON.parse(fs.readFileSync(biblePath, "utf8"));
  }

  function validateBibleIntegrity(bible = null) {
    const source = bible || loadRawBible();
    assert(source.characterBibleVersion === "1.0.0", "Character Bible version must be 1.0.0");
    assert(source.characterIdentity?.canonicalIdentifier, "Character Bible canonicalIdentifier is required");
    assert(source.canonicalPalette && typeof source.canonicalPalette === "object", "Character Bible canonicalPalette is required");
    assert(Array.isArray(source.gestureDefinitions) && source.gestureDefinitions.length > 0, "Character Bible gestureDefinitions are required");
    assert(Array.isArray(source.expressionDefinitions) && source.expressionDefinitions.length > 0, "Character Bible expressionDefinitions are required");
    assert(Array.isArray(source.poseDefinitions) && source.poseDefinitions.length > 0, "Character Bible poseDefinitions are required");
    assert(Array.isArray(source.emotionalStates) && source.emotionalStates.length > 0, "Character Bible emotionalStates are required");
    const gestureIds = new Set();
    for (const gesture of source.gestureDefinitions) {
      assert(gesture.gestureId, "Character Bible gestureId is required");
      assert(!gestureIds.has(gesture.gestureId), `Duplicate gestureId in Character Bible: ${gesture.gestureId}`);
      gestureIds.add(gesture.gestureId);
    }
    const expressionIds = new Set();
    for (const expression of source.expressionDefinitions) {
      assert(expression.expressionId, "Character Bible expressionId is required");
      assert(!expressionIds.has(expression.expressionId), `Duplicate expressionId in Character Bible: ${expression.expressionId}`);
      expressionIds.add(expression.expressionId);
    }
    const poseIds = new Set();
    for (const pose of source.poseDefinitions) {
      assert(pose.poseId, "Character Bible poseId is required");
      assert(!poseIds.has(pose.poseId), `Duplicate poseId in Character Bible: ${pose.poseId}`);
      poseIds.add(pose.poseId);
    }
    return {
      valid: true,
      biblePath,
      characterBibleVersion: source.characterBibleVersion,
      gestureCount: source.gestureDefinitions.length,
      expressionCount: source.expressionDefinitions.length,
      poseCount: source.poseDefinitions.length,
    };
  }

  function getCharacterBible() {
    if (!cache) {
      cache = loadRawBible();
      validateBibleIntegrity(cache);
    }
    return clone(cache);
  }

  function reload() {
    cache = null;
    return getCharacterBible();
  }

  function getCanonicalPalette() {
    return clone(getCharacterBible().canonicalPalette);
  }

  function getGestureDefinition(gestureId) {
    const entry = getCharacterBible().gestureDefinitions.find((gesture) => gesture.gestureId === gestureId);
    if (!entry) {
      throw new Error(`Unknown Character Bible gesture: ${gestureId}`);
    }
    return clone(entry);
  }

  function getExpressionDefinition(expressionId) {
    const entry = getCharacterBible().expressionDefinitions.find((expression) => expression.expressionId === expressionId);
    if (!entry) {
      throw new Error(`Unknown Character Bible expression: ${expressionId}`);
    }
    return clone(entry);
  }

  function getPoseDefinition(poseId) {
    const entry = getCharacterBible().poseDefinitions.find((pose) => pose.poseId === poseId);
    if (!entry) {
      throw new Error(`Unknown Character Bible pose: ${poseId}`);
    }
    return clone(entry);
  }

  function getEmotionDefinition(emotionId) {
    const entry = getCharacterBible().emotionalStates.find((emotion) => emotion.id === emotionId);
    if (!entry) {
      throw new Error(`Unknown Character Bible emotion: ${emotionId}`);
    }
    return clone(entry);
  }

  function getCharacterVersion() {
    const bible = getCharacterBible();
    return {
      characterBibleVersion: bible.characterBibleVersion,
      canonicalIdentifier: bible.characterIdentity.canonicalIdentifier,
      schemaStatus: bible.schemaStatus || bible.versioning?.schemaStatus || "active",
    };
  }

  return {
    getCharacterBible,
    getCanonicalPalette,
    getGestureDefinition,
    getExpressionDefinition,
    getPoseDefinition,
    getEmotionDefinition,
    getCharacterVersion,
    validateBibleIntegrity,
    reload,
    _internal: {
      biblePath,
    },
  };
}

module.exports = {
  createCharacterBibleLoader,
};
