// app/(tabs)/settings.tsx
// ✅ FULL FILE — Settings (v2.0) — NO-PATCHY
// What this fixes (per your rules):
// - “Caregiver Access” is the ONLY gate to adult areas (passcode protected)
// - Settings itself stays accessible (kids can open it)
// - AI Test (DEV) is hidden behind caregiver access only (link lives inside Caregiver zone)
// - Library / AI Story Seed are NOT first screen items (that’s Home), but Settings stays clean
//
// Requires (already in your project):
// - components/ui/PasscodeGate.tsx
//
// Notes:
// - passcode is hardcoded for now (later: store in AsyncStorage / parent onboarding)

import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { logAIEvent } from "../../ai/telemetry";
import PasscodeGate from "../../components/ui/PasscodeGate";

const CAREGIVER_PASSCODE = "1234";

function Row({
  title,
  sub,
  onPress,
  danger,
}: {
  title: string;
  sub?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.row, danger && styles.rowDanger]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, danger && styles.rowTitleDanger]}>{title}</Text>
        {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
      </View>
      <Text style={[styles.chev, danger && styles.rowTitleDanger]}>›</Text>
    </Pressable>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export default function SettingsTab() {
  const router = useRouter();

  // Caregiver UX
  const [cgConfirmOpen, setCgConfirmOpen] = useState(false);
  const [cgGateOpen, setCgGateOpen] = useState(false);

  const openCaregiverConfirm = async () => {
    await logAIEvent("caregiver_entry_open", "settings.caregiver.open", {});
    setCgConfirmOpen(true);
  };

  const cancelCaregiver = async () => {
    setCgConfirmOpen(false);
    await logAIEvent("caregiver_entry_cancel", "settings.caregiver.cancel", {});
  };

  const continueToCaregiverGate = async () => {
    setCgConfirmOpen(false);
    await logAIEvent("caregiver_entry_go", "settings.caregiver.go", {});
    setCgGateOpen(true);
  };

  const closeGate = async () => {
    setCgGateOpen(false);
    await logAIEvent("caregiver_gate_close", "settings.caregiver.close", {});
  };

  const familyRows = useMemo(
    () => [
      {
        title: "Parents",
        sub: "Dashboard, routines, privacy & controls.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.parents", {});
          router.push("/settings/parents");
        },
      },
      {
        title: "Routine Builder",
        sub: "Create routines and play step-by-step.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.routines", {});
          router.push("/routines");
        },
      },
    ],
    [router]
  );

  const appRows = useMemo(
    () => [
      {
        title: "Sounds",
        sub: "Background music, voice, effects.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.sounds", {});
          Alert.alert("Coming soon", "We’ll wire music controls here next.");
        },
      },
      {
        title: "Reminders",
        sub: "Gentle nudges for routines and missions.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.reminders", {});
          Alert.alert("Coming soon", "Reminders will be added soon.");
        },
      },
      {
        title: "Privacy Policy",
        sub: "How Yimma handles data.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.privacy", {});
          router.push("/legal/privacy");
        },
      },
      {
        title: "Terms of Use",
        sub: "Important usage guidelines.",
        onPress: async () => {
          await logAIEvent("settings_open", "settings.terms", {});
          router.push("/legal/terms");
        },
      },
    ],
    [router]
  );

  return (
    <>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Settings</Text>
        <Text style={styles.sub}>Shape Yimma around your child, your family, and your caregiver tools.</Text>

        <SectionTitle>Family</SectionTitle>
        <View style={styles.card}>
          {familyRows.map((r) => (
            <Row key={r.title} title={r.title} sub={r.sub} onPress={r.onPress} />
          ))}
        </View>

        <SectionTitle>App</SectionTitle>
        <View style={styles.card}>
          {appRows.map((r) => (
            <Row key={r.title} title={r.title} sub={r.sub} onPress={r.onPress} />
          ))}
        </View>

        {/* Caregiver Access gate */}
        <SectionTitle>Caregiver</SectionTitle>
        <View style={styles.caregiverZone}>
          <Pressable
            onLongPress={openCaregiverConfirm}
            delayLongPress={450}
            style={styles.caregiverRow}
            accessibilityRole="button"
            accessibilityHint="Long press for caregiver access"
          >
            <Text style={styles.lock}>🔒</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.caregiverTitle}>Caregiver Access</Text>
              <Text style={styles.caregiverSub}>Long press, enter passcode, adults only.</Text>
            </View>
            <Text style={styles.chev}>›</Text>
          </Pressable>

          <Text style={styles.microHint}>
            Tip: Long press Caregiver Access to open the caregiver area.
          </Text>
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Confirmation modal (clean UX) */}
      <Modal
        transparent
        animationType="fade"
        visible={cgConfirmOpen}
        onRequestClose={cancelCaregiver}
      >
        <Pressable style={styles.backdrop} onPress={cancelCaregiver}>
          <Pressable style={styles.sheet} onPress={(e: any) => e?.stopPropagation?.()}>
            <Text style={styles.sheetTitle}>Caregiver Area</Text>
            <Text style={styles.sheetSub}>
              This area is for caregivers and other trusted adults. Kids should not use this section.
            </Text>

            <Pressable style={[styles.btn, styles.btnPrimary]} onPress={continueToCaregiverGate}>
              <Text style={styles.btnTxt}>Continue</Text>
            </Pressable>

            <Pressable style={[styles.btn, styles.btnGhost]} onPress={cancelCaregiver}>
              <Text style={[styles.btnTxt, styles.btnGhostTxt]}>Cancel</Text>
            </Pressable>

            <Text style={styles.sheetNote}>
              You can also open caregiver access by long pressing the Yimma mascot on Home.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Passcode gate modal */}
      <Modal transparent animationType="fade" visible={cgGateOpen} onRequestClose={closeGate}>
        <Pressable style={styles.backdrop} onPress={closeGate}>
          <Pressable style={[styles.sheet, { padding: 0 }]} onPress={(e: any) => e?.stopPropagation?.()}>
            <PasscodeGate title="Caregiver Access" passcode={CAREGIVER_PASSCODE}>
              <View style={styles.cgInner}>
                <Text style={styles.cgTitle}>Caregiver Hub</Text>
                <Text style={styles.cgSub}>
                  Caregiver tools live here. Kids Daily stays child safe.
                </Text>

                <View style={{ height: 10 }} />

                <View style={styles.cgCard}>
                  <Row
                    title="Caregiver Hub"
                    sub="Assignments, care plan, clinician tools, and insights."
                    onPress={async () => {
                      await logAIEvent("caregiver_open", "settings.caregiver.hub", {});
                      closeGate();
                      router.push("/caregiver");
                    }}
                  />

                  {__DEV__ ? (
                    <Row
                      title="Developer Tools"
                      sub="Engineering previews and diagnostics."
                      onPress={async () => {
                        await logAIEvent("dev_open", "settings.caregiver.developer_tools", {});
                        closeGate();
                        router.push("/caregiver/developer-tools");
                      }}
                    />
                  ) : null}
                </View>

                <Pressable style={[styles.btn, styles.btnGhost]} onPress={closeGate}>
                  <Text style={[styles.btnTxt, styles.btnGhostTxt]}>Close</Text>
                </Pressable>
              </View>
            </PasscodeGate>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, backgroundColor: "#F9FAFB" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827" },
  sub: { marginTop: 6, fontWeight: "700", color: "#6B7280", marginBottom: 12 },

  sectionTitle: {
    marginTop: 10,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1,
    color: "#6B7280",
    textTransform: "uppercase",
  },

  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 6,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },

  row: {
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowDanger: { backgroundColor: "#FEF2F2" },

  rowTitle: { fontWeight: "900", color: "#111827", fontSize: 14 },
  rowTitleDanger: { color: "#991B1B" },
  rowSub: { marginTop: 2, fontWeight: "700", color: "#6B7280", fontSize: 12 },
  chev: { fontSize: 22, fontWeight: "900", color: "#9CA3AF" },

  caregiverZone: { marginTop: 0 },
  caregiverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "rgba(0,0,0,0.04)",
  },
  lock: { fontSize: 16 },
  caregiverTitle: { fontWeight: "900", color: "#111827" },
  caregiverSub: { marginTop: 2, fontWeight: "700", color: "#6B7280", fontSize: 12 },
  microHint: { marginTop: 8, color: "#9CA3AF", fontWeight: "700", fontSize: 12 },

  // modal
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
  sheetTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  sheetSub: { marginTop: 6, fontWeight: "700", color: "#6B7280", lineHeight: 18 },
  sheetNote: { marginTop: 12, fontWeight: "700", color: "#6B7280", fontSize: 12 },

  btn: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimary: { backgroundColor: "#111827" },
  btnGhost: { backgroundColor: "rgba(0,0,0,0.06)" },
  btnTxt: { fontWeight: "900", color: "#fff" },
  btnGhostTxt: { color: "#111827" },

  // caregiver inner
  cgInner: { padding: 16 },
  cgTitle: { fontSize: 18, fontWeight: "900", color: "#111827" },
  cgSub: { marginTop: 6, fontWeight: "700", color: "#6B7280", lineHeight: 18 },

  cgCard: {
    marginTop: 10,
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 6,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
});
