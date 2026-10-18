"use strict";

const API_VERSION = "1.0.0";

const ERROR_CODES = Object.freeze({
  INVALID_REQUEST: "INVALID_REQUEST",
  UNKNOWN_SKILL: "UNKNOWN_SKILL",
  PROVIDER_CONTAMINATION: "PROVIDER_CONTAMINATION",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  INVALID_STATE: "INVALID_STATE",
  INTERNAL_ERROR: "INTERNAL_ERROR",
});

const PROVIDER_CONTAMINATION_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "gpt",
  "prompt",
  "api_key",
  "api_url",
  "provider_payload",
  "raw_prompt",
]);

module.exports = {
  API_VERSION,
  ERROR_CODES,
  PROVIDER_CONTAMINATION_TERMS,
};
