import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Clipboard,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { buildSceneGenerationJobs, updateSceneGenerationJobStatus } from "../../ai/sceneGenerationQueue";
import { generateLessonSceneAssetBundle } from "../../ai/lessonSceneAssetEngine";
import { generateMissionFromRequest } from "../../ai/missionBrain";
import { generateMediaBlueprintFromSceneScript } from "../../ai/mediaBlueprintEngine";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import { generateYimmaRenderPlan } from "../../ai/yimmaRenderPlanEngine";
import {
  loadSceneGenerationJobs,
  updateSceneGenerationJob,
  upsertSceneGenerationJobs,
} from "../../data/sceneGenerationJobLibrary";
import type { SceneGenerationJob } from "../../types/scene-generation-job";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

function getStatusColor(status: SceneGenerationJob["status"]) {
  if (status === "approved") return { bg: "#DCFCE7", border: "#86EFAC", text: "#166534" };
  if (status === "generated") return { bg: "#DBEAFE", border: "#93C5FD", text: "#1D4ED8" };
  if (status === "generating") return { bg: "#FEF3C7", border: "#FCD34D", text: "#92400E" };
  if (status === "failed") return { bg: "#FEE2E2", border: "#FCA5A5", text: "#B91C1C" };
  return { bg: "#E5E7EB", border: "#CBD5E1", text: "#334155" };
}

