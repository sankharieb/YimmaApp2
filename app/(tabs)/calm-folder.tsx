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

export default function CalmFolder() {
  const router = useRouter();
  return (
    <View style={styles.container}>
      <Text style={styles.h1}>Calm</Text>
      <Text style={styles.h2}>Pick what you need right now.</Text>

      <Item title="Calm Kit" sub="Breathing & soothing colors." onPress={() => router.push("/calm" as any)} />
      <Item title="Sensory Room" sub="Breathe, colors, rain." onPress={() => router.push("/sensory" as any)} />
      <Item title="Speech" sub="Practice words." onPress={() => router.push("/speech" as any)} />
      <Item title="Safe Chat" sub="Child/caregiver chat." onPress={() => router.push("/safechat" as any)} />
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
