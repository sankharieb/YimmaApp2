"use strict";

const SUBJECT_ALIASES = {
  face: "person",
  human: "person",
  child: "person",
  kid: "person",
  boy: "person",
  girl: "person",
  man: "person",
  woman: "person",
  people: "person",
  home: "house",
  doorway: "door",
  door: "door",
  doors: "door",
  doorknob: "door",
  knob: "door",
  vehicle: "car",
  truck: "car",
  bus: "car",
  automobile: "car",
  plant: "flower",
  bloom: "flower",
  petal: "flower",
  petals: "flower",
  waves: "wave",
  ocean: "wave",
  sea: "wave",
  water: "wave",
  fishy: "fish",
  rainbows: "rainbow",
  stars: "star",
  clouds: "cloud",
  trees: "tree",
  flowers: "flower",
  birds: "bird",
  dogs: "dog",
  puppies: "dog",
  puppy: "dog",
  cats: "cat",
  kittens: "cat",
  kitten: "cat",
  balls: "ball",
  moons: "moon",
  boats: "boat",
  sailboat: "boat",
  sailboats: "boat",
  airplane: "plane",
  planes: "plane",
  jets: "plane",
  fishes: "fish",
  spaceship: "rocket",
  spaceships: "rocket",
  rockets: "rocket",
  magical: "abstract_magic",
  shapes: "abstract_magic",
};

const SUPPORTED_RENDER_FAMILIES = new Set([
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
  "rocket",
  "abstract_magic",
]);

function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function safeArr(value) {
  return Array.isArray(value) ? value : [];
}

