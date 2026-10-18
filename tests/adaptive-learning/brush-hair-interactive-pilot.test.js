"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  CAREGIVER_OUTCOMES, DEFAULT_PROCESSING_WINDOW_MS, GUIDED_PRACTICE_OUTCOMES,
  GUIDED_PRACTICE_STAGES, INTERACTION_STAGE_CONFIG, PILOT_ID, PILOT_LANGUAGE,
  STAGES, TURN_PHASE, advanceBrushHairPilot, beginProcessingWindow, beginRetryTurn,
  buildCaregiverInsight, buildReinforcement, continueIndependentAttempt,
  createBrushHairPilotSession, markTurnReadyForNext, recordCaregiverOutcome,
  recordGuidedPracticeOutcome, requestRelevantConceptModel, showProcessingTimeSupport,
  submitBrushHairPilotResponse,
} = require("../../lib/adaptive-learning/interactive-pilot");

let checks = 0;
function check(actual, expected, message) { checks += 1; assert.deepStrictEqual(actual, expected, message); }
function ok(value, message) { checks += 1; assert.ok(value, message); }

const root = path.resolve(__dirname, "../..");
const routeSource = fs.readFileSync(path.join(root, "app/lesson-player/brush-hair-interactive-v1.tsx"), "utf8");
const componentSource = fs.readFileSync(path.join(root, "components/interactive-pilot/BrushHairInteractivePilot.tsx"), "utf8");
const productionRouteSource = fs.readFileSync(path.join(root, "app/lesson-player/index.tsx"), "utf8");
const productionCreatorSource = fs.readFileSync(path.join(root, "components/caregiver/ProductionLessonCreator.tsx"), "utf8");

const initial = createBrushHairPilotSession();
check(initial.pilotId, PILOT_ID, "stable pilot id");
check(initial.developmentOnly, true, "development only");
check(initial.stageId, "intro", "intro loads");
check(initial.evidence, [], "no initial evidence");
check(initial.processingWindowMs, DEFAULT_PROCESSING_WINDOW_MS, "processing window preserved");
check(DEFAULT_PROCESSING_WINDOW_MS, 10000, "ten-second window preserved");
check(STAGES, ["intro", "recognition", "pickup_practice", "positioning_practice", "brushing_practice", "together_practice", "caregiver_confirmation", "reinforcement", "caregiver_insight"], "refined nine-stage flow");
check(GUIDED_PRACTICE_STAGES, ["pickup_practice", "positioning_practice", "brushing_practice", "together_practice"], "four guided practice turns");
check(Object.keys(INTERACTION_STAGE_CONFIG), ["recognition"], "one nonredundant screen question");
ok(PILOT_LANGUAGE.intro.includes("hairbrush") && PILOT_LANGUAGE.intro.includes("brushing hair"), "intro teaches identity and purpose");
check(PILOT_LANGUAGE.pickup_practice, "Pick up your brush.", "pickup wording");
check(PILOT_LANGUAGE.positioning_practice, "Put the brush on your hair.", "position wording");
check(PILOT_LANGUAGE.brushing_practice, "Brush down gently.", "brushing wording");
ok(PILOT_LANGUAGE.together_practice.includes("Now let's do it together"), "whole-sequence invitation");
ok(!Object.prototype.hasOwnProperty.call(PILOT_LANGUAGE, "purpose"), "redundant purpose quiz removed");
ok(!Object.prototype.hasOwnProperty.call(PILOT_LANGUAGE, "location"), "location quiz replaced by physical practice");
ok(!Object.prototype.hasOwnProperty.call(PILOT_LANGUAGE, "sequence"), "sequence quiz replaced by physical practice");

ok(routeSource.includes("if (!__DEV__)"), "route remains development guarded");
ok(productionRouteSource.includes("return <ProductionLessonCreator />"), "production lesson route unchanged");
ok(productionCreatorSource.includes("createProductionLesson"), "production creator unchanged");
ok(!productionCreatorSource.includes("interactive-pilot"), "pilot remains outside production creator");

