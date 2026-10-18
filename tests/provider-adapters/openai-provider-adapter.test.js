"use strict";
/* global Buffer, __dirname */

const assert = require("assert");
const os = require("os");
const fs = require("fs");
const path = require("path");
const { createOpenAiProviderAdapter } = require("../../lib/provider-adapters/openai/openaiProviderAdapter");
const {
  FORBIDDEN_PROMPT_TERMS,
  OPENAI_SCENE_IDENTITY_LINES,
  validateEnvironmentPrompt,
  buildEnvironmentPrompt,
  buildSceneImagePrompt,
  translateOpenAiImageRequest,
  translateOpenAiSceneImageRequest,
} = require("../../lib/provider-adapters/openai/openaiRequestTranslator");
const { normalizeOpenAiResponse } = require("../../lib/provider-adapters/openai/openaiResponseNormalizer");
const {
  ALLOWED_OPENAI_IMAGES_PAYLOAD_FIELDS,
  ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS,
  createOpenAiClient,
  isRetryableStatus,
} = require("../../lib/provider-adapters/openai/openaiClient");
const { resolveCanonicalYimmaReference } = require("../../lib/provider-adapters/openai/openaiMascotReferenceResolver");
const {
  resolveYimmaMascotReferencePackage,
} = require("../../lib/provider-adapters/openai/yimmaStudioMascotReferenceResolver");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { validateProviderExecutionResult } = require("../../lib/provider-adapters/providerExecutionValidator");
const { MEDIA_TYPES, REQUEST_MEDIA_TYPES } = require("../../lib/render-brain/types");
const {
  PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
  PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
  PROVIDER_MANAGER_PRODUCER,
  EXECUTION_STATUS,
  ELIGIBILITY_STATUS,
} = require("../../lib/provider-manager/types");
const {
  buildDefaultLearnerVisualIdentityContract,
} = require("../../lib/learner-identity/learnerVisualIdentityContract");
const {
  buildInstructorHelperDemonstration,
} = require("../../lib/instructional-models/instructorHelperDemonstration");

function createImageRenderRequest() {
  return {
    contractName: "RenderRequest",
    contractVersion: "1.0.0",
    producedAt: "2026-06-29T00:00:00.000Z",
    producer: "render_brain",
    requestId: "render_request_environment_test_v1",
    renderRequestId: "render_request_environment_test_v1",
    renderPlanId: "render_plan_environment_test_v1",
    lessonId: "lesson_blueprint_environment_test_v1",
    performanceId: "performance_blueprint_environment_test_v1",
    childId: "maya_child",
    mediaType: REQUEST_MEDIA_TYPES.STATIC_IMAGE,
    sceneRequests: [
      {
        sceneId: "scene_find_brush",
        characterPerformanceRef: "character_performance_environment_test_v1#scene_find_brush",
        sceneTemplateId: "bathroom_counter_scene",
        renderGoal: "Show a calm bathroom counter with a visible hairbrush for a lesson setup.",
        constraints: ["soft lighting", "clear countertop", "low stimulation"],
        objectIds: ["hairbrush", "mirror", "sink"],
      },
    ],
    qualityRequirements: {
      identityFidelity: ["No character generation permitted."],
      educationalFidelity: ["Keep the environment calm and instructional."],
      sensorySafety: ["Low stimulation only."],
      continuity: ["Single stable bathroom environment."],
      completeness: ["Return one complete environment image."],
      accessibility: ["Clear object visibility."],
      technicalIntegrity: ["Provider-neutral output only."],
    },
    providerNeutralOutputRequirements: {
      mediaType: "STATIC_IMAGE",
      requiresAccessibility: false,
      requiresProvenance: true,
      requiresCharacterConsistency: false,
    },
    qualityVerificationHints: {
      expectedQualityStatus: "passed",
      sceneCount: 1,
    },
    fallbackRenderingMode: "proceed",
  };
}

function createBrushHairMultiSceneRenderRequest() {
  const renderRequest = createImageRenderRequest();
  renderRequest.learnerVisualIdentity = buildDefaultLearnerVisualIdentityContract(renderRequest.childId);
  renderRequest.targetSkillId = "brush_hair";
  const semantics = [
    ["pointing_support", "point_right", "encouraging_smile", "encouraging"],
    ["demonstration_focus", "brush_hair", "encouraging_smile", "encouraging"],
    ["demonstration_focus", "brush_hair", "encouraging_smile", "encouraging"],
    ["demonstration_focus", "brush_hair", "encouraging_smile", "encouraging"],
    ["pointing_support", "point_right", "encouraging_smile", "encouraging"],
  ];
  const sceneContracts = [
    ["Find Hairbrush", "Teach the learner to find or identify the hairbrush.", "Point To Hairbrush", "Look toward or identify the hairbrush when Yimma cues it.", "hairbrush"],
    ["Brush Front", "Demonstrate brushing the front of the hair.", "Demonstrate Brushing Motion", "Observe and begin to imitate or practice the brushing motion.", "hairbrush"],
    ["Brush Left Side", "Demonstrate brushing the left side of the hair.", "Demonstrate Brushing Motion", "Observe and imitate or practice the left-side brushing motion.", "hairbrush"],
    ["Brush Right Side", "Demonstrate brushing the right side of the hair.", "Demonstrate Brushing Motion", "Observe and imitate or practice the right-side brushing motion.", "hairbrush"],
    ["Check Mirror", "Check the finished result in the mirror.", "Direct Attention To Mirror", "Look at and check the hair in the mirror.", "mirror"],
  ];
  renderRequest.sceneRequests = semantics.map(
    ([sourcePoseId, poseSemantic, sourceExpressionId, expressionSemantic], index) => ({
      ...renderRequest.sceneRequests[0],
      sceneId: `brush_hair_scene_${index + 1}`,
      sceneTemplateId: `brush_hair_scene_${index + 1}`,
      characterPerformanceRef: `character_performance_brush_hair#brush_hair_scene_${index + 1}`,
      renderGoal: sceneContracts[index][1],
      teachingIntent: {
        purpose: sceneContracts[index][0],
        yimmaAction: sceneContracts[index][2],
        learnerActions: [sceneContracts[index][3]],
        caregiverRole: index === 0 ? "wait" : "observe",
      },
      direction: {
        camera: { framing: "medium", shotSize: "medium", angle: "eye_level", focusDistance: "near", movement: "static" },
        composition: { primaryFocus: sceneContracts[index][4], secondaryFocus: ["yimma"], visualHierarchy: [sceneContracts[index][4], "yimma"], backgroundComplexity: "low", yimmaPlacement: "left_supporting_focus", negativeSpace: "reserve_open_space_around_action_path" },
        attention: { target: sceneContracts[index][4], methods: ["gaze_direction", "object_placement"], motionPriority: "primary" },
        pacing: { tempo: "slow", motionIntensity: "low" },
        sensorySafety: { contrastLevel: "low", motionDensity: "low", backgroundComplexity: "low", cameraMotionLimit: "static_or_gentle_only", simultaneousStimuliLimit: 2 },
      },
      order: index + 1,
      sourcePoseId,
      poseSemantic,
      actionSemantic: poseSemantic,
      sourceExpressionId,
      expressionSemantic,
      semanticTranslationVersion: "character_studio_semantics_v1",
      instructionalDemonstration: buildInstructorHelperDemonstration({
        targetSkillId: "brush_hair",
        purpose: sceneContracts[index][0],
      }),
      objectIds: [
        ...renderRequest.sceneRequests[0].objectIds,
        ...(buildInstructorHelperDemonstration({
          targetSkillId: "brush_hair",
          purpose: sceneContracts[index][0],
        })?.activeInstructionalObjects || []),
      ].filter((value, objectIndex, values) => values.indexOf(value) === objectIndex),
      learnerVisualIdentity: { ...renderRequest.learnerVisualIdentity },
    })
  );
  renderRequest.qualityVerificationHints.sceneCount = renderRequest.sceneRequests.length;
  return renderRequest;
}

