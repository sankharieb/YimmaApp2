import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadSelectedSharedChildProfile } from "./childProfileSpine";
import { createCareEpisodeStore, FACT_KEYS, type CareProfile } from "../lib/care-episodes/careEpisodeLoop";

// Same local persistence boundary as the shared profile, separate additive keys.
export const syntheticCareEpisodes = createCareEpisodeStore(AsyncStorage, "synthetic");
export const localCareEpisodes = createCareEpisodeStore(AsyncStorage, "local");

export async function loadCareProfileCandidate(): Promise<CareProfile | null> {
  const profile = await loadSelectedSharedChildProfile();
  if (!profile) return null;
  const saved = (await localCareEpisodes.read()).learners[profile.id];
  if (saved) return saved; // Never overwrite confirmed care preferences during import.
  const date = new Date(profile.updatedAt).toISOString();
  // Existing shared profile includes inferred/default fields. Import for review, not as confirmations.
  const values: Record<string, string | null> = {
    language: profile.communicationPreferences.voiceLanguage || null,
    interests: profile.motivationProfile.favoriteTopics.join(", ") || null,
    communication: null, routines: null, sensory: null, support: null, participation: null, breakSignal: null,
  };
  return { id: profile.id, name: profile.displayName, synthetic: false, revision: 0, updatedAt: date,
    sourceProfileRevision: profile.updatedAt, caregiverNotes: profile.caregiverNotes,
    facts: Object.fromEntries(FACT_KEYS.map((key) => [key, { value: values[key], status: values[key] ? "tentative_import" : "unknown", source: "existing_shared_profile_needs_confirmation", date }])),
    unknowns: ["Imported defaults and inferences need caregiver confirmation; diagnosis is not used for composition."],
  };
}
