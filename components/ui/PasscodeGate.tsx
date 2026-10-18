// components/ui/PasscodeGate.tsx
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

export default function PasscodeGate({
  title,
  passcode,
  children,
  exitTo = "/(tabs)/index",
}: {
  title: string;
  passcode: string;
  children: React.ReactNode;
  /** Where to go if user exits the gate */
  exitTo?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => code.length >= 4, [code]);

  const closeAndExit = () => {
    setOpen(false);
    setTimeout(() => {
      try {
        router.replace(exitTo as any);
      } catch {
        router.back();
      }
    }, 10);
  };

  const submit = () => {
    if (code === String(passcode)) {
      setOpen(false);
      setError(null);
      setCode("");
      return;
    }
    setError("Wrong passcode.");
    setCode("");
  };

  // If gate is closed, render children normally
  if (!open) return <>{children}</>;

  return (
    <View style={{ flex: 1 }}>
      {/* The screen behind the modal can be blank; we provide a safe exit */}
      <View style={styles.bg} />

      <Modal transparent animationType="fade" visible={open} onRequestClose={closeAndExit}>
        <Pressable style={styles.backdrop} onPress={closeAndExit}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.sub}>Enter passcode to continue.</Text>

            <TextInput
              value={code}
              onChangeText={(t) => {
                setError(null);
                setCode(t.replace(/[^0-9]/g, "").slice(0, 6));
              }}
              placeholder="••••"
              keyboardType="number-pad"
              secureTextEntry
              style={styles.input}
              maxLength={6}
            />

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.btnGhost]} onPress={closeAndExit}>
                <Text style={[styles.btnTxt, styles.btnGhostTxt]}>Exit</Text>
              </Pressable>

              <Pressable
                style={[styles.btn, styles.btnPrimary, !canSubmit && styles.btnDisabled]}
                onPress={submit}
                disabled={!canSubmit}
              >
                <Text style={styles.btnTxt}>Unlock</Text>
              </Pressable>
            </View>

            <Text style={styles.note}>
              Tip: This keeps caregiver tools hidden from kids.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  bg: { flex: 1, backgroundColor: "#F9FAFB" },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 18,
  },
  sheet: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  title: { fontSize: 18, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 6, fontWeight: "700", color: "#6B7280" },

  input: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    fontWeight: "900",
    fontSize: 16,
    color: "#111827",
    backgroundColor: "#F9FAFB",
    textAlign: "center",
    letterSpacing: 6,
  },

  error: { marginTop: 10, fontWeight: "800", color: "#DC2626" },

  row: { flexDirection: "row", gap: 10, marginTop: 12 },

  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { backgroundColor: "#111827" },
  btnGhost: { backgroundColor: "rgba(0,0,0,0.06)" },
  btnDisabled: { opacity: 0.4 },

  btnTxt: { fontWeight: "900", color: "#fff" },
  btnGhostTxt: { color: "#111827" },

  note: { marginTop: 12, fontWeight: "700", color: "#6B7280", fontSize: 12 },
});
