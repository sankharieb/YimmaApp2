import { useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  YIMMA_OS_ENABLED,
  getYimmaOsApiDiagnostics,
  resolveYimmaOsApiUrl,
} from "../../lib/config/yimmaOsConfig";
import {
  YimmaOsClientError,
  createMissionReview,
  createMission,
  healthCheck,
  inspectMission,
  regenerateMission,
  runMission,
  type YimmaOsMissionInspector,
} from "../../lib/yimma-os/yimmaOsClient";

type RunState = "idle" | "running" | "done" | "failed";

const REVIEWER = {
  reviewerId: "michel_local",
  reviewerRole: "developer",
} as const;

const REVIEW_REASON_OPTIONS = [
  { label: "Mascot Identity Drift", value: "mascot_identity_drift" },
  { label: "Teaching Action Unclear", value: "teaching_action_unclear" },
  { label: "Quality Below Target", value: "quality_below_target" },
  { label: "Sensory Clutter", value: "sensory_clutter" },
  { label: "Poster/Flashcard Output", value: "poster_or_flashcard_output" },
  { label: "Provider Quality Insufficient", value: "provider_quality_insufficient" },
] as const;

const STAGE_LABELS: Array<{
  key: string;
  matcher: (timeline: Array<Record<string, unknown>>, inspector: YimmaOsMissionInspector) => Record<string, unknown> | null;
}> = [
  {
    key: "Mission Created",
    matcher: (timeline) => (timeline.find((entry) => entry.eventType === "MissionCreated") as Record<string, unknown>) || null,
  },
  {
    key: "Mission Queued",
    matcher: (timeline) => (timeline.find((entry) => entry.eventType === "MissionQueued") as Record<string, unknown>) || null,
  },
  {
    key: "Pipeline Started",
    matcher: (timeline) => (timeline.find((entry) => entry.eventType === "PipelineStarted") as Record<string, unknown>) || null,
  },
  {
    key: "Development Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "DevelopmentSnapshot") || null,
  },
  {
    key: "Growth Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "GrowthPlan") || null,
  },
  {
    key: "Lesson Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "LessonBlueprint") || null,
  },
  {
    key: "Performance Blueprint",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "PerformanceBlueprint") || null,
  },
  {
    key: "Experience Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "QualityReport") || null,
  },
  {
    key: "Director Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "DirectionBlueprint") || null,
  },
  {
    key: "Character Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "CharacterPerformance") || null,
  },
  {
    key: "Render Brain",
    matcher: (_timeline, inspector) =>
      inspector.artifacts.find((entry) => entry.contractType === "RenderPlan") || null,
  },
  {
    key: "Provider Planning",
    matcher: (timeline) =>
      (timeline.find((entry) => entry.eventType === "ProviderPlanningCompleted") as Record<string, unknown>) || null,
  },
  {
    key: "Provider Execution",
    matcher: (timeline) =>
      (timeline.find((entry) => entry.eventType === "ProviderExecutionCompleted") as Record<string, unknown>) || null,
  },
  {
    key: "Quality Review",
    matcher: (timeline) =>
      (timeline.find((entry) => entry.eventType === "QualityPassed") as Record<string, unknown>) || null,
  },
  {
    key: "Approved",
    matcher: (timeline) => (timeline.find((entry) => entry.eventType === "Approved") as Record<string, unknown>) || null,
  },
  {
    key: "Completed",
    matcher: (timeline) =>
      (timeline.find((entry) => entry.eventType === "MissionCompleted") as Record<string, unknown>) || null,
  },
];

function formatMetric(value: unknown) {
  if (typeof value === "number") {
    return String(Math.round(value));
  }
  return String(value ?? "n/a");
}

function formatStageTimestamp(entry: Record<string, unknown> | null) {
  const timestamp = entry?.timestamp || entry?.createdAt || entry?.producedAt;
  return typeof timestamp === "string" ? timestamp : "n/a";
}

const TEST_INPUT = {
  childId: "marcus_demo",
  requestedSkill: "brush_hair",
  requestedBy: "caregiver",
  priority: 1,
  metadata: {
    source: "expo_feature_flag_test",
  },
};