function createProviderExecutionPlan(overrides = {}) {
  return {
    contractName: PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
    contractVersion: PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
    producer: PROVIDER_MANAGER_PRODUCER,
    providerExecutionPlanId: "provider_execution_plan_environment_test_v1",
    renderPlanId: "render_plan_environment_test_v1",
    renderRequestId: "render_request_environment_test_v1",
    selectedProviderProfileId: "provider_profile_openai_image_v1",
    matchedCapabilities: ["image_generation", "sensory_safe_output", "provenance_tracking", "quality_review"],
    missingCapabilities: [],
    eligibilityResult: {
      eligibilityStatus: ELIGIBILITY_STATUS.ELIGIBLE,
      eligible: true,
      reasons: ["OpenAI image profile supports static environment imagery."],
      matchedCapabilities: ["image_generation", "sensory_safe_output", "provenance_tracking", "quality_review"],
      missingCapabilities: [],
      unsupportedSafetyCapabilities: [],
      mediaTypeSupported: true,
      fallbackRequired: false,
      manualReviewRequired: true,
    },
    rankingReason: "Selected for static image environment generation.",
    requiredCapabilities: ["image_generation", "sensory_safe_output", "provenance_tracking", "quality_review"],
    fallbackPlan: {
      fallbackPlanId: "fallback_plan_environment_test_v1",
      primaryAction: "retry_with_alternate_profile",
      reason: "Fallback to local mock if OpenAI is unavailable.",
      actions: ["retry_with_alternate_profile", "manual_review_required"],
      explanation: ["Use local mock adapter when network image generation is unavailable."],
      createdAt: "2026-06-29T00:00:00.000Z",
    },
    executionStatus: EXECUTION_STATUS.PLANNED,
    explanation: {
      summary: "OpenAI image profile selected for static environment generation test.",
      rankingReason: "Preferred static image environment provider.",
      fallbackReason: "Local mock remains available.",
    },
    createdAt: "2026-06-29T00:00:00.000Z",
    ...overrides,
  };
}

function createResponseBody() {
  return {
    created: 1780000000,
    data: [
      {
        b64_json: Buffer.from("fake-image").toString("base64"),
      },
    ],
  };
}

function createSceneProviderExecutionPlan(overrides = {}) {
  return createProviderExecutionPlan({
    providerExecutionPlanId: "provider_execution_plan_scene_test_v1",
    selectedProviderProfileId: "provider_profile_openai_scene_image_v1",
    matchedCapabilities: [
      "image_generation",
      "scene_generation",
      "reference_character",
      "consistent_character",
      "sensory_safe_output",
      "provenance_tracking",
      "quality_review",
    ],
    requiredCapabilities: [
      "image_generation",
      "scene_generation",
      "reference_character",
      "consistent_character",
      "sensory_safe_output",
      "provenance_tracking",
      "quality_review",
    ],
    rankingReason: "Selected for full Yimma teaching scene generation.",
    explanation: {
      summary: "OpenAI scene image profile selected for Yimma teaching scene generation.",
      rankingReason: "Preferred static image scene provider.",
      fallbackReason: "Local mock remains available.",
    },
    characterRenderProfile: {
      characterId: "yimma",
      assetVersion: "1.0.0",
      referenceImages: [
        {
          id: "front",
          role: "identity_primary",
          relativePath: "assets/mascot/canonical/front.png",
          absolutePath: path.resolve(__dirname, "..", "..", "assets", "mascot", "canonical", "front.png"),
        },
      ],
      renderQuality: {
        requestedQualityTier: "production",
        minimumQualityTier: "production",
      },
    },
    characterAssetDiagnostics: {
      characterId: "yimma",
      assetVersion: "1.0.0",
      qualityTier: "production",
      providerCompatibility: "compatible",
      identityValidation: "passed",
      canonicalAssetHash: "test_hash",
      approvedReferences: ["front"],
      providerEligibility: "eligible",
    },
    ...overrides,
  });
}