const recognitionPrompt = advanceBrushHairPilot(initial);
check(recognitionPrompt.stageId, "recognition", "recognition follows intro");
check(recognitionPrompt.learnerTurnPhase, TURN_PHASE.PROMPTING, "screen turn prompts first");
check(submitBrushHairPilotResponse(recognitionPrompt, "spoon"), recognitionPrompt, "response blocked until narration completes");
const recognition = beginProcessingWindow(recognitionPrompt);
check(recognition.learnerTurnPhase, TURN_PHASE.PROCESSING, "screen response window starts after narration");
const quiet = showProcessingTimeSupport(recognition);
check(quiet.feedback, "Want to see it again?", "no-response support preserved");
check(quiet.evidence.length, 0, "no response creates no evidence");
check(continueIndependentAttempt(quiet).learnerTurnPhase, TURN_PHASE.PROCESSING, "keep trying preserved");
const model = requestRelevantConceptModel(quiet);
check(model.feedback, "This is the hairbrush.", "show me preserved");
check(model.evidence.length, 0, "model creates no evidence");
check(beginRetryTurn(model).learnerTurnPhase, TURN_PHASE.PROMPTING, "model returns learner turn");
const wrong = submitBrushHairPilotResponse(recognition, "spoon");
check(wrong.evidence.length, 0, "incorrect screen choice creates no success evidence");
const correct = submitBrushHairPilotResponse(beginProcessingWindow(beginRetryTurn(wrong)), "hairbrush");
check(correct.interactionResults.recognition.correct, true, "recognition can succeed");
check(correct.interactionResults.recognition.physicalPerformanceObserved, false, "screen result is not physical performance");
check(correct.interactionResults.recognition.independenceEstablished, false, "screen result is not independence");
check(correct.interactionResults.recognition.evidenceSource, "DEVELOPMENT_PILOT_SCREEN_INTERACTION", "screen provenance explicit");

let session = advanceBrushHairPilot(markTurnReadyForNext(correct));
check(session.stageId, "pickup_practice", "guided practice starts with pickup");
for (const stageId of GUIDED_PRACTICE_STAGES) {
  check(session.stageId, stageId, `${stageId} order`);
  const evidenceBefore = session.evidence;
  const attemptsBefore = session.attempts;
  const reported = recordGuidedPracticeOutcome(session, stageId === "brushing_practice" ? "needed_help" : "tried");
  const report = reported.guidedPracticeReports[stageId];
  check(report.observedBy, "caregiver", `${stageId} caregiver attribution`);
  check(report.deviceObservedPhysicalPerformance, false, `${stageId} no device observation`);
  check(report.productionEvidence, false, `${stageId} not production evidence`);
  check(report.masteryEligible, false, `${stageId} not mastery eligible`);
  check(report.independentPerformanceEstablished, false, `${stageId} no independence claim`);
  check(reported.evidence, evidenceBefore, `${stageId} does not add device evidence`);
  check(reported.attempts, attemptsBefore, `${stageId} does not add screen attempts`);
  session = advanceBrushHairPilot(reported);
}
check(session.stageId, "caregiver_confirmation", "overall caregiver report follows practice");
check(GUIDED_PRACTICE_OUTCOMES.length, 3, "practice outcomes remain simple");
check(CAREGIVER_OUTCOMES.length, 5, "overall caregiver outcomes preserved");

for (const outcome of CAREGIVER_OUTCOMES) {
  const reported = recordCaregiverOutcome(session, outcome.id);
  check(reported.caregiverReportedOutcome.evidenceType, "CAREGIVER_REPORTED_DEVELOPMENT_PILOT_EVIDENCE", `${outcome.id} caregiver provenance`);
  check(reported.caregiverReportedOutcome.productionEvidence, false, `${outcome.id} not production evidence`);
  check(reported.caregiverReportedOutcome.masteryEligible, false, `${outcome.id} not mastery eligible`);
  check(reported.caregiverReportedOutcome.independentPerformanceEstablished, false, `${outcome.id} no independence establishment`);
}

const completed = recordCaregiverOutcome(session, "small_reminder");
const insight = buildCaregiverInsight(completed);
ok(insight.taughtShown.includes("Picking up the brush"), "taught content separated");
check(insight.screenDemonstrated, ["Recognized the hairbrush on screen"], "screen result separated");
check(insight.caregiverReportedPhysical.length, 5, "four guided reports plus overall report");
ok(insight.unknowns.some((item) => item.includes("independently")), "independence remains unknown");
ok(insight.unknowns.some((item) => item.includes("retained")), "retention remains unknown");
ok(insight.unknowns.some((item) => item.includes("transfers")), "generalization remains unknown");
check(insight.masteryClaimed, false, "no mastery claim");
check(buildReinforcement(completed), "Thank you for practicing with me.", "practice acknowledgement does not infer successful brushing");
for (const outcome of CAREGIVER_OUTCOMES.filter((item) => item.id !== "not_ready")) {
  check(buildReinforcement(recordCaregiverOutcome(initial, outcome.id)), "Thank you for practicing with me.", `${outcome.id} does not become a completion or mastery claim`);
}
check(buildReinforcement(correct), "Nice job finding the hairbrush.", "recognition praise retained without physical reports");
check(buildReinforcement(recordCaregiverOutcome(initial, "not_ready")), "We can try together another time.", "not ready does not imply practice");
ok(insight.nextTime.includes("gentle downward stroke"), "next suggestion targets reported brushing support before tried steps");
const notReady = recordGuidedPracticeOutcome({ ...session, stageId: "positioning_practice" }, "not_ready");
ok(buildCaregiverInsight(notReady).nextTime.includes("placing the brush on hair"), "next suggestion targets reported not-ready step");
ok(buildCaregiverInsight(notReady).nextTime.includes("Wait until the learner is ready"), "not ready is respected");
const triedOnly = recordGuidedPracticeOutcome({ ...initial, stageId: "pickup_practice" }, "tried");
ok(buildCaregiverInsight(triedOnly).nextTime.includes("one try"), "tried leads to another observed attempt, not advancement");
check(triedOnly.evidence, [], "tried produces no device success evidence");

