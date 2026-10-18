// app/caregiver/gate.tsx
// FULL FILE - Caregiver PIN Gate (v3)
// FIX: routes to /caregiver instead of /caregiver/index
// Opens caregiver hub after correct PIN

import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

const CAREGIVER_PIN = "1234"; // change later in caregiver settings

export default function CaregiverGate() {
  const router = useRouter();
  const [pin, setPin] = useState("");

  const unlock = () => {
    if (pin === CAREGIVER_PIN) {
      router.replace("/caregiver" as any);
      return;
    }

    Alert.alert("Incorrect PIN", "Please try again.");
    setPin("");
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Caregiver Access</Text>
      <Text style={styles.sub}>Enter your caregiver PIN to continue.</Text>

      <TextInput
        value={pin}
        onChangeText={setPin}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={6}
        style={styles.input}
        placeholder="PIN"
        placeholderTextColor="#9CA3AF"
      />

      <Pressable style={styles.button} onPress={unlock}>
        <Text style={styles.buttonText}>Unlock</Text>
      </Pressable>

      <Pressable onPress={() => router.back()}>
        <Text style={styles.cancel}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F7FB",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },

  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },

  sub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    textAlign: "center",
  },

  input: {
    marginTop: 20,
    width: 180,
    textAlign: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingVertical: 12,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 6,
    color: "#111827",
  },

  button: {
    marginTop: 20,
    backgroundColor: "#111827",
    paddingVertical: 12,
    paddingHorizontal: 28,
    borderRadius: 12,
  },

  buttonText: {
    color: "#fff",
    fontWeight: "900",
  },

  cancel: {
    marginTop: 16,
    color: "#6B7280",
    fontWeight: "700",
  },
});
