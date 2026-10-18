// app/settings/index.tsx
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Switch, Text, View } from "react-native";

export default function SettingsScreen() {
  const router = useRouter();

  const [sound, setSound] = useState(true);
  const [notifications, setNotifications] = useState(true);
  const [darkMode, setDarkMode] = useState(false);

  const resetAllData = async () => {
    Alert.alert(
      "Reset All Data",
      "This will erase all local Yimma data on this device. Continue?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "destructive",
          onPress: async () => {
            await AsyncStorage.clear();
            Alert.alert("Done", "All local data has been reset.");
          },
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.subtitle}>Customize your Yimma experience</Text>

      <View style={styles.card}>
        <Pressable style={styles.linkRow} onPress={() => router.push("/legal/privacy")}>
          <Text style={styles.cardTitle}>Privacy Policy</Text>
          <Text style={styles.cardSub}>How Yimma handles data</Text>
        </Pressable>

        <Divider />

        <Pressable style={styles.linkRow} onPress={() => router.push("/legal/terms")}>
          <Text style={styles.cardTitle}>Terms of Use</Text>
          <Text style={styles.cardSub}>Important usage guidelines</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Row label="Sound Effects" value={sound} onChange={setSound} />
        <Divider />
        <Row label="Notifications" value={notifications} onChange={setNotifications} />
        <Divider />
        <Row label="Dark Mode" value={darkMode} onChange={setDarkMode} />
      </View>

      <Pressable style={styles.resetBtn} onPress={resetAllData}>
        <Text style={styles.resetText}>Reset All Data</Text>
      </Pressable>

      <Text style={styles.note}>
        Yimma learns safely from your activities — no data is shared externally.
      </Text>
    </View>
  );
}

function Row({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowText}>{label}</Text>
      <Switch value={value} onValueChange={onChange} />
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 14, backgroundColor: "#F9FAFB" },
  title: { fontSize: 22, fontWeight: "800", color: "#111827" },
  subtitle: { fontSize: 14, opacity: 0.7, marginBottom: 6, color: "#111827" },
  card: {
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.05)",
    padding: 14,
  },
  linkRow: {
    paddingVertical: 2,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#111827" },
  cardSub: { marginTop: 4, fontSize: 13, opacity: 0.75, color: "#111827" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  rowText: { fontSize: 15, color: "#111827" },
  divider: { height: 1, backgroundColor: "rgba(0,0,0,0.12)", marginVertical: 6 },
  resetBtn: {
    marginTop: 10,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: "#E53935",
    alignItems: "center",
  },
  resetText: { color: "white", fontWeight: "800", fontSize: 16 },
  note: { marginTop: 10, fontSize: 12, opacity: 0.6, textAlign: "center", color: "#111827" },
});