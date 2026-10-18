import {
  APPROVED_YIMMA_MASCOT_IDENTITY_DESCRIPTION,
  APPROVED_YIMMA_MASCOT_REFERENCE_PATH,
  APPROVED_YIMMA_MASCOT_REFERENCE_URI,
  getBrushHairSceneVisualPreset,
} from "../data/lessonSceneAssetLibrary";
import type { LessonSceneAsset, LessonSceneAssetBundle } from "../types/lesson-scene-asset";
import type { SceneGenerationJob } from "../types/scene-generation-job";
import type { YimmaRenderPlan, RenderPlanScene } from "../types/yimma-render-plan";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 220) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function isBrushHairPlan(renderPlan: YimmaRenderPlan) {
  const text = `${renderPlan.title} ${renderPlan.environment}`.toLowerCase();
  return text.includes("brush hair");
}

function getRequiredObjects(scene: RenderPlanScene) {
  return scene.props.map((prop) => prop.label);
}

const IDENTITY_LOCK_VERSION = "v2-face-lock";

const SCENE_PROMPT_SECTIONS = {
  visualStyle: [
    "Ultra-high-quality 3D animated film style.",
    "Quality level comparable to top-tier Leonardo AI, Pixar-quality educational content, DreamWorks-quality character rendering, cinematic children's animation, highly polished textures, professional lighting, soft global illumination, realistic materials, gentle depth of field, visually rich but calm.",
  ],
  characterConsistency: [
    "Use the approved Yimma mascot exactly as provided.",
    "Use the provided reference image as the exact character.",
    "Yimma is the official pale pink axolotl-style mascot used in the app, with side gill frills, large purple eyes, forehead freckles, a small simple mouth, and the same child-friendly face and proportions.",
    "The attached reference image is the exact approved Yimma mascot.",
    "Yimma must remain consistent with the approved app mascot.",
    "Do not add clothing, overalls, shirts, costumes, or accessories.",
    "Do not create a new animal, chick, bird, duck, monster, or alternate character.",
    "Do not redesign Yimma.",
    "Do not redesign, reinterpret, stylize, simplify, or remix the character.",
    "Treat the supplied references as the definitive character model.",
    "Do not alter the body shape, head shape, eyes, mouth, freckles, gill frills, color palette, or proportions.",
    "Preserve exactly: facial proportions, head shape, eye size, eye spacing, eye color, iris shape, eyelids, freckles, cheek blush, mouth shape, gill count, gill curvature, body proportions, tail shape, skin tone, and render style.",
    "The only things that may change are pose, body position, arm position, camera angle, lighting, and environment.",
    "Yimma must appear naturally integrated into the environment.",
  ],
  environmentRules: [
    "A calm, clean, child-friendly bathroom.",
    "Include sink, mirror, countertop, soft towels, and a gentle pastel color palette.",
    "The environment should feel warm, safe, predictable, and autism-friendly.",
    "No clutter and no distracting background objects.",
  ],
  cameraRules: [
    "Medium-wide cinematic shot.",
    "Show Yimma, sink, mirror, countertop, and hairbrush inside one unified frame.",
    "No cropped character parts and no close-up object shots.",
    "The entire scene should read instantly.",
  ],
  lightingRules: [
    "Soft morning light.",
    "Warm and inviting.",
    "Gentle shadows and high-quality cinematic illumination.",
    "No harsh lighting and no dark corners.",
  ],
  autismFriendlyRules: [
    "Keep the scene calm, low-stimulation, and easy for an autistic child to understand.",
    "One clear teaching action at a time.",
    "Use educational storytelling instead of flashcard presentation.",
    "Guide the child gently without pressure.",
  ],
  forbiddenElements: [
    "Do not use floating cards, flashcards, stickers, white squares, object labels, icons, arrows, UI panels, educational overlays, pasted mascot images, separated objects, collage layouts, split-screen layouts, infographic style compositions, or stock illustration style.",
    "Do not generate a new mascot species, alternate character, chick, bird, duck, monster, or redesigned Yimma.",
    "Generate one fully integrated image where everything exists inside the same physical scene.",
  ],
};

