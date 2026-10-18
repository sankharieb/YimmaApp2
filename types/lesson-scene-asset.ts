import type { ImageSourcePropType } from "react-native";

export type LessonSceneAssetStatus = "draft" | "approved" | "missing";

export type LessonSceneAssetPlacement = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotate?: string;
  emphasis?: "low" | "medium" | "high";
};

export type LessonSceneAssetLayer = {
  id: string;
  label: string;
  assetUri?: string;
  imageSource?: ImageSourcePropType | null;
  placement: LessonSceneAssetPlacement;
};

export type LessonSceneAssetComposition = {
  backgroundAssetUri?: string;
  backgroundSource?: ImageSourcePropType | null;
  mascotPose?: string;
  mascotAssetUri?: string;
  mascotSource?: ImageSourcePropType | null;
  mascotPlacement: LessonSceneAssetPlacement;
  objects: LessonSceneAssetLayer[];
  focalObject?: string;
};

export type LessonSceneAsset = {
  id: string;
  missionId: string;
  sceneId: string;
  sceneNumber: number;
  title: string;
  visualPrompt: string;
  identityLockVersion?: string;
  approvedMascotReferenceUri?: string;
  approvedMascotReferenceAssetPath?: string;
  mascotReferenceRequired?: boolean;
  mascotLockStrength?: "advisory" | "strong" | "reference_locked";
  mascotIdentityDescription?: string;
  canGeneratePremiumImage?: boolean;
  requiresMascotReference?: boolean;
  generationPriority?: number;
  fallbackAllowed?: boolean;
  runtimeFullSceneAssetUri?: string;
  fullSceneAssetUri?: string;
  fullSceneImageSource?: ImageSourcePropType | null;
  assetUri?: string;
  imageSource?: ImageSourcePropType | null;
  fallbackAssetUri?: string;
  fallbackImageSource?: ImageSourcePropType | null;
  status: LessonSceneAssetStatus;
  qualityNotes: string[];
  qualityChecklist: string[];
  mascotConsistencyRules: string[];
  educationalAction: string;
  autismFriendlyTeachingPurpose: string;
  requiredVisualAction: string;
  environment: string;
  requiredObjects: string[];
  composition?: LessonSceneAssetComposition;
};

export type LessonSceneAssetBundle = {
  id: string;
  missionId: string;
  title: string;
  scenes: LessonSceneAsset[];
};
