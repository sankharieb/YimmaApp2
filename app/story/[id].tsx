// app/story/[id].tsx
import { Story, getProgress, listStories } from "@data/stories";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

type Progress = {
  storyId: string;
  pageIndex: number;
  finished?: boolean;
  updatedAt: number;
};

function progressKey(storyId: string) {
  return `yimma.story.progress.v1:${storyId}`;
}

export default function StoryReaderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const storyId = String(params.id || "");

  const [stories, setStories] = useState<Story[]>([]);
  const story = useMemo(
    () => stories.find((s) => s.id === storyId) || null,
    [stories, storyId]
  );

  const [pageIndex, setPageIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // Load stories list
  useEffect(() => {
    (async () => {
      const s = await listStories();
      setStories(Array.isArray(s) ? s : []);
    })();
  }, []);

  // Load saved progress for this story (resumes where you left off)
  useEffect(() => {
    if (!storyId) return;
    (async () => {
      try {
        const p = await getProgress(storyId); // uses your existing @data/stories progress if present
        if (p?.pageIndex != null) setPageIndex(Math.max(0, p.pageIndex));
      } catch {
        // fallback to AsyncStorage key below
      }

      try {
        const raw = await AsyncStorage.getItem(progressKey(storyId));
        if (raw) {
          const parsed = JSON.parse(raw) as Progress;
          if (typeof parsed.pageIndex === "number") {
            setPageIndex(Math.max(0, parsed.pageIndex));
          }
        }
      } catch {}

      setLoaded(true);
    })();
  }, [storyId]);

  const chunks = useMemo(() => {
    if (!story?.text) return [];
    // Simple chunking for now (keeps it stable)
    const parts = story.text
      .split("\n")
      .map((p) => p.trim())
      .filter(Boolean);

    // If story text is a single big paragraph, chunk by length
    if (parts.length <= 1) {
      const t = story.text.trim();
      const out: string[] = [];
      let i = 0;
      const size = 650; // readable per "page"
      while (i < t.length) {
        out.push(t.slice(i, i + size));
        i += size;
      }
      return out;
    }
    return parts;
  }, [story?.text]);

  const total = chunks.length || 1;

  const saveProgress = async (nextIndex: number, finished?: boolean) => {
    if (!storyId) return;
    const payload: Progress = {
      storyId,
      pageIndex: nextIndex,
      finished: !!finished,
      updatedAt: Date.now(),
    };

    // Always save locally (guaranteed)
    await AsyncStorage.setItem(progressKey(storyId), JSON.stringify(payload));
  };

  const next = async () => {
    const nextIndex = Math.min(total - 1, pageIndex + 1);
    setPageIndex(nextIndex);
    await saveProgress(nextIndex, nextIndex >= total - 1);
  };

  const back = async () => {
    const nextIndex = Math.max(0, pageIndex - 1);
    setPageIndex(nextIndex);
    await saveProgress(nextIndex, false);
  };

  const markDone = async () => {
    await saveProgress(Math.min(pageIndex, total - 1), true);
    router.back();
  };

  if (!storyId) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Story</Text>
        <Text style={styles.body}>Missing story id.</Text>
        <Pressable style={styles.btn} onPress={() => router.back()}>
          <Text style={styles.btnText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  if (!loaded || !story) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Story</Text>
        <Text style={styles.body}>
          {!loaded ? "Loading…" : "Story not found."}
        </Text>
        <Pressable style={styles.btn} onPress={() => router.back()}>
          <Text style={styles.btnText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backTxt}>←</Text>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{story.title}</Text>
          <Text style={styles.sub}>
            {story.coverEmoji || "📖"} • Page {pageIndex + 1} / {total}
          </Text>
        </View>
      </View>

      {/* Content */}
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.pageText}>{chunks[pageIndex] || story.text}</Text>
      </ScrollView>

      {/* Footer controls */}
      <View style={styles.footer}>
        <Pressable
          onPress={back}
          disabled={pageIndex === 0}
          style={[styles.btn, styles.btnGhost, pageIndex === 0 && styles.btnDisabled]}
        >
          <Text style={[styles.btnGhostText]}>Back</Text>
        </Pressable>

        {pageIndex < total - 1 ? (
          <Pressable onPress={next} style={[styles.btn, styles.btnPrimary]}>
            <Text style={styles.btnText}>Next</Text>
          </Pressable>
        ) : (
          <Pressable onPress={markDone} style={[styles.btn, styles.btnPrimary]}>
            <Text style={styles.btnText}>Done</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  backTxt: { fontSize: 18, fontWeight: "900" },

  title: { fontSize: 18, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 2, color: "#6B7280", fontWeight: "700", fontSize: 12 },

  content: { padding: 16, paddingBottom: 22 },
  pageText: { fontSize: 16, lineHeight: 24, color: "#111827", fontWeight: "600" },

  footer: {
    flexDirection: "row",
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },

  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { backgroundColor: "#111827" },
  btnGhost: { backgroundColor: "rgba(0,0,0,0.06)" },
  btnDisabled: { opacity: 0.4 },

  btnText: { color: "#FFFFFF", fontWeight: "900" },
  btnGhostText: { color: "#111827", fontWeight: "900" },

  body: { padding: 16, color: "#6B7280", fontWeight: "700" },
});
