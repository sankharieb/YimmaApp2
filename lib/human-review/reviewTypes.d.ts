export type ReviewDecision =
  | "APPROVED"
  | "REJECTED"
  | "REGENERATE"
  | "PROVIDER_UPGRADE_REQUIRED";

export type ReviewerRole =
  | "caregiver"
  | "admin"
  | "content_reviewer"
  | "therapist"
  | "developer";

export type ReviewReason =
  | "mascot_identity_drift"
  | "teaching_action_unclear"
  | "quality_below_target"
  | "sensory_clutter"
  | "wrong_environment"
  | "missing_child"
  | "missing_mascot"
  | "incorrect_object"
  | "poster_or_flashcard_output"
  | "text_artifacts"
  | "visual_distortion"
  | "unsafe_content"
  | "approved_for_prototype"
  | "approved_for_production"
  | "provider_quality_insufficient"
  | "other";

export type PublicationStatus =
  | "NOT_REVIEWED"
  | "PROTOTYPE_ONLY"
  | "PRODUCTION_APPROVED"
  | "REJECTED"
  | "REGENERATION_REQUESTED"
  | "PROVIDER_UPGRADE_REQUIRED";
