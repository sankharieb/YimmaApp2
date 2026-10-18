"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const adaptive = require("../../lib/adaptive-learning");

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function expectCode(value, code) { const result = adaptive.validateContract(value); assert.strictEqual(result.valid, false); assert(result.errors.some((error) => error.code === code), `Expected ${code}: ${JSON.stringify(result.errors)}`); }

function runAdaptiveLearningTests() {
  const fixtures = [adaptive.buildBrushHairFixture(), adaptive.buildBasicAdditionFixture(), adaptive.buildAlgebraFixture(), adaptive.buildJobInterviewFixture(), adaptive.buildRelationshipSkillsFixture()];
  fixtures.forEach((fixture) => assert.strictEqual(adaptive.validateFixtureBundle(fixture).valid, true));
  const [brush, addition, algebra, interview, relationship] = fixtures;

  for (const contract of [brush.learningGoal, brush.learnerSkillStates[0], brush.strategyPlans[0], brush.scaffoldingStates[0], brush.evidence[0], brush.masteryStates[0], brush.generalizationStates[0]]) assert.strictEqual(adaptive.validateContract(contract).valid, true);
  assert.deepStrictEqual(adaptive.INSTRUCTIONAL_FUNCTIONS, ["UNDERSTAND", "CONNECT", "FOCUS", "MODEL", "PRACTICE", "CHECK", "ADAPT", "REINFORCE", "GENERALIZE", "INDEPENDENCE"]);
  assert(adaptive.COGNITIVE_COMPLEXITY.includes("RECOGNITION") && adaptive.COGNITIVE_COMPLEXITY.includes("JUDGMENT"));
  assert(adaptive.TEACHING_STRATEGIES.includes("WORKED_EXAMPLE") && adaptive.TEACHING_STRATEGIES.includes("GENERALIZATION_PROBE"));
  assert(adaptive.EXPERIENCE_MODALITIES.includes("REAL_WORLD_ACTIVITY") && adaptive.EXPERIENCE_MODALITIES.includes("AUDIO_ONLY"));

  assert.strictEqual(adaptive.mapLegacyPromptLevel("visual").target, "VISUAL_PROMPT");
  assert.strictEqual(adaptive.mapLegacyPromptLevel("gesture").equivalence, "APPROXIMATE_EQUIVALENT");
  assert.strictEqual(adaptive.mapLegacySkillStatus("mastered").target, "MASTERED");
  assert.strictEqual(adaptive.mapLegacyGeneralizationStatus("generalizing_now").target, "EMERGING_TRANSFER");
  assert.throws(() => adaptive.mapLegacyPromptLevel("full_physical"), /UNSAFE_LEGACY_MAPPING/);
  assert.throws(() => adaptive.mapLegacySkillStatus("generalized"), /UNSAFE_LEGACY_MAPPING/);
  assert.throws(() => adaptive.mapLegacyPromptLevel("made_up"), /UNSAFE_LEGACY_MAPPING/);

  const version = clone(brush.learningGoal); version.contractVersion = "2.0.0"; expectCode(version, adaptive.ERROR_CODES.UNKNOWN_CONTRACT_VERSION);
  const missing = clone(brush.learningGoal); delete missing.learnerId; expectCode(missing, adaptive.ERROR_CODES.REQUIRED_FIELD);
  const provider = clone(brush.learningGoal); provider.providerId = "vendor"; expectCode(provider, adaptive.ERROR_CODES.PROVIDER_CONTAMINATION);
  const media = clone(brush.learningGoal); media.selectedMediaType = "video"; expectCode(media, adaptive.ERROR_CODES.MEDIA_CONTAMINATION);
  const scene = clone(brush.strategyPlans[0]); scene.sceneIds = ["scene_1"]; expectCode(scene, adaptive.ERROR_CODES.SCENE_DEPENDENCE);
  const character = clone(brush.strategyPlans[0]); character.characterId = "mascot"; expectCode(character, adaptive.ERROR_CODES.CHARACTER_DEPENDENCE);
  const scaffold = clone(brush.scaffoldingStates[0]); scaffold.currentLevel = "PHYSICAL_PROMPT"; expectCode(scaffold, adaptive.ERROR_CODES.INVALID_VALUE);
  const evidence = clone(brush.evidence[0]); evidence.masteryStatus = "MASTERED"; expectCode(evidence, adaptive.ERROR_CODES.MASTERY_IN_RAW_EVIDENCE);
  const contextTags = clone(brush.generalizationStates[0]); contextTags.contextTags = ["session_1", "session_2"]; expectCode(contextTags, adaptive.ERROR_CODES.UNTYPED_GENERALIZATION);
  const inferred = clone(brush.generalizationStates[0]); inferred.status = "GENERALIZED"; inferred.attemptedProbeIds = ["session_1"]; inferred.evidenceIds = []; expectCode(inferred, adaptive.ERROR_CODES.UNTYPED_GENERALIZATION);
  const sessionProbe = clone(brush.generalizationStates[0]); sessionProbe.attemptedProbeIds = ["session_123"]; expectCode(sessionProbe, adaptive.ERROR_CODES.UNTYPED_GENERALIZATION);
  const invalidDifficulty = clone(brush.evidence[0]); invalidDifficulty.errorDetails.observedSignals = ["MEDICAL_DIAGNOSIS"]; expectCode(invalidDifficulty, adaptive.ERROR_CODES.INVALID_VALUE);
  const badPrompt = clone(brush.evidence[0]); badPrompt.promptLevel = "full_physical"; expectCode(badPrompt, adaptive.ERROR_CODES.INVALID_VALUE);
  const broken = clone(brush); broken.learnerSkillStates[0].masteryStateId = "missing_mastery"; const brokenResult = adaptive.validateFixtureBundle(broken); assert.strictEqual(brokenResult.valid, false); assert(brokenResult.errors.some((error) => error.code === adaptive.ERROR_CODES.INVALID_REFERENCE));
  const mismatchedLearner = clone(brush); mismatchedLearner.evidence[0].learnerId = "another_learner"; assert.strictEqual(adaptive.validateFixtureBundle(mismatchedLearner).valid, false);

  assert.strictEqual(Object.isFrozen(brush.evidence[0]), true); assert.strictEqual(Object.isFrozen(brush.evidence[0].observer), true);
  assert(brush.learningGoal.targetSkillIds.includes("brush_hair")); assert(brush.strategyPlans[0].acceptableExperienceModalities.includes("REAL_WORLD_ACTIVITY"));
  assert(addition.strategyPlans[0].selectedStrategyTypes.includes("CONCRETE_EXAMPLE")); assert(addition.learningGoal.generalizationRequirements.dimensions.includes("representation"));
  assert(algebra.learningGoal.prerequisiteSkillIds.includes("fraction_operations")); assert(algebra.strategyPlans[0].selectedStrategyTypes.includes("WORKED_EXAMPLE"));
  assert(interview.learningGoal.targetSkillIds.length >= 8); assert(interview.strategyPlans[0].selectedStrategyTypes.includes("ROLE_PLAY")); assert.strictEqual(interview.scaffoldingStates[0].currentLevel, "MINIMAL_PROMPT");
  assert(relationship.learningGoal.targetSkillIds.includes("recognize_consent")); assert.strictEqual(relationship.learningGoal.presentationConstraints.visualMaturity, "adult_non_infantilizing"); assert(relationship.strategyPlans[0].selectedStrategyTypes.includes("SCENARIO_REASONING"));

  const reordered = Object.fromEntries(Object.entries(clone(brush.learningGoal)).reverse()); delete reordered.learningGoalId; delete reordered.contractName; delete reordered.contractVersion;
  const originalInput = clone(brush.learningGoal); delete originalInput.learningGoalId; delete originalInput.contractName; delete originalInput.contractVersion;
  assert.strictEqual(adaptive.createLearningGoal(reordered).learningGoalId, adaptive.createLearningGoal(originalInput).learningGoalId);
  assert.strictEqual(adaptive.canonicalSerialize({ b: 2, a: 1 }), adaptive.canonicalSerialize({ a: 1, b: 2 }));

  const root = path.resolve(__dirname, "../..");
  const productionFiles = ["lib/mission-runtime/missionRuntimeService.js", "lib/yimma-os/pipelineOrchestrator.js", "lib/development-brain/developmentBrainService.js", "components/caregiver/ProductionLessonCreator.tsx", "lib/instructional-models/yimmaLedTeachingEpisode.js"];
  productionFiles.forEach((file) => assert.strictEqual(fs.readFileSync(path.join(root, file), "utf8").includes("adaptive-learning"), false, `${file} must not import inactive adaptive-learning contracts`));
  const moduleFiles = fs.readdirSync(path.join(root, "lib/adaptive-learning"), { recursive: true }).filter((file) => String(file).endsWith(".js"));
  moduleFiles.forEach((file) => { const source = fs.readFileSync(path.join(root, "lib/adaptive-learning", file), "utf8").toLowerCase(); assert.strictEqual(source.includes("require(\"../provider-adapters"), false); assert.strictEqual(source.includes("require(\"../../provider-adapters"), false); });
}

module.exports = { runAdaptiveLearningTests };
if (require.main === module) { try { runAdaptiveLearningTests(); console.log("Adaptive learning foundation contract tests PASS"); } catch (error) { console.error("Adaptive learning foundation contract tests FAIL"); console.error(error.stack || error); process.exit(1); } }
