// app/(tabs)/profile.tsx
import { useEffect, useState } from "react";
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  createSharedChildId,
  loadPersistedSharedChildProfile,
  saveSharedChildProfile,
} from "../../domain/childProfileSpine";
import {
  loadCaregiverSettings,
  saveCaregiverSettings,
} from "../../domain/caregiverSettingsSpine";
import type {
  YimmaChildProfile,
  YimmaCompanionWarningPreference,
  YimmaFadeCadence,
  YimmaInstructionStyle,
  YimmaMagicPlaybackStyle,
  YimmaRoutinePace,
  YimmaSensoryMode,
  YimmaTeachingStrictness,
  YimmaToolbarAlignment,
  YimmaVoiceLanguage,
} from "../../domain/coreSpine";

// ---------- Presets ----------
const FAVORITE_PRESETS = [
  "Trains",
  "Numbers",
  "Animals",
  "Drawing",
  "Music",
  "Video games",
  "Reading",
  "Puzzles",
];

const FOCUS_PRESETS = [
  "Communication",
  "Self-care",
  "School skills",
  "Safety in community",
  "Emotional regulation",
  "Friendship",
  "Daily routines",
];

const COMMUNICATION_MODE_PRESETS = [
  "drawing",
  "speech",
  "gesture",
  "visual choice",
  "emotion",
];

const VOICE_LANGUAGE_OPTIONS: Array<{
  value: YimmaVoiceLanguage;
  label: string;
  sub: string;
}> = [
  { value: "en-US", label: "English", sub: "Come with me. Let's begin." },
  { value: "fi-FI", label: "Suomi", sub: "Tule mukaan. Aloitetaan." },
];

const ROUTINE_PACE_OPTIONS: Array<{
  value: YimmaRoutinePace;
  label: string;
  sub: string;
}> = [
  { value: "extra_gentle", label: "Extra gentle", sub: "Longest pauses and slowest coaching." },
  { value: "steady", label: "Steady", sub: "Calm pacing with breathing room." },
  { value: "standard", label: "Standard", sub: "A little quicker for confident days." },
];

const SENSORY_MODE_OPTIONS: Array<{
  value: YimmaSensoryMode;
  label: string;
  sub: string;
}> = [
  { value: "low_stimulation", label: "Low stimulation", sub: "Softer motion, quieter celebration, calmer scene." },
  { value: "balanced", label: "Balanced", sub: "Keeps more motion and visual energy." },
];

const INSTRUCTION_STYLE_OPTIONS: Array<{
  value: YimmaInstructionStyle;
  label: string;
  sub: string;
}> = [
  { value: "visual_first", label: "Visual-first", sub: "Shorter voice prompts, more object-led guidance." },
  { value: "balanced", label: "Balanced", sub: "Keeps both narration and visuals working together." },
];

const FADE_CADENCE_OPTIONS: Array<{
  value: YimmaFadeCadence;
  label: string;
  sub: string;
}> = [
  { value: 2, label: "2 tries", sub: "Fade support sooner." },
  { value: 3, label: "3 tries", sub: "Balanced fading pace." },
  { value: 4, label: "4 tries", sub: "More cautious fading." },
  { value: 5, label: "5 tries", sub: "Slowest fading pace." },
];

const TEACHING_STRICTNESS_OPTIONS: Array<{
  value: YimmaTeachingStrictness;
  label: string;
  sub: string;
}> = [
  { value: "more_concrete", label: "More concrete", sub: "Body/object cues first, least ambiguity." },
  { value: "balanced", label: "Balanced", sub: "Clear teaching with some natural language." },
  { value: "more_natural", label: "More natural", sub: "Softer phrasing, less rigid prompting." },
];

const MAGIC_PLAYBACK_STYLE_OPTIONS: Array<{
  value: YimmaMagicPlaybackStyle;
  label: string;
  sub: string;
}> = [
  { value: "more_story", label: "More story", sub: "Bigger story feeling and imaginative scene motion." },
  { value: "more_calming", label: "More calming", sub: "Softer pacing, quieter scene changes, more breathing room." },
  { value: "more_teaching", label: "More teaching", sub: "Clearer next-part guidance and more grounded scene cues." },
  { value: "less_words", label: "Less words", sub: "Very little text, more motion, and faster visual understanding." },
];

const TOOLBAR_ALIGNMENT_OPTIONS: Array<{
  value: YimmaToolbarAlignment;
  label: string;
  sub: string;
}> = [
  { value: "left", label: "Left-handed", sub: "Keep the main toolbar closer to the left side." },
  { value: "center", label: "Centered", sub: "Balanced toolbar placement under the canvas." },
  { value: "right", label: "Right-handed", sub: "Keep the main toolbar closer to the right side." },
];

