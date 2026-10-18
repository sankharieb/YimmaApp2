import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

function Item({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable style={styles.item} onPress={onPress}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.sub}>{sub}</Text>
    </Pressable>
  );
}

export default function PlayFolder() {
  const router = useRouter();
  return (
    <View style={styles.container}>
      <Text style={styles.h1}>Play</Text>
      <Text style={styles.h2}>Games, fun, and rewards.</Text>

      <Item title="Play" sub="Open trusted apps." onPress={() => router.push("/play" as any)} />
      <Item title="Mini-games" sub="Attention, memory, emotion." onPress={() => router.push("/games" as any)} />
      <Item title="First Then" sub="Task then reward." onPress={() => router.push("/firstthen" as any)} />
      <Item title="Rewards" sub="Stars & wins." onPress={() => router.push("/rewards" as any)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F9FAFB", padding: 16, gap: 10 },
  h1: { fontSize: 22, fontWeight: "900", color: "#111827" },
  h2: { color: "#6B7280", fontWeight: "700", marginBottom: 8 },
  item: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  title: { fontSize: 16, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 4, color: "#6B7280", fontWeight: "700" },
});
