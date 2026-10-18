import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { createDeviceYimmaNarrationController } from "../../ai/yimmaVoice";
import {
  CAREGIVER_OUTCOMES,
  DEFAULT_PROCESSING_WINDOW_MS,
  GUIDED_PRACTICE_OUTCOMES,
  PILOT_LANGUAGE,
  TURN_PHASE,
  advanceBrushHairPilot,
  beginProcessingWindow,
  beginRetryTurn,
  buildCaregiverInsight,
  buildReinforcement,
  continueIndependentAttempt,
  createBrushHairPilotSession,
  isGuidedPracticeStage,
  markTurnReadyForNext,
  recordCaregiverOutcome,
  recordGuidedPracticeOutcome,
  requestRelevantConceptModel,
  showProcessingTimeSupport,
  submitBrushHairPilotResponse,
  type BrushHairPilotSession,
} from "../../lib/adaptive-learning/interactive-pilot";

const YIMMA_BRUSH = require("../../assets/mascot/poses/mascot_pose_brush_hair_v1.png");
const HAIRBRUSH = require("../../assets/environments/hygiene/object_hair_brush_v2.png");
const TOOTHBRUSH = require("../../assets/environments/hygiene/object_toothbrush_v2.png");
const SPOON = require("../../assets/environments/kitchen/object_spoon.png");

const CHOICES = [
  { id: "hairbrush", label: "Hairbrush", source: HAIRBRUSH },
  { id: "toothbrush", label: "Toothbrush", source: TOOTHBRUSH },
  { id: "spoon", label: "Spoon", source: SPOON },
];

const CAREGIVER_MODELING_CUES: Record<string, string> = {
  pickup_practice: "Show picking up your brush. Then give the learner time to try.",
  positioning_practice: "Show placing the brush on your hair. Then give the learner time to try.",
  brushing_practice: "Show one gentle downward stroke. Then give the learner time to try.",
  together_practice: "1. Pick up your brush\n2. Put it on your hair\n3. Brush down gently",
};

function PilotButton({ label, onPress, secondary = false, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, disabled && styles.disabledButton, pressed && !disabled && styles.pressed]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  );
}

