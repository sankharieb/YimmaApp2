import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { generateStoryFromCarePlan, type Path, type StorySeedDraft } from "@ai/storyFromCareplan";
import { emitEvent } from "@domain/events";

// Storage keys
const DRAFT_KEY = "yimma.storyseed.draft.v2";
const LAST_STORY_KEY = "yimma.storyseed.laststory.v2";
const LAST_META_KEY = "yimma.storyseed.lastmeta.v2";
const LIB_KEY = "yimma.library.stories.v1";

type Theme =
  | "Animals"
  | "Space"
  | "Ocean"
  | "Friendship"
  | "Feelings"
  | "School"
  | "Bravery"
  | "Kindness"
  | "Bedtime";

type Draft = { path: Path; theme: Theme; useCarePlan: boolean };

type LibraryItem = {
  id: string;
  title: string;
  story: string;
  createdAt: number;
  source: "story-seed";
  meta?: any;
};

const PATHS: { key: Path; label: string; sub: string }[] = [
  { key: "calm", label: "Calm", sub: "soft + slow + safe" },
  { key: "active", label: "Active", sub: "movement + energy + focus" },
  { key: "creative", label: "Creative", sub: "imagination + expression" },
];

const THEMES: Theme[] = [
  "Animals",
  "Space",
  "Ocean",
  "Friendship",
  "Feelings",
  "School",
  "Bravery",
  "Kindness",
  "Bedtime",
];

function defaultDraft(): Draft {
  return { path: "calm", theme: "Animals", useCarePlan: true };
}

// Your old local fallback (kept as backup)
function buildStoryLocal(d: Draft) {
  const opener =
    d.path === "calm"
      ? "It was a gentle day."
      : d.path === "active"
      ? "It was a bright, busy day."
      : "It was a curious, colorful day.";

  const vibe =
    d.path === "calm"
      ? "slow breaths and cozy steps"
      : d.path === "active"
      ? "strong moves and focused energy"
      : "creative choices and brave ideas";

  const themeLine =
    d.theme === "Animals"
      ? "A small panda wanted to help a friend feel safe."
      : d.theme === "Space"
      ? "A tiny star-traveler learned how to steady their body."
      : d.theme === "Ocean"
      ? "A brave little wave practiced getting calm again."
      : d.theme === "Friendship"
      ? "Two friends tried a new way to work things out together."
      : d.theme === "Feelings"
      ? "A feeling showed up—big and loud—and needed care."
      : d.theme === "School"
      ? "A kid got ready for school with a simple plan."
      : d.theme === "Bravery"
      ? "A brave moment arrived, and courage grew step by step."
      : d.theme === "Kindness"
      ? "A kind idea turned a hard moment into an easier one."
      : "A bedtime moment needed softness and a simple routine.";

  return (
    `${opener}\n\n` +
    `${themeLine}\n\n` +
    `So they chose ${vibe}. ` +
    `They tried one small step, then another. ` +
    `And even when it wasn’t perfect, they didn’t give up.\n\n` +
    `“I’m here with you,” Yimma said. “We can start whenever you want.”`
  );
}

async function readLibrary(): Promise<LibraryItem[]> {
  const v = await AsyncStorage.getItem(LIB_KEY);
  if (!v) return [];
  try {
    const arr = JSON.parse(v);
    return Array.isArray(arr) ? (arr as LibraryItem[]) : [];
  } catch {
    return [];
  }
}

async function writeLibrary(items: LibraryItem[]) {
  await AsyncStorage.setItem(LIB_KEY, JSON.stringify(items));
}

