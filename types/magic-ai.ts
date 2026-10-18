export type MagicAiMood =
  | "calm"
  | "happy"
  | "brave"
  | "curious"
  | "sleepy";

export type MagicAiTheme =
  | "friendship"
  | "school"
  | "feelings"
  | "bedtime"
  | "sharing";

export type MagicAiMotionStyle =
  | "gentle"
  | "bounce"
  | "drift"
  | "hero"
  | "sleepy";

export type MagicAiMoveChoice = "wave" | "jump" | "float";
export type MagicAiFeelChoice = "happy" | "calm" | "sleepy";
export type MagicAiNextChoice = "friend" | "home" | "sky";

export type MagicAiStroke = {
  id: string;
  color: string;
  width: number;
  path: Array<[number, number]>;
};

export type MagicAiDrawingEssence = {
  layout: "top" | "center" | "bottom";
  silhouette: "tall" | "wide" | "balanced";
  energy: "gentle" | "active";
  complexity: "simple" | "detailed";
  strokeCount: number;
};

export type MagicAiSceneCompletion = {
  elements: string[];
  worldTag?: string;
  feelingLine?: string;
  storyLine?: string;
};

export type MagicAiDrawingImage = {
  uri?: string;
  mimeType?: "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml";
  width?: number;
  height?: number;
  base64?: string;
};

export type MagicAiRecognizedObject = {
  id: string;
  label:
    | "rainbow"
    | "cloud"
    | "sun"
    | "tree"
    | "house"
    | "person"
    | "path"
    | "flower"
    | "bird"
    | "heart"
    | "unknown";
  confidence: number;
  role?: "hero" | "support" | "background";
  bbox?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  feelingHint?: "happy" | "calm" | "sleepy" | "brave" | "curious";
  motionHint?: "float" | "glow" | "sway" | "wave" | "drift" | "bounce" | "grow";
};

export type MagicAiStoryWorld = {
  worldFamily:
    | "sky_world"
    | "nature_world"
    | "home_world"
    | "character_world"
    | "feeling_world"
    | "imagination_world";
  setting:
    | "bright_day"
    | "after_rain"
    | "calm_park"
    | "safe_home"
    | "open_sky"
    | "gentle_garden"
    | "imagination_space";
  emotionalGoal:
    | "wonder"
    | "calm"
    | "joy"
    | "connection"
    | "safety"
    | "confidence";
  communicationIntent:
    | "notice"
    | "feel"
    | "describe"
    | "request"
    | "share"
    | "imagine_next";
  completionTargets: string[];
  visualStyle?: "child_drawing_preserved" | "storybook_soft" | "clean_line_animation";
};

export type MagicAiGeneratedClip = {
  clipUrl: string;
  posterUrl?: string;
  durationSec: number;
  mimeType?: "video/mp4" | "video/webm";
  audioMode?: "music_only" | "voice_and_music" | "silent";
  captionsUrl?: string;
};

export type MagicAiSemanticSceneFrame = {
  id: string;
  label: string;
  durationMs: number;
  motion: string;
  caption?: string;
  props?: string[];
  revealObjects?: string[];
  cameraMove?: "hold" | "push_in" | "pan_soft" | "rise_soft";
};

export type MagicAiAnimationPlan = {
  engine: "semantic_story" | "generated_clip";
  visualApproach?:
    | "preserve_child_lines"
    | "animate_completed_scene"
    | "generated_clip_child_led";
  // Legacy bridge fields kept temporarily so the current app path can
  // continue reading clip output while we migrate fully to `clip`.
  clipUrl?: string;
  posterUrl?: string;
  durationSec?: number;
  clip?: MagicAiGeneratedClip;
  sceneFrames?: MagicAiSemanticSceneFrame[];
};

