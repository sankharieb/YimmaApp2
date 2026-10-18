import type {
  LessonSceneAssetComposition,
  LessonSceneAssetLayer,
} from "../types/lesson-scene-asset";

type SceneVisualPreset = {
  status: "draft" | "approved" | "missing";
  fullSceneAssetUri?: string;
  fullSceneImageSource?: any;
  assetUri?: string;
  fallbackAssetUri?: string;
  qualityNotes: string[];
  qualityChecklist: string[];
  autismFriendlyTeachingPurpose: string;
  requiredVisualAction: string;
  composition: LessonSceneAssetComposition;
};

export const APPROVED_YIMMA_MASCOT_REFERENCE_URI =
  "local://mascot-reference/official-yimma-axolotl";
export const APPROVED_YIMMA_MASCOT_REFERENCE_PATH =
  "assets/mascot/poses/mascot_pose_idle.png";
export const APPROVED_YIMMA_MASCOT_IDENTITY_DESCRIPTION =
  "Use the provided reference image as the exact character. Do not add clothing. Do not alter the body shape, head shape, eyes, mouth, freckles, gill frills, color palette, or proportions. Preserve the pale pink axolotl body, large purple eyes, rounded face, forehead freckles, soft side gill frills, small simple mouth, and the same child-friendly identity across every scene. Do not invent a new character. Do not create a chick, duck, bird, monster, alternate mascot, or redesigned version.";

const bathroomBackground = require("../assets/environments/background/background_bathroom.png");
const scene01Full = require("../assets/lesson-scenes/brush-hair/scene-01-walk-to-mirror.png");
const mirrorObject = require("../assets/environments/bathroom/object_mirror.png");
const sinkObject = require("../assets/environments/bathroom/object_sink.png");
const hairbrushObject = require("../assets/environments/hygiene/object_hairbrush.png");

const mascotGuideForward = require("../assets/mascot/poses/mascot_pose_guide_forward.png");
const mascotLookRight = require("../assets/mascot/poses/mascot_pose_look_right.png");
const mascotHelp = require("../assets/mascot/poses/mascot_expression_help.png");
const mascotBrush = require("../assets/mascot/poses/mascot_pose_brush_hair_v1.png");
const mascotThink = require("../assets/mascot/expressions/mascot_expression_think.png");
const mascotCelebrate = require("../assets/mascot/poses/mascot_pose_celebrate_v4.png");

function objectLayer(
  id: string,
  label: string,
  imageSource: any,
  placement: LessonSceneAssetLayer["placement"]
): LessonSceneAssetLayer {
  return {
    id,
    label,
    assetUri: `local://lesson-objects/${id}`,
    imageSource,
    placement,
  };
}

