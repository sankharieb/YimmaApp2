"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../../lib/development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../../lib/growth-brain/growthBrainService");
const { createLessonBrainService } = require("../../lib/lesson-brain/lessonBrainService");
const { createPerformanceBlueprintService } = require("../../lib/performance-blueprint/performanceBlueprintService");
const { createExperienceBrainService } = require("../../lib/experience-brain/experienceBrainService");

function createServices() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-experience-brain-"));
  const knowledgeGraphService = createKnowledgeGraphService();
  const developmentBrainService = createDevelopmentBrainService({
    dataRoot: path.join(tempRoot, "development-brain"),
    knowledgeGraphService,
  });
  const growthBrainService = createGrowthBrainService({
    dataRoot: path.join(tempRoot, "growth-brain"),
    knowledgeGraphService,
    developmentBrainService,
  });
  const lessonBrainService = createLessonBrainService({
    dataRoot: path.join(tempRoot, "lesson-brain"),
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
  });
  const performanceBlueprintService = createPerformanceBlueprintService({
    dataRoot: path.join(tempRoot, "performance-blueprint"),
    knowledgeGraphService,
  });
  const experienceBrainService = createExperienceBrainService({
    dataRoot: path.join(tempRoot, "experience-brain"),
    knowledgeGraphService,
  });

  return {
    tempRoot,
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    experienceBrainService,
  };
}

function seedChild(developmentBrainService, overrides = {}) {
  developmentBrainService.createChildProfile({
    childId: "maya_child",
    displayName: "Maya",
    birthDate: "2021-05-01T00:00:00.000Z",
    communicationProfile: {
      expressiveStyle: ["single_words"],
      receptiveSupportNeeds: ["visual_modeling", "step_by_step_guidance"],
      preferredPromptStyles: ["step_by_step_guidance"],
    },
    sensoryProfile: {
      sensoryLoadTolerance: "medium",
      commonTriggers: ["fast_transitions"],
      effectiveSupports: ["predictable_order"],
    },
    engagementProfile: {
      preferredLessonLengthMinutes: 6,
      transitionTolerance: "medium",
      effectiveEncouragementStyles: ["calm_praise"],
      frustrationIndicators: ["turns_away"],
      recoveryPatterns: ["brief_pause"],
      attentionCharacteristics: ["responds_to_visual_models"],
    },
    reinforcementProfile: {
      effectiveReinforcers: [
        {
          reinforcerId: "celebration_reinforcement",
          category: "social",
          effectivenessScore: 0.88,
          confidenceScore: 0.8,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
    ...overrides,
  });
}

function seedBrushHairProgress(developmentBrainService, childId = "maya_child") {
  const observations = [
    {
      observerType: "therapist",
      observedAt: "2026-06-27T10:00:00.000Z",
      relatedSkillIds: ["recognize_hairbrush"],
      observationType: "strength",
      summary: "Recognized the hairbrush independently.",
      confidence: 0.95,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "caregiver",
      observedAt: "2026-06-27T10:10:00.000Z",
      relatedSkillIds: ["pick_up_hairbrush"],
      observationType: "strength",
      summary: "Picked up the hairbrush after a short verbal cue.",
      confidence: 0.84,
      evidenceType: "prompted_success",
      independenceLevel: "verbal_prompt",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "home"],
    },
    {
      observerType: "therapist",
      observedAt: "2026-06-27T10:20:00.000Z",
      relatedSkillIds: ["tolerate_hair_touch"],
      observationType: "strength",
      summary: "Tolerated hair touch calmly.",
      confidence: 0.91,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    },
    {
      observerType: "teacher",
      observedAt: "2026-06-27T10:30:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Completed most brushing steps with support.",
      confidence: 0.79,
      evidenceType: "teacher_observation",
      independenceLevel: "gestural_prompt",
      completionQuality: "partial",
      contextTags: ["bathroom_mirror_counter", "school"],
    },
  ];

  for (const observation of observations) {
    developmentBrainService.recordObservation(childId, observation);
  }
}

function createExperienceContext() {
  const services = createServices();
  seedChild(services.developmentBrainService);
  seedBrushHairProgress(services.developmentBrainService);
  const developmentSnapshot = services.developmentBrainService.generateDevelopmentSnapshot("maya_child");
  const growthPlan = services.growthBrainService.generateGrowthPlan("maya_child", {
    developmentSnapshot,
    requestedSkill: "brush_hair",
  });
  const lessonBlueprint = services.lessonBrainService.generateLessonBlueprint("maya_child", "brush_hair", {
    developmentSnapshot,
    growthPlan,
  });
  const performanceBlueprint = services.performanceBlueprintService.generatePerformanceBlueprint(
    lessonBlueprint,
    developmentSnapshot
  );

  return {
    ...services,
    developmentSnapshot,
    growthPlan,
    lessonBlueprint,
    performanceBlueprint,
  };
}

function buildLineStarts(source) {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source[index] === "\n") {
      starts.push(index + 1);
    }
  }
  return starts;
}

