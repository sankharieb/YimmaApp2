import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  markGenerationJobApproved,
  markGenerationJobFailed,
  pollGenerationJobs,
  submitQueuedGenerationJobs,
} from "../../ai/generationJobOrchestrator";
import { resolveGenerationProxyUrl } from "../../ai/generationExecution/openaiImageExecutionClient";
import { loadSceneGenerationJobs } from "../../data/sceneGenerationJobLibrary";
import type { SceneGenerationJob } from "../../types/scene-generation-job";

function getStatusColor(status: SceneGenerationJob["status"]) {
  if (status === "approved") return { bg: "#DCFCE7", border: "#86EFAC", text: "#166534" };
  if (status === "generated") return { bg: "#DBEAFE", border: "#93C5FD", text: "#1D4ED8" };
  if (status === "processing") return { bg: "#FEF3C7", border: "#FCD34D", text: "#92400E" };
  if (status === "submitted") return { bg: "#E0F2FE", border: "#7DD3FC", text: "#0369A1" };
  if (status === "failed") return { bg: "#FEE2E2", border: "#FCA5A5", text: "#B91C1C" };
  return { bg: "#E5E7EB", border: "#CBD5E1", text: "#334155" };
}

function getVisualModeLabel(job: SceneGenerationJob) {
  const assetUri = job.resultAsset?.assetUri || "";
  const attached = job.resultAsset?.status === "attached" || job.assetAttached;
  const isRuntimeGenerated = attached && assetUri.startsWith("file:");
  const isBundledFullScene = attached && assetUri.startsWith("local://lesson-scenes/");

  if (job.status === "approved" && attached) {
    if (isRuntimeGenerated) return "approved final full-scene image";
    if (isBundledFullScene) return "approved bundled full-scene image";
    return "approved full-scene image";
  }

  if ((job.status === "generated" || job.status === "processing" || job.status === "submitted") && isRuntimeGenerated) {
    return "runtime generated full-scene image";
  }

  if (job.status === "generated" && job.resultAsset) {
    return "generated metadata only";
  }

  return "fallback composition";
}

function canApproveJob(job: SceneGenerationJob) {
  return (
    job.status === "generated" &&
    job.resultAsset?.status === "attached" &&
    Boolean(job.resultAsset?.assetUri) &&
    Boolean(job.assetAttached)
  );
}

