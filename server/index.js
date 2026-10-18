// server/index.js  (CommonJS)
// ✅ FULL FILE — Tier D + Tier E built on your Tier C server
// ✅ Tier D: remember confirmed subject labels (per kid) + use as priors for future guesses
// ✅ Tier E: simple kid profile + preference tracking (themes/vibes/actors) + endpoints
// ✅ Deterministic output remains stable for same inputs + same memory snapshot
// ✅ Memory persisted to ./data/yimma-memory.json (survives restarts)

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn } = require("child_process");
const sharp = require("sharp");
const ffmpegPath = require("ffmpeg-static");
const { analyzeDrawingSketch, normalizeType } = require("../shared/drawingBrainCore");
const {
  generateProviderResponse: generateLocalProviderResponse,
} = require("./provider-service/src/engine");

function loadLocalEnvFiles() {
  const candidates = [
    path.join(__dirname, ".env"),
    path.join(__dirname, ".env.local"),
    path.join(__dirname, ".env.magic-provider"),
  ];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, "utf8");
      const lines = raw.split(/\r?\n/);
      for (const line of lines) {
        const trimmed = String(line || "").trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eqIdx = trimmed.indexOf("=");
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) continue;
        let value = trimmed.slice(eqIdx + 1).trim();
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1);
        }
        process.env[key] = value;
      }
    } catch (error) {
      console.warn("⚠️ Failed to load env file:", filePath, error?.message || error);
    }
  }
}

loadLocalEnvFiles();

const app = express();
const PORT = 3333;
const SAMPLE_MEDIA_DIR = path.join(__dirname, "..", "assets", "video");
const GENERATED_MEDIA_DIR = path.join(__dirname, "data", "generated-media");
const PROVIDER_GENERATED_MEDIA_DIR = path.join(
  __dirname,
  "provider-service",
  "data",
  "generated-media"
);
const RAINBOW_JOB_TTL_MS = 1000 * 60 * 30;
const rainbowJobs = new Map();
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
const PROTECTED_OBJECT_INTENT_SUBJECTS = new Set([
  "car",
  "flower",
  "rainbow",
  "cloud",
  "house",
  "person",
]);
const MAGIC_PROVIDER_URL = toStr(process.env.YIMMA_MAGIC_PROVIDER_URL || "", "").trim().replace(/\/+$/, "");
const MAGIC_PROVIDER_API_KEY = toStr(process.env.YIMMA_MAGIC_PROVIDER_API_KEY || "", "").trim();
const MAGIC_PROVIDER_TIMEOUT_MS = clamp(
  toNum(process.env.YIMMA_MAGIC_PROVIDER_TIMEOUT_MS, 15000),
  3000,
  60000
);

console.log("🚀 Yimma AI server booted");

// --- middleware
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "8mb" }));
app.use("/media", express.static(SAMPLE_MEDIA_DIR));
app.use("/generated-media", express.static(GENERATED_MEDIA_DIR));
app.use("/provider-generated-media", express.static(PROVIDER_GENERATED_MEDIA_DIR));

// --- request logger
app.use((req, res, next) => {
  const started = Date.now();
  res.on("finish", () => {
    const ms = Date.now() - started;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} -> ${res.statusCode} (${ms}ms)`);
  });
  next();
});

// --- health check
app.get("/", (req, res) => {
  res.json({ status: "ok", service: "yimma-ai-server", time: new Date().toISOString() });
});

/* ============================================================
   ✅ Deterministic helpers
   ============================================================ */

function toStr(v, fallback = "") {
  if (v === undefined || v === null) return fallback;
  return String(v);
}

function toNum(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function safeArr(v) {
  return Array.isArray(v) ? v : [];
}

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function ensureDirSync(dirPath) {
  if (!dirPath) return;
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function fileExistsSafe(filePath) {
  try {
    return !!filePath && fs.existsSync(filePath);
  } catch (_error) {
    return false;
  }
}

function fileToDataUrlSafe(filePath, mimeType) {
  try {
    if (!fileExistsSafe(filePath)) return "";
    const bytes = fs.readFileSync(filePath);
    if (!bytes || !bytes.length) return "";
    return `data:${mimeType};base64,${bytes.toString("base64")}`;
  } catch (_error) {
    return "";
  }
}

function createRainbowJobId() {
  return `rainbow_job_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function buildRainbowJobPublic(job, baseUrl) {
  if (!job) return null;
  const root = toStr(baseUrl, "").trim().replace(/\/+$/, "");
  const id = toStr(job.id, "");
  return {
    id,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    progress: job.progress,
    stage: job.stage,
    subjectLabel: cleanSubjectLabel(job.subjectLabel || "rainbow"),
    requestId: toStr(job.requestId, ""),
    drawingSignature: toStr(job.drawingSignature, ""),
    statusUrl: root ? `${root}/v1/rainbow/jobs/${id}` : `/v1/rainbow/jobs/${id}`,
    resultUrl: root ? `${root}/v1/rainbow/jobs/${id}/result` : `/v1/rainbow/jobs/${id}/result`,
    error: job.error || undefined,
  };
}

function pruneExpiredRainbowJobs() {
  const now = Date.now();
  for (const [id, job] of rainbowJobs.entries()) {
    if (!job || now - toNum(job.updatedAt, now) > RAINBOW_JOB_TTL_MS) {
      rainbowJobs.delete(id);
    }
  }
}

function setRainbowJobState(jobId, patch) {
  const existing = rainbowJobs.get(jobId);
  if (!existing) return null;
  const next = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };
  rainbowJobs.set(jobId, next);
  return next;
}

// FNV-1a 32-bit hash
function hash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Mulberry32 RNG
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rnd, arr, fallback) {
  const a = safeArr(arr).filter(Boolean);
  if (!a.length) return fallback;
  return a[Math.floor(rnd() * a.length)];
}

function ageBand(age) {
  const a = clamp(toNum(age, 6), 2, 14);
  if (a <= 4) return "tiny";
  if (a <= 7) return "kid";
  if (a <= 10) return "bigkid";
  return "teen";
}

function cleanTheme(theme) {
  const t = toStr(theme, "kindness").trim().toLowerCase();
  if (!t) return "kindness";
  return t.slice(0, 24);
}

function cleanMode(mode) {
  const m = toStr(mode, "calm").trim().toLowerCase();
  const allowed = new Set(["calm", "focus", "dream", "mystery", "happy", "bounce", "sparkle"]);
  return allowed.has(m) ? m : "calm";
}

function cleanVibe(vibe) {
  const v = toStr(vibe, "soft").trim().toLowerCase();
  const allowed = new Set(["soft", "bright", "mystery", "silly", "hero"]);
  return allowed.has(v) ? v : "soft";
}

function summarizeActors(actors) {
  const a = safeArr(actors).map((x) => toStr(x).toLowerCase());
  const set = new Set(a);
  const known = ["butterfly", "sparkles", "ladybug", "hearts", "stars", "rainbow", "sun", "cloud", "waves", "balloon"];
  const out = known.filter((k) => set.has(k));
  return out.length ? out : [];
}

/* ============================================================
   ✅ Tier D/E Memory + Profile (persisted)
   ============================================================ */

const DATA_DIR = path.join(__dirname, "data");
const MEMORY_FILE = path.join(DATA_DIR, "yimma-memory.json");

// Shape:
// memory = {
//   version: 1,
//   kids: {
//     "michel|kid": {
//       createdAt: 123,
//       updatedAt: 456,
//       subjects: { sun: 3, house: 1, ... },
//       themes: { kindness: 2, bravery: 1 },
//       vibes: { soft: 3, bright: 1 },
//       actors: { butterfly: 2, rainbow: 1 },
//       lastConfirmed: { label: "sun", at: 123 },
//     }
//   }
// }
let memory = { version: 1, kids: {} };

function ensureDataDir() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  } catch (e) {
    console.warn("⚠️ Could not create data dir:", e?.message || e);
  }
}

function loadMemory() {
  ensureDataDir();
  try {
    if (fs.existsSync(MEMORY_FILE)) {
      const raw = fs.readFileSync(MEMORY_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && parsed.kids) {
        memory = parsed;
        console.log("✅ Memory loaded:", Object.keys(memory.kids || {}).length, "kids");
      }
    }
  } catch (e) {
    console.warn("⚠️ Memory load failed (starting fresh):", e?.message || e);
  }
}

let saveTimer = null;
function saveMemoryDebounced() {
  ensureDataDir();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(MEMORY_FILE, JSON.stringify(memory, null, 2), "utf8");
    } catch (e) {
      console.warn("⚠️ Memory save failed:", e?.message || e);
    }
  }, 150);
}

function kidKeyFrom(name, age) {
  const nm = toStr(name, "friend").trim().toLowerCase().slice(0, 24) || "friend";
  return `${nm}|${ageBand(age)}`;
}

function getKidMem(name, age) {
  const key = kidKeyFrom(name, age);
  if (!memory.kids[key]) {
    memory.kids[key] = {
      createdAt: Date.now(),
      updatedAt: Date.now(),
      subjects: {},
      themes: {},
      vibes: {},
      actors: {},
      lastConfirmed: null,
    };
    saveMemoryDebounced();
  }
  return { key, mem: memory.kids[key] };
}

function incCounter(obj, k, by = 1) {
  if (!obj || !k) return;
  obj[k] = (toNum(obj[k], 0) || 0) + by;
}

