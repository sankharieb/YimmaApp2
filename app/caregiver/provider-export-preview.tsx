import { useState } from "react";
import {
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
import {
  generateProviderExportPackages,
} from "../../ai/providerExportEngine";
import { translatePromptBundleForAllProviders } from "../../ai/providerAdapters/providerAdapterRegistry";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import type { GeneratorPrompts } from "../../types/generator-prompt";
import type { Mission } from "../../types/mission-brain";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { ProviderRequestBundle } from "../../types/provider-adapter";
import type { ProviderExportPackage } from "../../types/provider-export";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function ProviderExportPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [generatorPrompts, setGeneratorPrompts] = useState<GeneratorPrompts | null>(null);
  const [providerBundles, setProviderBundles] = useState<ProviderRequestBundle[]>([]);
  const [exportPackages, setExportPackages] = useState<ProviderExportPackage[]>([]);
  const [statusMessage, setStatusMessage] = useState("");

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setGeneratorPrompts(null);
      setProviderBundles([]);
      setExportPackages([]);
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
    const nextExportPackages = generateProviderExportPackages(
      nextProviderBundles,
      nextGeneratorPrompts
    );

    setMission(nextMission);
    setGeneratorPrompts(nextGeneratorPrompts);
    setProviderBundles(nextProviderBundles);
    setExportPackages(nextExportPackages);
    setStatusMessage(`Generated provider export packages from ${nextMission.title}.`);
  };

  const totalRequests = providerBundles.reduce((sum, bundle) => sum + bundle.requests.length, 0);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Provider Export Preview</Text>
        <Text style={styles.sub}>
          Provider request bundles converted into export-ready review packages.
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
          <Text style={styles.primaryButtonText}>Generate Provider Export Packages</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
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
        </View>
      ) : null}

      {exportPackages.length ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Provider Export Summary</Text>
          <Text style={styles.metaLine}>Export packages: {exportPackages.length}</Text>
          {generatorPrompts ? (
            <Text style={styles.metaLine}>Prompt bundle ID: {generatorPrompts.id}</Text>
          ) : null}

          <Text style={styles.subsectionLabel}>Export Package Cards</Text>
          {exportPackages.flatMap((pkg) =>
            pkg.exportedPrompts.map((exportedPrompt, index) => (
              <View key={`${pkg.id}_${index}`} style={styles.exportCard}>
                <Text style={styles.exportTitle}>
                  {pkg.provider} | {exportedPrompt.requestType}
                </Text>
                <Text style={styles.exportLine}>Translated prompt: {exportedPrompt.translatedPrompt}</Text>
                <Text style={styles.exportLine}>
                  Educational objective: {exportedPrompt.educationalObjective}
                </Text>
                <Text style={styles.exportLine}>
                  Mascot consistency: {exportedPrompt.mascotConsistencySummary}
                </Text>
                <Text style={styles.exportLine}>
                  Autism-friendly: {exportedPrompt.autismFriendlySummary}
                </Text>
                <Text style={styles.exportLine}>
                  Provider settings: {JSON.stringify(exportedPrompt.providerSettings)}
                </Text>
                <Text style={styles.exportLine}>
                  Quality guards: {exportedPrompt.qualityGuards.join("; ")}
                </Text>
                <Text style={styles.exportLine}>
                  Validation:{" "}
                  {pkg.qualityValidation.passed ? "Passed" : "Needs review"}
                </Text>
                {pkg.qualityValidation.checks.map((check) => (
                  <Text key={check.label} style={styles.validationLine}>
                    {check.passed ? "PASS" : "FAIL"} | {check.label}
                  </Text>
                ))}
              </View>
            ))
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
    backgroundColor: "#EFF6FF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#93C5FD",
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
    color: "#1D4ED8",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#DBEAFE",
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
  exportCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  exportTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  exportLine: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  validationLine: {
    marginTop: 6,
    color: "#374151",
    fontWeight: "800",
    lineHeight: 18,
  },
});
