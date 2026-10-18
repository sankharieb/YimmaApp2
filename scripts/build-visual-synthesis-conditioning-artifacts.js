"use strict";

const fs = require("fs");
const path = require("path");
const {
  createVisualSynthesisPlanner,
  RENDER_STRATEGIES,
  COMPLEXITY_CLASSES,
} = require("../lib/visual-synthesis");
const {
  createCompiler,
  createSha256,
} = require("../lib/visual-synthesis-conditioning");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const BRUSH_HAIR_SPEC_PATH = path.join(
  PROJECT_ROOT,
  "data",
  "visual-synthesis",
  "brush_hair",
  "scene_03",
  "visual_scene_specification_v1.json"
);

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function loadBrushHairSceneSpecification() {
  return JSON.parse(fs.readFileSync(BRUSH_HAIR_SPEC_PATH, "utf8"));
}

function createGenericFixtureInput(overrides = {}) {
  const base = {
    sceneId: "generic_structured_scene",
    lessonId: "generic_lesson",
    skillId: "generic_skill",
    lessonStep: {
      stepId: "generic_step",
    },
    teachingAction: {
      actionId: "generic_action",
      actionSemantic: "VISUAL_ACTION",
      primaryObjectId: "target_object",
      sensoryConsiderations: ["LOW_SENSORY_LOAD"],
      objectRelationships: [],
      contactRelationships: [],
      observableSuccess: ["action_complete"],
      startStateRequirements: ["actor_visible"],
      endStateRequirements: ["target_visible"],
      defaultMotionIntent: "VISIBLE_ACTION_STATE",
    },
    motionPlan: {
      participantMotions: [
        {
          participantId: "yimma",
          canonicalFingerprint: "canonical_fingerprint_generic",
        },
      ],
    },
    visualDirection: {
      cameraPlan: {
        framing: "medium",
        cameraAngle: "eye_level",
        movement: "static",
      },
      compositionPlan: {
        primaryFocus: "target_object",
        secondaryFocus: ["yimma"],
        backgroundComplexity: "low",
        yimmaPlacement: "left_supporting_focus",
      },
      attentionGuidance: {
        attentionTarget: "target_object",
      },
      motionAttentionIntent: {
        targets: [
          {
            targetSemantic: "target_object",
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
          entityId: "learner",
          entityType: "LEARNER",
          continuityId: "learner_continuity",
          required: true,
        },
        {
          entityId: "yimma",
          entityType: "YIMMA",
          continuityId: "yimma_continuity",
          required: true,
          role: "DEMONSTRATOR",
        },
        {
          entityId: "target_object",
          entityType: "OBJECT",
          continuityId: "target_object_continuity",
          authoritativeAssetId: "target_object_asset_v1",
          required: true,
        },
        {
          entityId: "environment",
          entityType: "ENVIRONMENT",
          continuityId: "environment_continuity",
          required: true,
        },
      ],
      edges: [],
      assetBindings: [
        {
          bindingRole: "LEARNER",
          ownerParticipantId: "learner",
          assetId: "learner_asset_v1",
          entityComposition: {
            primaryEntity: { entityId: "generic_stylized_child_v1" },
          },
        },
        {
          bindingRole: "YIMMA",
          ownerParticipantId: "yimma",
          assetId: "yimma_pose_asset_v1",
          entityComposition: {
            primaryEntity: { entityId: "yimma" },
          },
        },
        {
          bindingRole: "REQUIRED_OBJECT",
          objectInstanceId: "target_object",
          continuityId: "target_object_continuity",
          assetId: "target_object_asset_v1",
          entityComposition: {
            primaryEntity: { entityId: "generic_teaching_object_v1" },
          },
        },
        {
          bindingRole: "ENVIRONMENT",
          ownerParticipantId: "environment",
          assetId: "environment_asset_v1",
          entityComposition: {
            primaryEntity: { entityId: "generic_environment_v1" },
          },
        },
      ],
    },
    sceneRequest: {
      sensoryConstraints: ["LOW_SENSORY_LOAD"],
      compositionIntentProjection: {
        primaryFocus: "target_object",
      },
    },
    candidateRequest: {
      compositionIntentProjection: {
        primaryFocus: "target_object",
      },
    },
    sourceContracts: {
      lessonStep: "fixture:lesson_step",
      teachingAction: "fixture:teaching_action",
      motionPlan: "fixture:motion_plan",
      visualDirection: "fixture:visual_direction",
      ownershipGraph: "fixture:ownership_graph",
      sceneRequest: "fixture:scene_request",
      candidateRequest: "fixture:candidate_request",
    },
  };

  return {
    ...base,
    ...overrides,
  };
}

function createFootIntoShoeSceneSpecification() {
  const actionDefinition = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, "data", "action-ontology", "shoe_foot_entry.v1.json"), "utf8")
  );
  const teachingAction = JSON.parse(
    fs.readFileSync(
      path.join(PROJECT_ROOT, "data", "shadow-pipeline", "put_on_shoes", "scene_04", "teaching_action.json"),
      "utf8"
    )
  );
  const motionPlan = JSON.parse(
    fs.readFileSync(
      path.join(PROJECT_ROOT, "data", "shadow-pipeline", "put_on_shoes", "scene_04", "motion_plan.json"),
      "utf8"
    )
  );
  const visualDirection = JSON.parse(
    fs.readFileSync(
      path.join(PROJECT_ROOT, "data", "shadow-pipeline", "put_on_shoes", "scene_04", "visual_direction.json"),
      "utf8"
    )
  );

  const planner = createVisualSynthesisPlanner();
  return planner.planVisualSceneSpecification(
    createGenericFixtureInput({
      sceneId: "foot_into_shoe_scene",
      lessonId: "fixture_lesson_alpha",
      skillId: "fixture_skill_alpha",
      teachingAction: {
        actionId: teachingAction.actionId,
        actionSemantic: actionDefinition.actionSemantic,
        primaryObjectId: "target_object",
        sensoryConsiderations: [...(teachingAction.sensoryConsiderations || [])],
        objectRelationships: [],
        contactRelationships: [
          {
            contactId: "insert_contact",
            sourceParticipantId: "learner",
            sourceRegion: "right_foot",
            targetObjectId: "target_object",
            targetRegion: "opening",
            contactType: "INSERTS_INTO",
            startSpatialIntent: "outside_object",
            visibilityPriority: "VERY_HIGH",
          },
          {
            contactId: "heel_terminal_contact",
            sourceParticipantId: "learner",
            sourceRegion: "right_heel",
            targetObjectId: "target_object",
            targetRegion: "heel_cup",
            contactType: "CONTACT",
            startSpatialIntent: "heel_cup",
            visibilityPriority: "HIGH",
          },
        ],
        observableSuccess: [...(teachingAction.observableSuccess || [])],
        startStateRequirements: [...(teachingAction.startStateRequirements || [])],
        endStateRequirements: [...(teachingAction.endStateRequirements || [])],
        defaultMotionIntent: teachingAction.defaultMotionIntent,
      },
      motionPlan,
      visualDirection,
      ownershipGraph: {
        nodes: [
          {
            entityId: "learner",
            entityType: "LEARNER",
            continuityId: "learner_shoe_scene_continuity",
            required: true,
          },
          {
            entityId: "yimma",
            entityType: "YIMMA",
            continuityId: "yimma_shoe_scene_continuity",
            required: true,
            role: "DEMONSTRATOR",
          },
          {
            entityId: "target_object",
            entityType: "OBJECT",
            continuityId: "shoe_scene_object_continuity",
            authoritativeAssetId: "approved_shoe_object_v1",
            required: true,
          },
          {
            entityId: "environment",
            entityType: "ENVIRONMENT",
            continuityId: "shoe_scene_environment_continuity",
            required: true,
          },
        ],
        edges: [
          {
            edgeId: "left_hand_stabilizes_object",
            sourceEntityId: "learner",
            sourceRegion: "left_hand",
            relationshipType: "HOLDS",
            targetEntityId: "target_object",
            targetRegion: "opening",
            authority: "TEACHING_ACTION",
          },
          {
            edgeId: "foot_inserts_into_object",
            sourceEntityId: "learner",
            sourceRegion: "right_foot",
            relationshipType: "INSERTS_INTO",
            targetEntityId: "target_object",
            targetRegion: "opening",
            authority: "TEACHING_ACTION",
          },
          {
            edgeId: "heel_contacts_terminal_region",
            sourceEntityId: "learner",
            sourceRegion: "right_heel",
            relationshipType: "CONTACTS",
            targetEntityId: "target_object",
            targetRegion: "heel_cup",
            authority: "TEACHING_ACTION",
          },
          {
            edgeId: "guide_supports_action",
            sourceEntityId: "yimma",
            relationshipType: "SUPPORTS_ACTION",
            targetEntityId: "teaching_action",
            authority: "CHARACTER_ENGINE",
          },
        ],
        assetBindings: [
          {
            bindingRole: "LEARNER",
            ownerParticipantId: "learner",
            assetId: "learner_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_stylized_child_v1" },
            },
          },
          {
            bindingRole: "YIMMA",
            ownerParticipantId: "yimma",
            assetId: "yimma_pose_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "yimma" },
            },
          },
          {
            bindingRole: "REQUIRED_OBJECT",
            objectInstanceId: "target_object",
            continuityId: "shoe_scene_object_continuity",
            assetId: "approved_shoe_object_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_shoe_object_v1" },
            },
          },
          {
            bindingRole: "ENVIRONMENT",
            ownerParticipantId: "environment",
            assetId: "approved_floor_environment_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_environment_v1" },
            },
          },
        ],
      },
      sourceContracts: {
        lessonStep: "fixture:foot_into_shoe:lesson_step",
        teachingAction: "data/shadow-pipeline/put_on_shoes/scene_04/teaching_action.json",
        motionPlan: "data/shadow-pipeline/put_on_shoes/scene_04/motion_plan.json",
        visualDirection: "data/shadow-pipeline/put_on_shoes/scene_04/visual_direction.json",
        ownershipGraph: "fixture:foot_into_shoe:ownership_graph",
        sceneRequest: "fixture:foot_into_shoe:scene_request",
        candidateRequest: "fixture:foot_into_shoe:candidate_request",
      },
    })
  );
}

