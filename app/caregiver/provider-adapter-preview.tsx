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
import { translatePromptBundleForAllProviders } from "../../ai/providerAdapters/providerAdapterRegistry";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import {
  approveProviderRequestLibraryItem,
  loadProviderRequestLibrary,
  upsertProviderRequestLibraryItem,
} from "../../data/providerRequestLibrary";
import type { GeneratorPrompts } from "../../types/generator-prompt";
import type { Mission } from "../../types/mission-brain";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { ProviderRequestBundle } from "../../types/provider-adapter";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function ProviderAdapterPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [generatorPrompts, setGeneratorPrompts] = useState<GeneratorPrompts | null>(null);
  const [providerBundles, setProviderBundles] = useState<ProviderRequestBundle[]>([]);
  const [savedProviderBundles, setSavedProviderBundles] = useState<ProviderRequestBundle[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSaved, setIsLoadingSaved] = useState(true);
  const approvedProviderBundles = useMemo(
    () => savedProviderBundles.filter((item) => item.reuseStatus === "approved"),
    [savedProviderBundles]
  );
  const draftProviderBundles = useMemo(
    () => savedProviderBundles.filter((item) => item.reuseStatus !== "approved"),
    [savedProviderBundles]
  );

  const refreshSavedProviderBundles = useCallback(async () => {
    try {
      const next = await loadProviderRequestLibrary();
      setSavedProviderBundles(next);
    } catch {
      setStatusMessage("Saved provider requests could not be loaded right now.");
    } finally {
      setIsLoadingSaved(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshSavedProviderBundles();
    }, [refreshSavedProviderBundles])
  );

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setGeneratorPrompts(null);
      setProviderBundles([]);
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
    const nextProviderBundles = translatePromptBundleForAllProviders(nextGeneratorPrompts);

    setMission(nextMission);
    setGeneratorPrompts(nextGeneratorPrompts);
    setProviderBundles(nextProviderBundles);
    setStatusMessage(`Generated provider request translations from ${nextMission.title}.`);
  };

  const totalRequests = providerBundles.reduce((sum, bundle) => sum + bundle.requests.length, 0);

  const saveProviderBundle = async (
    providerBundle: ProviderRequestBundle,
    reuseStatus: "draft" | "approved"
  ) => {
    setIsSaving(true);
    try {
      const nextProviderBundle: ProviderRequestBundle = {
        ...providerBundle,
        reuseStatus,
      };

      const nextLibrary =
        reuseStatus === "approved"
          ? await approveProviderRequestLibraryItem(nextProviderBundle)
          : await upsertProviderRequestLibraryItem(nextProviderBundle);

      setSavedProviderBundles(nextLibrary);
      setProviderBundles((current) =>
        current.map((item) => (item.id === nextProviderBundle.id ? nextProviderBundle : item))
      );
      setStatusMessage(
        reuseStatus === "approved"
          ? `Provider request bundle approved and saved for ${providerBundle.provider}.`
          : `Provider request bundle draft saved for ${providerBundle.provider}.`
      );
    } catch {
      Alert.alert("Save failed", "Yimma could not save this provider request bundle right now.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Provider Adapter Preview</Text>
        <Text style={styles.sub}>
          Provider-neutral generator prompts translated into provider request packages.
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
          <Text style={styles.primaryButtonText}>Generate Provider Requests</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <View style={styles.savedHeaderRow}>
          <Text style={styles.sectionTitle}>Saved Provider Requests</Text>
          <Pressable
            style={[styles.refreshButton, isLoadingSaved && styles.buttonDisabled]}
            onPress={refreshSavedProviderBundles}
            disabled={isLoadingSaved}
          >
            <Text style={styles.refreshButtonText}>
              {isLoadingSaved ? "Loading..." : "Refresh"}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.metaLine}>
          Approved: {approvedProviderBundles.length} | Drafts: {draftProviderBundles.length}
        </Text>

        {!savedProviderBundles.length ? (
          <Text style={styles.bodyText}>
            No saved provider request bundles yet. Save a draft or approve a bundle to verify persistence.
          </Text>
        ) : (
          savedProviderBundles.map((item) => (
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
              <Text style={styles.requestLine}>Provider: {item.provider}</Text>
              <Text style={styles.requestLine}>Request count: {item.requests.length}</Text>
              <Text style={styles.requestLine}>Mission ID: {item.missionId}</Text>
              <Text style={styles.requestLine}>Media Blueprint ID: {item.mediaBlueprintId}</Text>
              <Text style={styles.requestLine}>Prompt Bundle ID: {item.promptBundleId}</Text>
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

      {generatorPrompts ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Generator Prompt Summary</Text>
          <Text style={styles.metaLine}>Title: {generatorPrompts.title}</Text>
          <Text style={styles.metaLine}>Prompt bundle ID: {generatorPrompts.id}</Text>
          <Text style={styles.metaLine}>Media Blueprint ID: {generatorPrompts.mediaBlueprintId}</Text>
          <Text style={styles.metaLine}>Prompt count: {generatorPrompts.prompts.length}</Text>
        </View>
      ) : null}

      {providerBundles.length ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Provider Request Summary</Text>
          <Text style={styles.metaLine}>Providers: {providerBundles.length}</Text>
          <Text style={styles.metaLine}>Total provider requests: {totalRequests}</Text>
          {providerBundles.map((bundle) => (
            <Text key={bundle.id} style={styles.metaLine}>
              {bundle.provider}: {bundle.requests.length} requests
            </Text>
          ))}

          <Text style={styles.subsectionLabel}>Provider Request Cards</Text>
          {providerBundles.flatMap((bundle) =>
            [
              <View key={`${bundle.id}_actions`} style={styles.bundleActionCard}>
                <View style={styles.savedTopRow}>
                  <Text style={styles.savedTitle}>{bundle.title}</Text>
                  <View
                    style={[
                      styles.statusPill,
                      bundle.reuseStatus === "approved"
                        ? styles.statusPillApproved
                        : styles.statusPillDraft,
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusPillText,
                        bundle.reuseStatus === "approved"
                          ? styles.statusPillTextApproved
                          : styles.statusPillTextDraft,
                      ]}
                    >
                      {bundle.reuseStatus === "approved" ? "Approved" : "Draft"}
                    </Text>
                  </View>
                </View>
                <Text style={styles.requestLine}>Provider: {bundle.provider}</Text>
                <Text style={styles.requestLine}>Request count: {bundle.requests.length}</Text>
                <Text style={styles.requestLine}>Mission ID: {bundle.missionId}</Text>
                <Text style={styles.requestLine}>Media Blueprint ID: {bundle.mediaBlueprintId}</Text>
                <Text style={styles.requestLine}>Prompt Bundle ID: {bundle.promptBundleId}</Text>

                <View style={styles.actionRow}>
                  <Pressable
                    style={[styles.secondaryButton, isSaving && styles.buttonDisabled]}
                    onPress={() => saveProviderBundle(bundle, "draft")}
                    disabled={isSaving}
                  >
                    <Text style={styles.secondaryButtonText}>Save Draft</Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.primaryButton,
                      isSaving && styles.buttonDisabled,
                      styles.actionButton,
                    ]}
                    onPress={() => saveProviderBundle(bundle, "approved")}
                    disabled={isSaving}
                  >
                    <Text style={styles.primaryButtonText}>Approve Bundle</Text>
                  </Pressable>
                </View>
              </View>,
              ...bundle.requests.map((request) => (
                <View key={request.id} style={styles.requestCard}>
                  <Text style={styles.requestTitle}>
                    {bundle.provider} | {request.requestType}
                  </Text>
                  <Text style={styles.requestLine}>Prompt bundle ID: {request.promptBundleId}</Text>
                  <Text style={styles.requestLine}>Prompt ID: {request.promptId}</Text>
                  <Text style={styles.requestLine}>Translated prompt: {request.translatedPrompt}</Text>
                  <Text style={styles.requestLine}>
                    Provider settings: {JSON.stringify(request.providerSettings)}
                  </Text>
                  <Text style={styles.requestLine}>
                    Quality guards: {request.qualityGuards.join("; ")}
                  </Text>
                </View>
              )),
            ]
          )}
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
    backgroundColor: "#ECFDF5",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#A7F3D0",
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
    color: "#065F46",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#D1FAE5",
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
  bundleActionCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F3F4F6",
    padding: 12,
  },
  requestCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  requestTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  requestLine: {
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
