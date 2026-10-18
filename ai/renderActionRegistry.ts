import type { RenderAction } from "../types/yimma-render-plan";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: string, max = 160) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function detectActionId(text: string) {
  const normalized = text.toLowerCase();

  if (normalized.includes("celebrate")) return "celebrate_calmly";
  if (normalized.includes("check")) return "check_mirror";
  if (normalized.includes("brush down") || normalized.includes("brush slowly")) {
    return "brush_down_slowly";
  }
  if (normalized.includes("brush one side")) return "brush_one_side";
  if (normalized.includes("brush the other side")) return "brush_other_side";
  if (normalized.includes("put brush on hair")) return "place_brush_on_hair";
  if (normalized.includes("pick up")) return "pick_up_brush";
  if (normalized.includes("find")) return "point_to_brush";
  if (normalized.includes("go to")) return "walk_to_mirror";
  return "model_step";
}

export function buildRenderActions(
  mascotAction: string,
  durationMs: number
): RenderAction[] {
  const actionId = detectActionId(mascotAction);

  return [
    {
      id: uid("render_action"),
      actionId,
      target: "mascot",
      startMs: 0,
      endMs: durationMs,
      instruction: cleanText(mascotAction, 140),
    },
  ];
}