function topN(obj, n = 3) {
  const entries = Object.entries(obj || {})
    .map(([k, v]) => ({ k, v: toNum(v, 0) }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  return entries.slice(0, n);
}

loadMemory();

/* ============================================================
   ✅ Tier B/C Subject System
   ============================================================ */

const SUBJECTS = [
  "sun",
  "face",
  "house",
  "flower",
  "tree",
  "cloud",
  "rainbow",
  "waves",
  "car",
  "bird",
  "plane",
  "fish",
  "person",
  "star",
  "ball",
  "dog",
  "cat",
  "moon",
  "boat",
  "rocket",
  "abstract_magic",
  "butterfly",
  "heart",
  "balloon",
  "unknown",
];

function cleanSubjectLabel(v) {
  const s = toStr(v, "").trim().toLowerCase();
  return SUBJECTS.includes(s) ? s : "unknown";
}

function addScore(map, key, amount, reason) {
  if (!map[key]) map[key] = { score: 0, reasons: [] };
  map[key].score += amount;
  if (reason) map[key].reasons.push(reason);
}

function confidenceFromGap(topScore, secondScore) {
  const gap = Math.max(0, topScore - secondScore);
  const base = 1 / (1 + Math.exp(-0.9 * (gap - 1.2)));
  return clamp(0.25 + base * 0.7, 0.25, 0.95);
}

/**
 * ✅ Tier D upgrade: memory priors
 * We add small boosts based on what THIS kid has confirmed before.
 * - Keeps it gentle (won’t overpower geometry)
 * - Still deterministic given the same memory snapshot
 */
function applyKidPriors(scores, kidMem) {
  const subj = (kidMem && kidMem.subjects) || {};
  const top = topN(subj, 5);
  for (const { k, v } of top) {
    // logarithmic boost: 1 -> 0.20, 3 -> ~0.32, 10 -> ~0.46 (capped)
    const boost = clamp(0.18 + Math.log1p(v) * 0.10, 0.18, 0.55);
    addScore(scores, k, boost, `prior:${k}(${v})`);
  }
}

// Very lightweight deterministic guess using:
// - sketch (coverage/loopRate/subjectHint/bbox)
// - meta.tags + dominantColor + complexity
// - actors presence
// - ✅ Tier D kid priors
function guessSubject({ sketch, meta, actors, kidMem }) {
  const scores = {};

  const hint = sketch ? toStr(sketch.subjectHint, "unknown") : "unknown";
  const coverage = sketch ? clamp(toNum(sketch.coverage, 0), 0, 1) : 0;
  const loopRate = sketch ? clamp(toNum(sketch.loopRate, 0), 0, 1) : 0;
  const strokeCount = sketch ? toNum(sketch.strokeCount, 0) : 0;

  const bbox = sketch && sketch.bbox ? sketch.bbox : null;
  const cy = bbox ? clamp(toNum(bbox.cy, 0.5), 0, 1) : 0.5;
  const bw = bbox ? clamp(toNum(bbox.w, 0.2), 0, 1) : 0.2;
  const bh = bbox ? clamp(toNum(bbox.h, 0.2), 0, 1) : 0.2;

  const tags = meta && Array.isArray(meta.tags) ? meta.tags.map((t) => String(t).toLowerCase()) : [];
  const tagSet = new Set(tags);
  const dominantColor = meta ? toStr(meta.dominantColor, "").toLowerCase() : "";

  const aSet = new Set(safeArr(actors).map((x) => toStr(x).toLowerCase()));

  // Actor priors
  if (aSet.has("sun")) addScore(scores, "sun", 2.0, "actor:sun");
  if (aSet.has("cloud")) addScore(scores, "cloud", 1.6, "actor:cloud");
  if (aSet.has("waves")) addScore(scores, "waves", 1.6, "actor:waves");
  if (aSet.has("rainbow")) addScore(scores, "rainbow", 1.9, "actor:rainbow");
  if (aSet.has("butterfly")) addScore(scores, "butterfly", 1.7, "actor:butterfly");
  if (aSet.has("hearts")) addScore(scores, "heart", 1.7, "actor:hearts");
  if (aSet.has("stars")) addScore(scores, "star", 1.4, "actor:stars");
  if (aSet.has("balloon")) addScore(scores, "balloon", 1.5, "actor:balloon");

  // Tags
  if (tagSet.has("top")) {
    addScore(scores, "sun", 0.7, "tag:top");
    addScore(scores, "cloud", 0.7, "tag:top");
    addScore(scores, "star", 0.4, "tag:top");
  }
  if (tagSet.has("bottom")) {
    addScore(scores, "waves", 0.8, "tag:bottom");
    addScore(scores, "flower", 0.4, "tag:bottom");
    addScore(scores, "tree", 0.4, "tag:bottom");
    addScore(scores, "house", 0.3, "tag:bottom");
  }
  if (tagSet.has("wide")) {
    addScore(scores, "rainbow", 0.9, "tag:wide");
    addScore(scores, "waves", 0.6, "tag:wide");
  }
  if (tagSet.has("tall")) {
    addScore(scores, "tree", 0.7, "tag:tall");
    addScore(scores, "balloon", 0.6, "tag:tall");
    addScore(scores, "house", 0.4, "tag:tall");
  }
  if (tagSet.has("centered")) {
    addScore(scores, "face", 0.7, "tag:centered");
    addScore(scores, "flower", 0.4, "tag:centered");
    addScore(scores, "house", 0.4, "tag:centered");
  }

  // Color hints (light)
  if (dominantColor.includes("yellow") || dominantColor.includes("sun") || dominantColor.includes("gold")) {
    addScore(scores, "sun", 0.7, "color:warm");
  }
  if (dominantColor.includes("blue") || dominantColor.includes("sky")) {
    addScore(scores, "cloud", 0.25, "color:sky");
    addScore(scores, "waves", 0.25, "color:sky");
  }
  if (dominantColor.includes("pink") || dominantColor.includes("red")) {
    addScore(scores, "heart", 0.35, "color:pink/red");
    addScore(scores, "flower", 0.25, "color:pink/red");
  }
  if (dominantColor.includes("green")) {
    addScore(scores, "tree", 0.35, "color:green");
    addScore(scores, "flower", 0.25, "color:green");
  }

  // Geometry hints
  if (loopRate > 0.35) {
    addScore(scores, "face", 0.6, "geo:loopRate");
    addScore(scores, "flower", 0.5, "geo:loopRate");
    addScore(scores, "sun", 0.3, "geo:loopRate");
    addScore(scores, "heart", 0.3, "geo:loopRate");
  }

  if (coverage > 0.3 && strokeCount >= 8) {
    addScore(scores, "house", 0.6, "geo:coverage+strokes");
    addScore(scores, "tree", 0.45, "geo:coverage+strokes");
    addScore(scores, "rainbow", 0.25, "geo:coverage+strokes");
  }

  if (coverage < 0.1 && strokeCount <= 4) {
    addScore(scores, "heart", 0.35, "geo:small");
    addScore(scores, "star", 0.35, "geo:small");
  }

  if (cy < 0.4) {
    addScore(scores, "sun", 0.35, "geo:top");
    addScore(scores, "cloud", 0.3, "geo:top");
    addScore(scores, "star", 0.2, "geo:top");
  }
  if (cy > 0.62) {
    addScore(scores, "waves", 0.35, "geo:bottom");
    addScore(scores, "flower", 0.25, "geo:bottom");
    addScore(scores, "house", 0.2, "geo:bottom");
  }

  const aspect = bw / Math.max(0.001, bh);
  if (aspect > 1.6) {
    addScore(scores, "rainbow", 0.6, "geo:wide");
    addScore(scores, "waves", 0.4, "geo:wide");
  }
  if (aspect < 0.7) {
    addScore(scores, "tree", 0.45, "geo:tall");
    addScore(scores, "balloon", 0.35, "geo:tall");
  }

  if (hint === "scene") {
    addScore(scores, "house", 0.35, "hint:scene");
    addScore(scores, "tree", 0.35, "hint:scene");
    addScore(scores, "waves", 0.2, "hint:scene");
    addScore(scores, "rainbow", 0.2, "hint:scene");
  } else if (hint === "symbol") {
    addScore(scores, "heart", 0.35, "hint:symbol");
    addScore(scores, "star", 0.35, "hint:symbol");
  }

  // ✅ Tier D: kid priors (gentle)
  if (kidMem) applyKidPriors(scores, kidMem);

  // Ensure all exist
  for (const s of SUBJECTS) if (!scores[s]) scores[s] = { score: 0, reasons: [] };

  const sorted = Object.entries(scores)
    .map(([k, v]) => ({ k, score: v.score, reasons: v.reasons }))
    .sort((a, b) => b.score - a.score);

  const top = sorted[0];
  const second = sorted[1];

  if (!top || top.score < 0.7) return { label: "unknown", confidence: 0.35, reason: "low-signal" };

  const confidence = confidenceFromGap(top.score, second ? second.score : 0);
  const reason = top.reasons.slice(0, 3).join(",") || "heuristic";
  return { label: top.k, confidence: Number(confidence.toFixed(2)), reason };
}

function confirmQuestionFor(label, band, name) {
  const who = name ? `${name}, ` : "";
  const Q = {
    tiny: {
      sun: `${who}is that a sun?`,
      face: `${who}is that a face?`,
      house: `${who}is that a house?`,
      flower: `${who}is that a flower?`,
      tree: `${who}is that a tree?`,
      cloud: `${who}is that a cloud?`,
      rainbow: `${who}is that a rainbow?`,
      waves: `${who}are those waves?`,
      butterfly: `${who}is that a butterfly?`,
      heart: `${who}is that a heart?`,
      star: `${who}is that a star?`,
      balloon: `${who}is that a balloon?`,
      unknown: `${who}what is it?`,
    },
    kid: {
      sun: `${who}I think it might be a sun. Am I right?`,
      face: `${who}I think it might be a face. Am I right?`,
      house: `${who}I think it might be a house. Am I right?`,
      flower: `${who}I think it might be a flower. Am I right?`,
      tree: `${who}I think it might be a tree. Am I right?`,
      cloud: `${who}I think it might be a cloud. Am I right?`,
      rainbow: `${who}I think it might be a rainbow. Am I right?`,
      waves: `${who}I think those might be waves. Am I right?`,
      butterfly: `${who}I think it might be a butterfly. Am I right?`,
      heart: `${who}I think it might be a heart. Am I right?`,
      star: `${who}I think it might be a star. Am I right?`,
      balloon: `${who}I think it might be a balloon. Am I right?`,
      unknown: `${who}tell me what it is—what did you draw?`,
    },
    bigkid: {
      sun: `${who}Looks like a sun—yes or no?`,
      face: `${who}Looks like a face—yes or no?`,
      house: `${who}Looks like a house—yes or no?`,
      flower: `${who}Looks like a flower—yes or no?`,
      tree: `${who}Looks like a tree—yes or no?`,
      cloud: `${who}Looks like a cloud—yes or no?`,
      rainbow: `${who}Looks like a rainbow—yes or no?`,
      waves: `${who}Looks like waves—yes or no?`,
      butterfly: `${who}Looks like a butterfly—yes or no?`,
      heart: `${who}Looks like a heart—yes or no?`,
      star: `${who}Looks like a star—yes or no?`,
      balloon: `${who}Looks like a balloon—yes or no?`,
      unknown: `${who}What is it actually?`,
    },
    teen: {
      sun: `${who}My guess: sun. Confirm?`,
      face: `${who}My guess: face. Confirm?`,
      house: `${who}My guess: house. Confirm?`,
      flower: `${who}My guess: flower. Confirm?`,
      tree: `${who}My guess: tree. Confirm?`,
      cloud: `${who}My guess: cloud. Confirm?`,
      rainbow: `${who}My guess: rainbow. Confirm?`,
      waves: `${who}My guess: waves. Confirm?`,
      butterfly: `${who}My guess: butterfly. Confirm?`,
      heart: `${who}My guess: heart. Confirm?`,
      star: `${who}My guess: star. Confirm?`,
      balloon: `${who}My guess: balloon. Confirm?`,
      unknown: `${who}What did you draw?`,
    },
  };
  const bandMap = Q[band] || Q.kid;
  return bandMap[label] || bandMap.unknown;
}

/* ============================================================
   ✅ Story building blocks
   ============================================================ */

const OPENERS = {
  tiny: ["Hi {name}! Look—your drawing is waking up.", "Hello {name}! Your picture wants to play.", "Hey {name}! Let’s make gentle magic."],
  kid: ["Hi {name}! Your drawing is coming alive.", "Hey {name}! Let’s turn your picture into a little story.", "Hello {name}! Ready for magic from your drawing?"],
  bigkid: ["Hey {name}—nice work. Let’s build a story from your drawing.", "Hi {name}. Your drawing has clues. Let’s follow them.", "Hey {name}! Let’s give your drawing a mission."],
  teen: ["Hey {name}. Let’s turn your drawing into a short scene.", "Hi {name}. Your drawing has a vibe—let’s write it.", "Hey {name}. Let’s make this drawing feel real."],
};

const THEME_LINES = {
  kindness: [
    "Kindness is small and strong—like helping, sharing, or listening.",
    "Kindness is noticing someone and making them feel safe.",
    "Kindness can be a tiny action that changes a whole day.",
  ],
  bravery: ["Bravery can be quiet—one small step even when you feel unsure.", "Bravery is trying again, even after a mistake.", "Bravery is asking for help when you need it."],
  calm: ["Calm starts in your breath—slow in, slow out.", "Calm is your body feeling safe and steady.", "Calm is choosing one easy thing to do next."],
  confidence: ["Confidence is practicing—little by little.", "Confidence is remembering what you can already do.", "Confidence grows when you keep showing up."],
  curiosity: ["Curiosity is asking questions and exploring safely.", "Curiosity is noticing details and wondering what they mean.", "Curiosity is saying: ‘Let’s find out.’"],
  friendship: ["Friendship is sharing, listening, and being kind together.", "Friendship is making space for someone else’s feelings.", "Friendship is being a good teammate."],
};

const ENDINGS = {
  tiny: ["The end. High-five your drawing!", "The end. Your picture did great!", "The end. You made magic!"],
  kid: ["The end. Want to draw what happens next?", "The end. What should our character do tomorrow?", "The end. Your drawing can have another adventure!"],
  bigkid: ["The end. If you drew one more thing, what would it be?", "The end. What lesson did your drawing teach today?", "The end. Want to try a new version with different colors?"],
  teen: ["The end. Want a sequel scene?", "The end. What twist would you add?", "The end. Ready to level it up?"],
};

function buildTitle(rnd, { theme, sceneId, vibe, actors, subjectLabel }) {
  const base = ["The {theme} Adventure", "{theme}: A Little World", "A {theme} Day", "The {theme} Quest", "{theme} in Motion"];

  const flavor = [];
  if (vibe === "mystery") flavor.push("Mystery");
  if (vibe === "bright") flavor.push("Sunny");
  if (vibe === "silly") flavor.push("Silly");
  if (vibe === "hero") flavor.push("Hero");

  if (subjectLabel && subjectLabel !== "unknown") {
    flavor.push(subjectLabel.charAt(0).toUpperCase() + subjectLabel.slice(1));
  }

  if (actors.includes("butterfly")) flavor.push("Butterfly");
  if (actors.includes("ladybug")) flavor.push("Ladybug");
  if (actors.includes("hearts")) flavor.push("Hearts");
  if (actors.includes("sparkles")) flavor.push("Sparkles");
  if (actors.includes("rainbow")) flavor.push("Rainbow");

  const t = pick(rnd, base, "My Drawing");
  const tag = flavor.length ? ` • ${pick(rnd, flavor, "")}` : "";
  const sid = sceneId ? ` #${String(sceneId).slice(0, 8)}` : "";

  return t.replaceAll("{theme}", theme) + tag + sid;
}

function subjectFlavorLines(subjectLabel, rnd) {
  const s = subjectLabel || "unknown";
  const map = {
    sun: ["The sun feels warm and friendly—like a bright helper.", "The sun looks brave today—like it’s cheering you on.", "The sun glows like a spotlight on your story."],
    face: ["This face looks like it has a feeling. What feeling is it?", "A face can tell a story—eyes, mouth, and mood.", "This face looks like it wants to say something kind."],
    house: ["A house is a safe place. Who lives inside?", "This house feels like home—cozy and calm.", "A house can be a base for an adventure."],
    flower: ["A flower grows with patience—little by little.", "This flower looks proud. What should we name it?", "A flower can be a gift of kindness."],
    tree: ["A tree stands strong and steady—like calm bravery.", "This tree looks like it protects the scene.", "A tree can hold secrets in its leaves."],
    cloud: ["A cloud drifts slowly—soft and safe.", "This cloud looks like it’s carrying a gentle idea.", "A cloud can be a quiet friend in the sky."],
    rainbow: ["A rainbow feels like hope after a storm.", "This rainbow looks like a bridge to a new place.", "A rainbow can be a promise: keep going."],
    waves: ["Waves move in a rhythm—like breathing in and out.", "These waves look calm. What do they sound like?", "Waves can carry a boat to a new adventure."],
    butterfly: ["A butterfly is a tiny hero—light, brave, and free.", "This butterfly looks like it’s choosing a new path.", "A butterfly can be a happy idea in motion."],
    heart: ["A heart means feelings are welcome here.", "This heart looks kind. Who is it for?", "A heart can be brave: it keeps loving."],
    star: ["A star can be a guide when it’s dark.", "This star looks like a wish you can protect.", "A star can be a little light that helps you choose."],
    balloon: ["A balloon rises up—like a brave thought floating higher.", "This balloon looks like it’s carrying a message.", "A balloon can be a tiny adventure in the sky."],
    unknown: ["Your drawing is special—tell me what it is.", "I’m not sure what it is yet—help me learn it.", "You’re the artist—what did you draw?"],
  };
  return pick(rnd, map[s] || map.unknown, "");
}

function buildStory(rnd, { name, theme, mode, vibe, band, actors, meta, sketch, subject, confirmedSubjectLabel }) {
  const opener = pick(rnd, OPENERS[band], OPENERS.kid[0]).replaceAll("{name}", name);

  const themeKey = THEME_LINES[theme] ? theme : THEME_LINES[mode] ? mode : "kindness";
  const themeLine = pick(rnd, THEME_LINES[themeKey], "You can do one small brave thing.");

  const actorLinePool = [];
  if (actors.includes("butterfly")) actorLinePool.push("A butterfly flutters by, like a happy idea.");
  if (actors.includes("ladybug")) actorLinePool.push("A tiny ladybug appears and bounces—hello, new friend!");
  if (actors.includes("hearts")) actorLinePool.push("Hearts float up, because feelings are welcome here.");
  if (actors.includes("sparkles")) actorLinePool.push("Sparkles twinkle around your drawing like gentle stars.");
  if (actors.includes("rainbow")) actorLinePool.push("A rainbow arcs over the scene like a promise.");
  if (actors.includes("sun")) actorLinePool.push("A warm sun shows up—like a friendly spotlight.");
  if (actors.includes("cloud")) actorLinePool.push("A soft cloud drifts by, slow and calm.");
  if (actors.includes("waves")) actorLinePool.push("Waves move gently—like a quiet rhythm.");
  if (actors.includes("balloon")) actorLinePool.push("A balloon rises up, carrying a brave thought.");
  const actorLine = actorLinePool.length ? pick(rnd, actorLinePool, "") : "";

  const vibeLine = pick(
    rnd,
    [
      vibe === "mystery" ? "Something secret is hiding in your picture… can you spot it?" : null,
      vibe === "bright" ? "Your colors feel bright and brave today." : null,
      vibe === "silly" ? "Your drawing feels silly—in the best way." : null,
      vibe === "hero" ? "Your drawing feels like a hero getting ready for a mission." : null,
      vibe === "soft" ? "Everything feels gentle and safe in this little world." : null,
    ].filter(Boolean),
    ""
  );

  const details = [];
  if (meta && typeof meta === "object") {
    const dominantColor = toStr(meta.dominantColor || "", "").toLowerCase();
    const complexity = toStr(meta.complexity || "", "").toLowerCase();
    const tags = Array.isArray(meta.tags) ? meta.tags.map((t) => String(t)) : [];

    if (dominantColor) details.push(`I notice a ${dominantColor} feeling in your drawing.`);
    if (complexity === "simple") details.push("It’s simple and strong—like a clear idea.");
    if (complexity === "medium") details.push("It has some detail—like a story starting to form.");
    if (complexity === "complex") details.push("So many details—your imagination is building a whole world.");

    if (tags.includes("centered")) details.push("It sits right in the middle—like the main character.");
    if (tags.includes("top")) details.push("I see action up high—like something in the sky.");
    if (tags.includes("bottom")) details.push("I see action down low—like ground or water.");
    if (tags.includes("wide")) details.push("It stretches wide—like a path, a rainbow, or a horizon.");
    if (tags.includes("tall")) details.push("It reaches tall—like a tower, a tree, or a balloon going up.");
    if (tags.includes("big")) details.push("It fills the space—big imagination energy.");
    if (tags.includes("tiny")) details.push("It’s small and focused—like a secret symbol.");
  }

  const obs = [];
  if (sketch && typeof sketch === "object") {
    const hint = toStr(sketch.subjectHint || "", "");
    const cov = clamp(toNum(sketch.coverage, 0), 0, 1);
    const lr = clamp(toNum(sketch.loopRate, 0), 0, 1);
    const sc = toNum(sketch.strokeCount, 0);

    if (hint === "scene") obs.push("It feels like a whole scene—like a little world.");
    if (hint === "object") obs.push("It feels like one main thing—like a special object.");
    if (hint === "symbol") obs.push("It feels like a small symbol—simple and powerful.");

    if (cov > 0.35) obs.push("Your drawing fills the space—big imagination energy.");
    if (cov < 0.1) obs.push("It’s small and focused—like a secret idea.");

    if (lr > 0.35) obs.push("I notice some closed shapes—like circles or hearts.");
    if (sc >= 10) obs.push("There are lots of strokes—like you were building details on purpose.");
    if (sc > 0 && sc <= 3) obs.push("Just a few strokes—clean and confident.");
  }

  const detailsLine = details.length ? pick(rnd, details, "") : "";
  const obsLine = obs.length ? pick(rnd, obs, "") : "";

  const locked = cleanSubjectLabel(confirmedSubjectLabel);
  const isLocked = locked && locked !== "unknown";

  const subjectForText = isLocked ? locked : subject?.label || "unknown";
  const subjectFlavor = subjectFlavorLines(subjectForText, rnd);

  const confirmLine = isLocked
    ? `Locked in: it’s a ${locked}. Nice choice.`
    : `${confirmQuestionFor(subject?.label || "unknown", band, name)} (Confidence: ${Math.round((subject?.confidence || 0.35) * 100)}%)`;

  const actionPool = {
    tiny: ["Take one slow breath. Now point to your favorite part.", "Can you give your drawing a name?", "What sound would your drawing make?"],
    kid: ["Take one slow breath in… and out… Now: what should it do next?", "If it had a superpower, what would it be?", "What happens next in your story—one small step?"],
    bigkid: ["What does it want today?", "What problem shows up—and how does it solve it?", "What’s the lesson of this drawing?"],
    teen: ["What’s the goal of this scene?", "What’s the obstacle—and what’s the choice?", "What’s the twist at the end?"],
  };

  const subjectActionPool = {
    sun: ["Where should the sun shine first?", "Who needs sunshine today?", "What does the sun help grow?"],
    face: ["What feeling is this face showing?", "What kind words should this face say?", "What does this face need right now?"],
    house: ["Who lives in the house?", "What room is your favorite?", "What safety rule does the house follow?"],
    flower: ["What should the flower be named?", "Who will the flower help today?", "What does the flower need to grow?"],
    tree: ["What does the tree protect?", "What lives in the tree?", "What season is it for this tree?"],
    cloud: ["What shape is the cloud?", "Where is the cloud going?", "Is it a calm cloud or a silly cloud?"],
    rainbow: ["Where does the rainbow lead?", "What two places does it connect?", "What promise does the rainbow make?"],
    waves: ["What do the waves sound like?", "Is the water calm or brave?", "What floats on the waves?"],
    butterfly: ["Where will the butterfly land?", "What does the butterfly discover?", "What brave change does it make?"],
    heart: ["Who is this heart for?", "What kind act will the heart do?", "How does the heart stay brave?"],
    star: ["What wish does the star guard?", "Where does the star guide us?", "What does the star shine on?"],
    balloon: ["What is the balloon carrying?", "Where is it floating to?", "Who will catch the balloon?"],
  };

  const action = isLocked
    ? pick(rnd, subjectActionPool[locked] || actionPool[band], actionPool.kid[0])
    : pick(rnd, actionPool[band], actionPool.kid[0]);

  const ending = pick(rnd, ENDINGS[band], ENDINGS.kid[0]);

  const lines = [
    opener,
    actorLine,
    vibeLine,
    detailsLine,
    obsLine,
    confirmLine,
    subjectFlavor,
    `Today’s theme is ${theme}. ${themeLine}`,
    action,
    ending,
  ].filter((x) => x && String(x).trim().length);

  return lines.join(" ");
}

function buildBeats(rnd, { name, band, subject, confirmedSubjectLabel }) {
  const locked = cleanSubjectLabel(confirmedSubjectLabel);
  const isLocked = locked && locked !== "unknown";

  if (isLocked) {
    return [
      `Locked: ${locked}. Nice!`,
      pick(rnd, ["What is your favorite part of it?", "What feeling does it bring?", "What is it doing right now?"], "What is it doing?"),
      pick(rnd, ["What happens next?", "What should it do next?", "How does the story continue?"], "What happens next?"),
    ];
  }

  const s = subject && subject.label && subject.label !== "unknown" ? subject.label : null;

  const beat1 = s
    ? pick(rnd, [`Okay ${name}… is it a ${s}?`, `Tell me, ${name}… did you draw a ${s}?`, `Quick check, ${name}… is that a ${s}?`], `Okay ${name}… what is it?`)
    : pick(rnd, [`Okay ${name}… what is your drawing?`, `Tell me, ${name}… what do you see first?`, `Alright ${name}… what should we call this?`], `Okay ${name}… what is it?`);

  const beat2 = pick(rnd, ["How does it feel—happy, calm, or brave?", "What is it trying to do right now?", "If it could move, where would it go?"], "How does it feel?");

  const beat3 = pick(
    rnd,
    band === "tiny" ? ["Tap your favorite part!", "Show me the best part!", "Point to your favorite shape!"] : ["What happens next in the story?", "What should it do next?", "How does the story end?"],
    "What happens next?"
  );

  return [beat1, beat2, beat3];
}

/* ============================================================
   ✅ Generator used by both endpoints
   ============================================================ */

function generateStoryOutput(input, { confirmedSubjectLabel } = {}) {
  const name = toStr(input.name, "friend").slice(0, 24);
  const age = clamp(toNum(input.age, 6), 2, 14);

  const mode = cleanMode(input.mode);
  const vibe = cleanVibe(input.vibe);
  const theme = cleanTheme(input.theme);

  const sceneId = toStr(input.sceneId, "");
  const seed = toStr(input.seed, "");

  const actors = summarizeActors(input.actors);

  const meta = input.meta && typeof input.meta === "object" ? input.meta : undefined;
  const sketch = input.sketch && typeof input.sketch === "object" ? input.sketch : undefined;

  // ✅ Tier D/E: kid memory
  const { key: kidKey, mem: kidMem } = getKidMem(name, age);

  const subject = guessSubject({ sketch, meta, actors, kidMem });

  const locked = cleanSubjectLabel(confirmedSubjectLabel || "");
  const isLocked = locked && locked !== "unknown";

  // Deterministic signature (includes kidKey, and also a compact snapshot of kid prior top subject)
  const priorTop = topN(kidMem.subjects, 1)[0]?.k || "";
  const priorTopCount = toNum(kidMem.subjects?.[priorTop], 0);

  const signature = [
    isLocked ? "v5_confirm" : "v5_guess",
    kidKey,
    seed || "",
    sceneId || "",
    theme,
    mode,
    vibe,
    actors.join(","),
    name,
    String(age),
    subject.label,
    String(subject.confidence),
    locked,
    priorTop,
    String(priorTopCount),
    sketch ? toStr(sketch.subjectHint, "") : "",
    sketch ? String(toNum(sketch.coverage, 0)) : "",
    sketch ? String(toNum(sketch.loopRate, 0)) : "",
    sketch ? String(toNum(sketch.strokeCount, 0)) : "",
  ].join("|");

  const rnd = mulberry32(hash32(signature));
  const band = ageBand(age);

  const title = buildTitle(rnd, {
    theme,
    sceneId,
    vibe,
    actors,
    subjectLabel: isLocked ? locked : subject.label,
  });

  const story = buildStory(rnd, {
    name,
    theme,
    mode,
    vibe,
    band,
    actors,
    meta,
    sketch,
    subject,
    confirmedSubjectLabel: isLocked ? locked : "",
  });

  const beats = buildBeats(rnd, { name, band, subject, confirmedSubjectLabel: isLocked ? locked : "" });

  return {
    title,
    story,
    beats,

    // Tier B/C fields
    subjectLabel: subject.label,
    subjectConfidence: subject.confidence,
    subjectReason: subject.reason,

    // Tier C lock field (echo back)
    confirmedSubjectLabel: isLocked ? locked : undefined,

    // Tier D/E: include kidKey + lightweight profile snapshot
    kidKey,
    profile: {
      topSubjects: topN(kidMem.subjects, 3),
      topThemes: topN(kidMem.themes, 3),
      topVibes: topN(kidMem.vibes, 3),
      topActors: topN(kidMem.actors, 3),
      lastConfirmed: kidMem.lastConfirmed || null,
    },

    age,
    mode,
    theme,
    vibe,
    sceneId: sceneId || undefined,
    actors,
  };
}

/* ============================================================
   ✅ Tier D/E: Memory updates on confirm (and preference tracking)
   ============================================================ */

function updateKidMemoryOnConfirm({ name, age, theme, vibe, actors, confirmedLabel }) {
  const { mem } = getKidMem(name, age);

  mem.updatedAt = Date.now();

  if (confirmedLabel && confirmedLabel !== "unknown") {
    incCounter(mem.subjects, confirmedLabel, 1);
    mem.lastConfirmed = { label: confirmedLabel, at: Date.now() };
  }

  if (theme) incCounter(mem.themes, theme, 1);
  if (vibe) incCounter(mem.vibes, vibe, 1);

  for (const a of safeArr(actors)) {
    const aa = toStr(a, "").toLowerCase();
    if (aa) incCounter(mem.actors, aa, 1);
  }

  saveMemoryDebounced();
}

function withClipBridgeFields(response) {
  const output = response && response.output && typeof response.output === "object" ? response.output : null;
  const animationPlan =
    output && output.animationPlan && typeof output.animationPlan === "object"
      ? output.animationPlan
      : null;
  const clip = animationPlan && animationPlan.clip && typeof animationPlan.clip === "object" ? animationPlan.clip : null;
  if (!output || !animationPlan || !clip) return response;
  return {
    ...response,
    output: {
      ...output,
      animationPlan: {
        ...animationPlan,
        clipUrl:
          typeof animationPlan.clipUrl === "string" && animationPlan.clipUrl
            ? animationPlan.clipUrl
            : clip.clipUrl,
        posterUrl:
          typeof animationPlan.posterUrl === "string" && animationPlan.posterUrl
            ? animationPlan.posterUrl
            : clip.posterUrl,
        durationSec:
          typeof animationPlan.durationSec === "number" && Number.isFinite(animationPlan.durationSec)
            ? animationPlan.durationSec
            : clip.durationSec,
      },
    },
  };
}

function mergeProviderReasoning(response, extraReasoning, extraSafetyNote) {
  const output = response && response.output && typeof response.output === "object" ? response.output : {};
  const safety = response && response.safety && typeof response.safety === "object" ? response.safety : {};
  const notes = safeArr(safety.notes);
  return {
    ...response,
    output: {
      ...output,
      engineReasoning: {
        ...(output.engineReasoning && typeof output.engineReasoning === "object" ? output.engineReasoning : {}),
        ...(extraReasoning || {}),
      },
    },
    safety: {
      moderated: safety.moderated !== false,
      safeForKids: safety.safeForKids !== false,
      ...safety,
      notes: extraSafetyNote ? uniqStrings([extraSafetyNote, ...notes], 6) : notes,
    },
  };
}

async function callExternalMagicProvider(input, options = {}) {
  if (!MAGIC_PROVIDER_URL) return null;
  const baseUrl = toStr(options.baseUrl, "").trim().replace(/\/+$/, "");
  if (baseUrl && MAGIC_PROVIDER_URL.toLowerCase() === baseUrl.toLowerCase()) {
    return {
      ok: false,
      status: 0,
      error: "provider_loop_blocked",
    };
  }

  try {
    const parsedProviderUrl = new URL(MAGIC_PROVIDER_URL);
    const localProviderHostnames = new Set(["127.0.0.1", "localhost", "0.0.0.0"]);
    if (localProviderHostnames.has(parsedProviderUrl.hostname)) {
      const providerPayload = buildPhase3ProviderPayload(input);
      const localBody = await generateLocalProviderResponse(providerPayload, MAGIC_PROVIDER_URL);
      return localBody
        ? {
            ok: true,
            status: 200,
            body: localBody,
          }
        : {
            ok: false,
            status: 422,
            body: {
              error: "provider_local_generation_failed",
              message: "Local provider engine could not generate output.",
            },
          };
    }
  } catch (_error) {}

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MAGIC_PROVIDER_TIMEOUT_MS);
  try {
    const providerPayload = buildPhase3ProviderPayload(input);
    const headers = {
      "content-type": "application/json",
    };
    if (MAGIC_PROVIDER_API_KEY) {
      headers.authorization = `Bearer ${MAGIC_PROVIDER_API_KEY}`;
    }
    const res = await fetch(`${MAGIC_PROVIDER_URL}/v1/animate`, {
      method: "POST",
      headers,
      body: JSON.stringify(providerPayload),
      signal: controller.signal,
    });
    const body = await res.json().catch(() => null);
    return {
      ok: res.ok,
      status: res.status,
      body,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: String(error && error.message ? error.message : error),
    };
  } finally {
    clearTimeout(timer);
  }
}

function providerResponseHasGeneratedClip(body) {
  const output = body && body.output && typeof body.output === "object" ? body.output : body;
  const animationPlan =
    output && output.animationPlan && typeof output.animationPlan === "object"
      ? output.animationPlan
      : null;
  const clip =
    animationPlan && animationPlan.clip && typeof animationPlan.clip === "object"
      ? animationPlan.clip
      : null;
  const clipFrameUrls =
    Array.isArray(clip?.frameUrls) && clip.frameUrls.some((value) => typeof value === "string" && value.trim());
  return Boolean(
    (animationPlan &&
      ((animationPlan.engine === "generated_clip" &&
        ((typeof animationPlan.clipUrl === "string" && animationPlan.clipUrl) ||
          (typeof clip?.clipUrl === "string" && clip.clipUrl) ||
          clipFrameUrls)) ||
        (typeof animationPlan.clipUrl === "string" && animationPlan.clipUrl))) ||
      (typeof output?.clipUrl === "string" && output.clipUrl) ||
      (typeof output?.video_url === "string" && output.video_url) ||
      (typeof output?.videoUrl === "string" && output.videoUrl) ||
      (typeof output?.result?.clipUrl === "string" && output.result.clipUrl) ||
      (typeof output?.result?.video_url === "string" && output.result.video_url) ||
      (typeof output?.result?.videoUrl === "string" && output.result.videoUrl)
  );
}

function buildProviderClipCandidate(body) {
  const output = body && body.output && typeof body.output === "object" ? body.output : body;
  const result = output && output.result && typeof output.result === "object" ? output.result : null;
  const animationPlan =
    output && output.animationPlan && typeof output.animationPlan === "object"
      ? output.animationPlan
      : result && result.animationPlan && typeof result.animationPlan === "object"
        ? result.animationPlan
        : null;
  const clip =
    animationPlan && animationPlan.clip && typeof animationPlan.clip === "object"
      ? animationPlan.clip
      : result && result.clip && typeof result.clip === "object"
        ? result.clip
        : null;

  const clipUrl =
    (typeof clip?.clipUrl === "string" && clip.clipUrl) ||
    (typeof animationPlan?.clipUrl === "string" && animationPlan.clipUrl) ||
    (typeof output?.clipUrl === "string" && output.clipUrl) ||
    (typeof output?.video_url === "string" && output.video_url) ||
    (typeof output?.videoUrl === "string" && output.videoUrl) ||
    (typeof result?.clipUrl === "string" && result.clipUrl) ||
    (typeof result?.video_url === "string" && result.video_url) ||
    (typeof result?.videoUrl === "string" && result.videoUrl) ||
    "";

  const posterUrl =
    (typeof clip?.posterUrl === "string" && clip.posterUrl) ||
    (typeof animationPlan?.posterUrl === "string" && animationPlan.posterUrl) ||
    (typeof output?.posterUrl === "string" && output.posterUrl) ||
    (typeof output?.poster_url === "string" && output.poster_url) ||
    (typeof result?.posterUrl === "string" && result.posterUrl) ||
    (typeof result?.poster_url === "string" && result.poster_url) ||
    undefined;

  const durationSecRaw =
    clip?.durationSec ??
    animationPlan?.durationSec ??
    output?.durationSec ??
    output?.duration ??
    result?.durationSec ??
    result?.duration;
  const durationSec = Number.isFinite(Number(durationSecRaw))
    ? Number(durationSecRaw)
    : 4;

  const mimeType =
    (typeof clip?.mimeType === "string" && clip.mimeType) ||
    (typeof output?.mimeType === "string" && output.mimeType) ||
    (typeof output?.mime_type === "string" && output.mime_type) ||
    (typeof result?.mimeType === "string" && result.mimeType) ||
    "video/mp4";

  const audioMode =
    (typeof clip?.audioMode === "string" && clip.audioMode) ||
    (typeof output?.audioMode === "string" && output.audioMode) ||
    (typeof result?.audioMode === "string" && result.audioMode) ||
    "music_only";

  const frameUrls = Array.isArray(clip?.frameUrls)
    ? clip.frameUrls.filter((value) => typeof value === "string" && value.trim())
    : Array.isArray(output?.frame_urls)
      ? output.frame_urls.filter((value) => typeof value === "string" && value.trim())
      : Array.isArray(output?.frameUrls)
        ? output.frameUrls.filter((value) => typeof value === "string" && value.trim())
        : Array.isArray(result?.frame_urls)
          ? result.frame_urls.filter((value) => typeof value === "string" && value.trim())
          : Array.isArray(result?.frameUrls)
            ? result.frameUrls.filter((value) => typeof value === "string" && value.trim())
            : undefined;

  const frameDurationRaw =
    clip?.frameDurationMs ??
    output?.frame_duration_ms ??
    output?.frameDurationMs ??
    result?.frame_duration_ms ??
    result?.frameDurationMs;
  const frameDurationMs = Number.isFinite(Number(frameDurationRaw))
    ? Number(frameDurationRaw)
    : undefined;

  const resolvedClipUrl = clipUrl || (Array.isArray(frameUrls) && frameUrls.length ? frameUrls[0] : "");

  return resolvedClipUrl
    ? {
        clipUrl: resolvedClipUrl,
        posterUrl,
        durationSec,
        mimeType,
        audioMode,
        frameUrls,
        frameDurationMs,
      }
    : null;
}

function rewriteProviderMediaUrl(value, baseUrl) {
  const raw = toStr(value, "").trim();
  const publicBaseUrl = toStr(baseUrl, "").trim().replace(/\/+$/, "");
  if (!raw || !publicBaseUrl) return raw;
  try {
    const parsed = new URL(raw);
    const providerHost = MAGIC_PROVIDER_URL ? new URL(MAGIC_PROVIDER_URL).host : "";
    const hostLooksLocal =
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "localhost" ||
      parsed.hostname === "0.0.0.0";
    const isProviderGeneratedMedia =
      /\/generated-media\//i.test(parsed.pathname) &&
      (hostLooksLocal || (providerHost && parsed.host === providerHost));
    if (!isProviderGeneratedMedia) return raw;
    const fileName = path.basename(parsed.pathname || "");
    if (!fileName) return raw;
    return `${publicBaseUrl}/provider-generated-media/${encodeURIComponent(fileName)}`;
  } catch (_error) {
    return raw;
  }
}

function normalizeProviderGeneratedOutput(subjectLabel, body, input, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const normalizedInput = withForcedSubjectInput(input, subject);
  const clip = buildProviderClipCandidate(body);
  if (!clip) return null;
  const publicBaseUrl = toStr(options.baseUrl, "").trim().replace(/\/+$/, "");
  const bridgedClip = {
    ...clip,
    clipUrl: rewriteProviderMediaUrl(clip.clipUrl, publicBaseUrl),
    posterUrl: clip.posterUrl ? rewriteProviderMediaUrl(clip.posterUrl, publicBaseUrl) : undefined,
    frameUrls: Array.isArray(clip.frameUrls)
      ? clip.frameUrls.map((url) => rewriteProviderMediaUrl(url, publicBaseUrl))
      : undefined,
  };

  const localShape =
    subject === "rainbow"
      ? buildRainbowAiStoryWorld(buildRainbowAiRecognition(normalizedInput), normalizedInput?.kid?.name)
      : null;
  const localOutput =
    !localShape
      ? buildAnimateOutput(normalizedInput, options)?.output || {}
      : null;

  const title =
    (typeof body?.title === "string" && body.title) ||
    (typeof body?.output?.title === "string" && body.output.title) ||
    (typeof body?.result?.title === "string" && body.result.title) ||
    (localShape ? localShape.story.title : localOutput?.title) ||
    `${subject.charAt(0).toUpperCase()}${subject.slice(1)} Story`;

  const story =
    (typeof body?.story === "string" && body.story) ||
    (typeof body?.output?.story === "string" && body.output.story) ||
    (typeof body?.result?.story === "string" && body.result.story) ||
    (localShape ? localShape.story.story : localOutput?.story) ||
    "";

  const beats = Array.isArray(body?.beats)
    ? body.beats
    : Array.isArray(body?.output?.beats)
      ? body.output.beats
      : Array.isArray(body?.result?.beats)
        ? body.result.beats
        : localShape
          ? localShape.story.beats
          : safeArr(localOutput?.beats);

  const recognizedObjects =
    Array.isArray(body?.recognizedObjects)
      ? body.recognizedObjects
      :
    Array.isArray(body?.output?.recognizedObjects)
      ? body.output.recognizedObjects
      : Array.isArray(body?.result?.recognizedObjects)
        ? body.result.recognizedObjects
        : localShape
          ? localShape.recognizedObjects
          : safeArr(localOutput?.recognizedObjects);

  const recognizedSubjects = normalizeAnimateSubjects([
    subject,
    ...safeArr(body?.recognizedSubjects),
    ...safeArr(body?.output?.recognizedSubjects),
    ...safeArr(body?.result?.recognizedSubjects),
    ...safeArr(localShape ? localShape.recognizedSubjects : localOutput?.recognizedSubjects),
  ], subject);

  const storyWorld =
    body?.storyWorld ||
    body?.output?.storyWorld ||
    body?.result?.storyWorld ||
    (localShape ? localShape.storyWorld : localOutput?.storyWorld);

  const sceneCompletion =
    body?.sceneCompletion ||
    body?.output?.sceneCompletion ||
    body?.result?.sceneCompletion ||
    (localShape ? localShape.sceneCompletion : localOutput?.sceneCompletion);

  const motionStyle =
    (localShape ? localShape.motionStyle : localOutput?.motionStyle) || "gentle";
  const sceneFrames = buildSemanticFramesForAnimate(
    subject,
    sceneCompletion || { elements: [] },
    {
      title,
      intro:
        body?.intro ||
        body?.output?.intro ||
        body?.result?.intro ||
        (localShape ? localShape.story.intro : localOutput?.intro) ||
        "",
      openingLine:
        body?.openingLine ||
        body?.output?.openingLine ||
        body?.result?.openingLine ||
        (localShape ? localShape.story.openingLine : localOutput?.openingLine) ||
        "",
      prompt:
        body?.prompt ||
        body?.output?.prompt ||
        body?.result?.prompt ||
        (localShape ? localShape.story.prompt : localOutput?.prompt) ||
        "",
      story,
      beats: safeArr(beats),
      emotionHint:
        body?.emotionHint ||
        body?.output?.emotionHint ||
        body?.result?.emotionHint ||
        (localShape ? localShape.story.emotionHint : localOutput?.emotionHint),
      emotionQuestion:
        body?.emotionQuestion ||
        body?.output?.emotionQuestion ||
        body?.result?.emotionQuestion ||
        (localShape ? localShape.story.emotionQuestion : localOutput?.emotionQuestion),
    },
    motionStyle
  );

  return {
    version: "2026-04-26",
    requestId: toStr(input?.requestId, ""),
    output: {
      title,
      story,
      beats: safeArr(beats),
      subjectLabel: subject,
      recognizedSubjects,
      recognizedObjects,
      storyWorld,
      mood: localShape ? localShape.mood : localOutput?.mood,
      theme: localShape ? localShape.theme : localOutput?.theme,
      motionStyle,
      intro:
        body?.intro ||
        body?.output?.intro ||
        body?.result?.intro ||
        (localShape ? localShape.story.intro : localOutput?.intro),
      openingLine:
        body?.openingLine ||
        body?.output?.openingLine ||
        body?.result?.openingLine ||
        (localShape ? localShape.story.openingLine : localOutput?.openingLine),
      prompt:
        body?.prompt ||
        body?.output?.prompt ||
        body?.result?.prompt ||
        (localShape ? localShape.story.prompt : localOutput?.prompt),
      emotionHint:
        body?.emotionHint ||
        body?.output?.emotionHint ||
        body?.result?.emotionHint ||
        (localShape ? localShape.story.emotionHint : localOutput?.emotionHint),
      emotionQuestion:
        body?.emotionQuestion ||
        body?.output?.emotionQuestion ||
        body?.result?.emotionQuestion ||
        (localShape ? localShape.story.emotionQuestion : localOutput?.emotionQuestion),
      sceneCompletion,
      animationPlan: {
        engine: "generated_clip",
        visualApproach: "generated_clip_child_led",
        clipUrl: bridgedClip.clipUrl,
        posterUrl: bridgedClip.posterUrl,
        durationSec: bridgedClip.durationSec,
        clip: bridgedClip,
        sceneFrames,
      },
    },
    safety: {
      moderated: true,
      safeForKids: true,
      notes: ["External generation provider returned a generated clip normalized into Yimma's contract."],
      sensoryNotes: ["child drawing remains central"],
      engineCase: `${subject}_provider_job_v1`,
    },
  };
}

function buildProviderDebugInfo(providerResult, output) {
  const engineReasoning =
    output &&
    output.output &&
    output.output.engineReasoning &&
    typeof output.output.engineReasoning === "object"
      ? output.output.engineReasoning
      : {};
  const providerUrl =
    typeof engineReasoning.providerUrl === "string" && engineReasoning.providerUrl
      ? engineReasoning.providerUrl
      : MAGIC_PROVIDER_URL || null;
  return {
    providerConfigured: Boolean(providerUrl),
    providerUrl,
    branch:
      typeof engineReasoning.phase === "string"
        ? engineReasoning.phase
        : providerResult && providerResult.ok
          ? "provider_response_non_clip"
          : "local_fallback",
    providerStatus:
      typeof engineReasoning.providerStatus === "string"
        ? engineReasoning.providerStatus
        : providerResult && providerResult.error
          ? providerResult.error
          : providerResult && typeof providerResult.status === "number"
            ? `status_${providerResult.status}`
            : "unknown",
    engineCase:
      typeof engineReasoning.engineCase === "string"
        ? engineReasoning.engineCase
        : null,
  };
}

function safeFileToken(value, fallback = "item") {
  const normalized = String(value || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || fallback;
}

function normalizeStrokePoints(pathPoints) {
  return safeArr(pathPoints)
    .map((pair) =>
      Array.isArray(pair) && pair.length >= 2
        ? [toNum(pair[0], 0), toNum(pair[1], 0)]
        : null
    )
    .filter(Boolean);
}

function getDrawingBounds(strokes) {
  const pts = [];
  for (const stroke of safeArr(strokes)) {
    pts.push(...normalizeStrokePoints(stroke && stroke.path));
  }
  if (!pts.length) {
    return { minX: 0.1, minY: 0.1, maxX: 0.9, maxY: 0.7, width: 0.8, height: 0.6 };
  }
  const xs = pts.map((point) => point[0]);
  const ys = pts.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(0.001, maxX - minX),
    height: Math.max(0.001, maxY - minY),
  };
}

function mapNormalizedPoint(point, bounds, width, height, framePadding) {
  const x = toNum(point[0], 0);
  const y = toNum(point[1], 0);
  const relativeX = (x - bounds.minX) / bounds.width;
  const relativeY = (y - bounds.minY) / bounds.height;
  const drawWidth = width - framePadding * 2;
  const drawHeight = height * 0.48;
  const baseX = framePadding + clamp(relativeX, 0, 1) * drawWidth;
  const baseY = framePadding + 70 + clamp(relativeY, 0, 1) * drawHeight;
  return [baseX, baseY];
}

function buildSvgPathFromPoints(points) {
  if (!points.length) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point[0].toFixed(2)} ${point[1].toFixed(2)}`)
    .join(" ");
}

function escapeXml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildRainbowFrameSvg(strokes, options = {}) {
  const frameIndex = toNum(options.frameIndex, 0);
  const totalFrames = Math.max(1, toNum(options.totalFrames, 28));
  const width = Math.max(320, toNum(options.width, 720));
  const height = Math.max(480, toNum(options.height, 1280));
  const progress = totalFrames <= 1 ? 1 : frameIndex / (totalFrames - 1);
  const padding = 56;
  const bounds = getDrawingBounds(strokes);
  const skyProgress = clamp(progress / 0.16, 0, 1);
  const rainProgress = clamp((0.22 - progress) / 0.22, 0, 1);
  const rainbowProgress = clamp((progress - 0.04) / 0.26, 0, 1);
  const sunProgress = clamp((progress - 0.26) / 0.18, 0, 1);
  const homeProgress = clamp((progress - 0.48) / 0.18, 0, 1);
  const treeProgress = clamp((progress - 0.58) / 0.14, 0, 1);
  const sparkleProgress = clamp((progress - 0.72) / 0.16, 0, 1);
  const birdProgress = clamp((progress - 0.8) / 0.12, 0, 1);
  const floatLift = Math.sin(progress * Math.PI * 2.2) * 4;
  const rainbowGlow = 0.44 + rainbowProgress * 0.92;
  const cloudDrift = Math.sin(progress * Math.PI * 1.1) * 14;
  const sunPulse = 1 + Math.sin(progress * Math.PI * 3.4) * 0.04;
  const revealSweep = 0.18 + rainbowProgress * 0.82;
  const targetCenterX = width * 0.5;
  const targetCenterY = height * 0.37;
  const targetHeroWidth = width * 0.84;
  const targetHeroHeight = height * 0.5;

  const strokeVisuals = safeArr(strokes)
    .map((stroke, index) => {
      const normalized = normalizeStrokePoints(stroke && stroke.path);
      if (normalized.length < 2) return null;
      const mapped = normalized.map((point) =>
        mapNormalizedPoint(point, bounds, width, height, padding)
      );
      return {
        index,
        color: toStr(stroke && stroke.color, "#111111") || "#111111",
        width: clamp(toNum(stroke && stroke.width, 6) * 1.55, 5, 24),
        mapped,
      };
    })
    .filter(Boolean);

  const allMappedPoints = strokeVisuals.flatMap((stroke) => stroke.mapped);
  const heroBounds = getDrawingBounds([{ path: allMappedPoints }]);
  const heroWidth = Math.max(24, heroBounds.maxX - heroBounds.minX);
  const heroHeight = Math.max(24, heroBounds.maxY - heroBounds.minY);
  const heroScale = Math.min(targetHeroWidth / heroWidth, targetHeroHeight / heroHeight);
  const heroCenterX = (heroBounds.minX + heroBounds.maxX) / 2;
  const heroCenterY = (heroBounds.minY + heroBounds.maxY) / 2;
  const heroTranslateX = targetCenterX - heroCenterX * heroScale;
  const heroTranslateY = targetCenterY - heroCenterY * heroScale;

  const childPaths = strokeVisuals
    .map((stroke) => {
      const transformed = stroke.mapped.map((point) => [
        point[0] * heroScale + heroTranslateX,
        point[1] * heroScale + heroTranslateY - rainbowProgress * 6 + floatLift * (0.16 + stroke.index * 0.02),
      ]);
      const d = buildSvgPathFromPoints(transformed);
      const revealStart = (stroke.index / Math.max(1, strokeVisuals.length)) * 0.08;
      const reveal = clamp((progress - revealStart) / 0.18, 0, 1);
      const lineOpacity = clamp(0.3 + reveal * 0.7, 0, 1);
      return `
        <path d="${d}" fill="none" stroke="${escapeXml(stroke.color)}" stroke-width="${(stroke.width + 16).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${(rainbowGlow * reveal * 0.4).toFixed(3)}" filter="url(#rainbowGlow)" />
        <path d="${d}" fill="none" stroke="#ffffff" stroke-width="${(stroke.width + 6).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="${(reveal * 0.12).toFixed(3)}" />
        <path d="${d}" fill="none" stroke="${escapeXml(stroke.color)}" stroke-width="${(stroke.width + 1.8).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${(1 - revealSweep * reveal).toFixed(4)}" opacity="${lineOpacity.toFixed(3)}" />
      `;
    })
    .join("");

  const skyGlowOpacity = (0.18 + skyProgress * 0.28).toFixed(3);
  const sunOpacity = sunProgress.toFixed(3);
  const homeOpacity = homeProgress.toFixed(3);
  const treeOpacity = treeProgress.toFixed(3);
  const sparkOpacity = sparkleProgress.toFixed(3);
  const birdOpacity = birdProgress.toFixed(3);
  const bounceY = Math.sin(progress * Math.PI * 2) * 3;
  const sparkScale = 1 + sparkleProgress * 0.14;
  const sunRadius = (54 + sunProgress * 34 * sunPulse).toFixed(2);
  const softRainOpacity = (rainProgress * 0.5).toFixed(3);
  const hillBaseY = height * 0.82;
  const grassStrokeOpacity = (0.22 + homeProgress * 0.52).toFixed(3);
  const homeRise = (1 - homeProgress) * 40;
  const treeRise = (1 - treeProgress) * 34;
  const cloudLineOpacity = (0.28 + rainProgress * 0.4 + skyProgress * 0.16).toFixed(3);
  const sunLineOpacity = (0.16 + sunProgress * 0.84).toFixed(3);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#9bd3ff" />
      <stop offset="42%" stop-color="#e0f2fe" />
      <stop offset="76%" stop-color="#fef3c7" />
      <stop offset="100%" stop-color="#dcfce7" />
    </linearGradient>
    <filter id="softGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="18" />
    </filter>
    <filter id="rainbowGlow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="11" />
    </filter>
  </defs>
  <rect width="${width}" height="${height}" rx="46" fill="url(#sky)" />
  <circle cx="${width * 0.5}" cy="${height * 0.38}" r="${height * 0.24}" fill="#ffffff" opacity="${skyGlowOpacity}" filter="url(#softGlow)" />
  <g opacity="${(0.32 + skyProgress * 0.28).toFixed(3)}">
    <path d="M ${width * 0.07 + cloudDrift} ${height * 0.21} C ${width * 0.13 + cloudDrift} ${height * 0.16}, ${width * 0.22 + cloudDrift} ${height * 0.17}, ${width * 0.29 + cloudDrift} ${height * 0.21}" fill="none" stroke="#94a3b8" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity="${cloudLineOpacity}" />
    <path d="M ${width * 0.58 - cloudDrift * 0.55} ${height * 0.24} C ${width * 0.66 - cloudDrift * 0.55} ${height * 0.18}, ${width * 0.79 - cloudDrift * 0.55} ${height * 0.18}, ${width * 0.89 - cloudDrift * 0.55} ${height * 0.24}" fill="none" stroke="#94a3b8" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity="${(Number(cloudLineOpacity) * 0.95).toFixed(3)}" />
  </g>
  <g opacity="${softRainOpacity}">
    <line x1="${width * 0.16}" y1="${height * 0.24}" x2="${width * 0.14}" y2="${height * 0.31}" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" />
    <line x1="${width * 0.25}" y1="${height * 0.23}" x2="${width * 0.23}" y2="${height * 0.31}" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.7}" y1="${height * 0.27}" x2="${width * 0.68}" y2="${height * 0.35}" stroke="#38bdf8" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.8}" y1="${height * 0.25}" x2="${width * 0.78}" y2="${height * 0.33}" stroke="#38bdf8" stroke-width="8" stroke-linecap="round" />
  </g>
  <circle cx="${width * 0.82}" cy="${height * 0.17 + bounceY * 0.2}" r="${sunRadius}" fill="#fde68a" opacity="${(sunProgress * 0.9).toFixed(3)}" />
  <circle cx="${width * 0.82}" cy="${height * 0.17}" r="${(Number(sunRadius) + 18).toFixed(2)}" fill="#fff7b1" opacity="${(sunProgress * 0.24).toFixed(3)}" filter="url(#softGlow)" />
  <g opacity="${sunLineOpacity}">
    <circle cx="${width * 0.82}" cy="${height * 0.17}" r="${(Number(sunRadius) * 0.96).toFixed(2)}" fill="none" stroke="#f59e0b" stroke-width="8" />
    <line x1="${width * 0.82}" y1="${height * 0.05}" x2="${width * 0.82}" y2="${height * 0.1}" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.92}" y1="${height * 0.09}" x2="${width * 0.88}" y2="${height * 0.13}" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.72}" y1="${height * 0.09}" x2="${width * 0.76}" y2="${height * 0.13}" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.94}" y1="${height * 0.18}" x2="${width * 0.89}" y2="${height * 0.18}" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" />
    <line x1="${width * 0.70}" y1="${height * 0.18}" x2="${width * 0.75}" y2="${height * 0.18}" stroke="#f59e0b" stroke-width="7" stroke-linecap="round" />
  </g>
  <g opacity="${homeOpacity}">
    <path d="M 0 ${hillBaseY} Q ${width * 0.18} ${height * 0.75} ${width * 0.42} ${height * 0.82} T ${width} ${height * 0.79} L ${width} ${height} L 0 ${height} Z" fill="#dcfce7" />
    <path d="M 0 ${height * 0.85} Q ${width * 0.22} ${height * 0.79} ${width * 0.46} ${height * 0.86} T ${width} ${height * 0.83}" fill="none" stroke="#22c55e" stroke-width="12" opacity="${grassStrokeOpacity}" stroke-linecap="round" />
    <g transform="translate(0 ${homeRise.toFixed(2)})">
      <path d="M ${width * 0.16} ${height * 0.81} L ${width * 0.28} ${height * 0.71} L ${width * 0.4} ${height * 0.81}" fill="none" stroke="#ea580c" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
      <rect x="${width * 0.19}" y="${height * 0.81}" width="${width * 0.18}" height="${height * 0.13}" rx="10" fill="#fff7ed" stroke="#7c2d12" stroke-width="7" />
      <rect x="${width * 0.26}" y="${height * 0.88}" width="${width * 0.04}" height="${height * 0.06}" rx="5" fill="#fb923c" />
      <rect x="${width * 0.215}" y="${height * 0.84}" width="${width * 0.045}" height="${height * 0.03}" rx="4" fill="#fef08a" />
      <rect x="${width * 0.305}" y="${height * 0.84}" width="${width * 0.045}" height="${height * 0.03}" rx="4" fill="#fef08a" />
      <path d="M ${width * 0.28} ${height * 0.94} Q ${width * 0.4} ${height * 0.88} ${width * 0.53} ${height * 0.99}" fill="none" stroke="#d97706" stroke-width="9" stroke-linecap="round" />
    </g>
  </g>
  <g opacity="${treeOpacity}">
    <g transform="translate(0 ${treeRise.toFixed(2)})">
      <path d="M ${width * 0.73} ${height * 0.9} L ${width * 0.73} ${height * 0.79}" fill="none" stroke="#7c2d12" stroke-width="10" stroke-linecap="round" />
      <path d="M ${width * 0.73} ${height * 0.82} L ${width * 0.7} ${height * 0.86}" fill="none" stroke="#7c2d12" stroke-width="8" stroke-linecap="round" />
      <path d="M ${width * 0.73} ${height * 0.81} L ${width * 0.76} ${height * 0.85}" fill="none" stroke="#7c2d12" stroke-width="8" stroke-linecap="round" />
      <circle cx="${width * 0.73}" cy="${height * 0.74}" r="${28 + treeProgress * 12}" fill="none" stroke="#22c55e" stroke-width="10" />
      <circle cx="${width * 0.77}" cy="${height * 0.75}" r="${18 + treeProgress * 10}" fill="none" stroke="#4ade80" stroke-width="8" />
    </g>
  </g>
  <g opacity="${sparkOpacity}">
    <circle cx="${width * 0.28}" cy="${height * 0.33}" r="${(6 * sparkScale).toFixed(2)}" fill="#f472b6" />
    <circle cx="${width * 0.6}" cy="${height * 0.28}" r="${(6 * sparkScale).toFixed(2)}" fill="#93c5fd" />
    <circle cx="${width * 0.77}" cy="${height * 0.28}" r="${(4 * sparkScale).toFixed(2)}" fill="#fde68a" />
    <circle cx="${width * 0.52}" cy="${height * 0.22}" r="${(4 * sparkScale).toFixed(2)}" fill="#86efac" />
  </g>
  <g opacity="${birdOpacity}">
    <path d="M ${width * 0.58} ${height * 0.18} q 12 -10 24 0 q 12 -10 24 0" fill="none" stroke="#2563eb" stroke-width="5" stroke-linecap="round" />
  </g>
  ${childPaths}
</svg>`;
}

