"use strict";

// Local, deterministic composition adapter. No provider or production learner-state writes.
const { canonicalizeCaregiverLessonRequest } = require("../yimma-os/createLessonFlow");
const { buildYimmaCartoonPlaybackScenes } = require("../../ai/yimmaCartoonPlaybackModel");
const { sceneMediaOutput, moonGarden } = require("./careEpisodeMedia");
const SHARED_GOAL = "Help my child become more comfortable and independent with brushing their hair.";
const FACT_KEYS = ["communication", "language", "interests", "routines", "sensory", "support", "participation", "breakSignal"];
const SIGNALS = ["watchedOnly", "watched", "attempted", "imitated", "discomfort", "breakTaken"];
// Old unchecked boxes were stored as false. Preserve raw records, but never interpret
// those legacy negatives as explicit observations.
function observationView(record) {
  return { ...record, ...Object.fromEntries(SIGNALS.map((key) => [key,
    key === "discomfort" && record.observationSchemaVersion !== 2 ? null : record[key] === true ? true : record.observationSchemaVersion === 2 && record[key] === false ? false : null])),
    legacyDiscomfortOrDifficulty: record.observationSchemaVersion !== 2 && record.discomfort === true,
    uncertainty: record.observationSchemaVersion === 2 ? "Unreported signals remain unknown." : "Legacy unchecked/false values are unknown. A checked discomfort-or-difficulty box does not distinguish those meanings. Original record retained." };
}
const copy = (value) => JSON.parse(JSON.stringify(value));
const empty = () => ({ schemaVersion: 1, learners: {}, goals: [], versions: [], approvals: [], observations: [], experiences: [] });
function requireValue(value, message) { if (!value) throw new Error(message); }

function syntheticProfiles(date = "2026-09-27T00:00:00.000Z") {
  const make = (id, name, values) => ({ id, name, synthetic: true, revision: 1, updatedAt: date,
    facts: Object.fromEntries(FACT_KEYS.map((key) => [key, { value: values[key] || null, status: values[key] ? "caregiver_confirmed" : "unknown", source: "synthetic_caregiver_fixture", date }])),
    unknowns: ["Independent routine initiation", "Retention", "Transfer to another setting"],
  });
  return [
    make("synthetic-care-a", "Fixture A — Watching before trying", { communication: "short_phrases", language: "en-US", interests: "small boats", routines: "grooming with caregiver", sensory: "hair_contact_sensitive", support: "caregiver_support", participation: "watch_or_gesture", breakSignal: "gesture" }),
    make("synthetic-care-b", "Fixture B — Familiar skill, routine reminders", { communication: "conversational", language: "en-US", interests: "pretend space adventures", routines: "familiar brushing routine", sensory: "comfortable", support: "verbal_reminders", participation: "demonstrate", breakSignal: null }),
  ];
}
function syntheticReport(learnerId) {
  if (learnerId === "synthetic-care-a") return { watchedOnly: false, watched: true, attempted: false, imitated: true, discomfort: true, breakTaken: true, support: "Caregiver stopped when the learner moved away; no hair contact completed.", independentAction: "", note: "Watched. Copied the hand movement. Moved away when the brush approached. We stopped.", context: "Grooming; brush approaching hair", source: "synthetic_caregiver_report" };
  if (learnerId === "synthetic-care-b") return { watchedOnly: false, watched: true, attempted: true, imitated: false, discomfort: null, breakTaken: null, support: "One verbal reminder; caregiver help requested for a tangle.", independentAction: "", note: "Picked up the brush after one reminder and made three gentle strokes. Asked for help with a tangle.", context: "Familiar hair-brushing routine", source: "synthetic_caregiver_report" };
  throw new Error("No synthetic report for this learner.");
}

