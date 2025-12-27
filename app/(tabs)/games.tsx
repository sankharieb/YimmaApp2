// app/(tabs)/games.tsx
import { Audio } from "expo-audio";
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { emitEvent } from "@data/events";

const EMOJIS = ["😀", "😄", "😢", "😡", "😯", "😌", "😱", "🤔", "🥳"];

function shuffle<T>(arr: T[]): T[] {
  return [...arr].sort(() => Math.random() - 0.5);
}

type ScoreFn = (delta: number) => void;

/* ---------------------------------------------------------
   GAME EVENT HELPERS — Unified Yimma Scoring System
--------------------------------------------------------- */

async function awardSkill(game: string, points: number) {
  await emitEvent({
    type: "SKILL_REP",
    ts: Date.now(),
    value: `game-${game}`,
    meta: { delta: points }
  });

  await emitEvent({
    type: "TOKEN_EARNED",
    ts: Date.now(),
    value: `game-${game}`,
    meta: { delta: points }
  });
}

async function logGamePlay(game: string, detail: any) {
  await emitEvent({
    type: "GAME_PLAYED",
    ts: Date.now(),
    value: game,
    meta: detail
  });
}

/* ---------------------------------------------------------
   GAME 1 – MATCH THE EMOJI
--------------------------------------------------------- */

