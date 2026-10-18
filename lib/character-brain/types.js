"use strict";

const CHARACTER_PERFORMANCE_CONTRACT_NAME = "CharacterPerformance";
const CHARACTER_PERFORMANCE_CONTRACT_VERSION = "1.0.0";
const CHARACTER_BRAIN_PRODUCER = "character_brain";
const CHARACTER_BIBLE_DEFAULT_PATH = "data/character-bible/yimma-character-bible-v1.json";
const FORBIDDEN_CHARACTER_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "gpt",
  "image_model",
  "render_provider",
  "provider_payload",
  "api_key",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  "asset_path",
]);

module.exports = {
  CHARACTER_PERFORMANCE_CONTRACT_NAME,
  CHARACTER_PERFORMANCE_CONTRACT_VERSION,
  CHARACTER_BRAIN_PRODUCER,
  CHARACTER_BIBLE_DEFAULT_PATH,
  FORBIDDEN_CHARACTER_TERMS,
};
