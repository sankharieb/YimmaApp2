// app/(tabs)/careplan.tsx
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import {
  loadCarePlan,
  newGoalTemplate,
  removeGoal,
  saveCarePlan,
  upsertGoal,
  type CareGoal,
  type CareStep,
} from "@data/careplan";

// ⭐ NEW YIMMA BRAIN EVENT SYSTEM
import { emitEvent } from "@data/events";

// Local overrides for task runner
import AsyncStorage from "@react-native-async-storage/async-storage";
const OV_PREFIX = "yimma.task.override.v1.";

type TaskOverride = {
  title: string;
  steps: { id: string; text: string; hint?: string; durationSec?: number }[];
  reinforcement?: string[];
};

export default function CarePlanScreen() {
  const [plan, setPlan] = useState<{ goals: CareGoal[]; updatedAt: number }>({
    goals: [],
    updatedAt: Date.now(),
  });
  const [editing, setEditing] = useState<CareGoal | null>(null);
  const router = useRouter();

  // ⭐ Track when Care Plan screen is opened
  useEffect(() => {
    emitEvent({
      type: "CAREPLAN_OPENED",
      ts: Date.now(),
    });
  }, []);

  // Load plan
  useEffect(() => {
    (async () => {
      const p = await loadCarePlan();
      setPlan({ goals: p.goals, updatedAt: p.updatedAt });
    })();
  }, []);

  const activeGoals = useMemo(() => plan.goals.filter((g) => g.active), [plan.goals]);
  const archivedGoals = useMemo(() => plan.goals.filter((g) => !g.active), [plan.goals]);

  const startNew = () => setEditing(newGoalTemplate());
  const startEdit = (g: CareGoal) => setEditing({ ...g });

  const saveEdit = async () => {
    if (!editing) return;
    if (!editing.title.trim()) {
      Alert.alert("Title required", "Please enter a goal title.");
      return;
    }

    const cleaned: CareGoal = {
      ...editing,
      steps: editing.steps.map((s) => ({
        ...s,
        text: s.text.trim() || "Step",
        durationSec: s.durationSec ? Math.max(0, Math.round(s.durationSec)) : undefined,
      })),
    };

    const next = await upsertGoal(cleaned);
    setPlan({ goals: next.goals, updatedAt: next.updatedAt });
    setEditing(null);

    // ⭐ Log save
    emitEvent({
      type: "CAREPLAN_SAVE",
      ts: Date.now(),
      goalId: cleaned.id,
    });
  };

  const deleteGoal = (goalId: string) => {
    Alert.alert("Remove goal?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const next = await removeGoal(goalId);
          setPlan({ goals: next.goals, updatedAt: next.updatedAt });

          // ⭐ Log delete
          emitEvent({
            type: "CAREPLAN_DELETE",
            ts: Date.now(),
            goalId,
          });
        },
      },
    ]);
  };

  const toggleActive = async (g: CareGoal) => {
    const updated = { ...g, active: !g.active };
    const next = await upsertGoal(updated);
    setPlan({ goals: next.goals, updatedAt: next.updatedAt });

    // ⭐ Log archive/activate
    emitEvent({
      type: updated.active ? "CAREPLAN_ACTIVATE" : "CAREPLAN_ARCHIVE",
      ts: Date.now(),
      goalId: g.id,
    });
  };

  const sendToTask = async (g: CareGoal) => {
    try {
      const skillId = `goal:${g.id}`;
      const ov: TaskOverride = {
        title: g.title,
        steps: g.steps.map((s) => ({
          id: s.id,
          text: s.text,
          hint: s.successCriteria,
          durationSec: s.durationSec,
        })),
        reinforcement: [
          "Awesome work!",
          "Great job—keep it going!",
          "You’re getting stronger every day!",
        ],
      };

      await AsyncStorage.setItem(OV_PREFIX + skillId, JSON.stringify(ov));

      // ⭐ Log send to task
      emitEvent({
        type: "CAREPLAN_SEND_TO_TASK",
        ts: Date.now(),
        goalId: g.id,
      });

      router.push(`/skill/${encodeURIComponent(skillId)}`);
    } catch (e: any) {
      Alert.alert("Send to Task failed", e?.message ?? "Could not prepare the checklist.");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#fff" }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
        <Text style={styles.title}>Care Plan</Text>
        <Text style={styles.sub}>Define goals together, then Send to Task to run a kid-friendly checklist.</Text>

        <View style={styles.headerRow}>
          <Primary label="New Goal" onPress={startNew} />
          <Ghost
            label="Export JSON"
            onPress={async () => {
              try {
                const full = await loadCarePlan();
                await saveCarePlan(full);

                // ⭐ Log export
                emitEvent({
                  type: "CAREPLAN_EXPORT",
                  ts: Date.now(),
                });

                Alert.alert("Export ready", "Use the Clinician tab to export the full snapshot.");
              } catch (e: any) {
                Alert.alert("Export failed", e?.message ?? "Unable to export.");
              }
            }}
          />
        </View>

        <Card title={`Active Goals (${activeGoals.length})`}>
          {activeGoals.length === 0 ? (
            <Text style={styles.muted}>No active goals yet.</Text>
          ) : (
            <FlatList
              data={activeGoals}
              keyExtractor={(g) => g.id}
              renderItem={({ item }) => (
                <GoalRow
                  g={item}
                  onEdit={() => startEdit(item)}
                  onDelete={() => deleteGoal(item.id)}
                  onToggle={() => toggleActive(item)}
                  onSendToTask={() => sendToTask(item)}
                />
              )}
            />
          )}
        </Card>

        <Card title={`Archived (${archivedGoals.length})`}>
          {archivedGoals.length === 0 ? (
            <Text style={styles.muted}>No archived goals.</Text>
          ) : (
            <FlatList
              data={archivedGoals}
              keyExtractor={(g) => g.id}
              renderItem={({ item }) => (
                <GoalRow
                  g={item}
                  onEdit={() => startEdit(item)}
                  onDelete={() => deleteGoal(item.id)}
                  onToggle={() => toggleActive(item)}
                  onSendToTask={() => sendToTask(item)}
                />
              )}
            />
          )}
        </Card>

        <Text style={styles.footerNote}>
          Last updated: {new Date(plan.updatedAt).toLocaleString()}
        </Text>
      </ScrollView>

      {/* ---------- Editor Modal ---------- */}
      <Modal visible={!!editing} animationType="slide" onRequestClose={() => setEditing(null)}>
        {editing && (
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, backgroundColor: "#fff" }}>
            <Text style={styles.title}>Edit Goal</Text>

            <Label>Title</Label>
            <Input
              value={editing.title}
              onChangeText={(t) => setEditing({ ...editing, title: t })}
              placeholder="e.g., Morning Routine"
            />

            <Label>Area</Label>
            <RowChips
              options={["ADL", "Communication", "Social", "Regulation", "Academics", "Community"]}
              value={editing.area}
              onChange={(v) => setEditing({ ...editing, area: v as any })}
            />

            <Label>Priority</Label>
            <RowChips
              options={["1", "2", "3"]}
              value={String(editing.priority)}
              onChange={(v) => setEditing({ ...editing, priority: Number(v) as 1 | 2 | 3 })}
            />

            <Label>Notes</Label>
            <Input
              multiline
              value={editing.notes ?? ""}
              onChangeText={(t) => setEditing({ ...editing, notes: t })}
              placeholder="Clinician notes / context"
            />

            <Divider />

            <Text style={styles.h2}>Steps</Text>

            {editing.steps.map((s, idx) => (
              <View key={s.id} style={styles.stepCard}>
                <Label>Step {idx + 1} — Text</Label>
                <Input
                  value={s.text}
                  onChangeText={(t) => updateStep(editing, setEditing, s.id, { text: t })}
                  placeholder="Describe the step"
                />

                <Label>Coach Prompt (spoken)</Label>
                <Input
                  value={s.prompt ?? ""}
                  onChangeText={(t) => updateStep(editing, setEditing, s.id, { prompt: t })}
                  placeholder='e.g., "Let’s brush for 2 minutes"'
                />

                <Label>Success Criteria</Label>
                <Input
                  value={s.successCriteria ?? ""}
                  onChangeText={(t) => updateStep(editing, setEditing, s.id, { successCriteria: t })}
                  placeholder="How we know it worked"
                />

                <Label>Suggested Duration (sec)</Label>
                <Input
                  keyboardType="number-pad"
                  value={String(s.durationSec ?? "")}
                  onChangeText={(t) =>
                    updateStep(editing, setEditing, s.id, { durationSec: Number(t) || undefined })
                  }
                  placeholder="e.g., 120"
                />

                <View style={styles.row}>
                  <Ghost label="Delete Step" onPress={() => removeStep(editing, setEditing, s.id)} />
                </View>
              </View>
            ))}

            <View style={{ height: 8 }} />
            <Ghost label="Add Step" onPress={() => addStep(editing, setEditing)} />

            <View style={{ height: 16 }} />
            <View style={styles.headerRow}>
              <Danger label="Cancel" onPress={() => setEditing(null)} />
              <Primary label="Save Goal" onPress={saveEdit} />
            </View>
          </ScrollView>
        )}
      </Modal>
    </View>
  );
}

