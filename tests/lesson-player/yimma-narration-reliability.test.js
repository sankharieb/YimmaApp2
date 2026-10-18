"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { MAX_SAFE_RETRIES, createYimmaNarrationController } = require("../../ai/yimmaNarrationController");
const { createBrushHairPilotSession } = require("../../lib/adaptive-learning/interactive-pilot");

function narration(text, stageId = "recognition") {
  return { narratorIdentity: "yimma", text, language: "en-US", source: "brush_hair_interactive_v1", delivery: { rate: 0.86, pitch: 1 }, context: { stageId, paused: false } };
}

function createControlledEngine() {
  const calls = [];
  const pending = [];
  let active = 0;
  let maxActive = 0;
  function settle(entry, value) {
    if (!entry || entry.settled) return;
    entry.settled = true;
    active -= 1;
    entry.resolve(value);
  }
  return {
    calls,
    pending,
    get maxActive() { return maxActive; },
    async getAvailableVoices() { calls.push(["voices"]); return []; },
    speak(text) {
      calls.push(["speak", text]);
      active += 1;
      maxActive = Math.max(maxActive, active);
      return new Promise((resolve) => pending.push({ text, resolve, settled: false }));
    },
    async stop() {
      calls.push(["stop"]);
      for (const entry of pending) settle(entry, false);
    },
    completeNext(value = true) {
      const entry = pending.find((candidate) => !candidate.settled);
      settle(entry, value);
    },
    unresolvedCount() { return pending.filter((entry) => !entry.settled).length; },
  };
}