function runFfmpegEncode(framePattern, outputPath, fps) {
  return new Promise((resolve, reject) => {
    if (!ffmpegPath) {
      reject(new Error("ffmpeg_static_unavailable"));
      return;
    }
    const args = [
      "-y",
      "-framerate",
      String(fps),
      "-i",
      framePattern,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outputPath,
    ];
    const child = spawn(ffmpegPath, args, { stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg_exit_${code}`));
    });
  });
}

async function generateRainbowMockClipAssets(input, options = {}) {
  const baseUrl = toStr(options.baseUrl, "").trim().replace(/\/+$/, "");
  if (!baseUrl) return null;
  const clipVersion = "v7";
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const strokes = safeArr(drawing.strokes).filter(
    (stroke) => stroke && Array.isArray(stroke.path) && stroke.path.length >= 2
  );
  if (!strokes.length) return null;

  ensureDirSync(GENERATED_MEDIA_DIR);
  const signature = safeFileToken(drawing.signature || `rainbow-${hash32(JSON.stringify(strokes))}`, "rainbow");
  const posterName = `${signature}-rainbow-day-${clipVersion}.png`;
  const posterPath = path.join(GENERATED_MEDIA_DIR, posterName);
  const posterAssetUrl = `${baseUrl}/generated-media/${posterName}`;
  const totalFrames = 24;
  const frameDurationMs = 130;
  const frameNames = Array.from({ length: totalFrames }, (_unused, index) =>
    `${signature}-rainbow-day-${clipVersion}-frame-${String(index).padStart(3, "0")}.png`
  );
  const framePaths = frameNames.map((name) => path.join(GENERATED_MEDIA_DIR, name));
  const frameUrls = frameNames.map((name) => `${baseUrl}/generated-media/${name}`);
  const clipUrl = frameUrls[0] || posterAssetUrl;

  if (
    fileExistsSafe(posterPath) &&
    framePaths.every((framePath) => fileExistsSafe(framePath))
  ) {
    const posterUrl = fileToDataUrlSafe(posterPath, "image/png") || posterAssetUrl;
    return {
      clipUrl,
      posterUrl,
      posterAssetUrl,
      frameUrls,
      frameDurationMs,
      durationSec: 4.2,
      mimeType: "video/mp4",
      audioMode: "music_only",
    };
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-rainbow-"));
  try {
    const width = 540;
    const height = 960;
    for (let index = 0; index < totalFrames; index += 1) {
      const svg = buildRainbowFrameSvg(strokes, {
        frameIndex: index,
        totalFrames,
        width,
        height,
      });
      const framePath = path.join(tempDir, `frame-${String(index).padStart(3, "0")}.png`);
      await sharp(Buffer.from(svg)).png().toFile(framePath);
      await sharp(Buffer.from(svg)).png().toFile(framePaths[index]);
      if (index === totalFrames - 1) {
        await sharp(Buffer.from(svg)).png().toFile(posterPath);
      }
    }
    if (!fileExistsSafe(posterPath)) {
      const svg = buildRainbowFrameSvg(strokes, {
        frameIndex: totalFrames - 1,
        totalFrames,
        width,
        height,
      });
      await sharp(Buffer.from(svg)).png().toFile(posterPath);
    }
    const posterUrl = fileToDataUrlSafe(posterPath, "image/png") || posterAssetUrl;
    return {
      clipUrl,
      posterUrl,
      posterAssetUrl,
      frameUrls,
      frameDurationMs,
      durationSec: Number(((totalFrames * frameDurationMs) / 1000).toFixed(2)),
      mimeType: "image/png-sequence",
      audioMode: "music_only",
    };
  } catch (error) {
    console.warn("⚠️ Rainbow mock clip generation failed:", error?.message || error);
    return null;
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch (_error) {}
  }
}

function buildMockMagicProviderBaseUrl(baseUrl) {
  const root = toStr(baseUrl, "").trim().replace(/\/+$/, "");
  return root ? `${root}/mock-provider` : "mock://yimma";
}

async function buildMockMagicProviderAnimateResponse(input, options = {}) {
  const baseUrl = toStr(options.baseUrl, "").trim().replace(/\/+$/, "");
  const providerUrl = buildMockMagicProviderBaseUrl(baseUrl);
  const local = buildAnimateOutput(input, options);
  const output = local && local.output && typeof local.output === "object" ? local.output : {};
  const subjectLabel = cleanSubjectLabel(output.subjectLabel || input?.drawing?.subjectGuess || "unknown");

  if (subjectLabel !== "rainbow") {
    const semantic = mergeProviderReasoning(
      local,
      {
        ...(output.engineReasoning && typeof output.engineReasoning === "object" ? output.engineReasoning : {}),
        phase: "phase3_mock_story",
        providerStatus: "mock_semantic_story",
        providerUrl,
        engineCase: "mock_story_v1",
      },
      "Yimma mock provider returned a semantic story because this subject does not have a clip yet"
    );
    return semantic;
  }

  const generatedClip = await generateRainbowMockClipAssets(input, { baseUrl });
  const clipUrl = generatedClip && generatedClip.clipUrl ? generatedClip.clipUrl : "";
  const posterUrl = generatedClip && generatedClip.posterUrl ? generatedClip.posterUrl : undefined;
  const durationSec = generatedClip && generatedClip.durationSec ? generatedClip.durationSec : 3;
  const existingStoryWorld =
    output.storyWorld && typeof output.storyWorld === "object" ? output.storyWorld : {};
  const existingCompletion =
    output.sceneCompletion && typeof output.sceneCompletion === "object" ? output.sceneCompletion : {};
  const recognizedObjects = safeArr(output.recognizedObjects);
  const recognizedSubjects = normalizeAnimateSubjects([
    "rainbow",
    "sun",
    "house",
    "tree",
    ...(safeArr(output.recognizedSubjects) || []),
  ]);
  const storyWorld = {
    ...existingStoryWorld,
    worldFamily: "sky_world",
    setting: "after_rain",
    emotionalGoal: "joy",
    communicationIntent: "notice",
    completionTargets: uniqStrings(["sun", "house", "tree", "happy_sky"], 6),
    visualStyle: "child_drawing_preserved",
  };
  const sceneCompletion = {
    ...existingCompletion,
    elements: uniqStrings(["sun", "house", "tree", "ground", "happy_sky"], 8),
    worldTag: "bright_day_after_rain",
    feelingLine: "The day feels bright, safe, and happy after the rain.",
    storyLine: "A rainbow shines high in the sky while the sun warms a little home below.",
  };
  return {
    version: "2026-04-26",
    requestId: toStr(input && input.requestId, ""),
    output: {
      ...output,
      title: "Rainbow Day",
      story:
        "A rainbow shines after the rain. The sun comes out, a little home feels safe below, and the whole day looks happy and beautiful.",
      beats: [
        "A rainbow appears after the rain.",
        "The sun comes out and warms the sky.",
        "A little home rests safely below.",
        "It feels like a happy, beautiful day.",
      ],
      subjectLabel: "rainbow",
      recognizedSubjects,
      recognizedObjects: recognizedObjects.length
        ? recognizedObjects
        : [
            {
              id: "hero_rainbow",
              label: "rainbow",
              confidence: 0.98,
              role: "hero",
              bbox: { x: 0.1, y: 0.08, width: 0.8, height: 0.42 },
              feelingHint: "happy",
              motionHint: "glow",
            },
            {
              id: "support_sun_0",
              label: "sun",
              confidence: 0.82,
              role: "support",
              feelingHint: "happy",
              motionHint: "glow",
            },
            {
              id: "support_house_1",
              label: "house",
              confidence: 0.74,
              role: "support",
              feelingHint: "calm",
              motionHint: "grow",
            },
            {
              id: "support_tree_2",
              label: "tree",
              confidence: 0.68,
              role: "support",
              feelingHint: "calm",
              motionHint: "sway",
            },
          ],
      storyWorld,
      sceneCompletion,
      prompt: "Look at the rainbow. It is a happy, beautiful day.",
      openingLine: "The rainbow shines first and the sky begins to glow.",
      intro: "The rainbow comes alive after the rain.",
      animationPlan: {
        engine: clipUrl ? "generated_clip" : "semantic_story",
        visualApproach: clipUrl ? "generated_clip_child_led" : "animate_completed_scene",
        clipUrl: clipUrl || undefined,
        posterUrl,
        durationSec: clipUrl ? durationSec : output?.animationPlan?.durationSec || 4,
        clip: clipUrl
          ? {
              clipUrl,
              posterUrl,
              durationSec,
              mimeType: generatedClip?.mimeType || "video/mp4",
              audioMode: generatedClip?.audioMode || "music_only",
            }
          : undefined,
        sceneFrames:
          output.animationPlan && Array.isArray(output.animationPlan.sceneFrames)
            ? output.animationPlan.sceneFrames
            : [],
      },
      engineReasoning: {
        ...(output.engineReasoning && typeof output.engineReasoning === "object" ? output.engineReasoning : {}),
        phase: clipUrl ? "phase3_mock_provider" : "phase3_mock_story",
        providerStatus: clipUrl ? "mock_generated_clip" : "mock_semantic_story",
        providerUrl,
        engineCase: clipUrl ? "rainbow_mock_clip_v1" : "rainbow_mock_story_v1",
      },
    },
    safety: {
      ...(local.safety && typeof local.safety === "object" ? local.safety : {}),
      moderated: true,
      safeForKids: true,
      notes: uniqStrings(
        [
          clipUrl
            ? "Yimma mock provider rendered a rainbow clip from the child's drawing for end-to-end AI playback proof"
            : "Yimma mock provider returned a semantic rainbow story because local clip generation is unavailable",
          ...(safeArr(local?.safety?.notes) || []),
        ],
        6
      ),
    },
  };
}

/* ============================================================
   Magic AI animation helpers
   ============================================================ */

function uniqStrings(values, limit = 8) {
  const seen = new Set();
  const out = [];
  for (const value of safeArr(values)) {
    const item = toStr(value, "").trim().toLowerCase();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function normalizeAnimateSubjects(values, fallback = "unknown") {
  const merged = uniqStrings(values, 8).map((value) => normalizeType(value) || cleanSubjectLabel(value));
  const filtered = merged.filter(Boolean);
  if (filtered.length) return uniqStrings(filtered, 8);
  return [normalizeType(fallback) || cleanSubjectLabel(fallback)];
}

function mapBrainTypeToRenderableSubject(type) {
  const normalized = normalizeType(type);
  if (!normalized) return "unknown";
  if (normalized === "wave") return "waves";
  return normalized;
}

function getLiveMagicBrain(input) {
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const storyContext = input && typeof input === "object" ? input.storyContext || {} : {};
  const storySeedPlan = storyContext && typeof storyContext === "object" ? storyContext.storySeedPlan || {} : {};
  return analyzeDrawingSketch({
    strokes: safeArr(drawing.strokes),
    subjectGuess: drawing.subjectGuess || storySeedPlan.subjectLabel || "",
    recognizedSubjects: normalizeAnimateSubjects([
      ...(safeArr(drawing.recognizedSubjects) || []),
      ...(safeArr(storySeedPlan.recognizedSubjects) || []),
      drawing.subjectGuess,
      storySeedPlan.subjectLabel,
    ]),
    labels: uniqStrings([
      ...(safeArr(storySeedPlan.recognizedSubjects) || []),
      drawing.drawnLabel,
      drawing.label,
    ], 8),
    subjectConfidence: drawing.subjectConfidence ?? storySeedPlan.subjectConfidence,
    subjectLocked: drawing.subjectLocked === true || storySeedPlan.subjectLocked === true,
  });
}

function chooseAnimateSubject(input) {
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const storyContext = input && typeof input === "object" ? input.storyContext || {} : {};
  const storySeedPlan = storyContext && typeof storyContext === "object" ? storyContext.storySeedPlan || {} : {};
  const brain = getLiveMagicBrain(input);

  const recognizedSubjects = normalizeAnimateSubjects([
    brain.primary,
    ...safeArr(brain.recognizedTypes),
    ...(safeArr(drawing.recognizedSubjects) || []),
    ...(safeArr(storySeedPlan.recognizedSubjects) || []),
    drawing.subjectGuess,
    storySeedPlan.subjectLabel,
  ]);

  const subjectLabel =
    mapBrainTypeToRenderableSubject(brain.primary) ||
    normalizeType(drawing.subjectGuess) ||
    normalizeType(storySeedPlan.subjectLabel) ||
    recognizedSubjects[0] ||
    "unknown";

  return {
    subjectLabel,
    recognizedSubjects: normalizeAnimateSubjects([subjectLabel, ...recognizedSubjects], subjectLabel),
    drawingBrain: brain,
  };
}

function normalizeColorTag(color) {
  const value = String(color || "").trim().toLowerCase();
  if (!value) return "unknown";
  if (value.includes("pink") || value.includes("#ec4899")) return "pink";
  if (value.includes("green") || value.includes("#22c55e")) return "green";
  if (value.includes("yellow") || value.includes("#eab308")) return "yellow";
  if (value.includes("orange") || value.includes("#f59e0b")) return "orange";
  if (value.includes("blue") || value.includes("#2563eb") || value.includes("#1d4ed8")) return "blue";
  if (value.includes("black") || value.includes("ink") || value.includes("#111") || value.includes("#000")) return "black";
  return value;
}

function summarizeAnimateStrokes(strokes) {
  const safeStrokes = safeArr(strokes).filter(
    (stroke) => stroke && Array.isArray(stroke.path) && stroke.path.length >= 2
  );
  const summaries = safeStrokes
    .map((stroke, index) => {
      const pts = safeArr(stroke.path)
        .map((pair) =>
          Array.isArray(pair) && pair.length >= 2
            ? [toNum(pair[0], 0), toNum(pair[1], 0)]
            : null
        )
        .filter(Boolean);
      if (pts.length < 2) return null;

      const xs = pts.map((pair) => pair[0]);
      const ys = pts.map((pair) => pair[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);
      const first = pts[0];
      const last = pts[pts.length - 1];
      const mid = pts[Math.floor(pts.length / 2)];
      const edgeAverageY = (first[1] + last[1]) / 2;
      const archLift = edgeAverageY - mid[1];

      return {
        id: stroke.id || `stroke_${index}`,
        color: normalizeColorTag(stroke.color),
        widthSpan: maxX - minX,
        heightSpan: maxY - minY,
        pointCount: pts.length,
        archLike:
          pts.length >= 3 &&
          maxX - minX > 0.2 &&
          maxY - minY > 0.06 &&
          archLift > 0.04 &&
          Math.abs(first[1] - last[1]) < 0.24,
      };
    })
    .filter(Boolean);

  return {
    count: summaries.length,
    summaries,
    archLikeCount: summaries.filter((item) => item.archLike).length,
    colorTags: Array.from(new Set(summaries.map((item) => item.color).filter(Boolean))),
  };
}

function buildRainbowRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const rainbowPalette = ["pink", "blue", "green", "yellow", "orange", "black"];
  const paletteMatches = summary.colorTags.filter((tag) => rainbowPalette.includes(tag)).length;
  const archRatio = summary.count ? summary.archLikeCount / summary.count : 0;
  const confidence = Math.max(
    0,
    Math.min(
      0.99,
      Math.min(0.36, paletteMatches * 0.06) +
        Math.min(0.32, archRatio * 0.5) +
        (summary.count >= 4 ? 0.1 : summary.count >= 3 ? 0.06 : 0) +
        (drawingEssence && drawingEssence.layout === "top" ? 0.12 : 0) +
        (drawingEssence && drawingEssence.silhouette === "wide" ? 0.08 : 0) +
        (String(subjectGuess || "").toLowerCase() === "rainbow" ? 0.18 : 0) +
        (safeArr(recognizedSubjects).includes("rainbow") ? 0.12 : 0)
    )
  );

  return {
    matched: confidence >= 0.62,
    confidence,
    supports: uniqStrings(
      [
        "sun",
        summary.colorTags.includes("black") ? "house" : "",
        drawingEssence && drawingEssence.layout !== "bottom" ? "tree" : "",
      ],
      3
    ),
  };
}

function buildRainbowAiRecognition(input) {
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const base = chooseAnimateSubject(input);
  const drawingEssence =
    drawing && typeof drawing.drawingEssence === "object" ? drawing.drawingEssence : null;
  const strokeSummary = summarizeAnimateStrokes(drawing.strokes);
  const rainbowRecognition = buildRainbowRecognition(
    strokeSummary,
    drawingEssence,
    drawing.subjectGuess,
    base.recognizedSubjects
  );
  const forcedRainbow =
    cleanSubjectLabel(drawing.subjectGuess) === "rainbow" ||
    safeArr(base.recognizedSubjects).includes("rainbow");
  const matched = rainbowRecognition.matched || forcedRainbow;
  const confidence = forcedRainbow
    ? Math.max(0.72, rainbowRecognition.confidence)
    : rainbowRecognition.confidence;
  const recognizedSubjects = normalizeAnimateSubjects(
    ["rainbow", ...rainbowRecognition.supports, ...base.recognizedSubjects],
    "rainbow"
  );
  return {
    matched,
    confidence,
    recognizedSubjects,
    recognizedObjects: [
      {
        id: "hero_rainbow",
        label: "rainbow",
        confidence: Number(confidence.toFixed(2)),
        role: "hero",
        bbox: { x: 0.1, y: 0.08, width: 0.8, height: 0.42 },
        feelingHint: "happy",
        motionHint: "glow",
      },
      ...uniqStrings(["sun", "house", "tree", ...rainbowRecognition.supports], 4).map(
        (label, index) => ({
          id: `support_${label}_${index}`,
          label,
          confidence: label === "sun" ? 0.84 : label === "house" ? 0.76 : 0.68,
          role: "support",
          feelingHint: label === "sun" ? "happy" : "calm",
          motionHint: label === "sun" ? "glow" : label === "tree" ? "sway" : "grow",
        })
      ),
    ],
    strokeSummary,
    drawingEssence,
    reasoning: {
      engineCase: "rainbow_ai_v1",
      strokeSummary: {
        strokeCount: strokeSummary.count,
        archLikeCount: strokeSummary.archLikeCount,
        colors: strokeSummary.colorTags,
      },
    },
  };
}

function buildRainbowAiStoryWorld(recognition, kidName) {
  const sceneCompletion = {
    elements: uniqStrings(["sun", "house", "tree", "ground", "happy_sky"], 8),
    worldTag: "bright_day_after_rain",
    feelingLine: "The day feels bright, safe, and happy after the rain.",
    storyLine: "A rainbow shines high in the sky while the sun warms a little home below.",
  };
  const storyWorld = {
    worldFamily: "sky_world",
    setting: "after_rain",
    emotionalGoal: "joy",
    communicationIntent: "notice",
    completionTargets: ["sun", "house", "tree"],
    visualStyle: "child_drawing_preserved",
  };
  const childNameSafe = toStr(kidName, "friend").trim() || "friend";
  const story = {
    title: "Rainbow Day",
    intro: `${childNameSafe}'s rainbow comes alive after the rain.`,
    openingLine: "The rainbow shines first and the sky begins to glow.",
    prompt: "Look at the rainbow. It is a happy, beautiful day.",
    story:
      "A rainbow shines after the rain. The sun comes out, a little home rests below, and the day feels happy and beautiful.",
    beats: [
      "A rainbow appears after the rain.",
      "The sun warms the sky.",
      "A little home rests below.",
      "It feels like a happy, beautiful day.",
    ],
    emotionHint: "happy",
    emotionQuestion: "How does the rainbow day feel?",
  };
  const motionStyle = "celebrate";
  return {
    subjectLabel: "rainbow",
    recognizedSubjects: recognition.recognizedSubjects,
    recognizedObjects: recognition.recognizedObjects,
    sceneCompletion,
    storyWorld,
    story,
    motionStyle,
    mood: "happy",
    theme: "feelings",
  };
}

async function buildRainbowAiClipPlan(input, storyPack, options = {}) {
  const generatedClip = await generateRainbowMockClipAssets(input, {
    baseUrl: toStr(options.baseUrl, "").trim().replace(/\/+$/, ""),
  });
  const sceneFrames = buildSemanticFramesForAnimate(
    "rainbow",
    storyPack.sceneCompletion,
    {
      title: storyPack.story.title,
      intro: storyPack.story.intro,
      openingLine: storyPack.story.openingLine,
      prompt: storyPack.story.prompt,
      story: storyPack.story.story,
      beats: storyPack.story.beats,
      emotionHint: storyPack.story.emotionHint,
      emotionQuestion: storyPack.story.emotionQuestion,
    },
    storyPack.motionStyle
  );
  if (generatedClip && generatedClip.clipUrl) {
    return {
      engine: "generated_clip",
      visualApproach: "generated_clip_child_led",
      clipUrl: generatedClip.clipUrl,
      posterUrl: generatedClip.posterUrl,
      durationSec: generatedClip.durationSec,
      clip: generatedClip,
      sceneFrames,
    };
  }
  return {
    engine: "semantic_story",
    visualApproach: "animate_completed_scene",
    durationSec: 4,
    sceneFrames,
  };
}

async function buildRainbowAiOutput(input, options = {}) {
  const kid = input && typeof input === "object" ? input.kid || {} : {};
  const recognition = buildRainbowAiRecognition(input);
  const storyPack = buildRainbowAiStoryWorld(recognition, kid.name);
  const animationPlan = await buildRainbowAiClipPlan(input, storyPack, options);
  const providerUrl = buildMockMagicProviderBaseUrl(toStr(options.baseUrl, "").trim().replace(/\/+$/, ""));
  return {
    version: "2026-04-26",
    requestId: toStr(input && input.requestId, ""),
    output: {
      title: storyPack.story.title,
      story: storyPack.story.story,
      beats: storyPack.story.beats,
      subjectLabel: storyPack.subjectLabel,
      recognizedSubjects: storyPack.recognizedSubjects,
      recognizedObjects: storyPack.recognizedObjects,
      engineReasoning: {
        ...recognition.reasoning,
        phase:
          animationPlan.engine === "generated_clip"
            ? "phase3_rainbow_ai"
            : "phase3_rainbow_ai_story",
        providerStatus:
          animationPlan.engine === "generated_clip"
            ? "yimma_rainbow_generated_clip"
            : "yimma_rainbow_semantic_story",
        providerUrl,
      },
      storyWorld: storyPack.storyWorld,
      mood: storyPack.mood,
      theme: storyPack.theme,
      motionStyle: storyPack.motionStyle,
      intro: storyPack.story.intro,
      openingLine: storyPack.story.openingLine,
      prompt: storyPack.story.prompt,
      emotionHint: storyPack.story.emotionHint,
      emotionQuestion: storyPack.story.emotionQuestion,
      sceneCompletion: storyPack.sceneCompletion,
      animationPlan,
    },
    safety: {
      moderated: true,
      safeForKids: true,
      notes: [
        animationPlan.engine === "generated_clip"
          ? "Rainbow AI service returned a child-led generated clip."
          : "Rainbow AI service returned a semantic story while clip generation was unavailable.",
      ],
      sensoryNotes: ["soft motion", "child rainbow stays central", "happy day world grows around the drawing"],
      engineCase: "rainbow_ai_v1",
    },
  };
}

function withForcedSubjectInput(input, subjectLabel) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  return {
    ...(input && typeof input === "object" ? input : {}),
    drawing: {
      ...((input && typeof input === "object" ? input.drawing : {}) || {}),
      subjectGuess: subject,
      recognizedSubjects: uniqStrings(
        [subject, ...safeArr(input?.drawing?.recognizedSubjects)],
        6
      ),
    },
  };
}

function getAsyncMagicSubjectConfidence(input) {
  const drawing = input && typeof input === "object" && input.drawing && typeof input.drawing === "object"
    ? input.drawing
    : {};
  const storyContext =
    input && typeof input === "object" && input.storyContext && typeof input.storyContext === "object"
      ? input.storyContext
      : {};
  const storySeedPlan =
    storyContext.storySeedPlan && typeof storyContext.storySeedPlan === "object"
      ? storyContext.storySeedPlan
      : {};

  const candidates = [
    drawing.subjectConfidence,
    storySeedPlan.subjectConfidence,
  ];
  for (const value of candidates) {
    const confidence = Number(value);
    if (Number.isFinite(confidence)) {
      return clamp(confidence, 0, 1);
    }
  }
  return 0;
}

function isAsyncMagicSubjectLocked(input) {
  const drawing = input && typeof input === "object" && input.drawing && typeof input.drawing === "object"
    ? input.drawing
    : {};
  const storyContext =
    input && typeof input === "object" && input.storyContext && typeof input.storyContext === "object"
      ? input.storyContext
      : {};
  const storySeedPlan =
    storyContext.storySeedPlan && typeof storyContext.storySeedPlan === "object"
      ? storyContext.storySeedPlan
      : {};
  return drawing.subjectLocked === true || storySeedPlan.subjectLocked === true;
}

function shouldUseAsyncSubjectFamilyResolver(subjectLabel, input) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  if (!ASYNC_MAGIC_SUBJECTS.has(subject) || subject === "unknown") return false;
  if (subject === "rainbow") return true;
  if (isAsyncMagicSubjectLocked(input)) return true;
  return getAsyncMagicSubjectConfidence(input) >= ASYNC_MAGIC_SUBJECT_CONFIDENCE_MIN;
}

function stripSubjectFromList(values, subject) {
  return uniqStrings(
    safeArr(values).filter((value) => cleanSubjectLabel(value) !== subject),
    6
  );
}

function buildCreativeFallbackInput(input, subjectLabel) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const source = input && typeof input === "object" ? input : {};
  const drawing = source.drawing && typeof source.drawing === "object" ? source.drawing : {};
  const storyContext =
    source.storyContext && typeof source.storyContext === "object" ? source.storyContext : {};
  const storySeedPlan =
    storyContext.storySeedPlan && typeof storyContext.storySeedPlan === "object"
      ? storyContext.storySeedPlan
      : {};

  return {
    ...source,
    drawing: {
      ...drawing,
      subjectGuess:
        cleanSubjectLabel(drawing.subjectGuess) === subject ? "unknown" : drawing.subjectGuess,
      recognizedSubjects: stripSubjectFromList(drawing.recognizedSubjects, subject),
    },
    storyContext: {
      ...storyContext,
      storySeedPlan: {
        ...storySeedPlan,
        subjectLabel:
          cleanSubjectLabel(storySeedPlan.subjectLabel) === subject
            ? "unknown"
            : storySeedPlan.subjectLabel,
        recognizedSubjects: stripSubjectFromList(storySeedPlan.recognizedSubjects, subject),
      },
    },
  };
}