/* ---------------- step helpers ---------------- */

function addStep(goal: CareGoal, setEditing: (g: CareGoal | null) => void) {
  const step: CareStep = {
    id: `step_${Date.now()}`,
    text: "New step",
    prompt: "",
    successCriteria: "",
    durationSec: 60,
  };
  setEditing({ ...goal, steps: [...goal.steps, step] });
}

function removeStep(goal: CareGoal, setEditing: (g: CareGoal | null) => void, stepId: string) {
  setEditing({ ...goal, steps: goal.steps.filter((s) => s.id !== stepId) });
}

function updateStep(
  goal: CareGoal,
  setEditing: (g: CareGoal | null) => void,
  stepId: string,
  patch: Partial<CareStep>
) {
  setEditing({
    ...goal,
    steps: goal.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
  });
}

/* ---------------- UI Components ---------------- */

function GoalRow({
  g,
  onEdit,
  onDelete,
  onToggle,
  onSendToTask,
}: {
  g: CareGoal;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
  onSendToTask: () => void;
}) {
  return (
    <View style={styles.goalRow}>
      <View style={{ flex: 1 }}>
        <Text style={styles.goalTitle}>{g.title}</Text>
        <Text style={styles.muted}>
          Area: {g.area} · Priority: {g.priority} · Steps: {g.steps.length}{" "}
          {g.active ? "· Active" : "· Archived"}
        </Text>
      </View>
      <Row>
        <Ghost label="Edit" onPress={onEdit} />
        <Ghost label={g.active ? "Archive" : "Activate"} onPress={onToggle} />
        <Primary label="Send to Task" onPress={onSendToTask} />
        <Danger label="Delete" onPress={onDelete} />
      </Row>
    </View>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <View style={{ marginTop: 8 }}>{children}</View>
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>{children}</View>;
}

function Label({ children }: { children: React.ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

function Input(props: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      {...props}
      style={[styles.input, props.multiline && { height: 90, textAlignVertical: "top" }]}
      placeholderTextColor="#9CA3AF"
    />
  );
}

function Divider() {
  return <View style={{ height: 1, backgroundColor: "#E5E7EB", marginVertical: 14 }} />;
}

function Primary({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, styles.primary]}>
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

function Danger({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.btn, styles.danger]}>
      <Text style={[styles.btnTxt, { color: "#fff" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

/* ---------------- styles ---------------- */

const styles = StyleSheet.create({
  title: { fontSize: 22, fontWeight: "900", color: "#111827" },
  sub: { color: "#6b7280", marginTop: 4 },

  headerRow: { flexDirection: "row", gap: 10, marginTop: 12 },

  card: {
    marginTop: 14,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    padding: 14,
  },
  cardTitle: { fontSize: 16, fontWeight: "900", color: "#111827" },

  goalRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  goalTitle: { fontWeight: "900", color: "#111827", fontSize: 16 },

  label: { fontWeight: "900", color: "#111827", marginTop: 12, marginBottom: 4 },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: "#111827",
    fontWeight: "700",
  },

  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10 },
  btnTxt: { fontWeight: "900" },
  primary: { backgroundColor: "#2563eb" },
  danger: { backgroundColor: "#ef4444" },
  ghost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#E5E7EB" },
  ghostTxt: { color: "#111827" },

  muted: { color: "#6b7280" },
  h2: { fontSize: 18, fontWeight: "900", color: "#111827", marginTop: 6 },

  footerNote: { color: "#6b7280", marginTop: 16, textAlign: "center" },
  stepCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
  },
});