const MASCOT_IDENTITY_LOCK_TEXT =
  "The attached reference image is the exact approved Yimma mascot. Do not redesign or reinterpret the character. Preserve exactly: facial proportions, head shape, eye size, eye spacing, eye color, iris shape, eyelids, freckles, cheek blush, mouth shape, gill count, gill curvature, body proportions, tail shape, skin tone, and render style. Preserve the pale pink axolotl body, large purple eyes, rounded face, forehead freckles, soft side gill frills, small simple mouth, and the same child-friendly identity across every scene. The only things that may change are pose, body position, arm position, camera angle, lighting, and environment. Do not add clothing, overalls, shirts, costumes, or accessories. Do not invent a new character. Do not create a chick, duck, bird, monster, alternate mascot, or redesigned version. Treat the supplied references as the definitive character model.";

const BRUSH_HAIR_SCENE_GENERATION_PLAN: Record<
  number,
  {
    canGeneratePremiumImage: boolean;
    requiresMascotReference: boolean;
    generationPriority: number;
    fallbackAllowed: boolean;
  }
> = {
  1: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 2, fallbackAllowed: true },
  2: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 1, fallbackAllowed: true },
  3: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 3, fallbackAllowed: true },
  4: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 4, fallbackAllowed: true },
  5: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 5, fallbackAllowed: true },
  6: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 6, fallbackAllowed: true },
  7: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 7, fallbackAllowed: true },
  8: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 8, fallbackAllowed: true },
  9: { canGeneratePremiumImage: true, requiresMascotReference: true, generationPriority: 9, fallbackAllowed: true },
};

function joinPromptSection(title: string, lines: string[]) {
  return `${title}: ${lines.join(" ")}`;
}

function buildSceneTwoFullScenePrompt(scene: RenderPlanScene, requiredObjects: string[]) {
  const objectText = requiredObjects.join(", ");

  return cleanText(
    [
      "MISSION: Brush Hair.",
      "SCENE: Scene 2 - Find the Hairbrush.",
      "Create a premium animated educational scene for children ages 3-10, including autistic children.",
      joinPromptSection("VISUAL STYLE", SCENE_PROMPT_SECTIONS.visualStyle),
      joinPromptSection("CHARACTER", SCENE_PROMPT_SECTIONS.characterConsistency),
      joinPromptSection("ENVIRONMENT", SCENE_PROMPT_SECTIONS.environmentRules),
      "EDUCATIONAL GOAL: Teach the child to visually identify the hairbrush before attempting to use it. The brush should be easy to locate but not artificially highlighted. The child should naturally understand: That is the brush I need.",
      `SCENE ACTION: Yimma stands near the sink and mirror. Yimma is actively searching for the hairbrush. Yimma's eyes and body orientation guide attention toward the brush. The hairbrush is resting naturally on the countertop near the sink. Yimma has not picked it up yet. This is a discovery moment. Required objects inside the scene: ${objectText}.`,
      joinPromptSection("CAMERA", SCENE_PROMPT_SECTIONS.cameraRules),
      joinPromptSection("LIGHTING", SCENE_PROMPT_SECTIONS.lightingRules),
      "EMOTIONAL TONE: Calm. Encouraging. Safe. Supportive. Curious. Confident. The child should feel guided, not pressured.",
      joinPromptSection("AUTISM-FRIENDLY RULES", SCENE_PROMPT_SECTIONS.autismFriendlyRules),
      joinPromptSection("FORBIDDEN", SCENE_PROMPT_SECTIONS.forbiddenElements),
      `MASCOT IDENTITY LOCK: ${MASCOT_IDENTITY_LOCK_TEXT}`,
      "CRITICAL RULES: Prioritize one integrated cinematic scene, professional animated-film quality, natural placement of Yimma in the environment, natural placement of educational objects, and educational storytelling instead of flashcard presentation.",
      "REFERENCE LOCK: Use the provided reference image as the exact character identity. Facial identity is immutable. Preserve exactly the approved face, eye proportions, eye spacing, purple irises, freckles, cheek blush, mouth shape, gill count, gill curvature, body proportions, tail shape, pale pink skin tone, and material/render style. Only pose, body position, arm position, camera angle, lighting, and environment may change.",
      "FINAL TEST: If a parent saw this image without explanation, they should believe it came from a premium animated children's learning film rather than an AI-generated worksheet or flashcard.",
    ].join(" "),
    2600
  );
}

