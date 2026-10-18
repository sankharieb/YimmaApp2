import type { RenderBackground } from "../types/yimma-render-plan";

const bathroomMirrorBackground: RenderBackground = {
  id: "bathroom_mirror",
  label: "Bathroom Mirror",
  palette: {
    sky: "#F8FAFC",
    floor: "#E2E8F0",
    accent: "#BFDBFE",
  },
};

export function resolveRenderBackground(environment: string): RenderBackground {
  const text = String(environment || "").toLowerCase();

  if (text.includes("bathroom") || text.includes("mirror")) {
    return bathroomMirrorBackground;
  }

  return {
    id: "calm_room",
    label: "Calm Room",
    palette: {
      sky: "#F8FAFC",
      floor: "#E5E7EB",
      accent: "#D1FAE5",
    },
  };
}
