// app/(tabs)/stories.tsx
import * as Speech from "expo-speech";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// ✅ Use relative import (consistent with your other AI files)
import { buildReadingPlan } from "../../ai/reader";
// ✅ Use the same event emitter used across tabs
import { emitEvent } from "../../data/events";

// Aliases you already use elsewhere are kept
import { saveQuizAttempt } from "@data/quizzes";
import {
  QuizQuestion,
  Story,
  getFavorites,
  getProgress,
  listStories,
  saveProgress,
  toggleFavorite,
} from "@data/stories";

type ScreenMode = "list" | "reader" | "quiz" | "quizResult";

export default function StoriesTab() {
  const [mode, setMode] = useState<ScreenMode>("list");
  const [stories, setStories] = useState<Story[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [current, setCurrent] = useState<Story | null>(null);
  const [quizScore, setQuizScore] = useState<{ correct: number; total: number } | null>(null);

  useEffect(() => {
    (async () => {
      const [catalog, favIds] = await Promise.all([listStories(), getFavorites()]);
      setStories(Array.isArray(catalog) ? catalog : []);
      setFavs(Array.isArray(favIds) ? favIds : []);
    })();
  }, []);

  const onOpen = (s: Story) => { setCurrent(s); setMode("reader"); };
  const onToggleFav = async (id: string) => setFavs(await toggleFavorite(id));

  if (mode !== "list" && current) {
    if (mode === "reader") {
      return (
        <ReaderScreen
          story={current}
          onBack={() => { setMode("list"); setCurrent(null); }}
          onTakeQuiz={() => setMode("quiz")}
        />
      );
    }
    if (mode === "quiz") {
      return (
        <QuizScreen
          story={current}
          onSubmit={async (correct, total, answers) => {
            setQuizScore({ correct, total });
            await saveQuizAttempt({ storyId: current.id, ts: Date.now(), total, correct, answers });
            try {
              await emitEvent({
                type: "QUIZ",
                ts: Date.now(),
                value: "story-quiz",
                meta: { storyId: current.id, correct, total },
              });
            } catch {}
            setMode("quizResult");
          }}
          onBack={() => setMode("reader")}
        />
      );
    }
    if (mode === "quizResult" && quizScore) {
      return (
        <QuizResultScreen
          story={current}
          score={quizScore}
          onDone={() => { setMode("list"); setCurrent(null); setQuizScore(null); }}
          onRetry={() => setMode("quiz")}
        />
      );
    }
  }

  const favSet = new Set(favs);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Story Library</Text>
      <FlatList
        contentContainerStyle={{ paddingBottom: 24 }}
        data={stories}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <StoryRow
            story={item}
            favorite={favSet.has(item.id)}
            onFav={() => onToggleFav(item.id)}
            onOpen={() => onOpen(item)}
          />
        )}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      />
    </View>
  );
}

