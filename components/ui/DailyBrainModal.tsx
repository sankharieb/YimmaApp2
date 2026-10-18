// components/ui/DailyBrainModal.tsx
import { useRouter } from "expo-router";
import { useMemo } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export type InsightSummary = {
  title?: string;
  detailed?: string;
  recommendation?: string;
  suggestedSkillId?: string;
  suggestedSkillName?: string;

  // optional if you use charts later
  highlights?: string[];
  recommendations?: string[];
  byDay?: Array<{ dateISO: string; events: number; sessions: number }>;
};

export default function DailyBrainModal({
  visible,
  onClose,
  insight,
}: {
  visible: boolean;
  onClose: () => void;
  insight?: InsightSummary | null;
}) {
  const router = useRouter();

  const hasPlan = Boolean(insight?.suggestedSkillId);
  const detailText = useMemo(
    () => insight?.detailed ?? "No new observations today.",
    [insight]
  );
  const recText = useMemo(
    () => insight?.recommendation ?? "Keep routines steady and celebrate small wins.",
    [insight]
  );

  const handleRunPlan = () => {
    if (!insight?.suggestedSkillId) return;
    router.push({
      pathname: "/skill/[id]",
      params: { id: String(insight.suggestedSkillId) },
    });
    onClose();
  };

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <Text style={styles.emoji}>🧠</Text>
          <Text style={styles.title}>{insight?.title ?? "Today's Insight"}</Text>

          <Text style={styles.sectionLabel}>What Yimma noticed</Text>
          <Text style={styles.text}>{detailText}</Text>

          <Text style={styles.sectionLabel}>What to try next</Text>
          <Text style={styles.text}>{recText}</Text>

          {hasPlan && (
            <TouchableOpacity
              style={styles.primary}
              onPress={handleRunPlan}
              accessibilityRole="button"
            >
              <Text style={styles.primaryTxt}>
                Run plan: {insight?.suggestedSkillName ?? "Open Task"}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button">
            <Text style={styles.closeTxt}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  box: {
    backgroundColor: "#fff",
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  emoji: { fontSize: 40, alignSelf: "center" },
  title: {
    fontSize: 20,
    fontWeight: "900",
    marginTop: 8,
    textAlign: "center",
    color: "#111827",
  },

  sectionLabel: { marginTop: 14, fontSize: 14, fontWeight: "900", color: "#0f172a" },
  text: { marginTop: 6, color: "#334155", fontWeight: "600" },

  primary: {
    marginTop: 18,
    backgroundColor: "#2563eb",
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryTxt: { color: "#fff", fontWeight: "900", textAlign: "center" },

  close: {
    marginTop: 10,
    backgroundColor: "#111827",
    paddingVertical: 10,
    borderRadius: 8,
  },
  closeTxt: { color: "#fff", fontWeight: "900", textAlign: "center" },
});
