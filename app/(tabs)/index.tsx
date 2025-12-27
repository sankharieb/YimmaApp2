// app/(tabs)/index.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Href, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import PandaHero from "../../components/ui/PandaHero";

const LAST_KEY = "yimma.regulation.last.v1";
const EMO_KEY = "yimma.emotion.last.v1";

type LastPath = "calm" | "active" | "creative";
type Last = { path: LastPath; at: number } | null;

function parseLast(v: string | null): Last {
  if (!v) return null;
  try {
    const obj = JSON.parse(v);
    const p = obj?.path as LastPath | undefined;
    if (p !== "calm" && p !== "active" && p !== "creative") return null;
    const at = typeof obj?.at === "number" ? obj.at : Date.now();
    return { path: p, at };
  } catch {
    return null;
  }
}

function labelForPath(p: LastPath) {
  if (p === "calm") return "Calm";
  if (p === "active") return "Active";
  return "Creative";
}

// Emotion Mirror last state (saved by app/(tabs)/emotion-mirror.tsx)
type EmoLast = {
  path: "calm" | "active" | "creative";
  mode: "help" | "try";
  feeling: string;
  at: number;
} | null;

function parseEmo(v: string | null): EmoLast {
  if (!v) return null;
  try {
    const obj = JSON.parse(v);

    const feeling = obj?.feeling ? String(obj.feeling) : "";
    if (!feeling) return null;

    const path =
      obj?.path === "calm" || obj?.path === "active" || obj?.path === "creative"
        ? obj.path
        : "calm";

    const mode = obj?.mode === "try" ? "try" : "help";
    const at = typeof obj?.at === "number" ? obj.at : Date.now();

    return { path, mode, feeling, at };
  } catch {
    return null;
  }
}

type TileProps = {
  title: string;
  subtitle?: string;
  to: Href;
};