async function buildAsyncSubjectAiOutput(subjectLabel, input, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const normalizedInput = withForcedSubjectInput(input, subject);
  const output =
    subject === "rainbow"
      ? await buildRainbowAiOutput(normalizedInput, options)
      : await buildPhase3AnimateOutput(normalizedInput, options);
  return output;
}

function buildSubjectGenerationAdapterRequest(subjectLabel, input, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const normalizedInput = withForcedSubjectInput(input, subject);
  return {
    version: "2026-05-01",
    adapter: "yimma_subject_generation_v1",
    mode: "async_job_result",
    subjectLabel: subject,
    providerUrl: MAGIC_PROVIDER_URL || "",
    baseUrl: toStr(options.baseUrl, "").trim().replace(/\/+$/, ""),
    input: normalizedInput,
  };
}

function normalizeSubjectGenerationAdapterResponse(subjectLabel, response, source, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const bridged = withClipBridgeFields(response);
  const outputReasoning =
    bridged?.output?.engineReasoning && typeof bridged.output.engineReasoning === "object"
      ? bridged.output.engineReasoning
      : {};
  const providerStatus =
    source === "provider"
      ? "generated_clip"
      : bridged?.output?.animationPlan?.engine === "generated_clip"
        ? "subject_generated_clip"
        : "subject_semantic_story";
  return mergeProviderReasoning(
    bridged,
    {
      ...outputReasoning,
      phase:
        source === "provider"
          ? "phase4_subject_job_provider"
          : "phase4_subject_job_local_adapter",
      providerStatus,
      providerUrl:
        source === "provider"
          ? MAGIC_PROVIDER_URL
          : toStr(options.baseUrl, "").trim().replace(/\/+$/, "") || undefined,
      engineCase:
        source === "provider"
          ? `${subject}_provider_job_v1`
          : `${subject}_adapter_local_v1`,
      adapter: "yimma_subject_generation_v1",
    },
    source === "provider"
      ? `${subject} generation job completed through the external generation adapter`
      : `${subject} generation job completed through the Yimma local generation adapter`
  );
}

