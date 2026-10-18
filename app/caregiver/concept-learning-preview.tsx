import { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { generateConceptLearningBlueprint } from "../../ai/conceptLearningEngine";
import type { ConceptLearningBlueprint } from "../../types/concept-learning";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

export default function ConceptLearningPreviewScreen() {
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [blueprint, setBlueprint] = useState<ConceptLearningBlueprint | null>(null);
  const [statusMessage, setStatusMessage] = useState("");

  const generatePreview = () => {
    const result = generateConceptLearningBlueprint(requestText);

    if (!result.ok) {
      setBlueprint(null);
      setStatusMessage(result.reason);
      return;
    }

    setBlueprint(result.blueprint);
    setStatusMessage("");
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Concept Learning Preview</Text>
        <Text style={styles.sub}>
          Teach understanding before action with a concept-first learning blueprint.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Caregiver request</Text>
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
          <Text style={styles.primaryButtonText}>Generate Learning Blueprint</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      {blueprint ? (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Learning Blueprint Summary</Text>
            <Text style={styles.metaLine}>Title: {blueprint.title}</Text>
            <Text style={styles.metaLine}>Age range: {blueprint.ageRange}</Text>
            <Text style={styles.metaLine}>Learning goal: {blueprint.learningGoal}</Text>
            <Text style={styles.metaLine}>Why it matters: {blueprint.whyItMatters}</Text>
            <Text style={styles.metaLine}>Engagement hook: {blueprint.engagementHook}</Text>
            <Text style={styles.metaLine}>Story frame: {blueprint.storyFrame}</Text>
            <Text style={styles.metaLine}>
              Next step: {blueprint.nextStepRecommendation}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Core Concepts</Text>
            {blueprint.coreConcepts.map((concept) => (
              <View key={concept.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{concept.label}</Text>
                <Text style={styles.itemLine}>Meaning: {concept.meaningForChild}</Text>
                <Text style={styles.itemLine}>Visual example: {concept.visualExample}</Text>
                <Text style={styles.itemLine}>Common confusion: {concept.commonConfusion}</Text>
                <Text style={styles.itemLine}>Yimma explanation: {concept.yimmaExplanation}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Learning Stages</Text>
            {blueprint.learningStages.map((stage) => (
              <View key={stage.id} style={styles.itemCard}>
                <Text style={styles.itemTitle}>
                  {stage.order}. {stage.title}
                </Text>
                <Text style={styles.itemLine}>Stage type: {stage.stageType}</Text>
                <Text style={styles.itemLine}>Child goal: {stage.childGoal}</Text>
                <Text style={styles.itemLine}>Yimma action: {stage.yimmaAction}</Text>
                <Text style={styles.itemLine}>Child action: {stage.childAction}</Text>
                <Text style={styles.itemLine}>Visual cue: {stage.visualCue}</Text>
                <Text style={styles.itemLine}>Spoken line: {stage.spokenLine}</Text>
                <Text style={styles.itemLine}>Reinforcement: {stage.reinforcement}</Text>
                <Text style={styles.itemLine}>Repeat count: {stage.repeatCount}</Text>
                <Text style={styles.itemLine}>Completion signal: {stage.completionSignal}</Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Caregiver Coaching</Text>
            <Text style={styles.bodyText}>{blueprint.caregiverCoaching}</Text>

            <Text style={styles.subsectionTitle}>Prerequisites</Text>
            {blueprint.prerequisites.map((item) => (
              <Text key={item} style={styles.bodyLine}>
                {item}
              </Text>
            ))}

            <Text style={styles.subsectionTitle}>Sensory Considerations</Text>
            {blueprint.sensoryConsiderations.map((item) => (
              <Text key={item} style={styles.bodyLine}>
                {item}
              </Text>
            ))}

            <Text style={styles.subsectionTitle}>Emotional Supports</Text>
            {blueprint.emotionalSupports.map((item) => (
              <Text key={item} style={styles.bodyLine}>
                {item}
              </Text>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Success Signals</Text>
            {blueprint.successSignals.map((signal) => (
              <Text key={signal} style={styles.bodyLine}>
                {signal}
              </Text>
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
    backgroundColor: "#ECFDF5",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#86EFAC",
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
  subsectionTitle: {
    marginTop: 14,
    color: "#111827",
    fontWeight: "900",
    fontSize: 13,
  },
  metaLine: {
    marginTop: 8,
    color: "#374151",
    fontWeight: "700",
    lineHeight: 18,
  },
  itemCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 12,
  },
  itemTitle: {
    color: "#111827",
    fontWeight: "900",
    lineHeight: 18,
  },
  itemLine: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  bodyText: {
    marginTop: 8,
    color: "#374151",
    fontWeight: "700",
    lineHeight: 18,
  },
  bodyLine: {
    marginTop: 6,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
});
