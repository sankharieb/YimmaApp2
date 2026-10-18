// ai/drawingBrain.ts
// ✅ FULL FILE — Stronger Drawing Understanding Brain
// ✅ Keeps same public API shape
// ✅ Stronger subject scoring
// ✅ Stronger symbolic vs direct mission bridge
// ✅ Stronger unknown fallback handling
// ✅ Stronger meaning extraction for abstract drawings
// ✅ FIX: safer subject/category confidence handling
// ✅ FIX: better direct mission matches for common Yimma flows
// ✅ FIX: cleaner alternate subject selection
// ✅ NEW: stronger bird / animal recognition
// ✅ NEW: reduces accidental book bias from generic story / learning text
// ✅ NEW: better visual-shape inference from title / subtitle / prompt / description
// ✅ FIX: unknown drawings no longer collapse into book too easily

const { analyzeDrawingSketch } = require("../shared/drawingBrainCore");

export type DrawingBrainConfidence = "low" | "medium" | "high";

export type DrawingBrainSubjectCategory =
  | "nature"
  | "person"
  | "home"
  | "school"
  | "sky"
  | "feeling"
  | "animal"
  | "object"
  | "abstract"
  | "unknown";

export type DrawingBrainSubject =
  | "tree"
  | "flower"
  | "sun"
  | "cloud"
  | "star"
  | "rainbow"
  | "person"
  | "house"
  | "heart"
  | "book"
  | "ball"
  | "bird"
  | "fish"
  | "butterfly"
  | "car"
  | "moon"
  | "wave"
  | "mountain"
  | "unknown";

export type DrawingBrainMissionIntent =
  | "focus"
  | "patience"
  | "kindness"
  | "courage"
  | "rest"
  | "routine"
  | "learning"
  | "expression"
  | "friendship"
  | "cleanup"
  | "hygiene"
  | "homework"
  | "bedtime"
  | "sharing"
  | "calm_down"
  | "unknown";

export type DrawingBrainInput = {
  title?: string;
  subtitle?: string;
  prompt?: string;
  labels?: string[];
  subjectLabel?: string;
  subjectGuess?: string;
  rawType?: string;
  rawCategory?: string;
  description?: string;
  strokesCount?: number;
  hasImage?: boolean;
  missionTitle?: string;
  missionGoal?: string;
  missionTags?: string[];
  recognizedSubjects?: string[];
  subjectConfidence?: number;
  subjectLocked?: boolean;
  strokes?: Array<{
    path?: Array<[number, number]>;
    points?: Array<[number, number]>;
    color?: string;
    colorName?: string;
    hex?: string;
  }>;
};

export type DrawingBrainCandidate = {
  type: string;
  score: number;
  family?: string;
  worldVariant?: string;
};

export type DrawingMeaningFact = {
  label: string;
  kind: "symbolic" | "developmental" | "fun_fact";
};

export type DrawingMissionBridge = {
  missionIntent: DrawingBrainMissionIntent;
  relevance: "direct" | "indirect" | "symbolic" | "none";
  explanation: string;
};

export type DrawingBrainResult = {
  subject: DrawingBrainSubject;
  category: DrawingBrainSubjectCategory;
  confidence: DrawingBrainConfidence;
  confidenceScore?: number;
  displayName: string;
  alternateSubjects: DrawingBrainSubject[];
  meaningTags: string[];
  facts: DrawingMeaningFact[];
  suggestedSetting: string;
  storySeed: {
    coreTheme: string;
    openingIdea: string;
    lessonAngle: string;
    animationDirection: string;
  };
  missionBridge: DrawingMissionBridge;
  candidates?: DrawingBrainCandidate[];
  mood?: string;
  family?: string;
  renderFamily?: string;
  worldFamily?: string;
  worldVariant?: string;
  anchorMode?: string;
  fallbackReason?: string;
  subjectLocked?: boolean;
  preservePolicy?: {
    childWeight: number;
    enhancementWeight: number;
    preserveStrokeShape: boolean;
    preserveImperfectGeometry: boolean;
    preserveRoughLineStyle: boolean;
  };
};

type SubjectMeta = {
  subject: DrawingBrainSubject;
  displayName: string;
  category: DrawingBrainSubjectCategory;
  synonyms: string[];
  meaningTags: string[];
  facts: DrawingMeaningFact[];
  suggestedSetting: string;
  storySeed: {
    coreTheme: string;
    openingIdea: string;
    lessonAngle: string;
    animationDirection: string;
  };
};

type MissionIntentMeta = {
  intent: DrawingBrainMissionIntent;
  keywords: string[];
  explanationPrefix: string;
};

