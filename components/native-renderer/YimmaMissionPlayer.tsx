import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { YimmaScenePlayer } from "./YimmaScenePlayer";
import {
  completeLesson,
  createLessonPlayerState,
  getProgress,
  goToNextScene,
  goToPreviousScene,
  pauseLesson,
  replayLesson,
  resumeLesson,
  setLessonProgress,
  startLesson,
} from "../../ai/lessonPlayerEngine";
import type { LessonSceneAsset, LessonSceneAssetBundle } from "../../types/lesson-scene-asset";
import type { RenderPlanScene, YimmaRenderPlan } from "../../types/yimma-render-plan";

type Props = {
  renderPlan: YimmaRenderPlan;
  sceneAssetBundle?: LessonSceneAssetBundle | null;
  lessonTitle?: string;
  onReturnPress?: () => void;
};

function findSceneAsset(
  sceneAssetBundle: LessonSceneAssetBundle | null | undefined,
  sceneId: string
) {
  return sceneAssetBundle?.scenes.find((asset) => asset.sceneId === sceneId) ?? null;
}

function hasRenderableSceneAsset(asset: LessonSceneAsset | null) {
  return Boolean(
    asset?.runtimeFullSceneAssetUri ||
    asset?.fullSceneImageSource ||
      asset?.imageSource ||
      asset?.composition?.backgroundSource
  );
}

function hasAttachedFullSceneAsset(asset: LessonSceneAsset | null) {
  return Boolean(asset?.runtimeFullSceneAssetUri || asset?.fullSceneImageSource);
}

function hasComposedSceneFallback(asset: LessonSceneAsset | null) {
  return Boolean(asset?.imageSource || asset?.composition?.backgroundSource);
}

function toPercent(value: number) {
  return `${Math.max(0, Math.min(value, 1)) * 100}%` as const;
}

function LessonSceneVisual({
  scene,
  asset,
}: {
  scene: RenderPlanScene;
  asset: LessonSceneAsset | null;
}) {
  if (!asset || !hasRenderableSceneAsset(asset)) {
    return <YimmaScenePlayer scene={scene} progress={0} isPlaying={false} />;
  }

  const backgroundSource =
    (asset.runtimeFullSceneAssetUri
      ? { uri: asset.runtimeFullSceneAssetUri }
      : null) ||
    asset.fullSceneImageSource ||
    asset.imageSource ||
    asset.composition?.backgroundSource ||
    asset.fallbackImageSource;

  if (!backgroundSource) {
    return <YimmaScenePlayer scene={scene} progress={0} isPlaying={false} />;
  }

  const composition = asset.composition;
  const fullSceneMode = hasAttachedFullSceneAsset(asset);

  if (fullSceneMode) {
    return (
      <View style={styles.sceneVisualCard}>
        <Image
          source={backgroundSource}
          resizeMode="cover"
          style={styles.sceneVisualImageOnly}
        />
      </View>
    );
  }

  return (
    <View style={styles.sceneVisualCard}>
      <ImageBackground
        source={backgroundSource}
        resizeMode="cover"
        style={styles.sceneVisualStage}
        imageStyle={styles.sceneVisualBackground}
      >
        <View style={styles.sceneVisualWash} />

        <View style={styles.sceneVisualDraftPill}>
          <Text style={styles.sceneVisualDraftPillText}>Draft fallback visual</Text>
        </View>

        {composition?.mascotSource ? (
          <Image
            source={composition.mascotSource}
            resizeMode="contain"
            style={[
              styles.sceneVisualLayer,
              {
                left: toPercent(composition.mascotPlacement.x),
                top: toPercent(composition.mascotPlacement.y),
                width: toPercent(composition.mascotPlacement.width),
                height: toPercent(composition.mascotPlacement.height),
                transform: composition.mascotPlacement.rotate
                  ? [{ rotate: composition.mascotPlacement.rotate }]
                  : undefined,
              },
              composition.mascotPlacement.emphasis === "high" ? styles.sceneVisualLayerStrong : null,
            ]}
          />
        ) : null}

        {composition?.objects.map((objectLayer) => (
          <View
            key={objectLayer.id}
            style={[
              styles.sceneVisualObjectWrap,
              {
                left: toPercent(objectLayer.placement.x),
                top: toPercent(objectLayer.placement.y),
                width: toPercent(objectLayer.placement.width),
                height: toPercent(objectLayer.placement.height),
                transform: objectLayer.placement.rotate
                  ? [{ rotate: objectLayer.placement.rotate }]
                  : undefined,
              },
            ]}
          >
            {objectLayer.placement.emphasis === "high" ? (
              <View style={styles.sceneVisualFocusHalo} />
            ) : null}
            {objectLayer.imageSource ? (
              <Image
                source={objectLayer.imageSource}
                resizeMode="contain"
                style={[
                  styles.sceneVisualObject,
                  objectLayer.placement.emphasis === "high"
                    ? styles.sceneVisualObjectPrimary
                    : objectLayer.placement.emphasis === "medium"
                      ? styles.sceneVisualObjectMedium
                      : null,
                ]}
              />
            ) : null}
          </View>
        ))}

        <View style={styles.sceneVisualBadge}>
          <Text style={styles.sceneVisualBadgeText}>{scene.sceneTitle}</Text>
        </View>
      </ImageBackground>
    </View>
  );
}