function toNum(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function toStr(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  return String(value);
}

function uniqStrings(values, limit = 12) {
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

function normalizeType(value) {
  const raw = toStr(value, "").trim().toLowerCase();
  if (!raw) return "";
  return SUBJECT_ALIASES[raw] || raw;
}

function normalizePoint(point) {
  if (Array.isArray(point) && point.length >= 2) {
    return [clamp(toNum(point[0], 0), 0, 1), clamp(toNum(point[1], 0), 0, 1)];
  }
  if (point && typeof point === "object") {
    return [clamp(toNum(point.x, 0), 0, 1), clamp(toNum(point.y, 0), 0, 1)];
  }
  return null;
}

function normalizeStrokePath(stroke) {
  const rawPath = safeArr(stroke && (stroke.path || stroke.points));
  return rawPath.map(normalizePoint).filter(Boolean);
}

function normalizeStrokeColor(stroke) {
  const raw = toStr(
    stroke && (stroke.colorName || stroke.color || stroke.hex || stroke.stroke || ""),
    ""
  ).trim().toLowerCase();
  if (!raw) return "unknown";
  if (raw.includes("pink") || raw.includes("#ec4899") || raw.includes("#f472b6")) return "pink";
  if (raw.includes("green") || raw.includes("#22c55e") || raw.includes("#16a34a")) return "green";
  if (raw.includes("yellow") || raw.includes("#eab308") || raw.includes("#fde68a")) return "yellow";
  if (raw.includes("orange") || raw.includes("#f59e0b") || raw.includes("#fb923c")) return "orange";
  if (raw.includes("blue") || raw.includes("#2563eb") || raw.includes("#38bdf8")) return "blue";
  if (raw.includes("purple") || raw.includes("#8b5cf6") || raw.includes("#a855f7")) return "purple";
  if (raw.includes("black") || raw.includes("#111") || raw.includes("#000") || raw.includes("ink")) return "black";
  if (raw.includes("white") || raw.includes("#fff")) return "white";
  return raw;
}

function collectStrokeGeometry(strokes) {
  const normalized = [];
  const allPoints = [];

  for (const stroke of safeArr(strokes)) {
    const path = normalizeStrokePath(stroke);
    if (path.length < 1) continue;
    const xs = path.map((point) => point[0]);
    const ys = path.map((point) => point[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    let totalLength = 0;
    let verticalSegments = 0;
    let horizontalSegments = 0;
    let diagonalSegments = 0;
    let zigzags = 0;
    let peaks = 0;

    for (let index = 1; index < path.length; index += 1) {
      const prev = path[index - 1];
      const current = path[index];
      const dx = current[0] - prev[0];
      const dy = current[1] - prev[1];
      const len = Math.hypot(dx, dy);
      totalLength += len;
      if (len >= 0.08 && Math.abs(dy) > Math.abs(dx) * 1.8) verticalSegments += 1;
      if (len >= 0.08 && Math.abs(dx) > Math.abs(dy) * 1.8) horizontalSegments += 1;
      if (len >= 0.06) {
        const ratio = Math.abs(dx) / Math.max(0.0001, Math.abs(dy));
        if (ratio > 0.45 && ratio < 1.95) diagonalSegments += 1;
      }
      if (index >= 2) {
        const older = path[index - 2];
        const dx1 = prev[0] - older[0];
        const dy1 = prev[1] - older[1];
        const dot = dx1 * dx + dy1 * dy;
        if (dot < 0) zigzags += 1;
        if ((prev[1] < older[1] && prev[1] < current[1]) || (prev[1] > older[1] && prev[1] > current[1])) {
          peaks += 1;
        }
      }
    }

    const first = path[0];
    const last = path[path.length - 1];
    const closeDistance = Math.hypot(last[0] - first[0], last[1] - first[1]);
    const width = maxX - minX;
    const height = maxY - minY;
    const mid = path[Math.floor(path.length / 2)];
    const edgeAverageY = (first[1] + last[1]) / 2;
    const archLift = edgeAverageY - mid[1];
    const archLike =
      path.length >= 3 &&
      width > 0.12 &&
      height > 0.05 &&
      archLift > 0.03 &&
      Math.abs(first[1] - last[1]) < 0.22;
    const loopLike =
      path.length >= 4 &&
      width >= 0.04 &&
      height >= 0.04 &&
      closeDistance <= Math.max(width, height) * 0.42;
    const dotLike = path.length <= 3 && width <= 0.03 && height <= 0.03;
    const wideLike = width >= 0.16 && width >= Math.max(0.05, height * 1.8);
    const tallLike = height >= 0.14 && height >= Math.max(0.05, width * 1.35);
    const grounded = maxY >= 0.62;
    const color = normalizeStrokeColor(stroke);

    const item = {
      path,
      color,
      minX,
      maxX,
      minY,
      maxY,
      width,
      height,
      totalLength,
      verticalSegments,
      horizontalSegments,
      diagonalSegments,
      zigzags,
      peaks,
      archLike,
      loopLike,
      dotLike,
      wideLike,
      tallLike,
      grounded,
    };
    normalized.push(item);
    allPoints.push(...path);
  }

  return { normalized, allPoints };
}

function buildMetrics(strokes) {
  const { normalized, allPoints } = collectStrokeGeometry(strokes);
  const strokeCount = normalized.length;
  const pointCount = allPoints.length;

  if (!allPoints.length) {
    return {
      strokeCount: 0,
      pointCount: 0,
      bbox: { minX: 0.45, minY: 0.45, maxX: 0.55, maxY: 0.55, width: 0.1, height: 0.1, cx: 0.5, cy: 0.5 },
      coverage: 0.01,
      aspect: 1,
      loops: 0,
      arcs: 0,
      zigzags: 0,
      clusteredDots: 0,
      verticals: 0,
      horizontals: 0,
      diagonals: 0,
      peaks: 0,
      wideStrokes: 0,
      tallStrokes: 0,
      groundedness: 0,
      skyPosition: 0.5,
      centerDensity: 0,
      topDensity: 0,
      bottomDensity: 0,
      symmetry: 0,
      density: 0,
      velocity: 0,
      uniqueColorCount: 0,
      colorGroups: [],
      warmColorCount: 0,
      coolColorCount: 0,
      rainbowColorCount: 0,
      magicalColorCount: 0,
      softColorCount: 0,
    };
  }

  const xs = allPoints.map((point) => point[0]);
  const ys = allPoints.map((point) => point[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const width = Math.max(0.001, maxX - minX);
  const height = Math.max(0.001, maxY - minY);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const centerWidth = width * 0.18;
  const centerHeight = height * 0.18;
  const topBandY = minY + height * 0.35;
  const bottomBandY = minY + height * 0.65;

  let centerHits = 0;
  let leftHits = 0;
  let rightHits = 0;
  let topHits = 0;
  let bottomHits = 0;
  for (const point of allPoints) {
    if (point[0] >= cx - centerWidth && point[0] <= cx + centerWidth && point[1] >= cy - centerHeight && point[1] <= cy + centerHeight) {
      centerHits += 1;
    }
    if (point[0] < cx) leftHits += 1;
    else rightHits += 1;
    if (point[1] <= topBandY) topHits += 1;
    if (point[1] >= bottomBandY) bottomHits += 1;
  }

  const colorGroups = uniqStrings(normalized.map((stroke) => stroke.color), 12);
  const totalLength = normalized.reduce((sum, stroke) => sum + stroke.totalLength, 0);
  const loops = normalized.filter((stroke) => stroke.loopLike).length;
  const arcs = normalized.filter((stroke) => stroke.archLike).length;
  const clusteredDots = normalized.filter((stroke) => stroke.dotLike).length;
  const verticals = normalized.reduce((sum, stroke) => sum + stroke.verticalSegments, 0);
  const horizontals = normalized.reduce((sum, stroke) => sum + stroke.horizontalSegments, 0);
  const diagonals = normalized.reduce((sum, stroke) => sum + stroke.diagonalSegments, 0);
  const zigzags = normalized.reduce((sum, stroke) => sum + stroke.zigzags, 0);
  const peaks = normalized.reduce((sum, stroke) => sum + stroke.peaks, 0);
  const wideStrokes = normalized.filter((stroke) => stroke.wideLike).length;
  const tallStrokes = normalized.filter((stroke) => stroke.tallLike).length;
  const groundedCount = normalized.filter((stroke) => stroke.grounded).length;
  const warmColorCount = colorGroups.filter((color) => color === "yellow" || color === "orange" || color === "pink").length;
  const coolColorCount = colorGroups.filter((color) => color === "blue" || color === "green" || color === "purple").length;
  const rainbowColorCount = colorGroups.filter((color) => ["pink", "orange", "yellow", "green", "blue", "purple"].includes(color)).length;
  const magicalColorCount = colorGroups.filter((color) => color === "purple" || color === "pink" || color === "yellow").length;
  const softColorCount = colorGroups.filter((color) => color === "blue" || color === "white" || color === "pink").length;

  return {
    strokeCount,
    pointCount,
    bbox: { minX, minY, maxX, maxY, width, height, cx, cy },
    coverage: width * height,
    aspect: width / Math.max(0.001, height),
    loops,
    arcs,
    zigzags,
    clusteredDots,
    verticals,
    horizontals,
    diagonals,
    peaks,
    wideStrokes,
    tallStrokes,
    groundedness: clamp((groundedCount / Math.max(1, strokeCount)) * 0.7 + clamp((maxY - 0.58) / 0.32, 0, 1) * 0.3, 0, 1),
    skyPosition: clamp(1 - cy, 0, 1),
    centerDensity: centerHits / Math.max(1, pointCount),
    topDensity: topHits / Math.max(1, pointCount),
    bottomDensity: bottomHits / Math.max(1, pointCount),
    symmetry: clamp(1 - Math.abs(leftHits - rightHits) / Math.max(1, pointCount), 0, 1),
    density: clamp(pointCount / Math.max(20, strokeCount * 20), 0, 1),
    velocity: clamp(totalLength / Math.max(0.8, pointCount * 0.04), 0, 1),
    uniqueColorCount: colorGroups.length,
    colorGroups,
    warmColorCount,
    coolColorCount,
    rainbowColorCount,
    magicalColorCount,
    softColorCount,
  };
}

function buildSubjectSpec(type) {
  switch (type) {
    case "door":
      return { family: "home", renderFamily: null, worldFamily: "cozy_world", worldVariant: "house", anchorMode: "ground" };
    case "rainbow":
      return { family: "weather", renderFamily: "rainbow", worldFamily: "sky_world", worldVariant: "rainbow_day", anchorMode: "sky" };
    case "cloud":
      return { family: "weather", renderFamily: "cloud", worldFamily: "sky_world", worldVariant: "cloud", anchorMode: "air" };
    case "sun":
      return { family: "weather", renderFamily: "sun", worldFamily: "sky_world", worldVariant: "sun", anchorMode: "sky" };
    case "tree":
      return { family: "tree", renderFamily: "tree", worldFamily: "nature_world", worldVariant: "tree", anchorMode: "ground" };
    case "house":
      return { family: "home", renderFamily: "house", worldFamily: "cozy_world", worldVariant: "house", anchorMode: "ground" };
    case "person":
      return { family: "people", renderFamily: "person", worldFamily: "playground_world", worldVariant: "person", anchorMode: "social" };
    case "car":
      return { family: "vehicle", renderFamily: "car", worldFamily: "transport_world", worldVariant: "car", anchorMode: "road" };
    case "flower":
      return { family: "flower", renderFamily: "flower", worldFamily: "garden_world", worldVariant: "flower", anchorMode: "ground" };
    case "bird":
      return { family: "animal", renderFamily: "bird", worldFamily: "sky_world", worldVariant: "bird", anchorMode: "air" };
    case "plane":
      return { family: "vehicle", renderFamily: "plane", worldFamily: "sky_travel_world", worldVariant: "plane", anchorMode: "air" };
    case "fish":
    case "wave":
      return { family: "underwater", renderFamily: "fish", worldFamily: "underwater_world", worldVariant: "fish", anchorMode: "float" };
    case "rocket":
      return { family: "space", renderFamily: "rocket", worldFamily: "space_world", worldVariant: "rocket", anchorMode: "air" };
    case "moon":
    case "star":
      return { family: "space", renderFamily: null, worldFamily: "outer_space_world", worldVariant: "space_dream", anchorMode: "sky" };
    case "ball":
      return { family: "play", renderFamily: null, worldFamily: "playground_world", worldVariant: "ball_play", anchorMode: "ground" };
    case "dog":
      return { family: "animal", renderFamily: null, worldFamily: "park_world", worldVariant: "dog", anchorMode: "ground" };
    case "cat":
      return { family: "animal", renderFamily: null, worldFamily: "cozy_home_world", worldVariant: "cat", anchorMode: "ground" };
    case "boat":
      return { family: "vehicle", renderFamily: null, worldFamily: "water_world", worldVariant: "boat", anchorMode: "float" };
    case "heart":
      return { family: "fantasy", renderFamily: null, worldFamily: "fantasy_sparkle_world", worldVariant: "heart_glow", anchorMode: "center" };
    case "butterfly":
      return { family: "animal", renderFamily: null, worldFamily: "garden_world", worldVariant: "butterfly_garden", anchorMode: "floating" };
    case "mountain":
      return { family: "nature", renderFamily: null, worldFamily: "nature_world", worldVariant: "mountain_path", anchorMode: "ground" };
    default:
      return { family: "abstract_magic", renderFamily: "abstract_magic", worldFamily: "magic_world", worldVariant: "abstract_magic", anchorMode: "float" };
  }
}

function addScore(scoreMap, type, amount, reason) {
  if (!scoreMap[type]) scoreMap[type] = { score: 0, reasons: [] };
  scoreMap[type].score += amount;
  if (reason) scoreMap[type].reasons.push(reason);
}

function resolveMood(metrics, primaryType) {
  if (primaryType === "house" || primaryType === "heart") return "cozy";
  if (primaryType === "rainbow" || primaryType === "butterfly" || primaryType === "abstract_magic") return "magical";
  if (primaryType === "moon" || primaryType === "star" || primaryType === "cloud") return "dreamy";
  if (primaryType === "fish" || primaryType === "wave") return "dreamy";
  if (primaryType === "bird") return "playful";
  if (primaryType === "ball") return "playful";
  if (primaryType === "dog" || primaryType === "cat") return "playful";
  if (primaryType === "boat") return "adventurous";
  if (primaryType === "car" || primaryType === "plane" || primaryType === "mountain" || primaryType === "rocket") return "adventurous";
  if (metrics.zigzags >= 7 || (metrics.velocity >= 0.62 && metrics.density >= 0.48)) return "energetic";
  if (metrics.rainbowColorCount >= 4 || metrics.magicalColorCount >= 3) return "magical";
  if (metrics.softColorCount >= 2 && metrics.topDensity >= 0.36) return "dreamy";
  if (metrics.loops >= 2 || metrics.uniqueColorCount >= 4) return "playful";
  if (metrics.groundedness >= 0.6 && metrics.bottomDensity >= 0.34) return "cozy";
  return "calm";
}

function buildAmbiguousWorld(primary, secondary) {
  const pair = [primary, secondary].sort().join(":");
  if (pair === "bird:cloud") {
    return {
      family: "animal",
      worldFamily: "sky_world",
      worldVariant: "floating_cloud_bird",
      anchorMode: "sky",
      fallbackReason: "bird_cloud_blend",
    };
  }
  if (pair === "plane:cloud") {
    return {
      family: "vehicle",
      worldFamily: "weather_world",
      worldVariant: "cloud_flight",
      anchorMode: "sky",
      fallbackReason: "plane_cloud_blend",
    };
  }
  if (pair === "fish:wave") {
    return {
      family: "underwater",
      worldFamily: "underwater_world",
      worldVariant: "wave_fish_drift",
      anchorMode: "water",
      fallbackReason: "fish_wave_blend",
    };
  }
  if (pair === "moon:star") {
    return {
      family: "space",
      worldFamily: "outer_space_world",
      worldVariant: "star_moon_dream",
      anchorMode: "sky",
      fallbackReason: "moon_star_blend",
    };
  }
  return {
    family: "abstract_magic",
    worldFamily: "fantasy_sparkle_world",
    worldVariant: "soft_ambiguous_magic",
    anchorMode: "floating",
    fallbackReason: "split_confidence_soft_world",
  };
}

function scoreCandidates(input, metrics) {
  const scoreMap = {};
  const explicit = uniqStrings([
    normalizeType(input && input.subjectGuess),
    ...safeArr(input && input.recognizedSubjects).map(normalizeType),
    ...safeArr(input && input.labels).map(normalizeType),
  ], 8);

  for (const value of explicit) {
    if (!value) continue;
    addScore(scoreMap, value, value === normalizeType(input && input.subjectGuess) ? 0.26 : 0.18, "explicit_hint");
    if (value === "house") addScore(scoreMap, "house", 0.18, "explicit_house");
    if (value === "tree") addScore(scoreMap, "tree", 0.18, "explicit_tree");
    if (value === "dog") addScore(scoreMap, "dog", 0.16, "explicit_dog");
    if (value === "cat") addScore(scoreMap, "cat", 0.16, "explicit_cat");
    if (value === "moon") addScore(scoreMap, "moon", 0.14, "explicit_moon");
    if (value === "boat") addScore(scoreMap, "boat", 0.16, "explicit_boat");
  }

  if (metrics.arcs >= 1) {
    addScore(scoreMap, "rainbow", 0.22, "arch_like");
    addScore(scoreMap, "bird", 0.08, "wing_arc");
    addScore(scoreMap, "wave", 0.08, "curved_motion");
  }
  if (metrics.rainbowColorCount >= 4) addScore(scoreMap, "rainbow", 0.34, "rainbow_palette");
  if (metrics.aspect > 1.45 && metrics.topDensity >= 0.34) {
    addScore(scoreMap, "cloud", 0.24, "wide_top_shape");
    addScore(scoreMap, "bird", 0.16, "wide_sky_shape");
    addScore(scoreMap, "plane", 0.12, "wide_air_shape");
  }
  if (metrics.loops >= 1 && metrics.topDensity >= 0.3) addScore(scoreMap, "cloud", 0.16, "soft_loop_sky");
  if (metrics.loops >= 1 && metrics.warmColorCount >= 1 && metrics.topDensity >= 0.26) addScore(scoreMap, "sun", 0.22, "warm_round_sky");
  if (metrics.centerDensity >= 0.11 && metrics.warmColorCount >= 1) addScore(scoreMap, "sun", 0.14, "warm_core");
  if (metrics.tallStrokes >= 1 && metrics.groundedness >= 0.48) {
    addScore(scoreMap, "tree", 0.18, "tall_grounded");
    addScore(scoreMap, "flower", 0.14, "stem_grounded");
    addScore(scoreMap, "person", 0.12, "tall_figure");
  }
  if (metrics.verticals >= 1 && metrics.groundedness >= 0.5 && metrics.topDensity >= 0.28) {
    addScore(scoreMap, "tree", 0.18, "trunk_canopy_shape");
  }
  if (metrics.coolColorCount >= 1 && metrics.topDensity >= 0.35) addScore(scoreMap, "cloud", 0.08, "cool_sky");
  if (metrics.colorGroups.includes("green")) {
    addScore(scoreMap, "tree", 0.14, "green_nature");
    addScore(scoreMap, "flower", 0.08, "green_garden");
  }
  if (metrics.colorGroups.includes("green") && metrics.verticals >= 1 && metrics.bottomDensity >= 0.22) {
    addScore(scoreMap, "tree", 0.16, "green_trunk_ground");
  }
  if (metrics.loops >= 2 && metrics.symmetry >= 0.66 && metrics.aspect > 1.08) addScore(scoreMap, "butterfly", 0.28, "symmetry_loops");
  if (metrics.loops >= 1 && metrics.symmetry >= 0.62 && metrics.centerDensity <= 0.34) addScore(scoreMap, "heart", 0.18, "balanced_curve");
  if (metrics.verticals >= 1 && metrics.horizontals >= 1 && metrics.diagonals >= 2 && metrics.groundedness >= 0.5) addScore(scoreMap, "house", 0.34, "roof_wall_base");
  if (metrics.verticals >= 2 && metrics.horizontals >= 2 && metrics.groundedness >= 0.48 && metrics.bottomDensity >= 0.24) {
    addScore(scoreMap, "house", 0.18, "grounded_home_shape");
  }
  if (
    metrics.verticals >= 2 &&
    metrics.horizontals >= 2 &&
    metrics.aspect > 0.34 &&
    metrics.aspect < 0.95 &&
    metrics.centerDensity <= 0.22
  ) {
    addScore(scoreMap, "door", 0.3, "tall_box_frame");
  }
  if (
    metrics.verticals >= 2 &&
    metrics.horizontals >= 2 &&
    metrics.aspect > 0.3 &&
    metrics.aspect < 1.05 &&
    metrics.bottomDensity >= 0.18 &&
    metrics.bottomDensity <= 0.58
  ) {
    addScore(scoreMap, "door", 0.16, "centered_home_shape");
    addScore(scoreMap, "house", 0.08, "door_home_overlap");
  }
  if (
    metrics.clusteredDots >= 1 &&
    metrics.verticals >= 2 &&
    metrics.horizontals >= 2 &&
    metrics.centerDensity <= 0.24
  ) {
    addScore(scoreMap, "door", 0.12, "knob_like_mark");
  }
  if (metrics.topDensity >= 0.36 && metrics.loops >= 1 && metrics.aspect > 1.15) {
    addScore(scoreMap, "door", -0.16, "cloud_like_top");
  }
  if (metrics.loops >= 1 && metrics.symmetry >= 0.68 && metrics.centerDensity <= 0.3) {
    addScore(scoreMap, "door", -0.12, "heart_like_balance");
  }
  if (metrics.wideStrokes >= 1 && metrics.loops >= 1 && metrics.groundedness >= 0.48) addScore(scoreMap, "car", 0.34, "wide_with_loops");
  if (metrics.wideStrokes >= 1 && metrics.horizontals >= 1 && metrics.bottomDensity >= 0.22) {
    addScore(scoreMap, "car", 0.24, "wide_grounded_body");
  }
  if (metrics.diagonals >= 1 && metrics.horizontals >= 1 && metrics.bottomDensity >= 0.2) {
    addScore(scoreMap, "car", 0.12, "roof_and_base");
  }
  if (metrics.groundedness >= 0.34 && metrics.aspect > 1.18 && metrics.bottomDensity >= 0.24) {
    addScore(scoreMap, "car", 0.1, "low_vehicle_placement");
  }
  if (metrics.wideStrokes >= 1 && metrics.horizontals >= 2 && metrics.topDensity >= 0.28) addScore(scoreMap, "plane", 0.18, "straight_flight");
  if (metrics.diagonals >= 3 && metrics.peaks >= 2 && metrics.groundedness >= 0.52) addScore(scoreMap, "mountain", 0.28, "peaked_ground");
  if (metrics.verticals >= 1 && metrics.diagonals >= 1 && metrics.loops >= 1) addScore(scoreMap, "person", 0.2, "head_body_mix");
  if (metrics.aspect > 1.55 && metrics.bottomDensity >= 0.34 && metrics.peaks >= 4) addScore(scoreMap, "wave", 0.3, "wide_low_wave");
  if (metrics.loops >= 1 && metrics.groundedness >= 0.34) addScore(scoreMap, "wave", -0.14, "loop_not_wave_like");
  if (metrics.horizontals >= 1 && metrics.diagonals >= 1 && metrics.bottomDensity >= 0.22) {
    addScore(scoreMap, "wave", -0.1, "structured_vehicle_shape");
  }
  if (metrics.aspect > 1.18 && metrics.symmetry >= 0.58 && metrics.bottomDensity >= 0.26) addScore(scoreMap, "fish", 0.18, "balanced_swim");
  if (metrics.topDensity >= 0.36 && metrics.magicalColorCount >= 2) {
    addScore(scoreMap, "star", 0.16, "sparkle_colors");
    addScore(scoreMap, "abstract_magic", 0.24, "magical_palette");
  }
  if (metrics.topDensity >= 0.34 && metrics.softColorCount >= 2) addScore(scoreMap, "moon", 0.14, "soft_night");
  if (metrics.zigzags >= 6 && metrics.uniqueColorCount >= 3) addScore(scoreMap, "abstract_magic", 0.24, "energetic_magic");
  if (metrics.clusteredDots >= 2 && metrics.topDensity >= 0.3) addScore(scoreMap, "star", 0.12, "clustered_sparkles");
  if (metrics.loops >= 1 && metrics.symmetry >= 0.64 && metrics.centerDensity >= 0.08 && metrics.aspect > 0.75 && metrics.aspect < 1.35) {
    addScore(scoreMap, "ball", 0.28, "round_balanced_play");
  }
  if (metrics.loops >= 1 && metrics.topDensity >= 0.22 && metrics.softColorCount >= 1 && metrics.peaks <= 4) {
    addScore(scoreMap, "moon", 0.12, "soft_round_night");
  }
  if (metrics.groundedness >= 0.42 && metrics.wideStrokes >= 1 && metrics.loops >= 1) {
    addScore(scoreMap, "dog", 0.18, "wide_grounded_animal");
  }
  if (metrics.groundedness >= 0.4 && metrics.diagonals >= 2 && metrics.loops >= 1) {
    addScore(scoreMap, "cat", 0.16, "ear_like_pet_shape");
  }
  if (metrics.aspect > 1.18 && metrics.bottomDensity >= 0.22 && metrics.horizontals >= 1) {
    addScore(scoreMap, "boat", 0.14, "wide_low_hull");
  }
  if (metrics.aspect > 1.2 && metrics.bottomDensity >= 0.24 && (metrics.diagonals >= 1 || metrics.verticals >= 1)) {
    addScore(scoreMap, "boat", 0.12, "mast_or_sail");
  }

  addScore(scoreMap, "abstract_magic", 0.18, "creative_fallback");

  return Object.entries(scoreMap)
    .map(([type, value]) => ({ type, score: clamp(value.score, 0, 1.4), reasons: value.reasons }))
    .sort((a, b) => b.score - a.score);
}

function finalizeCandidates(rawCandidates) {
  const topSlice = rawCandidates.slice(0, 6);
  const total = topSlice.reduce((sum, item) => sum + item.score, 0) || 1;
  return topSlice.map((item) => {
    const normalizedScore = clamp(item.score / total, 0, 1);
    const spec = buildSubjectSpec(item.type);
    return {
      type: item.type,
      score: Number(normalizedScore.toFixed(3)),
      rawScore: Number(item.score.toFixed(3)),
      reasons: uniqStrings(item.reasons, 4),
      family: spec.family,
      renderFamily: spec.renderFamily,
      worldFamily: spec.worldFamily,
      worldVariant: spec.worldVariant,
      anchorMode: spec.anchorMode,
    };
  });
}

function analyzeDrawingSketch(input = {}) {
  const metrics = buildMetrics(input.strokes);
  const candidates = finalizeCandidates(scoreCandidates(input, metrics));
  const explicitSubject = normalizeType(input && input.subjectGuess);
  const explicitConfidence = clamp(toNum(input && input.subjectConfidence, 0), 0, 1);
  const explicitLocked = input && input.subjectLocked === true;
  const explicitFamilyOverride =
    explicitSubject &&
    SUPPORTED_RENDER_FAMILIES.has(explicitSubject) &&
    (explicitLocked || explicitConfidence >= 0.6);
  const primaryCandidate = candidates[0] || {
    type: "abstract_magic",
    score: 1,
    family: "abstract_magic",
    renderFamily: null,
    worldFamily: "fantasy_sparkle_world",
    worldVariant: "abstract_magic",
    anchorMode: "floating",
  };
  const secondaryCandidate = candidates[1] || null;
  const gap = secondaryCandidate ? primaryCandidate.score - secondaryCandidate.score : primaryCandidate.score;
  const confidence = clamp(0.28 + primaryCandidate.rawScore * 0.42 + gap * 0.55, 0, 0.98);
  const confidenceLabel = confidence >= 0.72 ? "high" : confidence >= 0.48 ? "medium" : "low";
  const ambiguous = secondaryCandidate && gap <= 0.12;

  let selected = {
    primary: primaryCandidate.type,
    family: primaryCandidate.family,
    renderFamily: confidence >= 0.58 ? primaryCandidate.renderFamily : null,
    worldFamily: primaryCandidate.worldFamily,
    worldVariant: primaryCandidate.worldVariant,
    anchorMode: primaryCandidate.anchorMode,
    fallbackReason: confidence < 0.48 ? "low_confidence_creative_world" : "",
  };

  if (explicitFamilyOverride) {
    const explicitSpec = buildSubjectSpec(explicitSubject);
    selected = {
      primary: explicitSubject,
      family: explicitSpec.family,
      renderFamily: explicitSpec.renderFamily,
      worldFamily: explicitSpec.worldFamily,
      worldVariant: explicitSpec.worldVariant,
      anchorMode: explicitSpec.anchorMode,
      fallbackReason: "",
    };
  }

  if (!explicitFamilyOverride && ambiguous) {
    selected = {
      primary: primaryCandidate.type,
      ...buildAmbiguousWorld(primaryCandidate.type, secondaryCandidate.type),
      renderFamily: confidence >= 0.62 && primaryCandidate.renderFamily && gap >= 0.04
        ? primaryCandidate.renderFamily
        : null,
    };
  } else if (!explicitFamilyOverride && confidence < 0.48) {
    selected.family = "abstract_magic";
    selected.renderFamily = null;
    selected.worldFamily = "fantasy_sparkle_world";
    selected.worldVariant = metrics.skyPosition >= 0.54 ? "dreamy_abstract_magic" : "gentle_abstract_magic";
    selected.anchorMode = metrics.groundedness >= 0.54 ? "ground" : "floating";
  }

  const mood = resolveMood(metrics, selected.primary);
  const recognizedTypes = uniqStrings([
    selected.primary,
    ...candidates.slice(0, 4).map((item) => item.type),
    ...safeArr(input.recognizedSubjects).map(normalizeType),
  ], 6);

  return {
    primary: selected.primary,
    confidence: Number(confidence.toFixed(3)),
    confidenceLabel,
    candidates,
    fallbackCandidates: candidates.slice(1, 4),
    family: selected.family,
    renderFamily: selected.renderFamily,
    worldFamily: selected.worldFamily,
    worldVariant: selected.worldVariant,
    mood,
    anchorMode: selected.anchorMode,
    ambiguity: ambiguous
      ? {
          blended: true,
          secondary: secondaryCandidate.type,
          reason: selected.fallbackReason,
        }
      : {
          blended: false,
          secondary: secondaryCandidate ? secondaryCandidate.type : "",
          reason: selected.fallbackReason || "",
        },
    recognizedTypes,
    strokeProfile: {
      loops: metrics.loops,
      arcs: metrics.arcs,
      clusteredDots: metrics.clusteredDots,
      zigzags: metrics.zigzags,
      verticalLines: metrics.verticals,
      symmetry: Number(metrics.symmetry.toFixed(3)),
      density: Number(metrics.density.toFixed(3)),
      colorGrouping: metrics.colorGroups,
      strokeVelocity: Number(metrics.velocity.toFixed(3)),
      objectGrounding: Number(metrics.groundedness.toFixed(3)),
      skyPosition: Number(metrics.skyPosition.toFixed(3)),
      coverage: Number(metrics.coverage.toFixed(3)),
      aspect: Number(metrics.aspect.toFixed(3)),
    },
    preservePolicy: {
      childWeight: 0.7,
      enhancementWeight: 0.3,
      preserveStrokeShape: true,
      preserveImperfectGeometry: true,
      preserveRoughLineStyle: true,
    },
    debug: {
      selectedFamily: selected.family,
      selectedRenderFamily: selected.renderFamily,
      worldVariant: selected.worldVariant,
      anchorMode: selected.anchorMode,
      fallbackReason: selected.fallbackReason || "",
      candidates: candidates.map((item) => ({
        type: item.type,
        score: item.score,
        family: item.family,
      })),
    },
  };
}

module.exports = {
  SUPPORTED_RENDER_FAMILIES,
  analyzeDrawingSketch,
  normalizeType,
};
