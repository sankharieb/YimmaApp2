import { useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";

import type { RenderPlanScene } from "../../types/yimma-render-plan";

type Props = {
  scene: RenderPlanScene;
  progress: number;
  isPlaying: boolean;
  animatedProgress?: Animated.Value;
};

function getMascotScale(shot: RenderPlanScene["camera"]["shot"]) {
  if (shot === "close") return 1.05;
  if (shot === "wide") return 0.8;
  return 0.92;
}

function getAnchorStyle(anchor: "left" | "center" | "right") {
  if (anchor === "left") return { left: 18 };
  if (anchor === "center") return { left: "38%" as const };
  return { right: 18 };
}

function getPropStyle(anchor: "left" | "center" | "right") {
  if (anchor === "left") return { left: 22 };
  if (anchor === "center") return { left: "44%" as const };
  return { right: 22 };
}

function getPropTone(emphasis: "low" | "medium" | "high") {
  if (emphasis === "high") return "#FEF3C7";
  if (emphasis === "medium") return "#E0F2FE";
  return "#E5E7EB";
}

function getMascotLeft(anchor: "left" | "center" | "right") {
  if (anchor === "left") return 18;
  if (anchor === "center") return 138;
  return 236;
}

function clamp(value: number, min = 0, max = 1) {
  return Math.max(min, Math.min(value, max));
}

function getTransitionOpacity(progress: number, transitionType: RenderPlanScene["transition"]["type"]) {
  if (transitionType === "hold") return 1;
  if (transitionType === "fade") {
    if (progress < 0.12) return clamp(progress / 0.12, 0.35, 1);
    return 1;
  }
  return 1;
}

function getActionId(scene: RenderPlanScene) {
  return scene.actions[0]?.actionId ?? "";
}

function getSceneAccent(scene: RenderPlanScene) {
  const actionId = getActionId(scene);

  if (actionId === "celebrate_calmly") return "#10B981";
  if (actionId === "check_mirror") return "#2563EB";
  if (
    actionId === "brush_down_slowly" ||
    actionId === "brush_one_side" ||
    actionId === "brush_other_side"
  ) {
    return "#F59E0B";
  }

  if (actionId === "point_to_brush" || actionId === "pick_up_brush") return "#14B8A6";

  return "#F59E0B";
}

function getSceneStepIcon(scene: RenderPlanScene) {
  const actionId = getActionId(scene);

  if (actionId === "walk_to_mirror") return "1";
  if (actionId === "point_to_brush") return "2";
  if (actionId === "pick_up_brush") return "3";
  if (actionId === "place_brush_on_hair") return "4";
  if (actionId === "brush_down_slowly") return "5";
  if (actionId === "brush_one_side") return "6";
  if (actionId === "brush_other_side") return "7";
  if (actionId === "check_mirror") return "8";
  if (actionId === "celebrate_calmly") return "9";
  return `${scene.order}`;
}

function getSceneHelperText(scene: RenderPlanScene) {
  const actionId = getActionId(scene);

  if (actionId === "walk_to_mirror") return "Walk to the mirror";
  if (actionId === "point_to_brush") return "Look for the brush";
  if (actionId === "pick_up_brush") return "Pick up the brush";
  if (actionId === "place_brush_on_hair") return "Brush touches hair";
  if (actionId === "brush_down_slowly") return "Brush down slowly";
  if (actionId === "brush_one_side") return "Brush this side";
  if (actionId === "brush_other_side") return "Brush the other side";
  if (actionId === "check_mirror") return "Check the mirror";
  if (actionId === "celebrate_calmly") return "Great job";
  return "Watch Yimma";
}

function getStrokeCountLabel(scene: RenderPlanScene) {
  const actionId = getActionId(scene);

  if (actionId === "brush_down_slowly") return "Stroke 1";
  if (actionId === "brush_one_side") return "Stroke 2";
  if (actionId === "brush_other_side") return "Stroke 3";
  return null;
}

function getFocusKey(scene: RenderPlanScene) {
  const actionId = getActionId(scene);
  if (
    actionId === "pick_up_brush" ||
    actionId === "point_to_brush" ||
    actionId === "place_brush_on_hair" ||
    actionId === "brush_down_slowly" ||
    actionId === "brush_one_side" ||
    actionId === "brush_other_side"
  ) {
    return "hairbrush";
  }
  if (actionId === "walk_to_mirror" || actionId === "check_mirror") return "mirror";
  return scene.camera.focusObject.toLowerCase();
}

function getBrushInteractionState(scene: RenderPlanScene) {
  const actionId = getActionId(scene);

  if (actionId === "pick_up_brush") return "held_by_yimma" as const;
  if (actionId === "place_brush_on_hair") return "touching_hair" as const;
  if (
    actionId === "brush_down_slowly" ||
    actionId === "brush_one_side" ||
    actionId === "brush_other_side"
  ) {
    return "brushing_down" as const;
  }
  if (actionId === "celebrate_calmly") return "set_aside" as const;
  return "on_counter" as const;
}

function getBrushPlacement(
  scene: RenderPlanScene,
  progress: number
): {
  left: number;
  bottom: number;
  rotation: string;
  scale: number;
  emphasis: "low" | "medium" | "high";
} {
  const state = getBrushInteractionState(scene);
  const mascotLeft = getMascotLeft(scene.mascot.anchor);
  const counterLeft = 150;
  const counterBottom = 42;
  const handLeft = mascotLeft + 78;
  const handBottom = 102;
  const hairLeft = mascotLeft + 74;
  const hairBottom = 144;

  if (state === "held_by_yimma") {
    return {
      left: counterLeft + (handLeft - counterLeft) * progress,
      bottom: counterBottom + (handBottom - counterBottom) * progress,
      rotation: "-18deg",
      scale: 1 + progress * 0.06,
      emphasis: "high",
    };
  }

  if (state === "touching_hair") {
    return {
      left: handLeft + (hairLeft - handLeft) * progress,
      bottom: handBottom + (hairBottom - handBottom) * progress,
      rotation: "-30deg",
      scale: 1.08,
      emphasis: "high",
    };
  }

  if (state === "brushing_down") {
    return {
      left: hairLeft + 4,
      bottom: hairBottom - 42 * progress,
      rotation: "-38deg",
      scale: 1.1,
      emphasis: "high",
    };
  }

  if (state === "set_aside") {
    return {
      left: 164,
      bottom: 32,
      rotation: "10deg",
      scale: 0.92,
      emphasis: "low",
    };
  }

  return {
    left: counterLeft,
    bottom: counterBottom,
    rotation: "0deg",
    scale: 1,
    emphasis: "medium",
  };
}

function getAnimatedMascotStyle(
  scene: RenderPlanScene,
  animatedProgress?: Animated.Value
) {
  const actionId = getActionId(scene);
  const scale = getMascotScale(scene.camera.shot);

  if (!animatedProgress) {
    return { transform: [{ scale }] };
  }

  if (actionId === "walk_to_mirror") {
    return {
      transform: [
        { translateX: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 42] }) },
        { scale },
      ],
    };
  }

  if (actionId === "pick_up_brush") {
    return {
      transform: [
        { translateY: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) },
        { translateX: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) },
        { scale },
      ],
    };
  }

  if (actionId === "point_to_brush") {
    return {
      transform: [
        { translateX: animatedProgress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 4, 0] }) },
        { scale },
      ],
    };
  }

  if (actionId === "place_brush_on_hair") {
    return {
      transform: [
        { translateX: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [0, 16] }) },
        { translateY: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
        { scale },
      ],
    };
  }

  if (actionId === "brush_down_slowly") {
    return {
      transform: [
        { translateX: 18 },
        {
          translateY: animatedProgress.interpolate({
            inputRange: [0, 0.5, 1],
            outputRange: [0, -6, 12],
          }),
        },
        { scale },
      ],
    };
  }

  if (actionId === "celebrate_calmly") {
    return {
      transform: [
        { translateY: -8 },
        {
          translateX: animatedProgress.interpolate({
            inputRange: [0, 0.25, 0.5, 0.75, 1],
            outputRange: [0, 6, 0, -6, 0],
          }),
        },
        { scale },
      ],
    };
  }

  return { transform: [{ scale }] };
}