async function callLocalSubjectGenerationAdapter(subjectLabel, input, options = {}) {
  const adapterRequest = buildSubjectGenerationAdapterRequest(subjectLabel, input, options);
  const subject = cleanSubjectLabel(subjectLabel || "unknown");

  let output = null;
  if (subject === "rainbow") {
    output = await buildAsyncSubjectAiOutput(subject, adapterRequest.input, options);
  } else {
    const providerPayload = buildPhase3ProviderPayload(adapterRequest.input);
    const providerBody = await generateLocalProviderResponse(
      providerPayload,
      toStr(options.baseUrl, "").trim().replace(/\/+$/, "")
    );
    if (providerBody) {
      output = normalizeProviderGeneratedOutput(
        subject,
        providerBody,
        adapterRequest.input,
        options
      );
    }
  }

  if (!output) {
    output = await buildPhase3AnimateOutput(adapterRequest.input, options);
  }

  return normalizeSubjectGenerationAdapterResponse(
    subjectLabel,
    output,
    "local",
    options
  );
}

async function callSubjectGenerationAdapter(subjectLabel, input, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  const adapterRequest = buildSubjectGenerationAdapterRequest(subject, input, options);

  if (MAGIC_PROVIDER_URL) {
    const providerResult = await callExternalMagicProvider(adapterRequest.input, options);
    if (providerResult && providerResult.ok && providerResponseHasGeneratedClip(providerResult.body)) {
      const normalized = normalizeProviderGeneratedOutput(
        subject,
        providerResult.body,
        adapterRequest.input,
        options
      );
      if (normalized) {
        return normalizeSubjectGenerationAdapterResponse(
          subject,
          normalized,
          "provider",
          options
        );
      }
    }
  }

  return callLocalSubjectGenerationAdapter(subject, adapterRequest.input, options);
}

async function runSubjectGenerationEngine(subjectLabel, input, options = {}) {
  const subject = cleanSubjectLabel(subjectLabel || "unknown");
  return callSubjectGenerationAdapter(subject, input, options);
}

async function runRainbowJob(jobId) {
  const job = rainbowJobs.get(jobId);
  if (!job) return;
  try {
    setRainbowJobState(jobId, {
      status: "running",
      progress: 0.18,
      stage: "recognizing",
      error: "",
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    setRainbowJobState(jobId, {
      progress: 0.4,
      stage: "building_story_world",
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    setRainbowJobState(jobId, {
      progress: 0.72,
      stage: "generating_animation",
    });

    const output = await runSubjectGenerationEngine(
      job.subjectLabel,
      job.input,
      job.options
    );

    setRainbowJobState(jobId, {
      status: "completed",
      progress: 1,
      stage: "completed",
      result: output,
    });
    const clipUrl = toStr(
      output?.output?.animationPlan?.clipUrl ||
        output?.output?.animationPlan?.clip?.clipUrl ||
        output?.clipUrl ||
        output?.video_url,
      ""
    );
    console.log("[YimmaMagicJobComplete]", {
      jobId,
      requestId: toStr(job.requestId, ""),
      subjectLabel: job.subjectLabel,
      drawingSignature: toStr(job.drawingSignature, ""),
      title: toStr(output?.output?.title || output?.title, ""),
      clipName: clipUrl ? path.basename(clipUrl) : "",
      renderFamily: toStr(
        output?.output?.provider_meta?.drawingBrain?.renderFamily ||
          output?.provider_meta?.drawingBrain?.renderFamily,
        ""
      ),
      worldVariant: toStr(
        output?.output?.provider_meta?.drawingBrain?.worldVariant ||
          output?.provider_meta?.drawingBrain?.worldVariant,
        ""
      ),
      resultSource: "fresh_generation",
    });
  } catch (error) {
    if (job.subjectLabel === "person") {
      console.error("[YimmaPersonJobError]", {
        jobId,
        subjectLabel: toStr(job.subjectLabel, ""),
        drawingSignature: toStr(job.drawingSignature, ""),
        requestId: toStr(job.requestId, ""),
        stage: toStr(job.stage, "generating_animation"),
        message: toStr(error?.message, String(error || "")),
        stack: String(error?.stack || "").split("\n").slice(0, 8).join("\n"),
      });
    }
    setRainbowJobState(jobId, {
      status: "failed",
      progress: 1,
      stage: "failed",
      error: toStr(error?.message, "rainbow_generation_failed"),
    });
  }
}

function enqueueRainbowJob(input, options = {}) {
  pruneExpiredRainbowJobs();
  const guessedSubject = cleanSubjectLabel(
    input?.drawing?.subjectGuess ||
      (Array.isArray(input?.drawing?.recognizedSubjects) ? input.drawing.recognizedSubjects[0] : "") ||
      "rainbow"
  );
  const id = createRainbowJobId();
  const now = Date.now();
  const job = {
    id,
    subjectLabel: ASYNC_MAGIC_SUBJECTS.has(guessedSubject) ? guessedSubject : "rainbow",
    requestId: toStr(input?.requestId, "") || `magic_req_${now}_${Math.random().toString(36).slice(2, 8)}`,
    drawingSignature: toStr(input?.drawing?.signature, ""),
    status: "queued",
    createdAt: now,
    updatedAt: now,
    progress: 0.04,
    stage: "queued",
    error: "",
    input,
    options,
    result: null,
  };
  rainbowJobs.set(id, job);
  console.log("[YimmaMagicJobCreate]", {
    jobId: id,
    requestId: job.requestId,
    subjectLabel: job.subjectLabel,
    drawingSignature: job.drawingSignature,
    sourceSubjectGuess: toStr(input?.drawing?.subjectGuess, ""),
    sourceRecognizedSubjects: safeArr(input?.drawing?.recognizedSubjects),
    baseUrl: toStr(options?.baseUrl, ""),
  });
  setTimeout(() => {
    runRainbowJob(id).catch((error) => {
      setRainbowJobState(id, {
        status: "failed",
        progress: 1,
        stage: "failed",
        error: toStr(error?.message, "rainbow_generation_failed"),
      });
    });
  }, 0);
  return job;
}

function canUseAsyncMagicSubject(subject) {
  return ASYNC_MAGIC_SUBJECTS.has(cleanSubjectLabel(subject || ""));
}

function buildCloudRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const confidence = Math.max(
    0,
    Math.min(
      0.94,
      (String(subjectGuess || "").toLowerCase() === "cloud" ? 0.42 : 0) +
        (safeArr(recognizedSubjects).includes("cloud") ? 0.18 : 0) +
        (drawingEssence && drawingEssence.layout === "top" ? 0.1 : 0) +
        (drawingEssence && drawingEssence.silhouette === "wide" ? 0.08 : 0) +
        (summary.archLikeCount >= 1 ? 0.1 : 0) +
        (summary.colorTags.includes("blue") || summary.colorTags.includes("black") ? 0.08 : 0)
    )
  );
  return {
    matched: confidence >= 0.58,
    confidence,
    supports: uniqStrings(["breeze", summary.colorTags.includes("blue") ? "rain" : "sun"], 3),
  };
}

function buildSunRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const confidence = Math.max(
    0,
    Math.min(
      0.94,
      (String(subjectGuess || "").toLowerCase() === "sun" ? 0.46 : 0) +
        (safeArr(recognizedSubjects).includes("sun") ? 0.16 : 0) +
        (summary.colorTags.includes("yellow") || summary.colorTags.includes("orange") ? 0.2 : 0) +
        (drawingEssence && drawingEssence.layout === "top" ? 0.08 : 0)
    )
  );
  return {
    matched: confidence >= 0.58,
    confidence,
    supports: uniqStrings(["warm_light", "cloud"], 3),
  };
}

function buildTreeRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const confidence = Math.max(
    0,
    Math.min(
      0.94,
      (String(subjectGuess || "").toLowerCase() === "tree" ? 0.44 : 0) +
        (safeArr(recognizedSubjects).includes("tree") ? 0.16 : 0) +
        (drawingEssence && drawingEssence.silhouette === "tall" ? 0.14 : 0) +
        (drawingEssence && drawingEssence.layout === "bottom" ? 0.08 : 0) +
        (summary.colorTags.includes("green") ? 0.12 : 0)
    )
  );
  return {
    matched: confidence >= 0.58,
    confidence,
    supports: uniqStrings(["ground", "leaves", "bird"], 4),
  };
}

function buildHouseRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const confidence = Math.max(
    0,
    Math.min(
      0.94,
      (String(subjectGuess || "").toLowerCase() === "house" ? 0.46 : 0) +
        (safeArr(recognizedSubjects).includes("house") ? 0.16 : 0) +
        (summary.colorTags.includes("black") ? 0.08 : 0) +
        (drawingEssence && drawingEssence.layout === "bottom" ? 0.08 : 0)
    )
  );
  return {
    matched: confidence >= 0.58,
    confidence,
    supports: uniqStrings(["path", "window_glow", "yard", safeArr(recognizedSubjects).includes("person") ? "person" : ""], 4),
  };
}

function buildPersonRecognition(summary, drawingEssence, subjectGuess, recognizedSubjects) {
  const confidence = Math.max(
    0,
    Math.min(
      0.94,
      ((String(subjectGuess || "").toLowerCase() === "person" || String(subjectGuess || "").toLowerCase() === "face") ? 0.46 : 0) +
        ((safeArr(recognizedSubjects).includes("person") || safeArr(recognizedSubjects).includes("face")) ? 0.16 : 0) +
        (drawingEssence && drawingEssence.complexity === "detailed" ? 0.1 : 0) +
        (drawingEssence && drawingEssence.silhouette === "tall" ? 0.08 : 0)
    )
  );
  return {
    matched: confidence >= 0.58,
    confidence,
    supports: uniqStrings(["friend", "home"], 3),
  };
}

function buildMagicRecognition(input) {
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const base = chooseAnimateSubject(input);
  const brain = base.drawingBrain || getLiveMagicBrain(input);
  const drawingEssence =
    drawing && typeof drawing.drawingEssence === "object" ? drawing.drawingEssence : null;
  const strokeProfile = brain.strokeProfile || {};
  const subjectLabel = mapBrainTypeToRenderableSubject(brain.primary || base.subjectLabel || "unknown");
  const recognizedSubjects = normalizeAnimateSubjects([
    subjectLabel,
    ...safeArr(brain.recognizedTypes),
    ...base.recognizedSubjects,
  ], subjectLabel);
  const topCandidates = Array.isArray(brain.candidates) ? brain.candidates.slice(0, 4) : [];
  const recognizedObjects = [];

  recognizedObjects.push({
    id: `hero_${subjectLabel || "drawing"}`,
    label: subjectLabel || "drawing",
    confidence: Number(toNum(brain.confidence, 0.35).toFixed(2)),
    role: "hero",
    bbox:
      drawingEssence && drawingEssence.silhouette === "tall"
        ? { x: 0.28, y: 0.16, width: 0.38, height: 0.66 }
        : { x: 0.14, y: 0.14, width: 0.72, height: 0.52 },
    feelingHint:
      brain.mood === "cozy"
        ? "calm"
        : brain.mood === "energetic" || brain.mood === "adventurous"
          ? "curious"
          : brain.mood === "magical"
            ? "happy"
            : "calm",
    motionHint:
      brain.anchorMode === "road"
        ? "glide"
        : brain.anchorMode === "sky" || brain.anchorMode === "floating"
          ? "drift"
          : brain.anchorMode === "water"
            ? "float"
            : brain.anchorMode === "ground"
              ? "grow"
              : "wave",
  });

  for (let index = 1; index < topCandidates.length; index += 1) {
    const candidate = topCandidates[index];
    recognizedObjects.push({
      id: `support_${candidate.type}_${index}`,
      label: candidate.type,
      confidence: Number(toNum(candidate.score, 0.2).toFixed(2)),
      role: "support",
      feelingHint:
        candidate.family === "fantasy" ? "happy" :
        candidate.family === "weather" || candidate.family === "underwater" ? "calm" :
        candidate.family === "vehicle" ? "curious" :
        "calm",
      motionHint:
        candidate.anchorMode === "sky" || candidate.anchorMode === "floating"
          ? "drift"
          : candidate.anchorMode === "road"
            ? "glide"
            : candidate.anchorMode === "water"
              ? "float"
              : candidate.anchorMode === "ground"
                ? "grow"
                : "wave",
    });
  }

  if (recognizedObjects.length === 1) {
    recognizedObjects.push(
      ...buildRecognizedObjects(subjectLabel, recognizedSubjects, drawingEssence)
        .filter((item) => item && item.label !== subjectLabel)
        .slice(0, 3)
    );
  }

  return {
    subjectLabel,
    recognizedSubjects,
    recognizedObjects,
    reasoning: {
      engineCase: `${subjectLabel || "abstract_magic"}_brain_v1`,
      candidates: topCandidates.map((item) => ({
        type: item.type,
        score: item.score,
        family: item.family,
      })),
      selectedFamily: brain.family,
      renderFamily: brain.renderFamily,
      worldVariant: brain.worldVariant,
      worldFamily: brain.worldFamily,
      anchorMode: brain.anchorMode,
      mood: brain.mood,
      fallbackReason: brain.ambiguity && brain.ambiguity.reason ? brain.ambiguity.reason : "",
      strokeSummary: {
        strokeCount: drawing && Array.isArray(drawing.strokes) ? drawing.strokes.length : 0,
        archLikeCount: toNum(strokeProfile.arcs, 0),
        colors: safeArr(strokeProfile.colorGrouping),
        loops: toNum(strokeProfile.loops, 0),
        zigzags: toNum(strokeProfile.zigzags, 0),
      },
    },
  };
}

