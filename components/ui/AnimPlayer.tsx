// components/ui/AnimPlayer.tsx
// ✅ FULL FILE (v11)
// ✅ Supports BOTH:
// 1) Drawing movies (MiniStroke[][])
// 2) Mission / semantic movies ({ caption, icon, motion, durationMs, say }[])
// ✅ Stronger “comes alive” feeling
// ✅ Entry animation for stage content
// ✅ Idle breathing / life motion
// ✅ Emotional motion by scene type
// ✅ Progress bar
// ✅ Replay button
// ✅ Smoother caption / step presentation
// ✅ Cinematic stage layers for semantic scenes
// ✅ Cleaner end-state handling
//
// Requirements:
//   npx expo install expo-audio expo-speech

import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from "expo-audio";
import { useEvent, useEventListener } from "expo";
import { Image as ExpoImage } from "expo-image";
import * as Speech from "expo-speech";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image as RNImage,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

export type MiniStroke = {
  color: string;
  path: Array<[number, number]>;
  w?: number;
  opacity?: number;
};

export type MiniSemanticFrame = {
  caption: string;
  icon?: string;
  motion?: string;
  props?: string[];
  sfx?: string;
  durationMs?: number;
  say?: string;
  backdropStrokes?: MiniStroke[];
  backdropOpacity?: number;
  backdropShiftX?: number;
  backdropShiftY?: number;
  transition?: "wake" | "feeling" | "next_step";
  neutralStage?: boolean;
};

export type MiniStoryboardBeat = {
  title: string;
  text: string;
  icon?: string;
  motion?: string;
};

export type MiniBranchChoice = {
  id: string;
  label: string;
  text: string;
  icon?: string;
  motion?: string;
};

export type MiniMoviePacing = {
  speechRate?: number;
  visualPauseMs?: number;
  transitionMsMultiplier?: number;
  previewFirst?: boolean;
  gentlerTransitions?: boolean;
  initialHoldMs?: number;
  motionAmplitude?: number;
};

export type MiniMovieDevelopmentFlow = {
  intent?: string;
  stages?: string[];
  speechSupports?: string[];
};

export type MiniMovieDiagnosticOverlay = {
  status: "ai_clip" | "ai_story" | "local_fallback" | "ai_connecting";
  title: string;
  detail?: string;
  branch?: string;
  engineCase?: string;
};

export type MiniMovie = {
  title: string;
  fps: number;
  frames: any[];
  clipUrl?: string;
  posterUrl?: string;
  clipDurationSec?: number;
  clipFrameUrls?: string[];
  clipFrameDurationMs?: number;

  musicKind?: "reveal" | "magic";
  musicTrackId?: string;

  story?: string;
  storySteps?: string[];
  autoSpeak?: boolean;

  showStrokes?: boolean;
  showIcon?: boolean;

  stepLabels?: string[];
  framesPerStep?: number;
  stepStarts?: number[];
  visualSteps?: Array<{ icon: string; motion: string; label: string }>;
  storyboard?: MiniStoryboardBeat[];
  pacing?: MiniMoviePacing;
  branchChoices?: MiniBranchChoice[];
  saveArcLabel?: string;
  drawingFocusMode?: boolean;
  speechPrompts?: string[];
  developmentalFlow?: MiniMovieDevelopmentFlow;
  diagnosticOverlay?: MiniMovieDiagnosticOverlay;
};

type Props = {
  movie: MiniMovie;
  onClose: () => void;
  onChooseBranch?: (choice: MiniBranchChoice) => void;
  onSaveArc?: () => void | Promise<void>;
};

function drawingFocusSubject(subjectRaw?: string) {
  const subject = String(subjectRaw || "").trim().toLowerCase();
  if (subject.includes("person")) return "person";
  if (subject.includes("house")) return "house";
  if (subject.includes("tree")) return "tree";
  if (subject.includes("cloud")) return "cloud";
  if (subject.includes("sun")) return "sun";
  if (subject.includes("heart")) return "heart";
  return "generic";
}

function drawingFocusBuildMode(raw?: string) {
  const value = String(raw || "").trim().toLowerCase();
  if (value.includes("detail")) return "detail";
  return "shape";
}

function drawingFocusChoice(
  props: string[] | undefined,
  kind: "move" | "feel" | "next"
) {
  const value = (props || []).find((item) =>
    String(item || "")
      .trim()
      .toLowerCase()
      .startsWith(`${kind}:`)
  );
  return String(value || "")
    .split(":")
    .slice(1)
    .join(":")
    .trim()
    .toLowerCase();
}

function drawingFocusToken(
  props: string[] | undefined,
  kind:
    | "world"
    | "accent"
    | "template"
    | "worldtag"
    | "layout"
    | "silhouette"
    | "energy"
    | "complexity"
) {
  const value = (props || []).find((item) =>
    String(item || "")
      .trim()
      .toLowerCase()
      .startsWith(`${kind}:`)
  );
  return String(value || "")
    .split(":")
    .slice(1)
    .join(":")
    .trim()
    .toLowerCase();
}

function drawingFocusTokens(props: string[] | undefined, kind: string) {
  return (props || [])
    .filter((item) =>
      String(item || "")
        .trim()
        .toLowerCase()
        .startsWith(`${kind}:`)
    )
    .map((item) =>
      String(item || "")
        .split(":")
        .slice(1)
        .join(":")
        .trim()
        .toLowerCase()
    )
    .filter(Boolean);
}

function beatRevealOpacity(frameIndex: number, revealAt: number, soften = 0.18) {
  if (frameIndex < revealAt) return 0;
  if (frameIndex === revealAt) return 0.76;
  return Math.max(0.82, 1 - soften * Math.max(0, revealAt - 1));
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

const TRACKS: Record<string, any> = {
  calm_01: require("../../assets/audio/reveal/calm_01.mp3"),
  dream_01: require("../../assets/audio/reveal/dream_01.mp3"),
  mystery_01: require("../../assets/audio/reveal/mystery_01.mp3"),
  soft_01: require("../../assets/audio/reveal/soft_01.mp3"),

  happy_01: require("../../assets/audio/magic/happy_01.mp3"),
  sparkle_01: require("../../assets/audio/magic/sparkle_01.mp3"),
  sparkle_02: require("../../assets/audio/magic/sparkle_02.mp3"),
  bounce_01: require("../../assets/audio/magic/bounce_01.mp3"),

  magic_loop: require("../../assets/audio/magic_loop.mp3"),
  magic_pop: require("../../assets/audio/magic_pop.mp3"),
};

const TRACK_ALIASES: Record<string, string> = {
  calm: "calm_01",
  dream: "dream_01",
  mystery: "mystery_01",
  soft: "soft_01",
  happy: "happy_01",
  sparkle: "sparkle_01",
  bounce: "bounce_01",
  magic: "happy_01",
};

function resolveTrackId(idRaw?: string) {
  const id = String(idRaw ?? "").trim();
  if (!id) return "";
  if (TRACKS[id]) return id;

  const aliased = TRACK_ALIASES[id];
  if (aliased && TRACKS[aliased]) return aliased;

  return "";
}

function normToScreenPath(path: Array<[number, number]>, w: number, h: number) {
  if (!path?.length) return "";

  const pts = path.map(
    ([x, y]) => [clamp01(x) * w, clamp01(y) * h] as [number, number]
  );

  if (pts.length === 1) {
    const [x, y] = pts[0];
    return `M ${x} ${y} L ${x + 0.01} ${y + 0.01}`;
  }

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[i + 1];
    const mx = (cx + nx) / 2;
    const my = (cy + ny) / 2;
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }

  const last = pts[pts.length - 1];
  d += ` T ${last[0]} ${last[1]}`;
  return d;
}

function rawNormToScreenPath(path: Array<[number, number]>, w: number, h: number) {
  if (!path?.length) return "";

  const pts = path.map(
    ([x, y]) => [clamp01(x) * w, clamp01(y) * h] as [number, number]
  );

  if (pts.length === 1) {
    const [x, y] = pts[0];
    return `M ${x} ${y} L ${x + 0.01} ${y + 0.01}`;
  }

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i += 1) {
    d += ` L ${pts[i][0]} ${pts[i][1]}`;
  }
  return d;
}

function isTinyStroke(s: MiniStroke) {
  const n = s?.path?.length ?? 0;
  return n > 0 && n <= 6;
}

function widthPxForStroke(
  s: MiniStroke,
  baseStrokePx: number,
  tiny: boolean,
  dampen = 1
) {
  const wHint = typeof s.w === "number" ? s.w : 1;
  const hintFactor = 0.9 + wHint * 0.35;
  const raw = Math.round(baseStrokePx * hintFactor * dampen);

  if (tiny) return Math.max(2, Math.min(raw, baseStrokePx));
  return Math.max(3, raw);
}

async function setAudioModeSafe() {
  try {
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
      shouldRouteThroughEarpiece: false,
    });
  } catch {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
        shouldPlayInBackground: false,
        shouldRouteThroughEarpiece: false,
      });
    } catch {}
  }
}

const ICON_EMOJI: Record<string, string> = {
  start: "🚀",
  check: "✅",
  helper: "🤝",
  list: "📋",
  pause: "⏸️",
  breath: "🌬️",
  heart: "💙",
  blanket: "🧸",
  eyes: "👀",
  talk: "🗣️",
  point: "👉",
  feet: "👣",
  stretch: "🤸",
  pencil: "✏️",
  sparkle: "✨",
  timer: "⏱️",
  repeat: "🔁",
};

const MOTION_LABEL: Record<string, string> = {
  tap: "tap",
  point: "point",
  wave: "wave",
  breathe: "breathe",
  person_move: "moves",
  house_glow: "glows",
  tree_sway: "sways",
  inout: "breathe",
  step: "step",
  reach: "reach",
  hold: "hold",
  showTimer: "timer",
  repeat: "repeat",
  look: "look",
  listen: "listen",
  place: "place",
  open: "open",
  close: "close",
  celebrate: "celebrate",
  brushUpDown: "brush",
  brushCircles: "brush",
  rinse: "rinse",
  spit: "spit",
  smile: "smile",
};

function looksLikeEmoji(s: string) {
  return /[^\u0000-\u007F]/.test(s) && s.length <= 4;
}

function resolveIcon(iconRaw?: string) {
  const t = String(iconRaw ?? "").trim();
  if (!t) return "✨";
  if (looksLikeEmoji(t)) return t;
  return ICON_EMOJI[t] ?? "✨";
}

function resolveMotionLabel(motionRaw?: string) {
  const t = String(motionRaw ?? "").trim();
  if (!t) return "";
  return MOTION_LABEL[t] ?? t;
}

function isStrokeObject(value: any): value is MiniStroke {
  return !!value && typeof value === "object" && Array.isArray(value.path);
}

function isStrokeFrame(frame: any): frame is MiniStroke[] {
  return Array.isArray(frame) && (frame.length === 0 || isStrokeObject(frame[0]));
}

function isSemanticFrame(frame: any): frame is MiniSemanticFrame {
  return !!frame && typeof frame === "object" && typeof frame.caption === "string";
}

function getStrokeBounds(strokes: MiniStroke[]) {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  let count = 0;

  for (const stroke of strokes) {
    for (const point of stroke.path || []) {
      const [x, y] = point;
      if (typeof x !== "number" || typeof y !== "number") continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      count += 1;
    }
  }

  if (!count) {
    return { width: 0, height: 0, ratio: 1, points: 0 };
  }

  const width = Math.max(0.01, maxX - minX);
  const height = Math.max(0.01, maxY - minY);
  return {
    width,
    height,
    ratio: width / height,
    points: count,
  };
}

function approxStrokePathLength(path: Array<[number, number]>) {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    const [x1, y1] = path[i - 1];
    const [x2, y2] = path[i];
    const dx = x2 - x1;
    const dy = y2 - y1;
    total += Math.sqrt(dx * dx + dy * dy);
  }
  return Math.max(0.001, total);
}

function sliceNormalizedPath(path: Array<[number, number]>, fraction: number) {
  if (!Array.isArray(path) || path.length <= 1) return path;
  const pct = Math.max(0.02, Math.min(1, fraction));
  if (pct >= 0.999) return path;
  const lastIndex = Math.max(1, Math.ceil((path.length - 1) * pct));
  return path.slice(0, lastIndex + 1);
}

function semanticTheme(motionRaw?: string) {
  const motion = String(motionRaw ?? "").trim().toLowerCase();

  if (motion.includes("cloud_drift")) {
    return {
      top: "#E0F2FE",
      mid: "#DBEAFE",
      bottom: "#BFDBFE",
      accent: "#60A5FA",
      ground: "#93C5FD",
    };
  }

  if (motion.includes("sun_glow")) {
    return {
      top: "#FFF7CC",
      mid: "#FEF08A",
      bottom: "#FDE68A",
      accent: "#F59E0B",
      ground: "#FCD34D",
    };
  }

  if (
    motion.includes("breathe") ||
    motion.includes("hold") ||
    motion.includes("pause") ||
    motion.includes("tree_sway") ||
    motion.includes("cloud_drift")
  ) {
    return {
      top: "#DBEAFE",
      mid: "#E0F2FE",
      bottom: "#BFDBFE",
      accent: "#2563EB",
      ground: "#93C5FD",
    };
  }

  if (
    motion.includes("celebrate") ||
    motion.includes("sparkle") ||
    motion.includes("wave") ||
    motion.includes("house_glow") ||
    motion.includes("sun_glow")
  ) {
    return {
      top: "#FEF3C7",
      mid: "#FDE68A",
      bottom: "#FCD34D",
      accent: "#F59E0B",
      ground: "#FBBF24",
    };
  }

  if (
    motion.includes("step") ||
    motion.includes("point") ||
    motion.includes("reach") ||
    motion.includes("person_move")
  ) {
    return {
      top: "#EDE9FE",
      mid: "#DDD6FE",
      bottom: "#C4B5FD",
      accent: "#7C3AED",
      ground: "#A78BFA",
    };
  }

  return {
    top: "#FCE7F3",
    mid: "#FBCFE8",
    bottom: "#F9A8D4",
    accent: "#DB2777",
    ground: "#F472B6",
  };
}

function getLifeMotionStyle(movieKind: "semantic" | "strokes", frame: any) {
  if (movieKind === "semantic" && isSemanticFrame(frame)) {
    const motion = String(frame.motion ?? "").toLowerCase();

    if (
      motion.includes("breathe") ||
      motion.includes("hold") ||
      motion.includes("pause") ||
      motion.includes("tree_sway")
    ) {
      return "calm";
    }

    if (
      motion.includes("celebrate") ||
      motion.includes("sparkle") ||
      motion.includes("wave") ||
      motion.includes("house_glow")
    ) {
      return "happy";
    }

    if (
      motion.includes("point") ||
      motion.includes("reach") ||
      motion.includes("step") ||
      motion.includes("person_move")
    ) {
      return "active";
    }

    return "gentle";
  }

  return "gentle";
}