function composeEpisode(profile, goal, observations, revision = {}, participationSupports = []) {
  requireValue(observations.every((o) => o.learnerId === profile.id && o.skillId === goal.intent), "Observation context belongs to another learner or activity.");
  const fact = (key) => profile.facts[key]?.status === "caregiver_confirmed" ? profile.facts[key].value : null;
  const references = observations.map((o) => o.id);
  const history = observations.map(observationView).sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)));
  const discomfortHistory = history.filter((o) => o.discomfort === true);
  const ambiguousConcerns = history.filter((o) => o.legacyDiscomfortOrDifficulty);
  requireValue(participationSupports.every((s) => s.learnerId === profile.id && s.skillId === goal.intent), "Participation support belongs to another learner or activity.");
  const supportHistory = participationSupports.slice().sort((a, b) => a.confirmedAt.localeCompare(b.confirmedAt));
  const currentSupport = supportHistory.at(-1);
  // An omission is not an update. Explicit negatives describe that later encounter,
  // not erasure of the earlier event or proof of readiness/mastery.
  const latestSignal = history.filter((o) => o.discomfort !== null || o.legacyDiscomfortOrDifficulty).at(-1);
  const sensitive = fact("sensory") === "hair_contact_sensitive";
  const discomfort = latestSignal?.discomfort === true;
  const unresolvedConcern = discomfort || Boolean(latestSignal?.legacyDiscomfortOrDifficulty);
  const newerConcern = unresolvedConcern && (!currentSupport || !latestSignal.timestamp || latestSignal.timestamp >= currentSupport.confirmedAt);
  const brief = fact("communication") !== "conversational";
  const watch = currentSupport ? currentSupport.mode === "watch_only" || newerConcern : sensitive || unresolvedConcern || fact("participation") === "watch_or_gesture";
  const interests = String(fact("interests") || "").toLowerCase();
  const theme = interests.includes("boat") ? "boats" : interests.includes("space") ? "space" : "getting_ready";
  const language = fact("language");
  const adaptations = [];
  const explain = (change, keys, ids = []) => adaptations.push({ change, profileFacts: keys.map((key) => ({ key, ...profile.facts[key] })), observationIds: ids,
    observations: history.filter((o) => ids.includes(o.id)).map((o) => ({ id: o.id, source: o.source, date: o.timestamp, discomfort: o.discomfort, breakTaken: o.breakTaken })) });
  explain(brief ? "Use short literal phrases." : "Use conversational getting-ready dialogue; omit elementary object labeling.", ["communication"]);
  if (theme !== "getting_ready") explain(`Use a ${theme} pretend setting without changing the brushing action.`, ["interests"]);
  if (watch) explain("Offer watching only; no physical response expected.", ["sensory", "participation"], discomfortHistory.map((o) => o.id));
  if (discomfortHistory.length) explain("Earlier reported discomfort remains dated history. Later omissions do not erase it; explicit updates and caregiver-confirmed current support can change the next invitation without establishing mastery.", [], discomfortHistory.map((o) => o.id));
  if (ambiguousConcerns.length) explain("Legacy report marked discomfort or difficulty; which meaning applied is unknown. Preserve its original meaning without asserting discomfort or failure.", [], ambiguousConcerns.map((o) => o.id));
  if (latestSignal?.discomfort === false) explain("The latest explicit discomfort update reports no discomfort for that encounter. Older reports remain visible; this is not proof of independent performance.", [], [latestSignal.id]);
  if (currentSupport) explain(`Current participation support: ${currentSupport.mode}, confirmed by ${currentSupport.source} on ${currentSupport.confirmedAt}.${newerConcern ? " A later concern restores watching pending caregiver review." : " Earlier history is retained; this confirmation governs the invitation."}`, []);
  const breaks = history.filter((o) => o.breakTaken === true);
  if (breaks.length) explain("A break was reported. Rest remains available; a break alone does not imply discomfort or change contact expectations.", [], breaks.map((o) => o.id));
  const imitation = history.filter((o) => o.imitated === true);
  if (imitation.length) explain("Caregiver reported copied hand movement; retain that report without calling it brushing or requesting another gesture.", [], imitation.map((o) => o.id));
  const reminderSupport = fact("support") === "verbal_reminders";
  const supportedAttempts = history.filter((o) => o.attempted === true && o.support);
  const longerInitiation = !watch && Boolean(supportedAttempts.length && reminderSupport);
  if (longerInitiation) explain("Caregiver reported an attempt with support; allow more time before the first invitation, while retaining help. This does not establish independent initiation.", ["support"], supportedAttempts.map((o) => o.id));
  const extraQuiet = revision.moreQuiet ? 4000 : 0;
  if (revision.moreQuiet) explain("Caregiver requested four extra seconds of quiet per scene.", []);
  if (revision.watchOnly) explain("Caregiver requested invitations to watch only; no contact invitation.", []);
  const watchingOnly = watch || Boolean(revision.watchOnly);
  const quiet = (watchingOnly ? 8000 : 3000) + extraQuiet;
  const noLanguage = language && language !== "en-US";
  const supported = goal.intent === "brush_hair" && !noLanguage;
  const scenes = [];
  const add = (id, dialogue, action, demonstration, pause, invitation = null, media = "yimma") => {
    const order = scenes.length + 1;
    const estimatedSpeechMs = Math.ceil(dialogue.split(/\s+/).length / (brief ? 2 : 2.5) * 1000);
    scenes.push({ sceneId: id, order, beatId: id.toUpperCase(), dialogue, yimmaAction: action, demonstrationDirection: demonstration,
      optionalParticipation: invitation, media, mediaStatus: "existing_still_rough_preview", processingPauseMs: pause,
      ...(theme === "space" ? { mediaAssetId: moonGarden.bindings[id], mediaStatus: "scene_artwork_unresolved" } : {}),
      durationMs: estimatedSpeechMs + pause + 700, timingBasis: "estimated speech plus quiet; actual scene advance waits for TTS completion",
      narration: { narratorIdentity: "yimma", text: dialogue, language: "en-US", source: "care_episode_local_fixture", delivery: { rate: brief ? 0.86 : 0.96, pitch: 1 } },
      camera: { intent: "hold" }, transition: { durationMs: 200 },
    });
  };
  if (supported) {
    const stories = {
      boats: ["Yimma has a little boat. A picnic basket needs a ride across the pond.", "Oh! The basket tips the boat. Yimma moves it to the middle. Now the boat sits flat.", "Before the picnic, our helper gets ready. The brush is beside the mirror.", "The helper finds a tangle and stops. Help can make it gentler. The boat can wait.", "Yimma guides the boat across the pond. The basket reaches the picnic blanket.", "The picnic has arrived. Yimma rests beside the boat. We can rest or watch again."],
      space: ["Yimma is taking a seed to a pretend moon garden. The little spaceship is packed.", "The seed pot rolls! Yimma puts it in a snug box. Now it can travel safely.", "Our helper gets ready before putting on a pretend space helmet. The hairbrush is by the mirror.", "A tangle stops the brush. The helper pauses and asks for help. The spaceship can wait.", "Yimma flies to the moon garden and plants the seed. A little leaf opens in our pretend story.", "The moon garden has its seed. Yimma parks the spaceship for a rest. We can rest or watch again."],
      getting_ready: ["Yimma is taking a picnic to the garden. A little blanket is ready.", "Whoosh! A breeze lifts the blanket. Yimma holds it down with the picnic basket.", "Our helper gets ready for the picnic. The hairbrush is beside the mirror.", "The brush reaches a tangle. The helper stops and asks for help. The picnic can wait.", "Yimma moves the blanket behind a bush, away from the wind. The basket stays steady this time.", "The picnic is ready in the quiet garden. Yimma rests on the blanket. We can rest or watch again."]
    };
    const story = stories[theme];
    const planned = "Storyboard only: existing stills do not yet depict or animate these events.";
    add("welcome", story[0], story[0], planned, quiet);
    add("watch", discomfort && watchingOnly ? "You can watch from here. There is no need to try. Help is here." : watchingOnly ? "You can watch the whole story. There is no need to try." : "There is time to get ready. Watching is fine. Help is here if you want it.", "Yimma leaves time before continuing the adventure.", planned, (longerInitiation ? 12000 : discomfort && watchingOnly ? 14000 : watchingOnly ? 10000 : 5000) + extraQuiet, watchingOnly ? "Watching only; no physical action requested." : "Optional self-initiation; no response required.");
    add("event", story[1], story[1], planned, quiet);
    add("brush", story[2] + " The helper holds the handle.", "Yimma waits with the story's delivery while the human helper gets ready.", "Planned close-up of human hand gripping the handle. Canonical Yimma watches, with unchanged anatomy. " + planned, quiet, null, "brush");
    add("demonstration", brief ? "The helper places the brush on their hair. One gentle stroke goes down." : "The helper places the bristles on their hair and moves the brush gently downward, keeping hold of the handle.", "Yimma watches a human helper demonstrate; frills are not presented as human hair.", "UNRESOLVED: human hair, stable grip, visible bristle contact, one uninterrupted downward stroke. No brushing motion exists in this preview.", quiet, null, "brush");
    add("help", story[3], "Yimma waits without rushing the helper or continuing the departure.", "Planned close-up: brush stops at resistance; helper requests assistance without pulling. " + planned, quiet);
    add("invitation", watchingOnly ? "You can keep watching. Our story will keep going." : "If you want, try one gentle stroke with help. Or keep watching. Our story will keep going.", "Yimma waits without evaluating participation; the story continues either way.", watchingOnly ? "Watching only. No physical response requested." : "Optional real-world invitation, not device-observed performance.", quiet, watchingOnly ? "Watching only; no physical action requested." : "Optional gentle stroke with help; no response required.");
    add("arrival", story[4], story[4], planned, quiet);
    add("ending", story[5], story[5], planned + " Ending is unconditional, not a reward for participation.", 3000 + extraQuiet);
    for (const scene of scenes) {
      const override = revision.dialogueOverrides?.[scene.sceneId];
      if (typeof override === "string" && override.trim() && override.trim() !== scene.dialogue) {
        if (watchingOnly && !revision.watchOnlyDialogueReviewed) {
          explain(`Dialogue edit for ${scene.sceneId} retained but not applied: confirm it contains no physical participation instructions for watching-only playback.`, []);
          continue;
        }
        scene.dialogue = override.trim(); scene.narration.text = scene.dialogue;
        scene.durationMs = Math.ceil(scene.dialogue.split(/\s+/).length / (brief ? 2 : 2.5) * 1000) + scene.processingPauseMs + 700;
        explain(`Caregiver revised dialogue in ${scene.sceneId}; review the exact wording before approval.`, []);
      }
    }
  }
  return {
    schemaVersion: 1, compositionMode: "deterministic_local_fixture", skillId: goal.intent, learnerId: profile.id,
    goalId: goal.id, originalGoal: goal.original, profileRevision: profile.revision, profileSnapshot: copy(profile), observationIds: references, observationHistory: history,
    storyKey: theme, participationSupportHistory: copy(supportHistory),
    participationMode: watchingOnly ? "watch_only" : "optional_brush", revisionScope: "This goal's subsequent drafts only; profile preferences are unchanged.",
    title: !supported ? "Episode unavailable" : theme === "boats" ? "Yimma and the little delivery boat" : theme === "space" ? "Yimma’s moon-garden delivery" : "Yimma’s windy picnic",
    status: supported ? "draft" : "unavailable", unavailableReason: !goal.intent ? "A suitable episode for this goal is not available. Your request is saved." : noLanguage ? "This local fixture only has English dialogue. Your language preference is preserved; a suitable language version is unavailable." : null,
    adaptations, revisionRequest: copy(revision), mediaLimitations: ["Rough narrated still-image preview, not animation or a completed brushing demonstration.", "Planned human-hair demonstration is unresolved. Canonical Yimma frills are not human hair."],
    unknowns: FACT_KEYS.filter((key) => !fact(key)).map((key) => `${key}: not caregiver-confirmed`).concat(["Physical performance is not device-observed", "Independent routine initiation, retention and transfer remain unknown"]),
    scenes, estimatedDurationMs: scenes.reduce((sum, scene) => sum + scene.durationMs, 0),
  };
}

