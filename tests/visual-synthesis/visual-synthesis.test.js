"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  COMPLEXITY_CLASSES,
  RENDER_STRATEGIES,
  READINESS_STATUSES,
  createVisualSynthesisPlanner,
  evaluateVisualSynthesisReadiness,
  validateVisualSceneSpecification,
} = require("../../lib/visual-synthesis");
const { buildArtifacts } = require("../../scripts/build-visual-synthesis-artifacts");

const PROJECT_ROOT = path.resolve(__dirname, "../..");

function expectThrows(fn, expectedSubstring) {
  let thrown = null;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  assert(thrown, `Expected error containing "${expectedSubstring}"`);
  assert(
    String(thrown.message || thrown).includes(expectedSubstring),
    `Expected error containing "${expectedSubstring}", received "${thrown && (thrown.message || thrown)}"`
  );
}

function createFixtureInput(overrides = {}) {
  const fixture = {
    sceneId: "generic_scene",
    lessonId: "generic_lesson",
    skillId: "generic_skill",
    lessonStep: {
      stepId: "generic_step",
    },
    teachingAction: {
      actionId: "generic_action",
      actionSemantic: "VISUAL_ACTION",
      primaryObjectId: "object_a",
      sensoryConsiderations: ["LOW_SENSORY_LOAD"],
      objectRelationships: [],
      contactRelationships: [],
      observableSuccess: ["action_complete"],
      startStateRequirements: ["actor_visible"],
      endStateRequirements: ["target_visible"],
    },
    motionPlan: {
      participantMotions: [],
    },
    visualDirection: {
      cameraPlan: {
        framing: "medium",
        cameraAngle: "eye_level",
      },
      compositionPlan: {
        primaryFocus: "object_a",
        secondaryFocus: ["guide"],
        backgroundComplexity: "low",
        yimmaPlacement: "supporting_left",
      },
      attentionGuidance: {
        attentionTarget: "object_a",
      },
      motionAttentionIntent: {
        targets: [
          {
            targetSemantic: "object_a",
            priority: "HIGH",
          },
        ],
      },
      productionBridge: {
        cameraIntent: "STATIC",
      },
    },
    ownershipGraph: {
      nodes: [
        {
          entityId: "actor",
          entityType: "LEARNER",
          continuityId: "actor_continuity",
          required: true,
        },
        {
          entityId: "guide",
          entityType: "YIMMA",
          continuityId: "guide_continuity",
          required: true,
          role: "DEMONSTRATOR",
        },
        {
          entityId: "object_a",
          entityType: "OBJECT",
          continuityId: "object_continuity",
          authoritativeAssetId: "object_asset",
          required: true,
        },
        {
          entityId: "room",
          entityType: "ENVIRONMENT",
          continuityId: "room_continuity",
          required: true,
        },
      ],
      edges: [],
      assetBindings: [
        {
          bindingRole: "LEARNER",
          ownerParticipantId: "actor",
          assetId: "actor_asset",
          entityComposition: {
            primaryEntity: { entityId: "generic_actor" },
          },
        },
        {
          bindingRole: "YIMMA",
          ownerParticipantId: "guide",
          assetId: "guide_asset",
          entityComposition: {
            primaryEntity: { entityId: "yimma" },
          },
        },
        {
          bindingRole: "REQUIRED_OBJECT",
          objectInstanceId: "object_a",
          continuityId: "object_continuity",
          assetId: "object_asset",
          entityComposition: {
            primaryEntity: { entityId: "generic_object" },
          },
        },
        {
          bindingRole: "ENVIRONMENT",
          ownerParticipantId: "room",
          assetId: "room_asset",
          entityComposition: {
            primaryEntity: { entityId: "room_asset" },
          },
        },
      ],
    },
    sceneRequest: {
      sensoryConstraints: ["LOW_SENSORY_LOAD"],
      compositionIntentProjection: {
        primaryFocus: "object_a",
      },
    },
    candidateRequest: {
      compositionIntentProjection: {
        primaryFocus: "object_a",
      },
    },
    sourceContracts: {
      lessonStep: "fixture:lessonStep",
      teachingAction: "fixture:teachingAction",
      motionPlan: "fixture:motionPlan",
      visualDirection: "fixture:visualDirection",
      ownershipGraph: "fixture:ownershipGraph",
      sceneRequest: "fixture:sceneRequest",
      candidateRequest: "fixture:candidateRequest",
    },
  };

  return {
    ...fixture,
    ...overrides,
  };
}

