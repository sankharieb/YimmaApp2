// ai/missionParser.ts
// ✅ Mission Parser (v1)
// - Text -> (family, objects, place)
// - Deterministic + safe
// - No AI required; works offline

import { DEFAULT_OBJECTS_BY_FAMILY, FAMILY_SYNONYMS, OBJECT_SYNONYMS, PLACE_HINTS, type MissionFamily, type ParsedHint, type TaxonomyObject } from "./missionTaxonomy";

function norm(s: string) {
  return String(s ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function includesAny(hay: string, needles: string[]) {
  for (const n of needles) {
    if (!n) continue;
    const nn = norm(n);
    if (nn && hay.includes(nn)) return true;
  }
  return false;
}

function uniq<T>(arr: T[]) {
  return Array.from(new Set(arr));
}

export function parseMissionText(taskRaw: string): ParsedHint {
  const t = norm(taskRaw);

  // 1) family detect (best match by synonyms hit count)
  let best: MissionFamily = "generic";
  let bestScore = 0;

  (Object.keys(FAMILY_SYNONYMS) as MissionFamily[]).forEach((fam) => {
    const syns = FAMILY_SYNONYMS[fam] || [];
    let score = 0;
    for (const s of syns) {
      const ss = norm(s);
      if (ss && t.includes(ss)) score += Math.max(2, ss.split(" ").length);
    }
    if (score > bestScore) {
      bestScore = score;
      best = fam;
    }
  });

  if (!bestScore) best = "generic";

  // 2) object extract
  const objects: TaxonomyObject[] = [];
  (Object.keys(OBJECT_SYNONYMS) as TaxonomyObject[]).forEach((obj) => {
    const syns = OBJECT_SYNONYMS[obj] || [];
    if (includesAny(t, syns)) objects.push(obj);
  });

  // 3) fill defaults if none
  const filled = objects.length ? objects : (DEFAULT_OBJECTS_BY_FAMILY[best] || []);

  // 4) place hint
  let place: string | undefined;
  for (const p of PLACE_HINTS) {
    if (includesAny(t, p.contains)) {
      place = p.place;
      break;
    }
  }

  return {
    family: best,
    objects: uniq(filled),
    place,
  };
}
