"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const inspector = require("inspector");
const { createPipelineOrchestrator } = require("../../lib/yimma-os/pipelineOrchestrator");
const { createPipelineContext } = require("../../lib/yimma-os/pipelineContext");

const PIPELINE_TEST_CONTEXT = Object.freeze({
  childId: "pipeline_test_child",
  requestedSkill: "brush_hair",
});

function createTempOrchestrator() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-os-pipeline-"));
  return {
    tempRoot,
    orchestrator: createPipelineOrchestrator({
      dataRoot: path.join(tempRoot, "pipeline-runs"),
      pipelineContext: PIPELINE_TEST_CONTEXT,
    }),
  };
}

function runPipelineTests() {
  {
    const activeCaregiverPipelineSource = [
      "pipelineContext.js",
      "pipelineOrchestrator.js",
      path.join("..", "mission-runtime", "missionRuntimeService.js"),
    ]
      .map((relativePath) =>
        fs.readFileSync(path.resolve(__dirname, "../../lib/yimma-os", relativePath), "utf8")
      )
      .join("\n");
    assert.strictEqual(/marcus/i.test(activeCaregiverPipelineSource), false);
    assert.strictEqual(/requestedSkill\s*:\s*["']brush_hair["']/.test(activeCaregiverPipelineSource), false);
  }

  {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-os-context-"));
    const first = createPipelineContext({
      runRoot: path.join(tempRoot, "first"),
      mission: {
        missionId: "mission_first",
        childId: "ava_child",
        requestedSkill: "brush_hair",
        requestedBy: "caregiver_ava",
      },
    });
    const second = createPipelineContext({
      runRoot: path.join(tempRoot, "second"),
      mission: {
        missionId: "mission_second",
        childId: "leo_child",
        requestedSkill: "recognize_hairbrush",
        requestedBy: "caregiver_leo",
      },
    });
    assert.strictEqual(first.childProfile.childId, "ava_child");
    assert.strictEqual(first.requestedSkill, "brush_hair");
    assert.strictEqual(first.requestedBy, "caregiver_ava");
    assert.strictEqual(first.caregiverContext.requestedBy, "caregiver_ava");
    assert.deepStrictEqual(first.childProfile, { childId: "ava_child" });
    assert.deepStrictEqual(first.observations, []);
    assert.strictEqual(second.childProfile.childId, "leo_child");
    assert.strictEqual(second.requestedSkill, "recognize_hairbrush");
    assert.notStrictEqual(first.requestedSkill, second.requestedSkill);
    assert.throws(
      () => createPipelineContext({ runRoot: path.join(tempRoot, "missing") }),
      /pipelineContext\.childId is required/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    const result = orchestrator.runPipeline({ runId: "success_run" });
    assert.strictEqual(result.trace.success, true);
    assert.strictEqual(result.summary.childId, PIPELINE_TEST_CONTEXT.childId);
    assert.strictEqual(result.summary.requestedSkill, PIPELINE_TEST_CONTEXT.requestedSkill);
    assert.strictEqual(result.artifacts.lessonBlueprint.targetSkillId, PIPELINE_TEST_CONTEXT.requestedSkill);
    assert.deepStrictEqual(result.artifacts.developmentSnapshot.observationHighlights, []);
    assert.strictEqual(result.artifacts.developmentSnapshot.contractName, "DevelopmentSnapshot");
    assert.strictEqual(result.artifacts.growthPlan.contractName, "GrowthPlan");
    assert.strictEqual(result.artifacts.lessonBlueprint.contractName, "LessonBlueprint");
    assert.strictEqual(result.artifacts.performanceBlueprint.contractName, "PerformanceBlueprint");
    assert.strictEqual(result.artifacts.directionBlueprint.contractName, "DirectionBlueprint");
    assert.strictEqual(result.artifacts.characterPerformance.contractName, "CharacterPerformance");
    assert.strictEqual(result.artifacts.renderPlan.contractName, "RenderPlan");
    assert.strictEqual(result.artifacts.renderRequest.contractName, "RenderRequest");
    assert.strictEqual(
      result.artifacts.renderRequest.learnerVisualIdentity.canonicalLearnerAssetId,
      "learner_generic_stylized_child_v1"
    );
    assert.strictEqual(result.artifacts.lessonBlueprint.lessonStructure.scenePlans.length, 5);
    assert.strictEqual(result.artifacts.lessonBlueprint.episodeBeatPlan.beats.length, 6);
    assert.deepStrictEqual(result.artifacts.lessonBlueprint.episodeBeatPlan.beats.map((beat) => beat.beatId), ["INTRODUCE", "PICK_UP", "PLACE", "BRUSH", "CHECK", "CELEBRATE"]);
    assert.strictEqual(result.artifacts.renderRequest.sceneRequests.length, 6);
    assert(result.artifacts.renderRequest.sceneRequests.every((scene) => scene.learnerOnScreenRequired === false));
    assert(result.artifacts.renderRequest.sceneRequests.every((scene) => scene.learnerVisualIdentity == null));
    assert(result.artifacts.renderRequest.sceneRequests.every((scene) => JSON.stringify(scene.visualIdentityBindings) === JSON.stringify({ yimma: "canonical_yimma" })));
    assert(result.artifacts.renderRequest.sceneRequests.every((scene) => scene.instructionalDemonstration.helperRequired === false));
    assert.deepStrictEqual(result.artifacts.renderRequest.sceneRequests.slice(1, 4).map((scene) => scene.instructionalDemonstration.objectRelationships.hairbrush.owner), ["yimma", "yimma", "yimma"]);
    assert.deepStrictEqual(result.artifacts.renderRequest.sceneRequests.slice(2, 4).map((scene) => scene.instructionalDemonstration.objectRelationships.hairbrush.target), ["yimma_head", "yimma_head"]);
    assert.strictEqual(result.artifacts.learningEpisodeTimeline.contractName, "LearningEpisodeTimeline");
    assert.strictEqual(result.artifacts.learningEpisodeTimeline.scenes.length, 6);
    assert(result.artifacts.learningEpisodeTimeline.scenes.every((scene) => scene.participants.length === 1 && scene.participants[0].participantId === "yimma"));
    assert(fs.existsSync(path.join(orchestrator._internal.dataRoot, "success_run", "artifacts", "learningEpisodeTimeline.json")));
    assert.strictEqual(result.artifacts.qualityReport.contractName, "QualityReport");
    assert.strictEqual(result.artifacts.mediaAssetRecord.contractName, "MediaAssetRecord");
    assert(fs.existsSync(path.join(orchestrator._internal.dataRoot, "success_run", "artifacts", "renderPlan.json")));
    assert(fs.existsSync(path.join(orchestrator._internal.dataRoot, "success_run", "explainability.json")));
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_dev",
          stageMutators: {
            developmentSnapshot(snapshot) {
              snapshot.contractName = "BadSnapshot";
              return snapshot;
            },
          },
        }),
      /DevelopmentSnapshot\.contractName/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_growth",
          stageMutators: {
            growthPlan(plan) {
              plan.contractVersion = "9.9.9";
              return plan;
            },
          },
        }),
      /GrowthPlan\.contractVersion/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_lesson",
          stageMutators: {
            lessonBlueprint(blueprint) {
              blueprint.targetSkillId = "missing_skill";
              return blueprint;
            },
          },
        }),
      /Unknown canonical skill ID/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_performance",
          stageMutators: {
            performanceBlueprint(blueprint) {
              blueprint.scenePerformances = [];
              return blueprint;
            },
          },
        }),
      /scenePerformances must not be empty/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_direction",
          stageMutators: {
            directionBlueprint(blueprint) {
              blueprint.cameraPlans = [];
              return blueprint;
            },
          },
        }),
      /Every scene must have a CameraPlan/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_character",
          stageMutators: {
            characterPerformance(performance) {
              performance.posePlan[0].poseId = "bad_pose";
              return performance;
            },
          },
        }),
      /violates Character Bible invariants/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "bad_render",
          stageMutators: {
            renderPlan(plan) {
              plan.explanation.summary = "openai prompt payload contamination";
              return plan;
            },
          },
        }),
      /forbidden contamination/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "provider_contamination",
          stageMutators: {
            renderRequest(request) {
              request.sceneRequests[0].renderGoal = "Use runway prompt";
              return request;
            },
          },
        }),
      /forbidden contamination/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    assert.throws(
      () =>
        orchestrator.runPipeline({
          runId: "graph_mismatch",
          stageMutators: {
            growthPlan(plan) {
              plan.graphVersion = "0.0.1";
              return plan;
            },
          },
        }),
      /graphVersion mismatch|Pipeline graph mismatch/
    );
  }

  {
    const { orchestrator } = createTempOrchestrator();
    const first = orchestrator.runPipeline({ runId: "deterministic_a" });
    const second = orchestrator.runPipeline({ runId: "deterministic_b" });
    assert.deepStrictEqual(first.summary.normalizedArtifacts, second.summary.normalizedArtifacts);
  }

  {
    const { orchestrator } = createTempOrchestrator();
    orchestrator.runPipeline({ runId: "explainability_run" });
    const explainability = orchestrator.explainPipeline("explainability_run");
    assert(explainability.development);
    assert(explainability.growth);
    assert(explainability.lesson);
    assert(explainability.performance);
    assert(explainability.experience);
    assert(explainability.director);
    assert(explainability.character);
    assert(explainability.render);
    const loaded = orchestrator.getPipelineRun("explainability_run");
    assert.strictEqual(loaded.trace.success, true);
    assert.strictEqual(orchestrator.listPipelineRuns().length >= 1, true);
    assert.doesNotThrow(() => orchestrator.validatePipeline("explainability_run"));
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
  const root = path.resolve(__dirname, "..", "..", "lib", "yimma-os");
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
    runPipelineTests();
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
  runPipelineTests,
  runWithCoverage,
};

if (require.main === module) {
  runWithCoverage()
    .then((coverage) => {
      console.log("Yimma OS pipeline tests PASS");
      for (const file of coverage.files) {
        console.log(
          `${path.relative(process.cwd(), file.path)} | line ${(file.lineCoverage * 100).toFixed(2)}% | funcs ${(
            file.functionCoverage * 100
          ).toFixed(2)}%`
        );
      }
      console.log(`Yimma OS pipeline overall line coverage ${(coverage.lineCoverage * 100).toFixed(2)}%`);
    })
    .catch((error) => {
      console.error("Yimma OS pipeline tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
