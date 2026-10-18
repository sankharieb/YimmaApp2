"use strict";

const PILOT_ID = "brush_hair_interactive_v1";
const EVIDENCE_SOURCE = "DEVELOPMENT_PILOT_SCREEN_INTERACTION";
const DEFAULT_PROCESSING_WINDOW_MS = 10000;
const TURN_PHASE = Object.freeze({ PROMPTING: "PROMPTING", PROCESSING: "PROCESSING", RESPONSE: "RESPONSE", FEEDBACK: "FEEDBACK", NEXT: "NEXT" });
const STAGES = Object.freeze(["intro", "recognition", "pickup_practice", "positioning_practice", "brushing_practice", "together_practice", "caregiver_confirmation", "reinforcement", "caregiver_insight"]);

const PILOT_LANGUAGE = Object.freeze({
  intro: "This is a hairbrush. A hairbrush is for brushing hair.",
  recognition: "Which one is the hairbrush?",
  pickup_practice: "Pick up your brush.",
  positioning_practice: "Put the brush on your hair.",
  brushing_practice: "Brush down gently.",
  together_practice: "Now let's do it together. Pick up your brush. Put it on your hair. Brush down gently.",
  caregiver_confirmation: "A caregiver can tell Yimma what happened.",
  caregiver_insight: "Let's look at today's practice.",
  noResponseSupport: "Want to see it again?",
});

const INTERACTION_STAGE_CONFIG = Object.freeze({
  recognition: Object.freeze({ nodeId: "brush_hair.recognize_hairbrush", correctChoice: "hairbrush", correctResponse: "Yes! That's the hairbrush.", correctionModel: "Let's look again. This is the hairbrush.", helpModel: "This is the hairbrush.", specificPraise: "Nice job finding the hairbrush." }),
});

const GUIDED_PRACTICE_STAGES = Object.freeze(["pickup_practice", "positioning_practice", "brushing_practice", "together_practice"]);
const GUIDED_PRACTICE_OUTCOMES = Object.freeze([
  Object.freeze({ id: "tried", label: "Learner tried this step" }),
  Object.freeze({ id: "needed_help", label: "Learner tried with caregiver help" }),
  Object.freeze({ id: "not_ready", label: "Learner was not ready yet" }),
]);

const CAREGIVER_OUTCOMES = Object.freeze([
  Object.freeze({ id: "independent", label: "Did it independently" }),
  Object.freeze({ id: "small_reminder", label: "Needed a small reminder" }),
  Object.freeze({ id: "step_by_step", label: "Needed step-by-step help" }),
  Object.freeze({ id: "tried_not_complete", label: "Tried but could not complete it" }),
  Object.freeze({ id: "not_ready", label: "Didn't try / wasn't ready" }),
]);

function isInteractionStage(stageId) { return Boolean(INTERACTION_STAGE_CONFIG[stageId]); }
function isGuidedPracticeStage(stageId) { return GUIDED_PRACTICE_STAGES.includes(stageId); }

function createBrushHairPilotSession() {
  return {
    pilotId: PILOT_ID, developmentOnly: true, processingWindowMs: DEFAULT_PROCESSING_WINDOW_MS,
    stageIndex: 0, stageId: STAGES[0], learnerTurnPhase: null, turnPhaseHistory: [], processingRound: 0,
    attempts: { recognition: 0 },
    attemptHistory: { recognition: [] },
    supportHistory: { recognition: [] },
    noResponseSupportCount: { recognition: 0 },
    interactionResults: { recognition: null },
    guidedPracticeReports: { pickup_practice: null, positioning_practice: null, brushing_practice: null, together_practice: null },
    feedback: null, supportOfferVisible: false, modeledAnswerVisible: false,
    caregiverReportedOutcome: null, evidence: [], exposure: ["brush_hair.introduction"],
    productionStateWritePerformed: false, masteryWritePerformed: false,
    conceptGraphMutationPerformed: false, storageWritePerformed: false, providerCallPerformed: false,
  };
}

