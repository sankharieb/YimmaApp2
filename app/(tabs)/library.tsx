// app/(tabs)/library.tsx
import {
  Story,
  getFavorites,
  getProgress,
  listStories,
  toggleFavorite,
} from "@data/stories";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";

type Filter = { level?: Story["level"]; topic?: string };

// ✅ Saved stories (Story Seed / future AI outputs)
const SAVED_KEY = "yimma.library.stories.v1";

type SavedStory = {
  id: string;
  title: string;
  story: string;
  createdAt: number;
  source?: string; // e.g. "story-seed"
};

function formatDate(ts: number) {
  try {
    return new Date(ts).toLocaleDateString();
  } catch {
    return "";
  }
}

export default function LibraryTab() {
  // ---- Curated library state (your existing code) ----
  const [stories, setStories] = useState<Story[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [filter, setFilter] = useState<Filter>({});

  // ---- Saved stories state (new) ----
  const [saved, setSaved] = useState<SavedStory[]>([]);
  const [openSavedId, setOpenSavedId] = useState<string | null>(null);

  // Load curated stories
  useEffect(() => {
    (async () => {
      const [cats, favIds] = await Promise.all([listStories(), getFavorites()]);
      setStories(Array.isArray(cats) ? cats : []);
      setFavs(Array.isArray(favIds) ? favIds : []);
    })();
  }, []);

  // Load saved stories
  const loadSaved = async () => {
    const v = await AsyncStorage.getItem(SAVED_KEY);
    if (!v) {
      setSaved([]);
      return;
    }
    try {
      const arr = JSON.parse(v);
      setSaved(Array.isArray(arr) ? arr : []);
    } catch {
      setSaved([]);
    }
  };

  useEffect(() => {
    loadSaved();
  }, []);

  const deleteSavedOne = (id: string) => {
    Alert.alert("Delete saved story", "Delete this saved story?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const next = saved.filter((x) => x.id !== id);
          await AsyncStorage.setItem(SAVED_KEY, JSON.stringify(next));
          setSaved(next);
          if (openSavedId === id) setOpenSavedId(null);
        },
      },
    ]);
  };

  const clearAllSaved = () => {
    Alert.alert("Clear saved stories", "Delete all saved stories?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete All",
        style: "destructive",
        onPress: async () => {
          await AsyncStorage.removeItem(SAVED_KEY);
          setSaved([]);
          setOpenSavedId(null);
        },
      },
    ]);
  };

  const topics = useMemo(() => {
    if (!stories?.length) return [];
    const set = new Set<string>();
    for (const s of stories) {
      (s.topics || []).forEach((t) => set.add(t));
    }
    return Array.from(set).sort();
  }, [stories]);

  const levels: Story["level"][] = ["starter", "easy", "medium", "advanced"];

  const shown = useMemo(() => {
    let arr = stories || [];
    if (filter.level) arr = arr.filter((s) => s.level === filter.level);
    if (filter.topic)
      arr = arr.filter((s) => (s.topics || []).includes(filter.topic!));
    return arr;
  }, [stories, filter]);

  async function onToggleFav(id: string) {
    const next = await toggleFavorite(id);
    setFavs(next);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Library</Text>

      {/* ✅ NEW: Saved stories section */}
      <View style={styles.savedWrap}>
        <View style={styles.savedHeader}>
          <Text style={styles.savedTitle}>Saved by me</Text>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable style={styles.savedBtn} onPress={loadSaved}>
              <Text style={styles.savedBtnTxt}>Refresh</Text>
            </Pressable>
            <Pressable
              style={[styles.savedBtn, saved.length ? styles.savedBtnDanger : styles.savedBtnDisabled]}
              onPress={clearAllSaved}
              disabled={!saved.length}
            >
              <Text style={[styles.savedBtnTxt, saved.length ? styles.savedBtnTxtDanger : undefined]}>
                Clear
              </Text>
            </Pressable>
          </View>
        </View>

        {!saved.length ? (
          <View style={styles.savedCard}>
            <Text style={styles.savedEmpty}>
              No saved stories yet. Create one in “AI Story Seed” and tap “Save”.
            </Text>
          </View>
        ) : (
          saved.slice(0, 6).map((it) => {
            const open = openSavedId === it.id;
            return (
              <View key={it.id} style={styles.savedCard}>
                <Pressable onPress={() => setOpenSavedId(open ? null : it.id)}>
                  <Text style={styles.savedItemTitle}>{it.title}</Text>
                  <Text style={styles.savedMeta}>
                    {formatDate(it.createdAt)}
                    {it.source ? ` • ${it.source}` : ""}
                  </Text>

                  {open ? (
                    <Text style={styles.savedBody}>{it.story}</Text>
                  ) : null}
                </Pressable>

                <View style={styles.savedRow}>
                  <Pressable
                    style={styles.savedBtn2}
                    onPress={() => setOpenSavedId(open ? null : it.id)}
                  >
                    <Text style={styles.savedBtn2Txt}>{open ? "Collapse" : "Open"}</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.savedBtn2, styles.savedBtn2Danger]}
                    onPress={() => deleteSavedOne(it.id)}
                  >
                    <Text style={[styles.savedBtn2Txt, styles.savedBtn2DangerTxt]}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}

        {saved.length > 6 ? (
          <Text style={styles.savedHint}>
            Showing 6 most recent. (We can add “See all” next.)
          </Text>
        ) : null}
      </View>

      {/* Filters (your existing code) */}
      <View style={styles.filters}>
        <ScrollRow>
          <Chip
            label="All Levels"
            onPress={() => setFilter((f) => ({ ...f, level: undefined }))}
            active={!filter.level}
          />
          {levels.map((lv) => (
            <Chip
              key={lv}
              label={labelForLevel(lv)}
              onPress={() => setFilter((f) => ({ ...f, level: lv }))}
              active={filter.level === lv}
            />
          ))}
        </ScrollRow>

        <ScrollRow>
          <Chip
            label="All Topics"
            onPress={() => setFilter((f) => ({ ...f, topic: undefined }))}
            active={!filter.topic}
          />
          {topics.map((t) => (
            <Chip
              key={t}
              label={t}
              onPress={() => setFilter((f) => ({ ...f, topic: t }))}
              active={filter.topic === t}
            />
          ))}
        </ScrollRow>
      </View>

      {/* Curated list (your existing code) */}
      <FlatList
        contentContainerStyle={{ paddingBottom: 24 }}
        data={shown}
        keyExtractor={(item) => item.id}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTxt}>
              {stories.length ? "No results. Try a different filter." : "Loading stories…"}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <Row
            story={item}
            favorite={favs.includes(item.id)}
            onFav={() => onToggleFav(item.id)}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      />
    </View>
  );
}

