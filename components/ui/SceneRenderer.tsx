// components/ui/SceneRenderer.tsx
// ✅ FULL FILE — Scene Renderer (v2.4)
// ✅ FIX: prop normalized to exact RenderPlan["prop"] type
// ✅ Aligned with ai/sceneAdapter.ts v1.2
// ✅ Supports prop ids: toy/book/hamper/sink/cup/mirror/hairbrush + all bathroom props
// ✅ Back-compat: accepts legacy "toys"/"books"
// ✅ Stronger action accents so each step FEELS different
// ✅ Safe guards: never crashes if plan fields are missing

import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";
import type { RenderPlan } from "../../ai/sceneAdapter";

type BgId = RenderPlan["bg"];
type ActionId = RenderPlan["action"];
type PropId = RenderPlan["prop"];

const VALID_PROPS: readonly PropId[] = [
  "none",
  "toy",
  "book",
  "hamper",
  "sink",
  "cup",
  "mirror",
  "hairbrush",
  "toothbrush",
  "toothpaste",
  "water",
  "soap",
  "towel",
  "clothes",
  "trash",
  "bed",
] as const;

const VALID_ACTIONS: readonly ActionId[] = [
  "pulse",
  "breathe",
  "inout",
  "step",
  "wave",
  "celebrate",
  "reach",
  "tap",
  "point",
  "put_on",
  "brush_updown",
  "brush_circles",
  "scrub",
  "dry",
  "rinse",
  "spit",
  "put_in_bin",
  "throw_away",
  "check_mirror",
] as const;

const VALID_BGS: readonly BgId[] = [
  "generic",
  "bathroom",
  "bedroom",
  "kitchen",
  "calm",
] as const;

export default function SceneRenderer({ plan, phase }: { plan: RenderPlan; phase: number }) {
  const safe: RenderPlan = {
    bg: normalizeBgId(plan?.bg),
    action: normalizeActionId(plan?.action),
    prop: normalizePropId(plan?.prop),
    labelTop: String(plan?.labelTop || "Mission"),
    labelBottom: String(plan?.labelBottom || "Step"),
  };

  const s = Math.sin(phase * Math.PI * 2);
  const s01 = (s + 1) / 2;

  const bob =
    safe.action === "breathe" || safe.action === "inout"
      ? -3.2 * s01
      : safe.action === "step"
        ? -2.2 * s01
        : -1.4 * s01;

  const armSwingDeg =
    safe.action === "wave" || safe.action === "celebrate"
      ? 18 * s
      : safe.action === "reach" || safe.action === "tap" || safe.action === "point" || safe.action === "put_on"
        ? 12 * s
        : safe.action === "brush_updown" || safe.action === "brush_circles"
          ? 10 * s
          : safe.action === "scrub" || safe.action === "dry"
            ? 8 * s
            : 0;

  const handBob =
    safe.action === "brush_updown"
      ? -7 * s01
      : safe.action === "rinse" || safe.action === "spit" || safe.action === "scrub"
        ? -4 * s01
        : safe.action === "put_in_bin" || safe.action === "throw_away"
          ? -3 * s01
          : 0;

  const shoulderX = 186;
  const shoulderY = 118;

  const baseHandX = 214;
  const baseHandY = 128 + handBob;

  const rad = (armSwingDeg * Math.PI) / 180;
  const dx = baseHandX - shoulderX;
  const dy = baseHandY - shoulderY;
  const handX = shoulderX + dx * Math.cos(rad) - dy * Math.sin(rad);
  const handY = shoulderY + dx * Math.sin(rad) + dy * Math.cos(rad);

  const propAnchor = getPropAnchor(safe.bg, safe.action, safe.prop, handX, handY);

  return (
    <View style={{ alignItems: "center" }}>
      <Svg width={330} height={230} viewBox="0 0 330 230">
        <Rect x="10" y="12" width="310" height="206" rx="18" fill="#FFFFFF" stroke="#E5E7EB" />
        <Rect x="26" y="22" width="278" height="48" rx="14" fill="#F9FAFB" stroke="#E5E7EB" />

        <SvgText x="44" y="52" fontSize="12" fontWeight="700" fill="#6B7280">
          {safe.labelTop}
        </SvgText>

        {renderBg(safe.bg)}
        {renderSceneObject(safe.bg)}

        <G transform={`translate(0 ${bob})`}>
          <Circle cx="165" cy="90" r="26" fill="#111827" />
          <Circle cx="155" cy="84" r="4" fill="#FFFFFF" />
          <Circle cx="175" cy="84" r="4" fill="#FFFFFF" />
          <Circle cx="155" cy="84" r="2" fill="#111827" />
          <Circle cx="175" cy="84" r="2" fill="#111827" />
          <Ellipse cx="165" cy="94" rx="7" ry="5" fill="#FFFFFF" opacity="0.9" />
          <Circle cx="165" cy="94" r="2.3" fill="#111827" />

          {safe.action === "celebrate" ? (
            <Path d="M 152 100 Q 165 114 178 100" stroke="#FFFFFF" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          ) : (
            <Path d="M 157 100 Q 165 108 173 100" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" />
          )}

          <Ellipse cx="165" cy="142" rx="26" ry="34" fill="#111827" opacity="0.92" />
          <Ellipse cx="165" cy="150" rx="16" ry="22" fill="#FFFFFF" opacity="0.96" />

          <Line x1="144" y1="122" x2="120" y2="142" stroke="#111827" strokeWidth="10" strokeLinecap="round" />
          <Line x1={shoulderX} y1={shoulderY} x2={handX} y2={handY} stroke="#111827" strokeWidth="10" strokeLinecap="round" />

          {renderProp(safe.prop, safe.action, propAnchor.x, propAnchor.y, phase)}
          {renderActionAccents(safe.action, safe.bg, safe.prop, propAnchor.x, propAnchor.y, phase)}

          {safe.action === "celebrate" ? (
            <>
              <Circle cx="110" cy="72" r="3" fill="#7C3AED" />
              <Circle cx="220" cy="62" r="3" fill="#7C3AED" />
              <Circle cx="240" cy="92" r="3" fill="#7C3AED" />
            </>
          ) : null}
        </G>

        <SvgText x="44" y="204" fontSize="11" fontWeight="700" fill="#9CA3AF">
          {trim(safe.labelBottom, 52)}
        </SvgText>
      </Svg>
    </View>
  );
}

