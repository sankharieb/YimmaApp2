// app/parents.tsx
import { ScrollView, StyleSheet, Text, View } from "react-native";

export default function ParentsScreen() {
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Parents</Text>
      <Text style={styles.sub}>
        This space is for parents and caregivers to understand progress,
        routines, and insights from Yimma.
      </Text>

      <View style={styles.card}>
        <Text style={styles.head}>Coming Soon</Text>
        <Text style={styles.body}>
          • Weekly summaries{"\n"}
          • Mood trends{"\n"}
          • Care plan alignment{"\n"}
          • Therapist notes{"\n"}
          • Privacy & data controls
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: 16,
    backgroundColor: "#F9FAFB",
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 6,
    marginBottom: 14,
    color: "#6B7280",
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 14,
  },
  head: {
    fontSize: 16,
    fontWeight: "900",
    marginBottom: 6,
    color: "#111827",
  },
  body: {
    color: "#374151",
    lineHeight: 20,
    fontWeight: "600",
  },
});
