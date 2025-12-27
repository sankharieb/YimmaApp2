// app/(tabs)/clinician.tsx
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { formatWeeklyReportText, getWeeklyReport, type WeeklyReport } from "@domain/report";


// Optional rich HTML export (uses your existing generator)
let createClinicianReport: undefined | (() => Promise<string>);
try {
  // keep it soft so this screen works even if ai/report isn't present in some builds
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  createClinicianReport = require("../../ai/report").createClinicianReport;
} catch {
  createClinicianReport = undefined;
}

export default function ClinicianScreen() {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      setLoading(true);
      const r = await getWeeklyReport();
      setReport(r);
    } catch (e: any) {
      Alert.alert("Clinician view error", e?.message ?? "Could not build weekly report.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);
  const textSummary = useMemo(() => (report ? formatWeeklyReportText(report) : ""), [report]);

  // ---- share plain text summary
  async function onShareText() {
    try {
      if (!report) return;
      const baseDir = FileSystem.documentDirectory;
      if (!baseDir) { Alert.alert("Share failed", "No document directory available on this device."); return; }
      const path = baseDir + "yimma-weekly-summary.txt";
      await FileSystem.writeAsStringAsync(path, textSummary, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, { dialogTitle: "Share Yimma Weekly Summary" });
      } else {
        Alert.alert("Saved", `Summary saved to:\n${path}`);
      }
    } catch (e: any) {
      Alert.alert("Share failed", e?.message ?? "Could not share summary.");
    }
  }

  // ---- optional: export HTML clinician report
  async function onExportHtml() {
    if (!createClinicianReport) {
      Alert.alert("Unavailable", "Rich HTML export isn’t bundled in this build.");
      return;
    }
    try {
      const html = await createClinicianReport!();
      const baseDir = FileSystem.documentDirectory;
      if (!baseDir) { Alert.alert("Export failed", "No document directory available on this device."); return; }
      const file = baseDir + "yimma-report.html";
      await FileSystem.writeAsStringAsync(file, html, { encoding: FileSystem.EncodingType.UTF8 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(file, { dialogTitle: "Share Yimma Clinician Report" });
      } else {
        Alert.alert("Saved", `Report saved at:\n${file}`);
      }
    } catch (e: any) {
      Alert.alert("Export failed", e?.message ?? "Could not export HTML report.");
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.title}>Clinician / Parent Report</Text>

      {!report ? (
        <Text style={styles.muted}>{loading ? "Building weekly snapshot…" : "No data yet. Try a few activities first."}</Text>
      ) : (
        <>
          <View style={styles.row}>
            <Info title="Events" value={String(report.totals.events)} />
            <Info title="Time" value={`${Math.floor((report.totals.timeSpentSec || 0) / 60)}m`} />
          </View>

          {/* Emotions */}
          <View style={styles.card}>
            <Text style={styles.section}>Emotions</Text>
            <Text style={styles.meta}>
              Top: {report.emotions.topEmotion ? `${report.emotions.topEmotion.label} (${report.emotions.topEmotion.count})` : "—"}
            </Text>
            <View style={styles.pillRow}>
              {Object.entries(report.emotions.counts || {}).map(([k, v]) => (
                <View key={k} style={styles.pill}><Text style={styles.pillTxt}>{k}: {v}</Text></View>
              ))}
            </View>
          </View>

          {/* Speech */}
          <View style={styles.card}>
            <Text style={styles.section}>Speech Practice</Text>
            <Text style={styles.meta}>
              {report.speech.successes}/{report.speech.attempts} successful ({report.speech.successRate}%)
            </Text>
            {!!report.speech.topWords?.length && (
              <View style={styles.pillRow}>
                {report.speech.topWords.slice(0, 6).map((w) => (
                  <View key={w.wordId} style={styles.pill}>
                    <Text style={styles.pillTxt}>
                      {w.wordId} • {w.successes}/{w.attempts}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Routines + Games */}
          <View style={styles.row}>
            <Info title="Routine steps" value={String(report.routines.completedSteps)} />
            <Info title="Avg step" value={`${Math.round(report.routines.avgStepDurationSec)}s`} />
          </View>
          <View style={styles.row}>
            <Info title="Game plays" value={String(report.games.plays)} />
            <Info title="Avg game" value={`${Math.round(report.games.avgDurationSec)}s`} />
          </View>

          {/* Insights */}
          <View style={styles.card}>
            <Text style={styles.section}>Insights</Text>
            {report.insights.length ? (
              report.insights.map((s, i) => <Text key={i} style={styles.li}>• {s}</Text>)
            ) : (
              <Text style={styles.muted}>No special flags this week.</Text>
            )}
          </View>

          {/* Actions */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Share weekly text summary"
            style={[styles.btn, styles.primary]}
            onPress={onShareText}
          >
            <Text style={styles.btnPrimaryTxt}>Share Weekly Summary (Text)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Export HTML clinician report"
            style={[styles.btn, createClinicianReport ? styles.dark : styles.disabled]}
            onPress={onExportHtml}
            disabled={!createClinicianReport}
          >
            <Text style={[styles.btnPrimaryTxt, !createClinicianReport && { opacity: 0.7 }]}>
              Export HTML Report {createClinicianReport ? "" : "— Not bundled"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Refresh report"
            style={[styles.btn, styles.ghost]}
            onPress={load}
          >
            <Text style={styles.btnTxt}>Refresh</Text>
          </TouchableOpacity>
        </>
      )}

      <Text style={styles.foot}>
        Yimma • {report ? `${report.range.start} → ${report.range.end}` : "No range"} {Platform.OS === "ios" ? "• iOS" : "• Android"}
      </Text>
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

function Info({ title, value }: { title: string; value: string }) {
  return (
    <View style={styles.info}>
      <Text style={styles.infoTitle}>{title}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: "#fff", padding: 16 },
  title: { fontSize: 22, fontWeight: "900", color: "#111827", marginBottom: 10 },
  muted: { color: "#6B7280" },

  row: { flexDirection: "row", gap: 12, marginBottom: 12 },
  info: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 16,
    ...Platform.select({
      ios: { shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
      android: { elevation: 1 },
    }),
  },
  infoTitle: { color: "#6B7280", fontWeight: "900", marginBottom: 6 },
  infoValue: { color: "#111827", fontSize: 22, fontWeight: "900" },

  card: { borderWidth: 1, borderColor: "#E5E7EB", backgroundColor: "#F9FAFB", borderRadius: 12, padding: 12, marginBottom: 12 },
  section: { fontWeight: "900", color: "#111827", marginBottom: 4 },
  meta: { color: "#374151", fontWeight: "600" },
  li: { color: "#111827", marginTop: 4 },

  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  pill: { backgroundColor: "#EEF2FF", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: "#E5E7EB" },
  pillTxt: { color: "#111827", fontWeight: "900" },

  btn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, alignItems: "center", justifyContent: "center", marginTop: 8 },
  primary: { backgroundColor: "#2563EB" },
  dark: { backgroundColor: "#111827" },
  disabled: { backgroundColor: "#93C5FD" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  btnPrimaryTxt: { color: "#fff", fontWeight: "900" },
  btnTxt: { color: "#111827", fontWeight: "900" },

  foot: { textAlign: "center", color: "#9CA3AF", fontWeight: "600", marginTop: 16 },
});