function ChoiceGrid({ session, onChoose, canRespond }: { session: BrushHairPilotSession; onChoose: (choice: string) => void; canRespond: boolean }) {
  return (
    <View style={styles.choiceGrid}>
      {CHOICES.map((choice) => {
        const emphasized = session.modeledAnswerVisible && choice.id === "hairbrush";
        return (
          <Pressable
            key={choice.id}
            accessibilityRole="button"
            accessibilityLabel={choice.label}
            disabled={!canRespond}
            onPress={() => onChoose(choice.id)}
            style={({ pressed }) => [styles.choiceCard, !canRespond && styles.waitingChoice, emphasized && styles.emphasizedChoice, pressed && canRespond && styles.pressed]}
          >
            <Image source={choice.source} resizeMode="contain" style={styles.choiceImage} />
            <Text style={styles.choiceLabel}>{choice.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function StageContent({ session, update, practiceControlsDisabled = false }: { session: BrushHairPilotSession; update: (next: BrushHairPilotSession) => void; practiceControlsDisabled?: boolean }) {
  const [reportOpen, setReportOpen] = useState(false);
  const choose = (choice: string) => update(submitBrushHairPilotResponse(session, choice));
  const canRespond = session.learnerTurnPhase === TURN_PHASE.PROCESSING && !practiceControlsDisabled;
  if (session.stageId === "intro") return <Image source={YIMMA_BRUSH} resizeMode="contain" style={styles.heroImage} />;
  if (session.stageId === "recognition") return <ChoiceGrid session={session} onChoose={choose} canRespond={canRespond} />;
  if (isGuidedPracticeStage(session.stageId)) {
    return (
      <View style={styles.realWorldCard}>
        <Image source={YIMMA_BRUSH} resizeMode="contain" style={styles.realWorldImage} />
        <Text style={styles.practiceInstruction}>Try with your real brush. Take your time.</Text>
        <Text style={styles.caregiverCue}>Caregiver: {CAREGIVER_MODELING_CUES[session.stageId]}</Text>
        <Text style={styles.reportSummary}>Continue when ready. Recording an observation is optional.</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: reportOpen }} onPress={() => setReportOpen(!reportOpen)} style={styles.reportToggle}>
          <Text style={styles.outcomeText}>Caregiver: record this step {reportOpen ? "−" : "+"}</Text>
          {session.guidedPracticeReports[session.stageId] ? <Text style={styles.reportSummary}>{session.guidedPracticeReports[session.stageId]?.label}</Text> : null}
        </Pressable>
        {reportOpen ? <ScrollView style={styles.reportChoices} contentContainerStyle={styles.reportChoicesContent}>
          <Text style={styles.reportSummary}>Your observation only. Yimma cannot see the physical attempt.</Text>
          {GUIDED_PRACTICE_OUTCOMES.map((outcome) => <Pressable key={outcome.id} accessibilityRole="radio" accessibilityState={{ selected: session.guidedPracticeReports[session.stageId]?.id === outcome.id, disabled: practiceControlsDisabled }} disabled={practiceControlsDisabled} onPress={() => { update(recordGuidedPracticeOutcome(session, outcome.id)); setReportOpen(false); }} style={[styles.outcomeChoice, practiceControlsDisabled && styles.disabledButton, session.guidedPracticeReports[session.stageId]?.id === outcome.id && styles.selectedOutcome]}><Text style={styles.outcomeText}>{outcome.label}</Text></Pressable>)}
        </ScrollView> : null}
      </View>
    );
  }
  if (session.stageId === "caregiver_confirmation") {
    return (
      <View>
        <Text style={styles.caregiverCue}>Caregiver: what did you observe overall?</Text>
        {CAREGIVER_OUTCOMES.map((outcome) => <Pressable key={outcome.id} accessibilityRole="radio" accessibilityState={{ selected: session.caregiverReportedOutcome?.id === outcome.id }} onPress={() => update(recordCaregiverOutcome(session, outcome.id))} style={[styles.outcomeChoice, session.caregiverReportedOutcome?.id === outcome.id && styles.selectedOutcome]}><Text style={styles.outcomeText}>{outcome.label}</Text></Pressable>)}
      </View>
    );
  }
  if (session.stageId === "reinforcement") return <Image source={YIMMA_BRUSH} resizeMode="contain" style={styles.heroImage} />;
  if (session.stageId === "caregiver_insight") {
    const insight = buildCaregiverInsight(session);
    return (
      <View style={styles.insightCard}>
        <Text style={styles.insightHeading}>ON SCREEN</Text>{insight.screenDemonstrated.length ? insight.screenDemonstrated.map((item) => <Text key={item} style={styles.insightItem}>• {item}</Text>) : <Text style={styles.insightItem}>No correct recognition response was recorded.</Text>}
        <Text style={styles.insightHeading}>CAREGIVER REPORTED</Text>{insight.caregiverReportedPhysical.length ? insight.caregiverReportedPhysical.map((item) => <Text key={item} style={styles.insightItem}>• {item}</Text>) : <Text style={styles.insightItem}>No physical practice was reported.</Text>}
        <Text style={styles.caregiverCue}>Trying does not confirm a successful stroke. Yimma cannot see physical practice or confirm independent brushing, retention, or use elsewhere.</Text>
        <Text style={styles.insightHeading}>NEXT TIME</Text><Text style={styles.insightItem}>{insight.nextTime}</Text>
      </View>
    );
  }
  return null;
}

export function BrushHairInteractivePilot() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [session, setSession] = useState(createBrushHairPilotSession);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [narrationPending, setNarrationPending] = useState(false);
  const [narrationFailure, setNarrationFailure] = useState(false);
  const narration = useRef<ReturnType<typeof createDeviceYimmaNarrationController> | null>(null);
  const narrationRequestToken = useRef(0);
  const pausedRef = useRef(false);
  const wasNarratingWhenPaused = useRef(false);
  const narrationPendingRef = useRef(false);
  const processingClock = useRef({ key: "", remaining: DEFAULT_PROCESSING_WINDOW_MS as number });
  if (!narration.current) narration.current = createDeviceYimmaNarrationController();
  const narrationText = session.stageId === "reinforcement" ? buildReinforcement(session) : PILOT_LANGUAGE[session.stageId];
  const narrationPayload = useMemo(() => ({ text: narrationText, narratorIdentity: "yimma", language: "en-US", source: "brush_hair_interactive_v1", delivery: { rate: 0.86, pitch: 1 }, context: { stageId: session.stageId, paused: false } }), [narrationText, session.stageId]);
  const interactionStage = session.stageId === "recognition";
  const interactionComplete = Boolean(session.interactionResults[session.stageId]?.correct);
  const guidedPracticeStage = isGuidedPracticeStage(session.stageId);
  const canContinue = (!interactionStage || (interactionComplete && session.learnerTurnPhase === TURN_PHASE.FEEDBACK)) && !narrationPending && !paused;
  const authoritativeNarrationText = session.feedback || narrationText;
  const authoritativeNarrationPayload = useMemo(() => ({ ...narrationPayload, text: authoritativeNarrationText }), [authoritativeNarrationText, narrationPayload]);

  const replayCurrentNarration = useCallback(() => {
    if (!authoritativeNarrationText || pausedRef.current || narrationPendingRef.current) return;
    const token = ++narrationRequestToken.current;
    const stageId = session.stageId;
    const phase = session.learnerTurnPhase;
    setNarrationFailure(false);
    narrationPendingRef.current = true;
    setNarrationPending(true);
    void narration.current?.replay(`replay:${stageId}:${session.attempts[stageId] || 0}`, authoritativeNarrationPayload).then((succeeded) => {
      if (token !== narrationRequestToken.current || pausedRef.current) return;
      narrationPendingRef.current = false;
      setNarrationPending(false);
      setNarrationFailure(!succeeded);
      if (succeeded && interactionStage && phase === TURN_PHASE.PROMPTING) {
        setSession((current) => current.stageId === stageId && current.learnerTurnPhase === TURN_PHASE.PROMPTING ? beginProcessingWindow(current) : current);
      }
    });
  }, [authoritativeNarrationPayload, authoritativeNarrationText, interactionStage, session.attempts, session.learnerTurnPhase, session.stageId]);

  useEffect(() => {
    if (!narrationText || pausedRef.current) return;
    if (interactionStage && session.learnerTurnPhase !== TURN_PHASE.PROMPTING) return;
    const promptKey = `stage:${session.stageId}:${session.processingRound}:${session.attempts[session.stageId] || 0}`;
    const token = ++narrationRequestToken.current;
    const stageId = session.stageId;
    setNarrationFailure(false);
    narrationPendingRef.current = true;
    setNarrationPending(true);
    void narration.current?.autoPlay(promptKey, narrationPayload).then((succeeded) => {
      if (token !== narrationRequestToken.current || pausedRef.current) return;
      narrationPendingRef.current = false;
      setNarrationPending(false);
      setNarrationFailure(!succeeded);
      if (!succeeded || !interactionStage) return;
      setSession((current) => current.stageId === stageId && current.learnerTurnPhase === TURN_PHASE.PROMPTING ? beginProcessingWindow(current) : current);
    });
  }, [interactionStage, narrationPayload, narrationText, session.attempts, session.learnerTurnPhase, session.processingRound, session.stageId]);
  useEffect(() => {
    if (!session.feedback || pausedRef.current) return;
    const token = ++narrationRequestToken.current;
    setNarrationFailure(false);
    narrationPendingRef.current = true;
    setNarrationPending(true);
    void narration.current?.autoPlay(`feedback:${session.stageId}:${session.attempts[session.stageId] || 0}:${session.processingRound}`, {
      ...narrationPayload,
      text: session.feedback,
    }).then((succeeded) => {
      if (token !== narrationRequestToken.current || pausedRef.current) return;
      narrationPendingRef.current = false;
      setNarrationPending(false);
      setNarrationFailure(!succeeded);
    });
  }, [narrationPayload, session.attempts, session.feedback, session.processingRound, session.stageId]);
  useEffect(() => {
    const key = `${session.stageId}:${session.processingRound}`;
    if (processingClock.current.key !== key) processingClock.current = { key, remaining: DEFAULT_PROCESSING_WINDOW_MS };
    if (paused || narrationPending || !interactionStage || interactionComplete || session.learnerTurnPhase !== TURN_PHASE.PROCESSING || session.supportOfferVisible) return;
    const started = Date.now();
    const timer = setTimeout(() => setSession((current) => showProcessingTimeSupport(current)), processingClock.current.remaining);
    return () => {
      clearTimeout(timer);
      processingClock.current.remaining = Math.max(0, processingClock.current.remaining - (Date.now() - started));
    };
  }, [paused, narrationPending, interactionComplete, interactionStage, session.learnerTurnPhase, session.processingRound, session.stageId, session.supportOfferVisible]);
  useEffect(() => {
    narrationPendingRef.current = narrationPending;
  }, [narrationPending]);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => mounted && setReducedMotion(value)).catch(() => {});
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReducedMotion);
    const appState = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        if (!pausedRef.current) wasNarratingWhenPaused.current = narrationPendingRef.current;
        pausedRef.current = true;
        narrationRequestToken.current += 1;
        setPaused(true);
        narrationPendingRef.current = false;
        setNarrationPending(false);
        void narration.current?.stop("app_background");
      }
    });
    return () => {
      mounted = false;
      narrationRequestToken.current += 1;
      motion.remove();
      appState.remove();
      void narration.current?.dispose();
    };
  }, []);

  const next = () => {
    if (!canContinue || narrationPending || pausedRef.current) return;
    setPaused(false);
    setSession((current) => advanceBrushHairPilot(interactionStage ? markTurnReadyForNext(current) : current));
  };
  const togglePause = () => {
    if (paused) {
      pausedRef.current = false;
      setPaused(false);
      if (wasNarratingWhenPaused.current) {
        wasNarratingWhenPaused.current = false;
        replayCurrentNarration();
      }
      return;
    }
    pausedRef.current = true;
    wasNarratingWhenPaused.current = narrationPending;
    narrationRequestToken.current += 1;
    setPaused(true);
    narrationPendingRef.current = false;
    setNarrationPending(false);
    void narration.current?.stop("pause_control");
  };

  const Body = guidedPracticeStage ? View : ScrollView;
  return (
    <View style={[styles.screen, styles.content, { paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={styles.header}>
        <Text style={styles.progress}>Brushing hair</Text>
        <Text style={styles.progress}>Step {session.stageIndex + 1} of 9</Text>
      </View>
      <Text accessibilityRole="header" style={styles.prompt}>{narrationText}</Text>
      <Body key={session.stageId} style={styles.stageBody}>
      <StageContent key={session.stageId} session={session} update={setSession} practiceControlsDisabled={paused || narrationPending} />
      {interactionStage && session.learnerTurnPhase === TURN_PHASE.PROCESSING && !session.supportOfferVisible ? <Text style={styles.processingText}>Take your time.</Text> : null}
      {narrationFailure ? <View accessibilityLiveRegion="polite" style={styles.narrationFailure}><Text style={styles.narrationFailureText}>Yimma’s voice is unavailable. The visual is still ready.</Text></View> : null}
      {narrationFailure && interactionStage && session.learnerTurnPhase === TURN_PHASE.PROMPTING ? <PilotButton label="Continue with visual" onPress={() => { setNarrationFailure(false); setSession((current) => beginProcessingWindow(current)); }} disabled={paused} /> : null}
      {session.feedback ? (
        <View accessibilityLiveRegion="polite" style={styles.feedback}>
          <Text style={styles.feedbackText}>{session.feedback}</Text>
          {session.supportOfferVisible ? <Text style={styles.supportText}>Keep trying, or ask Yimma to show this step.</Text> : null}
          {session.modeledAnswerVisible ? <Text style={styles.supportText}>Look at the highlighted answer. Then you’ll get another turn.</Text> : null}
        </View>
      ) : null}
      {session.supportOfferVisible ? (
        <View style={styles.supportActions}>
          <PilotButton label="Show me" onPress={() => setSession((current) => requestRelevantConceptModel(current))} disabled={paused || narrationPending} />
          <PilotButton label="Keep trying" onPress={() => setSession((current) => continueIndependentAttempt(current))} secondary disabled={paused || narrationPending} />
        </View>
      ) : null}
      {interactionStage && session.learnerTurnPhase === TURN_PHASE.FEEDBACK && !interactionComplete ? <PilotButton label="Try again" onPress={() => setSession((current) => beginRetryTurn(current))} disabled={paused || narrationPending} /> : null}
      </Body>
      {session.stageId === "caregiver_insight" ? (
        <PilotButton label="Finish pilot" onPress={() => router.back()} disabled={paused || narrationPending} />
      ) : !interactionStage || interactionComplete ? (
        <PilotButton label={guidedPracticeStage ? "Next step" : session.stageId === "caregiver_confirmation" ? (session.caregiverReportedOutcome ? "See caregiver summary" : "Continue without caregiver report") : session.stageId === "reinforcement" ? "What Yimma noticed" : "Continue"} onPress={next} disabled={!canContinue} />
      ) : null}
      <View style={styles.controls}><PilotButton label={paused ? "Resume" : "Pause"} onPress={togglePause} secondary /><PilotButton label="Hear this step again" onPress={replayCurrentNarration} secondary disabled={paused || narrationPending} /></View>
      <View style={styles.controls}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.exit}><Text style={styles.exitText}>Exit pilot</Text></Pressable>
      <Pressable accessibilityRole="button" onPress={() => setDetailsOpen(true)} style={styles.exit}><Text style={styles.exitText}>Developer details</Text></Pressable>
      </View>
      <Modal visible={detailsOpen} transparent animationType="none" onRequestClose={() => setDetailsOpen(false)}>
        <View style={styles.detailsBackdrop}><View style={styles.detailsCard}>
          <Text style={styles.insightHeading}>DEVELOPMENT PILOT · SESSION ONLY</Text>
          <Text style={styles.insightItem}>Screen recognition is screen evidence only. Physical practice is caregiver-reported; Yimma is not watching or scoring this turn. No persistence, production evidence, adaptive integration, or mastery updates.</Text>
          <Text style={styles.insightItem}>The artwork is static, not an action demonstration. Caregiver cues are not narrated.</Text>
          <Text style={styles.insightItem}>Turn: {session.learnerTurnPhase || "physical practice / listening"}. {reducedMotion ? "Reduced motion is on." : "Calm transitions."}</Text>
          <PilotButton label="Close details" onPress={() => setDetailsOpen(false)} />
        </View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F4F7F5" }, content: { paddingHorizontal: 18 }, stageBody: { flex: 1, minHeight: 0 },
  caregiverCue: { marginVertical: 8, color: "#51605A", fontSize: 14, lineHeight: 19 },
  reportToggle: { minHeight: 48, paddingVertical: 12 }, reportSummary: { color: "#51605A", fontSize: 13, lineHeight: 18, marginBottom: 8 },
  reportChoices: { flexShrink: 1, maxHeight: 300 }, reportChoicesContent: { paddingBottom: 6 },
  detailsBackdrop: { flex: 1, justifyContent: "center", backgroundColor: "#0008", padding: 24 }, detailsCard: { backgroundColor: "white", borderRadius: 20, padding: 20 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, devPill: { color: "#6B3E13", backgroundColor: "#FDECC8", borderRadius: 99, paddingHorizontal: 10, paddingVertical: 6, fontSize: 11, fontWeight: "900" }, progress: { color: "#51605A", fontSize: 13, fontWeight: "800" },
  title: { marginTop: 18, color: "#173A31", fontSize: 27, lineHeight: 32, fontWeight: "900" }, prompt: { marginTop: 12, color: "#18211E", fontSize: 22, lineHeight: 29, fontWeight: "800" },
  heroImage: { alignSelf: "center", width: "100%", height: 300, marginVertical: 14 },
  choiceGrid: { marginTop: 18, gap: 12 }, choiceCard: { minHeight: 112, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "#D3DDD8", borderWidth: 2, borderRadius: 22, padding: 12 }, waitingChoice: { opacity: 0.72 }, emphasizedChoice: { opacity: 1, borderColor: "#168766", borderWidth: 4, backgroundColor: "#EAF8F2" }, choiceImage: { width: 92, height: 86 }, choiceLabel: { marginLeft: 18, color: "#173A31", fontSize: 20, fontWeight: "900" },
  targetLayout: { marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12 }, targetImage: { width: "52%", height: 320 }, targetChoices: { flex: 1, gap: 12 }, targetButton: { minHeight: 68, justifyContent: "center", backgroundColor: "#FFF", borderColor: "#D3DDD8", borderWidth: 2, borderRadius: 18, padding: 12 }, targetButtonText: { color: "#173A31", fontSize: 17, fontWeight: "900", textAlign: "center" },
  sequenceStrip: { marginVertical: 18, gap: 8 }, stepDone: { backgroundColor: "#DDF3EA", padding: 14, borderRadius: 14, color: "#173A31", fontWeight: "900" }, stepQuestion: { backgroundColor: "#FDECC8", padding: 14, borderRadius: 14, color: "#6B3E13", fontWeight: "900" }, stepMuted: { backgroundColor: "#E8ECEA", padding: 14, borderRadius: 14, color: "#51605A", fontWeight: "800" }, sequenceChoice: { minHeight: 64, justifyContent: "center", backgroundColor: "#FFF", borderColor: "#D3DDD8", borderWidth: 2, borderRadius: 18, marginBottom: 10, padding: 14 }, sequenceChoiceText: { color: "#173A31", textAlign: "center", fontSize: 18, fontWeight: "900" },
  realWorldCard: { flex: 1, marginTop: 12, backgroundColor: "#FFFFFF", borderRadius: 24, padding: 12 }, realWorldImage: { width: "100%", flex: 1, minHeight: 80, maxHeight: 220 }, realWorldStep: { color: "#173A31", fontSize: 19, fontWeight: "900", marginTop: 10 }, quietNote: { marginTop: 18, color: "#51605A", lineHeight: 21, fontWeight: "700" },
  practiceInstruction: { marginTop: 14, color: "#173A31", fontSize: 19, lineHeight: 25, fontWeight: "900" },
  developmentLabel: { marginVertical: 12, color: "#77551C", fontSize: 11, lineHeight: 16, fontWeight: "900", letterSpacing: 0.6 }, outcomeChoice: { minHeight: 60, justifyContent: "center", backgroundColor: "#FFFFFF", borderColor: "#D3DDD8", borderWidth: 2, borderRadius: 17, marginBottom: 10, padding: 14 }, selectedOutcome: { borderColor: "#168766", backgroundColor: "#EAF8F2" }, outcomeText: { color: "#173A31", fontSize: 16, fontWeight: "800" },
  reinforcementCard: { marginVertical: 28, backgroundColor: "#EAF8F2", borderRadius: 24, padding: 24 }, reinforcementText: { color: "#173A31", fontSize: 24, lineHeight: 31, fontWeight: "900", textAlign: "center" }, smallTruth: { marginTop: 14, color: "#51605A", fontSize: 12, textAlign: "center", fontWeight: "700" },
  insightCard: { marginTop: 18, backgroundColor: "#FFFFFF", borderRadius: 24, padding: 18 }, insightHeading: { marginTop: 16, marginBottom: 6, color: "#176B55", fontSize: 12, fontWeight: "900", letterSpacing: 0.7 }, insightItem: { color: "#26332F", fontSize: 15, lineHeight: 22, fontWeight: "600" },
  processingText: { marginTop: 14, color: "#51605A", fontSize: 16, fontWeight: "700", textAlign: "center" }, narrationFailure: { marginTop: 14, backgroundColor: "#FDECEC", borderRadius: 18, padding: 14 }, narrationFailureText: { color: "#7A2929", fontSize: 15, lineHeight: 20, fontWeight: "700" }, feedback: { marginTop: 14, backgroundColor: "#FFF7E6", borderRadius: 18, padding: 15 }, feedbackText: { color: "#5F4519", fontSize: 17, fontWeight: "900" }, supportText: { marginTop: 5, color: "#725D35", lineHeight: 20, fontWeight: "600" }, supportActions: { gap: 0 },
  button: { minHeight: 54, marginTop: 10, alignItems: "center", justifyContent: "center", backgroundColor: "#176B55", borderRadius: 18, paddingHorizontal: 16 }, buttonText: { color: "#FFFFFF", fontSize: 17, fontWeight: "900" }, secondaryButton: { flex: 1, backgroundColor: "#FFFFFF", borderColor: "#B8CAC3", borderWidth: 2 }, secondaryButtonText: { color: "#275247", fontSize: 14 }, disabledButton: { opacity: 0.42 }, pressed: { opacity: 0.72 }, controls: { flexDirection: "row", gap: 10 }, accessibilityNote: { marginTop: 12, color: "#65716D", fontSize: 12, textAlign: "center" }, exit: { flex: 1, alignItems: "center", padding: 12 }, exitText: { color: "#5A6662", fontWeight: "800", fontSize: 12 },
});
