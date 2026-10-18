// metro.config.js
// ✅ Fix: allow Metro to bundle .wasm assets (needed by expo-sqlite web worker import)
// This prevents: Unable to resolve module ./wa-sqlite/wa-sqlite.wasm

const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Allow .wasm to be treated as an asset so Metro can resolve it
config.resolver.assetExts.push("wasm");

module.exports = config;