function normalizePropId(p: unknown): PropId {
  const x = String(p || "").toLowerCase().trim();

  const legacyMap: Record<string, PropId> = {
    toys: "toy",
    books: "book",
    toy: "toy",
    book: "book",
    hamper: "hamper",
    sink: "sink",
    cup: "cup",
    mirror: "mirror",
    hairbrush: "hairbrush",
    toothbrush: "toothbrush",
    toothpaste: "toothpaste",
    water: "water",
    soap: "soap",
    towel: "towel",
    clothes: "clothes",
    trash: "trash",
    bed: "bed",
    none: "none",
  };

  if (x in legacyMap) return legacyMap[x];

  return VALID_PROPS.includes(x as PropId) ? (x as PropId) : "none";
}

function normalizeActionId(a: unknown): ActionId {
  const x = String(a || "").toLowerCase().trim();
  return VALID_ACTIONS.includes(x as ActionId) ? (x as ActionId) : "pulse";
}

function normalizeBgId(bg: unknown): BgId {
  const x = String(bg || "").toLowerCase().trim();
  return VALID_BGS.includes(x as BgId) ? (x as BgId) : "generic";
}

function trim(s: string, max: number) {
  const x = String(s || "");
  if (x.length <= max) return x;
  return x.slice(0, max - 1) + "…";
}

function renderBg(bg: BgId) {
  if (bg === "bathroom") {
    return (
      <G opacity="0.22">
        <Rect x="40" y="86" width="78" height="46" rx="10" fill="#93C5FD" />
        <Rect x="52" y="96" width="54" height="10" rx="5" fill="#60A5FA" />
      </G>
    );
  }
  if (bg === "bedroom") {
    return (
      <G opacity="0.22">
        <Rect x="40" y="120" width="92" height="30" rx="10" fill="#FDE68A" />
        <Rect x="52" y="112" width="40" height="16" rx="8" fill="#F59E0B" />
      </G>
    );
  }
  if (bg === "kitchen") {
    return (
      <G opacity="0.22">
        <Rect x="40" y="110" width="92" height="18" rx="9" fill="#A7F3D0" />
        <Rect x="40" y="128" width="92" height="32" rx="10" fill="#34D399" />
      </G>
    );
  }
  if (bg === "calm") {
    return (
      <G opacity="0.18">
        <Circle cx="70" cy="120" r="22" fill="#C4B5FD" />
        <Circle cx="92" cy="132" r="16" fill="#A78BFA" />
      </G>
    );
  }
  return null;
}

