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
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import type { Mission } from "../../types/mission-brain";
import type { SceneScript } from "../../types/scene-script";
import type { Storyboard } from "../../types/storyboard";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function SceneScriptPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [storyboard, setStoryboard] = useState<Storyboard | null>(null);
  const [sceneScript, setSceneScript] = useState<SceneScript | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const generatePreview = () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setMission(null);
      setStoryboard(null);
      setSceneScript(null);
      setStatusMessage(result.reason);
      return;
    }

    const nextMission = result.mission;
    const nextStoryboard = generateStoryboardFromMission(nextMission);
    const nextSceneScript = generateSceneScriptFromStoryboard(nextStoryboard);

    setMission(nextMission);
    setStoryboard(nextStoryboard);
    setSceneScript(nextSceneScript);
    setStatusMessage(`Generated scene script from ${nextMission.title}.`);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Scene Script Preview</Text>
        <Text style={styles.sub}>
          Mission to storyboard to reusable educational scene scripts.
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
          <Text style={styles.primaryButtonText}>Generate Scene Script</Text>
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

      {storyboard ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Storyboard Summary</Text>
          <Text style={styles.metaLine}>Title: {storyboard.title}</Text>
          <Text style={styles.metaLine}>Mission ID: {storyboard.missionId}</Text>
          <Text style={styles.metaLine}>Environment: {storyboard.environment}</Text>
          <Text style={styles.metaLine}>Scenes: {storyboard.scenes.length}</Text>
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

          <Text style={styles.subsectionLabel}>Ordered Scene Script Cards</Text>
          {sceneScript.scenes.map((scene) => (
            <View key={scene.id} style={styles.sceneCard}>
              <Text style={styles.sceneTitle}>{scene.sceneTitle}</Text>
              <Text style={styles.sceneLine}>Narration: {scene.narration}</Text>
              <Text style={styles.sceneLine}>Mascot action: {scene.mascotAction}</Text>
              <Text style={styles.sceneLine}>Child focus: {scene.childFocus}</Text>
              <Text style={styles.sceneLine}>Teaching goal: {scene.teachingGoal}</Text>
              <Text style={styles.sceneLine}>Visual cue: {scene.visualCue}</Text>
              <Text style={styles.sceneLine}>Reinforcement: {scene.reinforcement}</Text>
              <Text style={styles.sceneLine}>Caregiver prompt: {scene.caregiverPrompt}</Text>
              <Text style={styles.sceneLine}>Emotional tone: {scene.emotionalTone}</Text>
              <Text style={styles.sceneLine}>
                Estimated duration: {scene.estimatedDurationSeconds}s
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
    backgroundColor: "#ECFEFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#A5F3FC",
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
    color: "#155E75",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#CFFAFE",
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