function MatchTheEmojiGame({ onScore }: { onScore: ScoreFn }) {
  const [target, setTarget] = useState<string>(EMOJIS[0]);
  const [choices, setChoices] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);

  const [correctSound, setCorrectSound] = useState<Audio.Sound | null>(null);
  const [wrongSound, setWrongSound] = useState<Audio.Sound | null>(null);

  useEffect(() => {
    let ok: Audio.Sound | null = null;
    let bad: Audio.Sound | null = null;

    (async () => {
      try {
        const okRes = await Audio.Sound.createAsync(require("../../assets/sfx/win.mp3"));
        ok = okRes.sound;
        setCorrectSound(okRes.sound);

        const badRes = await Audio.Sound.createAsync(require("../../assets/sfx/lose.mp3"));
        bad = badRes.sound;
        setWrongSound(badRes.sound);
      } catch {}
    })();

    return () => {
      ok?.unloadAsync();
      bad?.unloadAsync();
    };
  }, []);

  useEffect(() => {
    const t = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
    setTarget(t);
    setChoicesForTarget(t);
  }, []);

  function setChoicesForTarget(t: string) {
    const wrongs = shuffle(EMOJIS.filter((e) => e !== t)).slice(0, 2);
    setChoices(shuffle([t, ...wrongs]));
  }

  async function pickChoice(choice: string) {
    const isCorrect = choice === target;

    if (isCorrect) {
      setFeedback("correct");
      onScore(1);

      await awardSkill("match-emoji", 1);
      logGamePlay("match-emoji", { correct: true, emoji: target });

      try { await correctSound?.replayAsync(); } catch {}

    } else {
      setFeedback("wrong");
      logGamePlay("match-emoji", { correct: false });

      try { await wrongSound?.replayAsync(); } catch {}
    }

    setTimeout(() => {
      setFeedback(null);
      const next = EMOJIS[Math.floor(Math.random() * EMOJIS.length)];
      setTarget(next);
      setChoicesForTarget(next);
    }, 700);
  }

  return (
    <View style={styles.gameBox}>
      <Text style={styles.gameTitle}>Match the Emoji</Text>
      <Text style={styles.gameSubtitle}>Which one matches?</Text>

      <Text style={styles.bigEmoji}>{target}</Text>

      <View style={styles.optionsRow}>
        {choices.map((c, idx) => (
          <TouchableOpacity key={idx} style={styles.choiceButton} onPress={() => pickChoice(c)}>
            <Text style={styles.choiceText}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {feedback === "correct" && (
        <Text style={styles.correctText}>Great job! 🎉</Text>
      )}
      {feedback === "wrong" && (
        <Text style={styles.wrongText}>Try again 😕</Text>
      )}
    </View>
  );
}

/* ---------------------------------------------------------
   GAME 2 – TAP THE STAR
--------------------------------------------------------- */

function TapTheStarGame({ onScore }: { onScore: ScoreFn }) {
  const [taps, setTaps] = useState(0);
  const [sound, setSound] = useState<Audio.Sound | null>(null);

  useEffect(() => {
    let s: Audio.Sound | null = null;
    (async () => {
      try {
        const res = await Audio.Sound.createAsync(require("../../assets/sfx/tap.mp3"));
        s = res.sound;
        setSound(res.sound);
      } catch {}
    })();
    return () => { s?.unloadAsync(); };
  }, []);

  async function handleTap() {
    const next = taps + 1;
    setTaps(next);
    onScore(1);

    await awardSkill("tap-star", 1);
    logGamePlay("tap-star", { taps: next });

    try { await sound?.replayAsync(); } catch {}
  }

  return (
    <View style={styles.gameBox}>
      <Text style={styles.gameTitle}>Tap the Star</Text>
      <Text style={styles.gameSubtitle}>Tap as many times as you want!</Text>

      <TouchableOpacity style={styles.starButton} onPress={handleTap}>
        <Text style={styles.starEmoji}>⭐</Text>
      </TouchableOpacity>

      <Text style={styles.gameSubtitle}>Taps: {taps}</Text>
    </View>
  );
}

/* ---------------------------------------------------------
   GAME 3 – MEMORY PEEK
--------------------------------------------------------- */

type MemoryCard = {
  id: number;
  value: string;
  revealed: boolean;
  matched: boolean;
};

function createMemoryDeck(): MemoryCard[] {
  const base = shuffle(EMOJIS).slice(0, 3);
  return shuffle([...base, ...base].map((v, i) => ({
    id: i,
    value: v,
    revealed: false,
    matched: false
  })));
}

function MemoryPeekGame({ onScore }: { onScore: ScoreFn }) {
  const [cards, setCards] = useState<MemoryCard[]>(createMemoryDeck());
  const [first, setFirst] = useState<number | null>(null);
  const [second, setSecond] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [msg, setMsg] = useState("Peek… then match!");

  function reset() {
    setCards(createMemoryDeck());
    setFirst(null);
    setSecond(null);
    setLocked(false);
    setMsg("Peek… then match!");
  }

  async function pressCard(idx: number) {
    if (locked) return;

    const card = cards[idx];
    if (card.matched || card.revealed) return;

    const updated = cards.map((c, i) =>
      i === idx ? { ...c, revealed: true } : c
    );
    setCards(updated);

    if (first === null) {
      setFirst(idx);
      return;
    }

    if (second === null) {
      setSecond(idx);
      setLocked(true);

      const c1 = updated[first];
      const c2 = updated[idx];

      setTimeout(async () => {
        let next = [...updated];

        if (c1.value === c2.value) {
          next = next.map((c, i) =>
            i === first || i === idx ? { ...c, matched: true } : c
          );
          setMsg("Nice match! 💪");
          onScore(2);

          await awardSkill("memory-peek", 2);
          logGamePlay("memory-peek", { match: c1.value });

        } else {
          next = next.map((c, i) =>
            i === first || i === idx ? { ...c, revealed: false } : c
          );
          setMsg("Try again 👀");
        }

        setCards(next);
        setFirst(null);
        setSecond(null);
        setLocked(false);

        if (next.every((c) => c.matched)) {
          setMsg("All matched! 🧠✨");
          onScore(5);

          await awardSkill("memory-peek", 5);
          logGamePlay("memory-peek", { finished: true });
        }
      }, 700);
    }
  }

  return (
    <View style={styles.gameBox}>
      <Text style={styles.gameTitle}>Memory Peek</Text>
      <Text style={styles.gameSubtitle}>{msg}</Text>

      <View style={styles.memoryGrid}>
        {cards.map((c, idx) => (
          <TouchableOpacity
            key={c.id}
            style={[styles.memoryCard, c.matched && styles.memoryCardMatched]}
            onPress={() => pressCard(idx)}
          >
            <Text style={styles.memoryEmoji}>
              {c.revealed || c.matched ? c.value : "❓"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.resetBtn} onPress={reset}>
        <Text style={styles.resetTxt}>Reset</Text>
      </TouchableOpacity>
    </View>
  );
}

/* ---------------------------------------------------------
   MAIN SCREEN
--------------------------------------------------------- */

export default function GamesScreen() {
  const [mode, setMode] = useState<"match" | "tap" | "memory">("match");
  const [score, setScore] = useState(0);

  const add = (d: number) => setScore((s) => Math.max(0, s + d));

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.header}>Mini Games</Text>
      <Text style={styles.subHeader}>
        Practice focus, memory, timing, and emotional recognition.
      </Text>

      <View style={styles.scoreRow}>
        <Text style={styles.scoreLabel}>Score</Text>
        <Text style={styles.scoreValue}>{score}</Text>
      </View>

      <View style={styles.tabsRow}>
        <TabChip label="Match" active={mode === "match"} onPress={() => setMode("match")} />
        <TabChip label="Tap" active={mode === "tap"} onPress={() => setMode("tap")} />
        <TabChip label="Memory" active={mode === "memory"} onPress={() => setMode("memory")} />
      </View>

      {mode === "match" && <MatchTheEmojiGame onScore={add} />}
      {mode === "tap" && <TapTheStarGame onScore={add} />}
      {mode === "memory" && <MemoryPeekGame onScore={add} />}

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

/* ---------------------------------------------------------
   UI COMPONENTS + STYLES
--------------------------------------------------------- */

function TabChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.tabChip, active && styles.tabChipActive]}
    >
      <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, backgroundColor: "#F3F4F6" },
  header: { fontSize: 24, fontWeight: "900", color: "#111827" },
  subHeader: { marginTop: 4, color: "#6B7280", fontWeight: "600" },

  scoreRow: { marginTop: 12, flexDirection: "row", justifyContent: "space-between" },
  scoreLabel: { fontSize: 16, fontWeight: "700", color: "#374151" },
  scoreValue: { fontSize: 20, fontWeight: "900", color: "#2563EB" },

  tabsRow: { flexDirection: "row", marginTop: 12, gap: 8 },
  tabChip: {
    flex: 1,
    backgroundColor: "#E5E7EB",
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: "center",
  },
  tabChipActive: {
    backgroundColor: "#2563EB",
  },
  tabChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  tabChipTextActive: { color: "#FFFFFF" },

  gameBox: {
    marginTop: 16,
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  gameTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  gameSubtitle: { marginTop: 4, color: "#6B7280" },

  bigEmoji: { fontSize: 72, textAlign: "center", marginVertical: 12 },

  optionsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginTop: 8,
  },
  choiceButton: {
    backgroundColor: "#E5E7EB",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
  },
  choiceText: { fontSize: 28 },

  correctText: { marginTop: 16, textAlign: "center", fontSize: 18, color: "#16A34A", fontWeight: "800" },
  wrongText: { marginTop: 16, textAlign: "center", fontSize: 18, color: "#DC2626", fontWeight: "800" },

  starButton: {
    marginTop: 16,
    alignSelf: "center",
    backgroundColor: "#2563EB",
    paddingVertical: 24,
    paddingHorizontal: 32,
    borderRadius: 999,
  },
  starEmoji: { fontSize: 40, color: "#FFFFFF" },

  memoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
    justifyContent: "space-between",
  },
  memoryCard: {
    width: "30%",
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },
  memoryCardMatched: { backgroundColor: "#BBF7D0" },
  memoryEmoji: { fontSize: 28 },

  resetBtn: {
    marginTop: 16,
    alignSelf: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  resetTxt: { fontWeight: "700", color: "#374151" },
});











