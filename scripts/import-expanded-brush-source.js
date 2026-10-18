"use strict";
// One-time import of the user's authored handoff. No generated dialogue.
const fs = require('node:fs');
const crypto = require('node:crypto');
const input = process.argv[2];
if (!input) throw Error('Pass the saved handoff text path.');
const text = fs.readFileSync(input, 'utf8').replace(/\r\n/g, '\n');
const source = text.split('SCRIPT — CANONICAL EXPANDED AUTHORING SOURCE\n')[1].split('\nEND OF SCRIPT')[0].trim();
const parts = source.split(/\nSCENE (\d+) — ([^\n]+)\n/);
const scenes = [];
for (let i = 1; i < parts.length; i += 3) {
  const order = Number(parts[i]); const authoring = parts[i + 2].trim();
  let speaker = 'Yimma', variant = 'both', pending = ''; const dialogue = [];
  for (const line of authoring.split('\n')) {
    if (line === 'Yimma:') speaker = 'Yimma';
    if (line === 'Friend:') speaker = 'Friend';
    if (/^Optional-participation (line|variant):/.test(line)) variant = 'optional_brush';
    if (/^Watching-only (line|variant):/.test(line)) variant = 'watch_only';
    if (line === 'Both variants:') variant = 'both';
    if (line.startsWith('“')) pending = line;
    else if (pending) pending += ' ' + line.trim();
    const quote = pending.match(/^“(.*)”$/);
    if (quote) dialogue.push({ speaker, text: quote[1], variant });
    if (quote) pending = '';
  }
  scenes.push({ sceneId: `expanded_${String(order).padStart(2, '0')}`, order, title: parts[i + 1], authoring, dialogue });
}
if (scenes.length !== 12) throw Error('Expected twelve scenes.');
const result = { contentId: 'brush_hair_moon_garden_expanded_v1', contentVersion: 1,
  title: 'Yimma and [Name]: Getting Ready for the Moon Garden',
  source: 'User handoff, canonical expanded authoring source', sourceSha256: crypto.createHash('sha256').update(source).digest('hex'),
  estimatedRuntime: 'Approximately 4–5 minutes; actual narration, demonstrations and profile pauses govern duration.',
  preamble: parts[0].trim(), scenes };
fs.writeFileSync('data/care-episodes/brush-hair-expanded-source.json', JSON.stringify(result, null, 2) + '\n');
fs.writeFileSync('docs/BRUSH_HAIR_EXPANDED_CANONICAL.txt', source + '\n');
console.log(`Imported ${scenes.length} scenes, exact authored source ${result.sourceSha256}`);
