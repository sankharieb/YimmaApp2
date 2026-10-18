"use strict";

const DIRECTOR_BRAIN_CONTRACT_NAME = "DirectionBlueprint";
const DIRECTOR_BRAIN_CONTRACT_VERSION = "1.0.0";
const DIRECTOR_BRAIN_PRODUCER = "director_brain";

const FORBIDDEN_DIRECTOR_TERMS = Object.freeze([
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
]);

module.exports = {
  DIRECTOR_BRAIN_CONTRACT_NAME,
  DIRECTOR_BRAIN_CONTRACT_VERSION,
  DIRECTOR_BRAIN_PRODUCER,
  FORBIDDEN_DIRECTOR_TERMS,
};