function renderSceneObject(bg: BgId) {
  if (bg === "bathroom") {
    return (
      <G opacity="0.35">
        <Rect x="220" y="84" width="66" height="40" rx="10" fill="#E5E7EB" />
        <Rect x="226" y="90" width="54" height="28" rx="8" fill="#FFFFFF" />
        <Rect x="216" y="126" width="74" height="12" rx="6" fill="#CBD5E1" />
        <Rect x="232" y="138" width="42" height="28" rx="10" fill="#E5E7EB" />
      </G>
    );
  }
  if (bg === "bedroom") {
    return (
      <G opacity="0.35">
        <Rect x="220" y="132" width="78" height="26" rx="10" fill="#FBCFE8" />
        <Rect x="228" y="122" width="26" height="14" rx="7" fill="#FDF2F8" />
        <Rect x="220" y="158" width="78" height="10" rx="5" fill="#E5E7EB" />
      </G>
    );
  }
  if (bg === "kitchen") {
    return (
      <G opacity="0.35">
        <Rect x="218" y="132" width="84" height="18" rx="9" fill="#D1FAE5" />
        <Rect x="226" y="150" width="10" height="22" rx="5" fill="#E5E7EB" />
        <Rect x="284" y="150" width="10" height="22" rx="5" fill="#E5E7EB" />
      </G>
    );
  }
  if (bg === "calm") {
    return (
      <G opacity="0.22">
        <Path d="M 232 150 C 236 138 250 136 258 146 C 266 136 284 142 282 156 C 294 160 294 176 282 178 L 238 178 C 224 176 222 160 232 150 Z" fill="#A78BFA" />
      </G>
    );
  }
  return null;
}

function getPropAnchor(bg: BgId, action: ActionId, prop: PropId, handX: number, handY: number) {
  let x = handX + 6;
  let y = handY - 10;

  if (action === "brush_updown" || action === "brush_circles") {
    x = 178;
    y = 92;
  }

  if (action === "rinse" || action === "spit") {
    x = 236;
    y = 122;
  }

  if (prop === "sink") {
    x = 232;
    y = 120;
  }

  if (prop === "cup") {
    x = bg === "kitchen" ? 250 : 236;
    y = bg === "kitchen" ? 138 : 120;
  }

  if (prop === "mirror") {
    x = 236;
    y = 92;
  }
  if (prop === "hairbrush") {
    x = 178;
    y = 86;
  }

  if (bg === "bedroom" && (prop === "clothes" || action === "put_on")) {
    x = 188;
    y = 118;
  }

  if (action === "throw_away" || action === "put_in_bin" || prop === "trash" || prop === "hamper") {
    x = 248;
    y = 154;
  }

  if (prop === "toy" || prop === "book") {
    x = 238;
    y = 140;
  }

  return { x, y };
}