export default function YimmaOsTestScreen() {
  const [runState, setRunState] = useState<RunState>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<{
    missionId: string;
    status: string;
    artifactCount: number;
    executionMode: string;
    executionModeSource?: string;
    timelineEventCount: number;
  } | null>(null);
  const [inspector, setInspector] = useState<YimmaOsMissionInspector | null>(null);
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [regenerationBusy, setRegenerationBusy] = useState(false);
  const [selectedUpgradeProfileId, setSelectedUpgradeProfileId] = useState<string | null>(null);

  const flagSummary = useMemo(
    () => {
      const diagnostics = getYimmaOsApiDiagnostics();
      const summary = {
        enabled: YIMMA_OS_ENABLED,
        configuredApiUrl: diagnostics.configuredApiUrl || "not set",
        resolvedApiUrl: resolveYimmaOsApiUrl(),
        detectedExpoHostIp: diagnostics.detectedExpoHostIp || "not detected",
      };
      console.log("[YIMMA OS] Test screen diagnostics:", summary);
      return summary;
    },
    []
  );

  async function handleRunMission() {
    setRunState("running");
    setMessage("Checking YIMMA OS API...");
    setResult(null);
    setInspector(null);
    setSelectedReasons([]);
    setSelectedUpgradeProfileId(null);

    try {
      await healthCheck();
      setMessage("Creating mission...");
      const created = await createMission(TEST_INPUT);

      setMessage("Running mission...");
      const runResult = await runMission(created.missionId);

      setMessage("Loading mission inspector...");
      const missionInspector = await inspectMission(created.missionId);

      setResult({
        missionId: created.missionId,
        status: missionInspector.status,
        artifactCount: missionInspector.artifactCount,
        executionMode: missionInspector.executionMode,
        executionModeSource: missionInspector.executionModeSource,
        timelineEventCount: missionInspector.timeline.length,
      });
      setInspector(missionInspector);
      setSelectedUpgradeProfileId(
        missionInspector.regeneration?.availableProviderProfiles?.[0]?.profileId || null
      );
      setRunState("done");
      setMessage("YIMMA OS test mission completed.");
    } catch (error) {
      const clientError =
        error instanceof YimmaOsClientError
          ? error
          : new YimmaOsClientError(
              "UNKNOWN_ERROR",
              "YIMMA OS test mission failed.",
              error
            );
      setRunState("failed");
      setMessage(clientError.message);
    }
  }

  function toggleReason(reason: string) {
    setSelectedReasons((current) =>
      current.includes(reason)
        ? current.filter((entry) => entry !== reason)
        : [...current, reason]
    );
  }

  async function submitReview(decision: string, reasons: string[]) {
    if (!inspector?.providerExecutionDiagnostics?.providerExecutionResultId || !result?.missionId) {
      setMessage("ProviderExecutionResult is not available for review.");
      return;
    }

    setReviewBusy(true);
    setMessage("Saving human review...");
    try {
      await createMissionReview(result.missionId, {
        providerExecutionResultId: inspector.providerExecutionDiagnostics.providerExecutionResultId,
        reviewerId: REVIEWER.reviewerId,
        reviewerRole: REVIEWER.reviewerRole,
        decision,
        reasons,
        notes: "",
      });
      const refreshedInspector = await inspectMission(result.missionId);
      setInspector(refreshedInspector);
      setSelectedReasons([]);
      if (
        refreshedInspector.regeneration?.providerUpgradeRequired &&
        refreshedInspector.regeneration.availableProviderProfiles.length > 0
      ) {
        setSelectedUpgradeProfileId(
          refreshedInspector.regeneration.availableProviderProfiles[0]?.profileId || null
        );
      } else {
        setSelectedUpgradeProfileId(null);
      }
      setMessage("Human review saved.");
    } catch (error) {
      const clientError =
        error instanceof YimmaOsClientError
          ? error
          : new YimmaOsClientError("UNKNOWN_ERROR", "Failed to save human review.", error);
      setMessage(clientError.message);
    } finally {
      setReviewBusy(false);
    }
  }

  async function handleRegenerateMission() {
    if (!result?.missionId || !inspector?.regeneration?.actionable) {
      setMessage("This mission is not ready for regeneration.");
      return;
    }
    setRegenerationBusy(true);
    setMessage("Running regeneration...");
    try {
      const regenerationInput =
        inspector.regeneration.providerUpgradeRequired
          ? {
              reviewId: inspector.regeneration.reviewId || undefined,
              providerProfileId: selectedUpgradeProfileId || undefined,
              requestedBy: REVIEWER.reviewerId,
            }
          : {
              reviewId: inspector.regeneration.reviewId || undefined,
              requestedBy: REVIEWER.reviewerId,
            };
      const regenerationResult = await regenerateMission(result.missionId, regenerationInput);
      const refreshedInspector = await inspectMission(regenerationResult.newMissionId);
      setInspector(refreshedInspector);
      setResult({
        missionId: regenerationResult.newMissionId,
        status: refreshedInspector.status,
        artifactCount: refreshedInspector.artifactCount,
        executionMode: refreshedInspector.executionMode,
        executionModeSource: refreshedInspector.executionModeSource,
        timelineEventCount: refreshedInspector.timeline.length,
      });
      setSelectedReasons([]);
      setSelectedUpgradeProfileId(
        refreshedInspector.regeneration?.availableProviderProfiles?.[0]?.profileId || null
      );
      setMessage(`Regeneration attempt ${regenerationResult.regenerationAttempt} completed.`);
    } catch (error) {
      const clientError =
        error instanceof YimmaOsClientError
          ? error
          : new YimmaOsClientError(
              "UNKNOWN_ERROR",
              "Failed to regenerate mission.",
              error
            );
      setMessage(clientError.message);
    } finally {
      setRegenerationBusy(false);
    }
  }

  if (!YIMMA_OS_ENABLED) {
    return (
      <View style={styles.disabledWrap}>
        <Text style={styles.title}>YIMMA OS Test Mission</Text>
        <Text style={styles.body}>
          YIMMA OS is disabled. Enable the feature flag in
          {" "}
          <Text style={styles.code}>lib/config/yimmaOsConfig.ts</Text>
          {" "}
          or set
          {" "}
          <Text style={styles.code}>EXPO_PUBLIC_YIMMA_OS_ENABLED=true</Text>.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>YIMMA OS Test Mission</Text>
      <Text style={styles.body}>
        Runs the YIMMA OS test mission path without touching the legacy generation flow.
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Feature Flag</Text>
        <Text style={styles.row}>Enabled: {flagSummary.enabled ? "yes" : "no"}</Text>
        <Text style={styles.row}>Configured API URL: {flagSummary.configuredApiUrl}</Text>
        <Text style={styles.row}>Resolved API URL: {flagSummary.resolvedApiUrl}</Text>
        <Text style={styles.row}>Detected Expo Host IP: {flagSummary.detectedExpoHostIp}</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Test Input</Text>
        <Text style={styles.row}>Child: {TEST_INPUT.childId}</Text>
        <Text style={styles.row}>Skill: {TEST_INPUT.requestedSkill}</Text>
        <Text style={styles.row}>Requested by: {TEST_INPUT.requestedBy}</Text>
        <Text style={styles.row}>Priority: {String(TEST_INPUT.priority)}</Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={handleRunMission}
        disabled={runState === "running"}
        style={[styles.button, runState === "running" ? styles.buttonDisabled : null]}
      >
        <Text style={styles.buttonText}>
          {runState === "running" ? "Running YIMMA OS Test Mission..." : "Run YIMMA OS Test Mission"}
        </Text>
      </Pressable>

      {!!message ? (
        <View style={[styles.card, runState === "failed" ? styles.errorCard : null]}>
          <Text style={styles.cardTitle}>Status</Text>
          <Text style={styles.row}>{message}</Text>
        </View>
      ) : null}

      {result ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mission Result</Text>
          <Text style={styles.row}>Mission ID: {result.missionId}</Text>
          <Text style={styles.row}>Status: {result.status}</Text>
          <Text style={styles.row}>Artifact Count: {String(result.artifactCount)}</Text>
          <Text style={styles.row}>Execution Mode: {result.executionMode}</Text>
          <Text style={styles.row}>Provider Mode Source: {result.executionModeSource || "unknown"}</Text>
          <Text style={styles.row}>Timeline Event Count: {String(result.timelineEventCount)}</Text>
        </View>
      ) : null}

      {inspector ? (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Mission Inspector</Text>
            <Text style={styles.row}>Mission: {inspector.requestedSkill}</Text>
            <Text style={styles.row}>Status: {inspector.status}</Text>
            <Text style={styles.row}>Execution Mode: {inspector.executionMode}</Text>
            <Text style={styles.row}>
              Provider Mode Source: {inspector.executionModeSource || "unknown"}
            </Text>
            <Text style={styles.row}>
              Quality Status: {inspector.qualityAssessment?.qualityStatus || "n/a"}
            </Text>
            <Text style={styles.row}>
              Provider Quality Tier: {inspector.qualityAssessment?.providerQualityTier || "n/a"}
            </Text>
            <Text style={styles.row}>
              Requires Human Review: {inspector.qualityAssessment ? (inspector.qualityAssessment.requiresHumanReview ? "yes" : "no") : "n/a"}
            </Text>
            <Text style={styles.row}>
              Recommended Action: {inspector.qualityAssessment?.recommendedAction || "n/a"}
            </Text>
            <Text style={styles.row}>Artifacts: {String(inspector.artifactCount)}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Generated Image</Text>
            {inspector.generatedImage.available ? (
              <Image
                source={{ uri: `data:image/${inspector.generatedImage.format};base64,${inspector.generatedImage.data}` }}
                style={styles.generatedImage}
                resizeMode="contain"
              />
            ) : (
              <>
                <Text style={styles.row}>No image generated.</Text>
                <Text style={styles.row}>Running in: {inspector.executionMode}</Text>
                <Text style={styles.row}>
                  Reason: {"reason" in inspector.generatedImage ? inspector.generatedImage.reason : "n/a"}
                </Text>
              </>
            )}
            <Text style={styles.row}>
              ProviderExecutionResult Mode: {inspector.generatedImage.available ? inspector.generatedImage.providerExecutionMode || "n/a" : "n/a"}
            </Text>
            <Text style={styles.row}>
              Image Kind: {inspector.generatedImage.available ? inspector.generatedImage.kind || "n/a" : "n/a"}
            </Text>
            <Text style={styles.row}>
              Contains Mascot Reference: {inspector.generatedImage.available && inspector.generatedImage.containsMascotReference ? "yes" : "no"}
            </Text>
          </View>

          {inspector.lessonVisualSequence ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Six-Scene Lesson Pilot</Text>
              <Text style={styles.row}>
                Lesson Production ID: {inspector.lessonVisualSequence.lessonProductionId}
              </Text>
              <Text style={styles.row}>
                Sequence Status: {inspector.lessonVisualSequence.status}
              </Text>
              <Text style={styles.row}>
                Scene Count: {String(inspector.lessonVisualSequence.sceneCount)}
              </Text>
              {inspector.lessonVisualSequence.status === "FAILED" ? (
                <>
                  <Text style={styles.errorRow}>
                    Error Code: {inspector.lessonVisualSequence.error?.code || "unknown"}
                  </Text>
                  <Text style={styles.errorRow}>
                    {inspector.lessonVisualSequence.error?.message ||
                      "Lesson production failed."}
                  </Text>
                  {(inspector.lessonVisualSequence.error?.missingOrInvalidPoses || []).map(
                    (poseFailure, index) => (
                      <Text
                        key={`${String(poseFailure.code || "unknown_error")}:${String(
                          poseFailure.poseId || "unknown_pose"
                        )}:${String(poseFailure.sceneIndex || "unknown_scene")}:${index}`}
                        style={styles.errorRow}
                      >
                        Scene {String(poseFailure.sceneIndex || "n/a")} • {String(
                          poseFailure.poseId || "unknown_pose"
                        )} • {String(poseFailure.code || "unknown_error")}
                      </Text>
                    )
                  )}
                  {(inspector.lessonVisualSequence.sceneDiagnostics || []).map(
                    (diagnostic, index) => (
                      <View
                        key={`${String(diagnostic.semanticPose || "unknown_pose")}:${String(
                          diagnostic.sceneIndex || "unknown_scene"
                        )}:${index}`}
                        style={styles.lessonSceneCard}
                      >
                        <Text style={styles.lessonSceneTitle}>
                          Scene {String(diagnostic.sceneIndex || "n/a")} Pose Diagnostics
                        </Text>
                        <Text style={styles.row}>Semantic Pose: {String(diagnostic.semanticPose || "n/a")}</Text>
                        <Text style={styles.row}>Resolved Asset ID: {String(diagnostic.resolvedAssetId || "not resolved")}</Text>
                        <Text style={styles.row}>Resolved Asset Path: {String(diagnostic.relativePath || "not resolved")}</Text>
                        <Text style={styles.row}>Detected Format: {String(diagnostic.detectedFormat || "n/a")}</Text>
                        <Text style={styles.row}>Has Transparency: {diagnostic.hasTransparentPixels ? "yes" : "no"}</Text>
                        <Text style={styles.row}>Production Eligible: {diagnostic.productionEligible ? "yes" : "no"}</Text>
                      </View>
                    )
                  )}
                </>
              ) : null}
              {inspector.lessonVisualSequence.sceneAssets.map((sceneAsset) => (
                <View key={sceneAsset.sceneAssetId} style={styles.lessonSceneCard}>
                  <Text style={styles.lessonSceneTitle}>
                    Scene {String(sceneAsset.sceneIndex)}: {sceneAsset.title}
                  </Text>
                  <Text style={styles.row}>Purpose: {sceneAsset.purpose}</Text>
                  <Text style={styles.row}>Pose: {sceneAsset.poseId || "n/a"}</Text>
                  <Text style={styles.row}>Semantic Pose: {sceneAsset.poseDiagnostics?.semanticPose || "n/a"}</Text>
                  <Text style={styles.row}>Resolved Asset ID: {sceneAsset.poseDiagnostics?.resolvedAssetId || "n/a"}</Text>
                  <Text style={styles.row}>Resolved Asset Path: {sceneAsset.poseDiagnostics?.relativePath || "n/a"}</Text>
                  <Text style={styles.row}>Detected Format: {sceneAsset.poseDiagnostics?.detectedFormat || "n/a"}</Text>
                  <Text style={styles.row}>Has Transparency: {sceneAsset.poseDiagnostics?.hasTransparentPixels ? "yes" : "no"}</Text>
                  <Text style={styles.row}>Production Eligible: {sceneAsset.poseDiagnostics?.productionEligible ? "yes" : "no"}</Text>
                  {sceneAsset.previewImage?.available ? (
                    <Image
                      source={{
                        uri: `data:image/${sceneAsset.previewImage.format};base64,${sceneAsset.previewImage.data}`,
                      }}
                      style={styles.lessonSceneImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={styles.row}>Scene preview unavailable.</Text>
                  )}
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Human Review</Text>
            <Text style={styles.row}>
              Quality Status: {inspector.qualityAssessment?.qualityStatus || "n/a"}
            </Text>
            <Text style={styles.row}>
              Human Review Status: {inspector.humanReview?.reviewed ? "reviewed" : "not reviewed"}
            </Text>
            <Text style={styles.row}>
              Publication Status: {inspector.humanReview?.publicationStatus || "NOT_REVIEWED"}
            </Text>
            <Text style={styles.row}>
              Official Asset Eligible: {inspector.humanReview?.officialAssetEligible ? "yes" : "no"}
            </Text>
            {inspector.humanReview?.reviewed ? (
              <>
                <Text style={styles.row}>Decision: {inspector.humanReview.decision || "n/a"}</Text>
                <Text style={styles.row}>
                  Reasons: {(inspector.humanReview.reasons || []).join(", ") || "none"}
                </Text>
              </>
            ) : null}

            <View style={styles.reasonGrid}>
              {REVIEW_REASON_OPTIONS.map((option) => {
                const selected = selectedReasons.includes(option.value);
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => toggleReason(option.value)}
                    style={[styles.reasonChip, selected ? styles.reasonChipSelected : null]}
                  >
                    <Text
                      style={[
                        styles.reasonChipText,
                        selected ? styles.reasonChipTextSelected : null,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.reviewActions}>
              <Pressable
                onPress={() => submitReview("APPROVED", ["approved_for_prototype"])}
                disabled={reviewBusy}
                style={[styles.secondaryButton, reviewBusy ? styles.buttonDisabled : null]}
              >
                <Text style={styles.secondaryButtonText}>Approve for Prototype</Text>
              </Pressable>
              <Pressable
                onPress={() => submitReview("APPROVED", ["approved_for_production"])}
                disabled={reviewBusy}
                style={[styles.secondaryButton, reviewBusy ? styles.buttonDisabled : null]}
              >
                <Text style={styles.secondaryButtonText}>Approve for Production</Text>
              </Pressable>
              <Pressable
                onPress={() => submitReview("REJECTED", selectedReasons)}
                disabled={reviewBusy || selectedReasons.length === 0}
                style={[styles.secondaryButton, styles.warnButton, reviewBusy || selectedReasons.length === 0 ? styles.buttonDisabled : null]}
              >
                <Text style={styles.secondaryButtonText}>Reject</Text>
              </Pressable>
              <Pressable
                onPress={() => submitReview("REGENERATE", selectedReasons)}
                disabled={reviewBusy || selectedReasons.length === 0}
                style={[styles.secondaryButton, styles.warnButton, reviewBusy || selectedReasons.length === 0 ? styles.buttonDisabled : null]}
              >
                <Text style={styles.secondaryButtonText}>Regenerate</Text>
              </Pressable>
              <Pressable
                onPress={() => submitReview("PROVIDER_UPGRADE_REQUIRED", selectedReasons)}
                disabled={reviewBusy || selectedReasons.length === 0}
                style={[styles.secondaryButton, styles.warnButton, reviewBusy || selectedReasons.length === 0 ? styles.buttonDisabled : null]}
              >
                <Text style={styles.secondaryButtonText}>Require Better Provider</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Regeneration</Text>
            <Text style={styles.row}>
              Actionable Review: {inspector.regeneration?.actionable ? "yes" : "no"}
            </Text>
            <Text style={styles.row}>
              Actionable Decision: {inspector.regeneration?.decision || "n/a"}
            </Text>
            {inspector.regeneration?.providerUpgradeRequired ? (
              <>
                <Text style={styles.row}>Provider upgrade required before regeneration.</Text>
                {inspector.regeneration.availableProviderProfiles.length > 0 ? (
                  <View style={styles.reasonGrid}>
                    {inspector.regeneration.availableProviderProfiles.map((profile) => {
                      const selected = selectedUpgradeProfileId === profile.profileId;
                      return (
                        <Pressable
                          key={profile.profileId}
                          onPress={() => setSelectedUpgradeProfileId(profile.profileId)}
                          style={[styles.reasonChip, selected ? styles.reasonChipSelected : null]}
                        >
                          <Text
                            style={[
                              styles.reasonChipText,
                              selected ? styles.reasonChipTextSelected : null,
                            ]}
                          >
                            {profile.profileId} ({profile.highestSupportedQualityTier || "n/a"})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={styles.row}>No higher-quality provider is currently configured.</Text>
                )}
              </>
            ) : inspector.regeneration?.actionable ? (
              <Text style={styles.row}>Regenerate with Current Selection is available.</Text>
            ) : (
              <Text style={styles.row}>Create a REGENERATE or PROVIDER_UPGRADE_REQUIRED review first.</Text>
            )}
            <Pressable
              onPress={handleRegenerateMission}
              disabled={
                regenerationBusy ||
                !inspector.regeneration?.actionable ||
                (inspector.regeneration.providerUpgradeRequired &&
                  (!selectedUpgradeProfileId ||
                    inspector.regeneration.noHigherQualityProviderConfigured))
              }
              style={[
                styles.secondaryButton,
                styles.warnButton,
                regenerationBusy ||
                !inspector.regeneration?.actionable ||
                (inspector.regeneration.providerUpgradeRequired &&
                  (!selectedUpgradeProfileId ||
                    inspector.regeneration.noHigherQualityProviderConfigured))
                  ? styles.buttonDisabled
                  : null,
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {inspector.regeneration?.providerUpgradeRequired
                  ? "Regenerate with Upgraded Provider"
                  : "Regenerate with Current Selection"}
              </Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Lineage</Text>
            <Text style={styles.row}>
              Root Mission: {inspector.lineage?.rootMissionId || inspector.missionId}
            </Text>
            <Text style={styles.row}>
              Parent Mission: {inspector.lineage?.parentMissionId || "none"}
            </Text>
            <Text style={styles.row}>
              Regeneration Attempt: {String(inspector.lineage?.regenerationAttempt ?? 0)}
            </Text>
            {(inspector.lineage?.children || []).length > 0 ? (
              inspector.lineage?.children.map((child) => (
                <Text key={child.missionId} style={styles.row}>
                  Child: {child.missionId} • Attempt {String(child.regenerationAttempt)} • {child.status}
                </Text>
              ))
            ) : (
              <Text style={styles.row}>No child regenerations recorded yet.</Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pipeline Stages</Text>
            {STAGE_LABELS.map((stage) => {
              const match = stage.matcher(inspector.timeline, inspector);
              const present = Boolean(match);
              return (
                <View key={stage.key} style={styles.stageRow}>
                  <Text style={styles.stageLabel}>
                    {present ? "✓" : "•"} {stage.key}
                  </Text>
                  <Text style={styles.stageMeta}>
                    {present ? formatStageTimestamp(match) : "not present"}
                  </Text>
                </View>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Telemetry Summary</Text>
            <Text style={styles.row}>
              Pipeline Duration: {formatMetric(inspector.telemetry?.pipelineDuration)}
            </Text>
            <Text style={styles.row}>
              Provider Planning Duration: {formatMetric(inspector.telemetry?.providerPlanningDuration)}
            </Text>
            <Text style={styles.row}>
              Provider Execution Duration: {formatMetric(inspector.telemetry?.providerExecutionDuration)}
            </Text>
            <Text style={styles.row}>
              Total Mission Duration: {formatMetric(inspector.telemetry?.totalMissionDuration)}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Artifacts</Text>
            {inspector.artifacts.map((artifact, index) => (
              <Text
                key={`${String(artifact.contractType || "unknown")}:${String(
                  artifact.artifactId || "missing"
                )}:${index}`}
                style={styles.row}
              >
                {String(artifact.contractType || "unknown")} • {String(artifact.artifactId || "n/a")}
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
    paddingBottom: 40,
    gap: 12,
  },
  disabledWrap: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    padding: 16,
    justifyContent: "center",
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: "#111827",
  },
  body: {
    color: "#4B5563",
    lineHeight: 21,
    fontWeight: "600",
  },
  code: {
    fontWeight: "900",
    color: "#111827",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
    gap: 8,
  },
  errorCard: {
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },
  row: {
    color: "#374151",
    fontWeight: "700",
    lineHeight: 20,
  },
  errorRow: {
    color: "#B91C1C",
    fontWeight: "800",
    lineHeight: 20,
  },
  stageRow: {
    gap: 4,
    paddingVertical: 4,
  },
  stageLabel: {
    color: "#111827",
    fontWeight: "800",
    lineHeight: 20,
  },
  stageMeta: {
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
  },
  button: {
    backgroundColor: "#111827",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 15,
  },
  generatedImage: {
    width: 320,
    height: 320,
    borderRadius: 12,
    alignSelf: "center",
  },
  lessonSceneCard: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  lessonSceneTitle: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 14,
  },
  lessonSceneImage: {
    width: "100%",
    height: 180,
    borderRadius: 14,
    backgroundColor: "#F3F4F6",
  },
  reasonGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  reasonChip: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
  },
  reasonChipSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  reasonChipText: {
    color: "#374151",
    fontWeight: "800",
    fontSize: 12,
  },
  reasonChipTextSelected: {
    color: "#FFFFFF",
  },
  reviewActions: {
    gap: 8,
  },
  secondaryButton: {
    backgroundColor: "#E5E7EB",
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 14,
  },
  warnButton: {
    backgroundColor: "#FEE2E2",
  },
});