function buildDefaultFullScenePrompt(scene: RenderPlanScene, requiredObjects: string[]) {
  const actionText = cleanText(scene.actions[0]?.instruction || scene.teachingGoal, 120);
  const environment = cleanText(scene.background.label, 80);
  const focusObject = cleanText(scene.camera.focusObject || "main learning object", 60);
  const objectsText = requiredObjects.join(", ");

  return cleanText(
    `Create a polished full-scene educational 3D animation frame for Yimma. Show Yimma naturally inside a calm child-friendly ${environment}. The scene should visually teach this one action: ${actionText}. Make ${focusObject} the clear visual focus. Include ${objectsText} as natural parts of the environment when needed for the action. Keep the approved Yimma mascot design consistent with the same colors, proportions, face, freckles, gill frills, cheek blush, tail shape, material quality, and calm educational personality. ${MASCOT_IDENTITY_LOCK_TEXT} Do not add clothing, overalls, shirts, or accessories. Use warm pastel lighting, a clean cinematic composition, low stimulation, and one clear action at a time. No floating cards, no sticker icons, no pasted mascot cutouts, no object labels, no UI panels inside the image, no white square overlays, and no separated prop cards. The result should look like a still frame from a high-quality educational animated video.`,
    1600
  );
}

function getPromptQualityIssues(
  prompt: string,
  scene: RenderPlanScene,
  requiredObjects: string[]
) {
  const normalized = prompt.toLowerCase();
  const issues: string[] = [];
  const expectedTerms = ["full-scene", "yimma", "bathroom", "hairbrush", "mirror", "sink"];
  const requiredActionText = cleanText(scene.actions[0]?.instruction || scene.teachingGoal, 80).toLowerCase();
  const requiredActionKeywords = requiredActionText
    .split(/[^a-z]+/)
    .filter((token) => token.length >= 4);

  if (normalized.includes("simple autism-friendly composition")) {
    issues.push("Prompt still uses old composition-style wording instead of integrated full-scene wording.");
  }

  if (normalized.includes("separate icons") || normalized.includes("sticker-like")) {
    issues.push("Prompt still allows separate icon or sticker-like scene construction.");
  }

  if (!normalized.includes("approved yimma mascot")) {
    issues.push("Prompt is missing the approved Yimma mascot consistency requirement.");
  }

  if (!normalized.includes("pale pink")) {
    issues.push("Prompt is missing Yimma's pale pink axolotl color requirement.");
  }

  if (!normalized.includes("do not add clothing")) {
    issues.push("Prompt is missing the no-clothing identity lock.");
  }

  if (!normalized.includes("do not alter the body shape")) {
    issues.push("Prompt is missing the exact-shape preservation requirement.");
  }

  if (!normalized.includes("facial identity is immutable")) {
    issues.push("Prompt is missing the immutable facial identity lock.");
  }

  if (!normalized.includes("preserve exactly: facial proportions")) {
    issues.push("Prompt is missing the exact facial feature preservation list.");
  }

  if (!normalized.includes("only pose, body position, arm position, camera angle, lighting, and environment may change")) {
    issues.push("Prompt is missing the allowed-changes-only identity rule.");
  }

  if (!normalized.includes("do not create a new animal")) {
    issues.push("Prompt is missing the alternate-character prohibition.");
  }

  if (!normalized.includes("same character across every scene")) {
    issues.push("Prompt is missing cross-scene mascot identity continuity.");
  }

  if (!normalized.includes("no floating cards")) {
    issues.push("Prompt is missing the no-floating-cards quality guard.");
  }

  if (!normalized.includes("high-quality educational animated video")) {
    issues.push("Prompt is missing the final full-scene quality target.");
  }

  if (!normalized.includes("one clear teaching action")) {
    issues.push("Prompt is missing the one-clear-action teaching rule.");
  }

  if (!requiredActionKeywords.some((token) => normalized.includes(token))) {
    issues.push("Prompt may not strongly reflect the required visual action.");
  }

  if (scene.order === 2) {
    expectedTerms.forEach((term) => {
      if (!normalized.includes(term)) {
        issues.push(`Prompt is missing required Scene 2 context: ${term}.`);
      }
    });
  }

  requiredObjects.forEach((objectLabel) => {
    const token = objectLabel.toLowerCase();
    if (token && !normalized.includes(token)) {
      issues.push(`Prompt is missing required object context: ${objectLabel}.`);
    }
  });

  return issues;
}

