"use strict";

const fs = require("fs");
const inspector = require("inspector");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { createKnowledgeGraphService } = require("../../lib/knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../../lib/development-brain/developmentBrainService");

function createTempService() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-development-brain-"));
  const knowledgeGraphService = createKnowledgeGraphService();
  const service = createDevelopmentBrainService({
    dataRoot: tempRoot,
    knowledgeGraphService,
  });
  return {
    tempRoot,
    service,
  };
}

function createChild(service, overrides = {}) {
  return service.createChildProfile({
    childId: "ava_child",
    displayName: "Ava",
    birthDate: "2021-01-10T00:00:00.000Z",
    communicationProfile: {
      expressiveStyle: ["single_words"],
      receptiveSupportNeeds: ["visual_modeling"],
      preferredPromptStyles: ["step_by_step_guidance"],
    },
    sensoryProfile: {
      sensoryLoadTolerance: "medium",
      commonTriggers: ["sudden_noise"],
      effectiveSupports: ["predictable_routine"],
    },
    engagementProfile: {
      preferredLessonLengthMinutes: 6,
      transitionTolerance: "medium",
      effectiveEncouragementStyles: ["calm_praise"],
      frustrationIndicators: ["turns_away"],
      recoveryPatterns: ["pause_then_return"],
      attentionCharacteristics: ["short_but_engaged"],
    },
    reinforcementProfile: {
      effectiveReinforcers: [
        {
          reinforcerId: "celebration_reinforcement",
          category: "social",
          effectivenessScore: 0.8,
          confidenceScore: 0.7,
        },
      ],
      ineffectiveReinforcers: [],
      overusedReinforcers: [],
      noveltySensitivity: "medium",
    },
    ...overrides,
  });
}

