// app/(tabs)/settings.tsx
import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

export default function SettingsScreen() {
  const router = useRouter();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Settings</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Parents</Text>
        <Text style={styles.cardText}>
          Review parent information, privacy, and onboarding.
        </Text>
        <Text style={styles.link} onPress={() => router.push("/parents")}>
          Open Parent Info →
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Privacy & Legal</Text>
        <Text style={styles.link} onPress={() => router.push("/legal/privacy")}>
          Privacy Policy
        </Text>
        <Text style={styles.link} onPress={() => router.push("/legal/terms")}>
          Terms of Use
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>About</Text>
        <Text style={styles.link} onPress={() => router.push("/(tabs)/about")}>
          About Yimma
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: "#F9FAFB",
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    gap: 6,
  },
  cardTitle: {
    fontWeight: "900",
    color: "#111827",
  },
  cardText: {
    color: "#6B7280",
    fontWeight: "600",
  },
  link: {
    marginTop: 6,
    fontWeight: "800",
    color: "#2563EB",
  },
});
