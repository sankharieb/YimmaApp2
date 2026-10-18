// app/(tabs)/drawing.tsx
// âœ… FULL FILE â€” Draw & Magic (v3.8.1)
// âœ… KEEPS: stable canvas + Save / Magic / Next / Library / confirm flow
// âœ… KEEPS: AsyncStorage-safe compact cartoon collection persistence
// âœ… FIX: restores visible action controls on the main drawing screen
// âœ… FIX: child flow now goes to Preview instead of Seed
// âœ… NEW: quick visible toolbar for Undo / Redo / Reveal / Save / Magic / Next
// âœ… NEW: pen / eraser tool row stays visible above canvas
// âœ… NO architecture break

import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  NativeModules,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";

import { brainLog } from "../../ai/brain";
import {
  recognizeDrawingSubject,
  type DrawingRecognitionResult,
} from "../../ai/drawingRecognition";
import { runMagicOffline, type SubjectLabel } from "../../ai/magicPipeline";
import { pickMusicTrack } from "../../ai/musicPicker";
import {
  getAdaptiveStoryHint,
  type AdaptiveStoryHint,
} from "../../ai/recommender";
import { analyzeDrawing as analyzeDrawingBrain } from "../../ai/drawingBrain";
import { routeScene } from "../../ai/sceneRouter";
import { guessSubject } from "../../ai/subjectLabeler";
import AnimPlayer, {
  MiniBranchChoice,
  MiniMovie,
  MiniMovieDiagnosticOverlay,
  MiniMoviePacing,
  MiniSemanticFrame,
  MiniStoryboardBeat,
  MiniStroke,
} from "../../components/ui/AnimPlayer";

import {
  savePiece as persistPiece,
  type StoryPiece as PersistedPiece,
} from "../../data/pieces";
import {
  DEFAULT_CHILD_NAME,
  getPreferredChildName,
  loadSharedChildProfile,
} from "../../domain/childProfileSpine";
import type { YimmaChildProfile } from "../../domain/coreSpine";

const { buildDrawingObjectIntent } = require("../../shared/drawingObjectIntent");
const { resolveDrawingFamilyDecision } = require("../../shared/drawingFamilyResolver");

type DrawingObjectIntentOverlay = {
  subject: string;
  category: string;
  confidence: number;
  alternateSubjects: Array<{ subject: string; confidence: number }>;
  intent: string;
  environment: string;
  supportingObjects: string[];
  childFriendlyName: string;
  childStory: {
    title: string;
    openingLine: string;
    beats: string[];
    emotionHint: string;
    communicationGoal: string;
  };
  animationBehavior: {
    profile: string;
    motionProfile: string;
    revealProfile: string;
    anchorMode: string;
    pacing: string;
  };
  sensoryLevel: string;
  fallbackMode: string;
  renderFamily?: string;
  worldFamily?: string;
  worldVariant?: string;
  protectedSubject: boolean;
  recognitionSource: string;
  routeHint?: {
    mode?: string;
    sceneId?: string;
    vibe?: string;
    theme?: string;
  } | null;
};

