// app/(tabs)/lifeskills.tsx
import { useFocusEffect, useRoute } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from "react-native";
import { getWeeklyReps, loadSkills } from "../../ai/recommender";

type Skill = { id: string; name: string; area?: string };

export default function LifeSkillsScreen() {
  const router = useRouter();
  const route = useRoute() as any;
  const focusId: string | undefined = route?.params?.focus;

  const [skills, setSkills] = useState<Skill[]>([]);
  const [weeklyReps, setWeeklyReps] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [whyOpen, setWhyOpen] = useState(false);

  const rowRefs = useRef<Record<string, any>>({});
  const scrollRef = useRef<ScrollView | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  const loadAll = async () => {
    const loadedSkills = await loadSkills();
    const reps = (await getWeeklyReps()) || {};
    setSkills((loadedSkills as Skill[]) ?? []);
    setWeeklyReps(reps);
  };

  useEffect(() => {
    (async () => {
      try { await loadAll(); } finally { setLoading(false); }
    })();
  }, []);

  useFocusEffect(
    useCallback(() => {
      (async () => { try { await loadAll(); } catch {} })();
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try { await loadAll(); } finally { setRefreshing(false); }
  }, []);

  const recommended = useMemo(() => {
    if (!skills.length) return null;
    return [...skills].sort(
      (a, b) => (weeklyReps[a.id] ?? 0) - (weeklyReps[b.id] ?? 0)
    )[0];
  }, [skills, weeklyReps]);

  const totalReps = useMemo(
    () => Object.values(weeklyReps).reduce((s, n) => s + (typeof n === "number" ? n : 0), 0),
    [weeklyReps]
  );

 useEffect(() => {
  if (!focusId) return;

  const t = setTimeout(() => {
    // ✅ This is where you add the measure/scroll logic:
    rowRefs.current[focusId]?.measure?.((_x, _y, _w, _h, _px, py) => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, (py ?? 0) - 80),
        animated: true,
      });
    });

    AccessibilityInfo.announceForAccessibility?.("Focused skill");
    setFlashId(focusId);
    setTimeout(() => setFlashId(null), 2500);
  }, 250);

  return () => clearTimeout(t);
}, [focusId, skills.length]);


  const whyText = recommended
    ? `We suggest ${recommended.name} because it has the fewest reps this week (${weeklyReps[recommended.id] ?? 0}).`
    : "Suggestions appear once you add skills.";

  return (
    <>
      <ScrollView
        ref={(r) => (scrollRef.current = r)}
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={styles.title}>Life Skills Coach</Text>
        <Text style={styles.sub}>Yimma suggests the next small win—based on recent practice.</Text>

        {recommended && (
          <View style={styles.recoBlock}>
            <Text style={styles.recoLabel}>Yimma suggests today</Text>
            <Text style={styles.recoTitle}>{recommended.name}</Text>
            {!!recommended.area && <Text style={styles.recoArea}>{recommended.area}</Text>}

            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
              <Text style={styles.recoHint}>{weeklyReps[recommended.id] ?? 0} reps this week.</Text>
              <TouchableOpacity onPress={() => setWhyOpen(true)} style={styles.chip}>
                <Text style={styles.chipTxt}>Why this?</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.recoBtn}
              onPress={() => router.push({ pathname: "/skill/[id]", params: { id: recommended.id } } as any)}
            >
              <Text style={styles.recoBtnTxt}>Start This Skill</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total reps this week</Text>
            <Text style={styles.statValue}>{totalReps}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>All Skills</Text>
        {skills.map((s) => {
          const isFlash = flashId === s.id;
          return (
            <TouchableOpacity
              key={s.id}
              ref={(v) => (rowRefs.current[s.id] = v)}
              style={[styles.skillRow, isFlash && styles.skillRowFlash]}
              onPress={() => router.push({ pathname: "/skill/[id]", params: { id: s.id } } as any)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.skillName}>{s.name}</Text>
                {!!s.area && <Text style={styles.skillArea}>{s.area}</Text>}
              </View>
              <View style={styles.skillRepsPill}>
                <Text style={styles.skillRepsTxt}>{weeklyReps[s.id] ?? 0} this week</Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <View style={{ height: 24 }} />
      </ScrollView>

      <Modal visible={whyOpen} transparent animationType="fade" onRequestClose={() => setWhyOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setWhyOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Why this suggestion?</Text>
            <Text style={styles.sheetBody}>{whyText}</Text>
            <TouchableOpacity onPress={() => setWhyOpen(false)} style={styles.sheetBtn}>
              <Text style={styles.sheetBtnTxt}>Got it</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  container: { padding: 16, backgroundColor: "#f9fafb" },
  title: { fontSize: 24, fontWeight: "900", color: "#111827", marginBottom: 4 },
  sub: { color: "#6b7280", marginBottom: 14, fontWeight: "600" },

  recoBlock: { backgroundColor: "#eef2ff", borderRadius: 16, padding: 16, marginBottom: 16, borderWidth: 1, borderColor: "#e5e7eb" },
  recoLabel: { fontSize: 12, fontWeight: "800", textTransform: "uppercase", color: "#4f46e5", marginBottom: 4 },
  recoTitle: { fontSize: 20, fontWeight: "900", color: "#111827" },
  recoArea: { color: "#6b7280", marginTop: 2, fontWeight: "600" },
  recoHint: { color: "#374151" },
  chip: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#e0e7ff" },
  chipTxt: { color: "#4338ca", fontWeight: "900", fontSize: 12 },
  recoBtn: { marginTop: 12, backgroundColor: "#4f46e5", paddingVertical: 10, borderRadius: 999, alignItems: "center" },
  recoBtnTxt: { color: "#ffffff", fontWeight: "900" },

  statsRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  statCard: { flex: 1, backgroundColor: "#ffffff", borderRadius: 12, padding: 12, borderWidth: 1, borderColor: "#e5e7eb" },
  statLabel: { fontSize: 12, color: "#6b7280", fontWeight: "700", textTransform: "uppercase" },
  statValue: { fontSize: 20, fontWeight: "900", color: "#111827", marginTop: 4 },

  sectionTitle: { marginTop: 8, marginBottom: 6, fontSize: 16, fontWeight: "900", color: "#111827" },

  skillRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#ffffff", borderRadius: 12,
    paddingVertical: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: "#e5e7eb", marginBottom: 8,
  },
  skillRowFlash: { borderColor: "#4f46e5", backgroundColor: "#eef2ff" },

  skillName: { fontSize: 16, fontWeight: "800", color: "#111827" },
  skillArea: { color: "#6b7280", marginTop: 2 },
  skillRepsPill: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, backgroundColor: "#eff6ff" },
  skillRepsTxt: { color: "#1d4ed8", fontWeight: "800", fontSize: 12 },

  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center", padding: 20 },
  sheet: { width: "100%", backgroundColor: "#fff", borderRadius: 16, padding: 16 },
  sheetTitle: { fontSize: 18, fontWeight: "900", color: "#111827", marginBottom: 8 },
  sheetBody: { color: "#374151", marginBottom: 12 },
  sheetBtn: { backgroundColor: "#111827", paddingVertical: 10, borderRadius: 12, alignItems: "center" },
  sheetBtnTxt: { color: "#fff", fontWeight: "900" },
});
