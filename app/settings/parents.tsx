import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";

const KEY = "yimma.onboarding.parent.v1";

export default function ParentsScreen() {
  const router = useRouter();

  const reopenParentWelcome = async () => {
    await AsyncStorage.removeItem(KEY);
    Alert.alert(
      "Ready",
      "Parent Welcome will show again next time you open the app."
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Parents</Text>

      <Text style={styles.body}>
        Yimma was built for the moments you can’t always be there.
        {"\n\n"}
        Review parent info, privacy, and terms anytime.
      </Text>

      {/* ✅ Launch-readiness: Child Safety & Privacy copy */}
      <View style={styles.safetyCard}>
        <Text style={styles.safetyTitle}>Child Safety & Privacy</Text>
        <Text style={styles.safetyText}>
          Yimma is designed to support children in a safe, respectful
          environment.
          {"\n\n"}
          The app does not collect personal data from children, does not display
          ads, and does not sell user data.
          {"\n\n"}
          Parent access and controls are available through this section at any
          time.
        </Text>
      </View>

      <View style={styles.card}>
        <Pressable
          style={styles.row}
          onPress={() => router.push("/legal/privacy")}
        >
          <Text style={styles.rowTitle}>Privacy Policy</Text>
          <Text style={styles.rowSub}>How Yimma handles data</Text>
        </Pressable>

        <View style={styles.divider} />

        <Pressable style={styles.row} onPress={() => router.push("/legal/terms")}>
          <Text style={styles.rowTitle}>Terms of Use</Text>
          <Text style={styles.rowSub}>Important usage guidelines</Text>
        </Pressable>
      </View>

      <Pressable style={styles.primaryBtn} onPress={reopenParentWelcome}>
        <Text style={styles.primaryText}>Re-open Parent Welcome</Text>
      </Pressable>

      <Text style={styles.note}>
        Tip: To see it immediately, fully close and reopen the app.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 14, backgroundColor: "#F9FAFB" },
  title: { fontSize: 22, fontWeight: "800", color: "#111827" },
  body: { fontSize: 15, lineHeight: 22, opacity: 0.9, color: "#111827" },

  // ✅ Safety card styles
  safetyCard: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  safetyTitle: { fontSize: 16, fontWeight: "800", color: "#111827" },
  safetyText: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    lineHeight: 20,
  },

  // Existing card styles
  card: {
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.05)",
    overflow: "hidden",
  },
  row: { padding: 14 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: "#111827" },
  rowSub: { marginTop: 4, fontSize: 13, opacity: 0.75, color: "#111827" },
  divider: { height: 1, backgroundColor: "rgba(0,0,0,0.12)" },

  primaryBtn: {
    marginTop: 4,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "black",
    alignItems: "center",
  },
  primaryText: { color: "white", fontWeight: "800" },
  note: { fontSize: 12, opacity: 0.6, color: "#111827" },
});