const CALMING_SUPPORT_PRESETS = [
  "Deep pressure",
  "Quiet corner",
  "Music",
  "Favorite toy",
  "Breathing break",
  "Visual countdown",
  "Walk together",
];

const TRIGGER_PRESETS = [
  "Loud noise",
  "Transition changes",
  "Crowded rooms",
  "Waiting too long",
  "Scratchy clothing",
  "Unexpected touch",
  "Bright lights",
];

const STRENGTH_PRESETS = [
  "Visual learner",
  "Kind heart",
  "Strong memory",
  "Creative imagination",
  "Pattern spotting",
  "Loves helping",
  "Music response",
];

// ---------- Helpers (sanity + normalization) ----------
function normalizeList(arr: string[]): string[] {
  // trim, drop blanks, unique, keep original order
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of arr || []) {
    const v = (raw ?? "").trim();
    if (!v) continue;
    if (!seen.has(v)) {
      seen.add(v);
      out.push(v);
    }
  }
  return out;
}

// Clamp age to a safe child/teen range for the app
function parseAge(input: string): number | undefined {
  if (!input) return undefined;
  const n = parseInt(input, 10);
  if (Number.isNaN(n)) return undefined;
  // clamp 1–30 (covers kids/teens/young adults use-cases you mentioned)
  return Math.max(1, Math.min(30, n));
}

