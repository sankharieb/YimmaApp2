import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import {
  findLatestSceneGenerationJob,
  markGenerationJobApproved,
  seedSceneGenerationJobs,
  submitGenerationJobRecord,
  waitForSceneGenerationResult,
} from "../../ai/generationJobOrchestrator";
import {
  attachReadyRuntimeSceneAssets,
  generateLessonSceneAssetBundle,
} from "../../ai/lessonSceneAssetEngine";
import { generateMissionFromRequest } from "../../ai/missionBrain";
import { generateMediaBlueprintFromSceneScript } from "../../ai/mediaBlueprintEngine";
import { generateSceneScriptFromStoryboard } from "../../ai/sceneScriptEngine";
import { generateStoryboardFromMission } from "../../ai/storyboardEngine";
import { generateYimmaRenderPlan } from "../../ai/yimmaRenderPlanEngine";
import { YimmaMissionPlayer } from "../../components/native-renderer/YimmaMissionPlayer";
import { loadSceneGenerationJobs } from "../../data/sceneGenerationJobLibrary";
import type { LessonSceneAsset, LessonSceneAssetBundle } from "../../types/lesson-scene-asset";
import type { Mission } from "../../types/mission-brain";
import type { MediaBlueprint } from "../../types/media-blueprint";
import type { SceneScript } from "../../types/scene-script";
import type { SceneGenerationJob } from "../../types/scene-generation-job";
import type { Storyboard } from "../../types/storyboard";
import type { YimmaRenderPlan } from "../../types/yimma-render-plan";
import { ProductionLessonCreator } from "../../components/caregiver/ProductionLessonCreator";

const DEFAULT_REQUEST = "Teach my child how to brush hair.";

type PortalPhase =
  | "idle"
  | "creating"
  | "generating"
  | "attaching"
  | "ready"
  | "failed";

function getPhaseLabel(phase: PortalPhase, errorMessage: string) {
  if (phase === "creating") return "Creating lesson";
  if (phase === "generating") return "Generating image";
  if (phase === "attaching") return "Attaching lesson image";
  if (phase === "ready") return "Ready for review";
  if (phase === "failed") return errorMessage || "Failed";
  return "Waiting to create lesson";
}

function getSceneVisualSource(sceneAsset: LessonSceneAsset | null) {
  if (sceneAsset?.runtimeFullSceneAssetUri) {
    return { uri: sceneAsset.runtimeFullSceneAssetUri };
  }

  return (
    sceneAsset?.fullSceneImageSource ||
    sceneAsset?.imageSource ||
    sceneAsset?.composition?.backgroundSource ||
    sceneAsset?.fallbackImageSource ||
    null
  );
}