let unreported = advanceBrushHairPilot(markTurnReadyForNext(correct));
const screenEvidence = unreported.evidence;
for (const stageId of GUIDED_PRACTICE_STAGES) {
  check(unreported.stageId, stageId, `unreported ${stageId} is reachable`);
  unreported = advanceBrushHairPilot(unreported);
  check(unreported.guidedPracticeReports[stageId], null, `${stageId} stays unreported after advancing`);
  check(unreported.evidence, screenEvidence, `${stageId} advancement adds no performance evidence`);
}
check(unreported.stageId, "caregiver_confirmation", "all physical steps advance without reports");
check(unreported.caregiverReportedOutcome, null, "overall report remains optional");
const missingInsight = buildCaregiverInsight(unreported);
check(missingInsight.caregiverReportedPhysical, ["Pick up — Not reported", "Place on hair — Not reported", "Brush down — Not reported", "Together — Not reported", "Overall attempt — Not reported"], "missing observations explicitly distinguished from outcomes");
ok(missingInsight.nextTime.includes("No physical observations were reported"), "no-data suggestion explains missing evidence");
ok(missingInsight.nextTime.includes("choose a step"), "no weakest skill inferred from missing observations");
check(buildReinforcement(unreported), "Nice job finding the hairbrush.", "advancement alone earns no physical-practice claim");
const mixed = recordGuidedPracticeOutcome({ ...unreported, stageId: "brushing_practice" }, "needed_help");
const mixedInsight = buildCaregiverInsight(mixed);
check(mixedInsight.caregiverReportedPhysical.filter((item) => item.endsWith("Not reported")).length, 4, "mixed reports preserve all missing observations");
ok(mixedInsight.caregiverReportedPhysical.includes("Brush down — Learner tried with caregiver help"), "explicit report retained");
ok(mixedInsight.nextTime.includes("gentle downward stroke"), "suggestion uses reported support, not missing steps");
check(mixed.evidence, screenEvidence, "mixed caregiver reports do not alter device evidence");
ok(!componentSource.includes("guidedPracticeComplete"), "no report gate remains");
ok(componentSource.includes('guidedPracticeStage ? "Next step"'), "physical progression is explicitly labeled");
ok(componentSource.includes("Continue when ready. Recording an observation is optional."), "optional-report explanation visible");

check(completed.productionStateWritePerformed, false, "no learner-state write");
check(completed.masteryWritePerformed, false, "no mastery write");
check(completed.conceptGraphMutationPerformed, false, "no graph mutation");
check(completed.storageWritePerformed, false, "no storage write");
check(completed.providerCallPerformed, false, "no provider call");
ok(!componentSource.match(/AsyncStorage|Supabase|createMission|runMission|fetch\s*\(/), "no storage auth runtime or network boundary");
ok(!componentSource.match(/Camera|SpeechRecognition|microphone/i), "no device observation");
ok(!componentSource.includes("Show this step again"), "static artwork is not labeled as a motion replay");
check((componentSource.match(/label="Hear this step again"/g) || []).length, 1, "one narration replay control");
ok(componentSource.includes("Pause"), "pause preserved");
ok(componentSource.includes("Yimma is not watching or scoring this turn"), "truthful physical-practice boundary visible");
ok(componentSource.includes("Caregiver: record this step"), "caregiver reports are expandable");
ok(componentSource.includes("ON SCREEN"), "screen summary separated");
ok(componentSource.includes("CAREGIVER REPORTED"), "caregiver physical report separated");
ok(componentSource.includes("Trying does not confirm a successful stroke"), "attempt uncertainty visible");
ok(!componentSource.match(/countdown|seconds remaining|time left/i), "no timer pressure");
ok(!componentSource.match(/coins?|streak|leaderboard|confetti/i), "no gamification");

console.log(`Brush Hair guided real-world practice tests passed (${checks}/${checks}).`);
