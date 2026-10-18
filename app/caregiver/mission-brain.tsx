import { useFocusEffect } from "@react-navigation/native";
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

import { generateMissionFromRequest } from "../../ai/missionBrain";
import YimmaMascot from "../../components/ui/YimmaMascot";
import {
  loadMissionLibrary,
  approveMissionLibraryMission,
  upsertMissionLibraryMission,
} from "../../data/missionLibrary";
import type { Mission } from "../../types/mission-brain";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function MissionBrainScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [generatedMission, setGeneratedMission] = useState<Mission | null>(null);
  const [savedMissions, setSavedMissions] = useState<Mission[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);

  const stepCount = useMemo(
    () => generatedMission?.steps.length ?? 0,
    [generatedMission]
  );
  const approvedMissions = useMemo(
    () => savedMissions.filter((mission) => mission.reuseStatus === "approved"),
    [savedMissions]
  );
  const draftMissions = useMemo(
    () => savedMissions.filter((mission) => mission.reuseStatus === "draft"),
    [savedMissions]
  );

  const refreshSavedMissions = useCallback(async () => {
    try {
      const missions = await loadMissionLibrary();
      setSavedMissions(missions);
    } catch {
      setStatusMessage("Saved missions could not be loaded right now.");
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
    refreshSavedMissions();
    }, [refreshSavedMissions])
  );

  const onGenerateMission = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setGeneratedMission(null);
      setStatusMessage(result.reason);
      return;
    }

    setGeneratedMission(result.mission);
    setStatusMessage(`Generated ${result.mission.title} using the ${result.intent.skill} template.`);
  };

  const saveMission = async (reuseStatus: Mission["reuseStatus"]) => {
    if (!generatedMission) return;

    setIsSaving(true);
    try {
      const mission =
        reuseStatus === "approved"
          ? { ...generatedMission, reuseStatus: "approved" as const }
          : { ...generatedMission, reuseStatus: "draft" as const };

      let nextLibrary: Mission[] = [];

      if (reuseStatus === "approved") {
        nextLibrary = await approveMissionLibraryMission(mission);
        setStatusMessage("Mission approved and saved. It now appears in Approved Missions.");
      } else {
        nextLibrary = await upsertMissionLibraryMission(mission);
        setStatusMessage("Mission draft saved. It now appears in Saved Missions.");
      }

      setGeneratedMission(mission);
      setSavedMissions(nextLibrary);
    } catch {
      Alert.alert("Save failed", "Yimma could not save this mission right now.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <YimmaMascot pose="idle" size={120} />
        <Text style={styles.title}>Mission Brain</Text>
        <Text style={styles.sub}>
          Caregiver request in. Structured autism-friendly mission out.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Mission request</Text>
        <TextInput
          value={requestText}
          onChangeText={setRequestText}
          placeholder="Teach my child how to brush hair."
          placeholderTextColor="#9CA3AF"
          multiline
          style={styles.input}
        />

        <Pressable
          style={[styles.primaryButton, !requestText.trim() && styles.buttonDisabled]}
          onPress={onGenerateMission}
          disabled={!requestText.trim()}
        >
          <Text style={styles.primaryButtonText}>Generate Mission</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.savedHeaderRow}>
          <Text style={styles.sectionTitle}>Saved Missions</Text>
          <Pressable
            style={[styles.refreshButton, isLoadingSaved && styles.buttonDisabled]}
            onPress={refreshSavedMissions}
            disabled={isLoadingSaved}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingSaved ? "Loading..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.metaLine}>
          Approved: {approvedMissions.length} | Drafts: {draftMissions.length}
        </Text>

        {!savedMissions.length ? (
          <Text style={styles.bodyText}>
            No saved missions yet. Save a draft or approve a mission to verify AsyncStorage persistence.
          </Text>
        ) : (
          savedMissions.map((mission) => (
            <View key={mission.id} style={styles.savedMissionCard}>
              <View style={styles.savedMissionTopRow}>
                <Text style={styles.savedMissionTitle}>{mission.title}</Text>
                <View
                  style={[
                    styles.statusPill,
                    mission.reuseStatus === "approved"
                      ? styles.statusPillApproved
                      : styles.statusPillDraft,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      mission.reuseStatus === "approved"
                        ? styles.statusPillTextApproved
                        : styles.statusPillTextDraft,
                    ]}
                  >
                    {mission.reuseStatus === "approved" ? "Approved" : "Draft"}
                  </Text>
                </View>
              </View>
              <Text style={styles.savedMissionMeta}>Skill: {mission.skill}</Text>
              <Text style={styles.savedMissionMeta}>Objective: {mission.objective}</Text>
              <Text style={styles.savedMissionMeta}>Steps: {mission.steps.length}</Text>
            </View>
          ))
        )}
      </View>

      {generatedMission ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{generatedMission.title}</Text>
          <Text style={styles.metaLine}>
            Save status: {generatedMission.reuseStatus === "approved" ? "Approved" : "Draft"}
          </Text>
          <Text style={styles.metaLine}>Skill: {generatedMission.skill}</Text>
          <Text style={styles.metaLine}>Objective: {generatedMission.objective}</Text>
          <Text style={styles.metaLine}>Environment: {generatedMission.environment}</Text>
          <Text style={styles.metaLine}>
            Required items: {generatedMission.requiredItems.join(", ")}
          </Text>
          <Text style={styles.metaLine}>
            Age range: {generatedMission.ageRange} | Sensory: {generatedMission.sensoryLevel}
          </Text>
          <Text style={styles.metaLine}>
            Communication: {generatedMission.communicationLevel}
          </Text>
          <Text style={styles.metaLine}>Steps: {stepCount}</Text>

          <Text style={styles.subsectionLabel}>Repetition guidance</Text>
          <Text style={styles.bodyText}>{generatedMission.repetitionGuidance}</Text>

          <Text style={styles.subsectionLabel}>Sensory notes</Text>
          {generatedMission.sensoryNotes.map((note, index) => (
            <Text key={`${note}_${index}`} style={styles.listLine}>
              - {note}
            </Text>
          ))}

          <Text style={styles.subsectionLabel}>Caregiver coaching note</Text>
          <Text style={styles.bodyText}>{generatedMission.caregiverNote}</Text>

          <Text style={styles.subsectionLabel}>Teaching sequence</Text>
          {generatedMission.steps.map((step) => (
            <View key={step.id} style={styles.stepCard}>
              <Text style={styles.stepTitle}>
                {step.order}. {step.instruction}
              </Text>
              <Text style={styles.stepLine}>Mascot: {step.mascotAction}</Text>
              <Text style={styles.stepLine}>Child: {step.childAction}</Text>
              <Text style={styles.stepLine}>Visual cue: {step.visualCue}</Text>
              <Text style={styles.stepLine}>Encouragement: {step.encouragement}</Text>
              <Text style={styles.stepLine}>Completion check: {step.completionCheck}</Text>
              <Text style={styles.stepLine}>Repeat count: {step.repeatCount}</Text>
            </View>
          ))}

          <View style={styles.actionRow}>
            <Pressable
              style={[styles.secondaryButton, isSaving && styles.buttonDisabled]}
              onPress={() => saveMission("draft")}
              disabled={isSaving}
            >
              <Text style={styles.secondaryButtonText}>Save Draft</Text>
            </Pressable>

            <Pressable
              style={[styles.primaryButton, isSaving && styles.buttonDisabled, styles.actionButton]}
              onPress={() => saveMission("approved")}
              disabled={isSaving}
            >
              <Text style={styles.primaryButtonText}>Approve Mission</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  heroCard: {
    backgroundColor: "#FFF7ED",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FED7AA",
    padding: 18,
    alignItems: "center",
  },
  title: {
    marginTop: 8,
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    textAlign: "center",
    lineHeight: 18,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: "900",
    color: "#374151",
    marginBottom: 8,
  },
  input: {
    minHeight: 90,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: "#111827",
    fontWeight: "700",
    textAlignVertical: "top",
    backgroundColor: "#FFFFFF",
  },
  primaryButton: {
    marginTop: 12,
    backgroundColor: "#111827",
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  secondaryButton: {
    marginTop: 12,
    backgroundColor: "#F3F4F6",
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: "center",
    flex: 1,
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "900",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  statusText: {
    marginTop: 10,
    color: "#065F46",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#ECFDF5",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "900",
    color: "#111827",
  },
  metaLine: {
    marginTop: 8,
    color: "#374151",
    fontWeight: "700",
    lineHeight: 18,
  },
  subsectionLabel: {
    marginTop: 14,
    color: "#111827",
    fontWeight: "900",
    fontSize: 13,
  },
  bodyText: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  listLine: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  stepCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  stepTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  stepLine: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },
  actionButton: {
    flex: 1,
  },
  savedHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  refreshButton: {
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  refreshButtonText: {
    color: "#111827",
    fontWeight: "800",
  },
  savedMissionCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  savedMissionTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  savedMissionTitle: {
    flex: 1,
    color: "#111827",
    fontWeight: "900",
    fontSize: 15,
  },
  savedMissionMeta: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
  },
  statusPillDraft: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
  },
  statusPillApproved: {
    backgroundColor: "#ECFDF5",
    borderColor: "#86EFAC",
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "900",
  },
  statusPillTextDraft: {
    color: "#1D4ED8",
  },
  statusPillTextApproved: {
    color: "#047857",
  },
});
