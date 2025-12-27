import { useMemo, useState } from "react";
import {
  Dimensions,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

type Props = {
  visible: boolean;
  onDone: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
};

const SLIDES = [
  {
    title: "For parents & guardians",
    body:
      "Yimma was built for the moments you can’t always be there.\n\n" +
      "It’s a gentle companion that helps kids express feelings, build routines, and feel supported—one small step at a time.",
  },
  {
    title: "“When I’m gone, who looks after him?”",
    body:
      "That question is the heart of Yimma.\n\n" +
      "We’re building an AI-guided support system that helps children with unique needs navigate daily life with calm, structure, and confidence.",
  },
  {
    title: "What your child can do here",
    bullets: [
      "Create & animate drawings to express ideas",
      "Explore emotions with Emotion Mirror (Beta)",
      "Calm down with a simple sensory mode",
      "Practice routines through guided prompts (coming next)",
    ],
  },
  {
    title: "Your child’s safety matters",
    bullets: [
      "No ads. No social feed. No public chat.",
      "We don’t sell personal data—ever.",
      "You stay in control of what’s used on the device.",
    ],
  },
  {
    title: "About the camera",
    body:
      "The camera is used only for Emotion Mirror.\n\n" +
      "You can choose not to use it and still enjoy Yimma’s creative and calming features.",
  },
];

export default function ParentOnboardingModal({
  visible,
  onDone,
  onOpenPrivacy,
  onOpenTerms,
}: Props) {
  const [index, setIndex] = useState(0);
  const slide = useMemo(() => SLIDES[index], [index]);

  const isLast = index === SLIDES.length - 1;

  const next = () => {
    if (!isLast) setIndex((p) => p + 1);
    else onDone();
  };

  const back = () => {
    if (index > 0) setIndex((p) => p - 1);
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.kicker}>Parents</Text>
          <Text style={styles.title}>{slide.title}</Text>

          <ScrollView contentContainerStyle={styles.content}>
            {"body" in slide && slide.body ? (
              <Text style={styles.body}>{slide.body}</Text>
            ) : null}

            {"bullets" in slide && slide.bullets ? (
              <View style={{ marginTop: 10 }}>
                {slide.bullets.map((b, i) => (
                  <View key={i} style={styles.bulletRow}>
                    <Text style={styles.bulletDot}>•</Text>
                    <Text style={styles.bulletText}>{b}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* ✅ Child Safety & Privacy (launch readiness / reviewer-friendly) */}
            <View style={styles.safetyCard}>
              <Text style={styles.safetyTitle}>Child Safety & Privacy</Text>
              <Text style={styles.safetyText}>
                Yimma is designed to support children in a safe, respectful
                environment.
                {"\n\n"}
                The app does not collect personal data from children, does not
                display ads, and does not sell user data.
                {"\n\n"}
                Parent access and controls are available through this section at
                any time.
              </Text>
            </View>

            <View style={styles.linksRow}>
              <Pressable onPress={onOpenPrivacy} style={styles.linkBtn}>
                <Text style={styles.linkText}>Privacy</Text>
              </Pressable>
              <Pressable onPress={onOpenTerms} style={styles.linkBtn}>
                <Text style={styles.linkText}>Terms</Text>
              </Pressable>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={back}
              style={[
                styles.btn,
                styles.btnGhost,
                index === 0 && styles.btnDisabled,
              ]}
              disabled={index === 0}
            >
              <Text style={[styles.btnText, styles.btnGhostText]}>Back</Text>
            </Pressable>

            <View style={styles.progress}>
              <Text style={styles.progressText}>
                {index + 1} / {SLIDES.length}
              </Text>
            </View>

            <Pressable onPress={next} style={[styles.btn, styles.btnPrimary]}>
              <Text style={styles.btnText}>{isLast ? "Continue" : "Next"}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const W = Math.min(Dimensions.get("window").width, 480);

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  card: {
    width: W,
    borderRadius: 18,
    backgroundColor: "white",
    padding: 18,
    maxHeight: "85%",
  },
  kicker: {
    fontSize: 12,
    opacity: 0.7,
    marginBottom: 6,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    marginBottom: 10,
  },
  content: {
    paddingBottom: 8,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    opacity: 0.9,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  bulletDot: {
    width: 18,
    fontSize: 18,
    lineHeight: 22,
  },
  bulletText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
    opacity: 0.9,
  },

  // ✅ Safety copy styles
  safetyCard: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  safetyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
  },
  safetyText: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    lineHeight: 20,
  },

  linksRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  linkBtn: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  linkText: {
    fontSize: 13,
    fontWeight: "600",
    opacity: 0.85,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    gap: 10,
  },
  progress: { flex: 1, alignItems: "center" },
  progressText: { fontSize: 12, opacity: 0.6 },
  btn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    minWidth: 92,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: {
    backgroundColor: "black",
  },
  btnGhost: {
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  btnDisabled: {
    opacity: 0.4,
  },
  btnText: {
    color: "white",
    fontWeight: "700",
  },
  btnGhostText: {
    color: "black",
  },
});