function runDevelopmentBrainTests() {
  {
    const { service, tempRoot } = createTempService();
    const child = createChild(service);
    assert.strictEqual(child.childId, "ava_child");

    const updated = service.updateChildProfile("ava_child", {
      displayName: "Ava J",
      caregiverNotes: ["loves mirror routines"],
    });

    assert.strictEqual(updated.profile.displayName, "Ava J");
    assert(updated.changedFields.includes("displayName"));

    const internalChildren = service._internal.childProfileRepository.listChildren();
    assert.strictEqual(internalChildren.length, 1);

    const profilePath = path.join(tempRoot, "children", "ava_child", "profile.json");
    const stored = JSON.parse(fs.readFileSync(profilePath, "utf8"));
    assert.strictEqual(stored.profile.displayName, "Ava J");
    assert.strictEqual(stored.auditHistory.length, 2);

    const deleted = service._internal.childProfileRepository.deleteChildProfile("ava_child");
    assert.strictEqual(deleted.deleted, true);
    assert.throws(() => service._internal.childProfileRepository.getChildProfile("ava_child"), /Child profile not found/);
  }

  {
    const { service, tempRoot } = createTempService();
    createChild(service);

    const first = service.recordObservation("ava_child", {
      observerType: "caregiver",
      observedAt: "2026-06-20T10:00:00.000Z",
      relatedSkillIds: ["hair_brushing"],
      observationType: "strength",
      summary: "Found the brush and used it with help.",
      confidence: 0.8,
      evidenceType: "prompted_success",
      independenceLevel: "verbal_prompt",
      completionQuality: "partial",
      contextTags: ["bathroom_mirror_counter", "home"],
    });

    const second = service.recordObservation("ava_child", {
      observerType: "therapist",
      observedAt: "2026-06-21T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Brushed front hair independently.",
      confidence: 0.9,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    });

    const history = service.listObservationHistory("ava_child");
    assert.strictEqual(history.length, 2);
    assert.strictEqual(history[0].summary, "Found the brush and used it with help.");
    assert.strictEqual(
      service._internal.observationRepository.getObservation(first.observationId).id,
      first.observationId
    );
    assert.strictEqual(
      service._internal.observationRepository.listObservationsForSkill("brush_hair").length >= 2,
      true
    );
    assert.strictEqual(
      service._internal.observationRepository.listObservations({ childId: "ava_child" }).length,
      2
    );

    const stored = JSON.parse(fs.readFileSync(path.join(tempRoot, "observations", "ava_child.json"), "utf8"));
    assert.strictEqual(stored.observations.length, 2);
    assert(second.updatedProgress.length >= 1);
  }

  {
    const { service } = createTempService();
    createChild(service);

    service.recordObservation("ava_child", {
      observerType: "caregiver",
      observedAt: "2026-06-18T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Needed prompts but completed most of brushing.",
      confidence: 0.7,
      evidenceType: "prompted_success",
      independenceLevel: "verbal_prompt",
      completionQuality: "partial",
      contextTags: ["bathroom_mirror_counter", "home"],
    });

    service.recordObservation("ava_child", {
      observerType: "therapist",
      observedAt: "2026-06-19T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Completed brushing independently in therapy.",
      confidence: 0.9,
      evidenceType: "independent_success",
      independenceLevel: "independent",
      completionQuality: "successful",
      contextTags: ["bathroom_mirror_counter", "clinic"],
    });

    const progress = service.getSkillProgress("ava_child", "brush_hair");
    assert(progress.mastery > 0.45, `Expected mastery > 0.45, received ${progress.mastery}`);
    assert(progress.confidence > 0.4, `Expected confidence > 0.4, received ${progress.confidence}`);
    assert(["emerging", "functional", "mastered", "generalized", "maintenance"].includes(progress.status));
    assert.strictEqual(service._internal.skillProgressRepository.listSkillProgress("ava_child").length >= 1, true);
  }

  {
    const { service } = createTempService();
    createChild(service);

    const result = service.recordSessionOutcome("ava_child", {
      contractName: "SessionOutcome",
      contractVersion: "1.0.0",
      producedAt: "2026-06-22T10:00:00.000Z",
      producer: "experience_brain",
      childId: "ava_child",
      sessionId: "session_001",
      lessonId: "lesson_brush_hair_001",
      completionStatus: "completed",
      lessonOutcomeSummary: {
        overall: "solid progress",
      },
      assessmentEvidence: [
        {
          skillId: "hair_brushing",
          assessmentType: "independent_assessment",
          result: "successful",
        },
      ],
      engagement: {
        level: "positive",
      },
      timing: {
        startedAt: "2026-06-22T09:58:00.000Z",
        endedAt: "2026-06-22T10:00:00.000Z",
        durationSeconds: 120,
      },
      reinforcementDelivered: ["celebration_reinforcement"],
    });

    assert.strictEqual(result.recorded, true);
    assert(result.affectedSkillIds.includes("brush_hair"));

    const progress = service.getSkillProgress("ava_child", "brush_hair");
    assert(progress.mastery >= 0);
  }

  {
    const { service, tempRoot } = createTempService();
    createChild(service);

    service.recordObservation("ava_child", {
      observerType: "teacher",
      observedAt: "2026-06-23T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "strength",
      summary: "Used the brush after a visual cue at school.",
      confidence: 0.8,
      evidenceType: "teacher_observation",
      independenceLevel: "gestural_prompt",
      completionQuality: "successful",
      contextTags: ["school", "bathroom_mirror_counter"],
    });

    const snapshot = service.generateDevelopmentSnapshot("ava_child");
    assert.strictEqual(snapshot.contractName, "DevelopmentSnapshot");
    assert.strictEqual(snapshot.contractVersion, "1.0.0");
    assert.strictEqual(snapshot.producer, "development_brain");
    assert.strictEqual(snapshot.childId, "ava_child");
    assert(snapshot.snapshotId);
    assert(snapshot.developmentState);
    assert(Array.isArray(snapshot.skillProgressSummary));
    assert.strictEqual(snapshot.graphVersion, "1.0.0");

    const latest = service.getDevelopmentSnapshot("ava_child");
    assert.strictEqual(latest.snapshotId, snapshot.snapshotId);
    assert.strictEqual(service._internal.snapshotGenerator.listSnapshots("ava_child").length, 1);

    const stored = JSON.parse(fs.readFileSync(path.join(tempRoot, "snapshots", "ava_child.json"), "utf8"));
    assert.strictEqual(stored.snapshots.length, 1);
  }

  {
    const { service } = createTempService();

    assert.throws(
      () =>
        service.createChildProfile({
          childId: "Bad Child",
        }),
      /childId must be lowercase snake_case/
    );

    createChild(service);

    assert.throws(
      () =>
        service.recordObservation("ava_child", {
          observerType: "caregiver",
          observedAt: "2026-06-24T10:00:00.000Z",
          relatedSkillIds: ["nonexistent_skill"],
          observationType: "strength",
          summary: "Tried something unrelated.",
        }),
      /Unknown canonical skill ID/
    );
  }

  {
    const { service } = createTempService();
    createChild(service);

    const kgVersion = service._internal.knowledgeGraphService.getGraphVersion();
    assert.strictEqual(kgVersion, "1.0.0");

    service.recordObservation("ava_child", {
      observerType: "caregiver",
      observedAt: "2026-06-25T10:00:00.000Z",
      relatedSkillIds: ["brush_hair"],
      observationType: "regression",
      summary: "Refused to brush after previously participating.",
      confidence: 0.9,
      evidenceType: "regression_signal",
      contextTags: ["bathroom_mirror_counter", "home"],
    });

    const explanation = service.explainSkillConfidence("ava_child", "brush_hair");
    assert.strictEqual(explanation.childId, "ava_child");
    assert.strictEqual(explanation.skillId, "brush_hair");
    assert(Array.isArray(explanation.explanation));
  }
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
  const root = path.resolve(__dirname, "..", "..", "lib", "development-brain");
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
        executableRanges.push({
          startOffset: range.startOffset,
          endOffset: range.endOffset,
        });
        if (range.count > 0) {
          coveredRanges.push({
            startOffset: range.startOffset,
            endOffset: range.endOffset,
          });
        }
      }
    }

    const executableLines = rangesToLineSet(source, executableRanges);
    const coveredLines = rangesToLineSet(source, coveredRanges);
    totalExecutableLines += executableLines.size;
    totalCoveredLines += coveredLines.size;
    summary.push({
      path: entry.path,
      executableLines: executableLines.size,
      coveredLines: coveredLines.size,
      lineCoverage: executableLines.size === 0 ? 1 : coveredLines.size / executableLines.size,
      totalFunctions,
      coveredFunctions,
      functionCoverage: totalFunctions === 0 ? 1 : coveredFunctions / totalFunctions,
    });
  }

  return {
    files: summary,
    totalExecutableLines,
    totalCoveredLines,
    lineCoverage: totalExecutableLines === 0 ? 1 : totalCoveredLines / totalExecutableLines,
  };
}

async function runWithCoverage() {
  const session = new inspector.Session();
  session.connect();

  await new Promise((resolve, reject) => {
    session.post("Profiler.enable", (error) => (error ? reject(error) : resolve()));
  });
  await new Promise((resolve, reject) => {
    session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true }, (error) =>
      error ? reject(error) : resolve()
    );
  });

  try {
    runDevelopmentBrainTests();
  } finally {
    const result = await new Promise((resolve, reject) => {
      session.post("Profiler.takePreciseCoverage", (error, payload) => (error ? reject(error) : resolve(payload.result)));
    });
    await new Promise((resolve, reject) => {
      session.post("Profiler.stopPreciseCoverage", (error) => (error ? reject(error) : resolve()));
    });
    session.disconnect();
    return calculateCoverage(result);
  }
}

module.exports = {
  runDevelopmentBrainTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Development Brain tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(
            file.lineCoverage * 100
          ).toFixed(2)}% | funcs ${(file.functionCoverage * 100).toFixed(2)}%`
        );
      }
      console.log(`Development Brain overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Development Brain tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