function deriveAnimateMood(subject, drawingEssence, sceneCompletion) {
  if (subject === "rainbow" || subject === "sun" || subject === "heart") return "happy";
  if (subject === "cloud" || subject === "tree" || subject === "house") return "calm";
  if (drawingEssence && drawingEssence.energy === "active") return "curious";
  if (sceneCompletion && sceneCompletion.worldTag === "happy_day") return "happy";
  return "calm";
}

function deriveAnimateTheme(subject, sceneCompletion) {
  if (subject === "house") return "sharing";
  if (subject === "person" || subject === "heart") return "friendship";
  if (sceneCompletion && sceneCompletion.worldTag === "happy_day") return "feelings";
  if (subject === "tree" || subject === "cloud" || subject === "sun" || subject === "rainbow") return "feelings";
  return "friendship";
}

function deriveAnimateMotionStyle(subject, drawingEssence) {
  if (subject === "cloud" || subject === "balloon") return "drift";
  if (subject === "sun" || subject === "rainbow" || subject === "star") return "hero";
  if (subject === "tree" || subject === "house") return "gentle";
  if (drawingEssence && drawingEssence.energy === "active") return "bounce";
  return "gentle";
}

function hasRecognized(recognizedSubjects, value) {
  return uniqStrings(recognizedSubjects, 8).includes(String(value || "").trim().toLowerCase());
}

function buildRecognizedObjects(subject, recognizedSubjects, drawingEssence) {
  const subjects = uniqStrings([subject, ...safeArr(recognizedSubjects)], 8);
  const heroBbox =
    drawingEssence && drawingEssence.layout === "top"
      ? { x: 0.12, y: 0.1, width: 0.76, height: 0.34 }
      : drawingEssence && drawingEssence.silhouette === "tall"
        ? { x: 0.28, y: 0.18, width: 0.38, height: 0.62 }
        : { x: 0.14, y: 0.18, width: 0.72, height: 0.46 };

  const objects = [
    {
      id: `hero_${subject || "drawing"}`,
      label: subject || "unknown",
      confidence: 0.98,
      role: "hero",
      bbox: heroBbox,
      feelingHint:
        subject === "rainbow" || subject === "sun"
          ? "happy"
          : subject === "cloud" || subject === "tree" || subject === "house"
            ? "calm"
            : drawingEssence && drawingEssence.energy === "active"
              ? "curious"
              : "calm",
      motionHint:
        subject === "rainbow"
          ? "glow"
          : subject === "cloud"
            ? "float"
            : subject === "sun"
              ? "glow"
              : subject === "tree"
                ? "sway"
                : subject === "house"
                  ? "grow"
                  : subject === "person"
                    ? "wave"
                    : drawingEssence && drawingEssence.energy === "active"
                      ? "bounce"
                      : "drift",
    },
  ];

  const supportMap = {
    rainbow: [
      { label: "sun", confidence: 0.81, bbox: { x: 0.68, y: 0.1, width: 0.17, height: 0.17 } },
      { label: "house", confidence: 0.66, bbox: { x: 0.56, y: 0.64, width: 0.18, height: 0.18 } },
      { label: "tree", confidence: 0.58, bbox: { x: 0.2, y: 0.62, width: 0.17, height: 0.22 } },
    ],
    cloud: [
      { label: "sun", confidence: 0.61, bbox: { x: 0.7, y: 0.14, width: 0.14, height: 0.14 } },
      { label: "bird", confidence: 0.52, bbox: { x: 0.24, y: 0.28, width: 0.1, height: 0.1 } },
    ],
    sun: [
      { label: "cloud", confidence: 0.58, bbox: { x: 0.16, y: 0.18, width: 0.2, height: 0.12 } },
      { label: "tree", confidence: 0.42, bbox: { x: 0.18, y: 0.66, width: 0.18, height: 0.2 } },
    ],
    tree: [
      { label: "bird", confidence: 0.61, bbox: { x: 0.7, y: 0.2, width: 0.1, height: 0.1 } },
      { label: "flower", confidence: 0.49, bbox: { x: 0.22, y: 0.75, width: 0.12, height: 0.1 } },
    ],
    house: [
      { label: "path", confidence: 0.83, bbox: { x: 0.44, y: 0.68, width: 0.18, height: 0.18 } },
      { label: "person", confidence: 0.56, bbox: { x: 0.72, y: 0.6, width: 0.12, height: 0.22 } },
    ],
    person: [
      { label: "house", confidence: 0.48, bbox: { x: 0.14, y: 0.52, width: 0.18, height: 0.22 } },
      { label: "tree", confidence: 0.45, bbox: { x: 0.72, y: 0.5, width: 0.16, height: 0.26 } },
    ],
  };

  for (const item of safeArr(supportMap[subject] || [])) {
    if (subjects.includes(item.label) || subject === "rainbow") {
      objects.push({
        id: `support_${item.label}`,
        label: item.label,
        confidence: item.confidence,
        role: "support",
        bbox: item.bbox,
      });
    }
  }

  return objects;
}