function buildVisualPrompt(scene: RenderPlanScene) {
  const requiredObjects = getRequiredObjects(scene);

  if (scene.order === 2) {
    return buildSceneTwoFullScenePrompt(scene, requiredObjects);
  }

  return buildDefaultFullScenePrompt(scene, requiredObjects);
}

function buildSceneAsset(
  missionId: string,
  scene: RenderPlanScene
): LessonSceneAsset {
  const preset = getBrushHairSceneVisualPreset(scene.order);
  const visualPrompt = buildVisualPrompt(scene);
  const promptQualityIssues = getPromptQualityIssues(
    visualPrompt,
    scene,
    getRequiredObjects(scene)
  );
  const qualityNotes = [
    ...promptQualityIssues.map((issue) => `Prompt quality gate: ${issue}`),
    ...(preset?.qualityNotes ?? [
      "No scene visual preset is available yet.",
      "Use the emergency lesson renderer fallback for this scene.",
    ]),
  ];
  const qualityChecklist = [
    ...(promptQualityIssues.length
      ? ["Prompt quality gate must pass before approving a final full-scene image."]
      : ["Prompt quality gate passed for full-scene generation intent."]),
    ...(preset?.qualityChecklist ?? [
      "Scene should show one clear action.",
      "Scene should preserve Yimma's approved look.",
      "Scene should keep the environment calm and predictable.",
      "Scene should help the child understand the skill visually.",
    ]),
  ];
  const generationPlan = BRUSH_HAIR_SCENE_GENERATION_PLAN[scene.order] || {
    canGeneratePremiumImage: false,
    requiresMascotReference: true,
    generationPriority: scene.order,
    fallbackAllowed: true,
  };

  return {
    id: uid(`lesson_scene_asset_${scene.order}`),
    missionId,
    sceneId: scene.id,
    sceneNumber: scene.order,
    title: cleanText(scene.sceneTitle, 120),
    visualPrompt,
    identityLockVersion: IDENTITY_LOCK_VERSION,
    approvedMascotReferenceUri: APPROVED_YIMMA_MASCOT_REFERENCE_URI,
    approvedMascotReferenceAssetPath: APPROVED_YIMMA_MASCOT_REFERENCE_PATH,
    mascotReferenceRequired: true,
    mascotLockStrength: "reference_locked",
    mascotIdentityDescription: APPROVED_YIMMA_MASCOT_IDENTITY_DESCRIPTION,
    canGeneratePremiumImage: generationPlan.canGeneratePremiumImage,
    requiresMascotReference: generationPlan.requiresMascotReference,
    generationPriority: generationPlan.generationPriority,
    fallbackAllowed: generationPlan.fallbackAllowed,
    fullSceneAssetUri: preset?.fullSceneAssetUri,
    fullSceneImageSource: preset?.fullSceneImageSource ?? null,
    assetUri: preset?.assetUri,
    imageSource: null,
    fallbackAssetUri: preset?.fallbackAssetUri,
    fallbackImageSource: preset?.composition.backgroundSource ?? null,
    status: preset?.status ?? "missing",
    qualityNotes,
    qualityChecklist,
    mascotConsistencyRules: [
      "Use the approved Yimma mascot only.",
      "Keep Yimma's colors, proportions, and face consistent.",
      "Do not redesign Yimma between scenes.",
      "Keep the educational tone calm and supportive.",
      APPROVED_YIMMA_MASCOT_IDENTITY_DESCRIPTION,
    ],
    educationalAction: cleanText(scene.actions[0]?.instruction || scene.teachingGoal, 140),
    autismFriendlyTeachingPurpose:
      preset?.autismFriendlyTeachingPurpose ??
      "Support one calm, easy-to-understand learning action at a time.",
    requiredVisualAction:
      preset?.requiredVisualAction ??
      cleanText(scene.actions[0]?.instruction || scene.teachingGoal, 140),
    environment: cleanText(scene.background.label, 120),
    requiredObjects: getRequiredObjects(scene),
    composition: preset?.composition,
  };
}