export default function GenerationMonitorScreen() {
  const router = useRouter();
  const [jobs, setJobs] = useState<SceneGenerationJob[]>([]);
  const [statusMessage, setStatusMessage] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const proxyUrl = resolveGenerationProxyUrl();

  const refreshJobs = async () => {
    setRefreshing(true);
    const nextJobs = await loadSceneGenerationJobs();
    setJobs(nextJobs);
    setRefreshing(false);
  };

  useEffect(() => {
    refreshJobs();
  }, []);

  const submitQueued = async () => {
    const nextJobs = await submitQueuedGenerationJobs();
    setJobs(nextJobs);
    const submittedCount = nextJobs.filter((job) => job.status === "submitted").length;
    setStatusMessage(
      submittedCount
        ? `Submitted ${submittedCount} job${submittedCount === 1 ? "" : "s"} to the generation service.`
        : "No queued jobs were available to submit."
    );
  };

  const pollJobs = async () => {
    const nextJobs = await pollGenerationJobs();
    setJobs(nextJobs);
    setStatusMessage("Polled the generation worker.");
  };

  const approveJob = async (job: SceneGenerationJob) => {
    if (!canApproveJob(job)) {
      setStatusMessage(
        `Scene ${job.sceneNumber} cannot be approved until a real attached asset exists.`
      );
      return;
    }
    const nextJobs = await markGenerationJobApproved(job);
    setJobs(nextJobs);
    setStatusMessage(`Approved Scene ${job.sceneNumber}.`);
  };

  const failJob = async (job: SceneGenerationJob) => {
    const nextJobs = await markGenerationJobFailed(job);
    setJobs(nextJobs);
    setStatusMessage(`Marked Scene ${job.sceneNumber} as failed.`);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshJobs} />}
    >
      <View style={styles.headerCard}>
        <Text style={styles.title}>Generation Monitor</Text>
        <Text style={styles.sub}>
          Submit queued lesson-scene jobs into Yimma&apos;s generation lifecycle and review attached asset results.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Generation Lifecycle</Text>
        <Text style={styles.sectionSub}>
          queued → submitted → processing → generated → approved / failed
        </Text>

        <Text style={styles.metaLabel}>Resolved proxy URL</Text>
        <Text style={styles.metaValue}>{proxyUrl || "Not resolved"}</Text>

        <Pressable style={styles.primaryButton} onPress={submitQueued}>
          <Text style={styles.primaryButtonText}>Submit Queued Jobs</Text>
        </Pressable>

        <View style={styles.actionRow}>
          <Pressable style={styles.secondaryButton} onPress={pollJobs}>
            <Text style={styles.secondaryButtonText}>Poll Worker</Text>
          </Pressable>

          <Pressable style={styles.secondaryButton} onPress={refreshJobs}>
            <Text style={styles.secondaryButtonText}>Refresh</Text>
          </Pressable>
        </View>

        {statusMessage ? <Text style={styles.statusText}>{statusMessage}</Text> : null}
      </View>

      {jobs.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.emptyText}>No scene generation jobs yet. Create Brush Hair jobs first.</Text>
        </View>
      ) : (
        jobs.map((job) => {
          const statusColor = getStatusColor(job.status);
          const assetAttached = job.resultAsset?.status === "attached" || job.assetAttached;
          const visualModeLabel = getVisualModeLabel(job);
          const canApprove = canApproveJob(job);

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

              <Text style={styles.metaLabel}>Service job id</Text>
              <Text style={styles.metaValue}>{job.serviceJobId || "Not submitted yet"}</Text>

              <Text style={styles.metaLabel}>Target filename</Text>
              <Text style={styles.metaValue}>{job.targetFilename}</Text>

              <Text style={styles.metaLabel}>Target folder</Text>
              <Text style={styles.metaValue}>{job.targetFolder}</Text>

              <Text style={styles.metaLabel}>Asset attached</Text>
              <Text style={styles.metaValue}>{assetAttached ? "Yes" : "No"}</Text>

              <Text style={styles.metaLabel}>Visual mode</Text>
              <Text style={styles.metaValue}>{visualModeLabel}</Text>

              <Text style={styles.metaLabel}>Result asset</Text>
              <Text style={styles.metaValue}>
                {job.resultAsset
                  ? `${job.resultAsset.previewLabel} • ${job.resultAsset.assetUri}`
                  : "No generated asset result yet"}
              </Text>

              <Text style={styles.metaLabel}>Quality notes</Text>
              {(job.resultAsset?.qualityNotes || []).length ? (
                job.resultAsset?.qualityNotes.map((item, index) => (
                  <Text key={`${job.id}_result_note_${index}`} style={styles.listText}>
                    • {item}
                  </Text>
                ))
              ) : (
                <Text style={styles.metaValue}>No result notes yet.</Text>
              )}

              <Text style={styles.metaLabel}>Submitted</Text>
              <Text style={styles.metaValue}>{job.submittedAt || "Not submitted"}</Text>

              <Text style={styles.metaLabel}>Processing started</Text>
              <Text style={styles.metaValue}>{job.startedAt || "Not started"}</Text>

              <Text style={styles.metaLabel}>Completed</Text>
              <Text style={styles.metaValue}>{job.completedAt || "Not completed"}</Text>

              <Text style={styles.metaLabel}>Error</Text>
              <Text style={styles.metaValue}>{job.errorMessage || "No error recorded"}</Text>

              <View style={styles.actionRow}>
                <Pressable
                  style={[styles.actionButton, styles.approveButton]}
                  onPress={() => approveJob(job)}
                  disabled={!canApprove}
                >
                  <Text style={styles.approveButtonText}>Mark Approved</Text>
                </Pressable>

                <Pressable style={[styles.actionButton, styles.failButton]} onPress={() => failJob(job)}>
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
    backgroundColor: "#F3E8FF",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#D8B4FE",
    padding: 18,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 6,
    color: "#5B21B6",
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
    flex: 1,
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
  emptyText: {
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 18,
  },
  jobCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
  },
  jobHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    alignItems: "flex-start",
  },
  jobLabel: {
    color: "#7C3AED",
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
  approveButton: {
    backgroundColor: "#ECFCCB",
    borderColor: "#86EFAC",
  },
  approveButtonText: {
    color: "#166534",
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
