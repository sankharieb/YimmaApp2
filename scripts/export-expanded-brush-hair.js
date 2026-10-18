"use strict";
const fs = require('node:fs');
const { createCareEpisodeStore } = require('../lib/care-episodes/careEpisodeLoop');
const { canonical, productionShots } = require('../lib/care-episodes/expandedBrushHair');
async function run() {
 const memory = new Map();
 const store = createCareEpisodeStore({ getItem: async key => memory.get(key) || null, setItem: async (key, value) => memory.set(key, value) }, 'synthetic', () => '2026-10-03T00:00:00.000Z');
 await store.seedExpandedFixtures();
 const versions = [];
 for (const suffix of ['a', 'b']) {
  const version = await store.assignAuthored(`synthetic-expanded-${suffix}`);
  // Stable export identities only; these are drafts, never installed approvals.
  version.id = `export-expanded-${suffix}-draft-v1`; version.goalId = `export-expanded-${suffix}-goal`;
  versions.push(version);
  const lines = [`# ${version.title}`, '', `SYNTHETIC ${suffix.toUpperCase()} — unapproved draft v1. ${suffix === 'a' ? 'Short language adaptation requiring review; not an exact copy of canonical dialogue.' : 'Canonical full dialogue, optional participation variant.'}`, '',
   `Goal: ${version.originalGoal}`, `Content: ${canonical.contentId}, source SHA-256 ${canonical.sourceSha256}`, `Narration: all speaker turns use the existing warm Yimma voice.`, `Duration estimate: ${Math.round(version.estimatedDurationMs / 1000)} seconds; requested 4–5 minutes is a planning estimate.`, '',
   '## Personalization', '', ...Object.entries(version.personalization).map(([key, fact]) => `- ${key}: ${fact.value || 'Unknown'} (${fact.sourceFact?.source || 'unknown'}; ${fact.sourceFact?.date || 'undated'})`), '',
   '## Scenes', ''];
  for (const scene of version.scenes) lines.push(`### ${scene.order}. ${scene.title}`, '', ...scene.dialogueTurns.map(turn => `${turn.speaker}: “${turn.text}”\n`),
   `Quiet: ${scene.processingPauseMs / 1000}s after narration. ${scene.quietIntervals.join(' ')}`, '', `Media: ${scene.mediaStatus}. ${scene.mediaCoverage}`, '',
   'Complete canonical visual/action directions and variant context (reference, not additional spoken dialogue):', '', scene.demonstrationDirection, '');
  lines.push('## Review blockers', '', ...version.releaseBlockers.map(value => `- ${value}`), '', 'Playback and replay establish no attention, comfort, physical performance or mastery. Delivery and rest occur regardless of response.');
  fs.writeFileSync(`docs/BRUSH_HAIR_EXPANDED_VARIANT_${suffix.toUpperCase()}.md`, lines.join('\n') + '\n');
 }
 fs.writeFileSync('docs/brush-hair-expanded-drafts.json', JSON.stringify({ scope: 'synthetic_unapproved_readable_exports_not_device_storage', versions }, null, 2) + '\n');
 const shots = productionShots().sort((a,b) => a.priority - b.priority || a.order - b.order);
 fs.writeFileSync('docs/brush-hair-expanded-shot-list.json', JSON.stringify(shots, null, 2) + '\n');
 const lines = ['# Expanded Brush Hair production shot list', '', 'All required shots remain incomplete. Existing stills are references or partial plates, never continuous instructional motion. No media generation or paid calls were made.', '', 'Priority 1: scenes 4–8. Priority 2: optional/watching demonstration. Priority 3: surrounding story and travel.', ''];
 for (const shot of shots) lines.push(`## P${shot.priority} — Scene ${shot.order}`, '', `Actor: ${shot.actor}`, `Framing: ${shot.framing}`, `Contact and visual review: ${shot.contactAndReviewCriteria}`, `Continuous motion required: ${shot.requiresContinuousMotion ? 'Yes' : 'Actions still need visibly separate shot coverage'}`, '', 'References:', ...shot.referenceAssets.map(path => `- ${path}`), '', 'Exact authored action and dialogue context:', '', shot.action, '');
 fs.writeFileSync('docs/BRUSH_HAIR_EXPANDED_SHOT_LIST.md', lines.join('\n') + '\n');
 console.log('Exported two complete draft variants and prioritized 12-scene shot list.');
}
run().catch(e => { console.error(e); process.exitCode = 1; });