function Tile({ title, subtitle, to }: TileProps) {
  const router = useRouter();

  return (
    <TouchableOpacity
      style={styles.tile}
      onPress={() => router.push(to)}
      activeOpacity={0.85}
    >
      <Text style={styles.tileTitle}>{title}</Text>
      {subtitle ? <Text style={styles.tileSub}>{subtitle}</Text> : null}
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const [last, setLast] = useState<Last>(null);
  const [emo, setEmo] = useState<EmoLast>(null);

  useEffect(() => {
    (async () => {
      const [v, e] = await Promise.all([
        AsyncStorage.getItem(LAST_KEY),
        AsyncStorage.getItem(EMO_KEY),
      ]);
      setLast(parseLast(v));
      setEmo(parseEmo(e));
    })();
  }, []);

  const onPressRegulation = () => {
    router.push("/regulation");
  };

  const continueToLast = () => {
    if (!last) return;
    const to =
      last.path === "calm"
        ? "/(tabs)/calm"
        : last.path === "active"
        ? "/(tabs)/games"
        : "/(tabs)/drawing";
    router.push(to);
  };

  const continueToEmotion = () => {
    router.push("/(tabs)/emotion-mirror");
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.h1}>Yimma</Text>
      <Text style={styles.sub}>Your gentle co-pilot for daily life.</Text>

      <View style={{ alignItems: "center", marginTop: 12, marginBottom: 8 }}>
        <PandaHero />
      </View>

      {/* ✅ Emotion Mirror one-tap continue (only shows if used before) */}
      {emo ? (
        <TouchableOpacity
          style={styles.continuePill}
          activeOpacity={0.85}
          onPress={continueToEmotion}
        >
          <Text style={styles.continuePillText}>
            Continue: Emotion Mirror • {emo.feeling}
          </Text>
          <Text style={styles.continuePillSub}>One tap</Text>
        </TouchableOpacity>
      ) : null}

      {/* Regulation Check-In card */}
      <TouchableOpacity
        style={styles.regCard}
        onPress={onPressRegulation}
        activeOpacity={0.85}
      >
        <Text style={styles.regTitle}>I’m here with you.</Text>
        <Text style={styles.regSub}>We can start whenever you want.</Text>

        {last ? (
          <TouchableOpacity
            style={styles.continuePill}
            activeOpacity={0.85}
            onPress={continueToLast}
          >
            <Text style={styles.continuePillText}>
              Continue: {labelForPath(last.path)}
            </Text>
            <Text style={styles.continuePillSub}>One tap</Text>
          </TouchableOpacity>
        ) : null}

        <View style={styles.regButtons}>
          <View style={styles.regChip}>
            <Text style={styles.regChipText}>Calm</Text>
          </View>
          <View style={styles.regChip}>
            <Text style={styles.regChipText}>Active</Text>
          </View>
          <View style={styles.regChip}>
            <Text style={styles.regChipText}>Creative</Text>
          </View>
        </View>
      </TouchableOpacity>

      <Text style={styles.section}>Today</Text>

      <View style={styles.grid}>
        <Tile
          title="Daily Check-in"
          subtitle="How are things right now?"
          to={"/(tabs)/daily"}
        />
        <Tile
          title="Calm Kit"
          subtitle="Breathing & soothing colors."
          to={"/(tabs)/calm"}
        />
        <Tile
          title="Life Skills"
          subtitle="Step-by-step routines."
          to={"/(tabs)/lifeskills"}
        />
        <Tile
          title="Mini-games"
          subtitle="Attention, memory, emotion."
          to={"/(tabs)/games"}
        />
        <Tile
          title="Draw & Animate"
          subtitle="Turn doodles into motion."
          to={"/(tabs)/drawing"}
        />

        <Tile
          title="Emotion Mirror"
          subtitle="Mirror + choose feelings (no guessing)."
          to={"/(tabs)/emotion-mirror"}
        />

        <Tile
          title="AI Story Seed"
          subtitle="Pick Calm/Active/Creative + theme."
          to={"/(tabs)/story-seed"}
        />

        <Tile
          title="Insights"
          subtitle="7-day snapshot for caregivers."
          to={"/(tabs)/insights"}
        />
        <Tile
          title="Profile"
          subtitle="Who Yimma is caring for."
          to={"/(tabs)/profile"}
        />

        {/* ✅ Settings is a TAB route in your project */}
        <Tile
          title="Settings"
          subtitle="Sounds, reminders, account."
          to={"/(tabs)/settings"}
        />

        <Tile title="Stories" subtitle="Read + quiz." to={"/(tabs)/stories"} />
        <Tile title="Library" subtitle="Browse stories." to={"/(tabs)/library"} />
        <Tile title="First Then" subtitle="Task then reward." to={"/(tabs)/firstthen"} />
        <Tile title="Safe Chat" subtitle="Child/caregiver chat." to={"/(tabs)/safechat"} />
        <Tile title="Sensory Room" subtitle="Breathe, colors, rain." to={"/(tabs)/sensory"} />
        <Tile title="Rewards" subtitle="Stars & wins." to={"/(tabs)/rewards"} />
        <Tile title="Speech" subtitle="Practice words." to={"/(tabs)/speech"} />
        <Tile title="Care Plan" subtitle="Plan & notes." to={"/(tabs)/careplan"} />
        <Tile title="Clinician" subtitle="Clinician mode." to={"/(tabs)/clinician"} />
        <Tile title="About" subtitle="About Yimma." to={"/(tabs)/about"} />
      </View>

      <View style={{ height: 24 }} />
      <Text style={styles.envNote}>
        {Platform.select({
          ios: "iOS build",
          android: "Android build",
          default: "Web",
        })}
      </Text>
      <View style={{ height: 12 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB" },
  h1: { fontSize: 28, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", marginTop: 4, fontWeight: "600" },

  regCard: {
    marginTop: 10,
    marginBottom: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    padding: 14,
  },
  regTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  regSub: { marginTop: 4, color: "#6B7280", fontWeight: "600" },
  regButtons: { flexDirection: "row", gap: 8, marginTop: 10, flexWrap: "wrap" },
  regChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  regChipText: { fontWeight: "800", color: "#111827" },

  continuePill: {
    marginTop: 10,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: "rgba(0,0,0,0.06)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  continuePillText: { fontWeight: "900", color: "#111827" },
  continuePillSub: { fontWeight: "700", color: "#6B7280", fontSize: 12 },

  section: {
    marginTop: 16,
    marginBottom: 8,
    fontSize: 14,
    fontWeight: "800",
    color: "#374151",
    textTransform: "uppercase",
  },

  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 12,
  },
  tileTitle: { fontWeight: "900", color: "#111827" },
  tileSub: { color: "#6B7280", marginTop: 4, fontWeight: "600" },
  envNote: { textAlign: "center", color: "#9CA3AF" },
});
