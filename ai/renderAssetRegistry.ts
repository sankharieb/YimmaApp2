import type { RenderMascot, RenderProp } from "../types/yimma-render-plan";
import { mascotPoses, type MascotPose } from "../components/ui/mascotPoses";

type MascotAssetConfig = {
  assetId: string;
  label: string;
};

type PropAssetConfig = {
  assetId: string;
  label: string;
};

const mascotAssets: Record<string, MascotAssetConfig> = {
  yimma_core: {
    assetId: "yimma_core",
    label: "Yimma",
  },
};

const propAssets: Record<string, PropAssetConfig> = {
  hairbrush: { assetId: "hairbrush", label: "Hairbrush" },
  mirror: { assetId: "mirror", label: "Mirror" },
  sink: { assetId: "sink", label: "Sink" },
};

export function resolveMascotAsset(
  pose: string,
  expression: RenderMascot["expression"],
  anchor: RenderMascot["anchor"]
): RenderMascot {
  const asset = mascotAssets.yimma_core;
  const normalized = String(pose || "").toLowerCase();

  let poseKey: MascotPose = "idle";

  if (normalized.includes("celebrate")) {
    poseKey = "celebrate";
  } else if (normalized.includes("brush")) {
    poseKey = "brush";
  } else if (normalized.includes("pick up")) {
    poseKey = "help";
  } else if (normalized.includes("put brush on hair")) {
    poseKey = "brush";
  } else if (normalized.includes("go to")) {
    poseKey = "point";
  } else if (normalized.includes("find")) {
    poseKey = "point";
  } else if (normalized.includes("check")) {
    poseKey = "think";
  } else if (expression === "encouraging") {
    poseKey = "wave";
  } else if (expression === "focused") {
    poseKey = "think";
  } else if (expression === "supportive") {
    poseKey = "help";
  }

  return {
    assetId: asset.assetId,
    label: asset.label,
    variant: "default",
    pose,
    poseKey,
    expression,
    anchor,
    imageSource: mascotPoses[poseKey] ?? mascotPoses.idle,
  };
}

export function resolvePropAsset(
  assetId: keyof typeof propAssets,
  anchor: RenderProp["anchor"],
  emphasis: RenderProp["emphasis"]
): RenderProp {
  const asset = propAssets[assetId];

  return {
    id: `${asset.assetId}_${anchor}`,
    assetId: asset.assetId,
    label: asset.label,
    anchor,
    emphasis,
  };
}

export function getSupportedRenderPropIds() {
  return Object.keys(propAssets);
}