function LegacyLessonPlayerScreen() {
  const router = useRouter();
  const [requestText, setRequestText] = useState(DEFAULT_REQUEST);
  const [mission, setMission] = useState<Mission | null>(null);
  const [renderPlan, setRenderPlan] = useState<YimmaRenderPlan | null>(null);
  const [baseSceneAssetBundle, setBaseSceneAssetBundle] = useState<LessonSceneAssetBundle | null>(
    null
  );
  const [sceneAssetBundle, setSceneAssetBundle] = useState<LessonSceneAssetBundle | null>(null);
  const [portalPhase, setPortalPhase] = useState<PortalPhase>("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isLessonApproved, setIsLessonApproved] = useState(false);
  const [isPlayingLesson, setIsPlayingLesson] = useState(false);
  const [needsRegenerationMessage, setNeedsRegenerationMessage] = useState("");
  const [latestScene2Job, setLatestScene2Job] = useState<SceneGenerationJob | null>(null);
  const [latestJobs, setLatestJobs] = useState<SceneGenerationJob[]>([]);

  const refreshAttachedAssets = useCallback(
    async (bundleOverride?: LessonSceneAssetBundle | null) => {
      const bundle = bundleOverride ?? baseSceneAssetBundle;
      if (!bundle) {
        setSceneAssetBundle(null);
        setIsLessonApproved(false);
        setNeedsRegenerationMessage("");
        return {
          jobs: [],
          previewBundle: null,
        };
      }

      const jobs = await loadSceneGenerationJobs();
      const previewBundle = attachReadyRuntimeSceneAssets(bundle, jobs);
      const latestScene2Job = findLatestSceneGenerationJob(jobs, 2);
      const lessonApproved =
        latestScene2Job?.status === "approved" &&
        latestScene2Job.resultAsset?.status === "attached" &&
        Boolean(latestScene2Job.resultAsset?.assetUri);

      setSceneAssetBundle(previewBundle);
      setLatestJobs(jobs);
      setLatestScene2Job(latestScene2Job);
      setIsLessonApproved(Boolean(lessonApproved));
      if (lessonApproved) {
        setNeedsRegenerationMessage("");
      }

      return {
        jobs,
        previewBundle,
      };
    },
    [baseSceneAssetBundle]
  );

  const buildLessonArtifacts = useCallback(() => {
    const result = generateMissionFromRequest(requestText);

    if ("reason" in result) {
      return {
        error: result.reason,
      } as const;
    }

    const nextMission = result.mission;
    const nextStoryboard: Storyboard = generateStoryboardFromMission(nextMission);
    const nextSceneScript: SceneScript = generateSceneScriptFromStoryboard(nextStoryboard);
    const nextMediaBlueprint: MediaBlueprint =
      generateMediaBlueprintFromSceneScript(nextSceneScript);
    const nextRenderPlan = generateYimmaRenderPlan(nextMediaBlueprint);

    if (!nextRenderPlan) {
      return {
        error: "Lesson Player currently supports Brush Hair only.",
      } as const;
    }

    const nextBaseSceneAssetBundle = generateLessonSceneAssetBundle(nextRenderPlan);
    if (!nextBaseSceneAssetBundle) {
      return {
        error: "Lesson scene assets are not available for this mission yet.",
      } as const;
    }

    return {
      mission: nextMission,
      renderPlan: nextRenderPlan,
      baseSceneAssetBundle: nextBaseSceneAssetBundle,
    } as const;
  }, [requestText]);

  const generatePremiumLesson = useCallback(async () => {
    setIsPlayingLesson(false);
    setPortalPhase("creating");
    setStatusMessage("Preparing Brush Hair lesson scenes.");
    setErrorMessage("");
    setNeedsRegenerationMessage("");

    const lessonArtifacts = buildLessonArtifacts();
    if ("error" in lessonArtifacts) {
      setMission(null);
      setRenderPlan(null);
      setBaseSceneAssetBundle(null);
      setSceneAssetBundle(null);
      setIsLessonApproved(false);
      setPortalPhase("failed");
      setStatusMessage("");
      setErrorMessage(lessonArtifacts.error);
      return;
    }

    setMission(lessonArtifacts.mission);
    setRenderPlan(lessonArtifacts.renderPlan);
    setBaseSceneAssetBundle(lessonArtifacts.baseSceneAssetBundle);
    setSceneAssetBundle(lessonArtifacts.baseSceneAssetBundle);
    setIsLessonApproved(false);

    const seededJobs = await seedSceneGenerationJobs(lessonArtifacts.baseSceneAssetBundle);
    const targetSceneJob = findLatestSceneGenerationJob(seededJobs, 2);

    if (!targetSceneJob) {
      setPortalPhase("failed");
      setStatusMessage("");
      setErrorMessage("Scene 2 generation job could not be created.");
      return;
    }

    setPortalPhase("generating");
    setStatusMessage("Generating the premium lesson image for Scene 2.");

    if (targetSceneJob.status === "queued") {
      await submitGenerationJobRecord(targetSceneJob);
    }

    const { targetJob } = await waitForSceneGenerationResult(2, {
      maxAttempts: 10,
      pollIntervalMs: 1500,
    });

    if (!targetJob) {
      setPortalPhase("failed");
      setStatusMessage("");
      setErrorMessage("Scene 2 generation did not return a job result.");
      return;
    }

    if (targetJob.status === "failed") {
      setPortalPhase("failed");
      setStatusMessage("");
      setErrorMessage(targetJob.errorMessage || "Scene 2 image generation failed.");
      await refreshAttachedAssets(lessonArtifacts.baseSceneAssetBundle);
      return;
    }

    const hasRuntimeAsset =
      (targetJob.status === "generated" || targetJob.status === "approved") &&
      targetJob.resultAsset?.status === "attached" &&
      Boolean(targetJob.resultAsset?.assetUri);

    if (!hasRuntimeAsset) {
      setPortalPhase("failed");
      setStatusMessage("");
      setErrorMessage("Scene 2 did not attach a runtime lesson image.");
      await refreshAttachedAssets(lessonArtifacts.baseSceneAssetBundle);
      return;
    }

    setPortalPhase("attaching");
    setStatusMessage("Attaching the generated lesson image.");
    await refreshAttachedAssets(lessonArtifacts.baseSceneAssetBundle);
    setPortalPhase("ready");
    setStatusMessage("Review image before playing. Make sure Yimma looks correct.");
  }, [buildLessonArtifacts, refreshAttachedAssets]);

  const approveLesson = useCallback(async () => {
    const jobs = await loadSceneGenerationJobs();
    const targetJob = findLatestSceneGenerationJob(jobs, 2);

    if (
      !targetJob ||
      targetJob.status !== "generated" ||
      targetJob.resultAsset?.status !== "attached" ||
      !targetJob.resultAsset?.assetUri
    ) {
      setStatusMessage("Lesson approval is only available after a real generated image is attached.");
      return;
    }

    await markGenerationJobApproved(targetJob);
    await refreshAttachedAssets();
    setNeedsRegenerationMessage("");
    setStatusMessage("Lesson approved.");
  }, [refreshAttachedAssets]);

  const flagMascotMismatch = useCallback(() => {
    setNeedsRegenerationMessage("Needs regeneration: mascot does not match Yimma");
    setStatusMessage("Needs regeneration: mascot does not match Yimma");
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!baseSceneAssetBundle) return undefined;

      let active = true;

      const refresh = async () => {
        const { previewBundle } = await refreshAttachedAssets(baseSceneAssetBundle);
        if (!active || !previewBundle) return;
        setSceneAssetBundle(previewBundle);
      };

      refresh();

      return () => {
        active = false;
      };
    }, [baseSceneAssetBundle, refreshAttachedAssets])
  );

  const sceneTwoAsset =
    sceneAssetBundle?.scenes.find((scene) => scene.sceneNumber === 2) || null;
  const sceneTwoVisualSource = getSceneVisualSource(sceneTwoAsset);
  const hasAttachedRuntimePreview = Boolean(sceneTwoAsset?.runtimeFullSceneAssetUri);
  const canApproveLesson =
    portalPhase === "ready" && hasAttachedRuntimePreview && !isLessonApproved;
  const canPlayLesson =
    hasAttachedRuntimePreview && isLessonApproved && (portalPhase === "ready" || isLessonApproved);
  const showReviewWarning = hasAttachedRuntimePreview && !isLessonApproved;
  const providerReferenceAppliedStatus =
    latestScene2Job?.resultAsset?.mascotReferenceApplied === true
      ? "yes"
      : latestScene2Job?.resultAsset?.mascotReferenceApplied === false
        ? "no"
        : "pending";
  const providerReferenceFailureReason =
    latestScene2Job?.resultAsset?.mascotReferenceFailureReason || "";
  const generationId = latestScene2Job?.resultAsset?.generationId || "n/a";
  const provenance = latestScene2Job?.resultAsset?.provenance;
  const identityVerificationStatus =
    latestScene2Job?.resultAsset?.identityVerificationStatus || "not_run";
  const providerIdentityPreservedStatus =
    identityVerificationStatus === "manual_review"
      ? "manual review"
      : latestScene2Job?.resultAsset?.mascotIdentityPreserved === true
      ? "yes"
      : latestScene2Job?.resultAsset?.mascotIdentityPreserved === false
        ? "no"
        : "pending";
  const identityScore = latestScene2Job?.resultAsset?.identityScore;
  const characterIdentityScore = latestScene2Job?.resultAsset?.characterIdentityScore;
  const sceneIntegrationScore = latestScene2Job?.resultAsset?.sceneIntegrationScore;
  const sceneIntegrationStatus =
    latestScene2Job?.resultAsset?.sceneIntegrationStatus || "unknown";
  const sceneIntegrationFlags = latestScene2Job?.resultAsset?.sceneIntegrationFlags || [];
  const renderingStrategy = latestScene2Job?.resultAsset?.renderingStrategy || "unknown";
  const generationMode = latestScene2Job?.resultAsset?.generationMode || "unknown";
  const compositorVersion = latestScene2Job?.resultAsset?.compositorVersion || "unknown";
  const referenceThumbnailVisible =
    latestScene2Job?.resultAsset?.referenceThumbnailVisible === true
      ? "yes"
      : latestScene2Job?.resultAsset?.referenceThumbnailVisible === false
        ? "no"
        : "pending";
  const contactShadowApplied =
    latestScene2Job?.resultAsset?.contactShadowApplied === true
      ? "yes"
      : latestScene2Job?.resultAsset?.contactShadowApplied === false
        ? "no"
        : "pending";
  const floorAlignmentDelta = latestScene2Job?.resultAsset?.floorAlignmentDelta;
  const finalCharacterScale = latestScene2Job?.resultAsset?.finalCharacterScale;
  const identityFlags = latestScene2Job?.resultAsset?.identityFlags || [];
  const providerIdentityStatusNote =
    providerIdentityPreservedStatus === "manual review"
      ? "The verifier found partial mascot drift. Review the generated Yimma carefully before approving."
      : providerIdentityPreservedStatus === "no"
        ? "Reference image was attached, but mascot identity does not match the official Yimma axolotl closely enough."
      : "";
  const hasAnyReferenceFailure = latestJobs.some(
    (job) =>
      (job.status === "generated" || job.status === "approved") &&
      job.resultAsset?.mascotReferenceApplied === false
  );
  const hasAnyIdentityDrift = latestJobs.some(
    (job) =>
      (job.status === "generated" || job.status === "approved") &&
      job.resultAsset?.mascotIdentityPreserved === false
  );

  if (isPlayingLesson && renderPlan) {
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <YimmaMissionPlayer
          renderPlan={renderPlan}
          sceneAssetBundle={sceneAssetBundle}
          lessonTitle={mission?.title || "Brush Hair"}
          onReturnPress={() => setIsPlayingLesson(false)}
        />

        <Pressable style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Text style={styles.title}>Create Lesson</Text>
        <Text style={styles.sub}>
          Generate a premium Yimma lesson without using the debug job tools.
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
          onPress={generatePremiumLesson}
          disabled={!requestText.trim()}
        >
          <Text style={styles.primaryButtonText}>Generate Premium Lesson</Text>
        </Pressable>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Lesson status</Text>
        <Text style={styles.statusTitle}>{getPhaseLabel(portalPhase, errorMessage)}</Text>
        <Text style={styles.statusBody}>
          {errorMessage ||
            needsRegenerationMessage ||
            statusMessage ||
            "Yimma will create the scene jobs, generate the image, attach it, and prepare the lesson automatically."}
        </Text>
      </View>

      {mission && renderPlan ? (
        <View style={styles.card}>
          <Text style={styles.previewLabel}>Lesson Preview</Text>
          <Text style={styles.previewTitle}>{mission.title}</Text>
          <Text style={styles.previewText}>{mission.objective}</Text>

          {sceneTwoVisualSource ? (
            <View style={styles.previewVisualWrap}>
              <Image source={sceneTwoVisualSource} resizeMode="cover" style={styles.previewVisual} />
            </View>
          ) : null}

          <Text style={styles.previewMeta}>
            Scene 2 image source: {sceneTwoAsset?.runtimeFullSceneAssetUri ? "Generated runtime image" : "Fallback preview"}
          </Text>
          <Text style={styles.previewMeta}>Generation ID: {generationId}</Text>
          <Text style={styles.previewMeta}>
            Mascot reference: {sceneTwoAsset?.mascotReferenceRequired ? "official Yimma axolotl" : "disabled"}
          </Text>
          <Text style={styles.previewMeta}>
            Identity lock version: {sceneTwoAsset?.identityLockVersion || "not set"}
          </Text>
          <Text style={styles.previewMeta}>
            Reference applied by provider: {providerReferenceAppliedStatus}
          </Text>
          <Text style={styles.previewMeta}>
            Mascot identity preserved: {providerIdentityPreservedStatus}
          </Text>
          <Text style={styles.previewMeta}>
            Identity verification: {identityVerificationStatus}
          </Text>
          <Text style={styles.previewMeta}>
            Identity score: {identityScore ?? "n/a"}
          </Text>
          <Text style={styles.previewMeta}>
            Character identity score: {characterIdentityScore ?? "n/a"}
          </Text>
          <Text style={styles.previewMeta}>
            Scene integration score: {sceneIntegrationScore ?? "n/a"}
          </Text>
          <Text style={styles.previewMeta}>
            Scene integration status: {sceneIntegrationStatus}
          </Text>
          <Text style={styles.previewMeta}>
            Rendering strategy: {renderingStrategy}
          </Text>
          <Text style={styles.previewMeta}>
            Generation mode: {generationMode}
          </Text>
          <Text style={styles.previewMeta}>
            Compositor version: {compositorVersion}
          </Text>
          <Text style={styles.previewMeta}>
            Reference thumbnail visible: {referenceThumbnailVisible}
          </Text>
          <Text style={styles.previewMeta}>
            Contact shadow applied: {contactShadowApplied}
          </Text>
          <Text style={styles.previewMeta}>
            Floor alignment delta: {floorAlignmentDelta ?? "n/a"}
          </Text>
          <Text style={styles.previewMeta}>
            Final character scale: {finalCharacterScale ?? "n/a"}
          </Text>
          {provenance ? (
            <>
              <Text style={styles.previewMeta}>
                Provenance request: {provenance.stage_1_requestReceived || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance environment: {provenance.stage_2_environmentGenerated || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance compositor start: {provenance.stage_3_compositorCalled || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance compositor end: {provenance.stage_4_compositorFinished || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance stamped: {provenance.stage_5_imageStamped || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance saved: {provenance.stage_6_savedToFile || "n/a"}
              </Text>
              <Text style={styles.previewMeta}>
                Provenance returned: {provenance.stage_7_responseReturned || "n/a"}
              </Text>
            </>
          ) : null}
          {providerReferenceFailureReason ? (
            <Text style={styles.previewMeta}>
              Reference status note: {providerReferenceFailureReason}
            </Text>
          ) : null}
          {providerIdentityStatusNote ? (
            <Text style={styles.previewMeta}>
              Identity status note: {providerIdentityStatusNote}
            </Text>
          ) : null}
          {identityFlags.length ? (
            <Text style={styles.previewMeta}>
              Identity flags: {identityFlags.join(", ")}
            </Text>
          ) : null}
          {sceneIntegrationFlags.length ? (
            <Text style={styles.previewMeta}>
              Scene integration flags: {sceneIntegrationFlags.join(", ")}
            </Text>
          ) : null}

          {showReviewWarning ? (
            <View style={styles.warningCard}>
              <Text style={styles.warningTitle}>
                {needsRegenerationMessage || "Review image before playing. Make sure Yimma looks correct."}
              </Text>
              <Text style={styles.warningBody}>
                Approve Lesson only if the preview uses the real approved Yimma axolotl mascot with the correct pale pink body, side gill frills, purple eyes, face, and proportions.
              </Text>
              {providerReferenceAppliedStatus !== "yes" ? (
                <Text style={styles.warningBody}>
                  Mascot consistency is not guaranteed until the provider confirms the real Yimma reference image was applied.
                </Text>
              ) : null}
              {hasAnyReferenceFailure ? (
                <Text style={styles.warningBody}>
                  One or more scenes could not apply the official Yimma mascot reference. Review before approving.
                </Text>
              ) : null}
              {hasAnyIdentityDrift ? (
                <Text style={styles.warningBody}>
                  The provider used the reference image, but mascot identity is not yet verified. Do not approve if Yimma&apos;s head shape, eyes, freckles, gill frills, mouth, or body proportions drift from the reference.
                </Text>
              ) : null}
            </View>
          ) : null}

          <View style={styles.actionStack}>
            <Pressable
              style={[styles.primaryButton, !canPlayLesson && styles.buttonDisabled]}
              onPress={() => setIsPlayingLesson(true)}
              disabled={!canPlayLesson}
            >
              <Text style={styles.primaryButtonText}>Play Lesson</Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={generatePremiumLesson}
            >
              <Text style={styles.secondaryButtonText}>Regenerate Scene</Text>
            </Pressable>

            {showReviewWarning ? (
              <Pressable style={styles.regenerateWarningButton} onPress={flagMascotMismatch}>
                <Text style={styles.regenerateWarningButtonText}>Mascot Looks Wrong</Text>
              </Pressable>
            ) : null}

            <Pressable
              style={[
                styles.secondaryButton,
                !canApproveLesson && styles.buttonDisabled,
              ]}
              onPress={approveLesson}
              disabled={!canApproveLesson}
            >
              <Text style={styles.secondaryButtonText}>
                {isLessonApproved ? "Lesson Approved" : "Approve Lesson"}
              </Text>
            </Pressable>

            {portalPhase === "failed" ? (
              <Pressable style={styles.secondaryButton} onPress={generatePremiumLesson}>
                <Text style={styles.secondaryButtonText}>Try Again</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      <Pressable style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backButtonText}>Back</Text>
      </Pressable>
    </ScrollView>
  );
}

void LegacyLessonPlayerScreen;

export default function LessonPlayerScreen() {
  return <ProductionLessonCreator />;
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
    backgroundColor: "#DBEAFE",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#93C5FD",
    padding: 18,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: "#111827",
  },
  sub: {
    marginTop: 6,
    color: "#1D4ED8",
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
  statusCard: {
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
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  secondaryButtonText: {
    color: "#0F172A",
    fontWeight: "900",
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  statusLabel: {
    color: "#92400E",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontSize: 11,
  },
  statusTitle: {
    marginTop: 8,
    color: "#111827",
    fontWeight: "900",
    fontSize: 22,
  },
  statusBody: {
    marginTop: 8,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },
  previewLabel: {
    color: "#92400E",
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    fontSize: 11,
  },
  previewTitle: {
    marginTop: 8,
    color: "#111827",
    fontWeight: "900",
    fontSize: 22,
  },
  previewText: {
    marginTop: 8,
    color: "#4B5563",
    fontWeight: "700",
    lineHeight: 20,
  },
  previewVisualWrap: {
    marginTop: 14,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#E0F2FE",
  },
  previewVisual: {
    width: "100%",
    height: 240,
  },
  previewMeta: {
    marginTop: 10,
    color: "#475569",
    fontWeight: "700",
    lineHeight: 18,
  },
  warningCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#F59E0B",
    backgroundColor: "#FFF7ED",
    padding: 12,
  },
  warningTitle: {
    color: "#9A3412",
    fontWeight: "900",
    lineHeight: 18,
  },
  warningBody: {
    marginTop: 6,
    color: "#7C2D12",
    fontWeight: "700",
    lineHeight: 18,
  },
  actionStack: {
    marginTop: 12,
    gap: 10,
  },
  regenerateWarningButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FEF2F2",
  },
  regenerateWarningButtonText: {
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