export function generateLessonSceneAssetBundle(
  renderPlan: YimmaRenderPlan
): LessonSceneAssetBundle | null {
  if (!isBrushHairPlan(renderPlan)) {
    return null;
  }

  return {
    id: uid("lesson_scene_asset_bundle"),
    missionId: renderPlan.missionId,
    title: `${cleanText(renderPlan.title, 100)} Scene Assets`,
    scenes: renderPlan.scenes
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((scene) => buildSceneAsset(renderPlan.missionId, scene)),
  };
}

export function attachApprovedRuntimeSceneAssets(
  sceneAssetBundle: LessonSceneAssetBundle,
  jobs: SceneGenerationJob[]
): LessonSceneAssetBundle {
  const approvedJobs = jobs
    .filter((job) => job.status === "approved" && job.resultAsset?.status === "attached")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  if (!approvedJobs.length) return sceneAssetBundle;

  const latestApprovedByScene = new Map<number, SceneGenerationJob>();
  approvedJobs.forEach((job) => {
    if (!latestApprovedByScene.has(job.sceneNumber)) {
      latestApprovedByScene.set(job.sceneNumber, job);
    }
  });

  return {
    ...sceneAssetBundle,
    scenes: sceneAssetBundle.scenes.map((sceneAsset) => {
      const matchingJob = latestApprovedByScene.get(sceneAsset.sceneNumber);

      if (!matchingJob?.resultAsset?.assetUri) {
        return sceneAsset;
      }

      return {
        ...sceneAsset,
        runtimeFullSceneAssetUri: matchingJob.resultAsset.assetUri,
        status: "approved",
        qualityNotes: [
          "Approved runtime-generated full-scene asset is attached.",
          ...sceneAsset.qualityNotes,
        ],
      };
    }),
  };
}

export function attachReadyRuntimeSceneAssets(
  sceneAssetBundle: LessonSceneAssetBundle,
  jobs: SceneGenerationJob[]
): LessonSceneAssetBundle {
  const readyJobs = jobs
    .filter(
      (job) =>
        (job.status === "generated" || job.status === "approved") &&
        job.resultAsset?.status === "attached" &&
        Boolean(job.resultAsset?.assetUri)
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  if (!readyJobs.length) return sceneAssetBundle;

  const latestReadyByScene = new Map<number, SceneGenerationJob>();
  readyJobs.forEach((job) => {
    if (!latestReadyByScene.has(job.sceneNumber)) {
      latestReadyByScene.set(job.sceneNumber, job);
    }
  });

  return {
    ...sceneAssetBundle,
    scenes: sceneAssetBundle.scenes.map((sceneAsset) => {
      const matchingJob = latestReadyByScene.get(sceneAsset.sceneNumber);

      if (!matchingJob?.resultAsset?.assetUri) {
        return sceneAsset;
      }

      const isApproved = matchingJob.status === "approved";

      return {
        ...sceneAsset,
        runtimeFullSceneAssetUri: matchingJob.resultAsset.assetUri,
        status: isApproved ? "approved" : "draft",
        qualityNotes: [
          isApproved
            ? "Approved runtime-generated full-scene asset is attached."
            : "Runtime-generated full-scene asset is attached and ready for caregiver review.",
          ...sceneAsset.qualityNotes,
        ],
      };
    }),
  };
}