function createHoldingFixture() {
  const input = createFixtureInput();
  input.teachingAction.objectRelationships.push({
    relationshipId: "actor_holds_object",
    actorParticipantId: "actor",
    actorBodyPart: "right_hand",
    objectId: "object_a",
    relationshipType: "ATTACHED_TO_ACTOR",
  });
  input.teachingAction.contactRelationships.push({
    contactId: "object_contacts_target",
    sourceObjectId: "object_a",
    sourceRegion: "tip",
    targetParticipantId: "actor",
    targetRegion: "head",
    contactType: "SURFACE_CONTACT",
    startSpatialIntent: "near_head",
    visibilityPriority: "VERY_HIGH",
  });
  input.ownershipGraph.edges.push(
    {
      edgeId: "actor_holds_object",
      sourceEntityId: "actor",
      sourceRegion: "right_hand",
      relationshipType: "HOLDS",
      targetEntityId: "object_a",
      authority: "TEACHING_ACTION",
    },
    {
      edgeId: "object_contacts_target",
      sourceEntityId: "object_a",
      sourceRegion: "tip",
      relationshipType: "CONTACTS",
      targetEntityId: "actor",
      targetRegion: "head",
      authority: "TEACHING_ACTION",
    }
  );
  return input;
}

function createInsertFixture() {
  const input = createFixtureInput({
    sceneId: "insert_scene",
  });
  input.teachingAction.contactRelationships.push({
    contactId: "foot_in_opening",
    sourceObjectId: "object_a",
    sourceRegion: "opening",
    targetParticipantId: "actor",
    targetRegion: "foot",
    contactType: "SURFACE_CONTACT",
    startSpatialIntent: "opening",
  });
  input.ownershipGraph.edges.push({
    edgeId: "foot_in_opening",
    sourceEntityId: "actor",
    sourceRegion: "foot",
    relationshipType: "INSERTS_INTO",
    targetEntityId: "object_a",
    targetRegion: "opening",
    authority: "TEACHING_ACTION",
  });
  return input;
}

function createPointFixture() {
  const input = createFixtureInput({
    sceneId: "point_scene",
  });
  input.ownershipGraph.edges.push({
    edgeId: "guide_points_object",
    sourceEntityId: "guide",
    sourceRegion: "right_hand",
    relationshipType: "POINTS_TO",
    targetEntityId: "object_a",
    targetRegion: "whole",
    authority: "VISUAL_DIRECTOR",
  });
  return input;
}

function scanVisualSynthesisSource() {
  const root = path.join(PROJECT_ROOT, "lib", "visual-synthesis");
  const forbiddenTokens = [
    "brush_hair",
    "scene_03",
    "hairbrush",
    "put_on_shoes",
    "shoe_right",
    "openai",
    "leonardo",
    "http",
    "fetch(",
    "apiKey",
    "prompt",
    "modelId",
    "generateImage",
    "generateVideo",
  ];
  const offenders = [];

  for (const fileName of fs.readdirSync(root)) {
    const filePath = path.join(root, fileName);
    const source = fs.readFileSync(filePath, "utf8");
    for (const token of forbiddenTokens) {
      if (source.includes(token)) {
        offenders.push({ fileName, token });
      }
    }
  }

  assert.deepStrictEqual(offenders, [], `Forbidden tokens found in visual-synthesis source: ${JSON.stringify(offenders)}`);
}

