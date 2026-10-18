const { cleanSubjectLabel, safeArr, toStr, uniqStrings } = require("../helpers");
const {
  SUPPORTED_RENDER_FAMILIES,
  analyzeDrawingSketch,
  normalizeType,
} = require("../../../../shared/drawingBrainCore");

const EXPLICIT_BRAIN_OVERRIDES = {
  rainbow: { family: "weather", renderFamily: "rainbow", worldFamily: "sky_world", worldVariant: "rainbow", anchorMode: "sky" },
  cloud: { family: "weather", renderFamily: "cloud", worldFamily: "sky_world", worldVariant: "cloud", anchorMode: "air" },
  sun: { family: "weather", renderFamily: "sun", worldFamily: "sky_world", worldVariant: "sun", anchorMode: "sky" },
  tree: { family: "tree", renderFamily: "tree", worldFamily: "nature_world", worldVariant: "tree", anchorMode: "ground" },
  house: { family: "home", renderFamily: "house", worldFamily: "cozy_world", worldVariant: "house", anchorMode: "ground" },
  person: { family: "people", renderFamily: "person", worldFamily: "playground_world", worldVariant: "person", anchorMode: "social" },
  car: { family: "vehicle", renderFamily: "car", worldFamily: "transport_world", worldVariant: "car", anchorMode: "road" },
  flower: { family: "flower", renderFamily: "flower", worldFamily: "garden_world", worldVariant: "flower", anchorMode: "ground" },
  bird: { family: "animal", renderFamily: "bird", worldFamily: "sky_world", worldVariant: "bird", anchorMode: "air" },
  plane: { family: "vehicle", renderFamily: "plane", worldFamily: "sky_travel_world", worldVariant: "plane", anchorMode: "air" },
  fish: { family: "underwater", renderFamily: "fish", worldFamily: "underwater_world", worldVariant: "fish", anchorMode: "float" },
  rocket: { family: "space", renderFamily: "rocket", worldFamily: "space_world", worldVariant: "rocket", anchorMode: "air" },
  abstract_magic: { family: "abstract_magic", renderFamily: "abstract_magic", worldFamily: "magic_world", worldVariant: "abstract_magic", anchorMode: "float" },
};

const EXPLICIT_OVERRIDE_MOODS = {
  rainbow: "magical",
  cloud: "dreamy",
  sun: "playful",
  tree: "calm",
  house: "cozy",
  person: "playful",
  car: "adventurous",
  flower: "playful",
  bird: "playful",
  plane: "adventurous",
  fish: "dreamy",
  rocket: "adventurous",
  abstract_magic: "magical",
};

function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function getInputPayload(payload) {
  if (!isRecord(payload)) return {};
  return isRecord(payload.input) ? payload.input : payload;
}

function getDrawingPayload(inputPayload) {
  return isRecord(inputPayload.drawing) ? inputPayload.drawing : {};
}

function getStrokeCount(strokes) {
  return safeArr(strokes).length;
}

function getTotalPoints(strokes) {
  return safeArr(strokes).reduce((sum, stroke) => {
    const path = safeArr(stroke && (stroke.path || stroke.points));
    return sum + path.length;
  }, 0);
}

function collectPalette(strokes) {
  const values = [];
  for (const stroke of safeArr(strokes)) {
    values.push(toStr(stroke && stroke.colorName, ""));
    values.push(toStr(stroke && stroke.color, ""));
    values.push(toStr(stroke && stroke.hex, ""));
  }
  return uniqStrings(values, 12);
}

function collectRecognizedSubjects(payload, inputPayload, drawing) {
  const labels = [];
  labels.push(normalizeType(payload && payload.subjectLabel));
  labels.push(normalizeType(inputPayload && inputPayload.subjectLabel));
  labels.push(normalizeType(drawing && drawing.subjectGuess));
  for (const label of safeArr(drawing && drawing.recognizedSubjects)) {
    labels.push(normalizeType(label));
  }
  for (const item of safeArr(drawing && drawing.recognizedObjects)) {
    labels.push(normalizeType(item && item.label));
  }
  return uniqStrings(labels.filter(Boolean), 12);
}

