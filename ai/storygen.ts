// ai/storygen.ts
// Turns normalized drawing strokes into a lightweight "mini-movie"
// used by components/ui/AnimPlayer.

import { chooseTuning } from "./regulation";

/** A single normalized stroke: color + points in [0..1] canvas coords */
export type MiniStroke = { color: string; path: Array<[number, number]> };

/** Movie format AnimPlayer expects */
export type MiniMovie = {
  frames: MiniStroke[][];
  fps?: number;
  title?: string;
};

/** Input from the Drawing screen */
export type InputStroke = { color: string; path: Array<[number, number]> };

export async function makeMiniMovie(
  strokes: InputStroke[],
  nowTs = Date.now()
): Promise<MiniMovie> {
  // Get dynamic tuning (fps, exaggeration) based on recent activity
  let tuning: any = { fps: 12, exaggeration: 1 };
  try {
    const t = await chooseTuning(nowTs);
    if (t) tuning = { ...t };
  } catch {
    // keep defaults
  }

  const fps =
    typeof tuning?.fps === "number" && Number.isFinite(tuning.fps)
      ? tuning.fps
      : 12;

  const exaggeration =
    typeof tuning?.exaggeration === "number" && Number.isFinite(tuning.exaggeration)
      ? tuning.exaggeration
      : 1;

  // Guard: empty drawing
  if (!strokes || strokes.length === 0) {
    return { frames: [[]], fps, title: "Yimma Mini-Movie" };
  }

  // How many segments to reveal per frame
  const perFrame = Math.max(1, Math.round(3 * exaggeration));

  // Clone paths so we don’t mutate caller data
  const work: { color: string; path: Array<[number, number]> }[] = strokes.map(
    (s) => ({
      color: s.color,
      path: s.path.slice(),
    })
  );

  // Compute total segments across all strokes
  const totalSegs = work.reduce(
    (acc, s) => acc + Math.max(0, s.path.length - 1),
    0
  );
  const estFrames = Math.max(1, Math.ceil(totalSegs / perFrame));

  const frames: MiniStroke[][] = [];
  // We maintain a cursor for each stroke to know how much has been revealed
  const idxs = work.map(() => 1); // start revealing from 2nd point (index 1)

  for (let f = 0; f < estFrames; f++) {
    const frameStrokes: MiniStroke[] = [];

    let budget = perFrame;
    // Round-robin reveal so multiple strokes animate together
    while (budget > 0) {
      let progressed = false;

      for (let si = 0; si < work.length && budget > 0; si++) {
        const s = work[si];
        const i = idxs[si];

        if (i < s.path.length) {
          // reveal one more point from this stroke
          const slice = s.path.slice(0, i + 1) as Array<[number, number]>;
          frameStrokes.push({ color: s.color, path: slice });
          idxs[si] = i + 1;
          budget--;
          progressed = true;
        } else {
          // stroke fully revealed; keep the full stroke for persistence in this frame
          if (s.path.length >= 2) {
            frameStrokes.push({ color: s.color, path: s.path });
          }
        }
      }

      if (!progressed) break; // nothing left to reveal
    }

    // Keep the longest path per color for this frame
    const byColor = new Map<string, MiniStroke>();
    for (const st of frameStrokes) {
      const prev = byColor.get(st.color);
      if (!prev || st.path.length >= prev.path.length) byColor.set(st.color, st);
    }
    frames.push([...byColor.values()]);
  }

  if (frames.length === 0) frames.push([]);

  return {
    frames,
    fps,
    title: "Yimma Mini-Movie",
  };
}
