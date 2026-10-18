"use strict";

const assert = require("assert");
const { createLearningEpisodeTimeline, validateLearningEpisodeTimeline, timelineFingerprint, ERROR_CODES, PHASE_MARKER, YIMMA_IDENTITY, HELPER_IDENTITY } = require("../../lib/learning-episode-timeline");
const { buildBrushHairSourceContracts, buildBrushHairGoldenTimeline } = require("./brushHairGoldenFixture");

const NARRATION = ["First, find your hairbrush.", "Brush the front of your hair.", "Now brush one side.", "Brush the other side.", "Check your hair in the mirror."];
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function reverseKeys(value) {
  if (Array.isArray(value)) return value.map(reverseKeys);
  if (value && typeof value === "object") return Object.keys(value).reverse().reduce((output, key) => { output[key] = reverseKeys(value[key]); return output; }, {});
  return value;
}
function expectCode(timeline, code) { assert(validateLearningEpisodeTimeline(timeline).errors.some((error) => error.code === code), `Expected ${code}`); }

function runLearningEpisodeTimelineTests() {
  const timeline = buildBrushHairGoldenTimeline();
  assert.strictEqual(validateLearningEpisodeTimeline(timeline).valid, true);
  assert.strictEqual(timeline.phaseMarker, PHASE_MARKER);
  assert.strictEqual(timeline.schemaVersion, "1.0.0");
  assert.strictEqual(timeline.source.missionId, "mission_brush_hair_golden_v1");
  assert.strictEqual(timeline.source.childId, "child_timeline_fixture");
  assert.strictEqual(timeline.episode.skillId, "brush_hair");
  assert.strictEqual(timeline.episode.autoplay, true);
  assert.strictEqual(timeline.episode.loop, false);
  assert.strictEqual(timeline.completion.autoLoop, false);
  assert.strictEqual(timeline.completion.replayAllowed, true);
  assert.strictEqual(timeline.scenes.length, 5);
  assert.deepStrictEqual(timeline.scenes.map((scene) => scene.order), [1, 2, 3, 4, 5]);
  assert.deepStrictEqual(timeline.scenes.map((scene) => scene.startMs), [0, 12000, 24000, 36000, 48000]);
  assert.deepStrictEqual(timeline.scenes.map((scene) => scene.narration.text), NARRATION);
  assert(timeline.scenes.every((scene) => scene.narration.narratorIdentity === "yimma" && scene.narration.source === "brush_hair_teaching_purpose_v1"));
  assert(timeline.scenes.every((scene) => scene.participants.length === 2));
  assert(timeline.scenes.every((scene) => scene.participants[0].instructionalRole === "instructor" && scene.participants[1].instructionalRole === "demonstrator"));
  assert.strictEqual(timeline.scenes[0].participants[1].sceneRole, "viewer");
  assert(timeline.scenes.every((scene) => JSON.stringify(scene).includes("practice_model") === false));
  assert(timeline.scenes.every((scene) => scene.actions.every((action) => !(action.actor === "yimma" && action.semanticAction.includes("brush")))));
  assert(timeline.scenes.every((scene) => scene.props.every((prop) => !(prop.propId === "hairbrush" && prop.owner === "yimma"))));
  assert.deepStrictEqual(timeline.scenes.map((scene) => scene.props.find((prop) => prop.propId === "hairbrush").owner), [null, "helper", "helper", "helper", null]);
  assert.deepStrictEqual(timeline.scenes.slice(1, 4).map((scene) => scene.props[0].target), ["helper_hair", "helper_hair", "helper_hair"]);
  assert.deepStrictEqual(timeline.scenes.slice(1, 4).map((scene) => scene.props[0].contact.region), ["front", "left_side", "right_side"]);
  assert(timeline.scenes.slice(1, 4).every((scene) => scene.actions.some((action) => action.actor === "helper" && action.ontologyActionId === "brush_hair_downward_stroke")));
  assert.deepStrictEqual(timeline.scenes[0].participants[0].identityBinding, YIMMA_IDENTITY);
  assert.deepStrictEqual(timeline.scenes[0].participants[1].identityBinding, HELPER_IDENTITY);

  const same = buildBrushHairGoldenTimeline();
  assert.strictEqual(same.timelineId, timeline.timelineId);
  const reordered = buildBrushHairSourceContracts();
  const reorderedTimeline = createLearningEpisodeTimeline({ renderRequest: reverseKeys(reordered.renderRequest), performanceBlueprint: reverseKeys(reordered.performanceBlueprint), missionId: "mission_brush_hair_golden_v1" });
  assert.strictEqual(reorderedTimeline.timelineId, timeline.timelineId);

  const narrationMutation = buildBrushHairSourceContracts();
  narrationMutation.renderRequest.sceneRequests[0].instructionalDemonstration.narration.text += " ";
  assert.notStrictEqual(createLearningEpisodeTimeline({ ...narrationMutation, missionId: "mission_brush_hair_golden_v1" }).timelineId, timeline.timelineId);
  const actionMutation = buildBrushHairSourceContracts();
  actionMutation.renderRequest.sceneRequests[0].instructionalDemonstration.objectRelationships.helper.action = "attends_to_hairbrush";
  assert.notStrictEqual(createLearningEpisodeTimeline({ ...actionMutation, missionId: "mission_brush_hair_golden_v1" }).timelineId, timeline.timelineId);
  const timingMutation = buildBrushHairSourceContracts();
  timingMutation.performanceBlueprint.timingPlan.perSceneTiming[0].estimatedDurationSeconds = 13;
  assert.notStrictEqual(createLearningEpisodeTimeline({ ...timingMutation, missionId: "mission_brush_hair_golden_v1" }).timelineId, timeline.timelineId);
  const identityTimeline = buildBrushHairGoldenTimeline({ identityBindings: { yimma: YIMMA_IDENTITY, helper: { ...HELPER_IDENTITY, sha256: "a".repeat(64) } } });
  assert.notStrictEqual(identityTimeline.timelineId, timeline.timelineId);

  const parsed = JSON.parse(JSON.stringify(timeline));
  assert.deepStrictEqual(parsed, timeline);
  assert.strictEqual(validateLearningEpisodeTimeline(parsed).valid, true);
  assert.strictEqual(timelineFingerprint(parsed), timeline.integrity.semanticFingerprint);
  const serialized = JSON.stringify(timeline).toLowerCase();
  for (const forbidden of ["openai", "/v1/images/", "providerrequestid", "expo-speech", "reactnativecomponent", "c:\\"]) assert.strictEqual(serialized.includes(forbidden), false);
  assert.deepStrictEqual(timeline.audio, { backgroundMusic: null, soundEffects: [], introCue: null, outroCue: null, ducking: null });

  const duplicate = clone(timeline); duplicate.scenes[1].sceneId = duplicate.scenes[0].sceneId; expectCode(duplicate, ERROR_CODES.DUPLICATE_SCENE_ID);
  const overlap = clone(timeline); overlap.scenes[1].startMs = 1; expectCode(overlap, ERROR_CODES.TIMING_OVERLAP);
  const narrator = clone(timeline); narrator.scenes[0].narration.narratorIdentity = null; expectCode(narrator, ERROR_CODES.NARRATOR_REQUIRED);
  const unknownNarrator = clone(timeline); unknownNarrator.scenes[0].narration.narratorIdentity = "unknown"; expectCode(unknownNarrator, ERROR_CODES.PARTICIPANT_REFERENCE_UNKNOWN);
  const source = clone(timeline); source.scenes[0].narration.source = "unknown"; expectCode(source, ERROR_CODES.NARRATION_SOURCE_UNSUPPORTED);
  const actor = clone(timeline); actor.scenes[0].actions[0].actor = "third_participant"; expectCode(actor, ERROR_CODES.ACTION_ACTOR_ABSENT);
  const owner = clone(timeline); owner.scenes[1].props[0].owner = "third_participant"; expectCode(owner, ERROR_CODES.PROP_OWNER_ABSENT);
  const identity = clone(timeline); identity.scenes[0].participants[0].identityBinding = null; expectCode(identity, ERROR_CODES.PARTICIPANT_IDENTITY_REQUIRED);
  const third = clone(timeline); third.scenes[0].participants.push({ ...third.scenes[0].participants[1], participantId: "third" }); expectCode(third, ERROR_CODES.BRUSH_PARTICIPANTS_INVALID);
  const practice = clone(timeline); practice.scenes[0].props.push({ propId: "hair_practice_model", owner: null }); expectCode(practice, ERROR_CODES.PRACTICE_MODEL_FORBIDDEN);
  const yimmaBrush = clone(timeline); yimmaBrush.scenes[1].actions[0].semanticAction = "brush_hair"; expectCode(yimmaBrush, ERROR_CODES.BRUSH_YIMMA_ACTION_FORBIDDEN);
  const brushTarget = clone(timeline); brushTarget.scenes[1].props[0].target = "yimma"; expectCode(brushTarget, ERROR_CODES.BRUSH_TARGET_INVALID);
  const helperMissing = clone(timeline); helperMissing.scenes[1].actions = helperMissing.scenes[1].actions.filter((action) => action.actor !== "helper"); expectCode(helperMissing, ERROR_CODES.BRUSH_HELPER_ACTION_MISSING);
  const sensory = clone(timeline); sensory.sensoryPolicy.flashingAllowed = true; expectCode(sensory, ERROR_CODES.SENSORY_POLICY_INVALID);
  const provider = clone(timeline); provider.source.providerId = "test"; expectCode(provider, ERROR_CODES.PROVIDER_CONTAMINATION);
  const integrity = clone(timeline); integrity.scenes[0].purpose = "mutated"; expectCode(integrity, ERROR_CODES.INTEGRITY_INVALID);
}

module.exports = { runLearningEpisodeTimelineTests };
if (require.main === module) {
  try { runLearningEpisodeTimelineTests(); console.log("Learning episode timeline tests PASS"); }
  catch (error) { console.error("Learning episode timeline tests FAIL"); console.error(error.stack || error); process.exit(1); }
}