function createPointToObjectSceneSpecification() {
  const planner = createVisualSynthesisPlanner();
  return planner.planVisualSceneSpecification(
    createGenericFixtureInput({
      sceneId: "generic_point_to_object_scene",
      lessonId: "fixture_lesson_beta",
      skillId: "fixture_skill_beta",
      teachingAction: {
        actionId: "point_to_target_action",
        actionSemantic: "POINTS_TO_TARGET",
        primaryObjectId: "target_object",
        sensoryConsiderations: ["LOW_SENSORY_LOAD"],
        objectRelationships: [],
        contactRelationships: [],
        observableSuccess: ["target_object_visibly_indicated"],
        startStateRequirements: ["guide_visible"],
        endStateRequirements: ["target_visible"],
        defaultMotionIntent: "POINT_AND_IDENTIFY",
      },
      ownershipGraph: {
        nodes: [
          {
            entityId: "learner",
            entityType: "LEARNER",
            continuityId: "learner_point_continuity",
            required: true,
          },
          {
            entityId: "yimma",
            entityType: "YIMMA",
            continuityId: "yimma_point_continuity",
            required: true,
            role: "DEMONSTRATOR",
          },
          {
            entityId: "target_object",
            entityType: "OBJECT",
            continuityId: "point_object_continuity",
            authoritativeAssetId: "point_object_asset_v1",
            required: true,
          },
          {
            entityId: "environment",
            entityType: "ENVIRONMENT",
            continuityId: "point_environment_continuity",
            required: true,
          },
        ],
        edges: [
          {
            edgeId: "guide_points_to_object",
            sourceEntityId: "yimma",
            sourceRegion: "right_hand",
            relationshipType: "POINTS_TO",
            targetEntityId: "target_object",
            targetRegion: "whole",
            authority: "VISUAL_DIRECTOR",
          },
        ],
        assetBindings: [
          {
            bindingRole: "LEARNER",
            ownerParticipantId: "learner",
            assetId: "learner_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_stylized_child_v1" },
            },
          },
          {
            bindingRole: "YIMMA",
            ownerParticipantId: "yimma",
            assetId: "yimma_pose_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "yimma" },
            },
          },
          {
            bindingRole: "REQUIRED_OBJECT",
            objectInstanceId: "target_object",
            continuityId: "point_object_continuity",
            assetId: "point_object_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_teaching_object_v1" },
            },
          },
          {
            bindingRole: "ENVIRONMENT",
            ownerParticipantId: "environment",
            assetId: "point_environment_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_environment_v1" },
            },
          },
        ],
      },
      sourceContracts: {
        lessonStep: "fixture:point_to_object:lesson_step",
        teachingAction: "fixture:point_to_object:teaching_action",
        motionPlan: "fixture:point_to_object:motion_plan",
        visualDirection: "fixture:point_to_object:visual_direction",
        ownershipGraph: "fixture:point_to_object:ownership_graph",
        sceneRequest: "fixture:point_to_object:scene_request",
        candidateRequest: "fixture:point_to_object:candidate_request",
      },
    })
  );
}

