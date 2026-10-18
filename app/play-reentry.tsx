import { useFocusEffect } from "@react-navigation/native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { initAudioOnce, speak as busSpeak, stopSpeech } from "../ai/audioBus";
import { loadSharedChildProfile } from "../domain/childProfileSpine";
import { loadMissionSchedules } from "../domain/missionScheduler";
import {
  buildRoutineMissionCards,
  getNextRoutineMissionCard,
  loadRoutineSpineSnapshot,
  type RoutineMissionCard,
} from "../domain/routineSpine";

function appLabel(appKey: string) {
  switch (appKey) {
    case "youtube":
      return "YouTube";
    case "roblox":
      return "Roblox";
    case "spotify":
      return "Spotify";
    case "calm_music":
      return "Calm Music";
    default:
      return appKey.replace(/_/g, " ");
  }
}

function formatAppList(rawValue: string | string[] | undefined) {
  const text = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (!text) return "your trusted apps";
  const labels = text
    .split(",")
    .map((item) => appLabel(item.trim()))
    .filter(Boolean);
  return labels.length ? labels.join(", ") : "your trusted apps";
}

function readParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function PlayReentryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    apps?: string;
    minutes?: string;
    expiredAt?: string;
    scheduleId?: string;
    routineId?: string;
  }>();

  const [nextMission, setNextMission] = useState<RoutineMissionCard | null>(null);
  const [childName, setChildName] = useState("");
  const [endedMissionTitle, setEndedMissionTitle] = useState("");
  const [endedRoutineName, setEndedRoutineName] = useState("");
  const [lowStimulation, setLowStimulation] = useState(false);
  const [visualFirst, setVisualFirst] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<"en-US" | "fi-FI">("en-US");
  const hasSpokenRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const scheduleId = readParam(params.scheduleId);
        const [snapshot, profile, schedules] = await Promise.all([
          loadRoutineSpineSnapshot(),
          loadSharedChildProfile(),
          loadMissionSchedules(),
        ]);
        if (!alive) return;
        const cards = buildRoutineMissionCards(snapshot.dailyMissions);
        const upcoming = getNextRoutineMissionCard(cards);
        const schedule = scheduleId
          ? schedules.find((item) => item.id === scheduleId) ?? null
          : null;

        setNextMission(upcoming);
        setChildName(profile?.displayName?.trim() || "");
        setEndedMissionTitle(schedule?.title ?? "");
        setEndedRoutineName(schedule?.routineName ?? "");
        setLowStimulation(profile?.regulationProfile?.sensoryMode === "low_stimulation");
        setVisualFirst(profile?.communicationPreferences?.instructionStyle === "visual_first");
        setVoiceLanguage(profile?.communicationPreferences?.voiceLanguage === "fi-FI" ? "fi-FI" : "en-US");
        hasSpokenRef.current = false;
      })();
      return () => {
        alive = false;
        stopSpeech().catch(() => {});
      };
    }, [params.scheduleId])
  );

  const appsLabel = useMemo(() => formatAppList(params.apps), [params.apps]);
  const minutes = useMemo(() => {
    const value = Number(readParam(params.minutes));
    return Number.isFinite(value) && value > 0 ? value : null;
  }, [params.minutes]);

  const calmSequence = useMemo(() => {
    const steps = [
      {
        title: "Pause play time",
        body: minutes
          ? `${appsLabel} were open for ${minutes} minute${minutes === 1 ? "" : "s"}. That play window is complete now.`
          : `${appsLabel} are closed for now.`,
      },
      {
        title: "Come back to Yimma",
        body: endedMissionTitle
          ? `Yimma is ready to guide ${endedMissionTitle.toLowerCase()} again with the same calm support.`
          : "Yimma is ready to guide the next part of the day with calm support.",
      },
      {
        title: "Choose what happens next",
        body: nextMission
          ? `We can gently continue with ${nextMission.title}.`
          : "We can head back to Kids Daily and choose the next mission together.",
      },
    ];
    return steps;
  }, [appsLabel, endedMissionTitle, minutes, nextMission]);

  const lowStimMessage = useMemo(() => {
    if (endedMissionTitle) {
      return `${endedMissionTitle} is done. Yimma is ready for the next step.`;
    }
    return "Play time is done. Yimma is ready.";
  }, [endedMissionTitle]);

  const lowStimHint = useMemo(() => {
    if (nextMission?.activeStepTitle) return nextMission.activeStepTitle;
    if (nextMission?.title) return nextMission.title;
    return "Go back to Kids Daily.";
  }, [nextMission]);

  const lowStimSpeechLine = useMemo(() => {
    if (!lowStimulation) return "";
    if (voiceLanguage === "fi-FI") {
      if (visualFirst) return "Katso tätä.";
      return "Tule mukaan. Yksi seuraava askel.";
    }
    if (visualFirst) return "Look here.";
    return "Come with me. One next step.";
  }, [lowStimulation, visualFirst, voiceLanguage]);

  useEffect(() => {
    if (!lowStimSpeechLine || hasSpokenRef.current) return;

    let cancelled = false;
    hasSpokenRef.current = true;

    (async () => {
      try {
        await initAudioOnce();
        if (cancelled) return;
        await busSpeak(lowStimSpeechLine, {
          language: voiceLanguage,
          rate: 0.78,
          pitch: 0.96,
        });
      } catch {}
    })();

    return () => {
      cancelled = true;
    };
  }, [lowStimSpeechLine, voiceLanguage]);

  const onOpenKidsDaily = () => {
    router.replace("/(tabs)/kids" as any);
  };

  const onStartNextMission = () => {
    if (!nextMission) {
      onOpenKidsDaily();
      return;
    }

    if (nextMission.routineId) {
      router.replace({
        pathname: "/routines/player",
        params: {
          routineId: nextMission.routineId,
          startStepId: nextMission.activeStepId ?? nextMission.firstStepId ?? "",
          startStepIndex: String(nextMission.activeStepIndex ?? nextMission.firstStepIndex ?? 0),
          source: "play.reentry",
          dailyMissionId: nextMission.id,
        },
      } as any);
      return;
    }

    router.replace({
      pathname: "/mission/preview",
      params: {
        task: nextMission.title,
        mode: nextMission.mode,
        source: "play.reentry",
        missionId: nextMission.id,
      },
    } as any);
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, lowStimulation && styles.containerLowStim]}>
      <View style={[styles.heroCard, lowStimulation && styles.heroCardLowStim]}>
        <Text style={styles.eyebrow}>{lowStimulation ? "Yimma" : "Yimma is ready again"}</Text>
        <Text style={[styles.title, lowStimulation && styles.titleLowStim]}>
          {lowStimulation
            ? childName
              ? `${childName}, come back with Yimma.`
              : "Come back with Yimma."
            : childName
              ? `${childName}, app time is finished.`
              : "App time is finished."}
        </Text>
        <Text style={[styles.sub, lowStimulation && styles.subLowStim]}>
          {lowStimulation
            ? lowStimMessage
            : endedMissionTitle
              ? `You finished ${endedMissionTitle}${endedRoutineName ? ` from ${endedRoutineName}` : ""}, had some play time, and now Yimma can guide what comes next.`
              : "You had some play time, and now Yimma can gently guide what comes next."}
        </Text>
      </View>

      {lowStimulation ? (
        <View style={[styles.card, styles.cardLowStim]}>
          <Text style={styles.cardTitle}>Next</Text>
          <Text style={styles.nextTitle}>{visualFirst ? "Look here" : "One next step"}</Text>
          <Text style={styles.nextStep}>{lowStimHint}</Text>
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>What happens next</Text>
            <View style={styles.sequenceList}>
              {calmSequence.map((item, index) => (
                <View key={item.title} style={styles.sequenceRow}>
                  <View style={styles.sequenceBadge}>
                    <Text style={styles.sequenceBadgeText}>{index + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sequenceTitle}>{item.title}</Text>
                    <Text style={styles.sequenceBody}>{item.body}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Gentle next step</Text>
            {nextMission ? (
              <>
                <Text style={styles.nextTitle}>{nextMission.title}</Text>
                <Text style={styles.nextMeta}>
                  {nextMission.doneSteps}/{nextMission.totalSteps} steps done
                </Text>
                {nextMission.activeStepTitle ? (
                  <Text style={styles.nextStep}>Next: {nextMission.activeStepTitle}</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.nextStep}>
                Head back to Kids Daily and choose the next mission together with Yimma.
              </Text>
            )}
          </View>
        </>
      )}

      <View style={styles.buttonStack}>
        <Pressable style={[styles.primaryBtn, lowStimulation && styles.primaryBtnLowStim]} onPress={onStartNextMission}>
          <Text style={styles.primaryBtnText}>
            {nextMission ? (lowStimulation ? "Start" : "Start with Yimma") : "Go to Kids Daily"}
          </Text>
        </Pressable>

        {!lowStimulation ? (
          <Pressable style={styles.secondaryBtn} onPress={onOpenKidsDaily}>
            <Text style={styles.secondaryBtnText}>Back to Kids Daily</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: "#F8FAFC",
    padding: 20,
    gap: 14,
    justifyContent: "center",
  },
  containerLowStim: {
    backgroundColor: "#FCFCFD",
    gap: 10,
  },
  heroCard: {
    backgroundColor: "#FFF7ED",
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: "#FED7AA",
    gap: 8,
  },
  heroCardLowStim: {
    backgroundColor: "#F8FAFC",
    borderColor: "#E2E8F0",
    paddingVertical: 20,
  },
  eyebrow: {
    color: "#C2410C",
    fontWeight: "900",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  title: {
    color: "#111827",
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 32,
  },
  titleLowStim: {
    fontSize: 28,
    lineHeight: 34,
  },
  sub: {
    color: "#7C2D12",
    fontWeight: "700",
    lineHeight: 20,
  },
  subLowStim: {
    color: "#334155",
    fontSize: 16,
    lineHeight: 24,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 8,
  },
  cardLowStim: {
    paddingVertical: 22,
    gap: 10,
  },
  cardTitle: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  sequenceList: {
    gap: 12,
    marginTop: 2,
  },
  sequenceRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  sequenceBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#E0F2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  sequenceBadgeText: {
    color: "#0369A1",
    fontWeight: "900",
  },
  sequenceTitle: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 15,
  },
  sequenceBody: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
    marginTop: 2,
  },
  nextTitle: {
    color: "#111827",
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 28,
  },
  nextMeta: {
    color: "#6B7280",
    fontWeight: "800",
  },
  nextStep: {
    color: "#1F2937",
    fontWeight: "700",
    lineHeight: 20,
    marginTop: 4,
  },
  buttonStack: {
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: "#111827",
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: "center",
  },
  primaryBtnLowStim: {
    paddingVertical: 16,
    borderRadius: 20,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },
  secondaryBtn: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  secondaryBtnText: {
    color: "#111827",
    fontWeight: "900",
  },
});