export default function AnimPlayer({
  movie,
  onClose,
  onChooseBranch,
  onSaveArc,
}: Props) {
  const hasGeneratedClip = Boolean(String(movie.clipUrl || "").trim());
  const hasGeneratedFrameSequence = Boolean(
    Platform.OS === "android" &&
      Array.isArray(movie.clipFrameUrls) &&
      movie.clipFrameUrls.length
  );
  const fps = Math.max(10, Math.min(60, movie.fps || 24));
  const totalFrames = Array.isArray(movie.frames) ? movie.frames.length : 0;
  const hasStoryboard = Boolean(movie.storyboard?.length);
  const previewFirst = !hasGeneratedClip && movie.pacing?.previewFirst !== false && hasStoryboard;
  const minimalWordsMode = movie.autoSpeak === false;
  const drawingFocusMode = movie.drawingFocusMode === true;
  const movieKind = useMemo<"semantic" | "strokes">(() => {
    const firstNonNull = Array.isArray(movie.frames)
      ? movie.frames.find((f) => f != null)
      : null;
    if (isSemanticFrame(firstNonNull)) return "semantic";
    if (isStrokeFrame(firstNonNull)) return "strokes";
    return "semantic";
  }, [movie.frames]);
  const transitionMsMultiplier = Math.max(
    0.85,
    Math.min(1.8, Number(movie.pacing?.transitionMsMultiplier ?? 1))
  );
  const speechRate = Math.max(
    0.72,
    Math.min(1.0, Number(movie.pacing?.speechRate ?? 0.95))
  );
  const visualPauseMs = Math.max(
    0,
    Number(movie.pacing?.visualPauseMs ?? 0)
  );
  const firstFrameHoldMs =
    movieKind === "semantic"
      ? Math.max(
          0,
          Number(movie.pacing?.initialHoldMs ?? (minimalWordsMode ? 520 : 320))
        )
      : 0;
  const motionAmplitude = Math.max(
    0.55,
    Math.min(1, Number(movie.pacing?.motionAmplitude ?? 1))
  );
  const diagnosticOverlay = movie.diagnosticOverlay;
  const diagnosticBannerTone =
    diagnosticOverlay?.status === "ai_clip"
      ? styles.diagnosticBannerAiClip
      : diagnosticOverlay?.status === "ai_story"
        ? styles.diagnosticBannerAiStory
        : diagnosticOverlay?.status === "ai_connecting"
          ? styles.diagnosticBannerConnecting
        : styles.diagnosticBannerLocal;

  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(!previewFirst);
  const [showStoryboard, setShowStoryboard] = useState(previewFirst);
  const [savingArc, setSavingArc] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 320, h: 360 });
  const [activeSpeechPrompt, setActiveSpeechPrompt] = useState("");
  const [activeSpeechPromptIndex, setActiveSpeechPromptIndex] = useState<number>(-1);
  const [activeBranchId, setActiveBranchId] = useState("");
  const [clipProgress, setClipProgress] = useState(0);
  const [clipFinished, setClipFinished] = useState(false);
  const [clipFirstFrameRendered, setClipFirstFrameRendered] = useState(false);
  const [clipFrameIndex, setClipFrameIndex] = useState(0);
  const [clipFrameRunNonce, setClipFrameRunNonce] = useState(0);
  const [clipFrameImageFailed, setClipFrameImageFailed] = useState(false);
  const [clipSequenceHoldPoster, setClipSequenceHoldPoster] = useState(false);

  const clipSourceUri = useMemo(() => {
    if (!hasGeneratedClip) return "";
    const base = String(movie.clipUrl || "").trim();
    if (!base) return "";
    return base;
  }, [hasGeneratedClip, movie.clipUrl]);
  const clipViewKey = useMemo(
    () => `${movie.clipUrl || "clip"}:${movie.title}`,
    [movie.clipUrl, movie.title]
  );
  const currentClipFrameUri = useMemo(() => {
    if (!hasGeneratedFrameSequence) return String(movie.posterUrl || "");
    const frames = Array.isArray(movie.clipFrameUrls) ? movie.clipFrameUrls : [];
    const raw =
      frames[
        Math.max(0, Math.min(clipFrameIndex, Math.max(0, frames.length - 1)))
      ] || movie.posterUrl || "";
    return String(raw || "");
  }, [
    hasGeneratedFrameSequence,
    movie.clipFrameUrls,
    movie.posterUrl,
    clipFrameIndex,
  ]);
  const currentVisibleFrameUri = useMemo(() => {
    if (clipSequenceHoldPoster && movie.posterUrl) return String(movie.posterUrl);
    if (clipFrameImageFailed && movie.posterUrl) return String(movie.posterUrl);
    return currentClipFrameUri;
  }, [clipSequenceHoldPoster, clipFrameImageFailed, currentClipFrameUri, movie.posterUrl]);
  const clipPlayer = useVideoPlayer(
    !hasGeneratedFrameSequence && clipSourceUri ? { uri: clipSourceUri } : null,
    (player) => {
      player.loop = false;
      player.pause();
    }
  );

  useEffect(() => {
    if (!__DEV__ || !hasGeneratedClip) return;
    const mode = hasGeneratedFrameSequence ? "frame-sequence" : "mp4";
    console.log("[YimmaMagicPlayback]", {
      title: movie.title || "untitled",
      mode,
      clipUrl: String(movie.clipUrl || ""),
      posterUrl: String(movie.posterUrl || ""),
      frameCount: Array.isArray(movie.clipFrameUrls) ? movie.clipFrameUrls.length : 0,
      firstFrameUrl:
        Array.isArray(movie.clipFrameUrls) && movie.clipFrameUrls.length
          ? String(movie.clipFrameUrls[0] || "")
          : "",
    });
  }, [
    hasGeneratedClip,
    hasGeneratedFrameSequence,
    movie.clipFrameUrls,
    movie.clipUrl,
    movie.posterUrl,
    movie.title,
  ]);
  const { isPlaying: clipIsPlaying } = useEvent(
    clipPlayer,
    "playingChange",
    { isPlaying: clipPlayer.playing }
  );
  useEventListener(clipPlayer, "playToEnd", () => {
    if (!hasGeneratedClip || hasGeneratedFrameSequence) return;
    setClipProgress(100);
    setClipFinished(true);
    setPlaying(false);
  });

  const soundRef = useRef<AudioPlayer | null>(null);
  const loadedTrackRef = useRef<string>("");

  const spokenStepsRef = useRef<Set<number>>(new Set());
  const spokenOnceRef = useRef(false);

  const rafRef = useRef<number | null>(null);
  const clipFrameTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const clipFrameRunIdRef = useRef(0);
  const lastTickRef = useRef<number>(0);

  const trailRef = useRef<Array<{ idx: number; frame: MiniStroke[] }>>([]);
  const semanticElapsedRef = useRef<number>(0);

  const progressAnim = useRef(new Animated.Value(0)).current;
  const stagePulseAnim = useRef(new Animated.Value(0)).current;
  const iconFloatAnim = useRef(new Animated.Value(0)).current;
  const captionFadeAnim = useRef(new Animated.Value(1)).current;

  const entryOpacityAnim = useRef(new Animated.Value(0)).current;
  const entryScaleAnim = useRef(new Animated.Value(0.92)).current;
  const entryTranslateYAnim = useRef(new Animated.Value(16)).current;
  const entryTranslateXAnim = useRef(new Animated.Value(0)).current;
  const sceneOverlayAnim = useRef(new Animated.Value(0)).current;

  const lifeFloatAnim = useRef(new Animated.Value(0)).current;
  const lifeScaleAnim = useRef(new Animated.Value(1)).current;
  const lifeRotateAnim = useRef(new Animated.Value(0)).current;

  const showStrokes = movie.showStrokes !== false && movieKind === "strokes";
  const storyText = useMemo(() => String(movie.story ?? "").trim(), [movie.story]);

  const stepIdx = useMemo(() => {
    if (totalFrames <= 0) return -1;

    if (Array.isArray(movie.stepStarts) && movie.stepStarts.length) {
      let idx = 0;
      for (let i = 0; i < movie.stepStarts.length; i++) {
        if (frameIndex >= movie.stepStarts[i]) idx = i;
        else break;
      }
      return idx;
    }

    if (movie.framesPerStep && movie.framesPerStep > 0) {
      return Math.floor(frameIndex / movie.framesPerStep);
    }

    if (movieKind === "semantic") {
      return Math.min(frameIndex, Math.max(0, totalFrames - 1));
    }

    return -1;
  }, [frameIndex, totalFrames, movie.stepStarts, movie.framesPerStep, movieKind]);

  const stepLabel = useMemo(() => {
    if (!movie.stepLabels?.length || stepIdx < 0) return "";
    const idx = Math.min(movie.stepLabels.length - 1, stepIdx);
    return movie.stepLabels[idx] ?? "";
  }, [movie.stepLabels, stepIdx]);

  const rawFrame = totalFrames > 0 ? movie.frames[frameIndex] : null;

  const currentSemantic: MiniSemanticFrame | null =
    movieKind === "semantic" && isSemanticFrame(rawFrame) ? rawFrame : null;

  const semanticSay = useMemo(() => {
    return String(currentSemantic?.say ?? "").trim();
  }, [currentSemantic]);

  const stepStory = useMemo(() => {
    if (!movie.storySteps?.length || stepIdx < 0) return "";
    const idx = Math.min(movie.storySteps.length - 1, stepIdx);
    return String(movie.storySteps[idx] ?? "").trim();
  }, [movie.storySteps, stepIdx]);

  const caption = semanticSay || stepStory || storyText;

  const progressPercent = useMemo(() => {
    if (showStoryboard) return 0;
    if (hasGeneratedClip) return clipProgress;
    if (totalFrames <= 0) return 0;
    if (totalFrames === 1) return 100;
    return ((frameIndex + 1) / totalFrames) * 100;
  }, [frameIndex, totalFrames, showStoryboard, hasGeneratedClip, clipProgress]);

  const atPlaybackEnd =
    !showStoryboard &&
    (hasGeneratedClip
      ? clipFinished
      : frameIndex >= Math.max(0, totalFrames - 1));
  const showClipPoster = Boolean(hasGeneratedClip && movie.posterUrl && !hasGeneratedFrameSequence);
  const showSequencePosterUnderlay = Boolean(hasGeneratedFrameSequence && movie.posterUrl);
  const clipPosterOpacity = showClipPoster
    ? !clipFirstFrameRendered || (!clipIsPlaying && clipProgress < 6)
      ? 1
      : 0
    : 0;
  const showDiagnosticBanner = Boolean(
    diagnosticOverlay &&
      !(
        (diagnosticOverlay.status === "ai_clip" && clipProgress > 6) ||
        (diagnosticOverlay.status === "ai_connecting" && hasGeneratedClip)
      )
  );

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progressPercent,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressAnim, progressPercent]);

  useEffect(() => {
    stagePulseAnim.setValue(0);
    Animated.sequence([
      Animated.timing(stagePulseAnim, {
        toValue: 1,
        duration: Math.round(220 * transitionMsMultiplier),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(stagePulseAnim, {
        toValue: 0,
        duration: Math.round(240 * transitionMsMultiplier),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    captionFadeAnim.setValue(0.2);
    Animated.timing(captionFadeAnim, {
      toValue: 1,
      duration: Math.round(260 * transitionMsMultiplier),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    entryOpacityAnim.setValue(0);
    entryScaleAnim.setValue(0.92);
    entryTranslateYAnim.setValue(16);
    entryTranslateXAnim.setValue(
      currentSemantic?.transition === "next_step" ? 18 : 0
    );
    sceneOverlayAnim.setValue(0.32);

    Animated.parallel([
      Animated.timing(entryOpacityAnim, {
        toValue: 1,
        duration: Math.round(280 * transitionMsMultiplier),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(entryScaleAnim, {
        toValue: 1,
        duration: Math.round(320 * transitionMsMultiplier),
        easing: Easing.out(Easing.back(1.05)),
        useNativeDriver: true,
      }),
      Animated.timing(entryTranslateYAnim, {
        toValue: 0,
        duration: Math.round(280 * transitionMsMultiplier),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(entryTranslateXAnim, {
        toValue: 0,
        duration: Math.round(
          (currentSemantic?.transition === "next_step" ? 340 : 240) *
            transitionMsMultiplier
        ),
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(sceneOverlayAnim, {
        toValue: 0,
        duration: Math.round(
          (currentSemantic?.transition === "wake"
            ? 420
            : currentSemantic?.transition === "feeling"
              ? 520
              : 300) * transitionMsMultiplier
        ),
        easing:
          currentSemantic?.transition === "feeling"
            ? Easing.out(Easing.sin)
            : Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [
    frameIndex,
    stagePulseAnim,
    captionFadeAnim,
    entryOpacityAnim,
    entryScaleAnim,
    entryTranslateYAnim,
    entryTranslateXAnim,
    sceneOverlayAnim,
    transitionMsMultiplier,
    currentSemantic?.transition,
  ]);

  useEffect(() => {
    iconFloatAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(iconFloatAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(iconFloatAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    loop.start();
    return () => {
      loop.stop();
    };
  }, [iconFloatAnim]);

  useEffect(() => {
    lifeFloatAnim.stopAnimation();
    lifeScaleAnim.stopAnimation();
    lifeRotateAnim.stopAnimation();

    lifeFloatAnim.setValue(0);
    lifeScaleAnim.setValue(1);
    lifeRotateAnim.setValue(0);

    const motionStyle = getLifeMotionStyle(movieKind, rawFrame);
    let loop: Animated.CompositeAnimation | null = null;

    if (motionStyle === "calm") {
      loop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(lifeFloatAnim, {
              toValue: -6 * motionAmplitude,
              duration: 1800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeFloatAnim, {
              toValue: 0,
              duration: 1800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(lifeScaleAnim, {
              toValue: 1 + 0.02 * motionAmplitude,
              duration: 1900,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeScaleAnim, {
              toValue: 1,
              duration: 1900,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
        ])
      );
    } else if (motionStyle === "happy") {
      loop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(lifeFloatAnim, {
              toValue: -10 * motionAmplitude,
              duration: 550,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(lifeFloatAnim, {
              toValue: 0,
              duration: 700,
              easing: Easing.bounce,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(lifeScaleAnim, {
              toValue: 1 + 0.04 * motionAmplitude,
              duration: 550,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(lifeScaleAnim, {
              toValue: 1,
              duration: 700,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
        ])
      );
    } else if (motionStyle === "active") {
      loop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(lifeFloatAnim, {
              toValue: -7 * motionAmplitude,
              duration: 800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeFloatAnim, {
              toValue: 2 * motionAmplitude,
              duration: 800,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(lifeRotateAnim, {
              toValue: motionAmplitude,
              duration: 900,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeRotateAnim, {
              toValue: -motionAmplitude,
              duration: 900,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
        ])
      );
    } else {
      loop = Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(lifeFloatAnim, {
              toValue: -4 * motionAmplitude,
              duration: 1500,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeFloatAnim, {
              toValue: 0,
              duration: 1500,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(lifeScaleAnim, {
              toValue: 1 + 0.015 * motionAmplitude,
              duration: 1600,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
            Animated.timing(lifeScaleAnim, {
              toValue: 1,
              duration: 1600,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: true,
            }),
          ]),
        ])
      );
    }

    loop.start();
    return () => {
      loop?.stop();
    };
  }, [movieKind, rawFrame, lifeFloatAnim, lifeScaleAnim, lifeRotateAnim, motionAmplitude]);

  useEffect(() => {
    spokenStepsRef.current = new Set();
    spokenOnceRef.current = false;
    trailRef.current = [];
    semanticElapsedRef.current = 0;
    lastTickRef.current = 0;
    setFrameIndex(0);
    setShowStoryboard(previewFirst);
    setPlaying(!previewFirst);
    setActiveSpeechPrompt("");
    setActiveSpeechPromptIndex(-1);
    setActiveBranchId("");
    setClipProgress(0);
    setClipFinished(false);
    setClipFirstFrameRendered(false);
    setClipFrameIndex(0);
    setClipFrameRunNonce(0);
    setClipFrameImageFailed(false);
    setClipSequenceHoldPoster(false);
    progressAnim.setValue(0);

    try {
      Speech.stop();
    } catch {}
  }, [
    movie.title,
    movie.frames?.length,
    movie.musicTrackId,
    movie.clipUrl,
    movie.posterUrl,
    movie.clipFrameUrls?.length,
    progressAnim,
    previewFirst,
  ]);

  const pauseEverything = async () => {
    try {
      Speech.stop();
    } catch {}

    try {
      const s = soundRef.current;
      if (!s) return;
      if (s.playing) {
        s.pause();
      }
    } catch {}

    if (hasGeneratedClip && !hasGeneratedFrameSequence) {
      try {
        clipPlayer.pause();
      } catch {}
    }
    if (hasGeneratedFrameSequence) {
      if (clipFrameTimerRef.current) {
        clearInterval(clipFrameTimerRef.current);
        clipFrameTimerRef.current = null;
      }
      clipFrameRunIdRef.current += 1;
    }
  };

  const playMusicIfLoaded = async () => {
    try {
      const s = soundRef.current;
      if (!s) return;
      if (s.isLoaded && !s.playing) {
        s.play();
      }
    } catch {}
  };

  const replayMovie = async () => {
    try {
      Speech.stop();
    } catch {}

    const restartImmediately = hasGeneratedClip || hasGeneratedFrameSequence;
    spokenStepsRef.current = new Set();
    spokenOnceRef.current = false;
    trailRef.current = [];
    semanticElapsedRef.current = 0;
    lastTickRef.current = 0;
    if (hasGeneratedFrameSequence) {
      try {
        const s = soundRef.current;
        if (s?.isLoaded) {
          s.pause();
          s.currentTime = 0;
        }
      } catch {}
      if (clipFrameTimerRef.current) {
        clearInterval(clipFrameTimerRef.current);
        clipFrameTimerRef.current = null;
      }
      clipFrameRunIdRef.current += 1;
      setShowStoryboard(false);
      setClipProgress(0);
      setClipFinished(false);
      setFrameIndex(0);
      setClipFrameIndex(0);
      setClipFrameRunNonce((prev) => prev + 1);
      setClipSequenceHoldPoster(false);
      progressAnim.setValue(0);
      setPlaying(true);
      await playMusicIfLoaded();
      return;
    }
    if (hasGeneratedClip && !hasGeneratedFrameSequence) {
      setFrameIndex(0);
      setShowStoryboard(false);
      setClipProgress(0);
      setClipFinished(false);
      setClipFirstFrameRendered(false);
      setClipFrameIndex(0);
      setClipSequenceHoldPoster(false);
      progressAnim.setValue(0);
      try {
        clipPlayer.pause();
      } catch {}
      try {
        clipPlayer.currentTime = 0;
      } catch {}
      setPlaying(true);
      try {
        clipPlayer.play();
      } catch {}
      return;
    }
    setFrameIndex(0);
    setShowStoryboard(restartImmediately ? false : previewFirst);
    setPlaying(restartImmediately ? true : !previewFirst);
    setClipProgress(0);
    setClipFinished(false);
    setClipFrameIndex(0);
    setClipFrameRunNonce((prev) => prev + 1);
    setClipSequenceHoldPoster(false);
    progressAnim.setValue(0);

    if (hasGeneratedClip && !hasGeneratedFrameSequence) {
      try {
        if (restartImmediately || !previewFirst) {
          try {
            clipPlayer.play();
          } catch {}
        }
      } catch {}
    } else if (restartImmediately || !previewFirst) {
      await playMusicIfLoaded();
    }
  };

  const beginPlayback = async () => {
    setShowStoryboard(false);
    setFrameIndex(0);
    spokenStepsRef.current = new Set();
    spokenOnceRef.current = false;
    semanticElapsedRef.current = 0;
    lastTickRef.current = 0;
    setPlaying(true);
    setClipFinished(false);
    setClipFirstFrameRendered(false);
    setClipFrameIndex(0);
    setClipFrameRunNonce((prev) => prev + 1);
    setClipSequenceHoldPoster(false);
    if (clipFrameTimerRef.current) {
      clearInterval(clipFrameTimerRef.current);
      clipFrameTimerRef.current = null;
    }
    clipFrameRunIdRef.current += 1;
    if (hasGeneratedClip && !hasGeneratedFrameSequence) {
      try {
        clipPlayer.pause();
      } catch {}
      try {
        clipPlayer.currentTime = 0;
      } catch {}
      try {
        clipPlayer.play();
      } catch {}
    } else {
      await playMusicIfLoaded();
    }
  };

  const openStoryboard = async () => {
    await pauseEverything();
    setPlaying(false);
    setShowStoryboard(true);
  };

  const handleSaveArc = async () => {
    if (!onSaveArc || savingArc) return;
    setSavingArc(true);
    try {
      await onSaveArc();
    } finally {
      setSavingArc(false);
    }
  };

  const speakPrompt = async (prompt: string, idx = -1) => {
    const text = String(prompt || "").trim();
    if (!text) return;
    setActiveSpeechPrompt(text);
    setActiveSpeechPromptIndex(idx);
    try {
      Speech.stop();
      Speech.speak(text, { rate: speechRate, pitch: 1.0 });
    } catch {}
    setTimeout(() => {
      setActiveSpeechPromptIndex((current) => (current === idx ? -1 : current));
    }, 1400);
  };

  const togglePlay = async () => {
    const next = !playing;
    setPlaying(next);

    if (!next) {
      await pauseEverything();
    } else {
      if (hasGeneratedClip && !hasGeneratedFrameSequence) {
        try {
          clipPlayer.play();
        } catch {}
      } else {
        await playMusicIfLoaded();
      }
    }
  };

  useEffect(() => {
    if (hasGeneratedClip || !playing || showStoryboard || totalFrames <= 0) return;

    const frameMs = 1000 / fps;

    const pushTrail = (idx: number) => {
      if (movieKind !== "strokes") return;
      const frame = (movie.frames?.[idx] ?? []) as MiniStroke[];
      const nextTrail = trailRef.current.slice(-4);
      nextTrail.push({ idx, frame });
      trailRef.current = nextTrail;
    };

    const loop = (ts: number) => {
      if (!playing) return;

      if (!lastTickRef.current) lastTickRef.current = ts;
      const elapsed = ts - lastTickRef.current;

      if (movieKind === "semantic") {
        const current = movie.frames?.[frameIndex];
        const semantic = isSemanticFrame(current) ? current : null;
        const currentDuration = Math.max(
          300,
          Number(semantic?.durationMs ?? frameMs) +
            visualPauseMs +
            (frameIndex === 0 ? firstFrameHoldMs : 0)
        );

        semanticElapsedRef.current += elapsed;
        lastTickRef.current = ts;

        if (semanticElapsedRef.current >= currentDuration) {
          semanticElapsedRef.current = 0;

          setFrameIndex((prev) => {
            if (prev >= totalFrames - 1) {
              setPlaying(false);
              return prev;
            }
            return prev + 1;
          });
        }
      } else {
        if (elapsed >= frameMs) {
          const steps = Math.max(1, Math.floor(elapsed / frameMs));
          lastTickRef.current = ts;

          setFrameIndex((prev) => {
            let next = prev;

            for (let i = 0; i < steps; i++) {
              if (next >= totalFrames - 1) {
                setPlaying(false);
                return totalFrames - 1;
              }
              next += 1;
              pushTrail(next);
            }

            return next;
          });
        }
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      lastTickRef.current = 0;
    };
  }, [
    playing,
    showStoryboard,
    fps,
    totalFrames,
    movie.frames,
    movieKind,
    frameIndex,
    visualPauseMs,
    firstFrameHoldMs,
    hasGeneratedClip,
  ]);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const resolved = resolveTrackId(movie.musicTrackId);

        if (!resolved) {
          if (soundRef.current) {
            try {
              soundRef.current.pause();
              soundRef.current.currentTime = 0;
              soundRef.current.remove();
            } catch {}
            soundRef.current = null;
            loadedTrackRef.current = "";
          }
          return;
        }

        if (loadedTrackRef.current === resolved && soundRef.current) return;

        if (soundRef.current) {
          try {
            soundRef.current.pause();
            soundRef.current.currentTime = 0;
            soundRef.current.remove();
          } catch {}
          soundRef.current = null;
          loadedTrackRef.current = "";
        }

        const asset = TRACKS[resolved];
        if (!asset || cancelled) return;

        await setAudioModeSafe();
        if (cancelled) return;

        const sound = createAudioPlayer(asset);
        sound.loop = true;
        sound.volume = 1.0;

        if (cancelled) {
          try {
            sound.remove();
          } catch {}
          return;
        }

        soundRef.current = sound;
        loadedTrackRef.current = resolved;

        if (playing) {
          try {
            sound.play();
          } catch {}
        }
      } catch {}
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [movie.musicTrackId, playing]);

  useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      try {
        const s = soundRef.current;
        if (!s) return;
        if (cancelled) return;
        if (!s.isLoaded) return;

        if (playing) {
          if (!s.playing) s.play();
        } else {
          if (s.playing) s.pause();
        }
      } catch {}
    };

    sync();

    return () => {
      cancelled = true;
    };
  }, [playing]);

  useEffect(() => {
    return () => {
      (async () => {
        try {
          Speech.stop();
        } catch {}

        try {
          if (soundRef.current) {
            soundRef.current.pause();
            soundRef.current.currentTime = 0;
            soundRef.current.remove();
          }
        } catch {}

        soundRef.current = null;
        loadedTrackRef.current = "";
        if (clipFrameTimerRef.current) {
          clearInterval(clipFrameTimerRef.current);
          clipFrameTimerRef.current = null;
        }
      })();
    };
  }, []);

  useEffect(() => {
    if (!movie.autoSpeak) return;
    if (!playing || showStoryboard) return;

    const toSpeak = semanticSay || stepStory || storyText;
    if (!toSpeak) return;

    try {
      if (stepIdx >= 0) {
        if (spokenStepsRef.current.has(stepIdx)) return;
        spokenStepsRef.current.add(stepIdx);

        Speech.stop();
        Speech.speak(toSpeak, { rate: speechRate, pitch: 1.0 });
        return;
      }

      if (spokenOnceRef.current) return;
      spokenOnceRef.current = true;

      Speech.stop();
      Speech.speak(toSpeak, { rate: speechRate, pitch: 1.0 });
    } catch {}
  }, [
    movie.autoSpeak,
    playing,
    showStoryboard,
    stepIdx,
    semanticSay,
    stepStory,
    storyText,
    speechRate,
  ]);

  const baseStrokePx = Math.max(
    5,
    Math.min(11, Math.round(Math.min(stageSize.w, stageSize.h) / 70))
  );

  useEffect(() => {
    setClipFrameImageFailed(false);
  }, [currentClipFrameUri]);

  useEffect(() => {
    if (!hasGeneratedClip || hasGeneratedFrameSequence) return;
    setClipFirstFrameRendered(false);
    setClipFinished(false);
    setClipProgress(0);
  }, [hasGeneratedClip, hasGeneratedFrameSequence, clipSourceUri]);

  useEffect(() => {
    if (!hasGeneratedClip || hasGeneratedFrameSequence) return;
    const durationSec = Math.max(0.1, Number(movie.clipDurationSec || 0));
    const id = setInterval(() => {
      try {
        const currentSec = Number(clipPlayer.currentTime || 0);
        if (durationSec > 0) {
          const normalizedSec =
            currentSec >= durationSec ? currentSec % durationSec : currentSec;
          setClipProgress(
            Math.max(0, Math.min(100, (normalizedSec / durationSec) * 100))
          );
          setClipFinished(false);
        }
      } catch {}
    }, 120);
    return () => clearInterval(id);
  }, [hasGeneratedClip, hasGeneratedFrameSequence, movie.clipDurationSec, clipPlayer, clipIsPlaying]);

  useEffect(() => {
    if (!hasGeneratedClip || hasGeneratedFrameSequence) return;
    try {
      if (showStoryboard || !playing) {
        clipPlayer.pause();
        return;
      }
      clipPlayer.play();
    } catch {}
  }, [
    hasGeneratedClip,
    hasGeneratedFrameSequence,
    clipPlayer,
    playing,
    showStoryboard,
  ]);

  useEffect(() => {
    if (!hasGeneratedFrameSequence || showStoryboard || !playing) return;
    const urls = Array.isArray(movie.clipFrameUrls) ? movie.clipFrameUrls : [];
    if (!urls.length) return;
    const frameDuration = Math.max(260, Number(movie.clipFrameDurationMs || 170));
    const initialHoldMs = movie.posterUrl ? Math.max(900, frameDuration * 3) : 0;
    const firstPlayableIndex = movie.posterUrl && urls.length > 2 ? 2 : movie.posterUrl && urls.length > 1 ? 1 : 0;
    setClipFinished(false);
    setClipFrameIndex(firstPlayableIndex);
    setClipSequenceHoldPoster(Boolean(initialHoldMs));
    if (clipFrameTimerRef.current) {
      clearTimeout(clipFrameTimerRef.current);
      clipFrameTimerRef.current = null;
    }
    clipFrameRunIdRef.current += 1;
    const runId = clipFrameRunIdRef.current;
    setClipProgress(((firstPlayableIndex + 1) / urls.length) * 100);

    const runFrameStep = () => {
      if (clipFrameRunIdRef.current !== runId) return;
      setClipFrameIndex((prev) => {
        if (prev + 1 >= urls.length) {
          if (clipFrameTimerRef.current) {
            clearTimeout(clipFrameTimerRef.current);
            clipFrameTimerRef.current = null;
          }
          setClipProgress(100);
          setClipFinished(true);
          setClipSequenceHoldPoster(true);
          setPlaying(false);
          return prev;
        }
        const next = prev + 1;
        setClipProgress(((next + 1) / urls.length) * 100);
        const startupStep = Math.max(0, next - firstPlayableIndex);
        const startupSlowdown =
          startupStep <= 0
            ? 1.8
            : startupStep === 1
              ? 1.55
              : startupStep === 2
                ? 1.35
                : startupStep === 3
                  ? 1.2
                  : 1;
        clipFrameTimerRef.current = setTimeout(runFrameStep, Math.round(frameDuration * startupSlowdown));
        return next;
      });
    };

    const startSequence = () => {
      if (clipFrameRunIdRef.current !== runId) return;
      setClipSequenceHoldPoster(false);
      clipFrameTimerRef.current = setTimeout(runFrameStep, Math.round(frameDuration * 1.8));
    };

    const startTimer =
      initialHoldMs > 0 ? setTimeout(startSequence, initialHoldMs) : null;
    if (initialHoldMs <= 0) startSequence();
    return () => {
      clipFrameRunIdRef.current += 1;
      if (startTimer) clearTimeout(startTimer);
      if (clipFrameTimerRef.current) {
        clearTimeout(clipFrameTimerRef.current);
        clipFrameTimerRef.current = null;
      }
    };
  }, [
    hasGeneratedFrameSequence,
    movie.clipFrameUrls,
    movie.clipFrameDurationMs,
    playing,
    showStoryboard,
    clipFrameRunNonce,
  ]);

  const trail = trailRef.current;
  const trailCount = trail.length;

  const currentStrokeFrame: MiniStroke[] =
    showStrokes && isStrokeFrame(rawFrame) ? (rawFrame as MiniStroke[]) : [];

  const semanticIcon = resolveIcon(currentSemantic?.icon);
  const semanticMotion = resolveMotionLabel(currentSemantic?.motion);
  const semanticCaption = String(currentSemantic?.caption ?? "").trim();
  const focusSubject = drawingFocusSubject(currentSemantic?.props?.[0]);
  const focusBuildMode = drawingFocusBuildMode(currentSemantic?.props?.[1]);
  const focusMove = drawingFocusChoice(currentSemantic?.props, "move");
  const focusFeel = drawingFocusChoice(currentSemantic?.props, "feel");
  const focusNext = drawingFocusChoice(currentSemantic?.props, "next");
  const focusWorld = drawingFocusToken(currentSemantic?.props, "world");
  const focusAccent = drawingFocusToken(currentSemantic?.props, "accent");
  const focusTemplate = drawingFocusToken(currentSemantic?.props, "template");
  const focusSupports = drawingFocusTokens(currentSemantic?.props, "support");
  const focusWorldTag = drawingFocusToken(currentSemantic?.props, "worldtag");
  const focusLayout = drawingFocusToken(currentSemantic?.props, "layout");
  const focusSilhouette = drawingFocusToken(currentSemantic?.props, "silhouette");
  const focusEnergy = drawingFocusToken(currentSemantic?.props, "energy");
  const focusComplexity = drawingFocusToken(currentSemantic?.props, "complexity");
  const focusMotionAmplitude = drawingFocusMode
    ? focusBuildMode === "detail"
      ? motionAmplitude * 0.58
      : motionAmplitude * 1.12
    : motionAmplitude;
  const promptGestureMode =
    activeSpeechPromptIndex === 0
      ? "move"
      : activeSpeechPromptIndex === 1
        ? "feel"
        : activeSpeechPromptIndex === 2
          ? "next"
          : "";
  const effectiveMotionAmplitude =
    focusMotionAmplitude *
    (focusEnergy === "active" ? 1.14 : 0.9) *
    (focusComplexity === "detailed" ? 0.92 : 1.04) *
    (promptGestureMode === "move"
      ? 1.2
      : promptGestureMode === "feel"
        ? 0.88
        : promptGestureMode === "next"
          ? 1.05
          : 1);
  const baseTheme = semanticTheme(currentSemantic?.motion);
  const theme =
    drawingFocusMode && focusFeel === "calm"
      ? { ...baseTheme, top: "#F8FBFF", mid: "#EEF6FF", bottom: "#E0F2FE", accent: "#93C5FD" }
      : drawingFocusMode && focusFeel === "happy"
        ? { ...baseTheme, top: "#FFF9E8", mid: "#FEF3C7", bottom: "#FDE68A", accent: "#FBBF24" }
        : drawingFocusMode && focusFeel === "sleepy"
          ? { ...baseTheme, top: "#F8FAFF", mid: "#EEF2FF", bottom: "#E0E7FF", accent: "#A5B4FC" }
          : baseTheme;
  const semanticBackdrop =
    movieKind === "semantic" && Array.isArray(currentSemantic?.backdropStrokes)
      ? currentSemantic.backdropStrokes
      : [];
  const useNeutralSemanticStage =
    movieKind === "semantic" &&
    (Boolean(currentSemantic?.neutralStage) || semanticBackdrop.length > 0);
  const minimalWordsFrameFade = minimalWordsMode
    ? Math.max(0.2, 1 - (frameIndex / Math.max(totalFrames - 1, 1)) * 0.8)
    : 1;
  const neutralPaperColor = minimalWordsMode ? "#FFFFFF" : "#F8FAFC";
  const neutralTransitionColor =
    focusTemplate === "rainbow_day"
      ? "rgba(254,249,195,0.78)"
      : focusTemplate === "sun_bloom"
        ? "rgba(254,240,138,0.72)"
      : focusTemplate === "sky_drift"
        ? "rgba(191,219,254,0.68)"
        : focusTemplate === "rooted_sway"
          ? "rgba(187,247,208,0.58)"
          : focusTemplate === "active_imagination"
            ? "rgba(250,204,21,0.5)"
            : currentSemantic?.transition === "wake"
              ? "#FFFFFF"
              : minimalWordsMode
                ? "#F8FAFC"
                : currentSemantic?.transition === "feeling"
                  ? theme.accent
                  : "#DBEAFE";
  const neutralTransitionOpacity = minimalWordsMode
    ? sceneOverlayAnim.interpolate({
        inputRange: [0, 0.32],
        outputRange: [0, 0.04 * minimalWordsFrameFade],
      })
    : sceneOverlayAnim;
  const sceneLabel = stepLabel || currentSemantic?.transition?.replace("_", " ") || "";
  const developmentalFlow = movie.developmentalFlow;
  const drawingFocusGlowColor =
    focusTemplate === "rainbow_day"
      ? "rgba(251,191,36,0.28)"
      : focusTemplate === "sun_bloom"
        ? "rgba(251,191,36,0.26)"
      : focusTemplate === "sky_drift"
        ? "rgba(96,165,250,0.24)"
        : focusTemplate === "rooted_sway"
          ? "rgba(74,222,128,0.24)"
          : focusTemplate === "close_character"
            ? "rgba(148,163,184,0.2)"
            : "rgba(196,181,253,0.22)";
  const drawingFocusGlowOpacity =
    focusTemplate === "rainbow_day"
      ? 0.36
      : focusTemplate === "sun_bloom"
        ? 0.34
      : focusTemplate === "active_imagination"
        ? 0.28
        : 0.24;
  const speechPrompts = Array.isArray(movie.speechPrompts)
    ? movie.speechPrompts.filter((item) => String(item || "").trim())
    : [];
  const developmentalSpeechSupports = Array.isArray(
    developmentalFlow?.speechSupports
  )
    ? developmentalFlow.speechSupports.filter((item) => String(item || "").trim())
    : [];
  const speechSupports = developmentalSpeechSupports.length
    ? developmentalSpeechSupports
    : speechPrompts;
  const endSpeechPrompt =
    speechSupports[
      Math.min(
        Math.max(0, stepIdx),
        Math.max(0, speechSupports.length - 1)
      )
    ] || speechSupports[0] || "";
  const showEndingActions =
    !minimalWordsMode &&
    atPlaybackEnd &&
    !playing &&
    ((movie.branchChoices?.length ?? 0) > 0 || Boolean(onSaveArc));

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ["0%", "100%"],
  });

  const stageScale = stagePulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.018],
  });
  const firstFrameFade = useMemo(() => {
    if (frameIndex !== 0) return 1;
    return entryOpacityAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.68, 1],
    });
  }, [entryOpacityAnim, frameIndex]);

  const floatTranslateY = iconFloatAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [
      promptGestureMode === "next" ? -2 : 0,
      (-10 - (promptGestureMode === "move" ? 5 : 0)) * effectiveMotionAmplitude,
    ],
  });

  const floatScale = iconFloatAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [
      1,
      1 +
        (promptGestureMode === "feel" ? 0.045 : 0.03) * effectiveMotionAmplitude,
      1,
    ],
  });

  const lifeRotate = lifeRotateAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [
      `-${(promptGestureMode === "move" ? 4.2 : 3) * effectiveMotionAmplitude}deg`,
      "0deg",
      `${(promptGestureMode === "move" ? 4.2 : 3) * effectiveMotionAmplitude}deg`,
    ],
  });

  const backdropShapeProfile = useMemo(
    () => getStrokeBounds(semanticBackdrop),
    [semanticBackdrop]
  );

  const semanticBackdropTransforms = useMemo(() => {
    const motion = String(currentSemantic?.motion ?? "").toLowerCase();
    const base = [
      {
        translateX:
          Number(currentSemantic?.backdropShiftX ?? 0) +
          (focusSilhouette === "wide" ? 4 : focusSilhouette === "tall" ? -2 : 0),
      },
      {
        translateY:
          Number(currentSemantic?.backdropShiftY ?? 0) +
          (focusLayout === "top" ? -8 : focusLayout === "bottom" ? 8 : 0),
      },
    ] as any[];

    if (frameIndex === 0) {
      if (drawingFocusMode) {
        if (focusTemplate === "sun_bloom") {
          base.push({ scale: 1.05 });
          base.push({ translateY: -5 });
        } else if (focusTemplate === "rainbow_day") {
          base.push({ scale: 1.06 });
          base.push({ translateY: -4 });
        } else if (focusTemplate === "sky_drift") {
          base.push({ translateX: 5 });
          base.push({ translateY: -3 });
        } else if (focusTemplate === "rooted_sway") {
          base.push({ translateY: 5 });
        } else if (focusTemplate === "active_imagination") {
          base.push({ scale: 1.04 });
          base.push({ translateX: 4 });
        }
      }
      return base;
    }

    if (drawingFocusMode) {
      if (focusBuildMode === "detail") {
        base.push({ scale: 0.96 });
      } else {
        base.push({ scale: 1.03 });
      }
      if (focusSilhouette === "wide") {
        base.push({ translateX: 3 });
      } else if (focusSilhouette === "tall") {
        base.push({ translateY: -3 });
      }
    }

    if (drawingFocusMode && focusTemplate === "sky_drift") {
      base.push({
        translateX: Animated.add(
          Animated.multiply(lifeRotateAnim, 5.2 * effectiveMotionAmplitude),
          Animated.multiply(lifeFloatAnim, 1.8)
        ),
      });
      base.push({
        translateY: Animated.add(
          Animated.multiply(floatTranslateY, 0.55),
          Animated.multiply(lifeFloatAnim, 0.38)
        ),
      });
    } else if (drawingFocusMode && focusTemplate === "rainbow_day") {
      base.push({
        translateY: Animated.add(
          Animated.multiply(floatTranslateY, 0.42),
          Animated.multiply(lifeFloatAnim, 0.2)
        ),
      });
      base.push({
        scale: Animated.multiply(
          floatScale.interpolate({
            inputRange: [1, 1.03, 1.045],
            outputRange: [1, 1.02, 1.028],
          }),
          lifeScaleAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.03],
          })
        ),
      });
    } else if (drawingFocusMode && focusTemplate === "sun_bloom") {
      base.push({
        scale: Animated.multiply(
          floatScale,
          lifeScaleAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.06],
          })
        ),
      });
      base.push({ translateY: Animated.multiply(floatTranslateY, 0.32) });
    } else if (drawingFocusMode && focusTemplate === "rooted_sway") {
      base.push({ rotate: lifeRotate });
      base.push({ translateY: Animated.multiply(lifeFloatAnim, 0.34) });
    } else if (drawingFocusMode && focusTemplate === "close_character") {
      base.push({ translateY: Animated.multiply(floatTranslateY, 0.72) });
      base.push({
        scale: floatScale.interpolate({
          inputRange: [1, 1.03, 1.045],
          outputRange: [1, 1.012, 1.018],
        }),
      });
    } else if (drawingFocusMode && focusTemplate === "active_imagination") {
      base.push({ translateY: Animated.add(floatTranslateY, Animated.multiply(lifeFloatAnim, 0.92)) });
      base.push({ rotate: lifeRotate });
    } else if (drawingFocusMode && focusSubject === "cloud") {
      base.push({ translateX: Animated.multiply(lifeRotateAnim, 3.5) });
      base.push({ translateY: Animated.add(floatTranslateY, Animated.multiply(lifeFloatAnim, 0.7)) });
    } else if (drawingFocusMode && focusSubject === "sun") {
      base.push({ scale: Animated.multiply(floatScale, lifeScaleAnim) });
    } else if (drawingFocusMode && focusMove === "jump") {
      base.push({ translateY: Animated.add(floatTranslateY, lifeFloatAnim) });
      base.push({ scale: Animated.multiply(floatScale, lifeScaleAnim) });
    } else if (drawingFocusMode && focusMove === "float") {
      base.push({ translateY: Animated.add(floatTranslateY, Animated.multiply(lifeFloatAnim, 0.6)) });
    }

    if (motion.includes("person_move")) {
      const extraBob =
        backdropShapeProfile.height > backdropShapeProfile.width ? lifeFloatAnim : floatTranslateY;
      base.push({ translateY: Animated.add(floatTranslateY, extraBob) });
    } else if (motion.includes("house_glow")) {
      const scaleBoost =
        backdropShapeProfile.ratio > 1.1 ? lifeScaleAnim : floatScale;
      base.push({ scale: Animated.multiply(floatScale, scaleBoost) });
    } else if (motion.includes("tree_sway")) {
      base.push({ rotate: lifeRotate });
      if (backdropShapeProfile.height > backdropShapeProfile.width * 1.1) {
        base.push({ translateY: lifeFloatAnim });
      }
    } else if (backdropShapeProfile.ratio < 0.7) {
      base.push({ translateY: lifeFloatAnim });
    } else if (backdropShapeProfile.ratio > 1.4) {
      base.push({ scale: floatScale });
    }

    return base;
  }, [
    currentSemantic?.motion,
    currentSemantic?.backdropShiftX,
    currentSemantic?.backdropShiftY,
    frameIndex,
    backdropShapeProfile.height,
    backdropShapeProfile.ratio,
    backdropShapeProfile.width,
    floatTranslateY,
    floatScale,
    lifeFloatAnim,
    lifeScaleAnim,
    lifeRotate,
    focusBuildMode,
    focusLayout,
    focusSilhouette,
    focusTemplate,
    focusSubject,
    focusMove,
    effectiveMotionAmplitude,
  ]);

  const showLineStoryWorld =
    drawingFocusMode && !hasGeneratedClip && movieKind === "semantic";
  const lineSceneStroke =
    focusTemplate === "rainbow_day"
      ? "#F59E0B"
      : focusTemplate === "sun_bloom"
        ? "#F59E0B"
        : focusTemplate === "sky_drift"
          ? "#60A5FA"
          : focusTemplate === "rooted_sway"
            ? "#16A34A"
            : focusWorld === "home_world"
              ? "#92400E"
              : "#64748B";
  const lineSceneAccent =
    focusTemplate === "rainbow_day"
      ? "#EC4899"
      : focusTemplate === "sun_bloom"
        ? "#FDE047"
        : focusTemplate === "sky_drift"
          ? "#93C5FD"
          : focusTemplate === "rooted_sway"
            ? "#86EFAC"
            : "#CBD5E1";
  const lineSceneTransforms = [
    { translateY: Animated.add(entryTranslateYAnim, Animated.multiply(lifeFloatAnim, 0.6)) },
    { scale: Animated.multiply(entryScaleAnim, lifeScaleAnim) },
    { rotate: focusTemplate === "rooted_sway" ? lifeRotate : "0deg" as const },
  ];
  const childStrokeRevealBase =
    frameIndex === 0
      ? 0.36
      : frameIndex === 1
        ? 0.62
        : frameIndex === 2
          ? 0.84
          : 1;
  const childStrokeBeatDrift =
    focusTemplate === "rainbow_day"
      ? { x: 1.2, y: -0.8 }
      : focusTemplate === "sky_drift"
        ? { x: 1.8, y: -0.2 }
        : focusTemplate === "sun_bloom"
          ? { x: 0.8, y: -1.1 }
          : focusTemplate === "rooted_sway"
            ? { x: 0.35, y: 0.9 }
            : focusWorld === "home_world"
              ? { x: 0.4, y: 0.2 }
              : { x: 0.7, y: -0.1 };
  const revealPrimary = beatRevealOpacity(frameIndex, 0);
  const revealSecondary = beatRevealOpacity(frameIndex, 1);
  const revealTertiary = beatRevealOpacity(frameIndex, 2);
  const revealFinal = beatRevealOpacity(frameIndex, 3);

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {!minimalWordsMode && !drawingFocusMode ? <Text style={styles.title}>{movie.title}</Text> : null}
          {!!stepLabel && !showStoryboard && !minimalWordsMode && !drawingFocusMode && (
            <Text style={styles.step}>{stepLabel}</Text>
          )}

          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>

          {showStoryboard ? (
            <View style={styles.storyboardShell}>
              <Text style={styles.storyboardTitle}>Story preview</Text>
              <Text style={styles.storyboardSub}>
                Beginning, middle, and next part before the animation starts.
              </Text>
              <View style={styles.storyboardList}>
                {(movie.storyboard || []).slice(0, 3).map((beat, idx) => (
                  <View key={`${beat.title}_${idx}`} style={styles.storyboardCard}>
                    <View style={styles.storyboardChipRow}>
                      <Text style={styles.storyboardChip}>
                        {idx === 0 ? "Beginning" : idx === 1 ? "Middle" : "Next"}
                      </Text>
                      <Text style={styles.storyboardIcon}>
                        {resolveIcon(beat.icon)}
                      </Text>
                    </View>
                    <Text style={styles.storyboardBeatTitle}>{beat.title}</Text>
                    <Text style={styles.storyboardBeatText}>{beat.text}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <Animated.View
              style={[styles.stageShell, { transform: [{ scale: stageScale }] }]}
            >
              <View
                style={styles.stage}
                onLayout={(e) => {
                  const w = e.nativeEvent.layout.width;
                  const h = e.nativeEvent.layout.height;
                  if (w > 10 && h > 10) setStageSize({ w, h });
                }}
              >
                {showDiagnosticBanner && diagnosticOverlay ? (
                  <View
                    style={[
                      styles.diagnosticBanner,
                      diagnosticBannerTone,
                      diagnosticOverlay.status === "ai_clip" ||
                      diagnosticOverlay.status === "ai_connecting"
                        ? styles.diagnosticBannerCompact
                        : null,
                    ]}
                  >
                    <Text style={styles.diagnosticBannerTitle}>
                      {diagnosticOverlay.title}
                    </Text>
                    {!!diagnosticOverlay.detail &&
                    diagnosticOverlay.status === "local_fallback" ? (
                      <Text style={styles.diagnosticBannerDetail}>
                        {diagnosticOverlay.detail}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {hasGeneratedClip ? (
                  <View style={styles.clipStageWrap}>
                    <View style={styles.clipStageBackdrop} />
                    {showSequencePosterUnderlay && movie.posterUrl ? (
                      <View pointerEvents="none" style={styles.clipPosterUnderlay}>
                        <RNImage
                          source={{ uri: movie.posterUrl }}
                          style={styles.clipPosterOverlay}
                          resizeMode="contain"
                        />
                      </View>
                    ) : null}
                    {hasGeneratedFrameSequence && currentVisibleFrameUri ? (
                      <RNImage
                        source={{ uri: currentVisibleFrameUri }}
                        style={styles.clipFrameImage}
                        resizeMode="contain"
                        fadeDuration={0}
                        onLoad={() => {
                          setClipFirstFrameRendered(true);
                          setClipFrameImageFailed(false);
                        }}
                        onError={() => {
                          setClipFrameImageFailed(true);
                        }}
                      />
                    ) : (
                      <VideoView
                        key={clipViewKey}
                        player={clipPlayer}
                        style={styles.clipVideo}
                        contentFit="contain"
                        surfaceType="textureView"
                        useExoShutter={false}
                        nativeControls={false}
                        allowsPictureInPicture={false}
                        onFirstFrameRender={() => {
                          setClipFirstFrameRendered(true);
                        }}
                      />
                    )}
                    {showClipPoster && movie.posterUrl ? (
                      <View
                        pointerEvents="none"
                        style={[styles.clipPosterOverlay, { opacity: clipPosterOpacity }]}
                      >
                        <RNImage
                          source={{ uri: movie.posterUrl }}
                          style={styles.clipPosterOverlay}
                          resizeMode="contain"
                        />
                      </View>
                    ) : null}
                  </View>
                ) : showStrokes ? (
                <Animated.View
                  style={[
                    styles.strokeStageWrap,
                    {
                      opacity: entryOpacityAnim,
                      transform: [
                        { translateY: Animated.add(entryTranslateYAnim, lifeFloatAnim) },
                        { scale: Animated.multiply(entryScaleAnim, lifeScaleAnim) },
                        { rotate: lifeRotate },
                      ],
                    },
                  ]}
                >
                  <View style={styles.strokeStageGlow} />
                  <Svg width="100%" height="100%">
                    {trailCount > 0 &&
                      trail.map((entry, tIdx) => {
                        const alpha =
                          0.12 + (tIdx / Math.max(1, trailCount - 1)) * 0.28;
                        const frame = entry.frame || [];

                        return frame.map((s, idx) => {
                          const d = normToScreenPath(s.path, stageSize.w, stageSize.h);
                          if (!d) return null;

                          const tiny = isTinyStroke(s);
                          const wpx = widthPxForStroke(
                            s,
                            baseStrokePx,
                            tiny,
                            0.82
                          );

                          return (
                            <Path
                              key={`t_${entry.idx}_${tIdx}_${idx}`}
                              d={d}
                              stroke={s.color}
                              strokeWidth={wpx}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              fill="none"
                              opacity={clamp01((s.opacity ?? 1) * alpha)}
                            />
                          );
                        });
                      })}

                    {currentStrokeFrame.map((s, idx) => {
                      const d = normToScreenPath(s.path, stageSize.w, stageSize.h);
                      if (!d) return null;

                      const tiny = isTinyStroke(s);
                      const wpx = widthPxForStroke(s, baseStrokePx, tiny, 1);

                      return (
                        <Path
                          key={`c_${frameIndex}_${idx}`}
                          d={d}
                          stroke={s.color}
                          strokeWidth={wpx}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          fill="none"
                          opacity={clamp01(s.opacity ?? 1)}
                        />
                      );
                    })}
                  </Svg>
                </Animated.View>
                ) : (
                  <View style={styles.semanticStage}>
                    {useNeutralSemanticStage ? (
                      <View
                        style={[
                          styles.semanticPaperStage,
                          { backgroundColor: neutralPaperColor },
                        ]}
                      />
                    ) : (
                      <>
                        <View
                          style={[
                            styles.semanticSkyTop,
                            { backgroundColor: theme.top },
                          ]}
                        />
                        <View
                          style={[
                            styles.semanticSkyMid,
                            { backgroundColor: theme.mid },
                          ]}
                        />
                        <View
                          style={[
                            styles.semanticGround,
                            { backgroundColor: theme.ground },
                          ]}
                        />
                        <View
                          style={[
                            styles.semanticGlow,
                            { backgroundColor: theme.accent },
                          ]}
                        />
                      </>
                    )}
                    {drawingFocusMode ? (
                      <>
                        {focusWorld === "sky_world" ? (
                          <View style={styles.drawingFocusSkyWorld}>
                            <View style={styles.drawingFocusSkyLayer} />
                            <View style={[styles.drawingFocusSkyLayer, styles.drawingFocusSkyLayerFar]} />
                            <View
                              style={[
                                styles.drawingFocusSkyDrift,
                                (focusAccent === "sun_rays" || focusSupports.includes("warm_light")) &&
                                  styles.drawingFocusSunGlow,
                                focusWorldTag === "happy_day" && styles.drawingFocusHappySkyGlow,
                              ]}
                            />
                            {focusTemplate === "sun_bloom" ? (
                              <>
                                <View style={styles.drawingFocusSunHaloRing} />
                                <View style={styles.drawingFocusRainbowSun} />
                                <View style={styles.drawingFocusRainbowSunGlow} />
                                {focusSupports.includes("cloud") ? (
                                  <>
                                    <View style={styles.drawingFocusSkyLayer} />
                                    <View style={[styles.drawingFocusSkyLayer, styles.drawingFocusSkyLayerFar]} />
                                  </>
                                ) : null}
                              </>
                            ) : focusTemplate === "rainbow_day" ? (
                              <>
                                {(focusSupports.includes("sun") || focusSupports.includes("warm_light")) ? (
                                  <>
                                    <View style={styles.drawingFocusRainbowSun} />
                                    <View style={styles.drawingFocusRainbowSunGlow} />
                                  </>
                                ) : null}
                                {(focusSupports.includes("ground") ||
                                  focusSupports.includes("house") ||
                                  focusSupports.includes("happy_sky")) ? (
                                  <View style={styles.drawingFocusRainbowHill} />
                                ) : null}
                                {focusSupports.includes("house") ? (
                                  <>
                                    <View style={styles.drawingFocusRainbowHouseBase} />
                                    <View style={styles.drawingFocusRainbowHouseRoof} />
                                    <View style={styles.drawingFocusHomePath} />
                                  </>
                                ) : null}
                                {focusSupports.includes("sparkles") ? (
                                  <>
                                    <View style={styles.drawingFocusSparkA} />
                                    <View style={styles.drawingFocusSparkB} />
                                  </>
                                ) : null}
                              </>
                            ) : focusTemplate === "sky_drift" ? (
                              <>
                                {(focusSupports.includes("breeze") || focusAccent === "breeze_lines") ? (
                                  <View style={styles.drawingFocusBreezeTrail} />
                                ) : null}
                                {focusSupports.includes("sun") ? (
                                  <>
                                    <View style={styles.drawingFocusRainbowSun} />
                                    <View style={styles.drawingFocusRainbowSunGlow} />
                                  </>
                                ) : null}
                                {focusSupports.includes("house") ? (
                                  <>
                                    <View style={styles.drawingFocusRainbowHill} />
                                    <View style={styles.drawingFocusRainbowHouseBase} />
                                    <View style={styles.drawingFocusRainbowHouseRoof} />
                                    <View style={styles.drawingFocusHomePath} />
                                  </>
                                ) : null}
                                {focusSupports.includes("rain") ? (
                                  <View style={styles.drawingFocusRainLines} />
                                ) : null}
                              </>
                            ) : null}
                          </View>
                        ) : focusWorld === "nature_world" ? (
                          <View style={styles.drawingFocusNatureWorld}>
                            {(focusSupports.includes("ground") || focusTemplate === "rooted_sway") && (
                              <View style={styles.drawingFocusGroundLine} />
                            )}
                            {(focusSupports.includes("leaves") || focusAccent === "leaf_drift") && (
                              <>
                                <View style={styles.drawingFocusLeafA} />
                                <View style={styles.drawingFocusLeafB} />
                              </>
                            )}
                            {focusSupports.includes("bird") ? (
                              <View style={styles.drawingFocusBirdArc} />
                            ) : null}
                            {focusTemplate === "rooted_sway" ? (
                              <View style={styles.drawingFocusRootLine} />
                            ) : null}
                          </View>
                        ) : focusWorld === "home_world" ? (
                          <View style={styles.drawingFocusHomeWorld}>
                            <View style={styles.drawingFocusGroundLine} />
                            <View style={styles.drawingFocusHomeAura} />
                            {focusSupports.includes("yard") ? (
                              <View style={styles.drawingFocusHomeYard} />
                            ) : null}
                            {focusSupports.includes("path") ? (
                              <View style={styles.drawingFocusHomePath} />
                            ) : null}
                            {focusSupports.includes("window_glow") ? (
                              <View style={styles.drawingFocusHomeWindow} />
                            ) : null}
                          </View>
                        ) : focusWorld === "character_world" ? (
                          <View style={styles.drawingFocusCharacterWorld}>
                            <View style={styles.drawingFocusFriendTrail} />
                          </View>
                        ) : focusWorld === "feeling_world" ? (
                          <View style={styles.drawingFocusFeelingWorld}>
                            <View style={styles.drawingFocusHeartAura} />
                          </View>
                        ) : (
                          <View style={styles.drawingFocusImaginationWorld}>
                            <View style={styles.drawingFocusSparkA} />
                            <View style={styles.drawingFocusSparkB} />
                          </View>
                        )}
                        {showLineStoryWorld ? (
                          <Animated.View
                            pointerEvents="none"
                            style={[
                              styles.lineStoryWorldWrap,
                              {
                                opacity: Animated.multiply(entryOpacityAnim, 0.96),
                                transform: lineSceneTransforms,
                              } as any,
                            ]}
                          >
                            <Svg width="100%" height="100%" viewBox="0 0 100 100">
                              {focusTemplate === "rainbow_day" ? (
                                <>
                                  <Path d="M18 68 Q50 20 82 68" stroke="#2563EB" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  <Path d="M24 68 Q50 28 76 68" stroke="#F59E0B" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  <Path d="M30 68 Q50 36 70 68" stroke="#16A34A" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  <Path d="M36 68 Q50 44 64 68" stroke="#EC4899" strokeWidth="1.3" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  {(focusSupports.includes("sun") || focusSupports.includes("warm_light")) && (
                                    <>
                                      <Circle cx="78" cy="18" r="7" stroke={lineSceneStroke} strokeWidth="1.8" fill="none" opacity={revealSecondary} />
                                      <Line x1="78" y1="6" x2="78" y2="0" stroke={lineSceneAccent} strokeWidth="1.4" strokeLinecap="round" opacity={revealSecondary} />
                                      <Line x1="66" y1="18" x2="60" y2="18" stroke={lineSceneAccent} strokeWidth="1.4" strokeLinecap="round" opacity={revealSecondary} />
                                      <Line x1="90" y1="18" x2="96" y2="18" stroke={lineSceneAccent} strokeWidth="1.4" strokeLinecap="round" opacity={revealSecondary} />
                                      <Line x1="70" y1="10" x2="65" y2="5" stroke={lineSceneAccent} strokeWidth="1.2" strokeLinecap="round" opacity={revealSecondary} />
                                      <Line x1="86" y1="10" x2="91" y2="5" stroke={lineSceneAccent} strokeWidth="1.2" strokeLinecap="round" opacity={revealSecondary} />
                                    </>
                                  )}
                                  {(focusSupports.includes("house") || focusSupports.includes("ground")) && (
                                    <>
                                      <Path d="M10 78 Q32 66 54 78 T98 78" stroke={lineSceneAccent} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                      <Path d="M16 76 L16 64 L24 58 L32 64 L32 76 Z" stroke={lineSceneStroke} strokeWidth="1.5" fill="none" strokeLinejoin="round" opacity={revealTertiary} />
                                      <Path d="M20 76 L24 76 L24 69" stroke={lineSceneStroke} strokeWidth="1.3" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                      <Path d="M24 83 Q30 79 36 76" stroke={lineSceneAccent} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                    </>
                                  )}
                                  {focusSupports.includes("tree") && (
                                    <>
                                      <Line x1="74" y1="77" x2="74" y2="60" stroke="#92400E" strokeWidth="1.8" strokeLinecap="round" opacity={revealFinal} />
                                      <Path d="M67 60 Q74 46 81 60" stroke="#16A34A" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity={revealFinal} />
                                      <Path d="M68 70 Q74 63 80 70" stroke="#16A34A" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity={revealFinal} />
                                    </>
                                  )}
                                </>
                              ) : focusTemplate === "sun_bloom" ? (
                                <>
                                  <Circle cx="52" cy="34" r="13" stroke={lineSceneStroke} strokeWidth="2" fill="none" opacity={revealPrimary} />
                                  <Line x1="52" y1="8" x2="52" y2="0" stroke={lineSceneAccent} strokeWidth="1.5" strokeLinecap="round" opacity={revealSecondary} />
                                  <Line x1="52" y1="68" x2="52" y2="76" stroke={lineSceneAccent} strokeWidth="1.5" strokeLinecap="round" opacity={revealSecondary} />
                                  <Line x1="26" y1="34" x2="18" y2="34" stroke={lineSceneAccent} strokeWidth="1.5" strokeLinecap="round" opacity={revealSecondary} />
                                  <Line x1="78" y1="34" x2="86" y2="34" stroke={lineSceneAccent} strokeWidth="1.5" strokeLinecap="round" opacity={revealSecondary} />
                                  <Line x1="33" y1="15" x2="27" y2="9" stroke={lineSceneAccent} strokeWidth="1.3" strokeLinecap="round" opacity={revealSecondary} />
                                  <Line x1="71" y1="15" x2="77" y2="9" stroke={lineSceneAccent} strokeWidth="1.3" strokeLinecap="round" opacity={revealSecondary} />
                                  {focusSupports.includes("cloud") && (
                                    <>
                                      <Path d="M14 58 Q20 50 28 56 Q30 48 38 52 Q46 52 48 60" stroke="#93C5FD" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                      <Path d="M58 63 Q64 55 72 61 Q74 53 82 57 Q90 57 92 65" stroke="#93C5FD" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                    </>
                                  )}
                                </>
                              ) : focusTemplate === "sky_drift" ? (
                                <>
                                  <Path d="M18 36 Q24 28 32 34 Q34 24 44 28 Q54 28 56 38" stroke={lineSceneStroke} strokeWidth="1.7" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  <Path d="M50 28 Q56 20 64 26 Q66 16 76 20 Q86 20 88 30" stroke={lineSceneStroke} strokeWidth="1.5" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  {(focusSupports.includes("breeze") || focusAccent === "breeze_lines") && (
                                    <>
                                      <Path d="M14 66 Q30 60 46 66" stroke={lineSceneAccent} strokeWidth="1.3" fill="none" strokeLinecap="round" opacity={revealSecondary} />
                                      <Path d="M26 72 Q42 66 58 72" stroke={lineSceneAccent} strokeWidth="1.1" fill="none" strokeLinecap="round" opacity={revealSecondary} />
                                    </>
                                  )}
                                  {focusSupports.includes("rain") && (
                                    <>
                                      <Line x1="28" y1="48" x2="24" y2="60" stroke="#60A5FA" strokeWidth="1.1" strokeLinecap="round" opacity={revealTertiary} />
                                      <Line x1="40" y1="50" x2="36" y2="62" stroke="#60A5FA" strokeWidth="1.1" strokeLinecap="round" opacity={revealTertiary} />
                                      <Line x1="52" y1="52" x2="48" y2="64" stroke="#60A5FA" strokeWidth="1.1" strokeLinecap="round" opacity={revealTertiary} />
                                    </>
                                  )}
                                  {focusSupports.includes("sun") && (
                                    <Circle cx="78" cy="18" r="6" stroke="#F59E0B" strokeWidth="1.6" fill="none" opacity={revealFinal} />
                                  )}
                                </>
                              ) : focusTemplate === "rooted_sway" ? (
                                <>
                                  <Path d="M12 78 Q32 68 52 78 T92 78" stroke={lineSceneAccent} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity={revealPrimary} />
                                  <Line x1="50" y1="76" x2="50" y2="44" stroke="#92400E" strokeWidth="2" strokeLinecap="round" opacity={revealSecondary} />
                                  <Path d="M40 46 Q50 28 60 46" stroke="#16A34A" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                  <Path d="M36 58 Q50 38 64 58" stroke="#16A34A" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity={revealTertiary} />
                                  {focusSupports.includes("bird") && (
                                    <Path d="M72 30 Q76 24 80 30 Q84 24 88 30" stroke="#60A5FA" strokeWidth="1.2" fill="none" strokeLinecap="round" opacity={revealFinal} />
                                  )}
                                </>
                              ) : focusWorld === "home_world" ? (
                                <>
                                  <Path d="M18 78 Q34 70 50 78 T82 78" stroke={lineSceneAccent} strokeWidth="1.4" fill="none" strokeLinecap="round" />
                                  <Path d="M28 74 L28 54 L46 42 L64 54 L64 74 Z" stroke={lineSceneStroke} strokeWidth="1.7" fill="none" strokeLinejoin="round" />
                                  <Path d="M42 74 L50 74 L50 62" stroke={lineSceneStroke} strokeWidth="1.4" fill="none" strokeLinecap="round" />
                                  <Rect x="55" y="58" width="6" height="6" stroke={lineSceneAccent} strokeWidth="1.1" fill="none" />
                                  <Path d="M50 84 Q56 78 62 74" stroke={lineSceneAccent} strokeWidth="1.2" fill="none" strokeLinecap="round" />
                                  {focusSupports.includes("person") && (
                                    <>
                                      <Circle cx="76" cy="60" r="4" stroke="#475569" strokeWidth="1.3" fill="none" />
                                      <Line x1="76" y1="64" x2="76" y2="74" stroke="#475569" strokeWidth="1.3" strokeLinecap="round" />
                                      <Line x1="70" y1="68" x2="82" y2="68" stroke="#475569" strokeWidth="1.2" strokeLinecap="round" />
                                    </>
                                  )}
                                </>
                              ) : (
                                <>
                                  <Path d="M20 54 Q30 42 42 50 Q52 34 66 44 Q76 40 82 50" stroke={lineSceneStroke} strokeWidth="1.6" fill="none" strokeLinecap="round" />
                                  <Path d="M24 72 Q38 64 52 72 Q66 64 80 72" stroke={lineSceneAccent} strokeWidth="1.2" fill="none" strokeLinecap="round" />
                                </>
                              )}
                            </Svg>
                          </Animated.View>
                        ) : null}
                        <View
                          style={[
                            styles.drawingFocusGlowA,
                              focusTemplate === "rainbow_day"
                                ? {
                                    transform: [{ scale: 1.2 }, { translateX: -10 }, { translateY: -10 }],
                                    opacity: 1,
                                    backgroundColor: "rgba(253,224,71,0.26)",
                                  }
                                : focusSubject === "sun"
                                ? {
                                    transform: [{ scale: 1.2 }, { translateX: -10 }, { translateY: -12 }],
                                    opacity: 1,
                                    backgroundColor: "rgba(253,224,71,0.28)",
                                  }
                                : focusTemplate === "active_imagination"
                                  ? {
                                      transform: [{ scale: 1.18 }, { translateX: -10 }, { translateY: -10 }],
                                      opacity: 0.94,
                                      backgroundColor: "rgba(251,191,36,0.14)",
                                    }
                                : focusSubject === "cloud"
                                  ? {
                                      transform: [{ scale: 1.08 }, { translateX: -10 }, { translateY: -3 }],
                                    opacity: 0.84,
                                    backgroundColor: "rgba(191,219,254,0.24)",
                                  }
                              : focusBuildMode === "detail"
                              ? {
                                  transform: [{ scale: 0.82 }, { translateX: 4 }, { translateY: 2 }],
                                  opacity: 0.62,
                                }
                              : {
                                  transform: [
                                    { scale: 1.12 },
                                    { translateX: -8 },
                                    { translateY: -6 },
                                  ],
                                  opacity: 1,
                                },
                          ]}
                        />
                        <View
                          style={[
                            styles.drawingFocusGlowB,
                              focusTemplate === "rainbow_day"
                                ? {
                                    transform: [{ scale: 1.16 }, { translateX: 12 }, { translateY: 10 }],
                                    opacity: 0.9,
                                    backgroundColor: "rgba(191,219,254,0.22)",
                                  }
                                : focusSubject === "sun"
                                ? {
                                    transform: [{ scale: 1.14 }, { translateX: 12 }, { translateY: 10 }],
                                    opacity: 0.92,
                                    backgroundColor: "rgba(254,240,138,0.22)",
                                  }
                                : focusTemplate === "close_character"
                                  ? {
                                      transform: [{ scale: 0.9 }, { translateX: 8 }, { translateY: 8 }],
                                      opacity: 0.54,
                                      backgroundColor: "rgba(191,219,254,0.18)",
                                    }
                                : focusSubject === "cloud"
                                  ? {
                                      transform: [{ scale: 1.06 }, { translateX: 12 }, { translateY: 10 }],
                                    opacity: 0.74,
                                    backgroundColor: "rgba(219,234,254,0.24)",
                                  }
                              : focusBuildMode === "detail"
                              ? {
                                  transform: [{ scale: 0.78 }, { translateX: -6 }, { translateY: -4 }],
                                  opacity: 0.58,
                                }
                              : {
                                  transform: [{ scale: 1.14 }, { translateX: 10 }, { translateY: 8 }],
                                  opacity: 1,
                                },
                          ]}
                        />
                        <View
                          style={[
                            styles.drawingFocusDotA,
                            focusBuildMode === "detail"
                              ? { opacity: 0.48, transform: [{ scale: 0.72 }] }
                              : { opacity: 1, transform: [{ scale: 1.18 }] },
                          ]}
                        />
                        <View
                          style={[
                            styles.drawingFocusDotB,
                            focusBuildMode === "detail"
                              ? { opacity: 0.48, transform: [{ scale: 0.72 }] }
                              : { opacity: 1, transform: [{ scale: 1.18 }] },
                          ]}
                        />
                      </>
                    ) : null}
                    {semanticBackdrop.length > 0 && (
                      <>
                        {drawingFocusMode ? (
                          <Animated.View
                            pointerEvents="none"
                            style={[
                              styles.semanticBackdropGlowWrap,
                              {
                                transform: semanticBackdropTransforms,
                                opacity: Animated.multiply(
                                  firstFrameFade as any,
                                  sceneOverlayAnim.interpolate({
                                    inputRange: [0, 0.32],
                                    outputRange: [0.16, drawingFocusGlowOpacity],
                                  })
                                ),
                              },
                            ]}
                          >
                            <Svg width="100%" height="100%">
                              {semanticBackdrop.map((s, idx) => {
                                const reveal =
                                  idx === 0
                                    ? childStrokeRevealBase
                                    : Math.max(0.08, Math.min(1, childStrokeRevealBase - idx * 0.12));
                                const partialPath = sliceNormalizedPath(s.path, reveal);
                                const d = drawingFocusMode
                                  ? rawNormToScreenPath(partialPath, stageSize.w, stageSize.h)
                                  : normToScreenPath(partialPath, stageSize.w, stageSize.h);
                                if (!d) return null;
                                const tiny = isTinyStroke(s);
                                const wpx = widthPxForStroke(s, baseStrokePx, tiny, 1.34);
                                const driftX =
                                  (idx % 3 === 0 ? -1 : idx % 3 === 1 ? 0.6 : 1.4) * childStrokeBeatDrift.x;
                                const driftY =
                                  (idx % 2 === 0 ? 1 : -1) * childStrokeBeatDrift.y;
                                const pathLen = Math.max(
                                  12,
                                  approxStrokePathLength(partialPath) * Math.min(stageSize.w, stageSize.h)
                                );
                                return (
                                  <Path
                                    key={`bg_glow_${frameIndex}_${idx}`}
                                    d={d}
                                    stroke={drawingFocusGlowColor}
                                    strokeWidth={wpx + 8}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    fill="none"
                                    transform={`translate(${driftX} ${driftY})`}
                                    strokeDasharray={`${pathLen} ${pathLen}`}
                                    strokeDashoffset={pathLen * Math.max(0, 1 - reveal)}
                                    opacity={0.88}
                                  />
                                );
                              })}
                            </Svg>
                          </Animated.View>
                        ) : null}
                        <Animated.View
                          pointerEvents="none"
                          style={[
                            styles.semanticBackdropWrap,
                            {
                              transform: semanticBackdropTransforms,
                              opacity: Animated.multiply(
                                firstFrameFade as any,
                                sceneOverlayAnim.interpolate({
                                  inputRange: [0, 0.32],
                                  outputRange: drawingFocusMode
                                    ? [0.48, 0.82]
                                    : [
                                        Number(currentSemantic?.backdropOpacity ?? 0.18) *
                                          minimalWordsFrameFade,
                                        Math.min(
                                          minimalWordsMode ? 0.12 : 0.42,
                                          Number(currentSemantic?.backdropOpacity ?? 0.18) +
                                            (minimalWordsMode ? 0.015 : 0.08)
                                        ) * minimalWordsFrameFade,
                                      ],
                                })
                              ),
                            },
                          ]}
                        >
                          <Svg width="100%" height="100%">
                            {semanticBackdrop.map((s, idx) => {
                              const reveal =
                                idx === 0
                                  ? childStrokeRevealBase
                                  : Math.max(0.08, Math.min(1, childStrokeRevealBase - idx * 0.12));
                              const partialPath = sliceNormalizedPath(s.path, reveal);
                              const d = drawingFocusMode
                                ? rawNormToScreenPath(partialPath, stageSize.w, stageSize.h)
                                : normToScreenPath(partialPath, stageSize.w, stageSize.h);
                              if (!d) return null;
                              const tiny = isTinyStroke(s);
                              const wpx = widthPxForStroke(
                                s,
                                baseStrokePx,
                                tiny,
                                drawingFocusMode ? 0.96 : 0.78
                              );
                              const driftX =
                                (idx % 3 === 0 ? -1 : idx % 3 === 1 ? 0.6 : 1.4) *
                                childStrokeBeatDrift.x;
                              const driftY =
                                (idx % 2 === 0 ? 1 : -1) * childStrokeBeatDrift.y;
                              const pathLen = Math.max(
                                12,
                                approxStrokePathLength(partialPath) * Math.min(stageSize.w, stageSize.h)
                              );
                              return (
                                <Path
                                  key={`bg_${frameIndex}_${idx}`}
                                  d={d}
                                  stroke={s.color}
                                  strokeWidth={wpx}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  fill="none"
                                  transform={`translate(${driftX} ${driftY})`}
                                  strokeDasharray={`${pathLen} ${pathLen}`}
                                  strokeDashoffset={pathLen * Math.max(0, 1 - reveal)}
                                  opacity={clamp01(s.opacity ?? 0.95)}
                                />
                              );
                            })}
                          </Svg>
                        </Animated.View>
                      </>
                    )}
                    <Animated.View
                      pointerEvents="none"
                      style={[
                        styles.sceneTransitionOverlay,
                        {
                          opacity: neutralTransitionOpacity,
                          backgroundColor: neutralTransitionColor,
                        },
                      ]}
                    />

                    {!drawingFocusMode ? (
                    <Animated.View
                      style={[
                        styles.semanticWrap,
                        {
                          opacity: entryOpacityAnim,
                          transform: [
                            { translateY: Animated.add(entryTranslateYAnim, floatTranslateY) },
                            { translateX: entryTranslateXAnim },
                            { translateY: lifeFloatAnim },
                            { scale: Animated.multiply(entryScaleAnim, Animated.multiply(floatScale, lifeScaleAnim)) },
                            { rotate: lifeRotate },
                          ],
                        },
                      ]}
                    >
                      {!!sceneLabel && !minimalWordsMode && !drawingFocusMode && (
                        <View style={styles.sceneLabelChip}>
                          <Text style={styles.sceneLabelText}>{sceneLabel}</Text>
                        </View>
                      )}
                      {drawingFocusMode ? (
                        <View style={styles.drawingFocusBuddyWrap}>
                          <View
                            style={[
                              styles.drawingFocusBuddyHalo,
                              focusFeel === "happy"
                                ? styles.drawingFocusBuddyHaloHappy
                                : focusFeel === "sleepy"
                                  ? styles.drawingFocusBuddyHaloSleepy
                                  : styles.drawingFocusBuddyHaloCalm,
                            ]}
                          />
                          {focusNext === "sky" ? (
                            <View style={styles.drawingFocusSkyHint}>
                              <View style={styles.drawingFocusCloudLine} />
                              <View style={[styles.drawingFocusCloudLine, styles.drawingFocusCloudLineSmall]} />
                            </View>
                          ) : focusNext === "home" ? (
                            <View style={styles.drawingFocusHomeHint}>
                              <View style={styles.drawingFocusHomeBase} />
                              <View style={styles.drawingFocusHomeRoof} />
                            </View>
                          ) : focusNext === "friend" ? (
                            <View style={styles.drawingFocusFriendHint}>
                              <View style={styles.drawingFocusFriendDot} />
                              <View style={[styles.drawingFocusFriendDot, styles.drawingFocusFriendDotRight]} />
                            </View>
                          ) : null}
                          <View style={styles.drawingFocusBuddy}>
                          <Svg width="46" height="46" viewBox="0 0 46 46">
                            {focusSubject === "person" ? (
                              <>
                                <Path d="M23 11.5c3.2 0 5.6 2.4 5.6 5.5s-2.4 5.5-5.6 5.5-5.6-2.4-5.6-5.5 2.4-5.5 5.6-5.5Z" stroke="#64748B" strokeWidth="2.2" fill="none" opacity="0.7" />
                                <Path d="M16.5 32.5c1.9-4.6 4-6.9 6.5-6.9 2.6 0 4.7 2.3 6.6 6.9" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.72" />
                                <Path d="M18.7 20.8c.6 0 1.1-.4 1.1-1s-.5-1-1.1-1-1.1.4-1.1 1 .5 1 1.1 1Z" fill="#64748B" opacity="0.7" />
                                <Path d="M27.3 20.8c.6 0 1.1-.4 1.1-1s-.5-1-1.1-1-1.1.4-1.1 1 .5 1 1.1 1Z" fill="#64748B" opacity="0.7" />
                              </>
                            ) : focusSubject === "house" ? (
                              <>
                                <Path d="M12 23.5 23 14l11 9.5" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.72" />
                                <Path d="M15.5 23.5v9h15v-9" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.72" />
                                <Path d="M20 32.5v-5.8h6v5.8" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.62" />
                              </>
                            ) : focusSubject === "tree" ? (
                              <>
                                <Path d="M23 30.5v5" stroke="#64748B" strokeWidth="2.6" strokeLinecap="round" opacity="0.72" />
                                <Path d="M23 17.5c5.7 0 9.4 3.5 9.4 7.8 0 4.1-3.5 6.7-9.4 6.7-5.8 0-9.4-2.6-9.4-6.7 0-4.3 3.8-7.8 9.4-7.8Z" stroke="#64748B" strokeWidth="2.3" fill="none" opacity="0.7" />
                                <Path d="M18 24.5c2.6-1.8 5.1-1.8 7.7 0" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
                              </>
                            ) : focusSubject === "cloud" ? (
                              <>
                                <Path d="M14.5 29c-2.2 0-4-1.8-4-4 0-2 1.5-3.7 3.5-4 1-3.6 3.7-5.4 7.8-5.4 4.5 0 7.6 2.3 8.6 6.4 2.6.2 4.6 2.2 4.6 4.7 0 2.6-2.1 4.7-4.8 4.7H14.5Z" stroke="#64748B" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.7" />
                                <Path d="M17.5 26.5c1.1 1.2 2.3 1.8 3.6 1.8 1.4 0 2.5-.6 3.6-1.8" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" fill="none" opacity="0.55" />
                              </>
                            ) : focusSubject === "sun" ? (
                              <>
                                <Circle cx="23" cy="23" r="9" stroke="#64748B" strokeWidth="2.3" fill="none" opacity="0.72" />
                                <Line x1="23" y1="7" x2="23" y2="13" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                                <Line x1="23" y1="33" x2="23" y2="39" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                                <Line x1="7" y1="23" x2="13" y2="23" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                                <Line x1="33" y1="23" x2="39" y2="23" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                                <Line x1="12" y1="12" x2="16" y2="16" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                                <Line x1="30" y1="30" x2="34" y2="34" stroke="#94A3B8" strokeWidth="2.1" strokeLinecap="round" opacity="0.68" />
                              </>
                            ) : focusSubject === "heart" ? (
                              <>
                                <Path d="M23 33.2 13.6 23.7c-2.7-2.7-2.7-7 0-9.6 2.3-2.3 6-2.6 8.6-.6 2.6-2 6.3-1.7 8.6.6 2.7 2.6 2.7 6.9 0 9.6L23 33.2Z" stroke="#64748B" strokeWidth="2.3" strokeLinejoin="round" fill="none" opacity="0.72" />
                                <Path d="M17.5 19.5c1-1.2 2.2-1.8 3.5-1.8 1.4 0 2.7.7 3.8 2" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
                              </>
                            ) : (
                              <>
                                <Path d="M15 18c1.6-1.8 3.5-2.7 5.6-2.7S24.6 16.2 26 18" stroke="#94A3B8" strokeWidth="2.3" strokeLinecap="round" fill="none" opacity="0.55" />
                                <Path d="M13.5 27.5c2.8 3.3 6 4.9 9.7 4.9 3.8 0 7-1.6 9.8-4.9" stroke="#64748B" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.7" />
                                <Path d="M17.8 22.5c.6 0 1.1-.4 1.1-1s-.5-1-1.1-1-1.1.4-1.1 1 .5 1 1.1 1Z" fill="#64748B" opacity="0.72" />
                                <Path d="M28.2 22.5c.6 0 1.1-.4 1.1-1s-.5-1-1.1-1-1.1.4-1.1 1 .5 1.1 1.1 1.1Z" fill="#64748B" opacity="0.72" />
                              </>
                            )}
                          </Svg>
                          </View>
                        </View>
                      ) : movie.showIcon !== false ? (
                        <Text style={styles.bigIcon}>{semanticIcon}</Text>
                      ) : null}
                      {!!semanticMotion && !useNeutralSemanticStage && (
                        <Text style={styles.motion}>{semanticMotion}</Text>
                      )}
                      {!!currentSemantic?.props?.length && !useNeutralSemanticStage && (
                        <View style={styles.propRow}>
                          {currentSemantic.props.slice(0, 3).map((prop, idx) => (
                            <View key={`${prop}_${idx}`} style={styles.propChip}>
                              <Text style={styles.propChipText}>{prop}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                      {!!semanticCaption && !minimalWordsMode && !drawingFocusMode && (
                        <Text style={styles.semanticCaption} numberOfLines={3}>
                          {semanticCaption}
                        </Text>
                      )}
                    </Animated.View>
                    ) : null}
                  </View>
                )}
              </View>
            </Animated.View>
          )}

          {!!caption && !showStoryboard && !minimalWordsMode && !drawingFocusMode && (
            <Animated.View style={[styles.captionBox, { opacity: captionFadeAnim }]}>
              <Text style={styles.caption} numberOfLines={3}>
                {caption}
              </Text>
            </Animated.View>
          )}

          {!minimalWordsMode && !drawingFocusMode ? (
            <View style={styles.metaRow}>
              <Text style={styles.metaText}>
                {showStoryboard
                  ? `${movie.storyboard?.length || 0} story scenes ready`
                  : hasGeneratedClip
                    ? "Animated clip ready"
                    : `Frame ${Math.min(frameIndex + 1, Math.max(totalFrames, 1))} / ${Math.max(totalFrames, 1)}`}
              </Text>

              {!playing && atPlaybackEnd ? (
                <Text style={styles.metaDone}>Finished</Text>
              ) : (
                <Text style={styles.metaText}>
                  {showStoryboard ? "Previewing" : playing ? "Playing" : "Paused"}
                </Text>
              )}
            </View>
          ) : null}

          {drawingFocusMode &&
          atPlaybackEnd &&
          !playing &&
          !!endSpeechPrompt ? (
            <View style={styles.speechPromptCard}>
              <Text style={styles.speechPromptLabel}>You can say</Text>
              <Text style={styles.speechPromptText}>{endSpeechPrompt}</Text>
              {speechSupports.length > 1 ? (
                <View style={styles.speechPromptChipRow}>
                  {speechSupports.slice(0, 3).map((prompt, idx) => (
                    <Pressable
                      key={`${prompt}_${idx}`}
                      style={[
                        styles.speechPromptChip,
                        activeSpeechPrompt === prompt && styles.speechPromptChipActive,
                      ]}
                      onPress={() => {
                        void speakPrompt(prompt, idx);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Say ${prompt}`}
                    >
                      <Text
                        style={[
                          styles.speechPromptChipText,
                          activeSpeechPrompt === prompt &&
                            styles.speechPromptChipTextActive,
                        ]}
                      >
                        {prompt}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <Pressable
                style={[styles.speechAgainBtn, !activeSpeechPrompt && styles.speechAgainBtnPrimary]}
                onPress={() => {
                  void speakPrompt(activeSpeechPrompt || endSpeechPrompt, Math.max(0, activeSpeechPromptIndex));
                }}
                accessibilityRole="button"
                accessibilityLabel="Say it for me again"
              >
                <Text
                  style={[
                    styles.speechAgainBtnText,
                    !activeSpeechPrompt && styles.speechAgainBtnTextPrimary,
                  ]}
                >
                  Say it for me again
                </Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.row}>
            {showStoryboard ? (
              <Pressable
                style={[styles.btn, styles.btnGhost]}
                onPress={beginPlayback}
                accessibilityLabel={minimalWordsMode ? "Start" : "Start story"}
              >
                <Text style={styles.btnTxt}>
                  {minimalWordsMode ? "▶" : "Start story"}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                style={[styles.btn, styles.btnGhost]}
                onPress={togglePlay}
                accessibilityLabel={playing ? "Pause" : "Play"}
              >
                <Text style={styles.btnTxt}>
                  {minimalWordsMode ? (playing ? "⏸" : "▶") : playing ? "Pause" : "Play"}
                </Text>
              </Pressable>
            )}

            {!showStoryboard || !minimalWordsMode ? (
              <Pressable
                style={[styles.btn, styles.btnGhost]}
                onPress={replayMovie}
                accessibilityLabel={minimalWordsMode ? "Replay" : "Replay"}
              >
                <Text style={styles.btnTxt}>{minimalWordsMode ? "↺" : "Replay"}</Text>
              </Pressable>
            ) : null}

            {!minimalWordsMode && !drawingFocusMode && !showStoryboard && hasStoryboard ? (
              <Pressable style={[styles.btn, styles.btnGhost]} onPress={openStoryboard}>
                <Text style={styles.btnTxt}>Story beats</Text>
              </Pressable>
            ) : null}

            {showEndingActions ? (
              <Pressable
                style={[styles.btn, styles.btnGhost]}
                onPress={handleSaveArc}
                disabled={!onSaveArc || savingArc}
              >
                <Text style={styles.btnTxt}>
                  {savingArc ? "Saving..." : movie.saveArcLabel || "Save story arc"}
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              style={[styles.btn, styles.btnPrimary]}
              onPress={async () => {
                await pauseEverything();
                onClose();
              }}
              accessibilityLabel={minimalWordsMode ? "Done" : "Close"}
            >
              <Text style={[styles.btnTxt, styles.btnPrimaryTxt]}>
                {minimalWordsMode ? "✓" : "Close"}
              </Text>
            </Pressable>
          </View>

          {showEndingActions && movie.branchChoices?.length && !drawingFocusMode ? (
            <View style={styles.branchWrap}>
              <Text style={styles.branchTitle}>Choose a safe next part</Text>
              <View style={styles.branchList}>
                {movie.branchChoices.map((choice) => (
                  <Pressable
                    key={choice.id}
                    style={[
                      styles.branchCard,
                      choice.id === "expression"
                        ? styles.branchCardExpression
                        : choice.id === "connection"
                          ? styles.branchCardConnection
                          : styles.branchCardNext,
                      activeBranchId === choice.id && styles.branchCardActive,
                    ]}
                    onPress={() => {
                      setActiveBranchId(choice.id);
                      onChooseBranch?.(choice);
                    }}
                  >
                    <View style={styles.branchTopRow}>
                      <Text style={styles.branchIcon}>{resolveIcon(choice.icon)}</Text>
                      <Text style={styles.branchLabel}>{choice.label}</Text>
                    </View>
                    <Text style={styles.branchText}>{choice.text}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {drawingFocusMode &&
          atPlaybackEnd &&
          !playing &&
          movie.branchChoices?.length ? (
            <View style={styles.branchWrap}>
              <Text style={styles.branchTitle}>Keep it going</Text>
              <View style={styles.branchList}>
                {movie.branchChoices.map((choice) => (
                  <Pressable
                    key={choice.id}
                    style={[
                      styles.branchCard,
                      choice.id === "expression"
                        ? styles.branchCardExpression
                        : choice.id === "connection"
                          ? styles.branchCardConnection
                          : styles.branchCardNext,
                      activeBranchId === choice.id && styles.branchCardActive,
                    ]}
                    onPress={() => {
                      setActiveBranchId(choice.id);
                      onChooseBranch?.(choice);
                    }}
                    accessibilityRole="button"
                  >
                    <View style={styles.branchTopRow}>
                      <Text style={styles.branchIcon}>{resolveIcon(choice.icon)}</Text>
                      <Text style={styles.branchLabel}>{choice.label}</Text>
                    </View>
                    <Text style={styles.branchText}>{choice.text}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {!minimalWordsMode && !drawingFocusMode ? (
            <Text style={styles.hint}>
              Music id: {String(movie.musicTrackId ?? "")} • resolved:{" "}
              {resolveTrackId(movie.musicTrackId) || "none"} • loaded:{" "}
              {loadedTrackRef.current || "none"}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 14,
  },
  card: {
    width: "100%",
    maxWidth: 520,
    backgroundColor: "#fff",
    borderRadius: 18,
    padding: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  step: {
    marginTop: 4,
    textAlign: "center",
    color: "#6B7280",
    fontWeight: "800",
  },
  storyboardShell: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    padding: 14,
  },
  storyboardTitle: {
    fontSize: 16,
    fontWeight: "900",
    color: "#111827",
  },
  storyboardSub: {
    marginTop: 4,
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 18,
  },
  storyboardList: {
    marginTop: 10,
    gap: 10,
  },
  storyboardCard: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  storyboardChipRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  storyboardChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "#E0E7FF",
    color: "#4338CA",
    fontSize: 11,
    fontWeight: "900",
  },
  storyboardIcon: {
    fontSize: 18,
  },
  storyboardBeatTitle: {
    fontSize: 14,
    fontWeight: "900",
    color: "#111827",
  },
  storyboardBeatText: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
    color: "#374151",
  },

  progressTrack: {
    marginTop: 12,
    height: 8,
    borderRadius: 999,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 999,
    backgroundColor: "#2563EB",
  },

  stageShell: {
    marginTop: 12,
  },
  stage: {
    height: 360,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  diagnosticBanner: {
    position: "absolute",
    top: 10,
    left: 10,
    zIndex: 30,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    maxWidth: 180,
  },
  diagnosticBannerCompact: {
    maxWidth: 150,
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  diagnosticBannerAiClip: {
    backgroundColor: "rgba(21, 128, 61, 0.95)",
    borderColor: "rgba(187, 247, 208, 0.95)",
  },
  diagnosticBannerAiStory: {
    backgroundColor: "rgba(29, 78, 216, 0.95)",
    borderColor: "rgba(191, 219, 254, 0.95)",
  },
  diagnosticBannerConnecting: {
    backgroundColor: "rgba(180, 83, 9, 0.95)",
    borderColor: "rgba(253, 230, 138, 0.98)",
  },
  diagnosticBannerLocal: {
    backgroundColor: "rgba(153, 27, 27, 0.96)",
    borderColor: "rgba(254, 202, 202, 0.98)",
  },
  diagnosticBannerTitle: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.2,
  },
  diagnosticBannerDetail: {
    marginTop: 2,
    color: "rgba(255,255,255,0.96)",
    fontSize: 10,
    fontWeight: "700",
  },

  strokeStageWrap: {
    flex: 1,
    width: "100%",
    backgroundColor: "#FCFCFD",
  },
  strokeStageGlow: {
    position: "absolute",
    top: 18,
    left: 18,
    right: 18,
    bottom: 18,
    borderRadius: 18,
    backgroundColor: "#EEF2FF",
    opacity: 0.6,
  },

  semanticStage: {
    flex: 1,
    width: "100%",
    position: "relative",
    overflow: "hidden",
  },
  semanticPaperStage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#F8FAFC",
  },
  lineStoryWorldWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  clipStageWrap: {
    width: "100%",
    height: "100%",
    alignSelf: "stretch",
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#F8FAFC",
  },
  clipStageBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#E0F2FE",
    zIndex: 0,
  },
  clipPosterOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 3,
  },
  clipPosterUnderlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  clipFrameImage: {
    width: "100%",
    height: "100%",
    zIndex: 2,
    backgroundColor: "transparent",
  },
  clipVideo: {
    width: "100%",
    height: "100%",
    backgroundColor: "#F8FAFC",
    zIndex: 2,
  },
  drawingFocusGlowA: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: "rgba(250, 204, 21, 0.14)",
    top: 22,
    left: 18,
  },
  drawingFocusGlowB: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: "rgba(96, 165, 250, 0.12)",
    right: 16,
    bottom: 24,
  },
  drawingFocusDotA: {
    position: "absolute",
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(59, 130, 246, 0.26)",
    top: 38,
    right: 42,
  },
  drawingFocusDotB: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(251, 191, 36, 0.28)",
    bottom: 56,
    left: 42,
  },
  semanticSkyTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: "42%",
  },
  semanticSkyMid: {
    position: "absolute",
    top: "42%",
    left: 0,
    right: 0,
    height: "24%",
  },
  semanticGround: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "34%",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  semanticGlow: {
    position: "absolute",
    top: 34,
    right: 28,
    width: 90,
    height: 90,
    borderRadius: 45,
    opacity: 0.22,
  },
  semanticBackdropWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  semanticBackdropGlowWrap: {
    ...StyleSheet.absoluteFillObject,
  },
  sceneTransitionOverlay: {
    ...StyleSheet.absoluteFillObject,
  },

  semanticWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  drawingFocusSkyWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusSkyLayer: {
    position: "absolute",
    top: 24,
    left: 24,
    width: 84,
    height: 26,
    borderRadius: 999,
    backgroundColor: "rgba(191,219,254,0.42)",
  },
  drawingFocusSkyLayerFar: {
    top: 64,
    left: undefined,
    right: 26,
    width: 64,
    height: 22,
    opacity: 0.8,
  },
  drawingFocusSunHaloRing: {
    position: "absolute",
    top: 10,
    right: 14,
    width: 124,
    height: 124,
    borderRadius: 62,
    borderWidth: 14,
    borderColor: "rgba(253,224,71,0.2)",
  },
  drawingFocusBreezeTrail: {
    position: "absolute",
    top: 94,
    left: 34,
    width: 112,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "rgba(191,219,254,0.26)",
    borderTopColor: "transparent",
    borderLeftColor: "transparent",
  },
  drawingFocusSkyDrift: {
    position: "absolute",
    top: 24,
    right: 24,
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: "rgba(219,234,254,0.26)",
  },
  drawingFocusSunGlow: {
    backgroundColor: "rgba(253,224,71,0.22)",
    transform: [{ scale: 1.18 }],
  },
  drawingFocusHappySkyGlow: {
    position: "absolute",
    top: 22,
    left: 44,
    right: 44,
    height: 110,
    borderRadius: 55,
    backgroundColor: "rgba(253,224,71,0.16)",
  },
  drawingFocusRainbowSun: {
    position: "absolute",
    top: 18,
    right: 20,
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "rgba(250,204,21,0.94)",
  },
  drawingFocusRainbowSunGlow: {
    position: "absolute",
    top: 0,
    right: 6,
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: "rgba(253,224,71,0.3)",
  },
  drawingFocusRainbowHill: {
    position: "absolute",
    left: 10,
    right: 10,
    bottom: 12,
    height: 64,
    borderTopLeftRadius: 54,
    borderTopRightRadius: 54,
    backgroundColor: "rgba(187,247,208,0.34)",
  },
  drawingFocusRainbowHouseBase: {
    position: "absolute",
    left: 32,
    bottom: 28,
    width: 54,
    height: 38,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderWidth: 1,
    borderColor: "rgba(251,191,36,0.24)",
  },
  drawingFocusRainbowHouseRoof: {
    position: "absolute",
    left: 28,
    bottom: 58,
    width: 0,
    height: 0,
    borderLeftWidth: 30,
    borderRightWidth: 30,
    borderBottomWidth: 24,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "rgba(249,115,22,0.42)",
  },
  drawingFocusNatureWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusRainLines: {
    position: "absolute",
    top: 70,
    left: 32,
    width: 142,
    height: 96,
    borderLeftWidth: 2,
    borderRightWidth: 2,
    borderColor: "rgba(96,165,250,0.18)",
    borderRadius: 24,
    opacity: 0.7,
    transform: [{ rotate: "10deg" }],
  },
  drawingFocusGroundLine: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 34,
    height: 12,
    borderRadius: 999,
    backgroundColor: "rgba(187,247,208,0.34)",
  },
  drawingFocusLeafA: {
    position: "absolute",
    top: 40,
    left: 34,
    width: 12,
    height: 22,
    borderRadius: 999,
    backgroundColor: "rgba(74,222,128,0.26)",
    transform: [{ rotate: "-18deg" }],
  },
  drawingFocusLeafB: {
    position: "absolute",
    top: 68,
    right: 42,
    width: 10,
    height: 18,
    borderRadius: 999,
    backgroundColor: "rgba(74,222,128,0.22)",
    transform: [{ rotate: "16deg" }],
  },
  drawingFocusRootLine: {
    position: "absolute",
    left: 78,
    right: 78,
    bottom: 18,
    height: 20,
    borderBottomWidth: 3,
    borderBottomColor: "rgba(163,230,53,0.26)",
    borderRadius: 18,
  },
  drawingFocusBirdArc: {
    position: "absolute",
    top: 36,
    right: 36,
    width: 34,
    height: 18,
    borderTopWidth: 2,
    borderTopColor: "rgba(59,130,246,0.34)",
    borderLeftWidth: 2,
    borderLeftColor: "transparent",
    borderRightWidth: 2,
    borderRightColor: "transparent",
    borderRadius: 18,
    transform: [{ rotate: "-8deg" }],
  },
  drawingFocusHomeWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusHomeAura: {
    position: "absolute",
    bottom: 28,
    left: 48,
    right: 48,
    height: 44,
    borderRadius: 20,
    backgroundColor: "rgba(253,230,138,0.18)",
  },
  drawingFocusHomeYard: {
    position: "absolute",
    left: 34,
    right: 34,
    bottom: 18,
    height: 38,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: "rgba(187,247,208,0.22)",
  },
  drawingFocusHomePath: {
    position: "absolute",
    left: "44%",
    bottom: 16,
    width: 28,
    height: 44,
    borderRadius: 16,
    backgroundColor: "rgba(251,191,36,0.14)",
  },
  drawingFocusHomeWindow: {
    position: "absolute",
    right: 48,
    bottom: 52,
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: "rgba(253,224,71,0.22)",
    borderWidth: 1,
    borderColor: "rgba(253,186,116,0.22)",
  },
  drawingFocusCharacterWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusFriendTrail: {
    position: "absolute",
    bottom: 42,
    right: 34,
    width: 42,
    height: 10,
    borderRadius: 999,
    backgroundColor: "rgba(147,197,253,0.28)",
  },
  drawingFocusFeelingWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusHeartAura: {
    position: "absolute",
    top: 42,
    left: 50,
    right: 50,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(244,114,182,0.12)",
  },
  drawingFocusImaginationWorld: {
    ...StyleSheet.absoluteFillObject,
  },
  drawingFocusSparkA: {
    position: "absolute",
    top: 40,
    left: 44,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(253,224,71,0.26)",
  },
  drawingFocusSparkB: {
    position: "absolute",
    top: 84,
    right: 48,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(191,219,254,0.34)",
  },
  drawingFocusBuddyWrap: {
    minWidth: 86,
    minHeight: 86,
    alignItems: "center",
    justifyContent: "center",
  },
  drawingFocusBuddyHalo: {
    position: "absolute",
    width: 82,
    height: 82,
    borderRadius: 41,
    opacity: 0.42,
  },
  drawingFocusBuddyHaloHappy: {
    backgroundColor: "rgba(251,191,36,0.18)",
  },
  drawingFocusBuddyHaloCalm: {
    backgroundColor: "rgba(147,197,253,0.18)",
  },
  drawingFocusBuddyHaloSleepy: {
    backgroundColor: "rgba(165,180,252,0.16)",
  },
  drawingFocusBuddy: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "rgba(255,255,255,0.58)",
    borderWidth: 1,
    borderColor: "rgba(203,213,225,0.72)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#111827",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  drawingFocusSkyHint: {
    position: "absolute",
    top: 8,
    right: 6,
    gap: 4,
  },
  drawingFocusCloudLine: {
    width: 26,
    height: 8,
    borderRadius: 999,
    backgroundColor: "rgba(191,219,254,0.55)",
  },
  drawingFocusCloudLineSmall: {
    width: 18,
    alignSelf: "flex-end",
    opacity: 0.72,
  },
  drawingFocusHomeHint: {
    position: "absolute",
    bottom: 6,
    left: 6,
    alignItems: "center",
  },
  drawingFocusHomeBase: {
    width: 20,
    height: 10,
    borderRadius: 4,
    backgroundColor: "rgba(253,230,138,0.5)",
  },
  drawingFocusHomeRoof: {
    width: 0,
    height: 0,
    marginBottom: -2,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 8,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderBottomColor: "rgba(251,191,36,0.58)",
  },
  drawingFocusFriendHint: {
    position: "absolute",
    bottom: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
  },
  drawingFocusFriendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(96,165,250,0.65)",
  },
  drawingFocusFriendDotRight: {
    marginLeft: 5,
    backgroundColor: "rgba(251,191,36,0.72)",
  },
  sceneLabelChip: {
    marginBottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.84)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
  },
  sceneLabelText: {
    fontSize: 11,
    fontWeight: "900",
    color: "#374151",
    textTransform: "capitalize",
  },
  bigIcon: {
    fontSize: 76,
    textAlign: "center",
  },
  motion: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "900",
    color: "#111827",
    textTransform: "capitalize",
  },
  propRow: {
    marginTop: 10,
    marginBottom: 2,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  propChip: {
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.82)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.55)",
  },
  propChipText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#374151",
  },
  semanticCaption: {
    marginTop: 10,
    textAlign: "center",
    fontSize: 18,
    fontWeight: "900",
    color: "#111827",
    lineHeight: 24,
  },

  captionBox: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 10,
  },
  caption: {
    color: "#111827",
    fontWeight: "800",
    lineHeight: 20,
  },

  metaRow: {
    marginTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  metaText: {
    color: "#6B7280",
    fontWeight: "800",
    fontSize: 12,
  },
  metaDone: {
    color: "#2563EB",
    fontWeight: "900",
    fontSize: 12,
  },

  row: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
    justifyContent: "center",
    flexWrap: "wrap",
  },
  btn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 96,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  btnGhost: {
    backgroundColor: "#F3F4F6",
  },
  btnPrimary: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },
  btnTxt: {
    fontWeight: "900",
    color: "#111827",
  },
  btnPrimaryTxt: {
    color: "#fff",
  },
  speechPromptCard: {
    marginTop: 10,
    marginBottom: 2,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },
  speechPromptLabel: {
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.4,
    color: "#60A5FA",
    textAlign: "center",
  },
  speechPromptText: {
    marginTop: 4,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  speechPromptChipRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  speechPromptChip: {
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  speechPromptChipActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },
  speechPromptChipText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#334155",
  },
  speechPromptChipTextActive: {
    color: "#1D4ED8",
  },
  speechAgainBtn: {
    marginTop: 10,
    alignSelf: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  speechAgainBtnPrimary: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
  },
  speechAgainBtnText: {
    fontSize: 13,
    fontWeight: "800",
    color: "#1D4ED8",
  },
  speechAgainBtnTextPrimary: {
    color: "#1E40AF",
  },
  branchWrap: {
    marginTop: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    padding: 12,
  },
  branchTitle: {
    fontSize: 13,
    fontWeight: "900",
    color: "#111827",
  },
  branchList: {
    marginTop: 10,
    gap: 8,
  },
  branchCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 10,
  },
  branchCardExpression: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FCD34D",
  },
  branchCardConnection: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
  },
  branchCardNext: {
    backgroundColor: "#F5F3FF",
    borderColor: "#C4B5FD",
  },
  branchCardActive: {
    transform: [{ scale: 0.98 }],
    borderColor: "#2563EB",
  },
  branchTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  branchIcon: {
    fontSize: 18,
  },
  branchLabel: {
    fontSize: 13,
    fontWeight: "900",
    color: "#111827",
  },
  branchText: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    color: "#4B5563",
  },

  hint: {
    marginTop: 10,
    textAlign: "center",
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 12,
  },
});
