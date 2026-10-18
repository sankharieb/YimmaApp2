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
import { generateMediaBlueprintFromSceneScript } from "../../ai/mediaBlueprintEngine";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import {
  approveMediaBlueprintLibraryItem,
  loadMediaBlueprintLibrary,
  upsertMediaBlueprintLibraryItem,
} from "../../data/mediaBlueprintLibrary";
import type { Mission } from "../../types/mission-brain";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function MediaBlueprintPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [sceneScript, setSceneScript] = useState<SceneScript | null>(null);
  const [mediaBlueprint, setMediaBlueprint] = useState<MediaBlueprint | null>(null);
  const [savedMediaBlueprints, setSavedMediaBlueprints] = useState<MediaBlueprint[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);
  const approvedMediaBlueprints = useMemo(
    () => savedMediaBlueprints.filter((item) => item.reuseStatus === "approved"),
    [savedMediaBlueprints]
  );
  const draftMediaBlueprints = useMemo(
    () => savedMediaBlueprints.filter((item) => item.reuseStatus !== "approved"),
    [savedMediaBlueprints]
  );

  const refreshSavedMediaBlueprints = useCallback(async () => {
    try {
      const next = await loadMediaBlueprintLibrary();
      setSavedMediaBlueprints(next);
    } catch {
      setStatusMessage("Saved media blueprints could not be loaded right now.");
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSavedMediaBlueprints();
    }, [refreshSavedMediaBlueprints])
  );

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setSceneScript(null);
      setMediaBlueprint(null);
      setStatusMessage(result.reason);
      return;
    }

    const nextMission = result.mission;
    const nextStoryboard: Storyboard = generateStoryboardFromMission(nextMission);
    const nextSceneScript = generateSceneScriptFromStoryboard(nextStoryboard);
    const nextMediaBlueprint = generateMediaBlueprintFromSceneScript(nextSceneScript);

    setMission(nextMission);
    setSceneScript(nextSceneScript);
    setMediaBlueprint(nextMediaBlueprint);
    setStatusMessage(`Generated media blueprint from ${nextMission.title}.`);
  };

  const saveMediaBlueprint = async (reuseStatus: "draft" | "approved") => {
    if (!mediaBlueprint) return;

    setIsSaving(true);
    try {
      const nextMediaBlueprint: MediaBlueprint = {
        ...mediaBlueprint,
        reuseStatus,
      };

      const nextLibrary =
        reuseStatus === "approved"
          ? await approveMediaBlueprintLibraryItem(nextMediaBlueprint)
          : await upsertMediaBlueprintLibraryItem(nextMediaBlueprint);

      setSavedMediaBlueprints(nextLibrary);
      setMediaBlueprint(nextMediaBlueprint);
      setStatusMessage(
        reuseStatus === "approved"
          ? "Media blueprint approved and saved. It now appears in Approved Media Blueprints."
          : "Media blueprint draft saved. It now appears in Saved Media Blueprints."
      );
    } catch {
      Alert.alert("Save failed", "Yimma could not save this media blueprint right now.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Media Blueprint Preview</Text>
        <Text style={styles.sub}>
          Scene scripts into media-ready instructions for future engines.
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
          <Text style={styles.primaryButtonText}>Generate Media Blueprint</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.savedHeaderRow}>
          <Text style={styles.sectionTitle}>Saved Media Blueprints</Text>
          <Pressable
            style={[styles.refreshButton, isLoadingSaved && styles.buttonDisabled]}
            onPress={refreshSavedMediaBlueprints}
            disabled={isLoadingSaved}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingSaved ? "Loading..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.metaLine}>
          Approved: {approvedMediaBlueprints.length} | Drafts: {draftMediaBlueprints.length}
        </Text>

        {!savedMediaBlueprints.length ? (
          <Text style={styles.bodyText}>
            No saved media blueprints yet. Save a draft or approve a media blueprint to verify persistence.
          </Text>
        ) : (
          savedMediaBlueprints.map((item) => (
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
              <Text style={styles.sceneLine}>Storyboard ID: {item.storyboardId}</Text>
              <Text style={styles.sceneLine}>Scene Script ID: {item.sceneScriptId}</Text>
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
          <Text style={styles.metaLine}>Steps: {mission.steps.length}</Text>
        </View>
      ) : null}

      {sceneScript ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Scene Script Summary</Text>
          <Text style={styles.metaLine}>Title: {sceneScript.title}</Text>
          <Text style={styles.metaLine}>Storyboard ID: {sceneScript.storyboardId}</Text>
          <Text style={styles.metaLine}>Mission ID: {sceneScript.missionId}</Text>
          <Text style={styles.metaLine}>Environment: {sceneScript.environment}</Text>
          <Text style={styles.metaLine}>Scenes: {sceneScript.scenes.length}</Text>
        </View>
      ) : null}

      {mediaBlueprint ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Media Blueprint Summary</Text>
          <Text style={styles.metaLine}>Title: {mediaBlueprint.title}</Text>
          <Text style={styles.metaLine}>Scene Script ID: {mediaBlueprint.sceneScriptId}</Text>
          <Text style={styles.metaLine}>Storyboard ID: {mediaBlueprint.storyboardId}</Text>
          <Text style={styles.metaLine}>Mission ID: {mediaBlueprint.missionId}</Text>
          <Text style={styles.metaLine}>Environment: {mediaBlueprint.environment}</Text>
          <Text style={styles.metaLine}>Scenes: {mediaBlueprint.scenes.length}</Text>
          <Text style={styles.metaLine}>
            Save status: {mediaBlueprint.reuseStatus === "approved" ? "Approved" : "Draft"}
          </Text>

          <View style={styles.actionRow}>
            <Pressable
              style={[styles.secondaryButton, isSaving && styles.buttonDisabled]}
              onPress={() => saveMediaBlueprint("draft")}
              disabled={isSaving}
            >
              <Text style={styles.secondaryButtonText}>Save Draft</Text>
            </Pressable>

            <Pressable
              style={[styles.primaryButton, isSaving && styles.buttonDisabled, styles.actionButton]}
              onPress={() => saveMediaBlueprint("approved")}
              disabled={isSaving}
            >
              <Text style={styles.primaryButtonText}>Approve Media Blueprint</Text>
            </Pressable>
          </View>

          <Text style={styles.subsectionLabel}>Ordered Media Blueprint Scene Cards</Text>
          {mediaBlueprint.scenes.map((scene) => (
            <View key={scene.id} style={styles.sceneCard}>
              <Text style={styles.sceneTitle}>{scene.sceneTitle}</Text>
              <Text style={styles.sceneLine}>Narration: {scene.narration}</Text>
              <Text style={styles.sceneLine}>Mascot: {scene.mascot}</Text>
              <Text style={styles.sceneLine}>Mascot action: {scene.mascotAction}</Text>
              <Text style={styles.sceneLine}>Camera shot: {scene.cameraShot}</Text>
              <Text style={styles.sceneLine}>Focus object: {scene.focusObject}</Text>
              <Text style={styles.sceneLine}>
                Background elements: {scene.backgroundElements.join(", ")}
              </Text>
              <Text style={styles.sceneLine}>Animation intent: {scene.animationIntent}</Text>
              <Text style={styles.sceneLine}>
                Child learning focus: {scene.childLearningFocus}
              </Text>
              <Text style={styles.sceneLine}>Emotional tone: {scene.emotionalTone}</Text>
              <Text style={styles.sceneLine}>Duration: {scene.durationSeconds}s</Text>
              <Text style={styles.sceneLine}>
                Quality guardrails: {scene.qualityGuardrails.join("; ")}
              </Text>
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
    backgroundColor: "#F5F3FF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DDD6FE",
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
    color: "#5B21B6",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#EDE9FE",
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