function logBrainDecision(signature, brain) {
  if (String(process.env.YIMMA_DRAWING_BRAIN_DEBUG || "").trim() !== "1") return;
  console.log("[drawing-brain]", JSON.stringify({
    signature: signature || "",
    primary: brain?.primary || "",
    confidence: brain?.confidence || 0,
    family: brain?.family || "",
    renderFamily: brain?.renderFamily || "",
    worldVariant: brain?.worldVariant || "",
    anchorMode: brain?.anchorMode || "",
    fallbackReason: brain?.ambiguity?.reason || "",
    candidates: Array.isArray(brain?.candidates)
      ? brain.candidates.slice(0, 4).map((item) => ({ type: item.type, score: item.score }))
      : [],
  }));
}

function applyExplicitBrainOverride(brain, explicitSubject, recognizedSubjects) {
  const subject = normalizeType(explicitSubject);
  if (!subject || !SUPPORTED_RENDER_FAMILIES.has(subject)) {
    return brain;
  }
  if (!recognizedSubjects.includes(subject) && brain?.primary === subject && brain?.renderFamily === subject) {
    return brain;
  }
  const override = EXPLICIT_BRAIN_OVERRIDES[subject];
  if (!override) {
    return brain;
  }
  const nextCandidates = Array.isArray(brain?.candidates) ? [...brain.candidates] : [];
  if (!nextCandidates.some((item) => item && item.type === subject)) {
    nextCandidates.unshift({
      type: subject,
      score: Math.max(Number(brain?.confidence || 0), 0.72),
      family: override.family,
      renderFamily: override.renderFamily,
      worldFamily: override.worldFamily,
      worldVariant: override.worldVariant,
      anchorMode: override.anchorMode,
    });
  }
  const fallbackReason = "";
  return {
    ...brain,
    primary: subject,
    family: override.family,
    renderFamily: override.renderFamily,
    worldFamily: override.worldFamily,
    worldVariant: override.worldVariant,
    anchorMode: override.anchorMode,
    mood: EXPLICIT_OVERRIDE_MOODS[subject] || brain?.mood || "calm",
    confidence: Math.max(Number(brain?.confidence || 0), 0.72),
    confidenceLabel: Math.max(Number(brain?.confidence || 0), 0.72) >= 0.72 ? "high" : brain?.confidenceLabel || "medium",
    recognizedTypes: uniqStrings([subject, ...safeArr(brain?.recognizedTypes)], 8),
    candidates: nextCandidates,
    fallbackCandidates: nextCandidates.slice(1, 4),
    ambiguity: {
      blended: false,
      secondary: brain?.ambiguity?.secondary || "",
      reason: fallbackReason,
    },
    debug: {
      ...(brain?.debug || {}),
      selectedFamily: override.family,
      selectedRenderFamily: override.renderFamily,
      worldVariant: override.worldVariant,
      anchorMode: override.anchorMode,
      fallbackReason,
    },
  };
}

function analyzeDrawing(payload) {
  const inputPayload = getInputPayload(payload);
  const drawing = getDrawingPayload(inputPayload);
  const strokes = safeArr(drawing.strokes);
  const recognizedSubjects = collectRecognizedSubjects(payload, inputPayload, drawing);
  const explicitSubject = normalizeType(
    drawing.subjectGuess || inputPayload.subjectLabel || (payload && payload.subjectLabel)
  );
  const rawBrain = analyzeDrawingSketch({
    strokes,
    subjectGuess: explicitSubject,
    recognizedSubjects,
    labels: safeArr(inputPayload.labels),
    subjectConfidence: drawing.subjectConfidence,
    subjectLocked: drawing.subjectLocked,
  });
  const brain = applyExplicitBrainOverride(rawBrain, explicitSubject, recognizedSubjects);

  logBrainDecision(toStr(drawing.signature, ""), brain);

  return {
    payload,
    inputPayload,
    drawing,
    strokes,
    signature: toStr(drawing.signature, ""),
    hasImage: !!drawing.image,
    strokeCount: getStrokeCount(strokes),
    totalPoints: getTotalPoints(strokes),
    palette: collectPalette(strokes),
    subjectGuess: cleanSubjectLabel(explicitSubject || brain.renderFamily || "unknown"),
    recognizedSubjects: uniqStrings(
      [
        ...recognizedSubjects,
        ...safeArr(brain.recognizedTypes).map((item) => cleanSubjectLabel(item)).filter((item) => item !== "unknown"),
      ],
      12
    ),
    brain,
    target: toStr(inputPayload.target || (payload && payload.target), ""),
  };
}

module.exports = {
  analyzeDrawing,
};