async function waitFor(predicate, message) {
  for (let index = 0; index < 100; index += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error(message);
}

async function runNarrationReliabilityTests() {
  assert.strictEqual(MAX_SAFE_RETRIES, 1);

  const serializedEngine = createControlledEngine();
  const serialized = createYimmaNarrationController(serializedEngine);
  const first = serialized.autoPlay("stage:recognition", narration("Which one is the hairbrush?"));
  await waitFor(() => serializedEngine.unresolvedCount() === 1, "first speech did not start");
  const second = serialized.autoPlay("feedback:recognition", narration("Yes! That's the hairbrush."));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepStrictEqual(serializedEngine.calls.filter((call) => call[0] === "speak").map((call) => call[1]), ["Which one is the hairbrush?"]);
  assert.strictEqual(serializedEngine.maxActive, 1);
  serializedEngine.completeNext(true);
  assert.strictEqual(await first, true);
  await waitFor(() => serializedEngine.calls.filter((call) => call[0] === "speak").length === 2, "feedback did not start after prompt");
  assert.strictEqual(serializedEngine.maxActive, 1);
  serializedEngine.completeNext(true);
  assert.strictEqual(await second, true);
  assert.deepStrictEqual(serializedEngine.calls.filter((call) => call[0] === "speak").map((call) => call[1]), ["Which one is the hairbrush?", "Yes! That's the hairbrush."]);

  const replayEngine = createControlledEngine();
  const replayDiagnostics = [];
  const replayController = createYimmaNarrationController(replayEngine, { development: true, log(...args) { replayDiagnostics.push(args[1]); } });
  const original = replayController.autoPlay("stage:purpose", narration("Which one is for hair?", "purpose"));
  await waitFor(() => replayEngine.unresolvedCount() === 1, "original speech did not start");
  const replayOne = replayController.replay("replay:purpose", narration("Which one is for hair?", "purpose"));
  const replayTwo = replayController.replay("replay:purpose", narration("Which one is for hair?", "purpose"));
  assert.strictEqual(await original, false);
  assert.strictEqual(await replayOne, false);
  await waitFor(() => replayEngine.calls.filter((call) => call[0] === "speak").length === 2, "latest replay did not start");
  assert.strictEqual(replayEngine.maxActive, 1);
  replayEngine.completeNext(true);
  assert.strictEqual(await replayTwo, true);
  assert.strictEqual(replayEngine.calls.filter((call) => call[0] === "speak").length, 2);
  assert(replayDiagnostics.some((entry) => entry.staleCallbackIgnored === true));
  assert(replayDiagnostics.some((entry) => entry.event === "replay_requested"));

  const pauseEngine = createControlledEngine();
  const pauseDiagnostics = [];
  const pauseController = createYimmaNarrationController(pauseEngine, { development: true, log(...args) { pauseDiagnostics.push(args[1]); } });
  const active = pauseController.autoPlay("stage:location", narration("Where does the hairbrush go?", "location"));
  await waitFor(() => pauseEngine.unresolvedCount() === 1, "pause speech did not start");
  await pauseController.stop("pause_control");
  assert.strictEqual(await active, false);
  assert(pauseDiagnostics.some((entry) => entry.event === "stop_requested" && entry.stopReason === "pause_control"));
  assert(pauseDiagnostics.some((entry) => entry.event === "stale_completion_ignored"));

  const backgroundEngine = createControlledEngine();
  const backgroundController = createYimmaNarrationController(backgroundEngine);
  const backgroundSpeech = backgroundController.autoPlay("stage:sequence", narration("What comes next?", "sequence"));
  await waitFor(() => backgroundEngine.unresolvedCount() === 1, "background speech did not start");
  await backgroundController.stop("app_background");
  assert.strictEqual(await backgroundSpeech, false);
  assert.strictEqual(backgroundEngine.unresolvedCount(), 0);

  const unmountEngine = createControlledEngine();
  const unmountController = createYimmaNarrationController(unmountEngine);
  const unmountSpeech = unmountController.autoPlay("stage:brushing", narration("Brush down gently.", "brushing_model"));
  await waitFor(() => unmountEngine.unresolvedCount() === 1, "unmount speech did not start");
  await unmountController.dispose();
  assert.strictEqual(await unmountSpeech, false);

  let attempts = 0;
  const retryDiagnostics = [];
  const retryController = createYimmaNarrationController({
    async stop() {}, async getAvailableVoices() { return []; },
    async speak() { attempts += 1; return attempts === 2; },
  }, { development: true, log(...args) { retryDiagnostics.push(args[1]); } });
  assert.strictEqual(await retryController.autoPlay("retry:once", narration("Retry once.")), true);
  assert.strictEqual(attempts, 2);
  assert.strictEqual(retryDiagnostics.filter((entry) => entry.event === "speech_retry").length, 1);

  let failedAttempts = 0;
  const failedController = createYimmaNarrationController({
    async stop() {}, async getAvailableVoices() { return []; },
    async speak() { failedAttempts += 1; return false; },
  });
  assert.strictEqual(await failedController.autoPlay("retry:failure", narration("Visual remains usable.")), false);
  assert.strictEqual(failedAttempts, 2);

  const beforeReplay = createBrushHairPilotSession();
  const evidenceReference = beforeReplay.evidence;
  const stageBeforeReplay = beforeReplay.stageId;
  const modelOnlyController = createYimmaNarrationController({ async stop() {}, async speak() { return true; } });
  await modelOnlyController.replay("replay:intro", narration("This is a hairbrush.", "intro"));
  assert.strictEqual(beforeReplay.stageId, stageBeforeReplay);
  assert.strictEqual(beforeReplay.evidence, evidenceReference);
  assert.strictEqual(beforeReplay.attempts.recognition, 0);

  const projectRoot = path.resolve(__dirname, "../..");
  const component = fs.readFileSync(path.join(projectRoot, "components/interactive-pilot/BrushHairInteractivePilot.tsx"), "utf8");
  const model = fs.readFileSync(path.join(projectRoot, "lib/adaptive-learning/interactive-pilot/brushHairInteractivePilot.js"), "utf8");
  const productionRoute = fs.readFileSync(path.join(projectRoot, "app/lesson-player/index.tsx"), "utf8");
  assert(component.includes("narrationRequestToken"));
  assert(component.includes("token !== narrationRequestToken.current"));
  assert(component.includes('stop("app_background")'));
  assert(component.includes("narration.current?.dispose()"));
  assert(component.includes("if (!succeeded || !interactionStage) return"));
  assert(component.includes("Continue with visual"));
  assert(component.includes("DEFAULT_PROCESSING_WINDOW_MS"));
  assert(model.includes('pickup_practice: "Pick up your brush."'));
  assert(model.includes('positioning_practice: "Put the brush on your hair."'));
  assert(model.includes('brushing_practice: "Brush down gently."'));
  assert(productionRoute.includes("return <ProductionLessonCreator />"));
  assert.strictEqual(component.match(/OpenAI|provider|AsyncStorage|Supabase/g), null);
}

module.exports = { runNarrationReliabilityTests };

if (require.main === module) {
  runNarrationReliabilityTests()
    .then(() => console.log("Yimma narration reliability R2 tests PASS"))
    .catch((error) => {
      console.error("Yimma narration reliability R2 tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
