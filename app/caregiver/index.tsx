// app/caregiver/index.tsx
// ✅ FULL FILE — Caregiver Hub
// ✅ Protected landing screen after PIN gate
// ✅ Restores caregiver access to missions + settings + reports
// ✅ FIX: Reports now opens the real caregiver progress screen
// ✅ Keeps architecture small and stable

import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

type HubCardProps = {
  title: string;
  sub: string;
  onPress: () => void;
};

function HubCard({ title, sub, onPress }: HubCardProps) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub}>{sub}</Text>
    </Pressable>
  );
}

export default function CaregiverHubScreen() {
  const router = useRouter();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Caregiver</Text>
      <Text style={styles.sub}>Plan practice, create lessons, and understand progress.</Text>

      <View style={styles.grid}>
        <HubCard
          title="Personalized care episodes"
          sub="Choose a learner and goal, confirm teaching facts, and review the illustrated draft."
          onPress={() => router.push("/caregiver/care-episodes" as any)}
        />
        <HubCard
          title="Mission Assignment"
          sub="Create, approve, edit, and manage child missions."
          onPress={() => router.push("/routines" as any)}
        />

        <HubCard
          title="Child Profile"
          sub="Create or update your child's care and learning profile."
          onPress={() => router.push("/profile" as any)}
        />

        <HubCard
          title="Create Lesson"
          sub="Create an illustrated teaching draft from your goal; approve complete content and artwork before release."
          onPress={() => router.push("/caregiver/care-episodes" as any)}
        />

        <HubCard
          title="Progress & Insights"
          sub="Review progress, completion patterns, and step-by-step mastery."
          onPress={() => router.push("/caregiver/progress" as any)}
        />

        <HubCard
          title="Mission Scheduler"
          sub="Choose what routine should land at what time during the day."
          onPress={() => router.push("/caregiver/schedule" as any)}
        />

        <HubCard
          title="Settings"
          sub="Caregiver settings, passcode, and protected controls."
          onPress={() => router.push("/settings" as any)}
        />

      </View>

      {__DEV__ ? (
        <View style={styles.developerSection}>
          <Text style={styles.sectionLabel}>Internal</Text>
          <HubCard
            title="Developer Tools"
            sub="Open engineering previews, monitors, provider diagnostics, and test screens."
            onPress={() => router.push("/caregiver/developer-tools" as any)}
          />
        </View>
      ) : null}

      <Pressable style={styles.backBtn} onPress={() => router.replace("/(tabs)" as any)}>
        <Text style={styles.backBtnText}>Back to Yimma</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },

  content: {
    padding: 16,
    paddingBottom: 40,
  },

  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },

  sub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
  },

  grid: {
    marginTop: 18,
    gap: 12,
  },

  developerSection: {
    marginTop: 24,
    gap: 8,
  },

  sectionLabel: {
    color: "#6B7280",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    padding: 16,
  },

  cardTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#111827",
  },

  cardSub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 18,
  },

  backBtn: {
    marginTop: 18,
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
    alignItems: "center",
  },

  backBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
});
