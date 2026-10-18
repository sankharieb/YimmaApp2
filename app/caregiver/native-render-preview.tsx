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
import { generateMediaBlueprintFromSceneScript } from "../../ai/mediaBlueprintEngine";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import { generateYimmaRenderPlan } from "../../ai/yimmaRenderPlanEngine";
import { YimmaMissionPlayer } from "../../components/native-renderer/YimmaMissionPlayer";
import type { Mission } from "../../types/mission-brain";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";
import type { YimmaRenderPlan } from "../../types/yimma-render-plan";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function NativeRenderPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [renderPlan, setRenderPlan] = useState<YimmaRenderPlan | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setRenderPlan(null);
      setStatusMessage(result.reason);
      return;
    }

    const nextMission = result.mission;
    const nextStoryboard: Storyboard = generateStoryboardFromMission(nextMission);
    const nextSceneScript: SceneScript = generateSceneScriptFromStoryboard(nextStoryboard);
    const nextMediaBlueprint: MediaBlueprint =
      generateMediaBlueprintFromSceneScript(nextSceneScript);
    const nextRenderPlan = generateYimmaRenderPlan(nextMediaBlueprint);

    if (!nextRenderPlan) {
      setMission(nextMission);
      setRenderPlan(null);
      setStatusMessage(
        "Native Render Phase 1 currently supports Brush Hair only."
      );
      return;
    }

    setMission(nextMission);
    setRenderPlan(nextRenderPlan);
    setStatusMessage(`Generated native render plan from ${nextMission.title}.`);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Native Render Preview</Text>
        <Text style={styles.sub}>
          Yimma-controlled educational scene playback with no external video provider.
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
          <Text style={styles.primaryButtonText}>Generate Native Render Plan</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      {mission ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Mission Summary</Text>
          <Text style={styles.metaLine}>Title: {mission.title}</Text>
          <Text style={styles.metaLine}>Skill: {mission.skill}</Text>
          <Text style={styles.metaLine}>Objective: {mission.objective}</Text>
          <Text style={styles.metaLine}>Environment: {mission.environment}</Text>
          <Text style={styles.metaLine}>Steps: {mission.steps.length}</Text>
        </View>
      ) : null}

      {renderPlan ? (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Render Plan Summary</Text>
            <Text style={styles.metaLine}>Title: {renderPlan.title}</Text>
            <Text style={styles.metaLine}>Render version: {renderPlan.renderVersion}</Text>
            <Text style={styles.metaLine}>Mission ID: {renderPlan.missionId}</Text>
            <Text style={styles.metaLine}>Storyboard ID: {renderPlan.storyboardId}</Text>
            <Text style={styles.metaLine}>Scene Script ID: {renderPlan.sceneScriptId}</Text>
            <Text style={styles.metaLine}>Media Blueprint ID: {renderPlan.mediaBlueprintId}</Text>
            <Text style={styles.metaLine}>Scenes: {renderPlan.scenes.length}</Text>
          </View>

          <YimmaMissionPlayer renderPlan={renderPlan} />

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Scene List / Debug Cards</Text>
            {renderPlan.scenes.map((scene) => (
              <View key={scene.id} style={styles.sceneCard}>
                <Text style={styles.sceneTitle}>{scene.sceneTitle}</Text>
                <Text style={styles.sceneLine}>Duration: {Math.ceil(scene.durationMs / 1000)}s</Text>
                <Text style={styles.sceneLine}>Background: {scene.background.label}</Text>
                <Text style={styles.sceneLine}>Camera: {scene.camera.shot}</Text>
                <Text style={styles.sceneLine}>Focus: {scene.camera.focusObject}</Text>
                <Text style={styles.sceneLine}>Mascot pose: {scene.mascot.pose}</Text>
                <Text style={styles.sceneLine}>
                  Props: {scene.props.map((prop) => prop.label).join(", ") || "None"}
                </Text>
                <Text style={styles.sceneLine}>Narration: {scene.narration.text}</Text>
                <Text style={styles.sceneLine}>Caption: {scene.captionText}</Text>
                <Text style={styles.sceneLine}>Transition: {scene.transition.type}</Text>
                <Text style={styles.sceneLine}>
                  Quality checks: {scene.qualityChecks.join("; ")}
                </Text>
              </View>
            ))}
          </View>
        </>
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
    backgroundColor: "#FFF7ED",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#FDBA74",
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
    color: "#9A3412",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#FFEDD5",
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
});