const SUBJECT_LIBRARY: SubjectMeta[] = [
  {
    subject: "tree",
    displayName: "Tree",
    category: "nature",
    synonyms: ["tree", "trees", "plant", "plants", "leaf", "leaves", "branch", "branches"],
    meaningTags: ["growth", "nature", "grounded", "care"],
    facts: [
      { label: "Trees can stand for growth, patience, and daily care.", kind: "symbolic" },
      { label: "Tree drawings can reflect attention to shape, balance, and the world outside.", kind: "developmental" },
      { label: "Trees give shade, homes to animals, and cleaner air.", kind: "fun_fact" },
    ],
    suggestedSetting: "park",
    storySeed: {
      coreTheme: "growth and gentle care",
      openingIdea: "A tree begins a calm story about growing little by little.",
      lessonAngle: "small daily actions help good things grow",
      animationDirection: "soft leaves, floating breeze, and gentle world movement around the drawing",
    },
  },
  {
    subject: "flower",
    displayName: "Flower",
    category: "nature",
    synonyms: ["flower", "flowers", "petal", "petals", "rose", "tulip", "daisy", "bloom"],
    meaningTags: ["beauty", "growth", "care", "gentle joy"],
    facts: [
      { label: "Flowers often symbolize beauty, care, and blooming in your own time.", kind: "symbolic" },
      { label: "Drawing petals and stems can support attention to detail and shape grouping.", kind: "developmental" },
      { label: "Some flowers open in the morning and close at night.", kind: "fun_fact" },
    ],
    suggestedSetting: "park",
    storySeed: {
      coreTheme: "gentle growth and beauty",
      openingIdea: "A flower becomes the center of a soft story about blooming.",
      lessonAngle: "care and patience can help beautiful things grow",
      animationDirection: "petal sway, tiny sparkles, and light breeze around the drawing",
    },
  },
  {
    subject: "sun",
    displayName: "Sun",
    category: "sky",
    synonyms: ["sun", "sunshine", "sunny"],
    meaningTags: ["warmth", "hope", "energy", "morning"],
    facts: [
      { label: "The sun can symbolize hope, warmth, and a bright start.", kind: "symbolic" },
      { label: "Round shapes and repeated rays can show pattern thinking and visual planning.", kind: "developmental" },
      { label: "The sun is a star at the center of our solar system.", kind: "fun_fact" },
    ],
    suggestedSetting: "outdoor_sky",
    storySeed: {
      coreTheme: "warmth and a bright beginning",
      openingIdea: "The sun opens a story with warmth and a new start.",
      lessonAngle: "each day can begin again with hope",
      animationDirection: "soft glowing light and gentle sunbeam movement around the drawing",
    },
  },
  {
    subject: "cloud",
    displayName: "Cloud",
    category: "sky",
    synonyms: ["cloud", "clouds", "puff", "puffy", "sky cloud"],
    meaningTags: ["calm", "wonder", "imagination", "weather"],
    facts: [
      { label: "Clouds can symbolize imagination, softness, and changing feelings.", kind: "symbolic" },
      { label: "Rounded cloud forms may show comfort with soft repeating curves.", kind: "developmental" },
      { label: "Clouds are made of tiny water droplets or ice crystals.", kind: "fun_fact" },
    ],
    suggestedSetting: "outdoor_sky",
    storySeed: {
      coreTheme: "calm imagination in the sky",
      openingIdea: "A cloud begins a floating story full of wonder.",
      lessonAngle: "feelings and ideas can move and change gently",
      animationDirection: "slow drifting motion with light sky transitions around the drawing",
    },
  },
  {
    subject: "star",
    displayName: "Star",
    category: "sky",
    synonyms: ["star", "stars", "sparkle", "sparkles"],
    meaningTags: ["wonder", "guidance", "dreams", "night"],
    facts: [
      { label: "Stars can symbolize wonder, dreams, and something to follow.", kind: "symbolic" },
      { label: "Pointed star shapes can show shape planning and symmetry awareness.", kind: "developmental" },
      { label: "Many stars are much bigger than our sun.", kind: "fun_fact" },
    ],
    suggestedSetting: "bedtime_room",
    storySeed: {
      coreTheme: "wonder and gentle guidance",
      openingIdea: "A star becomes a glowing guide in the story.",
      lessonAngle: "small lights can help us when things feel dark",
      animationDirection: "soft twinkle motion and calm nighttime transitions around the drawing",
    },
  },
  {
    subject: "rainbow",
    displayName: "Rainbow",
    category: "sky",
    synonyms: ["rainbow", "rainbows", "arc", "arches", "arch", "curve", "curved lines", "color arc", "colorful arc"],
    meaningTags: ["hope", "joy", "weather", "wonder"],
    facts: [
      { label: "Rainbows often symbolize hope after a hard moment.", kind: "symbolic" },
      { label: "Rainbow arcs can show sequencing, patterning, and color grouping.", kind: "developmental" },
      { label: "Rainbows appear when light bends through water droplets.", kind: "fun_fact" },
    ],
    suggestedSetting: "outdoor_sky",
    storySeed: {
      coreTheme: "hope after change",
      openingIdea: "A rainbow opens a story where beauty appears after the weather shifts.",
      lessonAngle: "good moments can come after hard ones",
      animationDirection: "gentle color glow and sky opening movement around the drawing",
    },
  },
  {
    subject: "person",
    displayName: "Person",
    category: "person",
    synonyms: [
      "person",
      "people",
      "face",
      "boy",
      "girl",
      "child",
      "kid",
      "baby",
      "mom",
      "dad",
      "family",
      "friend",
      "friends",
      "self",
      "body",
    ],
    meaningTags: ["identity", "feelings", "connection", "belonging"],
    facts: [
      { label: "Person drawings can reflect identity, connection, and the wish to be seen.", kind: "symbolic" },
      { label: "Drawing bodies or faces can support emotional understanding and body awareness.", kind: "developmental" },
      { label: "Faces help people understand feelings and social cues.", kind: "fun_fact" },
    ],
    suggestedSetting: "bedroom",
    storySeed: {
      coreTheme: "identity and connection",
      openingIdea: "A person becomes the heart of a story about feelings and belonging.",
      lessonAngle: "people matter, and feelings matter too",
      animationDirection: "gentle character focus with calm reaction motion around the drawing",
    },
  },
  {
    subject: "house",
    displayName: "House",
    category: "home",
    synonyms: ["house", "home", "room", "door", "window", "roof", "building"],
    meaningTags: ["safety", "home", "belonging", "routine"],
    facts: [
      { label: "Houses often symbolize safety, routine, and a place to belong.", kind: "symbolic" },
      { label: "House drawings can support shape combining and spatial organization.", kind: "developmental" },
      { label: "Homes help people rest, eat, and feel safe.", kind: "fun_fact" },
    ],
    suggestedSetting: "living_room",
    storySeed: {
      coreTheme: "home and safety",
      openingIdea: "A house starts a story about feeling safe and cared for.",
      lessonAngle: "daily routines can make home feel steady and warm",
      animationDirection: "door, window, and cozy room motion around the drawing",
    },
  },
  {
    subject: "heart",
    displayName: "Heart",
    category: "feeling",
    synonyms: ["heart", "love", "caring", "care"],
    meaningTags: ["love", "care", "feelings", "kindness"],
    facts: [
      { label: "A heart often symbolizes love, care, and strong feelings.", kind: "symbolic" },
      { label: "Heart drawings may reflect emotional expression and social meaning.", kind: "developmental" },
      { label: "The heart pumps blood through the body.", kind: "fun_fact" },
    ],
    suggestedSetting: "bedroom",
    storySeed: {
      coreTheme: "care and kindness",
      openingIdea: "A heart begins a story about caring for yourself and others.",
      lessonAngle: "kindness can be shown in small daily ways",
      animationDirection: "soft pulse glow and warm emotional motion around the drawing",
    },
  },
  {
    subject: "book",
    displayName: "Book",
    category: "school",
    synonyms: ["book", "books", "reading book", "notebook", "page", "pages", "journal", "worksheet"],
    meaningTags: ["learning", "story", "curiosity", "focus"],
    facts: [
      { label: "Books can symbolize learning, focus, and new ideas.", kind: "symbolic" },
      { label: "Book drawings may reflect interest in symbols, sequence, and story structure.", kind: "developmental" },
      { label: "Books can teach facts, stories, and feelings.", kind: "fun_fact" },
    ],
    suggestedSetting: "classroom",
    storySeed: {
      coreTheme: "learning through story",
      openingIdea: "A book opens into a story that teaches something meaningful.",
      lessonAngle: "learning can happen one page and one step at a time",
      animationDirection: "page turn motion and idea pop-ins around the drawing",
    },
  },
  {
    subject: "ball",
    displayName: "Ball",
    category: "object",
    synonyms: ["ball", "circle", "soccer ball", "basketball", "football"],
    meaningTags: ["play", "movement", "energy", "sharing"],
    facts: [
      { label: "Balls can symbolize play, movement, and shared fun.", kind: "symbolic" },
      { label: "Round ball drawings may show simple form control and object recognition.", kind: "developmental" },
      { label: "Balls bounce, roll, and can be shared in games.", kind: "fun_fact" },
    ],
    suggestedSetting: "playground",
    storySeed: {
      coreTheme: "play and movement",
      openingIdea: "A ball begins a playful story full of movement.",
      lessonAngle: "play can help with friendship, turns, and joy",
      animationDirection: "light bounce motion and playful scene movement around the drawing",
    },
  },
  {
    subject: "bird",
    displayName: "Bird",
    category: "animal",
    synonyms: [
      "bird",
      "birds",
      "beak",
      "wing",
      "wings",
      "flying bird",
      "fly",
      "flying",
      "feather",
      "feathers",
      "tweet",
      "sparrow",
      "eagle",
      "owl",
      "duck",
      "chicken",
      "parrot",
    ],
    meaningTags: ["freedom", "movement", "nature", "song"],
    facts: [
      { label: "Birds can symbolize freedom, movement, and gentle observation.", kind: "symbolic" },
      { label: "Bird drawings may reflect attention to shape parts like wings and beaks.", kind: "developmental" },
      { label: "Many birds use songs and calls to communicate.", kind: "fun_fact" },
    ],
    suggestedSetting: "park",
    storySeed: {
      coreTheme: "freedom and discovery",
      openingIdea: "A bird leads the story into the open world.",
      lessonAngle: "exploring can feel safe when done gently and step by step",
      animationDirection: "soft flutter motion and calm outdoor movement around the drawing",
    },
  },
  {
    subject: "fish",
    displayName: "Fish",
    category: "animal",
    synonyms: ["fish", "fishes", "sea creature", "water animal"],
    meaningTags: ["calm", "flow", "water", "curiosity"],
    facts: [
      { label: "Fish can symbolize calm movement and going with the flow.", kind: "symbolic" },
      { label: "Fish drawings can show attention to simple forms and direction in space.", kind: "developmental" },
      { label: "Fish breathe in water using gills.", kind: "fun_fact" },
    ],
    suggestedSetting: "calm_space",
    storySeed: {
      coreTheme: "calm flow and curiosity",
      openingIdea: "A fish begins a peaceful story in a flowing world.",
      lessonAngle: "moving calmly can still move the story forward",
      animationDirection: "soft wave motion and underwater-like drifting around the drawing",
    },
  },
  {
    subject: "butterfly",
    displayName: "Butterfly",
    category: "animal",
    synonyms: ["butterfly", "butterflies"],
    meaningTags: ["change", "growth", "beauty", "gentle movement"],
    facts: [
      { label: "Butterflies often symbolize change, growth, and gentle beauty.", kind: "symbolic" },
      { label: "Butterfly drawings can reflect symmetry awareness and interest in visual balance.", kind: "developmental" },
      { label: "Butterflies begin life as caterpillars.", kind: "fun_fact" },
    ],
    suggestedSetting: "park",
    storySeed: {
      coreTheme: "change and gentle growth",
      openingIdea: "A butterfly begins a story about becoming something new.",
      lessonAngle: "growth can happen slowly and beautifully",
      animationDirection: "light flutter motion and soft flower-world movement around the drawing",
    },
  },
  {
    subject: "car",
    displayName: "Car",
    category: "object",
    synonyms: ["car", "cars", "truck", "vehicle", "bus"],
    meaningTags: ["journey", "movement", "direction", "purpose"],
    facts: [
      { label: "Cars can symbolize going somewhere with purpose.", kind: "symbolic" },
      { label: "Vehicle drawings may show interest in function, parts, and movement planning.", kind: "developmental" },
      { label: "Cars help people travel from one place to another.", kind: "fun_fact" },
    ],
    suggestedSetting: "neighborhood",
    storySeed: {
      coreTheme: "journey and direction",
      openingIdea: "A car starts a story about going somewhere important.",
      lessonAngle: "movement can have purpose and direction",
      animationDirection: "gentle wheel motion and road-world movement around the drawing",
    },
  },
  {
    subject: "moon",
    displayName: "Moon",
    category: "sky",
    synonyms: ["moon", "crescent", "night moon"],
    meaningTags: ["rest", "night", "calm", "dreams"],
    facts: [
      { label: "The moon can symbolize rest, quiet, and nighttime comfort.", kind: "symbolic" },
      { label: "Moon drawings can reflect simple curved shape control and night-world awareness.", kind: "developmental" },
      { label: "The moon reflects light from the sun.", kind: "fun_fact" },
    ],
    suggestedSetting: "bedtime_room",
    storySeed: {
      coreTheme: "rest and nighttime calm",
      openingIdea: "The moon begins a soft story that helps the day slow down.",
      lessonAngle: "rest is part of growing and feeling better",
      animationDirection: "soft moon glow and calm night movement around the drawing",
    },
  },
  {
    subject: "wave",
    displayName: "Wave",
    category: "nature",
    synonyms: ["wave", "waves", "ocean", "sea", "water", "river"],
    meaningTags: ["flow", "calm", "movement", "change"],
    facts: [
      { label: "Waves can symbolize movement, flow, and changing feelings.", kind: "symbolic" },
      { label: "Wave drawings may show comfort with curved lines and motion direction.", kind: "developmental" },
      { label: "Waves move because of wind and energy in water.", kind: "fun_fact" },
    ],
    suggestedSetting: "calm_space",
    storySeed: {
      coreTheme: "flow and gentle change",
      openingIdea: "A wave begins a calm story that keeps moving softly forward.",
      lessonAngle: "feelings can move and settle, just like waves",
      animationDirection: "slow water motion and calming scene rhythm around the drawing",
    },
  },
  {
    subject: "mountain",
    displayName: "Mountain",
    category: "nature",
    synonyms: ["mountain", "mountains", "hill", "hills", "peak"],
    meaningTags: ["strength", "patience", "effort", "adventure"],
    facts: [
      { label: "Mountains can symbolize strength, challenge, and steady effort.", kind: "symbolic" },
      { label: "Mountain drawings can show angled shape control and big-scene thinking.", kind: "developmental" },
      { label: "Some mountains are shaped by volcanoes, wind, and time.", kind: "fun_fact" },
    ],
    suggestedSetting: "outdoor_sky",
    storySeed: {
      coreTheme: "strength and steady effort",
      openingIdea: "A mountain begins a brave story about climbing and continuing.",
      lessonAngle: "big things can be reached one step at a time",
      animationDirection: "gentle sky depth and upward scene motion around the drawing",
    },
  },
];

