// app/(tabs)/clinician.tsx
import { useMemo, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";

import type { WeeklyReport } from "@domain/models";
import { formatWeeklyReportText, getWeeklyReport } from "@domain/report";

function safeDir() {
  // documentDirectory should exist, but we’ll fallback just in case
  return FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? "";
}

async function writeTextFile(filename: string, content: string) {
  const dir = safeDir();
  if (!dir) throw new Error("No writable directory found on device.");

  const path = dir + filename;
  await FileSystem.writeAsStringAsync(path, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return path;
}

async function shareIfPossible(path: string, mimeType?: string) {
  const can = await Sharing.isAvailableAsync();
  if (!can) {
    Alert.alert("Saved", `Saved file at:\n${path}`);
    return;
  }
  await Sharing.shareAsync(path, mimeType ? { mimeType } : undefined);
}

export default function ClinicianScreen() {
  const [report, setReport] = useState<WeeklyReport | null>(null);
  const [loading, setLoading] = useState(false);

  const textSummary = useMemo(() => {
    if (!report) return "";
    return formatWeeklyReportText(report);
  }, [report]);

  const htmlSummary = useMemo(() => {
    if (!report) return "";
    // minimal safe HTML wrapper
    const escaped = textSummary
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");

    return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Yimma Clinician Report</title>
  <style>
    body { font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial, sans-serif; padding: 16px; }
    pre { white-space: pre-wrap; word-wrap: break-word; background: #f6f7f9; padding: 12px; border-radius: 10px; }
    h1 { font-size: 18px; margin: 0 0 12px; }
  </style>
</head>
<body>
  <h1>Yimma Weekly Summary</h1>
  <pre>${escaped}</pre>
</body>
</html>`;
  }, [report, textSummary]);

  const refresh = async () => {
    setLoading(true);
    try {
      const r = await getWeeklyReport(Date.now());
      setReport(r);
    } catch (e: any) {
      Alert.alert("Failed to load report", e?.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  const exportTxt = async () => {
    try {
      if (!report) await refresh();
      const finalText = report ? formatWeeklyReportText(report) : textSummary;
      const path = await writeTextFile("yimma_weekly_report.txt", finalText);
      await shareIfPossible(path, "text/plain");
    } catch (e: any) {
      Alert.alert("Export failed", e?.message ?? "Unknown error");
    }
  };

  const exportHtml = async () => {
    try {
      if (!report) await refresh();
      const finalHtml = report ? htmlSummary : htmlSummary;
      const path = await writeTextFile("yimma_weekly_report.html", finalHtml);
      await shareIfPossible(path, "text/html");
    } catch (e: any) {
      Alert.alert("Export failed", e?.message ?? "Unknown error");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
        <Text style={styles.title}>Clinician</Text>
        <Text style={styles.sub}>Export a weekly snapshot as Text or HTML.</Text>

        <View style={styles.row}>
          <Primary label={loading ? "Loading..." : "Refresh Report"} onPress={refresh} disabled={loading} />
          <Ghost label="Export .txt" onPress={exportTxt} />
          <Ghost label="Export .html" onPress={exportHtml} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Preview</Text>
          <Text style={styles.preview}>{textSummary || "No report loaded yet. Tap Refresh Report."}</Text>
        </View>
      </ScrollView>
    </View>
  );
}

function Primary({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[styles.btn, styles.primary, disabled && { opacity: 0.6 }]}
    >
      <Text style={[styles.btnTxt, { color: "#fff" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Ghost({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, styles.ghost]}>
      <Text style={[styles.btnTxt, styles.ghostTxt]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6b7280", marginTop: 4 },

  row: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12, alignItems: "center" },

  card: {
    marginTop: 14,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 14,
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },

  preview: { marginTop: 10, color: "#111827", lineHeight: 20 },

  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },
  btnTxt: { fontWeight: "900" },
  primary: { backgroundColor: "#2563eb" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  ghostTxt: { color: "#111827" },
});