function offsetToLine(lineStarts, offset) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    if (lineStarts[mid] <= offset) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return Math.max(1, high + 1);
}

function mergeRanges(ranges) {
  if (ranges.length === 0) {
    return [];
  }
  const sorted = ranges.slice().sort((left, right) => left.startOffset - right.startOffset);
  const merged = [sorted[0]];
  for (const range of sorted.slice(1)) {
    const last = merged[merged.length - 1];
    if (range.startOffset <= last.endOffset) {
      last.endOffset = Math.max(last.endOffset, range.endOffset);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

function rangesToLineSet(source, ranges) {
  const lineStarts = buildLineStarts(source);
  const lineSet = new Set();
  for (const range of mergeRanges(ranges)) {
    const startLine = offsetToLine(lineStarts, range.startOffset);
    const endLine = offsetToLine(lineStarts, Math.max(range.startOffset, range.endOffset - 1));
    for (let line = startLine; line <= endLine; line += 1) {
      lineSet.add(line);
    }
  }
  return lineSet;
}

function calculateCoverage(coverageResult) {
  const root = path.resolve(__dirname, "..", "..", "lib", "experience-brain");
  const files = coverageResult
    .filter((entry) => entry.url && entry.url.startsWith("file://"))
    .map((entry) => ({
      path: path.resolve(
        decodeURIComponent(new URL(entry.url).pathname.replace(/^\//, process.platform === "win32" ? "" : "/"))
      ),
      functions: entry.functions || [],
    }))
    .filter((entry) => entry.path.startsWith(root));

  const summary = [];
  let totalExecutableLines = 0;
  let totalCoveredLines = 0;

  for (const entry of files) {
    const source = fs.readFileSync(entry.path, "utf8");
    const executableRanges = [];
    const coveredRanges = [];
    let totalFunctions = 0;
    let coveredFunctions = 0;

    for (const fn of entry.functions) {
      totalFunctions += 1;
      const fnCovered = (fn.ranges || []).some((range) => range.count > 0);
      if (fnCovered) {
        coveredFunctions += 1;
      }
      for (const range of fn.ranges || []) {
        executableRanges.push({ startOffset: range.startOffset, endOffset: range.endOffset });
        if (range.count > 0) {
          coveredRanges.push({ startOffset: range.startOffset, endOffset: range.endOffset });
        }
      }
    }

    const executableLines = rangesToLineSet(source, executableRanges);
    const coveredLines = rangesToLineSet(source, coveredRanges);
    totalExecutableLines += executableLines.size;
    totalCoveredLines += coveredLines.size;
    summary.push({
      path: entry.path,
      lineCoverage: executableLines.size === 0 ? 1 : coveredLines.size / executableLines.size,
      functionCoverage: totalFunctions === 0 ? 1 : coveredFunctions / totalFunctions,
    });
  }

  return {
    files: summary,
    lineCoverage: totalExecutableLines === 0 ? 1 : totalCoveredLines / totalExecutableLines,
  };
}

function runExperienceBrainTests() {
  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot, tempRoot } = createExperienceContext();
    const session = experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_start_test",
    });
    assert.strictEqual(session.sessionId, "session_start_test");
    assert.strictEqual(session.sessionState.state, "Greeting");
    assert.strictEqual(session.targetSkillId, "brush_hair");
    assert(fs.existsSync(path.join(tempRoot, "experience-brain", "sessions", "session_start_test.json")));
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    const session = experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_pause_resume",
    });
    const paused = experienceBrainService.pauseSession(session.sessionId, "Caregiver requested a calm pause.");
    assert.strictEqual(paused.sessionState.state, "Paused");
    const resumed = experienceBrainService.resumeSession(session.sessionId, {
      reason: "lesson resume",
    });
    assert.strictEqual(resumed.sessionState.state, "Teaching");
    assert.throws(
      () => experienceBrainService.resumeSession("session_pause_resume", { reason: "lesson resume" }),
      /Invalid session state transition/
    );
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_events",
    });
    const event = experienceBrainService.processRuntimeEvent("session_events", {
      eventId: "event_1",
      eventType: "learner_response",
      source: "lesson_player",
      payload: {
        response: "completed step",
      },
      severity: "info",
    });
    assert.strictEqual(event.eventId, "event_1");
    assert.throws(
      () =>
        experienceBrainService.processRuntimeEvent("session_events", {
          eventId: "event_1",
          eventType: "learner_response",
          source: "lesson_player",
          payload: {
            response: "duplicate",
          },
          severity: "info",
        }),
      /Duplicate runtime event rejected/
    );
    assert.throws(
      () =>
        experienceBrainService.processRuntimeEvent("session_events", {
          eventId: "event_missing_payload",
          eventType: "timeout",
          source: "system",
          payload: {},
          severity: "warn",
        }),
      /runtimeEvent\.payload\.timeoutSeconds is required/
    );
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_engagement",
    });
    experienceBrainService.processRuntimeEvent("session_engagement", {
      eventId: "engage_1",
      eventType: "learner_response",
      source: "lesson_player",
      payload: { response: "looked at brush" },
      severity: "info",
    });
    experienceBrainService.processRuntimeEvent("session_engagement", {
      eventId: "engage_2",
      eventType: "media_complete",
      source: "lesson_player",
      payload: { sceneId: "scene_1" },
      severity: "info",
    });
    experienceBrainService.processRuntimeEvent("session_engagement", {
      eventId: "engage_3",
      eventType: "engagement_signal",
      source: "caregiver",
      payload: { level: "high" },
      severity: "info",
    });
    const engagement = experienceBrainService.estimateEngagement("session_engagement");
    assert(["moderate", "high", "very_high"].includes(engagement.level));
    assert(engagement.score > 0.5);
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_frustration",
    });
    experienceBrainService.processRuntimeEvent("session_frustration", {
      eventId: "frustration_1",
      eventType: "no_response",
      source: "lesson_player",
      payload: { sceneId: "scene_1" },
      severity: "warn",
    });
    experienceBrainService.processRuntimeEvent("session_frustration", {
      eventId: "frustration_2",
      eventType: "frustration_signal",
      source: "caregiver",
      payload: { indicator: "turns away" },
      severity: "warn",
    });
    const frustration = experienceBrainService.estimateFrustration("session_frustration");
    assert(["low", "moderate", "high", "critical"].includes(frustration.level));
    assert(frustration.score > 0.1);
    const intervention = experienceBrainService.requestCaregiverSupport(
      "session_frustration",
      "Frustration is rising; caregiver assist requested."
    );
    assert(["observe", "wait", "verbal_prompt", "physical_support", "praise", "terminate_session", "retry_later"].includes(intervention.caregiverAction));
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_decisions",
    });
    const firstDecision = experienceBrainService.evaluateRuntimeDecision("session_decisions");
    assert.strictEqual(firstDecision.decisionType, "transition");

    experienceBrainService.processRuntimeEvent("session_decisions", {
      eventId: "decision_timeout",
      eventType: "timeout",
      source: "lesson_player",
      payload: { timeoutSeconds: 8 },
      severity: "warn",
    });
    const repeatDecision = experienceBrainService.evaluateRuntimeDecision("session_decisions");
    assert.strictEqual(repeatDecision.decisionType, "repeat");

    experienceBrainService.processRuntimeEvent("session_decisions", {
      eventId: "decision_success",
      eventType: "learner_response",
      source: "lesson_player",
      payload: { response: "brushed hair" },
      severity: "info",
    });
    const celebrationOrTransition = experienceBrainService.determineNextAction("session_decisions");
    assert(["celebrate", "transition"].includes(celebrationOrTransition.decisionType));

    const explanation = experienceBrainService.explainRuntimeDecision(
      "session_decisions",
      celebrationOrTransition.decisionId
    );
    assert.strictEqual(explanation.sessionId, "session_decisions");
    assert(Array.isArray(explanation.explanation));
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_recovery",
    });
    experienceBrainService.processRuntimeEvent("session_recovery", {
      eventId: "recovery_interrupt",
      eventType: "interruption",
      source: "system",
      payload: { reason: "phone call" },
      severity: "warn",
    });
    const decision = experienceBrainService.evaluateRuntimeDecision("session_recovery");
    assert.strictEqual(decision.decisionType, "recover");
    const sessionAfterRecovery = experienceBrainService._internal.loadSession("session_recovery");
    assert.strictEqual(sessionAfterRecovery.sessionState.state, "Teaching");
    assert(Array.isArray(sessionAfterRecovery.recoveryPlan.instructions));
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot, knowledgeGraphService } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_outcome",
    });
    experienceBrainService.processRuntimeEvent("session_outcome", {
      eventId: "outcome_response",
      eventType: "learner_response",
      source: "lesson_player",
      payload: { response: "completed brushing" },
      severity: "info",
    });
    experienceBrainService.processRuntimeEvent("session_outcome", {
      eventId: "outcome_complete",
      eventType: "lesson_complete",
      source: "lesson_player",
      payload: { completionStatus: "completed" },
      severity: "info",
    });
    const decision = experienceBrainService.evaluateRuntimeDecision("session_outcome");
    assert.strictEqual(decision.decisionType, "complete");
    const preview = experienceBrainService.generateSessionOutcome("session_outcome");
    assert.strictEqual(preview.contractName, "SessionOutcome");
    assert.strictEqual(preview.childId, "maya_child");
    knowledgeGraphService.resolveCanonicalId(preview.assessmentEvidence[0].skillId);
    const completed = experienceBrainService.completeSession("session_outcome", {
      completionStatus: "completed",
    });
    assert.strictEqual(completed.completionStatus, "completed");
    assert.strictEqual(completed.producer, "experience_brain");
  }

  {
    const { experienceBrainService, performanceBlueprint, developmentSnapshot } = createExperienceContext();
    experienceBrainService.startSession(performanceBlueprint, developmentSnapshot, {
      sessionId: "session_contamination",
    });
    assert.throws(
      () =>
        experienceBrainService.completeSession("session_contamination", {
          explanation: {
            summary: "This mentions openai and should fail validation.",
          },
        }),
      /provider-specific contamination/
    );
  }
}

async function runWithCoverage() {
  const session = new inspector.Session();
  session.connect();
  await new Promise((resolve, reject) => session.post("Profiler.enable", (error) => (error ? reject(error) : resolve())));
  await new Promise((resolve, reject) =>
    session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true }, (error) =>
      error ? reject(error) : resolve()
    )
  );

  try {
    runExperienceBrainTests();
  } finally {
    const result = await new Promise((resolve, reject) =>
      session.post("Profiler.takePreciseCoverage", (error, payload) => (error ? reject(error) : resolve(payload.result)))
    );
    await new Promise((resolve, reject) =>
      session.post("Profiler.stopPreciseCoverage", (error) => (error ? reject(error) : resolve()))
    );
    session.disconnect();
    return calculateCoverage(result);
  }
}

module.exports = {
  runExperienceBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Experience Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Experience Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Experience Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
