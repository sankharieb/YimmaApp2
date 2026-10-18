import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

const DEVELOPER_TOOLS = [
  ["Brush Hair Interactive Pilot", "/lesson-player/brush-hair-interactive-v1"],
  ["Mission Brain", "/caregiver/mission-brain"],
  ["Concept Learning", "/caregiver/concept-learning-preview"],
  ["Storyboard Preview", "/caregiver/storyboard-preview"],
  ["Scene Script Preview", "/caregiver/scene-script-preview"],
  ["Media Blueprint Preview", "/caregiver/media-blueprint-preview"],
  ["Generator Prompt Preview", "/caregiver/generator-prompt-preview"],
  ["Scene Generation Queue", "/caregiver/scene-generation-queue"],
  ["Generation Monitor", "/caregiver/generation-monitor"],
  ["Provider Adapter Preview", "/caregiver/provider-adapter-preview"],
  ["Provider Export Preview", "/caregiver/provider-export-preview"],
  ["Native Render Preview", "/caregiver/native-render-preview"],
  ["AI Test (DEV)", "/ai-test"],
] as const;

export default function CaregiverDeveloperToolsScreen() {
  const router = useRouter();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.eyebrow}>Internal development</Text>
      <Text style={styles.title}>Developer Tools</Text>
      <Text style={styles.sub}>
        Engineering previews and diagnostics. These tools are not part of the caregiver product workflow.
      </Text>

      <View style={styles.list}>
        {DEVELOPER_TOOLS.map(([title, route]) => (
          <Pressable key={route} style={styles.card} onPress={() => router.push(route as any)}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.cardAction}>Open internal tool</Text>
          </Pressable>
        ))}
      </View>

      <Pressable style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backButtonText}>Back to Caregiver</Text>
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
  eyebrow: {
    color: "#92400E",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    marginTop: 6,
    color: "#111827",
    fontSize: 24,
    fontWeight: "900",
  },
  sub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 19,
  },
  list: {
    marginTop: 18,
    gap: 10,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E5E7EB",
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardTitle: {
    color: "#111827",
    fontSize: 16,
    fontWeight: "900",
  },
  cardAction: {
    marginTop: 4,
    color: "#92400E",
    fontSize: 12,
    fontWeight: "800",
  },
  backButton: {
    marginTop: 18,
    alignItems: "center",
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 14,
  },
  backButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
});
