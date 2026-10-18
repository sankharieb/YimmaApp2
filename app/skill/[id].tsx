// app/skill/[id].tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Speech from "expo-speech";
import { useEffect, useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { loadSkills, logRep } from "../../ai/recommender";
import { awardCompletion } from "../../ai/rewards";
import Confetti from "../../components/ui/Confetti";
import { SKILL_STEPS, type Step } from "../../data/skillSteps";

const KEY_PREFIX = "yimma.skill.steps.v1.";
const OV_PREFIX = "yimma.task.override.v1.";

type TaskOverride = {
  title: string;
  steps: { id: string; text: string; hint?: string; durationSec?: number; prompt?: string }[];
  reinforcement?: string[];
};

type UIStep = Step & {
  prompt?: string;
};

export default function SkillTask() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const skillId = decodeURIComponent(id || "");
  const storageKey = KEY_PREFIX + skillId;
  const overrideKey = OV_PREFIX + skillId;

  const [title, setTitle] = useState<string>("");
  const [steps, setSteps] = useState<UIStep[]>([]);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [reinforcement, setReinforcement] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [confetti, setConfetti] = useState(false);

  const say = (text: string) => {
    try {
      Speech.stop();
      Speech.speak(text, { language: "en-US", pitch: 1.04, rate: 1.04 });
    } catch {}
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        let overrideLoaded = false;

        const rawOv = await AsyncStorage.getItem(overrideKey);
        if (rawOv) {
          try {
            const ov = JSON.parse(rawOv) as TaskOverride;
            if (ov?.title && Array.isArray(ov.steps) && ov.steps.length) {
              setTitle(ov.title);
              setSteps(
                ov.steps.map((s) => ({
                  id: s.id,
                  text: s.text,
                  hint: s.hint,
                  durationSec: s.durationSec,
                  prompt: s.prompt,
                }))
              );
              setReinforcement(Array.isArray(ov.reinforcement) ? ov.reinforcement : []);
              overrideLoaded = true;
            }
          } catch {
            // ignore bad JSON
          }
        }

        if (!overrideLoaded) {
          const skills = await loadSkills();
          const skill = skills.find((s) => s.id === skillId);
          const preset = SKILL_STEPS[skillId];

          if (preset) {
            setTitle(preset.title);
            setSteps(preset.steps as UIStep[]);
            setReinforcement(preset.reinforcement || []);
          } else {
            setTitle(skill?.name || "Task");
            setSteps([
              { id: "start", text: "Discuss steps with caregiver" },
              { id: "do", text: "Complete the task" },
            ]);
          }
        }

        const raw = await AsyncStorage.getItem(storageKey);
        setChecked(raw ? JSON.parse(raw) : {});
      } catch {
        setChecked({});
      } finally {
        setLoading(false);
      }
    })();
  }, [skillId, storageKey, overrideKey]);

  const allDone = useMemo(
    () => steps.length > 0 && steps.every((s) => checked[s.id]),
    [steps, checked]
  );

  const toggle = async (step: UIStep) => {
    const next = { ...checked, [step.id]: !checked[step.id] };
    setChecked(next);
    await AsyncStorage.setItem(storageKey, JSON.stringify(next));

    if (next[step.id]) {
      const spoken = step.prompt && String(step.prompt).trim() ? step.prompt : step.text;
      say(spoken + " — nice!");
    }
  };

  const reset = async () => {
    setChecked({});
    await AsyncStorage.removeItem(storageKey);
  };

  const completeTask = async () => {
    try {
      if (!allDone) {
        Alert.alert("Not finished", "Complete all steps first.");
        return;
      }

      await logRep(skillId);
      await awardCompletion(skillId);

      const msg = reinforcement.length
        ? reinforcement[Math.floor(Math.random() * reinforcement.length)]
        : "Great job!";
      say(msg);

      setConfetti(true);

      setTimeout(async () => {
        setConfetti(false);
        await reset();
        router.replace("/(tabs)/lifeskills");
      }, 1400);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "Could not log completion");
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <Text>Loading task…</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Confetti visible={confetti} />

      <ScrollView contentContainerStyle={styles.wrap}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>
          Tap a step to check it off. Tap “Coach” to hear the prompt.
        </Text>

        <TouchableOpacity
          onPress={() => say("Hi! I am Yimma. Your voice is working. Let’s do this together.")}
          style={[styles.btn, styles.ghost, { alignSelf: "flex-start", marginBottom: 8 }]}
        >
          <Text style={[styles.btnTxt, styles.ghostTxt]}>Test Voice</Text>
        </TouchableOpacity>

        {steps.map((s) => {
          const spoken = s.prompt && String(s.prompt).trim() ? s.prompt : s.text;
          return (
            <View key={s.id} style={styles.row}>
              <TouchableOpacity
                onPress={() => toggle(s)}
                style={[styles.checkbox, checked[s.id] && styles.checkboxOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!checked[s.id] }}
              >
                {checked[s.id] && <Text style={styles.check}>✓</Text>}
              </TouchableOpacity>

              <View style={{ flex: 1 }}>
                <Text style={styles.stepTxt}>{s.text}</Text>
                {!!s.hint && <Text style={styles.hint}>Hint: {s.hint}</Text>}
                {!!s.durationSec && (
                  <Text style={styles.timerNote}>Suggested time: {s.durationSec}s</Text>
                )}
              </View>

              <TouchableOpacity onPress={() => say(spoken)} style={styles.coachBtn}>
                <Text style={styles.coachTxt}>Coach</Text>
              </TouchableOpacity>
            </View>
          );
        })}

        <View style={{ height: 12 }} />

        <View style={styles.actionRow}>
          <TouchableOpacity onPress={reset} style={[styles.btn, styles.ghost]}>
            <Text style={[styles.btnTxt, styles.ghostTxt]}>Reset</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={completeTask} style={[styles.btn, styles.primary]}>
            <Text style={[styles.btnTxt, { color: "#fff" }]}>Mark Task Done</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.note}>
          Completing a task adds <Text style={{ fontWeight: "900" }}>1 rep</Text> and awards a star.
          See progress in Life Skills and Insights.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  wrap: { backgroundColor: "#fff", paddingHorizontal: 16, paddingBottom: 20 },
  title: { fontSize: 22, fontWeight: "900", marginTop: 16, color: "#111827" },
  sub: { color: "#6b7280", marginTop: 4, marginBottom: 12, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9fafb",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    marginTop: 8,
    gap: 10,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#94a3b8",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  check: { color: "#fff", fontWeight: "900" },
  stepTxt: { fontSize: 16, fontWeight: "800", color: "#111827" },
  hint: { color: "#6b7280", marginTop: 2 },
  timerNote: { color: "#64748b", marginTop: 2, fontStyle: "italic" },
  coachBtn: {
    borderWidth: 1,
    borderColor: "#2563eb",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  coachTxt: { color: "#2563eb", fontWeight: "900" },
  actionRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  btn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10 },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#e5e7eb" },
  ghostTxt: { color: "#111827", fontWeight: "900" },
  primary: { backgroundColor: "#2563eb" },
  btnTxt: { fontWeight: "900" },
  note: { color: "#6b7280", marginTop: 16 },
});