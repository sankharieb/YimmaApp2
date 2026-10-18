import { Doodle, DoodleAnalysis } from "@domain/models";

// quick utility
function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function colorDistance(a: string, b: string) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const dr = A.r - B.r, dg = A.g - B.g, db = A.b - B.b;
  return Math.sqrt(dr*dr + dg*dg + db*db);
}

function dedupePalette(colors: string[], threshold = 50) {
  const out: string[] = [];
  for (const c of colors) {
    if (!out.some(o => colorDistance(o, c) < threshold)) out.push(c);
  }
  return out.slice(0, 6);
}

function approxPathLength(path: string) {
  // super-naive: count segments and multiply
  const segs = path.trim().split(/[MLCQZmlcqz]/).filter(Boolean).length;
  return Math.max(5, segs * 12); // px proxy
}

function detectShapes(strokes: { path: string }[]): Array<"circle" | "square" | "triangle"> {
  // MVP: if the path string mentions 'A' arcs often → circle; ‘L’ with 4 corners → square; 3 corners → triangle
  const joined = strokes.map(s => s.path).join(" ");
  const aCount = (joined.match(/A/g) || []).length;
  const lCount = (joined.match(/L/g) || []).length;
  const shapes: Array<"circle"|"square"|"triangle"> = [];
  if (aCount > 6) shapes.push("circle");
  if (lCount > 10) shapes.push("square");
  if (lCount > 5 && aCount < 2) shapes.push("triangle");
  return Array.from(new Set(shapes)).slice(0, 2);
}

export function analyzeDoodle(d: Doodle): DoodleAnalysis {
  const colors = d.strokes.map(s => (s.color || "#000000").toLowerCase());
  const palette = dedupePalette(colors);
  const dominantColor = palette[0] || "#4f46e5";

  const lengths = d.strokes.map(s => approxPathLength(s.path || ""));
  const avgStrokeLen = Math.round((lengths.reduce((a,b)=>a+b,0) / Math.max(1, lengths.length)) * 10) / 10;
  const strokeCount = d.strokes.length;

  const density =
  strokeCount < 10 ? 0.3 :
  strokeCount < 30 ? 0.6 :
  0.9;
;
  const bigShapes = detectShapes(d.strokes);

  return { dominantColor, palette, strokeCount, avgStrokeLen, density, bigShapes };
}