const MISSION_LIBRARY: MissionIntentMeta[] = [
  {
    intent: "hygiene",
    keywords: [
      "brush",
      "tooth",
      "teeth",
      "wash",
      "soap",
      "bath",
      "bathroom",
      "clean hands",
      "clean teeth",
      "hygiene",
    ],
    explanationPrefix: "This drawing can connect to taking care of the body and staying clean.",
  },
  {
    intent: "bedtime",
    keywords: ["bedtime", "sleep", "rest", "pajama", "night", "moon", "stars", "dream"],
    explanationPrefix: "This drawing can support a calm bedtime story and help the day slow down.",
  },
  {
    intent: "learning",
    keywords: ["learn", "school", "study", "read", "teacher", "lesson", "classroom"],
    explanationPrefix: "This drawing can connect to learning, curiosity, and trying something new.",
  },
  {
    intent: "homework",
    keywords: ["homework", "worksheet", "practice", "assignment", "reading time"],
    explanationPrefix: "This drawing can help turn practice time into a more meaningful story.",
  },
  {
    intent: "friendship",
    keywords: ["friend", "friends", "together", "team", "play together", "share"],
    explanationPrefix: "This drawing can connect to friendship, taking turns, and being together.",
  },
  {
    intent: "sharing",
    keywords: ["share", "sharing", "take turns", "turn", "give", "help others"],
    explanationPrefix: "This drawing can connect to sharing, helping, and turn-taking.",
  },
  {
    intent: "routine",
    keywords: ["routine", "schedule", "first", "next", "then", "daily", "home"],
    explanationPrefix: "This drawing can fit into a daily routine story with clear steps and rhythm.",
  },
  {
    intent: "calm_down",
    keywords: ["calm", "breathe", "breathing", "relax", "quiet", "peaceful", "slow"],
    explanationPrefix: "This drawing can support calming down and finding a softer pace.",
  },
  {
    intent: "focus",
    keywords: ["focus", "pay attention", "look", "watch", "listen", "stay with it"],
    explanationPrefix: "This drawing can support focus and staying with one thing at a time.",
  },
  {
    intent: "kindness",
    keywords: ["kind", "kindness", "gentle hands", "gentle", "care", "heart"],
    explanationPrefix: "This drawing can connect to kindness, care, and gentle choices.",
  },
  {
    intent: "courage",
    keywords: ["brave", "courage", "try", "strong", "keep going"],
    explanationPrefix: "This drawing can support bravery and trying even when something feels hard.",
  },
  {
    intent: "patience",
    keywords: ["wait", "patient", "patience", "slow", "take time"],
    explanationPrefix: "This drawing can connect to waiting, patience, and steady effort.",
  },
  {
    intent: "cleanup",
    keywords: ["clean up", "cleanup", "pick up", "put away", "organize", "tidy"],
    explanationPrefix: "This drawing can be used to make cleanup feel more understandable and purposeful.",
  },
  {
    intent: "expression",
    keywords: ["draw", "drawing", "art", "create", "creative", "imagine", "imagination"],
    explanationPrefix: "This drawing can stand on its own as emotional expression and imagination.",
  },
];