function renderActionAccents(action: ActionId, bg: BgId, prop: PropId, px: number, py: number, phase: number) {
  const s = Math.sin(phase * Math.PI * 2);
  const s01 = (s + 1) / 2;

  if (action === "breathe" || action === "inout") {
    const r = 18 + 6 * s01;
    return (
      <G opacity="0.25">
        <Circle cx="165" cy="90" r={r} stroke="#A78BFA" strokeWidth="2" fill="none" />
        <Circle cx="165" cy="90" r={r + 10} stroke="#C4B5FD" strokeWidth="2" fill="none" />
      </G>
    );
  }

  if (action === "tap") {
    const a = 0.25 + 0.35 * s01;
    return (
      <G opacity={a}>
        <Circle cx={px + 6} cy={py + 10} r="6" fill="#2563EB" />
        <Circle cx={px + 6} cy={py + 10} r="12" stroke="#93C5FD" strokeWidth="2" fill="none" />
      </G>
    );
  }

  if (action === "point") {
    const a = 0.2 + 0.35 * s01;
    return (
      <G opacity={a}>
        <Path d={`M ${px - 10} ${py + 4} L ${px - 2} ${py + 10} L ${px - 10} ${py + 16} Z`} fill="#2563EB" />
        <Circle cx={px - 2} cy={py + 10} r="10" stroke="#93C5FD" strokeWidth="2" fill="none" />
      </G>
    );
  }

  if (action === "reach") {
    const a = 0.15 + 0.25 * s01;
    return (
      <G opacity={a}>
        <Path d={`M 210 120 C 226 120 238 128 ${px} ${py + 8}`} stroke="#60A5FA" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Circle cx={px} cy={py + 8} r="5" fill="#2563EB" />
      </G>
    );
  }

  if (action === "step") {
    const a = 0.15 + 0.25 * s01;
    return (
      <G opacity={a}>
        <Path d="M 140 178 Q 165 168 190 178" stroke="#9CA3AF" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Circle cx="165" cy="178" r="5" fill="#111827" opacity="0.35" />
      </G>
    );
  }

  if (action === "scrub") {
    const a = 0.18 + 0.25 * s01;
    return (
      <G opacity={a}>
        <Circle cx={px + 8} cy={py + 8} r="4" fill="#A7F3D0" />
        <Circle cx={px + 18} cy={py + 4} r="3" fill="#A7F3D0" />
        <Circle cx={px + 20} cy={py + 14} r="3" fill="#A7F3D0" />
        <Circle cx={px + 10} cy={py + 18} r="3" fill="#A7F3D0" />
      </G>
    );
  }

  if (action === "dry") {
    const a = 0.18 + 0.25 * s01;
    return (
      <G opacity={a}>
        <Path d={`M ${px - 8} ${py + 10} Q ${px + 8} ${py - 6} ${px + 24} ${py + 10}`} stroke="#FDE68A" strokeWidth="3" fill="none" strokeLinecap="round" />
      </G>
    );
  }

  if (action === "put_in_bin" || action === "throw_away") {
    const a = 0.18 + 0.28 * s01;
    return (
      <G opacity={a}>
        <Path d={`M ${px + 10} ${py - 14} L ${px + 10} ${py - 2}`} stroke="#6B7280" strokeWidth="3" strokeLinecap="round" />
        <Path d={`M ${px + 4} ${py - 4} L ${px + 10} ${py + 2} L ${px + 16} ${py - 4}`} fill="#6B7280" />
      </G>
    );
  }

  if (action === "check_mirror" || prop === "mirror") {
    const a = 0.12 + 0.22 * s01;
    return (
      <G opacity={a}>
        <Circle cx={px + 18} cy={py + 18} r="12" stroke="#CBD5E1" strokeWidth="3" fill="none" />
      </G>
    );
  }

  if (action === "put_on") {
    const a = 0.12 + 0.22 * s01;
    return (
      <G opacity={a}>
        <Path d="M 150 126 Q 165 114 180 126" stroke="#60A5FA" strokeWidth="3" fill="none" strokeLinecap="round" />
      </G>
    );
  }

  if (action === "celebrate") {
    const a = 0.15 + 0.25 * s01;
    return (
      <G opacity={a}>
        <Circle cx="140" cy="70" r="3" fill="#F59E0B" />
        <Circle cx="190" cy="66" r="3" fill="#22C55E" />
        <Circle cx="210" cy="82" r="3" fill="#3B82F6" />
      </G>
    );
  }

  return null;
}