function labelForLevel(l: Story["level"]) {
  return l === "starter"
    ? "Starter"
    : l === "easy"
    ? "Easy"
    : l === "medium"
    ? "Medium"
    : "Advanced";
}

function ScrollRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.rowScroll}>{children}</View>;
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.chip, active ? styles.chipOn : undefined]}
      accessibilityRole="button"
    >
      <Text style={[styles.chipTxt, active ? styles.chipTxtOn : undefined]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function Row({
  story,
  favorite,
  onFav,
}: {
  story: Story;
  favorite: boolean;
  onFav: () => void;
}) {
  const [progressPct, setProgressPct] = useState<number>(0);

  useEffect(() => {
    (async () => {
      const p = await getProgress(story.id);
      if (!p) {
        setProgressPct(0);
        return;
      }
      const approxChunks = Math.max(1, Math.round(story.text.length / 120));
      const pct = Math.min(
        100,
        Math.round(
          ((p.pageIndex + (p.finished ? 1 : 0)) / approxChunks) * 100
        )
      );
      setProgressPct(pct);
    })();
  }, [story.id, story.text]);

  return (
    <View style={styles.card}>
      <Text style={styles.cover}>{story.coverEmoji || "📖"}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{story.title}</Text>
        <Text style={styles.meta}>
          {labelForLevel(story.level)}
          {story.topics?.length ? ` • ${story.topics.join(", ")}` : ""}
          {" • "}
          {progressPct}%
        </Text>
      </View>
      <TouchableOpacity onPress={onFav} style={styles.starBtn}>
        <Text style={[styles.star, favorite && { color: "#F59E0B" }]}>
          {favorite ? "⭐" : "☆"}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ----- Styles -----
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 16 },
  title: { fontSize: 22, fontWeight: "900", color: "#111827", marginBottom: 10 },

  // ✅ Saved section styles
  savedWrap: { gap: 10, marginBottom: 14 },
  savedHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  savedTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },

  savedCard: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
  },
  savedEmpty: { color: "#6B7280", fontWeight: "700" },
  savedItemTitle: { fontSize: 15, fontWeight: "900", color: "#111827" },
  savedMeta: { marginTop: 2, color: "#9CA3AF", fontWeight: "700", fontSize: 12 },
  savedBody: { marginTop: 10, color: "#111827", fontWeight: "600", lineHeight: 20 },

  savedRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  savedBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  savedBtnTxt: { fontWeight: "900", color: "#111827" },
  savedBtnDanger: { backgroundColor: "rgba(229,57,53,0.12)" },
  savedBtnTxtDanger: { color: "#B91C1C" },
  savedBtnDisabled: { opacity: 0.45 },

  savedBtn2: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
    alignItems: "center",
  },
  savedBtn2Txt: { fontWeight: "900", color: "#111827" },
  savedBtn2Danger: { backgroundColor: "#E53935" },
  savedBtn2DangerTxt: { color: "white" },

  savedHint: { color: "#9CA3AF", fontWeight: "700", fontSize: 12 },

  // Existing styles
  filters: { marginBottom: 10, gap: 8 },
  rowScroll: { flexDirection: "row", flexWrap: "wrap", gap: 8 },

  chip: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: "#fff",
  },
  chipOn: { backgroundColor: "#DBEAFE", borderColor: "#93C5FD" },
  chipTxt: { color: "#111827", fontWeight: "800" },
  chipTxtOn: { color: "#1E3A8A" },

  empty: { paddingVertical: 24, alignItems: "center" },
  emptyTxt: { color: "#6B7280", fontWeight: "700" },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
  },
  cover: { fontSize: 30, marginRight: 12 },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  meta: { color: "#6B7280", marginTop: 2 },

  starBtn: { paddingHorizontal: 6, paddingVertical: 6 },
  star: { fontSize: 22 },
});