function StoryRow({
  story,
  favorite,
  onFav,
  onOpen,
}: {
  story: Story;
  favorite: boolean;
  onFav: () => void;
  onOpen: () => void;
}) {
  const [progress, setProgress] = useState<number>(0);

  useEffect(() => {
    (async () => {
      const p = await getProgress(story.id);
      if (!p) { setProgress(0); return; }
      const approxChunks = Math.max(1, Math.round((story.text || "").length / 120));
      const pct = Math.min(100, Math.round(((p.pageIndex + (p.finished ? 1 : 0)) / approxChunks) * 100));
      setProgress(pct);
    })();
  }, [story.id, story.text]);

  return (
    <Pressable
      style={styles.row}
      onPress={onOpen}
      android_ripple={{ color: "#e5e7eb" }}
    >
      <Text style={styles.cover}>{story.coverEmoji || "📖"}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{story.title}</Text>
        <Text style={styles.meta}>{labelForLevel(story.level)} • {progress}%</Text>
      </View>

      <TouchableOpacity
        onPress={(e) => { e.stopPropagation(); onFav(); }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={styles.starBtn}
        accessibilityRole="button"
        accessibilityLabel={favorite ? "Remove from favorites" : "Add to favorites"}
      >
        <Text style={[styles.star, favorite && { color: "#F59E0B" }]}>{favorite ? "⭐" : "☆"}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={(e) => { e.stopPropagation(); onOpen(); }}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        style={[styles.btn, styles.primary, { marginLeft: 8 }]}
        accessibilityRole="button"
        accessibilityLabel="Read story"
      >
        <Text style={styles.btnTxtPrimary}>Read</Text>
      </TouchableOpacity>
    </Pressable>
  );
}

function labelForLevel(l: Story["level"]) {
  return l === "starter" ? "Starter" : l === "easy" ? "Easy" : l === "medium" ? "Medium" : "Advanced";
}

function ReaderScreen({ story, onBack, onTakeQuiz }: { story: Story; onBack: () => void; onTakeQuiz: () => void }) {
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof buildReadingPlan>> | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hlIdx, setHlIdx] = useState<number>(-1);

  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const text = (story.text ?? "").trim();
        const safeText = text.length ? text : " ";
        const p = await buildReadingPlan(safeText, { levelHint: story.level });
        const last = await getProgress(story.id);
        if (!alive) return;
        setPlan(p);
        setIndex(last?.finished ? 0 : Math.min(last?.pageIndex ?? 0, Math.max(0, p.chunks.length - 1)));
      } catch {
        if (alive) {
          setPlan({ chunks: [story.text || " "], language: "en-US", rate: 1.0, pitch: 1.0 } as any);
        }
      } finally {
        if (alive) { setPlaying(false); setHlIdx(-1); }
      }
    })();
    return () => { alive = false; Speech.stop(); };
  }, [story.id, story.text, story.level]);

  const chunk = useMemo(() => plan?.chunks[index] ?? "", [plan, index]);

  useEffect(() => {
    slide.setValue(1);
    Animated.timing(slide, { toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index]);

  async function speakCurrent(autoAdvance = true) {
    if (!plan) return;
    const text = plan.chunks[index] || "";
    setPlaying(true);
    setHlIdx(-1);

    const words = text.split(/\s+/);
    let cancelled = false;
    const stepMs = (("highlightMsPerChar" in (plan as any)) ? (plan as any).highlightMsPerChar : 35) as number;
    const timer = setInterval(() => {
      setHlIdx((prev) => (prev + 1) % (words.length || 1));
    }, Math.max(20, Math.round(stepMs * 4)));

    Speech.speak(text, {
      language: (plan as any).language ?? "en-US",
      pitch: (plan as any).pitch ?? 1.0,
      rate: (plan as any).rate ?? 1.0,
      onDone: async () => {
        clearInterval(timer);
        if (!cancelled) {
          setPlaying(false);
          await saveProgress({ id: story.id, pageIndex: index, updatedAt: Date.now(), finished: index >= (plan.chunks.length - 1) });
          if (autoAdvance && index < plan.chunks.length - 1) {
            setIndex((i) => i + 1);
            setTimeout(() => speakCurrent(true), 200);
          }
        }
      },
      onStopped: () => { clearInterval(timer); setPlaying(false); },
      onError: () => { clearInterval(timer); setPlaying(false); },
    });

    return () => { cancelled = true; clearInterval(timer); Speech.stop(); };
  }

  function stop() { Speech.stop(); setPlaying(false); }
  function next() { stop(); setIndex((i) => Math.min(i + 1, (plan?.chunks.length || 1) - 1)); }
  function prev() { stop(); setIndex((i) => Math.max(i - 1, 0)); }

  const pct = useMemo(() => (!plan ? 0 : Math.round(((index + 1) / plan.chunks.length) * 100)), [plan, index]);
  const atEnd = !!plan && index >= plan.chunks.length - 1;

  const translateX = slide.interpolate({ inputRange: [0, 1], outputRange: [0, 25] });
  const opacity = slide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  const words = (chunk || "").split(/\s+/);

  return (
    <View style={styles.readerWrap}>
      <View style={styles.readerTopBar}>
        <TouchableOpacity onPress={async () => { await saveProgress({ id: story.id, pageIndex: index, updatedAt: Date.now(), finished: false }); onBack(); }}>
          <Text style={styles.linkTxt}>← Library</Text>
        </TouchableOpacity>
        <Text style={styles.readerTitle}>{story.coverEmoji || "📖"} {story.title}</Text>
        <Text style={styles.readerMeta}>{pct}%</Text>
      </View>

      <Animated.View style={[styles.page, { opacity, transform: [{ translateX }] }]}>
        <Text style={styles.pageText}>
          {words.map((w, i) => (
            <Text key={i} style={i === hlIdx ? styles.hl : undefined}>
              {w + (i < words.length - 1 ? " " : "")}
            </Text>
          ))}
        </Text>
      </Animated.View>

      <View style={styles.controls}>
        <TouchableOpacity onPress={prev} style={[styles.ctrlBtn, styles.ghost]}><Text style={styles.ctrlTxt}>Prev</Text></TouchableOpacity>
        {playing ? (
          <TouchableOpacity onPress={stop} style={[styles.ctrlBtn, styles.stop]}><Text style={[styles.ctrlTxt, { color: "#fff" }]}>Stop</Text></TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={() => speakCurrent(true)} style={[styles.ctrlBtn, styles.play]}><Text style={[styles.ctrlTxt, { color: "#fff" }]}>Play</Text></TouchableOpacity>
        )}
        <TouchableOpacity onPress={next} style={[styles.ctrlBtn, styles.ghost]}><Text style={styles.ctrlTxt}>Next</Text></TouchableOpacity>
      </View>

      {atEnd && (
        <View style={styles.quizBar}>
          <Text style={styles.quizPrompt}>Nice reading! Want to try a quick quiz?</Text>
          <TouchableOpacity onPress={onTakeQuiz} style={[styles.btn, styles.primary, { marginLeft: 8 }]}>
            <Text style={styles.btnTxtPrimary}>Take Quiz</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

function QuizScreen({ story, onSubmit, onBack }: {
  story: Story;
  onSubmit: (correct: number, total: number, answers: number[]) => void;
  onBack: () => void;
}) {
  const questions: QuizQuestion[] = story.quiz || [];
  const total = questions.length;
  const [answers, setAnswers] = useState<number[]>(Array(total).fill(-1));
  const allAnswered = useMemo(() => answers.every((i) => i >= 0), [answers]);

  function choose(qIdx: number, aIdx: number) {
    const next = answers.slice(); next[qIdx] = aIdx; setAnswers(next);
  }
  function submit() {
    let correct = 0;
    questions.forEach((q, i) => { if (answers[i] === q.correctIndex) correct += 1; });
    onSubmit(correct, total, answers);
  }

  return (
    <View style={styles.container}>
      <View style={styles.readerTopBar}>
        <TouchableOpacity onPress={onBack}><Text style={styles.linkTxt}>← Back</Text></TouchableOpacity>
        <Text style={styles.readerTitle}>Quiz: {story.title}</Text>
        <Text style={styles.readerMeta}>{total} Qs</Text>
      </View>

      <FlatList
        data={questions}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ paddingBottom: 24 }}
        renderItem={({ item, index }) => (
          <View style={styles.qCard}>
            <Text style={styles.qTitle}>{index + 1}. {item.q}</Text>
            <View style={{ marginTop: 8 }}>
              {item.choices.map((c, i) => {
                const picked = answers[index] === i;
                return (
                  <TouchableOpacity key={i} style={[styles.choice, picked && styles.choiceOn]} onPress={() => choose(index, i)}>
                    <Text style={[styles.choiceTxt, picked && styles.choiceTxtOn]}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
      />

      <View style={{ flexDirection: "row", gap: 10 }}>
        <TouchableOpacity onPress={onBack} style={[styles.btn, styles.ghost]}><Text style={styles.btnTxt}>Cancel</Text></TouchableOpacity>
        <TouchableOpacity disabled={!allAnswered} onPress={submit} style={[styles.btn, allAnswered ? styles.primary : styles.disabled]}>
          <Text style={[styles.btnTxtPrimary, !allAnswered && { opacity: 0.6 }]}>Submit</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function QuizResultScreen({
  story,
  score,
  onDone,
  onRetry,
}: {
  story: Story;
  score: { correct: number; total: number };
  onDone: () => void;
  onRetry: () => void;
}) {
  const pct = Math.round((score.correct / Math.max(1, score.total)) * 100);
  const msg =
    pct === 100 ? "Perfect!" : pct >= 70 ? "Great job!" : "Nice try—want to try again?";

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Results: {story.title}</Text>

      <View style={styles.resultCard}>
        <Text style={styles.resultBig}>
          {score.correct} / {score.total}
        </Text>
        <Text style={styles.resultPct}>{pct}%</Text>
        <Text style={styles.resultMsg}>{msg}</Text>
      </View>

      <View style={{ flexDirection: "row", gap: 10 }}>
        <TouchableOpacity onPress={onRetry} style={[styles.btn, styles.ghost]}>
          <Text style={styles.btnTxt}>Retry</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={onDone} style={[styles.btn, styles.primary]}>
          <Text style={styles.btnTxtPrimary}>Done</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 16 },
  title: { fontSize: 22, fontWeight: "900", color: "#111827", marginBottom: 10 },

  row: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1, borderColor: "#E5E7EB",
    borderRadius: 12, padding: 12
  },
  cover: { fontSize: 30, marginRight: 12 },
  rowTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  meta: { color: "#6B7280", marginTop: 2 },

  starBtn: { paddingHorizontal: 6, paddingVertical: 6 },
  star: { fontSize: 22 },

  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB" },
  btnTxt: { fontWeight: "900", color: "#111827" },
  primary: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  disabled: { backgroundColor: "#93C5FD", borderColor: "#93C5FD" },
  btnTxtPrimary: { color: "#fff", fontWeight: "900" },

  readerWrap: { flex: 1, backgroundColor: "#fff", padding: 12 },
  readerTopBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
  linkTxt: { color: "#2563EB", fontWeight: "900" },
  readerTitle: { fontWeight: "900", color: "#111827" },
  readerMeta: { color: "#6B7280", fontWeight: "800" },

  page: {
    flex: 1, backgroundColor: "#F3F4F6",
    borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB",
    padding: 16, marginTop: 6
  },
  pageText: { fontSize: 18, lineHeight: 28, color: "#111827" },
  hl: { backgroundColor: "#FEF3C7" },

  controls: { flexDirection: "row", gap: 10, marginTop: 10, justifyContent: "center" },
  ctrlBtn: { paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  ctrlTxt: { fontWeight: "900", color: "#111827" },
  ghost: { backgroundColor: "#fff" },
  play: { backgroundColor: "#10B981", borderColor: "#10B981" },
  stop: { backgroundColor: "#EF4444", borderColor: "#EF4444" },

  quizBar: {
    marginTop: 10,
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#ECFEFF", borderColor: "#A5F3FC",
    borderWidth: 1, borderRadius: 12, padding: 12
  },
  quizPrompt: { color: "#0E7490", fontWeight: "900", flex: 1 },

  qCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB",
    padding: 12
  },
  qTitle: { fontWeight: "900", color: "#111827" },
  choice: {
    marginTop: 8,
    paddingVertical: 10, paddingHorizontal: 12,
    borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB",
    backgroundColor: "#fff"
  },
  choiceOn: { backgroundColor: "#DBEAFE", borderColor: "#93C5FD" },
  choiceTxt: { color: "#111827", fontWeight: "800" },
  choiceTxtOn: { color: "#1E3A8A" },

  resultCard: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0", borderWidth: 1, borderRadius: 12,
    padding: 16, marginBottom: 12, alignItems: "center"
  },
  resultBig: { fontSize: 32, fontWeight: "900", color: "#065F46" },
  resultPct: { fontSize: 18, fontWeight: "900", color: "#065F46", marginTop: 6 },
  resultMsg: { color: "#065F46", marginTop: 6, fontWeight: "800" }
});