function withStage(session, stageIndex) {
  const safeIndex = Math.max(0, Math.min(STAGES.length - 1, stageIndex));
  const stageId = STAGES[safeIndex];
  const learnerTurnPhase = isInteractionStage(stageId) ? TURN_PHASE.PROMPTING : null;
  return { ...session, stageIndex: safeIndex, stageId, learnerTurnPhase, turnPhaseHistory: learnerTurnPhase ? [...session.turnPhaseHistory, { stageId, phase: learnerTurnPhase }] : session.turnPhaseHistory, feedback: null, supportOfferVisible: false, modeledAnswerVisible: false };
}

function advanceBrushHairPilot(session) {
  const next = withStage(session, session.stageIndex + 1);
  const exposureByStage = {
    pickup_practice: "brush_hair.pick_up_brush",
    positioning_practice: "brush_hair.position_brush_on_hair",
    brushing_practice: "brush_hair.perform_brushing_action",
    together_practice: "brush_hair.short_sequence",
  };
  const exposure = exposureByStage[next.stageId];
  if (exposure && !next.exposure.includes(exposure)) return { ...next, exposure: [...next.exposure, exposure] };
  return next;
}

function beginProcessingWindow(session) {
  if (!isInteractionStage(session.stageId) || session.learnerTurnPhase !== TURN_PHASE.PROMPTING) return session;
  return { ...session, learnerTurnPhase: TURN_PHASE.PROCESSING, turnPhaseHistory: [...session.turnPhaseHistory, { stageId: session.stageId, phase: TURN_PHASE.PROCESSING }], feedback: null, supportOfferVisible: false, modeledAnswerVisible: false };
}

function submitBrushHairPilotResponse(session, choice) {
  const config = INTERACTION_STAGE_CONFIG[session.stageId];
  if (!config || session.learnerTurnPhase !== TURN_PHASE.PROCESSING) return session;
  const stageId = session.stageId;
  const isCorrect = choice === config.correctChoice;
  const previousHistory = session.attemptHistory[stageId];
  const attempt = { attemptNumber: previousHistory.length + 1, choice, correct: isCorrect, responseType: "LEARNER_SCREEN_RESPONSE", priorCorrectionOrHelp: session.supportHistory[stageId].length > 0 };
  const attemptHistory = { ...session.attemptHistory, [stageId]: [...previousHistory, attempt] };
  const attempts = { ...session.attempts, [stageId]: attempt.attemptNumber };
  const responseState = { ...session, attempts, attemptHistory, learnerTurnPhase: TURN_PHASE.RESPONSE, turnPhaseHistory: [...session.turnPhaseHistory, { stageId, phase: TURN_PHASE.RESPONSE }] };
  if (!isCorrect) {
    return { ...responseState, supportHistory: { ...session.supportHistory, [stageId]: [...session.supportHistory[stageId], { type: "INCORRECT_RESPONSE_CORRECTION", afterAttempt: attempt.attemptNumber }] }, learnerTurnPhase: TURN_PHASE.FEEDBACK, turnPhaseHistory: [...responseState.turnPhaseHistory, { stageId, phase: TURN_PHASE.FEEDBACK }], feedback: config.correctionModel, supportOfferVisible: false, modeledAnswerVisible: true };
  }
  const result = { nodeId: config.nodeId, representation: "screen_interaction", response: choice, correct: true, attemptCount: attempt.attemptNumber, attemptHistory: attemptHistory[stageId], evidenceSource: EVIDENCE_SOURCE, physicalPerformanceObserved: false, independenceEstablished: false, succeededAfterCorrectionOrHelp: attempt.priorCorrectionOrHelp };
  return { ...responseState, interactionResults: { ...session.interactionResults, [stageId]: result }, evidence: [...session.evidence.filter((item) => item.nodeId !== config.nodeId), result], learnerTurnPhase: TURN_PHASE.FEEDBACK, turnPhaseHistory: [...responseState.turnPhaseHistory, { stageId, phase: TURN_PHASE.FEEDBACK }], feedback: config.correctResponse, supportOfferVisible: false, modeledAnswerVisible: false };
}

