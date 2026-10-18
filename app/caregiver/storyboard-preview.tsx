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
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import {
  approveStoryboardLibraryItem,
  loadStoryboardLibrary,
  upsertStoryboardLibraryItem,
} from "../../data/storyboardLibrary";
import type { Mission } from "../../types/mission-brain";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function StoryboardPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [savedStoryboards, setSavedStoryboards] = useState<Storyboard[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);
  const approvedStoryboards = useMemo(
    () => savedStoryboards.filter((item) => item.reuseStatus === "approved"),
    [savedStoryboards]
  );
  const draftStoryboards = useMemo(
    () => savedStoryboards.filter((item) => item.reuseStatus !== "approved"),
    [savedStoryboards]
  );

  const refreshSavedStoryboards = useCallback(async () => {
    try {
      const next = await loadStoryboardLibrary();
      setSavedStoryboards(next);
    } catch {
      setStatusMessage("Saved storyboards could not be loaded right now.");
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSavedStoryboards();
    }, [refreshSavedStoryboards])
  );

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setStoryboard(null);
      setStatusMessage(result.reason);
      return;
    }

    setMission(result.mission);
    setStoryboard(generateStoryboardFromMission(result.mission));
    setStatusMessage(`Generated storyboard from ${result.mission.title}.`);
  };

  const saveStoryboard = async (reuseStatus: "draft" | "approved") => {
    if (!storyboard) return;

    setIsSaving(true);
    try {
      const nextStoryboard: Storyboard = {
        ...storyboard,
        reuseStatus,
      };

      const nextLibrary =
        reuseStatus === "approved"
          ? await approveStoryboardLibraryItem(nextStoryboard)
          : await upsertStoryboardLibraryItem(nextStoryboard);

      setSavedStoryboards(nextLibrary);
      setStoryboard(nextStoryboard);
      setStatusMessage(
        reuseStatus === "approved"
          ? "Storyboard approved and saved. It now appears in Approved Storyboards."
          : "Storyboard draft saved. It now appears in Saved Storyboards."
      );
    } catch {
      Alert.alert("Save failed", "Yimma could not save this storyboard right now.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Storyboard Preview</Text>
        <Text style={styles.sub}>
          Mission in. Educational storyboard scenes out.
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
          onPress={generatePreview}
          disabled={!requestText.trim()}
        >
          <Text style={styles.primaryButtonText}>Generate Storyboard</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.savedHeaderRow}>
          <Text style={styles.sectionTitle}>Saved Storyboards</Text>
          <Pressable
            style={[styles.refreshButton, isLoadingSaved && styles.buttonDisabled]}
            onPress={refreshSavedStoryboards}
            disabled={isLoadingSaved}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingSaved ? "Loading..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.metaLine}>
          Approved: {approvedStoryboards.length} | Drafts: {draftStoryboards.length}
        </Text>

        {!savedStoryboards.length ? (
          <Text style={styles.bodyText}>
            No saved storyboards yet. Save a draft or approve a storyboard to verify persistence.
          </Text>
        ) : (
          savedStoryboards.map((item) => (
            <View key={item.id} style={styles.savedCard}>
              <View style={styles.savedTopRow}>
                <Text style={styles.savedTitle}>{item.title}</Text>
                <View
                  style={[
                    styles.statusPill,
                    item.reuseStatus === "approved"
                      ? styles.statusPillApproved
                      : styles.statusPillDraft,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      item.reuseStatus === "approved"
                        ? styles.statusPillTextApproved
                        : styles.statusPillTextDraft,
                    ]}
                  >
                    {item.reuseStatus === "approved" ? "Approved" : "Draft"}
                  </Text>
                </View>
              </View>
              <Text style={styles.sceneLine}>Mission ID: {item.missionId}</Text>
              <Text style={styles.sceneLine}>Environment: {item.environment}</Text>
              <Text style={styles.sceneLine}>Scenes: {item.scenes.length}</Text>
            </View>
          ))
        )}
      </View>

      {mission ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Mission Summary</Text>
          <Text style={styles.metaLine}>Title: {mission.title}</Text>
          <Text style={styles.metaLine}>Objective: {mission.objective}</Text>
          <Text style={styles.metaLine}>Environment: {mission.environment}</Text>
          <Text style={styles.metaLine}>
            Required items: {mission.requiredItems.join(", ")}
          </Text>
          <Text style={styles.metaLine}>Steps: {mission.steps.length}</Text>
        </View>
      ) : null}

      {storyboard ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Storyboard Summary</Text>
          <Text style={styles.metaLine}>Title: {storyboard.title}</Text>
          <Text style={styles.metaLine}>Mission ID: {storyboard.missionId}</Text>
          <Text style={styles.metaLine}>Environment: {storyboard.environment}</Text>
          <Text style={styles.metaLine}>Scenes: {storyboard.scenes.length}</Text>
          <Text style={styles.metaLine}>
            Save status: {storyboard.reuseStatus === "approved" ? "Approved" : "Draft"}
          </Text>

          <View style={styles.actionRow}>
            <Pressable
              style={[styles.secondaryButton, isSaving && styles.buttonDisabled]}
              onPress={() => saveStoryboard("draft")}
              disabled={isSaving}
            >
              <Text style={styles.secondaryButtonText}>Save Draft</Text>
            </Pressable>

            <Pressable
              style={[styles.primaryButton, isSaving && styles.buttonDisabled, styles.actionButton]}
              onPress={() => saveStoryboard("approved")}
              disabled={isSaving}
            >
              <Text style={styles.primaryButtonText}>Approve Storyboard</Text>
            </Pressable>
          </View>

          <Text style={styles.subsectionLabel}>Ordered Scenes</Text>
          {storyboard.scenes.map((scene) => (
            <View key={scene.id} style={styles.sceneCard}>
              <Text style={styles.sceneTitle}>{scene.sceneTitle}</Text>
              <Text style={styles.sceneLine}>Environment: {scene.environment}</Text>
              <Text style={styles.sceneLine}>Mascot action: {scene.mascotAction}</Text>
              <Text style={styles.sceneLine}>Child focus: {scene.childFocus}</Text>
              <Text style={styles.sceneLine}>Teaching goal: {scene.teachingGoal}</Text>
              <Text style={styles.sceneLine}>Visual cue: {scene.visualCue}</Text>
              <Text style={styles.sceneLine}>Reinforcement: {scene.reinforcement}</Text>
            </View>
          ))}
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
  headerCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#BAE6FD",
    padding: 18,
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
  buttonDisabled: {
    opacity: 0.55,
  },
  statusText: {
    marginTop: 10,
    color: "#0C4A6E",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#E0F2FE",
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
  sceneCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  sceneTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  sceneLine: {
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
  savedCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  savedTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  savedTitle: {
    flex: 1,
    color: "#111827",
    fontWeight: "900",
    fontSize: 15,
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
