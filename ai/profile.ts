// ai/profile.ts
// Turn a saved ChildProfile into lightweight tags the AI can use.

import type { ChildProfile } from "../data/profile";
import { loadProfile } from "../data/profile";

export type ProfileTags = string[];

/**
 * Convert a profile into compact, searchable tags.
 * Safe with partial/empty input.
 */
export function profileToTags(p?: Partial<ChildProfile> | null): ProfileTags {
  const tags: string[] = [];
  if (!p) return tags;

  // Name is not used as a tag (PII).
  // Age → cohort tags
  const ageNum = toNum(p.age);
  if (isFinite(ageNum)) {
    if (ageNum <= 4) tags.push("age:early-childhood");
    else if (ageNum <= 7) tags.push("age:primary");
    else if (ageNum <= 12) tags.push("age:preteen");
    else if (ageNum <= 18) tags.push("age:teen");
    else tags.push("age:young-adult");
  }

  // Diagnosis / notes (lightly normalized, no PII)
  if (p.diagnosis) {
    const d = String(p.diagnosis).toLowerCase();
    if (/\bautis(m|tic)\b/.test(d)) tags.push("dx:asd");
    if (/\badhd\b/.test(d)) tags.push("dx:adhd");
    if (/\bspeech|language\b/.test(d)) tags.push("dx:speech");
    if (/\bsensory\b/.test(d)) tags.push("dx:sensory");
  }

  // Favorites → motivation hooks
  if (Array.isArray(p.favoriteThings)) {
    for (const raw of p.favoriteThings) {
      const v = norm(raw);
      if (!v) continue;
      tags.push(`likes:${v}`);
    }
  }

  // Focus areas → goal hooks
  if (Array.isArray(p.focusAreas)) {
    for (const raw of p.focusAreas) {
      const v = norm(raw);
      if (!v) continue;
      tags.push(`focus:${v}`);
    }
  }

  // De-dupe
  return Array.from(new Set(tags));
}

/**
 * Convenience: load saved profile and return tags.
 */
export async function loadProfileTags(): Promise<ProfileTags> {
  try {
    const p = await loadProfile();
    return profileToTags(p || undefined);
  } catch {
    return [];
  }
}

/* ------------ helpers ------------ */

function toNum(x: any): number {
  const n = typeof x === "number" ? x : parseInt(String(x ?? ""), 10);
  return Number.isFinite(n) ? n : NaN;
}

function norm(s: any): string {
  const v = String(s ?? "").trim().toLowerCase();
  if (!v) return "";
  // basic normalization to reduce variants
  return v
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\-]/g, "")
    .slice(0, 40);
}
