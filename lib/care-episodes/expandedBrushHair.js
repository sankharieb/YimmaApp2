"use strict";
const canonical = require('../../data/care-episodes/brush-hair-expanded-source.json');
const { resolveFriendName } = require('./friendNaming');
const AUTHORING_FACT_KEYS = ['friendNameChoice', 'fictionalFriendName', 'preferredName', 'pronunciation', 'pronouns', 'quietTimeMs', 'hairTool', 'hairPreparation', 'hairCondition', 'hairStrokePath', 'hairAssistance', 'representation'];
const confirmed = (profile, key) => profile.facts[key]?.status === 'caregiver_confirmed' ? profile.facts[key].value : null;
const clone = value => JSON.parse(JSON.stringify(value));
// Each adapted line corresponds to a canonical speaker turn; the teaching order stays intact.
const SHORT = [
 ['Hello, [Name]. Our seed is going to the moon garden.', 'A big trip. A little seed.', 'There. A snug place to ride.'],
 ['Our seed is ready. Let’s get comfortable.', 'My hair has a knot.', 'We can take our time. The ship can wait.'],
 ['Brushing can untangle hair. We can arrange it how we like.', 'Gently. No pulling.'],
 ['Here is our hairbrush.', 'The handle. We hold this part.', 'The bristles. They help untangle hair.', 'Here is the handle again.'],
 ['Would you like to hold it?', 'Yes.', 'Fingers around the handle. Thumb around it, too.', 'A steady hold. A comfortable hand.'],
 ['Would you like help with the knot?', 'Help, please.', 'Start near the ends of this small section.', 'Bristles into hair. Gently toward the ends.'],
 ['It’s stuck.', 'Pause. No pulling.', 'You can ask for help. You can take a break.', 'Help, please.', 'Little movements. We can stop.'],
 ['This part is easier. Start a little higher.', 'Then another small section.', 'That feels better.'],
 ['You can watch us. No need to try.'],
 ['How does your hair feel?', 'Comfortable.', 'Is it how you like it?', 'The brush can rest here.', 'Our friend held the handle. Moved gently. Stopped for help.'],
 ['Our little passenger is ready.', 'A place for the seed?', 'Right here.', 'A little leaf opens in our pretend story.'],
 ['We took our time. We helped each other.', 'Now we can rest.'],
];
const SHOTS = [
 ['Yimma and illustrated friend', 'Wide ramp/ocean establishing shot, then medium seed catch and blue-box placement.', 'Pot tipping, catch and secure placement are distinct actions; friend waits at ramp.', ['01_departure.png', '02_seed_tipping.png', '03_seed_secured.png']],
 ['Friend and Yimma', 'Medium mirror two-shot; brush and helmet on counter.', 'Friend touches own loose section; Yimma never reaches for head.', ['04_helper_grip.png']],
 ['Friend and Yimma', 'Face/hair medium close-up, then gaze toward brush.', 'Respectful expression, no appearance shaming or exaggerated knots.', ['04_helper_grip.png']],
 ['Yimma', 'Whole tool in view, then handle close-up, then bristles and handle again.', 'Correct brush anatomy; pointing identifies handle and bristles without hiding them.', ['04_helper_grip.png', 'object_hair_brush_v2.png']],
 ['Yimma and friend', 'Same-side hand-level close-up including both connected wrists/arms throughout transfer.', 'Handle-first offer; friend agrees and grips before Yimma releases; thumb/fingers visible; bristles face hair.', ['04_helper_grip.png', '06_brush_release.png']],
 ['Friend and familiar helper', 'Mirror medium shot for consent, then uninterrupted contact close-up.', 'Ask, agreement, then helper touches/supports section. Visible grip, bristles entering lower section and short gentle pass to ends. Silent complete pass, repeat with cue. No cut or interpolation substitutes for motion.', ['04_helper_grip.png', '05_brush_contact.png']],
 ['Friend, helper and Yimma', 'Same-side contact shot: resistance, immediate stop, brush clear, help request, helper continuation; brief seed-box insert.', 'No pulling; support section only after permission; show assistance through ends, never jump to smooth hair.', ['07_help_request.png', '05_brush_contact.png', '03_seed_secured.png']],
 ['Friend and helper', 'Same camera side; section/contact close-up, then relaxed shoulders.', 'Lower part untangled before start moves higher; gentle pass toward ends; another small section; quiet demonstration.', ['05_brush_contact.png']],
 ['Yimma, friend and helper', 'Yimma faces viewer; brush at rest; slow fictional demonstration in one shot.', 'No demanded response; profile quiet interval; modeled movement continues regardless of viewer participation.', ['04_helper_grip.png', '05_brush_contact.png']],
 ['Friend and Yimma', 'Mirror medium shot and brush put-down insert.', 'Comfortable arrangement without makeover; nod and visible brush placement; recap describes friend only.', ['06_brush_release.png']],
 ['Yimma and friend', 'Secure box check, smooth travel wide, arrival, planting close-up, leaf insert.', 'Travel, planting and leaf remain distinct visible events; unconditional delivery.', ['03_seed_secured.png', '08_arrival.png', '09_planting.png', '10_first_leaf.png']],
 ['Yimma and friend', 'Peaceful garden wide; parked ship behind; gentle leaf movement; hold ending.', 'Both rest; Watch again and My stories; no caregiver tools or auto-next.', ['11_rest.png']],
];
function productionShots() {
 return canonical.scenes.map((scene, i) => ({ sceneId: scene.sceneId, order: scene.order, priority: i >= 3 && i <= 7 ? 1 : i === 8 ? 2 : 3,
   actor: SHOTS[i][0], framing: SHOTS[i][1], contactAndReviewCriteria: SHOTS[i][2],
   referenceAssets: SHOTS[i][3].map(name => name === 'object_hair_brush_v2.png' ? 'assets/environments/hygiene/' + name : 'data/care-episodes/moon-garden/images/' + name),
   action: scene.authoring, status: 'missing_required_media', requiresContinuousMotion: [1, 5, 6, 7, 8, 9, 11, 12].includes(scene.order) }));
}
function expandedProfiles(date = '2026-10-03T00:00:00.000Z') {
 const { syntheticProfiles } = require('./careEpisodeLoop');
 return syntheticProfiles(date).map((p, i) => {
   const values = { friendNameChoice: 'learner_preferred', fictionalFriendName: null, preferredName: i ? 'Sam' : 'Alex', pronunciation: i ? 'Sam' : 'AL-eks', pronouns: 'they/them', quietTimeMs: i ? '8000' : '14000',
    hairTool: 'Caregiver-selected soft-bristle hairbrush', hairPreparation: 'No added preparation in this synthetic example', hairCondition: 'Loose hair; small sections with knots near ends',
    hairStrokePath: 'Support a small section above its ends; short gentle passes from the lower part toward ends; move higher only after lower hair untangles',
    hairAssistance: 'Familiar helper asks and waits for agreement before supporting hair; stop, clear brush, ask for help or break at resistance',
    representation: null };
   return { ...p, id: `synthetic-expanded-${i ? 'b' : 'a'}`, name: `Expanded ${i ? 'B — Sam, optional participation' : 'A — Alex, watching only'}`,
    facts: { ...p.facts, ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { value, status: value ? 'caregiver_confirmed' : 'unknown', source: 'synthetic_caregiver_fixture', date }])) } };
 });
}
function composeExpanded(base, profile, revision) {
 // Rejected synthetic naming facts must not leak into real episode metadata either.
 profile = clone(profile);
 for (const key of ['friendNameChoice','fictionalFriendName','preferredName','pronunciation']) {
  if (!profile.synthetic && /^synthetic/i.test(profile.facts[key]?.source || ''))
   profile.facts[key] = { value: null, status: 'unknown', source: 'rejected_synthetic_naming_fact', date: profile.updatedAt };
 }
 const watch = base.participationMode === 'watch_only';
 const brief = confirmed(profile, 'communication') === 'short_phrases';
 const fictionalFriend = resolveFriendName(profile);
 const name = fictionalFriend.name;
 const pronunciation = fictionalFriend.speechName;
 const pronouns = confirmed(profile, 'pronouns');
 const possessive = { 'they/them': 'their', 'he/him': 'his', 'she/her': 'her' }[pronouns];
 const replace = text => text.replaceAll('[Name]', name);
 const visual = text => replace(text).replace(/\btheir\b/g, possessive || 'their');
 const quietValue = Number(confirmed(profile, 'quietTimeMs'));
 const quiet = Number.isFinite(quietValue) && quietValue >= 1000 && quietValue <= 60000 ? quietValue : watch ? 14000 : 8000;
 const unknowns = AUTHORING_FACT_KEYS.filter(key => !['friendNameChoice','fictionalFriendName','preferredName','pronunciation'].includes(key) && !confirmed(profile, key)).map(key => `${key}: not caregiver-confirmed`);
 if (pronouns && !possessive) unknowns.push('Selected pronouns need authored visual-language review; canonical friend directions retained.');
 if (!confirmed(profile, 'quietTimeMs') || !Number.isFinite(quietValue) || quietValue < 1000 || quietValue > 60000) unknowns.push('Quiet duration needs review; preview default used.');
 if (confirmed(profile, 'communication') !== 'short_phrases' && confirmed(profile, 'communication') !== 'conversational') unknowns.push('Communication adaptation needs review; full authored dialogue retained.');
 if (!['watch_or_gesture', 'demonstrate'].includes(confirmed(profile, 'participation'))) unknowns.push('Participation preference needs review; no viewer physical invitations until confirmed.');
 const mode = watch || !['watch_or_gesture', 'demonstrate'].includes(confirmed(profile, 'participation')) ? 'watch_only' : 'optional_brush';
 const scenes = canonical.scenes.map((source, i) => {
   const selected = source.dialogue.filter(line => line.variant === 'both' || line.variant === mode);
   const turns = selected.map((line, n) => ({ speaker: line.speaker, text: replace(brief && mode === 'watch_only' ? SHORT[i][n] : line.text) }));
   let dialogue = turns.map(line => line.text).join(' ');
   // Authored revisions remain explicit and cannot silently reintroduce invitations in watch mode.
   const override = revision.dialogueOverrides?.[source.sceneId];
   let edited = false;
   if (typeof override === 'string' && override.trim() && mode !== 'watch_only') { dialogue = override.trim(); edited = true; }
   const pause = (i === 8 ? Math.max(quiet, 12000) : quiet) + (revision.moreQuiet ? 4000 : 0);
   const segments = turns.map((turn, n) => ({ text: (brief && mode === 'watch_only' ? SHORT[i][n] : selected[n].text).replaceAll('[Name]', pronunciation || name),
    quietBeforeMs: i === 5 && n === 3 ? quiet : i === 8 && n === 1 ? quiet : i === 11 && n === 1 ? quiet : 0 }));
   const internalQuiet = edited ? 0 : segments.reduce((sum, segment) => sum + segment.quietBeforeMs, 0);
   const reuse = { 0: 'moon_garden.departure.v1', 10: 'moon_garden.delivery.v1', 11: 'moon_garden.rest.v1' }[i];
   return { sceneId: source.sceneId, order: source.order, beatId: source.sceneId.toUpperCase(), title: source.title,
    dialogue, dialogueTurns: edited ? [{ speaker: 'Caregiver-edited narration', text: dialogue }] : turns,
    canonicalDialogue: clone(source.dialogue), canonicalAuthoring: source.authoring,
    dialogueScope: edited ? 'caregiver_edit_requires_review' : brief && mode === 'watch_only' ? 'short_language_adaptation_requires_review' : 'canonical_full_selected_variant',
    yimmaAction: visual(source.authoring), demonstrationDirection: visual(source.authoring),
    optionalParticipation: mode === 'optional_brush' && [3, 8].includes(i) ? 'Optional invitation only; no response required; story continues.' : null,
    media: 'scene', mediaAssetId: reuse || `expanded.missing.${source.sceneId}`, mediaStatus: reuse ? 'partial_storyboard_only' : 'required_shot_missing',
    mediaCoverage: reuse ? 'Existing plate depicts the departure, first leaf or rest only. Illustrated friend and required continuous events are absent.' : 'No reviewed artwork for the required shot.',
    requiredMediaComplete: false, requiredMedia: productionShots()[i],
    quietIntervals: i === 5 ? ['Quiet before stroke cue; actual silent complete stroke pending continuous media.'] : i === 8 ? ['Pause after invitation; then quiet observation; modeled movement pending media.'] : i === 11 ? ['Quiet pause between ending lines, then hold rest.'] : ['Quiet observation after dialogue.'],
    processingPauseMs: pause, durationMs: Math.ceil(dialogue.split(/\s+/).length / (brief ? 2 : 2.5) * 1000) + pause + internalQuiet + 700,
    narration: { narratorIdentity: 'yimma', text: edited ? dialogue : segments.map(segment => segment.text).join(' '), language: 'en-US', source: canonical.contentId,
      delivery: { rate: brief ? 0.86 : 0.96, pitch: 1 }, ...(edited ? {} : { segments }) },
    camera: { intent: 'hold' }, transition: { durationMs: 200 } };
 });
 return { ...base, profileSnapshot: clone(profile), fictionalFriend, authoredContentId: canonical.contentId, authoredContentVersion: canonical.contentVersion, canonicalSourceSha256: canonical.sourceSha256,
  storyKey: 'expanded_moon_garden', title: replace(canonical.title), compositionMode: 'canonical_authored_profile_adaptation',
  participationMode: mode, scenes: base.status === 'unavailable' ? [] : scenes,
  adaptations: [...base.adaptations.filter(a => !/omit elementary object labeling|pretend setting/.test(a.change)), { change: `${brief && mode === 'watch_only' ? 'Shortened adaptation requires review; not an exact canonical copy.' : 'Full canonical dialogue with selected participation variant.'} Speaker turns use the existing warm Yimma voice; character voices are not invented.${mode === 'watch_only' && Object.keys(revision.dialogueOverrides || {}).length ? ' Watching-only text edits are retained for review and not applied; canonical/adapted invitations remain watching only.' : ''}`, profileFacts: ['preferredName','pronunciation','pronouns','communication','quietTimeMs','participation','hairTool','hairPreparation','hairCondition','hairStrokePath','hairAssistance'].map(key => ({ key, ...profile.facts[key] })), observationIds: [] }],
  unknowns: [...base.unknowns, ...unknowns, 'Illustrated friend is not asserted to be the learner’s likeness.', 'Example technique needs caregiver match review; routine facts are shown, not interpreted as automatic technique changes.'],
  personalization: Object.fromEntries(AUTHORING_FACT_KEYS.map(key => [key, { value: confirmed(profile, key), sourceFact: profile.facts[key] || null }])),
  releaseBlockers: ['Required instructional/story media incomplete.', ...unknowns],
  mediaLimitations: ['Three existing plates supply partial departure, leaf and rest imagery only. Remaining shots are unavailable.', 'No continuous brushing, handoff, tangle stop, help or travel motion. Image-only preview cannot demonstrate these actions.', 'Authored quiet beats run between narrator turns; visual action synchronization remains a production requirement.'],
  estimatedRuntime: canonical.estimatedRuntime, estimatedDurationMs: scenes.reduce((sum, scene) => sum + scene.durationMs, 0),
  revisionRequest: { ...revision, authoredContentId: canonical.contentId },
 };
}
module.exports = { canonical, AUTHORING_FACT_KEYS, expandedProfiles, composeExpanded, productionShots };
