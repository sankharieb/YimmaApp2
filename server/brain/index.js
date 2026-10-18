// server/index.js  (CommonJS)
// ✅ FULL FILE — Tier D + Tier E built on your Tier C server
// ✅ Canonical label alignment:
//    - "person" is the canonical label (NOT "face")
//    - SUBJECTS list matches app canonical vocabulary
// ✅ Server stays a "story + memory" system.
//    It can produce a guess for UI confirmation, but labels match the app.

const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3333;

console.log("🚀 Yimma AI server booted");

// --- middleware
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "2mb" }));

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
   ✅ Canonical Subject System (aligned with app)
   ============================================================ */

const SUBJECTS = [
  "sun",
  "house",
  "flower",
  "tree",
  "cloud",
  "rainbow",
  "waves",
  "butterfly",
  "heart",
  "star",
  "balloon",
  "person",
  "unknown",
];

function cleanSubjectLabel(v) {
  const s = toStr(v, "").trim().toLowerCase();
  // legacy mapping
  if (s === "face") return "person";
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

function applyKidPriors(scores, kidMem) {
  const subj = (kidMem && kidMem.subjects) || {};
  const top = topN(subj, 5);
  for (const { k, v } of top) {
    const boost = clamp(0.18 + Math.log1p(v) * 0.10, 0.18, 0.55);
    addScore(scores, k, boost, `prior:${k}(${v})`);
  }
}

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
    addScore(scores, "person", 0.45, "tag:centered");
    addScore(scores, "flower", 0.25, "tag:centered");
    addScore(scores, "house", 0.25, "tag:centered");
    addScore(scores, "heart", 0.25, "tag:centered");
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
    addScore(scores, "flower", 0.5, "geo:loopRate");
    addScore(scores, "sun", 0.3, "geo:loopRate");
    addScore(scores, "heart", 0.3, "geo:loopRate");
    addScore(scores, "person", 0.25, "geo:loopRate");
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
    addScore(scores, "tree", 0.2, "geo:bottom");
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
    addScore(scores, "sun", 0.25, "hint:symbol");
  } else if (hint === "person") {
    addScore(scores, "person", 0.4, "hint:person");
  }

  if (kidMem) applyKidPriors(scores, kidMem);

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
      person: `${who}is that a person?`,
      unknown: `${who}what is it?`,
    },
    kid: {
      sun: `${who}I think it might be a sun. Am I right?`,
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
      person: `${who}I think it might be a person. Am I right?`,
      unknown: `${who}tell me what it is—what did you draw?`,
    },
    bigkid: {
      sun: `${who}Looks like a sun—yes or no?`,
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
      person: `${who}Looks like a person—yes or no?`,
      unknown: `${who}What is it actually?`,
    },
    teen: {
      sun: `${who}My guess: sun. Confirm?`,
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
      person: `${who}My guess: person. Confirm?`,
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
    person: ["This person looks like they have a feeling. What feeling is it?", "A person can tell a story—mood, motion, and choices.", "This person looks like they want to say something kind."],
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

  const ending = pick(rnd, ENDINGS[band], ENDINGS.kid[0]);

  const lines = [opener, actorLine, vibeLine, confirmLine, subjectFlavor, `Today’s theme is ${theme}. ${themeLine}`, pick(rnd, actionPool[band], actionPool.kid[0]), ending]
    .filter((x) => x && String(x).trim().length);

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
   ✅ Life Skills Mission Plan (AI + deterministic compiler)
   ============================================================ */

const { safetyFilterText } = require("./safetyFilter"); // if you already export helpers
// If not, we can keep a small inline sanitizer for v1.

const ALLOWED_TRACKS = new Set(["calm", "focus", "happy", "bounce", "sparkle", "dream", "mystery"]);

function safeTrack(v) {
  const t = toStr(v, "calm").toLowerCase().trim();
  return ALLOWED_TRACKS.has(t) ? t : "calm";
}

function cleanMissionText(task) {
  return toStr(task, "").trim().replace(/\s+/g, " ").slice(0, 140);
}

/**
 * MissionPlan v1 shape (server → app)
 * - Steps are “what to say + what to animate + how long”
 * - Frames are “simple cartoon choreography”
 */
function makeMissionPlanDeterministic({ task, mode, age = 6, seed = "" }) {
  const clean = cleanMissionText(task);
  const m = normalizeMode(mode || "routine"); // your storygen normalize can be reused
  const seedNum = hash32(`mission|${m}|${clean}|${ageBand(age)}|${seed || ""}`);
  const rnd = mulberry32(seedNum);

  // Basic music choice by mode (keep aligned to MUSIC_TRACKS keys)
  const track =
    m === "calm" ? "calm" :
    m === "selfcare" ? "calm" :
    m === "help" ? "focus" :
    m === "move" ? "bounce" :
    m === "objects" ? "sparkle" :
    "focus";

  // ✅ v1: template logic for common life skills (brush teeth example)
  const lower = clean.toLowerCase();

  if (lower.includes("brush") && lower.includes("teeth")) {
    return compileBrushTeethPlan({ seedNum, age, track });
  }

  // fallback generic plan
  return compileGenericPlan({ task: clean || "Your mission", mode: m, seedNum, age, track });
}

function compileBrushTeethPlan({ seedNum, age, track }) {
  const band = ageBand(age);
  const title = band === "tiny" ? "Brush Teeth Time!" : "Brush Your Teeth";

  const narration = [
    "Okay! Toothbrush time!",
    "First: grab your toothbrush.",
    "Now: a tiny pea-size toothpaste.",
    "Brush up and down… gently.",
    "Now brush in small circles…",
    "Keep going until the timer is done!",
    "Rinse. Smile. You did it!",
  ];

  const steps = [
    { id: "get_brush",  say: "Grab your toothbrush.",                seconds: 6,  motion: "show",   props: ["toothbrush"] },
    { id: "add_paste",  say: "Put a pea-size toothpaste on it.",     seconds: 7,  motion: "place",  props: ["toothpaste"] },
    { id: "brush_ud",   say: "Brush up and down. Nice and gentle.",  seconds: 20, motion: "brushUpDown", props: ["teeth"] },
    { id: "brush_circ", say: "Now small circles. Like this!",        seconds: 20, motion: "brushCircles", props: ["teeth"] },
    { id: "timer",      say: "Keep brushing until we finish!",       seconds: 60, motion: "loopBrush", props: ["timer"] },
    { id: "rinse",      say: "Rinse your mouth. Spit in the sink.",  seconds: 10, motion: "rinse", props: ["sink"] },
    { id: "finish",     say: "All done! Big smile!",                 seconds: 6,  motion: "celebrate", props: ["sparkles"] },
  ];

  // ✅ Frames: simple “cartoon choreography”
  // You can keep frames very lightweight: each frame describes a sprite + motion.
  // AnimPlayer can render this as “character + prop + motion” later.
  const frames = steps.flatMap((s) => {
    const base = { t: s.id, seconds: s.seconds, motion: s.motion, props: s.props };
    // add 2 frames per step for smoother feel
    return [
      { ...base, phase: "start" },
      { ...base, phase: "loop" },
    ];
  });

  return {
    version: 1,
    kind: "mission_plan",
    title,
    musicTrackId: safeTrack(track),
    narration,
    steps,
    frames,
    fps: 18,
    showStrokes: false,
    seed: `mission:v1:${seedNum}`,
  };
}

function compileGenericPlan({ task, mode, seedNum, age, track }) {
  const title = `Mission: ${cap(task)}`;
  const narration = [
    "Okay! Let’s do this together.",
    "We will do one small step at a time.",
    "If you get stuck, ask a helper.",
    "Ready? Let’s go!",
  ];

  const steps = [
    { id: "start", say: `First step: start ${task}.`, seconds: 8, motion: "show", props: ["checklist"] },
    { id: "do",    say: "Do the next small part.",     seconds: 18, motion: "highlight", props: ["step"] },
    { id: "check", say: "Check: is it better than before?", seconds: 10, motion: "check", props: ["checkmark"] },
    { id: "finish",say: "Nice work! Mission complete.", seconds: 6, motion: "celebrate", props: ["sparkles"] },
  ];

  const frames = steps.flatMap((s) => [
    { t: s.id, seconds: s.seconds, motion: s.motion, props: s.props, phase: "start" },
    { t: s.id, seconds: s.seconds, motion: s.motion, props: s.props, phase: "loop" },
  ]);

  return {
    version: 1,
    kind: "mission_plan",
    title,
    musicTrackId: safeTrack(track),
    narration,
    steps,
    frames,
    fps: 18,
    showStrokes: false,
    seed: `mission:v1:${seedNum}`,
  };
}

app.post("/v1/mission/plan", (req, res) => {
  try {
    const input = req.body || {};
    const task = cleanMissionText(input.task);
    const mode = normalizeMode(input.mode);
    const age = clamp(toNum(input.age, 6), 2, 14);
    const seed = toStr(input.seed, "");

    if (!task) return res.status(400).json({ ok: false, error: "Missing task" });

    // Tier-1: deterministic + templates
    const plan = makeMissionPlanDeterministic({ task, mode, age, seed });

    return res.json({ ok: true, input: { task, mode, age, seed }, plan });
  } catch (err) {
    console.error("❌ /v1/mission/plan error:", err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});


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

  const { key: kidKey, mem: kidMem } = getKidMem(name, age);

  const subject = guessSubject({ sketch, meta, actors, kidMem });

  const locked = cleanSubjectLabel(confirmedSubjectLabel || "");
  const isLocked = locked && locked !== "unknown";

  const priorTop = topN(kidMem.subjects, 1)[0]?.k || "";
  const priorTopCount = toNum(kidMem.subjects?.[priorTop], 0);

  const signature = [
    isLocked ? "v6_confirm" : "v6_guess",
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

    subjectLabel: subject.label,
    subjectConfidence: subject.confidence,
    subjectReason: subject.reason,

    confirmedSubjectLabel: isLocked ? locked : undefined,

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

/* ============================================================
   ✅ Endpoints
   ============================================================ */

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

app.post("/v1/story/confirm", (req, res) => {
  try {
    const input = req.body || {};
    console.log("📥 /v1/story/confirm input:", input);

    const name = toStr(input.name, "friend").slice(0, 24);
    const age = clamp(toNum(input.age, 6), 2, 14);

    const confirmed = cleanSubjectLabel(input.confirmedSubjectLabel);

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
  console.error("🔥 Unhandled server error:", err);
  res.status(500).json({ ok: false, error: "Unhandled server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Yimma AI server running on http://0.0.0.0:${PORT}`);
  console.log(`🧠 Memory file: ${MEMORY_FILE}`);
});