export function YimmaMissionPlayer({
  renderPlan,
  sceneAssetBundle,
  lessonTitle,
  onReturnPress,
}: Props) {
  const [lessonState, setLessonState] = useState(() => createLessonPlayerState(renderPlan));
  const sceneProgress = useRef(new Animated.Value(0)).current;

  const scenes = renderPlan.scenes;
  const currentScene = scenes[lessonState.currentSceneIndex];
  const isPlaying = lessonState.status === "playing";
  const isCompleted = lessonState.status === "completed";

  useEffect(() => {
    setLessonState(createLessonPlayerState(renderPlan));
    sceneProgress.stopAnimation();
    sceneProgress.setValue(0);
  }, [renderPlan, sceneProgress]);

  useEffect(() => {
    const listenerId = sceneProgress.addListener(({ value }) => {
      setLessonState((current) => setLessonProgress(current, value));
    });

    return () => {
      sceneProgress.removeListener(listenerId);
    };
  }, [sceneProgress]);

  useEffect(() => {
    if (!currentScene) return;

    if (!isPlaying) {
      sceneProgress.stopAnimation();
      return;
    }

    sceneProgress.stopAnimation((value) => {
      const nextProgress = Math.max(0, Math.min(value, 1));
      const remainingDuration = Math.max(
        1,
        Math.round(currentScene.durationMs * (1 - nextProgress))
      );

      Animated.timing(sceneProgress, {
        toValue: 1,
        duration: remainingDuration,
        easing: Easing.linear,
        useNativeDriver: false,
      }).start(({ finished }) => {
        if (!finished) return;

        if (lessonState.currentSceneIndex >= scenes.length - 1) {
          setLessonState((current) => completeLesson(current));
          return;
        }

        sceneProgress.setValue(0);
        setLessonState((current) => goToNextScene(current));
      });
    });
  }, [currentScene, isPlaying, lessonState.currentSceneIndex, sceneProgress, scenes.length]);

  const missionProgress = useMemo(() => {
    return getProgress(lessonState);
  }, [lessonState]);
  const currentSceneAsset = currentScene ? findSceneAsset(sceneAssetBundle, currentScene.id) : null;
  const completionScene = scenes[scenes.length - 1];
  const completionSceneAsset = completionScene
    ? findSceneAsset(sceneAssetBundle, completionScene.id)
    : null;

  const goPrevious = () => {
    sceneProgress.stopAnimation();
    sceneProgress.setValue(0);
    setLessonState((current) => goToPreviousScene(current));
  };

  const goNext = () => {
    sceneProgress.stopAnimation();
    sceneProgress.setValue(0);
    setLessonState((current) => goToNextScene(current));
  };

  const replay = () => {
    sceneProgress.stopAnimation();
    sceneProgress.setValue(0);
    setLessonState((current) => replayLesson(current));
  };

  if (!currentScene) {
    return (
      <View style={styles.card}>
        <Text style={styles.emptyText}>No native render scenes are available yet.</Text>
      </View>
    );
  }

  if (isCompleted) {
    return (
      <View style={styles.card}>
        <Text style={styles.completionTitle}>Great Job!</Text>
        <Text style={styles.completionSubtitle}>Yimma finished brushing hair slowly and gently.</Text>
        <View style={styles.completionStage}>
          {completionScene ? (
            <LessonSceneVisual scene={completionScene} asset={completionSceneAsset} />
          ) : null}
        </View>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>Brush Hair Completed</Text>
        </View>

        <Pressable style={styles.primaryButton} onPress={replay}>
          <Text style={styles.primaryButtonText}>Replay Lesson</Text>
        </Pressable>

        <Pressable style={styles.returnButton} onPress={onReturnPress}>
          <Text style={styles.returnButtonText}>Return Home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{lessonTitle || "Brush Hair"}</Text>
      <Text style={styles.stepText}>Step {lessonState.currentSceneIndex + 1} of {scenes.length}</Text>
      <Text style={styles.meta}>{currentScene.sceneTitle}</Text>

      <View style={styles.progressHeader}>
        {scenes.map((scene, index) => (
          <View
            key={scene.id}
            style={[
              styles.stepDot,
              index < lessonState.currentSceneIndex
                ? styles.stepDotDone
                : index === lessonState.currentSceneIndex
                  ? styles.stepDotCurrent
                  : styles.stepDotPending,
            ]}
          />
        ))}
      </View>

      <View style={styles.missionTrack}>
        <View style={[styles.missionFill, { width: `${Math.max(0, Math.min(missionProgress, 1)) * 100}%` }]} />
      </View>

      {hasAttachedFullSceneAsset(currentSceneAsset) || hasComposedSceneFallback(currentSceneAsset) ? (
        <LessonSceneVisual scene={currentScene} asset={currentSceneAsset} />
      ) : (
        <YimmaScenePlayer
          scene={currentScene}
          progress={lessonState.progress}
          isPlaying={isPlaying}
          animatedProgress={sceneProgress}
        />
      )}

      <View style={styles.controls}>
        <Pressable
          style={styles.secondaryButton}
          onPress={goPrevious}
          disabled={lessonState.currentSceneIndex === 0}
        >
          <Text style={styles.secondaryButtonText}>Previous</Text>
        </Pressable>

        <Pressable
          style={styles.primaryButton}
          onPress={() =>
            setLessonState((current) =>
              current.status === "playing"
                ? pauseLesson(current)
                : current.status === "idle"
                  ? startLesson(current)
                  : resumeLesson(current)
            )
          }
        >
          <Text style={styles.primaryButtonText}>{isPlaying ? "Pause" : "Play"}</Text>
        </Pressable>

        <Pressable
          style={styles.secondaryButton}
          onPress={goNext}
          disabled={lessonState.currentSceneIndex === scenes.length - 1}
        >
          <Text style={styles.secondaryButtonText}>Next</Text>
        </Pressable>
      </View>

      <Pressable style={styles.replayButton} onPress={replay}>
        <Text style={styles.replayButtonText}>Replay</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  stepText: {
    marginTop: 8,
    color: "#92400E",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontSize: 11,
    textAlign: "center",
  },
  meta: {
    marginTop: 4,
    color: "#0F172A",
    fontWeight: "800",
    lineHeight: 18,
    marginBottom: 10,
    textAlign: "center",
  },
  progressHeader: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 8,
  },
  stepDot: {
    flex: 1,
    height: 8,
    borderRadius: 999,
  },
  stepDotPending: {
    backgroundColor: "#E5E7EB",
  },
  stepDotCurrent: {
    backgroundColor: "#F59E0B",
  },
  stepDotDone: {
    backgroundColor: "#10B981",
  },
  missionTrack: {
    height: 8,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
    marginBottom: 12,
  },
  missionFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#111827",
  },
  controls: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: "#111827",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "900",
  },
  replayButton: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  replayButtonText: {
    color: "#0F172A",
    fontWeight: "900",
  },
  completionTitle: {
    fontSize: 30,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  completionSubtitle: {
    marginTop: 8,
    color: "#14532D",
    fontWeight: "800",
    textAlign: "center",
    lineHeight: 20,
  },
  completionStage: {
    marginTop: 16,
  },
  sceneVisualCard: {
    borderRadius: 22,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#EEF2FF",
  },
  sceneVisualStage: {
    height: 360,
    justifyContent: "flex-end",
  },
  sceneVisualImageOnly: {
    width: "100%",
    height: 360,
  },
  sceneVisualBackground: {
    opacity: 0.96,
  },
  sceneVisualWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  sceneVisualLayer: {
    position: "absolute",
  },
  sceneVisualLayerStrong: {
    shadowColor: "#111827",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  sceneVisualObjectWrap: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  sceneVisualObject: {
    width: "100%",
    height: "100%",
  },
  sceneVisualObjectPrimary: {
    transform: [{ scale: 1.04 }],
  },
  sceneVisualObjectMedium: {
    transform: [{ scale: 0.98 }],
  },
  sceneVisualFocusHalo: {
    position: "absolute",
    width: "118%",
    height: "118%",
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.34)",
    borderWidth: 2,
    borderColor: "#F59E0B",
  },
  sceneVisualBadge: {
    alignSelf: "center",
    marginBottom: 18,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.92)",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  sceneVisualBadgeText: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 15,
    textAlign: "center",
  },
  sceneVisualDraftPill: {
    position: "absolute",
    top: 14,
    left: 14,
    borderRadius: 999,
    backgroundColor: "rgba(17,24,39,0.72)",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  sceneVisualDraftPillText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 11,
    letterSpacing: 0.3,
  },
  badge: {
    marginTop: 16,
    alignSelf: "center",
    borderRadius: 999,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#F59E0B",
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  badgeText: {
    color: "#92400E",
    fontWeight: "900",
  },
  returnButton: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  returnButtonText: {
    color: "#111827",
    fontWeight: "900",
  },
  emptyText: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
});