function showProcessingTimeSupport(session) {
  if (!isInteractionStage(session.stageId) || session.learnerTurnPhase !== TURN_PHASE.PROCESSING || session.interactionResults[session.stageId]) return session;
  return { ...session, supportOfferVisible: true, modeledAnswerVisible: false, feedback: PILOT_LANGUAGE.noResponseSupport, noResponseSupportCount: { ...session.noResponseSupportCount, [session.stageId]: session.noResponseSupportCount[session.stageId] + 1 } };
}

function requestRelevantConceptModel(session) {
  const config = INTERACTION_STAGE_CONFIG[session.stageId];
  if (!config || !session.supportOfferVisible || session.learnerTurnPhase !== TURN_PHASE.PROCESSING) return session;
  return { ...session, learnerTurnPhase: TURN_PHASE.FEEDBACK, turnPhaseHistory: [...session.turnPhaseHistory, { stageId: session.stageId, phase: TURN_PHASE.FEEDBACK }], feedback: config.helpModel, supportOfferVisible: false, modeledAnswerVisible: true, supportHistory: { ...session.supportHistory, [session.stageId]: [...session.supportHistory[session.stageId], { type: "LEARNER_REQUESTED_MODEL", afterAttempt: session.attempts[session.stageId] }] } };
}

function continueIndependentAttempt(session) {
  if (!session.supportOfferVisible || session.learnerTurnPhase !== TURN_PHASE.PROCESSING) return session;
  return { ...session, feedback: null, supportOfferVisible: false, modeledAnswerVisible: false, processingRound: session.processingRound + 1 };
}

function beginRetryTurn(session) {
  if (!isInteractionStage(session.stageId) || session.learnerTurnPhase !== TURN_PHASE.FEEDBACK || session.interactionResults[session.stageId]) return session;
  return { ...session, learnerTurnPhase: TURN_PHASE.PROMPTING, turnPhaseHistory: [...session.turnPhaseHistory, { stageId: session.stageId, phase: TURN_PHASE.PROMPTING }], processingRound: session.processingRound + 1, feedback: null, supportOfferVisible: false, modeledAnswerVisible: false };
}

function markTurnReadyForNext(session) {
  if (!isInteractionStage(session.stageId) || session.learnerTurnPhase !== TURN_PHASE.FEEDBACK || !session.interactionResults[session.stageId]) return session;
  return { ...session, learnerTurnPhase: TURN_PHASE.NEXT, turnPhaseHistory: [...session.turnPhaseHistory, { stageId: session.stageId, phase: TURN_PHASE.NEXT }] };
}

function recordCaregiverOutcome(session, outcomeId) {
  const outcome = CAREGIVER_OUTCOMES.find((item) => item.id === outcomeId);
  if (!outcome) throw new Error(`Unknown caregiver outcome: ${outcomeId}`);
  return { ...session, caregiverReportedOutcome: { ...outcome, evidenceType: "CAREGIVER_REPORTED_DEVELOPMENT_PILOT_EVIDENCE", productionEvidence: false, masteryEligible: false, independentPerformanceEstablished: false } };
}

function recordGuidedPracticeOutcome(session, outcomeId) {
  if (!isGuidedPracticeStage(session.stageId)) return session;
  const outcome = GUIDED_PRACTICE_OUTCOMES.find((item) => item.id === outcomeId);
  if (!outcome) throw new Error(`Unknown guided practice outcome: ${outcomeId}`);
  return {
    ...session,
    guidedPracticeReports: {
      ...session.guidedPracticeReports,
      [session.stageId]: {
        ...outcome,
        stageId: session.stageId,
        evidenceType: "CAREGIVER_REPORTED_GUIDED_PRACTICE",
        observedBy: "caregiver",
        deviceObservedPhysicalPerformance: false,
        productionEvidence: false,
        masteryEligible: false,
        independentPerformanceEstablished: false,
      },
    },
  };
}