function buildStoryWorld(subject, sceneCompletion, drawingEssence) {
  const objectIntent = arguments[3] || null;
  const intentSupports = safeArr(objectIntent && objectIntent.supportingObjects);
  const useObjectIntent =
    objectIntent &&
    objectIntent.subject === subject &&
    !PROTECTED_OBJECT_INTENT_SUBJECTS.has(subject);
  if (subject === "rainbow") {
    const targets = safeArr(sceneCompletion && sceneCompletion.elements);
    return {
      worldFamily: "sky_world",
      setting: targets.includes("cloud") ? "after_rain" : "bright_day",
      emotionalGoal: "joy",
      communicationIntent: "notice",
      completionTargets: uniqStrings(["sun", "house", "tree", ...targets], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "cloud") {
    return {
      worldFamily: "sky_world",
      setting: "after_rain",
      emotionalGoal: "calm",
      communicationIntent: "describe",
      completionTargets: uniqStrings(["breeze", "sun", "rain", ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "sun") {
    return {
      worldFamily: "sky_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "bright_day") : "bright_day",
      emotionalGoal: "joy",
      communicationIntent: "notice",
      completionTargets: uniqStrings(["rays", "cloud", "warm_light", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "bird") {
    return {
      worldFamily: "sky_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "gentle_breeze_day") : "gentle_breeze_day",
      emotionalGoal: "curiosity",
      communicationIntent: "describe",
      completionTargets: uniqStrings(["breeze", "branch", "soft_cloud", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "fish") {
    return {
      worldFamily: "underwater_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "calm_reef") : "calm_reef",
      emotionalGoal: "calm",
      communicationIntent: "describe",
      completionTargets: uniqStrings(["bubbles", "water_plants", "soft_light", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "star") {
    return {
      worldFamily: "night_sky_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "dreamy_night") : "dreamy_night",
      emotionalGoal: "wonder",
      communicationIntent: "notice",
      completionTargets: uniqStrings(["moon", "soft_cloud", "sparkles", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "ball") {
    return {
      worldFamily: "play_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "playground_bounce_space") : "playground_bounce_space",
      emotionalGoal: "joy",
      communicationIntent: "join_play",
      completionTargets: uniqStrings(["play_path", "bounce", "friend_space", "soft_grass", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "dog") {
    return {
      worldFamily: "park_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "friendly_dog_park") : "friendly_dog_park",
      emotionalGoal: "joy",
      communicationIntent: "connect",
      completionTargets: uniqStrings(["path", "tree", "friend", "pet_companion", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "cat") {
    return {
      worldFamily: "cozy_home_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "cozy_window_corner") : "cozy_window_corner",
      emotionalGoal: "calm",
      communicationIntent: "notice",
      completionTargets: uniqStrings(["window_light", "cushion", "cozy_corner", "soft_home", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "moon") {
    return {
      worldFamily: "night_sky_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "sleepy_night") : "sleepy_night",
      emotionalGoal: "sleepy",
      communicationIntent: "feel",
      completionTargets: uniqStrings(["stars", "soft_cloud", "night_glow", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "boat") {
    return {
      worldFamily: "water_world",
      setting: useObjectIntent ? toStr(objectIntent.environment, "calm_lake_harbor") : "calm_lake_harbor",
      emotionalGoal: "calm",
      communicationIntent: "imagine_next",
      completionTargets: uniqStrings(["shore", "breeze", "water_light", "dock", ...intentSupports, ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "tree") {
    return {
      worldFamily: "nature_world",
      setting: "gentle_garden",
      emotionalGoal: "calm",
      communicationIntent: "describe",
      completionTargets: uniqStrings(["ground", "leaves", "bird", ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "house") {
    return {
      worldFamily: "home_world",
      setting: "safe_home",
      emotionalGoal: "safety",
      communicationIntent: "share",
      completionTargets: uniqStrings(["path", "window_glow", "yard", ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  if (subject === "person" || subject === "face") {
    return {
      worldFamily: "character_world",
      setting: "imagination_space",
      emotionalGoal: "connection",
      communicationIntent: "feel",
      completionTargets: uniqStrings(["friend", "home", ...safeArr(sceneCompletion && sceneCompletion.elements)], 6),
      visualStyle: "child_drawing_preserved",
    };
  }
  return {
    worldFamily:
      drawingEssence && drawingEssence.layout === "top"
        ? "sky_world"
        : drawingEssence && drawingEssence.silhouette === "tall"
          ? "nature_world"
          : "imagination_world",
    setting: "imagination_space",
    emotionalGoal: drawingEssence && drawingEssence.energy === "active" ? "wonder" : "calm",
    communicationIntent: "imagine_next",
    completionTargets: uniqStrings(safeArr(sceneCompletion && sceneCompletion.elements), 6),
    visualStyle: "child_drawing_preserved",
  };
}

function buildAnimateSceneCompletion(subject, recognizedSubjects, drawingEssence) {
  const objectIntent = arguments[3] || null;
  const intentSupports = safeArr(objectIntent && objectIntent.supportingObjects);
  const intentStory = objectIntent && objectIntent.childStory ? objectIntent.childStory : null;
  const useObjectIntent =
    objectIntent &&
    objectIntent.subject === subject &&
    !PROTECTED_OBJECT_INTENT_SUBJECTS.has(subject);
  const extras = uniqStrings(recognizedSubjects.filter((item) => item !== subject), 6);
  const base = {
    elements: extras.slice(0, 3),
    worldTag: "imagination_world",
    feelingLine: "A gentle story is starting.",
    storyLine: "The drawing begins to build a world.",
  };

  if (subject === "rainbow") {
    const includeSun = hasRecognized(recognizedSubjects, "sun") || !extras.length;
    const includeTree = hasRecognized(recognizedSubjects, "tree");
    const includeHouse = hasRecognized(recognizedSubjects, "house") || !includeTree;
    const includeCloud = hasRecognized(recognizedSubjects, "cloud");
    return {
      elements: uniqStrings(
        [
          includeSun ? "sun" : "",
          includeHouse ? "house" : "",
          includeTree ? "tree" : "",
          includeCloud ? "cloud" : "",
          includeTree ? "ground" : "",
          "happy_sky",
          ...extras,
        ],
        6
      ),
      worldTag: includeCloud ? "after_rain_bright_day" : "happy_day",
      feelingLine: "The rainbow feels bright, beautiful, and full of joy.",
      storyLine: includeTree
        ? "A beautiful rainbow shines after the rain while the sun warms the day and a tree grows below."
        : includeHouse
          ? "A beautiful rainbow shines over a warm little house as the day turns happy and bright."
          : "A beautiful rainbow shines across the sky on a happy, beautiful day.",
    };
  }

  if (subject === "cloud") {
    return {
      elements: uniqStrings(["sun", "breeze", "rain", ...extras], 5),
      worldTag: "weather_day",
      feelingLine: "The cloud feels calm and gentle.",
      storyLine: "A soft cloud moves through the sky with breeze and weather all around it.",
    };
  }

  if (subject === "tree") {
    return {
      elements: uniqStrings(["ground", "leaves", "bird", ...extras], 5),
      worldTag: "nature_place",
      feelingLine: "The tree feels calm and strong.",
      storyLine: "A tree stands on the ground while leaves move and a little bird comes near.",
    };
  }

  if (subject === "house") {
    const includePerson = hasRecognized(recognizedSubjects, "person") || hasRecognized(recognizedSubjects, "face");
    return {
      elements: uniqStrings(
        ["path", "window_glow", "yard", includePerson ? "person" : "", ...extras],
        6
      ),
      worldTag: "safe_home",
      feelingLine: "The house feels warm and safe.",
      storyLine: includePerson
        ? "A little house glows softly with a safe yard, a path leading home, and someone nearby."
        : "A little house glows softly with a safe yard and a path leading home.",
    };
  }

  if (subject === "sun") {
    return {
      elements: uniqStrings(["cloud", "warm_light", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "bright_day") : "bright_day",
      feelingLine: intentStory?.emotionHint === "happy" ? "The sun feels warm, bright, and happy." : "The sun feels warm and bright.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Warm light fills the daytime sky around it.`
        : "The sun wakes the sky and fills the day with warm light.",
    };
  }

  if (subject === "bird") {
    return {
      elements: uniqStrings(["breeze", "branch", "soft_cloud", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "gentle_sky_place") : "gentle_sky_place",
      feelingLine: "The bird feels light, curious, and calm.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Breeze, sky, and a branch or nest feeling gather nearby.`
        : "A little bird glides through the air while breeze and a safe place appear nearby.",
    };
  }

  if (subject === "fish") {
    return {
      elements: uniqStrings(["bubbles", "water_plants", "soft_light", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "calm_underwater") : "calm_underwater",
      feelingLine: "The fish feels calm and gently alive in the water.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Bubbles, plants, and soft underwater light appear around it.`
        : "A fish swims through soft water while bubbles and water plants begin to appear around it.",
    };
  }

  if (subject === "star") {
    return {
      elements: uniqStrings(["moon", "soft_cloud", "night_sparkles", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "dreamy_night") : "dreamy_night",
      feelingLine: "The star feels dreamy, gentle, and safe.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Little lights and a soft nighttime sky gather around it.`
        : "A star twinkles in the night while little lights and soft clouds gather nearby.",
    };
  }

  if (subject === "ball") {
    return {
      elements: uniqStrings(["play_path", "bounce", "play_space", "soft_grass", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "playground_bounce_space") : "playground_bounce_space",
      feelingLine: "The ball feels playful, simple, and easy to join.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} The play space opens around it and the motion stays calm and easy to follow.`
        : "A ball rolls into a calm play space where it can bounce gently and invite simple turn-taking play.",
    };
  }

  if (subject === "dog") {
    return {
      elements: uniqStrings(["path", "tree", "friend", "pet_companion", "meadow", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "friendly_dog_park") : "friendly_dog_park",
      feelingLine: "The dog feels friendly, playful, and safe.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} A park, path, and companion feeling grow around it.`
        : "A dog steps into a friendly park with a path, a tree, and a companion feeling that makes the whole place feel safe and playful.",
    };
  }

  if (subject === "cat") {
    return {
      elements: uniqStrings(["window_light", "cushion", "cozy_corner", "soft_home", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "cozy_window_cat_home") : "cozy_window_cat_home",
      feelingLine: "The cat feels cozy, gentle, and calm.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Window light, a cushion, and a cozy corner gather around it.`
        : "A cat settles into a cozy home by the window where soft light, a cushion, and a quiet corner make the whole scene feel calm and warm.",
    };
  }

  if (subject === "moon") {
    return {
      elements: uniqStrings(["stars", "soft_cloud", "night_glow", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "sleepy_night") : "sleepy_night",
      feelingLine: "The moon feels calm, sleepy, and safe.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Soft clouds and little night lights gather nearby.`
        : "The moon rises into a dreamy night sky while stars and soft clouds begin to glow nearby.",
    };
  }

  if (subject === "boat") {
    return {
      elements: uniqStrings(["water", "shore", "breeze", "dock", "soft_sun", ...intentSupports, ...extras], 6),
      worldTag: useObjectIntent ? toStr(objectIntent.environment, "calm_lake_harbor") : "calm_lake_harbor",
      feelingLine: "The boat feels gentle, steady, and ready for a little journey.",
      storyLine: useObjectIntent && intentStory?.openingLine
        ? `${intentStory.openingLine} Calm water, shore, and a harbor feeling appear around it.`
        : "A boat floats on calm lake water while shore, breeze, and a little harbor feeling appear around it.",
    };
  }

  if (subject === "person" || subject === "face") {
    return {
      elements: uniqStrings(["friend", "home", ...extras], 5),
      worldTag: "friendship_world",
      feelingLine: "Someone is here and ready to connect.",
      storyLine: "A person appears in the story and the world gently opens around them.",
    };
  }

  if (drawingEssence && drawingEssence.silhouette === "wide" && drawingEssence.layout === "top") {
    return {
      elements: uniqStrings(["sun", "breeze", ...extras], 5),
      worldTag: "sky_world",
      feelingLine: "The drawing feels open and airy.",
      storyLine: "The drawing opens across the sky and invites a soft world around it.",
    };
  }

  if (drawingEssence && drawingEssence.silhouette === "tall") {
    return {
      elements: uniqStrings(["ground", "leaves", ...extras], 5),
      worldTag: "nature_world",
      feelingLine: "The drawing feels steady and grounded.",
      storyLine: "The drawing rises up from the ground and becomes part of a living place.",
    };
  }

  return {
    ...base,
    elements: uniqStrings(["sparkles", ...base.elements], 5),
    worldTag: drawingEssence && drawingEssence.energy === "active" ? "imagination_world" : "gentle_world",
  };
}

function buildAnimateStory(subject, completion, kidName) {
  const objectIntent = arguments[3] || null;
  const intentStory = objectIntent && objectIntent.childStory ? objectIntent.childStory : null;
  const useObjectIntent =
    objectIntent &&
    objectIntent.subject === subject &&
    !PROTECTED_OBJECT_INTENT_SUBJECTS.has(subject);
  const name = toStr(kidName, "friend").trim() || "friend";
  const elements = safeArr(completion && completion.elements);

  if (subject === "rainbow") {
    const hasTree = elements.includes("tree");
    const hasHouse = elements.includes("house");
    const hasCloud = elements.includes("cloud");
    return {
      title: "My Rainbow Story",
      story: `${name} sees a beautiful rainbow shine across the sky.${hasCloud ? " The rain has just passed and" : ""} A warm sun comes out, ${
        hasTree
          ? "a tree grows below"
          : hasHouse
            ? "a little house rests below"
            : "the whole sky opens wide"
      }, and the whole day feels happy, safe, and bright.`,
      beats: [
        hasCloud
          ? "The rainbow appears after the rain and stretches across the sky."
          : "The rainbow shines across the sky.",
        hasTree
          ? "A warm sun appears and the tree below begins to glow with the day."
          : hasHouse
            ? "A warm sun appears while a little house rests safely below."
            : "A warm sun appears and the day grows brighter.",
        hasTree
          ? "The rainbow, sun, and tree make a happy, beautiful day together."
          : hasHouse
            ? "A little house rests below the rainbow on a happy, beautiful day."
            : "The whole sky becomes a happy, beautiful day.",
      ],
      intro: "A beautiful rainbow is here after the rain.",
      openingLine: "Look at the rainbow. The day feels bright and happy.",
      prompt: "The rainbow shines across a happy, beautiful day.",
      emotionHint: "happy",
      emotionQuestion: "How does the rainbow make the day feel?",
    };
  }

  if (subject === "cloud") {
    return {
      title: "My Cloud Story",
      story: `${name} watches a soft cloud drift through the sky. Breeze moves around it, the weather changes gently, and the day feels calm and safe.`,
      beats: [
        "The cloud floats through the sky.",
        "A little breeze moves around the cloud.",
        "The day feels calm as the weather changes gently.",
      ],
      intro: "A soft cloud is in the sky.",
      openingLine: "The cloud moves gently across the day.",
      prompt: "The cloud floats through the sky.",
      emotionHint: "calm",
      emotionQuestion: "Does the cloud feel calm?",
    };
  }

  if (subject === "tree") {
    return {
      title: "My Tree Story",
      story: `${name} sees a tree standing on the ground with leaves moving around it. A little bird comes close, and the whole place feels calm and alive.`,
      beats: [
        "The tree stands tall on the ground.",
        "Leaves move gently around the tree.",
        "A little bird comes close and the place feels alive.",
      ],
      intro: "A tree is standing strong.",
      openingLine: "The tree is here, calm and steady.",
      prompt: "The tree sways in a calm place.",
      emotionHint: "calm",
      emotionQuestion: "How does the tree feel?",
    };
  }

  if (subject === "house") {
    const hasPerson = elements.includes("person");
    return {
      title: "My House Story",
      story: `${name} sees a little house with a warm window, a safe yard, and a path leading home.${hasPerson ? " Someone comes close to the house, and the story feels welcoming and calm." : " The story feels welcoming and calm."}`,
      beats: [
        "The little house glows softly.",
        hasPerson
          ? "A path leads to the house while someone comes close to the safe yard."
          : "A path leads to the house and the yard feels safe.",
        hasPerson ? "The home welcomes someone in." : "The home welcomes the story in.",
      ],
      intro: "A little house is here.",
      openingLine: "The house feels warm and safe.",
      prompt: "The house glows like a safe home.",
      emotionHint: "calm",
      emotionQuestion: "Does the house feel safe?",
    };
  }

  if (subject === "sun") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Sun Story") : "My Sun Story",
      story: useObjectIntent
        ? `${name} sees the sun warm the daytime sky. Soft light spreads out, the day opens gently, and the whole place feels bright, kind, and happy.`
        : `${name} sees the sun wake the sky with warm light. The whole day brightens and the story feels happy and full of warmth.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The sun wakes the sky.",
            "Warm light spreads across the day.",
            "The whole world feels brighter and happier.",
          ],
      intro: useObjectIntent ? "The sun is here in the daytime sky." : "The sun is shining.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The sun makes the day bright and warm.") : "The sun makes the day bright and warm.",
      prompt: useObjectIntent ? "The sun fills a warm happy daytime sky." : "The sun fills the day with warm light.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "happy") : "happy",
      emotionQuestion: "How does the sun feel?",
    };
  }

  if (subject === "bird") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Bird Story") : "My Bird Story",
      story: useObjectIntent
        ? `${name} sees a bird move into the open sky. Breeze carries it gently, and a branch or nest feeling waits nearby so the whole scene feels light, safe, and understood.`
        : `${name} sees a little bird move through the sky. A breeze carries it gently, a safe place appears nearby, and the whole scene feels light and open.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The bird glides into the sky.",
            "A soft breeze moves around the bird.",
            "A safe little place appears nearby as the day opens up.",
          ],
      intro: useObjectIntent ? "A bird is here in the sky." : "A little bird is here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The bird moves gently through the sky.") : "The bird moves gently through the sky.",
      prompt: useObjectIntent ? "The bird glides through an open sky with a branch or nest nearby." : "The bird glides through a calm sky story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "curious") : "curious",
      emotionQuestion: "How does the bird feel?",
    };
  }

  if (subject === "fish") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Fish Story") : "My Fish Story",
      story: useObjectIntent
        ? `${name} sees a fish swim through an underwater world. Bubbles, water plants, and soft blue light move around it, and the whole place feels calm and alive.`
        : `${name} sees a fish swim through calm water. Bubbles float nearby, water plants move softly, and the whole water world feels peaceful and alive.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The fish swims into the water.",
            "Little bubbles and water plants appear nearby.",
            "The whole underwater place feels calm and alive.",
          ],
      intro: useObjectIntent ? "A fish is here in the water." : "A fish is swimming here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The fish moves gently through the water.") : "The fish moves gently through the water.",
      prompt: useObjectIntent ? "The fish swims through a calm underwater world." : "The fish swims through a calm water story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "calm") : "calm",
      emotionQuestion: "Does the fish feel calm?",
    };
  }

  if (subject === "star") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Star Story") : "My Star Story",
      story: useObjectIntent
        ? `${name} sees a star twinkle in a nighttime sparkle sky. Little lights gather nearby, and the whole night feels dreamy, calm, and safe.`
        : `${name} sees a star twinkle softly in the sky. Little lights appear nearby, the night feels dreamy and safe, and the whole scene glows gently.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The star twinkles in the sky.",
            "Soft clouds and little lights gather nearby.",
            "The whole night feels dreamy and calm.",
          ],
      intro: useObjectIntent ? "A star is shining in the night sky." : "A star is shining softly.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The star glows in a calm night sky.") : "The star glows in a calm night sky.",
      prompt: useObjectIntent ? "The star twinkles in a nighttime sparkle sky." : "The star twinkles in a dreamy night story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "calm") : "calm",
      emotionQuestion: "How does the star feel?",
    };
  }

  if (subject === "ball") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Ball Story") : "My Ball Story",
      story: useObjectIntent
        ? `${name} sees a ball roll into a playground play space. It bounces gently, the play area opens around it, and the whole story feels playful, simple, and easy to join.`
        : `${name} sees a ball roll into a calm play space. It bounces gently, the playground opens around it, and the whole story feels playful, simple, and easy to join.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The ball rolls into the picture.",
            "The ball bounces gently in a small playground space.",
            "The play world opens and feels happy, calm, and easy to join.",
          ],
      intro: useObjectIntent ? "A ball is here in the play space." : "A ball is rolling here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The ball starts a playful little story.") : "The ball starts a playful little story.",
      prompt: useObjectIntent ? "The ball rolls and bounces in a playground play space." : "The ball rolls and bounces in a gentle play world.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "happy") : "happy",
      emotionQuestion: "Does the ball feel playful?",
    };
  }

  if (subject === "dog") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Dog Story") : "My Dog Story",
      story: useObjectIntent
        ? `${name} sees a friendly dog come near in a park. A path, tree, and pet companion feeling appear nearby, and the whole place feels playful, safe, and kind.`
        : `${name} sees a friendly dog step into the picture. A path, tree, and companion feeling appear nearby, the dog moves gently, and the whole place feels playful, safe, and kind.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The dog steps into the picture.",
            "A path and tree appear in the park nearby.",
            "The dog moves gently and makes the park feel playful, friendly, and safe.",
          ],
      intro: useObjectIntent ? "A dog is here in the park." : "A dog is here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The dog brings a friendly feeling into the story.") : "The dog brings a friendly feeling into the story.",
      prompt: useObjectIntent ? "The dog moves gently in a friendly park with a companion feeling." : "The dog moves gently in a safe playful outdoor place.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "happy") : "happy",
      emotionQuestion: "How does the dog feel?",
    };
  }

  if (subject === "cat") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Cat Story") : "My Cat Story",
      story: useObjectIntent
        ? `${name} sees a cat rest in a cozy home by the window. Soft light, a cushion, and a quiet corner make the whole place feel calm, warm, and safe.`
        : `${name} sees a cat appear in a cozy little place by the window. Soft light and a gentle home world open around it, and the whole scene feels calm, warm, and safe.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The cat appears in a cozy window place.",
            "Soft window light and a safe corner show up nearby.",
            "The whole home world feels gentle, warm, and calm.",
          ],
      intro: useObjectIntent ? "A cat is here by the window." : "A cat is here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The cat makes the place feel cozy and calm.") : "The cat makes the place feel cozy and calm.",
      prompt: useObjectIntent ? "The cat rests in a cozy home by the window." : "The cat rests in a soft cozy home story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "calm") : "calm",
      emotionQuestion: "Does the cat feel calm?",
    };
  }

  if (subject === "moon") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Moon Story") : "My Moon Story",
      story: useObjectIntent
        ? `${name} sees the moon rise into a calm bedtime night. Stars and soft clouds gather nearby, and the whole sky feels sleepy, safe, and understood.`
        : `${name} sees the moon rise softly into the night sky. Stars and clouds gather nearby, the sky grows sleepy and safe, and the whole story feels dreamy and calm.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The moon rises into the night sky.",
            "Little stars and soft clouds appear nearby.",
            "The whole night feels sleepy, calm, and safe.",
          ],
      intro: useObjectIntent ? "The moon is here in the bedtime sky." : "The moon is here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The moon makes the night feel calm and sleepy.") : "The moon makes the night feel calm and sleepy.",
      prompt: useObjectIntent ? "The moon glows in a calm bedtime night." : "The moon glows in a dreamy, safe night story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "sleepy") : "sleepy",
      emotionQuestion: "How does the moon feel?",
    };
  }

  if (subject === "boat") {
    return {
      title: useObjectIntent ? toStr(intentStory?.title, "My Boat Story") : "My Boat Story",
      story: useObjectIntent
        ? `${name} sees a boat float on calm lake water. A little harbor, shore, and breeze appear nearby, and the whole journey feels gentle, steady, and safe.`
        : `${name} sees a boat float on calm water. A little breeze moves, shore and harbor details appear nearby, and the whole journey feels gentle, steady, and safe.`,
      beats: useObjectIntent && Array.isArray(intentStory?.beats) && intentStory.beats.length
        ? intentStory.beats.slice(0, 3)
        : [
            "The boat floats on calm water.",
            "A little breeze, shore, and harbor place appear nearby.",
            "The journey feels gentle, steady, and safe.",
          ],
      intro: useObjectIntent ? "A boat is here on the water." : "A boat is here.",
      openingLine: useObjectIntent ? toStr(intentStory?.openingLine, "The boat glides through calm water.") : "The boat glides through calm water.",
      prompt: useObjectIntent ? "The boat floats gently on a calm lake harbor journey." : "The boat floats gently in a calm water story.",
      emotionHint: useObjectIntent ? toStr(intentStory?.emotionHint, "calm") : "calm",
      emotionQuestion: "Does the boat feel calm?",
    };
  }

  return {
    title: "My Drawing Story",
    story: `${name} watches the drawing come alive. ${completion.storyLine || "The drawing begins to build a gentle world."}`,
    beats: [
      completion.storyLine || "The drawing begins to build a gentle world.",
      completion.feelingLine || "The story feels calm and safe.",
      "The world becomes more alive as the story continues.",
    ],
    intro: "The drawing is coming alive.",
    openingLine: completion.feelingLine || "The drawing is here.",
    prompt: completion.storyLine || "The drawing becomes part of a new world.",
    emotionHint: subject === "unknown" ? "curious" : "calm",
    emotionQuestion: "How does it feel?",
  };
}

function buildPhase3SubjectProgram(subject, sceneCompletion, storyWorld, storyPack, recognizedObjects) {
  const objectIntent = arguments[5] || null;
  const supports = safeArr(recognizedObjects)
    .filter((item) => item && item.role === "support")
    .map((item) => item.label)
    .filter(Boolean);
  const intentSupports = safeArr(objectIntent && objectIntent.supportingObjects);
  const intentStory = objectIntent && objectIntent.childStory ? objectIntent.childStory : null;
  const intentBehavior = objectIntent && objectIntent.animationBehavior ? objectIntent.animationBehavior : null;
  const useObjectIntent =
    objectIntent &&
    objectIntent.subject === subject &&
    !PROTECTED_OBJECT_INTENT_SUBJECTS.has(subject);

  if (subject === "rainbow") {
    return {
      subjectProgram: "rainbow_phase3",
      preserve: [
        "keep the child's rainbow arc lines central",
        "preserve the hand-drawn color order and line identity",
      ],
      addAroundDrawing: uniqStrings(["sun", "house", "tree", "bright sky", ...supports], 6),
      emotionalIntent: "happy beautiful day after the rain",
      communicationGoal: "help the child notice beauty, joy, and safety",
      animationMoments: [
        "rainbow appears first",
        "sun warms the sky",
        "home and ground settle below",
        "the day feels bright, calm, and happy",
      ],
      narration: storyPack.story,
      clipGoal: "a child-led rainbow scene that feels warm, safe, and worth revisiting",
    };
  }

  if (subject === "cloud") {
    return {
      subjectProgram: "cloud_phase3",
      preserve: ["keep the child's cloud lines recognizable and soft"],
      addAroundDrawing: uniqStrings(["breeze", "soft rain", "sun", "open sky", ...supports], 6),
      emotionalIntent: "calm weather noticing",
      communicationGoal: "help the child describe movement, weather, and feeling",
      animationMoments: [
        "cloud drifts first",
        "breeze moves through the sky",
        "weather changes gently",
        "the sky feels calm and safe",
      ],
      narration: storyPack.story,
      clipGoal: "a gentle weather story built from the child's cloud",
    };
  }

  if (subject === "sun") {
    return {
      subjectProgram: "sun_phase3",
      preserve: ["keep the child's sun shape bright and central"],
      addAroundDrawing: uniqStrings(["rays", "warm light", "cloud", "ground", ...intentSupports, ...supports], 6),
      emotionalIntent: "warm bright joy",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child notice brightness, warmth, and morning energy",
      animationMoments: [
        "sun wakes the sky",
        "rays spread out",
        "the day brightens below",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the whole world feels warm",
      ],
      narration: storyPack.story,
      clipGoal: "a bright child-led sun scene with warmth and joy",
    };
  }

  if (subject === "tree") {
    return {
      subjectProgram: "tree_phase3",
      preserve: ["keep the child's tree shape grounded and steady"],
      addAroundDrawing: uniqStrings(["ground", "leaves", "bird", "gentle sky", ...supports], 6),
      emotionalIntent: "steady calm nature",
      communicationGoal: "help the child describe calm, growth, and nearby life",
      animationMoments: [
        "tree stands first",
        "leaves begin to move",
        "bird comes near",
        "the place feels alive and calm",
      ],
      narration: storyPack.story,
      clipGoal: "a grounded nature story that grows from the child's tree",
    };
  }

  if (subject === "house") {
    return {
      subjectProgram: "house_phase3",
      preserve: ["keep the child's house shape central and recognizable"],
      addAroundDrawing: uniqStrings(["path", "window glow", "yard", "person", ...supports], 6),
      emotionalIntent: "safe welcoming home",
      communicationGoal: "help the child communicate safety, home, and who belongs nearby",
      animationMoments: [
        "house appears first",
        "window glows softly",
        "path and yard arrive",
        "the home feels welcoming and safe",
      ],
      narration: storyPack.story,
      clipGoal: "a safe home story led by the child's house",
    };
  }

  if (subject === "person" || subject === "face") {
    return {
      subjectProgram: "person_phase3",
      preserve: ["keep the child's person drawing central and expressive"],
      addAroundDrawing: uniqStrings(["friend", "home", "soft world", ...supports], 6),
      emotionalIntent: "connection and expression",
      communicationGoal: "help the child communicate feeling, action, and relationship",
      animationMoments: [
        "person appears first",
        "small movement shows expression",
        "a friend or safe place comes near",
        "the story opens around connection",
      ],
      narration: storyPack.story,
      clipGoal: "an expressive child-led character moment built from the child's person",
    };
  }

  if (subject === "bird") {
    return {
      subjectProgram: "bird_phase3",
      preserve: ["keep the child's bird shape light and recognizable"],
      addAroundDrawing: uniqStrings(["breeze", "branch", "soft cloud", ...intentSupports, ...supports], 6),
      emotionalIntent: "curious gentle flight",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child describe movement, sky, and where the bird might go",
      animationMoments: [
        "bird appears first",
        "breeze moves around it",
        "a safe place appears nearby",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the sky feels open and gentle",
      ],
      narration: storyPack.story,
      clipGoal: "a calm sky story led by the child's bird",
    };
  }

  if (subject === "fish") {
    return {
      subjectProgram: "fish_phase3",
      preserve: ["keep the child's fish shape central and easy to follow"],
      addAroundDrawing: uniqStrings(["bubbles", "water plants", "soft light", ...intentSupports, ...supports], 6),
      emotionalIntent: "calm underwater life",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child describe movement, water, and gentle discovery",
      animationMoments: [
        "fish appears first",
        "water begins to move",
        "bubbles and plants gather nearby",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the underwater place feels calm and alive",
      ],
      narration: storyPack.story,
      clipGoal: "a child-led underwater scene that stays calm and meaningful",
    };
  }

  if (subject === "star") {
    return {
      subjectProgram: "star_phase3",
      preserve: ["keep the child's star shape bright and central"],
      addAroundDrawing: uniqStrings(["moon", "soft cloud", "night sparkles", ...intentSupports, ...supports], 6),
      emotionalIntent: "dreamy safe wonder",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child notice light, night, and calm wonder",
      animationMoments: [
        "star appears first",
        "little lights gather nearby",
        "soft clouds drift through the night",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the sky feels dreamy and safe",
      ],
      narration: storyPack.story,
      clipGoal: "a gentle night story led by the child's star",
    };
  }

  if (subject === "ball") {
    return {
      subjectProgram: "ball_phase3",
      preserve: ["keep the child's ball shape central and playful"],
      addAroundDrawing: uniqStrings(["play path", "bounce", "play space", "soft grass", ...intentSupports, ...supports], 6),
      emotionalIntent: "simple playful joy",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child join play and describe what happens next",
      animationMoments: [
        "ball appears first",
        "it rolls into the playground space",
        "it bounces gently",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the whole scene feels playful and easy to join",
      ],
      narration: storyPack.story,
      clipGoal: "a simple child-led play scene with calm motion",
    };
  }

  if (subject === "dog") {
    return {
      subjectProgram: "dog_phase3",
      preserve: ["keep the child's dog shape friendly and recognizable"],
      addAroundDrawing: uniqStrings(["path", "tree", "friend", "pet companion", "meadow", ...intentSupports, ...supports], 6),
      emotionalIntent: "friendly playful safety",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child communicate friendship, play, and gentle movement",
      animationMoments: [
        "dog appears first",
        "a path, tree, and park place come near",
        "the dog moves gently",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the place feels playful and kind",
      ],
      narration: storyPack.story,
      clipGoal: "a calm friendly dog story built from the child's drawing",
    };
  }

  if (subject === "cat") {
    return {
      subjectProgram: "cat_phase3",
      preserve: ["keep the child's cat shape cozy and recognizable"],
      addAroundDrawing: uniqStrings(["window light", "cushion", "cozy corner", "soft home", ...intentSupports, ...supports], 6),
      emotionalIntent: "cozy gentle calm",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child notice comfort, quiet, and gentle emotion",
      animationMoments: [
        "cat appears first",
        "window light softens the space",
        "the cat stretches and pauses",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the whole place feels cozy and calm",
      ],
      narration: storyPack.story,
      clipGoal: "a soft cozy cat story that feels safe and calm",
    };
  }

  if (subject === "moon") {
    return {
      subjectProgram: "moon_phase3",
      preserve: ["keep the child's moon shape bright and central"],
      addAroundDrawing: uniqStrings(["stars", "soft cloud", "night glow", ...intentSupports, ...supports], 6),
      emotionalIntent: "sleepy calm wonder",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child communicate bedtime calm and dreamy feeling",
      animationMoments: [
        "moon appears first",
        "stars gather nearby",
        "soft clouds drift through the night",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the sky feels sleepy and safe",
      ],
      narration: storyPack.story,
      clipGoal: "a dreamy bedtime-style moon story that stays gentle",
    };
  }

  if (subject === "boat") {
    return {
      subjectProgram: "boat_phase3",
      preserve: ["keep the child's boat shape central and steady on the water"],
      addAroundDrawing: uniqStrings(["water", "shore", "dock", "breeze", "soft sun", ...intentSupports, ...supports], 6),
      emotionalIntent: "gentle steady journey",
      communicationGoal: useObjectIntent && intentStory?.communicationGoal ? intentStory.communicationGoal : "help the child imagine where the boat goes and what surrounds it",
      animationMoments: [
        "boat appears first",
        "water settles around it",
        "breeze, shore, and harbor details come near",
        useObjectIntent && intentBehavior?.profile ? `animation profile: ${intentBehavior.profile}` : "the journey feels gentle and safe",
      ],
      narration: storyPack.story,
      clipGoal: "a calm water journey led by the child's boat drawing",
    };
  }

  return {
    subjectProgram: "generic_phase3",
    preserve: ["keep the child's drawing central and recognizable"],
    addAroundDrawing: uniqStrings(safeArr(sceneCompletion && sceneCompletion.elements), 6),
    emotionalIntent: storyWorld && storyWorld.emotionalGoal ? storyWorld.emotionalGoal : "calm wonder",
    communicationGoal:
      storyWorld && storyWorld.communicationIntent
        ? storyWorld.communicationIntent
        : "help the child imagine what happens next",
    animationMoments: [
      "the child drawing appears first",
      "the world grows around it",
      "the feeling becomes clearer",
      "the story opens into a next moment",
    ],
    narration: storyPack.story,
    clipGoal: "a child-led imaginative animation that preserves the drawing",
  };
}

function buildPhase3ProviderPayload(input) {
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const kid = input && typeof input === "object" ? input.kid || {} : {};
  const creativeDirection =
    input && typeof input === "object" ? input.creativeDirection || {} : {};
  const renderPreferences =
    input && typeof input === "object" ? input.renderPreferences || {} : {};
  const recognition = buildMagicRecognition(input);
  const { subjectLabel, recognizedSubjects, recognizedObjects } = recognition;
  const drawingBrain = getLiveMagicBrain(input);
  const drawingEssence =
    drawing && typeof drawing.drawingEssence === "object" ? drawing.drawingEssence : null;
  const objectIntent =
    drawing && drawing.objectIntent && typeof drawing.objectIntent === "object"
      ? drawing.objectIntent
      : null;
  const sceneCompletion = buildAnimateSceneCompletion(
    subjectLabel,
    recognizedSubjects,
    drawingEssence,
    objectIntent
  );
  const storyWorld = {
    ...buildStoryWorld(subjectLabel, sceneCompletion, drawingEssence, objectIntent),
    worldVariant: drawingBrain.worldVariant,
    mood: drawingBrain.mood,
    anchorMode: drawingBrain.anchorMode,
  };
  const storyPack = buildAnimateStory(subjectLabel, sceneCompletion, kid.name, objectIntent);
  const subjectProgram = buildPhase3SubjectProgram(
    subjectLabel,
    sceneCompletion,
    storyWorld,
    storyPack,
    recognizedObjects,
    objectIntent
  );

  return {
    ...input,
    capability: "magic_ai_v1",
    recognizedObjects,
    storyWorld,
    phase3Context: {
      heroSubject: subjectLabel,
      recognizedSubjects,
      recognizedObjects,
      drawingBrain,
      sceneCompletion,
      storyWorld,
      story: {
        title: storyPack.title,
        intro: storyPack.intro,
        openingLine: storyPack.openingLine,
        beats: storyPack.beats,
        story: storyPack.story,
        prompt: storyPack.prompt,
      },
      subjectProgram,
      providerInstructions: {
        keepDrawingAsHero: creativeDirection.keepDrawingAsHero !== false,
        preserveChildStyle: creativeDirection.preserveChildStyle !== false,
        completeSceneAroundDrawing: creativeDirection.completeSceneAroundDrawing !== false,
        uniquenessTarget: creativeDirection.uniquenessTarget || "fresh_each_time",
        target: renderPreferences.target || "generated_clip",
        maxDurationSec: renderPreferences.maxDurationSec || 8,
        safetyStyle: renderPreferences.safetyStyle || "balanced",
      },
    },
  };
}

function buildSemanticFramesForAnimate(subject, completion, storyPack, motionStyle) {
  const template =
    subject === "rainbow"
      ? "rainbow_day"
      : subject === "cloud"
        ? "sky_drift"
        : subject === "sun"
          ? "sun_bloom"
          : subject === "tree"
            ? "rooted_sway"
            : subject === "house"
              ? "safe_home"
              : subject === "person" || subject === "face"
                ? "close_character"
                : "active_imagination";

  const world =
    subject === "rainbow" || subject === "cloud" || subject === "sun"
      ? "sky_world"
      : subject === "tree"
        ? "nature_world"
        : subject === "house"
          ? "home_world"
          : subject === "person" || subject === "face"
            ? "character_world"
            : "imagination_world";

  const props = uniqStrings([
    `subject:${subject}`,
    `world:${world}`,
    `template:${template}`,
    completion.worldTag ? `worldtag:${completion.worldTag}` : "",
    ...(safeArr(completion.elements).map((item) => `support:${item}`)),
  ], 10);

  if (subject === "rainbow") {
    const supportSets = [
      ["happy_sky"],
      uniqStrings(["sun", "warm_light", "happy_sky"], 6),
      uniqStrings(
        [
          "sun",
          completion.elements.includes("tree") ? "tree" : "",
          completion.elements.includes("house") ? "house" : "",
          completion.elements.includes("ground") ? "ground" : "",
          "happy_sky",
        ],
        6
      ),
      uniqStrings(["sun", ...completion.elements, "sparkles"], 8),
    ];

    return [
      {
        id: "wake_up",
        label: "Rainbow",
        durationMs: 700,
        motion: "rainbow_day",
        caption: storyPack.beats[0],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), ...supportSets[0].map((item) => `support:${item}`)], 14),
      },
      {
        id: "sun_arrives",
        label: "Sun",
        durationMs: 950,
        motion: "celebrate",
        caption: storyPack.beats[1],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), ...supportSets[1].map((item) => `support:${item}`)], 14),
      },
      {
        id: "world_completes",
        label: completion.elements.includes("tree") ? "Tree" : "Home",
        durationMs: 1100,
        motion: completion.elements.includes("tree") ? "gentle" : "hold",
        caption: storyPack.beats[2],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), ...supportSets[2].map((item) => `support:${item}`)], 14),
      },
      {
        id: "happy_day",
        label: "Beautiful day",
        durationMs: 1250,
        motion: motionStyle,
        caption: storyPack.story,
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), ...supportSets[3].map((item) => `support:${item}`)], 14),
      },
    ];
  }

  if (subject === "house" && completion.elements.includes("person")) {
    return [
      {
        id: "house_wakes",
        label: "House",
        durationMs: 850,
        motion: "safe_home",
        caption: storyPack.beats[0],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), "support:window_glow"], 12),
      },
      {
        id: "path_opens",
        label: "Path",
        durationMs: 950,
        motion: "step",
        caption: storyPack.beats[1],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), "support:window_glow", "support:path", "support:yard"], 12),
      },
      {
        id: "person_arrives",
        label: "Person",
        durationMs: 1050,
        motion: "person_move",
        caption: storyPack.beats[2],
        props: uniqStrings([...props.filter((item) => !item.startsWith("support:")), "support:window_glow", "support:path", "support:yard", "support:person"], 12),
      },
    ];
  }

  return [
    {
      id: "wake_up",
      label: "Wake up",
      durationMs: subject === "rainbow" ? 700 : 850,
      motion: template,
      caption: storyPack.intro,
      props,
    },
    {
      id: "come_alive",
      label: "Come alive",
      durationMs: 1100,
      motion: motionStyle,
      caption: storyPack.openingLine,
      props,
    },
    {
      id: "story_begins",
      label: "Story begins",
      durationMs: 1500,
      motion: motionStyle,
      caption: storyPack.beats[storyPack.beats.length - 1] || storyPack.prompt,
      props,
    },
  ];
}

function buildAnimateOutput(input, options = {}) {
  const kid = input && typeof input === "object" ? input.kid || {} : {};
  const drawing = input && typeof input === "object" ? input.drawing || {} : {};
  const renderPreferences =
    input && typeof input === "object" ? input.renderPreferences || {} : {};
  const baseUrl = toStr(options.baseUrl, "").replace(/\/+$/, "");

  const recognition = buildMagicRecognition(input);
  const { subjectLabel, recognizedSubjects } = recognition;
  const drawingEssence =
    drawing && typeof drawing.drawingEssence === "object" ? drawing.drawingEssence : null;
  const objectIntent =
    drawing && drawing.objectIntent && typeof drawing.objectIntent === "object"
      ? drawing.objectIntent
      : null;
  const recognizedObjects = recognition.recognizedObjects;
  const sceneCompletion = buildAnimateSceneCompletion(
    subjectLabel,
    recognizedSubjects,
    drawingEssence,
    objectIntent
  );
  const storyWorld = buildStoryWorld(subjectLabel, sceneCompletion, drawingEssence, objectIntent);
  const mood = deriveAnimateMood(subjectLabel, drawingEssence, sceneCompletion);
  const theme = deriveAnimateTheme(subjectLabel, sceneCompletion);
  const motionStyle = deriveAnimateMotionStyle(subjectLabel, drawingEssence);
  const storyPack = buildAnimateStory(subjectLabel, sceneCompletion, kid.name, objectIntent);
  const engine =
    renderPreferences && renderPreferences.target === "generated_clip"
      ? "generated_clip"
      : "semantic_story";
  const sampleRainbowClipPath = path.join(SAMPLE_MEDIA_DIR, "magic_bg.mp4");
  const canUseSampleRainbowClip =
    engine === "generated_clip" &&
    subjectLabel === "rainbow" &&
    !!baseUrl &&
    fs.existsSync(sampleRainbowClipPath);
  const animationPlan = canUseSampleRainbowClip
    ? {
        engine: "generated_clip",
        visualApproach: "generated_clip_child_led",
        clipUrl: `${baseUrl}/media/magic_bg.mp4`,
        posterUrl: undefined,
        durationSec: 6,
        clip: {
          clipUrl: `${baseUrl}/media/magic_bg.mp4`,
          posterUrl: undefined,
          durationSec: 6,
          mimeType: "video/mp4",
          audioMode: "music_only",
        },
        sceneFrames: buildSemanticFramesForAnimate(
          subjectLabel,
          sceneCompletion,
          storyPack,
          motionStyle
        ),
      }
      : {
        engine: "semantic_story",
        visualApproach: "animate_completed_scene",
        durationSec: 3.3,
        sceneFrames: buildSemanticFramesForAnimate(
          subjectLabel,
          sceneCompletion,
          storyPack,
          motionStyle
        ),
      };

  return {
    version: "2026-04-26",
    requestId: toStr(input && input.requestId, ""),
    output: {
      title: storyPack.title,
      story: storyPack.story,
      beats: storyPack.beats,
      subjectLabel,
      recognizedSubjects,
      recognizedObjects,
      engineReasoning: recognition.reasoning,
      storyWorld,
      mood,
      theme,
      motionStyle,
      intro: storyPack.intro,
      openingLine: storyPack.openingLine,
      prompt: storyPack.prompt,
      emotionHint: storyPack.emotionHint,
      emotionQuestion: storyPack.emotionQuestion,
      sceneCompletion,
      animationPlan,
    },
    safety: {
      moderated: true,
      safeForKids: true,
      notes:
        canUseSampleRainbowClip
          ? ["sample generated_clip returned for rainbow proof-of-playback"]
          : engine === "generated_clip"
            ? ["generated_clip not available yet; semantic_story fallback returned"]
            : ["semantic_story generated locally on the server"],
      sensoryNotes: ["soft motion", "child drawing remains central"],
      engineCase: recognition.reasoning && recognition.reasoning.engineCase,
    },
  };
}

async function buildPhase3AnimateOutput(input, options = {}) {
  const wantsGeneratedClip =
    input &&
    input.renderPreferences &&
    input.renderPreferences.target === "generated_clip";
  let providerResult = null;
  const baseUrl = toStr(options.baseUrl, "").trim().replace(/\/+$/, "");
  const rainbowAiRecognition = buildRainbowAiRecognition(input);

  if (rainbowAiRecognition.matched) {
    const rainbowOutput = await buildRainbowAiOutput(input, options);
    const bridgedRainbow = withClipBridgeFields(rainbowOutput);
    const mergedRainbow = mergeProviderReasoning(
      bridgedRainbow,
      {
        phase:
          bridgedRainbow?.output?.animationPlan?.engine === "generated_clip"
            ? "phase3_rainbow_ai"
            : "phase3_rainbow_ai_story",
        providerStatus:
          bridgedRainbow?.output?.animationPlan?.engine === "generated_clip"
            ? "yimma_rainbow_generated_clip"
            : "yimma_rainbow_semantic_story",
        providerUrl: buildMockMagicProviderBaseUrl(baseUrl),
        engineCase: "rainbow_ai_v1",
      },
      "Yimma rainbow AI service handled this drawing directly"
    );
    return {
      ...mergedRainbow,
      debug: buildProviderDebugInfo(
        { ok: true, status: 200, body: mergedRainbow },
        mergedRainbow
      ),
    };
  }

  if (wantsGeneratedClip && MAGIC_PROVIDER_URL) {
    providerResult = await callExternalMagicProvider(input, options);
    if (providerResult && providerResult.ok && providerResponseHasGeneratedClip(providerResult.body)) {
      const bridged = withClipBridgeFields(providerResult.body);
      const merged = mergeProviderReasoning(
        bridged,
        {
          phase: "phase3_provider",
          providerStatus: "generated_clip",
          providerUrl: MAGIC_PROVIDER_URL,
        },
        "external generated_clip returned from Magic AI provider"
      );
      return {
        ...merged,
        debug: buildProviderDebugInfo(providerResult, merged),
      };
    }
  }

  if (wantsGeneratedClip && !MAGIC_PROVIDER_URL) {
    const mockBody = await buildMockMagicProviderAnimateResponse(input, { ...options, baseUrl });
    providerResult = {
      ok: true,
      status: 200,
      body: mockBody,
    };
    if (providerResponseHasGeneratedClip(mockBody)) {
      const bridged = withClipBridgeFields(mockBody);
      const merged = mergeProviderReasoning(
        bridged,
        {
          phase: "phase3_mock_provider",
          providerStatus: "mock_generated_clip",
          providerUrl: buildMockMagicProviderBaseUrl(baseUrl),
        },
        "Yimma mock provider returned a generated clip for local end-to-end testing"
      );
      return {
        ...merged,
        debug: buildProviderDebugInfo(providerResult, merged),
      };
    }
  }

  const local = buildAnimateOutput(input, options);
  if (wantsGeneratedClip) {
    const fallbackReasoning =
      local.output && local.output.engineReasoning && typeof local.output.engineReasoning === "object"
        ? local.output.engineReasoning
        : {};
    const merged = mergeProviderReasoning(
      local,
      {
        ...fallbackReasoning,
        phase: "phase3_fallback",
        providerStatus: MAGIC_PROVIDER_URL ? "semantic_fallback" : "provider_unconfigured",
      },
      MAGIC_PROVIDER_URL
        ? "external Magic AI provider did not return a generated clip; semantic fallback used"
        : "generated clip provider is not configured yet; semantic fallback used"
    );
    return {
      ...merged,
      debug: buildProviderDebugInfo(providerResult, merged),
    };
  }

  return {
    ...local,
    debug: buildProviderDebugInfo(providerResult, local),
  };
}

/* ============================================================
   ✅ Endpoints
   ============================================================ */

// Tier B/C: guess + ask
app.post("/v1/story", (req, res) => {
  try {
    const input = req.body || {};
    console.log("📥 /v1/story input:", input);

    const output = generateStoryOutput(input, { confirmedSubjectLabel: undefined });

    return res.json({ ok: true, input, output });
  } catch (err) {
    console.error("❌ /v1/story error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// Magic AI: semantic story now, generated clip later
app.post("/v1/animate", async (req, res) => {
  try {
    const input = req.body || {};
    console.log("📥 /v1/animate input:", {
      requestId: input.requestId,
      subjectGuess: input?.drawing?.subjectGuess,
      recognizedSubjects: input?.drawing?.recognizedSubjects,
      target: input?.renderPreferences?.target,
    });

    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";
    const output = await buildPhase3AnimateOutput(input, { baseUrl });

    return res.json({
      ok: true,
      ...output,
    });
  } catch (err) {
    console.error("❌ /v1/animate error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.post("/v1/rainbow/jobs", async (req, res) => {
  try {
    const input = req.body || {};
    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";
    const recognition = buildRainbowAiRecognition(input);

    if (!recognition.matched) {
      return res.status(400).json({
        ok: false,
        error: "rainbow_not_confident",
        message: "This drawing is not confidently recognized as a rainbow yet.",
        recognition,
      });
    }

    const job = enqueueRainbowJob(input, { baseUrl });
    return res.status(202).json({
      ok: true,
      job: buildRainbowJobPublic(job, baseUrl),
    });
  } catch (err) {
    console.error("❌ /v1/rainbow/jobs error:", err);
    return res.status(500).json({
      ok: false,
      error: "rainbow_job_create_failed",
      message: String(err?.message || err),
    });
  }
});

app.get("/v1/rainbow/jobs/:id", (req, res) => {
  try {
    pruneExpiredRainbowJobs();
    const job = rainbowJobs.get(toStr(req.params.id, ""));
    if (!job) {
      return res.status(404).json({
        ok: false,
        error: "rainbow_job_not_found",
      });
    }

    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";
    return res.json({
      ok: true,
      job: buildRainbowJobPublic(job, baseUrl),
    });
  } catch (err) {
    console.error("❌ /v1/rainbow/jobs/:id error:", err);
    return res.status(500).json({
      ok: false,
      error: "rainbow_job_status_failed",
      message: String(err?.message || err),
    });
  }
});

app.get("/v1/rainbow/jobs/:id/result", (req, res) => {
  try {
    pruneExpiredRainbowJobs();
    const job = rainbowJobs.get(toStr(req.params.id, ""));
    if (!job) {
      return res.status(404).json({
        ok: false,
        error: "rainbow_job_not_found",
      });
    }
    if (job.status !== "completed") {
      return res.status(409).json({
        ok: false,
        error: "rainbow_job_not_ready",
        job: {
          id: job.id,
          status: job.status,
          progress: job.progress,
          stage: job.stage,
          error: job.error || undefined,
        },
      });
    }

    return res.json({
      ok: true,
      job: {
        id: job.id,
        status: job.status,
        progress: job.progress,
        stage: job.stage,
      },
      result: job.result,
    });
  } catch (err) {
    console.error("❌ /v1/rainbow/jobs/:id/result error:", err);
    return res.status(500).json({
      ok: false,
      error: "rainbow_job_result_failed",
      message: String(err?.message || err),
    });
  }
});

["cloud", "sun", "tree", "house", "person", "car", "flower", "bird", "plane", "fish", "star", "ball", "dog", "cat", "moon", "boat", "rocket", "abstract_magic"].forEach((subject) => {
  app.post(`/v1/${subject}/jobs`, async (req, res) => {
    try {
      if (!canUseAsyncMagicSubject(subject)) {
        return res.status(400).json({
          ok: false,
          error: "subject_not_supported",
        });
      }
      const input = req.body || {};
      const host = req.get("host");
      const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
      const protocol = protocolHeader || req.protocol || "http";
      const baseUrl = host ? `${protocol}://${host}` : "";
      const normalizedInput = {
        ...input,
        drawing: {
          ...(input.drawing || {}),
          subjectGuess: subject,
          recognizedSubjects: uniqStrings([subject, ...safeArr(input?.drawing?.recognizedSubjects)], 6),
        },
      };
      const job = enqueueRainbowJob(normalizedInput, { baseUrl });
      job.subjectLabel = subject;
      rainbowJobs.set(job.id, job);
      return res.status(202).json({
        ok: true,
        job: buildRainbowJobPublic(job, baseUrl),
      });
    } catch (err) {
      console.error(`❌ /v1/${subject}/jobs error:`, err);
      return res.status(500).json({
        ok: false,
        error: "subject_job_create_failed",
        message: String(err?.message || err),
      });
    }
  });

  app.get(`/v1/${subject}/jobs/:id`, (req, res) => {
    try {
      const jobId = toStr(req.params?.id, "");
      const job = rainbowJobs.get(jobId);
      if (!job || job.subjectLabel !== subject) {
        return res.status(404).json({
          ok: false,
          error: "subject_job_not_found",
        });
      }
      const host = req.get("host");
      const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
      const protocol = protocolHeader || req.protocol || "http";
      const baseUrl = host ? `${protocol}://${host}` : "";
      return res.json({
        ok: true,
        job: buildRainbowJobPublic(job, baseUrl),
      });
    } catch (err) {
      console.error(`❌ /v1/${subject}/jobs/:id error:`, err);
      return res.status(500).json({
        ok: false,
        error: "subject_job_status_failed",
        message: String(err?.message || err),
      });
    }
  });

  app.get(`/v1/${subject}/jobs/:id/result`, (req, res) => {
    try {
      const jobId = toStr(req.params?.id, "");
      const job = rainbowJobs.get(jobId);
      if (!job || job.subjectLabel !== subject) {
        return res.status(404).json({
          ok: false,
          error: "subject_job_not_found",
        });
      }
      if (job.status !== "completed") {
        return res.status(409).json({
          ok: false,
          error: "subject_job_not_ready",
          status: job.status,
          stage: job.stage,
        });
      }
      if (!job.result) {
        return res.status(500).json({
          ok: false,
          error: "subject_job_missing_result",
        });
      }
      return res.json({
        ok: true,
        ...withClipBridgeFields(job.result),
        job: {
          id: job.id,
          status: job.status,
          subjectLabel: job.subjectLabel,
          requestId: toStr(job.requestId, ""),
          drawingSignature: toStr(job.drawingSignature, ""),
        },
      });
    } catch (err) {
      console.error(`❌ /v1/${subject}/jobs/:id/result error:`, err);
      return res.status(500).json({
        ok: false,
        error: "subject_job_result_failed",
        message: String(err?.message || err),
      });
    }
  });
});

app.post("/v1/rainbow/animate", async (req, res) => {
  try {
    const input = req.body || {};
    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";
    const output = await buildAsyncSubjectAiOutput("rainbow", input, { baseUrl });
    if (output?.output?.engineReasoning && typeof output.output.engineReasoning === "object") {
      output.output.engineReasoning.phase = "legacy_rainbow_animate";
    }
    if (output?.safety && typeof output.safety === "object") {
      output.safety.notes = uniqStrings(
        [
          "Legacy one-shot rainbow animate endpoint used; async job flow is preferred.",
          ...safeArr(output.safety.notes),
        ],
        6
      );
    }
    return res.json({
      ok: true,
      ...withClipBridgeFields(output),
    });
  } catch (err) {
    console.error("❌ /v1/rainbow/animate error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// Phase 3 mock provider: lets Yimma prove end-to-end AI clip playback
// before a real external model service is connected.
app.post("/mock-provider/v1/animate", (req, res) => {
  try {
    const input = req.body || {};
    const host = req.get("host");
    const protocolHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
    const protocol = protocolHeader || req.protocol || "http";
    const baseUrl = host ? `${protocol}://${host}` : "";
    Promise.resolve(buildMockMagicProviderAnimateResponse(input, { baseUrl })).then((output) => res.json({
      ok: true,
      provider: "yimma_mock_magic_provider",
      ...output,
    })).catch((err) => {
      console.error("❌ /mock-provider/v1/animate error:", err);
      return res.status(500).json({ ok: false, error: String(err?.message || err) });
    });
  } catch (err) {
    console.error("❌ /mock-provider/v1/animate error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// Tier C/D/E: confirm + lock + learn
app.post("/v1/story/confirm", (req, res) => {
  try {
    const input = req.body || {};
    console.log("📥 /v1/story/confirm input:", input);

    const name = toStr(input.name, "friend").slice(0, 24);
    const age = clamp(toNum(input.age, 6), 2, 14);

    const confirmed = cleanSubjectLabel(input.confirmedSubjectLabel);

    // ✅ Tier D/E: update memory BEFORE generating, so output reflects new lock + learned prefs
    updateKidMemoryOnConfirm({
      name,
      age,
      theme: cleanTheme(input.theme),
      vibe: cleanVibe(input.vibe),
      actors: summarizeActors(input.actors),
      confirmedLabel: confirmed !== "unknown" ? confirmed : "unknown",
    });

    const output = generateStoryOutput(input, { confirmedSubjectLabel: confirmed !== "unknown" ? confirmed : undefined });

    return res.json({ ok: true, input, output });
  } catch (err) {
    console.error("❌ /v1/story/confirm error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

/* ============================================================
   ✅ Tier E: Profile endpoints (optional but powerful)
   ============================================================ */

// Get profile snapshot for a kid
app.get("/v1/profile", (req, res) => {
  try {
    const name = toStr(req.query.name, "friend").slice(0, 24);
    const age = clamp(toNum(req.query.age, 6), 2, 14);
    const { key, mem } = getKidMem(name, age);

    return res.json({
      ok: true,
      kidKey: key,
      profile: {
        createdAt: mem.createdAt,
        updatedAt: mem.updatedAt,
        topSubjects: topN(mem.subjects, 5),
        topThemes: topN(mem.themes, 5),
        topVibes: topN(mem.vibes, 5),
        topActors: topN(mem.actors, 5),
        lastConfirmed: mem.lastConfirmed || null,
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// Update profile prefs (manual nudges)
// body: { name, age, prefer: { theme?, vibe?, actor?, subject? } }
app.post("/v1/profile/update", (req, res) => {
  try {
    const body = req.body || {};
    const name = toStr(body.name, "friend").slice(0, 24);
    const age = clamp(toNum(body.age, 6), 2, 14);
    const prefer = body.prefer && typeof body.prefer === "object" ? body.prefer : {};

    const { key, mem } = getKidMem(name, age);
    mem.updatedAt = Date.now();

    const subj = cleanSubjectLabel(prefer.subject);
    const theme = cleanTheme(prefer.theme);
    const vibe = cleanVibe(prefer.vibe);
    const actor = toStr(prefer.actor, "").toLowerCase();

    if (subj && subj !== "unknown") incCounter(mem.subjects, subj, 2);
    if (theme) incCounter(mem.themes, theme, 2);
    if (vibe) incCounter(mem.vibes, vibe, 2);
    if (actor) incCounter(mem.actors, actor, 2);

    saveMemoryDebounced();

    return res.json({
      ok: true,
      kidKey: key,
      updated: {
        topSubjects: topN(mem.subjects, 5),
        topThemes: topN(mem.themes, 5),
        topVibes: topN(mem.vibes, 5),
        topActors: topN(mem.actors, 5),
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

// Reset a kid profile
app.post("/v1/profile/reset", (req, res) => {
  try {
    const body = req.body || {};
    const name = toStr(body.name, "friend").slice(0, 24);
    const age = clamp(toNum(body.age, 6), 2, 14);
    const key = kidKeyFrom(name, age);

    if (memory.kids[key]) {
      delete memory.kids[key];
      saveMemoryDebounced();
    }

    return res.json({ ok: true, kidKey: key, reset: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

/* ============================================================
   ✅ Global error handler
   ============================================================ */

app.use((err, req, res, next) => {
  const message = String(err?.message || err || "");
  const type = String(err?.type || err?.name || "");
  if (
    type === "entity.too.large" ||
    type === "PayloadTooLargeError" ||
    /entity too large|request entity too large|payload too large|entity parse failed|json/i.test(message)
  ) {
    console.error("[YimmaBodyParseError]", {
      path: String(req?.originalUrl || req?.url || ""),
      contentLength: String(req?.headers?.["content-length"] || ""),
      errorType: type,
      errorMessage: message,
    });
  }
  console.error("🔥 Unhandled server error:", err);
  res.status(500).json({ ok: false, error: "Unhandled server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Yimma AI server running on http://0.0.0.0:${PORT}`);
  console.log(`🧠 Memory file: ${MEMORY_FILE}`);
});