export default function ProfileScreen() {
  const [baseProfile, setBaseProfile] = useState<YimmaChildProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [favoriteThings, setFavoriteThings] = useState<string[]>([]);
  const [focusAreas, setFocusAreas] = useState<string[]>([]);
  const [selectedModes, setSelectedModes] = useState<string[]>([]);
  const [usesVisualSupports, setUsesVisualSupports] = useState(false);
  const [usesSpeechSupport, setUsesSpeechSupport] = useState(false);
  const [voiceLanguage, setVoiceLanguage] = useState<YimmaVoiceLanguage>("en-US");
  const [routinePace, setRoutinePace] = useState<YimmaRoutinePace>("steady");
  const [sensoryMode, setSensoryMode] = useState<YimmaSensoryMode>("balanced");
  const [instructionStyle, setInstructionStyle] = useState<YimmaInstructionStyle>("balanced");
  const [supportFadingEnabled, setSupportFadingEnabled] = useState(true);
  const [fadeAfterIndependentSteps, setFadeAfterIndependentSteps] = useState<YimmaFadeCadence>(3);
  const [restoreSupportAfterStruggles, setRestoreSupportAfterStruggles] = useState<YimmaFadeCadence>(2);
  const [calmingSupports, setCalmingSupports] = useState<string[]>([]);
  const [sensoryTriggers, setSensoryTriggers] = useState<string[]>([]);
  const [strengths, setStrengths] = useState<string[]>([]);
  const [motivatorsText, setMotivatorsText] = useState("");
  const [transitionText, setTransitionText] = useState("");
  const [caregiverNotes, setCaregiverNotes] = useState("");
  const [companionMoreVisual, setCompanionMoreVisual] = useState(false);
  const [companionFewerWords, setCompanionFewerWords] = useState(false);
  const [companionMoreBodyCues, setCompanionMoreBodyCues] = useState(false);
  const [companionMoreReassurance, setCompanionMoreReassurance] = useState(false);
  const [kidCanvasMode, setKidCanvasMode] = useState(false);
  const [toddlerCanvasMode, setToddlerCanvasMode] = useState(false);
  const [blankCanvasMode, setBlankCanvasMode] = useState(false);
  const [toolbarAlignment, setToolbarAlignment] =
    useState<YimmaToolbarAlignment>("center");
  const [teachingStrictness, setTeachingStrictness] = useState<YimmaTeachingStrictness>("balanced");
  const [magicPlaybackStyle, setMagicPlaybackStyle] =
    useState<YimmaMagicPlaybackStyle>("more_story");
  const [allowCloudCompanionPlanning, setAllowCloudCompanionPlanning] = useState(false);
  const [keepPlanningLocalOnly, setKeepPlanningLocalOnly] = useState(true);
  const [saving, setSaving] = useState(false);

  // ---------- Load existing profile once ----------
  useEffect(() => {
    (async () => {
      try {
        const p = await loadPersistedSharedChildProfile();
        const caregiverSettings = await loadCaregiverSettings();
        if (p) {
          setBaseProfile(p);
          if (p.displayName) setName(p.displayName);
          if (typeof p.ageYears === "number" && Number.isFinite(p.ageYears)) {
            setAge(String(p.ageYears));
          }
          if (Array.isArray(p.diagnoses) && p.diagnoses.length) {
            setDiagnosis(p.diagnoses.join(", "));
          }
          if (Array.isArray(p.motivationProfile?.favoriteTopics)) {
            setFavoriteThings(normalizeList(p.motivationProfile.favoriteTopics));
          }
          if (Array.isArray(p.learningProfile?.focusAreas)) {
            setFocusAreas(normalizeList(p.learningProfile.focusAreas));
          }
          if (Array.isArray(p.communicationPreferences?.primaryModes)) {
            const modes = normalizeList(p.communicationPreferences.primaryModes);
            setSelectedModes(modes.length ? modes : ["drawing"]);
          }
          setUsesVisualSupports(Boolean(p.communicationPreferences?.usesVisualSupports));
          setUsesSpeechSupport(Boolean(p.communicationPreferences?.usesSpeechSupport));
          setVoiceLanguage(
            p.communicationPreferences?.voiceLanguage === "fi-FI" ? "fi-FI" : "en-US"
          );
          setRoutinePace(
            p.communicationPreferences?.routinePace === "extra_gentle" ||
              p.communicationPreferences?.routinePace === "standard"
              ? p.communicationPreferences.routinePace
              : "steady"
          );
          setSensoryMode(
            p.regulationProfile?.sensoryMode === "low_stimulation"
              ? "low_stimulation"
              : "balanced"
          );
          setInstructionStyle(
            p.communicationPreferences?.instructionStyle === "visual_first"
              ? "visual_first"
              : "balanced"
          );
          if (Array.isArray(p.regulationProfile?.calmingSupports)) {
            setCalmingSupports(normalizeList(p.regulationProfile.calmingSupports));
          }
          if (Array.isArray(p.regulationProfile?.sensoryTriggers)) {
            setSensoryTriggers(normalizeList(p.regulationProfile.sensoryTriggers));
          }
          if (Array.isArray(p.learningProfile?.strengths)) {
            setStrengths(normalizeList(p.learningProfile.strengths));
          }
          setCompanionMoreVisual(Boolean(p.learningProfile?.companionAdaptation?.moreVisual));
          setCompanionFewerWords(Boolean(p.learningProfile?.companionAdaptation?.fewerWords));
          setCompanionMoreBodyCues(
            p.learningProfile?.companionAdaptation?.moreBodyCues !== false
          );
          setCompanionMoreReassurance(
            p.learningProfile?.companionAdaptation?.moreReassurance !== false
          );
          setKidCanvasMode(
            p.learningProfile?.companionAdaptation?.kidCanvasMode !== false
          );
          setToddlerCanvasMode(
            Boolean(p.learningProfile?.companionAdaptation?.toddlerCanvasMode)
          );
          setBlankCanvasMode(
            Boolean(p.learningProfile?.companionAdaptation?.blankCanvasMode)
          );
          setToolbarAlignment(
            p.learningProfile?.companionAdaptation?.toolbarAlignment === "left" ||
              p.learningProfile?.companionAdaptation?.toolbarAlignment === "right"
              ? p.learningProfile.companionAdaptation.toolbarAlignment
              : "center"
          );
          setTeachingStrictness(
            p.learningProfile?.companionAdaptation?.teachingStrictness === "more_concrete" ||
              p.learningProfile?.companionAdaptation?.teachingStrictness === "more_natural"
              ? p.learningProfile.companionAdaptation.teachingStrictness
              : "balanced"
          );
          setMagicPlaybackStyle(
            p.learningProfile?.companionAdaptation?.magicPlaybackStyle === "more_calming" ||
              p.learningProfile?.companionAdaptation?.magicPlaybackStyle === "more_teaching" ||
              p.learningProfile?.companionAdaptation?.magicPlaybackStyle === "less_words"
              ? p.learningProfile.companionAdaptation.magicPlaybackStyle
              : "more_story"
          );
          setSupportFadingEnabled(p.learningProfile?.supportFadingEnabled !== false);
          setFadeAfterIndependentSteps(
            p.learningProfile?.fadeAfterIndependentSteps === 2 ||
              p.learningProfile?.fadeAfterIndependentSteps === 4 ||
              p.learningProfile?.fadeAfterIndependentSteps === 5
              ? p.learningProfile.fadeAfterIndependentSteps
              : 3
          );
          setRestoreSupportAfterStruggles(
            p.learningProfile?.restoreSupportAfterStruggles === 3 ||
              p.learningProfile?.restoreSupportAfterStruggles === 4 ||
              p.learningProfile?.restoreSupportAfterStruggles === 5
              ? p.learningProfile.restoreSupportAfterStruggles
              : 2
          );
          if (Array.isArray(p.motivationProfile?.motivators)) {
            setMotivatorsText(normalizeList(p.motivationProfile.motivators).join(", "));
          }
          if (Array.isArray(p.regulationProfile?.preferredTransitions)) {
            setTransitionText(normalizeList(p.regulationProfile.preferredTransitions).join(", "));
          }
          if (typeof p.caregiverNotes === "string") {
            setCaregiverNotes(p.caregiverNotes);
          }
        }
        setAllowCloudCompanionPlanning(Boolean(caregiverSettings.allowCloudProcessing));
        setKeepPlanningLocalOnly(caregiverSettings.localOnlyMode !== false);
      } catch (e) {
        console.warn("profile load error", e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // ---------- Small state utilities ----------
  const toggleInArray = (
    value: string,
    current: string[],
    setter: (next: string[]) => void
  ) => {
    const v = value.trim();
    if (!v) return;
    if (current.includes(v)) {
      setter(current.filter((x) => x !== v));
    } else {
      setter(normalizeList([...current, v]));
    }
  };

  // ---------- Save ----------
  const onSave = async () => {
    try {
      setSaving(true);

      const displayName = name.trim();
      if (!displayName) {
        Alert.alert("Child name required", "Enter your child's name before saving the care profile.");
        return;
      }

      const diagnoses = normalizeList(diagnosis.split(/[,;\n]/));
      const favoriteTopics = normalizeList(favoriteThings);
      const nextFocusAreas = normalizeList(focusAreas);
      const nextModes: YimmaChildProfile["communicationPreferences"]["primaryModes"] =
        normalizeList(selectedModes).length
          ? (normalizeList(selectedModes) as YimmaChildProfile["communicationPreferences"]["primaryModes"])
          : ["drawing"];
      const nextCalmingSupports = normalizeList(calmingSupports);
      const nextSensoryTriggers = normalizeList(sensoryTriggers);
      const nextStrengths = normalizeList(strengths);
      const nextMotivators = normalizeList(motivatorsText.split(/[,;\n]/));
      const nextTransitions = normalizeList(transitionText.split(/[,;\n]/));

      const profile: YimmaChildProfile = {
        ...(baseProfile || {
          id: createSharedChildId(),
          displayName,
          communicationPreferences: {
            primaryModes: ["drawing"],
            usesVisualSupports: true,
            usesSpeechSupport: false,
            voiceLanguage: "en-US",
            routinePace: "steady",
            instructionStyle: "balanced",
          },
          regulationProfile: {
            sensoryTriggers: [],
            calmingSupports: [],
            preferredTransitions: [],
            sensoryMode: "balanced",
          },
          motivationProfile: {
            favoriteTopics: [],
            favoriteCharacters: [],
            motivators: [],
          },
          learningProfile: {
            focusAreas: [],
            strengths: [],
            promptDefaultsByDomain: {},
            companionAdaptation: {
              moreVisual: false,
              fewerWords: false,
              moreBodyCues: true,
              moreReassurance: true,
              kidCanvasMode: true,
              toddlerCanvasMode: false,
              blankCanvasMode: false,
              toolbarAlignment: "center",
              teachingStrictness: "balanced",
              magicPlaybackStyle: "more_story",
              warningPreferences: {},
            },
            supportFadingEnabled: true,
            fadeAfterIndependentSteps: 3,
            restoreSupportAfterStruggles: 2,
          },
          caregiverNotes: "",
          updatedAt: Date.now(),
        }),
        displayName,
        ageYears: parseAge(age),
        diagnoses,
        communicationPreferences: {
          ...(baseProfile?.communicationPreferences || {
            primaryModes: ["drawing"] as YimmaChildProfile["communicationPreferences"]["primaryModes"],
            usesVisualSupports: true,
            usesSpeechSupport: false,
          }),
          primaryModes: nextModes,
          usesVisualSupports,
          usesSpeechSupport,
          voiceLanguage,
          routinePace,
          instructionStyle,
        },
        regulationProfile: {
          ...(baseProfile?.regulationProfile || {
            sensoryTriggers: [],
            calmingSupports: [],
            preferredTransitions: [],
          }),
          sensoryTriggers: nextSensoryTriggers,
          calmingSupports: nextCalmingSupports,
          preferredTransitions: nextTransitions,
          sensoryMode,
        },
        motivationProfile: {
          ...(baseProfile?.motivationProfile || {
            favoriteTopics: [],
            favoriteCharacters: [],
            motivators: [],
          }),
          favoriteTopics,
          motivators: nextMotivators.length ? nextMotivators : favoriteTopics,
        },
        learningProfile: {
          ...(baseProfile?.learningProfile || {
            focusAreas: [],
            strengths: [],
            promptDefaultsByDomain: {},
          }),
          focusAreas: nextFocusAreas,
          strengths: nextStrengths,
          companionAdaptation: {
            moreVisual: companionMoreVisual,
            fewerWords: companionFewerWords,
            moreBodyCues: companionMoreBodyCues,
            moreReassurance: companionMoreReassurance,
            kidCanvasMode,
            toddlerCanvasMode,
            blankCanvasMode,
            toolbarAlignment,
            teachingStrictness,
            magicPlaybackStyle,
            warningPreferences:
              baseProfile?.learningProfile?.companionAdaptation?.warningPreferences || ({} as Record<string, YimmaCompanionWarningPreference>),
          },
          supportFadingEnabled,
          fadeAfterIndependentSteps,
          restoreSupportAfterStruggles,
        },
        caregiverNotes: caregiverNotes.trim(),
        updatedAt: Date.now(),
      };

      const saved = await saveSharedChildProfile(profile);
      await saveCaregiverSettings({
        childId: saved.id,
        reducedStimulationMode: sensoryMode === "low_stimulation",
        storyGenerationEnabled: true,
        drawingInterpretationEnabled: true,
        localOnlyMode: keepPlanningLocalOnly,
        allowCloudProcessing: allowCloudCompanionPlanning && !keepPlanningLocalOnly,
        updatedAt: Date.now(),
      });
      setBaseProfile(saved);
      Alert.alert("Saved", "Care profile updated. Yimma will now use this across routines, drawing, and stories.");
    } catch (e) {
      Alert.alert("Error", "Could not save profile, please try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <View style={styles.center}>
        <Text style={styles.loading}>Loading care profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Child Care Profile</Text>
      <Text style={styles.subtitle}>
        This helps Yimma support your child across routines, drawing, and stories.
      </Text>

      {/* Child basics */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Child basics</Text>

        <Text style={styles.label}>Child name</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Tristan"
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
        />

        <Text style={styles.label}>Age</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 10"
          keyboardType="number-pad"
          value={age}
          onChangeText={setAge}
        />

        <Text style={styles.label}>Diagnosis or support notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="e.g. Autism, ADHD, speech delay..."
          multiline
          value={diagnosis}
          onChangeText={setDiagnosis}
          autoCapitalize="sentences"
        />
      </View>

      {/* Strengths / interests */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Interests and motivators</Text>
        <Text style={styles.helper}>
          Pick a few things they love. Yimma will use these for motivation, rewards, and story engagement.
        </Text>

        <View style={styles.chipWrap}>
          {FAVORITE_PRESETS.map((item) => {
            const on = favoriteThings.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, favoriteThings, setFavoriteThings)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Focus areas */}
      {baseProfile ? <>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Support priorities</Text>
        <Text style={styles.helper}>
          Choose the areas where your child needs the most support right now.
        </Text>

        <View style={styles.chipWrap}>
          {FOCUS_PRESETS.map((item) => {
            const on = focusAreas.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, focusAreas, setFocusAreas)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Communication style</Text>
        <Text style={styles.helper}>
          These choices help Yimma shape prompts, drawing support, and stories in the most helpful way.
        </Text>

        <View style={styles.chipWrap}>
          {COMMUNICATION_MODE_PRESETS.map((item) => {
            const on = selectedModes.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, selectedModes, setSelectedModes)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, usesVisualSupports && styles.chipOn]}
            onPress={() => setUsesVisualSupports((value) => !value)}
          >
            <Text style={[styles.chipText, usesVisualSupports && styles.chipTextOn]}>
              Uses visual supports
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleChip, usesSpeechSupport && styles.chipOn]}
            onPress={() => setUsesSpeechSupport((value) => !value)}
          >
            <Text style={[styles.chipText, usesSpeechSupport && styles.chipTextOn]}>
              Uses speech support
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Companion teaching tuning</Text>
        <Text style={styles.helper}>
          These switches tell Yimma how to lean when teaching new or hard tasks.
        </Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, companionMoreVisual && styles.chipOn]}
            onPress={() => setCompanionMoreVisual((value) => !value)}
          >
            <Text style={[styles.chipText, companionMoreVisual && styles.chipTextOn]}>
              More visual
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleChip, companionFewerWords && styles.chipOn]}
            onPress={() => setCompanionFewerWords((value) => !value)}
          >
            <Text style={[styles.chipText, companionFewerWords && styles.chipTextOn]}>
              Fewer words
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, companionMoreBodyCues && styles.chipOn]}
            onPress={() => setCompanionMoreBodyCues((value) => !value)}
          >
            <Text style={[styles.chipText, companionMoreBodyCues && styles.chipTextOn]}>
              More body cues
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleChip, companionMoreReassurance && styles.chipOn]}
            onPress={() => setCompanionMoreReassurance((value) => !value)}
          >
            <Text style={[styles.chipText, companionMoreReassurance && styles.chipTextOn]}>
              More reassurance
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, kidCanvasMode && styles.chipOn]}
            onPress={() => setKidCanvasMode((value) => !value)}
          >
            <Text style={[styles.chipText, kidCanvasMode && styles.chipTextOn]}>
              Kid mode canvas
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.helper}>
          {kidCanvasMode
            ? "Draw to Animation now opens with a simpler kid-first toolbar and fewer controls showing at once."
            : "Draw to Animation can show a fuller toolbar sooner for older or more independent users."}
        </Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, toddlerCanvasMode && styles.chipOn]}
            onPress={() => setToddlerCanvasMode((value) => !value)}
          >
            <Text style={[styles.chipText, toddlerCanvasMode && styles.chipTextOn]}>
              Toddler canvas mode
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.helper}>
          {toddlerCanvasMode
            ? "Draw to Animation now starts with just Pen, Magic, and Next for the calmest possible first screen."
            : "The drawing screen keeps a simple kid toolbar, but still offers a few more first-step actions."}
        </Text>
        <Text style={styles.helper}>
          Caregiver tip: in toddler mode, long-press the canvas info bar to quietly reopen tools without changing settings.
        </Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, blankCanvasMode && styles.chipOn]}
            onPress={() => setBlankCanvasMode((value) => !value)}
          >
            <Text style={[styles.chipText, blankCanvasMode && styles.chipTextOn]}>
              Blank canvas mode
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.helper}>
          {blankCanvasMode
            ? "Draw to Animation now uses a plainer canvas with the guide frame removed for older kids who want more open space."
            : "The drawing screen can still show a soft guide frame to help younger kids begin on the page."}
        </Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, styles.chipOn]}
            onPress={() => {
              setKidCanvasMode(true);
              setToddlerCanvasMode(true);
              setToolbarAlignment("right");
            }}
          >
            <Text style={[styles.chipText, styles.chipTextOn]}>
              Right-handed toddler preset
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.label}>Toolbar alignment</Text>
        <Text style={styles.helper}>
          Choose where the canvas toolbar should sit to better match the child’s drawing hand.
        </Text>
        <View style={styles.optionGrid}>
          {TOOLBAR_ALIGNMENT_OPTIONS.map((option) => {
            const selected = toolbarAlignment === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setToolbarAlignment(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Teaching strictness</Text>
        <Text style={styles.helper}>
          This tells Yimma how concrete to stay when teaching new or hard steps.
        </Text>
        <View style={styles.optionGrid}>
          {TEACHING_STRICTNESS_OPTIONS.map((option) => {
            const selected = teachingStrictness === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setTeachingStrictness(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.helper}>
          {teachingStrictness === "more_concrete"
            ? "Yimma now prefers more concrete teaching for this child."
            : teachingStrictness === "more_natural"
              ? "Yimma now prefers a softer, more natural teaching style for this child."
              : "Yimma is balancing concrete cues with natural language for this child."}
        </Text>

        <Text style={styles.label}>Magic playback style</Text>
        <Text style={styles.helper}>
          Choose how Draw to Animation should lean when Yimma turns art into a story world.
        </Text>
        <View style={styles.optionGrid}>
          {MAGIC_PLAYBACK_STYLE_OPTIONS.map((option) => {
            const selected = magicPlaybackStyle === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setMagicPlaybackStyle(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={styles.helper}>
          {magicPlaybackStyle === "more_calming"
            ? "Magic will now lean calmer, with softer scene changes and more visual pause."
            : magicPlaybackStyle === "more_teaching"
              ? "Magic will now lean more teaching-first, with clearer next-part support."
              : magicPlaybackStyle === "less_words"
                ? "Magic will now use fewer words and let motion carry more of the story."
              : "Magic will now lean more story-first, with a richer sense of beginning, middle, and next part."}
        </Text>

        <Text style={styles.label}>Cloud planner safety</Text>
        <Text style={styles.helper}>
          Keep this local by default. Turn cloud planning on only when you want Yimma to request a structured teaching plan from your server, with strict fallback to the local planner if anything is missing.
        </Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleChip, keepPlanningLocalOnly && styles.chipOn]}
            onPress={() => {
              setKeepPlanningLocalOnly((value) => {
                const next = !value;
                if (next) setAllowCloudCompanionPlanning(false);
                return next;
              });
            }}
          >
            <Text style={[styles.chipText, keepPlanningLocalOnly && styles.chipTextOn]}>
              Local-only planning
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.toggleChip,
              allowCloudCompanionPlanning && !keepPlanningLocalOnly && styles.chipOn,
            ]}
            onPress={() => {
              if (keepPlanningLocalOnly) setKeepPlanningLocalOnly(false);
              setAllowCloudCompanionPlanning((value) => !value);
            }}
          >
            <Text
              style={[
                styles.chipText,
                allowCloudCompanionPlanning && !keepPlanningLocalOnly && styles.chipTextOn,
              ]}
            >
              Allow cloud structured planning
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Yimma voice language</Text>
        <Text style={styles.helper}>
          Choose the language Yimma should use for routine voice guidance and coaching.
        </Text>
        <View style={styles.voiceRow}>
          {VOICE_LANGUAGE_OPTIONS.map((option) => {
            const selected = voiceLanguage === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.voiceCard, selected && styles.voiceCardOn]}
                onPress={() => setVoiceLanguage(option.value)}
              >
                <Text style={[styles.voiceTitle, selected && styles.voiceTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.voiceSub, selected && styles.voiceSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Routine pace</Text>
        <Text style={styles.helper}>
          This controls how much time Yimma gives between actions, coaching lines, and transitions.
        </Text>
        <View style={styles.optionGrid}>
          {ROUTINE_PACE_OPTIONS.map((option) => {
            const selected = routinePace === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setRoutinePace(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Instruction style</Text>
        <Text style={styles.helper}>
          Visual-first keeps Yimma quieter and lets the objects and action cards lead more of the teaching.
        </Text>
        <View style={styles.optionGrid}>
          {INSTRUCTION_STYLE_OPTIONS.map((option) => {
            const selected = instructionStyle === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setInstructionStyle(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Independence coaching</Text>
        <Text style={styles.helper}>
          This helps Yimma slowly fade prompts on strong steps and bring help back when a step starts feeling harder again.
        </Text>
        <View style={styles.optionGrid}>
          {[
            {
              value: true,
              label: "Fade support on",
              sub: "Yimma gently lowers prompts after repeated independent tries.",
            },
            {
              value: false,
              label: "Keep support steady",
              sub: "Yimma holds the same support level until a caregiver changes it.",
            },
          ].map((option) => {
            const selected = supportFadingEnabled === option.value;
            return (
              <TouchableOpacity
                key={`support-fade-${String(option.value)}`}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setSupportFadingEnabled(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Fade after this many independent tries</Text>
        <View style={styles.optionGrid}>
          {FADE_CADENCE_OPTIONS.map((option) => {
            const selected = fadeAfterIndependentSteps === option.value;
            return (
              <TouchableOpacity
                key={`fade-${option.value}`}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setFadeAfterIndependentSteps(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Bring support back after this many harder tries</Text>
        <View style={styles.optionGrid}>
          {FADE_CADENCE_OPTIONS.map((option) => {
            const selected = restoreSupportAfterStruggles === option.value;
            return (
              <TouchableOpacity
                key={`restore-${option.value}`}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setRestoreSupportAfterStruggles(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.value === 2
                    ? "Bring help back quickly if the child starts struggling."
                    : option.value === 3
                      ? "Balanced return to support."
                      : option.value === 4
                        ? "Wait a bit longer before increasing prompts."
                        : "Most patient return to support."}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Regulation support</Text>
        <Text style={styles.helper}>
          Add calming supports and likely triggers so Yimma can guide more gently.
        </Text>

        <Text style={styles.label}>Sensory mode</Text>
        <Text style={styles.helper}>
          Use low stimulation for calmer motion, quieter feedback, and less visual intensity.
        </Text>
        <View style={styles.optionGrid}>
          {SENSORY_MODE_OPTIONS.map((option) => {
            const selected = sensoryMode === option.value;
            return (
              <TouchableOpacity
                key={option.value}
                style={[styles.optionCard, selected && styles.optionCardOn]}
                onPress={() => setSensoryMode(option.value)}
              >
                <Text style={[styles.optionTitle, selected && styles.optionTitleOn]}>
                  {option.label}
                </Text>
                <Text style={[styles.optionSub, selected && styles.optionSubOn]}>
                  {option.sub}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Calming supports</Text>
        <View style={styles.chipWrap}>
          {CALMING_SUPPORT_PRESETS.map((item) => {
            const on = calmingSupports.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, calmingSupports, setCalmingSupports)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Common triggers</Text>
        <View style={styles.chipWrap}>
          {TRIGGER_PRESETS.map((item) => {
            const on = sensoryTriggers.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, sensoryTriggers, setSensoryTriggers)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Preferred transitions</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="e.g. 2 minute warning, song first, hold hand to next room"
          multiline
          value={transitionText}
          onChangeText={setTransitionText}
          autoCapitalize="sentences"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Strengths and encouragement</Text>
        <Text style={styles.helper}>
          Help Yimma understand what your child is good at and what keeps them going.
        </Text>

        <Text style={styles.label}>Strengths</Text>
        <View style={styles.chipWrap}>
          {STRENGTH_PRESETS.map((item) => {
            const on = strengths.includes(item);
            return (
              <TouchableOpacity
                key={item}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => toggleInArray(item, strengths, setStrengths)}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Motivators</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          placeholder="e.g. stickers, train video, dance break, bubbles"
          multiline
          value={motivatorsText}
          onChangeText={setMotivatorsText}
          autoCapitalize="sentences"
        />
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Caregiver notes</Text>
        <Text style={styles.helper}>
          Keep the important context here: what helps, what to avoid, and what matters most.
        </Text>
        <TextInput
          style={[styles.input, styles.notesBox]}
          placeholder="e.g. Slow transitions work best. Loud bathrooms are difficult. Drawing helps after school."
          multiline
          value={caregiverNotes}
          onChangeText={setCaregiverNotes}
          autoCapitalize="sentences"
        />
      </View>
      </> : null}

      {/* Save button */}
      <TouchableOpacity
        style={[styles.saveBtn, saving && { opacity: 0.7 }]}
        onPress={onSave}
        disabled={saving}
      >
        <Text style={styles.saveTxt}>{saving ? "Saving..." : "Save care profile"}</Text>
      </TouchableOpacity>

      <Text style={styles.footerNote}>
        This care profile becomes the shared child spine for routines, drawing communication, and story support.
      </Text>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  loading: { fontSize: 16, color: "#6B7280", fontWeight: "600" },

  container: {
    padding: 16,
    backgroundColor: "#F3F4F6",
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    color: "#111827",
  },
  subtitle: {
    marginTop: 4,
    marginBottom: 10,
    color: "#6B7280",
    fontWeight: "600",
  },

  card: {
    marginTop: 12,
    padding: 14,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    marginBottom: 6,
  },

  label: {
    marginTop: 8,
    marginBottom: 4,
    fontWeight: "700",
    color: "#374151",
  },
  input: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: "#F9FAFB",
  },
  multiline: {
    minHeight: 60,
    textAlignVertical: "top",
  },

  helper: { color: "#6B7280", marginBottom: 8 },

  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  chipOn: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#374151",
  },
  chipTextOn: {
    color: "#FFFFFF",
  },
  toggleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  toggleChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
  },
  voiceRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  optionGrid: {
    gap: 10,
    marginTop: 8,
  },
  voiceCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
    padding: 12,
    gap: 4,
  },
  voiceCardOn: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  voiceTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#111827",
  },
  voiceTitleOn: {
    color: "#FFFFFF",
  },
  voiceSub: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
    lineHeight: 16,
  },
  voiceSubOn: {
    color: "#D1D5DB",
  },
  optionCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
    padding: 12,
    gap: 4,
  },
  optionCardOn: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#111827",
  },
  optionTitleOn: {
    color: "#FFFFFF",
  },
  optionSub: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
    lineHeight: 16,
  },
  optionSubOn: {
    color: "#D1D5DB",
  },
  notesBox: {
    minHeight: 110,
    textAlignVertical: "top",
  },

  saveBtn: {
    marginTop: 16,
    backgroundColor: "#111827",
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  saveTxt: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },

  footerNote: {
    marginTop: 8,
    color: "#6B7280",
    fontSize: 13,
  },
});