function buildReinforcement(session) {
  const outcome = session.caregiverReportedOutcome?.id;
  const reports = Object.values(session.guidedPracticeReports).filter(Boolean);
  if ((outcome && outcome !== "not_ready") || reports.some((report) => report.id !== "not_ready")) return "Thank you for practicing with me.";
  const firstCorrect = Object.keys(INTERACTION_STAGE_CONFIG).find((stageId) => session.interactionResults[stageId]?.correct);
  if (firstCorrect) return INTERACTION_STAGE_CONFIG[firstCorrect].specificPraise;
  return "We can try together another time.";
}

function buildCaregiverInsight(session) {
  const stepLabels = { pickup_practice: "Pick up", positioning_practice: "Place on hair", brushing_practice: "Brush down", together_practice: "Together" };
  const screenDemonstrated = [];
  if (session.interactionResults.recognition?.correct) screenDemonstrated.push("Recognized the hairbrush on screen");
  const caregiverReportedPhysical = GUIDED_PRACTICE_STAGES
    .map((stageId) => `${stepLabels[stageId]} — ${session.guidedPracticeReports[stageId]?.label || "Not reported"}`);
  caregiverReportedPhysical.push(`Overall attempt — ${session.caregiverReportedOutcome?.label || "Not reported"}`);
  const priorityStep = GUIDED_PRACTICE_STAGES.find((stageId) => session.guidedPracticeReports[stageId]?.id === "not_ready")
    || GUIDED_PRACTICE_STAGES.find((stageId) => session.guidedPracticeReports[stageId]?.id === "needed_help")
    || GUIDED_PRACTICE_STAGES.find((stageId) => session.guidedPracticeReports[stageId]?.id === "tried");
  const nextActions = {
    pickup_practice: "show picking up the brush, then give time for one try",
    positioning_practice: "show placing the brush on hair, then give time for one try",
    brushing_practice: "show one gentle downward stroke, then give time for one try",
    together_practice: "practice picking up the brush, placing it on hair, and one gentle downward stroke, one step at a time",
  };
  const overall = session.caregiverReportedOutcome?.id;
  const nextTime = priorityStep
    ? `Next time, ${nextActions[priorityStep]}.${session.guidedPracticeReports[priorityStep].id === "not_ready" ? " Wait until the learner is ready." : ""}`
    : overall === "not_ready" ? "When the learner is ready, show picking up the brush and offer one try."
    : overall ? "Next time, invite one gentle downward stroke and observe what support is needed."
    : "No physical observations were reported. Next time, choose a step to practice together and notice what support is needed.";
  return {
    title: "What Yimma noticed",
    taughtShown: ["What a hairbrush is and what it is used for", "Picking up the brush", "Putting the brush on hair", "Brushing down gently", "Doing the short sequence together"],
    screenDemonstrated,
    caregiverReportedPhysical,
    unknowns: ["Whether the learner can brush independently", "Whether the skill is retained over time", "Whether the skill transfers to another brush or place"],
    nextTime,
    authoritative: false,
    masteryClaimed: false,
  };
}

module.exports = { CAREGIVER_OUTCOMES, DEFAULT_PROCESSING_WINDOW_MS, EVIDENCE_SOURCE, GUIDED_PRACTICE_OUTCOMES, GUIDED_PRACTICE_STAGES, INTERACTION_STAGE_CONFIG, PILOT_ID, PILOT_LANGUAGE, STAGES, TURN_PHASE, advanceBrushHairPilot, beginProcessingWindow, beginRetryTurn, buildCaregiverInsight, buildReinforcement, continueIndependentAttempt, createBrushHairPilotSession, isGuidedPracticeStage, markTurnReadyForNext, recordCaregiverOutcome, recordGuidedPracticeOutcome, requestRelevantConceptModel, showProcessingTimeSupport, submitBrushHairPilotResponse };
