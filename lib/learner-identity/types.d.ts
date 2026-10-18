export type LearnerVisualIdentityContract = {
  contractVersion: "learner_visual_identity_contract_v1";
  implementationVersion: "phase_2_10_learner_continuity_v1";
  childId: string;
  learnerPackId: string;
  canonicalLearnerAssetId: string;
  canonicalLearnerSha256: string;
  learnerContinuityId: string;
  appearanceFingerprint: string;
  clothingContinuityId: string;
  source: Record<string, unknown>;
  caregiverSelectedVisualAttributes: Record<string, string> | null;
};

export declare function buildDefaultLearnerVisualIdentityContract(
  childId: string
): LearnerVisualIdentityContract;

export declare function validateLearnerVisualIdentityContract(
  contract: LearnerVisualIdentityContract,
  expectedChildId?: string | null
): LearnerVisualIdentityContract;