const brushHairScenePresets: Record<number, SceneVisualPreset> = {
  1: {
    status: "approved",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-01-walk-to-mirror.png",
    fullSceneImageSource: scene01Full,
    assetUri: "local://lesson-scenes/brush-hair/scene-1",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: [
      "Local test full-scene asset is attached for Scene 1 override validation.",
      "Fallback composition remains available as backup only.",
    ],
    qualityChecklist: [
      "Yimma is visibly walking toward the mirror.",
      "The mirror is easy to identify at a glance.",
      "The bathroom remains calm and uncluttered.",
      "One clear action is shown with no extra distractions.",
    ],
    autismFriendlyTeachingPurpose: "Teach the child where the brushing routine begins.",
    requiredVisualAction: "Yimma walks calmly toward the mirror.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "guide_forward",
      mascotAssetUri: "local://mascot/guide_forward",
      mascotSource: mascotGuideForward,
      mascotPlacement: { x: 0.08, y: 0.34, width: 0.32, height: 0.5, emphasis: "high" },
      focalObject: "mirror",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.17,
          height: 0.29,
          emphasis: "high",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.61,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "medium",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.62,
          y: 0.61,
          width: 0.12,
          height: 0.12,
          rotate: "-18deg",
          emphasis: "low",
        }),
      ],
    },
  },
  2: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-02-find-hairbrush.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-2",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Approved full-scene visual is not attached yet."],
    qualityChecklist: [
      "The brush is the obvious focus object.",
      "Yimma's attention clearly points toward the brush.",
      "Mirror and sink stay secondary.",
      "The scene supports object identification before action.",
    ],
    autismFriendlyTeachingPurpose: "Help the child find the brush before trying to use it.",
    requiredVisualAction: "Yimma notices and looks toward the hairbrush.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "look_right",
      mascotAssetUri: "local://mascot/look_right",
      mascotSource: mascotLookRight,
      mascotPlacement: { x: 0.18, y: 0.34, width: 0.3, height: 0.5, emphasis: "medium" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "low",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.58,
          y: 0.58,
          width: 0.18,
          height: 0.16,
          rotate: "-20deg",
          emphasis: "high",
        }),
      ],
    },
  },
  3: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-03-pick-up-brush.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-3",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Shows Yimma reaching for the brush with the hand area emphasized."],
    qualityChecklist: [
      "The brush clearly moves into Yimma's hand area.",
      "The child can tell the brush is being picked up.",
      "No unrelated objects compete with the action.",
      "The grasp action looks gentle and controlled.",
    ],
    autismFriendlyTeachingPurpose: "Teach the child how to begin the action safely and clearly.",
    requiredVisualAction: "Yimma picks up the brush and holds it.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "help",
      mascotAssetUri: "local://mascot/help",
      mascotSource: mascotHelp,
      mascotPlacement: { x: 0.18, y: 0.32, width: 0.31, height: 0.52, emphasis: "high" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "low",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.44,
          y: 0.51,
          width: 0.16,
          height: 0.16,
          rotate: "-35deg",
          emphasis: "high",
        }),
      ],
    },
  },
  4: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-04-place-brush-on-hair.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-4",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Places the brush near the top of Yimma's hair area."],
    qualityChecklist: [
      "The brush is visibly placed on the hair area.",
      "The brush does not touch the cheek, eyes, or mouth.",
      "The head and hair placement are easy to understand.",
      "The scene shows one preparation action only.",
    ],
    autismFriendlyTeachingPurpose: "Teach the correct placement before the brushing motion starts.",
    requiredVisualAction: "Yimma places the brush on top of the hair.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "brush",
      mascotAssetUri: "local://mascot/brush",
      mascotSource: mascotBrush,
      mascotPlacement: { x: 0.16, y: 0.3, width: 0.32, height: 0.54, emphasis: "high" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "medium",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.34,
          y: 0.27,
          width: 0.12,
          height: 0.13,
          rotate: "-48deg",
          emphasis: "high",
        }),
      ],
    },
  },
  5: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-05-brush-down-slowly.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-5",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Shows a downward brushing pose with the brush close to the hair area."],
    qualityChecklist: [
      "The brush motion clearly goes downward.",
      "The stroke looks slow and calm.",
      "Hair remains the focus of the action.",
      "The child can identify the brushing direction without reading text.",
    ],
    autismFriendlyTeachingPurpose: "Teach the core brushing motion in a calm predictable way.",
    requiredVisualAction: "Yimma brushes downward slowly.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "brush",
      mascotAssetUri: "local://mascot/brush",
      mascotSource: mascotBrush,
      mascotPlacement: { x: 0.16, y: 0.3, width: 0.32, height: 0.54, emphasis: "high" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "medium",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.37,
          y: 0.38,
          width: 0.11,
          height: 0.15,
          rotate: "-58deg",
          emphasis: "high",
        }),
      ],
    },
  },
  6: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-06-brush-one-side.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-6",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Emphasizes one side of the hair for side-by-side learning."],
    qualityChecklist: [
      "One side of the hair is clearly distinguished.",
      "The brush remains on hair, not the face.",
      "The child can tell this is a separate side step.",
      "The scene stays visually simple.",
    ],
    autismFriendlyTeachingPurpose: "Break the brushing task into smaller, easier sections.",
    requiredVisualAction: "Yimma brushes one side of the hair.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "brush",
      mascotAssetUri: "local://mascot/brush",
      mascotSource: mascotBrush,
      mascotPlacement: { x: 0.16, y: 0.3, width: 0.32, height: 0.54, emphasis: "high" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "medium",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.31,
          y: 0.41,
          width: 0.11,
          height: 0.15,
          rotate: "-55deg",
          emphasis: "high",
        }),
      ],
    },
  },
  7: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-07-brush-other-side.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-7",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Moves the brush slightly to the other side for visual differentiation."],
    qualityChecklist: [
      "The other side of the hair is clearly shown.",
      "The action is visually different from the previous side.",
      "The brush remains controlled and calm.",
      "The child can understand both-sides completion.",
    ],
    autismFriendlyTeachingPurpose: "Teach that brushing happens on both sides in a predictable order.",
    requiredVisualAction: "Yimma brushes the other side of the hair.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "brush",
      mascotAssetUri: "local://mascot/brush",
      mascotSource: mascotBrush,
      mascotPlacement: { x: 0.16, y: 0.3, width: 0.32, height: 0.54, emphasis: "high" },
      focalObject: "hairbrush",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.69,
          y: 0.21,
          width: 0.16,
          height: 0.27,
          emphasis: "medium",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.6,
          y: 0.52,
          width: 0.25,
          height: 0.22,
          emphasis: "low",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.4,
          y: 0.43,
          width: 0.11,
          height: 0.15,
          rotate: "-46deg",
          emphasis: "high",
        }),
      ],
    },
  },
  8: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-08-check-mirror.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-8",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Pulls mirror checking back into focus for the completion check."],
    qualityChecklist: [
      "The mirror is the main focus again.",
      "Hair appears neat or finished.",
      "Yimma is calmly checking the result.",
      "The child can understand how to know the step is done.",
    ],
    autismFriendlyTeachingPurpose: "Teach the child how to check whether brushing is finished.",
    requiredVisualAction: "Yimma looks in the mirror to check neat hair.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "think",
      mascotAssetUri: "local://mascot/think",
      mascotSource: mascotThink,
      mascotPlacement: { x: 0.18, y: 0.32, width: 0.31, height: 0.52, emphasis: "medium" },
      focalObject: "mirror",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.64,
          y: 0.18,
          width: 0.22,
          height: 0.34,
          emphasis: "high",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.58,
          y: 0.52,
          width: 0.27,
          height: 0.22,
          emphasis: "medium",
        }),
        objectLayer("hairbrush", "Hairbrush", hairbrushObject, {
          x: 0.5,
          y: 0.58,
          width: 0.12,
          height: 0.12,
          rotate: "-10deg",
          emphasis: "low",
        }),
      ],
    },
  },
  9: {
    status: "missing",
    fullSceneAssetUri: "local://lesson-scenes/brush-hair/scene-09-celebrate.png",
    assetUri: "local://lesson-scenes/brush-hair/scene-9",
    fallbackAssetUri: "local://lesson-backgrounds/bathroom",
    qualityNotes: ["Uses the approved celebration pose for a child-facing finish."],
    qualityChecklist: [
      "Yimma's celebration is clearly positive but calm.",
      "The finished routine feels successful.",
      "The scene avoids overstimulating effects.",
      "The child understands the routine is complete.",
    ],
    autismFriendlyTeachingPurpose: "End with calm positive reinforcement and a clear success signal.",
    requiredVisualAction: "Yimma celebrates calmly after brushing hair.",
    composition: {
      backgroundAssetUri: "local://lesson-backgrounds/bathroom",
      backgroundSource: bathroomBackground,
      mascotPose: "celebrate",
      mascotAssetUri: "local://mascot/celebrate",
      mascotSource: mascotCelebrate,
      mascotPlacement: { x: 0.28, y: 0.24, width: 0.36, height: 0.58, emphasis: "high" },
      focalObject: "yimma",
      objects: [
        objectLayer("mirror", "Mirror", mirrorObject, {
          x: 0.72,
          y: 0.2,
          width: 0.14,
          height: 0.23,
          emphasis: "low",
        }),
        objectLayer("sink", "Sink", sinkObject, {
          x: 0.62,
          y: 0.56,
          width: 0.22,
          height: 0.18,
          emphasis: "low",
        }),
      ],
    },
  },
};

export function getBrushHairSceneVisualPreset(sceneNumber: number): SceneVisualPreset | null {
  return brushHairScenePresets[sceneNumber] ?? null;
}
