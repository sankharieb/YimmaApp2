"use strict";

const BLOCKED_WORDS = [
  "kill",
  "killing",
  "hurt",
  "hurting",
  "weapon",
  "blood",
  "dead",
  "die",
  "attack",
  "violent",
  "violence",
];

const SAFE_THEME_SET = new Set([
  "friendship",
  "school",
  "feelings",
  "bedtime",
  "sharing",
  "kindness",
  "bravery",
  "calm",
  "confidence",
  "curiosity",
]);

const SAFE_VIBE_SET = new Set(["soft", "bright", "mystery", "silly", "hero"]);

function sanitizeText(value) {
  const input = String(value || "");
  let output = input;

  for (const word of BLOCKED_WORDS) {
    const re = new RegExp(`\\b${word}\\b`, "gi");
    output = output.replace(re, "");
  }

  return output.replace(/\s+/g, " ").trim();
}

function sanitizeTheme(value, fallback = "feelings") {
  const normalized = sanitizeText(value).toLowerCase();
  return SAFE_THEME_SET.has(normalized) ? normalized : fallback;
}

function sanitizeVibe(value, fallback = "soft") {
  const normalized = sanitizeText(value).toLowerCase();
  return SAFE_VIBE_SET.has(normalized) ? normalized : fallback;
}

function buildSafetyProfile(input = {}) {
  const theme = sanitizeTheme(input.theme, "feelings");
  const vibe = sanitizeVibe(input.vibe, "soft");
  const title = sanitizeText(input.title);
  const story = sanitizeText(input.story);
  const beats = Array.isArray(input.beats)
    ? input.beats.map((beat) => sanitizeText(beat)).filter(Boolean)
    : [];

  return {
    theme,
    vibe,
    title,
    story,
    beats,
    blockedTermsRemoved: BLOCKED_WORDS.some((word) =>
      String(input.story || input.title || "").toLowerCase().includes(word)
    ),
  };
}

function safetyFilterText(input = {}) {
  return buildSafetyProfile(input);
}

module.exports = {
  BLOCKED_WORDS,
  sanitizeText,
  sanitizeTheme,
  sanitizeVibe,
  buildSafetyProfile,
  safetyFilterText,
};