function toPlaybackScenes(version, catalog) {
  requireValue(version.status !== "unavailable" && version.scenes.length, "Episode is unavailable.");
  return buildYimmaCartoonPlaybackScenes({ scenes: version.scenes }, version.scenes.map((scene) => sceneMediaOutput(version, scene, catalog)));
}

function createCareEpisodeStore(storage, namespace = "synthetic", clock = () => new Date().toISOString(), keyOverride = null) {
  requireValue(["synthetic", "local"].includes(namespace), "Invalid care episode namespace.");
  const key = keyOverride || `yimma.careEpisodes.${namespace}.v1`;
  let queue = Promise.resolve();
  let count = 0;
  const id = (kind) => `${kind}_${Date.now().toString(36)}_${++count}_${Math.random().toString(36).slice(2, 8)}`;
  async function read() {
    const raw = await storage.getItem(key);
    if (!raw) return empty();
    const state = JSON.parse(raw);
    requireValue(state.schemaVersion === 1 && state.learners && Array.isArray(state.versions), "Care episode storage is unreadable; existing data was not replaced.");
    return state;
  }
  function write(work) {
    const run = queue.catch(() => {}).then(async () => {
      const state = await read(); const result = work(state);
      await storage.setItem(key, JSON.stringify(state)); return copy(result);
    });
    queue = run; return run;
  }
  const learner = (state, learnerId) => { const value = state.learners[learnerId]; requireValue(value, "Select an existing learner."); return value; };
  const goalFor = (state, goalId) => { const goal = state.goals.find((g) => g.id === goalId); requireValue(goal, "Goal not found."); return goal; };
  function draft(state, goal, revision) {
    const profile = learner(state, goal.learnerId);
    const relevant = state.observations.filter((o) => o.learnerId === profile.id && o.skillId === goal.intent);
    const supports = (state.participationSupports || []).filter((s) => s.learnerId === profile.id && s.skillId === goal.intent);
    const base = revision.productionKind==='general_illustrated_v1'?null:composeEpisode(profile, goal, relevant, revision, supports);
    const content = revision.productionKind === 'general_illustrated_v1'
      ? require('./generalEpisodeProduction').composeGeneralEpisode(profile, goal, revision.teachingAnswers, revision, relevant)
      : revision.authoredContentId === "brush_hair_moon_garden_expanded_v1" ? require('./expandedBrushHair').composeExpanded(base, profile, revision) : base;
    const version = { ...content, id: id("episode"), version: state.versions.filter((v) => v.goalId === goal.id).length + 1, createdAt: clock() };
    state.versions.push(version); goal.latestVersionId = version.id; goal.approvedVersionId = null;
    return version;
  }
  function approved(state, versionId) {
    const version = state.versions.find((v) => v.id === versionId);
    requireValue(version, "Episode version not found.");
    const goal = goalFor(state, version.goalId);
    const approval = state.approvals.find((a) => a.versionId === versionId);
    requireValue(goal.approvedVersionId === versionId && goal.latestVersionId === versionId && approval && JSON.stringify(approval.snapshot) === JSON.stringify(version), "This exact version needs caregiver approval.");
    return copy(approval.snapshot);
  }
  return {
    key,
    async read() { await queue.catch(() => {}); return copy(await read()); },
    saveProfile(profile) { return write((state) => {
      requireValue(Boolean(profile.synthetic) === (namespace === "synthetic"), "Synthetic and real learner records must stay separate.");
      requireValue(profile.id && profile.name && profile.facts, "Incomplete learner profile.");
      const existing = state.learners[profile.id];
      const value = { ...copy(profile), revision: (existing?.revision || 0) + 1, updatedAt: clock() };
      state.learners[profile.id] = value; return value;
    }); },
    seedFixtures() { return write((state) => {
      requireValue(namespace === "synthetic", "Fixtures cannot be installed into real records.");
      for (const profile of syntheticProfiles(clock())) if (!state.learners[profile.id]) state.learners[profile.id] = profile;
      return state.learners;
    }); },
    seedExpandedFixtures() { return write(state => {
      requireValue(namespace === 'synthetic', 'Expanded fixtures cannot enter real records.');
      for (const profile of require('./expandedBrushHair').expandedProfiles(clock())) if (!state.learners[profile.id]) state.learners[profile.id] = profile;
      return state.learners;
    }); },
    assignProduction(learnerId, original) { return write(state => {
      learner(state, learnerId); requireValue(String(original).trim(), 'Enter a caregiver goal.');
      const goal = { id:id('goal'),learnerId,original:String(original).trim(),intent:'care_goal:'+String(original).trim().toLowerCase().replace(/\s+/g,' '),createdAt:clock(),requestedBy:'caregiver',latestVersionId:null,approvedVersionId:null };
      const prior=state.versions.filter(v=>v.productionKind==='general_illustrated_v1'&&v.learnerId===learnerId&&v.skillId===goal.intent&&v.teachingPlan?.answers?.routineConfirmed).at(-1);
      state.goals.push(goal); return draft(state,goal,{productionKind:'general_illustrated_v1',...(prior?{teachingAnswers:{...copy(prior.teachingPlan.answers),routineConfirmed:false},reusedTeachingFacts:{versionId:prior.id,profileRevision:prior.profileRevision,source:'this_learner_same_goal_confirmed_facts_need_reconfirmation'}}:{})});
    }); },
    confirmTeachingPlan(goalId, answers) { return write(state => {
      const goal=goalFor(state,goalId);const previous=state.versions.find(v=>v.id===goal.latestVersionId);
      requireValue(previous?.productionKind==='general_illustrated_v1','Select a general illustrated draft.');
        const mergedAnswers={...previous.teachingPlan.answers,...answers,skillContext:{...previous.teachingPlan.answers.skillContext,...answers.skillContext}};
        return draft(state,goal,{...previous.revisionRequest,teachingAnswers:require('./generalEpisodeProduction').normalizeAnswers(mergedAnswers),teachingConfirmation:{learnerId:goal.learnerId,goal:goal.original,source:namespace==='synthetic'?'synthetic_caregiver_confirmation':'caregiver_confirmation',date:clock()}});
    }); },
    bindProductionIllustration(versionId, sceneId, asset, review) { return write(state => {
      const previous=state.versions.find(v=>v.id===versionId);const goal=goalFor(state,previous?.goalId);
      requireValue(previous?.productionKind==='general_illustrated_v1'&&goal.latestVersionId===versionId,'Bind to the latest general draft.');
      const content=require('./generalEpisodeProduction').bindIllustration(previous,sceneId,asset,review);
      const version={...content,id:id('episode'),version:previous.version+1,createdAt:clock()};
      state.versions.push(version);goal.latestVersionId=version.id;goal.approvedVersionId=null;return version;
    }); },
    assignAuthored(learnerId, original = SHARED_GOAL) { return write(state => {
      learner(state, learnerId); requireValue(canonicalizeCaregiverLessonRequest(original) === 'brush_hair', 'Expanded content is scoped to Brush Hair.');
      const goal = { id: id('goal'), learnerId, original, intent: 'brush_hair', createdAt: clock(), requestedBy: 'caregiver', latestVersionId: null, approvedVersionId: null };
      state.goals.push(goal); return draft(state, goal, { authoredContentId: 'brush_hair_moon_garden_expanded_v1' });
    }); },
    assign(learnerId, original) { return write((state) => {
      learner(state, learnerId); requireValue(String(original).trim(), "Enter a goal.");
      const goal = { id: id("goal"), learnerId, original: String(original).trim(), intent: canonicalizeCaregiverLessonRequest(original), createdAt: clock(), requestedBy: "caregiver", latestVersionId: null, approvedVersionId: null };
      state.goals.push(goal); return draft(state, goal, {});
    }); },
    revise(goalId, revision = {}) { return write((state) => {
      const goal = goalFor(state, goalId);
      const previous = state.versions.find((v) => v.id === goal.latestVersionId)?.revisionRequest || {};
      const supplied = Object.fromEntries(Object.entries(revision).filter(([, value]) => value !== undefined));
      const merged = { ...previous, ...supplied, dialogueOverrides: { ...previous.dialogueOverrides, ...supplied.dialogueOverrides } };
      for (const [key, value] of Object.entries(merged.dialogueOverrides)) if (value === null) delete merged.dialogueOverrides[key];
      if (Object.keys(supplied.dialogueOverrides || {}).length || (supplied.watchOnly !== undefined && supplied.watchOnly !== previous.watchOnly)) merged.watchOnlyDialogueReviewed = supplied.watchOnlyDialogueReviewed === true;
      return draft(state, goal, merged);
    }); },
    confirmParticipationSupport(goalId, mode) { return write((state) => {
      requireValue(["watch_only", "optional_brush"].includes(mode), "Choose watching or optional brushing with help.");
      const goal = goalFor(state, goalId);
      requireValue(goal.intent === "brush_hair", "Current support is scoped to Brush Hair.");
      const previous = state.versions.find((v) => v.id === goal.latestVersionId)?.revisionRequest || {};
      const confirmation = { id: id("participation_support"), learnerId: goal.learnerId, skillId: goal.intent, goalId, mode, confirmedAt: clock(), source: namespace === "synthetic" ? "synthetic_caregiver_confirmation" : "caregiver_confirmation", masteryEligible: false };
      (state.participationSupports ||= []).push(confirmation);
      return draft(state, goal, { ...previous, watchOnly: mode === "watch_only", watchOnlyDialogueReviewed: false });
    }); },
    approve(versionId) { return write((state) => {
      const version = state.versions.find((v) => v.id === versionId); requireValue(version?.status === "draft", "Only available drafts can be approved.");
      if(version.productionKind==='general_illustrated_v1')requireValue(require('./generalEpisodeProduction').canApproveGeneral(version),'Teaching questions and required illustrations must be resolved before exact-version approval.');
      const goal = goalFor(state, version.goalId); requireValue(goal.latestVersionId === versionId, "Review the latest version before approving.");
      if (!state.approvals.some((a) => a.versionId === versionId)) state.approvals.push({ versionId, approvedBy: "caregiver", approvedAt: clock(), scope: version.productionKind==='general_illustrated_v1'?'exact_illustrated_content_and_media':'rough_still_preview_only', snapshot: copy(version) });
      goal.approvedVersionId = versionId; return version;
    }); },
    async approvedVersion(versionId) { await queue.catch(() => {}); return approved(await read(), versionId); },
    startExperience(versionId) { return write((state) => {
      const version = approved(state, versionId);
      const experience = { id: id("experience"), learnerId: version.learnerId, versionId, skillId: version.skillId, startedAt: clock(), completedAt: null, reportStatus: "unknown", evidenceType: "playback_telemetry_only", masteryEligible: false };
      state.experiences.push(experience); return experience;
    }); },
    startArchivedExperience(payload) { return write(state=>{
      const version=payload?.episode;
      requireValue(version?.productionKind==='general_illustrated_v1'&&Boolean(version.profileSnapshot.synthetic)===(namespace==='synthetic'),'Archived experience namespace mismatch.');
      requireValue(payload.release?.originalApproval?.versionId===version.id&&JSON.stringify(payload.release.originalApproval.snapshot)===JSON.stringify(version),'Archived exact approval is missing.');
      requireValue(state.versions.some(v=>v.id===version.id&&JSON.stringify(v)===JSON.stringify(version)),'Archived version does not match the retained local production version.');
      const experience={id:id('experience'),learnerId:version.learnerId,versionId:version.id,skillId:version.skillId,startedAt:clock(),completedAt:null,reportStatus:'unknown',evidenceType:'playback_telemetry_only',masteryEligible:false};
      state.experiences.push(experience);return experience;
    }); },
    completeExperience(experienceId) { return write((state) => {
      const experience = state.experiences.find((e) => e.id === experienceId); requireValue(experience, "Experience not found.");
      experience.completedAt = clock(); return experience;
    }); },
    skipReport(experienceId) { return write((state) => {
      const experience = state.experiences.find((e) => e.id === experienceId); requireValue(experience, "Experience not found.");
      requireValue(experience.reportStatus !== "reported", "An existing report cannot be erased by skipping.");
      experience.reportStatus = "not_reported"; return experience;
    }); },
    observe(experienceId, report) { return write((state) => {
      requireValue(namespace === "synthetic" || report.source !== "synthetic_caregiver_report", "Synthetic reports cannot be saved to real learner records.");
      const experience = state.experiences.find((e) => e.id === experienceId); requireValue(experience, "Experience not found.");
      requireValue(experience.reportStatus !== "reported", "This experience already has a report; start a new experience for another observation.");
      requireValue(report.context?.trim(), "Describe the activity context.");
      requireValue(!report.watchedOnly || (!report.attempted && !report.imitated && !report.independentAction?.trim()), "Watched only conflicts with a reported action.");
      requireValue(report.note?.trim() || report.support?.trim() || report.independentAction?.trim() || SIGNALS.some((k) => typeof report[k] === "boolean"), "Record an observation or skip reporting.");
      const observation = { id: id("observation"), learnerId: experience.learnerId, versionId: experience.versionId, experienceId, skillId: experience.skillId, timestamp: clock(), source: namespace === "synthetic" ? "synthetic_caregiver_report" : "caregiver_report", context: report.context.trim(), note: String(report.note || "").trim(), support: String(report.support || "").trim(), independentAction: String(report.independentAction || "").trim(),
        observationSchemaVersion: 2, ...Object.fromEntries(SIGNALS.map((k) => [k, typeof report[k] === "boolean" ? report[k] : null])), deviceObservedPhysicalPerformance: false, masteryEligible: false };
      state.observations.push(observation); experience.reportStatus = "reported"; return observation;
    }); },
  };
}
module.exports = { SHARED_GOAL, FACT_KEYS, observationView, syntheticProfiles, syntheticReport, composeEpisode, toPlaybackScenes, createCareEpisodeStore };
