// ai/reader.ts
// Adaptive Reading Planner + voice selection for expo-speech.

import * as Speech from "expo-speech";
import { loadProfile } from "../data/profile";

export type ReadingPlan = {
  chunks: string[];
  rate: number;     // 0.1..1.0 (expo-speech)
  pitch: number;    // 0.5..2.0
  language: string; // e.g., "en-US"
  voice?: string;   // voice id/name if found
  highlightMsPerChar: number;
};

export type ReadContext = {
  levelHint?: "starter" | "easy" | "medium" | "advanced";
  previousComprehension?: number; // 0..1 (future)
};

// Split text into short chunks
function splitIntoChunks(text: string, targetLen = 120): string[] {
  const sentences = text.split(/(?<=[\.!\?])\s+/);
  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    const next = buf ? buf + " " + s : s;
    if (next.length >= targetLen) {
      if (buf) chunks.push(buf.trim());
      buf = s;
    } else {
      buf = next;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

export async function buildReadingPlan(fullText: string, ctx?: ReadContext): Promise<ReadingPlan> {
  const profile = await loadProfile().catch(() => ({} as any));
  const age = Number(profile?.age || 0);
  const readingLevel = String(profile?.reading_level || "").toLowerCase() as
    | "starter" | "easy" | "medium" | "advanced" | "";

  // base defaults
  let rate = 0.95;
  let pitch = 1.05;
  let language = "en-US";
  let target = 120;

  // adjust by level / age — conservative & natural
  const level = (ctx?.levelHint || readingLevel) as "starter" | "easy" | "medium" | "advanced" | "";
  if (level === "starter") { rate = 0.85; pitch = 1.1;  target = 90; }
  else if (level === "easy") { rate = 0.9;  pitch = 1.05; target = 110; }
  else if (level === "medium") { rate = 1.0; pitch = 1.0;  target = 130; }
  else if (level === "advanced") { rate = 1.05; pitch = 0.98; target = 150; }

  // gentle age tweak
  if (age && age <= 10) {
    rate = Math.max(0.85, rate - 0.05);
    pitch = Math.min(1.15, pitch + 0.05);
  }

  const highlightMsPerChar = Math.max(30, Math.round(45 / Math.max(0.7, rate)));
  const chunks = splitIntoChunks(fullText, target);

  // pick a reasonable voice if available
  let voice: string | undefined;
  try {
    const voices = (await Speech.getAvailableVoicesAsync()) || [];
    const prefer = voices.find(
      (v: any) =>
        /en-US/i.test(v?.language) &&
        /child|kids|natural|neural|Jenny|Aria|Guy|Emma/i.test(v?.name || "")
    );
    const anyEn = prefer || voices.find((v: any) => /en/i.test(v?.language));
    if (anyEn) {
      voice = anyEn.identifier || anyEn.name;
      language = anyEn.language || language;
    }
  } catch {
    // ignore
  }

  return { chunks, rate, pitch, language, voice, highlightMsPerChar };
}
