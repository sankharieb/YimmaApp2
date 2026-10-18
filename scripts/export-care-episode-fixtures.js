"use strict";
// Creates inspectable synthetic outputs only. Does not touch device/real learner storage.
const fs = require("node:fs");
const path = require("node:path");
const { proof } = require("../tests/care-episodes/care-episode-loop.test");
Promise.all([proof(), require("../tests/care-episodes/care-continuity.test").proof()]).then(([original, continuity]) => {
  const result = { ...original, ...continuity };
  const out = path.join(__dirname, "../docs/care-episode-fixtures.json");
  fs.writeFileSync(out, JSON.stringify({ label: "Synthetic local deterministic fixture outputs; not live generation or physical performance evidence", ...result }, null, 2), { flag: "w" });
  const lines = ["# Synthetic care-to-episode drafts", "", "Deterministic local fixtures. Still-image rough previews; no completed brushing demonstration. Scene lengths are speech estimates plus quiet time. Actual playback waits for narration completion.", ""];
  for (const [key, v] of Object.entries(result).filter(([key]) => ["a", "b", "aNext", "bNext", "thirdFirst", "thirdNext"].includes(key))) {
    lines.push(`## ${key}: ${v.title}`, "", `Learner: ${v.profileSnapshot.name}; version ${v.version}; profile revision ${v.profileRevision}.`, "", `Goal: ${v.originalGoal}`, "", `Observation references: ${v.observationIds.join(", ") || "none"}`, "", "Adaptations:", ...v.adaptations.map((a) => `- ${a.change} Sources: ${a.profileFacts.map((f) => f.key + "=" + f.value).join(", ")}; reports: ${a.observationIds.join(", ") || "none"}`), "");
    lines.push("Observation history (source/date; unknown is not false):", ...(v.observationHistory || []).map((o) => `- ${o.source} · ${o.timestamp}: discomfort=${o.discomfort ?? "unknown"}; break=${o.breakTaken ?? "unknown"}. ${o.note} ${o.uncertainty}`), "", `Participation: ${v.participationMode}. Revision scope: ${v.revisionScope}`, "");
    for (const scene of v.scenes) lines.push(`### ${scene.order}. ${scene.sceneId} (~${Math.round(scene.durationMs / 1000)}s; ${scene.processingPauseMs / 1000}s quiet)`, "", scene.dialogue, "", `Planned Yimma action: ${scene.yimmaAction}`, "", `Visual direction: ${scene.demonstrationDirection}`, "", `Optional participation: ${scene.optionalParticipation || "none"}`, "");
  }
  fs.writeFileSync(path.join(__dirname, "../docs/care-episode-fixtures.md"), lines.join("\n"), { flag: "w" });
  console.log(out);
}).catch((e) => { console.error(e); process.exitCode = 1; });