export default function SceneGenerationQueueScreen() {
  const router = useRouter();
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [jobs, setJobs] = useState<SceneGenerationJob[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const refreshJobs = async () => {
    setRefreshing(true);
    const nextJobs = await loadSceneGenerationJobs();
    setJobs(nextJobs);
    setRefreshing(false);
  };

  useEffect(() => {
    refreshJobs();
  }, []);

  const generateJobs = async () => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      setStatusMessage(result.reason);
      return;
    }

    const mission = result.mission;
    const storyboard = generateStoryboardFromMission(mission);
    const sceneScript = generateSceneScriptFromStoryboard(storyboard);
    const mediaBlueprint = generateMediaBlueprintFromSceneScript(sceneScript);
    const renderPlan = generateYimmaRenderPlan(mediaBlueprint);

    if (!renderPlan) {
      setStatusMessage("Scene generation queue currently supports Brush Hair only.");
      return;
    }

    const sceneAssetBundle = generateLessonSceneAssetBundle(renderPlan);
    if (!sceneAssetBundle) {
      setStatusMessage("Scene generation jobs are not available for this lesson yet.");
      return;
    }

    const nextJobs = buildSceneGenerationJobs(sceneAssetBundle);
    const saved = await upsertSceneGenerationJobs(nextJobs);
    setJobs(saved);
    setStatusMessage(`Generated ${nextJobs.length} scene jobs for ${mission.title}.`);
  };

  const markStatus = async (
    job: SceneGenerationJob,
    status: SceneGenerationJob["status"]
  ) => {
    const nextJob = updateSceneGenerationJobStatus(job, status);
    const saved = await updateSceneGenerationJob(nextJob);
    setJobs(saved);
    setStatusMessage(`Updated Scene ${job.sceneNumber} to ${status}.`);
  };

  const copyPrompt = (job: SceneGenerationJob) => {
    Clipboard.setString(job.visualPrompt);
    setStatusMessage(`Copied Scene ${job.sceneNumber} prompt.`);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshJobs} />}
    >
      <View style={styles.headerCard}>
        <Text style={styles.title}>Scene Generation Queue</Text>
        <Text style={styles.sub}>
          Create organized local jobs for full-scene lesson images before any provider integration.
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
          onPress={generateJobs}
          disabled={!requestText.trim()}
        >
          <Text style={styles.primaryButtonText}>Generate Jobs For Brush Hair</Text>
        </Pressable>

        <Pressable style={styles.secondaryButton} onPress={refreshJobs}>
          <Text style={styles.secondaryButtonText}>Refresh</Text>
        </Pressable>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Scene Jobs</Text>
        <Text style={styles.sectionSub}>
          Review prompts, filenames, folders, and approval state for each lesson scene.
        </Text>
      </View>

      {jobs.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.emptyText}>No scene generation jobs yet.</Text>
        </View>
      ) : (
        jobs.map((job) => {
          const statusColor = getStatusColor(job.status);

          return (
            <View key={job.id} style={styles.jobCard}>
              <View style={styles.jobHeader}>
                <View>
                  <Text style={styles.jobLabel}>Scene {job.sceneNumber}</Text>
                  <Text style={styles.jobTitle}>{job.title}</Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    {
                      backgroundColor: statusColor.bg,
                      borderColor: statusColor.border,
                    },
                  ]}
                >
                  <Text style={[styles.statusBadgeText, { color: statusColor.text }]}>
                    {job.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.metaLabel}>Target filename</Text>
              <Text style={styles.metaValue}>{job.targetFilename}</Text>

              <Text style={styles.metaLabel}>Target folder</Text>
              <Text style={styles.metaValue}>{job.targetFolder}</Text>

              <Text style={styles.metaLabel}>Target full path</Text>
              <Text style={styles.metaValue}>{job.targetFullPath}</Text>

              <Text style={styles.metaLabel}>Required visual action</Text>
              <Text style={styles.metaValue}>{job.requiredVisualAction}</Text>

              <Text style={styles.metaLabel}>Autism-friendly teaching purpose</Text>
              <Text style={styles.metaValue}>{job.autismFriendlyTeachingPurpose}</Text>

              <Text style={styles.metaLabel}>Visual prompt</Text>
              <Text style={styles.promptText}>{job.visualPrompt}</Text>

              <Text style={styles.metaLabel}>Quality checklist</Text>
              {job.qualityChecklist.map((item, index) => (
                <Text key={`${job.id}_quality_${index}`} style={styles.listText}>
                  • {item}
                </Text>
              ))}

              <Text style={styles.metaLabel}>Mascot consistency</Text>
              {job.mascotConsistencyRules.map((item, index) => (
                <Text key={`${job.id}_mascot_${index}`} style={styles.listText}>
                  • {item}
                </Text>
              ))}

              <View style={styles.actionRow}>
                <Pressable style={styles.actionButton} onPress={() => copyPrompt(job)}>
                  <Text style={styles.actionButtonText}>Copy Prompt</Text>
                </Pressable>

                <Pressable
                  style={styles.actionButton}
                  onPress={() => markStatus(job, "generated")}
                >
                  <Text style={styles.actionButtonText}>Mark Generated</Text>
                </Pressable>
              </View>

              <View style={styles.actionRow}>
                <Pressable
                  style={[styles.actionButton, styles.failButton]}
                  onPress={() => markStatus(job, "failed")}
                >
                  <Text style={styles.failButtonText}>Mark Failed</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}

      <Pressable style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backButtonText}>Back</Text>
      </Pressable>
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
    paddingBottom: 40,
    gap: 14,
  },
  headerCard: {
    backgroundColor: "#E0F2FE",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#7DD3FC",
    padding: 18,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 6,
    color: "#475569",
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
  jobCard: {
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
    marginTop: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#0F172A",
    fontWeight: "900",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  statusText: {
    marginTop: 10,
    color: "#0F172A",
    fontWeight: "800",
    lineHeight: 18,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  sectionTitle: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 20,
  },
  sectionSub: {
    marginTop: 6,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  emptyText: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  jobHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    alignItems: "flex-start",
  },
  jobLabel: {
    color: "#0284C7",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontSize: 11,
  },
  jobTitle: {
    marginTop: 6,
    color: "#111827",
    fontWeight: "900",
    fontSize: 20,
  },
  statusBadge: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusBadgeText: {
    fontWeight: "900",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  metaLabel: {
    marginTop: 12,
    color: "#64748B",
    fontWeight: "900",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  metaValue: {
    marginTop: 4,
    color: "#0F172A",
    fontWeight: "700",
    lineHeight: 18,
  },
  promptText: {
    marginTop: 6,
    color: "#111827",
    fontWeight: "700",
    lineHeight: 20,
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
  },
  listText: {
    marginTop: 5,
    color: "#334155",
    fontWeight: "700",
    lineHeight: 18,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  actionButton: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    paddingVertical: 12,
  },
  actionButtonText: {
    color: "#111827",
    fontWeight: "900",
  },
  failButton: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FCA5A5",
  },
  failButtonText: {
    color: "#B91C1C",
    fontWeight: "900",
  },
  backButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  backButtonText: {
    color: "#111827",
    fontWeight: "900",
  },
});