function renderProp(prop: PropId, action: ActionId, x: number, y: number, phase: number) {
  const s = Math.sin(phase * Math.PI * 2);
  const s01 = (s + 1) / 2;

  const wiggle = action === "brush_circles" ? 2.5 * s : 0;

  if (prop === "toothbrush") {
    const dy = action === "brush_updown" ? -4 * s01 : 0;
    return (
      <G transform={`translate(${x} ${y + dy}) rotate(${action === "brush_circles" ? 10 * s : 0} 10 10)`}>
        <Rect x="0" y="10" width="34" height="8" rx="4" fill="#2563EB" />
        <Rect x="28" y="8" width="10" height="12" rx="3" fill="#93C5FD" />
        <Rect x="36" y="8" width="6" height="12" rx="2" fill="#E5E7EB" />
      </G>
    );
  }

  if (prop === "toothpaste") {
    return (
      <G transform={`translate(${x} ${y})`}>
        <Rect x="0" y="10" width="32" height="14" rx="7" fill="#F59E0B" opacity="0.95" />
        <Rect x="24" y="8" width="12" height="18" rx="5" fill="#FDE68A" />
        <Circle cx="33" cy="17" r="2.5" fill="#FFFFFF" />
      </G>
    );
  }

  if (prop === "sink") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.95">
        <Rect x="0" y="10" width="44" height="16" rx="8" fill="#CBD5E1" />
        <Rect x="6" y="0" width="12" height="12" rx="6" fill="#E5E7EB" />
        <Rect x="20" y="2" width="18" height="8" rx="4" fill="#9CA3AF" />
      </G>
    );
  }

  if (prop === "cup") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.95">
        <Rect x="6" y="8" width="20" height="22" rx="6" fill="#E5E7EB" />
        <Path d="M 26 12 C 34 14 34 24 26 26" stroke="#9CA3AF" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Rect x="8" y="10" width="16" height="18" rx="5" fill="#FFFFFF" opacity="0.6" />
      </G>
    );
  }

  if (prop === "water") {
    const w = action === "rinse" || action === "spit" ? wiggle : 0;
    return (
      <G transform={`translate(${x + w} ${y})`}>
        <Path d="M 14 0 C 6 12 2 18 2 24 a 12 12 0 0 0 24 0 C 26 18 22 12 14 0 Z" fill="#3B82F6" opacity="0.9" />
      </G>
    );
  }

  if (prop === "soap") {
    return (
      <G transform={`translate(${x} ${y})`}>
        <Rect x="0" y="8" width="32" height="20" rx="10" fill="#10B981" opacity="0.95" />
        <Ellipse cx="12" cy="12" rx="6" ry="4" fill="#FFFFFF" opacity="0.6" />
      </G>
    );
  }

  if (prop === "towel") {
    return (
      <G transform={`translate(${x} ${y})`}>
        <Rect x="0" y="0" width="28" height="30" rx="6" fill="#F59E0B" opacity="0.9" />
        <Line x1="6" y1="8" x2="22" y2="8" stroke="#FDE68A" strokeWidth="3" strokeLinecap="round" />
      </G>
    );
  }

  if (prop === "mirror") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.95">
        <Rect x="0" y="0" width="36" height="28" rx="10" fill="#E5E7EB" />
        <Rect x="4" y="4" width="28" height="20" rx="8" fill="#FFFFFF" opacity="0.7" />
        <Rect x="14" y="28" width="8" height="10" rx="4" fill="#CBD5E1" />
      </G>
    );
  }

  if (prop === "hairbrush") {
    const rot = action === "brush_circles" ? 12 * s : 0;
    return (
      <G transform={`translate(${x} ${y}) rotate(${rot} 10 10)`} opacity="0.95">
        <Rect x="0" y="10" width="28" height="10" rx="5" fill="#6B7280" />
        <Rect x="22" y="6" width="12" height="18" rx="6" fill="#9CA3AF" />
        <Line x1="4" y1="22" x2="20" y2="22" stroke="#111827" strokeWidth="2" opacity="0.35" />
      </G>
    );
  }

  if (prop === "clothes") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.92">
        <Rect x="0" y="8" width="26" height="20" rx="6" fill="#60A5FA" />
        <Rect x="6" y="2" width="14" height="10" rx="5" fill="#93C5FD" />
      </G>
    );
  }

  if (prop === "hamper") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.95">
        <Rect x="0" y="8" width="28" height="24" rx="8" fill="#A78BFA" />
        <Line x1="6" y1="14" x2="22" y2="14" stroke="#C4B5FD" strokeWidth="3" strokeLinecap="round" />
        <Line x1="6" y1="20" x2="22" y2="20" stroke="#C4B5FD" strokeWidth="3" strokeLinecap="round" />
      </G>
    );
  }

  if (prop === "toy") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.92">
        <Circle cx="10" cy="16" r="10" fill="#7C3AED" />
        <Circle cx="26" cy="10" r="6" fill="#22C55E" />
        <Rect x="20" y="18" width="12" height="10" rx="3" fill="#F59E0B" />
      </G>
    );
  }

  if (prop === "book") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.92">
        <Rect x="0" y="6" width="12" height="22" rx="2" fill="#EF4444" />
        <Rect x="14" y="6" width="12" height="22" rx="2" fill="#F59E0B" />
        <Rect x="28" y="6" width="12" height="22" rx="2" fill="#3B82F6" />
      </G>
    );
  }

  if (prop === "trash") {
    return (
      <G transform={`translate(${x} ${y})`}>
        <Rect x="2" y="6" width="22" height="22" rx="5" fill="#6B7280" opacity="0.9" />
        <Rect x="0" y="4" width="26" height="5" rx="2" fill="#111827" opacity="0.9" />
      </G>
    );
  }

  if (prop === "bed") {
    return (
      <G transform={`translate(${x} ${y})`} opacity="0.92">
        <Rect x="0" y="12" width="36" height="16" rx="6" fill="#F472B6" />
        <Rect x="2" y="6" width="16" height="10" rx="5" fill="#FBCFE8" />
      </G>
    );
  }

  return (
    <G transform={`translate(${x} ${y})`} opacity="0.35">
      <Circle cx="10" cy="10" r="8" fill="#9CA3AF" />
    </G>
  );
}