const SUBJECT_BY_NAME: Record<DrawingBrainSubject, SubjectMeta | undefined> = SUBJECT_LIBRARY.reduce(
  (acc, item) => {
    acc[item.subject] = item;
    return acc;
  },
  {} as Record<DrawingBrainSubject, SubjectMeta | undefined>
);

function safeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => safeString(value))
        .filter(Boolean)
    )
  );
}

function buildCorpus(input: DrawingBrainInput): string {
  return normalizeText(
    [
      input.title,
      input.subtitle,
      input.prompt,
      input.subjectLabel,
      input.subjectGuess,
      input.rawType,
      input.rawCategory,
      input.description,
      input.missionTitle,
      input.missionGoal,
      ...(input.labels || []),
      ...(input.missionTags || []),
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function buildVisualCorpus(input: DrawingBrainInput): string {
  return normalizeText(
    [
      input.title,
      input.subtitle,
      input.prompt,
      input.subjectLabel,
      input.subjectGuess,
      input.rawType,
      input.rawCategory,
      input.description,
      ...(input.labels || []),
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function buildMissionCorpus(input: DrawingBrainInput): string {
  return normalizeText(
    [
      input.missionTitle,
      input.missionGoal,
      ...(input.missionTags || []),
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function buildTokenSet(corpus: string): Set<string> {
  return new Set(
    normalizeText(corpus)
      .split(" ")
      .map((part) => safeString(part))
      .filter(Boolean)
  );
}

function countKeywordHits(corpus: string, keywords: string[]): number {
  let score = 0;
  const paddedCorpus = ` ${normalizeText(corpus)} `;
  const tokens = buildTokenSet(corpus);

  for (const keyword of keywords) {
    const normalized = normalizeText(keyword);
    if (!normalized) continue;

    if (paddedCorpus === ` ${normalized} `) {
      score += 5;
      continue;
    }

    if (paddedCorpus.includes(` ${normalized} `)) {
      score += normalized.includes(" ") ? 4 : 3;
      continue;
    }

    if (!normalized.includes(" ") && tokens.has(normalized)) {
      score += 2;
      continue;
    }

    if (paddedCorpus.includes(normalized)) {
      score += 1;
    }
  }

  return score;
}

function hasAny(corpus: string, keywords: string[]): boolean {
  return countKeywordHits(corpus, keywords) > 0;
}

function hasRainbowLikeSignals(corpus: string): boolean {
  return (
    hasAny(corpus, [
      "rainbow",
      "rainbows",
      "arc",
      "arches",
      "arch",
      "curve",
      "curved",
      "curved lines",
      "bow shape",
      "color arc",
      "colorful arc",
    ]) &&
    hasAny(corpus, [
      "color",
      "colors",
      "colorful",
      "red",
      "orange",
      "yellow",
      "green",
      "blue",
      "purple",
      "sky",
      "outside",
      "weather",
    ])
  );
}

function hasOutdoorNatureSignals(corpus: string): boolean {
  return hasAny(corpus, [
    "outside",
    "outdoor",
    "park",
    "nature",
    "sky",
    "sun",
    "cloud",
    "rainbow",
    "tree",
    "flower",
    "grass",
    "river",
    "mountain",
  ]);
}

function hasSimpleKidAnimalSignals(corpus: string): boolean {
  return hasAny(corpus, [
    "animal",
    "pet",
    "little animal",
    "small animal",
    "cute animal",
    "blob animal",
    "tiny creature",
    "bunny",
    "dog",
    "cat",
    "bird",
    "fish",
    "butterfly",
  ]);
}

function applyVisualHeuristics(
  input: DrawingBrainInput,
  subject: DrawingBrainSubject,
  baseScore: number,
  visualCorpus: string,
  missionCorpus: string
): number {
  let score = baseScore;
  const missionOnly = Boolean(missionCorpus) && !Boolean(visualCorpus);

  if (subject === "bird") {
    if (
      hasAny(visualCorpus, [
        "bird",
        "birds",
        "beak",
        "wing",
        "wings",
        "fly",
        "flying",
        "feather",
        "feathers",
        "tweet",
        "sparrow",
        "eagle",
        "owl",
        "duck",
        "parrot",
      ])
    ) {
      score += 6;
    }

    if (hasAny(visualCorpus, ["v shape", "flying shape", "open wings", "spread wings"])) {
      score += 4;
    }

    if (
      hasAny(visualCorpus, ["sky", "cloud", "tree", "branch", "outside", "park"]) &&
      hasAny(visualCorpus, ["wing", "fly", "bird", "beak"])
    ) {
      score += 3;
    }

    if (
      hasSimpleKidAnimalSignals(visualCorpus) &&
      hasOutdoorNatureSignals(visualCorpus) &&
      !hasAny(visualCorpus, ["book", "page", "pages", "worksheet", "notebook"])
    ) {
      score += 2;
    }

    if (typeof input.strokesCount === "number" && input.strokesCount >= 2 && input.strokesCount <= 12) {
      score += 1;
    }
  }

  if (subject === "rainbow") {
    if (hasAny(visualCorpus, ["rainbow", "rainbows"])) {
      score += 7;
    }

    if (hasRainbowLikeSignals(visualCorpus)) {
      score += 6;
    }

    if (
      hasAny(visualCorpus, ["arc", "arches", "arch", "curve", "curved", "curved lines"]) &&
      hasAny(visualCorpus, ["sky", "sun", "cloud", "outside", "weather"])
    ) {
      score += 4;
    }

    if (
      hasAny(visualCorpus, ["color", "colors", "colorful", "red", "orange", "yellow", "green", "blue", "purple"]) &&
      hasAny(visualCorpus, ["arc", "curve", "sky", "outside"])
    ) {
      score += 4;
    }

    if (hasOutdoorNatureSignals(visualCorpus)) {
      score += 1;
    }
  }

  if (subject === "book") {
    if (
      hasAny(visualCorpus, [
        "book",
        "books",
        "notebook",
        "worksheet",
        "journal",
        "page",
        "pages",
        "open book",
        "closed book",
      ])
    ) {
      score += 6;
    }

    if (hasAny(visualCorpus, ["rectangle", "square"]) && hasAny(visualCorpus, ["page", "book"])) {
      score += 2;
    }

    if (
      hasAny(missionCorpus, ["learn", "school", "study", "homework", "reading"]) &&
      !hasAny(visualCorpus, ["book", "books", "page", "pages", "notebook", "worksheet"])
    ) {
      score -= 4;
    }

    if (
      hasAny(visualCorpus, ["bird", "wing", "wings", "beak", "fly", "flying", "feather"]) &&
      !hasAny(visualCorpus, ["book", "page", "notebook"])
    ) {
      score -= 7;
    }

    if (
      (hasRainbowLikeSignals(visualCorpus) || hasOutdoorNatureSignals(visualCorpus) || hasSimpleKidAnimalSignals(visualCorpus)) &&
      !hasAny(visualCorpus, ["book", "books", "page", "pages", "notebook", "worksheet", "journal"])
    ) {
      score -= 6;
    }

    if (missionOnly) {
      score -= 3;
    }
  }

  if (subject === "butterfly") {
    if (hasAny(visualCorpus, ["butterfly", "butterflies", "wings", "symmetry", "antenna"])) {
      score += 5;
    }
  }

  if (subject === "fish") {
    if (hasAny(visualCorpus, ["fish", "fishes", "water", "ocean", "sea", "swim", "gill", "tail"])) {
      score += 5;
    }
  }

  if (subject === "person") {
    if (hasAny(visualCorpus, ["face", "eyes", "nose", "mouth", "person", "boy", "girl", "child"])) {
      score += 4;
    }
  }

  return score;
}

function scoreSubjects(input: DrawingBrainInput): Array<{ subject: DrawingBrainSubject; score: number }> {
  const corpus = buildCorpus(input);
  const visualCorpus = buildVisualCorpus(input);
  const missionCorpus = buildMissionCorpus(input);
  const normalizedDirectSubject = normalizeText(
    safeString(input.subjectLabel) || safeString(input.subjectGuess)
  );

  const scores = SUBJECT_LIBRARY.map((entry) => {
    let score = 0;

    if (normalizedDirectSubject) {
      if (normalizedDirectSubject === entry.subject) {
        score += 12;
      }
      if (entry.synonyms.includes(normalizedDirectSubject)) {
        score += 10;
      }
      if (normalizedDirectSubject.includes(entry.subject) || entry.subject.includes(normalizedDirectSubject)) {
        score += 6;
      }
    }

    score += countKeywordHits(visualCorpus, [entry.subject, entry.displayName, ...entry.synonyms]);
    score += Math.min(3, countKeywordHits(missionCorpus, [entry.subject, entry.displayName, ...entry.synonyms]));

    if (input.rawCategory) {
      const rawCategory = normalizeText(input.rawCategory);

      if (
        (entry.category === "nature" && (rawCategory.includes("nature") || rawCategory.includes("plant"))) ||
        (entry.category === "animal" && rawCategory.includes("animal")) ||
        (entry.category === "school" && rawCategory.includes("school")) ||
        (entry.category === "home" && rawCategory.includes("home")) ||
        (entry.category === "sky" && (rawCategory.includes("sky") || rawCategory.includes("weather"))) ||
        (entry.category === "feeling" && rawCategory.includes("feeling"))
      ) {
        score += 2;
      }
    }

    if (entry.subject === "person" && hasAny(visualCorpus, ["face", "boy", "girl", "child", "friend", "family"])) {
      score += 3;
    }

    if (entry.subject === "heart" && hasAny(visualCorpus, ["love", "care", "kind", "kindness"])) {
      score += 3;
    }

    if (entry.subject === "moon" && hasAny(visualCorpus, ["night", "sleep", "dream"])) {
      score += 3;
    }

    if (entry.subject === "sun" && hasAny(visualCorpus, ["day", "bright", "morning", "warm"])) {
      score += 3;
    }

    if (
      entry.subject === "book" &&
      hasAny(visualCorpus, ["book", "books", "notebook", "page", "pages", "worksheet"])
    ) {
      score += 4;
    }

    if (entry.subject === "ball" && hasAny(visualCorpus, ["play", "game", "bounce", "roll"])) {
      score += 3;
    }

    if (entry.subject === "tree" && hasAny(visualCorpus, ["leaf", "leaves", "branch", "park", "nature"])) {
      score += 3;
    }

    if (entry.subject === "wave" && hasAny(visualCorpus, ["ocean", "sea", "water", "river"])) {
      score += 3;
    }

    if (entry.subject === "fish" && hasAny(visualCorpus, ["water", "sea", "ocean", "swim"])) {
      score += 3;
    }

    if (entry.subject === "house" && hasAny(visualCorpus, ["home", "door", "window", "roof"])) {
      score += 3;
    }

    if (entry.subject === "bird" && hasAny(visualCorpus, ["bird", "wing", "wings", "beak", "fly", "flying"])) {
      score += 5;
    }

    if (entry.subject === "rainbow" && hasRainbowLikeSignals(visualCorpus)) {
      score += 6;
    }

    if (entry.subject === "rainbow" && hasAny(visualCorpus, ["rainbow", "rainbows", "arc", "arch", "curve"])) {
      score += 4;
    }

    if (typeof input.strokesCount === "number" && input.strokesCount > 0) {
      if (entry.subject === "person" && input.strokesCount >= 8) score += 1;
      if ((entry.subject === "tree" || entry.subject === "house") && input.strokesCount >= 6) score += 1;
      if (entry.subject === "bird" && input.strokesCount >= 2 && input.strokesCount <= 14) score += 1;
      if (entry.subject === "book" && input.strokesCount >= 1 && input.strokesCount <= 8) score += 1;
    }

    score = applyVisualHeuristics(input, entry.subject, score, visualCorpus, missionCorpus);

    return {
      subject: entry.subject,
      score,
    };
  });

  return scores.sort((a, b) => b.score - a.score);
}

function resolveConfidence(topScore: number, secondScore: number): DrawingBrainConfidence {
  if (topScore >= 10 && topScore >= secondScore + 3) return "high";
  if (topScore >= 5) return "medium";
  return "low";
}

function resolveUnknownDisplayName(input: DrawingBrainInput): string {
  const label =
    safeString(input.subjectLabel) ||
    safeString(input.subjectGuess) ||
    safeString(input.title) ||
    "";

  if (!label) {
    return "Special Drawing";
  }

  const cleaned = label
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return "Special Drawing";
  }

  return cleaned
    .split(" ")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function inferAbstractMeaningTags(input: DrawingBrainInput): string[] {
  const corpus = buildVisualCorpus(input);
  const tags: string[] = [];

  if (hasAny(corpus, ["happy", "joy", "fun"])) {
    tags.push("joy", "expression");
  }
  if (hasAny(corpus, ["sad", "cry", "tear", "comfort"])) {
    tags.push("feelings", "comfort");
  }
  if (hasAny(corpus, ["calm", "relax", "quiet", "peaceful"])) {
    tags.push("calm", "expression");
  }
  if (hasAny(corpus, ["love", "heart", "care", "kind"])) {
    tags.push("care", "love");
  }
  if (hasAny(corpus, ["dream", "pretend", "magic", "wonder"])) {
    tags.push("imagination", "wonder");
  }
  if (hasAny(corpus, ["color", "art", "draw", "drawing", "create"])) {
    tags.push("creativity", "expression");
  }
  if (hasAny(corpus, ["school", "learn", "book", "story"])) {
    tags.push("learning");
  }
  if (hasAny(corpus, ["play", "game", "ball", "friend"])) {
    tags.push("play");
  }
  if (hasAny(corpus, ["bird", "wing", "fly", "flying", "beak"])) {
    tags.push("freedom", "movement", "nature");
  }
  if (hasRainbowLikeSignals(corpus)) {
    tags.push("hope", "joy", "nature", "wonder");
  }
  if (hasOutdoorNatureSignals(corpus)) {
    tags.push("nature");
  }

  if (input.strokesCount && input.strokesCount >= 12) {
    tags.push("effort");
  } else if (input.strokesCount && input.strokesCount >= 6) {
    tags.push("focus");
  }

  if (!tags.length) {
    tags.push("expression", "imagination", "creativity");
  }

  return uniqueStrings(tags).slice(0, 4);
}

function inferAbstractFacts(input: DrawingBrainInput): DrawingMeaningFact[] {
  const corpus = buildVisualCorpus(input);
  const facts: DrawingMeaningFact[] = [
    {
      label: "Abstract drawings can still carry real feelings, ideas, and imagination.",
      kind: "symbolic",
    },
  ];

  if (hasAny(corpus, ["bird", "wing", "fly", "flying", "beak"])) {
    facts[0] = {
      label: "The drawing suggests movement and freedom, even if the shape is still simple.",
      kind: "symbolic",
    };
  } else if (hasRainbowLikeSignals(corpus)) {
    facts[0] = {
      label: "The drawing suggests hope, color, and a happy outdoor feeling, even with very simple shapes.",
      kind: "symbolic",
    };
  }

  if (input.strokesCount && input.strokesCount >= 10) {
    facts.push({
      label: "Many strokes can show exploration, experimentation, and sustained effort.",
      kind: "developmental",
    });
  } else {
    facts.push({
      label: "Simple forms can still hold important meaning and expression.",
      kind: "developmental",
    });
  }

  facts.push({
    label: "A child does not need perfect drawing skill to tell a powerful story.",
    kind: "fun_fact",
  });

  return facts;
}

function inferAbstractSetting(input: DrawingBrainInput): string {
  const corpus = buildVisualCorpus(input);

  if (hasAny(corpus, ["night", "sleep", "moon", "star", "bedtime"])) {
    return "bedtime_room";
  }
  if (hasRainbowLikeSignals(corpus)) {
    return "outdoor_sky";
  }
  if (hasAny(corpus, ["park", "outside", "nature", "tree", "flower", "bird", "wing", "fly", "cloud", "river", "grass"])) {
    return "park";
  }
  if (hasAny(corpus, ["sky", "cloud", "sun", "rainbow", "bird", "flying", "balloon"])) {
    return "outdoor_sky";
  }
  if (hasAny(corpus, ["home", "family", "room", "house"])) {
    return "living_room";
  }
  if (
    hasAny(corpus, ["school", "book", "learn", "classroom", "teacher", "worksheet", "notebook"]) &&
    !hasOutdoorNatureSignals(corpus) &&
    !hasRainbowLikeSignals(corpus)
  ) {
    return "classroom";
  }

  return "calm_space";
}

function inferMissionIntent(input: DrawingBrainInput, subject: DrawingBrainSubject): DrawingBrainMissionIntent {
  const missionCorpus = buildMissionCorpus(input);

  for (const mission of MISSION_LIBRARY) {
    const score = countKeywordHits(missionCorpus, mission.keywords);
    if (score >= 3) {
      return mission.intent;
    }
  }

  if (subject === "book") return "learning";
  if (subject === "moon" || subject === "star") return "bedtime";
  if (subject === "heart") return "kindness";
  if (subject === "house") return "routine";
  if (subject === "tree" || subject === "flower") return "patience";
  if (subject === "ball") return "sharing";
  if (subject === "wave" || subject === "fish" || subject === "cloud") return "calm_down";
  if (subject === "rainbow") return "expression";
  if (subject === "person") return "friendship";
  if (subject === "bird" || subject === "butterfly") return "expression";

  return "expression";
}

function getDirectMissionMatchLevel(
  subjectMeta: SubjectMeta | null,
  missionIntent: DrawingBrainMissionIntent
): "direct" | "indirect" | "symbolic" | "none" {
  if (!subjectMeta) return "none";

  const subject = subjectMeta.subject;

  if (missionIntent === "learning" && subject === "book") return "direct";
  if (missionIntent === "homework" && subject === "book") return "direct";
  if (missionIntent === "bedtime" && (subject === "moon" || subject === "star" || subject === "cloud")) {
    return "direct";
  }
  if (missionIntent === "sharing" && (subject === "ball" || subject === "person")) {
    return "direct";
  }
  if (missionIntent === "friendship" && subject === "person") return "direct";
  if (missionIntent === "kindness" && (subject === "heart" || subject === "person" || subject === "flower" || subject === "rainbow")) {
    return "direct";
  }
  if (
    missionIntent === "calm_down" &&
    (subject === "wave" || subject === "fish" || subject === "cloud" || subject === "moon" || subject === "rainbow")
  ) {
    return "direct";
  }
  if (missionIntent === "routine" && (subject === "house" || subject === "person")) {
    return "direct";
  }
  if (missionIntent === "patience" && (subject === "tree" || subject === "flower" || subject === "mountain")) {
    return "direct";
  }
  if (missionIntent === "courage" && (subject === "mountain" || subject === "car" || subject === "person")) {
    return "direct";
  }
  if (missionIntent === "focus" && (subject === "book" || subject === "star" || subject === "sun")) {
    return "direct";
  }
  if (missionIntent === "hygiene" && (subject === "person" || subject === "heart")) {
    return "indirect";
  }
  if (missionIntent === "cleanup" && (subject === "house" || subject === "person")) {
    return "indirect";
  }

  if (missionIntent === "expression") return "symbolic";

  return "symbolic";
}

function buildMissionBridge(
  subjectMeta: SubjectMeta | null,
  input: DrawingBrainInput,
  missionIntent: DrawingBrainMissionIntent
): DrawingMissionBridge {
  const missionMeta = MISSION_LIBRARY.find((item) => item.intent === missionIntent) || null;

  if (!missionMeta) {
    return {
      missionIntent: "unknown",
      relevance: "none",
      explanation: "Mission bridge not assigned yet.",
    };
  }

  const subject = subjectMeta?.displayName || resolveUnknownDisplayName(input);
  const hasAssignedMission =
    Boolean(safeString(input.missionTitle)) ||
    Boolean(safeString(input.missionGoal)) ||
    Boolean(input.missionTags && input.missionTags.length > 0);

  if (!hasAssignedMission) {
    return {
      missionIntent,
      relevance: subjectMeta ? "symbolic" : "none",
      explanation: `${subject} can still become a meaningful story, even when no daily mission is assigned.`,
    };
  }

  const matchLevel = getDirectMissionMatchLevel(subjectMeta, missionIntent);

  if (matchLevel === "direct") {
    switch (missionIntent) {
      case "learning":
      case "homework":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} is a direct fit for a learning story and can help Yimma teach through the drawing.`,
        };
      case "bedtime":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} is a direct fit for a bedtime story and can help the world slow down gently.`,
        };
      case "sharing":
      case "friendship":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} can directly support a social story about togetherness, taking turns, and connection.`,
        };
      case "kindness":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} is a strong fit for a kindness story and can help Yimma turn care into action.`,
        };
      case "calm_down":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} is a strong fit for a calming story and can help the child slow down with the drawing at the center.`,
        };
      case "patience":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} can directly support a story about patience, steady growth, and taking things one step at a time.`,
        };
      case "routine":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} can directly support a routine-based story with clear order and familiar structure.`,
        };
      case "courage":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} can directly support a brave story about trying, climbing, or continuing through something hard.`,
        };
      case "focus":
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} can directly support a focus story and help keep attention centered on one meaningful thing.`,
        };
      default:
        return {
          missionIntent,
          relevance: "direct",
          explanation: `${subject} is a direct fit for this mission and gives Yimma a clear way to build the story around it.`,
        };
    }
  }

  if (matchLevel === "indirect") {
    return {
      missionIntent,
      relevance: "indirect",
      explanation: `${subject} can still support this mission by making the story feel more personal, emotional, and easier to understand.`,
    };
  }

  return {
    missionIntent,
    relevance: subjectMeta ? "symbolic" : "none",
    explanation: `${missionMeta.explanationPrefix} ${subject} gives Yimma a meaningful way to connect the drawing to that mission.`,
  };
}

function buildUnknownStorySeed(input: DrawingBrainInput, meaningTags: string[]) {
  const firstTag = meaningTags[0] || "expression";
  const setting = inferAbstractSetting(input);
  const visualCorpus = buildVisualCorpus(input);

  return {
    coreTheme: `a child drawing becomes a story about ${firstTag}`,
    openingIdea: hasRainbowLikeSignals(visualCorpus)
      ? "A colorful arc becomes the hero of a story about hope, joy, and the world opening up."
      : hasAny(visualCorpus, ["bird", "wing", "fly", "flying"])
      ? "A flying drawing becomes the hero of a story about movement and freedom."
      : hasOutdoorNatureSignals(visualCorpus)
      ? "A simple outdoor drawing becomes the hero of a story full of nature and wonder."
      : "A child’s drawing becomes the hero of a meaningful story world.",
    lessonAngle: "every drawing can hold emotion, meaning, and possibility",
    animationDirection:
      setting === "bedtime_room"
        ? "dreamy motion, soft glow, and calm scene changes around the drawing"
        : setting === "classroom"
        ? "gentle learning-world motion and helpful object reveals around the drawing"
        : setting === "park"
        ? "soft world-building motion that grows naturally around the drawing"
        : setting === "outdoor_sky"
        ? "gentle sky motion, color glow, and soft world reveals around the drawing"
        : "simple world-building motion that treats the drawing as the center hero",
  };
}

function enhanceMeaningTags(
  subjectMeta: SubjectMeta,
  missionIntent: DrawingBrainMissionIntent
): string[] {
  const tags = [...subjectMeta.meaningTags];

  if (missionIntent === "bedtime") tags.push("rest");
  if (missionIntent === "learning" || missionIntent === "homework") tags.push("learning");
  if (missionIntent === "sharing" || missionIntent === "friendship") tags.push("connection");
  if (missionIntent === "calm_down") tags.push("calm");
  if (missionIntent === "courage") tags.push("bravery");
  if (missionIntent === "patience") tags.push("patience");

  return uniqueStrings(tags).slice(0, 5);
}

function mapStrokeBrainSubject(value: unknown): DrawingBrainSubject {
  const normalized = safeString(value).toLowerCase().trim();
  if (!normalized) return "unknown";
  if (normalized === "wave") return "wave";
  if (normalized === "waves") return "wave";
  if (
    normalized === "tree" ||
    normalized === "flower" ||
    normalized === "sun" ||
    normalized === "cloud" ||
    normalized === "star" ||
    normalized === "rainbow" ||
    normalized === "person" ||
    normalized === "house" ||
    normalized === "heart" ||
    normalized === "book" ||
    normalized === "ball" ||
    normalized === "bird" ||
    normalized === "fish" ||
    normalized === "butterfly" ||
    normalized === "car" ||
    normalized === "moon" ||
    normalized === "mountain"
  ) {
    return normalized as DrawingBrainSubject;
  }
  return "unknown";
}

function mapStrokeBrainConfidence(value: number): DrawingBrainConfidence {
  if (value >= 0.72) return "high";
  if (value >= 0.48) return "medium";
  return "low";
}

function mapStrokeBrainSetting(brain: any): string {
  const variant = safeString(brain?.worldVariant).toLowerCase();
  const worldFamily = safeString(brain?.worldFamily).toLowerCase();
  const family = safeString(brain?.family).toLowerCase();

  if (variant.includes("road") || worldFamily === "road_world") return "neighborhood";
  if (variant.includes("garden") || worldFamily === "garden_world") return "park";
  if (
    variant.includes("space") ||
    worldFamily === "outer_space_world" ||
    worldFamily === "space_world"
  ) return "bedtime_room";
  if (variant.includes("underwater") || worldFamily === "underwater_world") return "calm_space";
  if (variant.includes("cozy") || worldFamily === "cozy_room_world") return "living_room";
  if (
    variant.includes("weather") ||
    worldFamily === "weather_world"
  ) return "outdoor_sky";
  if (
    variant.includes("sky") ||
    worldFamily === "sky_world" ||
    worldFamily === "sky_travel_world"
  ) return "outdoor_sky";
  if (variant.includes("home") || family === "home") return "living_room";
  if (variant.includes("mountain")) return "outdoor_sky";
  if (family === "underwater") return "calm_space";
  if (
    family === "fantasy" ||
    family === "abstract_magic" ||
    worldFamily === "magic_world"
  ) return "bedroom";
  return "";
}

export function analyzeDrawing(input: DrawingBrainInput): DrawingBrainResult {
  const strokeBrain =
    Array.isArray(input.strokes) && input.strokes.length
      ? analyzeDrawingSketch({
          strokes: input.strokes,
          subjectGuess: input.subjectGuess,
          recognizedSubjects: input.recognizedSubjects,
          labels: input.labels,
          subjectConfidence: input.subjectConfidence,
          subjectLocked: input.subjectLocked,
        })
      : null;
  const rankedSubjects = scoreSubjects(input);
  const top = rankedSubjects[0] || { subject: "unknown" as DrawingBrainSubject, score: 0 };
  const second = rankedSubjects[1] || { subject: "unknown" as DrawingBrainSubject, score: 0 };

  let topConfidence = resolveConfidence(top.score, second.score);
  let resolvedSubject: DrawingBrainSubject =
    topConfidence === "low" ? "unknown" : top.subject;

  const strokeSubject = mapStrokeBrainSubject(strokeBrain?.primary);
  const strokeConfidence = strokeBrain ? mapStrokeBrainConfidence(Number(strokeBrain.confidence || 0)) : "low";
  const shouldPreferStrokeBrain =
    Boolean(strokeBrain) &&
    strokeSubject !== "unknown" &&
    (resolvedSubject === "unknown" ||
      strokeConfidence === "high" ||
      (strokeConfidence === "medium" && topConfidence !== "high"));

  if (shouldPreferStrokeBrain) {
    resolvedSubject = strokeSubject;
    topConfidence = strokeConfidence;
  }

  const subjectMeta = resolvedSubject !== "unknown" ? SUBJECT_BY_NAME[resolvedSubject] || null : null;
  const missionIntent = inferMissionIntent(input, resolvedSubject);
  const missionBridge = buildMissionBridge(subjectMeta, input, missionIntent);
  const strokeCandidates = Array.isArray(strokeBrain?.candidates)
    ? strokeBrain.candidates
        .map((item: any) => ({
          type: mapStrokeBrainSubject(item?.type),
          rawType: safeString(item?.type),
          score: Number(item?.score || 0),
          family: safeString(item?.family) || undefined,
          worldVariant: safeString(item?.worldVariant) || undefined,
        }))
        .filter((item: any) => item.type !== "unknown" || item.rawType === "abstract_magic")
    : [];

  if (!subjectMeta) {
    const meaningTags = inferAbstractMeaningTags(input);

    return {
      subject: "unknown",
      category: "abstract",
      confidence: "low",
      displayName: resolveUnknownDisplayName(input),
      alternateSubjects: (
        strokeCandidates.length
          ? strokeCandidates.map((item: any) => item.type)
          : rankedSubjects
              .filter((item) => item.subject !== "unknown" && item.score > 0)
              .slice(0, 3)
              .map((item) => item.subject)
      ).filter((item, index, arr) => item !== "unknown" && arr.indexOf(item) === index).slice(0, 3),
      meaningTags,
      facts: inferAbstractFacts(input),
      suggestedSetting: mapStrokeBrainSetting(strokeBrain) || inferAbstractSetting(input),
      storySeed: buildUnknownStorySeed(input, meaningTags),
      missionBridge,
      candidates: strokeCandidates.slice(0, 4).map((item: any) => ({
        type: item.rawType || item.type,
        score: item.score,
        family: item.family,
        worldVariant: item.worldVariant,
      })),
      confidenceScore: strokeBrain ? Number(strokeBrain.confidence || 0) : undefined,
      mood: safeString(strokeBrain?.mood) || undefined,
      family: safeString(strokeBrain?.family) || undefined,
      renderFamily: safeString(strokeBrain?.renderFamily) || undefined,
      worldFamily: safeString(strokeBrain?.worldFamily) || undefined,
      worldVariant: safeString(strokeBrain?.worldVariant) || undefined,
      anchorMode: safeString(strokeBrain?.anchorMode) || undefined,
      fallbackReason: safeString(strokeBrain?.ambiguity?.reason) || undefined,
      subjectLocked: input.subjectLocked === true,
      preservePolicy: strokeBrain?.preservePolicy,
    };
  }

  const alternateSubjects = (
    strokeCandidates.length
      ? strokeCandidates.map((item: any) => item.type)
      : rankedSubjects
          .filter((item) => item.subject !== resolvedSubject && item.score > 0)
          .slice(0, 3)
          .map((item) => item.subject)
  )
    .filter((item, index, arr) => item !== resolvedSubject && item !== "unknown" && arr.indexOf(item) === index)
    .slice(0, 3);

  const confidence: DrawingBrainConfidence =
    topConfidence === "high" ? "high" : topConfidence === "medium" ? "medium" : "low";

  return {
    subject: subjectMeta.subject,
    category: subjectMeta.category,
    confidence,
    displayName: subjectMeta.displayName,
    alternateSubjects,
    meaningTags: enhanceMeaningTags(subjectMeta, missionIntent),
    facts: subjectMeta.facts,
    suggestedSetting: mapStrokeBrainSetting(strokeBrain) || subjectMeta.suggestedSetting,
    storySeed: subjectMeta.storySeed,
    missionBridge,
    candidates: strokeCandidates.slice(0, 4).map((item: any) => ({
      type: item.rawType || item.type,
      score: item.score,
      family: item.family,
      worldVariant: item.worldVariant,
    })),
    confidenceScore: strokeBrain ? Number(strokeBrain.confidence || 0) : undefined,
    mood: safeString(strokeBrain?.mood) || undefined,
    family: safeString(strokeBrain?.family) || undefined,
    renderFamily: safeString(strokeBrain?.renderFamily) || undefined,
    worldFamily: safeString(strokeBrain?.worldFamily) || undefined,
    worldVariant: safeString(strokeBrain?.worldVariant) || undefined,
    anchorMode: safeString(strokeBrain?.anchorMode) || undefined,
    fallbackReason: safeString(strokeBrain?.ambiguity?.reason) || undefined,
    subjectLocked: input.subjectLocked === true,
    preservePolicy: strokeBrain?.preservePolicy,
  };
}

export function analyzeDrawingBatch(drawings: DrawingBrainInput[]): DrawingBrainResult[] {
  return drawings.map((drawing) => analyzeDrawing(drawing));
}

export function choosePrimaryDrawingResult(
  results: DrawingBrainResult[]
): DrawingBrainResult | null {
  if (!results.length) return null;

  const confidenceRank: Record<DrawingBrainConfidence, number> = {
    low: 1,
    medium: 2,
    high: 3,
  };

  const categoryRank: Record<DrawingBrainSubjectCategory, number> = {
    person: 9,
    animal: 8,
    nature: 7,
    object: 6,
    home: 5,
    school: 4,
    sky: 4,
    feeling: 4,
    abstract: 3,
    unknown: 1,
  };

  const relevanceRank: Record<DrawingMissionBridge["relevance"], number> = {
    direct: 4,
    indirect: 3,
    symbolic: 2,
    none: 1,
  };

  const sorted = [...results].sort((a, b) => {
    const confidenceDelta = confidenceRank[b.confidence] - confidenceRank[a.confidence];
    if (confidenceDelta !== 0) return confidenceDelta;

    const relevanceDelta = relevanceRank[b.missionBridge.relevance] - relevanceRank[a.missionBridge.relevance];
    if (relevanceDelta !== 0) return relevanceDelta;

    const categoryDelta = categoryRank[b.category] - categoryRank[a.category];
    if (categoryDelta !== 0) return categoryDelta;

    return b.meaningTags.length - a.meaningTags.length;
  });

  return sorted[0] || null;
}