export type MagicAiStorySeedPlan = {
  kidName?: string;
  subjectLabel?: string;
  recognizedSubjects?: string[];
  mood: MagicAiMood;
  theme: MagicAiTheme;
  motionStyle: MagicAiMotionStyle;
  magicChoices?: {
    move: MagicAiMoveChoice;
    feel: MagicAiFeelChoice;
    next: MagicAiNextChoice;
  };
  communicationPrompt?: string;
  goal?: string;
  setting?: string;
  title: string;
  intro: string;
  openingLine: string;
  prompt: string;
  drawingEssence?: MagicAiDrawingEssence;
  sceneCompletion?: MagicAiSceneCompletion;
  scenePlan: Array<{
    title: string;
    text: string;
    motionStyle: MagicAiMotionStyle;
  }>;
  updatedAt: number;
};

export type MagicAiAnimateRequest = {
  version: "2026-04-26";
  requestId?: string;
  capability?: "magic_ai_v1";
  kid: {
    name: string;
    age?: number;
  };
  drawing: {
    signature: string;
    strokes: MagicAiStroke[];
    image?: MagicAiDrawingImage | null;
    recognizedSubjects: string[];
    subjectGuess: string;
    recognizedObjects?: MagicAiRecognizedObject[];
    drawingEssence?: MagicAiDrawingEssence | null;
    buildMode?: "shape" | "detail";
  };
  storyContext: {
    route?: {
      mode?: string;
      theme?: string;
      storySeed?: string;
      sceneId?: string;
      actors?: string[];
      vibe?: string;
      meta?: unknown;
      serverMode?: string;
    };
    storySeedPlan?: MagicAiStorySeedPlan | null;
    adaptiveHint?: unknown;
    priorCollections?: Array<{
      id: string;
      subjectLabel?: string;
      worldTag?: string;
    }>;
  };
  profile?: {
    favoriteTopic?: string;
    motivator?: string;
    calmingSupport?: string;
    communicationMode?: string;
    usesVisualSupports?: boolean;
    fewerWords?: boolean;
    teachingStrictness?: "more_concrete" | "balanced" | "more_natural";
    magicPlaybackStyle?: "more_story" | "more_calming" | "more_teaching" | "less_words";
  } | null;
  creativeDirection?: {
    preserveChildStyle?: boolean;
    completeSceneAroundDrawing?: boolean;
    keepDrawingAsHero?: boolean;
    narrationLevel?: "minimal" | "guided" | "story_rich";
    emotionalTarget?: "happy" | "calm" | "safe" | "wonder" | "connected";
    uniquenessTarget?: "gentle_repeatable" | "fresh_each_time";
  };
  renderPreferences?: {
    target: "semantic_story" | "generated_clip";
    maxDurationSec?: number;
    safetyStyle?: "calm" | "balanced";
    preserveChildStyle?: boolean;
    clipAspectRatio?: "portrait_9_16" | "square_1_1" | "landscape_16_9";
  };
};

export type MagicAiAnimateResponse = {
  version: "2026-04-26";
  requestId?: string;
  output: {
    title?: string;
    story?: string;
    beats?: string[];
    subjectLabel?: string;
    recognizedSubjects?: string[];
    recognizedObjects?: MagicAiRecognizedObject[];
    engineReasoning?: {
      engineCase?: string;
      strokeSummary?: {
        strokeCount?: number;
        archLikeCount?: number;
        colors?: string[];
      };
    };
    storyWorld?: MagicAiStoryWorld;
    mood?: MagicAiMood;
    theme?: MagicAiTheme;
    motionStyle?: MagicAiMotionStyle;
    intro?: string;
    openingLine?: string;
    prompt?: string;
    emotionHint?: string;
    emotionQuestion?: string;
    sceneCompletion?: MagicAiSceneCompletion;
    magicChoices?: {
      move?: MagicAiMoveChoice;
      feel?: MagicAiFeelChoice;
      next?: MagicAiNextChoice;
    };
    animationPlan?: MagicAiAnimationPlan;
  };
  safety?: {
    moderated: boolean;
    notes?: string[];
    safeForKids?: boolean;
    sensoryNotes?: string[];
  };
};