function run() {
  const planner = createVisualSynthesisPlanner();

  const holdingSpec = planner.planVisualSceneSpecification(createHoldingFixture());
  const holdingReadiness = evaluateVisualSynthesisReadiness(holdingSpec);
  assert.strictEqual(holdingSpec.complexityClassification, COMPLEXITY_CLASSES.PHYSICAL_INTERACTION);
  assert.strictEqual(
    holdingSpec.renderStrategyDecision.strategy,
    RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS
  );
  assert.strictEqual(holdingReadiness.status, READINESS_STATUSES.READY_FOR_VISUAL_SYNTHESIS);

  const insertSpec = planner.planVisualSceneSpecification(createInsertFixture());
  assert.strictEqual(insertSpec.complexityClassification, COMPLEXITY_CLASSES.DEFORMABLE_INTERACTION);
  assert.strictEqual(
    insertSpec.renderStrategyDecision.strategy,
    RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS
  );

  const pointSpec = planner.planVisualSceneSpecification(createPointFixture());
  assert.strictEqual(pointSpec.complexityClassification, COMPLEXITY_CLASSES.SPATIAL_RELATIONSHIP);
  assert.strictEqual(
    pointSpec.renderStrategyDecision.strategy,
    RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION
  );

  const validated = validateVisualSceneSpecification(holdingSpec);
  assert.strictEqual(validated.valid, true);

  const forbiddenFieldKey = ["pro", "mpt"].join("");
  const badSpec = JSON.parse(JSON.stringify(holdingSpec));
  badSpec.synthesisRequirements[forbiddenFieldKey] = "blocked";
  expectThrows(() => validateVisualSceneSpecification(badSpec), "VISUAL_SCENE_FORBIDDEN_FIELDS");

  const missingIdentity = JSON.parse(JSON.stringify(holdingSpec));
  missingIdentity.identityConstraints = [];
  expectThrows(() => validateVisualSceneSpecification(missingIdentity), "VISUAL_SCENE_IDENTITY_CONSTRAINTS_REQUIRED");

  const conflictingOwnership = JSON.parse(JSON.stringify(holdingSpec));
  conflictingOwnership.relationships.push({
    relationshipId: "second_holder",
    relationshipType: "HOLDS",
    subject: { entityId: "guide", region: "left_hand" },
    object: { entityId: "object_a", region: "handle" },
    requiredVisualEvidence: ["HAND_CONFORMS_TO_OBJECT"],
  });
  expectThrows(() => validateVisualSceneSpecification(conflictingOwnership), "VISUAL_SCENE_CONFLICTING_OWNERSHIP");

  const missingTeaching = JSON.parse(JSON.stringify(holdingSpec));
  missingTeaching.teachingConstraints = [];
  const missingTeachingReadiness = evaluateVisualSynthesisReadiness(missingTeaching);
  assert(missingTeachingReadiness.blockers.includes("TEACHING_VISIBILITY_UNDEFINED"));

  const firstBuild = buildArtifacts();
  const secondBuild = buildArtifacts();
  assert.strictEqual(firstBuild.specificationSha256, secondBuild.specificationSha256);
  assert.strictEqual(firstBuild.readinessSha256, secondBuild.readinessSha256);
  assert.strictEqual(firstBuild.readiness.status, READINESS_STATUSES.READY_FOR_VISUAL_SYNTHESIS);
  assert.strictEqual(firstBuild.readiness.renderStrategy, RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS);

  const sceneSpec = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, firstBuild.specificationPath), "utf8")
  );
  assert.strictEqual(sceneSpec.complexityClassification, COMPLEXITY_CLASSES.PHYSICAL_INTERACTION);
  assert.strictEqual(sceneSpec.renderStrategyDecision.strategy, RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS);
  assert(
    sceneSpec.relationships.some((relationship) => relationship.relationshipType === "HOLDS"),
    "Scene 3 should require a HOLDS relationship"
  );
  assert(
    sceneSpec.relationships.some((relationship) => relationship.relationshipType === "CONTACT"),
    "Scene 3 should require a CONTACT relationship"
  );

  const readinessArtifact = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, firstBuild.readinessPath), "utf8")
  );
  assert.strictEqual(readinessArtifact.providerSelected, false);
  assert.strictEqual(readinessArtifact.executionEnabled, false);
  assert.deepStrictEqual(readinessArtifact.blockers, []);

  scanVisualSynthesisSource();

  console.log("Visual synthesis tests PASS");
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error("Visual synthesis tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = {
  run,
};
