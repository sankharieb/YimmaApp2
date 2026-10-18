import { useEffect } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

// ? Add this to connect about page to Yimma Brain
import { emitEvent } from "@domain/events";



export default function About() {
  // Log entry into screen
  useEffect(() => {
    emitEvent({
      type: "ABOUT_VIEWED",
      ts: Date.now(),
    });
  }, []);

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={{ paddingBottom: 24 }}>
      <Text style={styles.title}>About Yimma</Text>
      <Text style={styles.tag}>A supportive coach for kids transitioning to adulthood.</Text>

      <View style={styles.card}>
        <Text style={styles.h}>Mission</Text>
        <Text style={styles.p}>
          Yimma helps neurodivergent children and teens build independence through daily practice,
          positive feedback, and caregiver insight. We focus on real-world skills: self-care, home,
          money, work, and social communication.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h}>How Yimma Works</Text>
        <Text style={styles.p}>• Emotion Mirror: gentle reflection and self-awareness</Text>
        <Text style={styles.p}>• Speech Coach: practice words and sounds with audio prompts</Text>
        <Text style={styles.p}>• Safe Chat: supervised, filtered messaging</Text>
        <Text style={styles.p}>• Sensory Room: calming visual modes (breathe, colors, rain)</Text>
        <Text style={styles.p}>• Life Skills: practice plans with AI “Today’s Plan” and weekly tuning</Text>
        <Text style={styles.p}>• Insights: caregiver dashboard for progress and next steps</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h}>What Makes Yimma Different</Text>
        <Text style={styles.p}>
          • On-device adaptive coaching (explainable suggestions){"\n"}
          • Simple, encouraging UI that reduces cognitive load{"\n"}
          • Designed with caregivers in mind — progress you can show
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h}>Roadmap (Next)</Text>
        <Text style={styles.p}>Phase 2: Pronunciation scoring + smarter Safe Chat</Text>
        <Text style={styles.p}>Phase 3: Emotion-adaptive Sensory modes</Text>
        <Text style={styles.p}>Phase 4: Step-by-step task scaffolding + smart scheduling</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.h}>Contact</Text>
        <Text style={styles.p}>BeitElevate LLC — Fresno, CA</Text>
        <TouchableOpacity onPress={() => Linking.openURL("mailto:micheldm78@yahoo.com")}>
          <Text style={[styles.p, styles.link]}>micheldm78@yahoo.com</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.footer}>© {new Date().getFullYear()} Yimma by BeitElevate</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#fff", paddingHorizontal: 16 },
  title: { fontSize: 24, fontWeight: "900", marginTop: 16, color: "#111827" },
  tag: { color: "#6b7280", marginTop: 4, marginBottom: 8, fontWeight: "600" },
  card: { backgroundColor: "#f9fafb", borderRadius: 12, padding: 14, marginTop: 12 },
  h: { fontSize: 16, fontWeight: "800", marginBottom: 6, color: "#111827" },
  p: { color: "#374151", marginTop: 2, lineHeight: 20 },
  link: { color: "#2563eb", textDecorationLine: "underline" },
  footer: { textAlign: "center", color: "#9ca3af", marginTop: 16 },
});











