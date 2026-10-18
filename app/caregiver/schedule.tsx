import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { loadRoutines, type Routine } from "../../ai/routinesStore";
import {
  deleteMissionSchedule,
  loadMissionSchedules,
  syncScheduledMissionsForToday,
  upsertMissionSchedule,
  type MissionSchedule,
  type MissionScheduleAppKey,
} from "../../domain/missionScheduler";

const DAY_OPTIONS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

const APP_OPTIONS: Array<{ value: MissionScheduleAppKey; label: string }> = [
  { value: "youtube", label: "YouTube" },
  { value: "roblox", label: "Roblox" },
  { value: "spotify", label: "Spotify" },
  { value: "calm_music", label: "Calm Music" },
];

function formatDays(days: number[]) {
  const labels = DAY_OPTIONS.filter((item) => days.includes(item.value)).map((item) => item.label);
  return labels.length ? labels.join(" • ") : "No days";
}

function formatAppLabels(appKeys: MissionScheduleAppKey[]) {
  const labels = APP_OPTIONS.filter((item) => appKeys.includes(item.value)).map((item) => item.label);
  return labels.length ? labels.join(", ") : "No apps";
}

function normalizeTimeInput(value: string) {
  const digits = value.replace(/[^\d]/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export default function CaregiverScheduleScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [schedules, setSchedules] = useState<MissionSchedule[]>([]);

  const [title, setTitle] = useState("");
  const [routineId, setRoutineId] = useState("");
  const [startTime, setStartTime] = useState("08:00");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);
  const [unlockEnabled, setUnlockEnabled] = useState(false);
  const [unlockMinutes, setUnlockMinutes] = useState("10");
  const [unlockApps, setUnlockApps] = useState<MissionScheduleAppKey[]>(["youtube"]);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);

  const resetForm = useCallback((routineList: Routine[] = routines) => {
    const firstRoutine = routineList[0] ?? null;
    setEditingScheduleId(null);
    setTitle(firstRoutine ? `${firstRoutine.name} time` : "");
    setRoutineId(firstRoutine?.id ?? "");
    setStartTime("08:00");
    setDaysOfWeek([1, 2, 3, 4, 5]);
    setUnlockEnabled(false);
    setUnlockMinutes("10");
    setUnlockApps(["youtube"]);
  }, [routines]);

  const hydrateForm = useCallback((schedule: MissionSchedule) => {
    setEditingScheduleId(schedule.id);
    setTitle(schedule.title);
    setRoutineId(schedule.routineId);
    setStartTime(schedule.startTime);
    setDaysOfWeek(schedule.daysOfWeek);
    setUnlockEnabled(schedule.appUnlock.enabled);
    setUnlockMinutes(String(schedule.appUnlock.minutes || 10));
    setUnlockApps(schedule.appUnlock.appKeys.length ? schedule.appUnlock.appKeys : ["youtube"]);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [routineList, scheduleList] = await Promise.all([
        loadRoutines(),
        loadMissionSchedules(),
      ]);
      setRoutines(routineList);
      setSchedules(scheduleList);
      if (!editingScheduleId && !routineId && routineList[0]) {
        setRoutineId(routineList[0].id);
        setTitle((current) => current.trim() || `${routineList[0].name} time`);
      }
    } finally {
      setLoading(false);
    }
  }, [editingScheduleId, routineId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const selectedRoutine = useMemo(
    () => routines.find((routine) => routine.id === routineId) ?? null,
    [routines, routineId]
  );

  const onToggleDay = (day: number) => {
    setDaysOfWeek((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b)
    );
  };

  const onToggleApp = (appKey: MissionScheduleAppKey) => {
    setUnlockApps((current) =>
      current.includes(appKey)
        ? current.filter((value) => value !== appKey)
        : [...current, appKey]
    );
  };

  const onSaveSchedule = async () => {
    if (!selectedRoutine) {
      Alert.alert("Choose a routine", "Pick a routine first so Yimma knows what to schedule.");
      return;
    }

    if (daysOfWeek.length === 0) {
      Alert.alert("Choose days", "Select at least one day for this mission schedule.");
      return;
    }

    if (unlockEnabled && unlockApps.length === 0) {
      Alert.alert("Choose apps", "Pick at least one trusted app to unlock after the mission.");
      return;
    }

    setSaving(true);
    try {
      const existingSchedule = schedules.find((schedule) => schedule.id === editingScheduleId) ?? null;
      const nextSchedules = await upsertMissionSchedule({
        id: existingSchedule?.id ?? `sched_${Date.now()}`,
        title: title.trim() || `${selectedRoutine.name} time`,
        routineId: selectedRoutine.id,
        routineName: selectedRoutine.name,
        daysOfWeek,
        startTime,
        autoAssign: true,
        createdAt: existingSchedule?.createdAt,
        appUnlock: {
          enabled: unlockEnabled,
          appKeys: unlockApps,
          minutes: Math.max(1, Math.min(120, Number(unlockMinutes) || 10)),
        },
      });
      setSchedules(nextSchedules);
      await syncScheduledMissionsForToday();
      Alert.alert(
        existingSchedule ? "Updated" : "Saved",
        existingSchedule
          ? "The mission schedule was updated and Kids Daily has been refreshed."
          : "The mission schedule is ready. Kids Daily will now seed today's matching missions."
      );
      resetForm(routines);
    } finally {
      setSaving(false);
    }
  };

  const onDeleteSchedule = async (schedule: MissionSchedule) => {
    const next = await deleteMissionSchedule(schedule.id);
    setSchedules(next);
    await syncScheduledMissionsForToday();
    if (editingScheduleId === schedule.id) {
      resetForm(routines);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Mission Scheduler</Text>
          <Text style={styles.sub}>
            Plan when missions should land during the day so Kids Daily feels timely, structured, and real.
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editingScheduleId ? "Edit Schedule" : "Create Schedule"}</Text>
        <Text style={styles.helper}>
          Caregivers can shape when Yimma steps in, and what trusted app access opens right after a finished mission.
        </Text>

        <Text style={styles.label}>Schedule title</Text>
        <TextInput
          style={styles.input}
          placeholder="Morning routine time"
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Routine</Text>
        <View style={styles.optionGrid}>
          {routines.map((routine) => {
            const selected = routine.id === routineId;
            return (
              <Pressable
                key={routine.id}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => {
                  setRoutineId(routine.id);
                  if (!title.trim() || !editingScheduleId) setTitle(`${routine.name} time`);
                }}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {routine.name}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {routine.steps.length} steps
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Start time</Text>
        <TextInput
          style={styles.input}
          value={startTime}
          onChangeText={(text) => setStartTime(normalizeTimeInput(text))}
          placeholder="08:00"
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Days</Text>
        <View style={styles.chipWrap}>
          {DAY_OPTIONS.map((day) => {
            const selected = daysOfWeek.includes(day.value);
            return (
              <Pressable
                key={day.value}
                style={[styles.chip, selected && styles.chipOn]}
                onPress={() => onToggleDay(day.value)}
              >
                <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                  {day.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Earned app access</Text>
        <View style={styles.chipWrap}>
          <Pressable
            style={[styles.chip, unlockEnabled && styles.chipOn]}
            onPress={() => setUnlockEnabled((value) => !value)}
          >
            <Text style={[styles.chipText, unlockEnabled && styles.chipTextOn]}>
              {unlockEnabled ? "Enabled" : "Off for now"}
            </Text>
          </Pressable>
        </View>

        {unlockEnabled ? (
          <>
            <Text style={styles.label}>Unlock duration (minutes)</Text>
            <TextInput
              style={styles.input}
              value={unlockMinutes}
              onChangeText={setUnlockMinutes}
              keyboardType="number-pad"
              placeholder="10"
            />

            <Text style={styles.label}>Allowed apps after completion</Text>
            <View style={styles.chipWrap}>
              {APP_OPTIONS.map((app) => {
                const selected = unlockApps.includes(app.value);
                return (
                  <Pressable
                    key={app.value}
                    style={[styles.chip, selected && styles.chipOn]}
                    onPress={() => onToggleApp(app.value)}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextOn]}>
                      {app.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        <Pressable style={styles.primaryBtn} onPress={onSaveSchedule} disabled={saving || loading}>
          <Text style={styles.primaryBtnText}>
            {saving ? "Saving..." : editingScheduleId ? "Update schedule" : "Save schedule"}
          </Text>
        </Pressable>

        {editingScheduleId ? (
          <Pressable style={styles.cancelBtn} onPress={() => resetForm(routines)} disabled={saving}>
            <Text style={styles.cancelBtnText}>Cancel editing</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Scheduled Mission Windows</Text>
        <Text style={styles.helper}>
          These windows tell Yimma when a mission should appear in Kids Daily and what can unlock after it.
        </Text>

        {loading ? (
          <Text style={styles.empty}>Loading schedules...</Text>
        ) : schedules.length === 0 ? (
          <Text style={styles.empty}>No schedules yet. Create the first one above.</Text>
        ) : (
          <View style={{ gap: 10 }}>
            {schedules.map((schedule) => (
              <View key={schedule.id} style={styles.scheduleCard}>
                <View style={styles.scheduleTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.scheduleTitle}>{schedule.title}</Text>
                    <Text style={styles.scheduleSub}>
                      {schedule.routineName} • {schedule.startTime} • {formatDays(schedule.daysOfWeek)}
                    </Text>
                    <Text style={styles.scheduleMeta}>
                      {schedule.appUnlock.enabled
                        ? `Unlocks ${formatAppLabels(schedule.appUnlock.appKeys)} for ${schedule.appUnlock.minutes} min`
                        : "App access not set yet"}
                    </Text>
                  </View>
                  <View style={styles.scheduleActions}>
                    <Pressable style={styles.editBtn} onPress={() => hydrateForm(schedule)}>
                      <Text style={styles.editBtnText}>Edit</Text>
                    </Pressable>
                    <Pressable style={styles.deleteBtn} onPress={() => onDeleteSchedule(schedule)}>
                      <Text style={styles.deleteBtnText}>Delete</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}
      </View>

      <Pressable style={styles.secondaryBtn} onPress={() => router.back()}>
        <Text style={styles.secondaryBtnText}>Back to Caregiver</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    backgroundColor: "#F9FAFB",
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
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
    lineHeight: 18,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 14,
    gap: 10,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
  },
  helper: {
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 18,
  },
  label: {
    marginTop: 4,
    color: "#374151",
    fontWeight: "800",
  },
  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#F9FAFB",
  },
  optionGrid: {
    gap: 8,
  },
  optionCard: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 14,
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  optionCardOn: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  optionTitle: {
    fontWeight: "900",
    color: "#111827",
  },
  optionTitleOn: {
    color: "#FFFFFF",
  },
  optionSub: {
    marginTop: 4,
    color: "#6B7280",
    fontWeight: "700",
  },
  optionSubOn: {
    color: "#D1D5DB",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
  },
  chipOn: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  chipText: {
    color: "#374151",
    fontWeight: "800",
  },
  chipTextOn: {
    color: "#FFFFFF",
  },
  primaryBtn: {
    marginTop: 8,
    backgroundColor: "#111827",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  cancelBtn: {
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#FFFFFF",
  },
  cancelBtnText: {
    color: "#111827",
    fontWeight: "900",
  },
  empty: {
    color: "#6B7280",
    fontWeight: "700",
  },
  scheduleCard: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#F9FAFB",
  },
  scheduleTop: {
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  scheduleTitle: {
    fontWeight: "900",
    color: "#111827",
  },
  scheduleSub: {
    marginTop: 4,
    color: "#4B5563",
    fontWeight: "700",
  },
  scheduleMeta: {
    marginTop: 4,
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
  },
  scheduleActions: {
    gap: 8,
  },
  editBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#DBEAFE",
  },
  editBtnText: {
    color: "#1D4ED8",
    fontWeight: "900",
  },
  deleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: "#FEE2E2",
  },
  deleteBtnText: {
    color: "#991B1B",
    fontWeight: "900",
  },
  secondaryBtn: {
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  secondaryBtnText: {
    color: "#111827",
    fontWeight: "900",
  },
});