async function runOpenAiProviderAdapterTests() {
  {
    const prompt = validateEnvironmentPrompt("Soft bathroom counter with mirror and hairbrush.");
    assert.strictEqual(prompt.includes("bathroom"), true);
    for (const term of FORBIDDEN_PROMPT_TERMS) {
      assert.throws(() => validateEnvironmentPrompt(`This prompt mentions ${term}.`), /forbidden character language/);
    }
  }

  {
    const prompt = buildEnvironmentPrompt(createImageRenderRequest());
    assert.strictEqual(prompt.toLowerCase().includes("hairbrush"), true);
    assert.strictEqual(prompt.toLowerCase().includes("yimma"), false);
    assert.strictEqual(prompt.toLowerCase().includes("mascot"), false);
    assert.strictEqual(prompt.toLowerCase().includes("character"), false);
    assert.strictEqual(prompt.toLowerCase().includes("animal"), false);
  }

  {
    const prompt = buildSceneImagePrompt(createImageRenderRequest());
    for (const line of OPENAI_SCENE_IDENTITY_LINES) {
      assert.strictEqual(prompt.includes(line), true);
    }
    assert.strictEqual(prompt.includes("Show the child holding a hairbrush near their hair or brushing downward in one clear motion."), false);
    assert.strictEqual(prompt.includes("Do not create only a hairbrush. Do not create a poster. Do not create a training card."), true);
    assert.strictEqual(prompt.includes("Avoid posters, flashcards, labels, signs, isolated object layouts, embedded text, and extra mascots or extra characters."), true);
    assert.strictEqual(prompt.toLowerCase().includes("provider_execution_plan"), false);
    assert.strictEqual(prompt.toLowerCase().includes("render_request_environment_test_v1"), false);
  }

  {
    const renderRequest = createBrushHairMultiSceneRenderRequest();
    const reference = {
      selectedReferences: [
        { id: "canonical_yimma_canonical_identity_sheet_v1", role: "CANONICAL_IDENTITY" },
        { id: "pose_action_v1", role: "ACTION_GUIDANCE_ONLY" },
        { id: "learner_generic_stylized_child_v1", role: "LEARNER_CANONICAL_IDENTITY" },
      ],
    };
    const prompts = renderRequest.sceneRequests.map((sceneRequest) => buildSceneImagePrompt(
      { ...renderRequest, sceneRequests: [sceneRequest] },
      { reference }
    ));
    assert(prompts[0].includes("Teaching purpose: Find Hairbrush."));
    assert(prompts[0].includes("Yimma clearly points toward the hairbrush"));
    assert(!prompts[0].includes("Show the child holding a hairbrush"));
    assert(prompts[1].includes("Yimma is the instructor and coach"));
    assert(prompts[1].includes("Instructional target: helper_hair"));
    assert(prompts[1].includes("Demonstration region: FRONT hair."));
    assert(prompts[1].includes("The helper owns, holds, and uses the hairbrush"));
    assert(prompts[1].includes("helper demonstrator, using the existing learner canonical identity"));
    assert(prompts[1].includes("Do not introduce a mannequin, practice head, hair-practice model"));
    assert(prompts[1].includes("Do not put hair on Yimma."));
    assert(prompts[1].includes("Do not put the hairbrush in Yimma's hand"));
    assert(!prompts[1].includes("may imitate or practice"));
    assert(prompts[2].includes("Demonstration region: LEFT-SIDE hair."));
    assert(prompts[3].includes("Demonstration region: RIGHT-SIDE hair."));
    assert(prompts[0].includes("Instructional target: hairbrush"));
    assert(prompts[4].includes("Teaching purpose: Check Mirror."));
    assert(prompts[4].includes("directs attention to the mirror"));
    assert(prompts[4].includes("learner looks at and checks their finished hair in the mirror"));
    assert(prompts[4].includes("learner does not hold a hairbrush and is not brushing"));
    assert(prompts[4].includes("Omit the hairbrush"));
    assert(prompts[4].includes("Instructional target: mirror"));
    assert(prompts.every((prompt) => !prompt.includes("Instructional demonstration target: hair_practice_model.")));
    assert(prompts[0].includes("IMAGE 1 (canonical_yimma_canonical_identity_sheet_v1): AUTHORITATIVE YIMMA CANONICAL IDENTITY SHEET"));
    assert(prompts[0].includes("IMAGE 2 (pose_action_v1): ACTION GUIDANCE ONLY"));
    assert(prompts[0].includes("IMAGE 3 (learner_generic_stylized_child_v1): AUTHORITATIVE LEARNER IDENTITY ONLY"));
    assert(prompts[0].includes("IMAGE 1 is the authoritative canonical identity sheet for Yimma"));
    assert(prompts[0].includes("different views of ONE exact character, not multiple characters"));
    assert(prompts[0].includes("Do not render multiple Yimmas because multiple views appear in the reference"));
    assert(prompts[0].includes("Text-only expression instruction (encouraging)"));
    assert(prompts[0].includes("Structured action instruction (point_right)"));
    assert(prompts[1].includes("Structured action instruction (brush_hair)"));
    assert(prompts[0].includes("Camera: eye_level angle, medium shot, static movement"));
    assert(prompts[0].includes("Composition: primary focus hairbrush"));
    assert(prompts[4].includes("Composition: primary focus mirror"));
  }

  {
    const request = translateOpenAiImageRequest(createProviderExecutionPlan(), createImageRenderRequest());
    assert.deepStrictEqual(
      {
        model: request.model,
        size: request.size,
        quality: request.quality,
        output_format: request.output_format,
        n: request.n,
      },
      {
        model: "gpt-image-1",
        size: "1024x1024",
        quality: "high",
        output_format: "png",
        n: 1,
      }
    );
    assert.strictEqual(typeof request.prompt, "string");
    assert.strictEqual(Object.prototype.hasOwnProperty.call(request, "metadata"), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(request, "response_format"), false);
    assert.deepStrictEqual(Object.keys(request).sort(), [...ALLOWED_OPENAI_IMAGES_PAYLOAD_FIELDS].sort());
  }

  {
    const reference = resolveCanonicalYimmaReference({
      projectRoot: path.resolve(__dirname, "..", ".."),
      maxReferenceImages: 4,
    });
    assert.strictEqual(reference.primaryReferencePath, "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png");
    assert.strictEqual(path.basename(reference.primaryReferenceAbsolutePath), "yimma_canonical_identity_sheet_v1.png");
    assert.strictEqual(reference.primaryReferenceId, "canonical_yimma_canonical_identity_sheet_v1");
    assert.strictEqual(reference.identitySheetExists, true);
    const request = translateOpenAiSceneImageRequest(
      createSceneProviderExecutionPlan(),
      createImageRenderRequest(),
      { reference }
    );
    assert.strictEqual(request.model, "gpt-image-1");
    assert.strictEqual(request.referenceImageType, "yimma_studio_reference_package");
    assert(Array.isArray(request.referenceImages));
    assert(request.referenceImages.length > 0);
    assert.strictEqual(path.basename(request.primaryReferencePath), "yimma_canonical_identity_sheet_v1.png");
    assert.strictEqual(request.primaryReferenceId, "canonical_yimma_canonical_identity_sheet_v1");
    assert.deepStrictEqual(
      Object.keys(request).sort(),
      [...ALLOWED_OPENAI_SCENE_IMAGES_PAYLOAD_FIELDS].sort()
    );
    assert.strictEqual(request.input_fidelity, "high");
    assert.strictEqual(request.prompt.toLowerCase().includes("yimma"), true);
    assert.strictEqual(request.prompt.includes("AUTHORITATIVE YIMMA CANONICAL IDENTITY SHEET"), true);
    assert.strictEqual(request.prompt.includes("AUTHORITATIVE FACE IDENTITY"), false);
    assert.strictEqual(request.prompt.includes("Text-only expression instruction"), true);
    assert.strictEqual(request.prompt.includes("Do not create only a hairbrush. Do not create a poster. Do not create a training card."), true);
    assert.strictEqual(request.prompt.toLowerCase().includes("render_request_environment_test_v1"), false);
  }

  {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-openai-missing-ref-"));
    assert.throws(
      () =>
        resolveCanonicalYimmaReference({
          projectRoot: tempRoot,
        }),
      /\[openaiAdapter\] Missing canonical Yimma reference image/
    );
  }

  {
    const normalized = normalizeOpenAiResponse({
      providerExecutionPlan: createProviderExecutionPlan(),
      renderRequest: createImageRenderRequest(),
      adapter: {
        adapterId: "openai_provider_adapter_v1",
        adapterVersion: "1.0.0",
      },
      executedExecution: {
        requestPayload: { model: "gpt-image-1" },
        responseBody: createResponseBody(),
        latencyMs: 4213,
        startedAt: "2026-06-29T00:00:00.000Z",
        completedAt: "2026-06-29T00:00:04.213Z",
      },
    });
    const validated = validateProviderExecutionResult(normalized);
    assert.strictEqual(validated.status, "EXECUTED");
    assert.strictEqual(validated.providerMetadata.executionMode, "openai_image_v1");
    assert.strictEqual(validated.mediaOutputs[0].mock, false);
    assert.strictEqual(validated.mediaOutputs[0].format, "png");
    assert.strictEqual(typeof validated.mediaOutputs[0].imageData, "string");
    assert.strictEqual(validated.mediaOutputs[0].encoding, "hex");
    assert.strictEqual(
      validated.mediaOutputs[0].imageData,
      Buffer.from(createResponseBody().data[0].b64_json, "base64").toString("hex")
    );
  }

  {
    const fakeAuthorization = `Bearer ${"TEST"}_${"SECRET"}`;
    const rawTransportResponse = {
      data: [{ b64_json: "bearer" }],
      transport: {
        headers: { Authorization: fakeAuthorization },
        requestConfig: { credential: fakeAuthorization },
      },
    };
    assert(JSON.stringify(rawTransportResponse).toLowerCase().includes("bearer"));
    assert(JSON.stringify(rawTransportResponse).toLowerCase().includes("authorization"));

    const normalized = normalizeOpenAiResponse({
      providerExecutionPlan: createProviderExecutionPlan(),
      renderRequest: createImageRenderRequest(),
      adapter: {
        adapterId: "openai_provider_adapter_v1",
        adapterVersion: "1.0.0",
      },
      executedExecution: {
        requestPayload: { model: "gpt-image-1" },
        responseBody: rawTransportResponse,
        latencyMs: 1,
        startedAt: "2026-06-29T00:00:00.000Z",
        completedAt: "2026-06-29T00:00:00.001Z",
      },
    });
    const serializedNormalized = JSON.stringify(normalized).toLowerCase();
    assert.strictEqual(serializedNormalized.includes("bearer"), false);
    assert.strictEqual(serializedNormalized.includes("authorization"), false);
    assert.strictEqual(serializedNormalized.includes("test_secret"), false);
    assert.strictEqual(normalized.mediaOutputs[0].encoding, "hex");
    assert.doesNotThrow(() => validateProviderExecutionResult(normalized));

    const contaminated = JSON.parse(JSON.stringify(normalized));
    contaminated.providerMetadata.transport = {
      authorization: fakeAuthorization,
    };
    assert.throws(
      () => validateProviderExecutionResult(contaminated),
      /ProviderExecutionResult contains forbidden contamination: authorization, secret, bearer/
    );
  }

  {
    const normalized = normalizeOpenAiResponse({
      providerExecutionPlan: createSceneProviderExecutionPlan(),
      renderRequest: createImageRenderRequest(),
      adapter: {
        adapterId: "openai_provider_adapter_v1",
        adapterVersion: "1.0.0",
      },
      executedExecution: {
        requestMode: "scene_image",
        requestPayload: {
          model: "gpt-image-1",
          referenceImageType: "yimma_canonical_mascot",
          primaryReferencePath: path.resolve(__dirname, "..", "..", "assets", "mascot", "canonical", "front.png"),
          primaryReferenceId: "front",
          referenceImages: [{ id: "front", path: path.resolve(__dirname, "..", "..", "assets", "mascot", "canonical", "front.png") }],
        },
        responseBody: createResponseBody(),
        latencyMs: 4213,
        startedAt: "2026-06-29T00:00:00.000Z",
        completedAt: "2026-06-29T00:00:04.213Z",
      },
    });
    const validated = validateProviderExecutionResult(normalized);
    assert.strictEqual(validated.providerMetadata.executionMode, "openai_scene_image_v1");
    assert.strictEqual(validated.providerMetadata.usedReferenceImage, true);
    assert.strictEqual(validated.mediaOutputs[0].containsMascotReference, true);
    assert.strictEqual(validated.mediaOutputs[0].kind, "scene_image");
    assert.strictEqual(path.basename(validated.providerMetadata.primaryReferencePath), "front.png");
    assert.strictEqual(validated.providerMetadata.primaryReferenceId, "front");
    assert.strictEqual(validated.providerMetadata.referenceImageCount, 1);
    assert.strictEqual(validated.providerMetadata.characterLibrary, null);
  }

  {
    assert.strictEqual(isRetryableStatus(429), true);
    assert.strictEqual(isRetryableStatus(500), true);
    assert.strictEqual(isRetryableStatus(400), false);

    const client = createOpenAiClient({
      apiKey: "test-key",
      fetchImpl: async () => ({
        ok: false,
        status: 429,
        async json() {
          return { error: { message: "Rate limited" } };
        },
      }),
    });
    await assert.rejects(
      () => client.generateImage({ model: "gpt-image-1" }),
      (error) => error.code === "OPENAI_HTTP_ERROR" && error.retryable === true
    );
  }

  {
    const client = createOpenAiClient({
      apiKey: "test-key",
      fetchImpl: async () => ({
        ok: false,
        status: 400,
        async json() {
          return { error: { message: "Bad request" } };
        },
      }),
    });
    await assert.rejects(
      () => client.generateImage({ model: "gpt-image-1" }),
      (error) => error.code === "OPENAI_HTTP_ERROR" && error.retryable === false
    );
  }

  {
    let fetchCalled = false;
    const client = createOpenAiClient({
      apiKey: "test-key",
      fetchImpl: async () => {
        fetchCalled = true;
        throw new Error("fetch should not be called for invalid payloads");
      },
    });
    await assert.rejects(
      () =>
        client.generateImage({
          model: "gpt-image-1",
          prompt: "safe prompt",
          size: "1024x1024",
          quality: "high",
          output_format: "png",
          n: 1,
          metadata: {
            renderRequestId: "should_not_leave_adapter",
          },
        }),
      (error) =>
        error.code === "OPENAI_UNSUPPORTED_PAYLOAD_FIELD" &&
        error.message === "[openaiAdapter] Unsupported OpenAI payload field: metadata"
    );
    assert.strictEqual(fetchCalled, false);
  }

  {
    const reference = resolveCanonicalYimmaReference({
      projectRoot: path.resolve(__dirname, "..", ".."),
      maxReferenceImages: 4,
    });
    let fetchReceived = null;
    let fetchUrl = null;
    const client = createOpenAiClient({
      apiKey: "test-key",
      fetchImpl: async (url, options) => {
        fetchUrl = String(url);
        fetchReceived = options;
        return {
          ok: true,
          status: 200,
          async json() {
            return createResponseBody();
          },
        };
      },
    });
    const result = await client.generateSceneImage(
      translateOpenAiSceneImageRequest(createSceneProviderExecutionPlan(), createImageRenderRequest(), {
        reference,
      })
    );
    assert.strictEqual(result.statusCode, 200);
    assert.strictEqual(fetchUrl.endsWith("/v1/images/edits"), true);
    assert(fetchReceived);
    assert.strictEqual(fetchReceived.method, "POST");
    assert(fetchReceived.body instanceof FormData);
    assert.strictEqual(fetchReceived.body.get("prompt").includes("AUTHORITATIVE YIMMA CANONICAL IDENTITY SHEET"), true);
    assert.strictEqual(fetchReceived.body.get("prompt").includes("Do not create only a hairbrush. Do not create a poster. Do not create a training card."), true);
    assert.strictEqual(fetchReceived.body.get("input_fidelity"), "high");
    assert.strictEqual(fetchReceived.body.getAll("image[]").length > 0, true);
    const uploadedFiles = fetchReceived.body.getAll("image[]");
    assert.strictEqual(uploadedFiles[0].name, "yimma_canonical_identity_sheet_v1.png");
    assert.strictEqual(uploadedFiles[0].type, "image/png");
  }

  {
    let fetchUrl = null;
    const client = createOpenAiClient({
      apiKey: "test-key",
      fetchImpl: async (url) => {
        fetchUrl = String(url);
        return {
          ok: true,
          status: 200,
          async json() {
            return createResponseBody();
          },
        };
      },
    });
    const result = await client.generateImage(
      translateOpenAiImageRequest(createProviderExecutionPlan(), createImageRenderRequest())
    );
    assert.strictEqual(result.statusCode, 200);
    assert.strictEqual(fetchUrl.endsWith("/v1/images/generations"), true);
  }

  {
    const adapter = createOpenAiProviderAdapter({
      apiKey: "test-key",
      fetchImpl: async (_url, options) => ({
        ok: true,
        status: 200,
        async json() {
          return createResponseBody(options);
        },
      }),
    });
    const providerExecutionPlan = createProviderExecutionPlan();
    const renderRequest = createImageRenderRequest();
    adapter.validateExecutionPlan(providerExecutionPlan, renderRequest);
    const prepared = adapter.prepareExecution(providerExecutionPlan, renderRequest);
    const executed = await adapter.execute(prepared);
    const normalized = adapter.normalizeResult(executed);
    const validated = adapter.validateResult(normalized);
    assert.strictEqual(validated.providerMetadata.modelId, "gpt-image-1");
    assert.strictEqual(validated.providerMetadata.executionMode, "openai_image_v1");
  }

  {
    const adapter = createOpenAiProviderAdapter({
      apiKey: "test-key",
      fetchImpl: async (_url, _options) => ({
        ok: true,
        status: 200,
        async json() {
          return createResponseBody();
        },
      }),
    });
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    try {
      process.env.ADAPTER_OVERRIDE = "openai_scene_image";
      const providerExecutionPlan = createSceneProviderExecutionPlan();
      const renderRequest = createImageRenderRequest();
      renderRequest.sceneRequests[0].actionSemantic = "brush_hair";
      renderRequest.sceneRequests[0].expressionSemantic = "calm";
      const prepared = adapter.prepareExecution(providerExecutionPlan, renderRequest);
      assert.strictEqual(prepared.requestMode, "scene_image");
      assert(Array.isArray(prepared.requestPayload.referenceImages));
      assert.deepStrictEqual(
        prepared.reference.selectedReferences.map((entry) => entry.role),
        ["CANONICAL_IDENTITY"]
      );
      assert.strictEqual(prepared.reference.actionCandidate.assetId, "pose_brush_hair_v1");
      assert.strictEqual(prepared.reference.actionGuideEligibility.status, "rejected");
      assert.deepStrictEqual(prepared.reference.action, []);
      assert.deepStrictEqual(prepared.reference.expression, []);
      assert.strictEqual(prepared.requestPayload.prompt.includes("Structured action instruction (brush_hair)"), true);
      assert.strictEqual(prepared.requestPayload.prompt.includes("Text-only expression instruction (calm)"), true);
      assert.strictEqual(
        prepared.requestPayload.referenceImages.some((entry) => entry.path.includes("mascot_idle.png")),
        false
      );
      assert.strictEqual(
        prepared.requestPayload.referenceImages.some((entry) => entry.path.includes("mascot_front.png")),
        false
      );
      const executed = await adapter.execute(prepared);
      const normalized = adapter.normalizeResult(executed);
      const validated = adapter.validateResult(normalized);
      assert.strictEqual(validated.providerMetadata.executionMode, "openai_scene_image_v1");
      assert.strictEqual(validated.providerMetadata.usedReferenceImage, true);
      assert.strictEqual(validated.providerMetadata.characterLibrary.characterId, "yimma");
      assert.strictEqual(validated.providerMetadata.characterLibrary.qualityTier, "production");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-openai-adapter-"));
    const providerAdapterInterface = createProviderAdapterInterface({
      dataRoot: path.join(tempRoot, "provider-adapters"),
      openAiAdapterEnabled: true,
      openAiApiKey: "test-key",
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return createResponseBody();
        },
      }),
    });
    const result = await providerAdapterInterface.executeWithAdapter(
      createProviderExecutionPlan(),
      createImageRenderRequest(),
      {
        adapterId: "openai_provider_adapter_v1",
      }
    );
    assert.strictEqual(result.adapterId, "openai_provider_adapter_v1");
    assert.strictEqual(result.providerMetadata.executionMode, "openai_image_v1");
  }

  {
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    let resolutionCount = 0;
    let executionCount = 0;
    try {
      process.env.ADAPTER_OVERRIDE = "openai_scene_image";
      const adapter = createOpenAiProviderAdapter({
        projectRoot: path.resolve(__dirname, "../.."),
        maxReferenceImages: 4,
        client: {
          async generateSceneImage() {
            executionCount += 1;
            return { body: createResponseBody(), latencyMs: 1, statusCode: 200 };
          },
          async generateImage() {
            executionCount += 1;
            return { body: createResponseBody(), latencyMs: 1, statusCode: 200 };
          },
        },
        resolveYimmaMascotReferencePackage(renderRequest, options) {
          resolutionCount += 1;
          return resolveYimmaMascotReferencePackage(renderRequest, options);
        },
      });
      const renderRequest = createBrushHairMultiSceneRenderRequest();
      const providerExecutionPlan = createSceneProviderExecutionPlan({
        renderRequestId: renderRequest.renderRequestId,
        selectedProviderProfileId: "provider_profile_openai_lesson_integrated_scene_v1",
        referencePolicy: {
          maxReferenceImages: 16,
          multipleReferenceImages: true,
          referencePackageVersion: "yimma_learner_integrated_reference_package_v1",
          implementationVersion: "phase_2_10_learner_continuity_v1",
        },
      });
      const prepared = adapter.prepareExecution(providerExecutionPlan, renderRequest);
      const preparedResolutionCount = resolutionCount;

      assert.throws(
        () => adapter.prepareExecution(
          createSceneProviderExecutionPlan({
            renderRequestId: renderRequest.renderRequestId,
            referencePolicy: {
              maxReferenceImages: 1,
              multipleReferenceImages: true,
            },
          }),
          renderRequest
        ),
        (error) => error.code === "OPENAI_INTEGRATED_REFERENCE_CAPACITY_EXCEEDED"
      );

      const brushEmbeddedLearnerRequest = createBrushHairMultiSceneRenderRequest();
      brushEmbeddedLearnerRequest.learnerVisualIdentity.canonicalLearnerAssetId =
        "learner_pose_brush_hair_start_v1";
      brushEmbeddedLearnerRequest.sceneRequests.forEach((scene) => {
        scene.learnerVisualIdentity = { ...brushEmbeddedLearnerRequest.learnerVisualIdentity };
      });
      assert.throws(
        () => adapter.prepareExecution(providerExecutionPlan, brushEmbeddedLearnerRequest),
        (error) => error.code === "OPENAI_LEARNER_REFERENCE_IDENTITY_INVALID"
      );

      assert.strictEqual(prepared.requestMode, "multi_scene");
      assert.strictEqual(prepared.preparationMode, "scene_fan_out");
      assert.strictEqual(prepared.sceneCount, 5);
      assert.strictEqual(prepared.sceneExecutions.length, 5);
      assert.strictEqual(preparedResolutionCount, 5);
      assert.deepStrictEqual(
        prepared.sceneExecutions.map((entry) => entry.sceneId),
        renderRequest.sceneRequests.map((entry) => entry.sceneId)
      );
      assert.deepStrictEqual(
        prepared.sceneExecutions.map((entry) => entry.sceneOrder),
        [1, 2, 3, 4, 5]
      );
      assert.deepStrictEqual(
        prepared.sceneExecutions.map((entry) => entry.reference.requestedSemantics.action),
        ["point_right", "brush_hair", "brush_hair", "brush_hair", "point_right"]
      );
      assert.deepStrictEqual(
        prepared.sceneExecutions.map((entry) => entry.reference.requestedSemantics.expression),
        ["encouraging", "encouraging", "encouraging", "encouraging", "encouraging"]
      );

      for (const [index, sceneExecution] of prepared.sceneExecutions.entries()) {
        const expectedPoseAsset = index === 0 || index === 4
          ? "pose_point_right_v1_var3"
          : "pose_brush_hair_v1";
        assert.strictEqual(sceneExecution.parentRenderRequestId, renderRequest.renderRequestId);
        assert.strictEqual(sceneExecution.renderRequest.sceneRequests.length, 1);
        assert.strictEqual(sceneExecution.renderRequest.sceneRequests[0].sceneId, sceneExecution.sceneId);
        assert.strictEqual(sceneExecution.reference.actionCandidate.assetId, expectedPoseAsset);
        assert.strictEqual(sceneExecution.reference.actionGuideEligibility.status, "rejected");
        assert.strictEqual(
          sceneExecution.reference.actionGuideEligibility.reason,
          "ACTION_CANDIDATE_NOT_EXPLICITLY_IDENTITY_SAFE"
        );
        assert.deepStrictEqual(sceneExecution.reference.action, []);
        assert.deepStrictEqual(sceneExecution.reference.expression, []);
        assert.strictEqual(sceneExecution.reference.selectedReferences[0].assetId, "canonical_yimma_canonical_identity_sheet_v1");
        assert.strictEqual(sceneExecution.reference.identityArchitecture, "canonical_identity_sheet_v1");
        assert.strictEqual(
          sceneExecution.reference.identitySheet.sha256,
          "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"
        );
        assert.strictEqual(
          sceneExecution.reference.selectedReferences[1].assetId,
          "learner_generic_stylized_child_v1"
        );
        assert.strictEqual(sceneExecution.reference.selectedReferences.length, 2);
        assert.strictEqual(sceneExecution.requestPayload.referenceImages.length, 2);
        assert.strictEqual(sceneExecution.requestPayload.input_fidelity, "high");
        assert.deepStrictEqual(
          sceneExecution.requestPayload.referenceImages.map((entry) => entry.role),
          ["CANONICAL_IDENTITY", "LEARNER_CANONICAL_IDENTITY"]
        );
        assert.strictEqual(sceneExecution.requestPayload.prompt.includes("Text-only expression instruction (encouraging)"), true);
        assert.strictEqual(
          sceneExecution.requestPayload.prompt.includes(`Structured action instruction (${sceneExecution.reference.requestedSemantics.action})`),
          true
        );
        if (index >= 1 && index <= 3) {
          const expectedRegion = ["front", "left_side", "right_side"][index - 1];
          assert.strictEqual(
            sceneExecution.renderRequest.sceneRequests[0].instructionalDemonstration.demonstrationTarget,
            "helper_hair"
          );
          assert.strictEqual(
            sceneExecution.renderRequest.sceneRequests[0].instructionalDemonstration.demonstrationRegion,
            expectedRegion
          );
          assert(sceneExecution.requestPayload.prompt.includes("Do not put hair on Yimma."));
          assert(sceneExecution.requestPayload.prompt.includes("The helper owns, holds, and uses the hairbrush"));
        } else {
          assert(sceneExecution.renderRequest.sceneRequests[0].instructionalDemonstration);
        }
      }

      const executed = await adapter.execute(prepared);
      assert.strictEqual(executionCount, 5);
      assert.strictEqual(executed.sceneExecutions.length, 5);
      const normalized = adapter.normalizeResult(executed);
      const validated = adapter.validateResult(normalized);
      assert.strictEqual(validated.mediaOutputs.length, 5);
      assert.strictEqual(validated.normalizedAssets.length, 5);
      assert.strictEqual(validated.providerMetadata.sceneCount, 5);
      assert.strictEqual(validated.providerMetadata.scenePreparations.length, 5);
      assert(validated.mediaOutputs.every((output) => output.encoding === "hex"));
      const serializedResult = JSON.stringify(validated).toLowerCase();
      assert.strictEqual(serializedResult.includes("bearer"), false);
      assert.strictEqual(serializedResult.includes("authorization"), false);
      assert.strictEqual(serializedResult.includes("test_secret"), false);
      for (const [index, preparation] of validated.providerMetadata.scenePreparations.entries()) {
        const expectedPoseAsset = index === 0 || index === 4
          ? "pose_point_right_v1_var3"
          : "pose_brush_hair_v1";
        assert.strictEqual(preparation.sceneId, renderRequest.sceneRequests[index].sceneId);
        assert.strictEqual(preparation.renderGoal, renderRequest.sceneRequests[index].renderGoal);
        assert.strictEqual(preparation.actionSemantic, renderRequest.sceneRequests[index].actionSemantic);
        assert.strictEqual(preparation.expressionSemantic, "encouraging");
        const expectedRegion = index >= 1 && index <= 3
          ? ["front", "left_side", "right_side"][index - 1]
          : null;
        assert.strictEqual(preparation.instructionalModelImplementationVersion,
          "phase_2_15_yimma_instructor_helper_v1");
        assert.strictEqual(preparation.demonstrationTarget,
          expectedRegion ? "helper_hair" : index === 0 ? "hairbrush" : "mirror");
        assert.strictEqual(preparation.demonstrationRegion, expectedRegion);
        assert.strictEqual(preparation.yimmaInstructionalRole, "instructor");
        assert.strictEqual(preparation.helperInstructionalRole, "demonstrator");
        assert.strictEqual(preparation.narratorIdentity, "yimma");
        assert.strictEqual(typeof preparation.narrationText, "string");
        assert.strictEqual(preparation.narrationLanguage, "en-US");
        assert.strictEqual(preparation.narrationSource, "brush_hair_teaching_purpose_v1");
        assert.deepStrictEqual(preparation.narrationDelivery, { rate: 0.88, pitch: 1 });
        if (expectedRegion) {
          assert.deepStrictEqual(preparation.brushOwnership, {
            active: true,
            owner: "helper",
            usedBy: "helper",
            target: "helper_hair",
          });
          assert.strictEqual(preparation.actionOwner, "helper");
          assert.strictEqual(preparation.helperRole, "demonstrator");
          assert.strictEqual(preparation.brushOwner, "helper");
          assert.strictEqual(preparation.brushUser, "helper");
          assert.strictEqual(preparation.brushTarget, "helper_hair");
          assert.deepStrictEqual(preparation.activeInstructionalObjects, ["hairbrush", "helper_hair"]);
          assert(preparation.attentionTarget.includes(expectedRegion));
          assert(preparation.compositionTarget.includes(expectedRegion));
        } else {
          assert.deepStrictEqual(preparation.brushOwnership, {
            active: false,
            owner: null,
            usedBy: null,
            target: null,
          });
        }
        assert.strictEqual(preparation.referenceIds.length, 2);
        assert.deepStrictEqual(preparation.referenceRoles, [
          "CANONICAL_IDENTITY", "LEARNER_CANONICAL_IDENTITY",
        ]);
        assert.strictEqual(preparation.learnerReferenceId, "learner_generic_stylized_child_v1");
        assert.strictEqual(preparation.learnerReferenceRole, "LEARNER_CANONICAL_IDENTITY");
        assert.strictEqual(preparation.learnerContinuityId, "learner_continuity_generic_stylized_child_v1");
        assert.strictEqual(preparation.learnerCanonicalSha256, renderRequest.learnerVisualIdentity.canonicalLearnerSha256);
        assert.strictEqual(preparation.appearanceFingerprint, "generic_stylized_child_v1_identity");
        assert.strictEqual(preparation.clothingContinuityId, "generic_stylized_child_v1_clothing");
        assert.strictEqual(preparation.implementationVersion, "yimma_canonical_identity_sheet_v1");
        assert.strictEqual(preparation.learnerContinuityImplementationVersion, "phase_2_10_learner_continuity_v1");
        assert.strictEqual(preparation.providerRoleEnforcement, "prompt_only");
        assert.strictEqual(preparation.yimmaCanonicalId, "canonical_yimma_canonical_identity_sheet_v1");
        assert.strictEqual(preparation.yimmaIdentityArchitecture, "canonical_identity_sheet_v1");
        assert.strictEqual(preparation.identitySheetAssetId, "canonical_yimma_canonical_identity_sheet_v1");
        assert.strictEqual(
          preparation.identitySheetSha256,
          "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"
        );
        assert.deepStrictEqual(preparation.identitySheetSourceIds, [
          "canonical_front_v1",
          "canonical_three_quarter_left_v1",
          "canonical_three_quarter_right_v1",
        ]);
        assert.deepStrictEqual(preparation.identitySheetSourceSha256s, [
          "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382",
          "056dfdc22552e497eedc79c694d70880b9e60998be71cf082ae976fc936f553a",
          "6fe3e1fcbc0cf076ea5627dcefac6f7d68f19d9e2d0a53d1df20e8eba2ac00ed",
        ]);
        assert.strictEqual(preparation.actionGuideCandidateId, expectedPoseAsset);
        assert.strictEqual(preparation.actionGuideEligibility, "rejected");
        assert.strictEqual(preparation.actionGuideRejectionReason, "ACTION_CANDIDATE_NOT_EXPLICITLY_IDENTITY_SAFE");
        assert.strictEqual(preparation.providerProfileId, "provider_profile_openai_lesson_integrated_scene_v1");
        assert.strictEqual(preparation.inputFidelity, "high");
        assert.strictEqual(typeof preparation.effectivePrompt, "string");
        assert(preparation.effectivePrompt.includes("LEARNER CANONICAL CONTINUITY"));
        assert(preparation.effectivePrompt.includes(renderRequest.sceneRequests[index].teachingIntent.purpose));
      }
      assert.strictEqual(validated.providerMetadata.yimmaIdentityArchitecture, "canonical_identity_sheet_v1");
      assert.strictEqual(validated.providerMetadata.identitySheetAssetId, "canonical_yimma_canonical_identity_sheet_v1");
      assert.strictEqual(
        validated.providerMetadata.identitySheetSha256,
        "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"
      );
      assert.deepStrictEqual(
        validated.mediaOutputs.map((output) => output.sceneId),
        renderRequest.sceneRequests.map((sceneRequest) => sceneRequest.sceneId)
      );
      assert.throws(
        () => translateOpenAiSceneImageRequest(providerExecutionPlan, renderRequest, {
          reference: prepared.sceneExecutions[0].reference,
        }),
        (error) => error.code === "OPENAI_SCENE_FAN_OUT_REQUIRED"
      );
      assert.throws(
        () => resolveYimmaMascotReferencePackage(renderRequest, { projectRoot: path.resolve(__dirname, "../..") }),
        (error) => error.code === "OPENAI_SCENE_FAN_OUT_REQUIRED"
      );

      const unknownRenderRequest = createBrushHairMultiSceneRenderRequest();
      unknownRenderRequest.sceneRequests[1].poseSemantic = "unknown_action";
      unknownRenderRequest.sceneRequests[1].actionSemantic = "unknown_action";
      unknownRenderRequest.sceneRequests[2].expressionSemantic = "unknown_expression";
      const unknownPrepared = adapter.prepareExecution(providerExecutionPlan, unknownRenderRequest);
      assert.strictEqual(unknownPrepared.sceneExecutions[1].reference.action.length, 0);
      assert.strictEqual(unknownPrepared.sceneExecutions[1].reference.actionGuideEligibility.status, "absent");
      assert.strictEqual(unknownPrepared.sceneExecutions[2].reference.actionCandidate.assetId, "pose_brush_hair_v1");
      assert.strictEqual(
        unknownPrepared.sceneExecutions[2].reference.requestedSemantics.expression,
        "unknown_expression"
      );
      assert.strictEqual(unknownPrepared.sceneExecutions[2].reference.expression.length, 0);
      assert.strictEqual(
        unknownPrepared.sceneExecutions[2].reference.selectedReferences.some(
          (entry) => entry.assetId === "expression_encouraging_v2"
        ),
        false
      );

      const identitySafeRequest = createBrushHairMultiSceneRenderRequest();
      identitySafeRequest.sceneRequests = [identitySafeRequest.sceneRequests[1]];
      const identitySafeAdapter = createOpenAiProviderAdapter({
        projectRoot: path.resolve(__dirname, "../.."),
        client: {
          async generateSceneImage() {
            return { body: createResponseBody(), latencyMs: 1, statusCode: 200 };
          },
        },
        identitySafeActionGuidePolicy: {
          brush_hair: ["pose_brush_hair_v1"],
        },
      });
      const identitySafePrepared = identitySafeAdapter.prepareExecution(
        createSceneProviderExecutionPlan({
          renderRequestId: identitySafeRequest.renderRequestId,
          selectedProviderProfileId: "provider_profile_openai_lesson_integrated_scene_v1",
          referencePolicy: { maxReferenceImages: 16, multipleReferenceImages: true },
        }),
        identitySafeRequest
      );
      assert.deepStrictEqual(
        identitySafePrepared.requestPayload.referenceImages.map((entry) => entry.role),
        ["CANONICAL_IDENTITY", "ACTION_GUIDANCE_ONLY", "LEARNER_CANONICAL_IDENTITY"]
      );
      assert.strictEqual(identitySafePrepared.requestPayload.referenceImages.length, 3);
      assert.strictEqual(identitySafePrepared.reference.actionGuideEligibility.status, "eligible");
      assert.strictEqual(identitySafePrepared.reference.action[0].role, "ACTION_GUIDANCE_ONLY");
      assert.strictEqual(identitySafePrepared.requestPayload.input_fidelity, "high");
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-openai-scene-adapter-"));
    const previousOverride = process.env.ADAPTER_OVERRIDE;
    try {
      process.env.ADAPTER_OVERRIDE = "openai_scene_image";
      const providerAdapterInterface = createProviderAdapterInterface({
        dataRoot: path.join(tempRoot, "provider-adapters"),
        openAiAdapterEnabled: true,
        openAiApiKey: "test-key",
        fetchImpl: async () => ({
          ok: true,
          status: 200,
          async json() {
            return createResponseBody();
          },
        }),
      });
      const result = await providerAdapterInterface.executeWithAdapter(
        createSceneProviderExecutionPlan(),
        createImageRenderRequest(),
        {}
      );
      assert.strictEqual(result.adapterId, "openai_provider_adapter_v1");
      assert.strictEqual(result.providerMetadata.executionMode, "openai_scene_image_v1");
      assert.strictEqual(result.mediaOutputs[0].containsMascotReference, true);
    } finally {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    }
  }

  {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-openai-manager-"));
    const previousApiKey = process.env.OPENAI_API_KEY;
    try {
      process.env.OPENAI_API_KEY = "test-key";
      const providerManagerService = createProviderManagerService({
        dataRoot: path.join(tempRoot, "provider-manager"),
      });
      const renderRequest = createImageRenderRequest();
      const renderPlan = {
        contractName: "RenderPlan",
        contractVersion: "1.0.0",
        producer: "render_brain",
        renderPlanId: "render_plan_environment_test_v1",
        directionBlueprintId: "direction_blueprint_environment_test_v1",
        characterPerformanceId: "character_performance_environment_test_v1",
        characterBibleVersion: "1.0.0",
        childId: "maya_child",
        lessonId: "lesson_blueprint_environment_test_v1",
        performanceId: "performance_blueprint_environment_test_v1",
        producedAt: "2026-06-29T00:00:00.000Z",
        generatedAt: "2026-06-29T00:00:00.000Z",
        selectedMediaType: MEDIA_TYPES.STATIC_IMAGE,
        mediaTypeDecision: {
          mediaType: MEDIA_TYPES.STATIC_IMAGE,
          reason: ["Static educational environment image requested."],
        },
        capabilityRequirements: {
          requiredCapabilities: ["image_generation", "sensory_safe_output", "provenance_tracking"],
          optionalCapabilities: ["reference_character"],
          availableCapabilities: ["image_generation", "sensory_safe_output", "provenance_tracking"],
          missingRequiredCapabilities: [],
          missingOptionalCapabilities: [],
          matchConfidence: 0.9,
          matchReason: "Static image provider capabilities align.",
        },
        providerSelectionCriteria: {
          selectionBias: ["static_image"],
        },
        renderSteps: [],
        qualityRequirements: {
          reviewRequired: true,
        },
        fallbackPlan: {
          mode: "manual_review",
        },
        provenanceRequirements: {
          requiresTraceability: true,
        },
        explanation: {
          summary: "Static image render plan for provider selection test.",
        },
      };
      const eligible = providerManagerService.findEligibleProviders(renderPlan, renderRequest);
      const openAiEntry = eligible.find((entry) => entry.profile.profileId === "provider_profile_openai_image_v1");
      assert(openAiEntry);
      assert.strictEqual(openAiEntry.eligibilityResult.eligible, true);
      process.env.ADAPTER_OVERRIDE = "openai_scene_image";
      const sceneEligible = providerManagerService.findEligibleProviders(renderPlan, renderRequest);
      const openAiSceneEntry = sceneEligible.find((entry) => entry.profile.profileId === "provider_profile_openai_scene_image_v1");
      assert(openAiSceneEntry);
      assert.strictEqual(openAiSceneEntry.eligibilityResult.eligible, true);
    } finally {
      delete process.env.ADAPTER_OVERRIDE;
      if (previousApiKey == null) {
        delete process.env.OPENAI_API_KEY;
      } else {
        process.env.OPENAI_API_KEY = previousApiKey;
      }
    }
  }

  {
    if (!process.env.OPENAI_API_KEY) {
      console.log("SKIP openai-provider-adapter integration: OPENAI_API_KEY not configured");
    } else {
      const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-openai-runtime-"));
      const missionRuntimeService = createMissionRuntimeService({
        dataRoot: path.join(tempRoot, "mission-runtime"),
      });
      const result = await missionRuntimeService.runMissionToCompletion(
        {
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          priority: 1,
          metadata: { source: "openai_integration_test" },
        },
        {
          adapterId: "openai_provider_adapter_v1",
        }
      );
      assert.strictEqual(result.providerExecutionResult.providerMetadata.executionMode, "openai_image_v1");
    }
  }
}

module.exports = {
  createImageRenderRequest,
  createProviderExecutionPlan,
  runOpenAiProviderAdapterTests,
};

if (require.main === module) {
  runOpenAiProviderAdapterTests()
    .then(() => {
      console.log("OpenAI Provider Adapter tests PASS");
    })
    .catch((error) => {
      console.error("OpenAI Provider Adapter tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
