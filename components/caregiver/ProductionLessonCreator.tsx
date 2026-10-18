import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, ActivityIndicator, Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import {
  DEFAULT_PLAYBACK_CONFIG,
  createYimmaCartoonPlaybackController,
  type YimmaCartoonPlaybackSnapshot,
} from "../../ai/yimmaCartoonPlaybackController";
import {
  buildYimmaCartoonPlaybackScenes,
  type YimmaCartoonPlaybackScene,
} from "../../ai/yimmaCartoonPlaybackModel";
import { createDeviceYimmaPlaybackAudioController } from "../../ai/yimmaPlaybackAudio";
import { createDeviceYimmaNarrationController } from "../../ai/yimmaVoice";
import { loadSelectedSharedChildProfile } from "../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../domain/coreSpine";
import { createProductionLesson } from "../../lib/yimma-os/createLessonFlow";
import { createMission, inspectMission, runMission, type YimmaOsSceneOutput } from "../../lib/yimma-os/yimmaOsClient";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";
type LessonPhase = "idle" | "preparing" | "generating" | "ready" | "failed";
const productionClient = { createMission, runMission, inspectMission };
const INITIAL_PLAYBACK: YimmaCartoonPlaybackSnapshot = {
  activeSceneIndex: 0,
  activeSceneId: null,
  playbackState: "idle",
  autoplayEnabled: true,
  isPaused: false,
  isComplete: false,
  narrationStarted: false,
  narrationCompleted: false,
  advanceReason: null,
};

function getPhaseTitle(phase: LessonPhase) {
  if (phase === "preparing") return "Preparing lesson";
  if (phase === "generating") return "Generating lesson";
  if (phase === "ready") return "Lesson ready";
  if (phase === "failed") return "Generation failed";
  return "Ready to create";
}

function getSceneImageSource(scene: YimmaOsSceneOutput) {
  if (scene.data && scene.encoding === "base64") {
    return { uri: `data:image/${scene.format || "png"};base64,${scene.data}` };
  }
  return scene.uri ? { uri: scene.uri } : null;
}