function buildArtifacts() {
  const compiler = createCompiler();

  const brushHairSpecification = loadBrushHairSceneSpecification();
  const brushHairPackage = compiler.compile(brushHairSpecification);

  const outputDir = path.join(
    PROJECT_ROOT,
    "data",
    "visual-synthesis-conditioning",
    "brush_hair",
    "scene_03"
  );
  ensureDirectory(outputDir);

  const conditioningPackagePath = path.join(outputDir, "conditioning_package_v1.json");
  const conditioningReadinessPath = path.join(outputDir, "conditioning_readiness_v1.json");

  writeJson(conditioningPackagePath, brushHairPackage);
  writeJson(
    conditioningReadinessPath,
    {
      contractName: "VisualSynthesisConditioningReadiness",
      schemaVersion: "1.0.0",
      sceneId: brushHairPackage.sceneId,
      lessonId: brushHairPackage.lessonId,
      packageId: brushHairPackage.packageId,
      renderStrategy: brushHairPackage.renderStrategy,
      synthesisComplexity: brushHairPackage.synthesisComplexity,
      status: brushHairPackage.readiness.status,
      blockers: brushHairPackage.readiness.blockers,
    }
  );

  const footIntoShoeSpecification = createFootIntoShoeSceneSpecification();
  const footIntoShoePackage = compiler.compile(footIntoShoeSpecification);

  const pointToObjectSpecification = createPointToObjectSceneSpecification();
  const pointToObjectPackage = compiler.compile(pointToObjectSpecification);

  return {
    brushHair: {
      package: brushHairPackage,
      specification: brushHairSpecification,
      packagePath: path.relative(PROJECT_ROOT, conditioningPackagePath),
      readinessPath: path.relative(PROJECT_ROOT, conditioningReadinessPath),
      packageSha256: createSha256(fs.readFileSync(conditioningPackagePath, "utf8")),
      readinessSha256: createSha256(fs.readFileSync(conditioningReadinessPath, "utf8")),
    },
    footIntoShoe: {
      package: footIntoShoePackage,
      specification: footIntoShoeSpecification,
    },
    pointToObject: {
      package: pointToObjectPackage,
      specification: pointToObjectSpecification,
    },
    expectations: {
      brushHairStrategy: RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS,
      brushHairComplexity: COMPLEXITY_CLASSES.PHYSICAL_INTERACTION,
      footIntoShoeStrategy: RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS,
      pointToObjectStrategy: RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION,
    },
  };
}

if (require.main === module) {
  const result = buildArtifacts();
  console.log(
    JSON.stringify(
      {
        brushHair: {
          packagePath: result.brushHair.packagePath,
          readinessPath: result.brushHair.readinessPath,
          deterministicHash: result.brushHair.package.deterministicHash,
          status: result.brushHair.package.readiness.status,
        },
      },
      null,
      2
    )
  );
}

module.exports = {
  BRUSH_HAIR_SPEC_PATH,
  loadBrushHairSceneSpecification,
  createGenericFixtureInput,
  createFootIntoShoeSceneSpecification,
  createPointToObjectSceneSpecification,
  buildArtifacts,
};