function deriveExpoServerUrl() {
  const explicitStoryUrl = process.env.EXPO_PUBLIC_YIMMA_STORY_SERVER_URL?.trim() || "";
  const sourceCodeScriptUrl =
    (NativeModules as any)?.SourceCode?.scriptURL ||
    (NativeModules as any)?.SourceCode?.scriptUrl ||
    "";
  const hostCandidates = [
    (Constants.expoConfig as any)?.hostUri,
    (Constants.expoConfig as any)?.extra?.expoClient?.hostUri,
    (Constants as any)?.manifest2?.extra?.expoClient?.hostUri,
    (Constants as any)?.manifest?.debuggerHost,
    (Constants as any)?.expoGoConfig?.debuggerHost,
    (Constants as any)?.linkingUri,
    (Constants as any)?.experienceUrl,
    sourceCodeScriptUrl,
  ]
    .map((value) =>
      String(value || "")
        .trim()
        .replace(/^[a-z]+:\/\//i, "")
        .split("/")[0]
        .split(":")[0]
        .trim()
    )
    .filter(Boolean);
  const detectedLanHost =
    hostCandidates.find(
      (host) => !["127.0.0.1", "localhost", "0.0.0.0"].includes(String(host || "").toLowerCase())
    ) || hostCandidates[0] || "";

  if (explicitStoryUrl) {
    const normalizedExplicit = normalizeManualServerUrl(explicitStoryUrl);
    return remapLoopbackUrl(
      normalizedExplicit,
      detectedLanHost ? `http://${detectedLanHost}:3333` : normalizedExplicit
    );
  }

  if (!detectedLanHost) return "";
  return `http://${detectedLanHost}:3333`;
}

function normalizeManualServerUrl(value: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  let normalized = raw;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `http://${normalized}`;
  }
  normalized = normalized.replace(/\/+$/, "");
  try {
    const parsed = new URL(normalized);
    if ((!parsed.port || parsed.port === "") && (!parsed.pathname || parsed.pathname === "/")) {
      parsed.port = "3333";
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return normalized;
  }
}

const SERVER_URL = deriveExpoServerUrl();
const MAGIC_ENGINE_URL =
  process.env.EXPO_PUBLIC_YIMMA_MAGIC_ENGINE_URL?.trim() || SERVER_URL;

function remapLoopbackUrl(url: string, fallbackBaseUrl: string) {
  const candidate = String(url || "").trim();
  const fallback = String(fallbackBaseUrl || "").trim();
  if (!candidate || !fallback) return candidate;
  try {
    const parsed = new URL(candidate);
    if (!["127.0.0.1", "localhost", "0.0.0.0"].includes(parsed.hostname)) {
      return candidate;
    }
    const fallbackParsed = new URL(fallback);
    parsed.hostname = fallbackParsed.hostname;
    if (!parsed.port && fallbackParsed.port) parsed.port = fallbackParsed.port;
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return candidate;
  }
}

function resolveReachableServerUrl(value: string, fallbackBaseUrl: string) {
  const normalized = normalizeManualServerUrl(value);
  if (!normalized) return normalizeManualServerUrl(fallbackBaseUrl);
  return remapLoopbackUrl(normalized, fallbackBaseUrl);
}

function buildServerUrlCandidates(preferredUrl: string, fallbackUrl: string) {
  const detectedUrl = normalizeManualServerUrl(deriveExpoServerUrl());
  const normalizedFallback = normalizeManualServerUrl(fallbackUrl);
  const candidates = [
    resolveReachableServerUrl(preferredUrl, normalizedFallback || detectedUrl),
    normalizedFallback,
    detectedUrl,
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean);

  const seen = new Set<string>();
  return candidates.filter((value) => {
    const key = value.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function remapGeneratedMediaUrl(value: unknown, engineUrl: string) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const normalizedEngine = normalizeManualServerUrl(engineUrl);
    if (normalizedEngine) {
      const engineParsed = new URL(normalizedEngine);
      const fileName = parsed.pathname.split("/").filter(Boolean).pop() || "";
      const isProviderGeneratedMedia = /\/provider-generated-media\//i.test(parsed.pathname);
      const isLocalGeneratedMedia = /\/generated-media\//i.test(parsed.pathname);
      if ((isProviderGeneratedMedia || isLocalGeneratedMedia) && fileName) {
        const stableDir = isProviderGeneratedMedia
          ? "provider-generated-media"
          : "generated-media";
        return `${engineParsed.origin}/${stableDir}/${encodeURIComponent(fileName)}`;
      }
    }
  } catch {}
  return remapLoopbackUrl(raw, engineUrl);
}

function remapGeneratedMediaUrls(values: unknown, engineUrl: string) {
  return Array.isArray(values)
    ? values
        .map((value) => remapGeneratedMediaUrl(value, engineUrl))
        .filter(Boolean)
    : undefined;
}

function sanitizeMagicCacheName(value: string) {
  return String(value || "")
    .replace(/[?#].*$/, "")
    .replace(/^.*[\\/]/, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function cacheMagicMediaUrl(url: string) {
  const remoteUrl = String(url || "").trim();
  if (!remoteUrl) return "";
  if (/^file:/i.test(remoteUrl)) return remoteUrl;
  const cacheRoot = FileSystem.cacheDirectory;
  if (!cacheRoot) return remoteUrl;
  const mediaDir = `${cacheRoot.replace(/\/+$/, "")}/yimma-magic-media`;
  try {
    await FileSystem.makeDirectoryAsync(mediaDir, { intermediates: true });
  } catch {}
  const fileName = sanitizeMagicCacheName(remoteUrl);
  if (!fileName) return remoteUrl;
  const localPath = `${mediaDir}/${fileName}`;
  try {
    const info = await FileSystem.getInfoAsync(localPath);
    if (info.exists) return info.uri;
  } catch {}
  try {
    const downloaded = await FileSystem.downloadAsync(remoteUrl, localPath);
    return downloaded?.uri || localPath;
  } catch {
    return remoteUrl;
  }
}

async function cacheMagicAnimationMedia(
  output: MagicAnimationOutput | null
): Promise<MagicAnimationOutput | null> {
  if (!output?.animationPlan || output.animationPlan.engine !== "generated_clip") {
    return output;
  }
  const clip = output.animationPlan.clip;
  const frameUrls = Array.isArray(clip?.frameUrls)
    ? clip.frameUrls.filter((value) => typeof value === "string" && value.trim())
    : [];
  const [cachedClipUrl, cachedPosterUrl, cachedFrameUrls] = await Promise.all([
    Platform.OS === "android"
      ? Promise.resolve(String(output.animationPlan.clipUrl || ""))
      : output.animationPlan.clipUrl
        ? cacheMagicMediaUrl(output.animationPlan.clipUrl)
        : Promise.resolve(""),
    output.animationPlan.posterUrl ? cacheMagicMediaUrl(output.animationPlan.posterUrl) : Promise.resolve(""),
    frameUrls.length
      ? Promise.all(frameUrls.map((value) => cacheMagicMediaUrl(value)))
      : Promise.resolve([] as string[]),
  ]);

  return {
    ...output,
    animationPlan: {
      ...output.animationPlan,
      clipUrl: cachedClipUrl || output.animationPlan.clipUrl,
      posterUrl: cachedPosterUrl || output.animationPlan.posterUrl,
      clip: clip
        ? {
            ...clip,
            clipUrl: cachedClipUrl || clip.clipUrl,
            posterUrl: cachedPosterUrl || clip.posterUrl,
            frameUrls: cachedFrameUrls.length ? cachedFrameUrls : clip.frameUrls,
          }
        : clip,
    },
  };
}
const CARTOON_COLLECTIONS_KEY = "yimma_cartoon_collections";
const FAVORITE_STORY_ARCS_KEY = "yimma_favorite_story_arcs";
const ADVANCED_TOOLS_DISCOVERED_KEY = "yimma_drawing_advanced_tools_discovered";
const MAGIC_SERVER_URL_OVERRIDE_KEY = "yimma_magic_server_url_override";
const MAX_CARTOON_COLLECTIONS = 24;
const MAX_FAVORITE_STORY_ARCS = 12;
const MAX_STORED_STROKES_PER_PIECE = 36;
const MAX_STORED_POINTS_PER_STROKE = 80;
const CANVAS_BG = "#FFFFFF";
const ERASER_WIDTH_BONUS = 12;
type Brush = "s" | "m" | "l";
type StrokeMode = "shape" | "detail" | "paint";
type MagicMoveChoice = "wave" | "jump" | "float";
type MagicFeelChoice = "happy" | "calm" | "sleepy";
type MagicNextChoice = "friend" | "home" | "sky";
type MagicActionSelection = {
  move: MagicMoveChoice;
  feel: MagicFeelChoice;
  next: MagicNextChoice;
};
type MagicDevelopmentStage =
  | "wake_up"
  | "come_alive"
  | "story_begins"
  | "speech_support";
type MagicDevelopmentFlow = {
  intent: string;
  stages: MagicDevelopmentStage[];
  speechSupports: string[];
};
type DrawingEssenceProfile = {
  layout: "top" | "center" | "bottom";
  silhouette: "tall" | "wide" | "balanced";
  energy: "gentle" | "active";
  complexity: "simple" | "detailed";
  strokeCount: number;
};

type MagicWorldFamily =
  | "sky_world"
  | "nature_world"
  | "home_world"
  | "character_world"
  | "feeling_world"
  | "imagination_world"
  | "water_world"
  | "space_world"
  | "play_world";

type MagicVisualTemplate =
  | "sky_drift"
  | "rainbow_day"
  | "sun_bloom"
  | "nature_sway"
  | "rooted_sway"
  | "cozy_home"
  | "close_character"
  | "feeling_glow"
  | "imagination_spark"
  | "active_imagination";
type Point = { x: number; y: number };

type Stroke = {
  id: string;
  color: string;
  width: number;
  strokeMode?: StrokeMode;
  points: Point[];
  path: Array<[number, number]>;
};

type ActiveStrokePreview = {
  id: string;
  d: string;
  color: string;
  width: number;
};

function strokePathMode(mode?: StrokeMode): "smooth" | "raw" {
  return mode === "detail" ? "raw" : "smooth";
}

type ColorKey = "ink" | "sky" | "sun" | "grass" | "pink";

type SavedStoryFlow = {
  pieceId: string;
  subjectLabel: string;
  subjectLocked: boolean;
  title: string;
  collectionId?: string;
};

type SavePieceResult = {
  piece: PersistedPiece;
  collectionId: string;
};

type Mood = "calm" | "happy" | "brave" | "curious" | "sleepy";
type Theme = "friendship" | "school" | "feelings" | "bedtime" | "sharing";
type MotionStyle = "gentle" | "bounce" | "drift" | "hero" | "sleepy";

type DrawingProfileSummary = {
  favoriteTopic?: string;
  motivator?: string;
  calmingSupport?: string;
  communicationMode?: string;
  usesVisualSupports?: boolean;
  fewerWords?: boolean;
  kidCanvasMode?: boolean;
  toddlerCanvasMode?: boolean;
  blankCanvasMode?: boolean;
  toolbarAlignment?: "left" | "center" | "right";
  teachingStrictness?: "more_concrete" | "balanced" | "more_natural";
  magicPlaybackStyle?: "more_story" | "more_calming" | "more_teaching" | "less_words";
};

type MagicCompareStyle = "more_story" | "more_calming" | "less_words";

type StorySceneCompletion = {
  elements: string[];
  worldTag?: string;
  feelingLine?: string;
  storyLine?: string;
};

type WorldStoryboardBeat = {
  title: string;
  text: string;
  motion?: string;
  supports?: string[];
  worldTag?: string;
};

function normalizeMood(value: unknown): Mood | undefined {
  const v = String(value || "").trim().toLowerCase();
  return v === "calm" || v === "happy" || v === "brave" || v === "curious" || v === "sleepy"
    ? (v as Mood)
    : undefined;
}

function normalizeTheme(value: unknown): Theme | undefined {
  const v = String(value || "").trim().toLowerCase();
  return v === "friendship" || v === "school" || v === "feelings" || v === "bedtime" || v === "sharing"
    ? (v as Theme)
    : undefined;
}

function normalizeMotionStyle(value: unknown): MotionStyle | undefined {
  const v = String(value || "").trim().toLowerCase();
  return v === "gentle" || v === "bounce" || v === "drift" || v === "hero" || v === "sleepy"
    ? (v as MotionStyle)
    : undefined;
}

type StorySeedPlan = {
  kidName?: string;
  subjectLabel?: string;
  recognizedSubjects?: string[];
  objectIntent?: DrawingObjectIntentOverlay | null;
  mood: Mood;
  theme: Theme;
  motionStyle: MotionStyle;
  magicChoices?: MagicActionSelection;
  communicationPrompt?: string;
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  drawingEssence?: DrawingEssenceProfile;
  sceneCompletion?: StorySceneCompletion;
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle: MotionStyle;
  }>;
  updatedAt: number;
};

type CartoonCollectionRecord = {
  id: string;
  title: string;
  subtitle?: string;
  createdAt: number;
  updatedAt: number;
  source: "drawing";
  storySeedPlan?: StorySeedPlan;
  pieces: Array<{
    id: string;
    title: string;
    subtitle?: string;
    prompt?: string;
    imageUri?: string;
    subjectLabel?: string;
    subjectGuess?: string;
    subjectConfidence?: number;
    strokes?: Array<{
      id: string;
      color: string;
      width: number;
      path: Array<[number, number]>;
    }>;
    miniStrokes?: Array<{
      color: string;
      path: Array<[number, number]>;
    }>;
    raw?: any;
  }>;
};

type FavoriteStoryArcRecord = {
  id: string;
  title: string;
  savedAt: number;
  movie: MiniMovie;
  storySeedPlan?: StorySeedPlan | null;
};

type UpsertCartoonOptions = {
  adaptiveHint?: AdaptiveStoryHint | null;
  storySeedPlan?: StorySeedPlan | null;
  route?: {
    mode?: string;
    theme?: string;
    storySeed?: string;
    sceneId?: string;
    actors?: string[];
    vibe?: string;
    meta?: any;
    serverMode?:
      | "calm"
      | "focus"
      | "dream"
      | "mystery"
      | "happy"
      | "bounce"
      | "sparkle";
  } | null;
};

const COLORS: Record<ColorKey, string> = {
  ink: "#111827",
  sky: "#2563EB",
  sun: "#F59E0B",
  grass: "#10B981",
  pink: "#EC4899",
};

function brushPx(b: Brush) {
  return b === "s" ? 8 : b === "m" ? 14 : 20;
}

function strokeModePx(mode: StrokeMode, brush: Brush) {
  if (mode === "paint") return brush === "s" ? 10 : brush === "m" ? 14 : 18;
  if (mode === "detail") return 7.2;
  return brushPx(brush);
}

function childToolKind(mode: StrokeMode, isEraser: boolean): "marker" | "crayon" | "pencil" | "eraser" {
  if (isEraser) return "eraser";
  if (mode === "detail") return "pencil";
  if (mode === "shape") return "crayon";
  return "marker";
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function pointsToSvgPath(points: Point[], mode: "smooth" | "raw" = "smooth") {
  if (!points.length) return "";
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.01} ${p.y + 0.01}`;
  }

  if (mode === "raw") {
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      d += ` L ${p.x} ${p.y}`;
    }
    return d;
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const n = points[i + 1];
    const mx = (p.x + n.x) / 2;
    const my = (p.y + n.y) / 2;
    d += ` Q ${p.x} ${p.y} ${mx} ${my}`;
  }

  const last = points[points.length - 1];
  d += ` T ${last.x} ${last.y}`;
  return d;
}

function summarizeDrawing(strokes: Stroke[], startedAt: number | null) {
  const strokeCount = strokes.length;
  const pointsCount = strokes.reduce((sum, s) => sum + s.points.length, 0);
  const colorsUsed = Array.from(new Set(strokes.map((s) => s.color)));
  const widthsUsed = Array.from(new Set(strokes.map((s) => s.width)));
  const durationMs = startedAt ? Math.max(0, Date.now() - startedAt) : null;
  return { strokeCount, pointsCount, colorsUsed, widthsUsed, durationMs };
}

function fnv1a32(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMagicRequestId(signature: string) {
  const sig = String(signature || "").trim() || "drawing";
  return `magic_req_${Date.now()}_${fnv1a32(sig).toString(16).padStart(8, "0")}`;
}

function sameNPoint(
  a: [number, number] | undefined,
  b: [number, number] | undefined
) {
  if (!a || !b) return false;
  return a[0] === b[0] && a[1] === b[1];
}

function drawingSignature(base: MiniStroke[]) {
  const MAX_STROKES = 24;
  const MAX_POINTS_PER_STROKE = 18;
  const parts: string[] = [];
  const strokes = base.slice(0, MAX_STROKES);

  for (const s of strokes) {
    const pts = s.path;
    if (!pts || pts.length === 0) continue;

    const step = Math.max(1, Math.floor(pts.length / MAX_POINTS_PER_STROKE));
    const sampled: Array<[number, number]> = [];
    for (let i = 0; i < pts.length; i += step) sampled.push(pts[i]);

    const last = pts[pts.length - 1];
    if (!sameNPoint(sampled[sampled.length - 1], last)) sampled.push(last);

    const q = sampled
      .slice(0, MAX_POINTS_PER_STROKE)
      .map(([x, y]) => `${Math.round(x * 1000)},${Math.round(y * 1000)}`)
      .join(";");

    parts.push(`${(s.color || "").slice(0, 10)}|${q}`);
  }

  const raw = parts.join("||");
  const h = fnv1a32(raw).toString(16).padStart(8, "0");
  return `ds_${h}_${parts.length}`;
}

function cacheKey(kidName: string, sig: string) {
  const k = (kidName || "kid").trim().toLowerCase().slice(0, 24);
  return `yimma:draw:subject:${k}:${sig}`;
}

function shouldUseCachedSubjectForLiveMagic(
  cached: string | null,
  localGuesses: Array<{ label: string; confidence: number }>
) {
  const cachedLabel = normalizeAsyncMagicSubjectLabel(cached);
  if (!cachedLabel) return false;
  const topLabel = normalizeAsyncMagicSubjectLabel(localGuesses[0]?.label);
  if (!topLabel) return false;
  if (topLabel === cachedLabel) return true;
  const topConfidence = Number(localGuesses[0]?.confidence ?? 0);
  if (topConfidence < ASYNC_MAGIC_SUBJECT_CONFIDENCE_MIN) return false;
  return localGuesses.some(
    (guess) => normalizeAsyncMagicSubjectLabel(guess?.label) === cachedLabel
  );
}

async function getCachedSubject(
  kidName: string,
  sig: string
): Promise<string | null> {
  try {
    const v = await AsyncStorage.getItem(cacheKey(kidName, sig));
    if (!v) return null;
    const label = String(v).trim().toLowerCase();
    return label || null;
  } catch {
    return null;
  }
}

async function setCachedSubject(kidName: string, sig: string, label: string) {
  try {
    await AsyncStorage.setItem(
      cacheKey(kidName, sig),
      String(label).trim().toLowerCase()
    );
  } catch {}
}

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function lerpPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

function clampPointToCanvas(p: Point, w: number, h: number): Point {
  return { x: Math.max(0, Math.min(w, p.x)), y: Math.max(0, Math.min(h, p.y)) };
}

function DrawingCanvasSurface({
  height,
  svgPaths,
  activeStrokePreview,
  showEmptyHint,
  emptyHintTitle,
  emptyHintSub,
  showGuides,
  onLayoutCanvas,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
}: {
  height: number;
  svgPaths: Array<{ id: string; d: string; color: string; width: number }>;
  activeStrokePreview: ActiveStrokePreview | null;
  showEmptyHint: boolean;
  emptyHintTitle: string;
  emptyHintSub: string;
  showGuides: boolean;
  onLayoutCanvas: (e: LayoutChangeEvent) => void;
  onStrokeStart: (x: number, y: number) => void;
  onStrokeMove: (x: number, y: number) => void;
  onStrokeEnd: () => void;
}) {
  const strokeStartRef = useRef(onStrokeStart);
  const strokeMoveRef = useRef(onStrokeMove);
  const strokeEndRef = useRef(onStrokeEnd);

  useEffect(() => {
    strokeStartRef.current = onStrokeStart;
    strokeMoveRef.current = onStrokeMove;
    strokeEndRef.current = onStrokeEnd;
  }, [onStrokeEnd, onStrokeMove, onStrokeStart]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          strokeStartRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
        },
        onPanResponderMove: (e) => {
          strokeMoveRef.current(e.nativeEvent.locationX, e.nativeEvent.locationY);
        },
        onPanResponderRelease: () => {
          strokeEndRef.current();
        },
        onPanResponderTerminate: () => {
          strokeEndRef.current();
        },
      }),
    []
  );

  return (
    <View
      style={[styles.canvasTouch, { height }]}
      onLayout={onLayoutCanvas}
      {...panResponder.panHandlers}
    >
      {showGuides ? <View pointerEvents="none" style={styles.canvasGuideFrame} /> : null}
      {showGuides ? <View pointerEvents="none" style={styles.canvasGuideCenter} /> : null}
      <Svg width="100%" height="100%">
        {svgPaths.map((p) => (
          <Path
            key={p.id}
            d={p.d}
            stroke={p.color}
            strokeWidth={p.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
        {activeStrokePreview ? (
          <Path
            d={activeStrokePreview.d}
            stroke={activeStrokePreview.color}
            strokeWidth={activeStrokePreview.width}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : null}
      </Svg>
      {showEmptyHint ? (
        <View pointerEvents="none" style={styles.emptyHint}>
          <Text style={styles.emptyHintTxt}>{emptyHintTitle}</Text>
          <Text style={styles.emptyHintSub}>{emptyHintSub}</Text>
        </View>
      ) : null}
    </View>
  );
}

function resamplePoints(points: Point[], spacingPx: number) {
  if (!points || points.length < 2) return points ?? [];
  const out: Point[] = [points[0]];
  let carry = 0;

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const segLen = dist(p0, p1);
    if (segLen <= 0.0001) continue;

    let d = carry;
    while (d + spacingPx <= segLen) {
      d += spacingPx;
      out.push(lerpPoint(p0, p1, d / segLen));
    }
    carry = segLen - d;
  }

  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > 0.5) out.push(last);
  return out;
}

function chaikinSmooth(points: Point[], iterations = 2) {
  if (!points || points.length < 3) return points ?? [];
  let pts = points.slice();

  for (let it = 0; it < iterations; it++) {
    const next: Point[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      next.push(lerpPoint(p0, p1, 0.25), lerpPoint(p0, p1, 0.75));
    }
    next.push(pts[pts.length - 1]);
    pts = next;
  }

  return pts;
}

function smoothStroke(
  points: Point[],
  canvasW: number,
  canvasH: number,
  options?: {
    extraGentle?: boolean;
    preserveDetail?: boolean;
    toolKind?: "marker" | "crayon" | "pencil" | "eraser";
  }
) {
  if (!points || points.length < 2) return points ?? [];
  if (options?.preserveDetail) {
    return points.map((p) => clampPointToCanvas(p, canvasW, canvasH));
  }
  const toolKind = options?.toolKind || "marker";
  const spacing =
    toolKind === "marker"
      ? options?.extraGentle
        ? 1.15
        : 1.3
      : toolKind === "crayon"
        ? options?.extraGentle
          ? 1.2
          : 1.42
        : options?.extraGentle
          ? 1.3
          : 1.55;
  const resampled = resamplePoints(points, spacing);
  const smoothed = chaikinSmooth(
    resampled,
    toolKind === "marker"
      ? options?.extraGentle
        ? 5
        : 4
      : toolKind === "crayon"
        ? options?.extraGentle
          ? 4
          : 3
        : options?.extraGentle
          ? 3
          : 2
  );
  return smoothed.map((p) => clampPointToCanvas(p, canvasW, canvasH));
}

function interpolateStrokePoints(
  from: Point,
  to: Point,
  maxSegmentLength: number
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!Number.isFinite(distance) || distance <= 0) return [to];
  const segmentLength = Math.max(1.5, maxSegmentLength);
  const segments = Math.max(1, Math.ceil(distance / segmentLength));
  const points: Point[] = [];
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    points.push({
      x: from.x + dx * t,
      y: from.y + dy * t,
    });
  }
  return points;
}

function pointsToNormalizedPath(
  points: Point[],
  canvasW: number,
  canvasH: number
): Array<[number, number]> {
  return points.map((p) => [clamp01(p.x / canvasW), clamp01(p.y / canvasH)]);
}

function simplifyNormalizedPath(
  path: Array<[number, number]>,
  options?: { minGap?: number; maxPoints?: number }
): Array<[number, number]> {
  const source = Array.isArray(path) ? path : [];
  if (source.length <= 2) return source;
  const minGap = Math.max(0.002, Number(options?.minGap) || 0.008);
  const maxPoints = Math.max(16, Number(options?.maxPoints) || 84);
  const simplified: Array<[number, number]> = [source[0]];
  for (let i = 1; i < source.length - 1; i++) {
    const prev = simplified[simplified.length - 1];
    const next = source[i];
    const dx = (next?.[0] || 0) - (prev?.[0] || 0);
    const dy = (next?.[1] || 0) - (prev?.[1] || 0);
    if (Math.hypot(dx, dy) >= minGap) {
      simplified.push(next);
    }
  }
  simplified.push(source[source.length - 1]);
  if (simplified.length <= maxPoints) return simplified;
  const step = Math.max(1, Math.ceil(simplified.length / maxPoints));
  const compact: Array<[number, number]> = [];
  for (let i = 0; i < simplified.length; i += step) compact.push(simplified[i]);
  const last = simplified[simplified.length - 1];
  const tail = compact[compact.length - 1];
  if (!tail || tail[0] !== last[0] || tail[1] !== last[1]) compact.push(last);
  return compact;
}

function miniStrokePathToSvgPath(
  stroke: { path: Array<[number, number]> },
  mode: "smooth" | "raw" = "raw",
  viewSize = 1000
) {
  const points = (stroke.path || []).map(([x, y]) => ({
    x: clamp01(Number(x) || 0) * viewSize,
    y: clamp01(Number(y) || 0) * viewSize,
  }));
  return pointsToSvgPath(points, mode);
}

function buildDrawingImagePayload(
  strokes: Array<{ color: string; width: number; path: Array<[number, number]> }>
) {
  if (!Array.isArray(strokes) || !strokes.length) return null;

  const viewSize = 1000;
  const paths = strokes
    .map((stroke, index) => {
      const d = miniStrokePathToSvgPath(stroke, "raw", viewSize);
      if (!d) return "";
      const width = Math.max(1, (Number(stroke.width) || 2) * 10);
      const color = String(stroke.color || "#111111").replace(/"/g, "");
      return `<path id="stroke_${index}" d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none" />`;
    })
    .filter(Boolean)
    .join("");

  if (!paths) return null;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${viewSize}" height="${viewSize}" viewBox="0 0 ${viewSize} ${viewSize}"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff" />${paths}</svg>`;
  const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

  return {
    uri,
    mimeType: "image/svg+xml" as const,
    width: viewSize,
    height: viewSize,
  };
}

function toSubjectLabel(s: string | null | undefined): SubjectLabel {
  const v = String(s || "").toLowerCase().trim();
  if (v === "house") return "house";
  if (v === "person" || v === "face") return "person";
  if (v === "car") return "car";
  if (v === "bird") return "bird";
  if (v === "plane") return "plane";
  if (v === "fish") return "fish";
  if (v === "rocket") return "rocket";
  if (v === "abstract_magic" || v === "magic" || v === "abstract") return "abstract_magic";
  if (v === "flower") return "flower";
  if (v === "tree") return "tree";
  if (v === "cloud") return "cloud";
  if (v === "waves") return "waves";
  if (v === "balloon") return "balloon";
  if (v === "star") return "star";
  if (v === "sun") return "sun";
  if (v === "ball") return "ball";
  if (v === "dog") return "dog";
  if (v === "cat") return "cat";
  if (v === "moon") return "moon";
  if (v === "boat") return "boat";
  if (v === "heart") return "heart";
  if (v === "butterfly") return "butterfly";
  if (v === "rainbow") return "rainbow";
  return "unknown";
}

function subjectDisplay(subject: string): string {
  const clean = String(subject || "").trim();
  if (!clean || clean === "unknown") return "Drawing";
  if (clean === "abstract_magic") return "Magic Shapes";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function mapRouteThemeToTheme(value: string | undefined): Theme {
  const v = String(value || "").toLowerCase();
  if (v === "friendship") return "friendship";
  if (v === "school") return "school";
  if (v === "bedtime") return "bedtime";
  if (v === "sharing") return "sharing";
  return "feelings";
}

function mapRouteVibeToMood(value: string | undefined): Mood {
  const v = String(value || "").toLowerCase();
  if (v === "soft") return "calm";
  if (v === "hero") return "brave";
  if (v === "playful") return "happy";
  if (v === "curious") return "curious";
  return "calm";
}

function mapRouteToMotionStyle(route: UpsertCartoonOptions["route"]): MotionStyle {
  const vibe = String(route?.vibe || "").toLowerCase();
  const serverMode = String(route?.serverMode || "").toLowerCase();

  if (vibe === "hero") return "hero";
  if (vibe === "playful" || serverMode === "bounce" || serverMode === "happy") {
    return "bounce";
  }
  if (
    vibe === "curious" ||
    serverMode === "dream" ||
    serverMode === "sparkle"
  ) {
    return "drift";
  }
  if (serverMode === "calm") return "sleepy";
  return "gentle";
}

function mapSceneIdToSetting(sceneId: string | undefined, subject: string): string {
  const s = String(sceneId || "").toLowerCase();
  const sub = String(subject || "").toLowerCase();

  if (s.includes("bath") || s.includes("sink") || s.includes("mirror")) {
    return "bathroom";
  }
  if (s.includes("bed") || s.includes("sleep")) return "bedtime_room";
  if (s.includes("class") || s.includes("school")) return "classroom";
  if (s.includes("kitchen") || s.includes("table")) return "kitchen";
  if (s.includes("park")) return "park";
  if (s.includes("sky") || s.includes("outdoor")) return "outdoor_sky";
  if (s.includes("calm")) return "calm_space";

  if (
    sub === "tree" ||
    sub === "flower" ||
    sub === "butterfly" ||
    sub === "rainbow" ||
    sub === "dog"
  ) {
    return "park";
  }
  if (
    sub === "cloud" ||
    sub === "sun" ||
    sub === "star" ||
    sub === "balloon"
  ) {
    return "outdoor_sky";
  }
  if (sub === "bird") return "outdoor_sky";
  if (sub === "fish" || sub === "boat") return "waterfront";
  if (sub === "ball") return "playground";
  if (sub === "cat") return "home";
  if (sub === "book") return "classroom";
  if (sub === "moon") return "bedtime_room";
  if (sub === "house") return "home";
  if (sub === "person") return "playground";
  if (sub === "heart") return "bedroom";

  return "calm_space";
}

function buildSubjectStoryBlueprint(subject: string) {
  const clean = String(subject || "").trim().toLowerCase();
  if (clean === "rainbow") {
    return {
      opening: "A rainbow stretches across the sky on a happy, beautiful day.",
      intro:
        "This drawing becomes a rainbow-day story. The rainbow stays central while the sun warms the sky and home feels close, safe, and bright.",
      scene:
        "The rainbow shines above the day while the sun glows and a little house rests below.",
      prompt:
        "Build a child-safe happy-day story around the rainbow. Keep the original drawing central and add a warm sun, a gentle home, and a beautiful sky around it.",
    };
  }
  if (clean === "cloud") {
    return {
      opening: "A cloud drifts in and notices the sky around it.",
      intro:
        "This drawing becomes a sky story. The cloud stays central, moves gently, and helps the child imagine weather, feelings, and what comes next.",
      scene: "The cloud drifts across the sky and notices what is below.",
      prompt:
        "Build a child-safe sky story around the cloud. Keep the original drawing central, visible, and gently alive.",
    };
  }
  if (clean === "sun") {
    return {
      opening: "A sun wakes the sky with one warm glow.",
      intro:
        "This drawing becomes a bright sky story. The sun stays central and helps the scene feel warm, hopeful, and easy to talk about.",
      scene: "The sun shines over the picture and brightens the world around it.",
      prompt:
        "Build a child-safe story around the sun. Keep the original drawing central and let the light gently shape the scene.",
    };
  }
  if (clean === "tree") {
    return {
      opening: "A tree stands still, then starts to sway.",
      intro:
        "This drawing becomes a nature story. The tree stays central and helps the child imagine place, weather, and who might come near it.",
      scene: "The tree sways softly and makes space for the story to grow around it.",
      prompt:
        "Build a child-safe nature story around the tree. Keep the original drawing visible and let the tree stay central.",
    };
  }
  if (clean === "person") {
    return {
      opening: "A person steps into the picture and looks around.",
      intro:
        "This drawing becomes a character story. The person stays central and the scene supports expression, feeling, and action.",
      scene: "The person notices the world around them and gets ready for the next part.",
      prompt:
        "Build a child-safe story around the person. Keep the original drawing central and make the action easy to follow.",
    };
  }
  if (clean === "house") {
    return {
      opening: "A house glows softly and feels ready to welcome someone in.",
      intro:
        "This drawing becomes a home story. The house stays central and helps the scene feel safe, warm, and familiar.",
      scene: "The house glows softly and opens the story around home and belonging.",
      prompt:
        "Build a child-safe story around the house. Keep the original drawing central and make the setting feel safe and clear.",
    };
  }
  if (clean === "bird") {
    return {
      opening: "A bird flutters into the picture and finds the sky around it.",
      intro:
        "This drawing becomes a bird story. The bird stays central while the sky opens gently around it.",
      scene: "The bird glides softly and notices the air, the breeze, and a safe place nearby.",
      prompt:
        "Build a child-safe sky story around the bird. Keep the original drawing central and easy to follow.",
    };
  }
  if (clean === "fish") {
    return {
      opening: "A fish swims into a calm water world.",
      intro:
        "This drawing becomes an underwater story. The fish stays central while soft water and light move around it.",
      scene: "The fish swims gently while bubbles and water life begin to show nearby.",
      prompt:
        "Build a child-safe water story around the fish. Keep the original drawing central and calm.",
    };
  }
  if (clean === "star") {
    return {
      opening: "A star twinkles softly in the sky.",
      intro:
        "This drawing becomes a little night-sky story. The star stays central and helps the scene feel dreamy and safe.",
      scene: "The star glows softly while the sky around it becomes calm and magical.",
      prompt:
        "Build a child-safe night-sky story around the star. Keep the original drawing central and gently shining.",
    };
  }
  if (clean === "ball") {
    return {
      opening: "A ball rolls into a playful little world.",
      intro:
        "This drawing becomes a play story. The ball stays central while a simple, happy play space grows around it.",
      scene: "The ball rolls, bounces gently, and invites the next part of play.",
      prompt:
        "Build a child-safe play story around the ball. Keep the original drawing central and use simple, calm motion.",
    };
  }
  if (clean === "dog") {
    return {
      opening: "A dog steps into the picture with a friendly tail and a curious look.",
      intro:
        "This drawing becomes a dog story. The dog stays central while a safe outdoor place opens around it.",
      scene: "The dog notices the world, moves gently, and brings a friendly playful feeling to the story.",
      prompt:
        "Build a child-safe dog story around the drawing. Keep the original dog central and make the scene calm, friendly, and easy to follow.",
    };
  }
  if (clean === "cat") {
    return {
      opening: "A cat appears quietly and looks around.",
      intro:
        "This drawing becomes a cat story. The cat stays central while a cozy little world opens around it.",
      scene: "The cat stretches, pauses, and makes the place feel soft and calm.",
      prompt:
        "Build a child-safe cat story around the drawing. Keep the original cat central and make the scene feel cozy and gentle.",
    };
  }
  if (clean === "moon") {
    return {
      opening: "The moon rises softly into the sky.",
      intro:
        "This drawing becomes a sleepy night story. The moon stays central and helps the whole scene feel calm and dreamy.",
      scene: "The moon glows softly while stars and night clouds begin to show nearby.",
      prompt:
        "Build a child-safe moon story around the drawing. Keep the original moon central and make the night feel calm and safe.",
    };
  }
  if (clean === "boat") {
    return {
      opening: "A boat floats into a calm water story.",
      intro:
        "This drawing becomes a boat story. The boat stays central while gentle water and breeze help the world open around it.",
      scene: "The boat glides softly while water and shore begin to appear nearby.",
      prompt:
        "Build a child-safe boat story around the drawing. Keep the original boat central and make the motion gentle and calm.",
    };
  }
  return {
    opening: `${subjectDisplay(clean || "drawing")} appears and begins a little story.`,
    intro:
      "This drawing becomes a story world. Yimma keeps the original drawing central and helps the child imagine what it is, how it feels, and what happens next.",
    scene: `${subjectDisplay(clean || "drawing")} stays at the center while the story begins to form around it.`,
    prompt:
      "Build a child-safe story around the drawing. Keep the original drawing visible, central, and easy for a child to understand.",
  };
}

function buildSubjectMagicStorySteps(subject: string): [string, string, string] | null {
  const clean = String(subject || "").trim().toLowerCase();
  if (clean === "rainbow") {
    return [
      "A rainbow shines across the sky.",
      "The sun warms the day and a little house rests below.",
      "It is a happy, beautiful day with a beautiful rainbow.",
    ];
  }
  if (clean === "cloud") {
    return [
      "A cloud drifts into the sky.",
      "The breeze moves softly around the cloud.",
      "The sky feels calm and ready for more story.",
    ];
  }
  if (clean === "sun") {
    return [
      "The sun wakes the sky.",
      "Warm light spreads across the picture.",
      "The whole day feels bright and happy.",
    ];
  }
  if (clean === "tree") {
    return [
      "A tree stands tall in the picture.",
      "Leaves sway while the ground stays calm below.",
      "The story grows gently around the tree.",
    ];
  }
  return null;
}

function buildStoryAssetLabel(subjectLabel: string, title: string) {
  const cleanSubject = String(subjectLabel || "unknown").trim().toLowerCase();
  const cleanTitle = String(title || "drawing").trim();

  if (cleanSubject && cleanSubject !== "unknown") {
    return `${cleanTitle} is ready to become a ${cleanSubject} story asset.`;
  }

  return `${cleanTitle} is ready to become a story asset in the cartoon flow.`;
}

function buildAdaptiveStoryHintText(adaptiveHint: AdaptiveStoryHint | null) {
  if (!adaptiveHint) {
    return "Yimma will start learning what story directions feel best.";
  }

  return adaptiveHint.nextHint;
}

function normalizeList(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return values
    .map((value) => String(value || "").trim())
    .filter(Boolean);
}

function buildDrawingProfileSummary(
  profile: YimmaChildProfile | null
): DrawingProfileSummary | null {
  if (!profile) return null;

  const favoriteTopics = normalizeList(profile.motivationProfile?.favoriteTopics);
  const motivators = normalizeList(profile.motivationProfile?.motivators);
  const calmingSupports = normalizeList(profile.regulationProfile?.calmingSupports);
  const modes = normalizeList(profile.communicationPreferences?.primaryModes);

  return {
    favoriteTopic: favoriteTopics[0],
    motivator: motivators[0],
    calmingSupport: calmingSupports[0],
    communicationMode: modes[0],
    usesVisualSupports: Boolean(profile.communicationPreferences?.usesVisualSupports),
    fewerWords: Boolean(profile.learningProfile?.companionAdaptation?.fewerWords),
    kidCanvasMode:
      profile.learningProfile?.companionAdaptation?.kidCanvasMode !== false,
    toddlerCanvasMode: Boolean(
      profile.learningProfile?.companionAdaptation?.toddlerCanvasMode
    ),
    blankCanvasMode: Boolean(
      profile.learningProfile?.companionAdaptation?.blankCanvasMode
    ),
    toolbarAlignment:
      profile.learningProfile?.companionAdaptation?.toolbarAlignment === "left" ||
      profile.learningProfile?.companionAdaptation?.toolbarAlignment === "right"
        ? profile.learningProfile.companionAdaptation.toolbarAlignment
        : "center",
    teachingStrictness:
      profile.learningProfile?.companionAdaptation?.teachingStrictness || "balanced",
    magicPlaybackStyle:
      profile.learningProfile?.companionAdaptation?.magicPlaybackStyle || "more_story",
  };
}

function buildActiveMagicProfileSummary(
  drawingProfileSummary: DrawingProfileSummary | null,
  caregiverPreviewStyle: MagicCompareStyle | null
): DrawingProfileSummary | null {
  if (!drawingProfileSummary) {
    return caregiverPreviewStyle
      ? ({ magicPlaybackStyle: caregiverPreviewStyle } as DrawingProfileSummary)
      : null;
  }
  if (!caregiverPreviewStyle) return drawingProfileSummary;
  return {
    ...drawingProfileSummary,
    magicPlaybackStyle: caregiverPreviewStyle,
  };
}

function getAdaptiveSuggestedSkillName(
  adaptiveHint: AdaptiveStoryHint | null | undefined
): string {
  if (!adaptiveHint || typeof adaptiveHint !== "object") return "";
  const value = (adaptiveHint as { suggestedSkillName?: unknown }).suggestedSkillName;
  return typeof value === "string" ? value.trim() : "";
}

function getRouteStorySeed(
  route: UpsertCartoonOptions["route"] | null | undefined
): string {
  if (!route || typeof route !== "object") return "";
  const value = (route as { storySeed?: unknown }).storySeed;
  return typeof value === "string" ? value.trim() : "";
}

function sampleNormalizedPath(
  path: Array<[number, number]>,
  maxPoints = MAX_STORED_POINTS_PER_STROKE
): Array<[number, number]> {
  if (!Array.isArray(path) || path.length <= 0) return [];
  if (path.length <= maxPoints) {
    return path.map(([x, y]) => [clamp01(x), clamp01(y)]);
  }

  const step = Math.max(1, Math.ceil(path.length / maxPoints));
  const sampled: Array<[number, number]> = [];

  for (let i = 0; i < path.length; i += step) {
    const point = path[i];
    if (!point) continue;
    sampled.push([clamp01(point[0]), clamp01(point[1])]);
  }

  const last = path[path.length - 1];
  if (!sameNPoint(sampled[sampled.length - 1], last)) {
    sampled.push([clamp01(last[0]), clamp01(last[1])]);
  }

  return sampled.slice(0, maxPoints);
}

function compactStoredStrokes(
  strokes: Array<{
    id?: string;
    color?: string;
    width?: number;
    path?: Array<[number, number]>;
  }>
) {
  return (Array.isArray(strokes) ? strokes : [])
    .slice(0, MAX_STORED_STROKES_PER_PIECE)
    .map((stroke, index) => ({
      id: String(stroke?.id || `s_${index}`),
      color: String(stroke?.color || "#111827"),
      width: Number(stroke?.width || 8),
      path: sampleNormalizedPath(Array.isArray(stroke?.path) ? stroke.path : []),
    }))
    .filter((stroke) => stroke.path.length >= 1);
}

function compactStoredMiniStrokes(
  strokes: Array<{
    color?: string;
    path?: Array<[number, number]>;
  }>
): MiniStroke[] {
  return (Array.isArray(strokes) ? strokes : [])
    .slice(0, MAX_STORED_STROKES_PER_PIECE)
    .map((stroke) => ({
      color: String(stroke?.color || "#111827"),
      path: sampleNormalizedPath(Array.isArray(stroke?.path) ? stroke.path : []),
    }))
    .filter((stroke) => stroke.path.length >= 1);
}

function buildSceneBackdropFromOfflineMovie(movie?: MiniMovie): MiniStroke[] {
  const lastFrame = Array.isArray(movie?.frames)
    ? [...movie.frames].reverse().find((frame) => Array.isArray(frame))
    : null;
  const frame = Array.isArray(lastFrame) ? (lastFrame as MiniStroke[]) : [];
  return frame.slice(0, 24).map((stroke) => ({
    color: stroke.color,
    path: stroke.path,
    opacity: 0.9,
    w: stroke.w,
  }));
}

function buildBackdropShift(
  idx: number,
  playbackStyle: DrawingProfileSummary["magicPlaybackStyle"]
) {
  const base =
    idx === 0
      ? { x: -10, y: -6 }
      : idx === 1
        ? { x: 0, y: 2 }
        : idx === 2
          ? { x: 10, y: 6 }
          : { x: 4, y: 0 };

  if (playbackStyle === "more_calming") {
    return {
      x: Math.round(base.x * 0.25),
      y: Math.round(base.y * 0.2),
    };
  }

  if (playbackStyle === "more_teaching") {
    return {
      x: Math.round(base.x * 0.7),
      y: Math.round(base.y * 0.7),
    };
  }

  return base;
}

function buildSafeBranchChoices(
  profileSummary?: DrawingProfileSummary | null
): MiniBranchChoice[] {
  const calming = profileSummary?.calmingSupport
    ? `Use ${profileSummary.calmingSupport} in the story.`
    : "Take one calm breath in the story.";
  return [
    {
      id: "helper",
      label: "A helper joins",
      text: "A helper comes close and stays gentle.",
      icon: "helper",
      motion: "wave",
    },
    {
      id: "calm_place",
      label: "A calm place",
      text: calming,
      icon: "blanket",
      motion: "breathe",
    },
    {
      id: "brave_next",
      label: "One brave next step",
      text: "The story tries one small next step.",
      icon: "heart",
      motion: "step",
    },
  ];
}

async function loadFavoriteStoryArcs(): Promise<FavoriteStoryArcRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(FAVORITE_STORY_ARCS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return (Array.isArray(parsed) ? parsed : [])
      .filter((item) => item && item.movie && Array.isArray(item.movie.frames))
      .map((item) => ({
        ...item,
        storySeedPlan: item?.storySeedPlan || null,
      }))
      .slice(0, MAX_FAVORITE_STORY_ARCS);
  } catch {
    return [];
  }
}

async function saveFavoriteStoryArc(record: FavoriteStoryArcRecord) {
  const existing = await loadFavoriteStoryArcs();
  const next = [record, ...existing.filter((item) => item.id !== record.id)]
    .sort((a, b) => Number(b.savedAt || 0) - Number(a.savedAt || 0))
    .slice(0, MAX_FAVORITE_STORY_ARCS);
  await AsyncStorage.setItem(FAVORITE_STORY_ARCS_KEY, JSON.stringify(next));
  return next;
}

function sanitizeCartoonCollectionRecord(record: CartoonCollectionRecord) {
  const pieces = (Array.isArray(record.pieces) ? record.pieces : []).map((piece) => {
    const compactStrokes = compactStoredStrokes(
      Array.isArray(piece?.strokes) ? piece.strokes : []
    );
    const compactMiniStrokes = compactStoredMiniStrokes(
      Array.isArray(piece?.miniStrokes) ? piece.miniStrokes : compactStrokes
    );

    const raw = piece?.raw || {};

    return {
      id: String(piece?.id || ""),
      title: String(piece?.title || "Drawing"),
      subtitle:
        typeof piece?.subtitle === "string" ? piece.subtitle : undefined,
      prompt: typeof piece?.prompt === "string" ? piece.prompt : undefined,
      imageUri:
        typeof piece?.imageUri === "string" ? piece.imageUri : undefined,
      subjectLabel:
        typeof piece?.subjectLabel === "string" ? piece.subjectLabel : undefined,
      subjectGuess:
        typeof piece?.subjectGuess === "string" ? piece.subjectGuess : undefined,
      subjectConfidence: Number(piece?.subjectConfidence || 0),
      strokes: compactStrokes,
      miniStrokes: compactMiniStrokes,
      raw: {
        id: String(raw?.id || piece?.id || ""),
        title: String(raw?.title || piece?.title || "Drawing"),
        subtitle:
          typeof raw?.subtitle === "string" ? raw.subtitle : undefined,
        prompt: typeof raw?.prompt === "string" ? raw.prompt : undefined,
        storyLine:
          typeof raw?.storyLine === "string" ? raw.storyLine : undefined,
        sceneText:
          typeof raw?.sceneText === "string" ? raw.sceneText : undefined,
        sceneCaption:
          typeof raw?.sceneCaption === "string" ? raw.sceneCaption : undefined,
        sceneRole:
          typeof raw?.sceneRole === "string" ? raw.sceneRole : undefined,
        setting: typeof raw?.setting === "string" ? raw.setting : undefined,
        goal: typeof raw?.goal === "string" ? raw.goal : undefined,
        motionStyle:
          typeof raw?.motionStyle === "string" ? raw.motionStyle : undefined,
        mood: typeof raw?.mood === "string" ? raw.mood : undefined,
        theme: typeof raw?.theme === "string" ? raw.theme : undefined,
        sceneSubject:
          typeof raw?.sceneSubject === "string" ? raw.sceneSubject : undefined,
        interpretedSubject:
          typeof raw?.interpretedSubject === "string"
            ? raw.interpretedSubject
            : undefined,
        interpretedMeaningTags: Array.isArray(raw?.interpretedMeaningTags)
          ? raw.interpretedMeaningTags
              .filter((item: unknown) => typeof item === "string")
              .slice(0, 8)
          : [],
        interpretedMissionExplanation:
          typeof raw?.interpretedMissionExplanation === "string"
            ? raw.interpretedMissionExplanation
            : undefined,
        interpretedMissionRelevance:
          typeof raw?.interpretedMissionRelevance === "string"
            ? raw.interpretedMissionRelevance
            : undefined,
        storyAssetLabel:
          typeof raw?.storyAssetLabel === "string"
            ? raw.storyAssetLabel
            : undefined,
      },
    };
  });

  return {
    id: String(record.id || ""),
    title: String(record.title || "My Story"),
    subtitle: typeof record.subtitle === "string" ? record.subtitle : undefined,
    createdAt: Number(record.createdAt || Date.now()),
    updatedAt: Number(record.updatedAt || Date.now()),
    source: "drawing" as const,
    storySeedPlan: record.storySeedPlan,
    pieces,
  };
}

function buildSubjectVisualProfile(subject: string, drawingEssence?: DrawingEssenceProfile) {
  const clean = String(subject || "").trim().toLowerCase();
  if (!clean || clean === "unknown" || clean === "drawing" || clean === "scribble") {
    return {
      family: "imagination_world" as MagicWorldFamily,
      accent: drawingEssence?.energy === "active" ? "soft_sparkles" : "dream_mist",
      template:
        drawingEssence?.energy === "active"
          ? ("active_imagination" as MagicVisualTemplate)
          : ("active_imagination" as MagicVisualTemplate),
    };
  }
  if (clean === "cloud" || clean === "balloon" || clean === "star" || clean === "sun" || clean === "rainbow") {
    return {
      family: "sky_world" as MagicWorldFamily,
      accent:
        clean === "sun"
          ? "sun_rays"
          : clean === "cloud"
            ? "breeze_lines"
            : clean === "rainbow"
              ? "color_arc"
              : "sky_sparkles",
      template:
        clean === "sun"
          ? ("sun_bloom" as MagicVisualTemplate)
          : clean === "rainbow"
            ? ("rainbow_day" as MagicVisualTemplate)
          : ("sky_drift" as MagicVisualTemplate),
    };
  }
  if (clean === "bird") {
    return {
      family: "sky_world" as MagicWorldFamily,
      accent: "sky_sparkles",
      template: "sky_drift" as MagicVisualTemplate,
    };
  }
  if (clean === "fish") {
    return {
      family: "water_world" as MagicWorldFamily,
      accent: "soft_sparkles",
      template: "active_imagination" as MagicVisualTemplate,
    };
  }
  if (clean === "ball") {
    return {
      family: "play_world" as MagicWorldFamily,
      accent: "sky_sparkles",
      template: "active_imagination" as MagicVisualTemplate,
    };
  }
  if (clean === "dog") {
    return {
      family: "nature_world" as MagicWorldFamily,
      accent: "leaf_drift",
      template: "nature_sway" as MagicVisualTemplate,
    };
  }
  if (clean === "cat") {
    return {
      family: "home_world" as MagicWorldFamily,
      accent: "home_glow",
      template: "cozy_home" as MagicVisualTemplate,
    };
  }
  if (clean === "moon") {
    return {
      family: "space_world" as MagicWorldFamily,
      accent: "soft_sparkles",
      template: "imagination_spark" as MagicVisualTemplate,
    };
  }
  if (clean === "boat") {
    return {
      family: "water_world" as MagicWorldFamily,
      accent: "breeze_lines",
      template: "active_imagination" as MagicVisualTemplate,
    };
  }
  if (clean === "tree" || clean === "flower" || clean === "butterfly") {
    return {
      family: "nature_world" as MagicWorldFamily,
      accent:
        clean === "tree"
          ? "leaf_drift"
          : clean === "flower"
            ? "petal_drift"
            : "butterfly_loop",
      template:
        clean === "tree"
          ? ("rooted_sway" as MagicVisualTemplate)
          : ("nature_sway" as MagicVisualTemplate),
    };
  }
  if (clean === "house" || clean === "castle") {
    return { family: "home_world" as MagicWorldFamily, accent: "home_glow", template: "cozy_home" as MagicVisualTemplate };
  }
  if (clean === "person" || clean === "face" || clean === "friend") {
    return { family: "character_world" as MagicWorldFamily, accent: "friend_steps", template: "close_character" as MagicVisualTemplate };
  }
  if (clean === "heart") {
    return { family: "feeling_world" as MagicWorldFamily, accent: "heart_glow", template: "feeling_glow" as MagicVisualTemplate };
  }
  if (drawingEssence?.layout === "top" || drawingEssence?.silhouette === "wide") {
    return {
      family: "sky_world" as MagicWorldFamily,
      accent: drawingEssence.energy === "active" ? "sky_sparkles" : "breeze_lines",
      template: "sky_drift" as MagicVisualTemplate,
    };
  }
  if (drawingEssence?.layout === "bottom" || drawingEssence?.silhouette === "tall") {
    return {
      family: "nature_world" as MagicWorldFamily,
      accent: drawingEssence.complexity === "detailed" ? "leaf_drift" : "petal_drift",
      template: drawingEssence.silhouette === "tall" ? ("rooted_sway" as MagicVisualTemplate) : ("nature_sway" as MagicVisualTemplate),
    };
  }
  if (drawingEssence?.complexity === "detailed") {
    return {
      family: "character_world" as MagicWorldFamily,
      accent: "friend_steps",
      template: "close_character" as MagicVisualTemplate,
    };
  }
  if (drawingEssence?.energy === "active") {
    return {
      family: "imagination_world" as MagicWorldFamily,
      accent: "soft_sparkles",
      template: "active_imagination" as MagicVisualTemplate,
    };
  }
  return { family: "imagination_world" as MagicWorldFamily, accent: "soft_sparkles", template: "imagination_spark" as MagicVisualTemplate };
}

function analyzeDrawingEssence(strokes: Array<{ path: Array<[number, number]> }>): DrawingEssenceProfile {
  const allPoints = strokes.flatMap((stroke) =>
    Array.isArray(stroke.path)
      ? stroke.path.filter(
          (point): point is [number, number] =>
            Array.isArray(point) &&
            typeof point[0] === "number" &&
            typeof point[1] === "number"
        )
      : []
  );

  if (!allPoints.length) {
    return {
      layout: "center",
      silhouette: "balanced",
      energy: "gentle",
      complexity: "simple",
      strokeCount: strokes.length,
    };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;
  let travel = 0;
  for (const [x, y] of allPoints) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (const stroke of strokes) {
    const path = Array.isArray(stroke.path) ? stroke.path : [];
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1];
      const next = path[i];
      if (!prev || !next) continue;
      travel += Math.hypot(next[0] - prev[0], next[1] - prev[1]);
    }
  }

  const width = Math.max(0.01, maxX - minX);
  const height = Math.max(0.01, maxY - minY);
  const centerY = (minY + maxY) / 2;
  const pointCount = allPoints.length;
  const density = pointCount / Math.max(strokes.length, 1);

  return {
    layout: centerY < 0.34 ? "top" : centerY > 0.67 ? "bottom" : "center",
    silhouette: width > height * 1.28 ? "wide" : height > width * 1.28 ? "tall" : "balanced",
    energy: travel / Math.max(pointCount, 1) > 0.06 ? "active" : "gentle",
    complexity: density > 14 || strokes.length >= 7 ? "detailed" : "simple",
    strokeCount: strokes.length,
  };
}

function buildCaregiverGuessNote(subject: string) {
  const clean = String(subject || "").trim().toLowerCase();
  if (!clean || clean === "unknown" || clean === "drawing") return "";
  return `Magic guess: ${subjectDisplay(clean)}`;
}

function normalizeRecognizedSubjects(values: Array<string | null | undefined>): string[] {
  const ranked = values
    .map((value) => String(value || "").trim().toLowerCase())
    .filter((value) => value && value !== "unknown" && value !== "drawing");
  return Array.from(new Set(ranked)).slice(0, 5);
}

function buildSceneCompletion(subject: string, recognizedSubjects: string[] = []): StorySceneCompletion {
  const clean = String(subject || "").trim().toLowerCase();
  const extras = normalizeRecognizedSubjects(recognizedSubjects).filter((item) => item !== clean);

  if (clean === "rainbow") {
    return {
      elements: Array.from(new Set(["sun", "house", ...extras])),
      worldTag: "happy_day",
      feelingLine: "The rainbow makes the whole day feel happy.",
      storyLine: "A warm sky opens around the rainbow and the day feels bright, safe, and beautiful.",
    };
  }
  if (clean === "cloud") {
    return {
      elements: Array.from(new Set([extras.includes("sun") ? "sun" : "rain", "breeze", ...extras])),
      worldTag: "weather_day",
      feelingLine: "The cloud helps the sky feel calm and alive.",
      storyLine: "The cloud moves through a weather story with breeze, sky, and the next change in the day.",
    };
  }
  if (clean === "tree") {
    return {
      elements: Array.from(new Set(["ground", "leaves", "bird", ...extras])),
      worldTag: "nature_place",
      feelingLine: "The tree helps the place feel calm and growing.",
      storyLine: "The tree stands in a gentle place with leaves, ground, and a little life around it.",
    };
  }
  if (clean === "house") {
    return {
      elements: Array.from(new Set(["path", "window_glow", "yard", ...extras])),
      worldTag: "safe_home",
      feelingLine: "The house makes the world feel warm and safe.",
      storyLine: "The house opens into a cozy place with a path, a glowing window, and a family-safe yard.",
    };
  }
  if (clean === "person") {
    return {
      elements: Array.from(new Set(["friend", "flowers", "path", "meadow", ...extras])),
      worldTag: "friendly_park",
      feelingLine: "The person helps the world feel friendly, open, and ready to play.",
      storyLine:
        "The person stands in a gentle park with a path, flowers, and a friendly place to move, connect, and play.",
    };
  }
  if (clean === "sun") {
    return {
      elements: Array.from(new Set(["cloud", "warm_light", ...extras])),
      worldTag: "bright_day",
      feelingLine: "The sun makes the day feel warm and happy.",
      storyLine: "The sun brightens the world and helps the whole scene feel open, cheerful, and easy to imagine.",
    };
  }
  if (clean === "bird") {
    return {
      elements: Array.from(new Set(["breeze", "branch", "soft_cloud", ...extras])),
      worldTag: "open_sky",
      feelingLine: "The bird helps the sky feel light, open, and alive.",
      storyLine: "The bird moves gently through the air while the sky and a safe place open around it.",
    };
  }
  if (clean === "fish") {
    return {
      elements: Array.from(new Set(["bubbles", "seaweed", "water_light", ...extras])),
      worldTag: "underwater_place",
      feelingLine: "The fish helps the water world feel calm and alive.",
      storyLine: "The fish swims through soft water with bubbles, plants, and gentle underwater light.",
    };
  }
  if (clean === "star") {
    return {
      elements: Array.from(new Set(["moon", "soft_cloud", "night_sparkles", ...extras])),
      worldTag: "night_sky",
      feelingLine: "The star helps the sky feel dreamy and safe.",
      storyLine: "The star glows gently in the night while soft clouds and little lights appear around it.",
    };
  }
  if (clean === "ball") {
    return {
      elements: Array.from(new Set(["playground", "bounce_line", "friend", ...extras])),
      worldTag: "play_space",
      feelingLine: "The ball helps the story feel playful and easy to join.",
      storyLine: "The ball rolls into a small play world with movement, play, and a simple next step.",
    };
  }
  if (clean === "dog") {
    return {
      elements: Array.from(new Set(["path", "tree", "friend", "meadow", ...extras])),
      worldTag: "dog_park",
      feelingLine: "The dog helps the world feel friendly and playful.",
      storyLine: "The dog steps into a gentle outdoor place with a path, a tree, and room to play.",
    };
  }
  if (clean === "cat") {
    return {
      elements: Array.from(new Set(["window_glow", "cushion", "soft_home", ...extras])),
      worldTag: "cozy_cat_home",
      feelingLine: "The cat helps the place feel cozy, gentle, and calm.",
      storyLine: "The cat rests in a soft home world with window light, a safe place, and a quiet cozy feeling.",
    };
  }
  if (clean === "moon") {
    return {
      elements: Array.from(new Set(["stars", "soft_cloud", "night_glow", ...extras])),
      worldTag: "sleepy_night",
      feelingLine: "The moon helps the sky feel sleepy, calm, and safe.",
      storyLine: "The moon glows above a dreamy night sky while stars and soft clouds gather nearby.",
    };
  }
  if (clean === "boat") {
    return {
      elements: Array.from(new Set(["water", "shore", "breeze", "sun", ...extras])),
      worldTag: "calm_water",
      feelingLine: "The boat helps the story feel gentle, steady, and ready for a little journey.",
      storyLine: "The boat floats on calm water while breeze, light, and shore begin to appear around it.",
    };
  }

  return {
    elements: extras.length ? extras : ["sparkles", "color_trails", "creative_glow"],
    worldTag: extras.length ? "shared_world" : "creative_canvas",
    feelingLine: extras.length
      ? `${subjectDisplay(clean || "drawing")} can become part of a bigger world.`
      : `${subjectDisplay(clean || "drawing")} opens a magical creative canvas.`,
    storyLine: extras.length
      ? `${subjectDisplay(clean || "drawing")} belongs in a world with ${extras
          .map((item) => subjectDisplay(item).toLowerCase())
          .join(", ")}.`
      : `${subjectDisplay(clean || "drawing")} opens a colorful imagination world with gentle sparkles and creative light.`,
  };
}

function buildCompletedWorldStorySteps(
  subject: string,
  completion?: StorySceneCompletion
): [string, string, string] | null {
  const clean = String(subject || "").trim().toLowerCase();
  const elements = completion?.elements || [];
  if (clean === "rainbow") {
    const hasHouse = elements.includes("house");
    return [
      "A rainbow shines across the sky.",
      hasHouse
        ? "The sun warms the day and a little house rests below."
        : "The sun warms the sky while the rainbow glows overhead.",
      "It is a happy, beautiful day with a beautiful rainbow.",
    ];
  }
  if (clean === "cloud") {
    return [
      "A cloud floats into the sky.",
      elements.includes("rain")
        ? "Soft rain and breeze begin to move around the cloud."
        : elements.includes("sun")
          ? "The sun peeks through while the breeze moves around the cloud."
          : "The breeze moves softly around the cloud.",
      "The sky story begins to open around the cloud.",
    ];
  }
  if (clean === "tree") {
    return [
      "A tree stands tall in the picture.",
      elements.includes("bird")
        ? "Leaves move gently while a little bird comes near the tree."
        : "Leaves move gently while the ground stays calm below.",
      "The tree grows a peaceful place around it.",
    ];
  }
  if (clean === "house") {
    return [
      "A house glows softly in the picture.",
      "A path leads in while a warm window and safe yard appear around the house.",
      "The home story feels safe, calm, and ready for more.",
    ];
  }
  if (clean === "person") {
    return [
      "A person steps into a friendly park.",
      "A path, soft flowers, and a gentle friend-space open around the person.",
      "The whole place feels warm, playful, and ready to connect.",
    ];
  }
  if (clean === "sun") {
    return [
      "The sun wakes the sky.",
      "Warm light spreads while soft clouds and color begin to show.",
      "The whole day feels bright and happy.",
    ];
  }
  if (clean === "bird") {
    return [
      "A bird moves into the open sky.",
      "The breeze and sky open gently around the bird.",
      "The bird glides through a calm little flying story.",
    ];
  }
  if (clean === "fish") {
    return [
      "A fish swims into the water world.",
      "Bubbles and water plants begin to show around the fish.",
      "The whole underwater place feels calm and alive.",
    ];
  }
  if (clean === "star") {
    return [
      "A star twinkles in the sky.",
      "Soft clouds and little lights gather around the star.",
      "The night feels dreamy, safe, and magical.",
    ];
  }
  if (clean === "ball") {
    return [
      "A ball rolls into the picture.",
      "The ball bounces gently in a simple play space.",
      "The whole little play world feels happy and easy to join.",
    ];
  }
  if (clean === "dog") {
    return [
      "A dog steps into the picture.",
      "A path and tree appear while the dog moves gently nearby.",
      "The whole place feels friendly, playful, and safe.",
    ];
  }
  if (clean === "cat") {
    return [
      "A cat appears in a cozy little place.",
      "Soft home light and a quiet resting spot begin to show.",
      "The whole world feels calm, gentle, and cozy.",
    ];
  }
  if (clean === "moon") {
    return [
      "The moon rises into the night sky.",
      "Soft clouds and little stars begin to show nearby.",
      "The whole night feels sleepy, calm, and safe.",
    ];
  }
  if (clean === "boat") {
    return [
      "A boat floats onto calm water.",
      "The breeze moves softly while the shore begins to appear.",
      "The little journey feels gentle, steady, and calm.",
    ];
  }
  return null;
}

function buildCompletedWorldStoryboard(
  subject: string,
  completion?: StorySceneCompletion
): WorldStoryboardBeat[] | null {
  const clean = String(subject || "").trim().toLowerCase();
  const elements = completion?.elements || [];

  if (clean === "rainbow") {
    return [
      {
        title: "Rainbow",
        text: "A rainbow shines across the sky.",
        motion: "hero",
        supports: ["happy_sky"],
        worldTag: "happy_day",
      },
      {
        title: "Sun",
        text: "A warm sun comes out and brightens the day.",
        motion: "celebrate",
        supports: ["sun", "warm_light", "happy_sky"],
        worldTag: "happy_day",
      },
      {
        title: "Home",
        text: "A little house rests below the rainbow.",
        motion: "hold",
        supports: ["sun", "house", "ground", "happy_sky"],
        worldTag: "happy_day",
      },
      {
        title: "Beautiful day",
        text: "It is a happy, beautiful day with a beautiful rainbow.",
        motion: "celebrate",
        supports: ["sun", "house", "ground", "happy_sky", "sparkles"],
        worldTag: "happy_day",
      },
    ];
  }

  if (clean === "cloud") {
    return [
      {
        title: "Cloud",
        text: "A cloud floats into the sky.",
        motion: "drift",
        supports: ["happy_sky"],
        worldTag: "weather_day",
      },
      {
        title: "Breeze",
        text: "The breeze moves softly around the cloud.",
        motion: "breathe",
        supports: ["breeze", "happy_sky"],
        worldTag: "weather_day",
      },
      {
        title: elements.includes("rain") ? "Rain" : "Sun",
        text: elements.includes("rain")
          ? "Soft rain begins to fall from the cloud."
          : "The sun peeks through beside the cloud.",
        motion: elements.includes("rain") ? "repeat" : "celebrate",
        supports: elements.includes("rain")
          ? ["breeze", "rain", "happy_sky"]
          : ["breeze", "sun", "warm_light", "happy_sky"],
        worldTag: "weather_day",
      },
      {
        title: "Sky story",
        text: "The sky story opens and the day feels alive.",
        motion: "drift",
        supports: Array.from(new Set(["breeze", ...elements, "happy_sky"].filter(Boolean))).slice(0, 6),
        worldTag: "weather_day",
      },
    ];
  }

  if (clean === "tree") {
    return [
      {
        title: "Tree",
        text: "A tree stands tall in the picture.",
        motion: "hold",
        supports: ["ground"],
        worldTag: "nature_place",
      },
      {
        title: "Leaves",
        text: "Leaves move gently around the tree.",
        motion: "breathe",
        supports: ["ground", "leaves"],
        worldTag: "nature_place",
      },
      {
        title: "Bird",
        text: elements.includes("bird")
          ? "A little bird comes near the tree."
          : "The tree grows a calm place around it.",
        motion: "wave",
        supports: elements.includes("bird") ? ["ground", "leaves", "bird"] : ["ground", "leaves"],
        worldTag: "nature_place",
      },
      {
        title: "Peaceful place",
        text: "The tree grows a peaceful living place.",
        motion: "gentle",
        supports: Array.from(new Set(["ground", "leaves", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "nature_place",
      },
    ];
  }

  if (clean === "house") {
    return [
      {
        title: "House",
        text: "A little house glows softly.",
        motion: "house_glow",
        supports: ["window_glow"],
        worldTag: "safe_home",
      },
      {
        title: "Path",
        text: "A path leads safely to the house.",
        motion: "step",
        supports: ["window_glow", "path"],
        worldTag: "safe_home",
      },
      {
        title: "Yard",
        text: "A safe yard opens around the house.",
        motion: "hold",
        supports: ["window_glow", "path", "yard", "ground"],
        worldTag: "safe_home",
      },
      {
        title: "Home story",
        text: "The home feels warm, calm, and welcoming.",
        motion: "breathe",
        supports: Array.from(new Set(["window_glow", "path", "yard", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "safe_home",
      },
    ];
  }

  if (clean === "person") {
    return [
      {
        title: "Person",
        text: "A person steps into a friendly park.",
        motion: "person_move",
        supports: ["ground", "meadow"],
        worldTag: "friendly_park",
      },
      {
        title: "Path",
        text: "A little path and soft flowers appear nearby.",
        motion: "step",
        supports: ["ground", "path", "flowers", "meadow"],
        worldTag: "friendly_park",
      },
      {
        title: "Friend space",
        text: "The park feels open, social, and ready for a friend.",
        motion: "wave",
        supports: ["ground", "path", "flowers", "friend", "meadow"],
        worldTag: "friendly_park",
      },
      {
        title: "Playful day",
        text: "The whole place feels bright, playful, and welcoming.",
        motion: "celebrate",
        supports: Array.from(
          new Set(["ground", "path", "flowers", "friend", "meadow", ...elements].filter(Boolean))
        ).slice(0, 6),
        worldTag: "friendly_park",
      },
    ];
  }

  if (clean === "sun") {
    return [
      {
        title: "Sun",
        text: "The sun wakes the sky.",
        motion: "celebrate",
        supports: ["warm_light"],
        worldTag: "bright_day",
      },
      {
        title: "Warm light",
        text: "Warm light spreads across the day.",
        motion: "hero",
        supports: ["warm_light", "happy_sky"],
        worldTag: "bright_day",
      },
      {
        title: "Clouds",
        text: "Soft clouds begin to show in the bright sky.",
        motion: "drift",
        supports: ["warm_light", "cloud", "happy_sky"],
        worldTag: "bright_day",
      },
      {
        title: "Bright day",
        text: "The whole day feels bright and happy.",
        motion: "celebrate",
        supports: Array.from(new Set(["warm_light", "cloud", ...elements, "happy_sky"].filter(Boolean))).slice(0, 6),
        worldTag: "bright_day",
      },
    ];
  }
  if (clean === "bird") {
    return [
      {
        title: "Bird",
        text: "A bird glides into the sky.",
        motion: "wave",
        supports: ["happy_sky"],
        worldTag: "open_sky",
      },
      {
        title: "Breeze",
        text: "A little breeze moves around the bird.",
        motion: "breathe",
        supports: ["breeze", "happy_sky"],
        worldTag: "open_sky",
      },
      {
        title: "Branch",
        text: "A safe little place appears nearby for the bird.",
        motion: "hold",
        supports: ["breeze", "branch", "happy_sky"],
        worldTag: "open_sky",
      },
      {
        title: "Sky story",
        text: "The whole sky feels light and alive.",
        motion: "celebrate",
        supports: Array.from(new Set(["breeze", "branch", ...elements, "happy_sky"].filter(Boolean))).slice(0, 6),
        worldTag: "open_sky",
      },
    ];
  }
  if (clean === "fish") {
    return [
      {
        title: "Fish",
        text: "A fish swims into the water.",
        motion: "breathe",
        supports: ["water_light"],
        worldTag: "underwater_place",
      },
      {
        title: "Bubbles",
        text: "Little bubbles float around the fish.",
        motion: "sparkle",
        supports: ["water_light", "bubbles"],
        worldTag: "underwater_place",
      },
      {
        title: "Sea plants",
        text: "Soft water plants appear nearby.",
        motion: "hold",
        supports: ["water_light", "bubbles", "seaweed"],
        worldTag: "underwater_place",
      },
      {
        title: "Water story",
        text: "The underwater place feels calm and alive.",
        motion: "breathe",
        supports: Array.from(new Set(["water_light", "bubbles", "seaweed", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "underwater_place",
      },
    ];
  }
  if (clean === "star") {
    return [
      {
        title: "Star",
        text: "A star twinkles in the night sky.",
        motion: "sparkle",
        supports: ["night_glow"],
        worldTag: "night_sky",
      },
      {
        title: "Sky",
        text: "Soft clouds and gentle light gather around the star.",
        motion: "breathe",
        supports: ["night_glow", "soft_cloud"],
        worldTag: "night_sky",
      },
      {
        title: "Moon",
        text: "The night grows calm and dreamy nearby.",
        motion: "hold",
        supports: ["night_glow", "soft_cloud", "moon"],
        worldTag: "night_sky",
      },
      {
        title: "Dream sky",
        text: "The whole sky feels magical and safe.",
        motion: "celebrate",
        supports: Array.from(new Set(["night_glow", "soft_cloud", "moon", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "night_sky",
      },
    ];
  }
  if (clean === "ball") {
    return [
      {
        title: "Ball",
        text: "A ball rolls into the play space.",
        motion: "step",
        supports: ["ground"],
        worldTag: "play_space",
      },
      {
        title: "Bounce",
        text: "The ball bounces gently and keeps moving.",
        motion: "celebrate",
        supports: ["ground", "bounce_line"],
        worldTag: "play_space",
      },
      {
        title: "Friend",
        text: "The play world opens around the ball.",
        motion: "wave",
        supports: ["ground", "bounce_line", "friend"],
        worldTag: "play_space",
      },
      {
        title: "Play story",
        text: "The whole play space feels simple and fun.",
        motion: "celebrate",
        supports: Array.from(new Set(["ground", "bounce_line", "friend", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "play_space",
      },
    ];
  }
  if (clean === "dog") {
    return [
      {
        title: "Dog",
        text: "A dog steps into a friendly outdoor place.",
        motion: "person_move",
        supports: ["ground", "meadow"],
        worldTag: "dog_park",
      },
      {
        title: "Path",
        text: "A little path and tree appear nearby.",
        motion: "step",
        supports: ["ground", "path", "tree", "meadow"],
        worldTag: "dog_park",
      },
      {
        title: "Friend",
        text: "The dog brings a playful friendly feeling.",
        motion: "wave",
        supports: ["ground", "path", "tree", "friend", "meadow"],
        worldTag: "dog_park",
      },
      {
        title: "Dog story",
        text: "The whole place feels warm, playful, and safe.",
        motion: "celebrate",
        supports: Array.from(new Set(["ground", "path", "tree", "friend", "meadow", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "dog_park",
      },
    ];
  }
  if (clean === "cat") {
    return [
      {
        title: "Cat",
        text: "A cat appears in a cozy little place.",
        motion: "hold",
        supports: ["soft_home"],
        worldTag: "cozy_cat_home",
      },
      {
        title: "Window",
        text: "Soft window light and a quiet resting place appear nearby.",
        motion: "breathe",
        supports: ["soft_home", "window_glow", "cushion"],
        worldTag: "cozy_cat_home",
      },
      {
        title: "Pause",
        text: "The cat stretches, pauses, and looks around.",
        motion: "person_move",
        supports: ["soft_home", "window_glow", "cushion"],
        worldTag: "cozy_cat_home",
      },
      {
        title: "Cozy story",
        text: "The whole place feels calm, cozy, and gentle.",
        motion: "breathe",
        supports: Array.from(new Set(["soft_home", "window_glow", "cushion", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "cozy_cat_home",
      },
    ];
  }
  if (clean === "moon") {
    return [
      {
        title: "Moon",
        text: "The moon rises softly into the night sky.",
        motion: "hold",
        supports: ["night_glow"],
        worldTag: "sleepy_night",
      },
      {
        title: "Stars",
        text: "Little stars and soft clouds begin to show nearby.",
        motion: "sparkle",
        supports: ["night_glow", "stars", "soft_cloud"],
        worldTag: "sleepy_night",
      },
      {
        title: "Night",
        text: "The night grows calm and sleepy around the moon.",
        motion: "breathe",
        supports: ["night_glow", "stars", "soft_cloud"],
        worldTag: "sleepy_night",
      },
      {
        title: "Sleepy sky",
        text: "The whole sky feels safe, dreamy, and calm.",
        motion: "breathe",
        supports: Array.from(new Set(["night_glow", "stars", "soft_cloud", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "sleepy_night",
      },
    ];
  }
  if (clean === "boat") {
    return [
      {
        title: "Boat",
        text: "A boat floats onto calm water.",
        motion: "hold",
        supports: ["water"],
        worldTag: "calm_water",
      },
      {
        title: "Breeze",
        text: "A little breeze moves over the water.",
        motion: "breathe",
        supports: ["water", "breeze"],
        worldTag: "calm_water",
      },
      {
        title: "Shore",
        text: "A soft shore begins to appear nearby.",
        motion: "step",
        supports: ["water", "breeze", "shore"],
        worldTag: "calm_water",
      },
      {
        title: "Boat story",
        text: "The whole journey feels gentle, steady, and calm.",
        motion: "hold",
        supports: Array.from(new Set(["water", "breeze", "shore", ...elements].filter(Boolean))).slice(0, 6),
        worldTag: "calm_water",
      },
    ];
  }

  return null;
}

function buildStorySeedPlanForDrawing(args: {
  kidName: string;
  subject: string;
  route?: UpsertCartoonOptions["route"];
  adaptiveHint?: AdaptiveStoryHint | null;
  collectionTitle: string;
  pieceTitle: string;
  includeGoal?: boolean;
  drawingEssence?: DrawingEssenceProfile;
  recognizedSubjects?: string[];
}): StorySeedPlan {
  const subject = String(args.subject || "drawing").toLowerCase();
  const theme = mapRouteThemeToTheme(args.route?.theme);
  const mood = mapRouteVibeToMood(args.route?.vibe);
  const motionStyle = mapRouteToMotionStyle(args.route);
  const setting = mapSceneIdToSetting(args.route?.sceneId, subject);
  const blueprint = buildSubjectStoryBlueprint(subject);
  const recognizedSubjects = normalizeRecognizedSubjects([
    subject,
    ...(args.recognizedSubjects || []),
  ]);
  const sceneCompletion = buildSceneCompletion(subject, recognizedSubjects);
  const goal =
    args.includeGoal === true
      ? getAdaptiveSuggestedSkillName(args.adaptiveHint) ||
        getRouteStorySeed(args.route) ||
        undefined
      : undefined;

  const subjectText = subject && subject !== "unknown" ? subject : "drawing";
  const heroText = subjectDisplay(subjectText).toLowerCase();

  const openingLine = goal
    ? `${blueprint.opening} The story gently moves toward ${goal}.`
    : blueprint.opening;

  const intro = goal
    ? `${blueprint.intro} Yimma gently connects it to ${goal}.`
    : blueprint.intro;

  const prompt = goal
    ? `${blueprint.prompt} Support ${goal} without taking focus away from the drawing.`
    : blueprint.prompt;

  return {
    kidName: args.kidName,
    subjectLabel: subjectText,
    recognizedSubjects,
    mood,
    theme,
    motionStyle,
    goal,
    setting,
    title: args.collectionTitle,
    intro,
    openingLine,
    prompt,
    drawingEssence: args.drawingEssence,
    sceneCompletion,
    scenePlan: [
      {
        title: args.pieceTitle,
        text: goal
          ? `${sceneCompletion.storyLine || blueprint.scene} It gently moves toward ${goal}.`
          : sceneCompletion.storyLine || blueprint.scene,
        motionStyle,
      },
    ],
    updatedAt: Date.now(),
  };
}

function makeRevealMovie(
  strokes: Stroke[],
  profileSummary?: DrawingProfileSummary | null
): MiniMovie {
  const frames: MiniStroke[][] = [];
  const fps = 22;
  const normalized: MiniStroke[] = strokes.map((s) => ({
    color: s.color,
    path: s.path,
  }));

  const totalPoints = strokes.reduce((sum, s) => sum + s.path.length, 0);
  const steps = Math.max(40, Math.min(140, Math.round(totalPoints / 4)));

  for (let step = 1; step <= steps; step++) {
    const pct = step / steps;
    const frame: MiniStroke[] = normalized.map((s) => {
      const n = s.path.length;
      const take = Math.max(2, Math.round(n * pct));
      return { color: s.color, path: s.path.slice(0, take) };
    });
    frames.push(frame);
  }

  const track = pickMusicTrack("reveal", normalized) || "calm";
  const framesPerStep = Math.max(10, Math.floor(frames.length / 3));
  const lowLanguage = Boolean(profileSummary?.fewerWords);
  const visualFirst = Boolean(profileSummary?.usesVisualSupports);

  return {
    title: "Reveal",
    fps,
    frames,
    musicKind: "reveal",
    musicTrackId: track,
    autoSpeak: true,
    showStrokes: true,
    showIcon: false,
    stepLabels: lowLanguage
      ? ["Shape", "Showing", "Here it is"]
      : ["A secret shape...", "Itâ€™s forming...", "Now we can see it!"],
    framesPerStep,
    storySteps: lowLanguage
      ? visualFirst
        ? [
            "Look at the first shape.",
            "Look again. What is showing now?",
            "It is here now. What would you call it?",
          ]
        : [
            "What shape is waking up?",
            "What is it becoming?",
            "What would you call it?",
          ]
      : [
          visualFirst
            ? "Shhhâ€¦ your picture is waking up. Look for the first shape you can see."
            : "Shhhâ€¦ your picture is waking up. What shape do you notice first?",
          "Itâ€™s getting clearer. What do you think it might become?",
          "Now itâ€™s here. If it had a name, what would you call it?",
        ],
    pacing: buildDrawingMagicPacing(profileSummary),
  };
}

function getMagicOpeningDurations(
  template: MagicVisualTemplate,
  playbackStyle: DrawingProfileSummary["magicPlaybackStyle"] | undefined
) {
  if (playbackStyle === "more_calming") {
    if (template === "rainbow_day") return { first: 1040, second: 1380 };
    if (template === "sun_bloom") return { first: 980, second: 1320 };
    if (template === "sky_drift") return { first: 1120, second: 1440 };
    if (template === "rooted_sway") return { first: 1180, second: 1500 };
    if (template === "active_imagination") return { first: 960, second: 1240 };
    return { first: 1080, second: 1360 };
  }
  if (template === "rainbow_day") return { first: 560, second: 820 };
  if (template === "sun_bloom") return { first: 620, second: 860 };
  if (template === "sky_drift") return { first: 720, second: 940 };
  if (template === "rooted_sway") return { first: 820, second: 1040 };
  if (template === "close_character") return { first: 680, second: 900 };
  if (template === "active_imagination") return { first: 580, second: 820 };
  return { first: 700, second: 920 };
}

type StoryOverride = {
  title?: string;
  story?: string;
  beats?: string[];
  emotionHint?: string;
  emotionQuestion?: string;
};

const DEFAULT_MAGIC_STORY_STEPS = (name: string) => [
  `Okay ${name}... your drawing is waking up. What is it? Give it a name.`,
  "It's moving. Is it happy, brave, or silly?",
  "What happens next in your story?",
];

function motionForStorySeed(
  subject?: string,
  motionStyle?: MotionStyle,
  phase?: "beginning" | "middle" | "next",
  actionSelection?: MagicActionSelection
) {
  const sub = String(subject || "").toLowerCase();
  if (sub === "rainbow") {
    return phase === "beginning"
      ? "sun_glow"
      : phase === "middle"
        ? "cloud_drift"
        : "celebrate";
  }
  if (sub === "cloud") {
    return phase === "next" ? "cloud_drift" : phase === "middle" ? "cloud_drift" : "sparkle";
  }
  if (sub === "sun") {
    return phase === "next" ? "sun_glow" : phase === "middle" ? "sun_glow" : "sparkle";
  }
  if (actionSelection) {
    if (phase === "middle") {
      if (actionSelection.feel === "sleepy") return "breathe";
      if (actionSelection.feel === "calm") return sub === "tree" ? "tree_sway" : "hold";
      return sub === "house" ? "house_glow" : "wave";
    }
    if (phase === "next") {
      if (actionSelection.move === "jump") return "celebrate";
      if (actionSelection.move === "float") {
        return sub === "tree" ? "tree_sway" : "breathe";
      }
      return sub === "person" ? "person_move" : "wave";
    }
  }
  if (sub === "person") {
    return phase === "next" ? "step" : "person_move";
  }
  if (sub === "house") {
    return "house_glow";
  }
  if (sub === "tree") {
    return "tree_sway";
  }
  if (phase === "beginning") {
    if (motionStyle === "sleepy") return "breathe";
    if (motionStyle === "hero") return "reach";
    return "sparkle";
  }
  if (phase === "middle") {
    if (motionStyle === "bounce") return "wave";
    if (motionStyle === "drift") return "breathe";
    return "step";
  }
  if (motionStyle === "hero") return "celebrate";
  if (motionStyle === "sleepy") return "hold";
  return "wave";
}

function iconForStorySeed(
  subject?: string,
  theme?: Theme,
  mood?: Mood,
  phase?: "beginning" | "middle" | "next",
  actionSelection?: MagicActionSelection
) {
  const sub = String(subject || "").toLowerCase();
  if (sub === "rainbow") return phase === "middle" ? "heart" : "sparkle";
  if (sub === "cloud") return phase === "next" ? "sparkle" : "eyes";
  if (sub === "sun") return phase === "next" ? "sparkle" : "heart";
  if (actionSelection && phase === "middle") {
    return actionSelection.feel === "sleepy"
      ? "blanket"
      : actionSelection.feel === "calm"
        ? "eyes"
        : "heart";
  }
  if (actionSelection && phase === "next") {
    return actionSelection.next === "friend"
      ? "helper"
      : actionSelection.next === "home"
        ? "blanket"
        : "sparkle";
  }
  if (sub === "person") return "helper";
  if (sub === "house") return "blanket";
  if (sub === "tree") return "sparkle";
  if (phase === "next") {
    if (theme === "school") return "list";
    if (theme === "sharing") return "helper";
    return "sparkle";
  }
  if (phase === "middle") {
    if (mood === "brave") return "heart";
    if (mood === "sleepy") return "blanket";
    if (theme === "feelings") return "heart";
    return "eyes";
  }
  if (theme === "school") return "pencil";
  if (theme === "bedtime") return "blanket";
  return "sparkle";
}

function buildDrawingMagicPacing(
  profileSummary?: DrawingProfileSummary | null
): MiniMoviePacing {
  const fewerWords = Boolean(profileSummary?.fewerWords);
  const visualFirst = Boolean(profileSummary?.usesVisualSupports);
  const moreConcrete = profileSummary?.teachingStrictness === "more_concrete";
  const playbackStyle = profileSummary?.magicPlaybackStyle || "more_story";
  const lessWords = playbackStyle === "less_words";

  return {
    previewFirst: false,
    speechRate:
      playbackStyle === "more_calming"
        ? 0.8
        : playbackStyle === "less_words"
          ? 0.76
        : playbackStyle === "more_teaching"
          ? 0.9
          : fewerWords
            ? 0.82
            : 0.92,
    visualPauseMs:
      playbackStyle === "more_calming"
        ? 760
        : playbackStyle === "less_words"
          ? 540
        : playbackStyle === "more_teaching"
          ? 280
          : visualFirst
            ? 520
            : fewerWords
              ? 380
              : 220,
    initialHoldMs:
      playbackStyle === "more_calming"
        ? 760
        : playbackStyle === "less_words"
          ? 560
          : 320,
    motionAmplitude:
      playbackStyle === "more_calming"
        ? 0.72
        : playbackStyle === "less_words"
          ? 0.86
          : 1,
    transitionMsMultiplier:
      playbackStyle === "more_calming"
        ? 1.28
        : playbackStyle === "less_words"
          ? 1.12
        : playbackStyle === "more_teaching"
          ? 1.08
          : moreConcrete
            ? 1.18
            : visualFirst
              ? 1.1
              : 1,
    gentlerTransitions: fewerWords || visualFirst || moreConcrete || lessWords,
  };
}

function buildMagicSpeechSupports(args: {
  subjectName: string;
  actionSelection?: MagicActionSelection;
  sceneCompletion?: StorySceneCompletion;
}) {
  const subject = subjectDisplay(args.subjectName).toLowerCase();
  if (subject === "rainbow") {
    return [
      "Rainbow is shining.",
      "It feels happy.",
      "The day looks beautiful.",
    ];
  }
  if (subject === "cloud") {
    return [
      "Cloud is floating.",
      "Cloud feels calm.",
      "Cloud goes to the sky.",
    ];
  }
  if (subject === "sun") {
    return [
      "Sun is shining.",
      "Sun feels warm.",
      "Sun lights the sky.",
    ];
  }
  if (subject === "tree") {
    return [
      "Tree is swaying.",
      "Tree feels calm.",
      "A friend comes near the tree.",
    ];
  }
  if (subject === "bird") {
    return [
      "Bird is flying.",
      "Bird feels free.",
      "Bird moves in the sky.",
    ];
  }
  if (subject === "fish") {
    return [
      "Fish is swimming.",
      "Fish feels calm.",
      "Fish moves in the water.",
    ];
  }
  if (subject === "star") {
    return [
      "Star is shining.",
      "Star feels gentle.",
      "Star lights the sky.",
    ];
  }
  if (subject === "ball") {
    return [
      "Ball is rolling.",
      "Ball feels playful.",
      "Ball moves in the play space.",
    ];
  }
  if (subject === "dog") {
    return [
      "Dog is moving.",
      "Dog feels playful.",
      "Dog comes to say hello.",
    ];
  }
  if (subject === "cat") {
    return [
      "Cat is stretching.",
      "Cat feels calm.",
      "Cat looks around softly.",
    ];
  }
  if (subject === "moon") {
    return [
      "Moon is glowing.",
      "Moon feels sleepy.",
      "Moon lights the night.",
    ];
  }
  if (subject === "boat") {
    return [
      "Boat is floating.",
      "Boat feels calm.",
      "Boat moves on the water.",
    ];
  }
  if (subject === "person") {
    return [
      "Person is moving.",
      "Person feels happy.",
      "A friend comes next.",
    ];
  }
  if (subject === "house") {
    return [
      "House is glowing.",
      "House feels cozy.",
      "Home is next.",
    ];
  }
  if (args.sceneCompletion?.feelingLine) {
    return [
      `It is ${subject}.`,
      args.sceneCompletion.feelingLine,
      args.sceneCompletion.elements.length
        ? `${subjectDisplay(args.sceneCompletion.elements[0]).replace(/_/g, " ")} is here too.`
        : "More story.",
    ];
  }
  if (args.actionSelection) {
    const moveMeta = MAGIC_MOVE_META[args.actionSelection.move];
    const feelMeta = MAGIC_FEEL_META[args.actionSelection.feel];
    const nextMeta = MAGIC_NEXT_META[args.actionSelection.next];
    return [
      `It is ${moveMeta.label.toLowerCase()}.`,
      `It feels ${feelMeta.label.toLowerCase()}.`,
      `${nextMeta.label}.`,
    ];
  }

  return [`It is ${subject}.`, "It is moving.", "More story."];
}

function buildMagicPostPlaybackBranches(args: {
  subjectName: string;
  actionSelection?: MagicActionSelection;
}): MiniBranchChoice[] {
  const subject = subjectDisplay(args.subjectName);
  const lower = subject.toLowerCase();
  const feelText = args.actionSelection
    ? MAGIC_FEEL_META[args.actionSelection.feel].label.toLowerCase()
    : "happy";
  const nextText = args.actionSelection
    ? MAGIC_NEXT_META[args.actionSelection.next].label
    : "Sky";
  return [
    {
      id: "expression",
      label: "Expression",
      text: `${subject} shows a ${feelText} feeling.`,
      icon: "heart",
      motion: "breathe",
    },
    {
      id: "connection",
      label: "Connection",
      text:
        lower === "tree"
          ? `A friend comes near the ${lower}.`
          : lower === "house"
            ? `Someone comes close to the ${lower}.`
            : `${subject} meets a friend.`,
      icon: "helper",
      motion: "wave",
    },
    {
      id: "next_story_step",
      label: "Next story step",
      text: `${subject} moves toward ${nextText.toLowerCase()}.`,
      icon: "sparkle",
      motion: "step",
    },
  ];
}

function buildMagicDevelopmentFlow(args: {
  subjectName: string;
  actionSelection?: MagicActionSelection;
  sceneCompletion?: StorySceneCompletion;
}): MagicDevelopmentFlow {
  return {
    intent:
      "Help the child see their drawing become a living idea before inviting speech support.",
    stages: ["wake_up", "come_alive", "story_begins", "speech_support"],
    speechSupports: buildMagicSpeechSupports(args),
  };
}

function buildSemanticMagicMovie(args: {
  title: string;
  story: string;
  storySteps: string[];
  storySeedPlan?: StorySeedPlan;
  profileSummary?: DrawingProfileSummary | null;
  musicTrackId?: string;
  backdropStrokes?: MiniStroke[];
  branchChoices?: MiniBranchChoice[];
  saveArcLabel?: string;
  drawingBuildMode?: "shape" | "detail";
}): MiniMovie {
  const storySeedPlan = args.storySeedPlan;
  const playbackStyle = args.profileSummary?.magicPlaybackStyle || "more_story";
  const subjectName =
    storySeedPlan?.subjectLabel && storySeedPlan.subjectLabel !== "unknown"
      ? subjectDisplay(storySeedPlan.subjectLabel).toLowerCase()
      : "drawing";
  const lessWords = playbackStyle === "less_words";
  const drawingBuildMode = args.drawingBuildMode || "shape";
  const actionSelection = storySeedPlan?.magicChoices;
  const drawingEssence = storySeedPlan?.drawingEssence;
  const sceneCompletion = storySeedPlan?.sceneCompletion;
  const visualProfile = buildSubjectVisualProfile(subjectName, drawingEssence);
  const subjectStorySteps = buildSubjectMagicStorySteps(subjectName);
  const completedWorldSteps = buildCompletedWorldStorySteps(subjectName, sceneCompletion);
  const completedWorldStoryboard = buildCompletedWorldStoryboard(subjectName, sceneCompletion);
  const openingDurations = getMagicOpeningDurations(
    visualProfile.template,
    playbackStyle
  );
  const developmentalFlow = buildMagicDevelopmentFlow({
    subjectName,
    actionSelection,
    sceneCompletion,
  });
  const postPlaybackBranches = buildMagicPostPlaybackBranches({
    subjectName,
    actionSelection,
  });
  const actionSteps = actionSelection
    ? buildMagicActionStorySteps(subjectName, actionSelection)
    : null;
  const steps = args.storySteps.filter(Boolean).slice(0, 3);
  const safeSteps =
    actionSteps
      ? actionSteps
      : completedWorldSteps
        ? completedWorldSteps
      : subjectStorySteps
        ? subjectStorySteps
      : steps.length === 3
      ? steps
      : [
          steps[0] || `${subjectDisplay(subjectName)} is here.`,
          steps[1] || `${subjectDisplay(subjectName)} shows a feeling.`,
          steps[2] || `${subjectDisplay(subjectName)} moves to the next part.`,
        ];

  const storyboardSource =
    completedWorldStoryboard && completedWorldStoryboard.length
      ? completedWorldStoryboard
      : [
          { title: "Beginning", text: safeSteps[0] },
          { title: "Middle", text: safeSteps[1] },
          { title: "Next part", text: safeSteps[2] },
        ];

  const storyboard: Array<MiniStoryboardBeat & { supports?: string[]; worldTag?: string }> =
    storyboardSource.map((beat, idx) => ({
      title: beat.title,
      text: beat.text,
      icon: iconForStorySeed(
        subjectName,
        storySeedPlan?.theme,
        storySeedPlan?.mood,
        idx === 0 ? "beginning" : idx === 1 ? "middle" : "next",
        actionSelection
      ),
      motion:
        beat.motion ||
        motionForStorySeed(
          subjectName,
          storySeedPlan?.motionStyle,
          idx === 0 ? "beginning" : idx === 1 ? "middle" : "next",
          actionSelection
        ),
      supports: beat.supports,
      worldTag: beat.worldTag,
    }));
  const fullStoryboard =
    playbackStyle === "more_teaching"
      ? [
          ...storyboard,
          {
            title: "Your turn",
            text: "What happens next?",
            icon: "sparkle",
            motion: "point",
          } satisfies MiniStoryboardBeat,
        ]
      : storyboard;

  const frames: MiniSemanticFrame[] = fullStoryboard.map((beat, idx) => ({
    caption:
      idx === 0
        ? lessWords
          ? ""
          : playbackStyle === "more_teaching"
          ? `${subjectDisplay(subjectName)} is here.`
          : ""
        : idx === 1
          ? lessWords
            ? ""
            : playbackStyle === "more_calming"
            ? ""
            : playbackStyle === "more_teaching"
              ? `${subjectDisplay(subjectName)} shows a feeling.`
              : actionSelection
                ? ""
                : ""
          : idx === 3
            ? "Choose the next part."
            : lessWords
            ? ""
            : playbackStyle === "more_teaching"
            ? `${subjectDisplay(subjectName)} moves next.`
            : actionSelection
              ? ""
              : "",
    icon: beat.icon,
    motion: beat.motion,
    props: [
      subjectDisplay(subjectName),
      drawingBuildMode === "detail" ? "detail_focus" : "shape_focus",
      `world:${visualProfile.family}`,
      `accent:${visualProfile.accent}`,
      `template:${visualProfile.template}`,
      drawingEssence?.layout ? `layout:${drawingEssence.layout}` : "",
      drawingEssence?.silhouette ? `silhouette:${drawingEssence.silhouette}` : "",
      drawingEssence?.energy ? `energy:${drawingEssence.energy}` : "",
      drawingEssence?.complexity ? `complexity:${drawingEssence.complexity}` : "",
      actionSelection ? `move:${actionSelection.move}` : "",
      actionSelection ? `feel:${actionSelection.feel}` : "",
      actionSelection ? `next:${actionSelection.next}` : "",
      ...(((beat as MiniStoryboardBeat & { supports?: string[] }).supports || sceneCompletion?.elements || []).map(
        (item) => `support:${item}`
      )),
      ((beat as MiniStoryboardBeat & { worldTag?: string }).worldTag || sceneCompletion?.worldTag)
        ? `worldtag:${(beat as MiniStoryboardBeat & { worldTag?: string }).worldTag || sceneCompletion?.worldTag}`
        : "",
    ].filter(Boolean) as string[],
    say: "",
    durationMs:
      playbackStyle === "more_calming"
        ? idx === 0
          ? openingDurations.first
          : idx === 1
            ? openingDurations.second
            : idx === 2
              ? 1650
              : 1700
        : playbackStyle === "more_teaching"
          ? idx === 0
            ? Math.max(openingDurations.first, 920)
            : idx === 1
              ? Math.max(openingDurations.second, 1180)
              : idx === 2
                ? 1450
                : idx === 3
                  ? 1520
                  : 1650
          : idx === 0
            ? openingDurations.first
            : idx === 1
              ? openingDurations.second
              : idx === 2
                ? 1380
                : idx === 3
                  ? 1460
                  : 1500,
    backdropStrokes: args.backdropStrokes,
    backdropOpacity:
      actionSelection?.feel === "sleepy"
        ? 0.1
        : actionSelection?.feel === "happy"
          ? 0.24
          : visualProfile.template === "sun_bloom"
            ? 0.26
            : visualProfile.template === "sky_drift"
              ? 0.18
              : visualProfile.template === "rooted_sway"
                ? 0.2
        : playbackStyle === "more_story"
        ? 0.2
        : playbackStyle === "more_calming"
          ? 0.14
          : playbackStyle === "less_words"
            ? 0.06
          : 0.18,
    backdropShiftX:
      buildBackdropShift(idx, playbackStyle).x +
      (visualProfile.template === "sky_drift"
        ? idx === 0
          ? 5
          : 9
        : visualProfile.template === "rainbow_day"
          ? idx === 0
            ? 4
            : 7
        : visualProfile.template === "sun_bloom"
          ? idx === 0
            ? -3
            : 4
          : visualProfile.template === "rooted_sway"
            ? idx === 1
              ? -2
              : 1
            : visualProfile.template === "active_imagination"
              ? idx === 1
                ? 6
                : 3
              : 0) +
      (drawingEssence?.silhouette === "wide"
        ? idx === 2
          ? 5
          : 2
        : drawingEssence?.silhouette === "tall"
          ? idx === 2
            ? -3
            : -1
          : 0) +
      (actionSelection?.next === "sky" ? 6 : actionSelection?.next === "home" ? -4 : 0),
    backdropShiftY:
      buildBackdropShift(idx, playbackStyle).y +
      (visualProfile.template === "sun_bloom"
        ? idx === 0
          ? -8
          : -4
        : visualProfile.template === "rooted_sway"
          ? idx === 0
            ? 4
            : 8
          : visualProfile.template === "close_character"
            ? idx === 1
              ? -2
              : 2
            : 0) +
      (drawingEssence?.layout === "top"
        ? -6
        : drawingEssence?.layout === "bottom"
          ? 6
          : 0) +
      (actionSelection?.move === "jump"
        ? -6
        : actionSelection?.move === "float"
          ? -2
          : 0),
    transition:
      idx === 0
        ? visualProfile.template === "sun_bloom"
          ? "feeling"
          : "wake"
        : idx === 1
          ? visualProfile.template === "rooted_sway"
            ? "wake"
            : "feeling"
          : "next_step",
    neutralStage: true,
  }));

  const storyStepsForMovie =
    playbackStyle === "more_teaching"
      ? [...safeSteps, "What happens next?"]
      : safeSteps;

  return {
    title: args.title,
    fps: 12,
    frames,
    musicKind: "magic",
    musicTrackId: args.musicTrackId,
    story: args.story,
    storySteps: storyStepsForMovie,
    autoSpeak: false,
    showStrokes: false,
    showIcon: false,
    stepLabels: fullStoryboard.map((beat) => beat.title),
    stepStarts:
      playbackStyle === "more_teaching" ? [0, 1, 2, 3] : [0, 1, 2],
    visualSteps: fullStoryboard.map((beat) => ({
      icon: beat.icon || "sparkle",
      motion: beat.motion || "wave",
      label: beat.title,
    })),
    storyboard: fullStoryboard,
    pacing: buildDrawingMagicPacing(args.profileSummary),
    branchChoices: postPlaybackBranches.length ? postPlaybackBranches : args.branchChoices,
    saveArcLabel: args.saveArcLabel,
    drawingFocusMode: true,
    developmentalFlow,
    speechPrompts: developmentalFlow.speechSupports,
  };
}
function makeMagicMovieFromOffline(
  offlineMovie: MiniMovie,
  kidName: string,
  storyOverride?: StoryOverride,
  profileSummary?: DrawingProfileSummary | null,
  storySeedPlan?: StorySeedPlan,
  branchChoices?: MiniBranchChoice[],
  drawingBuildMode?: "shape" | "detail",
  diagnosticOverlay?: MiniMovieDiagnosticOverlay
): MiniMovie {
  const serverTitle = storyOverride?.title ? String(storyOverride.title) : "";
  const serverStory = storyOverride?.story ? String(storyOverride.story) : "";
  const serverBeats = Array.isArray(storyOverride?.beats)
    ? storyOverride.beats
    : null;
  const emotionQ = storyOverride?.emotionQuestion
    ? String(storyOverride.emotionQuestion)
    : "";

  const beats =
    serverBeats && serverBeats.length === 3
      ? serverBeats
      : [
          DEFAULT_MAGIC_STORY_STEPS(kidName)[0],
          emotionQ || DEFAULT_MAGIC_STORY_STEPS(kidName)[1],
          DEFAULT_MAGIC_STORY_STEPS(kidName)[2],
        ];

  const emotionHint = storyOverride?.emotionHint
    ? String(storyOverride.emotionHint)
    : "";
  const lowLanguage = Boolean(profileSummary?.fewerWords);
  const visualFirst = Boolean(profileSummary?.usesVisualSupports);
  const moreConcrete = profileSummary?.teachingStrictness === "more_concrete";
  const playbackStyle = profileSummary?.magicPlaybackStyle || "more_story";
  const backdropStrokes = buildSceneBackdropFromOfflineMovie(offlineMovie);
  const subjectLabel = String(storySeedPlan?.subjectLabel || "").trim().toLowerCase();
  const subjectName =
    subjectLabel && subjectLabel !== "unknown"
      ? subjectDisplay(subjectLabel).toLowerCase()
      : "drawing";
  const subjectBlueprint = buildSubjectStoryBlueprint(subjectName);
  const baseStory = serverStory || String(offlineMovie?.story ?? "");
  const storyWithHint = baseStory
    ? emotionHint
      ? `${baseStory} ${emotionHint}`
      : baseStory
    : storySeedPlan?.intro ||
      "Your drawing became a little world. Tell me: what is this world called, and who lives there?";
  const actionSteps = storySeedPlan?.magicChoices
    ? buildMagicActionStorySteps(subjectName, storySeedPlan.magicChoices)
    : null;
  const useServerBeats =
    serverBeats &&
    serverBeats.length === 3 &&
    !serverBeats.some((beat) => isGenericMagicBeat(String(beat || ""), subjectName));
  const adaptedSteps =
    actionSteps
      ? actionSteps
      : useServerBeats
      ? serverBeats
      : lowLanguage
        ? visualFirst
        ? [
            `${subjectDisplay(subjectName)} is here.`,
            `${subjectDisplay(subjectName)} shows a feeling.`,
            `${subjectDisplay(subjectName)} moves next.`,
          ]
        : [
            `${subjectDisplay(subjectName)} is here.`,
            `It shows a feeling.`,
            `It moves next.`,
          ]
        : moreConcrete
          ? [
              `${subjectDisplay(subjectName)} is the big part.`,
              `${subjectDisplay(subjectName)} shows a feeling.`,
              `${subjectDisplay(subjectName)} takes one small step.`,
            ]
          : playbackStyle === "more_calming"
            ? [
                `${subjectDisplay(subjectName)} is here.`,
                `Stay with one feeling.`,
                `${subjectDisplay(subjectName)} takes one small next step.`,
              ]
            : playbackStyle === "more_teaching"
              ? [
                  subjectBlueprint.opening,
                  subjectBlueprint.scene,
                  `${subjectDisplay(subjectName)} shows what happens next.`,
                ]
              : [
                  subjectBlueprint.opening,
                  subjectBlueprint.scene,
                  `${subjectDisplay(subjectName)} moves into the next part of the story.`,
                ];
  const seededSteps = storySeedPlan
    ? actionSteps ||
      [
        storySeedPlan.openingLine || adaptedSteps[0],
        storySeedPlan.scenePlan[0]?.text || adaptedSteps[1],
        adaptedSteps[2],
      ]
    : adaptedSteps;

  const movie = buildSemanticMagicMovie({
    title:
      serverTitle ||
      storySeedPlan?.title ||
      String(offlineMovie?.title ?? "My Drawing"),
    story: storyWithHint,
    storySteps: seededSteps,
    storySeedPlan,
    profileSummary,
    musicTrackId: offlineMovie?.musicTrackId,
    backdropStrokes,
    branchChoices,
    saveArcLabel: "Save this story arc",
    drawingBuildMode,
  });
  return {
    ...movie,
    diagnosticOverlay:
      diagnosticOverlay || buildMagicDiagnosticOverlay({ state: "local" }),
  };
}

type FetchResult =
  | { ok: true; status: number; body: any }
  | { ok: false; status: number; body: any };

type MagicServerState = "idle" | "connected" | "offline";
type MagicEngineState = "idle" | "connecting" | "ai_clip" | "ai_story" | "local";
type MagicFetchDebugInfo = {
  url: string;
  status: number;
  ok: boolean;
  error?: string;
  message?: string;
};

type MagicAnimationOutput = {
  title?: string;
  story?: string;
  beats?: string[];
  subjectLabel?: string;
  recognizedSubjects?: string[];
  recognizedObjects?: Array<{
    id: string;
    label: string;
    confidence: number;
    role?: "hero" | "support" | "background";
    bbox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
    feelingHint?: string;
    motionHint?: string;
  }>;
  engineReasoning?: {
    engineCase?: string;
    phase?: string;
    providerStatus?: string;
    providerUrl?: string;
    strokeSummary?: {
      strokeCount?: number;
      archLikeCount?: number;
      colors?: string[];
    };
  };
  debug?: {
    providerConfigured?: boolean;
    providerUrl?: string | null;
    branch?: string;
    providerStatus?: string;
    engineCase?: string | null;
    drawingBrain?: {
      primary?: string;
      confidence?: number;
      mood?: string;
      family?: string;
      renderFamily?: string;
      worldFamily?: string;
      worldVariant?: string;
      anchorMode?: string;
      fallbackReason?: string;
      candidates?: Array<{
        type: string;
        score: number;
        family?: string;
      }>;
    };
    providerPlan?: {
      family?: string;
      worldFamily?: string;
      worldVariant?: string;
      setting?: string;
      visualStyle?: string;
      completionTargets?: string[];
    };
  };
  storyWorld?: {
    worldFamily?:
      | "sky_world"
      | "nature_world"
      | "home_world"
      | "character_world"
      | "feeling_world"
      | "imagination_world"
      | "transport_world"
      | "garden_world"
      | "underwater_world"
      | "space_world"
      | "magic_world"
      | "sky_travel_world";
    worldVariant?: string;
    setting?: string;
    emotionalGoal?: string;
    communicationIntent?: string;
    completionTargets?: string[];
    visualStyle?: string;
    anchorMode?: string;
    mood?: string;
  };
  mood?: Mood;
  theme?: Theme;
  motionStyle?: MotionStyle;
  intro?: string;
  openingLine?: string;
  prompt?: string;
  emotionHint?: string;
  emotionQuestion?: string;
  sceneCompletion?: Partial<StorySceneCompletion>;
  magicChoices?: Partial<MagicActionSelection>;
  animationPlan?: {
    engine?: "semantic_story" | "generated_clip";
    visualApproach?: string;
    clipUrl?: string;
    posterUrl?: string;
    durationSec?: number;
    clip?: {
      clipUrl?: string;
      posterUrl?: string;
      frameUrls?: string[];
      frameDurationMs?: number;
      durationSec?: number;
      mimeType?: string;
      audioMode?: string;
    };
    sceneFrames?: Array<{
      id: string;
      label: string;
      durationMs: number;
      motion: string;
      caption?: string;
      props?: string[];
    }>;
  };
};

function isAbortLikeError(error: unknown) {
  const name = String((error as any)?.name ?? "");
  const message = String((error as any)?.message ?? "");
  return name === "AbortError" || message.toLowerCase().includes("aborted");
}

async function fetchJsonWithTimeout(
  url: string,
  body: any,
  ms = 8000
): Promise<FetchResult> {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), ms);

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = JSON.parse(text);
    } catch {}

    if (!res.ok) return { ok: false, status: res.status, body: parsed };
    return { ok: true, status: res.status, body: parsed };
  } catch (error: any) {
    if (isAbortLikeError(error)) {
      return {
        ok: false,
        status: 0,
        body: { error: "aborted", message: "Request timed out." },
      };
    }

    return {
      ok: false,
      status: 0,
      body: {
        error: "network_error",
        message: String(error?.message || error || "Network request failed."),
      },
    };
  } finally {
    clearTimeout(t);
  }
}

async function postJsonWithCandidates(
  urls: string[],
  pathSuffix: string,
  body: any,
  ms = 8000
): Promise<FetchResult> {
  const candidates = urls
    .map((base) => String(base || "").trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (!candidates.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "server_unconfigured",
        message: "Magic server is not configured.",
      },
    };
  }

  let lastResult: FetchResult | null = null;
  for (const base of candidates) {
    const result = await fetchJsonWithTimeout(`${base}${pathSuffix}`, body, ms);
    lastResult = result;
    if (result.ok) return result;
    if (result.status && result.status !== 0) return result;
  }

  return (
    lastResult || {
      ok: false,
      status: 0,
      body: {
        error: "network_error",
        message: "Network request failed.",
      },
    }
  );
}

async function getJsonWithCandidates(
  urls: string[],
  pathSuffix: string
): Promise<FetchResult> {
  const candidates = urls
    .map((base) => String(base || "").trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (!candidates.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "server_unconfigured",
        message: "Magic server is not configured.",
      },
    };
  }

  let lastResult: FetchResult | null = null;
  for (const base of candidates) {
    try {
      const res = await fetch(`${base}${pathSuffix}`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const text = await res.text();
      let parsed: any = text;
      try {
        parsed = JSON.parse(text);
      } catch {}
      const result: FetchResult = res.ok
        ? { ok: true, status: res.status, body: parsed }
        : { ok: false, status: res.status, body: parsed };
      lastResult = result;
      if (result.ok) return result;
      if (result.status && result.status !== 0) return result;
    } catch (error: any) {
      lastResult = {
        ok: false,
        status: 0,
        body: {
          error: "network_error",
          message: String(error?.message || error || "Network request failed."),
        },
      };
    }
  }

  return (
    lastResult || {
      ok: false,
      status: 0,
      body: {
        error: "network_error",
        message: "Network request failed.",
      },
    }
  );
}

async function fetchMagicStoryFromServer(args: any, serverUrl = SERVER_URL) {
  const candidateUrls = buildServerUrlCandidates(serverUrl, SERVER_URL);
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "server_unconfigured",
        message: "Magic server is not configured.",
      },
    } as FetchResult;
  }
  return postJsonWithCandidates(candidateUrls, "/v1/story", args, 8000);
}

async function fetchMagicStoryConfirmFromServer(args: any, serverUrl = SERVER_URL) {
  const candidateUrls = buildServerUrlCandidates(serverUrl, SERVER_URL);
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "server_unconfigured",
        message: "Magic server is not configured.",
      },
    } as FetchResult;
  }
  return postJsonWithCandidates(candidateUrls, "/v1/story/confirm", args, 8000);
}

async function fetchMagicAnimationFromServer(args: any, engineUrl = MAGIC_ENGINE_URL) {
  const candidateUrls = buildServerUrlCandidates(
    engineUrl,
    MAGIC_ENGINE_URL || SERVER_URL
  );
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "engine_unconfigured",
        message: "Magic animation engine is not configured.",
      },
    } as FetchResult;
  }
  return postJsonWithCandidates(candidateUrls, "/v1/animate", args, 45000);
}

const ASYNC_MAGIC_SUBJECTS = new Set([
  "rainbow",
  "cloud",
  "sun",
  "tree",
  "house",
  "person",
  "car",
  "flower",
  "bird",
  "plane",
  "fish",
  "star",
  "ball",
  "dog",
  "cat",
  "moon",
  "boat",
  "rocket",
  "abstract_magic",
]);
const ASYNC_MAGIC_SUBJECT_CONFIDENCE_MIN = 0.6;

const ASYNC_MAGIC_SUBJECT_ALIASES: Record<string, string> = {
  home: "house",
  human: "person",
  child: "person",
  kid: "person",
  boy: "person",
  girl: "person",
  man: "person",
  woman: "person",
  vehicle: "car",
  truck: "car",
  automobile: "car",
  bus: "car",
  airplane: "plane",
  jet: "plane",
  spaceship: "rocket",
  ship: "rocket",
  sea: "fish",
  ocean: "fish",
  water: "fish",
  plant: "flower",
  bloom: "flower",
  petal: "flower",
  birds: "bird",
  planes: "plane",
  fishes: "fish",
  dogs: "dog",
  cats: "cat",
  moons: "moon",
  boats: "boat",
  stars: "star",
  rockets: "rocket",
  magic: "abstract_magic",
  abstract: "abstract_magic",
};

function normalizeAsyncMagicSubjectLabel(value: any) {
  const label = String(value || "").trim().toLowerCase();
  if (!label) return "";
  return ASYNC_MAGIC_SUBJECT_ALIASES[label] || label;
}

function countRainbowArchLikeStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 3) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = maxX - minX;
    const height = maxY - minY;
    if (width < 0.08 || height < 0.05) return false;
    const firstY = ys[0];
    const lastY = ys[ys.length - 1];
    const topY = minY;
    const archHeight = Math.max(firstY, lastY) - topY;
    return firstY - topY > 0.02 && lastY - topY > 0.02 && archHeight >= 0.03;
  }).length;
}

function countLoopLikeStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 4) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const width = maxX - minX;
    const height = maxY - minY;
    if (width < 0.04 || height < 0.04) return false;
    const closeDistance = Math.hypot(xs[0] - xs[xs.length - 1], ys[0] - ys[ys.length - 1]);
    return closeDistance <= Math.max(width, height) * 0.42;
  }).length;
}

function countTallStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 2) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    return height >= 0.14 && height >= width * 1.4;
  }).length;
}

function countLimbLikeStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 2) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    return width >= 0.06 && height >= 0.06 && Math.abs(width - height) >= 0.02;
  }).length;
}

function countRoofLikeStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 3) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    if (width < 0.12 || height < 0.05) return false;
    const apexY = Math.min(...ys);
    const apexIndex = ys.findIndex((value) => value === apexY);
    if (apexIndex <= 0 || apexIndex >= ys.length - 1) return false;
    const firstY = ys[0];
    const lastY = ys[ys.length - 1];
    const endDrop = Math.min(firstY, lastY) - apexY;
    return endDrop >= 0.03;
  }).length;
}

function countHorizontalBaseStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 2) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    return width >= 0.1 && height <= Math.max(0.045, width * 0.38);
  }).length;
}

function countWideStrokes(strokeList: any[]) {
  return strokeList.filter((stroke: any) => {
    const path = Array.isArray(stroke?.path) ? stroke.path : [];
    if (path.length < 2) return false;
    const xs = path.map((point: any) => Number(Array.isArray(point) ? point[0] : point?.x ?? 0));
    const ys = path.map((point: any) => Number(Array.isArray(point) ? point[1] : point?.y ?? 0));
    const width = Math.max(...xs) - Math.min(...xs);
    const height = Math.max(...ys) - Math.min(...ys);
    return width >= 0.16 && width >= Math.max(0.05, height * 1.8);
  }).length;
}

function looksLikePersonFigure(strokeList: any[]) {
  const loopLikeCount = countLoopLikeStrokes(strokeList);
  const tallStrokeCount = countTallStrokes(strokeList);
  const limbLikeCount = countLimbLikeStrokes(strokeList);
  return loopLikeCount >= 1 && tallStrokeCount >= 1 && (strokeList.length >= 3 || limbLikeCount >= 1);
}

function looksLikeChildFigureLoose(strokeList: any[]) {
  const loopLikeCount = countLoopLikeStrokes(strokeList);
  const tallStrokeCount = countTallStrokes(strokeList);
  const limbLikeCount = countLimbLikeStrokes(strokeList);
  const wideStrokeCount = countWideStrokes(strokeList);
  const horizontalBaseCount = countHorizontalBaseStrokes(strokeList);
  return (
    (loopLikeCount >= 1 && (tallStrokeCount >= 1 || limbLikeCount >= 2)) ||
    (strokeList.length >= 3 &&
      loopLikeCount >= 1 &&
      limbLikeCount >= 1 &&
      wideStrokeCount <= 1 &&
      horizontalBaseCount <= 1)
  );
}

function looksLikeHouseFigure(strokeList: any[]) {
  const roofLikeCount = countRoofLikeStrokes(strokeList);
  const horizontalBaseCount = countHorizontalBaseStrokes(strokeList);
  return roofLikeCount >= 1 && (horizontalBaseCount >= 1 || strokeList.length >= 3);
}

function looksLikeCarFigure(strokeList: any[]) {
  const loopLikeCount = countLoopLikeStrokes(strokeList);
  const wideStrokeCount = countWideStrokes(strokeList);
  const horizontalBaseCount = countHorizontalBaseStrokes(strokeList);
  return (
    (wideStrokeCount >= 1 && loopLikeCount >= 1) ||
    (horizontalBaseCount >= 1 && loopLikeCount >= 2)
  );
}

function looksLikeDogFigure(strokeList: any[]) {
  const loopLikeCount = countLoopLikeStrokes(strokeList);
  const wideStrokeCount = countWideStrokes(strokeList);
  const horizontalBaseCount = countHorizontalBaseStrokes(strokeList);
  const limbLikeCount = countLimbLikeStrokes(strokeList);
  const tallStrokeCount = countTallStrokes(strokeList);
  return (
    wideStrokeCount >= 1 &&
    (loopLikeCount >= 1 || limbLikeCount >= 2) &&
    (horizontalBaseCount >= 1 || limbLikeCount >= 3) &&
    tallStrokeCount <= 2
  );
}

function buildCarDogTraits(strokeList: any[]) {
  const strokes = Array.isArray(strokeList) ? strokeList : [];
  const loopLikeCount = countLoopLikeStrokes(strokes);
  const wideStrokeCount = countWideStrokes(strokes);
  const horizontalBaseCount = countHorizontalBaseStrokes(strokes);
  const limbLikeCount = countLimbLikeStrokes(strokes);
  const tallStrokeCount = countTallStrokes(strokes);
  const strokeCount = strokes.length;

  const wheelEvidence = clamp01(
    Math.min(1, loopLikeCount / 2) *
      (wideStrokeCount >= 1 || horizontalBaseCount >= 1 ? 1 : 0.55)
  );
  const lowWideBodyEvidence = clamp01(
    wideStrokeCount >= 1 ? 0.55 + Math.min(0.45, (wideStrokeCount - 1) * 0.22) : 0
  );
  const baselineEvidence = clamp01(
    horizontalBaseCount >= 1
      ? 0.45 + Math.min(0.4, (horizontalBaseCount - 1) * 0.18)
      : 0
  );
  const horizontalStructureEvidence = clamp01(
    wideStrokeCount * 0.34 + horizontalBaseCount * 0.36 + loopLikeCount * 0.08
  );
  const limbEvidence = clamp01(limbLikeCount / 3);
  const headBodyEvidence = clamp01(
    (loopLikeCount >= 1 ? 0.42 : 0) +
      (wideStrokeCount >= 1 ? 0.24 : 0) +
      (strokeCount >= 3 ? 0.18 : 0) +
      (tallStrokeCount <= 2 ? 0.12 : 0)
  );
  const tailEarEvidence = clamp01(
    (limbLikeCount >= 2 ? 0.26 : 0) +
      (strokeCount >= 4 ? 0.16 : 0) +
      (loopLikeCount >= 1 && wideStrokeCount >= 1 ? 0.16 : 0) +
      (tallStrokeCount <= 2 ? 0.12 : 0)
  );
  const animalPostureEvidence = clamp01(
    (wideStrokeCount >= 1 ? 0.34 : 0) +
      Math.min(0.32, limbLikeCount * 0.12) +
      (tallStrokeCount <= 2 ? 0.18 : 0) +
      (horizontalBaseCount >= 1 ? 0.08 : 0)
  );

  const carScore = clamp01(
    wheelEvidence * 0.34 +
      lowWideBodyEvidence * 0.27 +
      baselineEvidence * 0.19 +
      horizontalStructureEvidence * 0.2 -
      limbEvidence * 0.08
  );
  const dogScore = clamp01(
    limbEvidence * 0.28 +
      headBodyEvidence * 0.27 +
      tailEarEvidence * 0.18 +
      animalPostureEvidence * 0.2 +
      Math.min(0.07, loopLikeCount * 0.04) -
      wheelEvidence * 0.08
  );

  return {
    wheelEvidence,
    lowWideBodyEvidence,
    baselineEvidence,
    horizontalStructureEvidence,
    limbEvidence,
    headBodyEvidence,
    tailEarEvidence,
    animalPostureEvidence,
    carScore,
    dogScore,
  };
}

function looksLikeFlowerFigure(strokeList: any[]) {
  const loopLikeCount = countLoopLikeStrokes(strokeList);
  const tallStrokeCount = countTallStrokes(strokeList);
  const limbLikeCount = countLimbLikeStrokes(strokeList);
  const wideStrokeCount = countWideStrokes(strokeList);
  return (
    (loopLikeCount >= 2 && tallStrokeCount >= 1 && limbLikeCount <= 2) ||
    (loopLikeCount >= 1 && tallStrokeCount >= 1 && wideStrokeCount === 0)
  );
}

async function fetchSubjectJobCreateFromServer(
  subject: string,
  args: any,
  engineUrl = MAGIC_ENGINE_URL
) {
  const candidateUrls = buildServerUrlCandidates(
    engineUrl,
    MAGIC_ENGINE_URL || SERVER_URL
  );
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "engine_unconfigured",
        message: "Magic animation engine is not configured.",
      },
    } as FetchResult;
  }
  return postJsonWithCandidates(
    candidateUrls,
    `/v1/${encodeURIComponent(subject)}/jobs`,
    args,
    12000
  );
}

async function fetchSubjectJobStatusFromServer(
  subject: string,
  jobId: string,
  engineUrl = MAGIC_ENGINE_URL
) {
  const candidateUrls = buildServerUrlCandidates(
    engineUrl,
    MAGIC_ENGINE_URL || SERVER_URL
  );
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "engine_unconfigured",
        message: "Magic animation engine is not configured.",
      },
    } as FetchResult;
  }
  return getJsonWithCandidates(
    candidateUrls,
    `/v1/${encodeURIComponent(subject)}/jobs/${encodeURIComponent(jobId)}`
  );
}

async function fetchSubjectJobResultFromServer(
  subject: string,
  jobId: string,
  engineUrl = MAGIC_ENGINE_URL
) {
  const candidateUrls = buildServerUrlCandidates(
    engineUrl,
    MAGIC_ENGINE_URL || SERVER_URL
  );
  if (!candidateUrls.length) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "engine_unconfigured",
        message: "Magic animation engine is not configured.",
      },
    } as FetchResult;
  }
  return getJsonWithCandidates(
    candidateUrls,
    `/v1/${encodeURIComponent(subject)}/jobs/${encodeURIComponent(jobId)}/result`
  );
}

function getAsyncMagicSubjectDecision(args: any) {
  const drawing = args && typeof args === "object" ? args.drawing || {} : {};
  const storyContext =
    args && typeof args === "object" && args.storyContext && typeof args.storyContext === "object"
      ? args.storyContext
      : {};
  const storySeedPlan =
    storyContext.storySeedPlan && typeof storyContext.storySeedPlan === "object"
      ? storyContext.storySeedPlan
      : {};
  const subjectGuess = normalizeAsyncMagicSubjectLabel(drawing.subjectGuess);
  const plannedSubject = normalizeAsyncMagicSubjectLabel(storySeedPlan.subjectLabel);
  const subjectLocked = drawing.subjectLocked === true || storySeedPlan.subjectLocked === true;
  const recognition =
    drawing && drawing.recognition && typeof drawing.recognition === "object"
      ? drawing.recognition
      : null;
  const recognitionPrimary = normalizeAsyncMagicSubjectLabel(
    recognition?.renderFamily || recognition?.primaryLabel || ""
  );
  const recognitionConfidence = Math.max(
    0,
    Math.min(
      1,
      Number.isFinite(Number(recognition?.confidence))
        ? Number(recognition.confidence)
        : 0
    )
  );
  const subjectConfidence = Math.max(
    0,
    Math.min(
      1,
      Number.isFinite(Number(drawing.subjectConfidence))
        ? Number(drawing.subjectConfidence)
        : Number.isFinite(Number(storySeedPlan.subjectConfidence))
          ? Number(storySeedPlan.subjectConfidence)
          : 0
    )
  );
  const recognized = Array.isArray(drawing.recognizedSubjects)
    ? drawing.recognizedSubjects.map((item: any) => normalizeAsyncMagicSubjectLabel(item))
    : [];
  const recognitionAlternates = Array.isArray(recognition?.alternateLabels)
    ? recognition.alternateLabels
        .map((item: any) => normalizeAsyncMagicSubjectLabel(item?.label))
        .filter(Boolean)
    : [];
  const dogAlternateConfidence = Array.isArray(recognition?.alternateLabels)
      ? Math.max(
          0,
          ...recognition.alternateLabels
          .filter(
            (item: any) =>
              normalizeAsyncMagicSubjectLabel(item?.label) === "dog"
          )
            .map((item: any) => Number(item?.confidence) || 0)
        )
      : 0;
  const carAlternateConfidence = Array.isArray(recognition?.alternateLabels)
    ? Math.max(
        0,
        ...recognition.alternateLabels
          .filter(
            (item: any) =>
              normalizeAsyncMagicSubjectLabel(item?.label) === "car"
          )
          .map((item: any) => Number(item?.confidence) || 0)
      )
    : 0;
  const personAlternateConfidence = Array.isArray(recognition?.alternateLabels)
      ? Math.max(
          0,
          ...recognition.alternateLabels
          .filter(
            (item: any) =>
              normalizeAsyncMagicSubjectLabel(item?.label) === "person"
          )
          .map((item: any) => Number(item?.confidence) || 0)
      )
    : 0;
  const strokeList = Array.isArray(drawing.strokes) ? drawing.strokes : [];
  const carDogTraits = buildCarDogTraits(strokeList);
  const rainbowArchCount = countRainbowArchLikeStrokes(strokeList);
  const wavesCandidate =
    plannedSubject === "waves" ||
    subjectGuess === "waves" ||
    recognized.includes("waves") ||
    recognitionPrimary === "waves" ||
    recognitionAlternates.includes("waves");
  const uniqueStrokeColors = new Set(
    strokeList
      .map((stroke: any) => String(stroke?.color || "").trim().toLowerCase())
      .filter(Boolean)
  ).size;
  return resolveDrawingFamilyDecision({
    subjectLocked,
    plannedSubject,
    subjectGuess,
    subjectConfidence,
    recognitionPrimary,
    recognitionConfidence,
    recognizedSubjects: recognized,
    recognitionAlternates,
    alternateLabels: Array.isArray(recognition?.alternateLabels) ? recognition.alternateLabels : [],
    dogAlternateConfidence,
    carAlternateConfidence,
    personAlternateConfidence,
    wavesCandidate,
    rainbowArchCount,
    uniqueStrokeColors,
    strongPersonFigure: looksLikePersonFigure(strokeList),
    loosePersonFigure: looksLikeChildFigureLoose(strokeList),
    strongCarFigure: looksLikeCarFigure(strokeList),
    strongDogFigure: looksLikeDogFigure(strokeList),
    carDogTraits,
    strongFlowerFigure: looksLikeFlowerFigure(strokeList),
    strongHouseFigure: looksLikeHouseFigure(strokeList),
    supportedAsyncSubjects: Array.from(ASYNC_MAGIC_SUBJECTS),
    confidenceThreshold: ASYNC_MAGIC_SUBJECT_CONFIDENCE_MIN,
  });
}

function getAsyncMagicSubject(args: any) {
  return String(getAsyncMagicSubjectDecision(args)?.requestedAsyncSubject || "").trim();
}

function formatBrainPercent(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "n/a";
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

async function fetchMagicAnimationViaSubjectJob(
  subject: string,
  args: any,
  engineUrl = MAGIC_ENGINE_URL
) {
  const requestId = String(args?.requestId || "").trim();
  logMagicRequestDebug("subject_job_create_start", {
    requestId,
    subject,
    drawingSignature: String(args?.drawing?.signature || ""),
    subjectGuess: String(args?.drawing?.subjectGuess || ""),
    subjectConfidence: Number(args?.drawing?.subjectConfidence ?? 0),
    subjectLocked: args?.drawing?.subjectLocked === true,
  });
  const createResult = await fetchSubjectJobCreateFromServer(subject, args, engineUrl);
  if (!createResult.ok) return createResult;

  const jobId = String(createResult.body?.job?.id || "").trim();
  const returnedRequestId = String(createResult.body?.job?.requestId || "").trim();
  logMagicRequestDebug("subject_job_create_ok", {
    requestId,
    returnedRequestId,
    subject,
    jobId,
    serverSubject: String(createResult.body?.job?.subjectLabel || ""),
    drawingSignature: String(createResult.body?.job?.drawingSignature || ""),
  });
  if (!jobId) {
    return {
      ok: false,
      status: 0,
      body: {
        error: "subject_job_missing_id",
        message: `${subject} generation job did not return an id.`,
      },
    } as FetchResult;
  }

  const startedAt = Date.now();
  const timeoutMs = 45000;
  while (Date.now() - startedAt < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    const statusResult = await fetchSubjectJobStatusFromServer(subject, jobId, engineUrl);
    if (!statusResult.ok) return statusResult;
    const status = String(statusResult.body?.job?.status || "").trim().toLowerCase();
    logMagicRequestDebug("subject_job_status", {
      requestId,
      subject,
      jobId,
      returnedRequestId: String(statusResult.body?.job?.requestId || ""),
      status,
      stage: String(statusResult.body?.job?.stage || ""),
      progress: Number(statusResult.body?.job?.progress ?? 0),
    });
    if (status === "completed") {
      const result = await fetchSubjectJobResultFromServer(subject, jobId, engineUrl);
      const resultJobId = String(result.body?.job?.id || "").trim();
      const resultRequestId = String(result.body?.job?.requestId || "").trim();
      logMagicRequestDebug("subject_job_result", {
        requestId,
        resultRequestId,
        subject,
        jobId: resultJobId || jobId,
        title: String(result.body?.output?.title || result.body?.title || ""),
        clipUrl:
          String(
            result.body?.output?.animationPlan?.clipUrl ||
              result.body?.output?.animationPlan?.clip?.clipUrl ||
              result.body?.animationPlan?.clipUrl ||
              result.body?.video_url ||
              ""
          ),
        posterUrl:
          String(
            result.body?.output?.animationPlan?.posterUrl ||
              result.body?.output?.animationPlan?.clip?.posterUrl ||
              result.body?.animationPlan?.posterUrl ||
              result.body?.poster_url ||
              ""
          ),
      });
      if (requestId && resultRequestId && requestId !== resultRequestId) {
        return {
          ok: false,
          status: 409,
          body: {
            error: "subject_job_request_mismatch",
            message: `Expected request ${requestId} but received ${resultRequestId}.`,
          },
        } as FetchResult;
      }
      return result;
    }
    if (status === "failed") {
      return {
        ok: false,
        status: 500,
        body: {
          error: "subject_job_failed",
          message: String(statusResult.body?.job?.error || `${subject} generation failed.`),
        },
      } as FetchResult;
    }
  }

  return {
    ok: false,
    status: 0,
    body: {
      error: "aborted",
      message: "Request timed out.",
    },
  } as FetchResult;
}

async function fetchMagicAnimationSmart(args: any, engineUrl = MAGIC_ENGINE_URL) {
  const familyDecision =
    args?.drawing?.familyResolver && typeof args.drawing.familyResolver === "object"
      ? args.drawing.familyResolver
      : getAsyncMagicSubjectDecision(args);
  const asyncSubject = String(familyDecision?.requestedAsyncSubject || "").trim();
  logMagicRequestDebug("subject_route_decision", {
    requestId: String(args?.requestId || ""),
    asyncSubject,
    subjectGuess: String(args?.drawing?.subjectGuess || ""),
    plannedSubject: String(args?.storyContext?.storySeedPlan?.subjectLabel || ""),
    subjectConfidence: Number(args?.drawing?.subjectConfidence ?? 0),
    subjectLocked:
      args?.drawing?.subjectLocked === true ||
      args?.storyContext?.storySeedPlan?.subjectLocked === true,
    recognizedSubjects: Array.isArray(args?.drawing?.recognizedSubjects)
      ? args.drawing.recognizedSubjects
      : [],
    recognitionPrimary: String(args?.drawing?.recognition?.primaryLabel || ""),
    recognitionRenderFamily: String(args?.drawing?.recognition?.renderFamily || ""),
    decisionReason: String(familyDecision?.decisionReason || ""),
    resolvedCategory: String(familyDecision?.category || ""),
    resolvedAnimationFamily: String(familyDecision?.animationFamily || ""),
    heroCompositionProfile: String(familyDecision?.heroCompositionProfile || ""),
  });
  const recognitionTraitDebug =
    args?.drawing?.recognition?.debug?.traitDebug &&
    typeof args.drawing.recognition.debug.traitDebug === "object"
      ? args.drawing.recognition.debug.traitDebug
      : null;
  if (recognitionTraitDebug) {
    logMagicRequestDebug("recognition_traits", {
      requestId: String(args?.requestId || ""),
      recognitionPrimary: String(args?.drawing?.recognition?.primaryLabel || ""),
      roundShape: Number(recognitionTraitDebug.roundShape ?? 0),
      tallBox: Number(recognitionTraitDebug.tallBox ?? 0),
      wideLowBody: Number(recognitionTraitDebug.wideLowBody ?? 0),
      closedLoopCount: Number(recognitionTraitDebug.closedLoopCount ?? 0),
      symmetry: Number(recognitionTraitDebug.symmetry ?? 0),
      verticalGroup: Number(recognitionTraitDebug.verticalGroup ?? 0),
      horizontalBase: Number(recognitionTraitDebug.horizontalBase ?? 0),
      limbEvidence: Number(recognitionTraitDebug.limbEvidence ?? 0),
      headBodyEvidence: Number(recognitionTraitDebug.headBodyEvidence ?? 0),
      roofEvidence: Number(recognitionTraitDebug.roofEvidence ?? 0),
      wheelEvidence: Number(recognitionTraitDebug.wheelEvidence ?? 0),
      faceLikeEvidence: Number(recognitionTraitDebug.faceLikeEvidence ?? 0),
      tailEarEvidence: Number(recognitionTraitDebug.tailEarEvidence ?? 0),
      wingEvidence: Number(recognitionTraitDebug.wingEvidence ?? 0),
      waveEvidence: Number(recognitionTraitDebug.waveEvidence ?? 0),
      skyArcEvidence: Number(recognitionTraitDebug.skyArcEvidence ?? 0),
      enclosedRectangle: Number(recognitionTraitDebug.enclosedRectangle ?? 0),
      smallKnobEvidence: Number(recognitionTraitDebug.smallKnobEvidence ?? 0),
      canvasPosition:
        recognitionTraitDebug.canvasPosition &&
        typeof recognitionTraitDebug.canvasPosition === "object"
          ? {
              x: Number(recognitionTraitDebug.canvasPosition.x ?? 0),
              y: Number(recognitionTraitDebug.canvasPosition.y ?? 0),
              topDensity: Number(recognitionTraitDebug.canvasPosition.topDensity ?? 0),
              bottomDensity: Number(recognitionTraitDebug.canvasPosition.bottomDensity ?? 0),
              centerDensity: Number(recognitionTraitDebug.canvasPosition.centerDensity ?? 0),
            }
          : undefined,
      sizeRatio:
        recognitionTraitDebug.sizeRatio &&
        typeof recognitionTraitDebug.sizeRatio === "object"
          ? {
              aspect: Number(recognitionTraitDebug.sizeRatio.aspect ?? 0),
              coverage: Number(recognitionTraitDebug.sizeRatio.coverage ?? 0),
              width: Number(recognitionTraitDebug.sizeRatio.width ?? 0),
              height: Number(recognitionTraitDebug.sizeRatio.height ?? 0),
            }
          : undefined,
      strokeCount: Number(recognitionTraitDebug.strokeCount ?? 0),
      roughness: Number(recognitionTraitDebug.roughness ?? 0),
    });
  }
  logMagicRequestDebug("requested_async_subject", {
    requestId: String(args?.requestId || ""),
    requestedAsyncSubject: asyncSubject || "",
    mediaJobRouteUsed: asyncSubject ? "subject_job" : "animate_route",
    fallbackChosen: false,
  });
  if (asyncSubject) {
    return fetchMagicAnimationViaSubjectJob(asyncSubject, args, engineUrl);
  }
  return fetchMagicAnimationFromServer(args, engineUrl);
}

function buildMagicFetchDebugInfo(result: FetchResult, engineUrl = MAGIC_ENGINE_URL): MagicFetchDebugInfo {
  const body = result && typeof result === "object" ? (result as any).body || {} : {};
  return {
    url: engineUrl ? `${engineUrl}/v1/animate` : "not set",
    status: typeof result?.status === "number" ? result.status : 0,
    ok: result?.ok === true,
    error: typeof body?.error === "string" ? body.error : undefined,
    message: typeof body?.message === "string" ? body.message : undefined,
  };
}

function isServerReachable(result: FetchResult) {
  return result.ok;
}

function normalizeMagicAnimationOutput(
  raw: any,
  engineUrl = MAGIC_ENGINE_URL || SERVER_URL
): MagicAnimationOutput | null {
  const output =
    raw?.output && typeof raw.output === "object"
      ? raw.output
      : raw?.result && typeof raw.result === "object"
        ? raw.result.output && typeof raw.result.output === "object"
          ? raw.result.output
          : raw.result
        : raw;
  if (!output || typeof output !== "object") return null;
  const debug = raw?.debug && typeof raw.debug === "object" ? raw.debug : null;
  const providerMeta =
    output.provider_meta && typeof output.provider_meta === "object"
      ? output.provider_meta
      : null;
  const providerBrain =
    providerMeta?.drawingBrain && typeof providerMeta.drawingBrain === "object"
      ? providerMeta.drawingBrain
      : null;
  const clip =
    output.animationPlan?.clip && typeof output.animationPlan.clip === "object"
      ? output.animationPlan.clip
      : null;
  const remappedClipUrl = remapGeneratedMediaUrl(
    typeof clip?.clipUrl === "string"
      ? clip.clipUrl
      : Array.isArray(clip?.frameUrls) &&
          clip.frameUrls.some((value) => typeof value === "string" && value.trim())
        ? clip.frameUrls.find((value) => typeof value === "string" && value.trim())
        : typeof output.animationPlan?.clipUrl === "string"
          ? output.animationPlan.clipUrl
          : "",
    engineUrl
  );
  const remappedPosterUrl = remapGeneratedMediaUrl(
    typeof clip?.posterUrl === "string"
      ? clip.posterUrl
      : typeof output.animationPlan?.posterUrl === "string"
        ? output.animationPlan.posterUrl
        : "",
    engineUrl
  );
  const remappedFrameUrls = remapGeneratedMediaUrls(
    Array.isArray(clip?.frameUrls) ? clip.frameUrls : undefined,
    engineUrl
  );
  return {
    title: typeof output.title === "string" ? output.title : undefined,
    story: typeof output.story === "string" ? output.story : undefined,
    beats: Array.isArray(output.beats)
      ? output.beats.map((item: any) => String(item || "").trim()).filter(Boolean).slice(0, 3)
      : undefined,
    subjectLabel: typeof output.subjectLabel === "string" ? output.subjectLabel : undefined,
    recognizedSubjects: Array.isArray(output.recognizedSubjects)
      ? output.recognizedSubjects.map((item: any) => String(item || "").trim().toLowerCase()).filter(Boolean).slice(0, 6)
      : undefined,
    recognizedObjects: Array.isArray(output.recognizedObjects)
      ? output.recognizedObjects
          .map((item: any, idx: number) =>
            item && typeof item === "object"
              ? {
                  id: String(item.id || `recognized_${idx}`),
                  label: String(item.label || "unknown").trim().toLowerCase(),
                  confidence:
                    typeof item.confidence === "number"
                      ? Math.max(0, Math.min(1, item.confidence))
                      : 0.5,
                  role:
                    item.role === "hero" || item.role === "support" || item.role === "background"
                      ? item.role
                      : undefined,
                  bbox:
                    item.bbox && typeof item.bbox === "object"
                      ? {
                          x: Number(item.bbox.x || 0),
                          y: Number(item.bbox.y || 0),
                          width: Number(item.bbox.width || 0),
                          height: Number(item.bbox.height || 0),
                        }
                      : undefined,
                  feelingHint:
                    typeof item.feelingHint === "string" ? item.feelingHint : undefined,
                  motionHint:
                    typeof item.motionHint === "string" ? item.motionHint : undefined,
                }
              : null
          )
          .filter(Boolean) as any
      : undefined,
    engineReasoning:
      output.engineReasoning && typeof output.engineReasoning === "object"
        ? {
            engineCase:
              typeof output.engineReasoning.engineCase === "string"
                ? output.engineReasoning.engineCase
                : undefined,
            phase:
              typeof output.engineReasoning.phase === "string"
                ? output.engineReasoning.phase
                : undefined,
            providerStatus:
              typeof output.engineReasoning.providerStatus === "string"
                ? output.engineReasoning.providerStatus
                : undefined,
            providerUrl:
              typeof output.engineReasoning.providerUrl === "string"
                ? output.engineReasoning.providerUrl
                : undefined,
            strokeSummary:
              output.engineReasoning.strokeSummary &&
              typeof output.engineReasoning.strokeSummary === "object"
                ? {
                    strokeCount:
                      typeof output.engineReasoning.strokeSummary.strokeCount === "number"
                        ? output.engineReasoning.strokeSummary.strokeCount
                        : undefined,
                    archLikeCount:
                      typeof output.engineReasoning.strokeSummary.archLikeCount === "number"
                        ? output.engineReasoning.strokeSummary.archLikeCount
                        : undefined,
                    colors: Array.isArray(output.engineReasoning.strokeSummary.colors)
                      ? output.engineReasoning.strokeSummary.colors
                          .map((item: any) => String(item || "").trim().toLowerCase())
                          .filter(Boolean)
                          .slice(0, 8)
                      : undefined,
                  }
                : undefined,
          }
        : undefined,
    debug: debug || providerMeta || output.storyWorld
        ? {
          providerConfigured:
            typeof debug?.providerConfigured === "boolean"
              ? debug.providerConfigured
              : undefined,
          providerUrl:
            typeof debug?.providerUrl === "string" || debug?.providerUrl === null
              ? debug?.providerUrl
              : undefined,
          branch: typeof debug?.branch === "string" ? debug.branch : undefined,
          providerStatus:
            typeof debug?.providerStatus === "string" ? debug.providerStatus : undefined,
          engineCase:
            typeof debug?.engineCase === "string" || debug?.engineCase === null
              ? debug?.engineCase
              : undefined,
          drawingBrain: providerBrain
            ? {
                primary:
                  typeof providerBrain.primary === "string" ? providerBrain.primary : undefined,
                confidence:
                  typeof providerBrain.confidence === "number"
                    ? Math.max(0, Math.min(1, providerBrain.confidence))
                    : undefined,
                mood: typeof providerBrain.mood === "string" ? providerBrain.mood : undefined,
                family:
                  typeof providerBrain.family === "string" ? providerBrain.family : undefined,
                renderFamily:
                  typeof providerBrain.renderFamily === "string"
                    ? providerBrain.renderFamily
                    : undefined,
                worldFamily:
                  typeof providerBrain.worldFamily === "string"
                    ? providerBrain.worldFamily
                    : undefined,
                worldVariant:
                  typeof providerBrain.worldVariant === "string"
                    ? providerBrain.worldVariant
                    : undefined,
                anchorMode:
                  typeof providerBrain.anchorMode === "string"
                    ? providerBrain.anchorMode
                    : undefined,
                fallbackReason:
                  typeof providerBrain.fallbackReason === "string"
                    ? providerBrain.fallbackReason
                    : undefined,
                candidates: Array.isArray(providerBrain.candidates)
                  ? providerBrain.candidates
                      .map((item: any) =>
                        item && typeof item === "object"
                          ? {
                              type: String(item.type || "").trim().toLowerCase(),
                              score:
                                typeof item.score === "number"
                                  ? Math.max(0, Math.min(1, item.score))
                                  : 0,
                              family:
                                typeof item.family === "string"
                                  ? item.family
                                  : undefined,
                            }
                          : null
                      )
                      .filter(Boolean)
                      .slice(0, 5) as any
                  : undefined,
              }
            : undefined,
          providerPlan:
            providerMeta || output.storyWorld
              ? {
                  family:
                    typeof providerMeta?.family === "string" ? providerMeta.family : undefined,
                  worldFamily:
                    typeof output.storyWorld?.worldFamily === "string"
                      ? output.storyWorld.worldFamily
                      : undefined,
                  worldVariant:
                    typeof output.storyWorld?.worldVariant === "string"
                      ? output.storyWorld.worldVariant
                      : undefined,
                  setting:
                    typeof output.storyWorld?.setting === "string"
                      ? output.storyWorld.setting
                      : undefined,
                  visualStyle:
                    typeof output.storyWorld?.visualStyle === "string"
                      ? output.storyWorld.visualStyle
                      : undefined,
                  completionTargets: Array.isArray(output.storyWorld?.completionTargets)
                    ? output.storyWorld.completionTargets
                        .map((item: any) => String(item || "").trim().toLowerCase())
                        .filter(Boolean)
                        .slice(0, 8)
                    : undefined,
                }
              : undefined,
        }
      : undefined,
    storyWorld:
      output.storyWorld && typeof output.storyWorld === "object"
        ? {
            worldFamily:
              typeof output.storyWorld.worldFamily === "string"
                ? output.storyWorld.worldFamily
                : undefined,
            worldVariant:
              typeof output.storyWorld.worldVariant === "string"
                ? output.storyWorld.worldVariant
                : undefined,
            setting:
              typeof output.storyWorld.setting === "string"
                ? output.storyWorld.setting
                : undefined,
            emotionalGoal:
              typeof output.storyWorld.emotionalGoal === "string"
                ? output.storyWorld.emotionalGoal
                : undefined,
            communicationIntent:
              typeof output.storyWorld.communicationIntent === "string"
                ? output.storyWorld.communicationIntent
                : undefined,
            completionTargets: Array.isArray(output.storyWorld.completionTargets)
              ? output.storyWorld.completionTargets
                  .map((item: any) => String(item || "").trim().toLowerCase())
                  .filter(Boolean)
                  .slice(0, 8)
              : undefined,
            visualStyle:
              typeof output.storyWorld.visualStyle === "string"
                ? output.storyWorld.visualStyle
                : undefined,
            anchorMode:
              typeof output.storyWorld.anchorMode === "string"
                ? output.storyWorld.anchorMode
                : undefined,
            mood:
              typeof output.storyWorld.mood === "string"
                ? output.storyWorld.mood
                : undefined,
          }
        : undefined,
    mood: normalizeMood(output.mood),
    theme: normalizeTheme(output.theme),
    motionStyle: normalizeMotionStyle(output.motionStyle),
    intro: typeof output.intro === "string" ? output.intro : undefined,
    openingLine: typeof output.openingLine === "string" ? output.openingLine : undefined,
    prompt: typeof output.prompt === "string" ? output.prompt : undefined,
    emotionHint: typeof output.emotionHint === "string" ? output.emotionHint : undefined,
    emotionQuestion: typeof output.emotionQuestion === "string" ? output.emotionQuestion : undefined,
    sceneCompletion:
      output.sceneCompletion && typeof output.sceneCompletion === "object"
        ? {
            elements: Array.isArray(output.sceneCompletion.elements)
              ? output.sceneCompletion.elements
                  .map((item: any) => String(item || "").trim().toLowerCase())
                  .filter(Boolean)
                  .slice(0, 8)
              : [],
            worldTag:
              typeof output.sceneCompletion.worldTag === "string"
                ? output.sceneCompletion.worldTag
                : undefined,
            feelingLine:
              typeof output.sceneCompletion.feelingLine === "string"
                ? output.sceneCompletion.feelingLine
                : undefined,
            storyLine:
              typeof output.sceneCompletion.storyLine === "string"
                ? output.sceneCompletion.storyLine
                : undefined,
          }
        : undefined,
    magicChoices:
      output.magicChoices && typeof output.magicChoices === "object"
        ? {
            move:
              output.magicChoices.move === "wave" ||
              output.magicChoices.move === "jump" ||
              output.magicChoices.move === "float"
                ? output.magicChoices.move
                : undefined,
            feel:
              output.magicChoices.feel === "happy" ||
              output.magicChoices.feel === "calm" ||
              output.magicChoices.feel === "sleepy"
                ? output.magicChoices.feel
                : undefined,
            next:
              output.magicChoices.next === "friend" ||
              output.magicChoices.next === "home" ||
              output.magicChoices.next === "sky"
                ? output.magicChoices.next
                : undefined,
          }
        : undefined,
    animationPlan:
      output.animationPlan && typeof output.animationPlan === "object"
        ? {
            engine:
              output.animationPlan.engine === "generated_clip"
                ? "generated_clip"
                : "semantic_story",
            visualApproach:
              typeof output.animationPlan.visualApproach === "string"
                ? output.animationPlan.visualApproach
                : undefined,
            clipUrl: remappedClipUrl || undefined,
            posterUrl: remappedPosterUrl || undefined,
            durationSec:
              typeof clip?.durationSec === "number"
                ? clip.durationSec
                : typeof output.animationPlan.durationSec === "number"
                  ? output.animationPlan.durationSec
                : undefined,
            clip: clip
              ? {
                  clipUrl: remappedClipUrl || undefined,
                  posterUrl: remappedPosterUrl || undefined,
                  frameUrls: remappedFrameUrls,
                  frameDurationMs:
                    typeof clip.frameDurationMs === "number" ? clip.frameDurationMs : undefined,
                  durationSec: typeof clip.durationSec === "number" ? clip.durationSec : undefined,
                  mimeType: typeof clip.mimeType === "string" ? clip.mimeType : undefined,
                  audioMode: typeof clip.audioMode === "string" ? clip.audioMode : undefined,
                }
              : undefined,
            sceneFrames: Array.isArray(output.animationPlan.sceneFrames)
              ? output.animationPlan.sceneFrames
                  .map((frame: any, idx: number) => ({
                    id: String(frame?.id || `frame_${idx}`),
                    label: String(frame?.label || `Scene ${idx + 1}`),
                    durationMs: Math.max(500, Number(frame?.durationMs || 1200)),
                    motion: String(frame?.motion || "breathe"),
                    caption:
                      typeof frame?.caption === "string" ? frame.caption : undefined,
                    props: Array.isArray(frame?.props)
                      ? frame.props
                          .map((item: any) => String(item || "").trim())
                          .filter(Boolean)
                          .slice(0, 16)
                      : [],
                  }))
                  .filter((frame: any) => frame.motion)
              : undefined,
          }
        : undefined,
  };
}

function logMagicAnimationMediaDebug(context: string, output: MagicAnimationOutput | null) {
  if (!__DEV__ || !output?.animationPlan) return;
  const clip = output.animationPlan.clip;
  console.log("[YimmaMagicMedia]", {
    context,
    engine: output.animationPlan.engine || "",
    clipUrl: String(output.animationPlan.clipUrl || clip?.clipUrl || ""),
    posterUrl: String(output.animationPlan.posterUrl || clip?.posterUrl || ""),
    frameCount: Array.isArray(clip?.frameUrls) ? clip.frameUrls.length : 0,
    firstFrameUrl:
      Array.isArray(clip?.frameUrls) && clip.frameUrls.length
        ? String(clip.frameUrls[0] || "")
        : "",
    family: String(output.debug?.drawingBrain?.family || ""),
    renderFamily: String(output.debug?.drawingBrain?.renderFamily || ""),
    worldVariant: String(output.debug?.drawingBrain?.worldVariant || ""),
  });
}

function logMagicRequestDebug(event: string, payload: Record<string, unknown>) {
  if (!__DEV__) return;
  console.log("[YimmaMagicRequest]", {
    event,
    ...payload,
  });
}

function outputTargetsRainbow(output: MagicAnimationOutput | null | undefined) {
  if (!output) return false;
  const subject = String(output.subjectLabel || "").trim().toLowerCase();
  if (subject === "rainbow") return true;
  return Array.isArray(output.recognizedSubjects)
    ? output.recognizedSubjects.includes("rainbow")
    : false;
}

function evaluateRainbowGoldStandardGate(output: MagicAnimationOutput | null | undefined) {
  if (!outputTargetsRainbow(output)) {
    return { ok: true as const, reason: "" };
  }

  if (output?.animationPlan?.engine !== "generated_clip") {
    return { ok: false as const, reason: "rainbow_requires_generated_clip" };
  }

  const phase = String(output?.engineReasoning?.phase || output?.debug?.branch || "").trim();
  if (!phase.includes("provider")) {
    return { ok: false as const, reason: "rainbow_requires_provider_path" };
  }

  const visualStyle = String(output?.storyWorld?.visualStyle || "").trim();
  if (visualStyle !== "rainbow_gold_standard_v1") {
    return { ok: false as const, reason: "rainbow_gold_standard_not_met" };
  }

  const frameCount = Array.isArray(output?.animationPlan?.clip?.frameUrls)
    ? output.animationPlan.clip.frameUrls.length
    : 0;
  if (frameCount < 20) {
    return { ok: false as const, reason: "rainbow_animation_too_short" };
  }

  const duration = Number(output?.animationPlan?.clip?.durationSec || output?.animationPlan?.durationSec || 0);
  if (!Number.isFinite(duration) || duration < 5) {
    return { ok: false as const, reason: "rainbow_duration_below_gold_standard" };
  }

  return { ok: true as const, reason: "" };
}

function resolveMagicEngineState(
  output: MagicAnimationOutput | null
): MagicEngineState {
  const hasGeneratedFrames =
    Array.isArray(output?.animationPlan?.clip?.frameUrls) &&
    output.animationPlan.clip.frameUrls.length > 0;
  if (
    output?.animationPlan?.engine === "generated_clip" &&
    (String(output.animationPlan.clipUrl || "").trim() || hasGeneratedFrames)
  ) {
    return "ai_clip";
  }
  if (
    output?.animationPlan?.engine === "semantic_story" &&
    (output.storyWorld || output.recognizedObjects?.length || output.engineReasoning?.phase)
  ) {
    return "ai_story";
  }
  return "local";
}

function buildMagicDiagnosticOverlay(args: {
  state: MagicEngineState;
  output?: MagicAnimationOutput | null;
}): MiniMovieDiagnosticOverlay {
  const engineCase =
    args.output?.debug?.engineCase ||
    args.output?.engineReasoning?.engineCase ||
    "local_renderer";
  const branch =
    args.output?.debug?.branch ||
    args.output?.engineReasoning?.phase ||
    "local_fallback";

  if (args.state === "connecting") {
    return {
      status: "ai_connecting",
      title: "AI CONNECTING",
      detail: "Waiting for Yimma AI to respond...",
      branch: "ai_connecting",
      engineCase: "pending",
    };
  }
  if (args.state === "ai_clip") {
    return {
      status: "ai_clip",
      title: "AI CLIP ACTIVE",
      detail: `${engineCase} • ${branch}`,
      branch,
      engineCase,
    };
  }
  if (args.state === "ai_story") {
    return {
      status: "ai_story",
      title: "AI STORY ACTIVE",
      detail: `${engineCase} • ${branch}`,
      branch,
      engineCase,
    };
  }
  return {
    status: "local_fallback",
    title: "LOCAL FALLBACK ACTIVE",
    detail: `${engineCase} • ${branch}`,
    branch,
    engineCase,
  };
}

function withMagicDiagnosticOverlay(
  movie: MiniMovie,
  state: MagicEngineState,
  output?: MagicAnimationOutput | null
): MiniMovie {
  return {
    ...movie,
    diagnosticOverlay: buildMagicDiagnosticOverlay({ state, output }),
  };
}

function buildMagicLocalFallbackOverlay(
  fetchDebugInfo?: MagicFetchDebugInfo | null
): MiniMovieDiagnosticOverlay {
  if (fetchDebugInfo) {
    const reason = fetchDebugInfo.ok
      ? `ok:${fetchDebugInfo.status}`
      : `${fetchDebugInfo.error || "failed"}:${fetchDebugInfo.status}`;
    const detail = fetchDebugInfo.message
      ? `${reason} • ${fetchDebugInfo.message}`
      : reason;
    return {
      status: "local_fallback",
      title: "LOCAL FALLBACK ACTIVE",
      detail,
      branch: "local_fallback_after_ai_error",
      engineCase: "local_renderer",
    };
  }
  return buildMagicDiagnosticOverlay({ state: "local" });
}

function buildMagicConnectingOverlay(): MiniMovieDiagnosticOverlay {
  return buildMagicDiagnosticOverlay({ state: "connecting" });
}

function makeMagicConnectingMovie(args: {
  title?: string;
  diagnosticOverlay?: MiniMovieDiagnosticOverlay;
  offlineMovie?: MiniMovie | null;
}): MiniMovie {
  const lastFrame = Array.isArray(args.offlineMovie?.frames)
    ? [...args.offlineMovie.frames]
        .reverse()
        .find((frame) => Array.isArray(frame) && frame.length)
    : null;
  const frozenFrame = Array.isArray(lastFrame) ? lastFrame : [];
  return {
    title: args.title || "Magic",
    fps: 1,
    frames: frozenFrame.length
      ? [frozenFrame]
      : [
          {
            caption: "",
            motion: "hold",
            durationMs: 1200,
            neutralStage: true,
            props: [],
          },
        ],
    story: "",
    storySteps: [],
    autoSpeak: false,
    showStrokes: frozenFrame.length > 0,
    showIcon: false,
    stepLabels: [],
    storyboard: [],
    branchChoices: [],
    drawingFocusMode: true,
    musicKind: undefined,
    musicTrackId: undefined,
    saveArcLabel: undefined,
    diagnosticOverlay:
      args.diagnosticOverlay || buildMagicConnectingOverlay(),
  };
}

function makeRainbowGoldStandardHoldMovie(args: {
  kidName: string;
  offlineMovie: MiniMovie;
  profileSummary?: DrawingProfileSummary | null;
  storySeedPlan?: StorySeedPlan;
  branchChoices?: MiniBranchChoice[];
  drawingBuildMode?: "shape" | "detail";
  detail?: string;
}): MiniMovie {
  const lastFrame = Array.isArray(args.offlineMovie?.frames)
    ? [...args.offlineMovie.frames].reverse().find((frame) => Array.isArray(frame) && frame.length)
    : null;
  const frozenFrame = Array.isArray(lastFrame) ? lastFrame : [];
  return {
    ...args.offlineMovie,
    title: "Rainbow Magic",
    fps: 1,
    frames: frozenFrame.length ? [frozenFrame] : [],
    story:
      "Yimma is holding this rainbow until it becomes a real happy-day animation.",
    storySteps: [
      "This is your rainbow.",
      "The sky should brighten around it.",
      "The happy day should appear next.",
    ],
    autoSpeak: false,
    showStrokes: true,
    showIcon: false,
    drawingFocusMode: true,
    musicKind: undefined,
    musicTrackId: undefined,
    stepLabels: [],
    branchChoices: [],
    saveArcLabel: undefined,
    diagnosticOverlay: {
      status: "ai_connecting",
      title: "RAINBOW HELD",
      detail:
        args.detail ||
        "Rainbow Magic is not being shown until it meets the gold standard.",
      branch: "rainbow_gold_standard_hold",
      engineCase: "rainbow_gold_standard_gate",
    },
  };
}

function buildSemanticMagicMovieFromAiPlan(args: {
  output: MagicAnimationOutput;
  offlineMovie: MiniMovie;
  profileSummary?: DrawingProfileSummary | null;
  storySeedPlan?: StorySeedPlan;
  branchChoices?: MiniBranchChoice[];
  drawingBuildMode?: "shape" | "detail";
}): MiniMovie | null {
  const hasGeneratedFrames =
    Array.isArray(args.output.animationPlan?.clip?.frameUrls) &&
    args.output.animationPlan.clip.frameUrls.length > 0;
  if (
    args.output.animationPlan?.engine === "generated_clip" &&
    (args.output.animationPlan.clipUrl || hasGeneratedFrames)
  ) {
    const developmentalFlow = buildMagicDevelopmentFlow({
      subjectName:
        args.storySeedPlan?.subjectLabel && args.storySeedPlan.subjectLabel !== "unknown"
          ? subjectDisplay(args.storySeedPlan.subjectLabel).toLowerCase()
          : "drawing",
      actionSelection: args.storySeedPlan?.magicChoices,
      sceneCompletion: args.storySeedPlan?.sceneCompletion,
    });
    const postPlaybackBranches = buildMagicPostPlaybackBranches({
      subjectName:
        args.storySeedPlan?.subjectLabel && args.storySeedPlan.subjectLabel !== "unknown"
          ? subjectDisplay(args.storySeedPlan.subjectLabel).toLowerCase()
          : "drawing",
      actionSelection: args.storySeedPlan?.magicChoices,
    });
    return withMagicDiagnosticOverlay({
      title:
        args.output.title ||
        args.storySeedPlan?.title ||
        String(args.offlineMovie?.title ?? "My Drawing"),
      fps: 12,
      frames: [],
      clipUrl: args.output.animationPlan.clipUrl,
      posterUrl: args.output.animationPlan.posterUrl,
      clipDurationSec: args.output.animationPlan.durationSec,
      clipFrameUrls: Array.isArray(args.output.animationPlan.clip?.frameUrls)
        ? args.output.animationPlan.clip?.frameUrls
        : undefined,
      clipFrameDurationMs:
        typeof args.output.animationPlan.clip?.frameDurationMs === "number"
          ? args.output.animationPlan.clip?.frameDurationMs
          : undefined,
      musicKind: "magic",
      story:
        args.output.story ||
        args.storySeedPlan?.intro ||
        String(args.offlineMovie?.story ?? ""),
      storySteps:
        args.output.beats && args.output.beats.length ? args.output.beats : [],
      autoSpeak: false,
      showStrokes: false,
      showIcon: false,
      stepLabels: [],
      storyboard:
        args.output.animationPlan.sceneFrames?.map((frame) => ({
          title: frame.label,
          text: frame.caption || "",
          icon: "sparkle",
          motion: frame.motion || "wave",
        })) || [],
      pacing: buildDrawingMagicPacing(args.profileSummary),
      branchChoices: postPlaybackBranches.length ? postPlaybackBranches : args.branchChoices,
      saveArcLabel: "Save this story arc",
      drawingFocusMode: true,
      developmentalFlow,
      speechPrompts: developmentalFlow.speechSupports,
    }, "ai_clip", args.output);
  }

  const frames = args.output.animationPlan?.sceneFrames;
  if (!frames?.length) return null;

  const playbackStyle = args.profileSummary?.magicPlaybackStyle || "more_story";
  const lessWords = playbackStyle === "less_words";
  const backdropStrokes = buildSceneBackdropFromOfflineMovie(args.offlineMovie);
  const subjectName =
    args.storySeedPlan?.subjectLabel && args.storySeedPlan.subjectLabel !== "unknown"
      ? subjectDisplay(args.storySeedPlan.subjectLabel).toLowerCase()
      : "drawing";
  const developmentalFlow = buildMagicDevelopmentFlow({
    subjectName,
    actionSelection: args.storySeedPlan?.magicChoices,
    sceneCompletion: args.storySeedPlan?.sceneCompletion,
  });
  const postPlaybackBranches = buildMagicPostPlaybackBranches({
    subjectName,
    actionSelection: args.storySeedPlan?.magicChoices,
  });

  const semanticFrames: MiniSemanticFrame[] = frames.map((frame, idx) => ({
    caption: lessWords ? "" : String(frame.caption || ""),
    motion: frame.motion,
    props: frame.props || [],
    say: "",
    durationMs: frame.durationMs,
    backdropStrokes,
    backdropOpacity:
      playbackStyle === "less_words" ? 0.06 : playbackStyle === "more_calming" ? 0.14 : 0.18,
    transition:
      idx === 0 ? "wake" : idx === 1 ? "feeling" : "next_step",
    neutralStage: true,
  }));

  return withMagicDiagnosticOverlay({
    title:
      args.output.title ||
      args.storySeedPlan?.title ||
      String(args.offlineMovie?.title ?? "My Drawing"),
    fps: 12,
    frames: semanticFrames,
    musicKind: "magic",
    musicTrackId: args.offlineMovie?.musicTrackId,
    story:
      args.output.story ||
      args.storySeedPlan?.intro ||
      String(args.offlineMovie?.story ?? ""),
    storySteps:
      args.output.beats && args.output.beats.length
        ? args.output.beats
        : semanticFrames.map((frame) => frame.caption).filter(Boolean),
    autoSpeak: false,
    showStrokes: false,
    showIcon: false,
    stepLabels: frames.map((frame) => frame.label),
    stepStarts: frames.map((_, idx) => idx),
    visualSteps: frames.map((frame) => ({
      icon: "sparkle",
      motion: frame.motion || "wave",
      label: frame.label,
    })),
    storyboard: frames.map((frame) => ({
      title: frame.label,
      text: frame.caption || "",
      icon: "sparkle",
      motion: frame.motion || "wave",
    })),
    pacing: buildDrawingMagicPacing(args.profileSummary),
    branchChoices: postPlaybackBranches.length ? postPlaybackBranches : args.branchChoices,
    saveArcLabel: "Save this story arc",
    drawingFocusMode: true,
    developmentalFlow,
    speechPrompts: developmentalFlow.speechSupports,
  }, "ai_story", args.output);
}

function mergeMagicAnimationOutputIntoStorySeedPlan(
  basePlan: StorySeedPlan,
  output: MagicAnimationOutput | null
): StorySeedPlan {
  if (!output) return basePlan;
  const completionTargets = output.storyWorld?.completionTargets || [];
  const mergedSceneCompletion = output.sceneCompletion
    ? {
        elements: Array.from(
          new Set([
            ...(basePlan.sceneCompletion?.elements || []),
            ...(output.sceneCompletion.elements || []),
            ...completionTargets,
          ])
        ).slice(0, 8),
        worldTag:
          output.sceneCompletion.worldTag ||
          output.storyWorld?.setting ||
          basePlan.sceneCompletion?.worldTag,
        feelingLine:
          output.sceneCompletion.feelingLine ||
          basePlan.sceneCompletion?.feelingLine,
        storyLine:
          output.sceneCompletion.storyLine ||
          basePlan.sceneCompletion?.storyLine,
      }
    : basePlan.sceneCompletion;

  const mergedRecognized = Array.from(
    new Set([
      ...(basePlan.recognizedSubjects || []),
      ...(output.recognizedSubjects || []),
      output.subjectLabel ? String(output.subjectLabel).toLowerCase() : "",
    ].filter(Boolean))
  ).slice(0, 6);

  const mergedChoices =
    output.magicChoices &&
    output.magicChoices.move &&
    output.magicChoices.feel &&
    output.magicChoices.next
      ? {
          move: output.magicChoices.move,
          feel: output.magicChoices.feel,
          next: output.magicChoices.next,
        }
      : basePlan.magicChoices;

  const nextPlan: StorySeedPlan = {
    ...basePlan,
    subjectLabel: output.subjectLabel || basePlan.subjectLabel,
    recognizedSubjects: mergedRecognized,
    mood: output.mood || basePlan.mood,
    theme: output.theme || basePlan.theme,
    motionStyle: output.motionStyle || basePlan.motionStyle,
    intro: output.intro || basePlan.intro,
    openingLine: output.openingLine || basePlan.openingLine,
    prompt: output.prompt || basePlan.prompt,
    setting: output.storyWorld?.setting || basePlan.setting,
    goal:
      output.storyWorld?.communicationIntent === "notice"
        ? "noticing beauty"
        : output.storyWorld?.communicationIntent === "feel"
          ? "sharing feelings"
          : output.storyWorld?.communicationIntent === "describe"
            ? "describing the world"
            : output.storyWorld?.communicationIntent === "share"
              ? "sharing a story"
              : output.storyWorld?.communicationIntent === "imagine_next"
                ? "imagining what happens next"
                : basePlan.goal,
    sceneCompletion: mergedSceneCompletion,
    magicChoices: mergedChoices,
    updatedAt: Date.now(),
  };

  if (nextPlan.scenePlan?.length) {
    nextPlan.scenePlan = nextPlan.scenePlan.map((scene, idx) =>
      idx === 0
        ? {
            ...scene,
            text:
              output.sceneCompletion?.storyLine ||
              output.story ||
              scene.text,
          }
        : scene
    );
  }

  return nextPlan;
}

type PendingConfirm = {
  payload: any;
  serverGuess: { label: string; confidence: number };
  localGuesses: Array<{ label: string; confidence: number }>;
  kid: { name: string; age: number };
  signature: string;
  storySeedPlan?: StorySeedPlan;
  offlineMode: "calm" | "active" | "creative";
  offlineServerMode:
    | "calm"
    | "focus"
    | "dream"
    | "mystery"
    | "happy"
    | "bounce"
    | "sparkle";
  offlineInputStrokes: Array<{
    id: string;
    color: string;
    width: number;
    path: Array<[number, number]>;
  }>;
};

type PendingMagicChoices = {
  pending: PendingConfirm;
  subject: string;
  selection: MagicActionSelection;
};

const SUBJECT_CHOICE_META: Record<string, { icon: string; label: string }> = {
  house: { icon: "🏠", label: "House" },
  person: { icon: "🧍", label: "Person" },
  flower: { icon: "🌸", label: "Flower" },
  tree: { icon: "🌳", label: "Tree" },
  cloud: { icon: "☁️", label: "Cloud" },
  bird: { icon: "🐦", label: "Bird" },
  fish: { icon: "🐟", label: "Fish" },
  waves: { icon: "🌊", label: "Waves" },
  balloon: { icon: "🎈", label: "Balloon" },
  star: { icon: "⭐", label: "Star" },
  sun: { icon: "☀️", label: "Sun" },
  ball: { icon: "⚽", label: "Ball" },
  dog: { icon: "🐶", label: "Dog" },
  cat: { icon: "🐱", label: "Cat" },
  moon: { icon: "🌙", label: "Moon" },
  boat: { icon: "⛵", label: "Boat" },
  heart: { icon: "💙", label: "Heart" },
};

const MAGIC_MOVE_META: Record<
  MagicMoveChoice,
  { icon: string; label: string; line: string; motionStyle: MotionStyle }
> = {
  wave: { icon: "👋", label: "Wave", line: "waves hello", motionStyle: "gentle" },
  jump: { icon: "⭐", label: "Jump", line: "jumps up", motionStyle: "bounce" },
  float: { icon: "☁️", label: "Float", line: "floats gently", motionStyle: "drift" },
};

const MAGIC_FEEL_META: Record<
  MagicFeelChoice,
  { icon: string; label: string; line: string; mood: Mood }
> = {
  happy: { icon: "😊", label: "Happy", line: "feels happy", mood: "happy" },
  calm: { icon: "💙", label: "Calm", line: "feels calm", mood: "calm" },
  sleepy: { icon: "🌙", label: "Sleepy", line: "feels sleepy", mood: "sleepy" },
};

const MAGIC_NEXT_META: Record<
  MagicNextChoice,
  { icon: string; label: string; line: string; theme: Theme; setting: string }
> = {
  friend: {
    icon: "🤝",
    label: "Friend",
    line: "with a friend nearby",
    theme: "friendship",
    setting: "friend_space",
  },
  home: {
    icon: "🏡",
    label: "Home",
    line: "near home",
    theme: "sharing",
    setting: "home_space",
  },
  sky: {
    icon: "🌤️",
    label: "Sky",
    line: "up in the sky",
    theme: "feelings",
    setting: "outdoor_sky",
  },
};

function defaultMagicActionSelection(subject: string): MagicActionSelection {
  const value = String(subject || "").trim().toLowerCase();
  if (value === "rainbow") {
    return { move: "float", feel: "happy", next: "home" };
  }
  if (value === "cloud" || value === "balloon") {
    return { move: "float", feel: "calm", next: "sky" };
  }
  if (value === "house") {
    return { move: "wave", feel: "calm", next: "home" };
  }
  if (value === "tree" || value === "flower") {
    return { move: "float", feel: "calm", next: "sky" };
  }
  if (value === "heart") {
    return { move: "wave", feel: "happy", next: "friend" };
  }
  return { move: "wave", feel: "happy", next: "friend" };
}

function buildMagicActionStorySteps(
  subject: string,
  selection: MagicActionSelection
): [string, string, string] {
  const title = subjectDisplay(subject);
  if (String(subject || "").trim().toLowerCase() === "rainbow") {
    return [
      "A rainbow shines across the sky.",
      selection.feel === "happy"
        ? "The day feels happy and bright."
        : `The rainbow ${MAGIC_FEEL_META[selection.feel].line}.`,
      selection.next === "home"
        ? "The sun warms the sky and a little house rests below."
        : `The rainbow ${MAGIC_MOVE_META[selection.move].line} ${MAGIC_NEXT_META[selection.next].line}.`,
    ];
  }
  const moveMeta = MAGIC_MOVE_META[selection.move];
  const feelMeta = MAGIC_FEEL_META[selection.feel];
  const nextMeta = MAGIC_NEXT_META[selection.next];
  return [
    `${title} is here.`,
    `${title} ${feelMeta.line}.`,
    `${title} ${moveMeta.line} ${nextMeta.line}.`,
  ];
}

function applyMagicActionSelection(
  storySeedPlan: StorySeedPlan,
  selection: MagicActionSelection
): StorySeedPlan {
  const subject = String(storySeedPlan.subjectLabel || "drawing").toLowerCase();
  const title = subjectDisplay(subject);
  const steps = buildMagicActionStorySteps(subject, selection);
  return {
    ...storySeedPlan,
    mood: MAGIC_FEEL_META[selection.feel].mood,
    motionStyle: MAGIC_MOVE_META[selection.move].motionStyle,
    theme: MAGIC_NEXT_META[selection.next].theme,
    setting: MAGIC_NEXT_META[selection.next].setting,
    intro: `${title} comes alive. ${steps[1]} ${steps[2]}`,
    openingLine: steps[0],
    prompt: `Keep ${title.toLowerCase()} central. Show ${steps[1].toLowerCase()} Then show ${steps[2].toLowerCase()}`,
    scenePlan: [
      {
        title: `${title} comes alive`,
        text: steps[1],
        motionStyle: MAGIC_MOVE_META[selection.move].motionStyle,
      },
    ],
    magicChoices: selection,
    communicationPrompt: `What is ${title.toLowerCase()} doing now?`,
    updatedAt: Date.now(),
  };
}

const AUTO_LOCK_CONFIDENCE = 0.7;
const LOCAL_SAVE_CONFIDENCE = 0.55;

const SUBJECT_CHOICES = [
  "house",
  "person",
  "flower",
  "tree",
  "cloud",
  "bird",
  "fish",
  "waves",
  "balloon",
  "star",
  "sun",
  "ball",
  "dog",
  "cat",
  "moon",
  "boat",
  "heart",
  "butterfly",
  "rainbow",
  "unknown",
] as const;

function buildPromptSubjectChoices(pending: PendingConfirm | null) {
  if (!pending) return ["person", "house", "tree", "flower", "heart", "cloud"];

  const ranked = [
    pending.serverGuess?.label,
    ...pending.localGuesses.map((guess) => guess.label),
    ...SUBJECT_CHOICES,
  ]
    .map((value) => String(value || "").trim().toLowerCase())
    .filter((value) => value && value !== "unknown");

  return Array.from(new Set(ranked)).slice(0, 6);
}

function ChoiceSketch({
  kind,
  active,
}: {
  kind: string;
  active?: boolean;
}) {
  const stroke = active ? "#1D4ED8" : "#64748B";
  const faint = active ? "#93C5FD" : "#CBD5E1";

  return (
    <Svg width="44" height="44" viewBox="0 0 44 44">
      {kind === "house" ? (
        <>
          <Path d="M10 21 22 12l12 9" stroke={stroke} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Rect x="13" y="21" width="18" height="12" rx="2.5" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Line x1="21.5" y1="33" x2="21.5" y2="24" stroke={faint} strokeWidth="2" strokeLinecap="round" />
        </>
      ) : kind === "person" ? (
        <>
          <Circle cx="22" cy="13" r="4.4" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Line x1="22" y1="18" x2="22" y2="29" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
          <Line x1="15" y1="23" x2="29" y2="23" stroke={faint} strokeWidth="2.2" strokeLinecap="round" />
          <Line x1="22" y1="29" x2="16" y2="36" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" />
          <Line x1="22" y1="29" x2="28" y2="36" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" />
        </>
      ) : kind === "flower" ? (
        <>
          <Circle cx="22" cy="20" r="3.2" fill={faint} />
          <Circle cx="16" cy="18" r="4.1" stroke={stroke} strokeWidth="2" fill="none" />
          <Circle cx="28" cy="18" r="4.1" stroke={stroke} strokeWidth="2" fill="none" />
          <Circle cx="18" cy="25" r="4.1" stroke={stroke} strokeWidth="2" fill="none" />
          <Circle cx="26" cy="25" r="4.1" stroke={stroke} strokeWidth="2" fill="none" />
          <Line x1="22" y1="28" x2="22" y2="37" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
        </>
      ) : kind === "tree" ? (
        <>
          <Path d="M22 12c6.6 0 10 4.2 10 8.6 0 4.3-3.5 7.5-10 7.5s-10-3.2-10-7.5C12 16.2 15.4 12 22 12Z" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Line x1="22" y1="28" x2="22" y2="36" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
        </>
      ) : kind === "cloud" ? (
        <>
          <Path d="M12 28c-2.2 0-4-1.7-4-3.9 0-2 1.4-3.6 3.4-4 1.1-3.4 4-5.1 8-5.1 4.4 0 7.3 2.2 8.2 6.1 2.4.2 4.4 2.2 4.4 4.5 0 2.4-2 4.4-4.5 4.4H12Z" stroke={stroke} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : kind === "heart" ? (
        <>
          <Path d="M22 34 12.8 24.7c-2.6-2.6-2.6-6.7 0-9.2 2.3-2.2 5.8-2.4 8.1-.5 2.3-1.9 5.8-1.7 8.1.5 2.6 2.5 2.6 6.6 0 9.2L22 34Z" stroke={stroke} strokeWidth="2.2" fill="none" strokeLinejoin="round" />
        </>
      ) : kind === "wave" ? (
        <>
          <Path d="M9 27c4-6.5 8 6.5 12 0s8 6.5 12 0" stroke={stroke} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <Path d="M11 20c3-4.8 6 4.8 9 0s6 4.8 9 0" stroke={faint} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : kind === "jump" ? (
        <>
          <Path d="M13 28c4.5-7 13-7 18 0" stroke={stroke} strokeWidth="2.3" fill="none" strokeLinecap="round" />
          <Line x1="22" y1="15" x2="22" y2="24" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          <Path d="M18 18l4-4 4 4" stroke={faint} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : kind === "float" ? (
        <>
          <Circle cx="22" cy="20" r="8.5" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Path d="M22 28v8" stroke={faint} strokeWidth="2" strokeLinecap="round" />
        </>
      ) : kind === "happy" ? (
        <>
          <Circle cx="22" cy="22" r="11" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Circle cx="18" cy="19" r="1.3" fill={stroke} />
          <Circle cx="26" cy="19" r="1.3" fill={stroke} />
          <Path d="M17 25c1.7 2 3.4 3 5 3s3.3-1 5-3" stroke={faint} strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </>
      ) : kind === "calm" ? (
        <>
          <Circle cx="22" cy="22" r="11" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Circle cx="18" cy="19.5" r="1.2" fill={stroke} />
          <Circle cx="26" cy="19.5" r="1.2" fill={stroke} />
          <Line x1="18" y1="26.5" x2="26" y2="26.5" stroke={faint} strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : kind === "sleepy" ? (
        <>
          <Circle cx="22" cy="22" r="11" stroke={stroke} strokeWidth="2.2" fill="none" />
          <Line x1="16.5" y1="19.5" x2="20" y2="19.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <Line x1="24" y1="19.5" x2="27.5" y2="19.5" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <Path d="M18 26.5c1.4 1 2.8 1.5 4 1.5s2.6-.5 4-1.5" stroke={faint} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : kind === "friend" ? (
        <>
          <Circle cx="16" cy="18" r="4" stroke={stroke} strokeWidth="2" fill="none" />
          <Circle cx="28" cy="18" r="4" stroke={stroke} strokeWidth="2" fill="none" />
          <Line x1="16" y1="22" x2="16" y2="31" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <Line x1="28" y1="22" x2="28" y2="31" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          <Line x1="19" y1="25" x2="25" y2="25" stroke={faint} strokeWidth="2.1" strokeLinecap="round" />
        </>
      ) : kind === "home" ? (
        <>
          <Path d="M11 23 22 14l11 9" stroke={stroke} strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Rect x="14" y="23" width="16" height="10" rx="2" stroke={stroke} strokeWidth="2.1" fill="none" />
          <Path d="M17 29c1.5-1.4 3-2.1 5-2.1 2.1 0 3.6.7 5 2.1" stroke={faint} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      ) : kind === "sky" ? (
        <>
          <Circle cx="15" cy="16" r="5" stroke={stroke} strokeWidth="2" fill="none" />
          <Path d="M12 30c3-4.6 7-6.9 10-6.9s7 2.3 10 6.9" stroke={faint} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <Line x1="31" y1="12" x2="31" y2="18" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          <Line x1="28" y1="15" x2="34" y2="15" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <Path d="M14 18c2.4-2.4 5-3.6 8-3.6 3 0 5.6 1.2 8 3.6" stroke={stroke} strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <Path d="M13 28c2.8 3.3 5.8 5 9 5 3.3 0 6.3-1.7 9-5" stroke={faint} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}

function summarizeStrokeMode(strokes: Stroke[]) {
  if (!strokes.length) return "shape";
  let detailWeight = 0;
  let shapeWeight = 0;
  for (const stroke of strokes) {
    const points = Array.isArray(stroke.points) ? stroke.points.length : 0;
    const weight = Math.max(1, points);
    if (stroke.strokeMode === "detail" || stroke.strokeMode === "paint") {
      detailWeight += weight;
    } else {
      shapeWeight += weight;
    }
  }
  return detailWeight > shapeWeight * 0.75 ? "detail" : "shape";
}

function strokeBounds(points: Point[]) {
  if (!points.length) return { width: 0, height: 0 };
  let minX = points[0].x;
  let maxX = points[0].x;
  let minY = points[0].y;
  let maxY = points[0].y;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.x > maxX) maxX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.y > maxY) maxY = point.y;
  }
  return { width: maxX - minX, height: maxY - minY };
}

function looksLikeBigOuterShape(stroke: Stroke, canvasW: number, canvasH: number) {
  const bounds = strokeBounds(stroke.points || []);
  const area = bounds.width * bounds.height;
  const canvasArea = Math.max(1, canvasW * canvasH);
  return (
    (stroke.points?.length || 0) >= 10 &&
    (bounds.width > canvasW * 0.24 || bounds.height > canvasH * 0.24 || area > canvasArea * 0.09)
  );
}

function isGenericMagicBeat(text: string, subjectName: string) {
  const value = String(text || "").trim().toLowerCase();
  const subject = String(subjectName || "").trim().toLowerCase();
  if (!value) return true;
  if (subject && value.includes(subject)) return false;
  return [
    "drawing wakes up",
    "drawing opens",
    "begins with drawing",
    "story gently moves",
    "story is showing",
    "this world",
    "what matters now",
    "toward brushing teeth",
    "toward ",
  ].some((token) => value.includes(token));
}

async function upsertCartoonCollectionFromPiece(
  piece: PersistedPiece,
  options?: UpsertCartoonOptions
): Promise<string> {
  const now = Date.now();
  const subject = String(
    piece.subjectLabel || piece.subjectGuess || "unknown"
  ).toLowerCase();
  const collectionId = `cartoon_${piece.id}`;
  const collectionTitle =
    subject && subject !== "unknown"
      ? `${subjectDisplay(subject)} Story`
      : "My Story";

  const pieceTitle = String(piece.title || `Drawing: ${subject || "unknown"}`);
  const pieceSubtitle =
    subject && subject !== "unknown"
      ? `A story that helps show ${subjectDisplay(subject)}`
      : "A story built from a shared drawing";

  const piecePrompt =
    subject && subject !== "unknown"
      ? `Turn this ${subject} into a simple story world.`
      : "Turn this drawing into a simple story world.";

  const storySeedPlan = buildStorySeedPlanForDrawing({
    kidName: String(piece.kidName || DEFAULT_CHILD_NAME),
    subject,
    route: options?.route,
    adaptiveHint: options?.adaptiveHint,
    collectionTitle,
    pieceTitle,
    includeGoal: false,
    drawingEssence: analyzeDrawingEssence(
      compactStoredStrokes(Array.isArray(piece.strokes) ? piece.strokes : [])
    ),
    recognizedSubjects: options?.storySeedPlan?.recognizedSubjects,
  });
  const persistedStorySeedPlan =
    options?.storySeedPlan && options.storySeedPlan.subjectLabel === storySeedPlan.subjectLabel
      ? {
          ...storySeedPlan,
          ...options.storySeedPlan,
          drawingEssence: options.storySeedPlan.drawingEssence || storySeedPlan.drawingEssence,
          recognizedSubjects:
            options.storySeedPlan.recognizedSubjects || storySeedPlan.recognizedSubjects,
          sceneCompletion:
            options.storySeedPlan.sceneCompletion || storySeedPlan.sceneCompletion,
          scenePlan:
            Array.isArray(options.storySeedPlan.scenePlan) &&
            options.storySeedPlan.scenePlan.length
              ? options.storySeedPlan.scenePlan
              : storySeedPlan.scenePlan,
        }
      : storySeedPlan;

  const adaptiveSuggestedSkillName = getAdaptiveSuggestedSkillName(
    options?.adaptiveHint
  );

  const subtitle = adaptiveSuggestedSkillName
    ? `Built from saved drawing - supports ${adaptiveSuggestedSkillName}`
    : `Built from saved drawing`;

  const storyLine =
    storySeedPlan.scenePlan[0]?.text ||
    (subject && subject !== "unknown"
      ? `${subjectDisplay(subject)} begins the story.`
      : "A new drawing begins the story.");

  const compactStrokes = compactStoredStrokes(
    Array.isArray(piece.strokes) ? piece.strokes : []
  );
  const compactMiniStrokes = compactStoredMiniStrokes(
    Array.isArray(piece.miniStrokes) ? piece.miniStrokes : compactStrokes
  );

  const record: CartoonCollectionRecord = sanitizeCartoonCollectionRecord({
    id: collectionId,
    title: collectionTitle,
    subtitle,
    createdAt: now,
    updatedAt: now,
    source: "drawing",
    storySeedPlan: persistedStorySeedPlan,
    pieces: [
      {
        id: piece.id,
        title: pieceTitle,
        subtitle: pieceSubtitle,
        prompt: piecePrompt,
        subjectLabel: String(piece.subjectLabel || ""),
        subjectGuess: String(piece.subjectGuess || ""),
        subjectConfidence: Number(piece.subjectConfidence || 0),
        strokes: compactStrokes,
        miniStrokes: compactMiniStrokes,
        raw: {
          id: piece.id,
          title: pieceTitle,
          subtitle: pieceSubtitle,
          prompt: piecePrompt,
          storyLine,
          sceneText: storyLine,
          sceneCaption:
            subject && subject !== "unknown"
              ? `${subjectDisplay(subject)} begins the story.`
              : "A new drawing begins the story.",
          sceneRole: "Beginning",
          setting: storySeedPlan.setting,
          goal: storySeedPlan.goal,
          motionStyle: storySeedPlan.motionStyle,
          mood: storySeedPlan.mood,
          theme: storySeedPlan.theme,
          sceneSubject: String(piece.subjectLabel || piece.subjectGuess || ""),
          interpretedSubject:
            subject && subject !== "unknown" ? subjectDisplay(subject) : "Drawing",
          interpretedMeaningTags: options?.route?.theme
            ? [String(options.route.theme)]
            : [],
          interpretedMissionExplanation: adaptiveSuggestedSkillName
            ? `This drawing can gently support ${adaptiveSuggestedSkillName}.`
            : undefined,
          interpretedMissionRelevance: adaptiveSuggestedSkillName
            ? "indirect"
            : "none",
          storyAssetLabel: buildStoryAssetLabel(subject, pieceTitle),
        },
      },
    ],
  });

  try {
    const raw = await AsyncStorage.getItem(CARTOON_COLLECTIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const collections = Array.isArray(parsed) ? parsed : [];

    const sanitizedCollections: CartoonCollectionRecord[] = collections
      .map((item: any) => sanitizeCartoonCollectionRecord(item))
      .filter((item: CartoonCollectionRecord) => item.id);

    const existingIndex = sanitizedCollections.findIndex(
      (item: CartoonCollectionRecord) => String(item?.id || "") === collectionId
    );

    if (existingIndex >= 0) {
      sanitizedCollections[existingIndex] = sanitizeCartoonCollectionRecord({
        ...sanitizedCollections[existingIndex],
        ...record,
        createdAt:
          sanitizedCollections[existingIndex]?.createdAt || record.createdAt,
        updatedAt: now,
      });
    } else {
      sanitizedCollections.unshift(record);
    }

    const limitedCollections = sanitizedCollections
      .sort((a: CartoonCollectionRecord, b: CartoonCollectionRecord) => {
        return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
      })
      .slice(0, MAX_CARTOON_COLLECTIONS);

    await AsyncStorage.setItem(
      CARTOON_COLLECTIONS_KEY,
      JSON.stringify(limitedCollections)
    );
  } catch {
    await AsyncStorage.setItem(
      CARTOON_COLLECTIONS_KEY,
      JSON.stringify([record])
    );
  }

  return collectionId;
}

export default function DrawingTab() {
  const router = useRouter();
  const { height: windowHeight } = useWindowDimensions();
  const isCompactPhone = windowHeight < 760;
  const isVeryCompactPhone = windowHeight < 700;

  const [brush, setBrush] = useState<Brush>("m");
  const [colorKey, setColorKey] = useState<ColorKey>("ink");
  const [isEraser, setIsEraser] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const toolsSheetTranslateY = useRef(new Animated.Value(0)).current;

  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const strokesRef = useRef<Stroke[]>([]);
  const setStrokesSafe = (updater: (prev: Stroke[]) => Stroke[]) => {
    setStrokes((prev) => {
      const next = updater(prev);
      strokesRef.current = next;
      return next;
    });
  };

  const [isDrawing, setIsDrawing] = useState(false);
  const [canvasW, setCanvasW] = useState(0);
  const [canvasH, setCanvasH] = useState(0);
  const [activeStrokePreview, setActiveStrokePreview] = useState<ActiveStrokePreview | null>(null);

  const [player, setPlayer] = useState<MiniMovie | null>(null);
  const [magicBusy, setMagicBusy] = useState(false);
  const [resetAfterPlayerClose, setResetAfterPlayerClose] = useState(false);
  const [frozenGuessLabel, setFrozenGuessLabel] = useState<string | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [pendingMagicChoices, setPendingMagicChoices] = useState<PendingMagicChoices | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [selectedSubjectChoice, setSelectedSubjectChoice] = useState<string | null>(null);
  const subjectChoicePulse = useRef(new Animated.Value(1)).current;
  const promptSubjectChoices = useMemo(
    () => buildPromptSubjectChoices(pendingConfirm),
    [pendingConfirm]
  );

  const [nextBusy, setNextBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [lastSavedFlow, setLastSavedFlow] = useState<SavedStoryFlow | null>(null);
  const [adaptiveHint, setAdaptiveHint] = useState<AdaptiveStoryHint | null>(null);
  const [magicServerState, setMagicServerState] =
    useState<MagicServerState>(SERVER_URL ? "idle" : "offline");
  const [magicEngineState, setMagicEngineState] =
    useState<MagicEngineState>(MAGIC_ENGINE_URL ? "idle" : "local");
  const [magicDebugInfo, setMagicDebugInfo] = useState<MagicAnimationOutput["debug"] | null>(null);
  const [magicFetchDebugInfo, setMagicFetchDebugInfo] = useState<MagicFetchDebugInfo | null>(null);
  const activeMagicRequestIdRef = useRef("");
  const [magicServerUrlOverride, setMagicServerUrlOverride] = useState("");
  const [magicServerUrlDraft, setMagicServerUrlDraft] = useState("");
  const [testingMagicConnection, setTestingMagicConnection] = useState(false);
  const [childName, setChildName] = useState(DEFAULT_CHILD_NAME);
  const [childProfile, setChildProfile] = useState<YimmaChildProfile | null>(null);
  const [favoriteStoryArcs, setFavoriteStoryArcs] = useState<FavoriteStoryArcRecord[]>([]);
  const [activeStorySeedPlan, setActiveStorySeedPlan] = useState<StorySeedPlan | null>(null);
  const [showMagicCompare, setShowMagicCompare] = useState(false);
  const [caregiverPreviewStyle, setCaregiverPreviewStyle] = useState<MagicCompareStyle | null>(null);
  const [strokeMode, setStrokeMode] = useState<StrokeMode>("paint");
  const [showFaceDetailsSuggestion, setShowFaceDetailsSuggestion] = useState(false);
  const [advancedToolsDiscovered, setAdvancedToolsDiscovered] = useState(false);
  const faceDetailsPulse = useRef(new Animated.Value(1)).current;
  const [selectedMagicActionGroup, setSelectedMagicActionGroup] =
    useState<"move" | "feel" | "next">("move");

  const activeColor = isEraser ? CANVAS_BG : COLORS[colorKey];
  const activeChildTool = childToolKind(strokeMode, isEraser);
  const resolvedStoryServerUrl = useMemo(
    () => resolveReachableServerUrl(magicServerUrlOverride, SERVER_URL),
    [magicServerUrlOverride]
  );
  const resolvedMagicEngineUrl = useMemo(
    () => resolveReachableServerUrl(
      magicServerUrlOverride,
      MAGIC_ENGINE_URL || SERVER_URL
    ),
    [magicServerUrlOverride]
  );
  useEffect(() => {
    if (!__DEV__) return;
    console.log("[YimmaMagicServerUrl]", {
      detectedServerUrl: SERVER_URL,
      configuredEngineUrl: MAGIC_ENGINE_URL || "",
      override: magicServerUrlOverride || "",
      resolvedStoryServerUrl,
      resolvedMagicEngineUrl,
    });
  }, [magicServerUrlOverride, resolvedMagicEngineUrl, resolvedStoryServerUrl]);
  const activeWidth = isEraser
    ? brushPx(brush) + ERASER_WIDTH_BONUS
    : strokeModePx(strokeMode, brush);

  useEffect(() => {
    if (!resolvedMagicEngineUrl) {
      setMagicServerState("offline");
      if (magicEngineState === "idle") {
        setMagicEngineState("local");
      }
      return;
    }
    if (magicServerState === "offline") {
      setMagicServerState("idle");
    }
  }, [resolvedMagicEngineUrl]);
  const canvasSurfaceHeight = Math.max(
    isVeryCompactPhone ? 500 : 580,
    Math.min(
      isVeryCompactPhone ? 760 : 980,
      Math.round(windowHeight * (isVeryCompactPhone ? 0.66 : isCompactPhone ? 0.74 : 0.79))
    )
  );

  const currentIdRef = useRef<string | null>(null);
  const lastMoveTsRef = useRef<number>(0);
  const draftStrokeRef = useRef<Stroke | null>(null);
  const draftPreviewRafRef = useRef<number | null>(null);
  const drawStartedAtRef = useRef<number | null>(null);
  const didLogCreatedRef = useRef(false);
  const closeToolsSheet = useCallback(() => {
    Animated.timing(toolsSheetTranslateY, {
      toValue: 320,
      duration: 180,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start(() => {
      toolsSheetTranslateY.setValue(0);
      setToolsExpanded(false);
    });
  }, [toolsSheetTranslateY]);

  const toolsSheetPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => gestureState.dy > 6,
        onPanResponderMove: (_, gestureState) => {
          if (gestureState.dy > 0) {
            toolsSheetTranslateY.setValue(gestureState.dy);
          }
        },
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dy > 90 || gestureState.vy > 0.9) {
            closeToolsSheet();
            return;
          }
          Animated.spring(toolsSheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        },
        onPanResponderTerminate: () => {
          Animated.spring(toolsSheetTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 4,
          }).start();
        },
      }),
    [closeToolsSheet, toolsSheetTranslateY]
  );

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      const loadHint = async () => {
        try {
          const [nextHint, preferredChildName, profile, arcs, discoveredFlag, serverOverrideRaw] = await Promise.all([
            getAdaptiveStoryHint(),
            getPreferredChildName().catch(() => DEFAULT_CHILD_NAME),
            loadSharedChildProfile().catch(() => null),
            loadFavoriteStoryArcs(),
            AsyncStorage.getItem(ADVANCED_TOOLS_DISCOVERED_KEY).catch(() => null),
            AsyncStorage.getItem(MAGIC_SERVER_URL_OVERRIDE_KEY).catch(() => null),
          ]);
          if (!cancelled) {
            setAdaptiveHint(nextHint);
            setChildName(preferredChildName || DEFAULT_CHILD_NAME);
            setChildProfile(profile);
            setFavoriteStoryArcs(arcs);
            setAdvancedToolsDiscovered(String(discoveredFlag || "") === "1");
            const serverOverride = normalizeManualServerUrl(String(serverOverrideRaw || ""));
            setMagicServerUrlOverride(serverOverride);
            setMagicServerUrlDraft(serverOverride);
          }
        } catch {
          if (!cancelled) {
            setAdaptiveHint(null);
            setChildName(DEFAULT_CHILD_NAME);
            setChildProfile(null);
            setFavoriteStoryArcs([]);
            setAdvancedToolsDiscovered(false);
            setMagicServerUrlOverride("");
            setMagicServerUrlDraft("");
          }
        }
      };

      loadHint();

      return () => {
        cancelled = true;
      };
    }, [])
  );

  const onLayoutCanvas = (e: LayoutChangeEvent) => {
    setCanvasW(e.nativeEvent.layout.width);
    setCanvasH(e.nativeEvent.layout.height);
  };

  const canPlay = strokes.length > 0;

  const resetForNextDrawing = () => {
    setStrokesSafe(() => []);
    draftStrokeRef.current = null;
    if (draftPreviewRafRef.current != null) {
      cancelAnimationFrame(draftPreviewRafRef.current);
      draftPreviewRafRef.current = null;
    }
    setActiveStrokePreview(null);
    setPlayer(null);
    setPendingConfirm(null);
    setPendingMagicChoices(null);
    setSelectedSubjectChoice(null);
    setResetAfterPlayerClose(false);
    activeMagicRequestIdRef.current = "";
    setMagicBusy(false);
    setActiveStorySeedPlan(null);
    setMagicDebugInfo(null);
    setMagicFetchDebugInfo(null);
    setMagicEngineState(MAGIC_ENGINE_URL ? "idle" : "local");
    drawStartedAtRef.current = null;
    didLogCreatedRef.current = false;
    currentIdRef.current = null;
    setFrozenGuessLabel(null);
    setIsEraser(false);
  };

  const closePlayer = () => {
    setPlayer(null);
    setActiveStorySeedPlan(null);
    if (resetAfterPlayerClose) {
      resetForNextDrawing();
    }
  };

  const getTouchPoint = (x: number, y: number) => clampPointToCanvas({ x, y }, canvasW, canvasH);

  const flushDraftPreview = () => {
    const draft = draftStrokeRef.current;
    if (!draft) {
      setActiveStrokePreview(null);
      return;
    }

    setActiveStrokePreview({
      id: draft.id,
      d: pointsToSvgPath(draft.points, strokePathMode(draft.strokeMode)),
      color: draft.color,
      width: draft.width,
    });
  };

  const startStroke = (x: number, y: number) => {
    if (!canvasW || !canvasH) return false;
    if (player || pendingConfirm || pendingMagicChoices || activeMagicRequestIdRef.current) {
      resetForNextDrawing();
    }
    const raw = clampPointToCanvas({ x, y }, canvasW, canvasH);
    setFrozenGuessLabel(
      currentGuess?.label && currentGuess.label !== "unknown"
        ? currentGuess.label
        : null
    );

    if (!drawStartedAtRef.current) drawStartedAtRef.current = Date.now();
    if (!didLogCreatedRef.current) {
      didLogCreatedRef.current = true;
      brainLog("drawing.created", "drawing.startStroke", {
        at: Date.now(),
      }).catch(() => {});
    }

    const p = getTouchPoint(raw.x, raw.y);
    const id = `s_${Date.now()}_${Math.random().toString(16).slice(2)}`;

    currentIdRef.current = id;
    lastMoveTsRef.current = Date.now();

    const s: Stroke = {
      id,
      color: activeColor,
      width: activeWidth,
      strokeMode,
      points: [p],
      path: [[clamp01(p.x / canvasW), clamp01(p.y / canvasH)]],
    };
    draftStrokeRef.current = s;
    flushDraftPreview();
    return true;
  };

  const moveStroke = (x: number, y: number) => {
    const id = currentIdRef.current;
    if (!id || !canvasW || !canvasH) return;

    const p = getTouchPoint(x, y);
    const now = Date.now();
    const dt = Math.max(1, now - (lastMoveTsRef.current || now));
    lastMoveTsRef.current = now;
    const draft = draftStrokeRef.current;
    if (!draft || draft.id !== id) return;
    const draftToolKind = childToolKind(draft.strokeMode, draft.color === CANVAS_BG);

    const last = draft.points[draft.points.length - 1];
    const d = Math.hypot(p.x - last.x, p.y - last.y);
    if (strokeMode === "paint") {
      if (d < 0.01) return;
      const interpolated = interpolateStrokePoints(
        last,
        p,
        draftToolKind === "marker" ? (brush === "s" ? 2.4 : brush === "m" ? 3.1 : 3.8) : brush === "s" ? 3 : brush === "m" ? 3.8 : 4.6
      );
      draft.points = [
        ...draft.points,
        ...interpolated.map((point) => clampPointToCanvas(point, canvasW, canvasH)),
      ];
      draft.path = [
        ...draft.path,
        ...interpolated.map((point) => [
          clamp01(point.x / canvasW),
          clamp01(point.y / canvasH),
        ] as [number, number]),
      ];
      draftStrokeRef.current = { ...draft };
      flushDraftPreview();
      return;
    }
    const maxJump =
      strokeMode === "detail"
        ? Math.max(640, Math.min(canvasW, canvasH) * 1.32)
        : Math.max(240, Math.min(canvasW, canvasH) * 0.68);
    if (d > maxJump) return;

    const speed = d / dt;
    const detailFactor =
      strokeMode === "detail"
        ? 0.028
        : brush === "s"
          ? 0.12
          : brush === "m"
            ? 0.24
            : 0.36;
    const minDist = Math.max(
      strokeMode === "detail" ? 0.0012 : brush === "s" ? 0.04 : 0.08,
      Math.min(
        strokeMode === "detail" ? 0.012 : brush === "s" ? 0.14 : 0.28,
        (0.22 + speed * 0.34) * detailFactor
      )
    );
    if (d < minDist) return;

    const interpolated = interpolateStrokePoints(
      last,
      p,
      strokeMode === "detail"
        ? 2
        : draftToolKind === "crayon"
          ? brush === "s"
            ? 2.8
            : brush === "m"
              ? 3.4
              : 4
          : brush === "s"
            ? 2.4
            : brush === "m"
              ? 3
              : 3.6
    );
    draft.points = [
      ...draft.points,
      ...interpolated.map((point) => clampPointToCanvas(point, canvasW, canvasH)),
    ];
    draft.path = [
      ...draft.path,
      ...interpolated.map((point) => [
        clamp01(point.x / canvasW),
        clamp01(point.y / canvasH),
      ] as [number, number]),
    ];
    draftStrokeRef.current = { ...draft };
    flushDraftPreview();
  };

  const endStroke = () => {
    const id = currentIdRef.current;
    currentIdRef.current = null;
    setFrozenGuessLabel(null);
    if (!id || !canvasW || !canvasH) return;
    const draft = draftStrokeRef.current;
    draftStrokeRef.current = null;
    if (draftPreviewRafRef.current != null) {
      cancelAnimationFrame(draftPreviewRafRef.current);
      draftPreviewRafRef.current = null;
    }
    setActiveStrokePreview(null);
    if (!draft || draft.id !== id) return;

    const finalStroke =
      draft.points.length < 2
        ? draft
        : (() => {
            const finalToolKind = childToolKind(draft.strokeMode, draft.color === CANVAS_BG);
            if (strokeMode === "paint") {
              const smoothedPaintPoints = smoothStroke(draft.points, canvasW, canvasH, {
                extraGentle: true,
                toolKind: finalToolKind,
              });
              return {
                ...draft,
                points: smoothedPaintPoints,
                path: simplifyNormalizedPath(
                  pointsToNormalizedPath(smoothedPaintPoints, canvasW, canvasH),
                  { minGap: 0.006, maxPoints: 72 }
                ),
              };
            }
            const smoothedPoints = smoothStroke(draft.points, canvasW, canvasH, {
              extraGentle: toddlerCanvasMode,
              preserveDetail:
                strokeMode === "detail" || brush === "s" || draft.points.length <= 10,
              toolKind: finalToolKind,
            });
            return {
              ...draft,
              points: smoothedPoints,
              path: simplifyNormalizedPath(
                pointsToNormalizedPath(smoothedPoints, canvasW, canvasH),
                {
                  minGap: strokeMode === "detail" ? 0.004 : finalToolKind === "crayon" ? 0.007 : 0.006,
                  maxPoints: strokeMode === "detail" ? 84 : 72,
                }
              ),
            };
          })();

    setStrokesSafe((prev) => [...prev, finalStroke]);
    if (
      strokeMode === "shape" &&
      !isEraser &&
      looksLikeBigOuterShape(finalStroke, canvasW, canvasH)
    ) {
      setShowFaceDetailsSuggestion(true);
    }
  };

  const undo = () => {
    setStrokesSafe((prev) => (prev.length ? prev.slice(0, -1) : prev));
  };

  const redoClear = () => {
    Alert.alert("Redo?", "This will clear the whole drawing.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Redo",
        style: "destructive",
        onPress: () => {
          resetForNextDrawing();
          setLastSavedFlow(null);
        },
      },
    ]);
  };

  const goLibrary = () => {
    router.push("/story/library" as any);
  };

  const playReveal = () => {
    if (isDrawing) {
      Alert.alert("Hold on", "Finish the stroke first, then tap Reveal.");
      return;
    }

    const current = strokesRef.current;
    if (!current.length) return;
    setResetAfterPlayerClose(false);
    const summary = summarizeDrawing(current, drawStartedAtRef.current);
    brainLog("drawing.reveal", "drawing.playReveal", {
      at: Date.now(),
      ...summary,
    }).catch(() => {});
    setPlayer(makeRevealMovie(current, activeMagicProfileSummary));
  };

  const openMagicChoicesForSubject = useCallback(
    (pending: PendingConfirm, subject: string) => {
      setPendingConfirm(null);
      setSelectedSubjectChoice(null);
      setSelectedMagicActionGroup("move");
      setPendingMagicChoices({
        pending,
        subject,
        selection: defaultMagicActionSelection(subject),
      });
    },
    []
  );

  const handleSaveMagicServerUrl = useCallback(async () => {
    const normalized = resolveReachableServerUrl(magicServerUrlDraft, SERVER_URL);
    setMagicServerUrlOverride(normalized);
    setMagicServerUrlDraft(normalized);
    if (normalized) {
      await AsyncStorage.setItem(MAGIC_SERVER_URL_OVERRIDE_KEY, normalized).catch(() => {});
      setMagicServerState("idle");
      setMagicEngineState("idle");
    } else {
      await AsyncStorage.removeItem(MAGIC_SERVER_URL_OVERRIDE_KEY).catch(() => {});
      setMagicServerState(SERVER_URL ? "idle" : "offline");
      setMagicEngineState(MAGIC_ENGINE_URL ? "idle" : "local");
    }
    setMagicFetchDebugInfo(null);
    setMagicDebugInfo(null);
  }, [magicServerUrlDraft]);

  const handleUseDetectedMagicServerUrl = useCallback(async () => {
    setMagicServerUrlDraft(SERVER_URL);
    setMagicServerUrlOverride("");
    await AsyncStorage.removeItem(MAGIC_SERVER_URL_OVERRIDE_KEY).catch(() => {});
    setMagicServerState(SERVER_URL ? "idle" : "offline");
    setMagicEngineState(MAGIC_ENGINE_URL ? "idle" : "local");
    setMagicFetchDebugInfo(null);
    setMagicDebugInfo(null);
  }, []);

  const handleTestMagicConnection = useCallback(async () => {
    const engineUrl =
      resolveReachableServerUrl(magicServerUrlDraft, MAGIC_ENGINE_URL || SERVER_URL) ||
      resolvedMagicEngineUrl;
    const storyUrl =
      resolveReachableServerUrl(magicServerUrlDraft, SERVER_URL) ||
      resolvedStoryServerUrl;
    const activeProfileSummary = buildActiveMagicProfileSummary(
      buildDrawingProfileSummary(childProfile),
      caregiverPreviewStyle
    );
    setTestingMagicConnection(true);
    try {
      const probeResult = await fetchMagicAnimationFromServer(
        {
          version: "2026-04-26",
          capability: "magic_ai_v1",
          kid: { name: childName || DEFAULT_CHILD_NAME, age: childProfile?.ageYears || 6 },
          drawing: {
            signature: "probe-rainbow",
            strokes: [
              { id: "probe_1", color: "#111111", width: 7, path: [[0.12, 0.62], [0.3, 0.2], [0.52, 0.18], [0.8, 0.58]] },
              { id: "probe_2", color: "#2563eb", width: 6, path: [[0.18, 0.66], [0.34, 0.3], [0.54, 0.28], [0.72, 0.6]] },
            ],
            image: null,
            recognizedSubjects: ["rainbow"],
            subjectGuess: "rainbow",
            drawingEssence: { layout: "top", silhouette: "wide", energy: "gentle", complexity: "simple", strokeCount: 2 },
            buildMode: "shape",
          },
          storyContext: {},
          profile: activeProfileSummary,
          renderPreferences: {
            target: "generated_clip",
            maxDurationSec: 8,
            safetyStyle: "balanced",
            preserveChildStyle: true,
          },
        },
        engineUrl
      );
      setMagicFetchDebugInfo(buildMagicFetchDebugInfo(probeResult, engineUrl));
      if (probeResult.ok) {
        const engineOutput = await cacheMagicAnimationMedia(
          normalizeMagicAnimationOutput(probeResult.body, engineUrl)
        );
        logMagicAnimationMediaDebug("probe", engineOutput);
        setMagicDebugInfo(engineOutput?.debug || null);
        setMagicEngineState(resolveMagicEngineState(engineOutput));
        setMagicServerState("connected");
      } else {
        setMagicDebugInfo(null);
        setMagicEngineState("local");
        setMagicServerState("offline");
      }
      const storyProbe = await fetchMagicStoryFromServer(
        {
          name: childName || DEFAULT_CHILD_NAME,
          age: childProfile?.ageYears || 6,
          subjectLabel: "rainbow",
          theme: "feelings",
          vibe: "bright",
        },
        storyUrl
      );
      if (!storyProbe.ok && probeResult.ok) {
        setMagicServerState("offline");
      }
    } finally {
      setTestingMagicConnection(false);
    }
  }, [
    caregiverPreviewStyle,
    childName,
    childProfile,
    childProfile?.ageYears,
    magicServerUrlDraft,
    resolvedMagicEngineUrl,
    resolvedStoryServerUrl,
  ]);

  const openMagicForCurrentDrawing = async (options?: {
    resetWhenClosed?: boolean;
    promptBeforePlayback?: boolean;
  }) => {
    const current = strokesRef.current;
    if (!current.length || magicBusy) return;

    setMagicBusy(true);

    const summary = summarizeDrawing(current, drawStartedAtRef.current);
    brainLog("drawing.magic", "drawing.playMagic", {
      at: Date.now(),
      ...summary,
    }).catch(() => {});
    const {
      kid,
      sig,
      recognition,
      local,
      route,
      inputStrokes,
      drawingEssence,
      cached,
      liveCachedSubject,
      drawingStorySeedPlan,
      drawingBuildMode,
      offlineMode,
    } = await buildCurrentDrawingStorySeed(current);
    const branchChoices = buildSafeBranchChoices(activeMagicProfileSummary);
    const requestId = createMagicRequestId(sig);
    activeMagicRequestIdRef.current = requestId;

    const payload = {
      requestId,
      mode: route.mode,
      theme: route.theme,
      age: kid.age,
      name: kid.name,
      seed: route.storySeed,
      sceneId: route.sceneId,
      actors: route.actors,
      vibe: route.vibe,
      meta: route.meta,
      sketch: { note: "kept for server compat" },
      drawingSignature: sig,
      emotionOptIn: true,
      kidStory: {
        title: "",
        hero: "",
        goal: "",
        next: "",
      },
    };
      const enginePayload = {
        requestId,
        kid,
        drawing: {
          signature: sig,
        strokes: inputStrokes,
        image: recognition.image || buildDrawingImagePayload(inputStrokes),
        recognition,
        objectIntent: drawingStorySeedPlan.objectIntent || null,
        recognizedSubjects:
          recognition.recognizedSubjects.length
            ? recognition.recognizedSubjects
            : drawingStorySeedPlan.recognizedSubjects || [],
        subjectGuess:
          drawingStorySeedPlan.subjectLabel ||
          recognition.primaryLabel ||
          "drawing",
        subjectConfidence: Number(
          recognition.confidence ?? local[0]?.confidence ?? 0.35
        ),
        subjectLocked: Boolean(cached),
        drawingEssence: drawingStorySeedPlan.drawingEssence || null,
          buildMode: drawingBuildMode,
        },
        storyContext: {
          route,
          storySeedPlan: drawingStorySeedPlan,
        adaptiveHint,
      },
      profile: activeMagicProfileSummary,
      renderPreferences: {
        target: "generated_clip",
        maxDurationSec: 8,
        safetyStyle: activeMagicProfileSummary?.magicPlaybackStyle === "more_calming" ? "calm" : "balanced",
          preserveChildStyle: true,
        },
      };
      const familyResolverDecision = getAsyncMagicSubjectDecision(enginePayload);
      enginePayload.drawing.familyResolver = familyResolverDecision;
    const pendingBase: PendingConfirm = {
      payload,
      serverGuess: {
        label: recognition.primaryLabel ?? local[0]?.label ?? "unknown",
        confidence: Number(recognition.confidence ?? local[0]?.confidence ?? 0.35),
      },
      localGuesses: local,
      kid,
      signature: sig,
      storySeedPlan: drawingStorySeedPlan,
      offlineMode,
      offlineServerMode: route.serverMode,
      offlineInputStrokes: inputStrokes,
    };

    try {
      const locked = liveCachedSubject ? liveCachedSubject : null;

      if (options?.promptBeforePlayback) {
        if (locked) {
          openMagicChoicesForSubject(pendingBase, locked);
          return;
        }
        setPendingConfirm(pendingBase);
        setSelectedSubjectChoice(null);
        return;
      }

      const initialSubjectLabel: SubjectLabel | undefined = locked
        ? toSubjectLabel(locked)
        : undefined;

      let offline = runMagicOffline(inputStrokes, {
        mode: offlineMode,
        title: "My Drawing",
        subjectLabel: initialSubjectLabel,
        serverMode: route.serverMode,
      });

      const subjectForText = locked || local[0]?.label || "unknown";
      logMagicRequestDebug("request_start", {
        requestId,
        drawingSignature: sig,
        requestedSubject: drawingStorySeedPlan.subjectLabel || "",
        localSubject: recognition.primaryLabel || local[0]?.label || "",
        subjectConfidence: Number(recognition.confidence ?? local[0]?.confidence ?? 0),
        subjectLocked: Boolean(liveCachedSubject),
        cachedSubject: liveCachedSubject || "",
        intentSubject: String(drawingStorySeedPlan.objectIntent?.subject || ""),
        intentEnvironment: String(drawingStorySeedPlan.objectIntent?.environment || ""),
      });

      setResetAfterPlayerClose(options?.resetWhenClosed === true);
      setActiveStorySeedPlan(drawingStorySeedPlan);
      setMagicEngineState("connecting");
      setMagicDebugInfo(null);
      setPlayer(null);
      setPendingConfirm(null);

      const engineResult = await fetchMagicAnimationSmart(enginePayload, resolvedMagicEngineUrl);
      if (activeMagicRequestIdRef.current !== requestId) {
        logMagicRequestDebug("request_ignored_stale", {
          requestId,
          activeRequestId: activeMagicRequestIdRef.current,
          drawingSignature: sig,
        });
        return;
      }
        const requestedAsyncSubject = String(
          familyResolverDecision?.requestedAsyncSubject || ""
        ).trim();
      const forceRainbowOnly =
        requestedAsyncSubject === "rainbow" ||
        String(drawingStorySeedPlan?.subjectLabel || "").trim().toLowerCase() === "rainbow" ||
        String(subjectForText || "").trim().toLowerCase() === "rainbow";
      logMagicRequestDebug("magic_transport_result", {
        requestId,
        requestedAsyncSubject: requestedAsyncSubject || "",
        mediaJobRouteUsed: requestedAsyncSubject ? "subject_job" : "animate_route",
        fetchOk: engineResult.ok === true,
        fallbackChosen: engineResult.ok !== true,
      });
      if (engineResult.ok) {
        const engineOutput = await cacheMagicAnimationMedia(
          normalizeMagicAnimationOutput(engineResult.body, resolvedMagicEngineUrl)
        );
        if (activeMagicRequestIdRef.current !== requestId) {
          logMagicRequestDebug("request_ignored_stale", {
            requestId,
            activeRequestId: activeMagicRequestIdRef.current,
            drawingSignature: sig,
          });
          return;
        }
        logMagicAnimationMediaDebug("confirm", engineOutput);
        if (forceRainbowOnly && engineOutput?.animationPlan?.engine !== "generated_clip") {
          setMagicEngineState("idle");
          setMagicServerState("connected");
          setPlayer(null);
          Alert.alert(
            "Rainbow Magic is not ready",
            "Yimma could not build the real rainbow animation right now."
          );
          return;
        }
        const aiStorySeedPlan = mergeMagicAnimationOutputIntoStorySeedPlan(
          drawingStorySeedPlan,
          engineOutput
        );
        setMagicDebugInfo(engineOutput?.debug || null);
        const resolvedEngineState = resolveMagicEngineState(engineOutput);
        const aiMovie =
          engineOutput &&
          buildSemanticMagicMovieFromAiPlan({
            output: engineOutput,
            offlineMovie: offline.movie,
            profileSummary: activeMagicProfileSummary,
            storySeedPlan: aiStorySeedPlan,
            branchChoices,
            drawingBuildMode,
          });
        setActiveStorySeedPlan(aiStorySeedPlan);
        setMagicEngineState(resolvedEngineState);
        setPlayer(
          aiMovie ||
            makeMagicMovieFromOffline(
              offline.movie,
              kid.name,
              {
                title: engineOutput?.title,
                story: engineOutput?.story,
                beats: engineOutput?.beats,
                emotionHint: engineOutput?.emotionHint,
                emotionQuestion: engineOutput?.emotionQuestion,
              },
              activeMagicProfileSummary,
              aiStorySeedPlan,
              branchChoices,
              drawingBuildMode
            )
        );
        setMagicServerState("connected");
        setMagicFetchDebugInfo(buildMagicFetchDebugInfo(engineResult, resolvedMagicEngineUrl));
        return;
      }
      const fallbackFetchDebug = buildMagicFetchDebugInfo(
        engineResult,
        resolvedMagicEngineUrl
      );
      const fallbackOverlay = buildMagicLocalFallbackOverlay(fallbackFetchDebug);
      logMagicRequestDebug("fallback_chosen", {
        requestId,
        requestedAsyncSubject: requestedAsyncSubject || "",
        mediaJobRouteUsed: requestedAsyncSubject ? "subject_job" : "animate_route",
        fallbackChosen: true,
        fallbackStatus: fallbackFetchDebug.status,
        fallbackError: fallbackFetchDebug.error || "",
        fallbackMessage: fallbackFetchDebug.message || "",
      });
      setMagicFetchDebugInfo(fallbackFetchDebug);
      if (forceRainbowOnly) {
        setMagicEngineState("idle");
        setMagicServerState("connected");
        setPlayer(null);
        Alert.alert(
          "Rainbow Magic is not ready",
          fallbackFetchDebug.message || "Yimma could not build the rainbow animation right now."
        );
        return;
      } else {
        setPlayer(
          makeMagicMovieFromOffline(
            offline.movie,
            kid.name,
            {
              title:
                subjectForText !== "unknown"
                  ? `My ${subjectForText} Story`
                  : "My Drawing",
            },
            activeMagicProfileSummary,
            drawingStorySeedPlan,
            branchChoices,
            drawingBuildMode,
            fallbackOverlay
          )
        );
      }

      if (locked) {
        const r = await fetchMagicStoryConfirmFromServer({
          ...payload,
          confirmedSubjectLabel: locked,
        }, resolvedStoryServerUrl);
        setMagicServerState(isServerReachable(r) ? "connected" : "offline");

        offline = runMagicOffline(inputStrokes, {
          mode: offlineMode,
          title: "My Drawing",
          subjectLabel: toSubjectLabel(locked),
          serverMode: route.serverMode,
        });

        if (r.ok) {
          const out = r.body?.output;
          setPlayer(
            makeMagicMovieFromOffline(
              offline.movie,
              kid.name,
              {
                title: out?.title ? String(out.title) : undefined,
                story: out?.story ? String(out.story) : undefined,
                beats: Array.isArray(out?.beats) ? out.beats : undefined,
                emotionHint: out?.emotionHint
                  ? String(out.emotionHint)
                  : undefined,
                emotionQuestion: out?.emotionQuestion
                  ? String(out.emotionQuestion)
                  : undefined,
              },
              activeMagicProfileSummary,
              drawingStorySeedPlan,
              branchChoices,
              drawingBuildMode,
              fallbackOverlay
            )
          );
        } else {
          setPlayer(
            makeMagicMovieFromOffline(
              offline.movie,
              kid.name,
              undefined,
              activeMagicProfileSummary,
              drawingStorySeedPlan,
              branchChoices,
              drawingBuildMode,
              fallbackOverlay
            )
          );
        }
        return;
      }

      const res = await fetchMagicStoryFromServer(payload, resolvedStoryServerUrl);
      setMagicServerState(isServerReachable(res) ? "connected" : "offline");

      if (res.ok) {
        const out = res.body?.output;
        const labelRaw = String(out?.subjectLabel ?? "unknown").toLowerCase();
        const confidence = Number(out?.subjectConfidence ?? 0.35);

        offline = runMagicOffline(inputStrokes, {
          mode: offlineMode,
          title: "My Drawing",
          subjectLabel: toSubjectLabel(labelRaw),
          serverMode: route.serverMode,
        });

        setPlayer(
          makeMagicMovieFromOffline(
            offline.movie,
            kid.name,
            {
              title: out?.title ? String(out.title) : undefined,
              story: out?.story ? String(out.story) : undefined,
              beats: Array.isArray(out?.beats) ? out.beats : undefined,
              emotionHint: out?.emotionHint
                ? String(out.emotionHint)
                : undefined,
              emotionQuestion: out?.emotionQuestion
                ? String(out.emotionQuestion)
                : undefined,
            },
            activeMagicProfileSummary,
            drawingStorySeedPlan,
            branchChoices,
            drawingBuildMode,
            fallbackOverlay
          )
        );

        if (options?.promptBeforePlayback) {
          setPendingConfirm({
            ...pendingBase,
            serverGuess: { label: labelRaw, confidence },
          });

          setSelectedSubjectChoice(null);
          return;
        }
        return;
      }

      const bestLocal = local[0]?.label ?? "unknown";
      offline = runMagicOffline(inputStrokes, {
        mode: offlineMode,
        title: "My Drawing",
        subjectLabel: toSubjectLabel(bestLocal),
        serverMode: route.serverMode,
      });

      setPlayer(
        makeMagicMovieFromOffline(
          offline.movie,
          kid.name,
          undefined,
          activeMagicProfileSummary,
          drawingStorySeedPlan,
          branchChoices,
          drawingBuildMode
        )
      );

      if (options?.promptBeforePlayback) {
        setPendingConfirm({
          ...pendingBase,
          serverGuess: {
            label: bestLocal,
            confidence: local[0]?.confidence ?? 0.35,
          },
        });

        setSelectedSubjectChoice(null);
      }
    } finally {
      if (activeMagicRequestIdRef.current === requestId) {
        activeMagicRequestIdRef.current = "";
      }
      setMagicBusy(false);
    }
  };

  const playMagic = async () => {
    if (isDrawing) {
      Alert.alert("Hold on", "Finish the stroke first, then tap Magic.");
      return;
    }

    await openMagicForCurrentDrawing({
      resetWhenClosed: false,
      promptBeforePlayback: false,
    });
  };

  const confirmAndLock = async (
    label: string,
    actionSelection?: MagicActionSelection,
    pendingOverride?: PendingConfirm | null
  ) => {
    const sourcePending = pendingOverride || pendingConfirm;
    if (!sourcePending || confirmBusy) return;
    setConfirmBusy(true);

    const chosen = String(label || "unknown").toLowerCase();
    const currentPendingConfirm = sourcePending;
    await setCachedSubject(
      currentPendingConfirm.kid.name,
      currentPendingConfirm.signature,
      chosen
    );
    const requestId = createMagicRequestId(currentPendingConfirm.signature);

    try {
      const branchChoices = buildSafeBranchChoices(activeMagicProfileSummary);
      activeMagicRequestIdRef.current = requestId;
      const chosenStorySeedPlan = buildStorySeedPlanForDrawing({
        kidName: currentPendingConfirm.kid.name,
        subject: chosen,
        route: {
          sceneId: currentPendingConfirm.payload?.sceneId,
          theme: currentPendingConfirm.payload?.theme,
          vibe: currentPendingConfirm.payload?.vibe,
          storySeed: currentPendingConfirm.payload?.seed,
          serverMode: currentPendingConfirm.offlineServerMode,
        },
        collectionTitle:
          chosen && chosen !== "unknown"
            ? `My ${subjectDisplay(chosen)} Story`
            : "My Drawing Story",
        pieceTitle:
          chosen && chosen !== "unknown"
            ? `${subjectDisplay(chosen)} begins the story`
            : "The drawing begins the story",
        includeGoal: false,
        drawingEssence: analyzeDrawingEssence(currentPendingConfirm.offlineInputStrokes),
        recognizedSubjects: normalizeRecognizedSubjects([
          chosen,
          currentPendingConfirm.serverGuess?.label,
          ...currentPendingConfirm.localGuesses.map((item) => item.label),
        ]),
      });
      const selectedActions =
        actionSelection || defaultMagicActionSelection(chosen);
      const expressiveStorySeedPlan = applyMagicActionSelection(
        chosenStorySeedPlan,
        selectedActions
      );

      const offline = runMagicOffline(currentPendingConfirm.offlineInputStrokes, {
        mode: currentPendingConfirm.offlineMode,
        title: "My Drawing",
        subjectLabel: toSubjectLabel(chosen),
        serverMode: currentPendingConfirm.offlineServerMode,
      });
      const confirmBuildMode =
        currentPendingConfirm.offlineInputStrokes.some((stroke) => Number(stroke.width || 0) <= 4)
          ? "detail"
          : "shape";

      setActiveStorySeedPlan(expressiveStorySeedPlan);
      setMagicEngineState("connecting");
      setMagicDebugInfo(null);
      setPlayer(null);
      setPendingConfirm(null);
      setPendingMagicChoices(null);
      setSelectedSubjectChoice(chosen);
      logMagicRequestDebug("request_start", {
        requestId,
        drawingSignature: currentPendingConfirm.signature,
        requestedSubject: chosen,
        localSubject: currentPendingConfirm.localGuesses[0]?.label || "",
        subjectConfidence: 1,
        subjectLocked: true,
        cachedSubject: chosen,
      });

      const engineResult = await fetchMagicAnimationSmart({
        requestId,
        kid: currentPendingConfirm.kid,
        drawing: {
          signature: currentPendingConfirm.signature,
          strokes: currentPendingConfirm.offlineInputStrokes,
          image: buildDrawingImagePayload(currentPendingConfirm.offlineInputStrokes),
          recognizedSubjects: expressiveStorySeedPlan.recognizedSubjects || [],
          subjectGuess: chosen,
          subjectConfidence: 1,
          subjectLocked: true,
          drawingEssence: expressiveStorySeedPlan.drawingEssence || null,
          buildMode: confirmBuildMode,
        },
        storyContext: {
          route: {
            sceneId: currentPendingConfirm.payload?.sceneId,
            theme: currentPendingConfirm.payload?.theme,
            vibe: currentPendingConfirm.payload?.vibe,
            storySeed: currentPendingConfirm.payload?.seed,
            serverMode: currentPendingConfirm.offlineServerMode,
          },
          storySeedPlan: expressiveStorySeedPlan,
        },
        profile: activeMagicProfileSummary,
        renderPreferences: {
          target: "generated_clip",
          maxDurationSec: 8,
          safetyStyle: activeMagicProfileSummary?.magicPlaybackStyle === "more_calming" ? "calm" : "balanced",
          preserveChildStyle: true,
        },
      }, resolvedMagicEngineUrl);
      if (activeMagicRequestIdRef.current !== requestId) {
        logMagicRequestDebug("request_ignored_stale", {
          requestId,
          activeRequestId: activeMagicRequestIdRef.current,
          drawingSignature: currentPendingConfirm.signature,
        });
        return;
      }
        const confirmResolverDecision = getAsyncMagicSubjectDecision({
          drawing: {
            signature: currentPendingConfirm.signature,
            strokes: currentPendingConfirm.offlineInputStrokes,
            recognizedSubjects: expressiveStorySeedPlan.recognizedSubjects || [],
            subjectGuess: chosen,
            subjectConfidence: 1,
            subjectLocked: true,
            drawingEssence: expressiveStorySeedPlan.drawingEssence || null,
            buildMode: confirmBuildMode,
            familyResolver: null,
          },
          storyContext: {
            storySeedPlan: expressiveStorySeedPlan,
          },
        });
        const requestedAsyncSubject = String(
          confirmResolverDecision?.requestedAsyncSubject || ""
        ).trim();
      const forceRainbowOnly =
        requestedAsyncSubject === "rainbow" ||
        String(expressiveStorySeedPlan?.subjectLabel || "").trim().toLowerCase() === "rainbow" ||
        String(chosen || "").trim().toLowerCase() === "rainbow";
      logMagicRequestDebug("magic_transport_result", {
        requestId,
        requestedAsyncSubject: requestedAsyncSubject || "",
        mediaJobRouteUsed: requestedAsyncSubject ? "subject_job" : "animate_route",
        fetchOk: engineResult.ok === true,
        fallbackChosen: engineResult.ok !== true,
        confirmFlow: true,
      });
      if (engineResult.ok) {
        const engineOutput = await cacheMagicAnimationMedia(
          normalizeMagicAnimationOutput(engineResult.body, resolvedMagicEngineUrl)
        );
        if (activeMagicRequestIdRef.current !== requestId) {
          logMagicRequestDebug("request_ignored_stale", {
            requestId,
            activeRequestId: activeMagicRequestIdRef.current,
            drawingSignature: currentPendingConfirm.signature,
          });
          return;
        }
        logMagicAnimationMediaDebug("direct", engineOutput);
        if (forceRainbowOnly && engineOutput?.animationPlan?.engine !== "generated_clip") {
          setMagicEngineState("idle");
          setMagicServerState("connected");
          setPlayer(null);
          Alert.alert(
            "Rainbow Magic is not ready",
            "Yimma could not build the real rainbow animation right now."
          );
          return;
        }
        const aiStorySeedPlan = mergeMagicAnimationOutputIntoStorySeedPlan(
          expressiveStorySeedPlan,
          engineOutput
        );
        setMagicDebugInfo(engineOutput?.debug || null);
        const resolvedEngineState = resolveMagicEngineState(engineOutput);
        const aiMovie =
          engineOutput &&
          buildSemanticMagicMovieFromAiPlan({
            output: engineOutput,
            offlineMovie: offline.movie,
            profileSummary: activeMagicProfileSummary,
            storySeedPlan: aiStorySeedPlan,
            branchChoices,
            drawingBuildMode: confirmBuildMode,
          });
        setActiveStorySeedPlan(aiStorySeedPlan);
        setMagicEngineState(resolvedEngineState);
        setPlayer(
          aiMovie ||
            makeMagicMovieFromOffline(
              offline.movie,
              currentPendingConfirm.kid.name,
              {
                title: engineOutput?.title,
                story: engineOutput?.story,
                beats: engineOutput?.beats,
                emotionHint: engineOutput?.emotionHint,
                emotionQuestion: engineOutput?.emotionQuestion,
              },
              activeMagicProfileSummary,
              aiStorySeedPlan,
              branchChoices,
              confirmBuildMode
            )
        );
        setMagicServerState("connected");
        setMagicFetchDebugInfo(buildMagicFetchDebugInfo(engineResult, resolvedMagicEngineUrl));
        return;
      }
        const fallbackFetchDebug = buildMagicFetchDebugInfo(
          engineResult,
          resolvedMagicEngineUrl
        );
        const fallbackOverlay = buildMagicLocalFallbackOverlay(fallbackFetchDebug);
        logMagicRequestDebug("fallback_chosen", {
          requestId,
          requestedAsyncSubject: requestedAsyncSubject || "",
          mediaJobRouteUsed: requestedAsyncSubject ? "subject_job" : "animate_route",
          fallbackChosen: true,
          fallbackStatus: fallbackFetchDebug.status,
          fallbackError: fallbackFetchDebug.error || "",
          fallbackMessage: fallbackFetchDebug.message || "",
          confirmFlow: true,
        });
        setMagicFetchDebugInfo(fallbackFetchDebug);
        if (forceRainbowOnly) {
          setMagicEngineState("idle");
          setMagicServerState("connected");
          setPlayer(null);
        Alert.alert(
          "Rainbow Magic is not ready",
          fallbackFetchDebug.message || "Yimma could not build the rainbow animation right now."
        );
        return;
        } else {
          setPlayer(
            makeMagicMovieFromOffline(
              offline.movie,
              currentPendingConfirm.kid.name,
            undefined,
            activeMagicProfileSummary,
            expressiveStorySeedPlan,
            branchChoices,
            confirmBuildMode,
            fallbackOverlay
          )
        );
      }

      const r = await fetchMagicStoryConfirmFromServer({
        ...currentPendingConfirm.payload,
        confirmedSubjectLabel: chosen,
      }, resolvedStoryServerUrl);
      setMagicServerState(isServerReachable(r) ? "connected" : "offline");

      if (r.ok) {
        const out = r.body?.output;
        setPlayer(
          makeMagicMovieFromOffline(
            offline.movie,
            currentPendingConfirm.kid.name,
            {
              title: out?.title ? String(out.title) : undefined,
              story: out?.story ? String(out.story) : undefined,
              beats: Array.isArray(out?.beats) ? out.beats : undefined,
              emotionHint: out?.emotionHint
                ? String(out.emotionHint)
                : undefined,
              emotionQuestion: out?.emotionQuestion
                ? String(out.emotionQuestion)
                : undefined,
            },
            activeMagicProfileSummary,
            expressiveStorySeedPlan,
            branchChoices,
            confirmBuildMode,
            fallbackOverlay
          )
        );
      } else {
        setPlayer(
          makeMagicMovieFromOffline(
            offline.movie,
            currentPendingConfirm.kid.name,
            undefined,
            activeMagicProfileSummary,
            expressiveStorySeedPlan,
            branchChoices,
            confirmBuildMode,
            fallbackOverlay
          )
        );
      }
    } finally {
      if (activeMagicRequestIdRef.current === requestId) {
        activeMagicRequestIdRef.current = "";
      }
      setSelectedSubjectChoice(null);
      setConfirmBusy(false);
    }
  };

  const chooseSubject = async (label: string) => {
    if (!pendingConfirm || confirmBusy) return;
    setSelectedSubjectChoice(label);
    await new Promise((resolve) => setTimeout(resolve, 140));
    openMagicChoicesForSubject(pendingConfirm, label);
  };

  const buildCurrentDrawingStorySeed = useCallback(async (current: Stroke[]): Promise<{
    kid: { name: string; age: number };
    sig: string;
    recognition: DrawingRecognitionResult;
    local: Array<{ label: string; confidence: number }>;
    route: ReturnType<typeof routeScene>;
    inputStrokes: Array<{
      id: string;
      color: string;
      width: number;
      path: Array<[number, number]>;
    }>;
    drawingEssence: DrawingEssenceProfile;
    cached: string | null;
    liveCachedSubject: string | null;
    drawingStorySeedPlan: StorySeedPlan;
    drawingBuildMode: "shape" | "detail";
    offlineMode: "calm" | "active" | "creative";
  }> => {
    const kid = { name: childName || DEFAULT_CHILD_NAME, age: 6 };
    const base: MiniStroke[] = current.map((s) => ({
      color: s.color,
      path: s.path,
    }));
    const sig = drawingSignature(base);
    const legacyLocal = guessSubject(base).guesses.slice(0, 5).map((g) => ({
      label: g.label,
      confidence: g.confidence,
    }));
    const inputStrokes = current.map((s) => ({
      id: s.id,
      color: s.color,
      width: s.width,
      path: s.path,
    }));
    const drawingImage = buildDrawingImagePayload(inputStrokes);
    const recognition = recognizeDrawingSubject({
      strokes: inputStrokes,
      image: drawingImage,
      recognizedSubjects: legacyLocal.map((item) => item.label),
      subjectGuess: legacyLocal[0]?.label,
      subjectConfidence: legacyLocal[0]?.confidence,
    });
    const local = legacyLocal;
    const recognizedSubjects = normalizeRecognizedSubjects(
      local.map((item) => item.label)
    );
    const route = routeScene(base, kid.name);
    const drawingEssence = analyzeDrawingEssence(inputStrokes);
    const cached = await getCachedSubject(kid.name, sig);
    const liveCachedSubject = shouldUseCachedSubjectForLiveMagic(cached, local)
      ? cached
      : null;
    const initialSubjectForStory =
      (liveCachedSubject && liveCachedSubject !== "unknown"
        ? liveCachedSubject
        : local[0]?.label) || "drawing";
    const baseStorySeedPlan = buildStorySeedPlanForDrawing({
      kidName: kid.name,
      subject: initialSubjectForStory,
      route,
      adaptiveHint,
      collectionTitle:
        initialSubjectForStory && initialSubjectForStory !== "unknown"
          ? `My ${subjectDisplay(initialSubjectForStory)} Story`
          : "My Drawing Story",
      pieceTitle:
        initialSubjectForStory && initialSubjectForStory !== "unknown"
          ? `${subjectDisplay(initialSubjectForStory)} begins the story`
          : "The drawing begins the story",
      includeGoal: false,
      drawingEssence,
      recognizedSubjects,
    });
    const objectIntent = buildDrawingObjectIntent({
      subject:
        baseStorySeedPlan.subjectLabel ||
        recognition.primaryLabel ||
        initialSubjectForStory,
      recognition,
      route,
    });
    const drawingStorySeedPlan = {
      ...baseStorySeedPlan,
      objectIntent,
    };

    return {
      kid,
      sig,
      recognition,
      local,
      route,
      inputStrokes,
      drawingEssence,
      cached,
      liveCachedSubject,
      drawingStorySeedPlan,
      drawingBuildMode:
        summarizeStrokeMode(current) === "detail" ? "detail" : "shape",
      offlineMode:
        route.vibe === "soft"
          ? ("calm" as const)
          : route.vibe === "hero"
            ? ("active" as const)
            : ("creative" as const),
    };
  }, [adaptiveHint, childName]);

  const onSavePiece = async (options?: {
    storySeedPlanOverride?: StorySeedPlan | null;
  }): Promise<SavePieceResult | null> => {
    const current = strokesRef.current;
    if (!current.length) return null;

    if (isDrawing) {
      Alert.alert("Hold on", "Lift your finger first, then tap Save.");
      return null;
    }

    const kidName = childName || DEFAULT_CHILD_NAME;

    const mini: MiniStroke[] = current.map((s) => ({
      color: s.color,
      path: s.path,
    }));
    const sig = drawingSignature(mini);

    const localTop = guessSubject(mini).guesses[0];
    const subjectGuessRaw = localTop?.label ?? "unknown";
    const subjectGuess: SubjectLabel = toSubjectLabel(subjectGuessRaw);
    const subjectConfidence = localTop?.confidence ?? 0.25;

    const cached = await getCachedSubject(kidName, sig);
    let subjectLabel: SubjectLabel = cached
      ? toSubjectLabel(cached)
      : subjectGuess;
    let subjectLocked = !!cached;

    if (!subjectLocked && pendingConfirm && pendingConfirm.signature === sig) {
      const g = pendingConfirm.serverGuess;
      const cand: SubjectLabel = toSubjectLabel(g?.label || "unknown");
      const conf = Number(g?.confidence ?? 0);

      if (cand !== "unknown" && conf >= AUTO_LOCK_CONFIDENCE) {
        subjectLabel = cand;
        subjectLocked = true;
        await setCachedSubject(kidName, sig, cand);
      } else if (cand !== "unknown") {
        subjectLabel = cand;
      }
    } else if (!subjectLocked) {
      if (
        subjectLabel === "unknown" &&
        subjectConfidence >= LOCAL_SAVE_CONFIDENCE
      ) {
        subjectLabel = subjectGuess;
      }
    }

    const piece: PersistedPiece = {
      id: `p_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      kidName,
      createdAt: Date.now(),
      signature: sig,

      subjectLabel,
      subjectLocked,

      subjectGuess,
      subjectConfidence,

      strokes: current.map((s) => ({
        id: s.id,
        color: s.color,
        width: s.width,
        path: s.path,
      })),
      miniStrokes: mini,

      title:
        subjectLabel && subjectLabel !== "unknown"
          ? `My ${subjectDisplay(subjectLabel)}`
          : "My Drawing",
      strokeCount: current.length,
      source: "drawing",
    };

    const saved = await persistPiece(piece);
    if (saved) {
      const route = routeScene(mini, kidName);
      const collectionId = await upsertCartoonCollectionFromPiece(
        saved as PersistedPiece,
        {
          adaptiveHint,
          storySeedPlan:
            options?.storySeedPlanOverride ?? activeStorySeedPlan,
          route,
        }
      );

      setLastSavedFlow({
        pieceId: String((saved as any).id || piece.id),
        subjectLabel: String(
          (saved as any).subjectLabel || subjectLabel || "unknown"
        ),
        subjectLocked: Boolean((saved as any).subjectLocked ?? subjectLocked),
        title: String((saved as any).title || piece.title || "Drawing"),
        collectionId,
      });

      return {
        piece: saved as PersistedPiece,
        collectionId,
      };
    }
    return null;
  };

  const onNext = async () => {
    if (!canPlay || isDrawing || nextBusy) return;
    setNextBusy(true);
    try {
      const saved = await onSavePiece();
      if (!saved) return;

      router.push(`/story/preview?id=${saved.collectionId}`);
    } catch (e: any) {
      Alert.alert("Next failed", String(e?.message || e));
    } finally {
      setNextBusy(false);
    }
  };

  const onSaveOnly = async () => {
    if (!canPlay || isDrawing || saveBusy) return;
    setSaveBusy(true);
    try {
      const saved = await onSavePiece();
      if (!saved) return;

      const savedPiece = saved.piece;
      const savedSubject = String(
        (savedPiece as any)?.subjectLabel || (savedPiece as any)?.subjectGuess || "drawing"
      );
      const savedMessage =
        savedSubject && savedSubject !== "unknown"
          ? `Your ${subjectDisplay(savedSubject)} drawing is saved and ready for story preview.`
          : "Your drawing is saved and ready for story preview.";
      Alert.alert("Saved!", savedMessage, [
        {
          text: "Stay here",
          style: "cancel",
        },
        {
          text: "Open Preview",
          onPress: () => {
            router.push(`/story/preview?id=${saved.collectionId}`);
          },
        },
      ]);
    } catch (e: any) {
      Alert.alert("Save failed", String(e?.message || e));
    } finally {
      setSaveBusy(false);
    }
  };

  const svgPaths = useMemo(() => {
    return strokes.map((s) => ({
      id: s.id,
      d: pointsToSvgPath(s.points, strokePathMode(s.strokeMode)),
      color: s.color,
      width: s.width,
    }));
  }, [strokes]);

  const currentMini = useMemo<MiniStroke[]>(
    () => strokes.map((s) => ({ color: s.color, path: s.path })),
    [strokes]
  );

  const currentGuesses = useMemo(() => {
    if (!currentMini.length) return [];
    return guessSubject(currentMini).guesses;
  }, [currentMini]);
  const currentGuess = useMemo(() => {
    return currentGuesses[0] || null;
  }, [currentGuesses]);
  const stableGuessLabel = isDrawing
    ? frozenGuessLabel
    : currentGuess?.label || null;
  const caregiverDrawingBrain = useMemo(() => {
    if (!currentMini.length) return null;
    const recognizedSubjects = normalizeRecognizedSubjects(
      currentGuesses.map((guess) => guess.label)
    );
    return analyzeDrawingBrain({
      subjectGuess: currentGuess?.label || undefined,
      recognizedSubjects,
      subjectConfidence: currentGuess?.confidence,
      subjectLocked: false,
      strokes: strokes.map((stroke) => ({
        path: stroke.path,
        color: stroke.color,
        colorName: stroke.color,
      })),
      strokesCount: strokes.length,
    });
  }, [currentGuesses, currentGuess?.confidence, currentGuess?.label, currentMini.length, strokes]);

  const adaptiveGoalText = useMemo((): string => {
    return getAdaptiveSuggestedSkillName(adaptiveHint);
  }, [adaptiveHint]);
  const drawingProfileSummary = useMemo(
    () => buildDrawingProfileSummary(childProfile),
    [childProfile]
  );
  const activeMagicProfileSummary = useMemo(() => {
    return buildActiveMagicProfileSummary(
      drawingProfileSummary,
      caregiverPreviewStyle
    );
  }, [caregiverPreviewStyle, drawingProfileSummary]);
  const activeMagicStyleLabel = useMemo(() => {
    const style = caregiverPreviewStyle || drawingProfileSummary?.magicPlaybackStyle || "more_story";
    return style === "more_calming"
      ? "More calming"
      : style === "less_words"
        ? "Less words"
        : style === "more_teaching"
          ? "More teaching"
          : "More story";
  }, [caregiverPreviewStyle, drawingProfileSummary?.magicPlaybackStyle]);

  const handleChooseBranch = useCallback(
    (choice: MiniBranchChoice) => {
      if (!player) return;
      const branchChoices = buildSafeBranchChoices(activeMagicProfileSummary).filter(
        (item) => item.id !== choice.id
      );
      const currentBackdrop =
        Array.isArray(player.frames) && player.frames.length
          ? ((player.frames.find((frame) => {
              return (
                frame &&
                !Array.isArray(frame) &&
                Array.isArray((frame as MiniSemanticFrame).backdropStrokes)
              );
            }) as MiniSemanticFrame | undefined)?.backdropStrokes ??
            buildSceneBackdropFromOfflineMovie(player))
          : buildSceneBackdropFromOfflineMovie(player);
      const seedPlan =
        activeStorySeedPlan ||
        ({
          mood: "curious",
          theme: "friendship",
          motionStyle: "gentle",
          title: player.title || "Story",
          intro: player.story || choice.text,
          openingLine: choice.text,
          prompt: "Keep the story going with one safe next part.",
          scenePlan: [],
          updatedAt: Date.now(),
        } satisfies StorySeedPlan);
      const priorSteps = Array.isArray(player.storySteps)
        ? player.storySteps.filter(Boolean).slice(0, 2)
        : [];
      const nextMovie = buildSemanticMagicMovie({
        title: player.title || choice.label,
        story: [String(player.story || "").trim(), choice.text].filter(Boolean).join(" "),
        storySteps: [
          priorSteps[0] || "The story is still here.",
          priorSteps[1] || "Now the story chooses one feeling.",
          choice.text,
        ],
        storySeedPlan: {
          ...seedPlan,
          updatedAt: Date.now(),
          prompt: choice.text,
        },
        profileSummary: activeMagicProfileSummary,
        musicTrackId: player.musicTrackId,
        backdropStrokes: currentBackdrop,
        branchChoices,
        saveArcLabel: player.saveArcLabel || "Save this story arc",
      });
      setPlayer(nextMovie);
    },
    [activeMagicProfileSummary, activeStorySeedPlan, player]
  );

  const handleSaveArc = useCallback(async () => {
    if (!player) return;
    const record: FavoriteStoryArcRecord = {
      id: `story_arc_${Date.now()}`,
      title: String(player.title || "Story arc"),
      savedAt: Date.now(),
      movie: player,
      storySeedPlan: activeStorySeedPlan || null,
    };
    const arcs = await saveFavoriteStoryArc(record);
    setFavoriteStoryArcs(arcs);
    Alert.alert("Saved", "This story arc is ready to revisit later.");
  }, [activeStorySeedPlan, player]);

  const openFavoriteStoryArc = useCallback(() => {
    const arc = favoriteStoryArcs[0];
    if (!arc) return;
    setResetAfterPlayerClose(false);
    setActiveStorySeedPlan(arc.storySeedPlan || null);
    setPlayer(arc.movie);
  }, [favoriteStoryArcs]);

  const openCurrentStoryArc = useCallback(async () => {
    if (isDrawing) {
      Alert.alert("Hold on", "Finish the stroke first, then open Story arc.");
      return;
    }

    const current = strokesRef.current;
    if (current.length > 0) {
      const drawingContext = await buildCurrentDrawingStorySeed(current);
      const saved = await onSavePiece({
        storySeedPlanOverride: drawingContext.drawingStorySeedPlan,
      });
      if (saved?.collectionId) {
        router.push(`/story/preview?id=${saved.collectionId}`);
      }
      return;
    }

    if (lastSavedFlow?.collectionId) {
      router.push(`/story/preview?id=${lastSavedFlow.collectionId}`);
      return;
    }

    openFavoriteStoryArc();
  }, [
    buildCurrentDrawingStorySeed,
    isDrawing,
    lastSavedFlow?.collectionId,
    onSavePiece,
    openFavoriteStoryArc,
    router,
  ]);

  const coachHintText = useMemo(() => {
    return buildAdaptiveStoryHintText(adaptiveHint);
  }, [adaptiveHint]);

  const communicationPromptText = useMemo(() => {
    if (isDrawing) {
      if (drawingProfileSummary?.communicationMode === "gesture") {
        return "Keep going. Show the biggest part with shape and movement.";
      }
      if (drawingProfileSummary?.usesVisualSupports) {
        return "Keep going. Show the biggest visual clue first.";
      }
      return "Keep going. Show the biggest part of what you want to say.";
    }

    if (lastSavedFlow) {
      return buildStoryAssetLabel(lastSavedFlow.subjectLabel, lastSavedFlow.title);
    }

    if (drawingProfileSummary?.favoriteTopic) {
      return `Draw the thing, feeling, or place you want Yimma to understand. You can begin with ${drawingProfileSummary.favoriteTopic}.`;
    }

    return "Draw the thing, feeling, or place you want Yimma to understand.";
  }, [drawingProfileSummary, isDrawing, lastSavedFlow, stableGuessLabel]);

  const communicationSupportText = useMemo(() => {
    if (isDrawing) {
      if (drawingProfileSummary?.calmingSupport) {
        return `The canvas stays still while you draw. If it feels hard, use ${drawingProfileSummary.calmingSupport}, then keep going.`;
      }
      return "The canvas stays still while you draw. Lift your finger when you want tools or story actions.";
    }

    if (magicServerState === "offline") {
      if (drawingProfileSummary?.motivator) {
        return `AI Magic is unreachable right now. Yimma is using a safe local fallback, and ${drawingProfileSummary.motivator} can still be part of what happens next.`;
      }
      return "AI Magic is unreachable right now. Yimma is using a safe local fallback story.";
    }

    if (magicServerState === "connected") {
      if (coachHintText) {
        return `${coachHintText} Magic can add extra story detail right now.`;
      }
    }

    if (coachHintText) {
      return `${coachHintText} Save when it feels right and open Preview.`;
    }

    if (drawingProfileSummary?.motivator) {
      return `Save when it feels right and Yimma will turn the drawing into a story world. ${drawingProfileSummary.motivator} can become part of what happens next.`;
    }

    return "Save when it feels right and Yimma will turn the drawing into a story world.";
  }, [coachHintText, drawingProfileSummary, isDrawing, magicServerState]);

  const communicationBadgeText = useMemo(() => {
    if (isDrawing) {
      return "Drawing now";
    }

    if (lastSavedFlow?.subjectLabel && lastSavedFlow.subjectLabel !== "unknown") {
      return `Saved as ${subjectDisplay(lastSavedFlow.subjectLabel)}`;
    }

    if (strokes.length > 0) {
      return `${strokes.length} stroke${strokes.length === 1 ? "" : "s"}`;
    }

    return "Ready to draw";
  }, [isDrawing, lastSavedFlow, stableGuessLabel, strokes.length]);

  const magicBadgeText = useMemo(() => {
    if (magicEngineState === "connecting") return "AI connecting";
    if (magicEngineState === "ai_clip") return "AI clip";
    if (magicEngineState === "ai_story") return "AI story";
    if (magicServerState === "offline" && magicFetchDebugInfo) return "AI unreachable";
    if (magicEngineState === "local") return "Local magic";
    if (magicServerState === "connected") return "Magic detail on";
    if (magicServerState === "offline") return "Offline magic";
    return resolvedMagicEngineUrl || resolvedStoryServerUrl ? "Magic ready" : "Offline magic";
  }, [magicEngineState, magicFetchDebugInfo, magicServerState, resolvedMagicEngineUrl, resolvedStoryServerUrl]);
  const kidCanvasMode = drawingProfileSummary?.kidCanvasMode !== false;
  const toddlerCanvasMode = Boolean(drawingProfileSummary?.toddlerCanvasMode);
  const blankCanvasMode = Boolean(drawingProfileSummary?.blankCanvasMode);
  const fullScreenCanvasMode = false;
  const hasCurrentStoryArc = strokes.length > 0 || Boolean(lastSavedFlow?.collectionId);
  const hasAnyStoryArc = hasCurrentStoryArc || favoriteStoryArcs.length > 0;
  const storyArcButtonLabel = hasCurrentStoryArc ? "Story arc" : "Saved arc";

  const caregiverMagicDebugRows = useMemo(() => {
    if (kidCanvasMode) return [];
    const rows: Array<{ label: string; value: string }> = [
      { label: "Mode", value: magicBadgeText },
      { label: "Server", value: magicServerState },
      { label: "URL", value: resolvedMagicEngineUrl || "not set" },
    ];
    if (magicDebugInfo?.branch) {
      rows.push({ label: "Branch", value: magicDebugInfo.branch });
    }
    if (magicDebugInfo?.engineCase) {
      rows.push({ label: "Engine", value: magicDebugInfo.engineCase });
    }
    if (magicDebugInfo?.providerStatus) {
      rows.push({ label: "Provider", value: magicDebugInfo.providerStatus });
    } else {
      rows.push({
        label: "Provider",
        value: magicDebugInfo?.providerConfigured ? "configured" : "not configured",
      });
    }
    if (magicFetchDebugInfo) {
      rows.push({
        label: "Fetch",
        value: magicFetchDebugInfo.ok
          ? `ok:${magicFetchDebugInfo.status}`
          : `${magicFetchDebugInfo.error || "failed"}:${magicFetchDebugInfo.status}`,
      });
      if (magicFetchDebugInfo.message) {
        rows.push({ label: "Message", value: magicFetchDebugInfo.message });
      }
    }
    return rows;
  }, [kidCanvasMode, magicBadgeText, magicDebugInfo, magicFetchDebugInfo, magicServerState, resolvedMagicEngineUrl]);
  const caregiverProviderPlanSummary = useMemo(() => {
    return magicDebugInfo?.providerPlan || null;
  }, [magicDebugInfo?.providerPlan]);

  const selectMarkerTool = useCallback(() => {
    setIsEraser(false);
    setStrokeMode("paint");
    setBrush("m");
  }, []);

  const selectCrayonTool = useCallback(() => {
    setIsEraser(false);
    setStrokeMode("shape");
    setBrush("l");
  }, []);

  const selectPencilTool = useCallback(() => {
    setIsEraser(false);
    setStrokeMode("detail");
    setBrush("m");
  }, []);

  const selectEraserTool = useCallback(() => {
    setIsEraser(true);
    setBrush("l");
  }, []);

  const activeToolLabel = useMemo(() => {
    if (activeChildTool === "eraser") return "Eraser";
    if (activeChildTool === "crayon") return "Crayon";
    if (activeChildTool === "pencil") return "Pencil";
    return "Marker";
  }, [activeChildTool]);

  const canvasOverlayText = useMemo(() => {
    if (isDrawing) {
      return isEraser
        ? "Erase gently, then keep drawing."
        : drawingProfileSummary?.usesVisualSupports
          ? "Keep drawing. The canvas is locked in. Show one clear visual clue."
          : "Keep drawing. The canvas is locked in.";
    }

    if (isEraser) {
      return "Erase the part you want to change, then keep going.";
    }

    if (strokes.length > 0) {
      if (drawingProfileSummary?.communicationMode === "gesture") {
        return "Keep drawing the biggest movement or clue in your idea.";
      }
      return "Keep drawing the biggest parts of your idea.";
    }

    if (drawingProfileSummary?.favoriteTopic) {
      return `Start with the biggest part. ${drawingProfileSummary.favoriteTopic} is okay if that helps you begin.`;
    }

    return "Start with the biggest part of what you want to say.";
  }, [drawingProfileSummary, isDrawing, isEraser, stableGuessLabel, strokes.length]);

  const canvasStatusText = useMemo(() => {
    if (isDrawing) {
      if (activeChildTool === "marker") return "Marker helps connect the big parts of your idea.";
      if (activeChildTool === "crayon") return "Crayon keeps playful shapes easy to see.";
      if (activeChildTool === "pencil") return "Pencil can add a few little details.";
      return "Eraser makes it easy to fix one part and keep going.";
    }

    if (lastSavedFlow) {
      return buildStoryAssetLabel(lastSavedFlow.subjectLabel, lastSavedFlow.title);
    }

    if (drawingProfileSummary?.communicationMode) {
      return `Draw, then tap Magic or Next. Yimma will keep supporting ${drawingProfileSummary.communicationMode} communication.`;
    }

    return "Draw your idea, then tap Magic.";
  }, [activeChildTool, drawingProfileSummary, isDrawing, lastSavedFlow]);
  const caregiverGuessNote = useMemo(() => {
    if (kidCanvasMode) return "";
    if (lastSavedFlow?.subjectLabel) return buildCaregiverGuessNote(lastSavedFlow.subjectLabel);
    if (stableGuessLabel) return buildCaregiverGuessNote(stableGuessLabel);
    return "";
  }, [kidCanvasMode, lastSavedFlow, stableGuessLabel]);
  const toolbarAlignment = drawingProfileSummary?.toolbarAlignment || "center";
  const compactToolbarAlignmentStyle =
    toolbarAlignment === "left"
      ? styles.compactToolRowLeft
      : toolbarAlignment === "right"
        ? styles.compactToolRowRight
        : styles.compactToolRowCenter;
  const topBarActionsAlignmentStyle =
    toolbarAlignment === "left"
      ? styles.topBarActionsLeft
      : toolbarAlignment === "right"
        ? styles.topBarActionsRight
        : styles.topBarActionsCenter;

  useEffect(() => {
    if (toddlerCanvasMode && strokes.length === 0 && brush === "m") {
      setBrush("l");
    }
  }, [brush, strokes.length, toddlerCanvasMode]);

  useEffect(() => {
    if (!selectedSubjectChoice) {
      subjectChoicePulse.setValue(1);
      return;
    }

    subjectChoicePulse.setValue(0.94);
    Animated.spring(subjectChoicePulse, {
      toValue: 1,
      useNativeDriver: true,
      bounciness: 10,
      speed: 18,
    }).start();
  }, [selectedSubjectChoice, subjectChoicePulse]);

  useEffect(() => {
    if (!showFaceDetailsSuggestion) {
      faceDetailsPulse.setValue(1);
      return;
    }
    faceDetailsPulse.setValue(0.97);
    Animated.sequence([
      Animated.spring(faceDetailsPulse, {
        toValue: 1.04,
        useNativeDriver: true,
        bounciness: 8,
        speed: 18,
      }),
      Animated.spring(faceDetailsPulse, {
        toValue: 1,
        useNativeDriver: true,
        bounciness: 6,
        speed: 18,
      }),
    ]).start();
  }, [faceDetailsPulse, showFaceDetailsSuggestion]);

  useEffect(() => {
    if (strokeMode === "detail" || strokeMode === "paint" || isEraser) {
      setShowFaceDetailsSuggestion(false);
    }
  }, [isEraser, strokeMode]);

  const handleCanvasStrokeStart = useCallback(
    (x: number, y: number) => {
      const didStart = startStroke(x, y);
      setIsDrawing(didStart);
    },
    [activeColor, activeWidth, canvasW, canvasH, currentGuess, strokeMode]
  );

  const handleCanvasStrokeMove = useCallback(
    (x: number, y: number) => {
      moveStroke(x, y);
    },
    [brush, canvasW, canvasH, strokeMode]
  );

  const handleCanvasStrokeEnd = useCallback(() => {
    setIsDrawing(false);
    endStroke();
  }, [brush, canvasW, canvasH, isEraser, strokeMode, toddlerCanvasMode]);

  const openAdvancedTools = useCallback(async () => {
    toolsSheetTranslateY.setValue(0);
    setToolsExpanded(true);
    if (!advancedToolsDiscovered) {
      setAdvancedToolsDiscovered(true);
      await AsyncStorage.setItem(ADVANCED_TOOLS_DISCOVERED_KEY, "1").catch(() => {});
    }
  }, [advancedToolsDiscovered, toolsSheetTranslateY]);

  return (
    <View style={styles.container}>
      {!fullScreenCanvasMode ? (
      <View style={styles.topBar}>
        <View>
          <Text
            style={[
              styles.header,
              isCompactPhone && styles.headerCompact,
            ]}
          >
            Draw to Animation
          </Text>
          <Text
            style={[
              styles.subHeader,
              isCompactPhone && styles.subHeaderCompact,
            ]}
          >
            {drawingProfileSummary?.communicationMode
              ? `Draw in your ${drawingProfileSummary.communicationMode} style, then animate it with Magic or Next.`
              : "Draw first, then animate it with Magic or Next."}
          </Text>
        </View>

        <View style={[styles.topBarActions, topBarActionsAlignmentStyle]}>
          {!kidCanvasMode ? (
            <Pressable
              style={[
                styles.libraryBtn,
                showMagicCompare && styles.compareBtnActive,
              ]}
              onPress={() => setShowMagicCompare((prev) => !prev)}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.libraryTxt,
                  showMagicCompare && styles.compareBtnTextActive,
                ]}
              >
                Compare Magic
              </Text>
            </Pressable>
          ) : null}
          {lastSavedFlow?.collectionId ? (
            <Pressable
              style={[styles.libraryBtn, styles.previewBtn]}
              onPress={() =>
                router.push(`/story/preview?id=${lastSavedFlow.collectionId}`)
              }
              accessibilityRole="button"
            >
              <Text style={styles.previewBtnText}>Preview</Text>
            </Pressable>
          ) : null}

          <Pressable
            style={styles.libraryBtn}
            onPress={goLibrary}
            accessibilityRole="button"
          >
            <Text style={styles.libraryTxt}>Library</Text>
          </Pressable>
          {hasAnyStoryArc ? (
            <Pressable
              style={[styles.libraryBtn, styles.previewBtn]}
              onPress={hasCurrentStoryArc ? openCurrentStoryArc : openFavoriteStoryArc}
              accessibilityRole="button"
            >
              <Text style={styles.previewBtnText}>{storyArcButtonLabel}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      ) : null}
      {showMagicCompare && !kidCanvasMode && !fullScreenCanvasMode ? (
        <View style={styles.compareWrap}>
          <Text style={styles.compareTitle}>Caregiver preview</Text>
          <Text style={styles.compareSub}>
            Compare the current drawing in three safe playback styles.
          </Text>
          <View style={styles.compareRow}>
            {([
              ["more_story", "More story"],
              ["more_calming", "More calming"],
              ["less_words", "Less words"],
            ] as Array<[MagicCompareStyle, string]>).map(([style, label]) => {
              const active = caregiverPreviewStyle === style;
              return (
                <Pressable
                  key={style}
                  style={[styles.compareCard, active && styles.compareCardActive]}
                  onPress={() => setCaregiverPreviewStyle(style)}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.compareCardTitle,
                      active && styles.compareCardTitleActive,
                    ]}
                  >
                    {label}
                  </Text>
                  <Text
                    style={[
                      styles.compareCardSub,
                      active && styles.compareCardSubActive,
                    ]}
                  >
                    {style === "more_story"
                      ? "richer scene feel"
                      : style === "more_calming"
                        ? "softer pace + motion"
                        : "nearly language-free"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.compareFooterRow}>
            <Text style={styles.compareFooterText}>
              Active preview: {activeMagicStyleLabel}
            </Text>
            <Pressable
              style={styles.compareResetBtn}
              onPress={() => setCaregiverPreviewStyle(null)}
              accessibilityRole="button"
            >
              <Text style={styles.compareResetBtnText}>Use child style</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <View style={styles.mainContent}>
        <View
          style={[
            styles.canvasWrap,
            blankCanvasMode && styles.canvasWrapBlank,
            fullScreenCanvasMode && styles.canvasWrapFullscreen,
          ]}
        >
          {!fullScreenCanvasMode && !kidCanvasMode ? (
            <Pressable
              style={styles.canvasInfoBar}
              onLongPress={() => {
                if (!toddlerCanvasMode) return;
                toolsSheetTranslateY.setValue(0);
                setToolsExpanded(true);
              }}
              delayLongPress={900}
            >
              <Text style={styles.canvasHeaderTitle}>Animation Canvas</Text>
              <Text style={styles.canvasHeaderSub} numberOfLines={2}>
                {canvasOverlayText}
              </Text>
            </Pressable>
          ) : null}
          <DrawingCanvasSurface
            height={
              fullScreenCanvasMode
                ? canvasSurfaceHeight + 110
                : canvasSurfaceHeight + (kidCanvasMode ? 40 : 0)
            }
            svgPaths={svgPaths}
            activeStrokePreview={activeStrokePreview}
            showEmptyHint={!strokes.length && !activeStrokePreview && !isDrawing}
            emptyHintTitle="Show your idea"
            emptyHintSub={
              isEraser
                ? "Erase a part, then keep drawing"
                : kidCanvasMode
                  ? "Use Marker to draw the biggest part first"
                : drawingProfileSummary?.calmingSupport
                  ? `Draw something to animate. If needed, use ${drawingProfileSummary.calmingSupport} first.`
                  : "Draw something you want to animate"
            }
            showGuides={!fullScreenCanvasMode && !blankCanvasMode}
            onLayoutCanvas={onLayoutCanvas}
            onStrokeStart={handleCanvasStrokeStart}
            onStrokeMove={handleCanvasStrokeMove}
            onStrokeEnd={handleCanvasStrokeEnd}
          />
        </View>
        <View style={styles.compactToolbarSection}>
          <View style={styles.compactToolbar}>
            {!kidCanvasMode ? (
              <View style={styles.topBadgeRow}>
                <View style={styles.miniBadge}>
                  <Text style={styles.miniBadgeText}>{communicationBadgeText}</Text>
                </View>
                <View style={styles.miniBadge}>
                  <Text style={styles.miniBadgeText}>{activeToolLabel}</Text>
                </View>
                <View style={styles.miniBadge}>
                  <Text style={styles.miniBadgeText}>{magicBadgeText}</Text>
                </View>
              </View>
            ) : null}
            <Text style={styles.canvasFirstHint} numberOfLines={2}>
              {canvasStatusText}
            </Text>
            <View style={styles.pencilRow}>
              {([
                ["ink", "Ink"],
                ["sky", "Blue"],
                ["sun", "Yellow"],
                ["grass", "Green"],
                ["pink", "Pink"],
              ] as Array<[ColorKey, string]>).map(([key, label]) => (
                <Pressable
                  key={key}
                  style={[
                    styles.pencilSwatch,
                    colorKey === key && !isEraser && styles.pencilSwatchActive,
                  ]}
                  onPress={() => {
                    setColorKey(key);
                    setIsEraser(false);
                  }}
                  accessibilityRole="button"
                >
                  <View
                    style={[
                      styles.pencilCore,
                      { backgroundColor: COLORS[key] },
                    ]}
                  />
                  <Text
                    style={[
                      styles.pencilLabel,
                      colorKey === key && !isEraser && styles.pencilLabelActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            {!!caregiverGuessNote ? (
              <Text style={styles.caregiverGuessNote}>{caregiverGuessNote}</Text>
            ) : null}
            {!kidCanvasMode && caregiverMagicDebugRows.length ? (
              <View style={styles.magicDebugCard}>
                <Text style={styles.magicDebugTitle}>Caregiver debug</Text>
                {caregiverMagicDebugRows.map((row) => (
                  <View key={row.label} style={styles.magicDebugRow}>
                    <Text style={styles.magicDebugLabel}>{row.label}</Text>
                    <Text style={styles.magicDebugValue}>{row.value}</Text>
                  </View>
                ))}
                {caregiverDrawingBrain ? (
                  <View style={styles.brainDebugSection}>
                    <Text style={styles.brainDebugSectionTitle}>DrawingBrain now</Text>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Primary</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.subject}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Family</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.family || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Render</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.renderFamily || "creative_fallback"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>World</Text>
                      <Text style={styles.magicDebugValue}>
                        {`${caregiverDrawingBrain.worldFamily || "n/a"} / ${caregiverDrawingBrain.worldVariant || "n/a"}`}
                      </Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Confidence</Text>
                      <Text style={styles.magicDebugValue}>
                        {`${caregiverDrawingBrain.confidence || "low"} (${formatBrainPercent(
                          caregiverDrawingBrain.confidenceScore
                        )})`}
                      </Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Locked</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.subjectLocked ? "yes" : "no"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Mood</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.mood || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Anchor</Text>
                      <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.anchorMode || "n/a"}</Text>
                    </View>
                    {caregiverDrawingBrain.fallbackReason ? (
                      <View style={styles.magicDebugRow}>
                        <Text style={styles.magicDebugLabel}>Fallback</Text>
                        <Text style={styles.magicDebugValue}>{caregiverDrawingBrain.fallbackReason}</Text>
                      </View>
                    ) : null}
                    {caregiverDrawingBrain.preservePolicy ? (
                      <View style={styles.magicDebugRow}>
                        <Text style={styles.magicDebugLabel}>Preserve</Text>
                        <Text style={styles.magicDebugValue}>
                          {`${Math.round(caregiverDrawingBrain.preservePolicy.childWeight * 100)}/${Math.round(
                            caregiverDrawingBrain.preservePolicy.enhancementWeight * 100
                          )} child/enhance`}
                        </Text>
                      </View>
                    ) : null}
                    {caregiverDrawingBrain.candidates?.length ? (
                      <Text style={styles.brainDebugCandidates}>
                        Candidates: {caregiverDrawingBrain.candidates
                          .slice(0, 4)
                          .map((candidate) => `${candidate.type} ${formatBrainPercent(candidate.score)}`)
                          .join(" • ")}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                {magicDebugInfo?.drawingBrain ? (
                  <View style={styles.brainDebugSection}>
                    <Text style={styles.brainDebugSectionTitle}>Provider result</Text>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Primary</Text>
                      <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.primary || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Family</Text>
                      <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.family || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Render</Text>
                      <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.renderFamily || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>World</Text>
                      <Text style={styles.magicDebugValue}>
                        {`${magicDebugInfo.drawingBrain.worldFamily || "n/a"} / ${magicDebugInfo.drawingBrain.worldVariant || "n/a"}`}
                      </Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Confidence</Text>
                      <Text style={styles.magicDebugValue}>{formatBrainPercent(magicDebugInfo.drawingBrain.confidence)}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Mood</Text>
                      <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.mood || "n/a"}</Text>
                    </View>
                    <View style={styles.magicDebugRow}>
                      <Text style={styles.magicDebugLabel}>Anchor</Text>
                      <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.anchorMode || "n/a"}</Text>
                    </View>
                    {magicDebugInfo.drawingBrain.fallbackReason ? (
                      <View style={styles.magicDebugRow}>
                        <Text style={styles.magicDebugLabel}>Fallback</Text>
                        <Text style={styles.magicDebugValue}>{magicDebugInfo.drawingBrain.fallbackReason}</Text>
                      </View>
                    ) : null}
                    {magicDebugInfo.drawingBrain.candidates?.length ? (
                      <Text style={styles.brainDebugCandidates}>
                        Candidates: {magicDebugInfo.drawingBrain.candidates
                          .slice(0, 4)
                          .map((candidate) => `${candidate.type} ${formatBrainPercent(candidate.score)}`)
                          .join(" • ")}
                      </Text>
                    ) : null}
                    {caregiverProviderPlanSummary ? (
                      <Text style={styles.brainDebugCandidates}>
                        Plan: {[
                          caregiverProviderPlanSummary.family,
                          caregiverProviderPlanSummary.worldFamily,
                          caregiverProviderPlanSummary.worldVariant,
                          caregiverProviderPlanSummary.visualStyle,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </Text>
                    ) : null}
                  </View>
                ) : null}
                <TextInput
                  value={magicServerUrlDraft}
                  onChangeText={setMagicServerUrlDraft}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="Magic server URL"
                  placeholderTextColor="#94A3B8"
                  style={styles.magicDebugInput}
                />
                <View style={styles.magicDebugActions}>
                  <Pressable
                    style={styles.magicDebugAction}
                    onPress={handleSaveMagicServerUrl}
                    accessibilityRole="button"
                  >
                    <Text style={styles.magicDebugActionText}>Save URL</Text>
                  </Pressable>
                  <Pressable
                    style={styles.magicDebugAction}
                    onPress={handleUseDetectedMagicServerUrl}
                    accessibilityRole="button"
                  >
                    <Text style={styles.magicDebugActionText}>Use detected</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.magicDebugAction,
                      testingMagicConnection && styles.magicDebugActionDisabled,
                    ]}
                    onPress={handleTestMagicConnection}
                    accessibilityRole="button"
                    disabled={testingMagicConnection}
                  >
                    <Text style={styles.magicDebugActionText}>
                      {testingMagicConnection ? "Testing..." : "Test AI"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {showFaceDetailsSuggestion ? (
              <View style={styles.faceDetailsHintPill}>
                <Text style={styles.faceDetailsHintText}>
                  Try Face details for eyes, mouth, or little parts.
                </Text>
              </View>
            ) : null}
            <View
              style={[
                styles.compactToolRow,
                styles.compactToolRowSticky,
                compactToolbarAlignmentStyle,
              ]}
            >
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  activeChildTool === "marker" && styles.toolbarMiniBtnActive,
                  styles.toolbarPrimaryMini,
                ]}
                onPress={selectMarkerTool}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    activeChildTool === "marker" && styles.toolbarMiniBtnTextActive,
                  ]}
                >
                  Marker
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  activeChildTool === "crayon" && styles.toolbarMiniBtnActive,
                  styles.toolbarPrimaryMini,
                ]}
                onPress={selectCrayonTool}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    activeChildTool === "crayon" && styles.toolbarMiniBtnTextActive,
                  ]}
                >
                  Crayon
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  activeChildTool === "pencil" && styles.toolbarMiniBtnActive,
                  styles.toolbarPrimaryMini,
                ]}
                onPress={selectPencilTool}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    activeChildTool === "pencil" && styles.toolbarMiniBtnTextActive,
                  ]}
                >
                  Pencil
                </Text>
              </Pressable>
              {toddlerCanvasMode ? null : (
                <>
                  <Pressable
                    style={[
                      styles.toolbarMiniBtn,
                      activeChildTool === "eraser" && styles.toolbarMiniBtnActive,
                      styles.toolbarPrimaryMini,
                    ]}
                    onPress={selectEraserTool}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.toolbarMiniBtnText,
                        activeChildTool === "eraser" && styles.toolbarMiniBtnTextActive,
                      ]}
                    >
                      Eraser
                    </Text>
                  </Pressable>
                </>
              )}
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  styles.toolbarPrimaryMini,
                  !strokes.length && styles.quickActionBtnDisabled,
                ]}
                onPress={undo}
                disabled={!strokes.length || isDrawing}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    !strokes.length && styles.quickActionBtnTextDisabled,
                  ]}
                >
                  Undo
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  styles.toolbarPrimaryMini,
                  !strokes.length && styles.quickActionBtnDisabled,
                ]}
                onPress={redoClear}
                disabled={!strokes.length || isDrawing}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    !strokes.length && styles.quickActionBtnTextDisabled,
                  ]}
                >
                  Clear
                </Text>
              </Pressable>
              {!kidCanvasMode ? (
                <>
                  <Pressable
                    style={[
                      styles.toolbarMiniBtn,
                      styles.toolsToggleBtn,
                      styles.toolbarPrimaryMini,
                    ]}
                    onPress={() => {
                      if (toolsExpanded) {
                        closeToolsSheet();
                      } else {
                        openAdvancedTools();
                      }
                    }}
                    onLongPress={() => {
                      openAdvancedTools();
                    }}
                    delayLongPress={550}
                    accessibilityRole="button"
                  >
                    <Text style={styles.toolbarMiniBtnText}>
                      {toolsExpanded ? "Hide tools" : "More tools"}
                    </Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable
                style={[
                  styles.toolbarMiniBtn,
                  styles.toolbarAccentBtn,
                  styles.toolbarPrimaryMini,
                  (!canPlay || isDrawing || magicBusy) && styles.quickActionBtnDisabled,
                ]}
                onPress={playMagic}
                disabled={!canPlay || isDrawing || magicBusy}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.toolbarMiniBtnText,
                    styles.toolbarAccentBtnText,
                    (!canPlay || isDrawing || magicBusy) && styles.quickActionBtnTextDisabled,
                  ]}
                >
                  {magicBusy ? "Loading..." : "Magic"}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.quickActionBtnPrimary,
                  styles.toolbarPrimaryBtn,
                  styles.toolbarPrimaryMini,
                  (!canPlay || nextBusy) && styles.quickActionBtnDisabled,
                ]}
                onPress={onNext}
                disabled={!canPlay || isDrawing || nextBusy}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    styles.quickActionBtnPrimaryText,
                    (!canPlay || nextBusy) && styles.quickActionBtnTextDisabled,
                  ]}
                >
                  {nextBusy ? "Saving..." : "Next"}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
        {toolsExpanded ? (
          <View style={styles.toolsSheetLayer}>
            <Pressable
              style={styles.toolsSheetBackdrop}
              onPress={closeToolsSheet}
            />
            <Animated.View
              style={[
                styles.toolsSheet,
                { transform: [{ translateY: toolsSheetTranslateY }] },
              ]}
              {...toolsSheetPanResponder.panHandlers}
            >
              <View style={styles.toolsSheetGrabber} />
              <View style={styles.toolsSheetHeader}>
                <Text style={styles.toolsTitle}>Drawing Tools</Text>
                <Pressable
                  style={[styles.toolbarMiniBtn, styles.toolsSheetCloseBtn]}
                  onPress={closeToolsSheet}
                  accessibilityRole="button"
                >
                  <Text style={styles.toolbarMiniBtnText}>Done</Text>
                </Pressable>
              </View>
              <Text style={styles.toolsHint} numberOfLines={2}>
                {communicationPromptText}
              </Text>
              {adaptiveGoalText ? (
                <View style={styles.adaptiveGoalPill}>
                  <Text style={styles.adaptiveGoalPillText}>{adaptiveGoalText}</Text>
                </View>
              ) : null}
              <Text style={styles.sectionMiniTitle}>Colors</Text>
              <View style={styles.chipRow}>
                <Chip
                  label="Ink"
                  active={colorKey === "ink" && !isEraser}
                  dot={COLORS.ink}
                  onPress={() => {
                    setColorKey("ink");
                    setIsEraser(false);
                  }}
                />
                <Chip
                  label="Sky"
                  active={colorKey === "sky" && !isEraser}
                  dot={COLORS.sky}
                  onPress={() => {
                    setColorKey("sky");
                    setIsEraser(false);
                  }}
                />
                <Chip
                  label="Sun"
                  active={colorKey === "sun" && !isEraser}
                  dot={COLORS.sun}
                  onPress={() => {
                    setColorKey("sun");
                    setIsEraser(false);
                  }}
                />
                <Chip
                  label="Grass"
                  active={colorKey === "grass" && !isEraser}
                  dot={COLORS.grass}
                  onPress={() => {
                    setColorKey("grass");
                    setIsEraser(false);
                  }}
                />
                <Chip
                  label="Pink"
                  active={colorKey === "pink" && !isEraser}
                  dot={COLORS.pink}
                  onPress={() => {
                    setColorKey("pink");
                    setIsEraser(false);
                  }}
                />
              </View>
              <Text style={styles.sectionMiniTitle}>Drawing tool</Text>
              <View style={styles.chipRow}>
                <Chip
                  label="Marker"
                  active={activeChildTool === "marker"}
                  onPress={selectMarkerTool}
                />
                <Chip
                  label="Crayon"
                  active={activeChildTool === "crayon"}
                  onPress={selectCrayonTool}
                />
                <Chip
                  label="Pencil"
                  active={activeChildTool === "pencil"}
                  onPress={selectPencilTool}
                />
              </View>
              <Text style={styles.sectionMiniTitle}>Stroke size</Text>
              <View style={styles.chipRow}>
                <Chip
                  label="Small"
                  active={brush === "s"}
                  onPress={() => setBrush("s")}
                />
                <Chip
                  label="Medium"
                  active={brush === "m"}
                  onPress={() => {
                    setBrush("m");
                    if (strokeMode === "detail") setStrokeMode("shape");
                  }}
                />
                <Chip
                  label="Large"
                  active={brush === "l"}
                  onPress={() => {
                    setBrush("l");
                    if (strokeMode === "detail") setStrokeMode("shape");
                  }}
                />
              </View>
              <Text style={styles.sectionMiniTitle}>Tool</Text>
              <View style={styles.utilityRow}>
                <Pressable
                  style={[styles.utilityBtn, activeChildTool === "marker" && styles.utilityBtnActive]}
                  onPress={selectMarkerTool}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.utilityBtnText,
                      activeChildTool === "marker" && styles.utilityBtnTextActive,
                    ]}
                  >
                    Marker
                  </Text>
                </Pressable>
                <Pressable
                  style={[styles.utilityBtn, activeChildTool === "eraser" && styles.utilityBtnActive]}
                  onPress={selectEraserTool}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.utilityBtnText,
                      activeChildTool === "eraser" && styles.utilityBtnTextActive,
                    ]}
                  >
                    Eraser
                  </Text>
                </Pressable>
              </View>
              <View style={styles.quickActionCard}>
                <Pressable
                  style={[styles.quickActionBtn, !strokes.length && styles.quickActionBtnDisabled]}
                  onPress={redoClear}
                  disabled={!strokes.length || isDrawing}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.quickActionBtnText,
                      !strokes.length && styles.quickActionBtnTextDisabled,
                    ]}
                  >
                    Clear
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.quickActionBtn,
                    (!canPlay || isDrawing) && styles.quickActionBtnDisabled,
                  ]}
                  onPress={playReveal}
                  disabled={!canPlay || isDrawing}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.quickActionBtnText,
                      (!canPlay || isDrawing) && styles.quickActionBtnTextDisabled,
                    ]}
                  >
                    Reveal
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.quickActionBtn,
                    (!canPlay || saveBusy) && styles.quickActionBtnDisabled,
                  ]}
                  onPress={onSaveOnly}
                  disabled={!canPlay || isDrawing || saveBusy}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.quickActionBtnText,
                      (!canPlay || saveBusy) && styles.quickActionBtnTextDisabled,
                    ]}
                  >
                    {saveBusy ? "Saving..." : "Save"}
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          </View>
        ) : null}
        <Modal
          visible={!!pendingConfirm}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (confirmBusy) return;
            setPendingConfirm(null);
          }}
        >
          <View style={styles.confirmOverlay}>
            <Pressable
              style={styles.confirmBackdrop}
              onPress={() => {
                if (confirmBusy) return;
                setPendingConfirm(null);
              }}
            />
            {pendingConfirm ? (
              <View style={styles.confirmModalCard}>
                <View style={styles.confirmPromptHead}>
                  <Text style={styles.confirmPromptIcon}>✨</Text>
                  <View style={styles.confirmPromptCopy}>
                    <Text style={styles.confirmTitle}>What would you like to see?</Text>
                    <Text style={styles.confirmPromptSub}>
                      Pick one picture to help Yimma bring it to life.
                    </Text>
                  </View>
                </View>

                <Text style={styles.choiceTitle}>Choose one picture.</Text>
                <View style={styles.choiceGrid}>
                  {promptSubjectChoices.map((lab) => (
                    <Animated.View
                      key={lab}
                      style={
                        selectedSubjectChoice === lab
                          ? { transform: [{ scale: subjectChoicePulse }] }
                          : undefined
                      }
                    >
                      <Pressable
                        style={[
                          styles.choiceCard,
                          styles.choiceCardLarge,
                          selectedSubjectChoice === lab && styles.choiceCardSelected,
                        ]}
                        onPress={() => chooseSubject(lab)}
                        disabled={confirmBusy}
                        accessibilityRole="button"
                      >
                        <View style={[styles.choiceSketchWrap, selectedSubjectChoice === lab && styles.choiceSketchWrapActive]}>
                          <ChoiceSketch kind={lab} active={selectedSubjectChoice === lab} />
                        </View>
                        <Text
                          style={[
                            styles.choiceTxt,
                            selectedSubjectChoice === lab && styles.choiceTxtSelected,
                          ]}
                        >
                          {SUBJECT_CHOICE_META[lab]?.label || subjectDisplay(lab)}
                        </Text>
                      </Pressable>
                    </Animated.View>
                  ))}
                </View>

                <Text style={styles.confirmHelpText}>
                  We will start with the picture you pick.
                </Text>

                <View style={styles.confirmRow}>
                  <Pressable
                    style={[styles.btn, styles.ghost]}
                    onPress={() => {
                      if (confirmBusy) return;
                      setPendingConfirm(null);
                    }}
                    disabled={confirmBusy}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnTxt}>{confirmBusy ? "Starting..." : "Close"}</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </Modal>
        <Modal
          visible={!!pendingMagicChoices}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (confirmBusy) return;
            setPendingMagicChoices(null);
          }}
        >
          <View style={styles.confirmOverlay}>
            <Pressable
              style={styles.confirmBackdrop}
              onPress={() => {
                if (confirmBusy) return;
                setPendingMagicChoices(null);
              }}
            />
            {pendingMagicChoices ? (
              <View style={styles.confirmModalCard}>
                <View style={styles.confirmPromptHead}>
                  <Text style={styles.confirmPromptIcon}>✨</Text>
                  <View style={styles.confirmPromptCopy}>
                    <Text style={styles.confirmTitle}>Bring it to life</Text>
                    <Text style={styles.confirmPromptSub}>
                      Pick one move, one feeling, and one next place.
                    </Text>
                  </View>
                </View>
                <Text style={styles.magicSubjectLabel}>
                  {subjectDisplay(pendingMagicChoices.subject)}
                </Text>
                <View style={styles.magicChoiceTabs}>
                  {(["move", "feel", "next"] as const).map((group) => (
                    <Pressable
                      key={group}
                      style={[
                        styles.magicChoiceTab,
                        selectedMagicActionGroup === group && styles.magicChoiceTabActive,
                      ]}
                      onPress={() => setSelectedMagicActionGroup(group)}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.magicChoiceTabText,
                          selectedMagicActionGroup === group && styles.magicChoiceTabTextActive,
                        ]}
                      >
                        {group === "move" ? "Move" : group === "feel" ? "Feel" : "Next"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.choiceGrid}>
                  {(selectedMagicActionGroup === "move"
                    ? (Object.entries(MAGIC_MOVE_META) as Array<
                        [MagicMoveChoice, (typeof MAGIC_MOVE_META)[MagicMoveChoice]]
                      >)
                    : selectedMagicActionGroup === "feel"
                      ? (Object.entries(MAGIC_FEEL_META) as Array<
                          [MagicFeelChoice, (typeof MAGIC_FEEL_META)[MagicFeelChoice]]
                        >)
                      : (Object.entries(MAGIC_NEXT_META) as Array<
                          [MagicNextChoice, (typeof MAGIC_NEXT_META)[MagicNextChoice]]
                        >)
                  ).map(([key, meta]) => {
                    const active =
                      selectedMagicActionGroup === "move"
                        ? pendingMagicChoices.selection.move === key
                        : selectedMagicActionGroup === "feel"
                          ? pendingMagicChoices.selection.feel === key
                          : pendingMagicChoices.selection.next === key;
                    return (
                      <Pressable
                        key={key}
                        style={[
                          styles.choiceCard,
                          styles.choiceCardLarge,
                          active && styles.choiceCardSelected,
                        ]}
                        onPress={() =>
                          setPendingMagicChoices((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  selection:
                                    selectedMagicActionGroup === "move"
                                      ? { ...prev.selection, move: key as MagicMoveChoice }
                                      : selectedMagicActionGroup === "feel"
                                        ? { ...prev.selection, feel: key as MagicFeelChoice }
                                        : { ...prev.selection, next: key as MagicNextChoice },
                                }
                              : prev
                          )
                        }
                        accessibilityRole="button"
                      >
                        <View style={[styles.choiceSketchWrap, active && styles.choiceSketchWrapActive]}>
                          <ChoiceSketch kind={key} active={active} />
                        </View>
                        <Text style={[styles.choiceTxt, active && styles.choiceTxtSelected]}>
                          {meta.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.confirmHelpText}>
                  {buildMagicActionStorySteps(
                    pendingMagicChoices.subject,
                    pendingMagicChoices.selection
                  ).join(" ")}
                </Text>
                <View style={styles.confirmRow}>
                  <Pressable
                    style={[styles.btn, styles.ghost]}
                    onPress={() => {
                      if (confirmBusy) return;
                      setPendingConfirm(pendingMagicChoices.pending);
                      setPendingMagicChoices(null);
                    }}
                    disabled={confirmBusy}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnTxt}>Back</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, styles.primary]}
                    onPress={() =>
                      confirmAndLock(
                        pendingMagicChoices.subject,
                        pendingMagicChoices.selection,
                        pendingMagicChoices.pending
                      )
                    }
                    disabled={confirmBusy}
                    accessibilityRole="button"
                    >
                    <Text style={[styles.btnTxt, styles.primaryTxt]}>
                      {confirmBusy ? "Starting..." : "Start Magic"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>
        </Modal>
      </View>

      {player ? (
        <AnimPlayer
          movie={player}
          onClose={closePlayer}
          onChooseBranch={handleChooseBranch}
          onSaveArc={handleSaveArc}
        />
      ) : null}
    </View>
  );
}

function Chip({
  label,
  active,
  dot,
  onPress,
}: {
  label: string;
  active?: boolean;
  dot?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipOn]}
      accessibilityRole="button"
    >
      {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
      <Text style={[styles.chipTxt, active && styles.chipTxtOn]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 0,
    overflow: "hidden",
  },

  mainContent: {
    flex: 1,
    minHeight: 0,
    paddingBottom: 20,
    overflow: "visible",
  },

  topBar: {
    gap: 8,
  },

  header: {
    fontSize: 28,
    fontWeight: "900",
    color: "#111827",
  },
  headerCompact: {
    fontSize: 23,
  },
  headerWhileDrawing: {
    fontSize: 20,
  },

  subHeader: {
    marginTop: 6,
    color: "#6B7280",
    fontWeight: "700",
    lineHeight: 20,
    marginBottom: 8,
  },
  subHeaderCompact: {
    marginTop: 4,
    lineHeight: 18,
    marginBottom: 4,
    fontSize: 12,
  },
  subHeaderWhileDrawing: {
    marginTop: 2,
    marginBottom: 2,
    fontSize: 11,
    lineHeight: 16,
  },

  libraryBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },

  libraryTxt: {
    fontWeight: "900",
    color: "#111827",
  },
  topBarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  topBarActionsLeft: {
    justifyContent: "flex-start",
    alignSelf: "flex-start",
  },
  topBarActionsCenter: {
    justifyContent: "center",
    alignSelf: "center",
  },
  topBarActionsRight: {
    justifyContent: "flex-end",
    alignSelf: "flex-end",
  },
  compareWrap: {
    marginTop: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    padding: 12,
    gap: 10,
  },
  compareTitle: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 15,
  },
  compareSub: {
    color: "#6B7280",
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "700",
  },
  compareRow: {
    flexDirection: "row",
    gap: 8,
  },
  compareCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    paddingHorizontal: 10,
    gap: 4,
  },
  compareCardActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  compareCardTitle: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 13,
  },
  compareCardTitleActive: {
    color: "#1D4ED8",
  },
  compareCardSub: {
    color: "#6B7280",
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700",
  },
  compareCardSubActive: {
    color: "#2563EB",
  },
  compareFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  compareFooterText: {
    flex: 1,
    color: "#374151",
    fontWeight: "800",
    fontSize: 12,
  },
  compareResetBtn: {
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  compareResetBtnText: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 12,
  },
  compareBtnActive: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },
  compareBtnTextActive: {
    color: "#1D4ED8",
  },
  compactToolbarSection: {
    marginTop: 10,
    marginBottom: 12,
  },
  compactToolbar: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    padding: 10,
    gap: 10,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  compactToolRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  compactToolRowSticky: {
    alignItems: "center",
  },
  compactToolRowLeft: {
    justifyContent: "flex-start",
  },
  compactToolRowCenter: {
    justifyContent: "center",
  },
  compactToolRowRight: {
    justifyContent: "flex-end",
  },
  canvasFirstHint: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    minHeight: 32,
  },
  pencilRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  pencilSwatch: {
    minWidth: 62,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    gap: 4,
  },
  pencilSwatchActive: {
    borderColor: "#111827",
    backgroundColor: "#F8FAFC",
  },
  pencilCore: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.85)",
  },
  pencilLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#475569",
  },
  pencilLabelActive: {
    color: "#111827",
  },
  caregiverGuessNote: {
    marginTop: 8,
    textAlign: "center",
    color: "#64748B",
    fontSize: 11,
    fontWeight: "800",
  },
  magicDebugCard: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    backgroundColor: "#F8FBFF",
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  magicDebugTitle: {
    color: "#1D4ED8",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  magicDebugRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  magicDebugLabel: {
    color: "#64748B",
    fontSize: 11,
    fontWeight: "700",
  },
  magicDebugValue: {
    flex: 1,
    textAlign: "right",
    color: "#0F172A",
    fontSize: 11,
    fontWeight: "800",
  },
  brainDebugSection: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#DBEAFE",
    gap: 6,
  },
  brainDebugSectionTitle: {
    color: "#0F172A",
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  brainDebugCandidates: {
    color: "#334155",
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 16,
  },
  magicDebugInput: {
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: "#0F172A",
    fontSize: 12,
    fontWeight: "700",
  },
  magicDebugActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
  },
  magicDebugAction: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#BFDBFE",
    backgroundColor: "#FFFFFF",
  },
  magicDebugActionDisabled: {
    opacity: 0.6,
  },
  magicDebugActionText: {
    color: "#1D4ED8",
    fontSize: 11,
    fontWeight: "900",
  },
  toolbarMiniBtn: {
    minWidth: 84,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  toolbarPrimaryMini: {
    minWidth: 92,
  },
  toolbarMiniBtnActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  toolbarMiniBtnSuggested: {
    backgroundColor: "#FEF3C7",
    borderColor: "#F59E0B",
  },
  toolbarMiniBtnText: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 13,
  },
  toolbarMiniBtnTextActive: {
    color: "#FFFFFF",
  },
  toolbarMiniBtnSuggestedText: {
    color: "#92400E",
  },
  faceDetailsHintPill: {
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  faceDetailsHintText: {
    color: "#9A3412",
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  toolbarAccentBtn: {
    backgroundColor: "#FDE68A",
    borderColor: "#F59E0B",
  },
  toolbarAccentBtnText: {
    color: "#111827",
  },
  toolbarPrimaryBtn: {
    minWidth: 90,
  },
  toolsToggleBtn: {
    backgroundColor: "#EEF2FF",
    borderColor: "#C7D2FE",
  },
  toolsSheetLayer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 10,
  },
  toolsSheetBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15,23,42,0.16)",
  },
  toolsSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    maxHeight: "68%",
    gap: 8,
  },
  toolsSheetGrabber: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: 999,
    backgroundColor: "#CBD5E1",
    marginBottom: 4,
  },
  toolsSheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  toolsSheetCloseBtn: {
    minWidth: 68,
  },
  previewBtn: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  previewBtnText: {
    fontWeight: "900",
    color: "#FFFFFF",
  },
  adaptiveGoalPill: {
    alignSelf: "flex-start",
    backgroundColor: "#EEF2FF",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
  },
  adaptiveGoalPillText: {
    color: "#4338CA",
    fontWeight: "900",
    fontSize: 12,
  },

  toolsCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  toolsHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  toolsHeaderCopy: {
    flex: 1,
    gap: 4,
  },
  toolsTitle: {
    color: "#6B7280",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  toolsHint: {
    color: "#64748B",
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  toolsStatus: {
    flex: 1,
    textAlign: "right",
    color: "#64748B",
    fontSize: 11,
    fontWeight: "700",
    lineHeight: 15,
  },
  topBadgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  miniBadge: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniBadgeText: {
    color: "#334155",
    fontWeight: "900",
    fontSize: 11,
  },
  sectionMiniTitle: {
    marginTop: 10,
    marginBottom: 6,
    color: "#6B7280",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "center",
  },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },

  chipOn: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },

  chipTxt: {
    fontWeight: "900",
    color: "#111827",
  },

  chipTxtOn: {
    color: "#1E3A8A",
  },

  dot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },

  utilityRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    marginTop: 10,
  },

  utilityBtn: {
    minWidth: 74,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  utilityBtnActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },

  utilityBtnText: {
    fontWeight: "900",
    color: "#111827",
  },

  utilityBtnTextActive: {
    color: "#FFFFFF",
  },

  activeToolRow: {
    marginTop: 8,
    alignItems: "center",
  },

  activeToolText: {
    fontSize: 12,
    fontWeight: "800",
    color: "#6B7280",
  },

  quickActionCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    padding: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },

  quickActionBtn: {
    minWidth: 84,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    alignItems: "center",
    justifyContent: "center",
  },

  quickActionBtnPrimary: {
    minWidth: 96,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#111827",
    borderWidth: 1,
    borderColor: "#111827",
    alignItems: "center",
    justifyContent: "center",
  },

  quickActionBtnDisabled: {
    backgroundColor: "#E5E7EB",
    borderColor: "#E5E7EB",
  },

  quickActionBtnText: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 13,
  },

  quickActionBtnPrimaryText: {
    fontWeight: "900",
    color: "#FFFFFF",
    fontSize: 13,
  },

  quickActionBtnTextDisabled: {
    color: "#9CA3AF",
  },

  canvasWrap: {
    marginTop: 8,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    padding: 8,
    gap: 8,
    flexShrink: 1,
  },
  canvasWrapFullscreen: {
    marginTop: 0,
    borderColor: "#E2E8F0",
    padding: 6,
    shadowOpacity: 0.03,
    shadowRadius: 4,
  },
  canvasWrapBlank: {
    borderColor: "#F1F5F9",
    padding: 4,
    shadowOpacity: 0.01,
  },

  canvasInfoBar: {
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  canvasTouch: {
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    minHeight: 460,
  },
  canvasHeaderTitle: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },
  canvasHeaderSub: {
    marginTop: 4,
    color: "#475569",
    fontWeight: "700",
    fontSize: 12,
    lineHeight: 16,
    minHeight: 24,
  },

  canvasGuideFrame: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(226,232,240,0.35)",
    margin: 6,
  },

  canvasGuideCenter: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: 6,
    height: 6,
    marginTop: -3,
    marginLeft: -3,
    borderRadius: 999,
    backgroundColor: "rgba(226,232,240,0.35)",
  },

  emptyHint: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyHintTxt: {
    color: "#111827",
    fontWeight: "900",
    fontSize: 24,
  },

  emptyHintSub: {
    marginTop: 8,
    color: "#6B7280",
    fontWeight: "800",
    fontSize: 14,
  },

  actionCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    padding: 12,
  },

  bigRow: {
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
  },

  bigBtn: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    minWidth: 140,
  },

  bigBtnTxt: {
    fontWeight: "900",
    fontSize: 18,
  },

  row: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
  },

  btn: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },

  btnTxt: {
    fontWeight: "900",
    color: "#111827",
  },

  ghost: {
    backgroundColor: "#FFFFFF",
  },

  primary: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB",
  },

  primaryTxt: {
    color: "#FFFFFF",
  },

  magic: {
    backgroundColor: "#FDE68A",
    borderColor: "#F59E0B",
  },

  magicTxt: {
    color: "#111827",
  },

  next: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },

  nextTxt: {
    color: "#FFFFFF",
  },

  disabled: {
    backgroundColor: "#E5E7EB",
    borderColor: "#E5E7EB",
  },

  disabledTxt: {
    color: "#9CA3AF",
  },

  confirmWrap: {
    marginTop: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 14,
    backgroundColor: "#F9FAFB",
    maxHeight: 180,
  },
  confirmOverlay: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 24,
  },
  confirmBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(17,24,39,0.32)",
  },
  confirmModalCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#D9E2F2",
    backgroundColor: "#FFFFFF",
    padding: 18,
    gap: 12,
    elevation: 6,
    shadowColor: "#111827",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },

  confirmTitle: {
    fontWeight: "900",
    fontSize: 20,
    color: "#111827",
  },
  confirmPromptHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  confirmPromptIcon: {
    fontSize: 24,
  },
  confirmPromptCopy: {
    flex: 1,
  },
  confirmPromptSub: {
    marginTop: 2,
    color: "#6B7280",
    fontWeight: "700",
    fontSize: 13,
    lineHeight: 18,
  },
  magicSubjectLabel: {
    alignSelf: "center",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "#EEF2FF",
    color: "#1D4ED8",
    fontWeight: "900",
    fontSize: 14,
  },
  magicChoiceTabs: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 4,
  },
  magicChoiceTab: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  magicChoiceTabActive: {
    backgroundColor: "#DBEAFE",
    borderColor: "#93C5FD",
  },
  magicChoiceTabText: {
    color: "#374151",
    fontWeight: "800",
  },
  magicChoiceTabTextActive: {
    color: "#1D4ED8",
  },

  confirmSub: {
    marginTop: 6,
    color: "#374151",
    fontWeight: "700",
  },

  confirmBold: {
    fontWeight: "900",
    color: "#111827",
  },

  confirmDim: {
    color: "#6B7280",
    fontWeight: "800",
  },

  confirmRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    justifyContent: "center",
  },

  choiceTitle: {
    fontWeight: "900",
    color: "#111827",
    fontSize: 15,
    textAlign: "center",
  },

  choiceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
    justifyContent: "center",
  },

  choiceCard: {
    minWidth: 92,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  choiceCardLarge: {
    minWidth: 108,
    minHeight: 96,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 18,
  },
  choiceCardSelected: {
    borderColor: "#2563EB",
    backgroundColor: "#EFF6FF",
  },

  choiceIcon: {
    fontSize: 24,
  },
  choiceSketchWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  choiceSketchWrapActive: {
    backgroundColor: "#EFF6FF",
    borderColor: "#93C5FD",
  },

  choiceTxt: {
    fontWeight: "900",
    color: "#111827",
    textAlign: "center",
  },
  choiceTxtSelected: {
    color: "#1D4ED8",
  },
  confirmHelpText: {
    color: "#4B5563",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
    fontWeight: "700",
  },
});