export function ProductionLessonCreator() {
  const router = useRouter();
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [phase, setPhase] = useState<LessonPhase>("idle");
  const [message, setMessage] = useState("Describe the skill your child should practice.");
  const [playbackScenes, setPlaybackScenes] = useState<YimmaCartoonPlaybackScene[]>([]);
  const [playback, setPlayback] = useState<YimmaCartoonPlaybackSnapshot>(INITIAL_PLAYBACK);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sceneOpacity = useRef(new Animated.Value(1)).current;
  const cameraScale = useRef(new Animated.Value(1)).current;
  const cameraTranslateX = useRef(new Animated.Value(0)).current;
  const narrationControllerRef = useRef<ReturnType<typeof createDeviceYimmaNarrationController> | null>(null);
  const audioControllerRef = useRef<ReturnType<typeof createDeviceYimmaPlaybackAudioController> | null>(null);
  const playbackControllerRef = useRef<ReturnType<typeof createYimmaCartoonPlaybackController> | null>(null);
  if (!narrationControllerRef.current) {
    narrationControllerRef.current = createDeviceYimmaNarrationController();
  }
  if (!audioControllerRef.current) {
    audioControllerRef.current = createDeviceYimmaPlaybackAudioController();
  }
  const narrationController = narrationControllerRef.current;
  const audioController = audioControllerRef.current;
  const activeScene = phase === "ready" ? playbackScenes[playback.activeSceneIndex] || null : null;

  useFocusEffect(useCallback(() => {
    let active = true;
    setProfileLoaded(false);
    loadSelectedSharedChildProfile()
      .then((profile) => {
        if (!active) return;
        setChildProfile(profile);
        setProfileLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setChildProfile(null);
        setProfileLoaded(true);
      });
    return () => {
      active = false;
      playbackControllerRef.current?.pause("navigation");
      void narrationController.stop("navigation");
    };
  }, [narrationController]));

  useEffect(() => {
    let active = true;
    const applyReducedMotion = (enabled: boolean) => {
      if (!active) return;
      setReducedMotion(enabled);
      playbackControllerRef.current?.setReducedMotion(enabled);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(applyReducedMotion).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", applyReducedMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    sceneOpacity.stopAnimation();
    cameraScale.stopAnimation();
    cameraTranslateX.stopAnimation();
    if (reducedMotion) {
      sceneOpacity.setValue(1);
      cameraScale.setValue(1);
      cameraTranslateX.setValue(0);
      return;
    }
    if (playback.playbackState === "transitioning") {
      Animated.timing(sceneOpacity, {
        toValue: 0,
        duration: DEFAULT_PLAYBACK_CONFIG.transitionDurationMs,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }).start();
      return;
    }
    if (playback.playbackState === "entering_scene") {
      sceneOpacity.setValue(0);
      const treatment = activeScene?.cameraTreatment;
      cameraScale.setValue(treatment?.scaleFrom ?? 1);
      cameraTranslateX.setValue(treatment?.translateXFrom ?? 0);
      Animated.parallel([
        Animated.timing(sceneOpacity, {
          toValue: 1,
          duration: activeScene?.transitionDurationMs ?? DEFAULT_PLAYBACK_CONFIG.transitionDurationMs,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(cameraScale, {
          toValue: treatment?.scaleTo ?? 1,
          duration: treatment?.durationMs ?? 4000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(cameraTranslateX, {
          toValue: treatment?.translateXTo ?? 0,
          duration: treatment?.durationMs ?? 4000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [activeScene, cameraScale, cameraTranslateX, playback.activeSceneIndex, playback.playbackState, reducedMotion, sceneOpacity]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        playbackControllerRef.current?.pause("app_background");
      }
    });
    return () => subscription.remove();
  }, [narrationController]);

  useEffect(() => () => {
    playbackControllerRef.current?.dispose();
    void narrationController.dispose();
    void audioController.dispose();
  }, [audioController, narrationController]);

  const generateLesson = useCallback(async () => {
    playbackControllerRef.current?.stop("starting_another_lesson");
    playbackControllerRef.current?.dispose();
    playbackControllerRef.current = null;
    await narrationController.stop("starting_another_lesson");
    setPlaybackScenes([]);
    setPlayback(INITIAL_PLAYBACK);
    setPhase("preparing");
    setMessage("Preparing your child’s lesson.");
    try {
      const result = await createProductionLesson(
        { childId: childProfile?.id || "", requestText, requestedBy: "caregiver" },
        productionClient,
        { onPhase(nextPhase) {
          setPhase(nextPhase);
          setMessage(nextPhase === "preparing"
            ? "Preparing your child’s lesson."
            : "Creating each lesson scene. This may take a moment.");
        } }
      );
      const nextPlaybackScenes = buildYimmaCartoonPlaybackScenes(
        result.learningEpisodeTimeline,
        result.sceneOutputs
      );
      setPlaybackScenes(nextPlaybackScenes);
      setPhase("ready");
      setMessage(`${result.sceneOutputs.length} lesson scenes are ready.`);
      const nextPlaybackController = createYimmaCartoonPlaybackController({
        scenes: nextPlaybackScenes,
        narrationController,
        audioController,
        lessonId: result.missionId,
        development: __DEV__,
        onStateChange: setPlayback,
      });
      nextPlaybackController.setReducedMotion(reducedMotion);
      playbackControllerRef.current = nextPlaybackController;
      nextPlaybackController.start();
    } catch (error) {
      setPhase("failed");
      setMessage(error instanceof Error && error.message.trim()
        ? error.message
        : "Yimma could not generate this lesson. Please try again.");
    }
  }, [audioController, childProfile?.id, narrationController, reducedMotion, requestText]);

  const isBusy = phase === "preparing" || phase === "generating";
  const canGenerate = profileLoaded && Boolean(requestText.trim()) && !isBusy;

  if (phase === "ready" && activeScene) {
    const imageSource = getSceneImageSource(activeScene);
    return (
      <ScrollView style={styles.playerScreen} contentContainerStyle={styles.playerContent}>
        <View style={styles.playerHeader}>
          <Text style={styles.playerEyebrow}>Yimma teaches</Text>
          <Text style={styles.playerProgress}>{playback.activeSceneIndex + 1} of {playbackScenes.length}</Text>
        </View>
        <Animated.View style={[styles.cartoonCard, { opacity: sceneOpacity }]}>
          <View style={styles.sceneViewport}>
            {imageSource ? (
              <Animated.Image
                source={imageSource}
                resizeMode="cover"
                style={[
                  styles.cartoonImage,
                  { transform: [{ translateX: cameraTranslateX }, { scale: cameraScale }] },
                ]}
              />
            ) : (
              <View style={styles.missingImage}><Text style={styles.missingImageText}>Scene image unavailable</Text></View>
            )}
          </View>
          <View style={styles.captionCard}>
            <Text style={styles.caption}>{activeScene.narration?.text || ""}</Text>
          </View>
          {!playback.isComplete ? (
            <>
              <View style={styles.primaryPlaybackActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={playback.isPaused ? "Play lesson" : "Pause lesson"}
                  style={styles.playbackButton}
                  onPress={() => playback.isPaused
                    ? playbackControllerRef.current?.resume()
                    : playbackControllerRef.current?.pause("pause_control")}
                >
                  <Text style={styles.playbackButtonText}>{playback.isPaused ? "Play" : "Pause"}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hear Yimma's instruction again"
                  style={styles.replayButton}
                  onPress={() => playbackControllerRef.current?.replay()}
                >
                  <Text style={styles.replayButtonText}>Hear Yimma Again</Text>
                </Pressable>
              </View>
              <View style={styles.secondaryNavigation}>
                <Pressable
                  style={styles.secondaryNavigationButton}
                  disabled={playback.activeSceneIndex === 0}
                  onPress={() => playbackControllerRef.current?.previous()}
                ><Text style={[styles.secondaryNavigationText, playback.activeSceneIndex === 0 && styles.secondaryDisabled]}>Previous</Text></Pressable>
                <Pressable
                  style={styles.secondaryNavigationButton}
                  disabled={playback.activeSceneIndex === playbackScenes.length - 1}
                  onPress={() => playbackControllerRef.current?.next()}
                ><Text style={[styles.secondaryNavigationText, playback.activeSceneIndex === playbackScenes.length - 1 && styles.secondaryDisabled]}>Next</Text></Pressable>
              </View>
            </>
          ) : (
            <View style={styles.completionCard}>
              <Text style={styles.completionTitle}>All done!</Text>
              <Text style={styles.completionBody}>Great job watching with Yimma.</Text>
              <View style={styles.completionActions}>
                <Pressable style={styles.playAgainButton} onPress={() => playbackControllerRef.current?.playAgain()}>
                  <Text style={styles.playAgainButtonText}>Play Again</Text>
                </Pressable>
                <Pressable style={styles.doneButton} onPress={() => {
                  playbackControllerRef.current?.stop("done");
                  router.back();
                }}><Text style={styles.doneButtonText}>Done</Text></Pressable>
              </View>
            </View>
          )}
        </Animated.View>
        <Pressable style={styles.backButton} onPress={() => {
          playbackControllerRef.current?.stop("navigation");
          router.back();
        }}><Text style={styles.backButtonText}>Back</Text></Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Create Lesson</Text>
        <Text style={styles.sub}>Create a calm, step-by-step Yimma lesson for your child.</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Child</Text>
        <Text style={childProfile ? styles.childName : styles.missingChild}>
          {!profileLoaded ? "Loading child profile…" : childProfile?.displayName || "No child profile selected"}
        </Text>
        <Text style={styles.label}>What should Yimma teach?</Text>
        <TextInput value={requestText} onChangeText={setRequestText}
          placeholder="Teach my child how to brush hair." placeholderTextColor="#9CA3AF"
          multiline editable={!isBusy} style={styles.input} />
        <Pressable style={[styles.primaryButton, !canGenerate && styles.buttonDisabled]}
          onPress={generateLesson} disabled={!canGenerate}>
          <Text style={styles.primaryButtonText}>{phase === "ready" ? "Create Again" : "Generate Lesson"}</Text>
        </Pressable>
      </View>
      <View style={[styles.statusCard, phase === "failed" && styles.errorCard]}>
        <View style={styles.statusHeading}>
          {isBusy ? <ActivityIndicator color="#2563EB" /> : null}
          <Text style={styles.statusTitle}>{getPhaseTitle(phase)}</Text>
        </View>
        <Text style={styles.statusBody}>{message}</Text>
      </View>
      <Pressable style={styles.backButton} onPress={() => {
        playbackControllerRef.current?.stop("navigation");
        void narrationController.stop("navigation");
        router.back();
      }}><Text style={styles.backButtonText}>Back</Text></Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F9FAFB" }, content: { padding: 16, paddingBottom: 40, gap: 14 },
  playerScreen: { flex: 1, backgroundColor: "#EAF4FF" },
  playerContent: { padding: 14, paddingBottom: 32, gap: 12 },
  playerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  playerEyebrow: { color: "#1E3A8A", fontSize: 18, fontWeight: "900" },
  playerProgress: { color: "#475569", fontSize: 14, fontWeight: "800" },
  cartoonCard: { backgroundColor: "white", borderRadius: 24, borderWidth: 1, borderColor: "#BFDBFE", padding: 10, gap: 12, overflow: "hidden" },
  sceneViewport: { width: "100%", aspectRatio: 1, borderRadius: 18, overflow: "hidden", backgroundColor: "#DBEAFE" },
  cartoonImage: { width: "100%", height: "100%" },
  captionCard: { minHeight: 72, borderRadius: 16, backgroundColor: "#FFF7ED", justifyContent: "center", paddingHorizontal: 14, paddingVertical: 10 },
  primaryPlaybackActions: { flexDirection: "row", gap: 10 },
  secondaryNavigation: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 6 },
  secondaryNavigationButton: { paddingHorizontal: 12, paddingVertical: 8 },
  secondaryNavigationText: { color: "#64748B", fontSize: 13, fontWeight: "700" },
  secondaryDisabled: { opacity: 0.3 },
  headerCard: { backgroundColor: "#DBEAFE", borderRadius: 22, borderWidth: 1, borderColor: "#93C5FD", padding: 18 },
  title: { color: "#1E3A8A", fontSize: 27, fontWeight: "900" }, sub: { color: "#334155", fontSize: 15, lineHeight: 22, marginTop: 6 },
  card: { backgroundColor: "white", borderRadius: 20, borderWidth: 1, borderColor: "#E5E7EB", padding: 16, gap: 10 },
  label: { color: "#374151", fontSize: 14, fontWeight: "800" }, childName: { color: "#111827", fontSize: 16, fontWeight: "700" },
  missingChild: { color: "#B45309", fontSize: 15, fontWeight: "700" },
  input: { minHeight: 92, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 14, padding: 12, color: "#111827", backgroundColor: "#F8FAFC", textAlignVertical: "top", fontSize: 16 },
  primaryButton: { minHeight: 50, borderRadius: 14, backgroundColor: "#2563EB", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primaryButtonText: { color: "white", fontSize: 16, fontWeight: "900" }, buttonDisabled: { opacity: 0.45 },
  statusCard: { backgroundColor: "#EFF6FF", borderRadius: 18, borderWidth: 1, borderColor: "#BFDBFE", padding: 16, gap: 8 },
  errorCard: { backgroundColor: "#FEF2F2", borderColor: "#FECACA" }, statusHeading: { flexDirection: "row", alignItems: "center", gap: 9 },
  statusTitle: { color: "#1E3A8A", fontSize: 18, fontWeight: "900" }, statusBody: { color: "#475569", fontSize: 15, lineHeight: 21 },
  sceneList: { gap: 12 }, sectionTitle: { color: "#111827", fontSize: 20, fontWeight: "900" },
  sceneCard: { backgroundColor: "white", borderRadius: 18, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 9 },
  sceneTitle: { color: "#1F2937", fontSize: 16, fontWeight: "800" }, sceneImage: { width: "100%", aspectRatio: 1, borderRadius: 14, backgroundColor: "#E5E7EB" },
  caption: { color: "#111827", fontSize: 19, fontWeight: "800", lineHeight: 27, textAlign: "center" },
  missingCaption: { color: "#64748B", fontSize: 15, fontWeight: "700", textAlign: "center" },
  replayButton: { minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: "#93C5FD", backgroundColor: "#EFF6FF", alignItems: "center", justifyContent: "center", paddingHorizontal: 14 },
  replayButtonText: { color: "#1D4ED8", fontSize: 15, fontWeight: "900" },
  playbackButton: { minHeight: 50, borderRadius: 14, backgroundColor: "#2563EB", alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  playbackButtonText: { color: "white", fontSize: 16, fontWeight: "900" },
  sceneNavigation: { flexDirection: "row", gap: 10 },
  sceneNavigationButton: { flex: 1, minHeight: 42, borderRadius: 12, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  sceneNavigationText: { color: "#475569", fontSize: 14, fontWeight: "800" },
  completionCard: { borderRadius: 16, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0", padding: 16, gap: 8, alignItems: "center" },
  completionTitle: { color: "#065F46", fontSize: 23, fontWeight: "900" },
  completionBody: { color: "#475569", fontSize: 15, textAlign: "center" },
  completionActions: { width: "100%", flexDirection: "row", gap: 10 },
  playAgainButton: { flex: 1, minHeight: 46, borderRadius: 13, backgroundColor: "#059669", alignItems: "center", justifyContent: "center" },
  playAgainButtonText: { color: "white", fontSize: 15, fontWeight: "900" },
  doneButton: { flex: 1, minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: "#6EE7B7", backgroundColor: "white", alignItems: "center", justifyContent: "center" },
  doneButtonText: { color: "#047857", fontSize: 15, fontWeight: "900" },
  missingImage: { width: "100%", aspectRatio: 1.6, borderRadius: 14, backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  missingImageText: { color: "#64748B", fontWeight: "700" }, backButton: { alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10 },
  backButtonText: { color: "#2563EB", fontSize: 15, fontWeight: "800" },
});
