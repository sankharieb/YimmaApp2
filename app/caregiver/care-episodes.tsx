import { Asset } from "expo-asset";
import { readAsStringAsync, EncodingType } from "expo-file-system/legacy";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { localCareArchive, syntheticCareArchive } from "../../domain/careEpisodeArchive";
import { toPlaybackScenes } from "../../lib/care-episodes/careEpisodeLoop";
import { isMoonGarden } from "../../lib/care-episodes/careEpisodeMedia";
import { AUTHORING_FACT_KEYS } from "../../lib/care-episodes/expandedBrushHair";
import { GENERAL_PROFILE_KEYS } from "../../lib/care-episodes/generalEpisodeProduction";
import { CareEpisodePlayer } from "../../components/caregiver/CareEpisodePlayer";
import { localCareEpisodes, syntheticCareEpisodes, loadCareProfileCandidate } from "../../domain/careEpisodeStore";
import { FACT_KEYS, SHARED_GOAL, syntheticReport, observationView, type CareProfile, type CareEpisode, type CareState, type CareExperience, type CareReport } from "../../lib/care-episodes/careEpisodeLoop";

const BLANK_REPORT: CareReport = { context: "Hair-brushing practice", note: "", support: "", independentAction: "", watchedOnly: null, watched: null, attempted: null, imitated: null, discomfort: null, breakTaken: null };
const OPTIONS: Record<string, Array<[string, string]>> = {
  friendNameChoice: [["learner_preferred", "Name the fictional friend after my learner"], ["fictional_name", "Use my chosen fictional name"], ["our_friend", "Call them our friend"]],
  communication: [["short_phrases", "Short spoken phrases"], ["conversational", "Conversational speech"]],
  language: [["en-US", "English"], ["fi-FI", "Finnish (episode unavailable)"]],
  sensory: [["hair_contact_sensitive", "Sensitive to hair contact"], ["comfortable", "Comfortable with brushing"]],
  support: [["caregiver_support", "Caregiver supports grooming"], ["verbal_reminders", "Verbal reminders"]],
  participation: [["watch_or_gesture", "Watch or imitate a gesture"], ["demonstrate", "Demonstrate rather than answer"]],
  breakSignal: [["gesture", "Can request a break by gesture"]],
  handedness: [["right", "Right"], ["left", "Left"], ["either", "Either"], ["unknown", "Unknown"]],
};
function Button({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button, disabled && { opacity: 0.4 }]}><Text style={s.buttonText}>{title}</Text></Pressable>;
}
export default function CareEpisodes() {
  const router = useRouter(); const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"synthetic" | "local">("synthetic");
  const store = mode === "synthetic" ? syntheticCareEpisodes : localCareEpisodes;
  const [state, setState] = useState<CareState | null>(null);
  const [learnerId, setLearnerId] = useState("");
  const [candidate, setCandidate] = useState<CareProfile | null>(null);
  const [editingProfile, setEditingProfile] = useState(false);
  const [goalText, setGoalText] = useState(SHARED_GOAL);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [playing, setPlaying] = useState<CareEpisode | null>(null);
  const [experience, setExperience] = useState<CareExperience | null>(null);
  const [reporting, setReporting] = useState(false);
  const [report, setReport] = useState<CareReport>({ ...BLANK_REPORT });
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [editDialogue, setEditDialogue] = useState(false);
  const [dialogue, setDialogue] = useState<Record<string, string>>({});
  const [revisionNote, setRevisionNote] = useState("");
  const [moreQuiet, setMoreQuiet] = useState(false); const [watchOnly, setWatchOnly] = useState(false);
  const scroll = useRef<ScrollView>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [versionId, reporting, editingProfile, learnerId, playing]);
  async function refresh() { const value = await store.read(); setState(value); return value; }
  async function run(work: () => Promise<unknown>) {
    if (busy) return; setBusy(true); setError("");
    try { await work(); await refresh(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }
  useEffect(() => {
    let active = true;
    setState(null); setVersionId(null); setLearnerId(""); setCandidate(null); setReporting(false); setExperience(null); setEditingProfile(false);
    void store.read().then((value) => { if (active) { setState(value); setLearnerId(Object.keys(value.learners)[0] || ""); } }).catch((e) => active && setError(String(e)));
    return () => { active = false; };
  }, [store]);
  const profile = state?.learners[learnerId];
  const version = state?.versions.find((v) => v.id === versionId);
  const goal = state?.goals.find((g) => g.id === version?.goalId);
  const approved = Boolean(version && goal?.approvedVersionId === version.id);
  const openVersion = (v: CareEpisode) => { setVersionId(v.id); setReporting(false); setEditDialogue(false); setRevisionNote(v.revisionRequest.note || ""); setMoreQuiet(Boolean(v.revisionRequest.moreQuiet)); setWatchOnly(Boolean(v.revisionRequest.watchOnly)); };
  const latestExperience = state?.experiences.filter((e) => e.versionId === versionId).slice(-1)[0];
  const label = (key: string, value: string | null) => OPTIONS[key]?.find(([v]) => v === value)?.[1] || value || "Unknown";
  const field = (title: string, value: string, onChangeText: (text: string) => void) => <View><Text style={s.label}>{title}</Text><TextInput accessibilityLabel={title} multiline value={value} onChangeText={onChangeText} style={s.input} /></View>;

  if (playing) return <CareEpisodePlayer playbackContext="caregiver_preview" episode={playing} onComplete={() => {
    if (experience) void store.completeExperience(experience.id).catch((e) => setError(String(e)));
  }} onExit={() => { setPlaying(null); setReporting(true); setReport({ ...BLANK_REPORT }); void refresh().catch((e) => setError(String(e))); }} />;

  return <ScrollView ref={scroll} style={s.screen} contentContainerStyle={{ padding: 18, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
    <Text style={s.title}>Personalized care episodes</Text>
    <Text style={s.note}>Local rough-preview loop. Deterministic fixture composition, not live AI generation. No brushing animation yet.</Text>
    {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
    <View style={s.row}><Button title="Synthetic learners" onPress={() => setMode("synthetic")} disabled={busy || mode === "synthetic"} /><Button title="My learner" onPress={() => setMode("local")} disabled={busy || mode === "local"} /></View>
    <Text style={s.note}>{mode === "synthetic" ? "SYNTHETIC TEST DATA — separate from real learner records" : "Local learner records — caregiver observations, never inferred mastery"}</Text>
    {__DEV__ && mode==='synthetic' ? <Button title="Review imported Brush Hair panels — unapproved v4" onPress={()=>router.push({pathname:'/caregiver/illustrated-brush-review',params:{panels:'1'}} as any)} /> : null}
    {!version && !editingProfile ? <>
      {mode === "synthetic" ? <Button title="Add expanded Brush Hair demo profiles" disabled={busy} onPress={() => void run(async () => { await store.seedExpandedFixtures(); setLearnerId("synthetic-expanded-a"); })} /> : null}
      {mode === "synthetic" && !Object.keys(state?.learners || {}).length ? <Button title="Add the two synthetic learners" disabled={busy} onPress={() => void run(async () => { await store.seedFixtures(); setLearnerId("synthetic-care-a"); })} /> : null}
      {mode === "local" ? <Button title="Load existing learner profile" disabled={busy} onPress={() => void run(async () => { const p = await loadCareProfileCandidate(); if (!p) throw new Error("Create a child profile in Caregiver → Child Profile first."); setCandidate(p); setLearnerId(p.id); setEditingProfile(true); })} /> : null}
      {Object.values(state?.learners || {}).map((p) => <Button key={p.id} title={`${p.id === learnerId ? "Selected: " : "Select: "}${p.name}`} disabled={busy} onPress={() => setLearnerId(p.id)} />)}
      {profile ? <>
        <Text style={s.heading}>{profile.name}</Text>
        <Text style={s.note}>Profile revision {profile.revision}. Unknowns remain unknown; diagnosis is not used.</Text>
        <Button title="Review care preferences" onPress={() => { setCandidate(profile); setEditingProfile(true); }} disabled={busy} />
        {field("Caregiver goal", goalText, setGoalText)}
        <Button title="Create illustrated episode from this goal" disabled={busy || !goalText.trim()} onPress={() => router.push({pathname:'/caregiver/illustrated-episodes',params:{learner:profile.id,synthetic:mode==='synthetic'?'1':'0',goal:goalText}} as any)} />
        {__DEV__ ? <Button title="Compose legacy Brush Hair fixture (internal)" disabled={busy} onPress={() => void run(async () => openVersion(await store.assign(profile.id, goalText)))} /> : null}
        <Button title="Create expanded 12-scene Brush Hair draft" disabled={busy} onPress={() => void run(async () => openVersion(await store.assignAuthored(profile.id, goalText)))} />
        <Text style={s.heading}>Saved goals and versions</Text>
        {state?.goals.filter((g) => g.learnerId === learnerId).slice().reverse().map((g) => <View key={g.id} style={s.card}><Text>{g.original}</Text>{state.versions.filter((v) => v.goalId === g.id).map((v) => <Button key={v.id} title={`Open v${v.version}: ${v.title}${g.approvedVersionId === v.id ? " · approved" : ""}`} onPress={() => openVersion(v)} />)}</View>)}
      </> : null}
    </> : null}
    {editingProfile && candidate ? <>
      <Text style={s.note}>The friend is fictional. Choose whether to use this learner’s caregiver-entered preferredName, your fictionalFriendName, or “our friend.” Missing names fall back to your fictional name or “our friend.” The friend’s actions do not report your learner’s performance.</Text>
      <Text style={s.heading}>Caregiver-confirmed preferences</Text>
      <Text style={s.note}>Review imported values before saving. Unknown fields stay unknown. Tentative imports do not drive composition until you confirm them here.</Text>
      {candidate.caregiverNotes ? <Text>Existing caregiver notes (retained for review): {candidate.caregiverNotes}</Text> : null}
      {[...FACT_KEYS, ...AUTHORING_FACT_KEYS, ...GENERAL_PROFILE_KEYS].map((key) => <View key={key} style={s.card}>
        <Text style={s.label}>{key}: {label(key, candidate.facts[key]?.value)}</Text>
        <Text style={s.note}>{candidate.facts[key]?.status} · {candidate.facts[key]?.source} · {candidate.facts[key]?.date}</Text>
        {OPTIONS[key] ? <>{OPTIONS[key].map(([value, title]) => <Button key={value} title={title} onPress={() => setCandidate({ ...candidate, facts: { ...candidate.facts, [key]: { ...candidate.facts[key], value } } })} />)}<Button title={`Leave ${key} unknown`} onPress={() => setCandidate({ ...candidate, facts: { ...candidate.facts, [key]: { ...candidate.facts[key], value: null } } })} /></> : field(key, candidate.facts[key]?.value || "", (value) => setCandidate({ ...candidate, facts: { ...candidate.facts, [key]: { ...candidate.facts[key], value: value || null } } }))}
      </View>)}
      <Button title="Save caregiver-confirmed profile" disabled={busy} onPress={() => void run(async () => {
        const now = new Date().toISOString();
        await store.saveProfile({ ...candidate, facts: { ...candidate.facts, ...Object.fromEntries([...FACT_KEYS, ...AUTHORING_FACT_KEYS, ...GENERAL_PROFILE_KEYS].map((key) => [key, { value: candidate.facts[key]?.value || null, status: candidate.facts[key]?.value ? "caregiver_confirmed" : "unknown", source: candidate.synthetic ? "synthetic_caregiver_fixture" : "caregiver_confirmation", date: now }])) } }); setEditingProfile(false);
      })} />
      <Button title="Cancel preference review" onPress={() => setEditingProfile(false)} />
    </> : null}
    {version && !reporting ? <>
      <Button title="Back to learners and goals" disabled={busy} onPress={() => setVersionId(null)} />
      <Text style={s.heading}>{version.profileSnapshot.name} · v{version.version}</Text>
      <Text style={s.title}>{version.title}</Text>
      {version.fictionalFriend ? <Text style={s.note}>Fictional friend: {version.fictionalFriend.name}. Naming choice: {version.fictionalFriend.mode}. This character’s actions are story demonstrations, not observations of your learner.</Text> : null}
      <Text>Goal: {version.originalGoal}</Text>
      <Text style={s.note}>Profile revision {version.profileRevision} · {Math.round(version.estimatedDurationMs / 1000)}s estimated · {version.observationIds.length} observation references</Text>
      <Text style={s.note}>{isMoonGarden(version) ? "Reviewed storyboard stills only (rough_still_preview_only). Seven approved images serve nine scenes. Static contact does not demonstrate continuous brushing; the help-request picture does not show a tangle stop. Flight remains visually unresolved." : version.mediaLimitations.join(" ")}</Text>
      {version.authoredContentId ? <View style={s.card}><Text style={s.label}>Expanded authored content — separate approval required</Text><Text style={s.note}>{version.estimatedRuntime}</Text><Text style={s.note}>Release blockers: {version.releaseBlockers?.join(" ")}</Text>{Object.entries(version.personalization || {}).map(([key, fact]) => <Text key={key} style={s.note}>{key}: {fact.value || "Unknown"} · {fact.sourceFact?.source || "not confirmed"} · {fact.sourceFact?.date || "no date"}</Text>)}</View> : null}
      {version.status === "unavailable" ? <Text style={s.error}>{version.unavailableReason}</Text> : <>
        <Text style={s.label}>{approved ? `Exact version ${version.version} approved for rough preview` : "This version needs review and approval"}</Text>
        <Button title={`Approve rough preview v${version.version}`} disabled={busy || approved || goal?.latestVersionId !== version.id} onPress={() => void run(() => store.approve(version.id))} />
        <Button title={`Play approved v${version.version}`} disabled={busy || !approved} onPress={() => void run(async () => { const approvedVersion = await store.approvedVersion(version.id); const exp = await store.startExperience(version.id); setExperience(exp); setPlaying(approvedVersion); })} />
        <Text style={s.note}>{mode === "synthetic" ? "Child-experience demonstration only. This does not release a rough preview to a real learner." : "Release only after reviewing every scene, its artwork and dialogue for this learner. This records a separate child-playback release; it makes no claim of physical learning."}</Text>
        <Button title={mode === "synthetic" ? "Open synthetic My stories demo" : `Release reviewed episode to ${profile?.name || "learner"}'s My stories`} disabled={busy || !approved || (mode === "local" && Boolean(version.releaseBlockers?.length))} onPress={() => void run(async () => {
          const exact = await store.approvedVersion(version.id);
          const approval = state?.approvals.find(a => a.versionId === exact.id);
          const archive = mode === "synthetic" ? syntheticCareArchive : localCareArchive;
                    const scenes = toPlaybackScenes(exact);
          const portraitOpening = mode === "synthetic" && exact.id === "episode_mukni0s6_7_l9amsz";
          if (portraitOpening) {
            const asset = await Asset.fromModule(require("../../data/care-episodes/moon-garden/images/01_departure_portrait.png")).downloadAsync();
            if (!asset.localUri) throw new Error("Portrait artwork is unavailable.");
            scenes[0] = { ...scenes[0], data: await readAsStringAsync(asset.localUri, { encoding: EncodingType.Base64 }), encoding: "base64", uri: null };
          }
          await archive.release({ episode: exact, approval, scenes, learnerId: exact.learnerId, confirmed: true, portraitOpening, syntheticIncompletePreview: mode === "synthetic" && Boolean(exact.authoredContentId) });
          if (mode === "synthetic") { if (router.canDismiss()) router.dismissAll(); router.replace({ pathname: "/my-stories", params: { synthetic: "1", learner: exact.learnerId } } as any); }
        })} />
        {latestExperience ? <Button title="Record or review observation" disabled={busy} onPress={() => { setExperience(latestExperience); setReport({ ...BLANK_REPORT }); setReporting(true); }} /> : null}
        <Button title="Generate next draft from observations" disabled={busy} onPress={() => void run(async () => openVersion(await store.revise(version.goalId)))} />
        <Text style={s.heading}>Why this episode is different</Text>
        {version.adaptations.map((a, i) => <View key={i} style={s.card}><Text>{a.change}</Text><Text style={s.note}>{a.profileFacts.map((f) => `${f.key}: ${label(f.key, f.value)} (${f.status}, ${f.source}, ${f.date})`).join("\n")}{a.observationIds.length ? `\nReport references: ${a.observationIds.join(", ")}` : ""}</Text></View>)}
        <Text style={s.heading}>Observations used</Text>
        {version.observationIds.length ? state?.observations.filter((o) => version.observationIds.includes(o.id)).map((o) => <Text key={o.id} style={s.note}>{o.source} · {o.timestamp} · {o.context}: {o.note} Support: {o.support || "not reported"}. Specific independent action: {o.independentAction || "not reported"}. Discomfort: {String(observationView(o).discomfort ?? "unknown")}; break: {String(observationView(o).breakTaken ?? "unknown")}. {observationView(o).uncertainty}</Text>) : <Text style={s.note}>No observations reported. No success or failure inferred.</Text>}
        <Text style={s.heading}>Request a revision</Text>
        <Text style={s.note}>Confirm current Brush Hair support for this learner. Past reports stay dated and unchanged. A later discomfort report returns the invitation to watching pending review.</Text>
        <Button title="Confirm current support: optional brushing with help" disabled={busy} onPress={() => void run(async () => openVersion(await store.confirmParticipationSupport(version.goalId, "optional_brush")))} />
        <Button title="Confirm current support: watching only" disabled={busy} onPress={() => void run(async () => openVersion(await store.confirmParticipationSupport(version.goalId, "watch_only")))} />
        {field("Caregiver change request", revisionNote, setRevisionNote)}
        <Button title={moreQuiet ? "Extra quiet selected" : "Add more quiet time"} onPress={() => setMoreQuiet(!moreQuiet)} />
        <Button title={watchOnly ? "Watch-only selected" : "Make invitations watch-only"} onPress={() => setWatchOnly(!watchOnly)} />
        <Button title={editDialogue ? "Close dialogue editor" : "Edit exact dialogue"} onPress={() => { setDialogue(Object.fromEntries(version.scenes.map((scene) => [scene.sceneId, scene.dialogue]))); setEditDialogue(!editDialogue); }} />
        <Text style={s.note}>Selected controls and dialogue edits carry into this goal’s later drafts until changed; they do not change lasting care preferences. Free-text requests are retained for review. This local composer applies the selected controls and exact dialogue edits; it does not interpret arbitrary requests as completed changes.</Text>
        <Button title="Save revised draft (approval required)" disabled={busy} onPress={() => void run(async () => openVersion(await store.revise(version.goalId, { note: revisionNote, moreQuiet, watchOnly, dialogueOverrides: editDialogue ? Object.fromEntries(Object.entries(dialogue).filter(([id, text]) => text !== version.scenes.find((scene) => scene.sceneId === id)?.dialogue)) : undefined })))} />
        {version.participationMode === "watch_only" && Object.keys(version.revisionRequest.dialogueOverrides || {}).length > 0 && (!version.revisionRequest.watchOnlyDialogueReviewed || version.authoredContentId) ? <View style={s.card}><Text style={s.note}>{version.authoredContentId ? "Expanded watching-only dialogue edits are retained for review and are not spoken. The authored watching-only adaptation remains active." : "Retained edits are not spoken until reviewed for watching-only participation:"}</Text>{Object.entries(version.revisionRequest.dialogueOverrides || {}).map(([id, text]) => <Text key={id}>{id}: {text}</Text>)}{!version.authoredContentId ? <Button title="Confirm these edits invite watching only" disabled={busy} onPress={() => void run(async () => openVersion(await store.revise(version.goalId, { watchOnlyDialogueReviewed: true })))} /> : null}</View> : null}
        <Button title="Clear carried dialogue edits" disabled={busy || !Object.keys(version.revisionRequest.dialogueOverrides || {}).length} onPress={() => void run(async () => openVersion(await store.revise(version.goalId, { dialogueOverrides: Object.fromEntries(Object.keys(version.revisionRequest.dialogueOverrides || {}).map((id) => [id, null])) })))} />
        <Text style={s.heading}>Timed scene preview</Text>
        {version.scenes.map((scene) => <View key={scene.sceneId} style={s.card}>
          <Text style={s.label}>{scene.order}. {scene.sceneId} · ~{Math.round(scene.durationMs / 1000)}s, including {scene.processingPauseMs / 1000}s quiet</Text>
          {editDialogue ? field(`Dialogue ${scene.order}`, dialogue[scene.sceneId] || "", (value) => setDialogue({ ...dialogue, [scene.sceneId]: value })) : <Text style={s.dialogue}>{scene.dialogueTurns?.map(turn => `${turn.speaker}: “${turn.text}”`).join("\n") || scene.dialogue}</Text>}
          {scene.dialogueScope ? <Text style={s.note}>{scene.dialogueScope}</Text> : null}
          {scene.mediaCoverage ? <Text style={s.note}>Media: {scene.mediaCoverage} Required shot incomplete.</Text> : null}
          {scene.quietIntervals ? <Text style={s.note}>Quiet/action timing: {scene.quietIntervals.join(" ")}</Text> : null}
          <Text style={s.note}>Yimma action (planned): {scene.yimmaAction}</Text>
          <Text style={s.note}>Visual direction: {scene.demonstrationDirection}</Text>
          {scene.optionalParticipation ? <Text style={s.note}>Optional: {scene.optionalParticipation}</Text> : null}
        </View>)}
        <Text style={s.note}>Unknowns: {version.unknowns.join("; ")}</Text>
      </>}
    </> : null}
    {reporting && experience ? <>
      <Text style={s.heading}>Optional caregiver observation</Text>
      <Text style={s.note}>Playback and physical activity are separate. Report only what you observed. Tap a signal to cycle Not reported → Yes → No. A break does not imply discomfort. A single independent action is not mastery.</Text>
      {state?.observations.some((o) => o.experienceId === experience.id) ? <>
        {state.observations.filter((o) => o.experienceId === experience.id).map((o) => <Text key={o.id}>{o.source} · {o.timestamp}: {o.note} Support: {o.support || "not reported"}. Specific independent action: {o.independentAction || "not reported"}. Discomfort: {String(observationView(o).discomfort ?? "unknown")}; break: {String(observationView(o).breakTaken ?? "unknown")}. {observationView(o).uncertainty}</Text>)}
        <Button title="Generate next draft from this report" disabled={busy} onPress={() => void run(async () => { if (version) openVersion(await store.revise(version.goalId)); })} />
      </> : <>
        {mode === "synthetic" && experience.learnerId.startsWith("synthetic-care-") ? <Button title="Fill supplied synthetic report" onPress={() => setReport(syntheticReport(experience.learnerId))} /> : null}
        {([ ["watchedOnly", "Watched only"], ["watched", "Watched"], ["attempted", "Attempted activity"], ["imitated", "Copied a hand movement"], ["discomfort", "Discomfort"], ["breakTaken", "Requested or took a break"] ] as const).map(([key, title]) => <Button key={key} title={`${title}: ${report[key] === true ? "Yes" : report[key] === false ? "No" : "Not reported"}`} onPress={() => setReport({ ...report, [key]: report[key] == null ? true : report[key] === true ? false : null })} />)}
        {field("Activity context", report.context, (context) => setReport({ ...report, context }))}
        {field("Support provided (what you did)", report.support, (support) => setReport({ ...report, support }))}
        {field("Specific independent action (if observed)", report.independentAction, (independentAction) => setReport({ ...report, independentAction }))}
        {field("Caregiver note", report.note, (note) => setReport({ ...report, note }))}
        <Button title="Save observation" disabled={busy} onPress={() => void run(() => store.observe(experience.id, report))} />
        <Button title="Skip reporting — remains unknown" disabled={busy} onPress={() => void run(async () => { await store.skipReport(experience.id); setReporting(false); })} />
      </>}
      <Button title="Back to episode review" disabled={busy} onPress={() => setReporting(false)} />
    </> : null}
    <Button title="Back to Caregiver" disabled={busy} onPress={() => router.replace("/caregiver" as any)} />
  </ScrollView>;
}
const s = StyleSheet.create({ screen: { flex: 1, backgroundColor: "#F4F7F5" }, title: { color: "#173A31", fontSize: 24, fontWeight: "800", marginVertical: 10 }, heading: { color: "#173A31", fontSize: 19, fontWeight: "800", marginTop: 20, marginBottom: 10 }, note: { color: "#51605A", fontSize: 14, lineHeight: 20, marginVertical: 7 }, label: { color: "#173A31", fontWeight: "700", marginVertical: 8 }, dialogue: { color: "#173A31", fontSize: 18, lineHeight: 25 }, card: { backgroundColor: "white", padding: 14, borderRadius: 14, marginVertical: 7 }, row: { flexDirection: "row", gap: 8 }, button: { backgroundColor: "#176B55", padding: 14, borderRadius: 14, marginVertical: 6, flexShrink: 1 }, buttonText: { color: "white", fontSize: 15, fontWeight: "700", textAlign: "center" }, input: { backgroundColor: "white", color: "#173A31", borderWidth: 1, borderColor: "#B8CAC3", padding: 12, minHeight: 54, borderRadius: 12, fontSize: 16 }, error: { color: "#8C2424", backgroundColor: "#FDECEC", padding: 12 } });
