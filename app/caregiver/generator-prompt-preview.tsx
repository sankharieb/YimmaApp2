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
import { generateGeneratorPromptsFromMediaBlueprint } from "../../ai/generatorPromptEngine";
import { generateMediaBlueprintFromSceneScript } from "../../ai/mediaBlueprintEngine";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import {
  approveGeneratorPromptLibraryItem,
  loadGeneratorPromptLibrary,
  upsertGeneratorPromptLibraryItem,
} from "../../data/generatorPromptLibrary";
import type { Mission } from "../../types/mission-brain";
import type { GeneratorPrompts } from "../../types/generator-prompt";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function GeneratorPromptPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [mediaBlueprint, setMediaBlueprint] = useState<MediaBlueprint | null>(null);
  const [generatorPrompts, setGeneratorPrompts] = useState<GeneratorPrompts | null>(null);
  const [savedPromptBundles, setSavedPromptBundles] = useState<GeneratorPrompts[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);
  const approvedPromptBundles = useMemo(
    () => savedPromptBundles.filter((item) => item.reuseStatus === "approved"),
    [savedPromptBundles]
  );
  const draftPromptBundles = useMemo(
    () => savedPromptBundles.filter((item) => item.reuseStatus !== "approved"),
    [savedPromptBundles]
  );

  const refreshSavedPromptBundles = useCallback(async () => {
    try {
      const next = await loadGeneratorPromptLibrary();
      setSavedPromptBundles(next);
    } catch {
      setStatusMessage("Saved generator prompts could not be loaded right now.");
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSavedPromptBundles();
    }, [refreshSavedPromptBundles])
  );

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setMediaBlueprint(null);
      setGeneratorPrompts(null);
      setStatusMessage(result.reason);
      return;
    }

    const nextMission = result.mission;
    const nextStoryboard: Storyboard = generateStoryboardFromMission(nextMission);
    const nextSceneScript: SceneScript = generateSceneScriptFromStoryboard(nextStoryboard);
    const nextMediaBlueprint: MediaBlueprint =
      generateMediaBlueprintFromSceneScript(nextSceneScript);
    const nextGeneratorPrompts =
      generateGeneratorPromptsFromMediaBlueprint(nextMediaBlueprint);

    setMission(nextMission);
    setMediaBlueprint(nextMediaBlueprint);
    setGeneratorPrompts(nextGeneratorPrompts);
    setStatusMessage(`Generated generator prompts from ${nextMission.title}.`);
  };

  const savePromptBundle = async (reuseStatus: "draft" | "approved") => {
    if (!generatorPrompts) return;

    setIsSaving(true);
    try {
      const nextPromptBundle: GeneratorPrompts = {
        ...generatorPrompts,
        reuseStatus,
      };

      const nextLibrary =
        reuseStatus === "approved"
          ? await approveGeneratorPromptLibraryItem(nextPromptBundle)
          : await upsertGeneratorPromptLibraryItem(nextPromptBundle);

      setSavedPromptBundles(nextLibrary);
      setGeneratorPrompts(nextPromptBundle);
      setStatusMessage(
        reuseStatus === "approved"
          ? "Generator prompt bundle approved and saved. It now appears in Saved Generator Prompts."
          : "Generator prompt bundle draft saved. It now appears in Saved Generator Prompts."
      );
    } catch {
      Alert.alert("Save failed", "Yimma could not save this generator prompt bundle right now.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Generator Prompt Preview</Text>
        <Text style={styles.sub}>
          Media blueprints into provider-neutral generator prompts.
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
          <Text style={styles.primaryButtonText}>Generate Generator Prompts</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.savedHeaderRow}>
          <Text style={styles.sectionTitle}>Saved Generator Prompts</Text>
          <Pressable
            style={[styles.refreshButton, isLoadingSaved && styles.buttonDisabled]}
            onPress={refreshSavedPromptBundles}
            disabled={isLoadingSaved}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingSaved ? "Loading..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.metaLine}>
          Approved: {approvedPromptBundles.length} | Drafts: {draftPromptBundles.length}
        </Text>

        {!savedPromptBundles.length ? (
          <Text style={styles.bodyText}>
            No saved generator prompt bundles yet. Save a draft or approve a bundle to verify persistence.
          </Text>
        ) : (
          savedPromptBundles.map((item) => (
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
              <Text style={styles.promptLine}>Mission ID: {item.missionId}</Text>
              <Text style={styles.promptLine}>Media Blueprint ID: {item.mediaBlueprintId}</Text>
              <Text style={styles.promptLine}>Prompt count: {item.prompts.length}</Text>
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

      {mediaBlueprint ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Media Blueprint Summary</Text>
          <Text style={styles.metaLine}>Title: {mediaBlueprint.title}</Text>
          <Text style={styles.metaLine}>Scene Script ID: {mediaBlueprint.sceneScriptId}</Text>
          <Text style={styles.metaLine}>Storyboard ID: {mediaBlueprint.storyboardId}</Text>
          <Text style={styles.metaLine}>Mission ID: {mediaBlueprint.missionId}</Text>
          <Text style={styles.metaLine}>Environment: {mediaBlueprint.environment}</Text>
          <Text style={styles.metaLine}>Scenes: {mediaBlueprint.scenes.length}</Text>
        </View>
      ) : null}

      {generatorPrompts ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Generator Prompt Summary</Text>
          <Text style={styles.metaLine}>Title: {generatorPrompts.title}</Text>
          <Text style={styles.metaLine}>Media Blueprint ID: {generatorPrompts.mediaBlueprintId}</Text>
          <Text style={styles.metaLine}>Scene Script ID: {generatorPrompts.sceneScriptId}</Text>
          <Text style={styles.metaLine}>Storyboard ID: {generatorPrompts.storyboardId}</Text>
          <Text style={styles.metaLine}>Mission ID: {generatorPrompts.missionId}</Text>
          <Text style={styles.metaLine}>Prompt count: {generatorPrompts.prompts.length}</Text>
          <Text style={styles.metaLine}>
            Save status: {generatorPrompts.reuseStatus === "approved" ? "Approved" : "Draft"}
          </Text>

          <View style={styles.actionRow}>
            <Pressable
              style={[styles.secondaryButton, isSaving && styles.buttonDisabled]}
              onPress={() => savePromptBundle("draft")}
              disabled={isSaving}
            >
              <Text style={styles.secondaryButtonText}>Save Draft</Text>
            </Pressable>

            <Pressable
              style={[styles.primaryButton, isSaving && styles.buttonDisabled, styles.actionButton]}
              onPress={() => savePromptBundle("approved")}
              disabled={isSaving}
            >
              <Text style={styles.primaryButtonText}>Approve Prompt Bundle</Text>
            </Pressable>
          </View>

          <Text style={styles.subsectionLabel}>Ordered Prompt Cards</Text>
          {generatorPrompts.prompts.map((prompt) => (
            <View key={prompt.id} style={styles.promptCard}>
              <Text style={styles.promptTitle}>{prompt.sceneTitle}</Text>
              <Text style={styles.promptLine}>Prompt type: {prompt.promptType}</Text>
              <Text style={styles.promptLine}>Educational objective: {prompt.educationalObjective}</Text>
              <Text style={styles.promptLine}>Visual focus: {prompt.visualFocus}</Text>
              <Text style={styles.promptLine}>Teaching action: {prompt.teachingAction}</Text>
              <Text style={styles.promptLine}>Emotional tone: {prompt.emotionalTone}</Text>
              <Text style={styles.promptLine}>Duration: {prompt.durationSeconds}s</Text>
              <Text style={styles.promptLine}>
                Environment rules: {prompt.environmentRules.location}
              </Text>
              <Text style={styles.promptLine}>
                Quality guardrails: {prompt.qualityGuardrails.join("; ")}
              </Text>
              <Text style={styles.promptLine}>
                Provider-neutral prompt: {prompt.providerNeutralPrompt}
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
    backgroundColor: "#FEFCE8",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FDE68A",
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
    color: "#854D0E",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#FEF3C7",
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
  promptCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  promptTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  promptLine: {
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