function getAnimatedBrushStyle(
  scene: RenderPlanScene,
  animatedProgress?: Animated.Value
) {
  const state = getBrushInteractionState(scene);
  const mascotLeft = getMascotLeft(scene.mascot.anchor);
  const counterLeft = 150;
  const counterBottom = 42;
  const handLeft = mascotLeft + 78;
  const handBottom = 102;
  const hairLeft = mascotLeft + 74;
  const hairBottom = 144;

  if (!animatedProgress) {
    const placement = getBrushPlacement(scene, 0);
    return {
      left: placement.left,
      bottom: placement.bottom,
      transform: [{ rotate: placement.rotation }, { scale: placement.scale }],
    };
  }

  if (state === "held_by_yimma") {
    return {
      left: animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [counterLeft, handLeft],
      }),
      bottom: animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [counterBottom, handBottom],
      }),
      transform: [
        { rotate: "-18deg" },
        { scale: animatedProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
      ],
    };
  }

  if (state === "touching_hair") {
    return {
      left: animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [handLeft, hairLeft],
      }),
      bottom: animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [handBottom, hairBottom],
      }),
      transform: [{ rotate: "-30deg" }, { scale: 1.08 }],
    };
  }

  if (state === "brushing_down") {
    return {
      left: hairLeft + 4,
      bottom: animatedProgress.interpolate({
        inputRange: [0, 1],
        outputRange: [hairBottom, hairBottom - 42],
      }),
      transform: [{ rotate: "-38deg" }, { scale: 1.1 }],
    };
  }

  if (state === "set_aside") {
    return {
      left: 164,
      bottom: 32,
      transform: [{ rotate: "10deg" }, { scale: 0.92 }],
    };
  }

  return {
    left: counterLeft,
    bottom: counterBottom,
    transform: [{ rotate: "0deg" }, { scale: 1 }],
  };
}

