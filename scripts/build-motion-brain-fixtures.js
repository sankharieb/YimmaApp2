"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { createLessonStep } = require("../lib/motion-brain/lessonStepValidation");
const { createMotionBrainService } = require("../lib/motion-brain/motionBrainService");
const { motionPlanToProductionBlueprint } = require("../lib/production-motion/motionPlanToProductionBlueprint");

function buildFixtureInputs() {
  return [
    {
      artifactName: "brush_hair_downward_stroke",
      step: createLessonStep({
        stepId: "fixture_a_step_1",
        skillId: "brush_hair",
        actionDefinitionId: "brush_hair_downward_stroke",
        actionSemantic: "BRUSH_DOWNWARD_STROKE",
        actor: { participantId: "learner", participantType: "LEARNER" },
        primaryObjectId: "hairbrush",
        startState: { actor: "ready", object: "top_of_target_surface", contact: "established" },
        targetState: { actor: "motion_complete", object: "lower_target_surface", contact: "maintained" },
        teachingStrategy: "STANDARD_DEMONSTRATION",
        promptLevel: "MODELED",
        sensoryConsiderationIds: ["LOW_SENSORY_LOAD"],
        goalLabel: "display label for fixture A",
        metadata: { fixture: "A" },
      }),
      visualDirection: { cameraIntent: "STATIC", framing: "MEDIUM_CLOSE_EDUCATIONAL", educationalFocus: "PRIMARY_CONTACT_ZONE", restrainedMotionRequired: true },
    },
    {
      artifactName: "shoe_foot_entry",
      step: createLessonStep({
        stepId: "fixture_b_step_1",
        skillId: "put_on_shoes",
        actionDefinitionId: "shoe_foot_entry",
        actionSemantic: "FOOT_ENTERS_SHOE",
        actor: { participantId: "learner", participantType: "LEARNER" },
        primaryObjectId: "shoe_right",
        startState: { actor: "ready", bodyPart: "outside_target_object", object: "stabilized" },
        targetState: { actor: "motion_complete", bodyPart: "inside_target_object", terminalContact: "established" },
        teachingStrategy: "SINGLE_SIMPLE_ACTION",
        promptLevel: "MODELED",
        sensoryConsiderationIds: ["LOW_SENSORY_LOAD"],
        goalLabel: "display label for fixture B",
        metadata: { fixture: "B" },
      }),
      visualDirection: { cameraIntent: "STATIC", framing: "MEDIUM_CLOSE_EDUCATIONAL", educationalFocus: "PRIMARY_CONTACT_ZONE", restrainedMotionRequired: true },
    },
  ];
}

function buildFixtureArtifacts(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const service = options.service || createMotionBrainService({ projectRoot, ontologyDirectory: "data/shadow-pipeline-fixtures/action-ontology" });
  return buildFixtureInputs().map((fixture, index) => {
    const result = service.planLessonStep(fixture.step);
    if (!result.ok) throw new Error(`${result.code}:${result.diagnostics.join(",")}`);
    const blueprint = motionPlanToProductionBlueprint(result.motionPlan, {
      lessonProductionId: "motion_brain_fixture_lesson_v1",
      sceneId: `motion_brain_fixture_scene_${index + 1}`,
      sceneIndex: index + 1,
      nextSceneId: null,
      educationalGoal: result.teachingAction.observableSuccess[0],
      visualDirection: fixture.visualDirection,
      continuityRequirements: ["PRESERVE_ACTOR", "PRESERVE_PRIMARY_OBJECT", "PRESERVE_REQUIRED_CONTACT"],
      continuityValidated: true,
    });
    return { ...fixture, teachingAction: result.teachingAction, motionPlan: result.motionPlan, blueprint };
  });
}

function persistFixtureArtifacts(fixtures, options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const outputDirectory = path.resolve(projectRoot, options.outputDirectory || "data/motion-brain");
  fs.mkdirSync(outputDirectory, { recursive: true });
  const outputs = [];
  for (const fixture of fixtures) {
    for (const [suffix, value] of [["motion_plan_v1", fixture.motionPlan], ["production_blueprint_v1", fixture.blueprint]]) {
      const filePath = path.join(outputDirectory, `${fixture.artifactName}_${suffix}.json`);
      const content = `${JSON.stringify(value, null, 2)}\n`;
      fs.writeFileSync(filePath, content, "utf8");
      outputs.push({ path: path.relative(projectRoot, filePath).replace(/\\/g, "/"), sha256: crypto.createHash("sha256").update(content).digest("hex") });
    }
  }
  return outputs;
}

if (require.main === module) {
  try {
    const fixtures = buildFixtureArtifacts({ projectRoot: process.cwd() });
    const outputs = persistFixtureArtifacts(fixtures, { projectRoot: process.cwd() });
    console.log(JSON.stringify({ outputs, fixtureCount: fixtures.length, enginePath: "LessonStep -> TeachingAction -> MotionPlan -> ProductionSceneMotionBlueprint", networkCalls: 0, imageGeneration: false, videoGeneration: false }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = { buildFixtureInputs, buildFixtureArtifacts, persistFixtureArtifacts };
