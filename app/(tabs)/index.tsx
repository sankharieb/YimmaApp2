// app/(tabs)/index.tsx
// FULL FILE - Home with hidden caregiver gate
// Keeps 4 folders (Calm / Play / Create / Caregiver) + Today quick start
// Uses the Yimma mascot on the home screen
// Caregiver tile now routes to caregiver gate
// Hidden caregiver unlock added on mascot tap

import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import YimmaMascot from "../../components/ui/YimmaMascot";
import { loadSharedChildProfile } from "../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../domain/coreSpine";

type TileProps = {
  title: string;
  sub: string;
  onPress: () => void;
  big?: boolean;
};

type HomeSummary = {
  childName: string;
  greeting: string;
  supportLine: string;
  modeLabel: string;
};

function Tile({ title, sub, onPress, big }: TileProps) {
  return (
    <Pressable style={[styles.tile, big ? styles.tileBig : null]} onPress={onPress}>
      <Text style={[styles.tileTitle, big ? styles.tileTitleBig : null]}>{title}</Text>
      <Text style={styles.tileSub}>{sub}</Text>
    </Pressable>
  );
}

function humanize(value: string) {
  return String(value || "")
    .trim()
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildHomeSummary(profile: YimmaChildProfile | null): HomeSummary {
  if (!profile) {
    return {
      childName: "friend",
      greeting: "I'm here with you.",
      supportLine: "We can start whenever you want.",
      modeLabel: "Calm",
    };
  }

  const childName = String(profile.displayName || "friend").trim() || "friend";
  const calmingSupport = profile.regulationProfile.calmingSupports[0];
  const favoriteTopic = profile.motivationProfile.favoriteTopics[0];
  const motivator = profile.motivationProfile.motivators[0];

  const greeting = `I'm here with you, ${childName}.`;

  const supportLine = calmingSupport
    ? `We can start gently with ${calmingSupport} whenever you want.`
    : favoriteTopic
      ? `We can start with ${favoriteTopic} whenever you want.`
      : "We can start whenever you want.";

  const modeLabel = motivator
    ? humanize(motivator)
    : favoriteTopic
      ? humanize(favoriteTopic)
      : "Calm";

  return { childName, greeting, supportLine, modeLabel };
}

export default function HomeTab() {
  const router = useRouter();
  const caregiverTapCountRef = useRef(0);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);

  const openCaregiverGate = () => {
    router.push("/caregiver/gate" as any);
  };

  const onSecretCaregiverTap = () => {
    caregiverTapCountRef.current += 1;

    if (caregiverTapCountRef.current >= 5) {
      caregiverTapCountRef.current = 0;
      openCaregiverGate();
      return;
    }

    if (caregiverTapCountRef.current === 3) {
      Alert.alert("Caregiver access", "Tap 2 more times to open caregiver access.");
    }
  };

  useFocusEffect(
    useCallback(() => {
      let alive = true;

      (async () => {
        try {
          const profile = await loadSharedChildProfile();
          if (alive) setChildProfile(profile);
        } catch {}
      })();

      return () => {
        alive = false;
      };
    }, [])
  );

  const homeSummary = useMemo(() => buildHomeSummary(childProfile), [childProfile]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heroCard}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.h1}>{homeSummary.greeting}</Text>
            <Text style={styles.h2}>{homeSummary.supportLine}</Text>
          </View>

          <Pressable style={styles.mascotWrap} onPress={onSecretCaregiverTap}>
            <YimmaMascot pose="idle" size={68} />
          </Pressable>
        </View>

        <View style={styles.chipsRow}>
          <View style={[styles.chip, styles.chipOn]}>
            <Text style={[styles.chipTxt, styles.chipTxtOn]}>{homeSummary.modeLabel}</Text>
          </View>
          <View style={styles.chip}>
            <Text style={styles.chipTxt}>Ready</Text>
          </View>
          <View style={styles.chip}>
            <Text style={styles.chipTxt}>Create</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Today</Text>
        <View style={styles.grid}>
          <View style={styles.col}>
            <Tile
              title="Kids Daily"
              sub={`${homeSummary.childName}'s missions for today.`}
              onPress={() => router.push("/kids" as any)}
            />
          </View>
          <View style={styles.col}>
            <Tile
              title="Emotion Mirror"
              sub="Mirror feelings and choose together."
              onPress={() => router.push("/emotion-mirror" as any)}
            />
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Places To Go</Text>
        <View style={styles.grid}>
          <View style={styles.col}>
            <Tile
              big
              title="Calm"
              sub="Breathing, sensory, speech, safe chat"
              onPress={() => router.push("/calm-folder" as any)}
            />
            <Tile
              big
              title="Create"
              sub="Drawing, stories, imagination"
              onPress={() => router.push("/create-folder" as any)}
            />
          </View>

          <View style={styles.col}>
            <Tile
              big
              title="Play"
              sub="Games, rewards, first-then, trusted apps"
              onPress={() => router.push("/play-folder" as any)}
            />
            <Tile
              big
              title="Caregiver"
              sub="Settings and parent access"
              onPress={openCaregiverGate}
            />
          </View>
        </View>
      </View>

      <View style={styles.footerCard}>
        <Text style={styles.hint}>
          Caregiver tools stay inside Caregiver and Settings.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F6F7FB" },
  content: { padding: 16, paddingBottom: 28, gap: 16 },

  heroCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7EAF1",
    borderRadius: 24,
    padding: 16,
    shadowColor: "#111827",
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  headerTextWrap: { flex: 1, paddingRight: 4 },
  h1: { fontSize: 20, fontWeight: "900", color: "#111827", lineHeight: 26 },
  h2: { marginTop: 6, color: "#667085", fontWeight: "700", lineHeight: 20 },

  mascotWrap: {
    width: 78,
    height: 78,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E7EAF1",
  },

  chipsRow: { flexDirection: "row", gap: 8, marginTop: 14, flexWrap: "wrap" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F4F6FA",
    borderWidth: 1,
    borderColor: "#E7EAF1",
  },
  chipOn: { backgroundColor: "#111827", borderColor: "#111827" },
  chipTxt: { fontWeight: "900", color: "#111827" },
  chipTxtOn: { color: "#FFFFFF" },

  section: { gap: 10 },
  sectionLabel: {
    color: "#475467",
    fontWeight: "900",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginLeft: 2,
  },

  grid: { flexDirection: "row", gap: 12 },
  col: { flex: 1, gap: 10 },

  tile: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E7EAF1",
    borderRadius: 18,
    padding: 14,
  },
  tileBig: { paddingVertical: 18, minHeight: 116 },
  tileTitle: { fontSize: 15, fontWeight: "900", color: "#111827" },
  tileTitleBig: { fontSize: 17 },
  tileSub: { marginTop: 6, color: "#667085", fontWeight: "700", lineHeight: 19 },

  footerCard: {
    borderRadius: 18,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E7EAF1",
    padding: 14,
  },
  hint: { color: "#667085", fontWeight: "700", lineHeight: 20 },
});