function YimmaCharacter({
  scene,
  isPlaying,
  animatedProgress,
}: {
  scene: RenderPlanScene;
  isPlaying: boolean;
  animatedProgress?: Animated.Value;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const motionStyle = getAnimatedMascotStyle(scene, animatedProgress);
  const accentColor = getSceneAccent(scene);
  const faceTone =
    scene.mascot.expression === "celebratory"
      ? "#F59E0B"
      : scene.mascot.expression === "encouraging"
        ? "#10B981"
        : scene.mascot.expression === "focused"
          ? "#2563EB"
          : "#111827";

  return (
    <Animated.View style={[styles.mascotWrap, getAnchorStyle(scene.mascot.anchor)]}>
      <Animated.View
        style={[
          styles.mascotBody,
          motionStyle,
          {
            opacity: isPlaying ? 1 : 0.94,
            borderColor: accentColor,
            shadowColor: accentColor,
            shadowOpacity: 0.16,
            shadowRadius: 10,
            elevation: 3,
          },
        ]}
      >
        {!imageFailed && scene.mascot.imageSource ? (
          <Image
            source={scene.mascot.imageSource}
            style={styles.mascotImage}
            resizeMode="contain"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View style={styles.mascotHead}>
            <View style={styles.eyeRow}>
              <View
                style={[
                  styles.eye,
                  scene.mascot.expression === "celebratory" ? styles.eyeHappy : null,
                ]}
              />
              <View
                style={[
                  styles.eye,
                  scene.mascot.expression === "celebratory" ? styles.eyeHappy : null,
                ]}
              />
            </View>
            <View
              style={[
                styles.mouth,
                { backgroundColor: faceTone },
                scene.mascot.expression === "focused"
                  ? styles.mouthFocused
                  : scene.mascot.expression === "celebratory"
                    ? styles.mouthHappy
                    : styles.mouthCalm,
              ]}
            />
          </View>
        )}
        <View style={styles.mascotTorso}>
          <Text style={styles.mascotLabel}>{scene.mascot.label}</Text>
          <Text style={styles.mascotPose}>{getSceneHelperText(scene)}</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

function SceneArrow({
  left,
  bottom,
  width,
  color,
}: {
  left: number;
  bottom: number;
  width: number;
  color: string;
}) {
  return (
    <>
      <View style={[styles.arrowLine, { left, bottom, width, backgroundColor: color }]} />
      <View style={[styles.arrowHead, { left: left + width - 3, bottom: bottom - 5, borderLeftColor: color }]} />
    </>
  );
}

function SceneTeachingOverlay({
  scene,
  progress,
}: {
  scene: RenderPlanScene;
  progress: number;
}) {
  const actionId = getActionId(scene);
  const mascotLeft = getMascotLeft(scene.mascot.anchor);
  const accentColor = getSceneAccent(scene);
  const strokeLabel = getStrokeCountLabel(scene);
  const pathWidth = 48 + Math.round(44 * progress);
  const handLeft = mascotLeft + 74;
  const handBottom = 112;
  const hairLeft = mascotLeft + 70;
  const hairBottom = 154;
  const brushTrailTop = hairBottom - 8;
  const brushTrailHeight = 56;

  return (
    <>
      <View style={[styles.stepIcon, { backgroundColor: accentColor }]}>
        <Text style={styles.stepIconText}>{getSceneStepIcon(scene)}</Text>
      </View>

      {actionId === "walk_to_mirror" ? (
        <>
          <SceneArrow left={mascotLeft + 104} bottom={118} width={pathWidth} color={accentColor} />
          <View style={[styles.mirrorFocusRing, { right: 36, bottom: 120, borderColor: accentColor }]} />
          <View style={[styles.walkPathDot, { left: mascotLeft + 98, bottom: 114, opacity: 0.35 }]} />
          <View style={[styles.walkPathDot, { left: mascotLeft + 126, bottom: 114, opacity: 0.55 }]} />
          <View style={[styles.walkPathDot, { left: mascotLeft + 154, bottom: 114, opacity: 0.85 }]} />
        </>
      ) : null}

      {actionId === "point_to_brush" ? (
        <>
          <SceneArrow left={mascotLeft + 92} bottom={122} width={42} color={accentColor} />
          <View style={[styles.propFocusHalo, { left: 138, bottom: 30, borderColor: accentColor }]} />
          <View style={[styles.lookBadge, { left: mascotLeft + 16, bottom: 176 }]}>
            <Text style={styles.lookBadgeText}>Look</Text>
          </View>
        </>
      ) : null}

      {actionId === "pick_up_brush" ? (
        <>
          <SceneArrow left={156} bottom={104} width={32} color={accentColor} />
          <View style={[styles.handFocusHalo, { left: handLeft - 16, bottom: handBottom - 12, borderColor: accentColor }]} />
        </>
      ) : null}

      {actionId === "place_brush_on_hair" ? (
        <>
          <SceneArrow left={handLeft + 10} bottom={handBottom + 30} width={28} color={accentColor} />
          <View style={[styles.hairTargetHalo, { left: hairLeft - 18, bottom: hairBottom - 12, borderColor: accentColor }]} />
        </>
      ) : null}

      {actionId === "brush_down_slowly" || actionId === "brush_one_side" || actionId === "brush_other_side" ? (
        <>
          <View
            style={[
              styles.brushTrail,
              {
                left:
                  actionId === "brush_one_side"
                    ? hairLeft - 10
                    : actionId === "brush_other_side"
                      ? hairLeft + 18
                      : hairLeft + 4,
                bottom: brushTrailTop - brushTrailHeight + 6,
                height: brushTrailHeight,
                borderColor: accentColor,
              },
            ]}
          />
          <SceneArrow
            left={
              actionId === "brush_one_side"
                ? hairLeft - 2
                : actionId === "brush_other_side"
                  ? hairLeft + 26
                  : hairLeft + 12
            }
            bottom={hairBottom + 14}
            width={2}
            color={accentColor}
          />
          <View
            style={[
              styles.hairSideHalo,
              actionId === "brush_one_side"
                ? { left: hairLeft - 24, bottom: hairBottom - 12 }
                : actionId === "brush_other_side"
                  ? { left: hairLeft + 4, bottom: hairBottom - 12 }
                  : { left: hairLeft - 10, bottom: hairBottom - 14 },
            ]}
          />
          {strokeLabel ? (
            <View style={[styles.strokeBadge, { borderColor: accentColor }]}>
              <Text style={[styles.strokeBadgeText, { color: accentColor }]}>{strokeLabel}</Text>
            </View>
          ) : null}
        </>
      ) : null}

      {actionId === "check_mirror" ? (
        <>
          <View style={[styles.mirrorCheckFrame, { right: 28, bottom: 58, borderColor: accentColor }]}>
            <Text style={styles.mirrorCheckText}>Neat hair</Text>
          </View>
          <View style={[styles.successCheck, { right: 46, bottom: 160, backgroundColor: accentColor }]}>
            <Text style={styles.successCheckText}>OK</Text>
          </View>
        </>
      ) : null}

      {actionId === "celebrate_calmly" ? (
        <>
          <View style={[styles.celebrationBadge, { borderColor: accentColor }]}>
            <Text style={[styles.celebrationBadgeTitle, { color: accentColor }]}>Great Job!</Text>
            <Text style={styles.celebrationBadgeText}>Hair is neat and calm.</Text>
          </View>
        </>
      ) : null}
    </>
  );
}

function RenderPropVisual({
  scene,
  assetId,
  label,
  anchor,
  emphasis,
  progress,
  animatedProgress,
}: {
  scene: RenderPlanScene;
  assetId: string;
  label: string;
  anchor: "left" | "center" | "right";
  emphasis: "low" | "medium" | "high";
  progress: number;
  animatedProgress?: Animated.Value;
}) {
  const focusKey = getFocusKey(scene);
  const isFocused = focusKey.includes(assetId) || assetId.includes(focusKey);
  const isBrush = assetId === "hairbrush";
  const brushPlacement = isBrush ? getBrushPlacement(scene, progress) : null;
  const brushState = isBrush ? getBrushInteractionState(scene) : null;
  const isEmphasized = isFocused || brushPlacement?.emphasis === "high";
  const animatedBrushStyle = isBrush ? getAnimatedBrushStyle(scene, animatedProgress) : null;
  const actionId = getActionId(scene);
  const isMirror = assetId === "mirror";
  const mirrorIsQuiet = isMirror && actionId === "point_to_brush";
  const mirrorIsLarge = isMirror && actionId === "check_mirror";
  const propOpacity = mirrorIsQuiet ? 0.55 : 1;
  const propScale = mirrorIsLarge ? 1.14 : isFocused ? 1.04 : 1;

  return (
    <Animated.View
      style={[
        styles.propWrap,
        isBrush ? undefined : getPropStyle(anchor),
        {
          backgroundColor: isBrush
            ? isEmphasized
              ? "#FEF3C7"
              : getPropTone(brushPlacement?.emphasis ?? emphasis)
            : isFocused
              ? "#FEF3C7"
              : getPropTone(emphasis),
          borderColor: isEmphasized ? "#F59E0B" : "#CBD5E1",
          shadowOpacity: isEmphasized ? 0.18 : 0,
          shadowRadius: isEmphasized ? 8 : 0,
          elevation: isEmphasized ? 2 : 0,
        },
        isBrush && brushPlacement
          ? animatedBrushStyle
          : null,
        !isBrush
          ? {
              opacity: propOpacity,
              transform: [{ scale: propScale }],
            }
          : null,
      ]}
    >
      {assetId === "hairbrush" ? (
        <View style={styles.brushShape}>
          <View style={styles.brushHead} />
          <View style={styles.brushHandle} />
        </View>
      ) : null}
      {assetId === "mirror" ? (
        <View style={styles.mirrorShape}>
          <View style={styles.mirrorGlass} />
          <View style={styles.mirrorStand} />
        </View>
      ) : null}
      {assetId === "sink" ? (
        <View style={styles.sinkShape}>
          <View style={styles.sinkBowl} />
          <View style={styles.sinkFaucet} />
        </View>
      ) : null}
      <Text style={styles.propLabel}>
        {isBrush && brushState === "held_by_yimma"
          ? "Brush in hand"
          : isBrush && brushState === "touching_hair"
            ? "Brush on hair"
            : isBrush && brushState === "brushing_down"
              ? "Brush down"
              : label}
      </Text>
    </Animated.View>
  );
}

export function YimmaScenePlayer({ scene, progress, isPlaying, animatedProgress }: Props) {
  const opacity = getTransitionOpacity(progress, scene.transition.type);
  const accentColor = getSceneAccent(scene);
  const focusLabel =
    getFocusKey(scene) === "hairbrush"
      ? "Look at the brush"
      : getFocusKey(scene) === "mirror"
        ? "Look at the mirror"
        : "Watch this step";
  const currentAction = scene.actions[0]?.instruction || scene.sceneTitle;

  return (
    <View style={styles.card}>
      <View
        style={[
          styles.stage,
          {
            backgroundColor: scene.background.palette.sky,
            borderColor: scene.background.palette.accent,
            opacity,
          },
        ]}
      >
        <View
          style={[
            styles.floor,
            {
              backgroundColor: scene.background.palette.floor,
            },
          ]}
        />

        <YimmaCharacter
          scene={scene}
          isPlaying={isPlaying}
          animatedProgress={animatedProgress}
        />

        {scene.props.map((prop) => (
          <RenderPropVisual
            key={prop.id}
            scene={scene}
            assetId={prop.assetId}
            label={prop.label}
            anchor={prop.anchor}
            emphasis={prop.emphasis}
            progress={progress}
            animatedProgress={animatedProgress}
          />
        ))}

        <SceneTeachingOverlay scene={scene} progress={progress} />

        <View style={styles.focusCard}>
          <Text style={[styles.focusTagText, { color: accentColor }]}>{focusLabel}</Text>
          <Text style={styles.focusActionText}>{currentAction}</Text>
        </View>
      </View>

      <View style={styles.captionCard}>
        <Text style={[styles.stepLabel, { color: accentColor }]}>Current step</Text>
        <Text style={styles.captionText}>{scene.captionText}</Text>
        <Text style={styles.sceneTitle}>{scene.sceneTitle}</Text>
        <Text style={styles.metaText}>
          {getSceneHelperText(scene)}
        </Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${Math.max(0, Math.min(progress, 1)) * 100}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 12,
  },
  stage: {
    height: 288,
    borderRadius: 18,
    borderWidth: 1,
    overflow: "hidden",
    position: "relative",
  },
  floor: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 72,
  },
  mascotWrap: {
    position: "absolute",
    bottom: 54,
  },
  mascotBody: {
    width: 126,
    height: 158,
    borderRadius: 34,
    backgroundColor: "#FDE68A",
    borderWidth: 2,
    borderColor: "#F59E0B",
    alignItems: "center",
    justifyContent: "flex-start",
    padding: 10,
  },
  mascotHead: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: "#FDE68A",
    borderWidth: 2,
    borderColor: "#FBBF24",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  mascotImage: {
    width: 96,
    height: 96,
    marginTop: 2,
  },
  eyeRow: {
    flexDirection: "row",
    gap: 14,
  },
  eye: {
    width: 8,
    height: 14,
    borderRadius: 6,
    backgroundColor: "#111827",
  },
  eyeHappy: {
    height: 10,
    marginTop: 2,
  },
  mouth: {
    marginTop: 10,
    width: 26,
    borderRadius: 999,
  },
  mouthCalm: {
    height: 4,
  },
  mouthFocused: {
    height: 3,
    width: 20,
  },
  mouthHappy: {
    height: 6,
    width: 28,
  },
  mascotTorso: {
    flex: 1,
    width: "100%",
    marginTop: 10,
    borderRadius: 20,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FCD34D",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  mascotLabel: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 16,
  },
  mascotPose: {
    marginTop: 4,
    color: "#92400E",
    fontWeight: "800",
    textAlign: "center",
    fontSize: 11,
    lineHeight: 16,
  },
  propWrap: {
    position: "absolute",
    bottom: 42,
    width: 92,
    minHeight: 92,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  propLabel: {
    marginTop: 8,
    color: "#334155",
    fontWeight: "900",
    textAlign: "center",
    fontSize: 12,
  },
  brushShape: {
    alignItems: "center",
  },
  brushHead: {
    width: 42,
    height: 18,
    borderRadius: 10,
    backgroundColor: "#0F172A",
  },
  brushHandle: {
    width: 10,
    height: 30,
    borderRadius: 999,
    backgroundColor: "#F59E0B",
    marginTop: -2,
  },
  mirrorShape: {
    alignItems: "center",
  },
  mirrorGlass: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#DBEAFE",
    borderWidth: 3,
    borderColor: "#60A5FA",
  },
  mirrorStand: {
    width: 12,
    height: 18,
    borderRadius: 999,
    backgroundColor: "#94A3B8",
    marginTop: -2,
  },
  sinkShape: {
    alignItems: "center",
  },
  sinkBowl: {
    width: 52,
    height: 28,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: "#E0F2FE",
    borderWidth: 2,
    borderColor: "#7DD3FC",
  },
  sinkFaucet: {
    width: 20,
    height: 20,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: "#94A3B8",
    marginBottom: -4,
  },
  focusCard: {
    position: "absolute",
    top: 12,
    left: 12,
    right: 12,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FCD34D",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  focusTagText: {
    color: "#92400E",
    fontWeight: "800",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  focusActionText: {
    marginTop: 4,
    color: "#111827",
    fontWeight: "900",
    fontSize: 14,
  },
  captionCard: {
    marginTop: 12,
    borderRadius: 18,
    backgroundColor: "#FFF7ED",
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  sceneTitle: {
    marginTop: 8,
    color: "#92400E",
    fontWeight: "800",
    fontSize: 14,
    textAlign: "center",
  },
  stepLabel: {
    color: "#9A3412",
    fontWeight: "900",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  captionText: {
    marginTop: 8,
    color: "#0F172A",
    fontWeight: "800",
    lineHeight: 28,
    fontSize: 22,
    textAlign: "center",
  },
  metaText: {
    marginTop: 6,
    color: "#7C2D12",
    fontWeight: "700",
    lineHeight: 18,
    textAlign: "center",
  },
  progressTrack: {
    marginTop: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#F59E0B",
  },
  stepIcon: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 2,
  },
  stepIconText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },
  arrowLine: {
    position: "absolute",
    height: 4,
    borderRadius: 999,
  },
  arrowHead: {
    position: "absolute",
    width: 0,
    height: 0,
    borderTopWidth: 7,
    borderBottomWidth: 7,
    borderLeftWidth: 10,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
  },
  walkPathDot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F59E0B",
  },
  mirrorFocusRing: {
    position: "absolute",
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  propFocusHalo: {
    position: "absolute",
    width: 116,
    height: 116,
    borderRadius: 22,
    borderWidth: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  lookBadge: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  lookBadgeText: {
    color: "#1D4ED8",
    fontWeight: "900",
    fontSize: 12,
  },
  handFocusHalo: {
    position: "absolute",
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  hairTargetHalo: {
    position: "absolute",
    width: 52,
    height: 34,
    borderRadius: 18,
    borderWidth: 3,
    backgroundColor: "rgba(255,255,255,0.2)",
  },
  brushTrail: {
    position: "absolute",
    width: 18,
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  hairSideHalo: {
    position: "absolute",
    width: 34,
    height: 72,
    borderRadius: 18,
    backgroundColor: "rgba(251,191,36,0.28)",
  },
  strokeBadge: {
    position: "absolute",
    top: 54,
    right: 18,
    borderRadius: 999,
    borderWidth: 2,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  strokeBadgeText: {
    fontWeight: "900",
    fontSize: 12,
  },
  mirrorCheckFrame: {
    position: "absolute",
    width: 94,
    borderRadius: 18,
    borderWidth: 2,
    backgroundColor: "rgba(255,255,255,0.86)",
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  mirrorCheckText: {
    color: "#0F172A",
    fontWeight: "900",
    fontSize: 12,
  },
  successCheck: {
    position: "absolute",
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  successCheckText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 12,
  },
  celebrationBadge: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 78,
    borderRadius: 20,
    borderWidth: 2,
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 16,
    paddingVertical: 14,
    alignItems: "center",
  },
  celebrationBadgeTitle: {
    fontSize: 22,
    fontWeight: "900",
  },
  celebrationBadgeText: {
    marginTop: 4,
    color: "#14532D",
    fontWeight: "800",
    textAlign: "center",
  },
});
