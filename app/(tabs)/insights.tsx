// app/(tabs)/insights.tsx
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import type { WeeklyReport } from "../../domain/models";
import { formatWeeklyReportText, getWeeklyReport } from "../../domain/report";
export default function InsightsScreen() {
  const [rep, setRep] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const r = await getWeeklyReport();
        setRep(r);
      } catch (e: any) {
        console.warn(e);
        Alert.alert("Insights", "Could not build weekly report yet.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Building your weekly snapshot…</Text>
      </View>
    );
  }

  if (!rep) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Not enough activity yet. Use Daily, Calm, Games, or Drawing, then check back.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Weekly Snapshot</Text>
      <Text style={styles.sub}>
        {rep.window.startISO} ? {rep.window.endISO}
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Totals</Text>
        <Text style={styles.item}>Events: {rep.totals.events}</Text>
        <Text style={styles.item}>Sessions: {rep.totals.sessions}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>By Day</Text>
        {rep.byDay.map((d) => (
          <Text key={d.dateISO} style={styles.item}>
            {d.dateISO}: {d.events} events • {d.sessions} sessions
          </Text>
        ))}
      </View>

      {!!rep.topSignals?.length && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Top signals</Text>
          {rep.topSignals.slice(0, 5).map((s, i) => (
            <Text key={i} style={styles.item}>
              {s.key} — {s.count}
            </Text>
          ))}
        </View>
      )}

      {!!rep.highlights.length && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Highlights</Text>
          {rep.highlights.map((h, i) => (
            <Text key={i} style={styles.item}>• {h}</Text>
          ))}
        </View>
      )}

      {!!rep.recommendations?.length && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recommendations</Text>
          {rep.recommendations.map((r, i) => (
            <Text key={i} style={styles.item}>• {r}</Text>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={styles.shareBtn}
        onPress={() => {
          const txt = formatWeeklyReportText(rep);
          if (Platform.OS === "web") {
            navigator.clipboard?.writeText(txt);
            Alert.alert("Copied", "Weekly snapshot copied to clipboard.");
          } else {
            Alert.alert("Weekly Snapshot", txt);
          }
        }}
      >
        <Text style={styles.shareTxt}>Share snapshot</Text>
      </TouchableOpacity>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  wrap: { padding: 16, backgroundColor: "#F3F4F6" },
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6B7280", marginTop: 2, marginBottom: 10, fontWeight: "600" },
  card: { backgroundColor: "#fff", borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, marginTop: 12 },
  cardTitle: { fontWeight: "900", color: "#111827", marginBottom: 6 },
  item: { color: "#111827" },
  muted: { color: "#6B7280", textAlign: "center" },
  shareBtn: { marginTop: 14, alignSelf: "center", backgroundColor: "#111827", borderRadius: 999, paddingVertical: 10, paddingHorizontal: 16 },
  shareTxt: { color: "#fff", fontWeight: "900" },
});
