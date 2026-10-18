import { useRouter } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

function Tile({
  title,
  sub,
  onPress,
}: {
  title: string;
  sub: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardSub}>{sub}</Text>
    </Pressable>
  );
}

export default function StoriesTab() {
  const router = useRouter();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.h1}>Stories</Text>
      <Text style={styles.sub}>
        Read, create, and save stories. Keep it simple and calming.
      </Text>

      <Tile
        title="Read Stories"
        sub="Pick a story and read it together."
        onPress={() => router.push("/story" as any)}
      />

      <Tile
        title="Create a Story"
        sub="Calm / Active / Creative story maker."
        onPress={() => router.push("/story/seed" as any)}
      />

      <Tile title="My stories" sub="Your episodes, ready to watch again." onPress={() => router.push("/my-stories" as any)} />
      <Tile
        title="Library"
        sub="Saved stories from Story Seed."
        onPress={() => router.push("/story/library" as any)}
      />

      <View style={styles.noteCard}>
        <Text style={styles.noteTitle}>Parent note</Text>
        <Text style={styles.noteText}>
          Story Seed and Library live here so Home stays focused and not crowded.
        </Text>
      </View>

      <View style={{ height: 18 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB", gap: 12 },
  h1: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", fontWeight: "700", lineHeight: 20 },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },
  cardSub: { marginTop: 6, color: "#6B7280", fontWeight: "700", lineHeight: 18 },

  noteCard: {
    marginTop: 6,
    backgroundColor: "rgba(0,0,0,0.04)",
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
  },
  noteTitle: { fontWeight: "900", color: "#111827" },
  noteText: { marginTop: 6, color: "#374151", fontWeight: "700", lineHeight: 18 },
});