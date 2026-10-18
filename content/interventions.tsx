// content/interventions.tsx
import { StyleSheet, Text, View } from "react-native";

/**
 * Intervention model used by Yimma calming / regulation content.
 * This matches the usage you showed:
 * - switch(intervention.kind)
 * - intervention.preset === "breathing" / "squeeze" / etc.
 */
export type Intervention = {
  id: string;

  // determines how to render
  kind: "text" | "preset";

  // used only when kind === "preset"
  preset?: "breathing" | "squeeze" | "countdown" | "grounding";

  // optional metadata
  title?: string;
  body?: string;
  tags?: string[];
};

/** A small starter library (expand anytime). */
export const INTERVENTIONS: Intervention[] = [
  {
    id: "preset-breathing-1",
    kind: "preset",
    preset: "breathing",
    title: "Breathing",
    tags: ["calm", "breath"],
  },
  {
    id: "preset-squeeze-1",
    kind: "preset",
    preset: "squeeze",
    title: "Squeeze & release",
    tags: ["calm", "body"],
  },
  {
    id: "preset-grounding-1",
    kind: "preset",
    preset: "grounding",
    title: "5–4–3–2–1 grounding",
    tags: ["calm", "focus"],
  },
  {
    id: "preset-countdown-1",
    kind: "preset",
    preset: "countdown",
    title: "Slow countdown",
    tags: ["calm", "focus"],
  },

  // text examples
  {
    id: "text-quiet-corner",
    kind: "text",
    title: "Quiet corner",
    body: "Let’s go to a quiet spot. Sit down. Hands on belly. Slow breaths.",
    tags: ["calm", "routine"],
  },
  {
    id: "text-visual-break",
    kind: "text",
    title: "Visual break",
    body: "Take a break: water sip, 30 seconds of stillness, then return.",
    tags: ["break", "routine"],
  },
];

/**
 * Converts an intervention into a short “coach script”.
 * This is what your UI should display.
 */
export function getInterventionText(intervention: Intervention): string {
  if (intervention.kind === "text") {
    return intervention.body?.trim() || "Take a short break and breathe slowly.";
  }

  // preset scripts
  switch (intervention.preset) {
    case "breathing":
      return "Breathe in… 1…2…3… out… 1…2…3… (repeat 3 times).";
    case "squeeze":
      return "Squeeze your hands tight… hold… and relax. (repeat 3 times)";
    case "countdown":
      return "Let’s count down slowly: 5…4…3…2…1… Great job.";
    case "grounding":
      return "Name 5 things you see… 4 you feel… 3 you hear… 2 you smell… 1 you taste.";
    default:
      return "Let’s slow down together—one calm breath at a time.";
  }
}

/**
 * Optional: a small presentational component if you want to render inside screens quickly.
 * If you already have your own UI, you can ignore this and just use getInterventionText().
 */
export function InterventionCard({ intervention }: { intervention: Intervention }) {
  return (
    <View style={styles.card}>
      {!!intervention.title && <Text style={styles.title}>{intervention.title}</Text>}
      <Text style={styles.body}>{getInterventionText(intervention)}</Text>
      {!!intervention.tags?.length && (
        <Text style={styles.tags}>{intervention.tags.join(" · ")}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 12,
    marginTop: 10,
  },
  title: { fontWeight: "900", color: "#111827", fontSize: 16 },
  body: { marginTop: 6, color: "#334155", fontWeight: "600", lineHeight: 20 },
  tags: { marginTop: 8, color: "#6B7280", fontWeight: "700", fontSize: 12 },
});
