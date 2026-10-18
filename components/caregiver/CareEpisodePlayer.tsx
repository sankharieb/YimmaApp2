import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, BackHandler, Image, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createYimmaCartoonPlaybackController, type YimmaCartoonPlaybackSnapshot } from "../../ai/yimmaCartoonPlaybackController";
import { createDeviceYimmaNarrationController } from "../../ai/yimmaVoice";
import { toPlaybackScenes, type CareEpisode } from "../../lib/care-episodes/careEpisodeLoop";
import { sceneImageSource } from "../../lib/care-episodes/careEpisodeMedia";
import { createSequencedNarrationController } from "../../lib/care-episodes/sequencedNarration";

const YIMMA = require("../../assets/mascot/poses/mascot_pose_wave_v1.png");
const BRUSH = require("../../assets/environments/hygiene/object_hair_brush_v2.png");
const PORTRAIT_TRIAL = require("../../data/care-episodes/moon-garden/portrait-opening-approval.json");
const PORTRAIT_OPENING = require("../../data/care-episodes/moon-garden/images/01_departure_portrait.png");

export function CareEpisodePlayer({ episode, playbackContext, archivedScenes, archivedPortrait = false, illustrationFrames, startPaused = false, onReloadVoice, onComplete, onExit }: { episode: CareEpisode; playbackContext: "child" | "caregiver_preview"; archivedScenes?: ReturnType<typeof toPlaybackScenes>; archivedPortrait?: boolean; illustrationFrames?: Record<string, Array<{uri: string}>>; startPaused?: boolean; onReloadVoice?: () => void; onComplete: () => void; onExit: () => void }) {
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<YimmaCartoonPlaybackSnapshot | null>(null);
  const [audioFailed, setAudioFailed] = useState(false);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<string | null>(null);
  const [captions, setCaptions] = useState(true);
  const [illustrationTurn, setIllustrationTurn] = useState(0);
  const [controlsRequested, setControlsRequested] = useState(true);
  const [interaction, setInteraction] = useState(0);
  const [screenReader, setScreenReader] = useState(false);
  const revealControls = () => { setControlsRequested(true); setInteraction(value => value + 1); };
  const controlsVisible = controlsRequested || screenReader || !!state?.isPaused || !!state?.isComplete || audioFailed;
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled().then(value => { if (active) setScreenReader(value); });
    const subscription = AccessibilityInfo.addEventListener("screenReaderChanged", setScreenReader);
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    if (screenReader || state?.isPaused || state?.isComplete || audioFailed || !controlsRequested) return;
    const timer = setTimeout(() => setControlsRequested(false), 4000);
    return () => clearTimeout(timer);
  }, [controlsRequested, interaction, screenReader, state?.isPaused, state?.isComplete, audioFailed]);
  const playbackScenes = useMemo(() => archivedScenes || toPlaybackScenes(episode), [episode, archivedScenes]);
  const player = useRef<ReturnType<typeof createYimmaCartoonPlaybackController> | null>(null);
  const completion = useRef(onComplete);
  completion.current = onComplete;
  useEffect(() => {
    if (illustrationFrames) { setIllustrationTurn(0); setAudioFailed(false); }
    const speech = createSequencedNarrationController(createDeviceYimmaNarrationController(!!illustrationFrames || episode.productionKind==='general_illustrated_v1'), undefined, undefined, illustrationFrames ? (index) => setIllustrationTurn(index) : undefined);
    let mounted = true;
    let completed = false;
    let speechRequest = 0;
    const guardedSpeech = {
      ...speech,
      stop: (reason?: string) => { speechRequest += 1; return speech.stop(reason); },
      autoPlay: async (...args: Parameters<typeof speech.autoPlay>) => {
        const request = ++speechRequest;
        const ok = await speech.autoPlay(...args);
        if (!ok && mounted && request === speechRequest && !player.current?.getSnapshot().isPaused) { setAudioFailed(true); player.current?.pause("narration_unavailable"); }
        return ok;
      },
      replay: async (...args: Parameters<typeof speech.replay>) => {
        const request = ++speechRequest;
        const ok = await speech.replay(...args);
        if (!ok && mounted && request === speechRequest && !player.current?.getSnapshot().isPaused) { setAudioFailed(true); player.current?.pause("narration_unavailable"); }
        return ok;
      },
    };
    const controller = createYimmaCartoonPlaybackController({
      scenes: playbackScenes, lessonId: episode.id, narrationController: guardedSpeech,
      development: __DEV__, onStateChange: (snapshot) => {
        if (!mounted) return;
        setState(snapshot);
        if (snapshot.isComplete && !completed) { completed = true; completion.current(); }
      },
    });
    player.current = controller;
    controller.start();
    if (startPaused) controller.pause("review_ready_at_beginning");
    const listener = AppState.addEventListener("change", (value) => { if (value !== "active") controller.pause("app_background"); });
    return () => { mounted = false; listener.remove(); controller.dispose(); void speech.dispose(); player.current = null; };
  }, [episode, playbackScenes, illustrationFrames, startPaused]);
  useEffect(() => { const listener = BackHandler.addEventListener("hardwareBackPress", () => { onExit(); return true; }); return () => listener.remove(); }, [onExit]);
  const scene = episode.scenes[state?.activeSceneIndex || 0];
  const media = playbackScenes[state?.activeSceneIndex || 0];
  const imageKey = `${episode.id}:${scene?.sceneId}${illustrationFrames ? `:turn:${illustrationTurn}` : ""}`;
  const referenceOnly = media?.kind === "legacy_reference_only";
  // Isolated development presentation trial; never replace the shared departure binding.
  const portraitTrial = __DEV__ && (playbackContext === "caregiver_preview" || archivedPortrait) && episode.id === PORTRAIT_TRIAL.episodeId && scene?.sceneId === PORTRAIT_TRIAL.sceneId;
  const illustrated = illustrationFrames?.[scene?.sceneId];
  const imageSource = illustrated?.[Math.min(illustrationTurn, illustrated.length - 1)] || (portraitTrial && !archivedScenes ? PORTRAIT_OPENING : referenceOnly ? (scene?.media === "brush" ? BRUSH : YIMMA) : sceneImageSource(media));
  const control = (label: string, action: () => void) => <Pressable accessibilityRole="button" onPress={() => { revealControls(); action(); }} style={styles.button}><Text style={styles.buttonText}>{label}</Text></Pressable>;
  return <View style={styles.screen}>
    <StatusBar hidden barStyle="light-content" />
    <View style={styles.screen}>
      {!portraitTrial && imageSource && failedImage !== imageKey ? <Image source={imageSource} resizeMode="cover" blurRadius={35} style={[StyleSheet.absoluteFillObject, styles.backdrop]} accessible={false} /> : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, styles.shade]} />
      <Pressable style={StyleSheet.absoluteFillObject} onPress={revealControls} accessibilityRole="button" accessibilityLabel="Show playback controls" accessibilityHint="Reveal pause, replay, captions and exit. The story keeps playing." />
      <View pointerEvents="none" style={portraitTrial ? StyleSheet.absoluteFillObject : [styles.story, illustrationFrames && { bottom: "22%" }, { paddingTop: insets.top + 16 }]}>
        {imageSource && failedImage !== imageKey ? <Image key={imageKey} source={imageSource} resizeMode={portraitTrial ? "cover" : "contain"} style={styles.image} accessible accessibilityLabel={`Storyboard ${scene.sceneId}: ${loadedImage === imageKey ? "loaded" : "loading"}`} onLoad={() => setLoadedImage(imageKey)} onError={() => setFailedImage(imageKey)} /> : <Text style={styles.notice}>{playbackContext === "child" ? "The story continues." : failedImage === imageKey ? "Scene image could not load." : "Scene artwork is not ready."}</Text>}
      </View>
      <View pointerEvents="none" style={[styles.captions, { bottom: insets.bottom + 28 }]}>
        {captions ? <Text style={styles.dialogue}>{illustrationFrames ? scene?.dialogueTurns?.[illustrationTurn]?.text || scene?.dialogue : scene?.dialogue}</Text> : null}
        {audioFailed ? <Text style={styles.notice}>{onReloadVoice ? "Voice unavailable. Restart voice, then resume." : playbackContext === "child" ? "Voice unavailable. Try again or open My stories." : "Voice unavailable. Resume to retry, or return to caregiver."}</Text> : null}
      </View>
      {controlsVisible ? <View style={[styles.controls, { top: insets.top + 12 }]}>
        {audioFailed && onReloadVoice ? control("Restart voice", onReloadVoice) : null}
        <View style={styles.row}>
          {state?.isComplete ? control("Watch again", () => player.current?.playAgain()) : control(state?.isPaused ? "Resume episode" : "Pause episode", () => { setAudioFailed(false); state?.isPaused ? player.current?.resume() : player.current?.pause(); })}
          {control("Replay scene", () => { setAudioFailed(false); setFailedImage(null); player.current?.replay(); })}
        </View>
        <View style={styles.row}>
          {control(captions ? "Hide captions" : "Show captions", () => setCaptions(value => !value))}
          {control(playbackContext === "child" ? "My stories" : "Return to caregiver", onExit)}
        </View>
      </View> : null}
    </View>
  </View>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#203F62" },
  backdrop: { opacity: 0.38 },
  shade: { backgroundColor: "rgba(12,32,57,0.32)" },
  story: { position: "absolute", top: "13%", bottom: "27%", width: "100%", justifyContent: "center" },
  image: { width: "100%", height: "100%" },
  captions: { position: "absolute", left: 22, right: 22 },
  dialogue: { color: "#FFFFFF", fontSize: 22, lineHeight: 30, textAlign: "center", textShadowColor: "#10243B", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 5, backgroundColor: "rgba(12,29,49,0.48)", padding: 12, borderRadius: 12 },
  notice: { color: "white", fontSize: 16, lineHeight: 23, padding: 16, textAlign: "center" },
  controls: { position: "absolute", left: 12, right: 12, gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  button: { flex: 1, minHeight: 48, justifyContent: "center", padding: 12, borderRadius: 12, backgroundColor: "rgba(9,28,49,0.88)" },
  buttonText: { color: "white", textAlign: "center", fontWeight: "700", fontSize: 15 },
});