export default function StorySeedTab() {
  const [draft, setDraft] = useState<Draft>(defaultDraft());
  const [story, setStory] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [lastMeta, setLastMeta] = useState<any>(null);

  const title = useMemo(() => {
    const p = draft.path === "calm" ? "Calm" : draft.path === "active" ? "Active" : "Creative";
    const mode = draft.useCarePlan ? "Care Plan" : "Theme";
    return `${p} • ${mode} • ${draft.theme}`;
  }, [draft]);

  useEffect(() => {
    emitEvent({ type: "STORYSEED_OPENED", ts: Date.now() });

    (async () => {
      const savedDraft = await AsyncStorage.getItem(DRAFT_KEY);
      if (savedDraft) {
        try {
          const parsed = JSON.parse(savedDraft) as Draft;
          if (parsed?.path && parsed?.theme) setDraft({ ...defaultDraft(), ...parsed });
        } catch {}
      }

      const last = await AsyncStorage.getItem(LAST_STORY_KEY);
      if (last) setStory(last);

      const meta = await AsyncStorage.getItem(LAST_META_KEY);
      if (meta) {
        try {
          setLastMeta(JSON.parse(meta));
        } catch {}
      }
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft)).catch(() => {});
  }, [draft]);

  const createStory = async () => {
    try {
      setCreating(true);
      setLastMeta(null);

      emitEvent({
        type: "STORYSEED_CREATE",
        ts: Date.now(),
        meta: { path: draft.path, theme: draft.theme, useCarePlan: draft.useCarePlan },
      });

      if (draft.useCarePlan) {
        const res = await generateStoryFromCarePlan({
          path: draft.path,
          theme: draft.theme,
          useCarePlan: true,
        } satisfies StorySeedDraft);

        setStory(res.story);
        setLastMeta(res.ok ? res.meta : { reason: res.reason });

        await AsyncStorage.setItem(LAST_STORY_KEY, res.story);
        await AsyncStorage.setItem(LAST_META_KEY, JSON.stringify(res.ok ? res.meta : { reason: res.reason }));

        if (!res.ok && res.reason === "NO_ACTIVE_GOAL") {
          Alert.alert("No active goal", "Ask caregiver to set an active Care Plan goal, then try again.");
        }
        return;
      }

      // Fallback: theme-based local story
      const s = buildStoryLocal(draft);
      setStory(s);
      await AsyncStorage.setItem(LAST_STORY_KEY, s);
      await AsyncStorage.setItem(LAST_META_KEY, JSON.stringify({ mode: "theme" }));
    } finally {
      setCreating(false);
    }
  };

  const saveToLibrary = async () => {
    if (!story) return;

    try {
      setSaving(true);

      const items = await readLibrary();
      const now = Date.now();
      const item: LibraryItem = {
        id: `seed_${now}`,
        title,
        story,
        createdAt: now,
        source: "story-seed",
        meta: lastMeta ?? undefined,
      };

      await writeLibrary([item, ...items]);

      emitEvent({ type: "STORYSEED_SAVED", ts: Date.now(), meta: { hasMeta: !!lastMeta } });

      Alert.alert("Saved", "Story saved to Library.");
    } finally {
      setSaving(false);
    }
  };

  const clearStory = async () => {
    await AsyncStorage.removeItem(LAST_STORY_KEY);
    await AsyncStorage.removeItem(LAST_META_KEY);
    setStory("");
    setLastMeta(null);
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.h1}>Story Seed</Text>
      <Text style={styles.sub}>Pick what you need right now. Yimma will make a short story that fits.</Text>

      {/* Continue last story */}
      {story ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Continue</Text>
          <Text style={styles.small}>Your last story is ready.</Text>

          {lastMeta?.goalTitle ? (
            <Text style={styles.metaNote}>From Care Plan: {String(lastMeta.goalTitle)}</Text>
          ) : null}

          <View style={styles.row}>
            <Pressable style={styles.ghostBtn} onPress={clearStory}>
              <Text style={styles.ghostText}>Clear</Text>
            </Pressable>
            <Pressable style={styles.primaryBtnSmall} onPress={saveToLibrary} disabled={saving}>
              <Text style={styles.primaryText}>{saving ? "Saving..." : "Save to Library"}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Mode toggle */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Story source</Text>

        <View style={styles.row}>
          <Pressable
            onPress={() => setDraft((d) => ({ ...d, useCarePlan: true }))}
            style={[styles.chip, draft.useCarePlan && styles.chipActive]}
          >
            <Text style={[styles.chipText, draft.useCarePlan && styles.chipTextActive]}>Use Care Plan</Text>
          </Pressable>

          <Pressable
            onPress={() => setDraft((d) => ({ ...d, useCarePlan: false }))}
            style={[styles.chip, !draft.useCarePlan && styles.chipActive]}
          >
            <Text style={[styles.chipText, !draft.useCarePlan && styles.chipTextActive]}>Use Theme</Text>
          </Pressable>
        </View>

        <Text style={styles.small}>
          {draft.useCarePlan
            ? "Yimma will use the caregiver’s active goal to generate a catchy routine story."
            : "Yimma will use your selected theme (offline)."}
        </Text>
      </View>

      {/* Pick Path */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>What do you need right now?</Text>
        <View style={styles.pills}>
          {PATHS.map((p) => {
            const active = draft.path === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => setDraft((d) => ({ ...d, path: p.key }))}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>{p.label}</Text>
                <Text style={[styles.pillSub, active && styles.pillSubActive]}>{p.sub}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Pick Theme */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pick a theme</Text>
        <View style={styles.chipsWrap}>
          {THEMES.map((t) => {
            const active = draft.theme === t;
            return (
              <Pressable
                key={t}
                onPress={() => setDraft((d) => ({ ...d, theme: t }))}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{t}</Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable style={styles.primaryBtn} onPress={createStory} disabled={creating}>
          <Text style={styles.primaryText}>{creating ? "Creating..." : "Create my story"}</Text>
        </Pressable>
      </View>

      {/* Story Output */}
      {story ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{title}</Text>
          <Text style={styles.story}>{story}</Text>

          <View style={styles.row}>
            <Pressable style={styles.ghostBtn} onPress={createStory} disabled={creating}>
              <Text style={styles.ghostText}>{creating ? "Working..." : "Read again"}</Text>
            </Pressable>

            <Pressable style={styles.primaryBtnSmall} onPress={saveToLibrary} disabled={saving}>
              <Text style={styles.primaryText}>{saving ? "Saving..." : "Save"}</Text>
            </Pressable>
          </View>

          <Text style={styles.note}>Next: voice + music cues.</Text>
        </View>
      ) : null}

      <View style={{ height: 18 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB", gap: 12 },
  h1: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", fontWeight: "600", lineHeight: 20 },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  small: { color: "#6B7280", fontWeight: "600" },
  metaNote: { color: "#111827", fontWeight: "800" },

  pills: { gap: 10 },
  pill: { padding: 12, borderRadius: 16, backgroundColor: "rgba(0,0,0,0.06)" },
  pillActive: { backgroundColor: "#111827" },
  pillText: { fontWeight: "900", color: "#111827", fontSize: 16 },
  pillTextActive: { color: "white" },
  pillSub: { marginTop: 2, fontWeight: "700", color: "#6B7280" },
  pillSubActive: { color: "rgba(255,255,255,0.85)" },

  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.06)" },
  chipActive: { backgroundColor: "#111827" },
  chipText: { fontWeight: "800", color: "#111827" },
  chipTextActive: { color: "white" },

  primaryBtn: { marginTop: 10, paddingVertical: 12, borderRadius: 14, backgroundColor: "#111827", alignItems: "center" },
  primaryBtnSmall: { flex: 1, paddingVertical: 12, borderRadius: 14, backgroundColor: "#111827", alignItems: "center" },
  primaryText: { color: "white", fontWeight: "900" },

  ghostBtn: { flex: 1, paddingVertical: 12, borderRadius: 14, backgroundColor: "rgba(0,0,0,0.06)", alignItems: "center" },
  ghostText: { fontWeight: "900", color: "#111827" },

  row: { flexDirection: "row", gap: 10, marginTop: 10 },
  story: { color: "#111827", fontWeight: "600", lineHeight: 20, marginTop: 4 },
  note: { marginTop: 8, fontSize: 12, color: "#9CA3AF", textAlign: "center" },
});
