"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  RENDER_STRATEGIES,
  createVisualSynthesisPlanner,
} = require("../../lib/visual-synthesis");
const {
  CONDITIONING_READINESS_STATUSES,
  createCompiler,
  createSemanticSnapshot,
  createStableJson,
  validateConditioningPackage,
} = require("../../lib/visual-synthesis-conditioning");
const {
  buildArtifacts,
  createGenericFixtureInput,
  createFootIntoShoeSceneSpecification,
  createPointToObjectSceneSpecification,
  loadBrushHairSceneSpecification,
} = require("../../scripts/build-visual-synthesis-conditioning-artifacts");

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

function mutateSpec(baseSpecification, mutate) {
  const specification = JSON.parse(JSON.stringify(baseSpecification));
  mutate(specification);
  return specification;
}

function scanConditioningSource() {
  const root = path.join(PROJECT_ROOT, "lib", "visual-synthesis-conditioning");
  const forbiddenTokens = [
    "brush_hair",
    "scene_03",
    "hairbrush",
    "put_on_shoes",
    "shoe_right",
    "openai",
    "leonardo",
    "flux",
    "stable diffusion",
    "sdxl",
    "runway",
    "luma",
    "http",
    "fetch(",
    "apiKey",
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

  assert.deepStrictEqual(
    offenders,
    [],
    `Forbidden tokens found in visual-synthesis-conditioning source: ${JSON.stringify(offenders)}`
  );
}

function run() {
  const compiler = createCompiler();
  const brushHairSpecification = loadBrushHairSceneSpecification();
  const brushHairPackage = compiler.compile(brushHairSpecification);

  validateConditioningPackage(brushHairPackage);
  assert.strictEqual(brushHairPackage.readiness.status, CONDITIONING_READINESS_STATUSES.READY);
  assert.strictEqual(brushHairPackage.renderStrategy, RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS);
  assert(brushHairPackage.identityConditioning.entities.length >= 4);
  assert(brushHairPackage.entityRegions.entities.length >= 4);
  assert(brushHairPackage.poseGuidance.entities.length >= 2);
  assert(brushHairPackage.relationshipGraph.relationships.some((entry) => entry.relationshipType === "HOLDS"));
  assert(brushHairPackage.relationshipGraph.relationships.some((entry) => entry.relationshipType === "CONTACT"));
  assert(brushHairPackage.contactMap.contacts.some((entry) => entry.relationshipType === "HOLDS"));
  assert(brushHairPackage.contactMap.contacts.some((entry) => entry.relationshipType === "CONTACT"));
  assert(brushHairPackage.depthIntent.layers.length >= 4);
  assert(brushHairPackage.attentionMap.targets.length >= 1);
  assert(brushHairPackage.styleConstraints.constraints.length >= 1);
  assert(brushHairPackage.continuityConstraints.entities.length >= 1);
  assert(brushHairPackage.sensoryConstraints.constraints.length >= 1);
  assert(brushHairPackage.negativeConstraints.constraints.length >= 1);
  assert.deepStrictEqual(
    brushHairPackage.outputRequirements.targetDimensions,
    { width: 1024, height: 768 }
  );
  assert(brushHairPackage.capabilityManifest.requiredChannels.includes("IDENTITY"));
  assert(brushHairPackage.capabilityManifest.requiredChannels.includes("CONTACT_MAP"));

  const footIntoShoeSpecification = createFootIntoShoeSceneSpecification();
  const footIntoShoePackage = compiler.compile(footIntoShoeSpecification);
  assert.strictEqual(footIntoShoePackage.readiness.status, CONDITIONING_READINESS_STATUSES.READY);
  assert.strictEqual(footIntoShoePackage.renderStrategy, RENDER_STRATEGIES.COHERENT_VISUAL_SYNTHESIS);
  assert(footIntoShoePackage.relationshipGraph.relationships.some((entry) => entry.relationshipType === "INSERTS_INTO"));
  assert(footIntoShoePackage.contactMap.contacts.some((entry) => entry.relationshipType === "INSERTS_INTO"));
  assert(footIntoShoePackage.contactMap.contacts.some((entry) => entry.targetRegion === "heel_cup"));

  const pointToObjectSpecification = createPointToObjectSceneSpecification();
  const pointToObjectPackage = compiler.compile(pointToObjectSpecification);
  assert.strictEqual(pointToObjectPackage.readiness.status, CONDITIONING_READINESS_STATUSES.READY);
  assert.strictEqual(pointToObjectPackage.renderStrategy, RENDER_STRATEGIES.DETERMINISTIC_COMPOSITION);
  assert(pointToObjectPackage.relationshipGraph.relationships.some((entry) => entry.relationshipType === "POINTS_TO"));
  assert.strictEqual(pointToObjectPackage.contactMap.required, false);
  assert.deepStrictEqual(pointToObjectPackage.contactMap.contacts, []);
  assert(!pointToObjectPackage.capabilityManifest.requiredChannels.includes("CONTACT_MAP"));

  const firstBuild = buildArtifacts();
  const secondBuild = buildArtifacts();
  assert.strictEqual(firstBuild.brushHair.package.deterministicHash, secondBuild.brushHair.package.deterministicHash);
  assert.strictEqual(firstBuild.brushHair.packageSha256, secondBuild.brushHair.packageSha256);
  assert.strictEqual(firstBuild.brushHair.readinessSha256, secondBuild.brushHair.readinessSha256);

  const brushHairArtifact = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, firstBuild.brushHair.packagePath), "utf8")
  );
  assert.strictEqual(brushHairArtifact.readiness.status, CONDITIONING_READINESS_STATUSES.READY);

  const metamorphicSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.lessonId = "alternate_lesson_identifier";
    specification.skillId = "alternate_skill_identifier";
    specification.teachingConstraints[0].teachingIntent = "ALTERED_DISPLAY_LABEL";
  });
  const metamorphicPackage = compiler.compile(metamorphicSpecification);
  assert.strictEqual(
    createStableJson(createSemanticSnapshot(brushHairPackage)),
    createStableJson(createSemanticSnapshot(metamorphicPackage))
  );

  const languageIndependentSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.compositionIntent.cameraPlan.reason = ["changed narrative", "display only"];
    specification.compositionIntent.compositionPlan.reason = ["changed narrative"];
    specification.compositionIntent.attentionGuidance.reason = ["changed narrative"];
    specification.teachingConstraints[0].requiredObservableFacts = [
      ...specification.teachingConstraints[0].requiredObservableFacts,
    ];
  });
  const languageIndependentPackage = compiler.compile(languageIndependentSpecification);
  assert.strictEqual(
    createStableJson(createSemanticSnapshot(brushHairPackage)),
    createStableJson(createSemanticSnapshot(languageIndependentPackage))
  );

  const planner = createVisualSynthesisPlanner();
  const genericHoldingSpecification = planner.planVisualSceneSpecification(
    createGenericFixtureInput({
      teachingAction: {
        actionId: "generic_hold_action",
        actionSemantic: "GENERIC_HOLD_ACTION",
        primaryObjectId: "target_object",
        sensoryConsiderations: ["LOW_SENSORY_LOAD"],
        objectRelationships: [
          {
            relationshipId: "generic_hold_relationship",
            actorParticipantId: "learner",
            actorBodyPart: "right_hand",
            objectId: "target_object",
            relationshipType: "ATTACHED_TO_ACTOR",
          },
        ],
        contactRelationships: [
          {
            contactId: "generic_surface_contact",
            sourceObjectId: "target_object",
            sourceRegion: "contact_surface",
            targetParticipantId: "learner",
            targetRegion: "focus_region",
            contactType: "SURFACE_CONTACT",
            startSpatialIntent: "focus_region",
            visibilityPriority: "VERY_HIGH",
          },
        ],
        observableSuccess: ["hold_visible"],
        startStateRequirements: ["target_visible"],
        endStateRequirements: ["contact_visible"],
        defaultMotionIntent: "GENERIC_HOLD_AND_CONTACT",
      },
      ownershipGraph: {
        nodes: [
          {
            entityId: "learner",
            entityType: "LEARNER",
            continuityId: "learner_generic_continuity",
            required: true,
          },
          {
            entityId: "yimma",
            entityType: "YIMMA",
            continuityId: "yimma_generic_continuity",
            required: true,
            role: "DEMONSTRATOR",
          },
          {
            entityId: "target_object",
            entityType: "OBJECT",
            continuityId: "generic_object_continuity",
            authoritativeAssetId: "generic_object_asset_v1",
            required: true,
          },
          {
            entityId: "environment",
            entityType: "ENVIRONMENT",
            continuityId: "generic_environment_continuity",
            required: true,
          },
        ],
        edges: [
          {
            edgeId: "generic_hold_edge",
            sourceEntityId: "learner",
            sourceRegion: "right_hand",
            relationshipType: "HOLDS",
            targetEntityId: "target_object",
            authority: "TEACHING_ACTION",
          },
          {
            edgeId: "generic_contact_edge",
            sourceEntityId: "target_object",
            sourceRegion: "contact_surface",
            relationshipType: "CONTACTS",
            targetEntityId: "learner",
            targetRegion: "focus_region",
            authority: "TEACHING_ACTION",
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
            continuityId: "generic_object_continuity",
            assetId: "generic_object_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_object_v1" },
            },
          },
          {
            bindingRole: "ENVIRONMENT",
            ownerParticipantId: "environment",
            assetId: "generic_environment_asset_v1",
            entityComposition: {
              primaryEntity: { entityId: "generic_environment_v1" },
            },
          },
        ],
      },
    })
  );
  const genericHoldingPackage = compiler.compile(genericHoldingSpecification);
  assert.strictEqual(genericHoldingPackage.readiness.status, CONDITIONING_READINESS_STATUSES.READY);
  assert(genericHoldingPackage.contactMap.contacts.length >= 2);

  const missingIdentitySpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.identityConstraints = specification.identityConstraints.filter(
      (constraint) => constraint.entityId !== "learner"
    );
  });
  expectThrows(() => compiler.compile(missingIdentitySpecification), "IDENTITY_CONDITIONING_MISSING:learner");

  const missingRelationshipsSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.relationships = [];
  });
  expectThrows(() => compiler.compile(missingRelationshipsSpecification), "VISUAL_SCENE_RELATIONSHIPS_REQUIRED");

  const missingContactSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.relationships = specification.relationships.filter(
      (relationship) => relationship.relationshipType !== "CONTACT"
    );
  });
  const missingContactPackage = compiler.compile(missingContactSpecification);
  assert.strictEqual(missingContactPackage.contactMap.contacts.some((entry) => entry.relationshipType === "CONTACT"), false);
  assert(missingContactPackage.readiness.blockers.includes("CONTACT_MAP_INCOMPLETE"));

  const conflictingOwnershipSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.relationships.push({
      relationshipId: "conflicting_owner",
      relationshipType: "HOLDS",
      subject: { entityId: "yimma", region: "left_hand" },
      object: { entityId: "hairbrush", region: null },
      authority: "CHARACTER_ENGINE",
      requiredVisualEvidence: ["HAND_CONFORMS_TO_OBJECT"],
      observablePriority: "HIGH",
    });
  });
  expectThrows(() => compiler.compile(conflictingOwnershipSpecification), "VISUAL_SCENE_CONFLICTING_OWNERSHIP");

  const providerFieldSpecification = mutateSpec(brushHairSpecification, (specification) => {
    specification.synthesisRequirements[["ht", "tp"].join("")] = "invalid";
  });
  expectThrows(() => compiler.compile(providerFieldSpecification), "VISUAL_SCENE_FORBIDDEN_FIELDS");

  scanConditioningSource();

  console.log("Visual synthesis conditioning tests PASS");
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error("Visual synthesis conditioning tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = {
  run,
};
